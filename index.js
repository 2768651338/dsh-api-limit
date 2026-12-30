import { createHash } from 'node:crypto';
import { assertNoCredentialEcho, baseUrlFromDescriptors, normalizeQuery, normalizeScript, queryScript, queryUsage, resolveApiQuery, QueryError } from './providers.js';
import { normalizePlan, queryPlan, PLAN_LIST } from './plans.js';
import { openDesignCredentialStatus, readVelaControlCredential } from './vela-auth.js';
import { budgetSummary, createUsageLedger, isValidDay, isValidLast, publicBucket, readBudgets, USAGE_RANGES, validateBudgets, validateDayRecord, validateLastRecord } from './usage.js';
import { createQianwenService } from './qianwen.js';
import { queryArkCodingPlan, queryDeepSeekHostAccount, queryHostCredits } from './adapters.js';
import { cleanTitle, dailyCsv, EXPORT_SCHEMA_VERSION, sessionsCsv, usageJson } from './export.js';

export const name = 'api-limit';
export const inject = ['connection', 'llm', 'credentials', 'configEditor'];

const CACHE_LIMIT = 200;
const CACHE_DOMAIN = {
  name: 'dsh_api_limit_cache',
  version: 1,
  tables: {
    results: {
      valueSchema: {
        parse(value) {
          if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('usage cache record must be an object');
          const result = value.result;
          if (!result || typeof result !== 'object' || Array.isArray(result) || !Array.isArray(result.metrics)) {
            throw new TypeError('usage cache result must contain metrics');
          }
          for (const metric of result.metrics) {
            if (!metric || typeof metric !== 'object' || Array.isArray(metric)) throw new TypeError('usage cache metric must be an object');
          }
          return value;
        },
      },
    },
  },
};
const HISTORY_LIMIT = 500;
const HISTORY_DOMAIN = {
  name: 'dsh_api_limit_history',
  version: 1,
  tables: {
    snapshots: {
      valueSchema: {
        parse(value) {
          if (!value || typeof value !== 'object' || Array.isArray(value)
            || typeof value.provider !== 'string' || value.provider.length === 0
            || !value.sample || typeof value.sample !== 'object' || Array.isArray(value.sample)
            || typeof value.sample.checkedAt !== 'string' || !Number.isFinite(Date.parse(value.sample.checkedAt))
            || !Array.isArray(value.sample.metrics)) {
            throw new TypeError('usage history record is invalid');
          }
          for (const metric of value.sample.metrics) {
            if (!metric || typeof metric !== 'object' || Array.isArray(metric)
              || typeof metric.key !== 'string' || !Number.isFinite(metric.value)) {
              throw new TypeError('usage history metric is invalid');
            }
          }
          return value;
        },
      },
    },
  },
};
const USAGE_DOMAIN = {
  name: 'dsh_api_limit_usage',
  version: 1,
  tables: {
    days: {
      valueSchema: {
        parse(value) {
          return validateDayRecord(value);
        },
      },
    },
    meta: {
      valueSchema: {
        parse(value) {
          return validateLastRecord(value);
        },
      },
    },
  },
};
const REF_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

function providerId(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 120) throw new QueryError('invalidProvider');
  return value;
}

function nativeRefs(llm, provider) {
  const refs = [];
  const entries = typeof llm.listConfigurableProviders === 'function' ? llm.listConfigurableProviders() : [];
  const entry = entries.find(item => item.provider === provider);
  for (const ref of entry?.nativeAuth?.env ?? []) if (REF_PATTERN.test(ref)) refs.push(ref);
  const conventional = `${provider.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_API_KEY`;
  if (REF_PATTERN.test(conventional)) refs.push(conventional);
  return [...new Set(refs)];
}

function isSecret(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 4096) return false;
  for (const char of value) {
    const code = char.codePointAt(0);
    if (code < 0x21 || code > 0x7e) return false;
  }
  return true;
}

function clamp(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

const DISPLAY_FIELDS = ['name', 'balance', 'h5', 'weekly', 'monthly', 'other'];
const DEFAULT_DISPLAY = DISPLAY_FIELDS.slice();
const DOCK_POSITIONS = ['auto', 'sidebar'];
const CARD_STYLES = ['list', 'rings'];

function normalizeDisplay(value) {
  const list = Array.isArray(value?.fields) ? value.fields : DEFAULT_DISPLAY;
  const chosen = new Set(list.filter(field => DISPLAY_FIELDS.includes(field)));
  return { fields: DISPLAY_FIELDS.filter(field => chosen.has(field)) };
}

function normalizeDockPosition(value) {
  return DOCK_POSITIONS.includes(value) ? value : 'auto';
}

function normalizeCardStyle(value) {
  return CARD_STYLES.includes(value) ? value : 'list';
}

function readSettings(config) {
  return {
    enabled: config.enabled !== false,
    timeoutSeconds: clamp(config.timeoutSeconds, 3, 60, 10),
    intervalMinutes: clamp(config.intervalMinutes, 0, 1440, 30),
    historyRetentionDays: clamp(config.historyRetentionDays, 1, 365, 30),
    showUnconfigured: config.showUnconfigured !== false,
    display: normalizeDisplay(config.display),
    dockPosition: normalizeDockPosition(config.dockPosition),
    sidebarCurrentProviderOnly: config.sidebarCurrentProviderOnly === true,
    cardStyle: normalizeCardStyle(config.cardStyle),
    showUsagePill: config.showUsagePill !== false,
    showSidebarLauncher: config.showSidebarLauncher !== false,
    budgets: readBudgets(config.budgets),
  };
}

function normalizeAlert(value) {
  const numberOrNull = (raw, min, max) => {
    if (raw == null || raw === '') return null;
    const number = Number(raw);
    return Number.isFinite(number) && number >= min && number <= max ? Number(number.toFixed(6)) : null;
  };
  const unit = typeof value?.balanceUnit === 'string' ? value.balanceUnit.trim() : '';
  return {
    balanceThreshold: numberOrNull(value?.balanceThreshold, 0, 1_000_000_000_000),
    balanceUnit: unit.length <= 24 && /^[\p{L}\p{N} $€¥£%._/-]*$/u.test(unit) ? unit : '',
    planPercent: numberOrNull(value?.planPercent, 0, 100),
  };
}

function normalizeAlerts(value) {
  const alerts = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return alerts;
  for (const [provider, raw] of Object.entries(value)) {
    if (provider.length === 0 || provider.length > 120) continue;
    const alert = normalizeAlert(raw);
    if (alert.balanceThreshold !== null || alert.planPercent !== null) alerts[provider] = alert;
  }
  return alerts;
}

function validateAlert(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new QueryError('invalidAlert');
  const alert = normalizeAlert(value);
  if (value.balanceThreshold != null && value.balanceThreshold !== '' && alert.balanceThreshold === null) {
    throw new QueryError('invalidAlert');
  }
  if (value.planPercent != null && value.planPercent !== '' && alert.planPercent === null) {
    throw new QueryError('invalidAlert');
  }
  const unit = typeof value.balanceUnit === 'string' ? value.balanceUnit.trim() : '';
  if (unit.length > 24 || !/^[\p{L}\p{N} $€¥£%._/-]*$/u.test(unit)) throw new QueryError('invalidAlert');
  return alert;
}

async function readInput(request) {
  if (request.headers.get('x-dsh-api-limit') !== '1' || request.headers.get('content-type') !== 'application/json') {
    throw new QueryError('invalidRequest', 403);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new QueryError('invalidRequest');
  let size = 0;
  const chunks = [];
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 16_384) throw new QueryError('invalidRequest', 413);
      chunks.push(value);
    }
    const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!input || typeof input !== 'object') throw new QueryError('invalidRequest');
    return input;
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (error instanceof QueryError) throw error;
    throw new QueryError('invalidRequest');
  } finally {
    reader.releaseLock();
  }
}

