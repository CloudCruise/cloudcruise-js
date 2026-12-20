/**
 * Shared Event Type Definitions
 * Used by both Webhook and SSE Run event handlers
 */

export enum EventType {
  ExecutionQueued = "execution.queued",
  ExecutionStart = "execution.start",
  ExecutionStep = "execution.step",
  ExecutionPause = "execution.paused",
  ExecutionStopped = "execution.stopped",
  ExecutionFailed = "execution.failed",
  ExecutionSuccess = "execution.success",
  ExecutionRequeued = "execution.requeued",
  FileUploaded = "file.uploaded",
  ScreenshotUploaded = "screenshot.uploaded",
  VideoUploaded = "video.uploaded",
  InteractionWaiting = "interaction.waiting",
  InteractionFinished = "interaction.finished",
  InteractionFailed = "interaction.failed",
  AgentErrorAnalysis = "agent.error_analysis",
  /** @deprecated The API no longer sends this event. Consequential popups arrive as `agent.decision_requested`. */
  ExecutionInputRequired = "execution.input_required",
  AgentDecisionRequested = "agent.decision_requested",
  AgentDecisionAnswered = "agent.decision_answered",
}

// Payload type definitions
export interface ExecutionQueuedPayload {
  session_id: string;
  workflow_id: string;
}

export interface ExecutionStartPayload {
  session_id: string;
  workflow_id: string;
  live_view_url?: string;
}

export type ComponentCallPhase = "body" | "catch" | "finally";

export interface StepComponentPathEntry {
  call_node_id: string;
  call_node_name: string;
  component_id: string;
  component_name: string;
  phase: ComponentCallPhase;
  catch_index?: number;
  errors?: string[];
}

export type ComponentCallOutcomeStatus =
  | "success"
  | "caught"
  | "uncaught"
  | "cancelled"
  | "timeout";

export interface StepCallOutcome {
  status: ComponentCallOutcomeStatus;
  error_code?: string | null;
  error_message?: string;
  failed_step?: string;
}

export interface ExecutionStepPayload {
  session_id: string;
  workflow_id: string;
  current_step: string;
  next_step: string;
  component_path?: StepComponentPathEntry[];
  call_outcome?: StepCallOutcome;
}

export interface InteractionWaitingPayload {
  session_id: string;
  workflow_id: string;
  current_step: string;
  missing_properties: string[];
  expected_json_schema_datamodel: Record<string, any>;
  message: string;
}

export type InteractionFinishedPayload =
  | {
      session_id: string;
      workflow_id: string;
      current_step: string;
      missing_properties: [];
      expected_json_schema_datamodel: Record<string, any>;
      message: string;
    }
  | {
      session_id: string;
      workflow_id: string;
      provided_input: any;
      message?: string;
      expected_json_schema_datamodel: Record<string, any>;
    };

export interface AgentErrorAnalysisPayload {
  analysis_step_name: string;
  ai_analysis?: string;
  root_cause_analysis?: string;
  error_category?: string;
  // Modal-recovery phases (non-dismissible popup loop):
  //   "modal_decision_dispatched": SDK customer submitted a modal_action
  //     and the backend dispatched the synthetic click; modal_action and
  //     modal_action_label identify which CTA was picked.
  //   "popup_dismiss_verified": post-cascade verify hook ran; outcome
  //     indicates whether the modal was actually dismissed.
  phase?: "modal_decision_dispatched" | "popup_dismiss_verified" | string;
  session_id?: string;
  modal_action?: string;
  modal_action_label?: string;
  response_time_ms?: number;
  outcome?: "success" | "failure";
  host?: string;
  popup_signature?: string;
}

// === Non-dismissible modal recovery types ===
// When a workflow click is blocked by a modal the worker cannot dismiss on
// its own, the backend emits an execution.input_required event with
// reason="non_dismissible_popup" and a popup_context block carrying the
// visible CTA buttons (available_actions) plus a per-session retry counter.
// Customers respond via client.runs.submitModalAction(sessionId, actionId).
export interface AvailableAction {
  id: string;
  label: string;
}

export interface PopupRetry {
  attempt: number;
  max_attempts: number;
}

export interface PopupContext {
  error_description: string;
  error_sub_type?: string;
  full_url?: string;
  available_actions: AvailableAction[];
  retry: PopupRetry;
}

// Discriminator for which recovery path needs input:
//   "input_required":             workflow missing a required variable
//   "incorrect_form_input":       form rejected the typed value
//   "multiple_matching_results":  extractor needs disambiguation
//   "non_dismissible_popup":      modal CTA needs to be picked (popup_context set)
export type InputRequiredReason =
  | "input_required"
  | "incorrect_form_input"
  | "multiple_matching_results"
  | "non_dismissible_popup";

/** @deprecated The API no longer sends `execution.input_required`. Use `AgentDecisionRequestedPayload`. */
export interface ExecutionInputRequiredPayload {
  session_id: string;
  input_variables: Record<string, any>;
  screenshot_url: string | null;
  reason?: InputRequiredReason;
  popup_context?: PopupContext;  // present iff reason === "non_dismissible_popup"
}

export type DecisionWebhookOutcome =
  | "answered"
  | "declined"
  | "expired"
  | "cancelled"
  | "failed";

export type DecisionWebhookAnsweredVia = "slack" | "web" | "api";

export type DecisionWebhookDirective = "requeue" | "add_error_code" | "fail";

