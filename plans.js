import { createHash, createHmac } from 'node:crypto';
import { endpoint, readJson, QueryError } from './providers.js';
import { QIANWEN_CREDENTIAL_REF, queryQianwenPersonalPlan } from './qianwen.js';
import { validateArkCliOptions } from './adapters.js';

const percent = (label, value, resetAt) => ({ key: 'planWindow', label, value, unit: '%', scope: 'plan', resetAt });
const amount = (label, value, unit, resetAt) => ({ key: 'planWindow', label, value, unit, scope: 'plan', resetAt });

function iso(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value < 1e12 ? value * 1000 : value);
    return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
  }
  if (typeof value === 'string' && value.length <= 40) {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
  }
  return undefined;
}

function number(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value) && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

function windows(list, pickName) {
  if (!Array.isArray(list)) return [];
  return list.flatMap(item => {
    const detail = item?.detail && typeof item.detail === 'object' ? item.detail : item;
    const resetAt = iso(detail?.resetTime ?? detail?.reset_time ?? detail?.resetsAt);
    const limit = number(detail?.limit);
    const remaining = number(detail?.remaining ?? detail?.remainingValue);
    let value;
    if (number(detail?.percentage) !== undefined) value = 100 - number(detail.percentage);
    else if (limit && limit > 0 && remaining !== undefined) value = Number(((remaining / limit) * 100).toFixed(2));
    else if (number(detail?.used_ratio) !== undefined) value = Number(((1 - number(detail.used_ratio)) * 100).toFixed(2));
    if (value === undefined) return [];
    return [percent(pickName(item), Number(value.toFixed(2)), resetAt)];
  });
}

function windowName(item, fallback) {
  const raw = item?.window ?? item?.name ?? item?.type ?? item?.period ?? item?.dur;
  return typeof raw === 'string' && raw.length <= 40 ? raw : fallback;
}

function ratioWindow(item, label) {
  const ratio = number(item?.used_ratio);
  if (ratio === undefined || ratio < 0 || ratio > 1) return null;
  return percent(label, Number((100 - ratio * 100).toFixed(1)), iso(item?.reset_time ?? item?.resetTime));
}

function zhipuWindowLabel(item, used) {
  const unit = number(item?.unit);
  const count = number(item?.number);
  if (unit !== undefined && count !== undefined && count > 0) {
    const minutes = unit === 5 ? count : unit === 3 ? count * 60 : unit === 1 ? count * 24 * 60 : unit === 6 ? count * 7 * 24 * 60 : null;
    if (minutes !== null) {
      if (minutes <= 360) return '5 小时窗口';
      if (minutes >= 7 * 24 * 60) return '周额度';
      if (minutes >= 24 * 60) return `${Math.round(minutes / 1440)} 天窗口`;
    }
  }
  return used >= 80 ? '周额度（已用较高）' : '令牌额度';
}

function zhipuLimits(data) {
  const limits = (data?.data?.limits ?? data?.limits ?? []).filter(item => {
    const type = typeof item?.type === 'string' ? item.type.toUpperCase() : '';
    return type === 'TOKENS_LIMIT' || type === 'CREDIT_LIMIT';
  });
  if (!limits.length) return null;
  const tiers = limits.map(item => {
    const used = number(item?.percentage) ?? 0;
    return percent(zhipuWindowLabel(item, used), Number((100 - used).toFixed(2)), iso(item?.nextResetTime ?? item?.next_reset_time));
  });
  return { metrics: tiers };
}

const OPENCODE_GO_INFERENCE_URL = 'https://opencode.ai/inference/go/v1/usage';

const OPEN_DESIGN_API = 'https://amr-api.open-design.ai/api/v1';
const OPEN_DESIGN_WORKSPACE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

function workspaceDuration(seconds) {
  if (seconds % 86400 === 0) return `${seconds / 86400} 天窗口`;
  if (seconds % 3600 === 0) return `${seconds / 3600} 小时窗口`;
  if (seconds % 60 === 0) return `${seconds / 60} 分钟窗口`;
  return `${seconds} 秒窗口`;
}

