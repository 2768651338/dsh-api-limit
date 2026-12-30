import { lookup } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';
import vm from 'node:vm';

export class QueryError extends Error {
  constructor(code, status = 400, upstreamStatus, detail) {
    super(code);
    this.code = code;
    this.status = status;
    this.upstreamStatus = upstreamStatus;
    this.detail = detail;
  }
}

const measureKeys = ['balance', 'remaining', 'limit', 'used'];
const templatePresets = new Set(['general', 'newapi', 'sub2api']);
const presets = {
  deepseek: 'https://api.deepseek.com/user/balance',
  openrouterKey: 'https://openrouter.ai/api/v1/key',
  openrouterCredits: 'https://openrouter.ai/api/v1/credits',
  stepfun: 'https://api.stepfun.com/v1/accounts',
  siliconflowCn: 'https://api.siliconflow.cn/v1/user/info',
  siliconflowGlobal: 'https://api.siliconflow.com/v1/user/info',
  moonshot: 'https://api.moonshot.cn/v1/users/me/balance',
  moonshotGlobal: 'https://api.moonshot.ai/v1/users/me/balance',
  zaiBalance: 'https://api.z.ai/api/paas/v4/balance',
  zhipuBalance: 'https://open.bigmodel.cn/api/paas/v4/balance',
};

export function endpoint(value, allowQuery = false) {
  const url = URL.parse(value);
  if (!url) throw new QueryError('invalidEndpoint');
  if (url.protocol !== 'https:') throw new QueryError('endpointNotHttps');
  if (url.username || url.password || url.hash || (!allowQuery && url.search)) throw new QueryError('endpointHasParameters');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) || !host.includes('.')) throw new QueryError('endpointNotPublicName');
  return url;
}

const ENDPOINT_SUFFIXES = [
  ['chat', 'completions'],
  ['completions'],
  ['responses'],
  ['messages'],
  ['embeddings'],
  ['moderations'],
  ['images', 'generations'],
  ['audio', 'speech'],
  ['user', 'balance'],
  ['api', 'user', 'self'],
  ['v1', 'usage'],
  ['usage'],
];
const CONVERSATION_SUFFIXES = new Set(['chat/completions', 'completions', 'responses', 'messages']);

export function baseFromRequest(value) {
  const url = endpoint(value);
  const segments = url.pathname.split('/').filter(Boolean);
  let conversation = false;
  let stripped = false;
  while (segments.length > 0) {
    const suffix = ENDPOINT_SUFFIXES.find(parts => parts.every((part, index) => segments[segments.length - parts.length + index] === part));
    if (!suffix) break;
    const removed = segments.splice(segments.length - suffix.length, suffix.length).join('/');
    if (!stripped) conversation = CONVERSATION_SUFFIXES.has(removed);
    stripped = true;
  }
  if (conversation && segments[segments.length - 1]?.toLowerCase() === 'v1') segments.pop();
  const base = `${url.origin}${segments.length > 0 ? `/${segments.join('/')}` : ''}`;
  return base.replace(/\/+$/, '');
}

export function baseUrlFromDescriptors(provider, entries, descriptors) {
  const entry = (Array.isArray(entries) ? entries : []).find(item => item?.provider === provider);
  if (!entry?.settingsNs || !Array.isArray(entry.settingsPath)) return '';
  const descriptor = (Array.isArray(descriptors) ? descriptors : []).find(item => item?.ns === entry.settingsNs);
  const roots = [descriptor?.value, descriptor?.value?.config].filter(item => item && typeof item === 'object');
  for (const root of roots) {
    let node = root;
    for (const key of entry.settingsPath) node = node?.[key];
    const raw = node?.baseURL ?? node?.baseUrl ?? node?.url;
    if (typeof raw === 'string' && raw.trim()) {
      return baseFromRequest(raw.trim());
    }
  }
  return '';
}

