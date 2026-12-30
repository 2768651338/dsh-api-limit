import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { isAbsolute } from 'node:path';

import { metricsFor, normalizeQuery, selectPublicAddresses, assertNoCredentialEcho, QueryError } from '../providers.js';
import { normalizePlan, parsePlan, queryPlan } from '../plans.js';
import {
  parseArkCodingPlan, queryArkCodingPlan, queryDeepSeekHostAccount, queryHostCredits,
} from '../adapters.js';
import { createQianwenAuth, createQianwenService } from '../qianwen.js';
import { apply } from '../index.js';

const profile = process.env.DSH_PROFILE_DIR ?? 'E:/dsh/profiles/desktop';
const hasReact = existsSync(`${profile}/node_modules/react/package.json`);
const render = hasReact ? test : test.skip;
const profileRequire = hasReact ? createRequire(`${profile}/package.json`) : undefined;
let clientSeq = 0;

test('normalizeQuery supports raw and query auth and validates queryParam names and deepseekAccount constraints', () => {
  const base = { kind: 'api', preset: 'custom', url: 'https://quota.example.com/api/balance', unit: 'USD', paths: { remaining: '/data/balance' } };
  const raw = normalizeQuery({ ...base, auth: 'raw', ref: 'RAW_KEY' });
  assert.equal(raw.auth, 'raw');
  assert.deepEqual(raw.paths, { remaining: '/data/balance' });

  const q = normalizeQuery({ ...base, auth: 'query', ref: 'Q_KEY', queryParam: 'api_key' });
  assert.equal(q.queryParam, 'api_key');
  const defaultParam = normalizeQuery({ ...base, auth: 'query', ref: 'Q_KEY' });
  assert.equal(defaultParam.queryParam, 'key');

  for (const queryParam of ['1bad', 'a b', 'bad&x=1', 'x'.repeat(65)]) {
    assert.throws(() => normalizeQuery({ ...base, auth: 'query', ref: 'Q_KEY', queryParam }), /invalidQueryParam/);
  }
  assert.throws(() => normalizeQuery({ ...base, preset: 'custom', auth: 'cookie' }), /invalidAuth/);
  const hostQuery = normalizeQuery({ preset: 'deepseekAccount', auth: 'bearer', ref: 'X' });
  assert.deepEqual(hostQuery, { preset: 'deepseekAccount', auth: 'none', ref: '' });
});

test('selectPublicAddresses blocks private/mixed answers but allows HTTPS domain 198.18/15 fake-IP pools', () => {
  const allPublic = [{ address: '1.1.1.1', family: 4 }, { address: '104.18.2.115', family: 4 }];
  assert.deepEqual(selectPublicAddresses('https://api.example.com/x', allPublic), allPublic);

  const mixed = [{ address: '1.1.1.1', family: 4 }, { address: '127.0.0.1', family: 4 }];
  assert.deepEqual(selectPublicAddresses('https://api.example.com/x', mixed), []);

  const fakeIp = [{ address: '198.18.0.23', family: 4 }, { address: '198.19.1.9', family: 4 }];
  assert.deepEqual(selectPublicAddresses('https://api.example.com/x', fakeIp), fakeIp);
  assert.deepEqual(selectPublicAddresses('http://api.example.com/x', fakeIp), [], 'plain HTTP never gets fake-IP exception');
  assert.deepEqual(selectPublicAddresses('https://198.18.0.23/x', fakeIp), [], 'literal fake-IP URL is not a domain');
  assert.deepEqual(selectPublicAddresses('https://api.example.com/x', [
    { address: '198.18.0.23', family: 4 }, { address: '192.168.1.2', family: 4 },
  ]), [], 'mixed fake-IP plus LAN address rejected');
});

