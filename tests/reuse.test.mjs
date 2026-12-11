import test from 'node:test';
import assert from 'node:assert/strict';
import { baseUrlFromDescriptors } from '../providers.js';

const entries = [{ provider: 'txcapi', settingsNs: 'llm-pi-ai', settingsPath: ['providers', 'txcapi'] }];

test('provider base URL resolves through settings descriptors', () => {
  const descriptors = [{ ns: 'llm-pi-ai', value: { providers: { txcapi: { baseURL: 'https://subapi.txc666.cn' } } } }];
  assert.equal(baseUrlFromDescriptors('txcapi', entries, descriptors), 'https://subapi.txc666.cn');
});

test('provider base URL unwraps config, accepts baseUrl and normalises request links', () => {
  const descriptors = [{
    ns: 'llm-pi-ai',
    value: { config: { providers: { txcapi: { baseUrl: 'https://relay.example.com/v1/chat/completions' } } } },
  }];
  assert.equal(baseUrlFromDescriptors('txcapi', entries, descriptors), 'https://relay.example.com');
});

test('provider base URL stays empty when nothing usable is configured', () => {
  assert.equal(baseUrlFromDescriptors('other', entries, [{ ns: 'llm-pi-ai', value: {} }]), '');
  assert.equal(baseUrlFromDescriptors('txcapi', entries, []), '');
  assert.equal(baseUrlFromDescriptors('txcapi', [{ provider: 'txcapi', settingsNs: 'llm-pi-ai' }], []), '');
  assert.equal(baseUrlFromDescriptors('txcapi', entries, [{ ns: 'llm-pi-ai', value: { providers: { txcapi: {} } } }]), '');
  assert.equal(baseUrlFromDescriptors('txcapi', entries, [{ ns: 'llm-pi-ai', value: { providers: { txcapi: { baseURL: '   ' } } } }]), '');
});

test('provider base URL rejects an unusable configured address', () => {
  const descriptors = [{ ns: 'llm-pi-ai', value: { providers: { txcapi: { baseURL: 'http://subapi.txc666.cn' } } } }];
  assert.throws(() => baseUrlFromDescriptors('txcapi', entries, descriptors), { code: 'endpointNotHttps' });
});
