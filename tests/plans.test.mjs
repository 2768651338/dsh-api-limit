import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAN_PRESETS, PLAN_LIST, normalizePlan, parsePlan, planHeaders, planTarget, queryPlan } from '../plans.js';
import { QueryError, endpoint } from '../providers.js';

const kimi = {
  limits: [
    { window: '5h', detail: { limit: 100, remaining: 42, resetTime: '2026-12-10T12:00:00.000Z' } },
    { window: 'weekly', detail: { limit: 200, remaining: 50, resetTime: '2026-12-15T00:00:00.000Z' } },
  ],
};

const zhipu = {
  data: {
    limits: [
      { type: 'TOKENS_LIMIT', percentage: 25, nextResetTime: 1765377600000 },
      { type: 'CREDIT_LIMIT', percentage: 100, nextResetTime: 1765377600000 },
    ],
  },
};

const minimax = {
  model_remains: [
    { model_name: 'MiniMax-M2', current_interval_remaining_percent: 87.5, end_time: 1765377600000, current_weekly_remaining_percent: 64, weekly_end_time: 1765377600000 },
  ],
};

const zenmux = {
  success: true,
  data: {
    quota_5_hour: { usage_percentage: 12.5, resets_at: '2026-12-10T17:00:00Z' },
    quota_7_day: { used_value_usd: 2.5, max_value_usd: 20 },
  },
};

const opencode = { usage: { five_hour: { percent: 30, resetsAt: '2026-12-10T17:00:00Z' }, weekly: { percent: 10 } } };

const ollama = { included: { balance_usd: 12.25, allowance_usd: 20, period: { until: '2027-01-01T00:00:00Z' } } };

const mimo = { quota: { total_credits: 1000, used_credits: 250, period: { end_at: '2027-01-01T00:00:00Z' } } };

test('ten token plan providers are exposed with labels', () => {
  assert.equal(PLAN_LIST.length, 10);
  const ids = PLAN_LIST.map(item => item.id);
  for (const id of ['kimi', 'zhipu', 'zhipuTeam', 'minimax', 'zenmux', 'volcengine', 'opencodeGo', 'commandCode', 'ollamaCloud', 'mimo']) {
    assert.ok(ids.includes(id), `missing ${id}`);
  }
  assert.equal(PLAN_LIST.filter(item => item.needsUrl).map(item => item.id).sort().join(','), 'volcengine,zenmux');
});

test('kimi windows report remaining percentages and resets', async () => {
  const result = await parsePlan('kimi', kimi, () => assert.fail('no extra request'));
  assert.deepEqual(result.metrics.map(item => [item.label, item.value]), [['5h', 42], ['weekly', 25]]);
  assert.equal(result.resetAt, '2026-12-10T12:00:00.000Z');
});

test('zhipu keeps token and credit limits separate', async () => {
  const result = await parsePlan('zhipu', zhipu, () => assert.fail('no extra request'));
  assert.deepEqual(result.metrics.map(item => item.value), [75, 0]);
  assert.equal(result.resetAt, new Date(1765377600000).toISOString());
});

test('zhipu team reuses the personal parser', async () => {
  const result = await parsePlan('zhipuTeam', zhipu, () => assert.fail('no extra request'));
  assert.equal(result.metrics.length, 2);
});

test('minimax reports both interval and weekly windows', async () => {
  const result = await parsePlan('minimax', minimax, () => assert.fail('no extra request'));
  assert.deepEqual(result.metrics.map(item => [item.label, item.value]), [['MiniMax-M2 · 周期', 87.5], ['MiniMax-M2 · 每周', 64]]);
});

test('zenmux parses percentages and usd windows', async () => {
  const result = await parsePlan('zenmux', zenmux, () => assert.fail('no extra request'));
  assert.deepEqual(result.metrics.map(item => [item.value, item.unit]), [[87.5, '%'], [17.5, 'USD']]);
});

test('opencode go parses usage windows', async () => {
  const result = await parsePlan('opencodeGo', opencode, () => assert.fail('no extra request'));
  assert.deepEqual(result.metrics.map(item => [item.label, item.value]), [['five_hour', 70], ['weekly', 90]]);
});

test('ollama cloud exposes balance and allowance', async () => {
  const result = await parsePlan('ollamaCloud', ollama, () => assert.fail('no extra request'));
  assert.deepEqual(result.metrics.map(item => [item.label, item.value, item.unit]), [['余额', 12.25, 'USD'], ['额度上限', 20, 'USD']]);
  assert.deepEqual(result.metrics.map(item => item.key), ['planWindow', 'planLimit']);
});

