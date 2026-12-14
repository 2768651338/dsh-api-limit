import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';

const profile = process.env.DSH_PROFILE_DIR ?? 'E:/dsh/profiles/desktop';
const hasReact = existsSync(`${profile}/node_modules/react/package.json`);
const render = hasReact ? test : test.skip;
const profileRequire = hasReact ? createRequire(`${profile}/package.json`) : undefined;

async function load(services = {}) {
  let definition;
  globalThis.window = { __ModuleLoader__: { load(value) { definition = value; } } };
  await import(`../client.js?${Date.now()}`);
  const react = profileRequire('react');
  const mod = definition.factory(id => {
    if (id === 'react') return react;
    throw new Error(`unexpected require ${id}`);
  });
  const registered = {};
  mod.apply({
    get(name) { return services[name]; },
    slots: {
      inject(name, factory) {
        assert.ok(['settings.section', 'conversation.composer.dock'].includes(name), name);
        factory();
      },
      register(description, component) { registered[description.name] = { description, component }; return () => {}; },
    },
  });
  return { react, registered, mod };
}

render('client registers the settings page and renders it', async () => {
  const { react, registered } = await load();
  const page = registered['settings.section'];
  assert.equal(page.description.id, 'dsh-api-limit');
  assert.equal(page.description.label, '模型 API 额度');
  assert.equal(page.description.order, 11);
  const { renderToStaticMarkup } = profileRequire('react-dom/server');
  const markup = renderToStaticMarkup(react.createElement(page.component));
  assert.match(markup, /模型服务商/);
  assert.match(markup, /正在读取设置/);
  assert.doesNotMatch(markup, /undefined/);
});

render('client registers the composer dock quota line that stays hidden until configured', async () => {
  const { react, registered } = await load();
  const view = registered['conversation.composer.dock'];
  assert.equal(view.description.id, 'dsh-api-limit-quick');
  assert.equal(view.description.order, 20);
  const { renderToStaticMarkup } = profileRequire('react-dom/server');
  assert.equal(renderToStaticMarkup(react.createElement(view.component)), '');
});

render('client only requests the slots service', async () => {
  const { mod } = await load();
  assert.deepEqual(mod.inject, ['slots']);
});

render('the dock resolves the session itself when 0.3.0 passes no owner props', async () => {
  const sessions = {
    list: {
      getSnapshot: () => ({
        byId: {
          'session-idle': { id: 'session-idle', retainedBy: { mainView: 0 } },
          'session-live': { id: 'session-live', retainedBy: { mainView: 1 } },
        },
      }),
    },
  };
  const live = await load({ sessions });
  assert.equal(live.mod.__testing.readCurrentSessionId(), 'session-live');
  const legacy = await load({ sessions: { list: { getSnapshot: () => ({ current: 'legacy-current' }) } } });
  assert.equal(legacy.mod.__testing.readCurrentSessionId(), 'legacy-current');
  const bare = await load({});
  assert.equal(bare.mod.__testing.readCurrentSessionId(), null);
});

render('the dock line follows the selected display fields and omits the refresh control', async () => {
  const { mod } = await load();
  const { barText, bucketOf, fieldOrder } = mod.__testing;
  assert.deepEqual(fieldOrder, ['name', 'balance', 'h5', 'weekly', 'monthly', 'other']);
  assert.equal(bucketOf({ key: 'planWindow', label: '5 小时窗口' }), 'h5');
  assert.equal(bucketOf({ key: 'planWindow', label: '每周限额' }), 'weekly');
  assert.equal(bucketOf({ key: 'planWindow', label: '30 天窗口' }), 'monthly');
  assert.equal(bucketOf({ key: 'planWindow', label: '并发上限' }), 'other');
  const item = {
    name: 'Kimi For Coding',
    result: {
      metrics: [
        { key: 'planWindow', label: '5 小时窗口', value: 32, unit: '%' },
        { key: 'planWindow', label: '每周限额', value: 12, unit: '%' },
        { key: 'balance', label: '余额', value: 12.34, unit: 'USD' },
      ],
    },
  };
  assert.equal(barText(item, undefined), 'Kimi For Coding 5h 32 % 周 12 % 12.34 USD');
  assert.equal(barText(item, ['h5']), '5h 32 %');
  assert.equal(barText(item, ['name']), 'Kimi For Coding');
  assert.equal(barText(item, ['name', 'monthly']), 'Kimi For Coding');
  assert.equal(barText(item, []), '暂无显示字段');
  assert.equal(barText({ name: 'DeepSeek', result: null }, []), '待查询');
});