export type DecisionWebhookFieldValue = string | number | boolean | string[];

export interface DecisionWebhookOption {
  id: string;
  label: string;
  note?: string;
}

export interface DecisionWebhookField {
  id: string;
  label: string;
  type: string;
  options?: DecisionWebhookOption[];
  required?: false;
  min?: number;
  max?: number;
  placeholder?: string;
  hint?: string;
}

export type DecisionApprovalAction = "accept" | "pause_credential";

export type DecisionApprovalSource = "agent" | "template";

export interface DecisionWebhookApproval {
  action: DecisionApprovalAction;
  source: DecisionApprovalSource;
  evidence?: string;
}

export interface DecisionRequestedWebhookEventPayload {
  decision_id: string;
  answer_by: string;
  question: string;
  context: string;
  fields: DecisionWebhookField[];
  free_text: boolean;
  respond_url: string;
  approval?: DecisionWebhookApproval;
  signed_screenshot_url?: string;
  signed_screenshot_url_expires?: string;
}

export interface PendingDecision {
  decision_id: string;
  answer_by: string;
  question: string;
  context: string;
  fields: DecisionWebhookField[];
  free_text: boolean;
  respond_url: string;
  approval?: DecisionWebhookApproval;
}

export interface PendingDecisionResponse {
  decision: PendingDecision | null;
  answered_decision_id: string | null;
}

export interface DecisionWebhookAnswer {
  values?: Record<string, DecisionWebhookFieldValue>;
  text?: string;
  directive?: DecisionWebhookDirective;
  approval?: "accepted";
}

export interface DecisionAnsweredWebhookEventPayload {
  decision_id: string;
  outcome: DecisionWebhookOutcome;
  answered_via?: DecisionWebhookAnsweredVia;
  answered_by?: string;
  answer?: DecisionWebhookAnswer;
}

export interface AgentDecisionRequestedPayload
  extends DecisionRequestedWebhookEventPayload {
  session_id: string;
  workflow_id: string;
}

export interface AgentDecisionAnsweredPayload
  extends DecisionAnsweredWebhookEventPayload {
  session_id: string;
  workflow_id: string;
}

export interface ExecutionRequeuedPayload {
  session_id: string;
  workflow_id: string;
  retry_attempt: number;
  max_retries?: number;
  next_execution_time: string;
  delay_ms: number;
}

export interface EndRunError {
  message: string;
  error_id: string;
  full_url?: string;
  created_at: string;
  error_code?: string;
  action_type?: string;
  action_display_name?: string;
  llm_error_category?: string;
}

export interface EndRunPayload {
  session_id: string;
  workflow_id: string;
  data: any;
  input_variables: Record<string, any>;
  errors: EndRunError[];
  status:
    | EventType.ExecutionSuccess
    | EventType.ExecutionFailed
    | EventType.ExecutionStopped;
  encrypted_variables: string[] | null;
  file_urls: any[] | null;
  vault_entries: Record<string, any> | null;
}

export interface ExecutionStoppedEarlyPayload {
  message: string;
  error_code: string;
  session_id: string;
}

export interface FileUploadedPayload {
  signed_file_url: string;
  file_name: string;
  timestamp: string;
  signed_file_url_expires: string;
  metadata: Record<string, any>;
  session_id: string;
}

export interface ScreenshotUploadedPayload {
  screenshot_id: string;
  signed_screenshot_url: string;
  node_display_name: string;
  node_id: string;
  timestamp: string;
  signed_screenshot_url_expires: string;
  error_screenshot: boolean;
  retry_index: number;
  full_length_screenshot: boolean;
  session_id: string;
}

// Map event types to their payload types
export type EventPayloadMap = {
  [EventType.ExecutionQueued]: ExecutionQueuedPayload;
  [EventType.ExecutionStart]: ExecutionStartPayload;
  [EventType.ExecutionStep]: ExecutionStepPayload;
  [EventType.InteractionWaiting]: InteractionWaitingPayload;
  [EventType.InteractionFinished]: InteractionFinishedPayload;
  [EventType.AgentErrorAnalysis]: AgentErrorAnalysisPayload;
  [EventType.ExecutionRequeued]: ExecutionRequeuedPayload;
  [EventType.ExecutionSuccess]: EndRunPayload;
  [EventType.ExecutionFailed]: EndRunPayload;
  [EventType.ExecutionStopped]: EndRunPayload | ExecutionStoppedEarlyPayload;
  [EventType.FileUploaded]: FileUploadedPayload;
  [EventType.ScreenshotUploaded]: ScreenshotUploadedPayload;
  [EventType.VideoUploaded]: never;
  [EventType.ExecutionPause]: never;
  [EventType.InteractionFailed]: never;
  [EventType.ExecutionInputRequired]: ExecutionInputRequiredPayload;
  [EventType.AgentDecisionRequested]: AgentDecisionRequestedPayload;
  [EventType.AgentDecisionAnswered]: AgentDecisionAnsweredPayload;
};

// Webhook message format
export type WebhookMessage<E extends EventType = EventType> = {
  event: E;
  timestamp: number;
  expires_at: number;
  payload: EventPayloadMap[E];
  metadata?: Record<string, any>;
};

// SSE Run event message format
export type RunEventMessage<E extends EventType = EventType> = {
  event: "run.event";
  data: {
    event: E;
    payload: EventPayloadMap[E];
    timestamp: number;
    expires_at: number;
  };
  timestamp: string;
  expires_at: string;
};
