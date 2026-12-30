const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const BEIJING_OFFSET_MS = 8 * HOUR_MS;
const SAFE_INT = Number.MAX_SAFE_INTEGER;

export const USD_TO_CNY = 7.1;
export const USAGE_RANGES = ['7d', '30d', 'month', 'all'];
export const CALENDAR_WEEKS = 12;
export const BUDGET_CURRENCIES = ['CNY', 'USD'];
export const DEFAULT_BUDGETS = Object.freeze({ currency: 'CNY', daily: null, monthly: null });

// US dollars per one million tokens. DeepSeek publishes peak and off-peak
// prices in Beijing time; other models intentionally have no guessed price.
const PRICES = {
  'deepseek-v4-flash': {
    cacheHit: 0.003, cacheMiss: 0.15, output: 0.6,
    peak: { cacheHit: 0.006, cacheMiss: 0.3, output: 1.2 },
    offPeak: { cacheHit: 0.003, cacheMiss: 0.15, output: 0.6 },
  },
  'deepseek-v4-flash-vision-exp': {
    cacheHit: 0.003, cacheMiss: 0.15, output: 0.6,
    peak: { cacheHit: 0.006, cacheMiss: 0.3, output: 1.2 },
    offPeak: { cacheHit: 0.003, cacheMiss: 0.15, output: 0.6 },
  },
  'deepseek-v4.1-flash': {
    cacheHit: 0.003, cacheMiss: 0.15, output: 0.6,
    peak: { cacheHit: 0.006, cacheMiss: 0.3, output: 1.2 },
    offPeak: { cacheHit: 0.003, cacheMiss: 0.15, output: 0.6 },
  },
  'deepseek-flash': {
    cacheHit: 0.003, cacheMiss: 0.15, output: 0.6,
    peak: { cacheHit: 0.006, cacheMiss: 0.3, output: 1.2 },
    offPeak: { cacheHit: 0.003, cacheMiss: 0.15, output: 0.6 },
  },
  'deepseek-v4-pro': {
    cacheHit: 0.022, cacheMiss: 0.66, output: 1.98,
    peak: { cacheHit: 0.044, cacheMiss: 1.32, output: 3.96 },
    offPeak: { cacheHit: 0.022, cacheMiss: 0.66, output: 1.98 },
  },
};

// China's official 2026 public holiday schedule. Dates outside the table fall
// back to the weekday/weekend rule, which is conservative for DeepSeek pricing.
const CN_HOLIDAYS_2026 = new Set([
  '2026-01-01', '2026-01-02', '2026-01-03',
  '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18',
  '2026-02-19', '2026-02-20', '2026-02-21',
  '2026-04-04', '2026-04-05', '2026-04-06',
  '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05',
  '2026-06-19', '2026-06-20', '2026-06-21',
  '2026-09-25', '2026-09-26', '2026-09-27',
  '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04',
  '2026-10-05', '2026-10-06', '2026-10-07',
]);

function count(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.min(SAFE_INT, Math.floor(number));
}

function round(value, digits = 10) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function str(value, max = 160) {
  if (typeof value !== 'string') return '';
  return value.slice(0, max);
}

/** Return the canonical priced model key, or null when no price is known. */
export function normalizeModel(model) {
  const raw = String(model ?? '').toLowerCase().trim();
  if (!raw) return null;
  const tail = raw.includes('/') ? raw.slice(raw.lastIndexOf('/') + 1) : raw;
  if (Object.hasOwn(PRICES, tail)) return tail;
  const stripped = tail.replace(/-(official|preview|exp)(?=$|-)/g, '');
  if (Object.hasOwn(PRICES, stripped)) return stripped;
  if (!stripped.includes('deepseek')) return null;
  if (stripped.includes('v4-pro') || stripped.includes('v4pro')) return 'deepseek-v4-pro';
  if (stripped.includes('vision')) {
    // Only the published V4 Flash vision family is priced; do not fold an
    // unknown vision variant into a cheaper generic flash key.
    return /(?:^|-)v4-flash-vision(?:$|-)/.test(stripped) && !stripped.includes('vision-pro')
      ? 'deepseek-v4-flash-vision-exp' : null;
  }
  if (stripped.includes('v4.1-flash') || stripped.includes('v41-flash')) return 'deepseek-v4.1-flash';
  if (stripped.includes('v4-flash') || stripped.includes('v4flash')) return 'deepseek-v4-flash';
  if (stripped.includes('flash')) return 'deepseek-flash';
  return null;
}

