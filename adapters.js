/**
 * Local-process and host-service account readers. These adapters never read or
 * forward upstream credentials, and never substitute zero for a failed lookup.
 */
import { execFile } from 'node:child_process';
import { open } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { promisify } from 'node:util';
import { QueryError } from './providers.js';

const runFile = promisify(execFile);
const MAX_OUTPUT_BYTES = 1024 * 1024;
const ARK_PROFILE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const ARK_KINDS = new Map([['session', '5 小时窗口'], ['5h', '5 小时窗口'], ['weekly', '每周窗口'], ['monthly', '每月窗口']]);
const NATIVE_MAGIC = new Set([
  '7f454c46', 'feedface', 'cefaedfe', 'feedfacf', 'cffaedfe',
  'cafebabe', 'bebafeca', 'cafebabf', 'bfbafeca',
]);

function cleanLabel(value, fallback, max = 60) {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  return cleaned ? cleaned.slice(0, max) : fallback;
}

function finiteNonNegative(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const number = Number(value);
    if (Number.isFinite(number) && number >= 0) return number;
  }
  return null;
}

function round(value, digits = 6) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function isoOrUndefined(value) {
  if (typeof value !== 'string' || value.length > 40) return undefined;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
}

export function validateArkCliOptions(executable, profile) {
  if (typeof executable !== 'string' || !isAbsolute(executable) || executable.includes('\0')
    || executable.length > 4096 || /\.(?:cmd|bat|ps1|js)$/i.test(executable)) {
    throw new QueryError('arkCliNativeRequired', 400);
  }
  if (typeof profile !== 'string' || !ARK_PROFILE.test(profile)) {
    throw new QueryError('arkCliNotConfigured', 400);
  }
}

async function nativeBinaryState(path) {
  let file;
  try {
    file = await open(path, 'r');
  } catch (error) {
    return error?.code === 'ENOENT' ? 'missing' : 'unreadable';
  }
  try {
    const bytes = Buffer.alloc(4);
    const { bytesRead } = await file.read(bytes, 0, 4, 0);
    if (bytesRead !== 4) return 'not-native';
    const hex = bytes.toString('hex');
    const mz = bytes[0] === 0x4d && bytes[1] === 0x5a;
    return hex !== '' && (NATIVE_MAGIC.has(hex) || mz) ? 'native' : 'not-native';
  } finally {
    await file.close();
  }
}

export function parseArkCodingPlan(body, profile) {
  if (!body || typeof body !== 'object' || !Array.isArray(body.items)
    || body.viewer?.profile !== profile || body.viewer?.tenant !== 'volc') {
    throw new QueryError('invalidResponse', 502);
  }
  const items = body.items.filter(item => item?.product === 'coding-plan');
  if (items.length !== 1) throw new QueryError('invalidResponse', 502);
  const item = items[0];
  if (item.error !== undefined && item.error !== '') throw new QueryError('arkCliQueryFailed', 502);
  if (item.subscribed === false && Array.isArray(item.periods) && item.periods.length === 0) {
    throw new QueryError('arkCliNoSubscription', 400);
  }
  if (item.subscribed !== true || item.edition !== 'personal' || !Array.isArray(item.periods)
    || item.periods.length === 0 || item.periods.length > 16) {
    throw new QueryError('invalidResponse', 502);
  }
  const seen = new Set();
  const metrics = [];
  const order = { '5 小时窗口': 0, '每周窗口': 1, '每月窗口': 2 };
  for (const period of item.periods) {
    const label = ARK_KINDS.get(period?.label);
    const used = typeof period?.percent === 'number' ? period.percent : Number(period?.percent);
    if (!label || seen.has(label) || !Number.isFinite(used) || used < 0 || used > 100) {
      throw new QueryError('invalidResponse', 502);
    }
    seen.add(label);
    const resetAt = period.reset_at !== undefined ? isoOrUndefined(period.reset_at) : undefined;
    if (period.reset_at !== undefined && !resetAt) throw new QueryError('invalidResponse', 502);
    metrics.push({
      key: 'planWindow', label, value: round(100 - used, 2), unit: '%', scope: 'plan',
      ...(resetAt ? { resetAt } : {}),
      _order: order[label],
    });
  }
  metrics.sort((a, b) => a._order - b._order);
  for (const metric of metrics) delete metric._order;
  return { metrics, planName: '火山方舟 Coding Plan（个人版）' };
}