// OpenDesign's control plane reports independent, simultaneous credit pools. The
// counts are decimal strings (often beyond Number.MAX_SAFE_INTEGER), so take the
// ratio in BigInt before converting the bounded percentage.
export function parseOpenDesignPreflight(data, workspaceId) {
  if (!workspaceId || !OPEN_DESIGN_WORKSPACE.test(workspaceId)) throw new QueryError('invalidWorkspaceId');
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  // The control-plane HTTP route wraps the preflight in a `preflight` field;
  // the CLI prints the same object without the envelope.
  const payload = data.preflight && typeof data.preflight === 'object' && !Array.isArray(data.preflight)
    ? data.preflight : data;
  const scope = payload.workspaceId;
  const plan = payload.codingPlan && typeof payload.codingPlan === 'object' && !Array.isArray(payload.codingPlan)
    ? payload.codingPlan : payload;
  if ((scope !== undefined && scope !== workspaceId)
    || (plan.workspaceId !== undefined && plan.workspaceId !== workspaceId)) return null;
  if (typeof plan.eligible !== 'boolean' || !Array.isArray(plan.windows) || plan.windows.length > 32) return null;
  if (!plan.eligible) {
    if (plan.windows.length > 0) return null;
    throw new QueryError('noActivePlan', 400);
  }
  if (plan.windows.length === 0) return null;

  const seenPolicies = new Set();
  const seenLabels = new Set();
  const tiers = [];
  for (const row of plan.windows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)
      || typeof row.policyId !== 'string' || row.policyId.length === 0 || row.policyId.length > 128
      || seenPolicies.has(row.policyId)
      || !Number.isSafeInteger(row.durationSeconds) || row.durationSeconds <= 0
      || !['usedCredits', 'remainingCredits', 'limitCredits'].every(key => typeof row[key] === 'string' && /^\d{1,80}$/.test(row[key]))) return null;
    seenPolicies.add(row.policyId);
    const remaining = BigInt(row.remainingCredits);
    const limit = BigInt(row.limitCredits);
    // The upstream contract bounds remaining by the window limit. It does not
    // promise that remaining is exactly limit minus used (adjustments/bonus
    // credits may make the three counters non-additive), so show remaining /
    // limit and do not discard an otherwise valid preflight.
    if (limit <= 0n || remaining > limit) return null;
    let resetAt;
    if (row.resetsAt != null) {
      resetAt = iso(row.resetsAt);
      if (!resetAt) return null;
    }
    const base = workspaceDuration(row.durationSeconds);
    const label = seenLabels.has(base) ? `${base} · ${row.policyId}`.slice(0, 40) : base;
    seenLabels.add(base);
    const value = Number((remaining * 100000n) / limit) / 1000;
    tiers.push({ duration: row.durationSeconds, metric: percent(label, value, resetAt) });
  }
  tiers.sort((left, right) => left.duration - right.duration);
  return { metrics: tiers.map(item => item.metric) };
}

function openDesignWorkspace(value) {
  if (typeof value !== 'string' || !OPEN_DESIGN_WORKSPACE.test(value)) throw new QueryError('invalidWorkspaceId');
  return value;
}

// The control plane publishes the caller's accessible workspaces as `{ items }`.
// Match the official daemon's default selection: active membership on an active
// workspace, preferring the personal workspace and otherwise the first entry.
// A malformed directory is never guessed at, so an unrelated bad row does not
// silently turn into a different workspace's quota.
export function selectOpenDesignWorkspace(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.items)) return null;
  const candidates = [];
  for (const item of data.items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)
      || typeof item.workspaceId !== 'string' || !OPEN_DESIGN_WORKSPACE.test(item.workspaceId)
      || !['personal', 'team'].includes(item.workspaceType)
      || !['active', 'removed'].includes(item.memberStatus)
      || !['active', 'billing_past_due', 'locked', 'deleting', 'deleted'].includes(item.lifecycleState)) return null;
    if (item.memberStatus === 'active' && item.lifecycleState === 'active') candidates.push(item);
  }
  return (candidates.find(item => item.workspaceType === 'personal') ?? candidates[0])?.workspaceId ?? null;
}