/** Beijing calendar day key (YYYY-MM-DD) for an epoch millisecond. */
export function beijingDayKey(atMs) {
  const ms = Number.isFinite(Number(atMs)) ? Number(atMs) : Date.now();
  return new Date(ms + BEIJING_OFFSET_MS).toISOString().slice(0, 10);
}

function beijingDate(atMs) {
  const ms = Number.isFinite(Number(atMs)) ? Number(atMs) : Date.now();
  return new Date(ms + BEIJING_OFFSET_MS);
}

/** Whether DeepSeek's standard (peak) price applies at this instant. */
export function isPeakAt(atMs) {
  const date = beijingDate(atMs);
  const dow = date.getUTCDay();
  if (dow === 0 || dow === 6) return false;
  const key = date.toISOString().slice(0, 10);
  if (CN_HOLIDAYS_2026.has(key)) return false;
  const hour = date.getUTCHours();
  return (hour >= 9 && hour < 12) || (hour >= 14 && hour < 18);
}

function ratesFor(entry, atMs) {
  const peak = isPeakAt(atMs);
  const tier = peak ? entry.peak : entry.offPeak;
  const source = tier && typeof tier === 'object' ? tier : entry;
  const fallback = entry;
  const pick = (key) => {
    const value = source[key];
    if (Number.isFinite(value) && value >= 0) return value;
    const back = fallback[key];
    return Number.isFinite(back) && back >= 0 ? back : 0;
  };
  const cacheHit = pick('cacheHit');
  return {
    peak,
    cacheHit,
    cacheMiss: pick('cacheMiss'),
    output: pick('output'),
    cacheWrite: source.cacheWrite ?? cacheHit,
  };
}

/**
 * Price one provider call. Input is uncached input only; cache reads/writes
 * are separate buckets and reasoning tokens are already included in output.
 */
export function computeCost(model, usage, atMs = Date.now()) {
  const key = normalizeModel(model);
  const at = Number.isFinite(Number(atMs)) ? Number(atMs) : Date.now();
  if (key === null) {
    return { key: null, priced: false, peak: false, usd: 0, cny: 0 };
  }
  const entry = PRICES[key];
  const tier = ratesFor(entry, at);
  const input = count(usage?.inputTokens);
  const output = count(usage?.outputTokens);
  const cacheRead = count(usage?.cacheReadTokens);
  const cacheWrite = count(usage?.cacheWriteTokens);
  const usd = (input * tier.cacheMiss
    + output * tier.output
    + cacheRead * tier.cacheHit
    + cacheWrite * tier.cacheWrite) / 1_000_000;
  const safe = Number.isFinite(usd) && usd > 0 ? round(usd) : 0;
  return { key, priced: true, peak: tier.peak, usd: safe, cny: round(safe * USD_TO_CNY) };
}

/** Human-readable list price for a canonical model key (USD / 1M tokens). */
export function priceTable() {
  const result = {};
  for (const [key, entry] of Object.entries(PRICES)) {
    result[key] = {
      cacheHit: entry.cacheHit, cacheMiss: entry.cacheMiss, output: entry.output,
      peak: { ...entry.peak, cacheWrite: entry.peak.cacheWrite ?? entry.peak.cacheHit },
      offPeak: { ...entry.offPeak, cacheWrite: entry.offPeak.cacheWrite ?? entry.offPeak.cacheHit },
    };
  }
  return result;
}