export function normalizeQuery(input) {
  if (!input || typeof input !== 'object') throw new QueryError('invalidQuery');
  const { preset } = input;
  const auth = preset === 'deepseekAccount' ? 'none' : input.auth;
  if (preset !== 'custom' && preset !== 'deepseekAccount' && !Object.hasOwn(presets, preset) && !templatePresets.has(preset)) throw new QueryError('invalidQuery');
  if (preset !== 'deepseekAccount' && (!['bearer', 'raw', 'x-api-key', 'query', 'none'].includes(auth)
    || (preset !== 'custom' && auth !== 'bearer'))) {
    throw new QueryError('invalidAuth');
  }
  const ref = preset === 'deepseekAccount' ? '' : (typeof input.ref === 'string' ? input.ref.trim() : '');
  if (ref && (!/^[A-Za-z0-9_][A-Za-z0-9_./:-]{0,127}$/.test(ref) || auth === 'none')) {
    throw new QueryError('invalidCredentialRef');
  }
  if (preset === 'deepseekAccount') return { preset, auth: 'none', ref: '' };
  if (preset !== 'custom') {
    if (!templatePresets.has(preset)) return { preset, auth, ref };
    const rawUrl = typeof input.url === 'string' ? input.url : '';
    if (rawUrl.length > 2048) throw new QueryError('invalidEndpoint');
    const url = rawUrl.trim() ? baseFromRequest(rawUrl.trim()) : '';
    let userId = '';
    if (preset === 'newapi') {
      userId = typeof input.userId === 'string' ? input.userId.trim() : '';
      if (!/^[0-9]{1,20}$/.test(userId)) throw new QueryError('invalidUserId');
    }
    return { preset, auth, ref, url, userId };
  }
  const rawUrl = typeof input.url === 'string' ? input.url : '';
  if (rawUrl.length > 2048) throw new QueryError('invalidEndpoint');
  if (!rawUrl.trim()) throw new QueryError('missingEndpoint');
  const url = endpoint(rawUrl.trim()).href;
  const unit = typeof input.unit === 'string' ? input.unit.trim() : '';
  if (unit && !/^[\p{L}\p{N} $€¥£%._/-]{1,24}$/u.test(unit)) throw new QueryError('invalidUnit');
  const paths = {};
  for (const key of measureKeys) {
    const path = input.paths?.[key];
    if (path == null || path === '') continue;
    if (typeof path !== 'string' || path.length > 180 || !/^(?:\/(?:[^~/\s]|~[01])*)+$/u.test(path)) {
      throw new QueryError('invalidPath');
    }
    paths[key] = path;
  }
  if (Object.keys(paths).length === 0) throw new QueryError('missingPaths');
  let queryParam = '';
  if (auth === 'query') {
    queryParam = typeof input.queryParam === 'string' && input.queryParam.trim()
      ? input.queryParam.trim() : 'key';
    if (!/^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/.test(queryParam)) throw new QueryError('invalidQueryParam');
  }
  return queryParam ? { preset, auth, ref, url, unit, queryParam, paths } : { preset, auth, ref, url, unit, paths };
}

export function resolveApiQuery(input, readProviderBaseUrl) {
  const query = normalizeQuery(input);
  // API queries also use the legacy shape without a kind field after normalization.
  if (!templatePresets.has(query.preset) || query.url) return query;
  const shared = readProviderBaseUrl();
  return shared ? { ...query, url: baseFromRequest(shared) } : query;
}

export function templateUrl(query) {
  const base = String(query.url ?? '').replace(/\/+$/, '');
  if (!base) throw new QueryError('missingEndpoint', 400, undefined, '该服务商没有配置请求地址，请在设置中填写接口基址。');
  if (query.preset === 'sub2api') return `${base.replace(/\/v1$/i, '')}/v1/usage`;
  return `${base}${query.preset === 'general' ? '/user/balance' : '/api/user/self'}`;
}

