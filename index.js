import { baseUrlFromDescriptors, normalizeQuery, normalizeScript, queryScript, queryUsage, QueryError } from './providers.js';
import { normalizePlan, queryPlan, PLAN_LIST } from './plans.js';

export const name = 'api-limit';
export const inject = ['connection', 'llm', 'credentials', 'configEditor'];

const CACHE_LIMIT = 200;
const REF_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

function providerId(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 120) throw new QueryError('invalidProvider');
  return value;
}

function nativeRefs(llm, provider) {
  const refs = [];
  const entries = typeof llm.listConfigurableProviders === 'function' ? llm.listConfigurableProviders() : [];
  const entry = entries.find(item => item.provider === provider);
  for (const ref of entry?.nativeAuth?.env ?? []) if (REF_PATTERN.test(ref)) refs.push(ref);
  const conventional = `${provider.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_API_KEY`;
  if (REF_PATTERN.test(conventional)) refs.push(conventional);
  return [...new Set(refs)];
}

function isSecret(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 4096) return false;
  for (const char of value) {
    const code = char.codePointAt(0);
    if (code < 0x21 || code > 0x7e) return false;
  }
  return true;
}

function clamp(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

const DISPLAY_FIELDS = ['name', 'balance', 'h5', 'weekly', 'monthly', 'other'];
const DEFAULT_DISPLAY = DISPLAY_FIELDS.slice();

function normalizeDisplay(value) {
  const list = Array.isArray(value?.fields) ? value.fields : DEFAULT_DISPLAY;
  const chosen = new Set(list.filter(field => DISPLAY_FIELDS.includes(field)));
  return { fields: DISPLAY_FIELDS.filter(field => chosen.has(field)) };
}

function readSettings(config) {
  return {
    enabled: config.enabled !== false,
    timeoutSeconds: clamp(config.timeoutSeconds, 3, 60, 10),
    intervalMinutes: clamp(config.intervalMinutes, 0, 1440, 30),
    showUnconfigured: config.showUnconfigured !== false,
    display: normalizeDisplay(config.display),
  };
}

async function readInput(request) {
  if (request.headers.get('x-dsh-api-limit') !== '1' || request.headers.get('content-type') !== 'application/json') {
    throw new QueryError('invalidRequest', 403);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new QueryError('invalidRequest');
  let size = 0;
  const chunks = [];
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 16_384) throw new QueryError('invalidRequest', 413);
      chunks.push(value);
    }
    const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!input || typeof input !== 'object') throw new QueryError('invalidRequest');
    return input;
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (error instanceof QueryError) throw error;
    throw new QueryError('invalidRequest');
  } finally {
    reader.releaseLock();
  }
}

