import type {
  StartRunRequest,
  StartRunResponse,
  UserInteractionData,
  GetRunResult,
  WebhookReplayResponse,
  RunHandle,
  RunStreamOptions,
  SseMessage,
  RunHandleEventMap,
  LiveViewConnection,
} from './types.js';
import { EventType } from '../events/types.js';
import type { DecisionWebhookAnswer, PendingDecisionResponse } from '../events/types.js';
import { AsyncEventQueue } from '../utils/asyncQueue.js';
import { SimpleEventEmitter } from '../utils/events.js';
import { ConnectionManager } from '../utils/connectionManager.js';
import type { SessionSubscription } from '../utils/connectionManager.js';

export class RunsClient {
  private readonly makeRequest: <T = any>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    body?: any
  ) => Promise<T>;
  private readonly workflows?: {
    validateWorkflowInput: (workflowId: string, payload: Record<string, any>) => Promise<void>;
  };
  private readonly connectionManager: ConnectionManager;

  constructor(
    connectionManager: ConnectionManager,
    makeRequest: <T = any>(
      method: 'GET' | 'POST' | 'PUT' | 'DELETE',
      path: string,
      body?: any
    ) => Promise<T>,
    workflows?: {
      validateWorkflowInput: (workflowId: string, payload: Record<string, any>) => Promise<void>;
    }
  ) {
    this.makeRequest = makeRequest;
    this.workflows = workflows;
    this.connectionManager = connectionManager;
  }

  /**
   * Queues a new run and returns its session id, without opening an event stream.
   * Use it from servers and serverless functions that receive results by webhook
   * (`request.webhook`) or read them with `getResults()`. The API validates
   * `run_input_variables` and rejects invalid input with `InputValidationError`.
   */
  async create(request: StartRunRequest): Promise<StartRunResponse> {
    const { client_id: _clientId, ...body } = request;
    return this.makeRequest<StartRunResponse>('POST', '/run', body);
  }

  /**
   * Queues a new run and returns a RunHandle.
   * The handle exposes sessionId immediately and subscribes to SSE under the hood.
   */
  async start(request: StartRunRequest, options?: RunStreamOptions): Promise<RunHandle> {
    if (this.workflows) {
      await this.workflows.validateWorkflowInput(
        request.workflow_id,
        request.run_input_variables
      );
    }
    // Ensure client_id and connection are ready to avoid missing early events
    const clientId = await this.connectionManager.ensureClientId();
    await this.connectionManager.connectIfNeeded();
    request.client_id = clientId;
    const { session_id } = await this.makeRequest<{ session_id: string }>('POST', '/run', request);
    return this.subscribeToSession(session_id, options);
  }

  /**
   * Subscribes to SSE events for a given session. Returns a handle with helpers.
   */
  subscribeToSession(sessionId: string, options?: RunStreamOptions): RunHandle {
    const emitter = new SimpleEventEmitter<RunHandleEventMap>();
    const stream = new AsyncEventQueue<SseMessage>();

    let ended = false;
    let closed = false;
    let sub: SessionSubscription | null = null;

    const reconnectCfg = {
      enabled: options?.reconnect?.enabled ?? true,
      delays: options?.reconnect?.delays ?? [1000, 3000, 10000],
    };

    const isTerminalEvent = (status?: string | null): status is EventType =>
      status === EventType.ExecutionSuccess || 
      status === EventType.ExecutionFailed || 
      status === EventType.ExecutionStopped;

    const emit = <K extends keyof RunHandleEventMap>(event: K, payload: RunHandleEventMap[K]) => {
      emitter.emit(event, payload);
      // Mirror only SSE messages to 'message' for catch-all consumers
      if (event === 'run.event' || event === 'ping') {
        emitter.emit('message', payload as RunHandleEventMap['message']);
      }
    };

    const endAndCleanup = (status: EventType) => {
      if (ended) return;
      ended = true;
      closed = true;
      try { sub?.close(); } catch {}
      emit('end', { type: status });
      stream.close();
      emitter.clear();
    };

    const connect = () => {
      sub = this.connectionManager.subscribe(sessionId, { signal: options?.signal });

      const s = sub!;
      s.on('open', () => emit('open', undefined));
      s.on('ping', (evt) => emit('ping', evt as RunHandleEventMap['ping']));
      s.on('run.event', (msg: unknown) => {
        const sseMsg = msg as SseMessage;
        if (sseMsg.event !== 'run.event') return;
        stream.push(sseMsg);
        emit('run.event', sseMsg);

        // Emit typed per-event key for better DX
        try { (emitter as unknown as { emit: (k: keyof RunHandleEventMap, v: any) => void }).emit(sseMsg.data.event as keyof RunHandleEventMap, sseMsg); } catch {}

        const eventType = sseMsg.data.event;
        if (typeof eventType === 'string' && isTerminalEvent(eventType)) {
          endAndCleanup(eventType);
        }
      });
      s.on('error', (err) => {
        emit('error', err);
        if (!reconnectCfg.enabled || ended || closed) return;
        (async () => {
          for (const base of reconnectCfg.delays) {
            if (ended || closed) return;
            await new Promise(r => setTimeout(r, base));
            if (ended || closed) return;
            try {
              const snapshot = await this.getResults(sessionId);
              const status = snapshot?.status;
              if (isTerminalEvent(status)) {
                endAndCleanup(status);
                return;
              }
            } catch {}
            emit('reconnect', { attemptDelayMs: base });
            return; // manager handles reconnect of mux
          }
        })();
      });
      s.on('reconnect', (e) => emit('reconnect', e as { attemptDelayMs: number }));
      s.on('end', (e: unknown) => {
        const t = (e as { type?: EventType | string } | undefined)?.type;
        if (t && typeof t === 'string' && isTerminalEvent(t)) {
          endAndCleanup(t);
        } else {
          // End without explicit type; still clean up
          endAndCleanup(EventType.ExecutionStopped);
        }
      });
    };

    connect();

    const client = this;
    const handle: RunHandle = {
      sessionId,
      on: (event, handler) => emitter.on(event, handler),
      async wait(): Promise<GetRunResult> {
        if (ended) {
          return await client.getResults(sessionId);
        }
        return await new Promise<GetRunResult>((resolve, reject) => {
          const offEnd = handle.on('end', async () => {
            offErr();
            try {
              const result = await client.getResults(sessionId);
              resolve(result);
            } catch (e) {
              reject(e);
            }
          });
          const offErr = handle.on('error', (e) => {
            offEnd();
            reject(e instanceof Error ? e : new Error('SSE error'));
          });
        });
      },
      close() {
        closed = true;
        try { sub?.close(); } catch {}
        stream.close();
        emitter.clear();
      },
      async *[Symbol.asyncIterator](): AsyncIterator<SseMessage> {
        for await (const msg of stream) {
          yield msg;
        }
      },
    };

    return handle;
  }

  /**
   * Submits user interaction data during an active run
   * @param sessionId - The unique identifier for the workflow execution session
   * @param data - User input data as key-value pairs
   */
  async submitUserInteraction(sessionId: string, data: UserInteractionData): Promise<void> {
    const path = `/run/${sessionId}/user_interaction`;
    await this.makeRequest<void>('POST', path, data);
  }

  /**
   * Reads the decision the recovery agent is waiting on for a run (Decision
   * Required), in the shape of the agent.decision_requested event: decision_id,
   * answer_by, question, context, fields with their ids and options, free_text
   * and respond_url. `decision` is null when nothing is pending, and
   * `answered_decision_id` is set when a decision on this run was already
   * answered. Only reads runs in the key's own workspace.
   *
   * @param sessionId - The session that asked the decision.
   */
  async getPendingDecision(sessionId: string): Promise<PendingDecisionResponse> {
    const path = `/run/${sessionId}/decision/pending`;
    return this.makeRequest<PendingDecisionResponse>('GET', path);
  }

  /**
   * Answers a question the recovery agent asked during a run (Decision
   * Required). The agent.decision_requested event carries the decision_id and
   * the fields; answer them by id in `values`, using the option id for choice
   * fields. Send at least one of values, text or directive.
   *
   * The first accepted answer from the API, Slack or the dashboard resolves the
   * decision. The endpoint returns 404 once the decision is answered, expired
   * or cancelled, and only accepts runs in the key's own workspace.
   *
   * @param sessionId - The session that asked the decision.
   * @param decisionId - The decision_id from agent.decision_requested.
   * @param answer - The answer: values, text and/or directive.
   */
  async respondToDecision(
    sessionId: string,
    decisionId: string,
    answer: DecisionWebhookAnswer
  ): Promise<{ status: 'accepted'; decision_id: string }> {
    const path = `/run/${sessionId}/decision/respond`;
    return this.makeRequest<{ status: 'accepted'; decision_id: string }>('POST', path, {
      decision_id: decisionId,
      ...answer
    });
  }

  /**
   * Retrieves comprehensive results and execution details for a specific run
   * @param sessionId - The unique identifier for the workflow execution session
   * @returns Promise resolving to complete run results
   */
  async getResults(sessionId: string): Promise<GetRunResult> {
    const path = `/run/${sessionId}`;
    return await this.makeRequest<GetRunResult>('GET', path);
  }

  /**
   * Fetches a fresh live-view connection (viewer URL + auth token) for
   * watching an active session's browser stream. The auth token is
   * single-use, so reopening a previously used viewer link will fail —
   * call this again to mint a new one instead.
   *
   * Only works while the session is still active; throws once the session
   * has ended.
   *
   * @param sessionId - The unique identifier for the workflow execution session
   */
  async getLiveViewConnection(sessionId: string): Promise<LiveViewConnection> {
    const path = `/live/sessions/${sessionId}/connection`;
    return await this.makeRequest<LiveViewConnection>('GET', path);
  }

  /**
   * Interrupts a running browser agent run
   * @param sessionId - The unique identifier for the workflow execution session
   */
  async interrupt(sessionId: string): Promise<void> {
    const path = `/run/${sessionId}/interrupt`;
    await this.makeRequest<void>('POST', path);
  }

  /**
   * Replays all webhooks that were sent during a session
   * @param sessionId - The ID of the session to replay webhooks for
   * @returns Promise resolving to webhook replay results
   */
  async replayWebhooks(sessionId: string): Promise<WebhookReplayResponse> {
    const path = `/webhooks/${sessionId}/replay`;
    return await this.makeRequest<WebhookReplayResponse>('POST', path);
  }
}