export function emptyBucket() {
  return {
    calls: 0, pricedCalls: 0, unpricedCalls: 0, peakCalls: 0, offPeakCalls: 0,
    inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
    reasoningTokens: 0, tokens: 0, costUsd: 0, costCny: 0,
  };
}

export function addBucket(target, source) {
  target.calls += count(source.calls);
  target.pricedCalls += count(source.pricedCalls);
  target.unpricedCalls += count(source.unpricedCalls);
  target.peakCalls += count(source.peakCalls);
  target.offPeakCalls += count(source.offPeakCalls);
  target.inputTokens += count(source.inputTokens);
  target.outputTokens += count(source.outputTokens);
  target.cacheReadTokens += count(source.cacheReadTokens);
  target.cacheWriteTokens += count(source.cacheWriteTokens);
  target.reasoningTokens += count(source.reasoningTokens);
  target.tokens += count(source.tokens);
  target.costUsd = round(target.costUsd + (Number.isFinite(source.costUsd) ? Math.max(0, source.costUsd) : 0));
  target.costCny = round(target.costCny + (Number.isFinite(source.costCny) ? Math.max(0, source.costCny) : 0));
  return target;
}

export function sumBuckets(buckets) {
  const total = emptyBucket();
  for (const bucket of buckets) addBucket(total, bucket);
  return total;
}

export function emptyDay() {
  return { ...emptyBucket(), models: {}, sessions: {} };
}

function budgetLimit(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0 || number > 1e12) throw new TypeError('budget limit must be a positive finite number or null');
  return round(number);
}

/** Strict validation for user-supplied budgets. */
export function validateBudgets(raw = {}) {
  if (raw === undefined || raw === null) return { ...DEFAULT_BUDGETS };
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('budgets must be an object');
  const currency = raw.currency === undefined ? DEFAULT_BUDGETS.currency : raw.currency;
  if (!BUDGET_CURRENCIES.includes(currency)) throw new TypeError('budget currency must be CNY or USD');
  return { currency, daily: budgetLimit(raw.daily), monthly: budgetLimit(raw.monthly) };
}

/** Lenient reader for persisted cordis config. */
export function readBudgets(raw) {
  try { return validateBudgets(raw); } catch { return { ...DEFAULT_BUDGETS }; }
}

function budgetWindow(limit, currency, bucket) {
  const source = bucket ?? emptyBucket();
  const spend = round(currency === 'USD' ? Number(source.costUsd) || 0 : Number(source.costCny) || 0);
  const unpricedCalls = count(source.unpricedCalls);
  const costComplete = unpricedCalls === 0;
  const percent = limit === null ? null : round((spend / limit) * 100, 4);
  let level = 'disabled';
  if (limit !== null) {
    if (percent >= 100) level = 'critical';
    else if (!costComplete) level = 'unknown';
    else if (percent >= 80) level = 'warning';
    else level = 'normal';
  }
  return { limit, currency, estimatedSpend: spend, percent, costComplete, level };
}

/** Daily and monthly budget state aligned with Beijing-day ledger buckets. */
export function budgetSummary(todayBucket, monthBucket, budgets = DEFAULT_BUDGETS) {
  const config = readBudgets(budgets);
  return {
    currency: config.currency,
    daily: budgetWindow(config.daily, config.currency, todayBucket),
    monthly: budgetWindow(config.monthly, config.currency, monthBucket),
  };
}

function cleanModelsList(value) {
  if (!Array.isArray(value)) return [];
  const list = [];
  for (const item of value) {
    if (typeof item === 'string' && item && !list.includes(item) && list.length < 32) list.push(item.slice(0, 200));
  }
  return list;
}
function cloneBucket(bucket) {
  return {
    calls: bucket.calls, pricedCalls: bucket.pricedCalls, unpricedCalls: bucket.unpricedCalls,
    peakCalls: bucket.peakCalls, offPeakCalls: bucket.offPeakCalls,
    inputTokens: bucket.inputTokens, outputTokens: bucket.outputTokens,
    cacheReadTokens: bucket.cacheReadTokens, cacheWriteTokens: bucket.cacheWriteTokens,
    reasoningTokens: bucket.reasoningTokens, tokens: bucket.tokens,
    costUsd: bucket.costUsd, costCny: bucket.costCny,
  };
}