export function templateMetrics(preset, data) {
  if (preset === 'general') {
    if (!isAmount(data?.balance)) throw new QueryError('mappingMismatch', 502);
    return { metrics: [metric('remaining', data.balance, 'USD', 'account')] };
  }
  if (preset === 'newapi') {
    const body = data?.data;
    if (data?.success !== true || !body || !isAmount(body.quota)) throw new QueryError('mappingMismatch', 502);
    const remaining = body.quota / 500000;
    const used = isAmount(body.used_quota) ? body.used_quota / 500000 : 0;
    return {
      metrics: [metric('remaining', remaining, 'USD', 'account'), metric('used', used, 'USD', 'account'),
        metric('limit', remaining + used, 'USD', 'account')],
    };
  }
  if (preset === 'sub2api') {
    if (data?.isValid === false) throw new QueryError('invalidResponse', 502);
    const quota = data?.quota ?? {};
    const unit = typeof data?.unit === 'string' ? data.unit : typeof quota.unit === 'string' ? quota.unit : 'USD';
    if (!/^[\p{L}\p{N} $€¥£%._/-]{1,24}$/u.test(unit)) throw new QueryError('invalidResponse', 502);
    const metrics = [];
    if (isAmount(data?.remaining) && data.remaining >= 0) metrics.push(metric('remaining', data.remaining, unit));
    if (isAmount(quota.limit) && quota.limit > 0) {
      if (isAmount(quota.used)) metrics.push(metric('used', quota.used, unit));
      metrics.push(metric('limit', quota.limit, unit));
    }
    return { metrics };
  }
  throw new QueryError('invalidQuery');
}

const blocked = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) blocked.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) {
  blocked.addSubnet(address, prefix, 'ipv6');
}
const globalIPv6 = new BlockList();
globalIPv6.addSubnet('2000::', 3, 'ipv6');

function isBenchmarkFakeIp(address) {
  const match = /^198\.(18|19)\.\d{1,3}\.\d{1,3}$/.exec(String(address));
  return Boolean(match) && isIP(address) === 4;
}

function isPublicAddress(address, family) {
  if (family === 4) return !blocked.check(address, 'ipv4');
  if (family !== 6) return false;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(address);
  if (mapped) return !blocked.check(mapped[1], 'ipv4');
  return globalIPv6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

/**
 * Strict anti-rebinding rule with one narrow exception: an HTTPS domain name
 * whose DNS answers are *all* 198.18.0.0/15 benchmark addresses is a local
 * proxy/TUN fake-IP mapping. Literal 198.18.x.x URLs and mixed private/public
 * answers are still rejected.
 */
export function selectPublicAddresses(url, rawAddresses) {
  const target = url instanceof URL ? url : URL.parse(String(url));
  const addresses = (Array.isArray(rawAddresses) ? rawAddresses : [])
    .map(entry => ({ address: String(entry?.address ?? ''), family: Number(entry?.family) || isIP(String(entry?.address ?? '')) }))
    .filter(entry => entry.family === 4 || entry.family === 6);
  if (!target || addresses.length === 0) return [];
  if (addresses.every(entry => isPublicAddress(entry.address, entry.family))) return addresses;
  const hostname = target.hostname.replace(/^\[|\]$/g, '');
  const proxySynthetic = target.protocol === 'https:' && isIP(hostname) === 0
    && addresses.every(entry => isBenchmarkFakeIp(entry.address));
  return proxySynthetic ? addresses : [];
}

function lookupPublic(targetUrl, host, options, callback) {
  lookup(host, { all: true }, (error, addresses) => {
    if (error) return callback(error);
    const allowed = selectPublicAddresses(targetUrl, addresses);
    if (!allowed.length) return callback(new QueryError('privateEndpoint'));
    if (options.all) return callback(null, allowed);
    const candidate = allowed.find(({ family }) => !options.family || family === options.family) ?? allowed[0];
    callback(null, candidate.address, candidate.family);
  });
}

export function readJson(url, headers, signal, method = 'GET', body) {
  const target = url instanceof URL ? url : new URL(String(url));
  return new Promise((resolve, reject) => {
    const outgoing = request(target, {
      method, agent: false, lookup: (host, options, cb) => lookupPublic(target, host, options, cb), rejectUnauthorized: true,
      headers, signal, maxHeaderSize: 16_384,
    }, (incoming) => {
      incoming.on('error', reject);
      const { statusCode } = incoming;
      if (statusCode !== 200) {
        incoming.destroy();
        reject(new QueryError(statusCode >= 300 && statusCode < 400 ? 'redirectBlocked' : 'upstreamStatus', 502, statusCode));
        return;
      }
      let bytes = 0;
      const chunks = [];
      incoming.on('data', chunk => {
        bytes += chunk.length;
        if (bytes > 262_144) {
          reject(new QueryError('responseTooLarge', 502));
          incoming.destroy();
          return;
        }
        chunks.push(chunk);
      });
      incoming.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch {
          reject(new QueryError('invalidResponse', 502));
        }
      });
    });
    outgoing.on('error', reject);
    outgoing.end(body);
  });
}

