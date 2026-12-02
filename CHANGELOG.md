# Changelog

## Unreleased

### Added

- `client.vault.siteSettings` manages domain settings, the defaults every vault entry on a domain inherits: `list()`, `update({ domain, ...settings })` (`null` clears a default), `listEntries(domain)`, `applyDefaults({ domain, entry_ids? })`, `getOverrides(permissionedUserId, domain)` and `clearOverrides({ permissioned_user_id, domain, keys })`. Types: `SiteSettings`, `SiteSettingsValues`, `SiteSettingKey`, `UpdateSiteSettingsRequest`, `SiteSettingsEntry`, `ApplySiteSettingsDefaultsRequest`, `SiteSettingsEntryOverrides` and `ClearSiteSettingsOverridesRequest`.
- Login settings on domains and entries. `SiteSettingsValues` (and so `client.vault.siteSettings.update`) takes `login_config` (`LoginConfig`: `proactive` renewal before the session expires with `enabled`, `lead_time_seconds` and a Run-window `window`, and `failure_policy` with `max_consecutive_failures` and `pause_on_invalid_credentials`); `null` clears it. `SiteSettings` has `login_problems` (`SiteSettingsLoginProblems`: `paused`, `failing`). `SiteSettingsEntry` has the entry's own `login_config`, its read-only `login_state` (`LoginState`), `renews_without_expiry`, `expiry_time_from_last_use` and `expiry_time_from_session_data_set`; `SiteSettingsEntryOverrides` has `login_workflow_id`, `login_config` and `login_state`. `client.vault.siteSettings.updateEntryLogin({ domain, entry_id, login_workflow_id?, login_config? })` sets one entry's own login workflow or login settings (`null` uses the domain's again, omitted keys stay unchanged). Types: `LoginConfig`, `LoginProactiveConfig`, `LoginFailurePolicy`, `LoginRunWindow`, `LoginState`, `SiteSettingsLoginProblems` and `UpdateSiteSettingsEntryLoginRequest`.
- `EventType.ExecutionWaitingForLogin` (`execution.waiting_for_login`) with `ExecutionWaitingForLoginPayload`: a run waits for its vault entry's login workflow to log in again after the session expired.
- `client.vault.create` and `client.vault.update` take `pinned_settings` (`SiteSettingKey[]`, typed `VaultPinnedSettings`): settings to store on the entry as its own value even when it equals its domain's, so a later change to the domain default does not reach it. A setting listed without a value is ignored by the API. The field is request-only and is sent only when non-empty.
- `Workflow` (returned by `client.workflows.getAllWorkflows()`) includes the settings the API already returns: `enable_password_update_recovery`, `enable_decision_required_recovery`, `decision_timeout_seconds`, `decision_mention_slack_ids`, `allow_requeue` and `deny_requeue_past_dry_run_marker`. All are optional, so existing code that builds a `Workflow` still compiles.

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
