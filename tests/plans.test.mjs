import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAN_PRESETS, PLAN_LIST, normalizePlan, parseOpenDesignPreflight, parsePlan, planHeaders, planTarget, queryPlan, selectOpenDesignWorkspace } from '../plans.js';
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

const openDesign = {
  schemaVersion: 1,
  workspaceId: 'ws_1',
  workspaceMemberId: 'member_1',
  generatedAt: '2026-12-22T10:00:00Z',
  codingPlan: {
    workspaceId: 'ws_1',
    generatedAt: '2026-12-22T10:00:00Z',
    eligible: true,
    tier: 'pro',
    windows: [
      {
        policyId: 'weekly', durationSeconds: 604800, resetMode: 'activity_triggered',
        usedCredits: '7500000000000000000000', remainingCredits: '2500000000000000000000',
        limitCredits: '10000000000000000000000', windowStart: null, resetsAt: '2026-12-29T00:00:00Z',
      },
      {
        policyId: '5h', durationSeconds: 18000, resetMode: 'activity_triggered',
        usedCredits: '3333333333333333333333', remainingCredits: '6666666666666666666667',
        limitCredits: '10000000000000000000000', windowStart: null, resetsAt: null,
      },
    ],
  },
};

test('fifteen token plan providers are exposed with labels', () => {
  assert.equal(PLAN_LIST.length, 15);
  const ids = PLAN_LIST.map(item => item.id);
  for (const id of ['kimi', 'zai', 'zhipu', 'zhipuTeam', 'minimax', 'zenmux', 'volcengine', 'opencodeGo', 'commandCode', 'ollamaCloud', 'mimo', 'openDesign', 'qianwen', 'arkCli', 'hostCredits']) {
    assert.ok(ids.includes(id), `missing ${id}`);
  }
  assert.equal(PLAN_LIST.filter(item => item.needsUrl).map(item => item.id).sort().join(','), 'volcengine,zenmux');
  assert.equal(PLAN_LIST.filter(item => item.needsWorkspace).map(item => item.id).join(','), 'openDesign');
  assert.deepEqual(PLAN_LIST.filter(item => item.noCredential).map(item => item.id), ['qianwen', 'arkCli', 'hostCredits']);
});

test('openDesign reports remaining credits for every independent window in duration order', async () => {
  const result = await parsePlan('openDesign', openDesign, () => assert.fail('no extra request'), { workspaceId: 'ws_1' });
  assert.deepEqual(result.metrics.map(item => [item.key, item.label, item.value, item.unit, item.scope, item.resetAt]), [
    ['planWindow', '5 小时窗口', 66.666, '%', 'plan', undefined],
    ['planWindow', '7 天窗口', 25, '%', 'plan', '2026-12-29T00:00:00.000Z'],
  ]);
  assert.equal(result.resetAt, '2026-12-29T00:00:00.000Z');
});

test('openDesign unwraps the control-plane preflight envelope', async () => {
  const result = await parsePlan('openDesign', { preflight: openDesign }, () => assert.fail('no extra request'), { workspaceId: 'ws_1' });
  assert.deepEqual(result.metrics.map(item => item.value), [66.666, 25]);
  assert.equal(result.resetAt, '2026-12-29T00:00:00.000Z');
  await assert.rejects(parsePlan('openDesign', { preflight: null }, () => {}, { workspaceId: 'ws_1' }), /invalidResponse/);
});

test('openDesign accepts a body without redundant workspace ids and labels non-day windows', () => {
  const payload = {
    eligible: true,
    windows: [
      { policyId: 'long', durationSeconds: 129600, usedCredits: '2', remainingCredits: '2', limitCredits: '4', resetsAt: null },
      { policyId: 'exact', durationSeconds: 3600, usedCredits: '0', remainingCredits: '3', limitCredits: '3' },
      { policyId: 'short', durationSeconds: 90, usedCredits: '0', remainingCredits: '1', limitCredits: '1' },
    ],
  };
  const result = parseOpenDesignPreflight(payload, 'ws_1');
  assert.deepEqual(result.metrics.map(item => [item.label, item.value]), [['90 秒窗口', 100], ['1 小时窗口', 100], ['36 小时窗口', 50]]);
});