function atPointer(value, path) {
  for (const part of path.slice(1).split('/')) {
    const key = part.replace(/~1/g, '/').replace(/~0/g, '~');
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key)) return undefined;
    value = value[key];
  }
  return value;
}

function isAmount(value) {
  return Number.isFinite(value) || (typeof value === 'string' && value.length <= 48
    && /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) && Number.isFinite(Number(value)));
}

function metric(key, value, unit = '', scope = '', label) {
  return label ? { key, value, unit, scope, label } : { key, value, unit, scope };
}

function decimalsDifference(total, used) {
  // Display credit differences at up to twelve decimal places to remove binary rounding artifacts.
  return Number((total - used).toFixed(12));
}

export function metricsFor(query, data) {
  switch (query.preset) {
    case 'stepfun': {
      if (isAmount(data?.balance)) return { metrics: [metric('balance', data.balance, 'CNY', 'account')] };
      break;
    }
    case 'siliconflowCn':
    case 'siliconflowGlobal': {
      const balance = data?.data?.totalBalance;
      if (isAmount(balance)) {
        const unit = query.preset === 'siliconflowCn' ? 'CNY' : 'USD';
        return { metrics: [metric('balance', balance, unit, 'account')] };
      }
      break;
    }
    case 'moonshot':
    case 'moonshotGlobal': {
      const body = data?.data;
      const available = body?.available_balance;
      if (isAmount(available)) {
        const fallbackUnit = query.preset === 'moonshot' ? 'CNY' : 'USD';
        const unit = typeof body?.currency === 'string' && /^[A-Z]{3}$/.test(body.currency) ? body.currency : fallbackUnit;
        const metrics = [metric('balance', available, unit, 'account')];
        if (isAmount(body.cash_balance)) metrics.push(metric('topped_up_balance', body.cash_balance, unit, 'account'));
        if (isAmount(body.voucher_balance)) metrics.push(metric('granted_balance', body.voucher_balance, unit, 'account'));
        return { metrics, available: Number(available) > 0 };
      }
      break;
    }
    case 'zaiBalance':
    case 'zhipuBalance': {
      const body = data?.data ?? data;
      const total = isAmount(body?.total_balance) ? body.total_balance : body?.available_balance;
      if (isAmount(total)) {
        const fallbackUnit = query.preset === 'zhipuBalance' ? 'CNY' : 'USD';
        const unit = typeof body?.currency === 'string' && /^[A-Z]{3}$/.test(body.currency) ? body.currency : fallbackUnit;
        const metrics = [metric('balance', total, unit, 'account')];
        if (isAmount(body.available_balance) && Number(body.available_balance) !== Number(total)) {
          metrics.push(metric('remaining', body.available_balance, unit, 'account'));
        }
        return { metrics };
      }
      break;
    }
    case 'deepseek': {
      if (typeof data?.is_available !== 'boolean' || !Array.isArray(data.balance_infos)) break;
      const balances = data.balance_infos.flatMap(row => {
        if (!['CNY', 'USD'].includes(row?.currency) || !isAmount(row.total_balance)) return [];
        return [metric('balance', row.total_balance, row.currency, 'account'),
          ...['granted_balance', 'topped_up_balance'].filter(key => isAmount(row[key]))
            .map(key => metric(key, row[key], row.currency, 'account'))];
      });
      if (balances.length || data.balance_infos.length === 0) return { metrics: balances, available: data.is_available };
      break;
    }
    case 'openrouterKey': {
      const row = data?.data;
      if (!isAmount(row?.usage) || !(row.limit === null || isAmount(row.limit))) break;
      const metrics = [metric('used', row.usage, 'USD', 'key'), metric('limit', row.limit, 'USD', 'key')];
      if (isAmount(row.limit_remaining)) metrics.push(metric('remaining', row.limit_remaining, 'USD', 'key'));
      const effective = row.effective_budget;
      if (effective && isAmount(effective.remaining_usd)) {
        metrics.push(metric('effectiveRemaining', effective.remaining_usd, 'USD'));
        const resetAt = typeof effective.resets_at === 'string' && effective.resets_at.length <= 40
          && Number.isFinite(Date.parse(effective.resets_at)) ? new Date(effective.resets_at).toISOString() : undefined;
        return { metrics, resetAt };
      }
      return { metrics };
    }
    case 'openrouterCredits': {
      const { total_credits: total, total_usage: used } = data?.data ?? {};
      if (Number.isFinite(total) && Number.isFinite(used) && Number.isFinite(total - used)) {
        return { metrics: [metric('balance', decimalsDifference(total, used), 'USD', 'account'),
          metric('purchased', total, 'USD', 'account'), metric('used', used, 'USD', 'account')] };
      }
      break;
    }
    case 'general':
    case 'newapi':
    case 'sub2api':
      return templateMetrics(query.preset, data);
    case 'custom': {
      const metrics = Object.entries(query.paths).map(([key, path]) => metric(key, atPointer(data, path), query.unit));
      if (metrics.every(({ value }) => isAmount(value))) return { metrics };
      throw new QueryError('mappingMismatch', 502);
    }
  }
  throw new QueryError('invalidResponse', 502);
}

