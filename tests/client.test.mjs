import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';

const profile = process.env.DSH_PROFILE_DIR ?? 'E:/dsh/profiles/desktop';
const hasReact = existsSync(`${profile}/node_modules/react/package.json`);
const render = hasReact ? test : test.skip;
const profileRequire = hasReact ? createRequire(`${profile}/package.json`) : undefined;
let loadSequence = 0;

function luminance(hex) {
  const channels = hex.replace('#', '').match(/../g)
    .map(part => parseInt(part, 16) / 255)
    .map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((left, right) => right - left);
  return (high + 0.05) / (low + 0.05);
}

function cssToken(styles, name) {
  const match = styles.match(new RegExp(`--dshal-${name}:(#[0-9a-f]{6})(?=[;}])`, 'i'));
  assert.ok(match, `missing --dshal-${name}`);
  return match[1];
}

async function load(services = {}, reactOverride) {
  let definition;
  globalThis.window = { __ModuleLoader__: { load(value) { definition = value; } } };
  await import(`../client.js?${Date.now()}-${++loadSequence}`);
  const react = reactOverride ?? profileRequire('react');
  const mod = definition.factory(id => {
    if (id === 'react') return react;
    throw new Error(`unexpected require ${id}`);
  });
  const registered = {};
  mod.apply({
    get(name) { return services[name]; },
    slots: {
      inject(name, factory) {
        assert.ok([
          'settings.section', 'conversation.composer.dock', 'conversation.input.dock',
        ].includes(name), name);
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
  assert.match(markup, /dshal-page-title/);
  assert.doesNotMatch(markup, /undefined/);
});

render('client registers both dock slots and keeps the quota line hidden until configured', async () => {
  const { react, registered } = await load();
  const { renderToStaticMarkup } = profileRequire('react-dom/server');
  for (const name of ['conversation.composer.dock', 'conversation.input.dock']) {
    const view = registered[name];
    assert.equal(view.description.id, 'dsh-api-limit-quick', name);
    assert.equal(view.description.order, 20, name);
    assert.equal(renderToStaticMarkup(react.createElement(view.component)), '', name);
  }
});

render('the dock host detector recognizes only the active DS Bot conversation style', async () => {
  const { mod } = await load();
  const { readInputDockHost } = mod.__testing;
  assert.equal(readInputDockHost(null), false);
  assert.equal(readInputDockHost({
    querySelector() { return null; },
  }), false);
  let selector = '';
  assert.equal(readInputDockHost({
    querySelector(value) { selector = value; return { dataset: {} }; },
  }), true);
  assert.equal(selector, 'style[data-plugin="ds-bot"][data-dsh-bot="dsh-conversation"]');
  assert.equal(readInputDockHost({
    querySelector() { throw new Error('invalid selector'); },
  }), false);
});

render('only the input dock renders under DS Bot and only the composer dock otherwise', async () => {
  const realReact = profileRequire('react');
  const { mod: inputMod } = await load({}, { ...realReact, useSyncExternalStore: () => true });
  const input = inputMod.__testing.QuotaDock({ surface: 'input', sessionId: 'session-1' });
  assert.equal(input.type, 'div');
  assert.equal(input.props.className, 'dshal-slot');
  assert.equal(input.props['data-dshal-slot'], 'input');
  assert.equal(input.props.children.props.surface, 'input');
  assert.equal(input.props.children.props.sessionId, 'session-1');
  assert.equal(inputMod.__testing.QuotaDock({ surface: 'composer', sessionId: 'session-1' }), null);

  const { mod: composerMod } = await load({}, { ...realReact, useSyncExternalStore: () => false });
  const composer = composerMod.__testing.QuotaDock({ surface: 'composer', sessionId: 'session-1' });
  assert.equal(typeof composer.type, 'function');
  assert.equal(composer.props.surface, 'composer');
  assert.equal(composer.props.sessionId, 'session-1');
  assert.equal(composerMod.__testing.QuotaDock({ surface: 'input', sessionId: 'session-1' }), null);
  assert.deepEqual(
    ['input', 'composer'].map(surface => composerMod.__testing.slotVisible(surface, true)),
    [true, false],
  );
  assert.deepEqual(
    ['input', 'composer'].map(surface => composerMod.__testing.slotVisible(surface, false)),
    [false, true],
  );
});

render('the dock host subscription follows style insertion and removal regardless of load order', async () => {
  const { mod } = await load();
  const { subscribeDockHost, readInputDockHost } = mod.__testing;
  const hadDocument = Object.prototype.hasOwnProperty.call(globalThis, 'document');
  const previousDocument = globalThis.document;
  const previousObserver = globalThis.MutationObserver;
  let marker = false;
  let notify = null;
  let disconnected = 0;
  let observedRoot = null;
  let observedOptions = null;
  class FakeMutationObserver {
    constructor(callback) { notify = callback; }
    observe(root, options) { observedRoot = root; observedOptions = options; }
    disconnect() { disconnected += 1; }
  }
  const root = {};
  const scope = {
    documentElement: root,
    querySelector(selector) {
      assert.equal(selector, 'style[data-plugin="ds-bot"][data-dsh-bot="dsh-conversation"]');
      return marker ? {} : null;
    },
  };
  globalThis.MutationObserver = FakeMutationObserver;
  globalThis.document = scope;
  let unsubscribe = null;
  try {
    assert.equal(readInputDockHost(), false, 'a host without the DS Bot style uses composer.dock');
    let changes = 0;
    unsubscribe = subscribeDockHost(() => { changes += 1; });
    assert.equal(observedRoot, root);
    assert.equal(observedOptions.childList, true);
    assert.equal(observedOptions.subtree, true);
    marker = true;
    notify();
    assert.equal(changes, 1, 'late style insertion activates input.dock');
    assert.equal(readInputDockHost(), true);
    notify();
    assert.equal(changes, 1, 'unrelated mutations do not notify');
    marker = false;
    notify();
    assert.equal(changes, 2, 'style removal returns to composer.dock');
    assert.equal(readInputDockHost(), false);
  } finally {
    if (unsubscribe) unsubscribe();
    if (hadDocument) globalThis.document = previousDocument;
    else delete globalThis.document;
    if (previousObserver === undefined) delete globalThis.MutationObserver;
    else globalThis.MutationObserver = previousObserver;
  }
  assert.equal(disconnected, 1, 'the shared style observer is disconnected after the last subscriber');
});

render('client only requests the slots service', async () => {
  const { mod } = await load();
  assert.deepEqual(mod.inject, ['slots']);
});

render('action colors stay readable in both themes without inheriting the near-white host brand', async () => {
  const { mod } = await load();
  const { styles, STYLE_VERSION } = mod.__testing;
  assert.equal(STYLE_VERSION, 'dsh-api-limit@1.0.4');
  const action = cssToken(styles, 'action');
  const hover = cssToken(styles, 'action-hover');
  const active = cssToken(styles, 'action-active');
  const onAction = cssToken(styles, 'on-action');
  const switchOff = cssToken(styles, 'switch-off');
  assert.ok(contrastRatio(action, onAction) >= 4.5, 'primary button text contrast');
  assert.ok(contrastRatio(hover, onAction) >= 4.5, 'primary button hover text contrast');
  assert.ok(contrastRatio(active, onAction) >= 4.5, 'primary button active text contrast');
  assert.ok(contrastRatio(switchOff, onAction) >= 3, 'switch off thumb contrast');
  assert.ok(contrastRatio(action, onAction) >= 3, 'switch on thumb contrast');
  assert.ok(styles.includes('.dshal-btn-primary{background:var(--dshal-action);color:var(--dshal-on-action)}'));
  assert.ok(styles.includes('.dshal-btn-primary:not(:disabled):hover{background:var(--dshal-action-hover)}'));
  assert.ok(styles.includes('.dshal-btn-primary:not(:disabled):active{background:var(--dshal-action-active)}'));
  assert.ok(styles.includes('.dshal-btn:disabled{opacity:.45;cursor:not-allowed;transform:none}'));
  assert.ok(styles.includes('.dshal-switch[aria-checked=true]{background:var(--dshal-action)}'));
  assert.ok(styles.includes('.dshal-switch[aria-checked=true]:hover{background:var(--dshal-action-hover)}'));
  assert.ok(styles.includes('.dshal-switch:disabled{cursor:not-allowed}'));
  assert.ok(styles.includes('.dshal-switch::after{content:"";position:absolute;top:3px;left:3px;width:17px;height:17px;border-radius:50%;background:var(--dshal-on-action);'));
  assert.ok(!styles.includes('.dshal-btn-primary{background:var(--dshal-accent)'));
  assert.match(styles, /\.dshal\[data-scheme=dark\]\{--dshal-focus:#60a5fa;--dshal-w:360;--dshal-wb:560\}/);
  assert.match(styles, /:focus-visible\{outline:2px solid var\(--dshal-focus\);outline-offset:2px\}/);
});

render('settings styles remove only the duplicate DS Bot title and keep danger and selected states distinct', async () => {
  const { mod } = await load();
  const { styles } = mod.__testing;
  assert.ok(styles.includes('.bt-settings .dshal-page-title{display:none}'));
  assert.ok(!styles.includes('html:has(.bt-settings) .dshal-page-title'));
  assert.ok(!styles.includes('settings-shell"]) .dshal-page-title'));
  assert.ok(styles.includes('.dshal-btn-text.dshal-btn-danger{background:transparent;color:var(--dshal-err)}'));
  assert.ok(styles.includes('.dshal-btn-text.dshal-btn-danger:not(:disabled):hover{background:color-mix(in srgb,var(--dshal-err) 10%,transparent);color:var(--dshal-err)}'));
  assert.ok(styles.includes('.dshal-tab[aria-selected=true],.dshal-tab[aria-pressed=true]{background:color-mix(in srgb,var(--dshal-action) 22%,var(--dshal-s1));color:var(--dshal-text);box-shadow:0 1px 2px rgba(0,0,0,.14)}'));
});

render('ensureStyles replaces stale style nodes even with the same version and reuses identical ones', async () => {
  const { mod } = await load();
  const { ensureStyles, styles, STYLE_VERSION } = mod.__testing;
  const hadDocument = Object.prototype.hasOwnProperty.call(globalThis, 'document');
  const previousDocument = globalThis.document;
  function setup() {
    const nodes = [];
    const head = { appended: [], appendChild(node) { this.appended.push(node); nodes.push(node); } };
    const state = { nodes, head, created: 0 };
    globalThis.document = {
      head,
      getElementById(id) { return nodes.find(node => node.id === id) ?? null; },
      querySelectorAll(selector) {
        assert.equal(selector, 'style[data-dsh-api-limit="style"]');
        return nodes.filter(node => node.dataset.dshApiLimit === 'style');
      },
      createElement(tag) {
        assert.equal(tag, 'style');
        state.created += 1;
        const node = {
          dataset: {},
          remove() { const index = nodes.indexOf(node); if (index >= 0) nodes.splice(index, 1); },
        };
        return node;
      },
    };
    state.addStyle = (version, textContent) => {
      const node = {
        id: 'dsh-api-limit-style', dataset: { dshApiLimit: 'style', version }, textContent, removed: false,
        remove() { node.removed = true; const index = nodes.indexOf(node); if (index >= 0) nodes.splice(index, 1); },
      };
      nodes.push(node);
      return node;
    };
    return state;
  }
  try {
    const staleOldVersion = setup();
    const old = staleOldVersion.addStyle('dsh-api-limit@1.0.2', 'old css');
    ensureStyles();
    assert.equal(old.removed, true, 'older version node is replaced');
    assert.equal(staleOldVersion.nodes.length, 1);
    assert.notEqual(staleOldVersion.nodes[0], old);
    assert.equal(staleOldVersion.nodes[0].id, 'dsh-api-limit-style');
    assert.equal(staleOldVersion.nodes[0].dataset.version, STYLE_VERSION);
    assert.equal(staleOldVersion.nodes[0].textContent, styles);
    assert.equal(staleOldVersion.created, 1);

    const staleSameVersion = setup();
    const same = staleSameVersion.addStyle(STYLE_VERSION, 'stale css with the same version');
    ensureStyles();
    assert.equal(same.removed, true, 'same-version stale content is replaced instead of skipped');
    assert.equal(staleSameVersion.nodes.length, 1);
    assert.notEqual(staleSameVersion.nodes[0], same);
    assert.equal(staleSameVersion.nodes[0].textContent, styles);
    assert.equal(staleSameVersion.created, 1);

    const current = setup();
    const identical = current.addStyle(STYLE_VERSION, styles);
    ensureStyles();
    assert.equal(identical.removed, false, 'identical style node is kept');
    assert.equal(current.nodes.length, 1);
    assert.equal(current.head.appended.length, 0);
    assert.equal(current.created, 0);
  } finally {
    if (hadDocument) globalThis.document = previousDocument;
    else delete globalThis.document;
  }
});

render('the dock chip expands its hit area in place and shows stable busy and overflow styles', async () => {
  const { mod } = await load();
  const { styles } = mod.__testing;
  assert.ok(styles.includes('.dshal-dock-chip::before{content:"";position:absolute;inset:-5px -3px}'));
  assert.ok(styles.includes('.dshal-dock-busy{position:absolute;inset:0;'));
  assert.ok(styles.includes('.dshal-dock-spinner{'));
  assert.ok(styles.includes('@keyframes dshal-spin{to{transform:rotate(360deg)}}'));
  assert.ok(styles.includes('.dshal-dock-name{min-width:0;font-weight:var(--dshal-wb);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'));
  assert.ok(styles.includes('.dshal-dock-metric{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--dshal-muted)}'));
  assert.ok(styles.includes('.dshal-dock-chip .dshal-dock-hint{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'));
  assert.match(styles, /@media \(prefers-reduced-motion:reduce\)\{.*\.dshal-dock-spinner\{animation:none!important\}/);
});

render('the dock chip announces its full details and the refresh action to assistive technology', async () => {
  const { mod } = await load();
  const { dockLabel } = mod.__testing;
  const item = {
    name: 'DeepSeek',
    result: { metrics: [{ key: 'balance', label: '余额', value: 12.3, unit: 'USD' }] },
  };
  assert.equal(
    dockLabel(item, ['name', 'balance']),
    'DeepSeek 12.3 USD。余额：12.3 USD。按回车或点击刷新额度。',
  );
  assert.equal(
    dockLabel(item, ['balance']),
    'DeepSeek 12.3 USD。余额：12.3 USD。按回车或点击刷新额度。',
  );
  assert.equal(
    dockLabel(item, ['name', 'balance'], true),
    'DeepSeek 12.3 USD。余额：12.3 USD。正在刷新额度。',
  );
  assert.equal(
    dockLabel({ name: 'DeepSeek', result: null }, ['h5']),
    'DeepSeek 待查询。尚未查询。按回车或点击刷新额度。',
  );
  assert.doesNotMatch(dockLabel(item, ['name', 'balance']), /。。/);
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

render('history chart uses elapsed time and anchors depletion text to the sample', async () => {
  const { react, mod } = await load();
  const { renderToStaticMarkup } = profileRequire('react-dom/server');
  const panel = mod.__testing.HistoryPanel({ metrics: [{
    key: 'remaining', label: '剩余额度', unit: 'USD', sampleCount: 3, ratePerDay: 5,
    daysToEmpty: 2, estimatedAt: '2026-12-19T00:00:00.000Z',
    points: [
      { at: '2026-12-17T00:00:00.000Z', value: 30 },
      { at: '2026-12-17T01:00:00.000Z', value: 20 },
      { at: '2026-12-17T04:00:00.000Z', value: 10 },
    ],
  }] });
  const markup = renderToStaticMarkup(react.createElement('div', null, panel));
  assert.match(markup, /points="0,4 25,14 100,24"/);
  assert.match(markup, /以 .* 的成功查询为起点，预计于 .* 耗尽/);
  assert.match(markup, /查看历史时间与数值/);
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