test('assertNoCredentialEcho catches raw, URI-encoded and form-encoded secrets in string fields only', () => {
  const secret = 'sk-live-secret+123/xyz';
  assert.doesNotThrow(() => assertNoCredentialEcho({ balance: 12345678, nested: [{ label: '余额' }] }, secret));
  assert.doesNotThrow(() => assertNoCredentialEcho({ note: 'short key in text' }, 'abc'), 'short strings are not treated as leaked secrets');
  for (const payload of [
    { plan: `套餐 ${secret}` },
    { data: { label: encodeURIComponent(secret) } },
    [{ text: `key=${new URLSearchParams({ key: secret }).toString().slice(4)}` }],
  ]) {
    assert.throws(() => assertNoCredentialEcho(payload, secret), error => error instanceof QueryError && error.code === 'credentialEcho');
  }
});

test('new balance and plan presets normalize and parse official-shaped responses', async () => {
  for (const preset of ['moonshot', 'moonshotGlobal', 'zhipuBalance', 'zaiBalance']) {
    const normalized = normalizeQuery({ preset, auth: 'bearer', ref: '' });
    assert.equal(normalized.preset, preset);
  }
  const moonshotCn = metricsFor(normalizeQuery({ preset: 'moonshot', auth: 'bearer' }), {
    data: { available_balance: 12.5, cash_balance: 10, voucher_balance: 2.5 },
  });
  assert.deepEqual(moonshotCn.metrics.map(m => [m.key, m.value, m.unit]),
    [['balance', 12.5, 'CNY'], ['topped_up_balance', 10, 'CNY'], ['granted_balance', 2.5, 'CNY']]);
  const zaiGlobalBalance = metricsFor(normalizeQuery({ preset: 'zaiBalance', auth: 'bearer' }), {
    data: { total_balance: 9.2, available_balance: 8.2, currency: 'USD' },
  });
  assert.deepEqual(zaiGlobalBalance.metrics.map(m => [m.key, m.value, m.unit]),
    [['balance', 9.2, 'USD'], ['remaining', 8.2, 'USD']]);
  assert.throws(() => metricsFor(normalizeQuery({ preset: 'moonshot', auth: 'bearer' }), { data: {} }),
    error => error.code === 'invalidResponse');

  const kimiManaged = await parsePlan('kimi', {
    data: {
      usages: {
        limit_5h: { used_ratio: 0.3, reset_time: '2026-12-30T10:00:00Z' },
        limit_7d: { used_ratio: 0.25, reset_time: '2026-12-31T00:00:00Z' },
        limit_month_total: { used_ratio: 0.1, reset_time: '2027-01-01T00:00:00Z' },
        limit_month_code: { used_ratio: 0.2 },
      },
    },
  });
  assert.deepEqual(kimiManaged.metrics.map(m => [m.label, m.value]), [['5 小时窗口', 70], ['每周窗口', 75], ['每月窗口', 90]]);

  const zaiGlobal = normalizePlan({ preset: 'zai', ref: 'ZAI_API_KEY' });
  assert.deepEqual(zaiGlobal, { kind: 'plan', preset: 'zai', ref: 'ZAI_API_KEY' });

  const ark = normalizePlan({ kind: 'plan', preset: 'arkCli', arkExecutable: process.execPath, arkProfile: 'personal_1' });
  assert.equal(ark.arkProfile, 'personal_1');
  assert.ok(isAbsolute(ark.arkExecutable));
  assert.throws(() => normalizePlan({ kind: 'plan', preset: 'arkCli', arkExecutable: 'arkcli.cmd', arkProfile: 'p1' }), /arkCliNativeRequired/);
  assert.throws(() => normalizePlan({ kind: 'plan', preset: 'arkCli', arkExecutable: process.execPath, arkProfile: '../bad' }), /arkCliNotConfigured/);

  const qwen = normalizePlan({ kind: 'plan', preset: 'qianwen' });
  assert.equal(qwen.ref, 'API_LIMIT_QIANWEN_AUTH');
  const hostPlan = normalizePlan({ kind: 'plan', preset: 'hostCredits' });
  assert.equal(hostPlan.ref, '');

  // Real native binary on Windows (node.exe, MZ header) executes without shell and rejects non-JSON output cleanly.
  await assert.rejects(
    queryArkCodingPlan({ arkExecutable: process.execPath, arkProfile: 'p1' }, { timeoutMs: 5000 }),
    error => error instanceof QueryError && ['arkCliQueryFailed', 'invalidResponse'].includes(error.code),
  );
});