function encodedVariants(secret) {
  const lowerEscapes = value => value.replace(/%[0-9a-f]{2}/gi, escape => escape.toLowerCase());
  return [...new Set([
    secret,
    encodeURIComponent(secret),
    new URLSearchParams({ key: secret }).toString().slice(4),
  ].map(lowerEscapes))];
}

/** Reject upstream payloads that reflect the credential in a string field. */
export function assertNoCredentialEcho(payload, credential) {
  if (typeof credential !== 'string' || credential.length < 8) return;
  const variants = encodedVariants(credential);
  let visited = 0;
  const walk = (value, depth) => {
    if (++visited > 20_000 || depth > 10) return;
    if (typeof value === 'string') {
      const normalized = value.replace(/%[0-9a-f]{2}/gi, escape => escape.toLowerCase());
      if (variants.some(variant => variant && normalized.includes(variant))) {
        throw new QueryError('credentialEcho', 502);
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) walk(item, depth + 1);
    } else if (value && typeof value === 'object') {
      for (const item of Object.values(value)) walk(item, depth + 1);
    }
  };
  walk(payload, 0);
}

export async function queryUsage(query, credential, parentSignal, timeoutMs = 12_000) {
  if (query.preset === 'deepseekAccount') throw new QueryError('invalidQuery');
  const url = endpoint(templatePresets.has(query.preset) ? templateUrl(query) : (query.url ?? presets[query.preset]), true);
  const headers = { Accept: 'application/json', 'Accept-Encoding': 'identity' };
  if (query.auth !== 'none') {
    if (!credential) throw new QueryError('missingCredential');
    if (!/^[\x21-\x7e]{1,4096}$/.test(credential)) throw new QueryError('invalidCredential');
    if (query.auth === 'bearer') headers.Authorization = `Bearer ${credential}`;
    else if (query.auth === 'raw') headers.Authorization = credential;
    else if (query.auth === 'x-api-key') headers['X-API-Key'] = credential;
    else if (query.auth === 'query') {
      if (url.searchParams.has(query.queryParam)) throw new QueryError('endpointHasParameters');
      url.searchParams.set(query.queryParam, credential);
    }
  }
  if (query.preset === 'newapi') {
    headers['Content-Type'] = 'application/json';
    headers['New-Api-User'] = query.userId;
  }
  const deadline = AbortSignal.timeout(timeoutMs);
  const signal = parentSignal ? AbortSignal.any([parentSignal, deadline]) : deadline;
  try {
    const data = await readJson(url, headers, signal);
    if (query.auth !== 'none') assertNoCredentialEcho(data, credential);
    return { ...metricsFor(query, data), checkedAt: new Date().toISOString() };
  } catch (error) {
    if (error instanceof QueryError) throw error;
    if (deadline.aborted) throw new QueryError('timeout', 504);
    if (parentSignal?.aborted) throw new QueryError('cancelled', 408);
    throw new QueryError('networkError', 502);
  }
}

