import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { baseUrlFromDescriptors } from '../providers.js';

const patch = 'E:/dsh/profiles/desktop/cordis.patch.yml';
const profileRequire = createRequire('E:/dsh/profiles/desktop/probe.js');

test('provider base URLs resolve from the live DSH profile', { skip: !existsSync(patch) }, () => {
  const yaml = profileRequire('js-yaml');
  const doc = yaml.load(readFileSync(patch, 'utf8'));
  const list = Array.isArray(doc) ? doc : doc.plugins ?? [];
  const entry = list.find(item => String(item.id ?? item.name ?? '').includes('llm-pi-ai'));
  assert.ok(entry, 'profile declares an llm-pi-ai entry');
  const providers = entry.config?.providers ?? {};
  const namespace = String(entry.id ?? entry.name);
  let checked = 0;
  for (const [id, profile] of Object.entries(providers)) {
    if (!profile?.baseURL) continue;
    const resolved = baseUrlFromDescriptors(
      id,
      [{ provider: id, settingsNs: namespace, settingsPath: ['providers', id] }],
      [{ ns: namespace, value: { providers } }],
    );
    assert.equal(resolved, profile.baseURL.replace(/\/+$/, ''), id);
    checked += 1;
  }
  assert.ok(checked > 0, 'live profile lists at least one provider base URL');
});
