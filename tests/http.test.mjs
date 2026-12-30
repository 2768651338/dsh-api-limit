import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import https from 'node:https';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { apply } from '../index.js';
import { normalizePlan, parsePlan } from '../plans.js';
import { normalizeQuery } from '../providers.js';

function memoryStorage(initial = {}, initialSnapshots = {}) {
  const rows = new Map(Object.entries(initial).map(([provider, record]) => [provider, structuredClone(record)]));
  const snapshots = new Map(Object.entries(initialSnapshots).map(([key, record]) => [key, structuredClone(record)]));
  const usageDays = new Map();
  const usageMeta = new Map();
  return {
    rows,
    snapshots,
    usageDays,
    usageMeta,
    async open(spec) {
      assert.equal(spec.version, 1);
      const cacheDomain = spec.name === 'dsh_api_limit_cache';
      const historyDomain = spec.name === 'dsh_api_limit_history';
      const usageDomain = spec.name === 'dsh_api_limit_usage';
      assert.ok(cacheDomain || historyDomain || usageDomain);
      const tableName = cacheDomain ? 'results' : 'snapshots';
      const domainRows = cacheDomain ? rows : snapshots;
      return {
        table(name) {
          if (usageDomain) {
            assert.ok(name === 'days' || name === 'meta');
            const domain = name === 'days' ? usageDays : usageMeta;
            const valueSchema = spec.tables[name].valueSchema;
            return {
              *entries() {
                for (const [key, record] of domain) yield [key, valueSchema.parse(record)];
              },
              async put(key, record) {
                domain.set(key, structuredClone(valueSchema.parse(record)));
              },
              async delete(key) {
                domain.delete(key);
              },
            };
          }
          if (name !== tableName) throw new Error(`unexpected table: ${name}`);
          const schema = spec.tables[tableName].valueSchema;
          return {
            *entries() {
              for (const [key, record] of domainRows) yield [key, schema.parse(record)];
            },
            async put(key, record) {
              domainRows.set(key, structuredClone(schema.parse(record)));
            },
            async delete(key) {
              domainRows.delete(key);
            },
          };
        },
        async close() {},
      };
    },
  };
}

function stubHttps(t, respond) {
  const original = https.request;
  let calls = 0;
  const requests = [];
  https.request = (url, options, callback) => {
    calls += 1;
    requests.push({ url: String(url), headers: options?.headers ?? {} });
    const outgoing = new EventEmitter();
    outgoing.end = () => {
      queueMicrotask(() => {
        const payload = typeof respond === 'function' ? respond(calls, String(url)) : respond;
        const incoming = Readable.from([Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload))]);
        incoming.statusCode = 200;
        callback(incoming);
      });
    };
    return outgoing;
  };
  syncBuiltinESMExports();
  t.after(() => {
    https.request = original;
    syncBuiltinESMExports();
  });
  return { calls: () => calls, requests };
}

function useVelaEnvironment(t, { key, config } = {}) {
  const previousKey = process.env.VELA_CONTROL_KEY;
  const previousHome = process.env.AMR_HOME;
  const home = mkdtempSync(join(tmpdir(), 'dsh-api-limit-http-vela-'));
  process.env.AMR_HOME = home;
  if (key === undefined) delete process.env.VELA_CONTROL_KEY;
  else process.env.VELA_CONTROL_KEY = key;
  if (config !== undefined) writeFileSync(join(home, 'config.json'), JSON.stringify(config));
  t.after(() => {
    if (previousKey === undefined) delete process.env.VELA_CONTROL_KEY;
    else process.env.VELA_CONTROL_KEY = previousKey;
    if (previousHome === undefined) delete process.env.AMR_HOME;
    else process.env.AMR_HOME = previousHome;
    rmSync(home, { recursive: true, force: true });
  });
  return home;
}

function harness({ config = {}, inherited, credential, configurable, settings, storage, models, providers } = {}) {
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
      listProviders: () => providers ?? [{ id: 'deepseek', name: 'DeepSeek' }],
      listConfigurableProviders: () => configurable ?? [{ provider: 'deepseek', displayName: 'DeepSeek', nativeAuth: { env: ['DEEPSEEK_API_KEY'], oauth: false } }],
      ...(models ? { listModels: provider => models(provider) } : {}),
    },
    get: name => {
      if (name === 'settings') return settings ? { describe: () => settings } : undefined;
      if (name === 'storageDomain') return storage;
      return undefined;
    },
    connection: { fetch: { register: handler => { store.handler = handler; return () => {}; } } },
    effect(create) {
      store.dispose = create();
      return store.dispose;
    },
    on(event, handler) {
      if (event === 'dispose') store.dispose = handler;
      if (event === 'llm/stream') {
        store.streamHandlers ??= [];
        store.streamHandlers.push(handler);
        return () => {
          const index = store.streamHandlers.indexOf(handler);
          if (index >= 0) store.streamHandlers.splice(index, 1);
        };
      }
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
  assert.equal(body.plans.length, 15);
  assert.deepEqual(body.plans.find(plan => plan.id === 'openDesign'), {
    id: 'openDesign', label: 'OpenDesign', needsUrl: false, needsIds: false, needsWorkspace: true,
    noCredential: false, needsArk: false, oauth: false,
  });
  assert.deepEqual(body.providers, [{
    id: 'deepseek', name: 'DeepSeek', refs: ['DEEPSEEK_API_KEY'],
    enabled: false, kind: '', preset: '', url: '', reuseUrl: '',
    models: [], modelCount: 0, modelState: 'unsupported',
  }]);
  assert.deepEqual(body.settings, {
    enabled: true, timeoutSeconds: 10, intervalMinutes: 30,
    historyRetentionDays: 30,
    showUnconfigured: true,
    showUsagePill: true,
    showSidebarLauncher: true,
    budgets: { currency: 'CNY', daily: null, monthly: null },
    dockPosition: 'auto',
    sidebarCurrentProviderOnly: false,
    cardStyle: 'list',
    display: { fields: ['name', 'balance', 'h5', 'weekly', 'monthly', 'other'] },
  });
});