const SCRIPT_LIMIT = 20_000;
const SCRIPT_TIMEOUT = 1_000;
const SCRIPT_FILENAME = 'api-limit-script.js';
const blockedHeaders = new Set([
  'host', 'content-length', 'transfer-encoding', 'connection', 'upgrade',
  'keep-alive', 'te', 'trailer', 'proxy-authorization', 'proxy-connection',
]);
const variable = /\{\{\s*(apiKey|baseUrl)\s*\}\}/g;

function scriptContext() {
  return vm.createContext(Object.create(null), {
    name: 'api-limit-script',
    codeGeneration: { strings: false, wasm: false },
  });
}

function evaluateScript(script) {
  const context = scriptContext();
  const config = new vm.Script(script, { filename: SCRIPT_FILENAME }).runInContext(context, { timeout: SCRIPT_TIMEOUT });
  context.__config = config;
  return context;
}

function scriptRequest(config) {
  const source = config?.request;
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw new QueryError('invalidScript');
  const url = typeof source.url === 'string' ? source.url.trim() : '';
  if (!url || url.length > 2048) throw new QueryError('invalidScript');
  const method = source.method === undefined ? 'GET' : String(source.method).toUpperCase();
  if (!['GET', 'POST'].includes(method)) throw new QueryError('invalidScript');
  const headers = {};
  if (source.headers !== undefined) {
    if (!source.headers || typeof source.headers !== 'object' || Array.isArray(source.headers)) {
      throw new QueryError('invalidScript');
    }
    const entries = Object.entries(source.headers);
    if (entries.length > 32) throw new QueryError('invalidScript');
    for (const [key, value] of entries) {
      const name = String(key).toLowerCase();
      if (!/^[a-z0-9-]{1,64}$/.test(name) || blockedHeaders.has(name)
        || typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f]/.test(value)) {
        throw new QueryError('invalidScript');
      }
      headers[name] = value;
    }
  }
  let body;
  if (source.body !== undefined) {
    body = typeof source.body === 'string' ? source.body : JSON.stringify(source.body);
    if (!body || Buffer.byteLength(body) > 65_536) throw new QueryError('invalidScript');
  }
  if (typeof config.extractor !== 'function') throw new QueryError('invalidScript');
  return { url, method, headers, body };
}

function fillVariables(value, variables) {
  return value.replace(variable, (token, name) => {
    if (name === 'baseUrl') return variables.baseUrl;
    if (!variables.apiKey) throw new QueryError('missingCredential', 400, undefined, '脚本使用了 {{apiKey}}，但没有可用的密钥');
    return variables.apiKey;
  });
}

export function normalizeScript(input) {
  if (!input || typeof input !== 'object') throw new QueryError('invalidQuery');
  const script = typeof input.script === 'string' ? input.script.trim() : '';
  if (!script) throw new QueryError('missingScript');
  if (script.length > SCRIPT_LIMIT) throw new QueryError('scriptTooLong');
  try {
    new vm.Script(script, { filename: SCRIPT_FILENAME });
  } catch {
    throw new QueryError('invalidScript');
  }
  const rawBase = typeof input.baseUrl === 'string' ? input.baseUrl.trim() : '';
  if (!rawBase) throw new QueryError('missingBaseUrl');
  const baseUrl = endpoint(rawBase).href;
  let context;
  try {
    context = evaluateScript(script);
  } catch (error) {
    if (error instanceof QueryError) throw error;
    throw new QueryError('invalidScript');
  }
  scriptRequest(context.__config);
  const ref = typeof input.ref === 'string' ? input.ref.trim() : '';
  if (ref && !/^[A-Za-z0-9_][A-Za-z0-9_./:-]{0,127}$/.test(ref)) throw new QueryError('invalidCredentialRef');
  return { kind: 'script', script, baseUrl, ref };
}

