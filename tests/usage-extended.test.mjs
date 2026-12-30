import test from 'node:test';
import assert from 'node:assert/strict';

import {
  budgetSummary, createUsageLedger, readBudgets, validateBudgets,
} from '../usage.js';
import { dailyCsv, sessionsCsv, usageJson, EXPORT_SCHEMA_VERSION } from '../export.js';

const peakAt = Date.parse('2026-12-22T03:00:00Z'); // 11:00 Beijing peak
const day2 = Date.parse('2026-12-23T12:00:00Z'); // 20:00 Beijing off-peak
const now = Date.parse('2026-12-30T04:00:00Z'); // 2026-12-30 12:00 Beijing

test('budget validation accepts positive limits and CNY/USD, rejects negative, zero and bad currency', () => {
  assert.deepEqual(validateBudgets(undefined), { currency: 'CNY', daily: null, monthly: null });
  assert.deepEqual(validateBudgets({ currency: 'USD', daily: '5.25', monthly: 100 }),
    { currency: 'USD', daily: 5.25, monthly: 100 });
  assert.deepEqual(validateBudgets({ daily: '', monthly: null }),
    { currency: 'CNY', daily: null, monthly: null });
  for (const bad of [
    { currency: 'EUR' }, { daily: 0 }, { daily: -1 }, { monthly: -3 }, { daily: 'abc' }, [], '5',
  ]) {
    assert.throws(() => validateBudgets(bad), TypeError, JSON.stringify(bad));
  }
  assert.deepEqual(readBudgets({ daily: -1 }), { currency: 'CNY', daily: null, monthly: null });
});

test('budget summary warns at 80%, turns critical at 100% and reports incomplete cost on unpriced calls below 100%', () => {
  const config = { currency: 'USD', daily: 1, monthly: 10 };
  const normal = budgetSummary({ costUsd: 0.79, unpricedCalls: 0 }, { costUsd: 7.9, unpricedCalls: 0 }, config);
  assert.equal(normal.daily.level, 'normal');
  assert.equal(normal.monthly.level, 'normal');
  assert.equal(normal.daily.percent, 79);

  const warning = budgetSummary({ costUsd: 0.8, unpricedCalls: 0 }, {}, config);
  assert.equal(warning.daily.level, 'warning');

  const incomplete = budgetSummary({ costUsd: 0.85, unpricedCalls: 3 }, {}, config);
  assert.equal(incomplete.daily.level, 'unknown', 'incomplete cost below 100% is not reported as normal/warning');
  assert.equal(incomplete.daily.costComplete, false);
  assert.equal(incomplete.daily.estimatedSpend, 0.85);

  const over = budgetSummary({ costUsd: 1.02, unpricedCalls: 3 }, {}, config);
  assert.equal(over.daily.level, 'critical', 'known spend >=100% proves critical even with unpriced calls');

  const off = budgetSummary({ costUsd: 0, unpricedCalls: 0 }, {}, { currency: 'USD', daily: null, monthly: null });
  assert.equal(off.daily.level, 'disabled');
  assert.equal(off.daily.percent, null);
});

