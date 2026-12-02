# Vault Client

The Vault Client provides secure, encrypted credential storage with client-side AES-256-GCM encryption. Manage user credentials safely with automatic encryption and decryption.

## Usage

### Basic Operations

```typescript
import { CloudCruise } from "cloudcruise";

const client = new CloudCruise({
  apiKey: "your-api-key",
  encryptionKey: "your-hex-encryption-key", // Required for vault operations
});

// Create a vault entry
// user_name, password and tfa_secret are encrypted automatically
const entry = await client.vault.create("https://example.com", "user123", {
  user_name: "john_doe",
  password: "secure_password",
  tfa_secret: "JBSWY3DPEHPK3PXP",
  user_alias: "John's Main Account",
});

// Get all vault entries (automatically decrypted)
const allEntries = await client.vault.get();

// Get filtered vault entries (both parameters required together)
const filteredEntries = await client.vault.get({
  permissioned_user_id: "user123",
  domain: "https://example.com",
});

// Get entries without decrypting sensitive fields
// NOTE: The variables are returned encrypted, and the decryption happens client-side automatically, if enabled.
const encryptedEntries = await client.vault.get({
  permissioned_user_id: "user123",
  domain: "https://example.com",
  decryptCredentials: false, // Keep sensitive fields encrypted
});

// Update a vault entry
const updatedEntry = await client.vault.update({
  permissioned_user_id: entry.permissioned_user_id,
  user_name: entry.user_name, // Required field
  password: "new_secure_password", // Required field - automatically encrypted
  domain: entry.domain, // Required field
  user_alias: "Updated Account Name", // Human-readable identifier
  allow_multiple_sessions: true, // Allow concurrent workflow usage
});

// Delete a vault entry
await client.vault.delete({ 
  permissioned_user_id: "user123", 
  domain: "https://example.com" 
});

// Get the current 2FA code for an entry with one 2FA method
const tfa = await client.vault.getTfaCode("user123", "https://example.com");
// Authenticator -> { type: "authenticator", code: "123456", expires_in_seconds: 23 }
// Email         -> { type: "email", code: "884512", received_at: "..." }
// (SMS and magic-link codes are not supported.)

// Entry with several 2FA methods: pick one
await client.vault.getTfaCode("user123", "https://example.com", { method: "EMAIL" });

// Code of a Totp additional field instead of the built-in seed (implies AUTHENTICATOR)
await client.vault.getTfaCode("user123", "https://example.com", { field: "Backup authenticator" });
```

### Domain Settings

Session persistence, concurrency, expiry and the login workflow can be set once
per domain with `client.vault.siteSettings`. Every vault entry on the domain
inherits them unless it sets its own value.

```typescript
// List the workspace's domains with their defaults, entry counts and
// how many entries override each setting
const sites = await client.vault.siteSettings.list();

// Set defaults for a domain. Only the given settings change; null clears one.
const site = await client.vault.siteSettings.update({
  domain: "example.com",
  max_concurrency: 2,
  persist_cookies: true,
  expiry_time_from_last_use: null,
});

// List the entries on a domain with the settings each one sets itself
const entries = await client.vault.siteSettings.listEntries("example.com");
// [{ id, permissioned_user_id, overridden: ["max_concurrency"] }]

// Remove the own settings of some entries (or, without entry_ids, of every
// entry on the domain) so they read the domain defaults again
await client.vault.siteSettings.applyDefaults({
  domain: "example.com",
  entry_ids: [entries[0].id],
});

// Get the settings one entry overrides
const overrides = await client.vault.siteSettings.getOverrides("user123", "example.com");
// { id, domain: "example.com", overridden: ["max_concurrency"] }

// Reset some of an entry's own settings to the domain's
await client.vault.siteSettings.clearOverrides({
  permissioned_user_id: "user123",
  domain: "example.com",
  keys: ["max_concurrency"],
});
```

To store a setting on an entry as its own value even when it equals the domain's,
list it in `pinned_settings` on `create` or `update`. A later change to the domain
default then does not reach that setting on the entry. A pinned setting needs a
value in the same request; one listed without a value is ignored. `pinned_settings`
is request-only and never returned.

```typescript
await client.vault.update({
  permissioned_user_id: "user123",
  domain: "example.com",
  user_name: "john_doe",
  password: "secure_password",
  max_concurrency: 2, // equals the domain default
  pinned_settings: ["max_concurrency"],
});
```

On a domain, a `null` setting means no default is set and the platform default
applies, and `max_concurrency` is at least 1. On an entry, `null` means the entry
inherits the domain's value. To turn a limit off on one entry although its domain
sets it, set `max_concurrency: -1` or a zero interval (`"0 seconds"`) for
`expiry_time_from_last_use` or `expiry_time_from_session_data_set`.

### Login Settings

A domain's `login_workflow_id` names the workflow that logs its entries in when
a session expires. `login_config` sets how those logins run: `proactive` logs in
again shortly before the stored session expires, and `failure_policy` pauses the
credential after too many failed logins in a row.