/** Strip nested maps from a day record for wire transfer. */
export function publicBucket(bucket) {
  return cloneBucket(bucket ?? emptyBucket());
}

function normalizeUsage(raw) {
  const inputTokens = count(raw?.inputTokens);
  const outputTokens = count(raw?.outputTokens);
  const cacheReadTokens = count(raw?.cacheReadTokens);
  const cacheWriteTokens = count(raw?.cacheWriteTokens);
  const reasoningTokens = Math.min(outputTokens, count(raw?.reasoningTokens));
  return {
    inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens,
    tokens: inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens,
  };
}

export function createUsageLedger(options = {}) {
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const days = new Map();
  let last = null;

  function importData(loadedDays, loadedLast) {
    for (const [key, record] of loadedDays) {
      if (!isDayKey(key) || !isValidDay(record)) continue;
      if (!days.has(key)) days.set(key, hydrateDay(record));
      else mergeDay(days.get(key), hydrateDay(record));
    }
    if (loadedLast && isValidLast(loadedLast)) {
      if (!last || loadedLast.at >= last.at) last = cloneLast(loadedLast);
    }
    for (const record of days.values()) {
      const recordLast = record.lastCall;
      if (isValidLast(recordLast) && (!last || recordLast.at >= last.at)) last = cloneLast(recordLast);
    }
  }

  function record(input) {
    const atMs = Number.isFinite(input?.atMs) ? input.atMs : now();
    const at = Math.floor(atMs);
    const provider = str(input?.provider) || 'unknown';
    const model = str(input?.model) || 'unknown';
    const sessionId = str(input?.sessionId, 160);
    const usage = normalizeUsage(input?.usage);
    const cost = computeCost(model, usage, at);
    const dayKey = beijingDayKey(at);
    let day = days.get(dayKey);
    if (!day) {
      day = emptyDay();
      days.set(dayKey, day);
    }
    const call = {
      at, provider, model, sessionId,
      ...usage,
      key: cost.key, priced: cost.priced, peak: cost.peak, usd: cost.usd, cny: cost.cny,
    };
    addBucket(day, {
      calls: 1,
      pricedCalls: cost.priced ? 1 : 0,
      unpricedCalls: cost.priced ? 0 : 1,
      peakCalls: cost.priced && cost.peak ? 1 : 0,
      offPeakCalls: cost.priced && !cost.peak ? 1 : 0,
      ...usage,
      costUsd: cost.usd, costCny: cost.cny,
    });
    const modelId = `${provider}\u0000${model}`;
    let modelBucket = day.models[modelId];
    if (!modelBucket) {
      modelBucket = { ...emptyBucket(), provider, model };
      day.models[modelId] = modelBucket;
    }
    addBucket(modelBucket, {
      calls: 1,
      pricedCalls: cost.priced ? 1 : 0,
      unpricedCalls: cost.priced ? 0 : 1,
      peakCalls: cost.priced && cost.peak ? 1 : 0,
      offPeakCalls: cost.priced && !cost.peak ? 1 : 0,
      ...usage,
      costUsd: cost.usd, costCny: cost.cny,
    });
    const sessionKey = sessionId || '';
    let sessionBucket = day.sessions[sessionKey];
    if (!sessionBucket) {
      sessionBucket = { ...emptyBucket(), sessionId, firstAt: at, lastAt: at, models: [] };
      day.sessions[sessionKey] = sessionBucket;
    }
    if (!Array.isArray(sessionBucket.models)) sessionBucket.models = [];
    const modelTag = `${provider}/${model}`.slice(0, 200);
    if (!sessionBucket.models.includes(modelTag) && sessionBucket.models.length < 32) sessionBucket.models.push(modelTag);
    addBucket(sessionBucket, {
      calls: 1,
      pricedCalls: cost.priced ? 1 : 0,
      unpricedCalls: cost.priced ? 0 : 1,
      peakCalls: cost.priced && cost.peak ? 1 : 0,
      offPeakCalls: cost.priced && !cost.peak ? 1 : 0,
      ...usage,
      costUsd: cost.usd, costCny: cost.cny,
    });
    sessionBucket.firstAt = Math.min(sessionBucket.firstAt, at);
    sessionBucket.lastAt = Math.max(sessionBucket.lastAt, at);
    day.lastCall = call;
    last = call;
    return { dayKey, day: serializeDay(day), last: call };
  }

  function snapshot(range = '7d', atMs = now()) {
    const at = Number.isFinite(atMs) ? atMs : now();
    const today = beijingDayKey(at);
    const month = today.slice(0, 7);
    const allDays = [...days.entries()].sort(([a], [b]) => a.localeCompare(b));
    const monthBuckets = allDays.filter(([key]) => key.startsWith(month)).map(([, day]) => day);
    const allTotals = sumBuckets(allDays.map(([, day]) => day));
    const bounds = rangeBounds(range, today);
    let rangeTotals;
    let rangeDays;
    if (bounds.start === null) {
      rangeTotals = sumBuckets(allDays.map(([, day]) => day));
      rangeDays = allDays.map(([date, day]) => ({ date, ...publicBucket(day) }));
    } else {
      rangeTotals = emptyBucket();
      rangeDays = [];
      for (const key of eachDay(bounds.start, bounds.end)) {
        const day = days.get(key);
        if (day) addBucket(rangeTotals, day);
        rangeDays.push({ date: key, ...publicBucket(day ?? emptyBucket()) });
      }
    }
    const rangeStart = bounds.start === null ? (allDays[0]?.[0] ?? today) : bounds.start;
    const rangeEnd = today;
    const modelTotals = new Map();
    const sessionTotals = new Map();
    for (const [date, day] of allDays) {
      if (date < rangeStart || date > rangeEnd) continue;
      for (const [id, bucket] of Object.entries(day.models)) {
        let entry = modelTotals.get(id);
        if (!entry) {
          entry = { ...emptyBucket(), provider: bucket.provider, model: bucket.model };
          modelTotals.set(id, entry);
        }
        addBucket(entry, bucket);
      }
      for (const [id, bucket] of Object.entries(day.sessions)) {
        let entry = sessionTotals.get(id);
        if (!entry) {
          entry = { ...emptyBucket(), sessionId: id, firstAt: bucket.firstAt, lastAt: bucket.lastAt, models: [] };
          sessionTotals.set(id, entry);
        }
        addBucket(entry, bucket);
        entry.models = [...new Set([...entry.models, ...cleanModelsList(bucket.models)])].slice(0, 32);
        entry.firstAt = Math.min(entry.firstAt, bucket.firstAt);
        entry.lastAt = Math.max(entry.lastAt, bucket.lastAt);
      }
    }
    const models = [...modelTotals.values()].sort(byCostThenTokens);
    const providersMap = new Map();
    for (const item of models) {
      let entry = providersMap.get(item.provider);
      if (!entry) {
        entry = { ...emptyBucket(), provider: item.provider };
        providersMap.set(item.provider, entry);
      }
      addBucket(entry, item);
    }
    const providers = [...providersMap.values()].sort(byCostThenTokens);
    const sessions = [...sessionTotals.values()]
      .sort((a, b) => (b.costUsd - a.costUsd) || (b.tokens - a.tokens) || (b.lastAt - a.lastAt))
      .slice(0, 20);
    const todayBucket = days.get(today);
    const calendar = calendarCells(days, today);
    return {
      generatedAt: at,
      timezone: 'Asia/Shanghai',
      fx: USD_TO_CNY,
      today,
      month,
      range,
      totals: {
        today: publicBucket(todayBucket ?? emptyBucket()),
        month: sumBuckets(monthBuckets),
        all: allTotals,
        range: rangeTotals,
      },
      days: rangeDays,
      models,
      providers,
      sessions,
      calendar,
      last: last ? cloneLast(last) : null,
      pricedModels: Object.keys(priceTable()),
      prices: priceTable(),
    };
  }

  function dayDetail(dateKey) {
    if (!isDayKey(dateKey)) return null;
    const day = days.get(dateKey);
    const models = Object.values(day?.models ?? {})
      .map(bucket => ({ provider: bucket.provider, model: bucket.model, ...publicBucket(bucket) }))
      .sort(byCostThenTokens);
    const providerMap = new Map();
    for (const bucket of models) {
      let entry = providerMap.get(bucket.provider);
      if (!entry) {
        entry = { ...emptyBucket(), provider: bucket.provider, modelCount: 0 };
        providerMap.set(bucket.provider, entry);
      }
      addBucket(entry, bucket);
      entry.modelCount += 1;
    }
    const providers = [...providerMap.values()].sort(byCostThenTokens);
    const sessions = Object.values(day?.sessions ?? {})
      .map(bucket => ({
        ...publicBucket(bucket), sessionId: bucket.sessionId,
        firstAt: bucket.firstAt, lastAt: bucket.lastAt, models: cleanModelsList(bucket.models),
      }))
      .sort((a, b) => b.lastAt - a.lastAt || b.tokens - a.tokens);
    return { date: dateKey, ...publicBucket(day ?? emptyBucket()), models, providers, sessions };
  }

  function monthView(monthKey, atMs = now()) {
    const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(monthKey ?? ''));
    if (!match || Number(match[1]) < 1970) return null;
    const at = Number.isFinite(atMs) ? atMs : now();
    const today = beijingDayKey(at);
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    const firstDate = `${monthKey}-01`;
    const offset = mondayIndex(firstDate);
    const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const totalCells = Math.ceil((offset + daysInMonth) / 7) * 7;
    const start = addDays(firstDate, -offset);
    const cells = [];
    const monthDays = [];
    let maxTokens = 0;
    for (let i = 0; i < totalCells; i += 1) {
      const date = addDays(start, i);
      const inMonth = date.slice(0, 7) === monthKey;
      const day = inMonth ? days.get(date) : undefined;
      const bucket = publicBucket(day ?? emptyBucket());
      if (inMonth) maxTokens = Math.max(maxTokens, bucket.tokens);
      const cell = {
        date, inMonth, future: date > today,
        calls: inMonth ? bucket.calls : 0,
        tokens: inMonth ? bucket.tokens : 0,
        costCny: inMonth ? bucket.costCny : 0,
        costUsd: inMonth ? bucket.costUsd : 0,
        unpricedCalls: inMonth ? bucket.unpricedCalls : 0,
      };
      cells.push(cell);
      if (inMonth && day) monthDays.push({ date, ...bucket });
    }
    return { month: monthKey, today, start, weeks: totalCells / 7, cells, days: monthDays, maxTokens };
  }

  function exportData(range = 'all', atMs = now()) {
    const at = Number.isFinite(atMs) ? atMs : now();
    const today = beijingDayKey(at);
    const bounds = rangeBounds(range, today);
    const selected = [...days.entries()]
      .filter(([date]) => bounds.start === null || (date >= bounds.start && date <= bounds.end))
      .sort(([a], [b]) => a.localeCompare(b));
    const sessionMap = new Map();
    const dayRows = selected.map(([date, day]) => {
      const models = Object.values(day.models).map(bucket => ({
        provider: bucket.provider, model: bucket.model, ...publicBucket(bucket),
      }));
      for (const bucket of Object.values(day.sessions)) {
        const id = bucket.sessionId || '';
        let entry = sessionMap.get(id);
        if (!entry) {
          entry = { ...emptyBucket(), sessionId: id, firstAt: bucket.firstAt, lastAt: bucket.lastAt, models: [] };
          sessionMap.set(id, entry);
        }
        addBucket(entry, bucket);
        entry.models = [...new Set([...entry.models, ...cleanModelsList(bucket.models)])].slice(0, 64);
        entry.firstAt = Math.min(entry.firstAt, bucket.firstAt);
        entry.lastAt = Math.max(entry.lastAt, bucket.lastAt);
      }
      return { date, ...publicBucket(day), models };
    });
    const sessions = [...sessionMap.values()].sort((a, b) => b.lastAt - a.lastAt || b.tokens - a.tokens);
    return { days: dayRows, sessions };
  }

  return { days, importData, record, snapshot, dayDetail, monthView, exportData };
}

