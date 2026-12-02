import test from 'node:test';
import assert from 'node:assert/strict';

import { VaultClient } from '../dist/vault/VaultClient.js';

const ENCRYPTION_KEY = '0123456789abcdef'.repeat(4);

function recordingClient(response) {
  const calls = [];
  const client = new VaultClient(async (method, path, body) => {
    calls.push({ method, path, body });
    return typeof response === 'function' ? response(body) : response;
  }, ENCRYPTION_KEY);
  return { client, calls };
}

test('siteSettings.list reads GET /vault/site-settings', async () => {
  const sites = [{ id: 's1', domain: 'example.com', settings: {}, entry_count: 2, overrides: {} }];
  const { client, calls } = recordingClient(sites);

  const result = await client.siteSettings.list();

  assert.deepEqual(calls[0], { method: 'GET', path: '/vault/site-settings', body: undefined });
  assert.deepEqual(result, sites);
});

test('siteSettings.update sends the domain and settings, including null to clear a default, with PATCH', async () => {
  const { client, calls } = recordingClient({ id: 's1', domain: 'example.com' });

  await client.siteSettings.update({ domain: 'example.com', max_concurrency: 2, persist_cookies: null });

  assert.deepEqual(calls[0], {
    method: 'PATCH',
    path: '/vault/site-settings',
    body: { domain: 'example.com', max_concurrency: 2, persist_cookies: null }
  });
});

test('siteSettings.update without a domain throws before any request', async () => {
  const { client, calls } = recordingClient({});

  await assert.rejects(() => client.siteSettings.update({ max_concurrency: 1 }), /domain is required/);
  assert.equal(calls.length, 0);
});

test('siteSettings.listEntries puts the encoded domain in the query', async () => {
  const { client, calls } = recordingClient([]);

  await client.siteSettings.listEntries('example.com');

  assert.deepEqual(calls[0], {
    method: 'GET',
    path: '/vault/site-settings/entries?domain=example.com',
    body: undefined
  });
});

test('siteSettings.applyDefaults sends domain and optional entry_ids with PATCH', async () => {
  const { client, calls } = recordingClient({ id: 's1' });

  await client.siteSettings.applyDefaults({ domain: 'example.com' });
  await client.siteSettings.applyDefaults({ domain: 'example.com', entry_ids: ['id-1'] });

  assert.equal(calls[0].method, 'PATCH');
  assert.equal(calls[0].path, '/vault/site-settings/entries');
  assert.deepEqual(calls[0].body, { domain: 'example.com' });
  assert.deepEqual(calls[1].body, { domain: 'example.com', entry_ids: ['id-1'] });
});

test('siteSettings.getOverrides sends the user ID and domain in the query', async () => {
  const { client, calls } = recordingClient({ id: 'e1', domain: 'example.com', overridden: [] });

  await client.siteSettings.getOverrides('user123', 'example.com');

  assert.equal(
    calls[0].path,
    '/vault/site-settings/overrides?permissioned_user_id=user123&domain=example.com'
  );
});

test('siteSettings.getOverrides without a domain throws before any request', async () => {
  const { client, calls } = recordingClient({});

  await assert.rejects(() => client.siteSettings.getOverrides('user123'), /domain is required/);
  assert.equal(calls.length, 0);
});

test('siteSettings.clearOverrides sends the user ID, domain and keys with PATCH', async () => {
  const { client, calls } = recordingClient({ id: 'e1', domain: 'example.com', overridden: [] });

  await client.siteSettings.clearOverrides({
    permissioned_user_id: 'user123',
    domain: 'example.com',
    keys: ['max_concurrency', 'persist_cookies']
  });

  assert.deepEqual(calls[0], {
    method: 'PATCH',
    path: '/vault/site-settings/overrides',
    body: {
      permissioned_user_id: 'user123',
      domain: 'example.com',
      keys: ['max_concurrency', 'persist_cookies']
    }
  });
});

test('siteSettings.clearOverrides without a domain throws before any request', async () => {
  const { client, calls } = recordingClient({});

  await assert.rejects(
    () => client.siteSettings.clearOverrides({ permissioned_user_id: 'user123', keys: ['max_concurrency'] }),
    /domain is required/
  );
  assert.equal(calls.length, 0);
});

test('siteSettings.clearOverrides rejects an empty keys list before any request', async () => {
  const { client, calls } = recordingClient({});

  await assert.rejects(
    () => client.siteSettings.clearOverrides({ permissioned_user_id: 'user123', domain: 'example.com', keys: [] }),
    /at least one setting/
  );
  assert.equal(calls.length, 0);
});

test('VaultClient.create sends pinned_settings when non-empty', async () => {
  const { client, calls } = recordingClient(body => ({ id: 'e1', ...body }));

  await client.create('example.com', 'user123', {
    user_name: 'u',
    password: 'p',
    max_concurrency: 2,
    pinned_settings: ['max_concurrency']
  });

  assert.deepEqual(calls[0].body.pinned_settings, ['max_concurrency']);
});

test('VaultClient.create omits pinned_settings when absent or empty', async () => {
  const { client, calls } = recordingClient(body => ({ id: 'e1', ...body }));

  await client.create('example.com', 'user123', { user_name: 'u', password: 'p' });
  await client.create('example.com', 'user123', { user_name: 'u', password: 'p', pinned_settings: [] });

  assert.equal('pinned_settings' in calls[0].body, false);
  assert.equal('pinned_settings' in calls[1].body, false);
});

