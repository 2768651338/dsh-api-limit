import { createHash, createHmac } from 'node:crypto';
import { endpoint, readJson, QueryError } from './providers.js';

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

export const PLAN_PRESETS = {
  kimi: {
    label: 'Kimi For Coding', category: 'tokenPlan', auth: 'bearer',
    url: 'https://api.kimi.com/coding/v1/usages',
    parse(data) {
      const tiers = [
        ...windows(data?.limits, item => windowName(item, '限额窗口')),
        ...windows(data?.usages, item => windowName(item, '限额外窗口')),
        ...windows(data?.usage ? [data.usage] : [], () => '5 小时窗口'),
      ];
      return tiers.length ? { metrics: tiers } : null;
    },
  },
  zhipu: {
    label: 'Zhipu GLM (智谱)', category: 'tokenPlan', auth: 'raw',
    url: 'https://open.bigmodel.cn/api/monitor/usage/quota/limit',
    parse(data) {
      const limits = (data?.data?.limits ?? data?.limits ?? []).filter(item => {
        const type = typeof item?.type === 'string' ? item.type.toUpperCase() : '';
        return type === 'TOKENS_LIMIT' || type === 'CREDIT_LIMIT';
      });
      if (!limits.length) return null;
      const tiers = limits.map(item => {
        const used = number(item?.percentage) ?? 0;
        return percent(used >= 80 ? '周额度（已用较高）' : '令牌额度', Number((100 - used).toFixed(2)), iso(item?.nextResetTime));
      });
      return { metrics: tiers };
    },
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
        const used = number(value.percent);
        if (used === undefined) continue;
        tiers.push(percent(windowName(value, key), Number((100 - used).toFixed(2)), iso(value.resetsAt)));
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
};

export const PLAN_LIST = Object.entries(PLAN_PRESETS).map(([id, item]) => ({
  id, label: item.label, needsUrl: Boolean(item.needsUrl), needsIds: Boolean(item.team),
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
  const target = plan.needsUrl ? query.url : plan.url;
  if (typeof target !== 'string' || target === '') throw new QueryError('invalidEndpoint');
  return plan.team ? `${target}?type=2` : target;
}

export function planHeaders(preset, credential, query = {}) {
  const plan = PLAN_PRESETS[preset];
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

export async function parsePlan(preset, data, fetchJson) {
  const parser = preset === 'zhipuTeam' ? PLAN_PRESETS.zhipu.parse : PLAN_PRESETS[preset]?.parse;
  if (!parser) throw new QueryError('invalidQuery');
  const parsed = await parser(data, fetchJson);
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
  if (plan.team) {
    const orgId = typeof input.orgId === 'string' ? input.orgId.trim() : '';
    const projectId = typeof input.projectId === 'string' ? input.projectId.trim() : '';
    if (!/^[A-Za-z0-9._:-]{1,128}$/.test(orgId)) throw new QueryError('invalidOrganization');
    if (!/^[A-Za-z0-9._:-]{1,128}$/.test(projectId)) throw new QueryError('invalidProject');
    return { kind: 'plan', preset, ref, orgId, projectId };
  }
  if (!plan.needsUrl) return { kind: 'plan', preset, ref };
  const rawUrl = typeof input.url === 'string' ? input.url : '';
  if (rawUrl.length > 2048) throw new QueryError('invalidEndpoint');
  if (!rawUrl.trim()) throw new QueryError('missingEndpoint');
  return { kind: 'plan', preset, ref, url: endpoint(rawUrl.trim()).href };
}

export async function queryPlan(query, credential, parentSignal, timeoutMs = 12_000) {
  const url = planTarget(query.preset, query);
  endpoint(url, true);
  if (!credential || !credentialPattern.test(credential)) throw new QueryError('missingCredential');
  const headers = planHeaders(query.preset, credential, query);
  const deadline = AbortSignal.timeout(timeoutMs);
  const signal = parentSignal ? AbortSignal.any([parentSignal, deadline]) : deadline;
  const fetchJson = next => readJson(endpoint(next, true), headers, signal);
  try {
    const data = await readJson(endpoint(url, true), { Accept: 'application/json', 'Accept-Encoding': 'identity', ...headers }, signal);
    return { ...(await parsePlan(query.preset, data, fetchJson)), checkedAt: new Date().toISOString() };
  } catch (error) {
    if (error instanceof QueryError) throw error;
    if (deadline.aborted) throw new QueryError('timeout', 504);
    if (parentSignal?.aborted) throw new QueryError('cancelled', 408);
    throw new QueryError('networkError', 502);
  }
}
