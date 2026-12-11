import test from 'node:test';
import assert from 'node:assert/strict';
import { baseFromRequest, normalizeQuery, templateMetrics, templateUrl } from '../providers.js';

const base = 'https://api.example.com';

test('template presets accept an empty base URL but still validate a pasted one', () => {
  for (const preset of ['general', 'sub2api']) {
    assert.deepEqual(normalizeQuery({ preset, auth: 'bearer' }), { preset, auth: 'bearer', ref: '', url: '', userId: '' });
    assert.throws(() => normalizeQuery({ preset, auth: 'bearer', url: 'http://api.example.com' }), { code: 'endpointNotHttps' });
    assert.throws(() => normalizeQuery({ preset, auth: 'bearer', url: 'https://127.0.0.1' }), { code: 'endpointNotPublicName' });
    assert.throws(() => normalizeQuery({ preset, auth: 'bearer', url: `${base}?a=1` }), { code: 'endpointHasParameters' });
    assert.throws(() => normalizeQuery({ preset, auth: 'x-api-key', url: base }), { code: 'invalidAuth' });
  }
  assert.throws(() => normalizeQuery({ preset: 'newapi', auth: 'bearer' }), { code: 'invalidUserId' });
  assert.throws(() => normalizeQuery({ preset: 'newapi', auth: 'bearer', url: base }), { code: 'invalidUserId' });
});

test('pasted request links collapse to a base URL', () => {
  assert.equal(baseFromRequest('https://relay.example.com/v1/chat/completions'), 'https://relay.example.com');
  assert.equal(baseFromRequest('https://relay.example.com/v1/chat/completions/'), 'https://relay.example.com');
  assert.equal(baseFromRequest('https://relay.example.com/openai/v1/completions'), 'https://relay.example.com/openai');
  assert.equal(baseFromRequest('https://relay.example.com/v1/responses'), 'https://relay.example.com');
  assert.equal(baseFromRequest('https://relay.example.com/v1'), 'https://relay.example.com/v1');
  assert.equal(baseFromRequest('https://relay.example.com/api/v1'), 'https://relay.example.com/api/v1');
  assert.equal(baseFromRequest('https://relay.example.com/user/balance'), 'https://relay.example.com');
  assert.equal(baseFromRequest('https://relay.example.com/api/user/self'), 'https://relay.example.com');
  assert.equal(baseFromRequest('https://relay.example.com/v1/usage'), 'https://relay.example.com');
  assert.equal(normalizeQuery({ preset: 'general', auth: 'bearer', url: 'https://relay.example.com/v1/chat/completions' }).url,
    'https://relay.example.com');
  assert.throws(() => baseFromRequest('http://relay.example.com/v1/chat/completions'), { code: 'endpointNotHttps' });
});

test('template URLs refuse to build without a base', () => {
  assert.throws(() => templateUrl({ preset: 'general', url: '' }), { code: 'missingEndpoint' });
  assert.throws(() => templateUrl({ preset: 'sub2api' }), { code: 'missingEndpoint' });
});

test('newapi requires a numeric user id', () => {
  assert.throws(() => normalizeQuery({ preset: 'newapi', auth: 'bearer', url: base }), { code: 'invalidUserId' });
  assert.throws(() => normalizeQuery({ preset: 'newapi', auth: 'bearer', url: base, userId: 'user-1' }), { code: 'invalidUserId' });
  assert.deepEqual(normalizeQuery({ preset: 'newapi', auth: 'bearer', url: base, userId: '42' }),
    { preset: 'newapi', auth: 'bearer', ref: '', url: base, userId: '42' });
});

test('template query keeps its base url and ignores stale ids', () => {
  assert.deepEqual(normalizeQuery({ preset: 'sub2api', auth: 'bearer', url: `${base}/v1`, userId: '42' }),
    { preset: 'sub2api', auth: 'bearer', ref: '', url: `${base}/v1`, userId: '' });
  assert.throws(() => normalizeQuery({ preset: 'general', auth: 'bearer', url: base, ref: 'bad ref' }),
    { code: 'invalidCredentialRef' });
});

test('template URLs normalise trailing slashes and the duplicated /v1 segment', () => {
  assert.equal(templateUrl({ preset: 'general', url: 'https://relay.example.com/' }), 'https://relay.example.com/user/balance');
  assert.equal(templateUrl({ preset: 'newapi', url: 'https://relay.example.com' }), 'https://relay.example.com/api/user/self');
  assert.equal(templateUrl({ preset: 'sub2api', url: 'https://relay.example.com/' }), 'https://relay.example.com/v1/usage');
  assert.equal(templateUrl({ preset: 'sub2api', url: 'https://relay.example.com/v1/' }), 'https://relay.example.com/v1/usage');
  assert.equal(templateUrl({ preset: 'sub2api', url: 'https://relay.example.com/api/v1' }), 'https://relay.example.com/api/v1/usage');
});

test('general template maps balance to remaining USD', () => {
  assert.deepEqual(templateMetrics('general', { balance: 12.5 }), {
    metrics: [{ key: 'remaining', value: 12.5, unit: 'USD', scope: 'account' }],
  });
  assert.equal(templateMetrics('general', { balance: '3.25' }).metrics[0].value, '3.25');
  assert.throws(() => templateMetrics('general', { balance: 'n/a' }), { code: 'mappingMismatch' });
});

test('newapi divides quota by 500000 and reports remaining, used and limit', () => {
  const result = templateMetrics('newapi', { success: true, data: { quota: 500000, used_quota: 250000, group: 'default' } });
  assert.deepEqual(result.metrics.map(({ key, value, unit }) => [key, value, unit]), [
    ['remaining', 1, 'USD'], ['used', 0.5, 'USD'], ['limit', 1.5, 'USD'],
  ]);
  assert.throws(() => templateMetrics('newapi', { success: false, message: 'bad key' }), { code: 'mappingMismatch' });
  assert.throws(() => templateMetrics('newapi', { success: true, data: {} }), { code: 'mappingMismatch' });
});

test('sub2api reads optional remaining, quota limit and unit', () => {
  const result = templateMetrics('sub2api', { remaining: 8, quota: { limit: 20, used: 12, unit: 'CNY' } });
  assert.deepEqual(result.metrics.map(({ key, value, unit }) => [key, value, unit]), [
    ['remaining', 8, 'CNY'], ['used', 12, 'CNY'], ['limit', 20, 'CNY'],
  ]);
  assert.equal(templateMetrics('sub2api', { remaining: -1, quota: { limit: 0, used: 0 } }).metrics.length, 0);
  assert.throws(() => templateMetrics('sub2api', { isValid: false, status: 401 }), { code: 'invalidResponse' });
  assert.deepEqual(templateMetrics('sub2api', { remaining: -1, quota: { limit: 0 } }), { metrics: [] });
  assert.throws(() => templateMetrics('sub2api', { remaining: 1, unit: 'X'.repeat(80) }), { code: 'invalidResponse' });
});