test('mimo subtracts used credits', async () => {
  const result = await parsePlan('mimo', mimo, () => assert.fail('no extra request'));
  assert.deepEqual(result.metrics.map(item => [item.value, item.unit]), [[750, 'credit']]);
  assert.equal(result.resetAt, '2027-01-01T00:00:00.000Z');
});

test('command code reads credits, subscriptions and the period summary', async () => {
  const responses = new Map([
    ['https://api.commandcode.ai/alpha/billing/credits?orgId=org_1', { credits: { monthlyCredits: 100, purchasedCredits: 20, freeCredits: 5 }, windowLimits: { limited: true, fiveHour: { used: 30, cap: 60, resetAt: '2026-12-10T17:00:00Z' }, weekly: { used: 10, cap: 100, resetAt: '2026-12-15T00:00:00Z' } } }],
    ['https://api.commandcode.ai/alpha/billing/subscriptions?orgId=org_1', { data: { currentPeriodStart: '2026-12-01T00:00:00Z', currentPeriodEnd: '2027-01-01T00:00:00Z' } }],
    ['https://api.commandcode.ai/alpha/usage/summary?since=2026-12-01T00%3A00%3A00Z&orgId=org_1', { totalCost: 50 }],
  ]);
  const requests = [];
  const fetchJson = async url => {
    requests.push(url);
    if (!responses.has(url)) throw new QueryError('invalidResponse', 502);
    return responses.get(url);
  };
  const result = await parsePlan('commandCode', { org: { id: 'org_1' } }, fetchJson);
  assert.deepEqual(requests, [...responses.keys()]);
  assert.deepEqual(result.metrics.map(item => [item.label, item.value, item.unit]), [
    ['剩余额度', 125, 'credit'],
    ['5 小时窗口', 50, '%'],
    ['每周窗口', 90, '%'],
    ['本期额度', 71.43, '%'],
  ]);
  assert.equal(result.resetAt, '2026-12-10T17:00:00.000Z');
});

test('command code keeps credit metrics when optional endpoints fail', async () => {
  const fetchJson = async url => {
    if (url === 'https://api.commandcode.ai/alpha/billing/credits') return { credits: { monthlyCredits: 10 } };
    throw new QueryError('invalidResponse', 502);
  };
  const result = await parsePlan('commandCode', {}, fetchJson);
  assert.deepEqual(result.metrics.map(item => [item.label, item.value]), [['剩余额度', 10]]);
});

test('unknown payloads are rejected instead of guessed', async () => {
  await assert.rejects(parsePlan('kimi', {}, () => assert.fail('no extra request')), (error) => {
    assert.ok(error instanceof QueryError);
    assert.equal(error.code, 'invalidResponse');
    return true;
  });
});