export async function queryArkCodingPlan(query, { timeoutMs = 15_000 } = {}) {
  validateArkCliOptions(query?.arkExecutable, query?.arkProfile);
  const state = await nativeBinaryState(query.arkExecutable);
  if (state === 'missing') throw new QueryError('arkCliNotFound', 400);
  if (state !== 'native') throw new QueryError('arkCliNativeRequired', 400);
  const env = {};
  for (const key of [
    'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME',
    'TMPDIR', 'TMP', 'TEMP', 'SystemRoot', 'SYSTEMROOT', 'windir', 'LANG', 'LC_ALL',
  ]) {
    if (typeof process.env[key] === 'string') env[key] = process.env[key];
  }
  env.ARKCLI_CALLER_NAME = 'dsh-api-limit';
  try {
    const pending = runFile(
      query.arkExecutable,
      ['usage', 'plan', '--product', 'coding-plan', '--profile', query.arkProfile, '--format', 'json'],
      {
        encoding: 'utf8',
        timeout: Math.min(Math.max(timeoutMs, 3_000), 15_000),
        killSignal: 'SIGKILL',
        maxBuffer: MAX_OUTPUT_BYTES,
        windowsHide: true,
        shell: false,
        env,
      },
    );
    pending.child?.stdin?.end();
    const { stdout } = await pending;
    if (typeof stdout !== 'string' || Buffer.byteLength(stdout, 'utf8') > MAX_OUTPUT_BYTES) {
      throw new QueryError('responseTooLarge', 502);
    }
    let parsed;
    try { parsed = JSON.parse(stdout); } catch { throw new QueryError('invalidResponse', 502); }
    return parseArkCodingPlan(parsed, query.arkProfile);
  } catch (error) {
    if (error instanceof QueryError) throw error;
    if (error?.code === 'ENOENT') throw new QueryError('arkCliNotFound', 400);
    if (error?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') throw new QueryError('responseTooLarge', 502);
    throw new QueryError('arkCliQueryFailed', 502);
  }
}

function accountWallets(details) {
  const byCurrency = new Map();
  const add = (entries, field) => {
    for (const entry of Array.isArray(entries) ? entries : []) {
      const currency = entry?.currency === 'CNY' || entry?.currency === 'USD' ? entry.currency : null;
      const amount = finiteNonNegative(entry?.balance);
      if (!currency || amount === null) continue;
      const current = byCurrency.get(currency) ?? { currency, toppedUp: 0, granted: 0 };
      current[field] = round(current[field] + amount);
      byCurrency.set(currency, current);
    }
  };
  add(details?.value, 'toppedUp');
  add(details?.bonusWallets, 'granted');
  return [...byCurrency.values()]
    .map(wallet => ({ ...wallet, remaining: round(wallet.toppedUp + wallet.granted) }))
    .sort((a, b) => (a.currency === 'CNY' ? 0 : 1) - (b.currency === 'CNY' ? 0 : 1));
}

function validClientMeta(meta) {
  if (!meta || typeof meta !== 'object') return null;
  const version = typeof meta.version === 'string' ? meta.version.trim() : '';
  const locale = typeof meta.locale === 'string' ? meta.locale.trim() : '';
  const offset = meta.timezoneOffsetSeconds;
  if (!version || version.length > 128 || /[^\x21-\x7e]/.test(version)) return null;
  if (!locale || locale.length > 64) return null;
  if (!Number.isInteger(offset) || Math.abs(offset) > 86_400) return null;
  return { version, locale, timezoneOffsetSeconds: offset };
}

/** Query Host-owned DeepSeek login balance via the optional service, never raw tokens. */
export async function queryDeepSeekHostAccount(readService, clientMeta) {
  let service;
  try { service = typeof readService === 'function' ? readService() : readService; } catch { service = undefined; }
  if (!service || typeof service.getState !== 'function' || typeof service.getBalance !== 'function') {
    throw new QueryError('deepseekAccountUnsupported', 502);
  }
  const client = validClientMeta(clientMeta);
  if (!client) throw new QueryError('deepseekAccountMetadata', 400);
  let state;
  try { state = await service.getState(); } catch { throw new QueryError('deepseekAccountUnavailable', 502); }
  if (state?.status !== 'credential-stored') throw new QueryError('deepseekAccountSignedOut', 400);
  let details;
  try { details = await service.getBalance(client); } catch { throw new QueryError('deepseekAccountUnavailable', 502); }
  if (details === null) {
    try {
      const latest = await service.getState();
      if (latest?.status !== 'credential-stored') throw new QueryError('deepseekAccountSignedOut', 400);
    } catch (error) {
      if (error instanceof QueryError) throw error;
    }
    throw new QueryError('deepseekAccountUnavailable', 502);
  }
  if (details?.status !== 'ready') throw new QueryError('deepseekAccountUnavailable', 502);
  const wallets = accountWallets(details);
  if (wallets.length === 0) throw new QueryError('invalidResponse', 502);
  const metrics = [];
  for (const wallet of wallets) {
    metrics.push({ key: 'balance', value: wallet.remaining, unit: wallet.currency, scope: 'account' });
    metrics.push({ key: 'topped_up_balance', value: wallet.toppedUp, unit: wallet.currency, scope: 'account' });
    metrics.push({ key: 'granted_balance', value: wallet.granted, unit: wallet.currency, scope: 'account' });
  }
  return { metrics, available: wallets.some(wallet => wallet.remaining > 0), accountSource: 'host' };
}

function packageMetrics(pkg, index, accountLabel, showAccount) {
  const rawFields = ['remaining', 'total', 'used'];
  for (const field of rawFields) {
    if (pkg?.[field] !== null && pkg?.[field] !== undefined && pkg?.[field] !== ''
      && finiteNonNegative(pkg[field]) === null) return [];
  }
  let remaining = finiteNonNegative(pkg?.remaining);
  const total = finiteNonNegative(pkg?.total);
  const used = finiteNonNegative(pkg?.used);
  const expired = pkg?.active === false;
  if (remaining === null && !expired && total !== null && total > 0 && used !== null) {
    remaining = Math.max(0, total - used);
  }
  const baseName = cleanLabel(pkg?.name, `积分包 ${index + 1}`);
  const label = cleanLabel(showAccount && accountLabel ? `${accountLabel} · ${baseName}` : baseName, baseName, 70);
  const unit = cleanLabel(pkg?.unit, 'credit', 16);
  const expiresAt = isoOrUndefined(pkg?.expiredTime) ?? isoOrUndefined(pkg?.deductionEndTime);
  const denominator = total ?? (expired || used === null ? null : remaining + used);
  const consumed = used ?? (!expired && denominator > 0 && remaining !== null && remaining <= denominator ? denominator - remaining : null);
  if (denominator !== null && denominator > 0 && consumed !== null) {
    const usedPercent = Math.max(0, Math.min(100, round((consumed / denominator) * 100, 1)));
    if (expired) {
      return remaining !== null
        ? [{ key: 'note', label: `${label}（已过期）`, value: remaining, unit, scope: 'plan' }]
        : [];
    }
    return [{
      key: 'planWindow', label, value: round(100 - usedPercent, 1), unit: '%', scope: 'plan',
      ...(expiresAt ? { resetAt: expiresAt } : {}),
    }];
  }
  if (remaining !== null) return [{ key: 'note', label, value: remaining, unit, scope: 'plan' }];
  return [];
}

/** Read package-level balances exposed in-process by a host creditBalance service. */
export async function queryHostCredits(service, provider) {
  if (!service || typeof service.creditsBalances !== 'function') {
    throw new QueryError('hostCreditsUnsupported', 502);
  }
  let result;
  try {
    result = await service.creditsBalances(provider);
  } catch (error) {
    if (error?.name === 'UnsupportedProviderError') throw new QueryError('hostCreditsUnsupportedProvider', 400);
    throw new QueryError('hostCreditsUnavailable', 502);
  }
  if (!result || !Array.isArray(result.accounts)) throw new QueryError('invalidResponse', 502);
  if (result.accounts.length === 0) throw new QueryError('hostCreditsNoAccount', 400);
  const metrics = [];
  let failed = 0;
  const readableAccounts = result.accounts.filter(account => {
    if (account?.stale === true || (typeof account?.error === 'string' && account.error !== '')) {
      failed += 1;
      return false;
    }
    if (!account || typeof account.balance !== 'object' || account.balance === null) {
      failed += 1;
      return false;
    }
    return true;
  });
  const showAccount = result.accounts.length > 1;
  readableAccounts.forEach((account, accountIndex) => {
    const accountLabel = cleanLabel(account.nickname, `账号 ${accountIndex + 1}`, 30);
    const balance = account.balance;
    const packages = Array.isArray(balance.packages) ? balance.packages : [];
    const before = metrics.length;
    packages.forEach((pkg, index) => {
      metrics.push(...packageMetrics(pkg, index, accountLabel, showAccount));
    });
    if (metrics.length === before) {
      const total = finiteNonNegative(balance.total);
      if (total !== null) {
        metrics.push({
          key: 'note', label: cleanLabel(showAccount ? `${accountLabel} · 剩余积分` : '剩余积分', '剩余积分'),
          value: total, unit: cleanLabel(balance.unit, 'credit', 16), scope: 'plan',
        });
      }
    }
  });
  if (metrics.length === 0) throw new QueryError('hostCreditsUnavailable', 502);
  return { metrics, ...(failed > 0 ? { partial: true } : {}), checkedAt: new Date().toISOString() };
}