export const PLAN_PRESETS = {
  kimi: {
    label: 'Kimi For Coding', category: 'tokenPlan', auth: 'bearer',
    url: 'https://api.kimi.com/coding/v1/usages',
    parse(data) {
      const body = data?.data ?? data;
      const managed = body?.usages && !Array.isArray(body.usages) ? body.usages : null;
      const managedTiers = managed ? [
        ratioWindow(managed.limit_5h, '5 小时窗口'),
        ratioWindow(managed.limit_7d, '每周窗口'),
        ratioWindow(managed.limit_month_total, '每月窗口'),
      ].filter(Boolean) : [];
      const named = new Set(managedTiers.map(item => item.label));
      const legacyTiers = [
        ...windows(body?.limits, item => windowName(item, '限额窗口')),
        ...windows(body?.usages, item => windowName(item, '限额外窗口')),
        ...windows(body?.usage ? [body.usage] : [], () => '5 小时窗口'),
      ].filter(item => !named.has(item.label));
      const tiers = [
        ...managedTiers,
        ...legacyTiers,
      ];
      return tiers.length ? { metrics: tiers } : null;
    },
  },
  zai: {
    label: 'Z.ai GLM Coding Plan（国际站）', category: 'tokenPlan', auth: 'raw',
    url: 'https://api.z.ai/api/monitor/usage/quota/limit',
    parse: zhipuLimits,
  },
  zhipu: {
    label: 'Zhipu GLM (智谱)', category: 'tokenPlan', auth: 'raw',
    url: 'https://open.bigmodel.cn/api/monitor/usage/quota/limit',
    parse: zhipuLimits,
  },
  zhipuTeam: {
    label: 'Zhipu GLM Team (智谱团队)', category: 'tokenPlan', auth: 'raw', team: true,
    url: 'https://open.bigmodel.cn/api/monitor/usage/quota/limit',
    parse: null,
  },
  minimax: {
    label: 'MiniMax', category: 'tokenPlan', auth: 'bearer',
    url: 'https://api.minimaxi.com/v1/api/openplatform/coding_plan/remains',
    parse(data) {
      const rows = Array.isArray(data?.model_remains) ? data.model_remains : [];
      const tiers = [];
      for (const row of rows) {
        const name = typeof row?.model_name === 'string' && row.model_name.length <= 40 ? row.model_name : '模型';
        const interval = number(row?.current_interval_remaining_percent);
        const weekly = number(row?.current_weekly_remaining_percent);
        if (interval !== undefined) tiers.push(percent(`${name} · 周期`, interval, iso(row?.end_time)));
        if (weekly !== undefined) tiers.push(percent(`${name} · 每周`, weekly, iso(row?.weekly_end_time)));
      }
      return tiers.length ? { metrics: tiers } : null;
    },
  },
  zenmux: {
    label: 'ZenMux', category: 'tokenPlan', auth: 'bearer', needsUrl: true,
    url: '',
    parse(data) {
      if (data?.success !== true) return null;
      const body = data?.data ?? data;
      const tiers = [];
      for (const [key, label] of [['quota_5_hour', '5 小时窗口'], ['quota_7_day', '7 天窗口']]) {
        const window = body?.[key];
        if (!window || typeof window !== 'object') continue;
        const used = number(window.usage_percentage);
        const resetAt = iso(window.resets_at);
        if (used !== undefined) tiers.push(percent(label, Number((100 - used).toFixed(2)), resetAt));
        else if (number(window.used_value_usd) !== undefined && number(window.max_value_usd) !== undefined) {
          const remaining = number(window.max_value_usd) - number(window.used_value_usd);
          tiers.push(amount(label, Number(remaining.toFixed(6)), 'USD', resetAt));
        }
      }
      return tiers.length ? { metrics: tiers } : null;
    },
  },
  opencodeGo: {
    label: 'OpenCode Go', category: 'tokenPlan', auth: 'bearer',
    url: 'https://opencode.ai/zen/go/v1/usage',
    parse(data) {
      const usage = data?.usage ?? data;
      const tiers = [];
      for (const [key, value] of Object.entries(usage ?? {})) {
        if (!value || typeof value !== 'object') continue;
        const used = number(value.percent ?? value.usagePercent ?? value.usedPercent ?? value.percentage);
        if (used === undefined) continue;
        const resetSeconds = number(value.resetInSec ?? value.resetInSeconds);
        const resetAt = resetSeconds !== undefined && resetSeconds >= 0
          ? new Date(Date.now() + resetSeconds * 1000).toISOString()
          : iso(value.resetsAt ?? value.resetAt);
        tiers.push(percent(windowName(value, key), Number((100 - used).toFixed(2)), resetAt));
      }
      return tiers.length ? { metrics: tiers } : null;
    },
  },
  commandCode: {
    label: 'Command Code', category: 'tokenPlan', auth: 'bearer',
    url: 'https://api.commandcode.ai/alpha/whoami?limits=1',
    async parse(whoami, fetchJson) {
      const org = typeof whoami?.org?.id === 'string' ? whoami.org.id : '';
      const scope = org ? `?orgId=${encodeURIComponent(org)}` : '';
      const optional = async url => {
        try {
          return await fetchJson(url);
        } catch {
          return null;
        }
      };
      const creditsResponse = await optional(`https://api.commandcode.ai/alpha/billing/credits${scope}`);
      const root = creditsResponse?.credits;
      if (!root || typeof root !== 'object') return null;
      const subscription = (await optional(`https://api.commandcode.ai/alpha/billing/subscriptions${scope}`))?.data;
      const periodEnd = iso(subscription?.currentPeriodEnd);
      const metrics = [];
      const monthly = number(root.monthlyCredits) ?? 0;
      const purchased = number(root.purchasedCredits) ?? 0;
      const free = number(root.freeCredits) ?? 0;
      const remaining = monthly + purchased + free;
      if (remaining > 0) metrics.push(amount('剩余额度', Number(remaining.toFixed(6)), 'credit', periodEnd));
      const limits = creditsResponse?.windowLimits ?? root?.windowLimits;
      if (limits?.limited === true) {
        for (const [key, label] of [['fiveHour', '5 小时窗口'], ['weekly', '每周窗口']]) {
          const window = limits?.[key];
          const used = number(window?.used);
          const cap = number(window?.cap);
          if (used !== undefined && cap && cap > 0) metrics.push(percent(label, Number((100 - (used / cap) * 100).toFixed(2)), iso(window?.resetAt)));
        }
      }
      const since = typeof subscription?.currentPeriodStart === 'string' ? subscription.currentPeriodStart : '';
      const params = [since ? `since=${encodeURIComponent(since)}` : '', org ? `orgId=${encodeURIComponent(org)}` : ''].filter(Boolean).join('&');
      const summary = await optional(`https://api.commandcode.ai/alpha/usage/summary${params ? `?${params}` : ''}`);
      const spent = number(summary?.totalCost);
      if (spent !== undefined) {
        const pool = spent + remaining;
        const left = pool > 0 ? 100 - (spent / pool) * 100 : 100;
        metrics.push(percent('本期额度', Number(left.toFixed(2)), periodEnd));
      }
      return metrics.length ? { metrics } : null;
    },
  },
  ollamaCloud: {
    label: 'Ollama Cloud', category: 'tokenPlan', auth: 'bearer',
    url: 'https://ollama.com/api/balance',
    parse(data) {
      const included = data?.included;
      if (!included || typeof included !== 'object') return null;
      const metrics = [];
      const balance = number(included.balance_usd);
      const allowance = number(included.allowance_usd);
      const until = iso(included.period?.until);
      if (balance !== undefined) metrics.push(amount('余额', balance, 'USD'));
      if (allowance !== undefined) metrics.push({ ...amount('额度上限', allowance, 'USD', until), key: 'planLimit' });
      for (const key of ['five_hour', 'weekly']) {
        const window = included?.[key] ?? data?.[key];
        const remaining = number(window?.remaining_percent);
        if (remaining !== undefined) metrics.push(percent(`额度 · ${key}`, remaining, iso(window?.resets_at)));
      }
      return metrics.length ? { metrics } : null;
    },
  },
  mimo: {
    label: 'Xiaomi MiMo Token Plan', category: 'tokenPlan', auth: 'bearer',
    url: 'https://token-plan-cn.xiaomimimo.com/v1/platform/token_plan',
    parse(data) {
      const quota = data?.quota;
      const total = number(quota?.total_credits);
      const used = number(quota?.used_credits);
      if (total === undefined) return null;
      const remaining = used !== undefined ? total - used : number(quota?.remaining_credits);
      if (remaining === undefined) return null;
      return { metrics: [amount('剩余额度', Number(remaining.toFixed(6)), 'credit', iso(quota?.period?.end_at))] };
    },
  },
  volcengine: {
    label: '火山方舟 (Volcengine)', category: 'tokenPlan', auth: 'volcengine', needsUrl: true,
    url: '',
    parse(data) {
      const body = data?.Result ?? data?.result ?? data;
      const metrics = [];
      for (const [key, label] of [['FiveHour', '5 小时窗口'], ['Weekly', '每周窗口']]) {
        const window = body?.[key] ?? body?.[key.toLowerCase()];
        const used = number(window?.Used ?? window?.used);
        const cap = number(window?.Cap ?? window?.cap ?? window?.Limit ?? window?.limit);
        if (used !== undefined && cap && cap > 0) metrics.push(percent(label, Number((100 - (used / cap) * 100).toFixed(2)), iso(window?.ResetAt ?? window?.resetAt)));
      }
      const balance = number(body?.Balance ?? body?.balance);
      if (balance !== undefined) metrics.push(amount('余额', balance, 'CNY'));
      return metrics.length ? { metrics } : null;
    },
  },
  openDesign: {
    label: 'OpenDesign', category: 'tokenPlan', auth: 'controlKey', workspace: true,
    url: '',
    parse(data, fetchJson, query) {
      return parseOpenDesignPreflight(data, query.workspaceId);
    },
  },
  qianwen: {
    label: '千问 Token Plan 个人版', category: 'tokenPlan', auth: 'qianwenOAuth', noCredential: true, oauth: true,
    url: '',
    parse: null,
  },
  arkCli: {
    label: '火山方舟 Coding Plan（Ark CLI）', category: 'tokenPlan', auth: 'localCli', noCredential: true, needsArk: true,
    url: '',
    parse: null,
  },
  hostCredits: {
    label: '宿主账号池积分（CreditBalance）', category: 'tokenPlan', auth: 'hostService', noCredential: true,
    url: '',
    parse: null,
  },
};

