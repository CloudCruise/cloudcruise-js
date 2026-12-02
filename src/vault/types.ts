/**
 * CloudCruise Vault API Type Definitions
 */

export interface VaultPostPutHeadersInBody {
  name: string;
  value: string;
}

export interface ProxyConfig {
  enable: boolean;
  target_ip?: string;
}

export type VaultTfaMethod = 'AUTHENTICATOR' | 'EMAIL' | 'MAGIC_LINK' | 'SMS';

export type VaultFieldType =
  | 'Text'
  | 'Email'
  | 'Url'
  | 'Phone'
  | 'Date'
  | 'MonthYear'
  | 'Address'
  | 'Concealed'
  | 'Totp';

export interface VaultAddress {
  street: string;
  city: string;
  state: string;
  zip: string;
  country: string;
}

/**
 * A named, typed value on a vault entry. `value` is an object only for
 * `Address`. Workflows read it as `{{context.inputs.<ALIAS>.FIELDS.<name>}}`.
 */
export interface VaultAdditionalField {
  name: string;
  type: VaultFieldType;
  value: string | VaultAddress;
}

export interface VaultAdditionalFieldWarning {
  name: string;
  reason:
    | 'duplicate_name'
    | 'too_many_fields'
    | 'value_too_large'
    | 'name_too_long'
    | 'invalid_value'
    | 'unsupported_type'
    | 'reserved_name';
}

/**
 * A security question and its answer, answered by a `SECURITY_QUESTION` TFA node.
 */
export interface VaultSecurityQuestion {
  question: string;
  answer: string;
}

export interface VaultSecurityQuestionWarning {
  question: string;
  reason:
    | 'duplicate_question'
    | 'too_many_questions'
    | 'question_too_long'
    | 'answer_too_large'
    | 'invalid_value';
}

export interface VaultEntry {
  id: string;
  domain: string;
  permissioned_user_id: string;
  workspace_id?: string;
  user_id?: string;
  password?: string;
  user_name?: string;
  secret_provider_id?: string | null;
  secret_ref?: string | null;
  secret_cache_ttl_seconds?: number | null;
  tfa_secret?: string;
  user_agent?: string;
  user_alias?: string;
  location?: string;
  ip_address?: string;
  session_id?: string;
  allow_multiple_sessions?: boolean;
  prevent_concurrency_during_login?: boolean | null;
  max_concurrency?: number | null;
  expiry_time_from_last_use?: string | null;
  expiry_time_from_session_data_set?: string | null;
  tfa_methods?: VaultTfaMethod[];
  /**
   * @deprecated Use `tfa_methods`. Reads as the first of `tfa_methods`. On write
   * the API ignores it when `tfa_methods` is set; on its own it replaces the
   * stored methods with this single method.
   */
  tfa_method?: VaultTfaMethod | null;
  /** Replaces the entry's additional fields on create and update. */
  additional_fields?: VaultAdditionalField[];
  /** Skipped fields of the bound secret provider item. Read-only: set on a single-entry get, never sent. */
  additional_field_warnings?: VaultAdditionalFieldWarning[];
  /** Ordered. Replaces the entry's security questions on create and update. */
  security_questions?: VaultSecurityQuestion[];
  /** Skipped security questions of the bound secret provider item. Read-only: set on a single-entry get, never sent. */
  security_question_warnings?: VaultSecurityQuestionWarning[];
  cookies?: any;
  local_storage?: any;
  session_storage?: any;
  persist_cookies?: boolean | null;
  persist_local_storage?: boolean | null;
  persist_session_storage?: boolean | null;
  cookie_domain_to_store?: string | null;
  proxy?: ProxyConfig;
  proxy_string?: string | null;
  proxy_setting?: 'random' | 'static' | 'country' | 'custom' | null;
  proxy_value?: string | null;
  headers?: VaultPostPutHeadersInBody[];
  created_at?: string | null;
  session_data_set_at?: string | null;
  effective_expires_at?: string | null;
}


export interface GetVaultEntriesFilters {
  permissioned_user_id?: string;
  domain?: string;
  decryptCredentials?: boolean;
}

export type SecretProviderType = '1password';