function extractAmount(value) {
  return isAmount(value) ? value : undefined;
}

export function scriptMetrics(output) {
  if (!output || typeof output !== 'object' || Array.isArray(output)) throw new QueryError('mappingMismatch', 502);
  const unit = typeof output.unit === 'string' ? output.unit.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 24) : '';
  const planName = typeof output.planName === 'string' ? output.planName.trim().slice(0, 80) : '';
  if (output.isValid === false) {
    const reason = typeof output.invalidMessage === 'string' && output.invalidMessage.trim()
      ? output.invalidMessage.trim().replace(/[\u0000-\u001f]/g, ' ').slice(0, 200)
      : '套餐不可用';
    return { metrics: [metric('note', reason, '', '', '状态')] };
  }
  const metrics = [];
  const remaining = extractAmount(output.remaining);
  const total = extractAmount(output.total);
  const used = extractAmount(output.used);
  if (remaining !== undefined) metrics.push(metric('balance', remaining, unit, 'account', planName ? `${planName} 剩余` : undefined));
  if (total !== undefined) metrics.push(metric('limit', total, unit, 'account', '总额度'));
  if (used !== undefined) metrics.push(metric('used', used, unit, 'account', planName ? `${planName} 已用` : undefined));
  if (metrics.length === 0 && planName) metrics.push(metric('note', planName, '', '', '套餐'));
  const extra = typeof output.extra === 'string' ? output.extra.trim().replace(/[\u0000-\u001f]/g, ' ').slice(0, 200) : '';
  if (extra) metrics.push(metric('note', extra, '', '', '说明'));
  if (metrics.length === 0) throw new QueryError('mappingMismatch', 502);
  return { metrics };
}

function networkFailure(error, deadline, parentSignal) {
  if (error instanceof QueryError) return error;
  if (deadline.aborted) return new QueryError('timeout', 504);
  if (parentSignal?.aborted) return new QueryError('cancelled', 408);
  return new QueryError('networkError', 502);
}

export function buildScriptRequest(query, credential) {
  let context;
  try {
    context = evaluateScript(query.script);
  } catch {
    throw new QueryError('scriptFailed', 502);
  }
  const request = scriptRequest(context.__config);
  const variables = { apiKey: credential, baseUrl: query.baseUrl };
  const url = endpoint(fillVariables(request.url, variables), true);
  const headers = { accept: 'application/json', 'accept-encoding': 'identity' };
  for (const [key, value] of Object.entries(request.headers)) headers[key] = fillVariables(value, variables);
  if (request.body !== undefined && headers['content-type'] === undefined) headers['content-type'] = 'application/json';
  return { context, url: url.href, method: request.method, headers, body: request.body };
}

function extractOutput(context, payload) {
  context.__payload = payload;
  let output;
  try {
    output = vm.runInContext('__config.extractor(__payload)', context, { timeout: SCRIPT_TIMEOUT });
  } catch (error) {
    const reason = String(error?.message ?? 'extractor 抛出了异常').replace(/[\u0000-\u001f]/g, ' ').slice(0, 200);
    throw new QueryError('scriptFailed', 502, undefined, reason);
  }
  if (output && typeof output.then === 'function') throw new QueryError('scriptFailed', 502, undefined, 'extractor 必须是同步函数');
  return output;
}

export function runScriptExtractor(script, payload) {
  const context = evaluateScript(script);
  return scriptMetrics(extractOutput(context, payload));
}

export async function queryScript(query, credential, parentSignal, timeoutMs = 12_000) {
  const { context, url, method, headers, body } = buildScriptRequest(query, credential);
  const deadline = AbortSignal.timeout(timeoutMs);
  const signal = parentSignal ? AbortSignal.any([parentSignal, deadline]) : deadline;
  let data;
  try {
    data = await readJson(url, headers, signal, method, body);
  } catch (error) {
    throw networkFailure(error, deadline, parentSignal);
  }
  return { ...scriptMetrics(extractOutput(context, data)), checkedAt: new Date().toISOString() };
}
