import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const PROFILE = 'prod';
const CREDENTIAL_PATTERN = /^[\x21-\x7e]{1,4096}$/;

/**
 * Locate the configuration written by the official Vela CLI. The default and
 * AMR_HOME override match the open-design daemon's own credential discovery.
 */
export function velaConfigPath(env = process.env, home = homedir()) {
  const amrHome = typeof env.AMR_HOME === 'string' ? env.AMR_HOME.trim() : '';
  let directory;
  if (amrHome === '~') directory = home;
  else if (amrHome.startsWith('~/') || amrHome.startsWith('~\\')) directory = join(home, amrHome.slice(2));
  else if (amrHome) directory = amrHome;
  else directory = join(home, '.amr');
  return join(directory, 'config.json');
}

/**
 * Read the control-plane credential already issued by the official `vela login`.
 * Only the production profile's controlKey is read; runtime, link and refresh
 * credentials are deliberately ignored. The value is returned only to the
 * host-side query caller and is never persisted or exposed by the status API.
 */
export function readVelaControlCredential({ env = process.env, home = homedir(), readFile = readFileSync } = {}) {
  const fromEnvironment = typeof env.VELA_CONTROL_KEY === 'string' ? env.VELA_CONTROL_KEY.trim() : '';
  if (fromEnvironment && CREDENTIAL_PATTERN.test(fromEnvironment)) {
    return { value: fromEnvironment, source: 'environment', profile: PROFILE };
  }
  try {
    const parsed = JSON.parse(readFile(velaConfigPath(env, home), 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const entry = parsed.profiles?.[PROFILE];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || entry.pendingLogin === true) return null;
    const value = typeof entry.controlKey === 'string' ? entry.controlKey.trim() : '';
    if (!value || !CREDENTIAL_PATTERN.test(value)) return null;
    return { value, source: 'config', profile: PROFILE };
  } catch {
    return null;
  }
}

export function openDesignCredentialStatus(options) {
  const found = readVelaControlCredential(options);
  return found
    ? { available: true, source: found.source, profile: found.profile }
    : { available: false, source: null, profile: null };
}