test('parseArkCodingPlan accepts only personal coding-plan windows and maps remaining percentages', () => {
  const result = parseArkCodingPlan({
    viewer: { profile: 'my-plan', tenant: 'volc', name: 'private identity' },
    items: [{
      product: 'coding-plan', subscribed: true, edition: 'personal',
      periods: [
        { label: 'monthly', percent: 12.34, reset_at: '2027-01-01T00:00:00Z' },
        { label: 'session', percent: 20, reset_at: '2026-12-30T10:00:00+08:00' },
        { label: 'weekly', percent: 50 },
      ],
    }],
  }, 'my-plan');
  assert.deepEqual(result.metrics.map(m => [m.label, m.value]), [['5 小时窗口', 80], ['每周窗口', 50], ['每月窗口', 87.66]]);
  assert.ok(!JSON.stringify(result).includes('private identity'));

  assert.throws(() => parseArkCodingPlan({ viewer: { profile: 'other', tenant: 'volc' }, items: [] }, 'my-plan'), /invalidResponse/);
  assert.throws(() => parseArkCodingPlan({
    viewer: { profile: 'my-plan', tenant: 'volc' },
    items: [{ product: 'coding-plan', subscribed: false, periods: [] }],
  }, 'my-plan'), error => error.code === 'arkCliNoSubscription');
});

test('host DeepSeek account reader covers signed-out, unsupported and multi-currency wallet paths', async () => {
  const meta = { version: '0.3.0', locale: 'zh-CN', timezoneOffsetSeconds: 28800 };
  await assert.rejects(queryDeepSeekHostAccount(() => undefined, meta), e => e.code === 'deepseekAccountUnsupported');
  await assert.rejects(queryDeepSeekHostAccount(() => ({
    async getState() { return { status: 'signed-out' }; },
    async getBalance() { return null; },
  }), meta), e => e.code === 'deepseekAccountSignedOut');

  const service = {
    async getState() { return { status: 'credential-stored' }; },
    async getBalance(receivedMeta) {
      assert.equal(receivedMeta.locale, 'zh-CN');
      return {
        status: 'ready',
        value: [{ currency: 'CNY', balance: 10.5 }, { currency: 'USD', balance: 2 }],
        bonusWallets: [{ currency: 'CNY', balance: 1.5 }, { currency: 'USD', balance: 0.25 }],
      };
    },
  };
  const result = await queryDeepSeekHostAccount(() => service, meta);
  const balances = result.metrics.filter(m => m.key === 'balance');
  assert.deepEqual(balances.map(m => [m.value, m.unit]), [[12, 'CNY'], [2.25, 'USD']], 'currencies never summed together');
});

test('host creditBalance reader shows active packages, skips stale/errored accounts and never fakes zero', async () => {
  await assert.rejects(queryHostCredits(undefined, 'p1'), e => e.code === 'hostCreditsUnsupported');
  const result = await queryHostCredits({
    async creditsBalances(id) {
      assert.equal(id, 'relay-a');
      return {
        accounts: [
          {
            nickname: '主号', balance: {
              packages: [
                { name: '季度包', total: 100, used: 25, remaining: 75, active: true, expiredTime: '2027-02-01T00:00:00Z' },
                { name: '过期包', total: 50, used: 40, remaining: 0, active: false },
              ],
            },
          },
          { nickname: '异常号', error: 'token expired', balance: { total: 999 } },
        ],
      };
    },
  }, 'relay-a');
  const active = result.metrics.find(m => m.key === 'planWindow');
  assert.equal(active.value, 75);
  assert.equal(active.label, '主号 · 季度包');
  const expiredNote = result.metrics.find(m => m.label.includes('已过期'));
  assert.ok(expiredNote && expiredNote.key === 'note');
  assert.equal(result.partial, true);
  assert.ok(!JSON.stringify(result).includes('token expired'), 'host error text not leaked');

  await assert.rejects(queryHostCredits({
    async creditsBalances() { return { accounts: [{ error: 'bad credential' }] }; },
  }, 'relay-a'), e => e.code === 'hostCreditsUnavailable');
});