```typescript
await client.vault.siteSettings.update({
  domain: "example.com",
  login_workflow_id: "8f1c2d3e-0000-4000-8000-000000000000",
  login_config: {
    proactive: {
      enabled: true,
      lead_time_seconds: 900, // 60 to 86400, 900 when unset
      // Hours in which a proactive login may start, in the Run window format
      window: {
        time_zone: "Europe/Berlin",
        regular_hours: [{
          active_start_day: "MONDAY",
          active_start_time: { hours: 8 },
          active_end_day: "FRIDAY",
          active_end_time: { hours: 18 },
        }],
      },
    },
    failure_policy: {
      max_consecutive_failures: 3, // 1 to 10, 3 when unset
      pause_on_invalid_credentials: true, // pause on the first invalid-credentials login
    },
  },
});
```

The login workflow must be a browser or desktop workflow with a vault credential
for the domain. `null` clears either setting. Proactive login only renews a
session that expires, so it needs `expiry_time_from_last_use` or
`expiry_time_from_session_data_set` on the entry or its domain.

`list()` returns `login_problems` for each domain: how many entries have a paused
credential and how many have failing logins that are not paused yet. Each item of
`listEntries(domain)` carries the entry's own `login_config`, its read-only
`login_state` (failure count, last login run, `paused_at` and `paused_reason`),
its own expiry settings and `renews_without_expiry`, which is true when renewal is
on for the entry but no session expiry applies to it, so it is never renewed.

To give one entry its own login workflow or login settings, use
`updateEntryLogin`. The entry's `login_config` is shallow-merged over the
domain's. Keys left out stay unchanged; `null` makes the entry use the domain's
again.

```typescript
const entry = await client.vault.siteSettings.updateEntryLogin({
  domain: "example.com",
  entry_id: entries[0].id,
  login_config: { failure_policy: { max_consecutive_failures: 5 } },
});

// Use the domain's login settings again
await client.vault.siteSettings.updateEntryLogin({
  domain: "example.com",
  entry_id: entries[0].id,
  login_config: null,
});
```

When a run finds a session expired and waits for the entry's login workflow, the
`execution.waiting_for_login` webhook (`EventType.ExecutionWaitingForLogin`) is
sent with the vault entry, and with `login_session_id` and `login_workflow_id`
when a login run was started. The run starts another attempt once the login
finishes.

### Additional Fields, 2FA Methods and Security Questions

```typescript
await client.vault.create("https://example.com", "user123", {
  user_name: "john_doe",
  password: "secure_password",
  tfa_methods: ["AUTHENTICATOR", "EMAIL"],
  additional_fields: [{ name: "Member ID", type: "Text", value: "A-1029" }],
  security_questions: [{ question: "What was your first pet called?", answer: "Rex" }],
});
```

Field values, questions and answers are encrypted client-side. Each list replaces
the stored one. `tfa_method` is deprecated in favour of `tfa_methods`. Field
types and limits: [Additional fields](https://docs.cloudcruise.com/concepts/vault#additional-fields).

### Provider-Backed Credentials

Use `secretProviders` to find a connected 1Password account and item ref, then
bind a vault entry to that item instead of sending `user_name` / `password`.

```typescript
const providers = await client.secretProviders.list();
const items = await client.secretProviders.listItems(providers[0].id);

const entry = await client.vault.create("https://example.com", "user123", {
  secret_provider_id: providers[0].id,
  secret_ref: items[0].ref,
  secret_cache_ttl_seconds: 300,
});
```

### Advanced Configuration

```typescript
// Create entry with additional settings
await client.vault.create("https://app.example.com", "user123", {
  password: "secure_password",
  user_name: "john_doe",
  tfa_secret: "JBSWY3DPEHPK3PXP",
  user_alias: "Production Account",

  // Session management
  allow_multiple_sessions: false, // Prevent concurrent workflow usage

  // Browser state persistence
  persist_cookies: true,
  persist_local_storage: true,
  persist_session_storage: true,

  // Proxy configuration (basic)
  proxy: {
    enable: true,
    target_ip: "192.168.1.100",
  },
});

// Managed proxy via proxy_setting / proxy_value
await client.vault.create("https://app.example.com", "user123", {
  proxy_setting: "country", // "random" | "static" | "country" | "custom"
  proxy_value: "US", // country code for "country"; target IP for "static"
});

// Custom (bring-your-own) proxy — Enterprise only.
// proxy_value is encrypted client-side with your workspace key, exactly like
// password/tfa_secret. Supported forms: socks5://, http://, https:// (with
// optional user:pass@). A SOCKS5 proxy with UDP support is preferred.
await client.vault.create("https://app.example.com", "user123", {
  proxy_setting: "custom",
  proxy_value: "socks5://user:pass@proxy.example.com:1080",
});
```

## Official API Documentation

For the most up-to-date information about supported parameters and API specifications, please refer to the official CloudCruise API documentation:

- [Create Vault Entry](https://docs.cloudcruise.com/vault-api/create-vault-entry.md) - Complete specification for creating vault entries
- [Get Vault Entries](https://docs.cloudcruise.com/vault-api/get-vault-entries.md) - Retrieve and filter vault entries
- [Update Vault Entry](https://docs.cloudcruise.com/vault-api/update-vault-entry.md) - Update existing vault entries
- [Delete Vault Entry](https://docs.cloudcruise.com/vault-api/delete-vault-entry.md) - Remove vault entries
- [Domain Settings](https://docs.cloudcruise.com/concepts/vault#domain-settings) - How entries inherit settings from their domain
- [Get 2FA Code](https://docs.cloudcruise.com/vault-api/get-vault-tfa-code.md) - Read the current 2FA code of an entry

**Note:** The official documentation is the authoritative source for current API capabilities and supported parameters. SDK features may vary based on the API version.
