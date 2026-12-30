/**
 * Qianwen personal Token Plan protocol: PKCE S256 device authorization and
 * read-only subscription/quota lookup. Tokens stay inside this module and the
 * host credential service; only status flags and the official verification URL
 * cross into the browser.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';

export const QIANWEN_CREDENTIAL_REF = 'API_LIMIT_QIANWEN_AUTH';

const AUTH_HOST = 't.qianwenai.com';
const VERIFICATION_ORIGIN = 'https://account.qianwenai.com';
const ISSUE_HOST = 'cli.qianwenai.com';
const GATEWAY_HOST = 'cs-data.qianwenai.com';
const API_PREFIX = 'zeldaHttp.apikeyMgr./tokenplan/personal/api/v2/';
const TIERS = new Set(['lite', 'essential', 'standard', 'pro']);
const MAX_BYTES = 1024 * 1024;

function fail(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

async function requestJson(fetcher, url, init, timeoutMs, hosts) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !hosts.includes(parsed.hostname) || parsed.username || parsed.password) {
    throw fail('qianwenInvalidResponse');
  }
  const signal = AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(init.signal ? [init.signal] : [])]);
  let response;
  try {
    response = await fetcher(parsed.href, { ...init, redirect: 'error', signal });
  } catch {
    throw fail('qianwenNetwork');
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw fail('qianwenUnauthorized');
    if (response.status === 429) throw fail('qianwenRateLimited');
    throw fail('qianwenUnavailable');
  }
  const declared = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > MAX_BYTES) throw fail('qianwenInvalidResponse');
  let text;
  try {
    if (response.body?.getReader) {
      const reader = response.body.getReader();
      const chunks = [];
      let size = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > MAX_BYTES) {
            await reader.cancel().catch(() => {});
            throw fail('qianwenInvalidResponse');
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      text = Buffer.concat(chunks).toString('utf8');
    } else {
      text = await response.text();
    }
  } catch (error) {
    if (error?.code === 'qianwenInvalidResponse') throw error;
    throw fail('qianwenInvalidResponse');
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) throw fail('qianwenInvalidResponse');
  try {
    return JSON.parse(text);
  } catch {
    throw fail('qianwenInvalidResponse');
  }
}

function officialAuthUrl(path, fields) {
  const url = new URL(path, `https://${AUTH_HOST}`);
  for (const [key, value] of Object.entries(fields)) url.searchParams.set(key, String(value));
  return url.href;
}

export function createQianwenAuth({ fetchImpl = globalThis.fetch, timeoutMs = 15_000, now = Date.now } = {}) {
  let pending = null;
  return {
    pending() {
      if (!pending) return null;
      if (now() >= pending.deadline) {
        pending = null;
        return { status: 'expired' };
      }
      return { status: 'pending', deadline: pending.deadline, interval: pending.interval };
    },
    async start(parentSignal) {
      const clientId = randomUUID();
      const verifier = randomBytes(32).toString('base64url');
      const challenge = createHash('sha256').update(verifier).digest('base64url');
      const body = await requestJson(fetcherOrDefault(fetchImpl), officialAuthUrl('/cli/device/code', {
        client_id: clientId, code_challenge: challenge, code_challenge_method: 'S256',
      }), { method: 'POST', signal: parentSignal }, timeoutMs, [AUTH_HOST]);
      const data = body?.Data;
      let verification;
      try {
        verification = new URL(data?.VerificationUrl);
      } catch {
        throw fail('qianwenInvalidResponse');
      }
      if (body?.Success !== true || typeof data?.Token !== 'string' || !data.Token
        || verification.origin !== VERIFICATION_ORIGIN || verification.username || verification.password
        || !Number.isFinite(data.ExpiresIn) || data.ExpiresIn <= 0 || data.ExpiresIn > 600
        || !Number.isFinite(data.Interval) || data.Interval <= 0 || data.Interval > 60) {
        throw fail('qianwenInvalidResponse');
      }
      pending = {
        clientId, verifier, token: data.Token,
        deadline: now() + data.ExpiresIn * 1000,
        interval: data.Interval,
        nextPoll: now() + data.Interval * 1000,
      };
      return { verificationUrl: verification.href, expiresIn: data.ExpiresIn, interval: data.Interval };
    },
    async poll(parentSignal) {
      if (!pending) throw fail('qianwenNoPending');
      if (now() >= pending.deadline) {
        pending = null;
        return { status: 'expired' };
      }
      if (now() < pending.nextPoll) return { status: 'pending' };
      const flow = pending;
      flow.nextPoll = now() + flow.interval * 1000;
      const body = await requestJson(fetcherOrDefault(fetchImpl), officialAuthUrl('/cli/device/token', {
        client_id: flow.clientId, token: flow.token, code_verifier: flow.verifier,
      }), { method: 'POST', signal: parentSignal }, timeoutMs, [AUTH_HOST]);
      if (pending !== flow) throw fail('qianwenNoPending');
      const status = String(body?.Data?.Status ?? body?.status ?? '').toLowerCase();
      if (status === 'authorization_pending') return { status: 'pending' };
      if (status === 'slow_down') {
        flow.interval = Math.min(60, flow.interval + 5);
        flow.nextPoll = now() + flow.interval * 1000;
        return { status: 'pending' };
      }
      if (status === 'access_denied' || status === 'expired_token') {
        pending = null;
        return { status: status === 'access_denied' ? 'denied' : 'expired' };
      }
      const accessToken = body?.Data?.Credentials?.AccessToken ?? body?.credentials?.access_token;
      const expiresAt = body?.Data?.Credentials?.ExpireTime ?? body?.credentials?.expire_time;
      if (status !== 'complete' || typeof accessToken !== 'string' || !accessToken.trim()
        || typeof expiresAt !== 'string' || !Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= now()) {
        pending = null;
        throw fail('qianwenInvalidResponse');
      }
      pending = null;
      return { status: 'complete', credential: { accessToken, expiresAt } };
    },
    cancel() {
      pending = null;
    },
  };
}

function fetcherOrDefault(value) {
  return typeof value === 'function' ? value : globalThis.fetch;
}

function unwrap(body) {
  const result = body?.data?.DataV2;
  if (body?.code !== '200' || body?.successResponse !== true || body?.data?.success !== true
    || !Array.isArray(result?.ret) || typeof result.ret[0] !== 'string' || !result.ret[0].startsWith('SUCCESS::')
    || result?.data?.success !== true || result?.data?.code !== 'SUCCESS') {
    throw fail('qianwenInvalidResponse');
  }
  return result.data.data;
}

function isoOrUndefined(ms) {
  if (!Number.isSafeInteger(ms) || ms < 0 || ms > 8_640_000_000_000_000) return undefined;
  return new Date(ms).toISOString();
}

/** Query fixed read-only official endpoints and return normalized metrics. */
export async function queryQianwenPersonalPlan(credentialInput, { fetchImpl = globalThis.fetch, timeoutMs = 15_000, now = Date.now } = {}) {
  let credential = credentialInput;
  if (typeof credentialInput === 'string') {
    try { credential = JSON.parse(credentialInput); } catch { throw fail('qianwenUnauthorized'); }
  }
  const nowMs = typeof now === 'function' ? now() : now;
  if (!credential || typeof credential.accessToken !== 'string' || !credential.accessToken.trim()
    || typeof credential.expiresAt !== 'string' || !Number.isFinite(Date.parse(credential.expiresAt))
    || Date.parse(credential.expiresAt) <= nowMs) {
    throw fail('qianwenUnauthorized');
  }
  const signal = AbortSignal.timeout(timeoutMs);
  const issued = await requestJson(fetcherOrDefault(fetchImpl), `https://${ISSUE_HOST}/data/v2/api.json`, {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${credential.accessToken}` },
    body: JSON.stringify({ product: 'ModelStudioRegional', action: 'GenerateCLIAccessToken', region: 'cn-beijing', params: {}, version: '2026-02-10' }),
  }, timeoutMs, [ISSUE_HOST]);
  const cliToken = issued?.data?.cliAccessToken;
  if (issued?.code !== '200' || issued?.successResponse !== true || typeof cliToken !== 'string' || !cliToken || cliToken === credential.accessToken) {
    throw fail('qianwenInvalidResponse');
  }
  async function query(action, data = {}) {
    const api = API_PREFIX + action;
    const url = new URL(`https://${GATEWAY_HOST}/cli/api.json`);
    url.search = new URLSearchParams({ action: 'BroadScopeAspnGateway', product: 'sfm_bailian', api });
    const params = {
      Api: api, V: '1.0',
      Data: { ...data, cornerstoneParam: { protocol: 'V2', console: 'ONE_CONSOLE', productCode: 'p_efm', switchUserType: 3, consoleSite: 'QIANWENAI' } },
    };
    const body = await requestJson(fetcherOrDefault(fetchImpl), url.href, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Bearer ${cliToken}` },
      body: new URLSearchParams({ params: JSON.stringify(params), region: 'cn-beijing' }).toString(),
    }, timeoutMs, [GATEWAY_HOST]);
    return unwrap(body);
  }
  const [subscription, usage, quota] = await Promise.all([
    query('subscription', { commodityCode: 'sfm_tokenplansolo_public_cn' }), query('usage'), query('quota-config'),
  ]);
  if (subscription === undefined && usage === undefined) throw fail('qianwenPlanMissing');
  if (!subscription || subscription.status !== 'VALID' || !TIERS.has(subscription.specCode)
    || !Number.isSafeInteger(subscription.startTime) || !Number.isSafeInteger(subscription.endTime)
    || subscription.startTime > nowMs || subscription.endTime <= nowMs) {
    throw fail('qianwenInvalidResponse');
  }
  const cycle = typeof usage?.per1MonthPercentage === 'number' ? 'monthly'
    : typeof usage?.per1WeekPercentage === 'number' ? 'weekly' : null;
  const ratio = cycle === 'monthly' ? usage.per1MonthPercentage : usage?.per1WeekPercentage;
  if (!cycle || !Number.isFinite(ratio) || ratio < 0 || ratio > 1) throw fail('qianwenInvalidResponse');
  const resetRaw = cycle === 'monthly' ? usage.per1MonthResetTime : usage.per1WeekResetTime;
  const resetAt = resetRaw == null ? undefined : isoOrUndefined(resetRaw);
  if (resetRaw != null && !resetAt) throw fail('qianwenInvalidResponse');
  const remainingPercent = Math.round((100 - ratio * 100) * 10) / 10;
  const metrics = [{
    key: 'planWindow',
    label: cycle === 'monthly' ? '每月窗口' : '每周窗口',
    value: remainingPercent,
    unit: '%',
    scope: 'plan',
    ...(resetAt ? { resetAt } : {}),
  }];
  const total = quota?.[subscription.specCode]?.[cycle];
  if (typeof total === 'number' && Number.isFinite(total) && total >= 0) {
    metrics.push({
      key: 'planLimit', label: '基础 Credits 上限（不含加油包）', value: total, unit: 'credit', scope: 'plan',
      ...(resetAt ? { resetAt } : {}),
    });
  }
  return { metrics, planName: `千问 Token Plan（${subscription.specCode}）` };
}

/** Credential-store lifecycle wrapper with single-flight and safe projections. */
export function createQianwenService({ credentials, auth = createQianwenAuth(), ref = QIANWEN_CREDENTIAL_REF, logger } = {}) {
  let busy = false;
  return {
    async status() {
      let info;
      try { info = await credentials?.describe?.(ref); } catch { info = undefined; }
      let expiresAt = null;
      try {
        const value = (await credentials?.resolve?.(ref))?.value;
        if (value) {
          const parsed = JSON.parse(value);
          if (typeof parsed?.expiresAt === 'string' && Number.isFinite(Date.parse(parsed.expiresAt))) expiresAt = parsed.expiresAt;
        }
      } catch { expiresAt = null; }
      return {
        status: 'ok',
        configured: Boolean(info?.configured ?? expiresAt),
        writable: info?.writable !== false,
        expiresAt,
        pending: auth.pending?.() ?? null,
      };
    },
    async run(op, signal) {
      if (!['start', 'poll', 'disconnect', 'status'].includes(op)) return { status: 'unsupported' };
      if (op === 'status') return this.status();
      if (!credentials || typeof credentials.set !== 'function' || typeof credentials.resolve !== 'function') {
        return { status: 'storage-unavailable' };
      }
      if (busy) return { status: 'busy' };
      busy = true;
      try {
        if (op === 'start') {
          auth.cancel();
          const started = await auth.start(signal);
          logger?.info?.('Qianwen device authorization started');
          return {
            status: 'pending', verificationUrl: started.verificationUrl,
            expiresIn: started.expiresIn, interval: started.interval,
          };
        }
        if (op === 'disconnect') {
          if (typeof credentials.unset !== 'function') return { status: 'storage-unavailable' };
          auth.cancel();
          await credentials.unset(ref);
          const remaining = await credentials.resolve(ref);
          const status = remaining?.value ? 'storage-shadowed' : 'disconnected';
          logger?.info?.('Qianwen local authorization removal: %s', status);
          return { status };
        }
        const outcome = await auth.poll(signal);
        if (outcome.status !== 'complete') {
          if (outcome.status !== 'pending') logger?.info?.('Qianwen authorization attempt ended: %s', outcome.status);
          return { status: outcome.status };
        }
        const value = JSON.stringify(outcome.credential);
        try {
          await credentials.set(ref, value);
        } catch {
          return { status: 'storage-unavailable' };
        }
        const resolved = await credentials.resolve(ref);
        const status = resolved?.value === value ? 'connected' : 'storage-shadowed';
        logger?.info?.('Qianwen credential write result: %s', status);
        return { status, expiresAt: status === 'connected' ? outcome.credential.expiresAt : undefined };
      } catch (error) {
        const code = typeof error?.code === 'string' ? error.code : 'qianwenUnavailable';
        logger?.warn?.('Qianwen authorization failed (%s)', code);
        if (code === 'qianwenNoPending') return { status: 'expired' };
        return { status: 'failed', code };
      } finally {
        busy = false;
      }
    },
    cancel() { auth.cancel(); },
  };
}
