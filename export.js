/**
 * Secret-free export projections for the local model usage ledger.
 *
 * Only explicitly allow-listed aggregate fields are copied. Callers must never
 * pass configuration objects, credentials, upstream responses or message text.
 */

export const EXPORT_SCHEMA_VERSION = '1.0.0';

const CSV_FORMULA_PREFIX = /^[\t\r\n ]*[=+\-@]/;

function finiteOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function countOrZero(value) {
  const number = finiteOrNull(value);
  return number !== null && number >= 0 ? Math.floor(number) : 0;
}

function textOrNull(value, max = 500) {
  if (typeof value !== 'string') return null;
  return value.replace(/[\u0000\r\n]/g, ' ').slice(0, max);
}

export function cleanTitle(value) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 200) : '';
}

function safeCost(value, unpricedCalls) {
  const unpriced = countOrZero(unpricedCalls);
  if (unpriced > 0) return null;
  return finiteOrNull(value);
}

function tokenFields(value = {}) {
  return {
    calls: countOrZero(value.calls),
    inputTokens: countOrZero(value.inputTokens),
    cacheReadTokens: countOrZero(value.cacheReadTokens),
    cacheWriteTokens: countOrZero(value.cacheWriteTokens),
    outputTokens: countOrZero(value.outputTokens),
    tokens: countOrZero(value.tokens),
    unpricedCalls: countOrZero(value.unpricedCalls),
  };
}

export function csvCell(value, isText = false) {
  if (value === null || value === undefined) return '""';
  let rendered = String(value);
  if (isText && CSV_FORMULA_PREFIX.test(rendered)) rendered = `'${rendered}`;
  return `"${rendered.replaceAll('"', '""')}"`;
}

function csvDocument(rows) {
  return `\uFEFF${rows.map(row => row.map(cell => csvCell(cell[0], cell[1] === true)).join(',')).join('\r\n')}\r\n`;
}

function costCells(entry) {
  const unpriced = countOrZero(entry.unpricedCalls);
  return {
    usd: unpriced > 0 ? null : safeCost(entry.costUsd, unpriced),
    cny: unpriced > 0 ? null : safeCost(entry.costCny, unpriced),
  };
}

/** Daily provider/model rows from ledger export rows. */
export function dailyCsv(days) {
  const rows = [[
    ['date'], ['provider'], ['model'], ['calls'],
    ['input_tokens'], ['cache_read_tokens'], ['cache_write_tokens'], ['output_tokens'],
    ['total_tokens'], ['unpriced_calls'], ['estimated_cost_usd'], ['estimated_cost_cny'],
  ]];
  for (const day of Array.isArray(days) ? days : []) {
    if (!day || typeof day !== 'object') continue;
    for (const entry of Array.isArray(day.models) ? day.models : []) {
      if (!entry || typeof entry !== 'object') continue;
      const fields = tokenFields(entry);
      const { usd: costUsd, cny: costCny } = costCells(entry);
      rows.push([
        [textOrNull(day.date, 10), true],
        [textOrNull(entry.provider, 160), true],
        [textOrNull(entry.model, 160), true],
        [fields.calls],
        [fields.inputTokens], [fields.cacheReadTokens], [fields.cacheWriteTokens], [fields.outputTokens],
        [fields.tokens], [fields.unpricedCalls], [costUsd], [costCny],
      ]);
    }
  }
  return csvDocument(rows);
}