test('openDesign distinguishes an inactive plan from malformed quota evidence', async () => {
  const inactive = { ...openDesign, codingPlan: { ...openDesign.codingPlan, eligible: false, tier: null, windows: [] } };
  await assert.rejects(parsePlan('openDesign', inactive, () => {}, { workspaceId: 'ws_1' }), /noActivePlan/);
  await assert.rejects(parsePlan('openDesign', { ...openDesign, workspaceId: 'other' }, () => {}, { workspaceId: 'ws_1' }), /invalidResponse/);
  const overLimit = { ...openDesign, codingPlan: { ...openDesign.codingPlan, windows: [{ ...openDesign.codingPlan.windows[0], remainingCredits: '10000000000000000000001' }] } };
  await assert.rejects(parsePlan('openDesign', overLimit, () => {}, { workspaceId: 'ws_1' }), /invalidResponse/);
  await assert.rejects(parsePlan('openDesign', { ...openDesign, codingPlan: { ...openDesign.codingPlan, eligible: false } }, () => {}, { workspaceId: 'ws_1' }), /invalidResponse/);
});

test('openDesign reports remainingCredits directly when extension counters are non-additive', async () => {
  const adjusted = { ...openDesign, codingPlan: { ...openDesign.codingPlan, windows: [{ ...openDesign.codingPlan.windows[0], remainingCredits: '2000000000000000000000' }] } };
  const result = await parsePlan('openDesign', adjusted, () => {}, { workspaceId: 'ws_1' });
  assert.equal(result.metrics[0].value, 20);
});