export const PLAN_LIST = Object.entries(PLAN_PRESETS).map(([id, item]) => ({
  id, label: item.label, needsUrl: Boolean(item.needsUrl), needsIds: Boolean(item.team),
  needsWorkspace: Boolean(item.workspace), noCredential: Boolean(item.noCredential),
  needsArk: Boolean(item.needsArk), oauth: Boolean(item.oauth),
}));

function volcengineHeaders(url, credential) {
  const [accessKey, secretKey] = credential.split(':').map(item => item.trim());
  if (!accessKey || !secretKey) throw new QueryError('invalidCredential');
  const target = new URL(url);
  const date = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const short = date.slice(0, 8);
  const bodyHash = createHash('sha256').update('').digest('hex');
  const signed = 'host;x-content-sha256;x-date';
  const canonical = ['GET', target.pathname || '/', target.search.replace(/^\?/, ''),
    `host:${target.host}\nx-content-sha256:${bodyHash}\nx-date:${date}`, '', signed, bodyHash].join('\n');
  const scope = `${short}/cn-beijing/ark/request`;
  const stringToSign = ['HMAC-SHA256', date, scope, createHash('sha256').update(canonical).digest('hex')].join('\n');
  let signing = createHmac('sha256', secretKey).update(short).digest();
  signing = createHmac('sha256', signing).update('cn-beijing').digest();
  signing = createHmac('sha256', signing).update('ark').digest();
  signing = createHmac('sha256', signing).update('request').digest();
  const signature = createHmac('sha256', signing).update(stringToSign).digest('hex');
  return {
    'X-Date': date,
    'X-Content-Sha256': bodyHash,
    Authorization: `HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signed}, Signature=${signature}`,
  };
}