render('the dock chip drops the provider name and unselected values', async () => {
  const { mod } = await load();
  const { chipView } = mod.__testing;
  const item = {
    name: 'Command Code',
    result: {
      metrics: [
        { key: 'planWindow', label: '剩余额度', value: 12, unit: 'credit' },
        { key: 'planWindow', label: '5 小时窗口', value: 80, unit: '%' },
        { key: 'planWindow', label: '每周窗口', value: 40, unit: '%' },
      ],
    },
  };
  assert.deepEqual(chipView(item, ['h5', 'weekly', 'monthly', 'other']), {
    showName: false,
    values: ['5h 80 %', '周 40 %'],
    placeholder: '',
  });
  assert.deepEqual(chipView(item, ['balance']), {
    showName: false, values: ['12 credit'], placeholder: '',
  });
  assert.deepEqual(chipView(item, ['name']), { showName: true, values: [], placeholder: '' });
  assert.deepEqual(chipView({ name: 'DeepSeek', result: null }, ['h5']), {
    showName: false, values: [], placeholder: '待查询',
  });
  assert.deepEqual(chipView({ name: 'DeepSeek', result: { metrics: [] } }, ['h5']), {
    showName: false, values: [], placeholder: '暂无显示字段',
  });
  assert.deepEqual(chipView(item, undefined).showName, true, 'missing settings show everything');
});

render('the dock line only shows the model provider in use and explains a disabled one', async () => {
  const { mod } = await load();
  const { dockEntries, routeSummary } = mod.__testing;
  const items = [
    { provider: 'deepseek', name: 'DeepSeek' },
    { provider: 'moonshot', name: 'Moonshot' },
  ];
  assert.deepEqual(dockEntries({ active: '', unknownService: false, items, showUnconfigured: true }), []);
  assert.deepEqual(dockEntries({ active: 'deepseek', items, showUnconfigured: true }), [
    { kind: 'item', item: items[0] },
  ]);
  assert.deepEqual(dockEntries({ active: 'zhipu', items, showUnconfigured: true }), [{ kind: 'hint' }]);
  assert.deepEqual(dockEntries({ active: 'zhipu', items, showUnconfigured: false }), []);
  assert.deepEqual(
    dockEntries({ active: '', unknownService: true, items, showUnconfigured: false }),
    items.map(item => ({ kind: 'item', item })),
  );
  assert.equal(routeSummary({ enabled: false }), '未开启余额查询');
  assert.equal(routeSummary({ enabled: true, kind: 'plan', preset: 'kimi' }), '计划额度 · kimi');
  assert.equal(
    routeSummary({ enabled: true, kind: 'custom', preset: 'deepseek', url: 'https://api.deepseek.com/user/balance' }),
    'DeepSeek 账户余额 · api.deepseek.com',
  );
});

render('the custom script pane exposes the base url, the documented sample and the sandbox limits', async () => {
  const { react, mod } = await load();
  const { renderToStaticMarkup } = profileRequire('react-dom/server');
  const noop = () => {};
  const markup = renderToStaticMarkup(react.createElement(mod.__testing.ScriptFields, {
    draft: { baseUrl: 'https://api.example.com/', script: '' },
    set: () => noop,
    setDraft: noop,
  }));
  assert.match(markup, /接口基址/);
  assert.match(markup, /https:\/\/api\.example\.com\//);
  assert.match(markup, /<textarea/);
  assert.match(markup, /request/);
  assert.match(markup, /extractor/);
  assert.match(markup, /\{\{apiKey\}\}/);
  assert.match(markup, /单次限时 1 秒/);
  assert.doesNotMatch(markup, /undefined/);
});