export interface SecretProvider {
  id: string;
  provider_type: SecretProviderType;
  name: string;
  cache_ttl_seconds?: number | null;
}

export interface SecretProviderItem {
  id: string;
  title: string;
  ref: string;
  vaultName?: string | null;
}

/**
 * The current 2FA code for a vault entry. `expires_in_seconds` is present for
 * authenticator (TOTP) codes; `received_at` is present for email codes.
 */
export interface VaultTfaCode {
  type: 'authenticator' | 'email';
  code: string;
  expires_in_seconds?: number;
  received_at?: string;
}

export interface GetTfaCodeOptions {
  /** 2FA method to read. Required when the entry has several `tfa_methods`. */
  method?: VaultTfaMethod;
  /** Name of a `Totp` additional field. Requires `method` to be `'AUTHENTICATOR'` or unset. */
  field?: string;
}

/**
 * Domain-level defaults that every vault entry on the domain inherits. On the
 * domain, `null` means no default is set and the platform default applies.
 *
 * On an entry, `null` means the entry inherits the domain's value. An entry
 * turns a limit off although its domain sets one with `max_concurrency: -1`
 * or with `"0 seconds"` for `expiry_time_from_last_use` and
 * `expiry_time_from_session_data_set`.
 */
export interface SiteSettingsValues {
  allow_multiple_sessions?: boolean | null;
  /** At most 128 characters. */
  cookie_domain_to_store?: string | null;
  expiry_time_from_last_use?: string | null;
  expiry_time_from_session_data_set?: string | null;
  /**
   * UUID of the workflow that logs the entry in. Must be a browser or desktop
   * workflow with a vault credential for the domain.
   */
  login_workflow_id?: string | null;
  /** How logins run: whether to log in ahead of expiry and when to pause the credential after failed logins. Applies when a login workflow is set. */
  login_config?: LoginConfig | null;
  /** At least 1 on a domain. */
  max_concurrency?: number | null;
  persist_cookies?: boolean | null;
  persist_local_storage?: boolean | null;
  persist_session_storage?: boolean | null;
  prevent_concurrency_during_login?: boolean | null;
  skip_csrf_cookies?: boolean | null;
}

/** Name of a setting a vault entry can set itself instead of inheriting it from its domain. */
export type SiteSettingKey = keyof SiteSettingsValues;

/** The domain defaults of one domain, with how many entries use and override them. */
export interface SiteSettings {
  id: string;
  domain: string;
  /** The domain defaults. A null value means the domain sets nothing and the platform default applies. */
  settings: SiteSettingsValues;
  /** Entries in the workspace on this domain. */
  entry_count: number;
  /** For each setting, how many entries on the domain set their own value instead of inheriting the default. */
  overrides: Record<string, number>;
  /** How many entries on the domain have a paused credential, and how many have failing logins without being paused yet. */
  login_problems: SiteSettingsLoginProblems;
}

/** Entries on a domain whose logins have problems. */
export interface SiteSettingsLoginProblems {
  /** Entries whose credential was paused after too many failed logins in a row. */
  paused: number;
  /** Entries whose last logins failed but whose credential is not paused yet. */
  failing: number;
}

/**
 * Body of `client.vault.siteSettings.update`. Only the settings present change;
 * `null` clears a default. Entries that set their own value keep it.
 */
export interface UpdateSiteSettingsRequest extends SiteSettingsValues {
  /** Domain the settings apply to. Normalised like entry domains (lowercase, no scheme, path or www). */
  domain: string;
}

/** A vault entry on a domain, with the settings it sets itself. */
export interface SiteSettingsEntry {
  id: string;
  /** User ID of the vault entry. */
  permissioned_user_id: string;
  /** Settings this entry sets itself. Every other setting is read from the domain defaults. */
  overridden: string[];
  /** The entry's own login settings, shallow-merged over the domain's. `null` when it uses the domain's. */
  login_config: LoginConfig | null;
  /** What the platform recorded about the entry's logins. Read-only. */
  login_state: LoginState;
  /**
   * True when the entry renews its session before it expires (a login workflow
   * with proactive login on, after merging the domain defaults) but neither it
   * nor its domain sets a session expiry, so it is never renewed.
   */
  renews_without_expiry: boolean;
  /** The entry's own session expiry after last use. `null` reads the domain's; a zero interval turns it off for this entry. */
  expiry_time_from_last_use: string | null;
  /** The entry's own session expiry after the session was set. `null` reads the domain's; a zero interval turns it off for this entry. */
  expiry_time_from_session_data_set: string | null;
}

