import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeCost, createUsageLedger, isPeakAt, normalizeModel, priceTable,
  beijingDayKey, USD_TO_CNY, USAGE_RANGES, CALENDAR_WEEKS,
} from '../usage.js';

const usage = { inputTokens: 1_000_000, outputTokens: 1_000_000, cacheReadTokens: 1_000_000, cacheWriteTokens: 0 };

test('model aliases resolve to the published DeepSeek price keys and unknown models are not guessed', () => {
  assert.equal(normalizeModel('deepseek-v4.1-flash'), 'deepseek-v4.1-flash');
  assert.equal(normalizeModel('deepseek-v4.1-flash-eco-1214'), 'deepseek-v4.1-flash');
  assert.equal(normalizeModel('vendor/deepseek-reasoner/deepseek-v4-flash-1214'), 'deepseek-v4-flash');
  assert.equal(normalizeModel('deepseek-v4-flash-vision-exp'), 'deepseek-v4-flash-vision-exp');
  assert.equal(normalizeModel('DeepSeek-V4-Flash-Vision-Exp-1214'), 'deepseek-v4-flash-vision-exp');
  assert.equal(normalizeModel('vendor/deepseek-v4-flash-vision-preview'), 'deepseek-v4-flash-vision-exp');
  assert.equal(normalizeModel('deepseek-v4.1-flash-vision-exp'), null, 'unknown vision variants are not guessed');
  assert.equal(normalizeModel('deepseek-v4-flash-vision-pro'), null, 'unknown vision variants are not guessed');
  assert.equal(normalizeModel('DeepSeek-V4-Pro-official'), 'deepseek-v4-pro');
  assert.equal(normalizeModel('gpt-4.1'), null);
  assert.equal(normalizeModel(''), null);
  const keys = Object.keys(priceTable());
  assert.deepEqual(keys, ['deepseek-v4-flash', 'deepseek-v4-flash-vision-exp', 'deepseek-v4.1-flash', 'deepseek-flash', 'deepseek-v4-pro']);
  assert.equal(priceTable()['deepseek-v4.1-flash'].peak.output, 1.2);
  assert.equal(priceTable()['deepseek-v4.1-flash'].offPeak.output, 0.6);
  assert.equal(priceTable()['deepseek-v4.1-flash'].offPeak.cacheWrite, 0.003);
});

test('DeepSeek peak hours, weekends and official 2026 holidays use Beijing time', () => {
  // Tuesday 2026-12-22 10:00 in Beijing = 02:00 UTC.
  assert.equal(isPeakAt(Date.parse('2026-12-22T02:00:00Z')), true);
  assert.equal(isPeakAt(Date.parse('2026-12-22T03:59:59Z')), true, '11:59 Beijing');
  assert.equal(isPeakAt(Date.parse('2026-12-22T04:00:00Z')), false, '12:00 Beijing lunch trough');
  assert.equal(isPeakAt(Date.parse('2026-12-22T06:00:00Z')), true, '14:00 Beijing');
  assert.equal(isPeakAt(Date.parse('2026-12-22T10:00:00Z')), false, '18:00 Beijing off-peak');
  assert.equal(isPeakAt(Date.parse('2026-12-22T00:59:00Z')), false, '08:59 Beijing off-peak');
  assert.equal(isPeakAt(Date.parse('2026-12-22T01:00:00Z')), true, '09:00 Beijing peak');
  assert.equal(isPeakAt(Date.parse('2026-12-26T02:00:00Z')), false, 'Saturday');
  assert.equal(isPeakAt(Date.parse('2026-12-23T02:00:00Z')), true, 'ordinary Wednesday');
  assert.equal(isPeakAt(Date.parse('2026-10-01T02:00:00Z')), false, 'National Day is off-peak');
  assert.equal(isPeakAt(Date.parse('2026-02-17T02:00:00Z')), false, 'Spring Festival is off-peak');
  assert.equal(beijingDayKey(Date.parse('2026-12-22T16:00:00Z')), '2026-12-23');
});

