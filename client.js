window.__ModuleLoader__.load({
  id: 'dsh-api-limit',
  factory(require) {
    const { createElement: h, useEffect, useState } = require('react');
    const presets = {
      deepseek: 'DeepSeek 账户余额', openrouterKey: 'OpenRouter 密钥额度', openrouterCredits: 'OpenRouter 账户余额',
      stepfun: '阶跃星辰 账户余额', siliconflowCn: '硅基流动 中国站余额', siliconflowGlobal: 'SiliconFlow 国际站余额',
      general: '通用模板：/user/balance', newapi: 'New API：/api/user/self', sub2api: 'Sub2API：/v1/usage',
      custom: '自定义接口',
    };
    const groups = [
      { id: 'official', label: '官方', items: ['deepseek'] },
      { id: 'relay', label: '聚合平台', items: ['openrouterKey', 'openrouterCredits'] },
      { id: 'balance', label: '余额查询', items: ['stepfun', 'siliconflowCn', 'siliconflowGlobal'] },
      { id: 'templates', label: '通用模板', items: ['general', 'newapi', 'sub2api'] },
      { id: 'custom', label: '自定义', items: ['custom'] },
    ];
    const labels = { balance: '余额', remaining: '剩余额度', limit: '额度上限', used: '已使用', effectiveRemaining: '实际可用额度', purchased: '累计充值', granted_balance: '赠送余额', topped_up_balance: '充值余额', planWindow: '额度窗口' };
    const fieldLabels = { name: '服务商 / 模型名称', balance: '余额与额度数值', h5: '5 小时窗口', weekly: '周窗口', monthly: '月窗口', other: '其他计划窗口' };
    const fieldOrder = ['name', 'balance', 'h5', 'weekly', 'monthly', 'other'];
    const fieldShort = { h5: '5h', weekly: '周', monthly: '月' };
    const errors = { invalidEndpoint: '无法解析该接口地址，请检查是否写完整。', endpointNotHttps: '接口地址必须以 https:// 开头。', endpointHasParameters: '接口地址不能携带查询参数（?）、片段（#）或账号密码。', endpointNotPublicName: '接口地址必须使用公网域名，不能用 IP 地址或本机名。', missingEndpoint: '请填写接口基址，或确认该服务商已在 DSH 设置里配置了请求地址。', missingPaths: '请至少填写一个响应字段路径。', invalidPath: '字段路径须以 / 开头。', invalidUserId: 'New API 用户 ID 需为数字。', missingCredential: '凭据引用未配置或未找到。', invalidCredentialRef: '请输入有效的凭据引用名。', mappingMismatch: '配置的字段不存在或其值不是有效数字。', privateEndpoint: '接口域名指向非公网地址。', timeout: '查询超时。', invalidResponse: '接口响应格式不符合预期。', invalidProvider: '未知的模型服务商。', upstreamStatus: '上游接口拒绝了查询。', notConfigured: '请先保存查询配置。', redirectBlocked: '接口返回了重定向，请填写最终地址。', busy: '该服务商正在查询，或并行查询已达上限。', disabled: '用量查询已关闭，请在设置中启用。', invalidCredential: '凭据内容包含不可发送的字符。', responseTooLarge: '接口响应过大。', networkError: '网络请求失败。', cancelled: '查询已取消。', disabledByToggle: '用量查询已关闭。', invalidRef: '凭据名需以字母或下划线开头，且只含字母、数字与下划线。', invalidSecret: '密钥不能为空，也不能包含空格或非 ASCII 字符。', credentialReadOnly: '该凭据不可写入，请换一个引用名。', invalidOrganization: '请填写智谱团队的组织 ID。', invalidProject: '请填写智谱团队的项目 ID。', missingScript: '请填写查询脚本。', scriptTooLong: '脚本过长（上限 20000 字符）。', invalidScript: '脚本格式不正确：需要是用圆括号包住、包含 request 与 extractor 的对象。', missingBaseUrl: '请填写脚本使用的接口基址。', scriptFailed: '脚本执行失败。' };
    const empty = () => ({ kind: 'api', preset: 'deepseek', auth: 'bearer', ref: '', url: '', userId: '', unit: '', paths: {}, script: '', baseUrl: '' });
    const sampleScript = `({
  request: {
    url: "{{baseUrl}}/api/usage",
    method: "POST",
    headers: { "Authorization": "Bearer {{apiKey}}" },
  },
  extractor: function (response) {
    return {
      isValid: !response.error,
      remaining: response.balance,
      unit: "USD",
    };
  },
})`;
    let pluginContext = null;

    const STYLE_ID = 'dsh-api-limit-style';
    const STYLE_VERSION = 'dsh-api-limit@1.0.0';
    const styles = `
.dshal{--dshal-r:14px;--dshal-text:var(--dsw-alias-label-primary,currentColor);--dshal-muted:var(--dsw-alias-label-secondary,color-mix(in srgb,currentColor 62%,transparent));--dshal-accent:var(--dsw-alias-brand-primary,#4f7cff);--dshal-ok:var(--dsw-alias-state-success-primary,#2f9e68);--dshal-warn:var(--dsw-alias-state-warn-primary,#b8860b);--dshal-err:var(--dsw-alias-state-error-primary,#cf4b4b);--dshal-idle:var(--dsw-alias-state-idle-primary,color-mix(in srgb,currentColor 45%,transparent));--dshal-s1:var(--dsw-alias-bg-layer-1,color-mix(in srgb,currentColor 4%,transparent));--dshal-s2:var(--dsw-alias-bg-layer-2,color-mix(in srgb,currentColor 7%,transparent));--dshal-w:400;--dshal-wb:600;color:var(--dshal-text);font-weight:var(--dshal-w);font-variant-numeric:tabular-nums;text-wrap:pretty}
.dshal[data-scheme=dark]{--dshal-w:360;--dshal-wb:560}
.dshal *{box-sizing:border-box}
.dshal-page{display:grid;gap:14px;max-width:880px;padding:2px 0 28px}
.dshal-page>.dshal-head .dshal-title{font-size:1.16rem;letter-spacing:-.012em}
.dshal-card{display:grid;gap:14px;padding:16px 18px;border-radius:var(--dshal-r);background:var(--dshal-s1);box-shadow:0 1px 0 color-mix(in srgb,#000 4%,transparent),0 18px 40px -32px color-mix(in srgb,#000 45%,transparent)}
.dshal-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.dshal-head-text{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;min-width:0}
.dshal-title{margin:0;font-size:.98rem;font-weight:var(--dshal-wb);letter-spacing:.005em}
.dshal-card .dshal-head .dshal-title{display:flex;align-items:center}
.dshal-card .dshal-head .dshal-title::before{content:"";flex:0 0 auto;width:3px;height:.92em;margin-right:8px;border-radius:2px;background:var(--dshal-accent)}
.dshal-sub{margin:0;color:var(--dshal-muted);font-size:.82rem;line-height:1.55}
.dshal-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.82em;color:var(--dshal-muted)}
.dshal-grid2{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr))}
.dshal-field{display:grid;gap:6px;min-width:0;font-size:.84rem}
.dshal-label{color:var(--dshal-muted);font-size:.8rem;letter-spacing:.01em}
.dshal-input{width:100%;min-width:0;padding:8px 10px;border:0;border-radius:9px;background:var(--dshal-s2);color:inherit;font:inherit;font-size:.88rem;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dshal-text) 8%,transparent);transition:box-shadow .18s ease,background .18s ease}
.dshal-input:focus{outline:none;background:var(--dshal-s1);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dshal-accent) 55%,transparent),inset 0 2px 8px color-mix(in srgb,var(--dshal-accent) 14%,transparent),0 0 0 3px color-mix(in srgb,var(--dshal-accent) 14%,transparent)}
.dshal-input::placeholder{color:color-mix(in srgb,var(--dshal-muted) 70%,transparent)}
.dshal-switchrow{display:flex;align-items:center;justify-content:space-between;gap:14px}
.dshal-switchrow p{margin:3px 0 0;color:var(--dshal-muted);font-size:.8rem;line-height:1.5}
.dshal-switch{position:relative;flex:0 0 auto;width:40px;height:23px;padding:0;border:0;border-radius:999px;background:color-mix(in srgb,var(--dshal-muted) 28%,transparent);cursor:pointer;transition:background .2s ease}
.dshal-switch[aria-checked=true]{background:var(--dshal-accent)}
.dshal-switch::after{content:"";position:absolute;top:3px;left:3px;width:17px;height:17px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.28);transition:transform .22s cubic-bezier(.2,.8,.2,1)}
.dshal-switch[aria-checked=true]::after{transform:translateX(17px)}
.dshal-tabs{display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:var(--dshal-s2);max-width:100%;width:fit-content;justify-self:start;flex-wrap:wrap}
.dshal-tab{padding:5px 12px;border:0;border-radius:999px;background:transparent;color:var(--dshal-muted);font:inherit;font-size:.84rem;cursor:pointer;transition:color .16s ease,background .18s ease}
.dshal-tab:hover{color:var(--dshal-text)}
.dshal-tab[aria-selected=true],.dshal-tab[aria-pressed=true]{background:var(--dshal-s1);color:var(--dshal-text);box-shadow:0 1px 2px rgba(0,0,0,.14)}
.dshal-btn{display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border:0;border-radius:9px;background:var(--dshal-s2);color:var(--dshal-text);font:inherit;font-size:.85rem;font-weight:var(--dshal-wb);cursor:pointer;transition:background .16s ease,transform .12s ease,box-shadow .16s ease}
.dshal-btn:hover{background:color-mix(in srgb,var(--dshal-text) 9%,var(--dshal-s2))}
.dshal-btn:active{transform:translateY(1px) scale(.995)}
.dshal-btn:disabled{opacity:.45;cursor:not-allowed;transform:none}
.dshal-btn-primary{background:var(--dshal-accent);color:#fff}
.dshal-btn-primary:hover{background:color-mix(in srgb,var(--dshal-accent) 86%,#000)}
.dshal-btn-ghost{background:transparent;color:var(--dshal-muted)}
.dshal-btn-ghost:hover{background:color-mix(in srgb,var(--dshal-text) 7%,transparent);color:var(--dshal-text)}
.dshal-btn-danger{background:transparent;color:var(--dshal-err)}
.dshal-btn-danger:hover{background:color-mix(in srgb,var(--dshal-err) 10%,transparent)}
.dshal :is(button,input,select,textarea):focus-visible{outline:2px solid color-mix(in srgb,var(--dshal-accent) 70%,transparent);outline-offset:2px}
.dshal-providers{display:grid;gap:9px;grid-template-columns:repeat(auto-fill,minmax(214px,1fr))}
.dshal-provider{display:grid;gap:5px;padding:11px 12px;border:0;border-radius:12px;background:var(--dshal-s2);color:inherit;text-align:left;font:inherit;cursor:pointer;transition:background .18s ease,transform .18s ease,box-shadow .18s ease}
.dshal-provider:hover{transform:translateY(-1px);box-shadow:0 10px 22px -18px color-mix(in srgb,#000 55%,transparent)}
.dshal-provider[aria-selected=true]{background:color-mix(in srgb,var(--dshal-accent) 9%,var(--dshal-s2));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dshal-accent) 40%,transparent)}
.dshal-provider-top{display:flex;align-items:center;gap:7px;justify-content:space-between}
.dshal-provider-name{font-size:.88rem;font-weight:var(--dshal-wb);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dshal-provider-sum{font-size:.76rem;color:var(--dshal-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dshal-dot{width:6px;height:6px;border-radius:50%;flex:0 0 auto;background:var(--dshal-idle);box-shadow:0 0 0 3px color-mix(in srgb,var(--dshal-idle) 18%,transparent)}
.dshal-dot[data-on=true]{background:var(--dshal-ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--dshal-ok) 18%,transparent)}
.dshal-count{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border-radius:999px;background:color-mix(in srgb,var(--dshal-text) 5%,transparent);font-size:.78rem;color:var(--dshal-muted);white-space:nowrap}
.dshal-count::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--dshal-idle)}
.dshal-count[data-on=true]::before{background:var(--dshal-ok)}
.dshal-progress{height:3px;border-radius:999px;background:color-mix(in srgb,var(--dshal-text) 8%,transparent);overflow:hidden}
.dshal-progress>span{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,color-mix(in srgb,var(--dshal-accent) 72%,#fff),var(--dshal-accent));transition:width .3s ease}
.dshal-expand{display:grid;grid-template-rows:0fr;transition:grid-template-rows .3s cubic-bezier(.2,.8,.2,1)}
.dshal-expand[data-open=true]{grid-template-rows:1fr}
.dshal-expand>div{min-height:0;overflow:hidden}
.dshal-route{display:grid;gap:14px;padding:14px;border-radius:12px;background:color-mix(in srgb,var(--dshal-text) 4%,var(--dshal-s2))}
.dshal-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.dshal-status{margin:0;font-size:.82rem;color:var(--dshal-muted);min-height:1.25em}
.dshal-status[data-tone=ok]{color:var(--dshal-ok)}
.dshal-status[data-tone=warn]{color:var(--dshal-warn)}
.dshal-status[data-tone=err]{color:var(--dshal-err)}
.dshal-metrics{display:grid;gap:1px;margin:0;border-radius:11px;overflow:hidden;background:color-mix(in srgb,var(--dshal-text) 7%,transparent)}
.dshal-metric{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:8px 12px;background:var(--dshal-s1)}
.dshal-metric dt{color:var(--dshal-muted);font-size:.82rem}
.dshal-metric dd{margin:0;font-weight:var(--dshal-wb);font-size:.95rem}
.dshal-meta{display:flex;gap:14px;flex-wrap:wrap;color:var(--dshal-muted);font-size:.76rem}
.dshal-dock{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:.74em;line-height:1.5;color:var(--dshal-muted)}
.dshal-dock-chip{display:inline-flex;align-items:center;gap:7px;max-width:100%;padding:2px 9px 2px 8px;border:0;border-radius:999px;background:color-mix(in srgb,var(--dshal-text) 5%,transparent);color:var(--dshal-text);font:inherit;cursor:pointer;transition:background .16s ease,transform .12s ease}
.dshal-dock-chip:hover{background:color-mix(in srgb,var(--dshal-text) 10%,transparent)}
.dshal-dock-chip:active{transform:scale(.985)}
.dshal-dock-name{font-weight:var(--dshal-wb);white-space:nowrap}
.dshal-dock-metric{white-space:nowrap;color:var(--dshal-muted)}
.dshal-dock-metric+.dshal-dock-metric::before{content:"·";margin-right:7px;color:color-mix(in srgb,var(--dshal-muted) 70%,transparent)}
.dshal-dock-metric b{font-weight:var(--dshal-wb);color:var(--dshal-text)}
.dshal-dock-hint{color:var(--dshal-muted);font-style:italic}
.dshal-fieldset{display:grid;gap:14px;border:0;padding:0;margin:0;min-width:0}
.dshal-fieldset:disabled{opacity:.66}
.dshal-check{display:inline-flex;align-items:center;gap:7px;font-size:.84rem;color:var(--dshal-text);cursor:pointer;white-space:nowrap}
.dshal-check input{width:15px;height:15px;margin:0;accent-color:var(--dshal-accent)}
.dshal-cred{display:grid;gap:9px;padding:12px;border-radius:11px;background:color-mix(in srgb,var(--dshal-text) 3.5%,transparent)}
.dshal-credhead{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.dshal-credrow{display:flex;align-items:flex-end;gap:8px;flex-wrap:wrap}
.dshal-credrow .dshal-field{flex:1 1 220px}
.dshal-credbtns{display:flex;gap:6px;flex-wrap:wrap;padding-bottom:1px}
.dshal-hint{position:relative;margin:0;padding-left:11px;font-size:.78rem;line-height:1.55;color:var(--dshal-muted)}
.dshal-hint::before{content:"";position:absolute;left:0;top:.62em;width:3px;height:3px;border-radius:50%;background:color-mix(in srgb,var(--dshal-muted) 80%,transparent)}
.dshal-result{display:grid;gap:9px;padding:12px;border-radius:11px;background:color-mix(in srgb,var(--dshal-text) 3.5%,transparent)}
.dshal-btn-text{background:transparent;color:var(--dshal-muted);font-weight:var(--dshal-w)}
.dshal-btn-text:hover{background:color-mix(in srgb,var(--dshal-text) 7%,transparent);color:var(--dshal-text)}
@media (prefers-reduced-motion:reduce){.dshal,.dshal *{transition-duration:.01ms!important;animation-duration:.01ms!important}}
`;

    function ensureStyles() {
      if (typeof document === 'undefined' || !document.head) return;
      const current = document.getElementById(STYLE_ID);
      if (current && current.dataset.version === STYLE_VERSION) return;
      document.querySelectorAll(`style[data-dsh-api-limit="style"]`).forEach(element => element.remove());
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.dataset.dshApiLimit = 'style';
      style.dataset.version = STYLE_VERSION;
      style.textContent = styles;
      document.head.appendChild(style);
    }

    function readScheme() {
      try {
        const theme = typeof pluginContext?.get === 'function' ? pluginContext.get('theme') : pluginContext?.theme;
        return theme?.getTheme?.()?.active?.colorScheme === 'dark' ? 'dark' : 'light';
      } catch {
        return 'light';
      }
    }

    function useScheme() {
      const [scheme, setScheme] = useState(readScheme);
      useEffect(() => {
        let off;
        try {
          off = pluginContext?.on?.('theme/change', () => setScheme(readScheme()));
        } catch {
          off = undefined;
        }
        return () => { if (typeof off === 'function') off(); };
      }, []);
      return scheme;
    }

    function Toggle({ checked, onChange, label }) {
      return h('button', {
        type: 'button', role: 'switch', 'aria-checked': Boolean(checked), 'aria-label': label,
        className: 'dshal-switch', onClick: () => onChange(!checked),
      });
    }

    function Section({ title, sub, right, children }) {
      return h('section', { className: 'dshal-card' },
        h('div', { className: 'dshal-head' },
          h('div', null, h('h3', { className: 'dshal-title' }, title), sub && h('p', { className: 'dshal-sub' }, sub)),
          right),
        children);
    }

    function statusTone(text) {
      if (!text) return undefined;
      if (/已|成功/.test(text)) return 'ok';
      if (/失败|错误|无法|不正确|请|超时|拒绝/.test(text)) return 'err';
      if (/处理中|读取/.test(text)) return undefined;
      return 'warn';
    }

    async function call(action, fields, signal) {
      const response = await fetch('./api/dsh-api-limit', {
        method: 'POST', credentials: 'same-origin', signal,
        headers: { 'content-type': 'application/json', 'x-dsh-api-limit': '1' },
        body: JSON.stringify({ action, ...fields }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(`${errors[data.error] ?? '操作失败。'}${data.upstreamStatus ? ` HTTP ${data.upstreamStatus}` : ''}${data.detail ? `（${data.detail}）` : ''}`);
      return data;
    }

    function field(label, value, change, options, extra) {
      const props = { value, onChange: event => change(event.target.value), className: 'dshal-input', ...extra };
      return h('label', { key: label, className: 'dshal-field' },
        h('span', { className: 'dshal-label' }, label),
        options
          ? h('select', props, Object.entries(options).map(([key, text]) => h('option', { key, value: key }, text)))
          : h('input', { ...props, type: props.type ?? 'text', autoComplete: 'off' }));
    }

    function chips(items, active, onPick) {
      return h('div', { className: 'dshal-tabs', role: 'tablist' }, items.map(({ id, label }) => h('button', {
        key: id, type: 'button', role: 'tab', 'aria-selected': id === active, className: 'dshal-tab',
        onClick: () => onPick(id),
      }, label)));
    }

    function Settings({ onSettings }) {
      const [state, setState] = useState(null);
      const [status, setStatus] = useState('');
      const [busy, setBusy] = useState(false);
      useEffect(() => {
        const controller = new AbortController();
        call('providers', {}, controller.signal).then(data => { setState(data.settings); onSettings(data.settings); }).catch(error => {
          if (!controller.signal.aborted) setStatus(error.message);
        });
        return () => controller.abort();
      }, []);
      const set = key => value => setState(current => ({ ...current, [key]: value }));
      function setDisplay(field, on) {
        setState(current => {
          const fields = new Set(current.display?.fields ?? fieldOrder);
          if (on) fields.add(field); else fields.delete(field);
          return { ...current, display: { fields: fieldOrder.filter(item => fields.has(item)) } };
        });
      }
      async function save() {
        setBusy(true);
        setStatus('');
        try {
          const data = await call('saveSettings', {
            enabled: state.enabled, timeoutSeconds: state.timeoutSeconds, intervalMinutes: state.intervalMinutes,
            showUnconfigured: state.showUnconfigured !== false,
            display: state.display ?? { fields: fieldOrder },
          });
          setState(data.settings);
          onSettings(data.settings);
          window.dispatchEvent(new CustomEvent('dsh-api-limit:settings'));
          setStatus('已保存。');
        } catch (error) {
          setStatus(error.message);
        } finally {
          setBusy(false);
        }
      }
      if (!state) return h('div', { className: 'dshal-card' }, h('p', { className: 'dshal-status' }, status || '正在读取设置…'));
      const shown = state.display?.fields ?? fieldOrder;
      return h('form', { className: 'dshal-card', onSubmit: event => { event.preventDefault(); void save(); } },
        h('div', { className: 'dshal-head' },
          h('div', null,
            h('h3', { className: 'dshal-title' }, '全局设置'),
            h('p', { className: 'dshal-sub' }, '额度查询的节奏、显示字段与提示行为。')),
          h('span', { className: 'dshal-count', 'data-on': state.enabled }, state.enabled ? '已启用' : '已关闭')),
        h('div', { className: 'dshal-switchrow' },
          h('div', null,
            h('strong', null, '启用用量查询'),
            h('p', null, '关闭后不再查询额度，输入框下方也不会显示。')),
          h(Toggle, { checked: state.enabled, label: '启用用量查询', onChange: value => set('enabled')(value) })),
        h('div', { className: 'dshal-grid2' },
          field('超时时间（秒）', state.timeoutSeconds, set('timeoutSeconds'), null, { type: 'number', min: 3, max: 60 }),
          field('自动查询间隔（分钟，0 表示不自动查询）', state.intervalMinutes, set('intervalMinutes'), null, { type: 'number', min: 0, max: 1440 })),
        h('div', { className: 'dshal-field' },
          h('span', { className: 'dshal-label' }, '在外显示的字段'),
          h('div', { className: 'dshal-tabs', role: 'group', 'aria-label': '在外显示的字段' },
            fieldOrder.map(id => h('button', {
              key: id, type: 'button', className: 'dshal-tab', 'aria-pressed': shown.includes(id),
              onClick: () => setDisplay(id, !shown.includes(id)),
            }, fieldLabels[id]))),
          h('p', { className: 'dshal-sub' }, '默认全部显示；只影响输入框下方那一行，悬停明细始终完整。')),
        h('div', { className: 'dshal-switchrow' },
          h('div', null,
            h('strong', null, '未开启时给出提示'),
            h('p', null, '当前模型服务商没配置余额查询时显示「未开启余额查询」；关掉则什么都不显示。')),
          h(Toggle, {
            checked: state.showUnconfigured !== false, label: '未开启余额查询时显示提示',
            onChange: value => setState(current => ({ ...current, showUnconfigured: value })),
          })),
        h('div', { className: 'dshal-actions' },
          h('button', { type: 'submit', disabled: busy, className: 'dshal-btn dshal-btn-primary' }, busy ? '保存中…' : '保存设置'),
          h('p', { className: 'dshal-status', role: 'status', 'data-tone': statusTone(status) }, status)));
    }

    function ScriptFields({ draft, set, setDraft }) {
      return h('div', { className: 'dshal-fieldset' },
        field('接口基址（Base URL）', draft.baseUrl ?? '', set('baseUrl'), null, { required: true, placeholder: 'https://api.example.com' }),
        h('label', { className: 'dshal-field' },
          h('span', { className: 'dshal-label' }, '查询脚本（整体用圆括号包住，返回 { request, extractor }）'),
          h('textarea', {
            value: draft.script ?? '', required: true, rows: 14, spellCheck: false, placeholder: sampleScript,
            onChange: event => setDraft(current => ({ ...current, script: event.target.value })),
            className: 'dshal-input',
            style: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.82rem', lineHeight: 1.6, resize: 'vertical' },
          })),
        h('p', { className: 'dshal-sub' }, '可用变量：{{apiKey}} 与 {{baseUrl}}，会在发送前替换；extractor 在隔离沙箱里同步执行，单次限时 1 秒。'));
    }

    function Route({ provider, plans, settings }) {
      const [draft, setDraft] = useState(empty);
      const [saved, setSaved] = useState(false);
      const [status, setStatus] = useState('');
      const [result, setResult] = useState(null);
      const [loading, setLoading] = useState(true);
      const [busy, setBusy] = useState(false);
      useEffect(() => {
        const controller = new AbortController();
        call('read', { provider: provider.id }, controller.signal).then(({ query, cached }) => {
          setDraft(query ? { ...query, kind: query.kind ?? 'api' } : empty());
          setSaved(Boolean(query));
          setResult(cached ?? null);
          setLoading(false);
        }).catch(error => {
          if (!controller.signal.aborted) setStatus(`无法读取配置。${error.message}`);
        });
        return () => controller.abort();
      }, [provider.id]);
      async function run(action) {
        setBusy(true);
        setStatus('');
        if (action === 'query') setResult(null);
        try {
          const data = await call(action, action === 'save' ? { provider: provider.id, query: draft } : { provider: provider.id });
          if (action === 'query') setResult(data.result);
          else {
            setDraft(data.query ? { ...data.query, kind: data.query.kind ?? 'api' } : empty());
            setSaved(Boolean(data.query));
            setStatus(action === 'save' ? '已保存。' : '已移除查询配置。');
          }
        } catch (error) {
          setStatus(error.message);
        } finally {
          setBusy(false);
        }
      }
      const set = key => value => setDraft(current => ({ ...current, [key]: value }));
      const [secret, setSecret] = useState('');
      const [credential, setCredential] = useState(null);
      const [credentialStatus, setCredentialStatus] = useState('');
      useEffect(() => {
        const ref = String(draft.ref ?? '');
        if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(ref)) {
          setCredential(null);
          setCredentialStatus('');
          return undefined;
        }
        const controller = new AbortController();
        call('credential', { op: 'describe', ref }, controller.signal)
          .then(data => setCredential(data.credential))
          .catch(() => {
            if (!controller.signal.aborted) setCredential(null);
          });
        return () => controller.abort();
      }, [draft.ref]);
      async function submitCredential(op) {
        setCredentialStatus('');
        try {
          const data = await call('credential', { op, ref: draft.ref, value: op === 'save' ? secret : undefined });
          setCredential(data.credential);
          if (op === 'save') setSecret('');
          setCredentialStatus(op === 'save' ? '已保存到 DSH 凭据。' : '已清除该凭据。');
        } catch (error) {
          setCredentialStatus(error.message);
        }
      }
      const mode = draft.kind ?? 'api';
      const plan = plans.find(item => item.id === draft.preset);
      const templateMode = ['general', 'newapi', 'sub2api'].includes(draft.preset);
      const category = groups.find(item => item.items.includes(draft.preset))?.id ?? 'official';
      const reuseRefs = provider.refs ?? [];
      const usesOwnKey = Boolean(draft.ref);
      const switchMode = kind => setDraft(current => ({
        ...current, kind, preset: kind === 'plan' ? (plans[0]?.id ?? 'kimi') : 'deepseek', auth: 'bearer', url: '', userId: '', unit: '', paths: {},
      }));
      return h('div', { className: 'dshal-route', 'aria-busy': busy || loading },
        h('form', { onSubmit: event => { event.preventDefault(); void run('save'); } },
          h('fieldset', { disabled: loading || busy || !settings.enabled, className: 'dshal-fieldset' },
            h('div', { className: 'dshal-head' },
              h('div', { className: 'dshal-head-text' },
                h('h3', { className: 'dshal-title' }, provider.name),
                h('span', { className: 'dshal-mono' }, provider.id)),
              h('span', { className: 'dshal-count', 'data-on': saved }, saved ? '已配置' : '未配置')),
            h('div', { className: 'dshal-field' },
              h('span', { className: 'dshal-label' }, '查询方式'),
              chips([{ id: 'api', label: 'API 余额接口' }, { id: 'plan', label: 'Token Plan 额度' }, { id: 'script', label: '自定义脚本' }], mode, switchMode)),
            mode === 'api' && h('div', { className: 'dshal-field' },
              h('span', { className: 'dshal-label' }, '接口分类'),
              chips(groups, category, id => setDraft(current => ({ ...current, preset: groups.find(item => item.id === id).items[0] })))),
            mode === 'api' && field('查询接口', draft.preset,
              value => setDraft(current => ({ ...current, preset: value, auth: value === 'custom' ? current.auth : 'bearer' })),
              Object.fromEntries((groups.find(item => item.id === category)?.items ?? []).map(id => [id, presets[id]]))),
            mode === 'plan' && field('Token Plan 供应商', draft.preset, preset => setDraft(current => ({ ...current, preset })), Object.fromEntries(plans.map(({ id, label }) => [id, label]))),
            mode === 'plan' && plan?.needsUrl && field(draft.preset === 'volcengine' ? '额度查询地址（含 /api/plan 路径）' : '该供应商的 API Base URL', draft.url ?? '', set('url'), null, { required: true, placeholder: 'https://…' }),
            mode === 'plan' && plan?.needsIds && field('组织 ID（bigmodel-organization）', draft.orgId ?? '', set('orgId'), null, { required: true, maxLength: 128, placeholder: '团队组织 ID' }),
            mode === 'plan' && plan?.needsIds && field('项目 ID（bigmodel-project）', draft.projectId ?? '', set('projectId'), null, { required: true, maxLength: 128, placeholder: '团队项目 ID' }),
            mode === 'api' && draft.preset === 'custom' && field('接口地址', draft.url ?? '', set('url'), null, { required: true, placeholder: 'https://…' }),
            mode === 'api' && draft.preset === 'custom' && field('认证方式', draft.auth, auth => setDraft(current => ({ ...current, auth, ref: auth === 'none' ? '' : current.ref })), { bearer: 'Bearer', 'x-api-key': 'X-API-Key', none: '无需认证' }),
            mode === 'api' && templateMode && field('接口基址（Base URL）', draft.url ?? '', set('url'), null, { placeholder: '粘贴 https://…/v1/chat/completions，或留空复用服务商地址' }),
            mode === 'api' && templateMode && h('p', { className: 'dshal-sub' }, draft.url?.trim()
              ? '已填写基址，保存后按此地址查询。'
              : provider.reuseUrl
                ? `留空将复用该服务商在 DSH 设置里配置的请求地址：${provider.reuseUrl}`
                : '该服务商在 DSH 设置里没有可读的请求地址，请填写基址后再保存。'),
            mode === 'api' && draft.preset === 'newapi' && field('New API 用户 ID（New-Api-User）', draft.userId ?? '', set('userId'), null, { required: true, maxLength: 20, placeholder: '数字 ID，例如 1' }),
            (mode === 'plan' || mode === 'script' || draft.auth !== 'none') && h('div', { className: 'dshal-switchrow' },
              h('div', null,
                h('strong', null, '使用新的密钥'),
                h('p', null, '不勾选则复用该服务商现有的 DSH 密钥。')),
              h(Toggle, {
                checked: usesOwnKey, label: '使用新的密钥',
                onChange: value => setDraft(current => ({ ...current, ref: value ? (current.ref || reuseRefs[0] || '') : '' })),
              })),
            (mode === 'plan' || mode === 'script' || draft.auth !== 'none') && h('p', { className: 'dshal-sub' }, reuseRefs.length > 0
              ? `可复用的凭据：${reuseRefs.join(' 或 ')}`
              : '该服务商没有声明可复用的环境密钥，请勾选「使用新的密钥」并填写凭据引用名。'),
            (mode === 'plan' || mode === 'script' || draft.auth !== 'none') && usesOwnKey && field('DSH 凭据引用名', draft.ref, set('ref'), null, { required: true, placeholder: mode === 'plan' ? '保存该供应商 API Key 的凭据名' : '例如 DEEPSEEK_API_KEY' }),
            (mode === 'plan' || mode === 'script' || draft.auth !== 'none') && usesOwnKey && h('div', { className: 'dshal-cred' },
              h('div', { className: 'dshal-credhead' },
                h('span', { className: 'dshal-check' }, credential?.configured ? '凭据已配置' : '凭据未配置'),
                credential?.masked && h('code', { className: 'dshal-mono' }, credential.masked)),
              h('div', { className: 'dshal-credrow' },
                field('密钥（直接写入 DSH 凭据）', secret, setSecret, null, { type: 'password', autoComplete: 'off' }),
                h('div', { className: 'dshal-credbtns' },
                  h('button', { type: 'button', disabled: !secret, className: 'dshal-btn', onClick: () => void submitCredential('save') }, '保存密钥'),
                  credential?.configured && h('button', { type: 'button', className: 'dshal-btn dshal-btn-text', onClick: () => void submitCredential('forget') }, '清除密钥'))),
              credentialStatus && h('p', { role: 'status', className: 'dshal-sub', 'data-tone': statusTone(credentialStatus) }, credentialStatus)),
            mode === 'plan' && draft.preset === 'volcengine' && h('p', { className: 'dshal-hint' }, '火山方舟需勾选「使用新的密钥」并填写「AccessKeyID:AccessKeySecret」形式的账号级凭据。'),
            mode === 'plan' && draft.preset === 'zhipu' && h('p', { className: 'dshal-hint' }, '智谱查询接口使用裸 API Key（非 Bearer）。'),
            mode === 'plan' && draft.preset === 'zhipuTeam' && h('p', { className: 'dshal-hint' }, '团队版会发送 bigmodel-organization、bigmodel-project 两个请求头，并在地址后追加 ?type=2。'),
            mode === 'plan' && draft.preset === 'zenmux' && h('p', { className: 'dshal-hint' }, 'ZenMux 直接查询你填写的 Base URL。'),
            mode === 'plan' && draft.preset !== 'zenmux' && draft.preset !== 'volcengine' && h('p', { className: 'dshal-hint' }, '使用该供应商的 API Key 与官方地址查询套餐额度。'),
            mode === 'script' && h(ScriptFields, { draft, set, setDraft }),
            mode === 'api' && draft.preset === 'openrouterCredits' && h('p', { className: 'dshal-hint' }, '此接口需要 OpenRouter 管理密钥。'),
            mode === 'api' && draft.preset === 'general' && h('p', { className: 'dshal-hint' }, '请求基址 + /user/balance，读取响应中的 balance；进度条按 USD 显示。'),
            mode === 'api' && draft.preset === 'newapi' && h('p', { className: 'dshal-hint' }, '请求基址 + /api/user/self，额度按 1 USD = 500000 quota 换算；用户 ID 取自 New API 后台的账号 ID。'),
            mode === 'api' && draft.preset === 'sub2api' && h('p', { className: 'dshal-hint' }, '自动去掉基址末尾的 /v1 后请求 /v1/usage；订阅不限量（remaining 为 -1）时不显示剩余额度。'),
            mode === 'api' && draft.preset === 'custom' && field('单位', draft.unit ?? '', set('unit'), null, { maxLength: 24 }),
            mode === 'api' && draft.preset === 'custom' && ['balance', 'remaining', 'limit', 'used'].map(key => field(`${labels[key]}字段`, draft.paths?.[key] ?? '', value => setDraft(current => ({ ...current, paths: { ...current.paths, [key]: value } })), null, { placeholder: `/data/${key}`, maxLength: 180 })),
            h('div', { className: 'dshal-actions' },
              h('button', { type: 'submit', className: 'dshal-btn dshal-btn-primary' }, busy ? '保存中…' : '保存'),
              h('button', { type: 'button', disabled: !saved || !settings.enabled, className: 'dshal-btn', onClick: () => void run('query') }, '立即查询'),
              saved && h('button', { type: 'button', className: 'dshal-btn dshal-btn-text dshal-btn-danger', onClick: () => void run('remove') }, '移除配置'),
              h('p', { role: 'status', className: 'dshal-status', 'data-tone': statusTone(status) },
                status || (busy ? '处理中…' : loading ? '正在读取配置…' : !settings.enabled ? '用量查询已关闭，请在上方启用。' : ''))))),
        result && h('div', { className: 'dshal-result' },
          (result.metrics ?? []).length > 0 && h('dl', { className: 'dshal-metrics' }, (result.metrics ?? []).map(item => h('div', { key: `${item.key}/${item.label ?? ''}/${item.unit}`, className: 'dshal-metric' },
            h('dt', null, item.label ?? `${item.scope === 'account' ? '账户 · ' : item.scope === 'key' ? '密钥 · ' : ''}${labels[item.key] ?? item.key}`),
            h('dd', null, item.value === null ? '未设上限' : `${item.value}${item.unit ? ` ${item.unit}` : ''}`)))),
          result.available === false && h('p', { className: 'dshal-status', 'data-tone': 'warn' }, '服务商报告账户余额不可用。'),
          (result.metrics ?? []).length === 0 && h('p', { className: 'dshal-status', 'data-tone': 'warn' }, '服务商未返回额度明细。'),
          h('div', { className: 'dshal-meta' },
            result.resetAt && h('span', null, `最近重置 ${new Date(result.resetAt).toLocaleString()}`),
            h('span', null, `查询于 ${new Date(result.checkedAt).toLocaleString()}`))));
    }

    function bucketOf(metric) {
      if (metric.key !== 'planWindow') return 'balance';
      const label = String(metric.label ?? '');
      if (/5\s*(?:h|小时)/i.test(label)) return 'h5';
      if (/周|week|7\s*(?:d|天)/i.test(label)) return 'weekly';
      if (/月|month|30\s*(?:d|天)/i.test(label)) return 'monthly';
      if (/余额|剩余|充值|总量|总配额|credit/i.test(label)) return 'balance';
      return 'other';
    }

    function visibleValues(result, fields) {
      if (!result || !Array.isArray(result.metrics)) return [];
      const allowed = new Set(Array.isArray(fields) ? fields : fieldOrder);
      const parts = [];
      for (const metric of result.metrics) {
        if (!allowed.has(bucketOf(metric))) continue;
        const number = metric.value === null ? '未设上限' : metric.value;
        const unit = metric.unit ? `${metric.unit}` : '';
        const name = fieldShort[bucketOf(metric)] ?? '';
        parts.push([name, `${number}${unit ? ` ${unit}` : ''}`].filter(Boolean).join(' '));
      }
      return parts;
    }

    function detail(result) {
      if (!result) return '尚未查询。';
      const lines = result.metrics.map(item => `${item.label ?? labels[item.key] ?? item.key}：${item.value === null ? '未设上限' : `${item.value}${item.unit ? ` ${item.unit}` : ''}`}`);
      return lines.length > 0 ? lines.join('；') : '服务商未返回额度明细。';
    }

    function barText(item, fields) {
      const showName = !Array.isArray(fields) || fields.includes('name');
      const parts = visibleValues(item.result, fields);
      const text = (showName ? [item.name, ...parts] : parts).join(' ');
      return text || (item.result ? '暂无显示字段' : '待查询');
    }

    function chipView(item, fields) {
      const showName = !Array.isArray(fields) || fields.includes('name');
      const values = visibleValues(item.result, fields);
      const placeholder = item.result
        ? (showName || values.length > 0 ? '' : '暂无显示字段')
        : '待查询';
      return { showName, values, placeholder };
    }

    function dockEntries({ active, unknownService, items, showUnconfigured }) {
      if (unknownService) return items.map(item => ({ kind: 'item', item }));
      if (!active) return [];
      const item = items.find(entry => entry.provider === active);
      if (item) return [{ kind: 'item', item }];
      return showUnconfigured === false ? [] : [{ kind: 'hint' }];
    }

    function routeSummary(provider) {
      if (!provider.enabled) return '未开启余额查询';
      if (provider.kind === 'plan') return `计划额度 · ${provider.preset || '未选择预设'}`;
      let host = '';
      try { host = provider.url ? new URL(provider.url).host : ''; } catch { host = ''; }
      if (provider.kind === 'script') return ['自定义脚本', host].filter(Boolean).join(' · ');
      const label = presets[provider.preset] ?? provider.preset ?? '';
      return [label || '自定义接口', host].filter(Boolean).join(' · ');
    }

    /**
     * 解析当前主视图会话 id。0.3.0 起 `conversation.composer.dock` 的 ownerProps 为空
     * （InputBar 只 renderSlot(..., {})，0.2.x 由 owner 传 sessionId），所以槽组件拿不到
     * sessionId：优先用 props，其次按官方 uiSession 判定 `retainedBy.mainView > 0`，
     * 并保留 0.1.x 的 `list.current` 兜底。
     */
    function readCurrentSessionId() {
      if (!pluginContext || typeof pluginContext.get !== 'function') return null;
      try {
        const sessions = pluginContext.get('sessions');
        const snapshot = sessions?.list?.getSnapshot?.();
        if (!snapshot) return null;
        if (typeof snapshot.current === 'string' && snapshot.current) return snapshot.current;
        const rows = snapshot.byId ?? {};
        for (const [key, row] of Object.entries(rows)) {
          if ((row?.retainedBy?.mainView ?? 0) > 0) return row?.id || key;
        }
      } catch {
        return null;
      }
      return null;
    }

    function readActiveProvider(sessionId) {
      if (!pluginContext || !sessionId) return null;
      try {
        const directories = typeof pluginContext.get === 'function' ? pluginContext.get('modelDirectories') : null;
        if (!directories || typeof directories.directoryFor !== 'function') return null;
        return directories.directoryFor(sessionId) ?? null;
      } catch {
        return null;
      }
    }

    function Composer(props) {
      const [sessionId, setSessionId] = useState(() => props?.sessionId ?? readCurrentSessionId());
      const [state, setState] = useState(null);
      const [status, setStatus] = useState('');
      const [busy, setBusy] = useState(false);
      const [active, setActive] = useState('');
      const [unknownService, setUnknownService] = useState(false);
      const scheme = useScheme();
      ensureStyles();
      useEffect(() => {
        if (props?.sessionId) { setSessionId(props.sessionId); return () => {}; }
        let unsubscribe = () => {};
        try {
          const sessions = typeof pluginContext?.get === 'function' ? pluginContext.get('sessions') : null;
          const list = sessions?.list;
          if (list && typeof list.subscribe === 'function') {
            unsubscribe = list.subscribe(() => setSessionId(readCurrentSessionId()));
          }
        } catch {
          unsubscribe = () => {};
        }
        setSessionId(readCurrentSessionId());
        return () => { unsubscribe(); };
      }, [props?.sessionId]);
      useEffect(() => {
        let alive = true;
        let unsubscribe = () => {};
        try {
          const directory = readActiveProvider(sessionId);
          if (!directory) { setUnknownService(true); return () => {}; }
          const applySelection = selection => {
            if (alive && selection && typeof selection.provider === 'string' && selection.provider) setActive(selection.provider);
          };
          const store = directory.store;
          if (store && typeof store.getSnapshot === 'function') {
            applySelection(store.getSnapshot()?.current);
            if (typeof store.subscribe === 'function') {
              unsubscribe = store.subscribe(() => applySelection(store.getSnapshot()?.current));
            }
          }
          if (typeof directory.load === 'function') {
            Promise.resolve(directory.load()).then(
              response => applySelection(response?.current ?? response?.value?.current),
              () => {},
            );
          }
        } catch {
          setUnknownService(true);
        }
        return () => { alive = false; unsubscribe(); };
      }, [sessionId]);
      useEffect(() => {
        let alive = true;
        const controller = new AbortController();
        const load = () => call('overview', {}, controller.signal)
          .then(data => { if (alive) setState(data); })
          .catch(error => { if (alive && !controller.signal.aborted) setStatus(error.message); });
        void load();
        const onSettings = () => { void load(); };
        if (typeof window !== 'undefined') window.addEventListener('dsh-api-limit:settings', onSettings);
        const timer = setInterval(() => { void load(); }, 60_000);
        return () => {
          alive = false;
          clearInterval(timer);
          controller.abort();
          if (typeof window !== 'undefined') window.removeEventListener('dsh-api-limit:settings', onSettings);
        };
      }, []);
      if (!state?.enabled) return null;
      const items = state.items ?? [];
      const entries = dockEntries({
        active, unknownService, items, showUnconfigured: state.settings?.showUnconfigured !== false,
      });
      if (entries.length === 0) return null;
      async function refreshOne(provider) {
        setBusy(true);
        setStatus('');
        try {
          const { result } = await call('query', { provider });
          setState(current => current && ({
            ...current,
            items: current.items.map(item => (item.provider === provider
              ? { ...item, kind: result.kind, preset: result.preset, result }
              : item)),
          }));
        } catch (error) {
          setStatus(error.message);
        } finally {
          setBusy(false);
        }
      }
      return h('div', {
        className: 'dshal dshal-dock', 'data-scheme': scheme, role: 'group',
        'aria-label': '模型 API 额度快捷查看', 'aria-busy': busy,
      },
        entries.map(entry => {
          if (entry.kind === 'hint') return h('span', { key: 'hint', className: 'dshal-dock-hint' }, '未开启余额查询');
          const { showName, values, placeholder } = chipView(entry.item, state.settings?.display?.fields);
          return h('button', {
            key: entry.item.provider, type: 'button', className: 'dshal-dock-chip',
            title: detail(entry.item.result),
            onClick: () => void refreshOne(entry.item.provider),
          },
            showName && h('span', { className: 'dshal-dock-name' }, entry.item.name),
            values.map((part, index) =>
              h('span', { key: `${entry.item.provider}-${index}`, className: 'dshal-dock-metric' }, part)),
            placeholder && h('span', { className: 'dshal-dock-hint' }, placeholder));
        }),
        status ? h('span', { role: 'status', className: 'dshal-dock-hint', 'data-tone': statusTone(status) }, status) : null);
    }

    function Config() {
      const [providers, setProviders] = useState([]);
      const [plans, setPlans] = useState([]);
      const [settings, setSettings] = useState({ enabled: true, timeoutSeconds: 10, intervalMinutes: 30, showUnconfigured: true });
      const [providerId, setProviderId] = useState('');
      const [notice, setNotice] = useState('');
      useEffect(() => {
        const controller = new AbortController();
        call('providers', {}, controller.signal).then(data => {
          setProviders(data.providers);
          setPlans(data.plans);
          setSettings(data.settings);
        }).catch(error => {
          if (!controller.signal.aborted) setNotice(error.message);
        });
        return () => controller.abort();
      }, []);
      const provider = providers.find(item => item.id === providerId);
      const opened = providers.filter(item => item.enabled).length;
      const scheme = useScheme();
      ensureStyles();
      return h('div', { className: 'dshal dshal-page', 'data-scheme': scheme },
        h('div', { className: 'dshal-head' },
          h('div', null,
            h('h2', { className: 'dshal-title' }, '模型 API 额度'),
            h('p', { className: 'dshal-sub' }, `${opened} / ${providers.length} 个服务商已开启额度查询，同一服务商的所有模型共用一份配置。`))),
        h(Settings, { onSettings: setSettings }),
        h(Section, { title: '模型服务商', sub: '点选一个服务商配置额度查询；未开启的不参与对话额度显示。' },
          h('div', { className: 'dshal-providers' }, providers.map(item => h('button', {
            key: item.id, type: 'button', className: 'dshal-provider', 'aria-selected': item.id === providerId,
            onClick: () => { setProviderId(item.id); setNotice(''); },
          },
            h('span', { className: 'dshal-provider-top' },
              h('span', { className: 'dshal-provider-name' }, item.name),
              h('span', { className: 'dshal-dot', 'data-on': item.enabled })),
            h('span', { className: 'dshal-provider-sum' }, item.enabled ? routeSummary(item) : '未开启额度查询')))),
          notice && h('p', { role: 'status', className: 'dshal-status', 'data-tone': 'err' }, notice)),
        provider && h(Route, { key: provider.id, provider, plans, settings }));
    }

    return {
      inject: ['slots'],
      __testing: { Route, ScriptFields, barText, chipView, visibleValues, bucketOf, fieldOrder, dockEntries, routeSummary, readCurrentSessionId },
      apply(ctx) {
        pluginContext = ctx;
        ensureStyles();
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: 'dsh-api-limit', order: 11, label: '模型 API 额度',
        }, Config));
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock', id: 'dsh-api-limit-quick', order: 20,
        }, Composer));
      },
    };
  },
});
