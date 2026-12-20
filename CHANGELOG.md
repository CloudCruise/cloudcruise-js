# Changelog

## Unreleased

### Added

- Recovery Approval. `agent.decision_requested` and `PendingDecision` carry optional `approval` (`DecisionWebhookApproval`: `action` `accept` or `pause_credential`, `source` `agent` or `template`, optional `evidence`) on a Recovery Approval card, where a person approves or rejects a recovery before it changes a failed run. `DecisionWebhookAnswer` takes `approval: "accepted"`, so `client.runs.respondToDecision(sessionId, decisionId, { approval: "accepted" })` approves it; reject with `{ directive: "fail" }`. `agent.decision_answered` reports `answer.approval` when one was approved.
- `ExecutionStepPayload` has optional `component_path` and `call_outcome`, sent for a step that runs inside a component call. `component_path` lists the calls the step runs in, outermost first (`StepComponentPathEntry`: `call_node_id`, `call_node_name`, `component_id`, `component_name`, `phase` of `body`, `catch` or `finally`, and `catch_index` and `errors` in a catch). `call_outcome` (`StepCallOutcome`) is only on the first step of a catch or finally and says why it runs: `status` (`success`, `caught`, `uncaught`, `cancelled`, `timeout`) and, when there is an error, `error_code`, `error_message` and `failed_step`. Both are left out for a step outside any call. `ExecutionStepPayload` and the new types are exported from the package root.
- `client.runs.create(request)` queues a run and returns `{ session_id }` without opening an event stream, for servers and serverless functions that receive results by webhook or read them with `client.runs.getResults()`. It sends `POST /run` only; the API validates `run_input_variables`.
- `Workflow` (returned by `client.workflows.getAllWorkflows()`) includes the settings the API already returns: `enable_password_update_recovery`, `enable_decision_required_recovery`, `decision_timeout_seconds`, `decision_mention_slack_ids`, `allow_requeue` and `deny_requeue_past_dry_run_marker`. All are optional, so existing code that builds a `Workflow` still compiles.

### Changed

- `encryptionKey` is optional. Only `client.vault` uses it, and vault calls that encrypt or decrypt throw `Missing encryptionKey` before sending any request when it is absent. Runs, workflows, secret providers and webhooks work without it.

### Fixed

- `client.webhook.verifySignature()` throws a 401 `VerificationError` for a signature header without `=` or with non-hex characters. It threw a `TypeError` or `RangeError` before.

## 1.5.0

### Added

- Vault entries carry `additional_fields` (typed `VaultAdditionalField`, nine types incl. `Address` and `Totp`), `security_questions` (`VaultSecurityQuestion`) and `tfa_methods`. The SDK encrypts every additional field value and every security question and answer before sending and decrypts them on read. A single-entry `get()` of a provider-backed entry returns `additional_field_warnings` and `security_question_warnings` when items were skipped; `create` and `update` never send them. A payload carrying a provider binding and non-empty `additional_fields` or `security_questions` throws.
- `client.vault.getTfaCode(permissionedUserId, domain, { method, field })` picks the 2FA method of an entry with several, or the `Totp` additional field to read. `field` with a `method` other than `AUTHENTICATOR` throws.
- Decision Required events `agent.decision_requested` and `agent.decision_answered`, typed as `AgentDecisionRequestedPayload` and `AgentDecisionAnsweredPayload`. `agent.decision_requested` carries `decision_id`, `answer_by` (the decision deadline), `question`, `context`, `fields` (ids, labels, types, options), `free_text`, `respond_url` (POST the answer there) and, when available, `signed_screenshot_url` / `signed_screenshot_url_expires`; `agent.decision_answered` carries `outcome` (`answered`, `declined`, `expired`, `cancelled`, `failed`) and, when someone answered, `answered_via`, `answered_by` and `answer` (`values`, `text`, `directive`). Session and workflow ids come first, the run's metadata is in the envelope, and optional keys are omitted rather than null.
- `client.runs.getPendingDecision(sessionId)` reads the decision a run is waiting on, in the shape of `agent.decision_requested` (`{ decision, answered_decision_id }`), through `GET /run/{session_id}/decision/pending`.
- `client.runs.respondToDecision(sessionId, decisionId, { values, text, directive })` answers a decision through `POST /run/{session_id}/decision/respond`, with the answer typed as `DecisionWebhookAnswer`.
- `StartRunRequest` takes `workflow_version` (an exact semver or a range such as `^2.1.0`) or `workflow_branch_id` (run the latest version on that branch), both already accepted by `POST /run`.
- `GetRunResult` has `workflow_version_id` (the exact version the run executed), and `workflow_branch_id` / `workflow_branch_name` (the branch the run was started on; null for a version-pinned run or a run from before branches were recorded).

### Deprecated

- `VaultEntry.tfa_method`. Use `tfa_methods`; `tfa_method` reads as its first entry. On write the API ignores it when `tfa_methods` is set.
- `execution.input_required` is no longer sent by the API, and `POST /run/{session_id}/new_input_variables` no longer exists. `EventType.ExecutionInputRequired`, `ExecutionInputRequiredPayload`, `InputRequiredReason`, `PopupContext`, `AvailableAction`, `PopupRetry` and the `runs` helpers `submitModalAction`, `submitInputVariables`, `onPopupDecisionRequired` and `onInputVariablesRequired` stay exported so existing code still compiles, and are marked deprecated: the submit helpers get an error response and the listeners never fire. Consequential popups arrive as `agent.decision_requested`; answer them at the event's `respond_url` (see `src/runs/README.md`, Decision Required). They will be removed in 2.0.0.

## 1.4.1

### Fixed

- The paused run event is `execution.paused`, matching what the API sends. It was typed as `execution.pause`, so handlers comparing against the SDK value never matched.

## 1.4.0

### Added

- Requests send `X-CloudCruise-Client: sdk-js/<version>`, plus `X-CloudCruise-Agent: <agent>` when a coding agent runs the SDK.
- Added `std-env` as a runtime dependency.

## 1.3.1

### Changed

- Workflow metadata types expose `workspace_id` and `vault_schema`, including required credential `type` and `domain` fields.

## 1.3.0

### Added

- Full JSON Schema Draft-07 validation for workflow inputs, including nested schemas, patterns, arrays, limits, combinators, enums, and local references.
- Structured `InputValidationError.schemaErrors` details for both local and backend validation failures.

### Changed

- Backend `run_input_variables_errors` are surfaced as `InputValidationError` instead of a generic `Error`.
- Workflow metadata supports direct and nested API response shapes.
- Added AJV as a runtime dependency.
