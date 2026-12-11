import test from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../index.js';

function harness({ config = {}, inherited, credential, configurable, settings } = {}) {
  const store = { config: structuredClone(config), handler: undefined, secrets: new Map(), warnings: [], dispose: undefined };
  const ctx = {
    fiber: { entry: { id: 'api-limit' } },
    logger: () => ({ info() {}, warn: (...args) => { store.warnings.push(args); } }),
    configEditor: {
      async edit(entry, mutate) {
        store.config = mutate(structuredClone(store.config), inherited);
        return store.config;
      },
    },
    credentials: {
      async resolve(ref) {
        if (store.secrets.has(ref)) return { value: store.secrets.get(ref), source: 'store' };
        return credential && ref === credential.ref ? { value: credential.value, source: 'environment' } : undefined;
      },
      async describe(ref) {
        const configured = store.secrets.has(ref);
        return { configured, writable: true, source: configured ? 'store' : undefined, masked: configured ? 'sk-…test' : undefined };
      },
      async set(ref, value) {
        if (!value) throw new Error('empty');
        store.secrets.set(ref, value);
      },
      async unset(ref) {
        store.secrets.delete(ref);
      },
    },
    llm: {
      listProviders: () => [{ id: 'deepseek', name: 'DeepSeek' }],
      listConfigurableProviders: () => configurable ?? [{ provider: 'deepseek', displayName: 'DeepSeek', nativeAuth: { env: ['DEEPSEEK_API_KEY'], oauth: false } }],
    },
    get: name => (name === 'settings' && settings ? { describe: () => settings } : undefined),
    connection: { fetch: { register: handler => { store.handler = handler; return () => {}; } } },
    on(event, handler) {
      if (event === 'dispose') store.dispose = handler;
    },
  };
  apply(ctx, store.config);
  store.call = async fields => {
    const request = new Request('http://localhost/api/dsh-api-limit', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dsh-api-limit': '1' },
      body: JSON.stringify(fields),
    });
    const response = await store.handler.fetch(request);
    return { status: response.status, body: await response.json() };
  };
  return store;
}

test('providers action returns token plan list, reusable credential names and defaults', async () => {
  const app = harness();
  const { status, body } = await app.call({ action: 'providers' });
  assert.equal(status, 200);
  assert.equal(body.plans.length, 10);
  assert.deepEqual(body.providers, [{
    id: 'deepseek', name: 'DeepSeek', refs: ['DEEPSEEK_API_KEY'],
    enabled: false, kind: '', preset: '', url: '', reuseUrl: '',
  }]);
  assert.deepEqual(body.settings, {
    enabled: true, timeoutSeconds: 10, intervalMinutes: 30,
    showUnconfigured: true,
    display: { fields: ['name', 'balance', 'h5', 'weekly', 'monthly', 'other'] },
  });
});