function byCostThenTokens(a, b) {
  return (b.costUsd - a.costUsd) || (b.tokens - a.tokens) || (b.calls - a.calls)
    || `${a.provider ?? ''}/${a.model ?? ''}`.localeCompare(`${b.provider ?? ''}/${b.model ?? ''}`);
}

function rangeBounds(range, today) {
  if (range === 'all') return { start: null, end: today };
  if (range === '30d') return { start: addDays(today, -29), end: today };
  if (range === 'month') return { start: `${today.slice(0, 7)}-01`, end: today };
  return { start: addDays(today, -6), end: today };
}

function isDayKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && dayMs(value) !== null;
}

function dayMs(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key));
  if (!match) return null;
  const [year, month, date] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const ms = Date.UTC(year, month - 1, date);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== date) return null;
  return ms;
}

function addDays(key, delta) {
  const ms = dayMs(key);
  if (ms === null) return key;
  return new Date(ms + delta * DAY_MS).toISOString().slice(0, 10);
}

function *eachDay(start, end) {
  const endMs = dayMs(end);
  let ms = dayMs(start);
  if (ms === null || endMs === null || ms > endMs) return;
  while (ms <= endMs) {
    yield new Date(ms).toISOString().slice(0, 10);
    ms += DAY_MS;
  }
}