test('settings normalize and persist the sidebar display position', async () => {
  const app = harness({ config: { dockPosition: 'invalid' } });
  assert.equal((await app.call({ action: 'providers' })).body.settings.dockPosition, 'auto');
  const saved = await app.call({ action: 'saveSettings', dockPosition: 'sidebar' });
  assert.equal(saved.body.settings.dockPosition, 'sidebar');
  assert.equal((await app.call({ action: 'providers' })).body.settings.dockPosition, 'sidebar');
  assert.equal((await app.call({ action: 'saveSettings', dockPosition: 'unknown' })).body.settings.dockPosition, 'auto');
});

test('the sidebar card style defaults to list and persists only supported ring mode', async () => {
  const app = harness({ config: { cardStyle: 'unknown' } });
  assert.equal((await app.call({ action: 'providers' })).body.settings.cardStyle, 'list');
  const saved = await app.call({ action: 'saveSettings', cardStyle: 'rings' });
  assert.equal(saved.body.settings.cardStyle, 'rings');
  assert.equal((await app.call({ action: 'providers' })).body.settings.cardStyle, 'rings');
  const untouched = await app.call({ action: 'saveSettings', dockPosition: 'sidebar' });
  assert.equal(untouched.body.settings.cardStyle, 'rings', 'saving another setting keeps the chosen card style');
  assert.equal((await app.call({ action: 'saveSettings', cardStyle: 'unknown' })).body.settings.cardStyle, 'list');
});