export function planTarget(preset, query = {}) {
  const plan = PLAN_PRESETS[preset];
  if (!plan) throw new QueryError('invalidQuery');
  if (plan.auth === 'controlKey') {
    return `${OPEN_DESIGN_API}/workspaces/${encodeURIComponent(openDesignWorkspace(query.workspaceId))}/billing/preflight`;
  }
  const target = plan.needsUrl ? query.url : plan.url;
  if (typeof target !== 'string' || target === '') throw new QueryError('invalidEndpoint');
  return plan.team ? `${target}?type=2` : target;
}

export function planHeaders(preset, credential, query = {}) {
  const plan = PLAN_PRESETS[preset];
  if (plan.auth === 'controlKey') {
    return { Authorization: `Bearer ${credential}`, 'x-vela-workspace-id': openDesignWorkspace(query.workspaceId) };
  }
  if (plan.auth === 'volcengine') return volcengineHeaders(query.url, credential);
  if (plan.auth === 'raw') {
    const headers = { Authorization: credential, 'Content-Type': 'application/json', 'Accept-Language': 'en-US,en' };
    if (plan.team) {
      headers['bigmodel-organization'] = query.orgId;
      headers['bigmodel-project'] = query.projectId;
    }
    return headers;
  }
  return { Authorization: `Bearer ${credential}` };
}