export function apply(ctx, config = {}) {
  const entry = ctx.fiber.entry;
  const logger = ctx.logger(name);
  const pending = new Set();
  const cache = new Map();
  const cacheSources = new Map();
  const history = new Map();
  const failures = new Map();
  const routes = new Map(Object.entries(config.providers ?? {}));
  let settings = readSettings(config);
  let alertRules = normalizeAlerts(config.alerts);
  const response = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
  let storage;
  try {
    storage = typeof ctx.get === 'function' ? ctx.get('storageDomain') : undefined;
  } catch {
    storage = undefined;
  }
  let persistentDomain;
  let historyDomain;
  let usageDomain;
  let disposed = false;
  let ready = Promise.resolve();
  const usageLedger = createUsageLedger();
  let usageWrite = Promise.resolve();
  const usagePending = new Set();
  const qianwenService = createQianwenService({ credentials: ctx.credentials, logger });

  function accountClientMeta(raw) {
    let version = process.env.DSH_CLIENT_VERSION || process.env.DSH_VERSION || '';
    if (!version) {
      try { version = ctx.get('clientModules')?.graph?.()?.release?.version ?? ''; } catch { version = ''; }
    }
    if (typeof version !== 'string' || !version.trim() || /[^\x21-\x7e]/.test(version.trim())) version = 'web';
    const locale = typeof raw?.locale === 'string' && raw.locale.trim().length <= 64 ? raw.locale.trim() : 'zh-CN';
    const offset = Number(raw?.timezoneOffsetSeconds);
    const timezoneOffsetSeconds = Number.isInteger(offset) && Math.abs(offset) <= 86_400
      ? offset : -new Date().getTimezoneOffset() * 60;
    return { version: version.trim(), locale, timezoneOffsetSeconds };
  }

  function readSessionTitles() {
    const map = new Map();
    try {
      const service = ctx.get('sessions');
      if (typeof service?.list === 'function') {
        const list = service.list();
        for (const item of Array.isArray(list) ? list : []) {
          const id = typeof item?.id === 'string' ? item.id : '';
          if (id && typeof item?.title === 'string') map.set(id, cleanTitle(item.title));
          if (map.size >= 5000) break;
        }
      } else if (typeof service?.list?.getSnapshot === 'function') {
        for (const [key, row] of Object.entries(service.list.getSnapshot()?.byId ?? {})) {
          if (typeof row?.title === 'string') map.set(row?.id || key, cleanTitle(row.title));
        }
      }
    } catch (error) {
      logger.warn('Could not read live session titles for export (%s)', error?.code ?? 'hostError');
    }
    return map;
  }

  async function edit(mutate) {
    return ctx.configEditor.edit(entry, (current, inherited) => {
      const next = mutate(current, inherited);
      routes.clear();
      for (const [key, value] of Object.entries(next.providers ?? {})) routes.set(key, value);
      settings = readSettings(next);
      alertRules = normalizeAlerts(next.alerts);
      return next;
    });
  }

  function retain(id, result) {
    cache.delete(id);
    cache.set(id, result);
    while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  }

  function metricValue(metric) {
    if (typeof metric?.value === 'number') return Number.isFinite(metric.value) ? metric.value : null;
    if (typeof metric?.value !== 'string' || metric.value.length > 48
      || !/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(metric.value)) return null;
    const value = Number(metric.value);
    return Number.isFinite(value) ? value : null;
  }

  function metricLabel(metric) {
    const key = typeof metric?.key === 'string' ? metric.key.slice(0, 60) : '';
    const label = typeof metric?.label === 'string' && metric.label.length > 0 ? metric.label : key;
    return label.slice(0, 100);
  }

  function metricResetAt(result, metric) {
    let value = typeof metric?.resetAt === 'string' && metric.resetAt.length > 0 ? metric.resetAt : '';
    if (!value && result?.preset === 'openrouterKey' && metric?.key === 'effectiveRemaining') {
      value = typeof result.resetAt === 'string' ? result.resetAt : '';
    }
    if (!value || value.length > 40) return '';
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : '';
  }

  function historyKey(provider, sample) {
    return `${encodeURIComponent(provider)}:${Date.parse(sample.checkedAt)}`;
  }

  function compactHistorySample(result, sourceId = '') {
    const checkedAt = typeof result?.checkedAt === 'string' && Number.isFinite(Date.parse(result.checkedAt))
      ? result.checkedAt
      : new Date().toISOString();
    const metrics = (Array.isArray(result?.metrics) ? result.metrics : []).flatMap(metric => {
      const value = metricValue(metric);
      if (!metric || typeof metric.key !== 'string' || value === null) return [];
      return [{
        key: metric.key.slice(0, 60),
        label: metricLabel(metric),
        value,
        unit: typeof metric.unit === 'string' ? metric.unit.slice(0, 24) : '',
        scope: typeof metric.scope === 'string' ? metric.scope.slice(0, 100) : '',
        resetAt: metricResetAt(result, metric),
      }];
    });
    return {
      checkedAt,
      sourceId: typeof sourceId === 'string' ? sourceId.slice(0, 64) : '',
      metrics,
    };
  }

  async function pruneHistory() {
    const cutoff = Date.now() - settings.historyRetentionDays * 86_400_000;
    for (const [provider, samples] of history) {
      const ordered = samples.slice().sort((a, b) => Date.parse(a.checkedAt) - Date.parse(b.checkedAt));
      const kept = ordered.filter(sample => Date.parse(sample.checkedAt) >= cutoff).slice(-HISTORY_LIMIT);
      const keepKeys = new Set(kept.map(sample => historyKey(provider, sample)));
      for (const sample of ordered) {
        if (keepKeys.has(historyKey(provider, sample))) continue;
        if (historyDomain) {
          try { await historyDomain.table('snapshots').delete(historyKey(provider, sample)); } catch {}
        }
      }
      if (kept.length) history.set(provider, kept);
      else history.delete(provider);
    }
  }

  async function appendHistory(provider, result, sourceId = '') {
    const sample = compactHistorySample(result, sourceId);
    if (!sample.metrics.length) return;
    const samples = history.get(provider) ?? [];
    const previous = samples[samples.length - 1];
    const sameValues = previous && previous.sourceId === sample.sourceId
      && JSON.stringify(previous.metrics) === JSON.stringify(sample.metrics);
    const age = previous ? Date.parse(sample.checkedAt) - Date.parse(previous.checkedAt) : Infinity;
    if (sameValues && age >= 0 && age < 300_000) return;
    samples.push(sample);
    samples.sort((a, b) => Date.parse(a.checkedAt) - Date.parse(b.checkedAt));
    history.set(provider, samples);
    await pruneHistory();
    if (!historyDomain || !(history.get(provider) ?? []).some(item => historyKey(provider, item) === historyKey(provider, sample))) return;
    try {
      await historyDomain.table('snapshots').put(historyKey(provider, sample), { provider, sample });
    } catch (error) {
      logger.warn('Could not persist usage history for %s (%s)', provider, error?.code ?? 'hostError');
    }
  }

  function metricIdentity(metric) {
    return [
      typeof metric?.key === 'string' ? metric.key.slice(0, 60) : '',
      metricLabel(metric),
      typeof metric?.unit === 'string' ? metric.unit.slice(0, 24) : '',
      typeof metric?.scope === 'string' ? metric.scope.slice(0, 100) : '',
    ].join('\u0000');
  }

  function historySummary(provider, result) {
    if (!result || !Array.isArray(result.metrics)) return [];
    const samples = history.get(provider) ?? [];
    const sourceId = cacheSources.get(provider) ?? '';
    const checkedAt = Date.parse(result.checkedAt);
    if (!Number.isFinite(checkedAt)) return [];
    return result.metrics.flatMap(metric => {
      const value = metricValue(metric);
      if (value === null) return [];
      const identity = metricIdentity(metric);
      const resetAt = metricResetAt(result, metric);
      const points = [];
      for (const sample of samples) {
        const at = Date.parse(sample.checkedAt);
        if (!Number.isFinite(at) || at > checkedAt) continue;
        const found = sample.metrics.find(item => metricIdentity(item) === identity);
        if (!found) continue;
        if (!sourceId || sample.sourceId !== sourceId) continue;
        if (resetAt) {
          if (found.resetAt !== resetAt || at >= Date.parse(resetAt)) continue;
        } else if (found.resetAt) continue;
        const previous = points[points.length - 1];
        if (previous?.at === sample.checkedAt) previous.value = found.value;
        else points.push({ at: sample.checkedAt, value: found.value });
      }
      const visiblePoints = points.slice(-60);
      let ratePerDay = null;
      let daysToEmpty = null;
      let estimatedAt = null;
      const predictable = ['balance', 'remaining', 'effectiveRemaining', 'planWindow'].includes(metric.key);
      const resetAtTimestamp = Date.parse(resetAt);
      const resetWindowKnown = !['effectiveRemaining', 'planWindow'].includes(metric.key)
        || (resetAt && Number.isFinite(resetAtTimestamp) && resetAtTimestamp > checkedAt);
      if (predictable && resetWindowKnown && points.length >= 3 && value >= 0) {
        const first = points[0];
        const last = points[points.length - 1];
        const span = Date.parse(last.at) - Date.parse(first.at);
        const monotonic = points.every((point, index) => index === 0 || point.value <= points[index - 1].value);
        const consumed = first.value - last.value;
        if (span >= 3_600_000 && monotonic && consumed > 0 && last.value === value) {
          const exactRatePerDay = consumed / span * 86_400_000;
          const remainingDays = value === 0 ? 0 : value / exactRatePerDay;
          const depletionTime = Date.parse(last.at) + remainingDays * 86_400_000;
          if (Number.isFinite(exactRatePerDay) && exactRatePerDay > 0
            && Number.isFinite(remainingDays) && Number.isFinite(new Date(depletionTime).getTime())) {
            ratePerDay = Number(exactRatePerDay.toFixed(6)) || exactRatePerDay;
            daysToEmpty = Number(remainingDays.toFixed(2));
            estimatedAt = new Date(depletionTime).toISOString();
          }
        }
      }
      return [{
        key: metric.key,
        label: metricLabel(metric),
        unit: metric.unit ?? '',
        scope: metric.scope ?? '',
        points: visiblePoints,
        ratePerDay,
        daysToEmpty,
        estimatedAt,
        sampleCount: points.length,
      }];
    });
  }

  function triggeredAlerts(provider, result) {
    const rule = alertRules[provider];
    if (!rule || !result || !Array.isArray(result.metrics)) return [];
    const alerts = [];
    for (const metric of result.metrics) {
      const value = metricValue(metric);
      if (value === null) continue;
      if (rule.balanceThreshold !== null && ['balance', 'remaining', 'effectiveRemaining'].includes(metric.key)
        && (metric.unit ?? '') === rule.balanceUnit && value <= rule.balanceThreshold) {
        alerts.push({ key: metric.key, label: metricLabel(metric), value, unit: metric.unit ?? '', threshold: rule.balanceThreshold, kind: 'balance' });
      }
      if (rule.balanceThreshold !== null && metric.key === 'planWindow' && metric.unit !== '%'
        && (metric.unit ?? '') === rule.balanceUnit && value <= rule.balanceThreshold) {
        alerts.push({ key: metric.key, label: metricLabel(metric), value, unit: metric.unit ?? '', threshold: rule.balanceThreshold, kind: 'balance' });
      }
      if (rule.planPercent !== null && metric.key === 'planWindow' && metric.unit === '%' && value <= rule.planPercent) {
        alerts.push({ key: metric.key, label: metricLabel(metric), value, unit: '%', threshold: rule.planPercent, kind: 'plan' });
      }
    }
    return alerts;
  }

  async function remember(id, result, sourceId) {
    retain(id, result);
    cacheSources.set(id, sourceId);
    if (persistentDomain) {
      try {
        await persistentDomain.table('results').put(id, { result, sourceId });
      } catch (error) {
        logger.warn('Could not persist usage cache for %s (%s)', id, error?.code ?? 'hostError');
      }
    }
    await appendHistory(id, result, sourceId);
  }

  async function restoreCache() {
    if (!storage || typeof storage.open !== 'function') return;
    for (let attempt = 0; attempt < 40 && !disposed; attempt += 1) {
      try {
        const domain = await storage.open(CACHE_DOMAIN);
        if (disposed) {
          await domain.close().catch(() => {});
          return;
        }
        for (const [provider, record] of domain.table('results').entries()) {
          retain(provider, record.result);
          if (typeof record.sourceId === 'string' && record.sourceId) cacheSources.set(provider, record.sourceId);
        }
        persistentDomain = domain;
        return;
      } catch (error) {
        if (error?.code === 'already-open' && attempt < 39) {
          await new Promise(resolve => setTimeout(resolve, 50));
          continue;
        }
        logger.warn('Could not open the persistent usage cache; using memory only (%s)', error?.code ?? 'hostError');
        return;
      }
    }
  }

  async function restoreHistory() {
    if (!storage || typeof storage.open !== 'function') return;
    for (let attempt = 0; attempt < 40 && !disposed; attempt += 1) {
      try {
        const domain = await storage.open(HISTORY_DOMAIN);
        if (disposed) {
          await domain.close().catch(() => {});
          return;
        }
        for (const [, record] of domain.table('snapshots').entries()) {
          const sample = compactHistorySample(record.sample, record.sample.sourceId ?? '');
          if (!history.has(record.provider)) history.set(record.provider, []);
          history.get(record.provider).push(sample);
        }
        for (const samples of history.values()) samples.sort((a, b) => Date.parse(a.checkedAt) - Date.parse(b.checkedAt));
        historyDomain = domain;
        await pruneHistory();
        return;
      } catch (error) {
        if (error?.code === 'already-open' && attempt < 39) {
          await new Promise(resolve => setTimeout(resolve, 50));
          continue;
        }
        logger.warn('Could not open usage history; using memory only (%s)', error?.code ?? 'hostError');
        return;
      }
    }
  }

  async function restoreUsage() {
    if (!storage || typeof storage.open !== 'function') return;
    for (let attempt = 0; attempt < 40 && !disposed; attempt += 1) {
      try {
        const domain = await storage.open(USAGE_DOMAIN);
        if (disposed) {
          await domain.close().catch(() => {});
          return;
        }
        const days = [];
        for (const [key, record] of domain.table('days').entries()) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !isValidDay(record)) continue;
          days.push([key, record]);
        }
        let last = null;
        for (const [key, record] of domain.table('meta').entries()) {
          if (key === 'last' && isValidLast(record)) last = record;
        }
        usageLedger.importData(days, last);
        usageDomain = domain;
        return;
      } catch (error) {
        if (error?.code === 'already-open' && attempt < 39) {
          await new Promise(resolve => setTimeout(resolve, 50));
          continue;
        }
        logger.warn('Could not open the usage ledger; keeping usage in memory only (%s)', error?.code ?? 'hostError');
        return;
      }
    }
  }

  ready = Promise.all([restoreCache(), restoreHistory(), restoreUsage()]).then(async () => {
    for (const [provider, result] of cache) {
      const sourceId = cacheSources.get(provider);
      if (sourceId && (!history.has(provider) || history.get(provider).length === 0)) {
        await appendHistory(provider, result, sourceId);
      }
    }
    await pruneHistory();
  }).catch(error => {
    logger.warn('Could not restore persistent usage data; using available memory (%s)', error?.code ?? 'hostError');
  });

  function queueUsageWrite(change) {
    if (!usageDomain) return;
    const dayKey = change.dayKey;
    const day = change.day;
    const last = change.last;
    usageWrite = usageWrite.then(async () => {
      if (!usageDomain) return;
      await usageDomain.table('days').put(dayKey, day);
      if (last) await usageDomain.table('meta').put('last', last);
    }).catch(error => {
      logger.warn('Could not persist usage ledger (%s)', error?.code ?? 'hostError');
    });
  }

  function captureUsage(options, usage, atMs) {
    const job = ready.then(() => {
      if (!settings.enabled) return;
      const change = usageLedger.record({
        atMs,
        provider: options?.provider,
        model: options?.model,
        sessionId: options?.sessionId,
        usage,
      });
      queueUsageWrite(change);
    }).catch(error => {
      logger.warn('Could not record model usage (%s)', error?.code ?? 'hostError');
    });
    usagePending.add(job);
    job.finally(() => usagePending.delete(job));
    return job;
  }

  const offStream = ctx.on('llm/stream', (options, next) => {
    return (async function * trackUsage() {
      let lastUsage = null;
      try {
        for await (const chunk of next()) {
          if (chunk?.type === 'usage' && chunk.usage && typeof chunk.usage === 'object') lastUsage = chunk.usage;
          yield chunk;
        }
      } finally {
        if (lastUsage) await captureUsage(options, lastUsage, Date.now());
      }
    })();
  });

  const sharedBaseUrls = new Map();
  const sharedDescriptors = { at: 0, list: [] };

  function providerBaseUrl(provider) {
    const hit = sharedBaseUrls.get(provider);
    if (hit && Date.now() - hit.at < 15000) return hit.url;
    let value = '';
    try {
      const entries = typeof ctx.llm?.listConfigurableProviders === 'function' ? ctx.llm.listConfigurableProviders() : [];
      const entry = entries.find(item => item.provider === provider);
      const settingsService = ctx.get('settings');
      if (entry?.settingsNs && Date.now() - sharedDescriptors.at > 15000) {
        sharedDescriptors.list = typeof settingsService?.describe === 'function' ? settingsService.describe({ redactSecrets: true }) ?? [] : [];
        sharedDescriptors.at = Date.now();
      }
      value = baseUrlFromDescriptors(provider, entries, sharedDescriptors.list);
    } catch {
      value = '';
    }
    sharedBaseUrls.set(provider, { at: Date.now(), url: value });
    return value;
  }

  const MODEL_CATALOG_TTL = 10 * 60 * 1000;
  const MODEL_CATALOG_FAILURE_TTL = 60 * 1000;
  const MODEL_CATALOG_LIMIT = 300;
  const MODEL_CATALOG_TIMEOUT = 8000;
  const modelCatalog = new Map();
  const modelPending = new Map();

  function normalizeModelEntry(entry) {
    const id = typeof entry?.id === 'string' ? entry.id.trim() : '';
    if (!id) return null;
    const name = typeof entry?.name === 'string' && entry.name.trim() ? entry.name.trim() : id;
    return { id: id.slice(0, 160), name: name.slice(0, 160) };
  }

  function withTimeout(promise, ms) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('model catalog timeout')), ms);
      timer.unref?.();
      Promise.resolve(promise).then(
        value => { clearTimeout(timer); resolve(value); },
        error => { clearTimeout(timer); reject(error); },
      );
    });
  }

  /**
   * 列出单个服务商公布的模型目录。宿主按服务商隔离失败，插件也保持同样的隔离：
   * 一家服务商取不到目录只影响它自己，其它服务商照常返回。
   */
  async function listProviderModels(provider, refresh = false) {
    const hit = modelCatalog.get(provider);
    const ttl = hit?.failed ? MODEL_CATALOG_FAILURE_TTL : MODEL_CATALOG_TTL;
    if (!refresh && hit && Date.now() - hit.at < ttl) return hit.models;
    const pending = modelPending.get(provider);
    if (pending) return pending;
    const llm = ctx.llm;
    if (!llm || typeof llm.listModels !== 'function') {
      modelCatalog.set(provider, { at: Date.now(), models: [], failed: false, unsupported: true });
      return [];
    }
    const task = Promise.resolve()
      .then(() => withTimeout(Promise.resolve(llm.listModels(provider)), MODEL_CATALOG_TIMEOUT))
      .then(list => {
        const models = [];
        const seen = new Set();
        for (const entry of Array.isArray(list) ? list : []) {
          const normalized = normalizeModelEntry(entry);
          if (!normalized || seen.has(normalized.id)) continue;
          seen.add(normalized.id);
          models.push(normalized);
          if (models.length >= MODEL_CATALOG_LIMIT) break;
        }
        modelCatalog.set(provider, { at: Date.now(), models, failed: false });
        return models;
      })
      .catch(error => {
        logger.warn('Model catalog lookup failed for %s (%s)', provider, error instanceof Error ? error.message : 'unknown');
        modelCatalog.set(provider, { at: Date.now(), models: [], failed: true });
        return [];
      })
      .then(models => {
        modelPending.delete(provider);
        return models;
      });
    modelPending.set(provider, task);
    return task;
  }

  /**
   * 读取单个服务商已缓存的模型目录，不触发网络请求。缓存为空且从未成功过时返回空数组。
   */
  function cachedModels(provider) {
    return modelCatalog.get(provider)?.models ?? [];
  }

  function catalogState(provider) {
    const hit = modelCatalog.get(provider);
    if (!hit) return 'loading';
    if (hit.failed) return 'failed';
    if (hit.unsupported) return 'unsupported';
    return hit.models.length > 0 ? 'ready' : 'empty';
  }

  /**
   * 后台补齐模型目录：失败只记日志，绝不影响服务商列表本身。
   */
  function refreshModelsInBackground(provider) {
    const hit = modelCatalog.get(provider);
    const ttl = hit?.failed ? MODEL_CATALOG_FAILURE_TTL : MODEL_CATALOG_TTL;
    if (hit && Date.now() - hit.at < ttl) return;
    void listProviderModels(provider, true).catch(() => {});
  }

  async function resolveCredential(provider, query) {
    if (query.kind === 'plan' && query.preset === 'openDesign') {
      if (query.ref) {
        const stored = (await ctx.credentials.resolve(query.ref))?.value;
        if (stored) return stored;
      }
      return readVelaControlCredential()?.value;
    }
    if (query.ref) return (await ctx.credentials.resolve(query.ref))?.value;
    for (const ref of nativeRefs(ctx.llm, provider)) {
      const value = (await ctx.credentials.resolve(ref))?.value;
      if (value) return value;
    }
    return undefined;
  }

  function normalizeSaved(saved, provider) {
    if (saved.kind === 'plan') return normalizePlan(saved);
    if (saved.kind === 'script') return normalizeScript(saved);
    return resolveApiQuery(saved, () => providerBaseUrl(provider));
  }

  function querySourceId(query) {
    return createHash('sha256').update(JSON.stringify(query)).digest('hex');
  }

  async function run(provider, saved, signal, { persist = true, clientMeta } = {}) {
    let credential;
    try {
      const query = normalizeSaved(saved, provider);
      const timeout = settings.timeoutSeconds * 1000;
      let result;
      if (query.preset === 'deepseekAccount') {
        result = await queryDeepSeekHostAccount(() => ctx.get('deepseekAccount'), accountClientMeta(clientMeta));
      } else if (query.kind === 'plan' && query.preset === 'hostCredits') {
        result = await queryHostCredits(ctx.get('creditBalance'), provider);
      } else if (query.kind === 'plan' && query.preset === 'arkCli') {
        result = await queryArkCodingPlan(query, { timeoutMs: Math.min(timeout, 15_000) });
      } else {
        const needsCredential = query.kind === 'plan' || query.kind === 'script' || query.auth !== 'none';
        credential = needsCredential ? await resolveCredential(provider, query) : undefined;
        if (query.kind === 'plan' && query.preset === 'openDesign' && !credential) {
          throw new QueryError('openDesignCredentialMissing');
        }
        result = query.kind === 'plan'
          ? await queryPlan(query, credential, signal, timeout)
          : query.kind === 'script'
            ? await queryScript(query, credential, signal, timeout)
            : await queryUsage(query, credential, signal, timeout);
        if (credential && query.preset !== 'qianwen') assertNoCredentialEcho(result.metrics, credential);
      }
      const stamped = { ...result, preset: query.preset, kind: query.kind ?? 'api', provider };
      if (stamped.checkedAt === undefined) stamped.checkedAt = new Date().toISOString();
      if (persist) {
        failures.delete(provider);
        await remember(provider, stamped, querySourceId(query));
      }
      return stamped;
    } catch (error) {
      if (persist) failures.set(provider, { at: new Date().toISOString(), code: error instanceof QueryError ? error.code : 'hostError' });
      throw error;
    }
  }

  async function refreshAll() {
    await ready;
    if (!settings.enabled || settings.intervalMinutes === 0 || pending.size > 0) return;
    for (const [provider, saved] of routes) {
      // Host-owned DeepSeek login balance is only queried on explicit user action.
      if (!saved || saved.preset === 'deepseekAccount') continue;
      if (pending.has(provider)) continue;
      pending.add(provider);
      try {
        await run(provider, saved, AbortSignal.timeout(settings.timeoutSeconds * 1000));
      } catch (error) {
        logger.warn('Scheduled usage refresh failed for %s (%s)', provider, error instanceof QueryError ? error.code : 'hostError');
      } finally {
        pending.delete(provider);
      }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }

  function overview() {
    const names = new Map(ctx.llm.listProviders().map(({ id, name: title }) => [id, title]));
    const items = [];
    for (const [provider, saved] of routes) {
      if (!saved) continue;
      const result = cache.get(provider) ?? null;
      items.push({
        provider,
        name: names.get(provider) ?? provider,
        kind: result?.kind ?? saved.kind ?? 'api',
        preset: result?.preset ?? saved.preset ?? '',
        result,
        models: cachedModels(provider),
        modelCount: cachedModels(provider).length,
        modelState: catalogState(provider),
        history: historySummary(provider, result),
        alert: alertRules[provider] ?? { balanceThreshold: null, balanceUnit: '', planPercent: null },
        triggeredAlerts: triggeredAlerts(provider, result),
        failure: failures.get(provider) ?? null,
      });
    }
    const usage = usageLedger.snapshot('7d');
    return {
      enabled: settings.enabled,
      settings,
      items,
      configuredProviders: [...routes.entries()].filter(([, saved]) => Boolean(saved)).map(([provider]) => provider),
      usageBrief: {
        today: publicBucket(usage.totals.today),
        last: usage.last,
        day: publicBucket(usage.totals.today),
        budgets: budgetSummary(usage.totals.today, usage.totals.month, settings.budgets),
      },
      budgets: budgetSummary(usage.totals.today, usage.totals.month, settings.budgets),
    };
  }

  async function dispatch(input, signal) {
    await ready;
    if (input.action === 'providers') {
      const providers = ctx.llm.listProviders();
      for (const { id } of providers) refreshModelsInBackground(id);
      return {
        providers: providers.map(({ id, name: title }) => {
          const saved = routes.get(id);
          const models = cachedModels(id);
          return {
            id, name: title, refs: nativeRefs(ctx.llm, id),
            enabled: Boolean(saved),
            kind: saved?.kind ?? '',
            preset: saved?.preset ?? '',
            url: saved?.url ?? saved?.baseUrl ?? '',
            reuseUrl: saved?.kind === undefined || saved?.kind === 'api' ? providerBaseUrl(id) : '',
            models,
            modelCount: models.length,
            modelState: catalogState(id),
          };
        }),
        plans: PLAN_LIST,
        settings,
      };
    }
    if (input.action === 'modelCatalog') {
      const refresh = input.refresh === true;
      if (input.provider) {
        const provider = providerId(input.provider);
        if (!ctx.llm.listProviders().some(item => item.id === provider)) throw new QueryError('invalidProvider');
        const models = await listProviderModels(provider, refresh);
        return { provider, models, modelCount: models.length, modelState: catalogState(provider) };
      }
      const providers = ctx.llm.listProviders();
      const catalogs = await Promise.all(providers.map(async ({ id }) => {
        const models = await listProviderModels(id, refresh);
        return { provider: id, models, modelCount: models.length, modelState: catalogState(id) };
      }));
      return { catalogs };
    }
    if (input.action === 'saveSettings') {
      const enabled = input.enabled !== false;
      const timeoutSeconds = clamp(input.timeoutSeconds, 3, 60, 10);
      const intervalMinutes = clamp(input.intervalMinutes, 0, 1440, 30);
      const historyRetentionDays = clamp(input.historyRetentionDays, 1, 365, settings.historyRetentionDays);
      const display = input.display === undefined ? settings.display : normalizeDisplay(input.display);
      const showUnconfigured = input.showUnconfigured === undefined ? settings.showUnconfigured : input.showUnconfigured !== false;
      const dockPosition = input.dockPosition === undefined ? settings.dockPosition : normalizeDockPosition(input.dockPosition);
      const sidebarCurrentProviderOnly = input.sidebarCurrentProviderOnly === undefined
        ? settings.sidebarCurrentProviderOnly
        : input.sidebarCurrentProviderOnly === true;
      const cardStyle = input.cardStyle === undefined ? settings.cardStyle : normalizeCardStyle(input.cardStyle);
      const showUsagePill = input.showUsagePill === undefined ? settings.showUsagePill : input.showUsagePill !== false;
      const showSidebarLauncher = input.showSidebarLauncher === undefined
        ? settings.showSidebarLauncher
        : input.showSidebarLauncher !== false;
      let budgets = settings.budgets;
      if (input.budgets !== undefined) {
        try { budgets = validateBudgets(input.budgets); } catch { throw new QueryError('invalidBudget'); }
      }
      await edit(current => ({ ...current, enabled, timeoutSeconds, intervalMinutes, historyRetentionDays, showUnconfigured, display, dockPosition, sidebarCurrentProviderOnly, cardStyle, showUsagePill, showSidebarLauncher, budgets }));
      await pruneHistory();
      schedule();
      logger.info('Global settings updated (budget currency=%s, daily=%s, monthly=%s, sidebarLauncher=%s)',
        budgets.currency, budgets.daily ?? 'off', budgets.monthly ?? 'off', showSidebarLauncher ? 'on' : 'off');
      return { settings };
    }
    if (input.action === 'saveAlert') {
      const provider = providerId(input.provider);
      if (!ctx.llm.listProviders().some(item => item.id === provider)) throw new QueryError('invalidProvider');
      const alert = validateAlert(input.alert);
      const nextAlerts = { ...alertRules };
      if (alert.balanceThreshold === null && alert.planPercent === null) delete nextAlerts[provider];
      else nextAlerts[provider] = alert;
      await edit(current => ({ ...current, alerts: nextAlerts }));
      const result = cache.get(provider) ?? null;
      return {
        alert: alertRules[provider] ?? { balanceThreshold: null, balanceUnit: '', planPercent: null },
        triggeredAlerts: triggeredAlerts(provider, result),
      };
    }
    if (input.action === 'overview') {
      for (const { id } of ctx.llm.listProviders()) refreshModelsInBackground(id);
      return overview();
    }
    if (input.action === 'refreshAll') {
      if (!settings.enabled) throw new QueryError('disabled');
      for (const [provider, saved] of routes) {
        if (!saved || pending.has(provider) || pending.size >= 8) continue;
        pending.add(provider);
        try {
          await run(provider, saved, AbortSignal.timeout(settings.timeoutSeconds * 1000));
        } catch (error) {
          logger.warn('Quick refresh failed for %s (%s)', provider, error instanceof QueryError ? error.code : 'hostError');
        } finally {
          pending.delete(provider);
        }
      }
      return overview();
    }
    if (input.action === 'usage') {
      const range = input.range === undefined ? '7d' : input.range;
      if (!USAGE_RANGES.includes(range)) throw new QueryError('invalidRequest');
      const usage = usageLedger.snapshot(range);
      usage.providerNames = Object.fromEntries(ctx.llm.listProviders().map(({ id, name: title }) => [id, title]));
      usage.budgets = budgetSummary(usage.totals.today, usage.totals.month, settings.budgets);
      return { usage, settings };
    }
    if (input.action === 'usageMonth') {
      const fallbackMonth = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 7);
      const monthKey = input.month === undefined ? fallbackMonth : input.month;
      const monthData = usageLedger.monthView(monthKey);
      if (!monthData) throw new QueryError('invalidMonth');
      return {
        monthData,
        providerNames: Object.fromEntries(ctx.llm.listProviders().map(({ id, name: title }) => [id, title])),
        settings,
      };
    }
    if (input.action === 'usageDay') {
      const day = usageLedger.dayDetail(input.date);
      if (!day) throw new QueryError('invalidDay');
      return {
        day,
        providerNames: Object.fromEntries(ctx.llm.listProviders().map(({ id, name: title }) => [id, title])),
      };
    }
    if (input.action === 'exportUsage') {
      const format = input.format;
      if (!['dailyCsv', 'sessionsCsv', 'json'].includes(format)) throw new QueryError('invalidRequest');
      const range = input.range === undefined ? 'all' : input.range;
      if (!USAGE_RANGES.includes(range)) throw new QueryError('invalidRequest');
      const exported = usageLedger.exportData(range);
      const titles = readSessionTitles();
      const stamp = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
      const base = `dsh-api-limit-${range}-${stamp}`;
      logger.info('Usage export generated (%s, range=%s, days=%d, sessions=%d)', format, range, exported.days.length, exported.sessions.length);
      if (format === 'dailyCsv') {
        return { download: { filename: `${base}-daily.csv`, mime: 'text/csv;charset=utf-8', content: dailyCsv(exported.days) } };
      }
      if (format === 'sessionsCsv') {
        return { download: { filename: `${base}-sessions.csv`, mime: 'text/csv;charset=utf-8', content: sessionsCsv(exported.sessions, titles) } };
      }
      const usage = usageLedger.snapshot(range);
      const payload = usageJson({
        days: exported.days, sessions: exported.sessions, totals: usage.totals,
        budgets: budgetSummary(usage.totals.today, usage.totals.month, settings.budgets),
        prices: usage.prices, titles,
      });
      return {
        download: {
          filename: `${base}.json`, mime: 'application/json;charset=utf-8',
          content: JSON.stringify(payload, null, 2), schemaVersion: EXPORT_SCHEMA_VERSION,
        },
      };
    }
    if (input.action === 'qianwenAuth') {
      return { auth: await qianwenService.run(typeof input.op === 'string' ? input.op : 'status', signal) };
    }
    if (input.action === 'openDesignAuth') {
      return { auth: openDesignCredentialStatus() };
    }
    if (input.action === 'credential') {
      const ref = input.ref;
      if (typeof ref !== 'string' || !REF_PATTERN.test(ref)) throw new QueryError('invalidRef');
      if (input.op === 'save') {
        if (!isSecret(input.value)) throw new QueryError('invalidSecret');
        try {
          await ctx.credentials.set(ref, input.value);
        } catch {
          throw new QueryError('credentialReadOnly', 409);
        }
      } else if (input.op === 'forget') {
        await ctx.credentials.unset(ref);
      } else if (input.op !== 'describe') {
        throw new QueryError('invalidRequest');
      }
      const info = await ctx.credentials.describe(ref);
      return { credential: { ref, configured: info.configured, writable: info.writable, masked: info.masked ?? null, source: info.source ?? null } };
    }
    const provider = providerId(input.provider);
    if (!ctx.llm.listProviders().some(item => item.id === provider)) throw new QueryError('invalidProvider');
    if (input.action === 'read') {
      const cached = cache.get(provider) ?? null;
      return {
        query: routes.get(provider) ?? null,
        cached,
        settings,
        alert: alertRules[provider] ?? { balanceThreshold: null, balanceUnit: '', planPercent: null },
        history: historySummary(provider, cached),
        triggeredAlerts: triggeredAlerts(provider, cached),
        failure: failures.get(provider) ?? null,
      };
    }
    if (input.action === 'save' || input.action === 'remove') {
      const query = input.action === 'save'
        ? (input.query?.kind === 'plan'
          ? normalizePlan(input.query)
          : input.query?.kind === 'script'
            ? normalizeScript(input.query)
            : normalizeQuery(input.query))
        : null;
      await edit((current, inherited) => {
        const nextProviders = { ...current.providers };
        if (query) nextProviders[provider] = query;
        else if (inherited?.providers?.[provider]) nextProviders[provider] = null;
        else delete nextProviders[provider];
        const { routes: legacy, ...rest } = current;
        return { ...rest, providers: nextProviders };
      });
      logger.info('Settings updated for %s (%s)', provider, input.action);
      return { query };
    }
    if (input.action !== 'query' && input.action !== 'trial') throw new QueryError('invalidRequest');
    if (!settings.enabled) throw new QueryError('disabled');
    if (pending.has(provider) || pending.size >= 8) throw new QueryError('busy', 429);
    const trial = input.action === 'trial';
    const saved = trial ? input.query : routes.get(provider);
    if (!saved) throw new QueryError('notConfigured');
    pending.add(provider);
    try {
      const result = await run(provider, saved, signal, { persist: !trial, clientMeta: input.clientMeta });
      if (!trial) logger.info('Usage query succeeded for %s (%s)', provider, result.preset);
      return {
        result,
        trial,
        history: trial ? [] : historySummary(provider, result),
        triggeredAlerts: trial ? [] : triggeredAlerts(provider, result),
      };
    } finally {
      pending.delete(provider);
    }
  }

  let timer;
  function schedule() {
    clearInterval(timer);
    timer = undefined;
    if (!settings.enabled || settings.intervalMinutes === 0) return;
    timer = setInterval(() => { refreshAll().catch(() => {}); }, settings.intervalMinutes * 60_000);
    timer.unref?.();
  }

  const dispose = ctx.connection.fetch.register({
    path: '/api/dsh-api-limit', methods: ['POST'], requestBody: 'streaming',
    async fetch(request) {
      let action = 'unknown';
      let target = '-';
      try {
        const input = await readInput(request);
        if (typeof input.action === 'string' && /^[A-Za-z]{1,32}$/.test(input.action)) action = input.action;
        if (typeof input.provider === 'string' && input.provider.length <= 120) target = input.provider;
        else if (typeof input.op === 'string' && /^[A-Za-z]{1,20}$/.test(input.op)) target = input.op;
        return response(await dispatch(input, request.signal));
      } catch (error) {
        const failure = error instanceof QueryError ? error : new QueryError('hostError', 500);
        logger.warn('Usage request failed (action=%s, target=%s, code=%s, status=%d)', action, target, failure.code, failure.status);
        return response({ error: failure.code, upstreamStatus: failure.upstreamStatus, detail: failure.detail }, failure.status);
      }
    },
  });

  void Promise.resolve().then(() => { schedule(); });

  async function cleanup() {
    disposed = true;
    clearInterval(timer);
    dispose();
    qianwenService.cancel();
    if (typeof offStream === 'function') offStream();
    await ready.catch(() => {});
    await Promise.allSettled([...usagePending]);
    await usageWrite.catch(() => {});
    const domain = persistentDomain;
    persistentDomain = undefined;
    if (domain) await domain.close().catch(() => {});
    const historyStore = historyDomain;
    historyDomain = undefined;
    if (historyStore) await historyStore.close().catch(() => {});
    const usageStore = usageDomain;
    usageDomain = undefined;
    if (usageStore) await usageStore.close().catch(() => {});
  }
  if (typeof ctx.effect === 'function') ctx.effect(() => cleanup);
  else ctx.on('dispose', cleanup);
}