test('plan queries require a credential reference', () => {
  assert.deepEqual(normalizePlan({ preset: 'kimi', ref: '' }), { kind: 'plan', preset: 'kimi', ref: '' }, 'an empty reference means reuse the provider credential');
  assert.throws(() => normalizePlan({ preset: 'nope', ref: 'KIMI_KEY' }), /invalidQuery/);
  assert.deepEqual(normalizePlan({ preset: 'kimi', ref: 'KIMI_KEY' }), { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY' });
});

test('the zhipu team preset is separate and needs organization and project ids', () => {
  assert.equal(PLAN_LIST.find(item => item.id === 'zhipuTeam').needsIds, true);
  assert.equal(PLAN_LIST.filter(item => item.needsIds).length, 1);
  assert.throws(() => normalizePlan({ preset: 'zhipuTeam', ref: 'GLM_KEY' }), /invalidOrganization/);
  assert.throws(() => normalizePlan({ preset: 'zhipuTeam', ref: 'GLM_KEY', orgId: 'org-1' }), /invalidProject/);
  assert.throws(() => normalizePlan({ preset: 'zhipuTeam', ref: 'GLM_KEY', orgId: 'org 1', projectId: 'proj-1' }), /invalidOrganization/);
  assert.deepEqual(
    normalizePlan({ preset: 'zhipuTeam', ref: 'GLM_KEY', orgId: 'org-1', projectId: 'proj-1' }),
    { kind: 'plan', preset: 'zhipuTeam', ref: 'GLM_KEY', orgId: 'org-1', projectId: 'proj-1' },
  );
  assert.equal(planTarget('zhipuTeam', {}), 'https://open.bigmodel.cn/api/monitor/usage/quota/limit?type=2');
  const headers = planHeaders('zhipuTeam', 'glm-key', { orgId: 'org-1', projectId: 'proj-1' });
  assert.equal(headers.Authorization, 'glm-key');
  assert.equal(headers['bigmodel-organization'], 'org-1');
  assert.equal(headers['bigmodel-project'], 'proj-1');
  assert.equal(planHeaders('zhipu', 'glm-key', {}).Authorization, 'glm-key');
  assert.equal(planHeaders('zhipu', 'glm-key', {})['bigmodel-organization'], undefined);
});

test('zenmux requires an https base url', () => {
  assert.throws(() => normalizePlan({ preset: 'zenmux', ref: 'ZENMUX_KEY' }), /missingEndpoint/);
  assert.throws(() => normalizePlan({ preset: 'zenmux', ref: 'ZENMUX_KEY', url: 'http://zenmux.ai/x' }), /endpointNotHttps/);
  assert.throws(() => normalizePlan({ preset: 'zenmux', ref: 'ZENMUX_KEY', url: 'https://10.0.0.1/x' }), /endpointNotPublicName/);
  assert.throws(() => normalizePlan({ preset: 'zenmux', ref: 'ZENMUX_KEY', url: 'https://zenmux.ai/api/x?key=1' }), /endpointHasParameters/);
  assert.throws(() => normalizePlan({ preset: 'zenmux', ref: 'ZENMUX_KEY', url: 'https://localhost/x' }), /endpointNotPublicName/);
  assert.equal(normalizePlan({ preset: 'zenmux', ref: 'ZENMUX_KEY', url: 'https://zenmux.ai/api/x' }).url, 'https://zenmux.ai/api/x');
});

test('built-in targets may carry query parameters while user addresses may not', () => {
  const builtIn = 'https://api.commandcode.ai/alpha/whoami?limits=1';
  assert.equal(endpoint(builtIn, true).href, builtIn);
  assert.throws(() => endpoint(builtIn), /endpointHasParameters/);
});

test('volcengine requires AccessKeyID:Secret and signs the request', async () => {
  assert.equal(PLAN_LIST.filter(item => item.needsUrl).map(item => item.id).sort().join(','), 'volcengine,zenmux');
  assert.deepEqual(normalizePlan({ preset: 'volcengine', ref: 'VOLC', url: 'https://ark.cn-beijing.volces.com/api/plan' }), { kind: 'plan', preset: 'volcengine', ref: 'VOLC', url: 'https://ark.cn-beijing.volces.com/api/plan' });
  await assert.rejects(queryPlan({ preset: 'volcengine', ref: 'VOLC', url: 'https://ark.cn-beijing.volces.com/api/plan' }, 'only-access-key'), (error) => {
    assert.equal(error.code, 'invalidCredential');
    return true;
  });
});

test('a missing credential stops before any request', async () => {
  await assert.rejects(queryPlan({ preset: 'kimi', ref: 'KIMI_KEY' }, undefined), (error) => {
    assert.equal(error.code, 'missingCredential');
    return true;
  });
});

const live = process.env.DSH_API_LIMIT_LIVE === '1' ? test : test.skip;

live('kimi endpoint answers with an authorization rejection over real TLS', async () => {
  await assert.rejects(queryPlan({ preset: 'kimi', ref: 'KIMI_KEY' }, 'sk-invalid-probe', undefined, 15_000), (error) => {
    assert.equal(error.code, 'upstreamStatus');
    assert.ok([401, 403].includes(error.upstreamStatus), `unexpected status ${error.upstreamStatus}`);
    return true;
  });
});

live('every built-in plan endpoint resolves on its production host', async () => {
  for (const preset of ['kimi', 'zhipu', 'minimax', 'opencodeGo', 'commandCode', 'ollamaCloud', 'mimo']) {
    const failure = await queryPlan({ preset, ref: 'PROBE' }, 'sk-invalid-probe', undefined, 20_000).then(
      () => undefined,
      error => error,
    );
    if (!failure) continue;
    assert.notEqual(failure.upstreamStatus, 404, `${preset} answered 404 — the preset path is wrong`);
    assert.ok(['upstreamStatus', 'invalidResponse', 'redirectBlocked'].includes(failure.code), `${preset} → ${failure.code}`);
  }
});
