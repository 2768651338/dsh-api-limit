import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDesignCredentialStatus, readVelaControlCredential, velaConfigPath } from '../vela-auth.js';

function temporaryHome(t) {
  const home = mkdtempSync(join(tmpdir(), 'dsh-api-limit-vela-auth-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  return home;
}

function writeConfig(directory, value) {
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'config.json'), typeof value === 'string' ? value : JSON.stringify(value));
}

test('Vela config location follows the official CLI default and AMR_HOME rules', () => {
  const home = join(tmpdir(), 'dsh-api-limit-home');
  assert.equal(velaConfigPath({}, home), join(home, '.amr', 'config.json'));
  assert.equal(velaConfigPath({ AMR_HOME: '~' }, home), join(home, 'config.json'));
  assert.equal(velaConfigPath({ AMR_HOME: '~/custom' }, home), join(home, 'custom', 'config.json'));
  assert.equal(velaConfigPath({ AMR_HOME: '~\\custom' }, home), join(home, 'custom', 'config.json'));
  const absolute = join(tmpdir(), 'dsh-api-limit-custom');
  assert.equal(velaConfigPath({ AMR_HOME: `  ${absolute}  ` }, home), join(absolute, 'config.json'));
});

test('the official CLI login config is discovered without touching runtime credentials', t => {
  const home = temporaryHome(t);
  writeConfig(join(home, '.amr'), {
    profiles: {
      prod: {
        controlKey: '  synthetic_control_token  ',
        runtimeKey: 'must_not_be_used_as_control_key',
        linkUrl: 'https://link.invalid/?token=must_not_be_read',
      },
    },
  });
  assert.deepEqual(readVelaControlCredential({ env: {}, home }), {
    value: 'synthetic_control_token', source: 'config', profile: 'prod',
  });
});

test('VELA_CONTROL_KEY takes precedence for the query and is never returned by the status API', t => {
  const home = temporaryHome(t);
  writeConfig(join(home, '.amr'), { profiles: { prod: { controlKey: 'synthetic_control_token' } } });
  const env = { VELA_CONTROL_KEY: '  synthetic_environment_token  ' };
  assert.deepEqual(readVelaControlCredential({ env, home }), {
    value: 'synthetic_environment_token', source: 'environment', profile: 'prod',
  });
  assert.deepEqual(openDesignCredentialStatus({ env, home }), {
    available: true, source: 'environment', profile: 'prod',
  });
  assert.doesNotMatch(JSON.stringify(openDesignCredentialStatus({ env, home })), /synthetic_environment_token/);
});

test('pending, malformed and unrelated Vela credentials are ignored', t => {
  const home = temporaryHome(t);
  const read = text => readVelaControlCredential({ env: {}, home, readFile: () => text });
  assert.equal(read('not json'), null);
  assert.equal(read('null'), null);
  assert.equal(read('[]'), null);
  assert.equal(read(JSON.stringify({ profiles: { prod: { controlKey: 'synthetic_token', pendingLogin: true } } })), null);
  assert.equal(read(JSON.stringify({ profiles: { test: { controlKey: 'synthetic_token' } } })), null);
  assert.equal(read(JSON.stringify({ profiles: { prod: { runtimeKey: 'synthetic_token' } } })), null);
  assert.equal(read(JSON.stringify({ profiles: { prod: { controlKey: 123 } } })), null);
  assert.equal(read(JSON.stringify({ profiles: { prod: { controlKey: 'has a space' } } })), null);
  assert.equal(read(JSON.stringify({ profiles: { prod: { controlKey: 'line\nbreak' } } })), null);
  assert.deepEqual(openDesignCredentialStatus({ env: {}, home, readFile: () => 'not json' }), {
    available: false, source: null, profile: null,
  });
});

test('unusable environment values fall back to the official profile config', t => {
  const home = temporaryHome(t);
  writeConfig(join(home, '.amr'), { profiles: { prod: { controlKey: 'synthetic_control_token' } } });
  assert.deepEqual(readVelaControlCredential({ env: { VELA_CONTROL_KEY: 'not a header value' }, home }), {
    value: 'synthetic_control_token', source: 'config', profile: 'prod',
  });
});