export function apply(ctx, config = {}) {
  const entry = ctx.fiber.entry;
  const logger = ctx.logger(name);
  const pending = new Set();
  const cache = new Map();
  const routes = new Map(Object.entries(config.providers ?? {}));
  let settings = readSettings(config);
  const response = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

  async function edit(mutate) {
    return ctx.configEditor.edit(entry, (current, inherited) => {
      const next = mutate(current, inherited);
      routes.clear();
      for (const [key, value] of Object.entries(next.providers ?? {})) routes.set(key, value);
      settings = readSettings(next);
      return next;
    });
  }

  function remember(id, result) {
    cache.delete(id);
    cache.set(id, result);
    while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  }

  const sharedBaseUrls = new Map();
  const sharedDescriptors = { at: 0, list: [] };

  function providerBaseUrl(provider) {
    const hit = sharedBaseUrls.get(provider);
    if (hit && Date.now() - hit.at < 15000) return hit.url;
    let value = '';
    try {
      const entries = typeof ctx.llm?.listConfigurableProviders === 'function' ? ctx.llm.listConfigurableProviders() : [];
      const entry = entries.find(item => item.provider === provider);
      const settingsService = ctx.get('settings');
      if (entry?.settingsNs && Date.now() - sharedDescriptors.at > 15000) {
        sharedDescriptors.list = typeof settingsService?.describe === 'function' ? settingsService.describe({ redactSecrets: true }) ?? [] : [];
        sharedDescriptors.at = Date.now();
      }
      value = baseUrlFromDescriptors(provider, entries, sharedDescriptors.list);
    } catch {
      value = '';
    }
    sharedBaseUrls.set(provider, { at: Date.now(), url: value });
    return value;
  }

  async function resolveCredential(provider, query) {
    if (query.ref) return (await ctx.credentials.resolve(query.ref))?.value;
    for (const ref of nativeRefs(ctx.llm, provider)) {
      const value = (await ctx.credentials.resolve(ref))?.value;
      if (value) return value;
    }
    return undefined;
  }

  function normalizeSaved(saved) {
    if (saved.kind === 'plan') return normalizePlan(saved);
    if (saved.kind === 'script') return normalizeScript(saved);
    return normalizeQuery(saved);
  }

  async function run(provider, saved, signal) {
    let query = normalizeSaved(saved);
    if (query.kind === 'api' && query.preset !== 'custom' && !query.url) {
      const shared = providerBaseUrl(provider);
      if (shared) query = { ...query, url: shared };
    }
    const needsCredential = query.kind === 'plan' || query.kind === 'script' || query.auth !== 'none';
    const credential = needsCredential ? await resolveCredential(provider, query) : undefined;
    const timeout = settings.timeoutSeconds * 1000;
    const result = query.kind === 'plan'
      ? await queryPlan(query, credential, signal, timeout)
      : query.kind === 'script'
        ? await queryScript(query, credential, signal, timeout)
        : await queryUsage(query, credential, signal, timeout);
    const stamped = { ...result, preset: query.preset, kind: query.kind ?? 'api', provider };
    remember(provider, stamped);
    return stamped;
  }

  async function refreshAll() {
    if (!settings.enabled || settings.intervalMinutes === 0 || pending.size > 0) return;
    for (const [provider, saved] of routes) {
      if (!saved) continue;
      if (pending.has(provider)) continue;
      pending.add(provider);
      try {
        await run(provider, saved, AbortSignal.timeout(settings.timeoutSeconds * 1000));
      } catch (error) {
        logger.warn('Scheduled usage refresh failed for %s (%s)', provider, error instanceof QueryError ? error.code : 'hostError');
      } finally {
        pending.delete(provider);
      }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }

  function overview() {
    const names = new Map(ctx.llm.listProviders().map(({ id, name: title }) => [id, title]));
    const items = [];
    for (const [provider, saved] of routes) {
      if (!saved) continue;
      const result = cache.get(provider) ?? null;
      items.push({
        provider,
        name: names.get(provider) ?? provider,
        kind: result?.kind ?? saved.kind ?? 'api',
        preset: result?.preset ?? saved.preset ?? '',
        result,
      });
    }
    return {
      enabled: settings.enabled,
      settings,
      items,
      configuredProviders: [...routes.entries()].filter(([, saved]) => Boolean(saved)).map(([provider]) => provider),
    };
  }

  async function dispatch(input, signal) {
    if (input.action === 'providers') {
      return {
        providers: ctx.llm.listProviders().map(({ id, name: title }) => {
          const saved = routes.get(id);
          return {
            id, name: title, refs: nativeRefs(ctx.llm, id),
            enabled: Boolean(saved),
            kind: saved?.kind ?? '',
            preset: saved?.preset ?? '',
            url: saved?.url ?? saved?.baseUrl ?? '',
            reuseUrl: saved?.kind === undefined || saved?.kind === 'api' ? providerBaseUrl(id) : '',
          };
        }),
        plans: PLAN_LIST,
        settings,
      };
    }
    if (input.action === 'saveSettings') {
      const enabled = input.enabled !== false;
      const timeoutSeconds = clamp(input.timeoutSeconds, 3, 60, 10);
      const intervalMinutes = clamp(input.intervalMinutes, 0, 1440, 30);
      const display = input.display === undefined ? settings.display : normalizeDisplay(input.display);
      const showUnconfigured = input.showUnconfigured === undefined ? settings.showUnconfigured : input.showUnconfigured !== false;
      await edit(current => ({ ...current, enabled, timeoutSeconds, intervalMinutes, showUnconfigured, display }));
      schedule();
      return { settings };
    }
    if (input.action === 'overview') return overview();
    if (input.action === 'refreshAll') {
      if (!settings.enabled) throw new QueryError('disabled');
      for (const [provider, saved] of routes) {
        if (!saved || pending.has(provider) || pending.size >= 8) continue;
        pending.add(provider);
        try {
          await run(provider, saved, AbortSignal.timeout(settings.timeoutSeconds * 1000));
        } catch (error) {
          logger.warn('Quick refresh failed for %s (%s)', provider, error instanceof QueryError ? error.code : 'hostError');
        } finally {
          pending.delete(provider);
        }
      }
      return overview();
    }
    if (input.action === 'credential') {
      const ref = input.ref;
      if (typeof ref !== 'string' || !REF_PATTERN.test(ref)) throw new QueryError('invalidRef');
      if (input.op === 'save') {
        if (!isSecret(input.value)) throw new QueryError('invalidSecret');
        try {
          await ctx.credentials.set(ref, input.value);
        } catch {
          throw new QueryError('credentialReadOnly', 409);
        }
      } else if (input.op === 'forget') {
        await ctx.credentials.unset(ref);
      } else if (input.op !== 'describe') {
        throw new QueryError('invalidRequest');
      }
      const info = await ctx.credentials.describe(ref);
      return { credential: { ref, configured: info.configured, writable: info.writable, masked: info.masked ?? null, source: info.source ?? null } };
    }
    const provider = providerId(input.provider);
    if (!ctx.llm.listProviders().some(item => item.id === provider)) throw new QueryError('invalidProvider');
    if (input.action === 'read') return { query: routes.get(provider) ?? null, cached: cache.get(provider) ?? null, settings };
    if (input.action === 'save' || input.action === 'remove') {
      const query = input.action === 'save'
        ? (input.query?.kind === 'plan'
          ? normalizePlan(input.query)
          : input.query?.kind === 'script'
            ? normalizeScript(input.query)
            : normalizeQuery(input.query))
        : null;
      await edit((current, inherited) => {
        const nextProviders = { ...current.providers };
        if (query) nextProviders[provider] = query;
        else if (inherited?.providers?.[provider]) nextProviders[provider] = null;
        else delete nextProviders[provider];
        const { routes: legacy, ...rest } = current;
        return { ...rest, providers: nextProviders };
      });
      cache.delete(provider);
      logger.info('Settings updated for %s (%s)', provider, input.action);
      return { query };
    }
    if (input.action !== 'query') throw new QueryError('invalidRequest');
    const saved = routes.get(provider);
    if (!saved) throw new QueryError('notConfigured');
    if (!settings.enabled) throw new QueryError('disabled');
    if (pending.has(provider) || pending.size >= 8) throw new QueryError('busy', 429);
    pending.add(provider);
    try {
      const result = await run(provider, saved, signal);
      logger.info('Usage query succeeded for %s (%s)', provider, result.preset);
      return { result };
    } finally {
      pending.delete(provider);
    }
  }

  let timer;
  function schedule() {
    clearInterval(timer);
    timer = undefined;
    if (!settings.enabled || settings.intervalMinutes === 0) return;
    timer = setInterval(() => { refreshAll().catch(() => {}); }, settings.intervalMinutes * 60_000);
    timer.unref?.();
  }

  const dispose = ctx.connection.fetch.register({
    path: '/api/dsh-api-limit', methods: ['POST'], requestBody: 'streaming',
    async fetch(request) {
      try {
        return response(await dispatch(await readInput(request), request.signal));
      } catch (error) {
        const failure = error instanceof QueryError ? error : new QueryError('hostError', 500);
        logger.warn('Usage request failed (%s, %d)', failure.code, failure.status);
        return response({ error: failure.code, upstreamStatus: failure.upstreamStatus, detail: failure.detail }, failure.status);
      }
    },
  });

  void Promise.resolve().then(() => { schedule(); });

  ctx.on('dispose', () => {
    clearInterval(timer);
    dispose();
  });
}