/** Session rows. Models stay joined inside one row so totals are never duplicated. */
export function sessionsCsv(sessions, titles) {
  const rows = [[
    ['session_id'], ['title'], ['models'], ['calls'],
    ['input_tokens'], ['cache_read_tokens'], ['cache_write_tokens'], ['output_tokens'],
    ['total_tokens'], ['unpriced_calls'], ['estimated_cost_usd'], ['estimated_cost_cny'], ['last_active'],
  ]];
  for (const session of Array.isArray(sessions) ? sessions : []) {
    if (!session || typeof session !== 'object') continue;
    const id = textOrNull(session.sessionId, 160) ?? '';
    const fields = tokenFields(session);
    const { usd: costUsd, cny: costCny } = costCells(session);
    const title = titles instanceof Map ? (titles.get(id) ?? '') : cleanTitle(titles?.[id]);
    const lastAt = Number.isFinite(session.lastAt) && session.lastAt > 0
      ? new Date(session.lastAt).toISOString() : '';
    rows.push([
      [id, true], [cleanTitle(title), true],
      [Array.isArray(session.models) ? session.models.filter(m => typeof m === 'string').slice(0, 64).join(' | ') : '', true],
      [fields.calls], [fields.inputTokens], [fields.cacheReadTokens], [fields.cacheWriteTokens], [fields.outputTokens],
      [fields.tokens], [fields.unpricedCalls], [costUsd], [costCny], [lastAt, true],
    ]);
  }
  return csvDocument(rows);
}

function bucketProjection(value = {}) {
  const fields = tokenFields(value);
  const { usd: costUsd, cny: costCny } = costCells(value);
  const prompt = fields.inputTokens + fields.cacheReadTokens + fields.cacheWriteTokens;
  return {
    ...fields,
    cacheHitRate: prompt > 0 ? Math.round((fields.cacheReadTokens / prompt) * 1e6) / 1e6 : null,
    estimatedCostUsd: costUsd,
    estimatedCostCny: costCny,
    costComplete: fields.unpricedCalls === 0,
  };
}

function budgetWindowProjection(value = {}) {
  return {
    limit: finiteOrNull(value.limit),
    currency: textOrNull(value.currency, 8),
    estimatedSpend: finiteOrNull(value.estimatedSpend),
    percent: finiteOrNull(value.percent),
    costComplete: value.costComplete === true,
    level: textOrNull(value.level, 16),
  };
}

/** Versioned JSON projection containing only public aggregate fields. */
export function usageJson({ days = [], sessions = [], totals = {}, budgets = null, prices = {}, titles = new Map() } = {}, exportedAt = Date.now()) {
  const when = Number.isFinite(exportedAt) ? exportedAt : Date.now();
  const titleMap = titles instanceof Map ? titles : new Map(Object.entries(titles ?? {}));
  return {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: new Date(when).toISOString(),
    timezone: 'Asia/Shanghai',
    totals: {
      today: bucketProjection(totals.today),
      month: bucketProjection(totals.month),
      all: bucketProjection(totals.all),
    },
    budgets: budgets ? {
      currency: textOrNull(budgets.currency, 8),
      daily: budgetWindowProjection(budgets.daily),
      monthly: budgetWindowProjection(budgets.monthly),
    } : null,
    days: (Array.isArray(days) ? days : []).map(day => ({
      date: textOrNull(day.date, 10),
      ...bucketProjection(day),
      models: (Array.isArray(day.models) ? day.models : []).map(entry => ({
        provider: textOrNull(entry.provider, 160),
        model: textOrNull(entry.model, 160),
        ...bucketProjection(entry),
      })),
    })),
    sessions: (Array.isArray(sessions) ? sessions : []).map(session => ({
      sessionId: textOrNull(session.sessionId, 160) ?? '',
      title: cleanTitle(titleMap.get(textOrNull(session.sessionId, 160) ?? '') ?? ''),
      models: Array.isArray(session.models) ? session.models.filter(m => typeof m === 'string').slice(0, 64) : [],
      firstAt: Number.isFinite(session.firstAt) ? session.firstAt : 0,
      lastAt: Number.isFinite(session.lastAt) ? session.lastAt : 0,
      ...bucketProjection(session),
    })),
    pricing: {
      currency: 'USD',
      fxUsdToCny: 7.1,
      prices: prices && typeof prices === 'object' ? prices : {},
    },
  };
}