test('providers marks which providers have balance queries enabled', async () => {
  const app = harness({
    config: { providers: { deepseek: { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' } } },
  });
  const { body } = await app.call({ action: 'providers' });
  assert.deepEqual(body.providers[0], {
    id: 'deepseek', name: 'DeepSeek', refs: ['DEEPSEEK_API_KEY'],
    enabled: true, kind: 'plan', preset: 'kimi', url: '', reuseUrl: '',
  });
});

test('script queries are validated, stored and reported as enabled', async () => {
  const app = harness();
  const script = `({
    request: { url: "{{baseUrl}}/api/usage", method: "POST", headers: { "Authorization": "Bearer {{apiKey}}" } },
    extractor: function (response) { return { remaining: response.balance, unit: "USD" }; },
  })`;
  const insecure = await app.call({
    action: 'save', provider: 'deepseek',
    query: { kind: 'script', script, baseUrl: 'http://api.example.com' },
  });
  assert.equal(insecure.status, 400);
  assert.equal(app.config.providers, undefined);
  const saved = await app.call({
    action: 'save', provider: 'deepseek',
    query: { kind: 'script', script, baseUrl: 'https://api.example.com', ref: 'KIMI_KEY' },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.query.kind, 'script');
  assert.equal(saved.body.query.baseUrl, 'https://api.example.com/');
  const read = await app.call({ action: 'read', provider: 'deepseek' });
  assert.equal(read.body.query.script, script);
  const { body } = await app.call({ action: 'providers' });
  assert.equal(body.providers[0].enabled, true);
  assert.equal(body.providers[0].kind, 'script');
  assert.equal(body.providers[0].url, 'https://api.example.com/');
  assert.equal(body.providers[0].preset, '');
});

test('overview lists only configured providers and starts without cached values', async () => {
  const app = harness();
  const empty = await app.call({ action: 'overview' });
  assert.equal(empty.status, 200);
  assert.equal(empty.body.enabled, true);
  assert.deepEqual(empty.body.items, []);
  assert.deepEqual(empty.body.configuredProviders, []);
  await app.call({ action: 'save', provider: 'deepseek', query: { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' } });
  const filled = await app.call({ action: 'overview' });
  assert.deepEqual(filled.body.items, [{
    provider: 'deepseek', name: 'DeepSeek', kind: 'plan', preset: 'kimi', result: null,
  }]);
  assert.deepEqual(filled.body.configuredProviders, ['deepseek']);
  assert.deepEqual(filled.body.settings, {
    enabled: true, timeoutSeconds: 10, intervalMinutes: 30,
    showUnconfigured: true,
    display: { fields: ['name', 'balance', 'h5', 'weekly', 'monthly', 'other'] },
  });
});

test('overview follows the disabled switch and refreshAll refuses while disabled', async () => {
  const app = harness({ config: { enabled: false, providers: { deepseek: { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' } } } });
  const overview = await app.call({ action: 'overview' });
  assert.equal(overview.body.enabled, false);
  assert.equal(overview.body.items.length, 1);
  const refused = await app.call({ action: 'refreshAll' });
  assert.equal(refused.status, 400);
  assert.deepEqual(refused.body, { error: 'disabled' });
});

test('rejects requests without the plugin header', async () => {
  const app = harness();
  const request = new Request('http://localhost/api/dsh-api-limit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  const response = await app.handler.fetch(request);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'invalidRequest' });
});

test('one query config is shared by every model of a provider and survives a restart', async () => {
  const app = harness();
  const saved = await app.call({ action: 'save', provider: 'deepseek', query: { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' } });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.query, { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' });
  const read = await app.call({ action: 'read', provider: 'deepseek' });
  assert.deepEqual(read.body.query, { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' });
  assert.deepEqual(Object.keys(app.config.providers), ['deepseek'], 'keyed by provider id, not by model');
  const again = harness({ config: app.config });
  const reread = await again.call({ action: 'read', provider: 'deepseek' });
  assert.deepEqual(reread.body.query, { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' });
});

test('an empty credential reference means reuse and is stored as-is', async () => {
  const app = harness();
  const saved = await app.call({ action: 'save', provider: 'deepseek', query: { kind: 'plan', preset: 'mimo', ref: '' } });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.query, { kind: 'plan', preset: 'mimo', ref: '' });
  assert.deepEqual(app.config.providers.deepseek, { kind: 'plan', preset: 'mimo', ref: '' });
});

test('invalid plan configurations never reach the store', async () => {
  const app = harness();
  for (const query of [
    { kind: 'plan', preset: 'kimi', ref: '../etc/passwd' },
    { kind: 'plan', preset: 'kimi', ref: 'bad ref' },
    { kind: 'plan', preset: 'zenmux', ref: 'ZENMUX_KEY' },
    { kind: 'plan', preset: 'unknown', ref: 'KEY' },
  ]) {
    const { status, body } = await app.call({ action: 'save', provider: 'deepseek', query });
    assert.equal(status, 400, JSON.stringify(query));
    assert.ok(['invalidCredentialRef', 'invalidEndpoint', 'missingEndpoint', 'invalidQuery'].includes(body.error), body.error);
  }
  assert.equal(app.config.providers, undefined);
});

test('settings are clamped and persisted', async () => {
  const app = harness();
  const saved = await app.call({ action: 'saveSettings', enabled: true, timeoutSeconds: 999, intervalMinutes: -5 });
  assert.deepEqual(saved.body.settings, {
    enabled: true, timeoutSeconds: 60, intervalMinutes: 0,
    showUnconfigured: true,
    display: { fields: ['name', 'balance', 'h5', 'weekly', 'monthly', 'other'] },
  });
  const read = await app.call({ action: 'providers' });
  assert.deepEqual(read.body.settings, saved.body.settings);
});

test('the visible field selection is validated, deduplicated and kept when omitted', async () => {
  const app = harness();
  const narrowed = await app.call({
    action: 'saveSettings', enabled: true, timeoutSeconds: 10, intervalMinutes: 30,
    display: { fields: ['h5', 'bogus', 'h5', 'weekly'] },
  });
  assert.deepEqual(narrowed.body.settings.display, { fields: ['h5', 'weekly'] });
  const reordered = await app.call({
    action: 'saveSettings', enabled: true, timeoutSeconds: 10, intervalMinutes: 30,
    display: { fields: ['weekly', 'name'] },
  });
  assert.deepEqual(reordered.body.settings.display, { fields: ['name', 'weekly'] }, 'the selection is stored in canonical order');
  const emptied = await app.call({
    action: 'saveSettings', enabled: true, timeoutSeconds: 10, intervalMinutes: 30,
    display: { fields: [] },
  });
  assert.deepEqual(emptied.body.settings.display, { fields: [] }, 'an empty selection is allowed and kept as empty');
  const untouched = await app.call({ action: 'saveSettings', enabled: true, timeoutSeconds: 10, intervalMinutes: 30 });
  assert.deepEqual(untouched.body.settings.display, { fields: [] }, 'omitting the field keeps the saved selection');
});

test('a disabled plugin refuses to query', async () => {
  const app = harness({ config: { enabled: false, providers: { deepseek: { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' } } } });
  const { status, body } = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(status, 400);
  assert.equal(body.error, 'disabled');
});

test('a missing credential is reported before any network call', async () => {
  const app = harness();
  await app.call({ action: 'save', provider: 'deepseek', query: { kind: 'plan', preset: 'mimo', ref: '' } });
  const reused = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(reused.status, 400);
  assert.equal(reused.body.error, 'missingCredential', 'an empty reference falls back to the provider credential and stops when absent');

  const stale = harness({ config: { providers: { deepseek: { kind: 'plan', preset: 'mimo', ref: 'MIMO_KEY' } } } });
  const missing = await stale.call({ action: 'query', provider: 'deepseek' });
  assert.equal(missing.status, 400);
  assert.equal(missing.body.error, 'missingCredential');
});

test('a provider credential found through native auth env is reused automatically', async () => {
  const app = harness({ credential: { ref: 'DEEPSEEK_API_KEY', value: 'sk-env-reuse' } });
  await app.call({ action: 'save', provider: 'deepseek', query: { preset: 'custom', auth: 'bearer', ref: '', url: 'https://usage.invalid/usage', paths: { balance: '/balance' } } });
  const { body } = await app.call({ action: 'query', provider: 'deepseek' });
  assert.notEqual(body.error, 'missingCredential', 'the reused provider credential was resolved instead of reported missing');
});

test('removing an inherited config writes an explicit null instead of a silent delete', async () => {
  const app = harness({
    config: { providers: {} },
    inherited: { providers: { deepseek: { preset: 'stepfun', auth: 'bearer', ref: 'STEPFUN_KEY' } } },
  });
  const removed = await app.call({ action: 'remove', provider: 'deepseek' });
  assert.equal(removed.status, 200);
  assert.equal(app.config.providers.deepseek, null);
});

test('api presets still validate through the api path', async () => {
  const app = harness();
  const saved = await app.call({ action: 'save', provider: 'deepseek', query: { preset: 'stepfun', auth: 'bearer', ref: 'STEPFUN_KEY' } });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.query, { preset: 'stepfun', auth: 'bearer', ref: 'STEPFUN_KEY' });
  const removed = await app.call({ action: 'remove', provider: 'deepseek' });
  assert.equal(removed.body.query, null);
  assert.deepEqual(app.config.providers, {});
});

test('unknown providers are rejected before any credential lookup', async () => {
  const app = harness();
  const { status, body } = await app.call({ action: 'read', provider: 'nope' });
  assert.equal(status, 400);
  assert.equal(body.error, 'invalidProvider');
});

test('credential action describes, stores and forgets a secret through the host service', async () => {
  const app = harness();
  const absent = await app.call({ action: 'credential', op: 'describe', ref: 'KIMI_API_KEY' });
  assert.equal(absent.status, 200);
  assert.equal(absent.body.credential.configured, false);
  assert.equal(absent.body.credential.writable, true);

  const saved = await app.call({ action: 'credential', op: 'save', ref: 'KIMI_API_KEY', value: 'sk-test-1234567890' });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.credential.configured, true);
  assert.equal(saved.body.credential.masked, 'sk-…test');
  assert.equal(app.secrets.get('KIMI_API_KEY'), 'sk-test-1234567890');

  const forgotten = await app.call({ action: 'credential', op: 'forget', ref: 'KIMI_API_KEY' });
  assert.equal(forgotten.body.credential.configured, false);
  assert.equal(app.secrets.has('KIMI_API_KEY'), false);
});

test('credential action rejects bad references and unusable secrets without writing', async () => {
  const app = harness();
  const badRef = await app.call({ action: 'credential', op: 'save', ref: '1bad-name', value: 'sk-test' });
  assert.equal(badRef.status, 400);
  assert.equal(badRef.body.error, 'invalidRef');

  const blank = await app.call({ action: 'credential', op: 'save', ref: 'KIMI_API_KEY', value: '' });
  assert.equal(blank.status, 400);
  assert.equal(blank.body.error, 'invalidSecret');

  const spaced = await app.call({ action: 'credential', op: 'save', ref: 'KIMI_API_KEY', value: 'sk test' });
  assert.equal(spaced.status, 400);
  assert.equal(spaced.body.error, 'invalidSecret');

  const unknown = await app.call({ action: 'credential', op: 'inspect', ref: 'KIMI_API_KEY' });
  assert.equal(unknown.status, 400);
  assert.equal(unknown.body.error, 'invalidRequest');
  assert.equal(app.secrets.size, 0);
});

test('scheduled refresh fires on the configured interval and a failed attempt is only logged', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const app = harness({
    config: {
      intervalMinutes: 1,
      providers: { deepseek: { kind: 'plan', preset: 'kimi', ref: 'KIMI_API_KEY' } },
    },
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.warnings.length, 0, 'no refresh before the first interval elapses');

  t.mock.timers.tick(60_000);
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  const attempts = app.warnings.filter(([format]) => String(format).includes('Scheduled usage refresh failed'));
  assert.equal(attempts.length, 1, 'the interval triggers exactly one refresh attempt');
});

test('a zero interval schedules nothing and dispose stops the timer', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const off = harness({ config: { intervalMinutes: 0, providers: { deepseek: { kind: 'plan', preset: 'kimi', ref: 'KIMI_API_KEY' } } } });
  t.mock.timers.tick(3_600_000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(off.warnings.length, 0, 'intervalMinutes 0 means no automatic query');

  const on = harness({ config: { intervalMinutes: 30, providers: { deepseek: { kind: 'plan', preset: 'kimi', ref: 'KIMI_API_KEY' } } } });
  assert.equal(typeof on.dispose, 'function');
  on.dispose();
  t.mock.timers.tick(3_600_000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(on.warnings.length, 0, 'a disposed plugin stops refreshing');
});

test('custom endpoints report the precise reason they were rejected', async () => {
  const app = harness();
  const cases = [
    ['', 'missingEndpoint'],
    ['http://usage.invalid/x', 'endpointNotHttps'],
    ['https://usage.invalid/x?token=1', 'endpointHasParameters'],
    ['https://10.0.0.1/x', 'endpointNotPublicName'],
    ['https://localhost/x', 'endpointNotPublicName'],
  ];
  for (const [url, error] of cases) {
    const { status, body } = await app.call({
      action: 'save',
      provider: 'deepseek',
      query: { preset: 'custom', auth: 'bearer', ref: '', url, paths: { balance: '/balance' } },
    });
    assert.equal(status, 400, url);
    assert.equal(body.error, error, url);
  }
  assert.equal(app.config.providers, undefined, 'rejected addresses never reach the store');
});

test('template config may leave the base URL empty and reuse the provider request address', async () => {
  const app = harness({
    configurable: [{ provider: 'deepseek', displayName: 'DeepSeek', settingsNs: 'llm-pi-ai', settingsPath: ['providers', 'deepseek'], nativeAuth: { env: ['DEEPSEEK_API_KEY'], oauth: false } }],
    settings: [{ ns: 'llm-pi-ai', value: { providers: { deepseek: { baseURL: 'https://api.example.com/v1' } } } }],
  });
  const saved = await app.call({ action: 'save', provider: 'deepseek', query: { preset: 'general', auth: 'bearer', ref: '' } });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.query.url, '');
  const { body } = await app.call({ action: 'providers' });
  assert.equal(body.providers[0].reuseUrl, 'https://api.example.com/v1');
});

test('querying a template without a base URL explains what is missing', async () => {
  const app = harness({ config: { providers: { deepseek: { kind: 'api', preset: 'general', auth: 'bearer' } } } });
  const { status, body } = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(status, 400);
  assert.equal(body.error, 'missingEndpoint');
});