test('openDesign uses a dedicated control-plane credential and optional workspace', () => {
  assert.equal(PLAN_PRESETS.openDesign.auth, 'controlKey');
  assert.deepEqual(normalizePlan({ preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY', workspaceId: ' ws_1 ' }), {
    kind: 'plan', preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY', workspaceId: 'ws_1',
  });
  assert.deepEqual(normalizePlan({ preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY' }), {
    kind: 'plan', preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY', workspaceId: '',
  });
  assert.deepEqual(normalizePlan({ preset: 'openDesign', ref: '', workspaceId: 'ws_1' }),
    { kind: 'plan', preset: 'openDesign', ref: '', workspaceId: 'ws_1' }, 'an empty reference uses automatic CLI/environment discovery');
  assert.throws(() => normalizePlan({ preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY', workspaceId: 'ws 1' }), /invalidWorkspaceId/);
  assert.throws(() => normalizePlan({ preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY', workspaceId: 7 }), /invalidWorkspaceId/);
  assert.equal(planTarget('openDesign', { workspaceId: 'ws_1' }), 'https://amr-api.open-design.ai/api/v1/workspaces/ws_1/billing/preflight');
  assert.deepEqual(planHeaders('openDesign', 'opaque-control-token', { workspaceId: 'ws_1' }), {
    Authorization: 'Bearer opaque-control-token', 'x-vela-workspace-id': 'ws_1',
  });
});

test('openDesign treats the control-plane credential as opaque and does not guess a prefix', async () => {
  let authorization;
  await queryPlan({ preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY', workspaceId: 'ws_1' }, 'opaque-control-token', undefined, 5000,
    async (_url, headers) => {
      authorization = headers.Authorization;
      return { ...openDesign, workspaceId: 'ws_1', codingPlan: { ...openDesign.codingPlan, workspaceId: 'ws_1' } };
    });
  assert.equal(authorization, 'Bearer opaque-control-token');
});

test('openDesign selects an active default workspace from the official directory contract', () => {
  const workspace = (workspaceId, overrides = {}) => ({
    workspaceId, workspaceType: 'team', memberStatus: 'active', lifecycleState: 'active', ...overrides,
  });
  assert.equal(selectOpenDesignWorkspace({ items: [
    workspace('ws_removed', { memberStatus: 'removed' }),
    workspace('ws_locked', { lifecycleState: 'locked' }),
    workspace('ws_first'),
    workspace('ws_second'),
  ] }), 'ws_first');
  assert.equal(selectOpenDesignWorkspace({ items: [
    workspace('ws_team'),
    workspace('ws_personal', { workspaceType: 'personal' }),
  ] }), 'ws_personal');
  assert.equal(selectOpenDesignWorkspace({ items: [
    workspace('ws_personal_removed', { workspaceType: 'personal', memberStatus: 'removed' }),
    workspace('ws_team'),
  ] }), 'ws_team');
  assert.equal(selectOpenDesignWorkspace({ items: [] }), null);
  for (const bad of [
    null, [], {}, { items: null }, { activeWorkspaceId: 'ws_1' }, { items: [null] },
    { items: [workspace('ws_1'), { workspaceId: 'bad id', workspaceType: 'team', memberStatus: 'active', lifecycleState: 'active' }] },
    { items: [workspace('ws_1', { memberStatus: 'suspended' })] },
    { items: [workspace('ws_1', { lifecycleState: 'unknown' })] },
    { items: [workspace('ws_1', { workspaceType: 'organization' })] },
  ]) assert.equal(selectOpenDesignWorkspace(bad), null);
});

test('openDesign reads the workspace directory and then sends scoped preflight headers', async () => {
  const calls = [];
  const result = await queryPlan({ preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY' }, 'test_control_token', undefined, 5000, async (url, headers) => {
    calls.push([url.href, headers]);
    return calls.length === 1
      ? { items: [{ workspaceId: 'ws_1', workspaceType: 'personal', memberStatus: 'active', lifecycleState: 'active' }] }
      : openDesign;
  });
  assert.deepEqual(calls, [
    ['https://amr-api.open-design.ai/api/v1/workspaces', {
      Accept: 'application/json', 'Accept-Encoding': 'identity', Authorization: 'Bearer test_control_token',
    }],
    ['https://amr-api.open-design.ai/api/v1/workspaces/ws_1/billing/preflight', {
      Accept: 'application/json', 'Accept-Encoding': 'identity', Authorization: 'Bearer test_control_token', 'x-vela-workspace-id': 'ws_1',
    }],
  ]);
  assert.deepEqual(result.metrics.map(item => item.value), [66.666, 25]);
  assert.equal(result.checkedAt.length > 0, true);
});

test('openDesign uses an explicit workspace without reading the directory', async () => {
  const calls = [];
  await queryPlan({ preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY', workspaceId: 'ws_explicit' }, 'test_control_token', undefined, 5000,
    async (url, headers) => {
      calls.push([url.href, headers['x-vela-workspace-id']]);
      return { ...openDesign, workspaceId: 'ws_explicit', codingPlan: { ...openDesign.codingPlan, workspaceId: 'ws_explicit' } };
    });
  assert.deepEqual(calls, [['https://amr-api.open-design.ai/api/v1/workspaces/ws_explicit/billing/preflight', 'ws_explicit']]);
});

test('openDesign reports a missing default workspace and maps access denial', async () => {
  for (const directory of [
    { items: [] },
    { items: [{ workspaceId: 'ws_locked', workspaceType: 'personal', memberStatus: 'active', lifecycleState: 'locked' }] },
    { activeWorkspaceId: 'ws_1' },
  ]) {
    await assert.rejects(queryPlan({ preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY' }, 'test_control_token', undefined, 5000,
      async () => directory), error => error.code === 'workspaceUnavailable' && error.status === 502);
  }
  await assert.rejects(queryPlan({ preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY', workspaceId: 'ws_1' }, 'test_control_token', undefined, 5000,
    async () => { throw new QueryError('upstreamStatus', 502, 403); }), error => error.code === 'openDesignAccessDenied' && error.upstreamStatus === 403);
  for (const status of [401, 403]) {
    await assert.rejects(queryPlan({ preset: 'openDesign', ref: 'OPENDESIGN_CONTROL_KEY' }, 'test_control_token', undefined, 5000,
      async () => { throw new QueryError('upstreamStatus', 502, status); }), error => error.code === 'openDesignAccessDenied' && error.upstreamStatus === status);
  }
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