test('ledger dayDetail, monthView and exportData keep exact day boundaries and session model sets', () => {
  const ledger = createUsageLedger({ now: () => now });
  ledger.record({
    atMs: peakAt, provider: 'deepseek', model: 'deepseek-v4.1-flash', sessionId: 's-alpha',
    usage: { inputTokens: 100_000, outputTokens: 20_000, cacheReadTokens: 50_000 },
  });
  ledger.record({
    atMs: day2, provider: 'relay', model: 'gpt-4.1', sessionId: 's-alpha',
    usage: { inputTokens: 30_000, outputTokens: 10_000 },
  });
  ledger.record({
    atMs: day2 + 3_600_000, provider: 'relay', model: 'gpt-4.1', sessionId: 's-beta',
    usage: { inputTokens: 5_000, outputTokens: 1_000 },
  });

  const d1 = ledger.dayDetail('2026-12-22');
  assert.equal(d1.calls, 1);
  assert.equal(d1.models.length, 1);
  assert.equal(d1.models[0].provider, 'deepseek');
  assert.equal(d1.providers.length, 1);
  assert.equal(d1.sessions[0].sessionId, 's-alpha');
  assert.deepEqual(d1.sessions[0].models, ['deepseek/deepseek-v4.1-flash']);

  assert.equal(ledger.dayDetail('2026-02-30'), null, 'impossible calendar date rejected');
  assert.equal(ledger.dayDetail('../etc'), null);

  const month = ledger.monthView('2026-12', now);
  assert.equal(month.month, '2026-12');
  assert.equal(month.today, '2026-12-30');
  assert.ok(month.cells.length % 7 === 0);
  assert.equal(month.cells.filter(c => c.inMonth).length, 31);
  assert.equal(new Date(`${month.start}T00:00:00Z`).getUTCDay(), 1, 'month grid starts on Monday');
  const dec22 = month.cells.find(c => c.date === '2026-12-22');
  assert.equal(dec22.inMonth, true);
  assert.equal(dec22.calls, 1);
  assert.ok(month.cells.find(c => c.date === '2026-12-31').future, 'future December day flagged');
  assert.equal(month.maxTokens, Math.max(ledger.dayDetail('2026-12-22').tokens, ledger.dayDetail('2026-12-23').tokens));

  assert.equal(ledger.monthView('2026-13', now), null);
  assert.equal(ledger.monthView('abcd-12', now), null);

  const exported = ledger.exportData('all', now);
  assert.equal(exported.days.length, 2);
  assert.equal(exported.sessions.length, 2, 'all sessions exported, not capped at 20');
  const alpha = exported.sessions.find(s => s.sessionId === 's-alpha');
  assert.deepEqual(alpha.models.sort(), ['deepseek/deepseek-v4.1-flash', 'relay/gpt-4.1']);

  // Older persisted day records without session.models still hydrate cleanly.
  const restored = createUsageLedger({ now: () => now });
  const legacyDays = [...ledger.days.entries()].map(([key, value]) => {
    const clone = JSON.parse(JSON.stringify(value));
    for (const session of Object.values(clone.sessions)) delete session.models;
    return [key, clone];
  });
  restored.importData(legacyDays, null);
  assert.deepEqual(restored.dayDetail('2026-12-22').sessions[0].models, []);
});

test('CSV exports escape quotes, formula prefixes and omit partial monetary totals when unpriced calls exist', () => {
  const days = [{
    date: '2026-12-22',
    models: [
      { provider: 'deepseek', model: 'deepseek-v4-flash', calls: 1, inputTokens: 100, tokens: 120, unpricedCalls: 0, costUsd: 0.5, costCny: 3.55 },
      { provider: 'evil', model: '=HYPERLINK("http://bad","x")', calls: 1, inputTokens: 50, tokens: 50, unpricedCalls: 1, costUsd: 0, costCny: 0 },
    ],
  }];
  const csv = dailyCsv(days);
  assert.ok(csv.startsWith('\uFEFF'), 'UTF-8 BOM present');
  assert.ok(csv.includes('"deepseek"'));
  assert.ok(csv.includes(`"'=HYPERLINK(""http://bad"",""x"")"`), 'formula prefix neutralized and quotes doubled');
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[1].endsWith('"0.5","3.55"'));
  assert.ok(lines[2].endsWith(',"",""'), 'unpriced cost cells left blank');

  const sessions = sessionsCsv([
    { sessionId: 's1', models: ['a/m1'], calls: 2, tokens: 100, unpricedCalls: 0, costUsd: 0.2, costCny: 1.42, lastAt: now },
  ], new Map([['s1', '  +SUM(A1:A2) 测试标题\n第二行']]));
  assert.ok(sessions.includes(`"'  +SUM(A1:A2) 测试标题 第二行"`), 'formula-like title with leading spaces guarded and newline flattened');

  const json = usageJson({
    days, sessions: [{ sessionId: 's1', title: 'secret?', models: ['a/m1'], tokens: 100, costUsd: 0.2, costCny: 1.42, unpricedCalls: 0, lastAt: now }],
    totals: { today: { tokens: 100 }, month: {}, all: {} },
    budgets: budgetSummary({ costCny: 1.42 }, { costCny: 1.42 }, { currency: 'CNY', daily: 10, monthly: 50 }),
    prices: { 'deepseek-v4-flash': { cacheMiss: 0.15 } },
  }, now);
  assert.equal(json.schemaVersion, EXPORT_SCHEMA_VERSION);
  assert.equal(json.days[0].models[1].estimatedCostCny, null);
  assert.equal(json.budgets.daily.level, 'normal');
  assert.ok(!JSON.stringify(json).includes('prompt'), 'no prompt fields in export');
});