function mondayIndex(key) {
  const ms = dayMs(key);
  if (ms === null) return 0;
  return (new Date(ms).getUTCDay() + 6) % 7;
}

function calendarCells(days, today) {
  const start = addDays(today, -mondayIndex(today) - (CALENDAR_WEEKS - 1) * 7);
  const cells = [];
  for (let i = 0; i < CALENDAR_WEEKS * 7; i += 1) {
    const date = addDays(start, i);
    const day = days.get(date);
    const bucket = publicBucket(day ?? emptyBucket());
    cells.push({
      date, future: date > today,
      calls: bucket.calls, pricedCalls: bucket.pricedCalls, peakCalls: bucket.peakCalls, offPeakCalls: bucket.offPeakCalls,
      tokens: bucket.tokens, costCny: bucket.costCny, costUsd: bucket.costUsd,
      unpricedCalls: bucket.unpricedCalls,
    });
  }
  return { start, today, weeks: CALENDAR_WEEKS, cells };
}

function serializeDay(day) {
  return { ...publicBucket(day), models: day.models, sessions: day.sessions, lastCall: day.lastCall ?? null };
}

function hydrateDay(record) {
  const day = emptyDay();
  addBucket(day, record);
  for (const [id, bucket] of Object.entries(record.models ?? {})) {
    day.models[id] = { ...emptyBucket(), provider: str(bucket.provider), model: str(bucket.model) };
    addBucket(day.models[id], bucket);
  }
  for (const [id, bucket] of Object.entries(record.sessions ?? {})) {
    day.sessions[id] = {
      ...emptyBucket(), sessionId: str(bucket.sessionId),
      firstAt: finiteTime(bucket.firstAt), lastAt: finiteTime(bucket.lastAt),
      models: cleanModelsList(bucket.models),
    };
    addBucket(day.sessions[id], bucket);
  }
  if (isValidLast(record.lastCall)) day.lastCall = cloneLast(record.lastCall);
  return day;
}