test('computeCost prices uncached input, cache reads and output separately at the applicable tier', () => {
  const peakAt = Date.parse('2026-12-22T02:00:00Z');
  const offAt = Date.parse('2026-12-22T12:00:00Z');
  const peak = computeCost('deepseek-v4.1-flash-eco-1214', usage, peakAt);
  assert.equal(peak.priced, true);
  assert.equal(peak.peak, true);
  assert.equal(peak.key, 'deepseek-v4.1-flash');
  // 1M input @ 0.3 + 1M output @ 1.2 + 1M cache-read @ 0.006 = 1.506 USD.
  assert.equal(peak.usd, 1.506);
  assert.equal(peak.cny, Math.round(1.506 * USD_TO_CNY * 1e10) / 1e10);
  const off = computeCost('deepseek-v4.1-flash-eco-1214', usage, offAt);
  assert.equal(off.peak, false);
  assert.equal(off.usd, 0.753);
  const unknown = computeCost('gpt-4.1', usage, peakAt);
  assert.deepEqual(unknown, { key: null, priced: false, peak: false, usd: 0, cny: 0 });
  const empty = computeCost('deepseek-v4-pro', {}, peakAt);
  assert.equal(empty.priced, true);
  assert.equal(empty.usd, 0);
});

test('ledger keeps calls, peak split, models, sessions and unpriced calls without losing the day boundary', () => {
  const atA = Date.parse('2026-12-22T03:00:00Z'); // 11:00 Beijing, peak
  const atB = Date.parse('2026-12-22T16:00:00Z'); // 00:00 Beijing next day, off-peak
  const now = Date.parse('2026-12-23T04:00:00Z');
  const ledger = createUsageLedger({ now: () => now });
  const first = ledger.record({ atMs: atA, provider: 'deepseek', model: 'deepseek-v4.1-flash-eco-1214', sessionId: 's1', usage });
  assert.equal(first.dayKey, '2026-12-22');
  assert.equal(first.last.peak, true);
  assert.equal(first.day.calls, 1);
  assert.equal(first.day.pricedCalls, 1);
  ledger.record({ atMs: atA, provider: 'other', model: 'gpt-4.1', sessionId: '', usage: { inputTokens: 10 } });
  ledger.record({ atMs: atB, provider: 'deepseek', model: 'deepseek-v4-pro', sessionId: 's2', usage: { outputTokens: 20 } });
  const snap = ledger.snapshot('7d', now);
  assert.equal(snap.totals.today.calls, 1, 'record after 16:00 UTC belongs to the next Beijing day');
  assert.equal(snap.totals.today.offPeakCalls, 1);
  assert.equal(snap.totals.today.pricedCalls, 1);
  assert.equal(snap.totals.range.calls, 3);
  assert.equal(snap.totals.range.unpricedCalls, 1);
  assert.equal(snap.totals.range.peakCalls, 1);
  assert.equal(snap.totals.range.offPeakCalls, 1);
  assert.equal(snap.totals.range.tokens, 3_000_030);
  assert.equal(snap.totals.all.calls, 3);
  assert.equal(snap.models.length, 3);
  assert.equal(snap.models[0].model, 'deepseek-v4.1-flash-eco-1214', 'largest cost first');
  assert.equal(snap.providers.length, 2);
  assert.equal(snap.sessions.length, 3, 'empty session id is its own bucket');
  const named = snap.sessions.filter(item => item.sessionId === 's1' || item.sessionId === 's2');
  assert.equal(named.length, 2);
  assert.equal(named.find(item => item.sessionId === 's1').tokens, 3_000_000);
  assert.equal(snap.last.model, 'deepseek-v4-pro');
  assert.equal(snap.calendar.weeks, CALENDAR_WEEKS);
  assert.equal(snap.calendar.cells.length, CALENDAR_WEEKS * 7);
  assert.equal(new Date(`${snap.calendar.start}T00:00:00Z`).getUTCDay(), 1, 'calendar starts on Monday');
  const dec22 = snap.calendar.cells.find(cell => cell.date === '2026-12-22');
  assert.equal(dec22.calls, 2);
  assert.equal(dec22.pricedCalls, 1);
  assert.equal(dec22.unpricedCalls, 1);
  assert.equal(dec22.peakCalls, 1);
  assert.equal(snap.calendar.cells.find(cell => cell.date === '2026-12-24').future, true);
  assert.equal(snap.prices['deepseek-v4-pro'].peak.cacheMiss, 1.32);
});