test('createQianwenAuth keeps PKCE verifier server-side and rejects non-official verification origins', async () => {
  const auth = createQianwenAuth({
    fetchImpl: async (url, init) => {
      assert.equal(init.method, 'POST');
      assert.ok(String(url).startsWith('https://t.qianwenai.com/cli/device/code?'));
      assert.ok(!init.body, 'device code request carries no body');
      return new Response(JSON.stringify({
        Success: true,
        Data: {
          Token: 'device-token', VerificationUrl: 'https://evil.example.com/phish',
          ExpiresIn: 300, Interval: 5,
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  await assert.rejects(auth.start(), e => e.code === 'qianwenInvalidResponse');
  assert.equal(auth.pending(), null, 'failed start leaves no pending flow');
});

test('createQianwenService lifecycle stores credentials, reports safe statuses and removes only local state', async () => {
  const store = new Map();
  const credentials = {
    async describe(ref) { return { configured: store.has(ref), writable: true }; },
    async resolve(ref) { return store.has(ref) ? { value: store.get(ref) } : undefined; },
    async set(ref, value) { store.set(ref, value); },
    async unset(ref) { store.delete(ref); },
  };
  let polls = 0;
  const fakeAuth = {
    pending() { return null; },
    async start() { return { verificationUrl: 'https://account.qianwenai.com/verify?code=abc', expiresIn: 300, interval: 5 }; },
    async poll() {
      polls += 1;
      if (polls === 1) return { status: 'pending' };
      return { status: 'complete', credential: { accessToken: 'at-secret-token', expiresAt: '2027-01-01T00:00:00Z' } };
    },
    cancel() {},
  };
  const service = createQianwenService({ credentials, auth: fakeAuth });
  assert.equal((await service.run('status')).configured, false);
  const started = await service.run('start');
  assert.equal(started.status, 'pending');
  assert.ok(started.verificationUrl.startsWith('https://account.qianwenai.com/'));
  assert.equal((await service.run('poll')).status, 'pending');
  const connected = await service.run('poll');
  assert.equal(connected.status, 'connected');
  assert.ok(!JSON.stringify(connected).includes('at-secret-token'), 'token never returned to browser');
  assert.ok(JSON.stringify(await service.run('status')).includes('2027-01-01'));
  assert.ok(!JSON.stringify(await service.run('status')).includes('at-secret-token'));
  assert.equal((await service.run('disconnect')).status, 'disconnected');
  assert.equal(store.size, 0);
});

test('index.js host actions cover budgets, month/day usage, exports, qianwen status and real credential echo protection', async () => {
  const store = new Map();
  const tables = { days: new Map(), meta: new Map(), results: new Map(), snapshots: new Map() };
  const storage = {
    async open(spec) {
      const domainMap = spec.name === 'dsh_api_limit_usage' ? tables
        : spec.name === 'dsh_api_limit_cache' ? { results: tables.results } : { snapshots: tables.snapshots };
      return {
        table(name) {
          const map = domainMap[name];
          return {
            *entries() { for (const [k, v] of map) yield [k, structuredClone(v)]; },
            async put(k, v) { map.set(k, structuredClone(spec.tables[name].valueSchema.parse(v))); },
            async delete(k) { map.delete(k); },
          };
        },
        async close() {},
      };
    },
  };
  let handler;
  let disposed;
  const config = { enabled: true };
  const logs = [];
  const ctx = {
    fiber: { entry: { id: 'api-limit' } },
    logger: () => ({ info: (...args) => logs.push(['info', ...args]), warn: (...args) => logs.push(['warn', ...args]) }),
    connection: { fetch: { register(spec) { handler = spec.fetch; return () => {}; } } },
    configEditor: { async edit(entry, mutate) { Object.assign(config, mutate({ ...config }, undefined)); } },
    credentials: {
      async resolve(ref) { return store.has(ref) ? { value: store.get(ref) } : undefined; },
      async describe(ref) { return { configured: store.has(ref), writable: true }; },
      async set(ref, v) { store.set(ref, v); },
      async unset(ref) { store.delete(ref); },
    },
    llm: {
      listProviders() { return [{ id: 'p1', name: 'Provider One' }, { id: 'deepseek-account', name: 'DeepSeek Account' }]; },
      listConfigurableProviders() { return []; },
      listModels() { return []; },
    },
    storageDomain: storage,
    get(name) {
      if (name === 'storageDomain') return storage;
      if (name === 'creditBalance') return undefined;
      if (name === 'deepseekAccount') return { async getState() { return { status: 'signed-out' }; }, async getBalance() { return null; } };
      return undefined;
    },
    effect(fn) { const clean = fn(); if (typeof clean === 'function') disposed = clean; },
    on() { return () => {}; },
  };
  apply(ctx, { enabled: true });
  const call = async body => {
    const response = await handler(new Request('http://127.0.0.1/api/dsh-api-limit', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-dsh-api-limit': '1' }, body: JSON.stringify(body),
    }));
    return { status: response.status, body: await response.json() };
  };
  await new Promise(resolve => setTimeout(resolve, 30));

  const savedBudget = await call({ action: 'saveSettings', budgets: { currency: 'USD', daily: 1, monthly: 20 } });
  assert.equal(savedBudget.status, 200);
  assert.equal(savedBudget.body.settings.budgets.daily, 1);
  const badBudget = await call({ action: 'saveSettings', budgets: { currency: 'USD', daily: -5 } });
  assert.equal(badBudget.status, 400);
  assert.equal(badBudget.body.error, 'invalidBudget');

  assert.equal((await call({ action: 'usageMonth', month: '2026-12' })).status, 200);
  assert.equal((await call({ action: 'usageMonth', month: 'bad' })).status, 400);
  assert.equal((await call({ action: 'usageDay', date: '2026-02-30' })).status, 400);
  assert.equal((await call({ action: 'usageDay', date: '2026-12-22' })).status, 200);

  const daily = await call({ action: 'exportUsage', format: 'dailyCsv' });
  assert.equal(daily.status, 200);
  assert.ok(daily.body.download.filename.startsWith('dsh-api-limit-'));
  const jsonExport = await call({ action: 'exportUsage', format: 'json' });
  assert.equal(jsonExport.body.download.schemaVersion, '1.0.0');

  const qStatus = await call({ action: 'qianwenAuth', op: 'status' });
  assert.equal(qStatus.body.auth.configured, false);
  assert.equal(store.size, 0, 'status action never writes credentials');
  const loggedMessages = logs.map(entry => String(entry[1])).join('\n');
  assert.match(loggedMessages, /Usage export generated \(%s, range=%s, days=%d, sessions=%d\)/);
  assert.match(loggedMessages, /Global settings updated \(budget currency=%s, daily=%s, monthly=%s, sidebarLauncher=%s\)/);

  // Explicitly query host account preset: signed-out host service returns a precise error and caches nothing.
  await call({ action: 'save', provider: 'deepseek-account', query: { kind: 'api', preset: 'deepseekAccount', auth: 'none' } });
  const accountQuery = await call({ action: 'query', provider: 'deepseek-account' });
  assert.equal(accountQuery.status, 400);
  assert.equal(accountQuery.body.error, 'deepseekAccountSignedOut');

  if (typeof disposed === 'function') await disposed();
});

render('client helpers format Chinese/international token units with boundary promotion and accessible full labels', async () => {
  let definition;
  globalThis.window = { __ModuleLoader__: { load(value) { definition = value; } } };
  await import(`../client.js?unit-test=${Date.now()}-${++clientSeq}`);
  const react = profileRequire('react');
  const mod = definition.factory(id => {
    if (id === 'react') return react;
    if (id === 'react-dom') return profileRequire('react-dom');
    throw new Error(`unexpected ${id}`);
  });
  const t = mod.__testing;
  assert.equal(t.formatTokenCount(12_345, 'chinese'), '1.23万');
  assert.equal(t.formatTokenCount(1_000_000, 'chinese'), '1百万');
  assert.equal(t.formatTokenCount(10_000_000, 'chinese'), '1千万');
  assert.equal(t.formatTokenCount(123_456_789, 'chinese'), '1.23亿');
  assert.equal(t.formatTokenCount(1_000_000_000_000, 'chinese'), '1万亿');
  assert.equal(t.formatTokenCount(12_345, 'international'), '12.35K');
  assert.equal(t.formatTokenCount(999_999, 'international'), '1M');
  assert.equal(t.formatTokenCount(-1, 'chinese'), '—');
  assert.equal(t.formatTokenCount(NaN), '—');
  assert.equal(t.formatTokenCount(0), '0');

  const { renderToStaticMarkup } = profileRequire('react-dom/server');
  const markup = renderToStaticMarkup(react.createElement(t.TokenCount, { value: 123_456_789, unit: 'chinese' }));
  assert.match(markup, /title="123,456,789 Token"/);
  assert.match(markup, /tabindex="0"/);

  assert.equal(t.shiftMonth('2026-01', -1), '2025-12');
  assert.equal(t.shiftMonth('2026-12', 1), '2027-01');
  assert.equal(t.formatResetCountdown(Date.parse('2026-12-30T06:00:00Z'), Date.parse('2026-12-30T04:00:00Z')), '2 小时后重置');
  assert.equal(t.formatResetCountdown('2026-12-30T03:00:00Z', Date.parse('2026-12-30T04:00:00Z')), '已到重置时间');
  assert.equal(t.isPeakMinute(Date.parse('2026-12-22T02:00:00Z')), true);
  assert.equal(t.isPeakMinute(Date.parse('2026-12-26T02:00:00Z')), false);
  const win = t.tariffWindow(Date.parse('2026-12-22T04:00:00Z')); // 12:00 lunch trough -> next peak 14:00
  assert.equal(win.peak, false);
  assert.equal(win.nextLabel, '峰时');
  assert.equal(win.remainingMs, 2 * 3_600_000);
});

render('follow-current-session selection state machine keeps manual choice and never guesses sibling routes', async () => {
  let definition;
  globalThis.window = { __ModuleLoader__: { load(value) { definition = value; } } };
  await import(`../client.js?follow-test=${Date.now()}-${++clientSeq}`);
  const mod = definition.factory(id => id === 'react' ? profileRequire('react') : profileRequire('react-dom'));
  const { resolveAccountSelection } = mod.__testing;
  const items = [{ provider: 'deepseek' }, { provider: 'relay-b' }];
  const base = { items, manualProvider: 'relay-b' };

  const off = resolveAccountSelection({ ...base, follow: false, routeStatus: 'ready', routeProvider: 'deepseek' });
  assert.equal(off.selected, 'relay-b', 'disabled follow keeps manual provider');

  const following = resolveAccountSelection({ ...base, follow: true, routeStatus: 'ready', routeProvider: 'deepseek' });
  assert.equal(following.selected, 'deepseek');
  assert.equal(following.followStatus, 'ready');

  const unmatched = resolveAccountSelection({ ...base, follow: true, routeStatus: 'ready', routeProvider: 'deepseek-cn-team' });
  assert.equal(unmatched.selected, 'relay-b', 'similar prefix route is not treated as exact match');
  assert.equal(unmatched.followStatus, 'unmatched');

  const loading = resolveAccountSelection({ ...base, follow: true, routeStatus: 'loading', routeProvider: '' });
  assert.equal(loading.selected, 'relay-b');
  assert.equal(loading.followStatus, 'loading');
});