function mergeDay(target, source) {
  addBucket(target, source);
  for (const [id, bucket] of Object.entries(source.models ?? {})) {
    if (!target.models[id]) target.models[id] = { ...emptyBucket(), provider: bucket.provider, model: bucket.model };
    addBucket(target.models[id], bucket);
  }
  for (const [id, bucket] of Object.entries(source.sessions ?? {})) {
    if (!target.sessions[id]) target.sessions[id] = { ...emptyBucket(), sessionId: bucket.sessionId, firstAt: bucket.firstAt, lastAt: bucket.lastAt };
    addBucket(target.sessions[id], bucket);
    target.sessions[id].models = [...new Set([...cleanModelsList(target.sessions[id].models), ...cleanModelsList(bucket.models)])].slice(0, 32);
    target.sessions[id].firstAt = Math.min(target.sessions[id].firstAt, bucket.firstAt);
    target.sessions[id].lastAt = Math.max(target.sessions[id].lastAt, bucket.lastAt);
  }
  if (source.lastCall && (!target.lastCall || source.lastCall.at >= target.lastCall.at)) target.lastCall = source.lastCall;
}

function finiteTime(value) {
  return Number.isFinite(value) ? value : 0;
}

export function cloneLast(record) {
  return {
    at: record.at, provider: str(record.provider), model: str(record.model), sessionId: str(record.sessionId),
    inputTokens: count(record.inputTokens), outputTokens: count(record.outputTokens),
    cacheReadTokens: count(record.cacheReadTokens), cacheWriteTokens: count(record.cacheWriteTokens),
    reasoningTokens: count(record.reasoningTokens), tokens: count(record.tokens),
    key: typeof record.key === 'string' ? record.key : null,
    priced: record.priced === true, peak: record.peak === true,
    usd: nonnegative(record.usd), cny: nonnegative(record.cny),
  };
}