test('ranges include the right Beijing days and breakdowns only aggregate calls inside the range', () => {
  const now = Date.parse('2026-12-23T04:00:00Z');
  const ledger = createUsageLedger({ now: () => now });
  // 2026-11-20 (outside 30d), 2026-11-24 (first day of 30d), 2026-12-01 (month start), 2026-12-17 (first day of 7d), 2026-12-23 (today).
  const dates = ['2026-11-20', '2026-11-24', '2026-12-01', '2026-12-17', '2026-12-23'];
  for (const [index, date] of dates.entries()) {
    ledger.record({
      atMs: Date.parse(`${date}T04:00:00Z`), provider: index % 2 ? 'p2' : 'p1',
      model: 'deepseek-v4.1-flash', sessionId: `session-${index}`,
      usage: { inputTokens: 100 * (index + 1) },
    });
  }
  assert.deepEqual(USAGE_RANGES, ['7d', '30d', 'month', 'all']);
  const s7 = ledger.snapshot('7d', now);
  const s30 = ledger.snapshot('30d', now);
  const sm = ledger.snapshot('month', now);
  const sa = ledger.snapshot('all', now);
  assert.equal(s7.days.length, 7);
  assert.equal(s30.days.length, 30);
  assert.equal(sm.days.length, 23);
  assert.equal(sa.days.length, 5);
  assert.equal(s7.days[0].date, '2026-12-17');
  assert.equal(s7.totals.range.calls, 2);
  assert.equal(s7.totals.range.tokens, 900, '500 + 900 on 12-17 and 12-23');
  assert.equal(s30.totals.range.calls, 4);
  assert.equal(s30.totals.range.tokens, 1400);
  assert.equal(sm.totals.range.calls, 3);
  assert.equal(sm.totals.range.tokens, 1200);
  assert.equal(sa.totals.range.calls, 5);
  assert.equal(sa.totals.range.tokens, 1500);
  assert.equal(s7.models.length, 2, 'models are scoped to the range');
  assert.equal(s7.sessions.length, 2);
  assert.deepEqual(s7.providers.map(item => item.provider), ['p1', 'p2']);
  assert.equal(s7.totals.month.calls, 3);
  assert.equal(s7.totals.all.calls, 5);
  assert.equal(s7.days[6].date, '2026-12-23');
  assert.doesNotThrow(() => JSON.stringify(s7), 'the public snapshot contains no internal day maps');
});

test('serialized days can be restored and malformed records are ignored', () => {
  const at = Date.parse('2026-12-22T03:00:00Z');
  const ledger = createUsageLedger({ now: () => at + 60_000 });
  const change = ledger.record({ atMs: at, provider: 'deepseek', model: 'deepseek-v4.1-flash', sessionId: 's1', usage });
  const restored = createUsageLedger({ now: () => at + 60_000 });
  restored.importData(new Map([
    ['not-a-day', change.day],
    ['2026-02-30', change.day],
    ['2026-12-22', { calls: 'huge', models: 'bad' }],
    [change.dayKey, change.day],
  ]), change.last);
  restored.importData(new Map(), null);
  const before = ledger.snapshot('7d', at + 60_000);
  const after = restored.snapshot('7d', at + 60_000);
  assert.deepEqual(after.totals, before.totals);
  assert.deepEqual(after.models, before.models);
  assert.deepEqual(after.sessions, before.sessions);
  assert.deepEqual(after.last, before.last);
});