/**
 * Body of `client.vault.siteSettings.updateEntryLogin`. Only the keys present
 * change; `null` makes the entry use the domain's value again.
 */
export interface UpdateSiteSettingsEntryLoginRequest {
  /** Domain of the entry. */
  domain: string;
  /** ID of the vault entry on the domain. */
  entry_id: string;
  /**
   * Login workflow for this entry only. Must be a browser or desktop workflow
   * with a vault credential for the domain. `null` uses the domain's.
   */
  login_workflow_id?: string | null;
  /** Login settings for this entry only, shallow-merged over the domain's. `null` uses the domain's. */
  login_config?: LoginConfig | null;
}

export interface ApplySiteSettingsDefaultsRequest {
  /** Domain whose defaults the entries use. Normalised like entry domains. */
  domain: string;
  /** Entries to reset. Omit it to reset every entry on the domain. Must not be empty. */
  entry_ids?: string[];
}

/** The settings a vault entry stores itself. */
export interface SiteSettingsEntryOverrides {
  id: string;
  domain: string;
  /** Settings this entry sets itself. Every other setting is read from the domain settings. */
  overridden: string[];
  /** The entry's own login workflow. `null` when it uses the domain's. */
  login_workflow_id: string | null;
  /** The entry's own login settings, shallow-merged over the domain's. `null` when it uses the domain's. */
  login_config: LoginConfig | null;
  /** What the platform recorded about the entry's logins. Read-only. */
  login_state: LoginState;
}

export interface ClearSiteSettingsOverridesRequest {
  /** User ID of the vault entry. */
  permissioned_user_id: string;
  /** Domain of the entry. */
  domain: string;
  /** Settings the entry stops overriding. It reads them from the domain settings again. Must not be empty. */
  keys: SiteSettingKey[];
}

/**
 * Request-only field of `vault.create` and `vault.update`. Never returned in responses.
 */
export interface VaultPinnedSettings {
  /**
   * Settings to store on the entry as its own value, even when the value equals
   * the one its domain provides, so a later change to the domain default does
   * not reach them. A setting listed without a value is ignored. Sent only when
   * non-empty.
   */
  pinned_settings?: SiteSettingKey[];
}

/**
 * Hours in which something may start, in the same JSON format as a workflow
 * Run window (`time_zone`, `regular_hours` and optional `special_hours`).
 * See https://docs.cloudcruise.com/concepts/run-window.
 */
export type LoginRunWindow = Record<string, unknown>;

/** Logging in again before the stored session expires, instead of waiting for a run to find it expired. */
export interface LoginProactiveConfig {
  enabled?: boolean;
  /** Seconds before the session expires that the login starts. 60 to 86400; 900 when unset. */
  lead_time_seconds?: number;
  /**
   * Hours in which a proactive login may start. Outside them an expiring
   * session is left until a run needs it. The login workflow's own Run window
   * still applies.
   */
  window?: LoginRunWindow | null;
}

/** When failed logins pause the credential. */
export interface LoginFailurePolicy {
  /** Consecutive failed logins after which the credential is paused. 1 to 10; 3 when unset. */
  max_consecutive_failures?: number;
  /** Pause the credential on the first login that fails because the site rejects the username or password. Off when unset. */
  pause_on_invalid_credentials?: boolean;
}

/** How logins run for a domain or a single entry. */
export interface LoginConfig {
  proactive?: LoginProactiveConfig;
  failure_policy?: LoginFailurePolicy;
}

/** What the platform recorded about an entry's logins. Read-only. */
export interface LoginState {
  consecutive_failures?: number;
  /** Session ID of the latest login run started for the entry. */
  last_login_run_id?: string;
  last_login_started_at?: string;
  /** Session ID of the latest login run that finished. */
  last_login_finished_run_id?: string;
  last_login_status?: string;
  last_login_at?: string;
  /** Set when failed logins paused the credential. */
  paused_at?: string | null;
  paused_reason?: string | null;
}
