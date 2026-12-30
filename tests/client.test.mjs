import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { createUsageLedger } from '../usage.js';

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
    if (id === 'react-dom') return profileRequire('react-dom');
    throw new Error(`unexpected require ${id}`);
  });
  const registered = {};
  mod.apply({
    get(name) { return services[name]; },
    slots: {
      inject(name, factory) {
        assert.ok([
         'settings.section', 'conversation.composer.dock', 'conversation.input.dock',
           'sidebar.footer.action', 'main', 'shell.overlay', 'sidebar.panellist',
        ].includes(name), name);
        factory();
      },
      register(description, component) {
        const key = description.key ?? description.id;
        const entry = { description, component };
        if (!registered[description.name]) registered[description.name] = entry;
        if (key !== undefined) registered[`${description.name}:${key}`] = entry;
        return () => {};
      },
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
  const sidebar = registered['sidebar.footer.action'];
  assert.equal(sidebar.description.id, 'dsh-api-limit-sidebar');
  assert.equal(sidebar.description.order, 100);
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

render('switching token plan presets manages the OpenDesign control-key reference and workspace', async () => {
  const { mod } = await load();
  const { selectPlanPreset } = mod.__testing;
  const kimi = { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY', workspaceId: '' };
  const open = selectPlanPreset(kimi, 'openDesign');
  assert.equal(open.preset, 'openDesign');
  assert.equal(open.ref, '', 'new OpenDesign drafts do not require a DSH credential name');
  assert.equal(open.workspaceId, '');
  const configured = { ...open, ref: 'MY_VALA_KEY', workspaceId: 'ws_team' };
  assert.deepEqual(selectPlanPreset(configured, 'openDesign'), configured);
  const zhipu = selectPlanPreset(configured, 'zhipu');
  assert.equal(zhipu.ref, 'MY_VALA_KEY');
  assert.equal(zhipu.workspaceId, '');
  const campaign = selectPlanPreset(open, 'kimi');
  assert.equal(campaign.ref, '');
  assert.equal(campaign.workspaceId, '');
  assert.deepEqual(kimi, { kind: 'plan', preset: 'kimi', ref: 'KIMI_KEY', workspaceId: '' });
});

render('sidebar position hides composer docks and exposes the sidebar component', async () => {
  const { mod } = await load();
  const { slotVisible, SidebarDock } = mod.__testing;
  assert.equal(slotVisible('input', true, 'auto'), true);
  assert.equal(slotVisible('composer', false, 'auto'), true);
  assert.equal(slotVisible('input', true, 'sidebar'), false);
  assert.equal(slotVisible('composer', false, 'sidebar'), false);
  assert.equal(typeof SidebarDock, 'function');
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
  assert.equal(STYLE_VERSION, 'dsh-api-limit@1.0.9');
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
  assert.equal(live.mod.__testing.sessionIdFromProps({ session: { sessionId: 'zone-session' }, input: {} }), 'zone-session');
  assert.equal(live.mod.__testing.sessionIdFromProps({ sessionId: 'direct-session' }), 'direct-session');
  assert.equal(live.mod.__testing.sessionIdFromProps({}), null);
  const both = await load({
    sessions: {
      list: {
        getSnapshot: () => ({
          byId: { 'session-live': { id: 'session-live', retainedBy: { mainView: 1 } } },
          current: 'stale-current',
        }),
      },
    },
  });
  assert.equal(both.mod.__testing.readCurrentSessionId(), 'session-live');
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

render('sidebar cards allow names and values to wrap instead of truncating', async () => {
  const { mod } = await load();
  const { styles } = mod.__testing;
  assert.ok(styles.includes('.dshal-sidebar-dock{display:grid;justify-items:stretch;gap:6px;width:100%;padding:2px 0;font-size:.84em;line-height:1.5}'));
  assert.ok(styles.includes('.dshal-sidebar-dock .dshal-dock-card{position:relative;display:grid;gap:9px;width:100%;min-width:0;padding:11px 12px;'));
  assert.ok(styles.includes('border-radius:12px;background:var(--dshal-s1);color:var(--dshal-text);font:inherit;text-align:left;'));
  assert.ok(styles.includes('.dshal-sidebar-dock .dshal-dock-card:not([aria-disabled=true]):hover{background:var(--dshal-s2);border-color:'));
  assert.ok(styles.includes('.dshal-dock-card-head .dshal-dock-name{flex:1 1 auto;font-size:.98em;white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere}'));
  assert.ok(styles.includes('.dshal-dock-card-metric{display:flex;align-items:baseline;justify-content:space-between;gap:4px 10px;flex-wrap:wrap;min-width:0}'));
  assert.ok(styles.includes('.dshal-dock-card-value{margin-left:auto;flex:0 1 auto;min-width:0;max-width:100%;'));
  assert.ok(styles.includes('.dshal-dock-card-empty{display:block;padding:10px 12px;'));
  assert.ok(styles.includes('.dshal-dock-card-wrap{position:relative;min-width:0}'));
  assert.ok(styles.includes('.dshal-dock-card-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;padding-right:28px}'));
  assert.ok(styles.includes('.dshal-dock-card-toggle{position:absolute;z-index:1;top:5px;right:5px;'));
  assert.ok(styles.includes('.dshal-dock-card-toggle::before{content:"";display:block;width:6px;height:6px;border-right:1.6px solid currentColor;border-bottom:1.6px solid currentColor;'));
  assert.ok(styles.includes('.dshal-dock-card-wrap[data-collapsed=true] .dshal-dock-card-toggle::before{transform:translateX(-1px) rotate(-45deg)}'));
  assert.ok(styles.includes('.dshal-dock-card-rings{display:flex;flex-wrap:wrap;justify-content:space-around;gap:8px 2px;min-width:0}'));
  assert.ok(styles.includes('.dshal-dock-ring{display:grid;justify-items:center;align-content:start;gap:4px;flex:1 1 58px;min-width:0;max-width:74px;text-align:center}'));
  assert.ok(styles.includes('.dshal-dock-ring-visual{position:relative;display:inline-grid;place-items:center;width:56px;max-width:100%;aspect-ratio:1}'));
  assert.ok(styles.includes('.dshal-dock-ring-number{position:absolute;inset:0;display:grid;place-items:center;font-size:.9em;font-weight:var(--dshal-wb);letter-spacing:-.03em;line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums}'));
  assert.ok(styles.includes('.dshal-dock-ring-label{max-width:100%;color:var(--dshal-muted);font-size:.79em;line-height:1.35;overflow-wrap:anywhere}'));
  assert.ok(styles.includes('.dshal-dock-card-metrics-supplement{padding:7px 8px;border-radius:9px;background:color-mix(in srgb,var(--dshal-text) 3%,transparent)}'));
});

render('collapsed cards persist locally and tolerate malformed or blocked storage', async () => {
  const { mod } = await load();
  const {
    COLLAPSED_CARDS_KEY, parseCollapsedCards, readCollapsedCards, writeCollapsedCards, toggleCollapsedCard,
  } = mod.__testing;
  assert.deepEqual(parseCollapsedCards('{"a":true,"b":false,"c":"yes"}'), { a: true });
  assert.deepEqual(parseCollapsedCards('not json'), {});
  assert.deepEqual(parseCollapsedCards('["a"]'), {});
  assert.deepEqual(parseCollapsedCards(null), {});
  const store = new Map();
  const scope = {
    localStorage: {
      getItem: key => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
    },
  };
  assert.deepEqual(readCollapsedCards(scope), {});
  writeCollapsedCards({ a: true }, scope);
  assert.equal(store.get(COLLAPSED_CARDS_KEY), '{"a":true}');
  assert.deepEqual(readCollapsedCards(scope), { a: true });
  const blocked = {
    localStorage: {
      getItem() { throw new Error('blocked'); },
      setItem() { throw new Error('blocked'); },
    },
  };
  assert.deepEqual(readCollapsedCards(blocked), {});
  assert.doesNotThrow(() => writeCollapsedCards({ a: true }, blocked));
  assert.deepEqual(toggleCollapsedCard({}, 'a'), { a: true });
  assert.deepEqual(toggleCollapsedCard({ a: true }, 'a'), {});
  assert.deepEqual(toggleCollapsedCard({ a: true }, 'b'), { a: true, b: true });
});

render('sidebar card metrics are bucketed by the display fields and keep their own labels and units', async () => {
  const { mod } = await load();
  const { cardMetrics, formatMetricValue } = mod.__testing;
  const result = {
    metrics: [
      { key: 'planWindow', label: '剩余额度', value: 7.674305, unit: 'credit' },
      { key: 'planWindow', label: '5 小时窗口', value: 99.07, unit: '%' },
      { key: 'planWindow', label: '每周窗口', value: 75.05, unit: '%' },
      { key: 'planWindow', label: '每月窗口', value: 10.52, unit: '%' },
      { key: 'planWindow', label: '并发上限', value: 8 },
      { key: 'remaining', scope: 'account', value: null, unit: 'USD' },
    ],
  };
  assert.deepEqual(cardMetrics(result, ['name', 'balance', 'h5', 'weekly', 'monthly', 'other']), [
    { bucket: 'balance', label: '剩余额度', value: '7.674305 credit' },
    { bucket: 'h5', label: '5 小时窗口', value: '99.07%' },
    { bucket: 'weekly', label: '每周窗口', value: '75.05%' },
    { bucket: 'monthly', label: '每月窗口', value: '10.52%' },
    { bucket: 'other', label: '并发上限', value: '8' },
    { bucket: 'balance', label: '账户 · 剩余额度', value: '未设上限' },
  ]);
  assert.deepEqual(cardMetrics(result, ['h5', 'weekly']), [
    { bucket: 'h5', label: '5 小时窗口', value: '99.07%' },
    { bucket: 'weekly', label: '每周窗口', value: '75.05%' },
  ]);
  assert.deepEqual(cardMetrics({ metrics: [] }, undefined), []);
  assert.deepEqual(cardMetrics(null, undefined), []);
  assert.equal(formatMetricValue({ value: 12.3, unit: 'USD' }), '12.3 USD');
  assert.equal(formatMetricValue({ value: 32, unit: '%' }), '32%');
  assert.equal(formatMetricValue({ value: null, unit: '%' }), '未设上限');
});

render('ring cards show percentage metrics and keep amounts without a safe denominator as details', async () => {
  const { mod } = await load();
  const { cardRings } = mod.__testing;
  const result = {
    metrics: [
      { key: 'planWindow', label: '剩余额度', value: 7.674305, unit: 'credit' },
      { key: 'planWindow', label: '5 小时窗口', value: 99.07, unit: '%' },
      { key: 'planWindow', label: '每周窗口', value: 75.05, unit: '%' },
      { key: 'planWindow', label: '每月窗口', value: 10.52, unit: '%' },
      { key: 'planWindow', label: '并发上限', value: 8 },
      { key: 'remaining', scope: 'account', value: null, unit: 'USD' },
    ],
  };
  assert.deepEqual(cardRings(result, ['name', 'balance', 'h5', 'weekly', 'monthly', 'other']), {
    rings: [
      { bucket: 'h5', label: '5 小时窗口', value: '99.07%', percent: 99.07 },
      { bucket: 'weekly', label: '每周窗口', value: '75.05%', percent: 75.05 },
      { bucket: 'monthly', label: '每月窗口', value: '10.52%', percent: 10.52 },
    ],
    rows: [
      { bucket: 'balance', label: '剩余额度', value: '7.674305 credit' },
      { bucket: 'other', label: '并发上限', value: '8' },
      { bucket: 'balance', label: '账户 · 剩余额度', value: '未设上限' },
    ],
  });
  assert.deepEqual(cardRings(result, ['h5', 'weekly']), {
    rings: [
      { bucket: 'h5', label: '5 小时窗口', value: '99.07%', percent: 99.07 },
      { bucket: 'weekly', label: '每周窗口', value: '75.05%', percent: 75.05 },
    ],
    rows: [],
  });
  assert.deepEqual(cardRings(null, undefined), { rings: [], rows: [] });
  assert.deepEqual(cardRings({ metrics: [] }, undefined), { rings: [], rows: [] });
});

render('ring cards derive remaining percentages only from unambiguous amount groups', async () => {
  const { mod } = await load();
  const { cardRings, cardMetrics } = mod.__testing;
  const amount = (key, value, unit = 'USD', scope) => ({ key, value, unit, ...(scope ? { scope } : {}) });

  assert.deepEqual(cardRings({ metrics: [
    amount('remaining', 2.5), amount('used', 7.5), amount('limit', 10),
    amount('granted_balance', 3), amount('limit', null, 'CNY'),
  ] }, undefined), {
    rings: [{ bucket: 'balance', label: '剩余额度', value: '25%', percent: 25 }],
    rows: [
      { bucket: 'balance', label: '赠送余额', value: '3 USD' },
      { bucket: 'balance', label: '额度上限', value: '未设上限' },
    ],
  });
  assert.deepEqual(cardRings({ metrics: [amount('used', 7.5), amount('limit', 10)] }, ['name', 'balance']), {
    rings: [{ bucket: 'balance', label: '剩余额度', value: '25%', percent: 25 }],
    rows: [],
  });
  assert.deepEqual(cardRings({ metrics: [
    amount('used', 7.5, 'USD', 'key'), amount('limit', 10, 'USD', 'key'), amount('remaining', 2.5, 'USD', 'key'),
    amount('effectiveRemaining', 3, 'USD'),
  ] }, undefined), {
    rings: [{ bucket: 'balance', label: '密钥 · 剩余额度', value: '25%', percent: 25 }],
    rows: [{ bucket: 'balance', label: '实际可用额度', value: '3 USD' }],
  });
  assert.deepEqual(cardRings({ metrics: [
    amount('balance', 8, 'USD', 'account'), amount('purchased', 10, 'USD', 'account'), amount('used', 2, 'USD', 'account'),
  ] }, ['balance']), {
    rings: [{ bucket: 'balance', label: '账户 · 余额', value: '80%', percent: 80 }],
    rows: [],
  });

  const ambiguous = { metrics: [amount('remaining', 1), amount('remaining', 2), amount('limit', 10)] };
  assert.deepEqual(cardRings(ambiguous, undefined), { rings: [], rows: cardMetrics(ambiguous, undefined) });
  const noDenominator = { metrics: [amount('balance', 10), amount('used', 2, 'CNY')] };
  assert.deepEqual(cardRings(noDenominator, undefined), { rings: [], rows: cardMetrics(noDenominator, undefined) });
  const mixedScopes = { metrics: [amount('remaining', 2.5, 'USD', 'key'), amount('limit', 10, 'USD', 'account')] };
  assert.deepEqual(cardRings(mixedScopes, undefined), { rings: [], rows: cardMetrics(mixedScopes, undefined) });
});

render('the sidebar slot renders a quota card while the composer keeps the chip', async () => {
  const realReact = profileRequire('react');
  const { renderToStaticMarkup } = profileRequire('react-dom/server');
  const item = {
    provider: 'commandcode',
    name: 'Command Code',
    result: {
      metrics: [
        { key: 'planWindow', label: '剩余额度', value: 7.674305, unit: 'credit' },
        { key: 'planWindow', label: '5 小时窗口', value: 99.07, unit: '%' },
        { key: 'planWindow', label: '每周窗口', value: 75.05, unit: '%' },
        { key: 'planWindow', label: '每月窗口', value: 10.52, unit: '%' },
      ],
    },
    triggeredAlerts: [],
  };
  function renderDock(
    surface, dockPosition, collapsedCards,
    fields = ['name', 'balance', 'h5', 'weekly', 'monthly', 'other'], cardStyle = 'list',
  ) {
    let index = 0;
    const values = [undefined, {
      enabled: true,
      settings: { dockPosition, cardStyle, display: { fields } },
      items: [item],
    }, '', false, '', true, 'dark', collapsedCards];
    const fakeReact = {
      ...realReact,
      useState(initial) {
        const value = values[index++];
        return [value === undefined ? (typeof initial === 'function' ? initial() : initial) : value, () => {}];
      },
      useEffect() {},
    };
    return load({}, fakeReact).then(({ mod }) => renderToStaticMarkup(
      realReact.createElement(surface === 'sidebar' ? mod.__testing.SidebarDock : mod.__testing.ComposerDock),
    ));
  }
  const sidebar = await renderDock('sidebar', 'sidebar');
  assert.match(sidebar, /class="dshal dshal-dock dshal-sidebar-dock"/);
  assert.match(sidebar, /data-dshal-surface="sidebar"/);
  assert.match(sidebar, /class="dshal-dock-card"/);
  assert.match(sidebar, /class="dshal-dock-card-head"/);
  assert.match(sidebar, /<button type="button" class="dshal-dock-card"/);
  assert.match(sidebar, /class="dshal-dock-card-wrap" data-collapsed="false"/);
  assert.match(sidebar, /class="dshal-dock-card-toggle" aria-expanded="true" aria-label="收起 Command Code 额度卡片"/);
  assert.doesNotMatch(sidebar, /dshal-dock-card-refresh|↻/);
  assert.match(sidebar, /Command Code/);
  assert.match(sidebar, /剩余额度/);
  assert.match(sidebar, /7\.674305 credit/);
  assert.match(sidebar, /5 小时窗口/);
  assert.match(sidebar, /99\.07%/);
  assert.match(sidebar, /每周窗口/);
  assert.match(sidebar, /75\.05%/);
  assert.match(sidebar, /每月窗口/);
  assert.match(sidebar, /10\.52%/);
  assert.doesNotMatch(sidebar, /dshal-dock-chip/);
  const chips = sidebar.match(/class="dshal-dock-card-metric"/g) ?? [];
  assert.equal(chips.length, 4, 'each metric gets its own row');

  const collapsed = await renderDock('sidebar', 'sidebar', { commandcode: true });
  assert.match(collapsed, /class="dshal-dock-card-wrap" data-collapsed="true"/);
  assert.match(collapsed, /<button type="button" class="dshal-dock-card"/);
  assert.match(collapsed, /class="dshal-dock-card-toggle" aria-expanded="false" aria-label="展开 Command Code 额度卡片"/);
  assert.match(collapsed, /<span class="dshal-dock-name">Command Code<\/span>/);
  assert.doesNotMatch(collapsed, /class="dshal-dock-card-metrics"|class="dshal-dock-card-metric"|class="dshal-dock-card-label"|class="dshal-dock-card-value"|dshal-dock-chip/);
  assert.match(collapsed, /aria-label="[^"]*Command Code[^"]*按回车或点击刷新额度。"/);

  const collapsedUnnamed = await renderDock('sidebar', 'sidebar', { commandcode: true }, ['h5']);
  assert.match(collapsedUnnamed, /<span class="dshal-dock-name">Command Code<\/span>/, 'a collapsed card still identifies its provider');
  assert.doesNotMatch(collapsedUnnamed, /class="dshal-dock-card-metric"/);

  const composer = await renderDock('composer', 'auto');
  assert.match(composer, /class="dshal dshal-dock"/);
  assert.match(composer, /class="dshal-dock-chip"/);
  assert.doesNotMatch(composer, /dshal-dock-card/);

  const rings = await renderDock('sidebar', 'sidebar', {}, undefined, 'rings');
  assert.match(rings, /class="dshal-dock-card-rings"/);
  assert.equal((rings.match(/class="dshal-dock-ring"/g) ?? []).length, 3, 'percentage metrics become individual rings');
  assert.equal((rings.match(/class="dshal-dock-ring-value"/g) ?? []).length, 3, 'each non-zero percentage gets an arc');
  assert.match(rings, /<span class="dshal-dock-ring-visual" aria-hidden="true"><svg[\s\S]*?<\/svg><span class="dshal-dock-ring-number">99\.07%<\/span><\/span>/);
  assert.match(rings, /class="dshal-dock-ring-label">5 小时窗口</);
  assert.match(rings, /class="dshal-dock-ring-number">75\.05%/);
  assert.match(rings, /class="dshal-dock-ring-number">10\.52%/);
  assert.match(rings, /class="dshal-dock-card-metrics dshal-dock-card-metrics-supplement"/);
  assert.equal((rings.match(/class="dshal-dock-card-metric"/g) ?? []).length, 1, 'amount without a denominator stays in the detail rows');
  assert.match(rings, /7\.674305 credit/);
  assert.match(rings, /aria-label="[^"]*Command Code[^"]*5 小时窗口：99\.07 %[^"]*按回车或点击刷新额度。"/);

  const collapsedRings = await renderDock('sidebar', 'sidebar', { commandcode: true }, undefined, 'rings');
  assert.match(collapsedRings, /data-collapsed="true"/);
  assert.match(collapsedRings, /class="dshal-dock-name">Command Code</);
  assert.doesNotMatch(collapsedRings, /dshal-dock-ring|dshal-dock-card-metrics|dshal-dock-card-metric/);

  const composerRings = await renderDock('composer', 'auto', undefined, undefined, 'rings');
  assert.match(composerRings, /class="dshal-dock-chip"/);
  assert.doesNotMatch(composerRings, /dshal-dock-ring|dshal-dock-card/);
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

render('provider search matches provider names, provider ids and model names', async () => {
  const { mod } = await load();
  const { filterProviders, providerMatches, providerModelHits, modelStateText } = mod.__testing;
  const providers = [
    { id: 'deepseek', name: 'DeepSeek', enabled: true, models: [{ id: 'deepseek-chat', name: 'DeepSeek Chat' }], modelCount: 1, modelState: 'ready' },
    { id: 'moonshot', name: 'Moonshot', enabled: false, models: [{ id: 'kimi-k2', name: 'Kimi K2' }], modelCount: 1, modelState: 'ready' },
    { id: 'openai', name: 'OpenAI', enabled: false, models: [], modelCount: 0, modelState: 'empty' },
  ];
  assert.equal(providerMatches(providers[0], 'deepseek'), true);
  assert.equal(providerMatches(providers[0], 'DEEPSEEK'), true, 'the search is case insensitive');
  assert.equal(providerMatches(providers[1], 'kimi'), true, 'a model name finds its provider');
  assert.equal(providerMatches(providers[2], 'gpt'), false);
  assert.deepEqual(filterProviders(providers, { query: 'kimi' }).map(item => item.id), ['moonshot']);
  assert.deepEqual(filterProviders(providers, { filter: 'enabled' }).map(item => item.id), ['deepseek']);
  assert.deepEqual(filterProviders(providers, { filter: 'disabled' }).map(item => item.id), ['moonshot', 'openai']);
  assert.deepEqual(filterProviders(providers, { filter: 'models' }).map(item => item.id), ['deepseek', 'moonshot']);
  assert.deepEqual(filterProviders(providers, { query: 'kimi', filter: 'enabled' }), [], 'query and filter combine');
  assert.deepEqual(providerModelHits(providers[1], 'kimi'), [{ id: 'kimi-k2', name: 'Kimi K2' }]);
  assert.deepEqual(providerModelHits(providers[1], 'moonshot'), [], 'the provider name itself is not a model hit');
  assert.equal(modelStateText(providers[0]), '1 个模型');
  assert.equal(modelStateText(providers[2]), '该服务商未公布模型');
  assert.equal(modelStateText({ modelState: 'failed' }), '模型目录读取失败');
  assert.equal(modelStateText({ modelState: 'loading' }), '正在读取模型目录');
  assert.equal(modelStateText({ modelState: 'unsupported' }), '该宿主未提供模型目录');
});

render('provider search also matches the overview item shape where the id lives under provider', async () => {
  const { mod } = await load();
  const { filterProviders, providerMatches, providerModelHits } = mod.__testing;
  const overviewItems = [
    { provider: 'orbit-cloud', name: 'Orbit Cloud', models: [{ id: 'orbit-large', name: 'Orbit Large' }, { id: 'orbit-lite', name: 'Orbit Lite' }], modelCount: 2, modelState: 'ready' },
    { provider: 'cobalt-models', name: 'Cobalt Models', models: [], modelCount: 0, modelState: 'loading' },
  ];
  assert.equal(providerMatches(overviewItems[0], 'orbit-cloud'), true, 'overview items expose their id as provider');
  assert.equal(providerMatches(overviewItems[0], 'ORBIT-LARGE'), true, 'model ids still match');
  assert.equal(providerMatches(overviewItems[0], 'orbit-cloud '), true, 'surrounding whitespace is trimmed');
  assert.equal(providerMatches(overviewItems[1], 'orbit-cloud'), false, 'the other overview item is not a match');
  assert.deepEqual(filterProviders(overviewItems, { query: 'orbit-cloud' }).map(item => item.provider), ['orbit-cloud']);
  assert.deepEqual(providerModelHits(overviewItems[0], 'orbit-cloud'), [], 'an id hit on the provider is not a model hit');
});

render('the overview preview and the provider panel both expose a search field', async () => {
  const { react, mod } = await load();
  const { renderToStaticMarkup } = profileRequire('react-dom/server');
  const overview = renderToStaticMarkup(react.createElement(mod.__testing.Overview, {
    overview: {
      configuredProviders: ['deepseek'],
      items: [{
        provider: 'deepseek', name: 'DeepSeek', result: { checkedAt: '2026-12-19T00:00:00.000Z', metrics: [{ key: 'balance', label: '余额', value: 12, unit: 'USD' }] },
        history: [], triggeredAlerts: [],
      }],
    },
  }));
  assert.match(overview, /搜索服务商或模型/);
  assert.match(overview, /DeepSeek/);
  assert.match(overview, /余额/);
  const page = renderToStaticMarkup(react.createElement(react.Fragment, null,
    react.createElement(mod.__testing.Overview, { overview: { items: [], configuredProviders: [] } })));
  assert.match(page, /尚无已配置服务商/);
});

render('usage panel renders priced and unpriced calls, a 12-week heat grid and the price disclosure', async () => {
  const realReact = profileRequire('react');
  const { renderToStaticMarkup } = profileRequire('react-dom/server');
  const at = Date.parse('2026-12-23T04:00:00Z'); // 12:00 Beijing, off-peak and today's date
  const ledger = createUsageLedger({ now: () => at });
  ledger.record({
    atMs: at - 3_600_000, provider: 'deepseek', model: 'deepseek-v4.1-flash-eco-1214', sessionId: 'session-1234567890abcdef',
    usage: { inputTokens: 2_000, outputTokens: 500, cacheReadTokens: 8_000, cacheWriteTokens: 1_000, reasoningTokens: 150 },
  });
  ledger.record({
    atMs: at - 60_000, provider: 'openai', model: 'gpt-4.1', sessionId: '',
    usage: { inputTokens: 1_000, outputTokens: 200 },
  });
  const data = ledger.snapshot('7d', at);
  assert.equal(data.totals.range.calls, 2);
  assert.equal(data.totals.range.unpricedCalls, 1);
  let index = 0;
  const values = ['7d', data, '', false, 0, 'tokens', 'models', false, false];
  const fakeReact = {
    ...realReact,
    useState(initial) {
      const value = values[index++];
      return [value === undefined ? (typeof initial === 'function' ? initial() : initial) : value, () => {}];
    },
    useEffect() {},
  };
  const { mod } = await load({}, fakeReact);
  const markup = renderToStaticMarkup(realReact.createElement('div', null, mod.__testing.UsagePanel()));
  assert.match(markup, /估算花费 · 近 7 天/);
  assert.match(markup, /总 Token/);
  assert.match(markup, /调用次数/);
  assert.match(markup, /缓存命中率/);
  assert.match(markup, /有 1 次调用未匹配内置价目/);
  assert.match(markup, /dshal-usage-chart/);
  assert.match(markup, /deepseek-v4\.1-flash-eco-1214/);
  assert.match(markup, /gpt-4\.1/);
  assert.match(markup, /deepseek-v4-flash-vision-exp/);
  assert.match(markup, /缓存写入按缓存命中价/);
  assert.equal((markup.match(/class="dshal-heat-cell"/g) ?? []).length, 84);
  const heatMonths = markup.match(/class="dshal-heat-months"[^>]*>(.*?)<\/div>/)?.[1] ?? '';
  assert.deepEqual([...heatMonths.matchAll(/<span[^>]*>([^<]+)<\/span>/g)].map(match => match[1]), ['10月', '11月', '12月']);
  assert.equal((markup.match(/class="dshal-usage-col"/g) ?? []).length, 7);
  assert.doesNotMatch(markup, /undefined|NaN/);
});

render('usage panel loading state is explicit and the quick pill renders in composer and sidebar styles', async () => {
  const { react, mod } = await load();
  const { renderToStaticMarkup } = profileRequire('react-dom/server');
  const { UsagePanel, UsagePill } = mod.__testing;
  const loading = renderToStaticMarkup(react.createElement(UsagePanel));
  assert.match(loading, /正在读取本机账本/);
  assert.match(loading, /刷新中/);

  const brief = {
    today: { calls: 2, tokens: 11_250, pricedCalls: 1, unpricedCalls: 1, costCny: 0.05 },
    last: { priced: true, cny: 0.03, model: 'deepseek-v4.1-flash-eco-1214', sessionId: 's1' },
  };
  const chip = renderToStaticMarkup(react.createElement(UsagePill, { brief }));
  assert.match(chip, /class="dshal-dock-chip dshal-usage-chip"/);
  assert.match(chip, /用量花费/);
  assert.match(chip, /0\.05/);
  assert.match(chip, /deepseek-v4\.1-flash-eco-1214/);
  assert.match(chip, /aria-label="用量与花费。[^"]*点击刷新"/);
  const card = renderToStaticMarkup(react.createElement(UsagePill, { brief, sidebar: true }));
  assert.match(card, /dshal-dock-card dshal-usage-card/);
  assert.match(card, /今日估算/);
  const unpriced = renderToStaticMarkup(react.createElement(UsagePill, {
    brief: { today: { ...brief.today, pricedCalls: 0, costCny: 0 }, last: { priced: false, cny: 0, model: 'gpt-4.1' } },
  }));
  assert.match(unpriced, /未计价/);
  assert.equal(renderToStaticMarkup(react.createElement(UsagePill, { brief: { today: { calls: 0 }, last: null } })), '');
});

render('sidebar launcher can be hidden without breaking the sidebar quota card', async () => {
  const { react, mod } = await load();
  const { renderToStaticMarkup } = profileRequire('react-dom/server');
  const { setSidebarLauncherVisible } = mod.__testing;
  try {
    setSidebarLauncherVisible(true);
    const visible = renderToStaticMarkup(react.createElement(mod.__testing.SidebarDock, { surface: 'sidebar' }));
    assert.match(visible, /class="dshal-launcher"/);
    assert.match(visible, /用量 \/ 余额/);

    setSidebarLauncherVisible(false);
    const hidden = renderToStaticMarkup(react.createElement(mod.__testing.SidebarDock, { surface: 'sidebar' }));
    assert.doesNotMatch(hidden, /class="dshal-launcher"/);
    assert.doesNotMatch(hidden, /用量 \/ 余额/);
  } finally {
    setSidebarLauncherVisible(true);
  }
});

function fakeReactFor(realReact, values) {
  let index = 0;
  return {
    ...realReact,
    useState(initial) {
      const value = values[index++];
      return [value === undefined ? (typeof initial === 'function' ? initial() : initial) : value, () => {}];
    },
    useEffect() {},
  };
}

render('unsaved-change detection compares structure and normalizes alert empties', async () => {
  const { mod } = await load();
  const { stableEqual, alertKey, hasUnsavedChanges, confirmDiscardUnsaved, unsavedGuards } = mod.__testing;
  assert.equal(stableEqual({ a: 1, b: { c: 2 } }, { b: { c: 2 }, a: 1 }), true);
  assert.equal(stableEqual({ a: 1, b: undefined }, { a: 1 }), true);
  assert.equal(stableEqual([1, 2], [1, 2]), true);
  assert.equal(stableEqual([1, 2], [2, 1]), false);
  assert.equal(stableEqual({ a: 1 }, { a: 2 }), false);
  assert.equal(stableEqual(5, '5'), false);
  assert.equal(alertKey({ balanceThreshold: null, balanceUnit: '', planPercent: '' }),
    alertKey({ balanceThreshold: '', balanceUnit: '', planPercent: null }));
  assert.equal(alertKey({ balanceThreshold: 5, balanceUnit: 'USD', planPercent: 10 }),
    alertKey({ balanceThreshold: '5', balanceUnit: 'USD', planPercent: '10' }));
  assert.notEqual(alertKey({ balanceThreshold: 5, balanceUnit: 'USD', planPercent: 10 }),
    alertKey({ balanceThreshold: 6, balanceUnit: 'USD', planPercent: 10 }));

  assert.equal(hasUnsavedChanges(), false);
  const prevConfirm = globalThis.window.confirm;
  try {
    globalThis.window.confirm = () => false;
    assert.equal(confirmDiscardUnsaved(), true, 'no guard registered means no prompt');
    const guard = () => true;
    unsavedGuards.add(guard);
    try {
      assert.equal(hasUnsavedChanges(), true);
      assert.equal(confirmDiscardUnsaved(), false, 'cancel on confirm blocks leaving');
      globalThis.window.confirm = () => true;
      assert.equal(confirmDiscardUnsaved(), true, 'accept on confirm allows leaving');
    } finally {
      unsavedGuards.delete(guard);
    }
    assert.equal(hasUnsavedChanges(), false);
  } finally {
    if (prevConfirm === undefined) delete globalThis.window.confirm;
    else globalThis.window.confirm = prevConfirm;
  }
});

render('global settings prominently warn about unsaved changes and emphasize the save button', async () => {
  const realReact = profileRequire('react');
  const { renderToStaticMarkup } = profileRequire('react-dom/server');
  const baseline = { enabled: true, timeoutSeconds: 10, intervalMinutes: 30, showUsagePill: true, showSidebarLauncher: true };
  const dirtyState = { ...baseline, intervalMinutes: 15 };
  const { mod } = await load({}, fakeReactFor(realReact, [dirtyState, '', false, baseline]));
  const dirty = renderToStaticMarkup(realReact.createElement(mod.__testing.Settings, { onSettings() {} }));
  assert.match(dirty, /id="dshal-global-dirty"/);
  assert.match(dirty, /data-unsaved="true"/);
  assert.match(dirty, /未保存：全局设置/);
  assert.match(dirty, /请点击「保存设置」后才会生效/);
  assert.match(dirty, /dshal-dirty-save/);
  assert.match(dirty, /data-dirty="true"/);
  assert.match(dirty, /aria-describedby="dshal-global-dirty"/);
  assert.match(dirty, /保存设置（有未保存改动）/);

  const clean = await load({}, fakeReactFor(realReact, [baseline, '已保存。', false, baseline]));
  const cleanMarkup = renderToStaticMarkup(realReact.createElement(clean.mod.__testing.Settings, { onSettings() {} }));
  assert.doesNotMatch(cleanMarkup, /dshal-global-dirty/);
  assert.doesNotMatch(cleanMarkup, /未保存：全局设置/);
  assert.match(cleanMarkup, /已保存。/);
});

render('provider route warns separately for unsaved query config and unsaved alert thresholds', async () => {
  const realReact = profileRequire('react');
  const { renderToStaticMarkup } = profileRequire('react-dom/server');
  const savedQuery = { kind: 'api', preset: 'deepseek', auth: 'bearer', ref: '' };
  const draft = { ...savedQuery, preset: 'custom', url: 'https://quota.example.com/api/balance', unit: 'USD', paths: { remaining: '/balance' } };
  const savedAlert = { balanceThreshold: null, balanceUnit: '', planPercent: null };
  const alert = { balanceThreshold: 5, balanceUnit: 'USD', planPercent: 10 };
  const values = [];
  values[0] = draft;
  values[1] = true;
  values[7] = alert;
  values[11] = false; // loading
  values[15] = savedQuery;
  values[16] = savedAlert;
  const { mod } = await load({}, fakeReactFor(realReact, values));
  const markup = renderToStaticMarkup(realReact.createElement(mod.__testing.Route, {
    provider: { id: 'deepseek', name: 'DeepSeek', refs: [], reuseUrl: '' }, plans: [],
    settings: { enabled: true },
  }));
  assert.match(markup, /id="dshal-route-dirty"/);
  assert.match(markup, /未保存：查询配置/);
  assert.match(markup, /保存（有未保存改动）/);
  assert.match(markup, /aria-describedby="dshal-route-dirty"/);
  assert.match(markup, /id="dshal-alert-dirty"/);
  assert.match(markup, /未保存：额度阈值预警/);
  assert.match(markup, /保存预警（有未保存改动）/);
  assert.match(markup, /aria-describedby="dshal-alert-dirty"/);

  const cleanValues = [];
  cleanValues[0] = savedQuery;
  cleanValues[1] = true;
  cleanValues[7] = savedAlert;
  cleanValues[11] = false;
  cleanValues[15] = savedQuery;
  cleanValues[16] = savedAlert;
  const clean = await load({}, fakeReactFor(realReact, cleanValues));
  const cleanMarkup = renderToStaticMarkup(realReact.createElement(clean.mod.__testing.Route, {
    provider: { id: 'deepseek', name: 'DeepSeek', refs: [], reuseUrl: '' }, plans: [],
    settings: { enabled: true },
  }));
  assert.doesNotMatch(cleanMarkup, /dshal-route-dirty|dshal-alert-dirty|未保存：/);
});
