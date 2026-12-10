import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScriptRequest, normalizeScript, queryScript, runScriptExtractor, scriptMetrics,
} from '../providers.js';

const live = process.env.DSH_API_LIMIT_LIVE === '1' ? test : test.skip;

const sample = (overrides = {}) => `({
  request: {
    url: "{{baseUrl}}/api/usage",
    method: "POST",
    headers: { "Authorization": "Bearer {{apiKey}}", "X-Trace": "{{baseUrl}}" },
  },
  extractor: function (response) { return response; },
  ${overrides.extra ?? ''}
})`;

const base = 'https://api.example.com';

test('script configuration requires a parsable object, a public https base and an extractor', () => {
  assert.throws(() => normalizeScript({}), { code: 'missingScript' });
  assert.throws(() => normalizeScript({ script: 'not a script', baseUrl: base }), { code: 'invalidScript' });
  assert.throws(() => normalizeScript({ script: '({ request: {} })', baseUrl: base }), { code: 'invalidScript' });
  assert.throws(() => normalizeScript({ script: sample(), baseUrl: '' }), { code: 'missingBaseUrl' });
  assert.throws(() => normalizeScript({ script: sample(), baseUrl: 'http://api.example.com' }), { code: 'endpointNotHttps' });
  assert.throws(() => normalizeScript({ script: sample(), baseUrl: 'https://127.0.0.1' }), { code: 'endpointNotPublicName' });
  assert.throws(() => normalizeScript({ script: sample(), baseUrl: base, ref: '../bad' }), { code: 'invalidCredentialRef' });
  assert.deepEqual(normalizeScript({ script: sample(), baseUrl: `${base}/` }), {
    kind: 'script', script: sample(), baseUrl: `${base}/`, ref: '',
  });
});

test('script requests substitute variables, keep headers and default to JSON bodies', () => {
  const script = `({
    request: {
      url: "{{baseUrl}}/billing/usage",
      method: "post",
      headers: { "Authorization": "Bearer {{apiKey}}" },
      body: { scope: "account" },
    },
    extractor: function (response) { return { remaining: response.left, unit: "USD" }; },
  })`;
  const built = buildScriptRequest({ script, baseUrl: base }, 'sk-test');
  assert.equal(built.url, `${base}/billing/usage`);
  assert.equal(built.method, 'POST');
  assert.equal(built.headers.authorization, 'Bearer sk-test');
  assert.equal(built.headers['content-type'], 'application/json');
  assert.equal(built.body, '{"scope":"account"}');
});

test('script requests refuse missing keys, unsafe headers and absolute-url escapes', () => {
  assert.throws(() => buildScriptRequest({ script: sample(), baseUrl: base }, undefined), { code: 'missingCredential' });
  const hostHeader = `({
    request: { url: "{{baseUrl}}/x", headers: { "Host": "evil.example" } },
    extractor: function () { return { remaining: 1 }; },
  })`;
  assert.throws(() => buildScriptRequest({ script: hostHeader, baseUrl: base }, 'k'), { code: 'invalidScript' });
  const absolute = `({
    request: { url: "https://127.0.0.1/x" },
    extractor: function () { return { remaining: 1 }; },
  })`;
  assert.throws(() => buildScriptRequest({ script: absolute, baseUrl: base }, 'k'), { code: 'endpointNotPublicName' });
});

test('script extractors map the documented fields and report invalid plans', () => {
  const output = {
    isValid: true, remaining: 12.5, total: 20, used: '7.5', unit: 'USD', planName: 'Pro', extra: '每月重置',
  };
  const { metrics } = scriptMetrics(output);
  assert.deepEqual(metrics, [
    { key: 'balance', value: 12.5, unit: 'USD', scope: 'account', label: 'Pro 剩余' },
    { key: 'limit', value: 20, unit: 'USD', scope: 'account', label: '总额度' },
    { key: 'used', value: '7.5', unit: 'USD', scope: 'account', label: 'Pro 已用' },
    { key: 'note', value: '每月重置', unit: '', scope: '', label: '说明' },
  ]);
  assert.deepEqual(scriptMetrics({ isValid: false, invalidMessage: '订阅已过期' }).metrics, [
    { key: 'note', value: '订阅已过期', unit: '', scope: '', label: '状态' },
  ]);
  assert.deepEqual(scriptMetrics({ planName: 'Pro' }).metrics, [
    { key: 'note', value: 'Pro', unit: '', scope: '', label: '套餐' },
  ]);
  assert.throws(() => scriptMetrics({ nothing: true }), { code: 'mappingMismatch' });
  assert.throws(() => scriptMetrics(null), { code: 'mappingMismatch' });
});

test('script extractors run with the payload and surface their own failures', () => {
  const mapped = runScriptExtractor(`({
    request: { url: "{{baseUrl}}/x" },
    extractor: function (response) { return { remaining: response.balance, unit: "CNY" }; },
  })`, { balance: 8 });
  assert.deepEqual(mapped.metrics, [
    { key: 'balance', value: 8, unit: 'CNY', scope: 'account' },
  ]);
  assert.throws(() => runScriptExtractor(`({
    request: { url: "{{baseUrl}}/x" },
    extractor: function () { throw new Error('boom'); },
  })`, {}), { code: 'scriptFailed', detail: 'boom' });
  assert.throws(() => runScriptExtractor(`({
    request: { url: "{{baseUrl}}/x" },
    extractor: function () { return Promise.resolve({ remaining: 1 }); },
  })`, {}), { code: 'scriptFailed' });
});

live('script queries fetch a real public endpoint and map its JSON', async () => {
  const script = `({
    request: { url: "{{baseUrl}}/react/latest", method: "GET", headers: { "Accept": "application/json" } },
    extractor: function (response) {
      return { planName: response.name, remaining: response.dist.unpackedSize, unit: "bytes" };
    },
  })`;
  const result = await queryScript({ script, baseUrl: 'https://registry.npmjs.org' }, undefined, undefined, 20_000);
  assert.equal(result.metrics[0].label, 'react 剩余');
  assert.equal(result.metrics[0].unit, 'bytes');
  assert.ok(Number(result.metrics[0].value) > 0);
  assert.ok(Date.parse(result.checkedAt) > 0);
});