function nonnegative(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? round(number) : 0;
}

export function isValidLast(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
    && Number.isFinite(value.at) && typeof value.provider === 'string' && typeof value.model === 'string'
    && Number.isFinite(value.tokens);
}

function validateBucketFields(bucket) {
  if (!bucket || typeof bucket !== 'object' || Array.isArray(bucket)) throw new TypeError('usage bucket must be an object');
  for (const field of ['calls', 'pricedCalls', 'unpricedCalls', 'peakCalls', 'offPeakCalls', 'inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'reasoningTokens', 'tokens']) {
    if (!Number.isFinite(bucket[field]) || bucket[field] < 0) throw new TypeError(`usage bucket field ${field} is invalid`);
  }
  for (const field of ['costUsd', 'costCny']) {
    if (!Number.isFinite(bucket[field]) || bucket[field] < 0) throw new TypeError(`usage bucket field ${field} is invalid`);
  }
}

export function isValidDay(record) {
  try {
    validateBucketFields(record);
    if (!record.models || typeof record.models !== 'object' || Array.isArray(record.models)
      || !record.sessions || typeof record.sessions !== 'object' || Array.isArray(record.sessions)) throw new TypeError('usage day maps are invalid');
    for (const bucket of Object.values(record.models)) {
      validateBucketFields(bucket);
      if (typeof bucket.provider !== 'string' || typeof bucket.model !== 'string') throw new TypeError('usage model bucket is invalid');
    }
    for (const bucket of Object.values(record.sessions)) {
      validateBucketFields(bucket);
      if (!Number.isFinite(bucket.firstAt) || !Number.isFinite(bucket.lastAt)) throw new TypeError('usage session bucket is invalid');
    }
    if (record.lastCall != null && !isValidLast(record.lastCall)) throw new TypeError('usage last call is invalid');
    return true;
  } catch {
    return false;
  }
}

// Snapshot serialization: storage schemas receive plain JSON records.
export function validateDayRecord(record) {
  if (!isValidDay(record)) throw new TypeError('usage day record is invalid');
  return JSON.parse(JSON.stringify(record));
}

export function validateLastRecord(record) {
  if (!isValidLast(record)) throw new TypeError('usage last-call record is invalid');
  return JSON.parse(JSON.stringify(record));
}