test('providers marks which providers have balance queries enabled', async () => {
  const app = harness({
    config: { providers: { deepseek: { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' } } },
  });
  const { body } = await app.call({ action: 'providers' });
  assert.deepEqual(body.providers[0], {
    id: 'deepseek', name: 'DeepSeek', refs: ['DEEPSEEK_API_KEY'],
    enabled: true, kind: 'plan', preset: 'kimi', url: '', reuseUrl: '',
    models: [], modelCount: 0, modelState: 'unsupported',
  });
});

test('the model catalog exposes provider models and survives a failing provider', async () => {
  const app = harness({
    providers: [{ id: 'deepseek', name: 'DeepSeek' }, { id: 'broken', name: 'Broken' }],
    models: async provider => {
      if (provider === 'broken') throw new Error('provider offline');
      return [
        { id: 'deepseek-chat', name: 'DeepSeek Chat' },
        { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner' },
        { id: 'deepseek-chat', name: 'duplicate' },
        { name: 'missing id' },
      ];
    },
  });
  const catalog = await app.call({ action: 'modelCatalog' });
  assert.equal(catalog.status, 200);
  const entry = catalog.body.catalogs.find(item => item.provider === 'deepseek');
  assert.deepEqual(entry.models, [
    { id: 'deepseek-chat', name: 'DeepSeek Chat' },
    { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner' },
  ]);
  assert.equal(entry.modelCount, 2);
  assert.equal(entry.modelState, 'ready');
  const broken = catalog.body.catalogs.find(item => item.provider === 'broken');
  assert.deepEqual(broken.models, []);
  assert.equal(broken.modelState, 'failed');
});

test('a provider without a model catalog never breaks the provider list', async () => {
  const app = harness();
  const { status, body } = await app.call({ action: 'providers' });
  assert.equal(status, 200);
  assert.equal(body.providers[0].modelState, 'unsupported');
  assert.deepEqual(body.providers[0].models, []);
  const catalog = await app.call({ action: 'modelCatalog' });
  assert.equal(catalog.status, 200);
  assert.deepEqual(catalog.body.catalogs[0].models, []);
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
    models: [], modelCount: 0, modelState: 'unsupported',
    history: [],
    alert: { balanceThreshold: null, balanceUnit: '', planPercent: null },
    triggeredAlerts: [],
    failure: null,
  }]);
  assert.deepEqual(filled.body.configuredProviders, ['deepseek']);
  assert.deepEqual(filled.body.settings, {
    enabled: true, timeoutSeconds: 10, intervalMinutes: 30,
    historyRetentionDays: 30,
    showUnconfigured: true,
    showUsagePill: true,
    showSidebarLauncher: true,
    budgets: { currency: 'CNY', daily: null, monthly: null },
    dockPosition: 'auto',
    sidebarCurrentProviderOnly: false,
    cardStyle: 'list',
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

test('trial queries return a preview without writing cache, history, or failure state', async t => {
  const storage = memoryStorage();
  const app = harness({ storage, credential: { ref: 'DEEPSEEK_API_KEY', value: 'sk-test' } });
  const network = stubHttps(t, {
    is_available: true,
    balance_infos: [{ currency: 'CNY', total_balance: 12.5 }],
  });
  const trial = await app.call({
    action: 'trial', provider: 'deepseek',
    query: { preset: 'deepseek', auth: 'bearer', ref: 'DEEPSEEK_API_KEY' },
  });
  assert.equal(trial.status, 200, JSON.stringify(trial.body));
  assert.equal(trial.body.trial, true);
  assert.equal(trial.body.result.metrics[0].value, 12.5);
  assert.equal(network.calls(), 1);
  assert.equal(storage.rows.size, 0);
  assert.equal(storage.snapshots.size, 0);
  const overview = await app.call({ action: 'overview' });
  assert.equal(overview.body.items.length, 0, 'a draft is not a configured provider');
  await app.dispose();
});

test('OpenDesign plan persists its workspace config and queries the preflight API with the control key', async t => {
  const storage = memoryStorage();
  const app = harness({
    storage,
    credential: { ref: 'OPENDESIGN_CONTROL_KEY', value: 'http_test_control_token' },
  });
  const network = stubHttps(t, {
    preflight: {
      schemaVersion: 1, workspaceId: 'ws_team', workspaceMemberId: 'member_1',
      generatedAt: '2026-12-22T10:00:00Z', balanceUsd: '0', modelId: null, funding: 'coding_plan',
      codingPlan: {
        workspaceId: 'ws_team', generatedAt: '2026-12-22T10:00:00Z', eligible: true, tier: 'pro',
        windows: [
          { policyId: '5h', durationSeconds: 18000, resetMode: 'activity_triggered', usedCredits: '10', remainingCredits: '30', limitCredits: '40', windowStart: null, resetsAt: null },
          { policyId: 'weekly', durationSeconds: 604800, resetMode: 'activity_triggered', usedCredits: '80', remainingCredits: '20', limitCredits: '100', windowStart: null, resetsAt: '2026-12-29T00:00:00Z' },
        ],
      },
    },
  });
  const query = { kind: 'plan', preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY', workspaceId: 'ws_team' };
  const saved = await app.call({ action: 'save', provider: 'deepseek', query });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.deepEqual(saved.body.query, query);
  assert.doesNotMatch(JSON.stringify(app.config), /http_test_control_token/);
  const queried = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(queried.status, 200, JSON.stringify(queried.body));
  assert.deepEqual(queried.body.result.metrics.map(item => [item.label, item.value]), [['5 小时窗口', 75], ['7 天窗口', 20]]);
  assert.equal(network.requests.length, 1);
  assert.equal(network.requests[0].url, 'https://amr-api.open-design.ai/api/v1/workspaces/ws_team/billing/preflight');
  assert.equal(network.requests[0].headers.Authorization, 'Bearer http_test_control_token');
  assert.equal(network.requests[0].headers['x-vela-workspace-id'], 'ws_team');
  assert.deepEqual(storage.rows.get('deepseek').result.metrics.map(item => item.value), [75, 20]);
  await app.dispose();
});

test('OpenDesign without a workspace reads the directory, selects the default, and then scopes the preflight request', async t => {
  const app = harness({
    storage: memoryStorage(),
    credential: { ref: 'OPENDESIGN_CONTROL_KEY', value: 'http_test_control_token' },
  });
  const network = stubHttps(t, call => call === 1 ? {
    items: [
      { workspaceId: 'ws_team', workspaceType: 'team', memberStatus: 'active', lifecycleState: 'active' },
      { workspaceId: 'ws_default', workspaceType: 'personal', memberStatus: 'active', lifecycleState: 'active' },
    ],
  } : {
    preflight: {
      workspaceId: 'ws_default',
      codingPlan: {
        workspaceId: 'ws_default', eligible: true,
        windows: [{ policyId: '5h', durationSeconds: 18000, usedCredits: '0', remainingCredits: '7', limitCredits: '10' }],
      },
    },
  });
  const query = { kind: 'plan', preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY', workspaceId: '' };
  assert.equal((await app.call({ action: 'save', provider: 'deepseek', query })).status, 200);
  const queried = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(queried.status, 200, JSON.stringify(queried.body));
  assert.equal(queried.body.result.metrics[0].value, 70);
  assert.equal(network.requests.length, 2);
  assert.equal(network.requests[0].url, 'https://amr-api.open-design.ai/api/v1/workspaces');
  assert.equal(network.requests[0].headers.Authorization, 'Bearer http_test_control_token');
  assert.equal(network.requests[0].headers['x-vela-workspace-id'], undefined);
  assert.equal(network.requests[1].url, 'https://amr-api.open-design.ai/api/v1/workspaces/ws_default/billing/preflight');
  assert.equal(network.requests[1].headers['x-vela-workspace-id'], 'ws_default');
  await app.dispose();
});

test('OpenDesign can use VELA_CONTROL_KEY and a credential-free saved query', async t => {
  useVelaEnvironment(t, { key: 'http_env_control_token' });
  const storage = memoryStorage();
  const app = harness({ storage });
  const network = stubHttps(t, {
    preflight: {
      workspaceId: 'ws_team',
      codingPlan: {
        workspaceId: 'ws_team', eligible: true,
        windows: [{ policyId: '5h', durationSeconds: 18000, usedCredits: '1', remainingCredits: '3', limitCredits: '4' }],
      },
    },
  });
  const saved = await app.call({
    action: 'save', provider: 'deepseek',
    query: { kind: 'plan', preset: 'openDesign', workspaceId: 'ws_team' },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.deepEqual(saved.body.query, { kind: 'plan', preset: 'openDesign', ref: '', workspaceId: 'ws_team' });
  assert.doesNotMatch(JSON.stringify(app.config), /http_env_control_token/);

  const status = await app.call({ action: 'openDesignAuth' });
  assert.equal(status.status, 200);
  assert.deepEqual(status.body, { auth: { available: true, source: 'environment', profile: 'prod' } });
  assert.doesNotMatch(JSON.stringify(status.body), /http_env_control_token/);

  const queried = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(queried.status, 200, JSON.stringify(queried.body));
  assert.equal(queried.body.result.metrics[0].value, 75);
  assert.equal(network.calls(), 1);
  assert.equal(network.requests[0].headers.Authorization, 'Bearer http_env_control_token');
  assert.equal(storage.rows.get('deepseek').result.metrics[0].value, 75);
  await app.dispose();
});

test('OpenDesign reads the official Vela CLI login and gives a manually saved DSH key precedence', async t => {
  useVelaEnvironment(t, {
    config: {
      profiles: {
        prod: {
          controlKey: 'http_cli_control_token',
          runtimeKey: 'must_not_be_used',
          pendingLogin: false,
        },
      },
    },
  });
  const storage = memoryStorage();
  const app = harness({ storage });
  const network = stubHttps(t, {
    preflight: {
      workspaceId: 'ws_team',
      codingPlan: {
        workspaceId: 'ws_team', eligible: true,
        windows: [{ policyId: 'weekly', durationSeconds: 604800, usedCredits: '1', remainingCredits: '3', limitCredits: '4' }],
      },
    },
  });
  const status = await app.call({ action: 'openDesignAuth' });
  assert.deepEqual(status.body, { auth: { available: true, source: 'config', profile: 'prod' } });
  assert.doesNotMatch(JSON.stringify(status.body), /http_cli_control_token|must_not_be_used/);

  const query = { kind: 'plan', preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY', workspaceId: 'ws_team' };
  const saved = await app.call({ action: 'save', provider: 'deepseek', query });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.query, query, 'the existing DSH credential reference remains valid');
  assert.doesNotMatch(JSON.stringify(app.config), /http_cli_control_token/);
  const first = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(network.requests[0].headers.Authorization, 'Bearer http_cli_control_token');

  const stored = await app.call({
    action: 'credential', op: 'save', ref: 'OPENDESIGN_CONTROL_KEY', value: 'http_stored_control_token',
  });
  assert.equal(stored.status, 200, JSON.stringify(stored.body));
  assert.equal(stored.body.credential.configured, true);
  assert.doesNotMatch(JSON.stringify(stored.body), /http_stored_control_token/);
  const second = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(second.status, 200, JSON.stringify(second.body));
  assert.equal(network.calls(), 2);
  assert.equal(network.requests[1].headers.Authorization, 'Bearer http_stored_control_token');
  assert.doesNotMatch(JSON.stringify(app.config), /http_stored_control_token|http_cli_control_token/);
  await app.dispose();
});

test('OpenDesign reports where to get a key instead of sending an unauthenticated request', async t => {
  useVelaEnvironment(t, {
    config: { profiles: { prod: { controlKey: 'http_pending_control_token', pendingLogin: true } } },
  });
  const app = harness({ storage: memoryStorage() });
  const network = stubHttps(t, {});
  const saved = await app.call({
    action: 'save', provider: 'deepseek',
    query: { kind: 'plan', preset: 'openDesign', ref: '', workspaceId: 'ws_team' },
  });
  assert.equal(saved.status, 200);
  const status = await app.call({ action: 'openDesignAuth' });
  assert.deepEqual(status.body, { auth: { available: false, source: null, profile: null } });
  const queried = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(queried.status, 400);
  assert.equal(queried.body.error, 'openDesignCredentialMissing');
  assert.equal(network.calls(), 0);
  assert.doesNotMatch(JSON.stringify(queried.body), /http_pending_control_token/);
  assert.doesNotMatch(JSON.stringify(app.config), /http_pending_control_token/);
  await app.dispose();
});

test('history is restored and predicts only within the matching query source', async () => {
  const query = normalizePlan({ kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' });
  const sourceId = createHash('sha256').update(JSON.stringify(query)).digest('hex');
  const now = Date.now();
  const checkedAt = new Date(now).toISOString();
  const metric = value => ({ key: 'remaining', label: '剩余额度', value, unit: 'USD', scope: 'account', resetAt: '' });
  const cached = {
    kind: 'plan', preset: 'kimi', provider: 'deepseek', checkedAt,
    metrics: [metric(60)],
  };
  const samples = [
    { checkedAt: new Date(now - 7_200_000).toISOString(), sourceId, metrics: [metric(100)] },
    { checkedAt: new Date(now - 3_600_000).toISOString(), sourceId, metrics: [metric(80)] },
    { checkedAt, sourceId, metrics: [metric(60)] },
  ];
  const storage = memoryStorage(
    { deepseek: { result: cached, sourceId } },
    Object.fromEntries(samples.map(sample => [`deepseek:${Date.parse(sample.checkedAt)}`, { provider: 'deepseek', sample }])),
  );
  const app = harness({
    config: { providers: { deepseek: query } },
    storage,
  });
  const overview = await app.call({ action: 'overview' });
  const trend = overview.body.items[0].history[0];
  assert.equal(trend.sampleCount, 3);
  assert.equal(trend.ratePerDay, 480);
  assert.equal(trend.daysToEmpty, 0.13);
  assert.equal(trend.estimatedAt, new Date(now + 10_800_000).toISOString(), 'the estimate stays anchored to the successful sample');

  await app.call({ action: 'save', provider: 'deepseek', query: { ...query, ref: 'OTHER_KEY' } });
  const changed = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(changed.body.error, 'missingCredential');
  const after = await app.call({ action: 'overview' });
  assert.equal(after.body.items[0].history[0].sampleCount, 3, 'failed queries keep the prior result tied to its source');
  assert.equal(after.body.items[0].failure.code, 'missingCredential');
  await app.dispose();
});

test('numeric-string metrics enter history and alerts without merging a changed endpoint source', async t => {
  const oldQuery = normalizeQuery({
    preset: 'custom', auth: 'none', ref: '', url: 'https://usage.invalid/v1', unit: 'USD', paths: { remaining: '/remaining' },
  });
  const sourceId = createHash('sha256').update(JSON.stringify(oldQuery)).digest('hex');
  const now = Date.now();
  const metric = value => ({ key: 'remaining', value, unit: 'USD', scope: '' });
  const checkedAt = new Date(now).toISOString();
  const cached = { kind: 'api', preset: 'custom', provider: 'deepseek', checkedAt, metrics: [metric(60)] };
  const samples = [100, 80, 60].map((value, index) => ({
    checkedAt: new Date(now - (2 - index) * 3_600_000).toISOString(), sourceId, metrics: [metric(value)],
  }));
  const storage = memoryStorage(
    { deepseek: { result: cached, sourceId } },
    Object.fromEntries(samples.map(sample => [`deepseek:${Date.parse(sample.checkedAt)}`, { provider: 'deepseek', sample }])),
  );
  const app = harness({ config: { providers: { deepseek: oldQuery } }, storage });
  assert.equal((await app.call({ action: 'overview' })).body.items[0].history[0].sampleCount, 3, 'unlabeled current metrics match compacted samples');
  await app.call({ action: 'saveAlert', provider: 'deepseek', alert: { balanceThreshold: 55, balanceUnit: 'USD' } });
  assert.equal((await app.call({ action: 'save', provider: 'deepseek', query: { ...oldQuery, url: 'https://usage.invalid/v2' } })).status, 200);
  const network = stubHttps(t, { remaining: '50.25' });
  const queried = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(queried.status, 200, JSON.stringify(queried.body));
  assert.equal(queried.body.result.metrics[0].value, '50.25', 'the existing provider display value stays unchanged');
  assert.deepEqual(queried.body.triggeredAlerts.map(alert => alert.value), [50.25]);
  assert.equal(queried.body.history[0].label, 'remaining');
  assert.equal(queried.body.history[0].sampleCount, 1, 'old endpoint history cannot influence the new source');
  assert.equal(queried.body.history[0].daysToEmpty, null);
  assert.equal(network.calls(), 1);
  const savedSample = [...storage.snapshots.values()].find(record => record.sample.checkedAt === queried.body.result.checkedAt && record.sample.sourceId !== sourceId);
  assert.equal(savedSample.sample.metrics[0].value, 50.25);
  await app.dispose();
});

test('plan forecasts require a future reset and exclude samples from another window', async () => {
  const query = normalizePlan({ kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' });
  const sourceId = createHash('sha256').update(JSON.stringify(query)).digest('hex');
  const now = Date.now();
  for (const resetAt of ['', new Date(now - 1_000).toISOString(), new Date(now + 86_400_000).toISOString()]) {
    const metric = value => ({ key: 'planWindow', value, unit: '%', scope: 'plan', resetAt });
    const checkedAt = new Date(now).toISOString();
    const cached = { kind: 'plan', preset: 'kimi', provider: 'deepseek', checkedAt, metrics: [metric(60)] };
    const samples = [100, 80, 60].map((value, index) => ({
      checkedAt: new Date(now - (2 - index) * 3_600_000).toISOString(), sourceId, metrics: [metric(value)],
    }));
    samples.unshift({
      checkedAt: new Date(now - 10_800_000).toISOString(), sourceId,
      metrics: [{ ...metric(20), resetAt: new Date(now + 172_800_000).toISOString() }],
    });
    const storage = memoryStorage(
      { deepseek: { result: cached, sourceId } },
      Object.fromEntries(samples.map(sample => [`deepseek:${Date.parse(sample.checkedAt)}`, { provider: 'deepseek', sample }])),
    );
    const app = harness({ config: { providers: { deepseek: query } }, storage });
    const trend = (await app.call({ action: 'overview' })).body.items[0].history[0];
    assert.equal(trend.sampleCount, resetAt && Date.parse(resetAt) <= now ? 2 : 3, 'only observations before the matching reset enter the trend');
    const predictable = resetAt && Date.parse(resetAt) > now;
    assert.equal(trend.daysToEmpty, predictable ? 0.13 : null);
    assert.equal(trend.ratePerDay, predictable ? 480 : null);
    await app.dispose();
  }
});

test('OpenRouter result reset time belongs only to effectiveRemaining history', async () => {
  const sourceId = createHash('sha256').update('openrouter-key-fixture').digest('hex');
  const now = Date.now();
  const checkedAt = new Date(now).toISOString();
  const resetAt = new Date(now + 86_400_000).toISOString();
  const metric = (key, value, scope) => ({ key, value, unit: 'USD', scope });
  const cached = {
    kind: 'api', preset: 'openrouterKey', provider: 'deepseek', checkedAt, resetAt,
    metrics: [metric('effectiveRemaining', 60, ''), metric('remaining', 60, 'key')],
  };
  const samples = [100, 80, 60].map((value, index) => ({
    checkedAt: new Date(now - (2 - index) * 3_600_000).toISOString(), sourceId,
    metrics: [metric('effectiveRemaining', value, ''), metric('remaining', value, 'key')]
      .map(item => ({ ...item, resetAt: item.key === 'effectiveRemaining' ? resetAt : '' })),
  }));
  const storage = memoryStorage(
    { deepseek: { result: cached, sourceId } },
    Object.fromEntries(samples.map(sample => [`deepseek:${Date.parse(sample.checkedAt)}`, { provider: 'deepseek', sample }])),
  );
  const app = harness({ config: { providers: { deepseek: { preset: 'openrouterKey', auth: 'bearer' } } }, storage });
  const trends = (await app.call({ action: 'overview' })).body.items[0].history;
  assert.deepEqual(trends.map(item => item.sampleCount), [3, 3]);
  assert.deepEqual(trends.map(item => item.daysToEmpty), [0.13, 0.13]);
  await app.dispose();
});

test('Ollama allowance is a limit and cannot trigger a balance alert', async () => {
  const parsed = await parsePlan('ollamaCloud', { included: { balance_usd: 20, allowance_usd: 5 } });
  const cached = { ...parsed, kind: 'plan', preset: 'ollamaCloud', provider: 'deepseek', checkedAt: new Date().toISOString() };
  const app = harness({
    config: { providers: { deepseek: { kind: 'plan', preset: 'ollamaCloud' } } },
    storage: memoryStorage({ deepseek: { result: cached } }),
  });
  const saved = await app.call({ action: 'saveAlert', provider: 'deepseek', alert: { balanceThreshold: 10, balanceUnit: 'USD' } });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.triggeredAlerts, []);
  const raised = await app.call({ action: 'saveAlert', provider: 'deepseek', alert: { balanceThreshold: 25, balanceUnit: 'USD' } });
  assert.deepEqual(raised.body.triggeredAlerts.map(item => item.label), ['余额']);
  await app.dispose();
});

test('alert thresholds are persisted and recalculated against the latest cached result', async () => {
  const cached = {
    kind: 'plan', preset: 'kimi', provider: 'deepseek', checkedAt: new Date().toISOString(),
    metrics: [{ key: 'planWindow', label: '5 小时窗口', value: 22, unit: '%' }],
  };
  const app = harness({
    config: {
      providers: { deepseek: { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' } },
    },
    storage: memoryStorage({ deepseek: { result: cached } }),
  });
  const saved = await app.call({ action: 'saveAlert', provider: 'deepseek', alert: { planPercent: 25 } });
  assert.deepEqual(saved.body.triggeredAlerts.map(item => item.kind), ['plan']);
  const read = await app.call({ action: 'read', provider: 'deepseek' });
  assert.equal(read.body.alert.planPercent, 25);
  assert.equal(read.body.triggeredAlerts[0].value, 22);
  await app.dispose();
});

test('a persisted cached result is shown on startup and survives a failed new query', async () => {
  const cached = {
    kind: 'plan', preset: 'kimi', provider: 'deepseek',
    metrics: [{ key: 'planWindow', label: '5 小时窗口', value: 32, unit: '%' }],
    checkedAt: '2026-01-02T03:04:05.000Z',
  };
  const storage = memoryStorage({ deepseek: { result: cached } });
  const app = harness({
    config: { providers: { deepseek: { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' } } },
    storage,
  });
  const first = await app.call({ action: 'overview' });
  assert.deepEqual(first.body.items[0].result, cached);
  const read = await app.call({ action: 'read', provider: 'deepseek' });
  assert.deepEqual(read.body.cached, cached);

  const failed = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(failed.status, 400);
  assert.equal(failed.body.error, 'missingCredential');
  const last = await app.call({ action: 'overview' });
  assert.deepEqual(last.body.items[0].result, cached);
  assert.deepEqual(storage.rows.get('deepseek'), { result: cached });
  await app.dispose();
});

test('a successful query replaces the persisted cache and saving config keeps the last result', async t => {
  const storage = memoryStorage();
  const app = harness({
    storage,
    credential: { ref: 'DEEPSEEK_API_KEY', value: 'sk-env-reuse' },
  });
  const network = stubHttps(t, call => ({
    is_available: true,
    balance_infos: [{ currency: 'CNY', total_balance: call === 1 ? 12.5 : 20 }],
  }));
  const query = { preset: 'deepseek', auth: 'bearer', ref: 'DEEPSEEK_API_KEY' };
  assert.equal((await app.call({ action: 'save', provider: 'deepseek', query })).status, 200);
  const first = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.result.metrics[0].value, 12.5);
  assert.equal(network.calls(), 1);
  assert.deepEqual(storage.rows.get('deepseek').result, first.body.result);
  assert.match(storage.rows.get('deepseek').sourceId, /^[a-f0-9]{64}$/);

  assert.equal((await app.call({ action: 'save', provider: 'deepseek', query })).status, 200);
  const saved = await app.call({ action: 'overview' });
  assert.deepEqual(saved.body.items[0].result, first.body.result, 'saving a query config does not erase its cached balance');

  const second = await app.call({ action: 'query', provider: 'deepseek' });
  assert.equal(second.status, 200, JSON.stringify(second.body));
  assert.equal(second.body.result.metrics[0].value, 20);
  assert.notEqual(second.body.result.checkedAt, first.body.result.checkedAt);
  assert.deepEqual(storage.rows.get('deepseek').result, second.body.result);
  assert.match(storage.rows.get('deepseek').sourceId, /^[a-f0-9]{64}$/);
  await app.dispose();

  const fresh = harness({ config: app.config, storage });
  const loaded = await fresh.call({ action: 'overview' });
  assert.deepEqual(loaded.body.items[0].result, second.body.result, 'a new plugin instance restores the last persisted result');
  const failed = await fresh.call({ action: 'query', provider: 'deepseek' });
  assert.equal(failed.status, 400);
  assert.equal(failed.body.error, 'missingCredential');
  const kept = await fresh.call({ action: 'overview' });
  assert.deepEqual(kept.body.items[0].result, second.body.result, 'a failed refresh keeps the previous cached result');
  await fresh.dispose();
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
    historyRetentionDays: 30,
    showUnconfigured: true,
    showUsagePill: true,
    showSidebarLauncher: true,
    budgets: { currency: 'CNY', daily: null, monthly: null },
    dockPosition: 'auto',
    sidebarCurrentProviderOnly: false,
    cardStyle: 'list',
    display: { fields: ['name', 'balance', 'h5', 'weekly', 'monthly', 'other'] },
  });
  const read = await app.call({ action: 'providers' });
  assert.deepEqual(read.body.settings, saved.body.settings);
});

test('streamed model usage is recorded once, priced without guessing and listed by the usage action', async () => {
  const storage = memoryStorage();
  const app = harness({ storage });
  assert.equal(app.streamHandlers.length, 1, 'the host llm/stream listener is registered');
  const empty = await app.call({ action: 'usage', range: '7d' });
  assert.equal(empty.status, 200);
  assert.equal(empty.body.usage.totals.today.calls, 0);
  assert.equal(empty.body.usage.days.length, 7);
  assert.equal(empty.body.usage.prices['deepseek-v4.1-flash'].peak.output, 1.2);
  assert.equal(empty.body.usage.providerNames.deepseek, 'DeepSeek');

  const handler = app.streamHandlers[0];
  async function * upstream() {
    yield { type: 'text', text: 'hello' };
    yield { type: 'usage', usage: { inputTokens: 1_000_000, outputTokens: 500_000, cacheReadTokens: 250_000 } };
  }
  const seen = [];
  for await (const chunk of handler(
    { provider: 'deepseek', model: 'deepseek-v4.1-flash-eco-1214', sessionId: 'session-a' },
    upstream,
  )) seen.push(chunk);
  assert.equal(seen.length, 2, 'every upstream chunk is passed through');
  assert.deepEqual(seen[0], { type: 'text', text: 'hello' });
  assert.equal(seen[1].type, 'usage');

  async function * unpriced() {
    yield { type: 'usage', usage: { inputTokens: 100, outputTokens: 7 } };
  }
  for await (const _ of handler(
    { provider: 'other', model: 'gpt-4.1', sessionId: 'session-b' },
    unpriced,
  )) { /* consume */ }
  async function * emptyUsage() {
    yield { type: 'text', text: 'no usage report' };
  }
  for await (const _ of handler({ provider: 'deepseek', model: 'deepseek-v4-pro' }, emptyUsage)) { /* consume */ }

  const after = await app.call({ action: 'usage', range: '7d' });
  assert.equal(after.status, 200);
  const usage = after.body.usage;
  assert.equal(usage.totals.today.calls, 2, 'only chunks carrying usage are a billable local call');
  assert.equal(usage.totals.today.pricedCalls, 1);
  assert.equal(usage.totals.today.unpricedCalls, 1);
  assert.equal(usage.totals.today.tokens, 1_750_000 + 107);
  assert.ok(usage.totals.today.costUsd > 0);
  assert.equal(usage.totals.today.costCny, Math.round(usage.totals.today.costUsd * 7.1 * 1e10) / 1e10);
  assert.equal(usage.models.length, 2);
  assert.equal(usage.models.find(item => item.model === 'gpt-4.1').unpricedCalls, 1);
  assert.equal(usage.sessions.find(item => item.sessionId === 'session-a').calls, 1);
  assert.equal(usage.last.sessionId, 'session-b', 'the last call follows recording order, while the empty stream adds none');
  const overview = await app.call({ action: 'overview' });
  assert.equal(overview.body.usageBrief.today.calls, 2);
  assert.equal(overview.body.usageBrief.day.calls, 2);
  assert.equal(overview.body.usageBrief.day.tokens, overview.body.usageBrief.today.tokens);
  assert.equal(overview.body.usageBrief.last.sessionId, 'session-b');

  await app.dispose();
  const restarted = harness({ storage });
  const restored = await restarted.call({ action: 'usage', range: '7d' });
  assert.equal(restored.body.usage.totals.today.calls, 2, 'the ledger survives a host restart');
  assert.equal(restored.body.usage.totals.today.tokens, 1_750_107);
  assert.equal(restored.body.usage.last.sessionId, 'session-b');
  await restarted.dispose();
});

test('usage recording stays off while quota querying is disabled and validates ranges', async () => {
  const app = harness({ config: { enabled: false }, storage: memoryStorage() });
  async function * upstream() {
    yield { type: 'usage', usage: { inputTokens: 50, outputTokens: 10 } };
  }
  for await (const _ of app.streamHandlers[0](
    { provider: 'deepseek', model: 'deepseek-v4.1-flash', sessionId: 'off' }, upstream,
  )) { /* consume */ }
  const disabled = await app.call({ action: 'usage', range: '7d' });
  assert.equal(disabled.body.usage.totals.today.calls, 0);
  assert.equal(disabled.status, 200);
  for (const range of [undefined, '7d', '30d', 'month', 'all']) {
    const accepted = await app.call({ action: 'usage', ...(range === undefined ? {} : { range }) });
    assert.equal(accepted.status, 200);
    assert.equal(accepted.body.usage.range, range ?? '7d');
  }
  const rejected = await app.call({ action: 'usage', range: '90d' });
  assert.equal(rejected.status, 400);
  assert.equal(rejected.body.error, 'invalidRequest');
  await app.dispose();
});

test('the usage pill preference is saved without changing the existing query settings', async () => {
  const app = harness();
  const hidden = await app.call({ action: 'saveSettings', showUsagePill: false });
  assert.equal(hidden.status, 200);
  assert.equal(hidden.body.settings.showUsagePill, false);
  assert.equal(hidden.body.settings.intervalMinutes, 30);
  assert.equal((await app.call({ action: 'providers' })).body.settings.showUsagePill, false);
  const kept = await app.call({ action: 'saveSettings', timeoutSeconds: 15 });
  assert.equal(kept.body.settings.showUsagePill, false, 'omitting the field preserves the saved choice');
  const shown = await app.call({ action: 'saveSettings', showUsagePill: true });
  assert.equal(shown.body.settings.showUsagePill, true);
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

test('sidebar launcher visibility persists and hiding it keeps the usage ledger readable', async () => {
  const app = harness();
  assert.equal((await app.call({ action: 'providers' })).body.settings.showSidebarLauncher, true);
  const saved = await app.call({ action: 'saveSettings', showSidebarLauncher: false });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.settings.showSidebarLauncher, false);
  assert.equal((await app.call({ action: 'overview' })).body.settings.showSidebarLauncher, false);
  const usage = await app.call({ action: 'usage', range: '7d' });
  assert.equal(usage.status, 200);
  assert.ok(usage.body.usage.totals);
  const restored = await app.call({ action: 'saveSettings', enabled: true });
  assert.equal(restored.body.settings.showSidebarLauncher, false, 'omitting the field preserves the saved choice');
  const shown = await app.call({ action: 'saveSettings', showSidebarLauncher: true });
  assert.equal(shown.body.settings.showSidebarLauncher, true);
});