export async function parsePlan(preset, data, fetchJson, query = {}) {
  const parser = preset === 'zhipuTeam' ? PLAN_PRESETS.zhipu.parse : PLAN_PRESETS[preset]?.parse;
  if (!parser) throw new QueryError('invalidQuery');
  const parsed = await parser(data, fetchJson, query);
  if (!parsed) throw new QueryError('invalidResponse', 502);
  const resetAt = parsed.metrics.map(item => item.resetAt).filter(Boolean).sort().at(0);
  return { ...parsed, resetAt };
}

const credentialPattern = /^[\x21-\x7e]{1,4096}$/;

export function normalizePlan(input) {
  if (!input || typeof input !== 'object') throw new QueryError('invalidQuery');
  const preset = input.preset;
  const plan = PLAN_PRESETS[preset];
  if (!plan) throw new QueryError('invalidQuery');
  const ref = typeof input.ref === 'string' ? input.ref.trim() : '';
  if (ref && !/^[A-Za-z0-9_][A-Za-z0-9_./:-]{0,127}$/.test(ref)) throw new QueryError('invalidCredentialRef');
  if (plan.noCredential) {
    if (plan.oauth) return { kind: 'plan', preset, ref: QIANWEN_CREDENTIAL_REF };
    if (plan.needsArk) {
      try {
        validateArkCliOptions(typeof input.arkExecutable === 'string' ? input.arkExecutable.trim() : '', String(input.arkProfile ?? '').trim());
      } catch (error) {
        if (error instanceof QueryError) throw error;
        throw new QueryError('arkCliNotConfigured', 400);
      }
      return {
        kind: 'plan', preset, ref: '',
        arkExecutable: input.arkExecutable.trim(),
        arkProfile: String(input.arkProfile).trim(),
      };
    }
    return { kind: 'plan', preset, ref: '' };
  }
  if (plan.team) {
    const orgId = typeof input.orgId === 'string' ? input.orgId.trim() : '';
    const projectId = typeof input.projectId === 'string' ? input.projectId.trim() : '';
    if (!/^[A-Za-z0-9._:-]{1,128}$/.test(orgId)) throw new QueryError('invalidOrganization');
    if (!/^[A-Za-z0-9._:-]{1,128}$/.test(projectId)) throw new QueryError('invalidProject');
    return { kind: 'plan', preset, ref, orgId, projectId };
  }
  if (plan.workspace) {
    const rawWorkspace = input.workspaceId ?? '';
    if (typeof rawWorkspace !== 'string') throw new QueryError('invalidWorkspaceId');
    const workspaceId = rawWorkspace.trim();
    if (workspaceId && !OPEN_DESIGN_WORKSPACE.test(workspaceId)) throw new QueryError('invalidWorkspaceId');
    return { kind: 'plan', preset, ref, workspaceId };
  }
  if (!plan.needsUrl) return { kind: 'plan', preset, ref };
  const rawUrl = typeof input.url === 'string' ? input.url : '';
  if (rawUrl.length > 2048) throw new QueryError('invalidEndpoint');
  if (!rawUrl.trim()) throw new QueryError('missingEndpoint');
  return { kind: 'plan', preset, ref, url: endpoint(rawUrl.trim()).href };
}