test('VaultClient.update sends pinned_settings when non-empty', async () => {
  const { client, calls } = recordingClient(body => ({ id: 'e1', ...body }));

  await client.update({
    permissioned_user_id: 'user123',
    domain: 'example.com',
    user_name: 'u',
    password: 'p',
    persist_cookies: true,
    pinned_settings: ['persist_cookies', 'login_workflow_id']
  });

  assert.deepEqual(calls[0].body.pinned_settings, ['persist_cookies', 'login_workflow_id']);
});

test('VaultClient.update omits pinned_settings when absent or empty', async () => {
  const { client, calls } = recordingClient(body => ({ id: 'e1', ...body }));

  await client.update({ permissioned_user_id: 'user123', domain: 'example.com', user_name: 'u', password: 'p' });
  await client.update({ permissioned_user_id: 'user123', domain: 'example.com', user_name: 'u', password: 'p', pinned_settings: [] });

  assert.equal('pinned_settings' in calls[0].body, false);
  assert.equal('pinned_settings' in calls[1].body, false);
});

const LOGIN_CONFIG = {
  proactive: {
    enabled: true,
    lead_time_seconds: 600,
    window: {
      time_zone: 'Europe/Berlin',
      regular_hours: [
        {
          active_start_day: 'MONDAY',
          active_start_time: { hours: 8 },
          active_end_day: 'MONDAY',
          active_end_time: { hours: 18 }
        }
      ]
    }
  },
  failure_policy: { max_consecutive_failures: 5 }
};

test('siteSettings.update sends login_workflow_id and the nested login_config unchanged, so the domain gets that login workflow and those login settings', async () => {
  const { client, calls } = recordingClient({ id: 's1', domain: 'example.com' });

  await client.siteSettings.update({
    domain: 'example.com',
    login_workflow_id: '11111111-1111-4111-8111-111111111111',
    login_config: LOGIN_CONFIG
  });

  assert.deepEqual(calls[0], {
    method: 'PATCH',
    path: '/vault/site-settings',
    body: {
      domain: 'example.com',
      login_workflow_id: '11111111-1111-4111-8111-111111111111',
      login_config: LOGIN_CONFIG
    }
  });
});

test('siteSettings.update sends login_workflow_id: null and login_config: null as null, because null is how the API clears a domain default', async () => {
  const { client, calls } = recordingClient({ id: 's1', domain: 'example.com' });

  await client.siteSettings.update({ domain: 'example.com', login_workflow_id: null, login_config: null });

  assert.deepEqual(calls[0].body, { domain: 'example.com', login_workflow_id: null, login_config: null });
});

test('siteSettings.updateEntryLogin sends domain, entry_id and the given login keys with PATCH to /vault/site-settings/entries/login and returns the entry the API answers with', async () => {
  const entry = {
    id: 'e1',
    permissioned_user_id: 'user123',
    overridden: ['login_config'],
    login_config: LOGIN_CONFIG,
    login_state: { consecutive_failures: 0 },
    renews_without_expiry: false,
    expiry_time_from_last_use: null,
    expiry_time_from_session_data_set: null
  };
  const { client, calls } = recordingClient(entry);

  const result = await client.siteSettings.updateEntryLogin({
    domain: 'example.com',
    entry_id: 'e1',
    login_workflow_id: '11111111-1111-4111-8111-111111111111',
    login_config: LOGIN_CONFIG
  });

  assert.deepEqual(calls[0], {
    method: 'PATCH',
    path: '/vault/site-settings/entries/login',
    body: {
      domain: 'example.com',
      entry_id: 'e1',
      login_workflow_id: '11111111-1111-4111-8111-111111111111',
      login_config: LOGIN_CONFIG
    }
  });
  assert.deepEqual(result, entry);
});

test('siteSettings.updateEntryLogin leaves an omitted key out of the body and sends a null key as null, because the API keeps omitted keys unchanged and resets null keys to the domain value', async () => {
  const { client, calls } = recordingClient({ id: 'e1' });

  await client.siteSettings.updateEntryLogin({ domain: 'example.com', entry_id: 'e1', login_config: null });

  assert.deepEqual(calls[0].body, { domain: 'example.com', entry_id: 'e1', login_config: null });
  assert.equal('login_workflow_id' in calls[0].body, false);
});

test('siteSettings.updateEntryLogin without login_workflow_id and login_config throws before any request, because the API rejects a request with nothing to update', async () => {
  const { client, calls } = recordingClient({});

  await assert.rejects(
    () => client.siteSettings.updateEntryLogin({ domain: 'example.com', entry_id: 'e1' }),
    /login_workflow_id or login_config is required/
  );
  assert.equal(calls.length, 0);
});

test('siteSettings.updateEntryLogin without a domain or entry_id throws before any request, because the API needs both to find the entry', async () => {
  const { client, calls } = recordingClient({});

  await assert.rejects(
    () => client.siteSettings.updateEntryLogin({ entry_id: 'e1', login_config: null }),
    /domain is required/
  );
  await assert.rejects(
    () => client.siteSettings.updateEntryLogin({ domain: 'example.com', login_config: null }),
    /entry_id is required/
  );
  assert.equal(calls.length, 0);
});