export async function queryPlan(query, credential, parentSignal, timeoutMs = 12_000, httpGet = readJson) {
  const plan = PLAN_PRESETS[query.preset];
  if (!plan) throw new QueryError('invalidQuery');
  if (query.preset === 'qianwen') {
    try {
      const parsed = await queryQianwenPersonalPlan(credential, { timeoutMs });
      return { metrics: parsed.metrics, checkedAt: new Date().toISOString() };
    } catch (error) {
      if (error instanceof QueryError) throw error;
      throw new QueryError(typeof error?.code === 'string' ? error.code : 'qianwenUnavailable', 502);
    }
  }
  if (plan.noCredential || !plan.parse) throw new QueryError('invalidQuery');
  if (!credential || !credentialPattern.test(credential)) throw new QueryError('missingCredential');
  const deadline = AbortSignal.timeout(timeoutMs);
  const signal = parentSignal ? AbortSignal.any([parentSignal, deadline]) : deadline;
  try {
    let effectiveQuery = query;
    if (plan.auth === 'controlKey' && (typeof query.workspaceId !== 'string' || !query.workspaceId)) {
      const directory = await httpGet(endpoint(`${OPEN_DESIGN_API}/workspaces`, true), {
        Accept: 'application/json', 'Accept-Encoding': 'identity', Authorization: `Bearer ${credential}`,
      }, signal);
      const workspaceId = selectOpenDesignWorkspace(directory);
      if (!workspaceId) throw new QueryError('workspaceUnavailable', 502);
      effectiveQuery = { ...query, workspaceId };
    }
    const url = planTarget(query.preset, effectiveQuery);
    endpoint(url, true);
    const headers = planHeaders(query.preset, credential, effectiveQuery);
    const fetchJson = next => httpGet(endpoint(next, true), headers, signal);
    let data;
    try {
      data = await httpGet(endpoint(url, true), { Accept: 'application/json', 'Accept-Encoding': 'identity', ...headers }, signal);
    } catch (error) {
      const retryable404 = query.preset === 'opencodeGo' && error instanceof QueryError
        && error.code === 'upstreamStatus' && [404, 405].includes(error.upstreamStatus);
      if (!retryable404) throw error;
      data = await httpGet(endpoint(OPENCODE_GO_INFERENCE_URL, true), { Accept: 'application/json', 'Accept-Encoding': 'identity', ...headers }, signal);
    }
    return { ...(await parsePlan(query.preset, data, fetchJson, effectiveQuery)), checkedAt: new Date().toISOString() };
  } catch (error) {
    if (plan.auth === 'controlKey' && error instanceof QueryError && error.code === 'upstreamStatus'
      && [401, 403, 404].includes(error.upstreamStatus)) {
      throw new QueryError('openDesignAccessDenied', 502, error.upstreamStatus);
    }
    if (error instanceof QueryError) throw error;
    if (deadline.aborted) throw new QueryError('timeout', 504);
    if (parentSignal?.aborted) throw new QueryError('cancelled', 408);
    throw new QueryError('networkError', 502);
  }
}
