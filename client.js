window.__ModuleLoader__.load({
  id: 'dsh-api-limit',
  factory(require) {
    const { createElement: h, useEffect, useRef, useState, useSyncExternalStore } = require('react');
    const { createPortal } = require('react-dom');
    const presets = {
      deepseek: 'DeepSeek 账户余额', openrouterKey: 'OpenRouter 密钥额度', openrouterCredits: 'OpenRouter 账户余额',
      stepfun: '阶跃星辰 账户余额', siliconflowCn: '硅基流动 中国站余额', siliconflowGlobal: 'SiliconFlow 国际站余额',
      deepseekAccount: 'DeepSeek 登录账户余额（宿主）',
      moonshot: 'Moonshot / Kimi 开放平台余额', moonshotGlobal: 'Kimi 国际站开放平台余额',
      zhipuBalance: '智谱开放平台余额', zaiBalance: 'Z.ai 全球开放平台余额',
      general: '通用模板：/user/balance', newapi: 'New API：/api/user/self', sub2api: 'Sub2API：/v1/usage',
      custom: '自定义接口',
    };
    const groups = [
      { id: 'official', label: '官方', items: ['deepseek', 'deepseekAccount'] },
      { id: 'relay', label: '聚合平台', items: ['openrouterKey', 'openrouterCredits'] },
      { id: 'balance', label: '余额查询', items: ['stepfun', 'siliconflowCn', 'siliconflowGlobal', 'moonshot', 'moonshotGlobal', 'zhipuBalance', 'zaiBalance'] },
      { id: 'templates', label: '通用模板', items: ['general', 'newapi', 'sub2api'] },
      { id: 'custom', label: '自定义', items: ['custom'] },
    ];
    const labels = { balance: '余额', remaining: '剩余额度', limit: '额度上限', used: '已使用', effectiveRemaining: '实际可用额度', purchased: '累计充值', granted_balance: '赠送余额', topped_up_balance: '充值余额', planWindow: '额度窗口' };
    const fieldLabels = { name: '服务商 / 模型名称', balance: '余额与额度数值', h5: '5 小时窗口', weekly: '周窗口', monthly: '月窗口', other: '其他计划窗口' };
    const fieldOrder = ['name', 'balance', 'h5', 'weekly', 'monthly', 'other'];
    const fieldShort = { h5: '5h', weekly: '周', monthly: '月' };
    const dockPositions = { auto: '输入框附近（自动）', sidebar: '左侧边栏底部' };
    const cardStyles = { list: '明细列表', rings: '圆圈百分比' };
    const pageTabs = [
      { id: 'overview', label: '多服务商用量总览' },
      { id: 'usage', label: '用量与花费' },
      { id: 'global', label: '全局设置' },
      { id: 'providers', label: '模型服务商' },
    ];
    const usageRanges = [
      { id: '7d', label: '近 7 天' },
      { id: '30d', label: '近 30 天' },
      { id: 'month', label: '本月' },
      { id: 'all', label: '全部' },
    ];
    const usageBreakdowns = [
      { id: 'models', label: '按模型' },
      { id: 'providers', label: '按服务商' },
      { id: 'sessions', label: '按会话' },
    ];
    const packageVersion = '1.8.0'; // Keep in sync with package.json when releasing.
    const footerDictionaries = {
      'zh-CN': {
        support: '项目支持', star: '点个 Star ⭐', starAccessible: '点个 Star ⭐（在新标签页中打开）',
        feedback: '遇到问题？提 issue ↗', feedbackAccessible: '遇到问题？提 issue（在新标签页中打开）',
      },
      en: {
        support: 'Project support', star: 'Star on GitHub ⭐', starAccessible: 'Star on GitHub (opens in a new tab)',
        feedback: 'Report an issue ↗', feedbackAccessible: 'Report an issue (opens in a new tab)',
      },
    };
    const footerFallback = footerDictionaries['zh-CN'];
    const errors = { invalidEndpoint: '无法解析该接口地址，请检查是否写完整。', endpointNotHttps: '接口地址必须以 https:// 开头。', endpointHasParameters: '接口地址不能携带查询参数（?）、片段（#）或账号密码。', endpointNotPublicName: '接口地址必须使用公网域名，不能用 IP 地址或本机名。', missingEndpoint: '请填写接口基址，或确认该服务商已在 DSH 设置里配置了请求地址。', missingPaths: '请至少填写一个响应字段路径。', invalidPath: '字段路径须以 / 开头。', invalidUserId: 'New API 用户 ID 需为数字。', missingCredential: '凭据引用未配置或未找到。', openDesignCredentialMissing: '未找到 OpenDesign 控制面凭据。请先在本机运行 vela login，或在本页下方手动保存控制面密钥。', invalidCredentialRef: '请输入有效的凭据引用名。', mappingMismatch: '配置的字段不存在或其值不是有效数字。', privateEndpoint: '接口域名指向非公网地址。', timeout: '查询超时。', invalidResponse: '接口响应格式不符合预期。', invalidProvider: '未知的模型服务商。', upstreamStatus: '上游接口拒绝了查询。', notConfigured: '请先保存查询配置。', redirectBlocked: '接口返回了重定向，请填写最终地址。', busy: '该服务商正在查询，或并行查询已达上限。', disabled: '用量查询已关闭，请在设置中启用。', invalidCredential: '凭据内容包含不可发送的字符。', responseTooLarge: '接口响应过大。', networkError: '网络请求失败。', cancelled: '查询已取消。', disabledByToggle: '用量查询已关闭。', invalidRef: '凭据名需以字母或下划线开头，且只含字母、数字与下划线。', invalidSecret: '密钥不能为空，也不能包含空格或非 ASCII 字符。', credentialReadOnly: '该凭据不可写入，请换一个引用名。', invalidOrganization: '请填写智谱团队的组织 ID。', invalidProject: '请填写智谱团队的项目 ID。', invalidWorkspaceId: '工作区 ID 须以字母或数字开头，只含字母、数字、短横线与下划线（最长 128 个字符）。', controlKeyRequired: 'OpenDesign 额度查询需要单独配置控制面密钥及凭据引用，不能使用推理 API Key。', openDesignAccessDenied: 'OpenDesign 拒绝了查询，请检查控制面密钥是否有效、是否拥有该工作区权限，以及工作区 ID 是否正确。', workspaceUnavailable: '无法确定 OpenDesign 的默认工作区，请确认控制面密钥可访问有效工作区，或直接填写工作区 ID。', noActivePlan: 'OpenDesign 当前工作区没有生效的 Token Plan 订阅。', missingScript: '请填写查询脚本。', scriptTooLong: '脚本过长（上限 20000 字符）。', invalidScript: '脚本格式不正确：需要是用圆括号包住、包含 request 与 extractor 的对象。', missingBaseUrl: '请填写脚本使用的接口基址。', scriptFailed: '脚本执行失败。', invalidAlert: '预警值无效，请检查范围与单位。' };
    Object.assign(errors, {
      invalidBudget: '预算金额必须是大于 0 的数字，币种只能是 CNY 或 USD。',
      invalidQueryParam: '查询参数名须以字母或下划线开头，只含字母、数字、点、下划线或短横线。',
      invalidMonth: '月份格式无效，应为 YYYY-MM。',
      invalidDay: '日期格式无效，应为真实的 YYYY-MM-DD。',
      credentialEcho: '上游响应中出现了本次发送的凭据内容，已拦截且未写入缓存。',
      deepseekAccountUnsupported: '当前宿主未提供登录账户余额服务，请改用 API Key 余额查询。',
      deepseekAccountSignedOut: '尚未登录 DeepSeek 账户，或登录已退出。请先在宿主账号设置中登录。',
      deepseekAccountUnavailable: '宿主账户余额暂时不可用，请稍后手动重试。',
      deepseekAccountMetadata: '缺少查询账户余额所需的客户端环境信息。',
      arkCliNativeRequired: '请填写官方 arkcli 原生二进制文件的绝对路径（不要填写 .cmd、.bat、.ps1 或 .js 启动脚本）。',
      arkCliNotConfigured: '请填写有效的 Ark CLI profile 名称（1–64 位字母、数字、点、下划线或短横线）。',
      arkCliNotFound: '未找到指定的 arkcli 可执行文件，请检查路径。',
      arkCliNoSubscription: '该 Ark CLI profile 对应账号没有个人 Coding Plan 订阅。',
      arkCliQueryFailed: 'arkcli 查询失败、超时或返回了不可识别的结果，请先在终端确认该 profile 可正常查询。',
      hostCreditsUnsupported: '当前宿主未提供 CreditBalance 积分服务（未安装或未启用对应账号池插件）。',
      hostCreditsUnsupportedProvider: '宿主积分服务不支持该服务商的积分查询。',
      hostCreditsUnavailable: '宿主积分服务未返回可读的积分余额，不会按 0 处理。',
      hostCreditsNoAccount: '宿主积分服务返回的账号列表为空，请先完成对应账号池配置。',
      qianwenNetwork: '无法连接千问官方授权或额度服务，请检查网络。',
      qianwenUnauthorized: '千问授权已失效或未授权，请重新连接账户。',
      qianwenRateLimited: '千问接口请求过于频繁，请稍后重试。',
      qianwenUnavailable: '千问服务暂时不可用，请稍后重试。',
      qianwenInvalidResponse: '千问返回了无法识别的响应，未写入额度。',
      qianwenNoPending: '当前没有待确认的授权，请重新点击「连接千问账户」。',
      qianwenPlanMissing: '授权成功，但千问未返回个人套餐与用量数据。请在官方控制台核对账号与订阅状态。',
    });
    const empty = () => ({
      kind: 'api', preset: 'deepseek', auth: 'bearer', ref: '', url: '', userId: '', unit: '', paths: {},
      script: '', baseUrl: '', workspaceId: '', queryParam: '', arkExecutable: '', arkProfile: '',
    });
    const OPEN_DESIGN_DEFAULT_REF = 'OPENDESIGN_CONTROL_KEY';

    function selectPlanPreset(current, preset) {
      if (preset === 'qianwen' || preset === 'arkCli' || preset === 'hostCredits') {
        return { ...current, preset, ref: '' };
      }
      const openDesign = preset === 'openDesign';
      const wasOpenDesign = current.preset === 'openDesign';
      const ref = openDesign
        ? (wasOpenDesign ? (current.ref ?? '') : '')
        : (wasOpenDesign && (current.ref === OPEN_DESIGN_DEFAULT_REF || !current.ref) ? '' : current.ref);
      return { ...current, preset, ref, workspaceId: openDesign && wasOpenDesign ? (current.workspaceId ?? '') : '' };
    }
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
    const DOCK_HOST_STYLE = 'style[data-plugin="ds-bot"][data-dsh-bot="dsh-conversation"]';

    const STYLE_ID = 'dsh-api-limit-style';
    const STYLE_VERSION = 'dsh-api-limit@1.0.9';
    const styles = `
.dshal{--dshal-r:14px;--dshal-text:var(--dsw-alias-label-primary,currentColor);--dshal-muted:var(--dsw-alias-label-secondary,color-mix(in srgb,currentColor 62%,transparent));--dshal-accent:var(--dsw-alias-brand-primary,#4f7cff);--dshal-action:#2563eb;--dshal-action-hover:#1d4ed8;--dshal-action-active:#1e40af;--dshal-on-action:#ffffff;--dshal-switch-off:#8e8e93;--dshal-focus:#2563eb;--dshal-ok:var(--dsw-alias-state-success-primary,#2f9e68);--dshal-warn:var(--dsw-alias-state-warn-primary,#b8860b);--dshal-err:var(--dsw-alias-state-error-primary,#cf4b4b);--dshal-idle:var(--dsw-alias-state-idle-primary,color-mix(in srgb,currentColor 45%,transparent));--dshal-s1:var(--dsw-alias-bg-layer-1,color-mix(in srgb,currentColor 4%,transparent));--dshal-s2:var(--dsw-alias-bg-layer-2,color-mix(in srgb,currentColor 7%,transparent));--dshal-w:400;--dshal-wb:600;color:var(--dshal-text);font-weight:var(--dshal-w);font-variant-numeric:tabular-nums;text-wrap:pretty}
.dshal[data-scheme=dark]{--dshal-focus:#60a5fa;--dshal-w:360;--dshal-wb:560}
.dshal *{box-sizing:border-box}
.dshal-page{display:grid;gap:14px;max-width:880px;padding:2px 0 28px}
.dshal-page>.dshal-head .dshal-title{font-size:1.16rem;letter-spacing:-.012em}
.bt-settings .dshal-page-title{display:none}
.dshal-card{display:grid;gap:14px;padding:16px 18px;border-radius:var(--dshal-r);background:var(--dshal-s1);box-shadow:0 1px 0 color-mix(in srgb,#000 4%,transparent),0 18px 40px -32px color-mix(in srgb,#000 45%,transparent)}
.dshal-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap}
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
.dshal-input:focus{outline:none;background:var(--dshal-s1);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dshal-focus) 85%,transparent),inset 0 2px 8px color-mix(in srgb,var(--dshal-focus) 16%,transparent),0 0 0 3px color-mix(in srgb,var(--dshal-focus) 24%,transparent)}
.dshal-input::placeholder{color:color-mix(in srgb,var(--dshal-muted) 70%,transparent)}
.dshal-switchrow{display:flex;align-items:center;justify-content:space-between;gap:14px}
.dshal-switchrow p{margin:3px 0 0;color:var(--dshal-muted);font-size:.8rem;line-height:1.5}
.dshal-switch{position:relative;flex:0 0 auto;width:40px;height:23px;padding:0;border:0;border-radius:999px;background:var(--dshal-switch-off);cursor:pointer;transition:background .2s ease}
.dshal-switch:not([aria-checked=true]):hover{background:color-mix(in srgb,var(--dshal-switch-off) 88%,#000)}
.dshal-switch:not([aria-checked=true]):active{background:color-mix(in srgb,var(--dshal-switch-off) 78%,#000)}
.dshal-switch[aria-checked=true]{background:var(--dshal-action)}
.dshal-switch[aria-checked=true]:hover{background:var(--dshal-action-hover)}
.dshal-switch[aria-checked=true]:active{background:var(--dshal-action-active)}
.dshal-switch:disabled{cursor:not-allowed}
.dshal-switch::after{content:"";position:absolute;top:3px;left:3px;width:17px;height:17px;border-radius:50%;background:var(--dshal-on-action);box-shadow:0 1px 2px rgba(0,0,0,.28);transition:transform .22s cubic-bezier(.2,.8,.2,1)}
.dshal-switch[aria-checked=true]::after{transform:translateX(17px)}
.dshal-tabs{display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:var(--dshal-s2);max-width:100%;width:fit-content;justify-self:start;flex-wrap:wrap}
.dshal-nowrap-tabs{flex-wrap:nowrap;flex:0 0 auto}
.dshal-nowrap-tabs .dshal-tab{white-space:nowrap}
.dshal-tab{padding:5px 12px;border:0;border-radius:999px;background:transparent;color:var(--dshal-muted);font:inherit;font-size:.84rem;cursor:pointer;transition:color .16s ease,background .18s ease}
.dshal-tab:hover{color:var(--dshal-text)}
.dshal-tab[aria-selected=true],.dshal-tab[aria-pressed=true]{background:color-mix(in srgb,var(--dshal-action) 22%,var(--dshal-s1));color:var(--dshal-text);box-shadow:0 1px 2px rgba(0,0,0,.14)}
 .dshal-page-tabs{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));width:100%;justify-self:stretch;gap:3px;padding:4px;border-radius:12px}
.dshal-page-tabs .dshal-tab{min-width:0;min-height:40px;padding:7px 9px;border-radius:9px;line-height:1.35;white-space:normal}
.dshal-page-tabpanel{display:grid;gap:14px;min-width:0}
.dshal-page-tabpanel[hidden]{display:none!important}
.dshal-btn{display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border:0;border-radius:9px;background:var(--dshal-s2);color:var(--dshal-text);font:inherit;font-size:.85rem;font-weight:var(--dshal-wb);cursor:pointer;transition:background .16s ease,transform .12s ease,box-shadow .16s ease}
.dshal-btn:not(:disabled):hover{background:color-mix(in srgb,var(--dshal-text) 9%,var(--dshal-s2))}
.dshal-btn:not(:disabled):active{transform:translateY(1px) scale(.995)}
.dshal-btn:disabled{opacity:.45;cursor:not-allowed;transform:none}
.dshal-btn-primary{background:var(--dshal-action);color:var(--dshal-on-action)}
.dshal-btn-primary:not(:disabled):hover{background:var(--dshal-action-hover)}
.dshal-btn-primary:not(:disabled):active{background:var(--dshal-action-active)}
.dshal-btn-ghost{background:transparent;color:var(--dshal-muted)}
.dshal-btn-ghost:not(:disabled):hover{background:color-mix(in srgb,var(--dshal-text) 7%,transparent);color:var(--dshal-text)}
.dshal-btn-danger,.dshal-btn-text.dshal-btn-danger{background:transparent;color:var(--dshal-err)}
.dshal-btn-danger:not(:disabled):hover,.dshal-btn-text.dshal-btn-danger:not(:disabled):hover{background:color-mix(in srgb,var(--dshal-err) 10%,transparent);color:var(--dshal-err)}
.dshal :is(a,button,input,select,textarea):focus-visible{outline:2px solid var(--dshal-focus);outline-offset:2px}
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
.dshal-dirty-banner{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:color-mix(in srgb,var(--dshal-warn) 13%,var(--dshal-s1));color:var(--dshal-warn);font-size:.82rem;line-height:1.5;text-wrap:pretty}
.dshal-dirty-banner strong{font-weight:var(--dshal-wb);white-space:nowrap}
.dshal-dirty-save{box-shadow:0 0 0 3px color-mix(in srgb,var(--dshal-action) 32%,transparent)}
.dshal-dirty-save:not(:disabled):hover{box-shadow:0 0 0 4px color-mix(in srgb,var(--dshal-action) 42%,transparent)}
.dshal-metrics{display:grid;gap:1px;margin:0;border-radius:11px;overflow:hidden;background:color-mix(in srgb,var(--dshal-text) 7%,transparent)}
.dshal-metric{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:8px 12px;background:var(--dshal-s1)}
.dshal-metric dt{color:var(--dshal-muted);font-size:.82rem}
.dshal-metric dd{margin:0;font-weight:var(--dshal-wb);font-size:.95rem}
.dshal-meta{display:flex;gap:14px;flex-wrap:wrap;color:var(--dshal-muted);font-size:.76rem}
.dshal-footer{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 10px;border-radius:9px;background:color-mix(in srgb,var(--dshal-text) 3%,transparent);color:var(--dshal-muted);font-size:.76rem;line-height:1.4}
.dshal-footer-links{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.dshal-footer a{color:inherit;text-decoration:none}
.dshal-footer a:hover{color:var(--dshal-text);text-decoration:underline;text-underline-offset:2px}
.dshal-footer-version{margin-left:auto;color:var(--dshal-muted);white-space:nowrap}
.dshal-dock{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;max-width:100%;font-size:.74em;line-height:1.5;color:var(--dshal-muted)}
.dshal-sidebar-dock{display:grid;justify-items:stretch;gap:6px;width:100%;padding:2px 0;font-size:.84em;line-height:1.5}
.dshal-slot{display:flex;justify-content:center;box-sizing:border-box;width:100%;max-width:calc(var(--dsh-composer-card-max-width,912px) + var(--dsh-composer-side-clearance,16px) + var(--dsh-composer-side-clearance,16px));margin:0 auto;padding:0 var(--dsh-composer-side-clearance,16px)}
.dshal-slot>.dshal-dock{justify-content:center;min-width:0;max-width:100%}
html:has(style[data-plugin="ds-bot"][data-dsh-bot="dsh-conversation"]) .dshal-dock[data-dshal-surface=composer],html:not(:has(style[data-plugin="ds-bot"][data-dsh-bot="dsh-conversation"])) .dshal-slot[data-dshal-slot=input]{display:none!important}
.dshal-dock-chip{position:relative;display:inline-flex;align-items:center;gap:7px;min-width:0;max-width:100%;padding:2px 9px 2px 8px;border:0;border-radius:999px;background:color-mix(in srgb,var(--dshal-text) 5%,transparent);color:var(--dshal-text);font:inherit;cursor:pointer;transition:background .16s ease,transform .12s ease}
.dshal-dock-chip::before{content:"";position:absolute;inset:-5px -3px}
.dshal-dock-chip:not([aria-disabled=true]):hover{background:color-mix(in srgb,var(--dshal-text) 10%,transparent)}
.dshal-dock-chip:not([aria-disabled=true]):active{transform:scale(.985)}
.dshal-dock-chip[aria-busy=true],.dshal-dock-chip[aria-disabled=true]{cursor:progress}
.dshal-dock-name{min-width:0;font-weight:var(--dshal-wb);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dshal-dock-metric{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--dshal-muted)}
.dshal-dock-metric+.dshal-dock-metric::before{content:"·";margin-right:7px;color:color-mix(in srgb,var(--dshal-muted) 70%,transparent)}
.dshal-dock-metric b{font-weight:var(--dshal-wb);color:var(--dshal-text)}
.dshal-dock-hint{color:var(--dshal-muted);font-style:italic}
.dshal-dock-chip .dshal-dock-hint{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dshal-dock-alert{color:var(--dshal-warn);font-weight:var(--dshal-wb);white-space:nowrap}
.dshal-dock-busy{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;border-radius:inherit;background:color-mix(in srgb,var(--dshal-s1) 82%,transparent);pointer-events:none}
.dshal-dock-spinner{width:12px;height:12px;border:2px solid color-mix(in srgb,var(--dshal-action) 30%,transparent);border-top-color:var(--dshal-action);border-radius:50%;animation:dshal-spin .7s linear infinite}
.dshal-dock-card-wrap{position:relative;min-width:0}
.dshal-sidebar-dock .dshal-dock-card{position:relative;display:grid;gap:9px;width:100%;min-width:0;padding:11px 12px;border:1px solid color-mix(in srgb,var(--dshal-text) 10%,transparent);border-radius:12px;background:var(--dshal-s1);color:var(--dshal-text);font:inherit;text-align:left;cursor:pointer;transition:background .16s ease,border-color .16s ease,transform .12s ease}
.dshal-sidebar-dock .dshal-dock-card:not([aria-disabled=true]):hover{background:var(--dshal-s2);border-color:color-mix(in srgb,var(--dshal-text) 18%,transparent)}
.dshal-sidebar-dock .dshal-dock-card:not([aria-disabled=true]):active{transform:scale(.99)}
.dshal-sidebar-dock .dshal-dock-card[aria-busy=true],.dshal-sidebar-dock .dshal-dock-card[aria-disabled=true]{cursor:progress}
.dshal-dock-card-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;padding-right:28px}
.dshal-dock-card-head .dshal-dock-name{flex:1 1 auto;font-size:.98em;white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere}
.dshal-dock-card-toggle{position:absolute;z-index:1;top:5px;right:5px;display:inline-grid;place-items:center;width:24px;height:24px;padding:0;border:0;border-radius:7px;background:transparent;color:var(--dshal-muted);cursor:pointer;transition:background .16s ease,color .16s ease,transform .12s ease}
.dshal-dock-card-toggle::before{content:"";display:block;width:6px;height:6px;border-right:1.6px solid currentColor;border-bottom:1.6px solid currentColor;transform:translateY(-2px) rotate(45deg);transition:transform .16s ease}
.dshal-dock-card-toggle:hover{background:color-mix(in srgb,var(--dshal-text) 8%,transparent);color:var(--dshal-text)}
.dshal-dock-card-toggle:active{transform:scale(.94)}
.dshal-dock-card-wrap[data-collapsed=true] .dshal-dock-card-toggle::before{transform:translateX(-1px) rotate(-45deg)}
.dshal-dock-card-metrics{display:grid;gap:5px;min-width:0}
.dshal-dock-card-metric{display:flex;align-items:baseline;justify-content:space-between;gap:4px 10px;flex-wrap:wrap;min-width:0}
.dshal-dock-card-label{flex:0 1 auto;min-width:0;color:var(--dshal-muted);font-size:.86em;overflow-wrap:anywhere}
.dshal-dock-card-value{margin-left:auto;flex:0 1 auto;min-width:0;max-width:100%;color:var(--dshal-text);font-weight:var(--dshal-wb);text-align:right;overflow-wrap:anywhere}
.dshal-dock-card-empty{display:block;padding:10px 12px;border:1px dashed color-mix(in srgb,var(--dshal-text) 14%,transparent);border-radius:12px;font-style:normal}
.dshal-dock-card-rings{display:flex;flex-wrap:wrap;justify-content:space-around;gap:8px 2px;min-width:0}
.dshal-dock-ring{display:grid;justify-items:center;align-content:start;gap:4px;flex:1 1 58px;min-width:0;max-width:74px;text-align:center}
.dshal-dock-ring-visual{position:relative;display:inline-grid;place-items:center;width:56px;max-width:100%;aspect-ratio:1}
.dshal-dock-ring-visual svg{position:absolute;inset:0;display:block;width:100%;height:100%}
.dshal-dock-ring-track{stroke:color-mix(in srgb,var(--dshal-text) 10%,transparent)}
.dshal-dock-ring-value{stroke:var(--dshal-accent);stroke-linecap:round;transition:stroke-dasharray .24s ease}
.dshal-dock-ring-number{position:absolute;inset:0;display:grid;place-items:center;font-size:.9em;font-weight:var(--dshal-wb);letter-spacing:-.03em;line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums}
.dshal-dock-ring-label{max-width:100%;color:var(--dshal-muted);font-size:.79em;line-height:1.35;overflow-wrap:anywhere}
.dshal-dock-card-metrics-supplement{padding:7px 8px;border-radius:9px;background:color-mix(in srgb,var(--dshal-text) 3%,transparent)}
@keyframes dshal-spin{to{transform:rotate(360deg)}}
.dshal-fieldset{display:grid;gap:14px;border:0;padding:0;margin:0;min-width:0}
.dshal-fieldset:disabled{opacity:.66}
.dshal-check{display:inline-flex;align-items:center;gap:7px;font-size:.84rem;color:var(--dshal-text);cursor:pointer;white-space:nowrap}
.dshal-check input{width:15px;height:15px;margin:0;accent-color:var(--dshal-action)}
.dshal-cred{display:grid;gap:9px;padding:12px;border-radius:11px;background:color-mix(in srgb,var(--dshal-text) 3.5%,transparent)}
.dshal-credhead{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.dshal-credrow{display:flex;align-items:flex-end;gap:8px;flex-wrap:wrap}
.dshal-credrow .dshal-field{flex:1 1 220px}
.dshal-credbtns{display:flex;gap:6px;flex-wrap:wrap;padding-bottom:1px}
.dshal-hint{position:relative;margin:0;padding-left:11px;font-size:.78rem;line-height:1.55;color:var(--dshal-muted)}
.dshal-hint::before{content:"";position:absolute;left:0;top:.62em;width:3px;height:3px;border-radius:50%;background:color-mix(in srgb,var(--dshal-muted) 80%,transparent)}
.dshal-result{display:grid;gap:9px;padding:12px;border-radius:11px;background:color-mix(in srgb,var(--dshal-text) 3.5%,transparent)}
.dshal-history{display:grid;gap:8px}
.dshal-history-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(90px,160px);align-items:center;gap:4px 12px;padding:8px 0;background:transparent}
.dshal-history-label{min-width:0;font-size:.82rem;font-weight:var(--dshal-wb);overflow-wrap:anywhere}
.dshal-spark{display:block;width:100%;height:28px;color:var(--dshal-action);overflow:visible}
.dshal-history-meta{grid-column:1/-1;color:var(--dshal-muted);font-size:.76rem;line-height:1.5}
.dshal-overview{display:grid;gap:8px;width:100%}
.dshal-overview-row{display:grid;gap:8px;padding:12px 14px;border-radius:11px;background:var(--dshal-s1)}
.dshal-overview-title{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap}
.dshal-overview-metrics{display:grid;gap:4px;min-width:0}
.dshal-alert{color:var(--dshal-warn);font-size:.78rem;line-height:1.5}
.dshal-alert-strong{color:var(--dshal-err);font-weight:var(--dshal-wb)}
.dshal-forecast-note{color:var(--dshal-muted);font-size:.75rem;line-height:1.5}
.dshal-btn-text{background:transparent;color:var(--dshal-muted);font-weight:var(--dshal-w)}
.dshal-btn-text:hover{background:color-mix(in srgb,var(--dshal-text) 7%,transparent);color:var(--dshal-text)}
.dshal-searchbar{display:grid;gap:10px;align-items:end;grid-template-columns:minmax(0,1fr);justify-items:stretch}
@media (min-width:720px){.dshal-searchbar{grid-template-columns:minmax(0,1fr) auto}}
.dshal-searchbar .dshal-field{max-width:420px}
.dshal-provider-models{display:flex;flex-wrap:wrap;gap:4px;margin-top:2px;min-width:0}
.dshal-chip{display:inline-flex;align-items:center;max-width:100%;padding:1px 7px;border-radius:999px;background:color-mix(in srgb,var(--dshal-text) 6%,transparent);color:var(--dshal-muted);font-size:.72rem;line-height:1.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dshal-provider-sum+.dshal-provider-sum{color:color-mix(in srgb,var(--dshal-muted) 78%,transparent)}
.dshal-usage-panel{display:grid;gap:14px;min-width:0}
.dshal-usage-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.dshal-usage-meta{color:var(--dshal-muted);font-size:.78rem;line-height:1.5}
.dshal-usage-range-note{display:flex;gap:4px 14px;flex-wrap:wrap;margin:0;color:var(--dshal-muted);font-size:.78rem;line-height:1.5}
.dshal-usage-range-note b{font-weight:var(--dshal-wb);color:var(--dshal-text)}
.dshal-usage-kpis{display:grid;gap:10px;grid-template-columns:repeat(4,minmax(0,1fr))}
.dshal-token-parts{display:flex;flex-wrap:wrap;gap:2px 10px}
.dshal-token-parts>span{white-space:nowrap}
.dshal-usage-kpi{display:grid;gap:6px;align-content:start;min-width:0;padding:12px 13px;border-radius:12px;background:var(--dshal-s2)}
.dshal-usage-kpi[data-primary=true]{background:color-mix(in srgb,var(--dshal-action) 10%,var(--dshal-s2));box-shadow:none}
.dshal-usage-kpi-label{color:var(--dshal-muted);font-size:.76rem;line-height:1.3}
.dshal-usage-kpi-value{font-size:1.42rem;font-weight:var(--dshal-wb);letter-spacing:-.02em;line-height:1.2;overflow-wrap:anywhere}
.dshal-usage-kpi-sub{color:var(--dshal-muted);font-size:.71rem;line-height:1.55;overflow-wrap:anywhere}
.dshal-usage-note{margin:0;padding:8px 10px;border-radius:9px;background:color-mix(in srgb,var(--dshal-warn) 10%,transparent);color:var(--dshal-warn);font-size:.78rem;line-height:1.55}
.dshal-usage-refresh{white-space:nowrap}
.dshal-usage-heat-layout{display:flex;align-items:center;gap:22px;flex-wrap:wrap}
.dshal-usage-heat-wrap{flex:1 1 300px;max-width:460px;min-width:0}
.dshal-heat-months{display:grid;gap:4px;padding-left:18px;margin-bottom:5px;color:var(--dshal-muted);font-size:.68rem;line-height:1}
.dshal-heat-months span{white-space:nowrap}
.dshal-heat-body{display:flex;gap:4px}
.dshal-heat-weekdays{display:grid;grid-template-rows:repeat(7,1fr);gap:4px;width:14px;color:var(--dshal-muted);font-size:.64rem;line-height:1;text-align:right}
.dshal-heat-weekdays span{display:flex;align-items:center;justify-content:flex-end}
.dshal-heat-grid{display:grid;grid-template-rows:repeat(7,minmax(0,1fr));grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px;flex:1;min-width:0}
.dshal-heat-cell{aspect-ratio:1;padding:0;border:0;border-radius:3px;background:color-mix(in srgb,var(--dshal-text) 5%,transparent);font:inherit;cursor:pointer;transition:transform .12s ease}
.dshal-heat-cell:hover:not(:disabled){transform:scale(1.12)}
.dshal-heat-cell:disabled{cursor:default}
.dshal-heat-cell[data-level="1"]{background:color-mix(in srgb,var(--dshal-accent) 24%,transparent)}
.dshal-heat-cell[data-level="2"]{background:color-mix(in srgb,var(--dshal-accent) 44%,transparent)}
.dshal-heat-cell[data-level="3"]{background:color-mix(in srgb,var(--dshal-accent) 68%,transparent)}
.dshal-heat-cell[data-level="4"]{background:var(--dshal-accent)}
.dshal-heat-cell[data-future=true]{opacity:.28}
.dshal-usage-legend{display:flex;align-items:center;gap:4px;color:var(--dshal-muted);font-size:.72rem;white-space:nowrap}
.dshal-heat-key{display:inline-block;width:9px;height:9px;border-radius:2px;background:color-mix(in srgb,var(--dshal-text) 5%,transparent)}
.dshal-heat-key[data-level="1"]{background:color-mix(in srgb,var(--dshal-accent) 24%,transparent)}
.dshal-heat-key[data-level="2"]{background:color-mix(in srgb,var(--dshal-accent) 44%,transparent)}
.dshal-heat-key[data-level="3"]{background:color-mix(in srgb,var(--dshal-accent) 68%,transparent)}
.dshal-heat-key[data-level="4"]{background:var(--dshal-accent)}
.dshal-usage-heat-side{flex:1 1 200px;display:grid;gap:7px;min-width:0}
.dshal-usage-heat-stat{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:9px;background:var(--dshal-s2);font-size:.8rem}
.dshal-usage-heat-stat span{color:var(--dshal-muted);min-width:0}
.dshal-usage-heat-stat b{font-weight:var(--dshal-wb);text-align:right;overflow-wrap:anywhere}
.dshal-usage-chart{display:flex;gap:3px;align-items:stretch;min-height:150px;overflow-x:auto;padding:2px 1px 0}
.dshal-usage-col{display:flex;flex-direction:column;flex:1 0 12px;min-width:12px;gap:5px;padding:0;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer}
.dshal-usage-plot{display:flex;align-items:flex-end;height:112px;border-bottom:1px solid color-mix(in srgb,var(--dshal-text) 12%,transparent);padding:0 1px}
.dshal-usage-bar{width:100%;border-radius:4px 4px 2px 2px;background:linear-gradient(180deg,color-mix(in srgb,var(--dshal-accent) 70%,#fff),var(--dshal-accent));transition:opacity .15s ease}
.dshal-usage-col:hover .dshal-usage-bar{opacity:.75}
.dshal-usage-axis{font-size:.66rem;line-height:1.1;color:var(--dshal-muted);white-space:nowrap;text-align:center;height:1.15em}
.dshal-usage-empty{display:grid;gap:6px;place-items:start;padding:18px;border-radius:11px;border:1px dashed color-mix(in srgb,var(--dshal-text) 18%,transparent);color:var(--dshal-muted);font-size:.84rem;line-height:1.6}
.dshal-usage-empty strong{color:var(--dshal-text)}
.dshal-usage-breakdown-legend{display:flex;align-items:center;gap:14px;flex-wrap:wrap;color:var(--dshal-muted);font-size:.74rem}
.dshal-usage-breakdown-legend span{display:inline-flex;align-items:center;gap:5px}
.dshal-dot-key{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--dshal-accent)}
.dshal-dot-key[data-kind=tokens]{background:var(--dshal-ok)}
.dshal-usage-list{display:grid;gap:2px}
.dshal-usage-row{display:grid;gap:6px;padding:10px 0;border-bottom:1px solid color-mix(in srgb,var(--dshal-text) 7%,transparent)}
.dshal-usage-row:last-child{border-bottom:0;padding-bottom:0}
.dshal-usage-row-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.dshal-usage-row-name{min-width:0;font-weight:var(--dshal-wb);font-size:.86rem;overflow-wrap:anywhere}
.dshal-usage-row-sub{color:var(--dshal-muted);font-size:.74rem;font-weight:var(--dshal-w);overflow-wrap:anywhere}
.dshal-usage-row-cost{flex:0 0 auto;font-weight:var(--dshal-wb);font-size:.86rem;white-space:nowrap}
.dshal-usage-row-cost[data-unpriced=true]{color:var(--dshal-muted);font-weight:var(--dshal-w)}
.dshal-usage-row-facts{display:flex;gap:4px 12px;flex-wrap:wrap;color:var(--dshal-muted);font-size:.76rem}
.dshal-usage-row-facts b{font-weight:var(--dshal-wb);color:var(--dshal-text)}
.dshal-usage-bars2{display:grid;gap:3px}
.dshal-usage-bar2{display:block;height:4px;border-radius:999px;background:color-mix(in srgb,var(--dshal-text) 7%,transparent);overflow:hidden}
.dshal-usage-bar2>span{display:block;height:100%;border-radius:inherit;background:var(--dshal-accent);opacity:.85}
.dshal-usage-bar2[data-kind=tokens]>span{background:var(--dshal-ok)}
.dshal-usage-expand{justify-self:start;margin-top:2px}
.dshal-usage-notes{display:grid;gap:8px}
.dshal-usage-notes p{margin:0;color:var(--dshal-muted);font-size:.78rem;line-height:1.65}
.dshal-usage-prices summary{cursor:pointer;color:var(--dshal-text);font-size:.8rem;font-weight:var(--dshal-wb);padding:4px 0}
.dshal-price-table{width:100%;border-collapse:collapse;font-size:.74rem;margin-top:6px;color:var(--dshal-text)}
.dshal-price-table th,.dshal-price-table td{padding:6px 8px;text-align:left;border-bottom:1px solid color-mix(in srgb,var(--dshal-text) 8%,transparent);vertical-align:top;line-height:1.5}
.dshal-price-table th{color:var(--dshal-muted);font-weight:var(--dshal-w)}
.dshal-price-table code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.95em}
.dshal-usage-mark{flex:0 0 auto;display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--dshal-ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--dshal-ok) 16%,transparent)}
.dshal-dock-chip.dshal-usage-chip{background:color-mix(in srgb,var(--dshal-ok) 9%,transparent)}
.dshal-dock-chip.dshal-usage-chip:hover{background:color-mix(in srgb,var(--dshal-ok) 16%,transparent)}
.dshal-usage-chip-tag{padding:1px 6px;border-radius:999px;background:color-mix(in srgb,var(--dshal-ok) 15%,transparent);color:var(--dshal-ok);font-size:.72em;line-height:1.5;white-space:nowrap}
.dshal-sidebar-dock .dshal-usage-card{background:color-mix(in srgb,var(--dshal-ok) 6%,var(--dshal-s1))}
.dshal-sidebar-dock .dshal-usage-card:hover{background:color-mix(in srgb,var(--dshal-ok) 11%,var(--dshal-s2));border-color:color-mix(in srgb,var(--dshal-ok) 34%,transparent)}
.dshal-usage-card-head{display:flex;align-items:center;gap:7px;min-width:0}
.dshal-usage-card-head .dshal-dock-name{flex:1 1 auto;font-size:.98em;white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere}
.dshal-usage-card .dshal-dock-card-value{max-width:68%}
@media (prefers-reduced-motion:reduce){.dshal,.dshal *{transition-duration:.01ms!important;animation-duration:.01ms!important}.dshal-dock-spinner{animation:none!important}}
.dshal-toolbar-side{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.dshal-unit-picker{display:inline-flex;align-items:center;gap:6px;color:var(--dshal-muted);font-size:.76rem}
.dshal-unit-picker .dshal-input{width:auto;padding:4px 8px;font-size:.78rem}
.dshal-tariff-badge{display:inline-flex;align-items:center;padding:2px 9px;border-radius:999px;background:var(--dshal-s2);color:var(--dshal-text);font-size:.74rem;white-space:nowrap}
.dshal-budget{display:grid;gap:8px;padding:11px 12px;border-radius:11px;background:color-mix(in srgb,var(--dshal-text) 3.5%,var(--dshal-s1))}
.dshal-budget-row{display:grid;gap:5px;font-size:.8rem}
.dshal-budget-line{display:flex;align-items:baseline;justify-content:space-between;gap:8px 14px;flex-wrap:wrap}
.dshal-budget-level[data-level=warning]{color:var(--dshal-warn)}
.dshal-budget-level[data-level=critical]{color:var(--dshal-err)}
.dshal-budget-bar{height:5px;border-radius:999px;background:color-mix(in srgb,var(--dshal-text) 8%,transparent);overflow:hidden}
.dshal-budget-bar>span{display:block;height:100%;border-radius:inherit;background:var(--dshal-accent)}
.dshal-budget-bar>span[data-level=warning]{background:var(--dshal-warn)}
.dshal-budget-bar>span[data-level=critical]{background:var(--dshal-err)}
.dshal-month-wrap{display:grid;gap:12px;max-width:640px}
.dshal-month-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.dshal-month-title{font-size:.95rem;font-weight:var(--dshal-wb);font-variant-numeric:tabular-nums}
.dshal-month-weekdays,.dshal-month-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.dshal-month-weekdays{color:var(--dshal-muted);font-size:.74rem;text-align:center}
.dshal-month-cell{min-height:66px;display:grid;gap:4px;align-content:space-between;padding:7px 8px;border:0;border-radius:10px;background:color-mix(in srgb,var(--dshal-text) 5%,transparent);color:var(--dshal-text);font:inherit;text-align:left;cursor:pointer;transition:transform .14s ease,box-shadow .14s ease}
.dshal-month-cell:hover:not(:disabled){transform:translateY(-1px)}
.dshal-month-cell[data-level="1"]{background:color-mix(in srgb,var(--dshal-action) 18%,var(--dshal-s1))}
.dshal-month-cell[data-level="2"]{background:color-mix(in srgb,var(--dshal-action) 32%,var(--dshal-s1))}
.dshal-month-cell[data-level="3"]{background:color-mix(in srgb,var(--dshal-action) 46%,var(--dshal-s1))}
.dshal-month-cell[data-level="4"]{background:var(--dshal-action)}
.dshal-month-cell[data-level="4"] .dshal-month-day,.dshal-month-cell[data-level="4"] .dshal-month-val{color:#ffffff;opacity:1}
.dshal-month-cell[data-level="4"] .dshal-month-day{text-decoration-color:#ffffff}
.dshal-month-cell[aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--dshal-focus)}
.dshal-month-cell:disabled{cursor:default}
.dshal-month-pad{min-height:66px;border-radius:10px}
.dshal-month-day{font-size:.8rem;font-weight:var(--dshal-wb)}
.dshal-month-cell[data-today=true] .dshal-month-day{text-decoration:underline;text-underline-offset:3px}
.dshal-month-val{font-size:.7rem;color:var(--dshal-text);opacity:.82}
.dshal-day-detail{display:grid;gap:12px;padding:14px;border-radius:12px;background:var(--dshal-s2)}
.dshal-entry-list{display:grid;gap:9px;padding:11px 12px;border-radius:11px;background:color-mix(in srgb,var(--dshal-text) 3%,var(--dshal-s1))}
.dshal-entry-row{display:flex;align-items:center;gap:9px;font-size:.84rem;color:var(--dshal-text);cursor:pointer}
.dshal-entry-row input{accent-color:var(--dshal-action);width:16px;height:16px;flex:0 0 auto}
.dshal-export-actions{display:flex;gap:8px;flex-wrap:wrap}
.dshal-token-count{cursor:default;border-radius:4px}
.dshal-sidebar-stack{display:grid;gap:6px;width:100%}
.dshal-launcher{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;padding:8px 11px;border:0;border-radius:10px;background:var(--dshal-s1);color:var(--dshal-text);font:inherit;font-size:.8rem;cursor:pointer;text-align:left}
.dshal-launcher:hover{background:var(--dshal-s2)}
.dshal-float-btn{position:fixed;right:16px;bottom:16px;z-index:900;width:auto;box-shadow:0 8px 24px -12px color-mix(in srgb,#000 45%,transparent)}
.dshal-popover{position:fixed;z-index:901;left:16px;bottom:16px;width:min(680px,calc(100vw - 32px));max-height:82vh;overflow:auto;padding:14px;border-radius:16px;background:var(--dshal-s1);color:var(--dshal-text);box-shadow:0 18px 48px -18px color-mix(in srgb,#000 50%,transparent)}
.dshal-popover:focus-visible{outline:2px solid var(--dshal-focus);outline-offset:2px}
.dshal-popover.dshal-floating-panel{left:auto;right:16px;bottom:62px;width:min(680px,calc(100vw - 32px))}
.dshal-popover-head{display:flex;align-items:center;justify-content:space-between;gap:10px;position:sticky;top:-14px;background:var(--dshal-s1);padding:4px 0 10px;z-index:1}
.dshal-center{display:grid;gap:14px;min-width:0}
.dshal-account-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.dshal-account-select{max-width:280px}
.dshal-main-host{height:100%;min-height:0;overflow:auto;padding:20px 24px}
.dshal-main-host .dshal-center{max-width:960px;margin:0 auto}
@media (max-width:640px){.dshal-popover,.dshal-popover.dshal-floating-panel{left:12px!important;right:12px;bottom:12px;width:auto}.dshal-month-cell{min-height:52px;padding:5px}.dshal-month-val{display:none}.dshal-month-pad{min-height:52px}.dshal-main-host{padding:14px 12px}.dshal-usage-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (prefers-reduced-motion:reduce){.dshal-month-cell:hover:not(:disabled){transform:none}}
`;

    function ensureStyles() {
      if (typeof document === 'undefined' || !document.head) return;
      const current = document.getElementById(STYLE_ID);
      if (current && current.dataset.version === STYLE_VERSION && current.textContent === styles) return;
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

    const COLLAPSED_CARDS_KEY = 'dsh-api-limit:collapsed-cards';

    function parseCollapsedCards(raw) {
      try {
        const value = JSON.parse(raw || '{}');
        if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
        const collapsed = {};
        for (const provider of Object.keys(value)) {
          if (value[provider] === true) collapsed[provider] = true;
        }
        return collapsed;
      } catch {
        return {};
      }
    }

    function readCollapsedCards(scope = typeof window === 'undefined' ? null : window) {
      try {
        return parseCollapsedCards(scope?.localStorage?.getItem(COLLAPSED_CARDS_KEY));
      } catch {
        return {};
      }
    }

    function writeCollapsedCards(collapsed, scope = typeof window === 'undefined' ? null : window) {
      try {
        scope?.localStorage?.setItem(COLLAPSED_CARDS_KEY, JSON.stringify(collapsed));
      } catch {}
    }

    function toggleCollapsedCard(collapsed, provider) {
      const next = { ...collapsed };
      if (next[provider]) delete next[provider];
      else next[provider] = true;
      return next;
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

    function readInputDockHost(scope = typeof document === 'undefined' ? null : document) {
      if (!scope || typeof scope.querySelector !== 'function') return false;
      try {
        return scope.querySelector(DOCK_HOST_STYLE) !== null;
      } catch {
        return false;
      }
    }

    function subscribeDockHost(onStoreChange) {
      const doc = typeof document === 'undefined' ? null : document;
      const root = doc?.documentElement;
      if (!doc || !root) return () => {};
      if (dockHostWatch && (dockHostWatch.document !== doc || dockHostWatch.root !== root)) {
        dockHostWatch.dispose();
        dockHostWatch = null;
      }
      if (!dockHostWatch) {
        const listeners = new Set();
        let notified = readInputDockHost(doc);
        let observer = null;
        if (typeof MutationObserver === 'function') {
          observer = new MutationObserver(() => {
            const next = readInputDockHost(doc);
            if (next === notified) return;
            notified = next;
            for (const listener of Array.from(listeners)) {
              try { listener(); } catch {}
            }
          });
          observer.observe(root, {
            childList: true, subtree: true, attributes: true,
            attributeFilter: ['data-plugin', 'data-dsh-bot'],
          });
        }
        const watch = {
          document: doc, root, listeners,
          dispose() {
            if (observer) observer.disconnect();
            if (dockHostWatch === watch) dockHostWatch = null;
          },
        };
        dockHostWatch = watch;
      }
      const watch = dockHostWatch;
      watch.listeners.add(onStoreChange);
      return () => {
        watch.listeners.delete(onStoreChange);
        if (watch.listeners.size === 0) watch.dispose();
      };
    }
    let dockHostWatch = null;

    function useInputDockHost() {
      return useSyncExternalStore(subscribeDockHost, () => readInputDockHost(), () => false);
    }

    function slotVisible(surface, inputHost, dockPosition = 'auto') {
      if (dockPosition === 'sidebar') return false;
      return surface === 'input' ? Boolean(inputHost) : !inputHost;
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

    /** Structural equality with undefined keys treated as absent, for dirty detection. */
    function stableEqual(left, right) {
      if (left === right) return true;
      if (Array.isArray(left) || Array.isArray(right)) {
        if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
        return left.every((item, index) => stableEqual(item, right[index]));
      }
      if (left && right && typeof left === 'object' && typeof right === 'object') {
        const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
        for (const key of keys) {
          if (left[key] === undefined && right[key] === undefined) continue;
          if (!stableEqual(left[key], right[key])) return false;
        }
        return true;
      }
      return false;
    }

    const unsavedGuards = new Set();
    function hasUnsavedChanges() {
      for (const guard of unsavedGuards) {
        try { if (guard()) return true; } catch {}
      }
      return false;
    }
    function confirmDiscardUnsaved() {
      if (!hasUnsavedChanges()) return true;
      if (typeof window === 'undefined' || typeof window.confirm !== 'function') return true;
      return window.confirm('当前有未保存的改动，直接离开将丢失这些改动。确定离开吗？');
    }
    function useUnsavedGuard(dirty) {
      useEffect(() => {
        if (!dirty) return undefined;
        const guard = () => true;
        unsavedGuards.add(guard);
        return () => unsavedGuards.delete(guard);
      }, [dirty]);
    }
    function dirtyBanner(id, label, action) {
      return h('div', {
        key: 'dirty-banner', id, className: 'dshal-dirty-banner',
        role: 'status', 'aria-live': 'polite', 'data-unsaved': 'true',
      },
        h('strong', null, `未保存：${label}`),
        h('span', null, `有尚未保存的新改动，请点击「${action}」后才会生效；直接离开将丢失这些改动。`));
    }

    function alertKey(value) {
      const threshold = value?.balanceThreshold;
      const percent = value?.planPercent;
      return JSON.stringify([
        threshold === null || threshold === undefined || threshold === '' ? '' : String(threshold),
        value?.balanceUnit ?? '',
        percent === null || percent === undefined || percent === '' ? '' : String(percent),
      ]);
    }

    function useFooterText() {
      const locale = typeof pluginContext?.get === 'function' ? pluginContext.get('locale') : null;
      const getSnapshot = () => locale?.getSnapshot?.() ?? null;
      useSyncExternalStore(
        onChange => locale?.subscribe?.(onChange) ?? (() => {}),
        getSnapshot,
        getSnapshot,
      );
      const translate = typeof locale?.bind === 'function' ? locale.bind('dsh-api-limit-footer') : null;
      return key => {
        const value = translate?.(key);
        return value && value !== key ? value : footerFallback[key];
      };
    }

    function SupportFooter() {
      const text = useFooterText();
      return h('footer', { className: 'dshal-footer' },
        h('nav', { className: 'dshal-footer-links', 'aria-label': text('support') },
          h('a', {
            href: 'https://github.com/2768651338/dsh-api-limit', target: '_blank', rel: 'noopener noreferrer',
            'aria-label': text('starAccessible'),
          }, text('star')),
          h('span', { 'aria-hidden': 'true' }, '·'),
          h('a', {
            href: 'https://github.com/2768651338/dsh-api-limit/issues', target: '_blank', rel: 'noopener noreferrer',
            'aria-label': text('feedbackAccessible'),
          }, text('feedback'))),
        h('span', { className: 'dshal-footer-version' }, `v${packageVersion}`));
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

    function clientMetaPayload() {
      const locale = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'zh-CN';
      return { locale, timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60 };
    }

    function field(label, value, change, options, extra, hint) {
      const props = { value, onChange: event => change(event.target.value), className: 'dshal-input', ...extra };
      return h('label', { key: label, className: 'dshal-field' },
        h('span', { className: 'dshal-label' }, label),
        options
          ? h('select', props, Object.entries(options).map(([key, text]) => h('option', { key, value: key }, text)))
          : h('input', { ...props, type: props.type ?? 'text', autoComplete: 'off' }),
        hint && h('span', { className: 'dshal-sub' }, hint));
    }

    function chips(items, active, onPick) {
      return h('div', { className: 'dshal-tabs', role: 'group' }, items.map(({ id, label }) => h('button', {
        key: id, type: 'button', 'aria-pressed': id === active, className: 'dshal-tab',
        onClick: () => onPick(id),
      }, label)));
    }

    function trimZeros(text) {
      return text.replace(/\.?0+$/, '');
    }

    function formatInt(value) {
      const number = Number(value);
      return Math.round(Number.isFinite(number) ? number : 0).toLocaleString('zh-CN');
    }

    function compactNumber(value) {
      const number = Number(value);
      if (!Number.isFinite(number) || number <= 0) return '0';
      if (number >= 1e9) return `${trimZeros((number / 1e9).toFixed(2))}B`;
      if (number >= 1e6) return `${trimZeros((number / 1e6).toFixed(2))}M`;
      if (number >= 1e3) return `${trimZeros((number / 1e3).toFixed(number >= 1e5 ? 0 : 1))}K`;
      return formatInt(number);
    }

    function formatCny(value) {
      const number = Number(value);
      if (!Number.isFinite(number) || number <= 0) return '¥0.00';
      if (number < 0.000001) return '<¥0.000001';
      const digits = number >= 1 ? 2 : number >= 0.1 ? 3 : number >= 0.0001 ? 4 : 6;
      return `¥${trimZeros(number.toFixed(digits))}`;
    }

    function formatUsd(value) {
      const number = Number(value);
      if (!Number.isFinite(number) || number <= 0) return '$0.00';
      if (number < 0.000001) return '<$0.000001';
      const digits = number >= 1 ? 2 : number >= 0.01 ? 4 : 6;
      return `$${trimZeros(number.toFixed(digits))}`;
    }

    function formatPercent(ratio) {
      if (!(ratio >= 0)) return '—';
      const percent = ratio * 100;
      if (percent >= 10) return `${Math.round(percent)}%`;
      if (percent >= 1) return `${trimZeros(percent.toFixed(1))}%`;
      if (percent > 0) return `${trimZeros(percent.toFixed(2))}%`;
      return '0%';
    }

    function cacheHitRate(bucket) {
      const input = Number(bucket?.inputTokens) || 0;
      const cacheRead = Number(bucket?.cacheReadTokens) || 0;
      const cacheWrite = Number(bucket?.cacheWriteTokens) || 0;
      const promptTokens = input + cacheRead + cacheWrite;
      return promptTokens > 0 ? cacheRead / promptTokens : null;
    }

    function formatBeijingClock(value, seconds = true) {
      const date = new Date(Number(value));
      if (!Number.isFinite(date.getTime())) return '—';
      try {
        const options = { timeZone: 'Asia/Shanghai', hour12: false, hour: '2-digit', minute: '2-digit' };
        if (seconds) options.second = '2-digit';
        return date.toLocaleTimeString('zh-CN', options);
      } catch {
        return '—';
      }
    }

    function formatBeijingShortTime(value) {
      const date = new Date(Number(value));
      if (!Number.isFinite(date.getTime())) return '—';
      try {
        return date.toLocaleString('zh-CN', {
          timeZone: 'Asia/Shanghai', hour12: false, month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit',
        });
      } catch {
        return '—';
      }
    }

    function usageCostText(bucket) {
      const calls = Number(bucket?.calls) || 0;
      const priced = Number(bucket?.pricedCalls) || 0;
      if (calls > 0 && priced === 0) return '未计价';
      return formatCny(bucket?.costCny);
    }

    function heatLevel(tokens, maxTokens) {
      if (!(Number(tokens) > 0) || !(Number(maxTokens) > 0)) return 0;
      return Math.max(1, Math.min(4, Math.ceil((Number(tokens) / Number(maxTokens)) * 4)));
    }

    function providerDisplayName(usage, provider) {
      const id = String(provider || '');
      const mapped = usage?.providerNames?.[id];
      if (typeof mapped === 'string' && mapped.trim()) return mapped.trim();
      return id || '未知服务商';
    }

    function usagePillLabel(brief) {
      const today = brief?.today ?? {};
      const last = brief?.last;
      let text = `今日估算花费 ${usageCostText(today)}，${formatInt(today.calls)} 次调用，${formatInt(today.tokens)} Token`;
      if ((Number(today.unpricedCalls) || 0) > 0) text += `，其中 ${formatInt(today.unpricedCalls)} 次未计价`;
      if (last) {
        text += `；上次 ${last.model || '未知模型'}，${formatInt(last.tokens)} Token，`;
        text += last.priced ? `估算 ${formatCny(last.cny)}` : '未计价';
      }
      return text;
    }

    function UsagePill({ brief, sidebar, onRefresh }) {
      const today = brief?.today ?? {};
      const last = brief?.last ?? null;
      if (!((Number(today.calls) || 0) > 0) && !last) return null;
      const summary = usagePillLabel(brief);
      const todayText = usageCostText(today);
      const label = `用量与花费。${summary}。点击刷新`;
      if (sidebar) {
        return h('button', {
          type: 'button', className: 'dshal-dock-card dshal-usage-card', title: summary,
          'aria-label': label, onClick: onRefresh,
        },
          h('span', { className: 'dshal-usage-card-head' },
            h('span', { className: 'dshal-usage-mark', 'aria-hidden': 'true' }),
            h('span', { className: 'dshal-dock-name' }, '用量花费'),
            h('span', { className: 'dshal-usage-chip-tag' }, '估算')),
          h('span', { className: 'dshal-dock-card-metrics' },
            h('span', { className: 'dshal-dock-card-metric' },
              h('span', { className: 'dshal-dock-card-label' }, '今日估算'),
              h('span', { className: 'dshal-dock-card-value' }, todayText)),
            h('span', { className: 'dshal-dock-card-metric' },
              h('span', { className: 'dshal-dock-card-label' }, '今日 Token'),
              h('span', { className: 'dshal-dock-card-value' }, formatInt(today.tokens))),
            last && h('span', { className: 'dshal-dock-card-metric' },
              h('span', { className: 'dshal-dock-card-label' }, '上次调用'),
              h('span', { className: 'dshal-dock-card-value' }, `${last.priced ? formatCny(last.cny) : '未计价'} · ${last.model || '未知模型'}`))));
      }
      return h('button', {
        type: 'button', className: 'dshal-dock-chip dshal-usage-chip', title: summary,
        'aria-label': label, onClick: onRefresh,
      },
        h('span', { className: 'dshal-usage-mark', 'aria-hidden': 'true' }),
        h('span', { className: 'dshal-dock-name' }, '用量花费'),
        h('span', { className: 'dshal-dock-metric' }, '今日 ', h('b', null, todayText)),
        last && h('span', { className: 'dshal-dock-metric' },
          '上次 ', h('b', null, last.priced ? formatCny(last.cny) : '未计价'), ` · ${last.model || '未知模型'}`));
    }

    const TOKEN_UNIT_KEY = 'dsh-api-limit:token-unit:v1';
    const ENTRY_NAV_KEY = 'dsh-api-limit:nav-entry:v1';
    const ENTRY_FLOAT_KEY = 'dsh-api-limit:floating-entry:v1';
    const FOLLOW_KEY = 'dsh-api-limit:follow-session:v1';
    const MANUAL_ACCOUNT_KEY = 'dsh-api-limit:selected-account:v1';

    let sidebarLauncherVisible = true;
    const sidebarVisibilityListeners = new Set();
    function subscribeSidebarVisibility(listener) {
      sidebarVisibilityListeners.add(listener);
      return () => sidebarVisibilityListeners.delete(listener);
    }
    function setSidebarLauncherVisible(value) {
      sidebarLauncherVisible = value !== false;
      for (const listener of sidebarVisibilityListeners) listener();
    }
    function syncSidebarVisibility(settings) {
      if (!settings || settings.showSidebarLauncher === undefined) return;
      setSidebarLauncherVisible(settings.showSidebarLauncher);
    }

    function localStore() {
      try { return typeof window !== 'undefined' ? window.localStorage ?? null : null; } catch { return null; }
    }

    function readTokenUnit(storage = localStore()) {
      try { return storage?.getItem(TOKEN_UNIT_KEY) === 'chinese' ? 'chinese' : 'international'; } catch { return 'international'; }
    }

    function writeTokenUnit(value, storage = localStore()) {
      try { storage?.setItem(TOKEN_UNIT_KEY, value === 'chinese' ? 'chinese' : 'international'); } catch {}
      return value === 'chinese' ? 'chinese' : 'international';
    }

    let sharedTokenUnit = readTokenUnit();
    const tokenUnitListeners = new Set();
    function subscribeTokenUnit(listener) {
      tokenUnitListeners.add(listener);
      return () => tokenUnitListeners.delete(listener);
    }
    function useTokenUnit() {
      const [value, setValue] = useState(() => sharedTokenUnit);
      useEffect(() => subscribeTokenUnit(() => setValue(sharedTokenUnit)), []);
      return value;
    }
    function setTokenUnitPref(value) {
      sharedTokenUnit = writeTokenUnit(value);
      for (const listener of tokenUnitListeners) listener();
    }

    function formatTokenCount(value, unit = 'international') {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return '—';
      const full = Math.round(value).toLocaleString('zh-CN');
      const zh = unit === 'chinese';
      if (value < (zh ? 10_000 : 1_000)) return full;
      const units = zh
        ? [[1e4, '万'], [1e6, '百万'], [1e7, '千万'], [1e8, '亿'], [1e12, '万亿']]
        : [[1e3, 'K'], [1e6, 'M'], [1e9, 'B'], [1e12, 'T']];
      let index = 0;
      while (index + 1 < units.length && value >= units[index + 1][0]) index += 1;
      while (index + 1 < units.length
        && Number((value / units[index][0]).toFixed(2)) * units[index][0] >= units[index + 1][0]) index += 1;
      return `${Number((value / units[index][0]).toFixed(2))}${units[index][1]}`;
    }

    function TokenCount({ value, unit = 'international', className, focusable = true }) {
      const full = typeof value === 'number' && Number.isFinite(value) && value >= 0
        ? Math.round(value).toLocaleString('zh-CN') : '—';
      const compact = formatTokenCount(value, unit);
      const label = full === '—' ? full : `${full} Token`;
      return h('span', {
        className: `dshal-token-count${className ? ` ${className}` : ''}`,
        title: label, 'aria-label': label,
        tabIndex: focusable && compact !== full ? 0 : undefined,
      }, compact);
    }

    function shiftMonth(monthKey, delta) {
      const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(monthKey ?? ''));
      if (!match) return monthKey;
      const shifted = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1 + delta, 1));
      return shifted.toISOString().slice(0, 7);
    }

    function currentBeijingMonth() {
      return new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 7);
    }

    function formatDurationMinutes(ms) {
      if (!Number.isFinite(ms) || ms <= 0) return '0 分钟';
      const total = Math.max(1, Math.round(ms / 60_000));
      const days = Math.floor(total / 1440);
      const hours = Math.floor((total % 1440) / 60);
      const minutes = total % 60;
      if (days > 0) return `${days} 天${hours > 0 ? ` ${hours} 小时` : ''}`;
      if (hours > 0) return `${hours} 小时${minutes > 0 ? ` ${minutes} 分` : ''}`;
      return `${minutes} 分钟`;
    }

    function formatResetCountdown(resetAt, nowMs = Date.now()) {
      const ts = typeof resetAt === 'number' ? resetAt : Date.parse(String(resetAt ?? ''));
      if (!Number.isFinite(ts)) return '';
      return ts - nowMs <= 0 ? '已到重置时间' : `${formatDurationMinutes(ts - nowMs)}后重置`;
    }

    const TARIFF_HOLIDAYS_2026 = new Set([
      '2026-01-01', '2026-01-02', '2026-01-03', '2026-02-15', '2026-02-16', '2026-02-17',
      '2026-02-18', '2026-02-19', '2026-02-20', '2026-02-21', '2026-04-04', '2026-04-05', '2026-04-06',
      '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05', '2026-06-19', '2026-06-20',
      '2026-06-21', '2026-09-25', '2026-09-26', '2026-09-27', '2026-10-01', '2026-10-02', '2026-10-03',
      '2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07',
    ]);

    function isPeakMinute(atMs) {
      const date = new Date(atMs + 8 * 3_600_000);
      const dow = date.getUTCDay();
      if (dow === 0 || dow === 6 || TARIFF_HOLIDAYS_2026.has(date.toISOString().slice(0, 10))) return false;
      const hour = date.getUTCHours();
      return (hour >= 9 && hour < 12) || (hour >= 14 && hour < 18);
    }

    function tariffWindow(atMs = Date.now()) {
      const peak = isPeakMinute(atMs);
      const first = Math.floor(atMs / 60_000) * 60_000 + 60_000;
      const limit = first + 9 * 86_400_000;
      let nextAt = limit;
      for (let t = first; t <= limit; t += 60_000) {
        if (isPeakMinute(t) !== peak) { nextAt = t; break; }
      }
      return { peak, label: peak ? '峰时' : '谷时', nextLabel: peak ? '谷时' : '峰时', nextAt, remainingMs: Math.max(0, nextAt - atMs) };
    }

    function TariffBadge() {
      const [nowMs, setNowMs] = useState(() => Date.now());
      useEffect(() => {
        const timer = setInterval(() => setNowMs(Date.now()), 60_000);
        return () => clearInterval(timer);
      }, []);
      const info = tariffWindow(nowMs);
      return h('span', {
        className: 'dshal-tariff-badge', 'data-peak': info.peak ? 'true' : 'false',
        title: '按北京时间工作日 09:00–12:00、14:00–18:00 及节假日规则估算，以服务商实际计费时段为准',
      }, `当前${info.label} · ${formatDurationMinutes(info.remainingMs)}后进入${info.nextLabel}`);
    }

    function budgetLevelText(level) {
      return { disabled: '未设置', normal: '正常', warning: '接近预算', critical: '已超预算', unknown: '费用不完整' }[level] ?? '未知';
    }

    function budgetMoney(value, currency) {
      return currency === 'USD' ? formatUsd(value) : formatCny(value);
    }

    function BudgetRow({ period, title, window: budget }) {
      const currency = budget?.currency ?? 'CNY';
      const limit = typeof budget?.limit === 'number' ? budget.limit : null;
      const level = budget?.level ?? 'disabled';
      const percent = typeof budget?.percent === 'number' && Number.isFinite(budget.percent) ? budget.percent : null;
      const spendText = limit === null
        ? '未设置'
        : `${budgetMoney(budget?.estimatedSpend ?? 0, currency)} / ${budgetMoney(limit, currency)}`;
      return h('div', { className: 'dshal-budget-row', 'data-budget-period': period, 'data-budget-level': level },
        h('div', { className: 'dshal-budget-line' },
          h('strong', null, title),
          h('span', null, spendText, ' · ', h('b', { className: 'dshal-budget-level', 'data-level': level }, budgetLevelText(level)))),
        limit !== null && percent !== null && h('div', {
          className: 'dshal-budget-bar', role: 'progressbar',
          'aria-label': `${title}使用进度`, 'aria-valuemin': 0, 'aria-valuemax': 100,
          'aria-valuenow': Math.max(0, Math.min(100, Math.round(percent))),
        }, h('span', { 'data-level': level, style: { width: `${Math.max(0, Math.min(100, percent)).toFixed(2)}%` } })),
        limit !== null && budget?.costComplete === false
          && h('span', { className: 'dshal-sub' },
            percent !== null && percent >= 100 ? '已知计价金额已超过预算上限。' : '含未计价调用，金额仅为已计价部分，状态不计为正常或接近预算。'));
    }

    function BudgetBlock({ budgets }) {
      if (!budgets) return null;
      const enabled = budgets.daily?.limit != null || budgets.monthly?.limit != null;
      return h('div', { className: 'dshal-budget', 'aria-label': '日/月费用预算' },
        enabled
          ? h(BudgetRow, { period: 'daily', title: '每日预算（今日）', window: budgets.daily })
          : h('p', { className: 'dshal-sub' }, '每日 / 每月费用预算未设置，可在「全局设置」中开启（80% 提醒、100% 标记超出）。'),
        enabled && h(BudgetRow, { period: 'monthly', title: '每月预算（本月）', window: budgets.monthly }));
    }

    function QianwenConnect() {
      const [info, setInfo] = useState(null);
      const [flow, setFlow] = useState(null);
      const [busy, setBusy] = useState(false);
      const [notice, setNotice] = useState('');
      useEffect(() => {
        let alive = true;
        call('qianwenAuth', { op: 'status' }).then(data => { if (alive) setInfo(data.auth); })
          .catch(error => { if (alive) setNotice(error.message); });
        return () => { alive = false; };
      }, []);
      async function runOp(op) {
        if (busy) return;
        setBusy(true);
        setNotice('');
        try {
          const data = await call('qianwenAuth', { op });
          const result = data.auth ?? {};
          if (op === 'start') {
            if (result.status !== 'pending' || typeof result.verificationUrl !== 'string') {
              throw new Error(result.status === 'busy' ? '已有授权操作正在进行，请稍候。' : '未能启动授权，请稍后重试。');
            }
            const target = new URL(result.verificationUrl);
            if (target.origin !== 'https://account.qianwenai.com' || target.username || target.password) {
              throw new Error('授权地址不是官方验证域名，已阻止打开。');
            }
            setFlow({
              verificationUrl: target.href, interval: result.interval || 5,
              deadline: Date.now() + (result.expiresIn || 300) * 1000,
            });
            setNotice('已生成授权请求，请在打开的千问官方页面确认授权。');
            try { window.open(target.href, '_blank', 'noopener,noreferrer'); } catch {}
          } else if (op === 'poll') {
            if (result.status === 'connected') {
              setFlow(null);
              setNotice('千问账户已连接，凭据已保存到 DSH 凭据库。');
            } else if (result.status === 'pending') {
              setNotice('尚未完成授权，请在千问官方页面确认后再试。');
            } else if (result.status === 'denied') {
              setFlow(null);
              setNotice('授权已被拒绝。');
            } else if (result.status === 'expired') {
              setFlow(null);
              setNotice('授权已过期，请重新点击「连接千问账户」。');
            } else {
              setNotice(`授权检查未通过（${result.status}）。`);
            }
            call('qianwenAuth', { op: 'status' }).then(res => setInfo(res.auth)).catch(() => {});
          } else if (op === 'disconnect') {
            setFlow(null);
            setNotice(result.status === 'disconnected' ? '已移除本机保存的千问授权（不会撤销服务端授权）。' : `移除结果：${result.status}`);
            const refreshed = await call('qianwenAuth', { op: 'status' });
            setInfo(refreshed.auth);
          } else if (result.status === 'failed') {
            setNotice(errors[result.code] ?? '授权请求失败，请重试。');
          }
        } catch (error) {
          setNotice(error.message);
        } finally {
          setBusy(false);
        }
      }
      useEffect(() => {
        if (!flow) return undefined;
        let active = true;
        const check = async () => {
          if (Date.now() >= flow.deadline) {
            if (active) { setFlow(null); setNotice('授权已过期，请重新连接。'); }
            return;
          }
          try {
            const data = await call('qianwenAuth', { op: 'poll' });
            if (!active) return;
            if (data.auth?.status === 'connected') {
              setFlow(null);
              setNotice('千问账户已连接。');
              const status = await call('qianwenAuth', { op: 'status' });
              if (active) setInfo(status.auth);
            } else if (['denied', 'expired'].includes(data.auth?.status)) {
              setFlow(null);
              setNotice(data.auth.status === 'denied' ? '授权已被拒绝。' : '授权已过期，请重新连接。');
            }
          } catch {}
        };
        const timer = setInterval(check, Math.max(2, Number(flow.interval) || 5) * 1000);
        return () => { active = false; clearInterval(timer); };
      }, [flow?.deadline]);
      return h('div', { className: 'dshal-fieldset' },
        h('strong', null, '千问个人版订阅授权'),
        h('p', { className: 'dshal-sub' }, info?.configured
          ? `已在本机凭据库保存千问授权${info.expiresAt ? `（有效期至 ${new Date(info.expiresAt).toLocaleString()}）` : ''}。`
          : '未保存千问授权。授权令牌只保存在 DSH 凭据服务中，不会发送到浏览器或用于模型推理。'),
        h('p', { className: 'dshal-sub' }, '仅支持中国区个人版 Token Plan，使用官方 CLI 的接口；不会回退借用推理 API Key。'),
        h('div', { className: 'dshal-actions' },
          h('button', { type: 'button', disabled: busy, className: 'dshal-btn dshal-btn-primary', onClick: () => void runOp('start') }, busy ? '处理中…' : '连接千问账户'),
          h('button', { type: 'button', disabled: busy, className: 'dshal-btn', onClick: () => void runOp('poll') }, '已授权，检查连接'),
          info?.configured && h('button', { type: 'button', disabled: busy, className: 'dshal-btn dshal-btn-text dshal-btn-danger', onClick: () => void runOp('disconnect') }, '移除本机授权')),
        flow && h('div', { className: 'dshal-fieldset' },
          h('a', { href: flow.verificationUrl, target: '_blank', rel: 'noopener noreferrer' }, '打开千问官方授权页 ↗')),
        notice && h('p', { className: 'dshal-status', role: 'status' }, notice));
    }

    function DayDetail({ day, unit, providerNames = {}, onClose }) {
      const titles = readSessionTitleMap();
      const tokens = Number(day.tokens) || 0;
      const hitRate = cacheHitRate(day);
      const models = Array.isArray(day.models) ? day.models : [];
      const sessions = (Array.isArray(day.sessions) ? day.sessions : []).filter(item => item.sessionId).slice(0, 8);
      return h('section', { className: 'dshal-day-detail', 'data-date': day.date, 'aria-label': `${day.date} 当日明细` },
        h('div', { className: 'dshal-head' },
          h('strong', null, `${day.date} 用量明细`),
          onClose && h('button', { type: 'button', className: 'dshal-btn dshal-btn-ghost', onClick: onClose }, '收起明细')),
        h('p', { className: 'dshal-sub' },
          '总 Token ', h(TokenCount, { value: tokens, unit }),
          ` · ${formatInt(Number(day.calls) || 0)} 次调用 · 缓存命中率 ${hitRate === null ? '—' : formatPercent(hitRate)} · ${usageCostText(day)}`),
        (Number(day.calls) || 0) === 0
          ? h('p', { className: 'dshal-sub' }, '当天没有记录到模型调用。')
          : h('div', { className: 'dshal-usage-list' },
            models.map((item, index) => {
              const rowTokens = Number(item.tokens) || 0;
              const width = tokens > 0 ? Math.min(100, (rowTokens / tokens) * 100) : 0;
              return h('div', { key: `${item.provider}/${item.model}/${index}`, className: 'dshal-usage-row' },
                h('div', { className: 'dshal-usage-row-head' },
                  h('span', { className: 'dshal-usage-row-name' }, item.model || '未知模型',
                    h('span', { className: 'dshal-usage-row-sub' }, ' · ', providerNames[item.provider] || item.provider || '未知服务商')),
                  h('span', { className: 'dshal-usage-row-cost', title: `${formatInt(rowTokens)} Token` },
                    h(TokenCount, { value: rowTokens, unit }))),
                h('div', { className: 'dshal-usage-row-facts' },
                  h('span', null, `输入 ${formatTokenCount(item.inputTokens, unit)} · 输出 ${formatTokenCount(item.outputTokens, unit)} · 缓存读 ${formatTokenCount(item.cacheReadTokens, unit)}`),
                  h('span', null, `${formatInt(Number(item.calls) || 0)} 次调用`),
                  (Number(item.unpricedCalls) || 0) > 0 && h('span', null, `未计价 ${formatInt(item.unpricedCalls)} 次`)),
                h('div', { className: 'dshal-usage-bars2', 'aria-hidden': 'true' },
                  h('span', { className: 'dshal-usage-bar2' }, h('span', { style: { width: `${width.toFixed(2)}%` } }))));
            }),
            sessions.length > 0 && h('p', { className: 'dshal-sub' },
              `活跃会话：${sessions.slice(0, 4).map(item => titles.get(item.sessionId) || `会话 ${item.sessionId.slice(0, 8)}`).join('、')}${sessions.length > 4 ? ` 等 ${sessions.length} 个` : ''}`)));
    }

    function MonthExplorer({ unit }) {
      const currentMonth = currentBeijingMonth();
      const [viewMonth, setViewMonth] = useState(currentMonth);
      const [monthData, setMonthData] = useState(null);
      const [status, setStatus] = useState('');
      const [selectedDate, setSelectedDate] = useState(null);
      const [dayData, setDayData] = useState(null);
      const [tick, setTick] = useState(0);
      useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const onUsage = () => setTick(value => value + 1);
        window.addEventListener('dsh-api-limit:usage', onUsage);
        return () => window.removeEventListener('dsh-api-limit:usage', onUsage);
      }, []);
      useEffect(() => {
        let alive = true;
        const controller = new AbortController();
        setStatus('');
        call('usageMonth', { month: viewMonth }, controller.signal)
          .then(data => { if (alive) setMonthData(data.monthData); })
          .catch(error => { if (alive && !controller.signal.aborted) setStatus(error.message); });
        return () => { alive = false; controller.abort(); };
      }, [viewMonth, tick]);
      useEffect(() => {
        if (!selectedDate) { setDayData(null); return undefined; }
        setDayData(null);
        let alive = true;
        const controller = new AbortController();
        call('usageDay', { date: selectedDate }, controller.signal)
          .then(data => { if (alive) setDayData({ ...data.day, providerNames: data.providerNames }); })
          .catch(error => { if (alive && !controller.signal.aborted) { setStatus(error.message); setDayData(null); } });
        return () => { alive = false; controller.abort(); };
      }, [selectedDate, tick]);
      const [year, monthNumber] = viewMonth.split('-').map(Number);
      const cells = monthData?.cells ?? [];
      return h('div', { className: 'dshal-month-wrap' },
        h('div', { className: 'dshal-month-nav' },
          h('div', { className: 'dshal-actions' },
            h('button', {
              type: 'button', className: 'dshal-btn dshal-btn-ghost', 'aria-label': '上个月',
              onClick: () => { setViewMonth(value => shiftMonth(value, -1)); setSelectedDate(null); },
            }, '‹'),
            h('span', { className: 'dshal-month-title' }, `${year}年${monthNumber}月`),
            h('button', {
              type: 'button', className: 'dshal-btn dshal-btn-ghost', 'aria-label': '下个月',
              disabled: viewMonth >= currentMonth,
              onClick: () => { setViewMonth(value => shiftMonth(value, 1)); setSelectedDate(null); },
            }, '›')),
          viewMonth !== currentMonth && h('button', {
            type: 'button', className: 'dshal-btn dshal-btn-ghost',
            onClick: () => { setViewMonth(currentMonth); setSelectedDate(null); },
          }, '回到今天')),
        h('div', { className: 'dshal-month-weekdays', 'aria-hidden': 'true' },
          ['一', '二', '三', '四', '五', '六', '日'].map(label => h('span', { key: label }, label))),
        monthData && monthData.month === viewMonth && cells.length > 0
          ? h('div', { className: 'dshal-month-grid', role: 'group', 'aria-label': `${viewMonth} 月历`, onKeyDown: onMonthGridKeyDown },
            cells.map(cell => cell.inMonth
              ? h('button', {
                key: cell.date, type: 'button', className: 'dshal-month-cell',
                'data-date': cell.date,
                'data-level': heatLevel(cell.tokens, monthData.maxTokens || 1),
                'data-today': cell.date === monthData.today ? 'true' : 'false',
                'data-future': cell.future ? 'true' : 'false',
                'aria-pressed': selectedDate === cell.date ? 'true' : 'false',
                'aria-label': `${cell.date}：${formatInt(cell.calls)} 次调用，${formatInt(cell.tokens)} Token`,
                title: `${cell.date}：${formatInt(cell.calls)} 次调用，${formatInt(cell.tokens)} Token，${usageCostText(cell)}`,
                disabled: cell.future,
                onClick: event => { lastMonthButton = event.currentTarget; setDayData(null); setSelectedDate(cell.date); },
              },
                h('span', { className: 'dshal-month-day' }, Number(cell.date.slice(8, 10))),
                h('span', { className: 'dshal-month-val' }, cell.calls > 0 ? formatTokenCount(cell.tokens, unit) : '—'))
              : h('span', { key: cell.date, className: 'dshal-month-pad', 'aria-hidden': 'true' })))
          : h('p', { className: 'dshal-status', role: 'status' }, status || '正在读取月历…'),
        status && cells.length > 0 && h('p', { className: 'dshal-status', role: 'status', 'data-tone': 'err' }, status),
        selectedDate
          ? (dayData && dayData.date === selectedDate
            ? h(DayDetail, {
              day: dayData, unit, providerNames: dayData.providerNames,
              onClose: () => {
                const target = lastMonthButton;
                setSelectedDate(null);
                setDayData(null);
                setTimeout(() => target?.focus?.(), 0);
              },
            })
            : h('p', { className: 'dshal-status', role: 'status' }, '正在读取当日明细…'))
          : h('p', { className: 'dshal-sub' }, '点击有数据的日期可查看当天按模型、服务商和会话拆分的明细；未来日期不可选。'));
    }

    function ExportSection() {
      const [exportRange, setExportRange] = useState('all');
      const [busyFormat, setBusyFormat] = useState('');
      const [status, setStatus] = useState('');
      async function download(format) {
        if (busyFormat) return;
        setBusyFormat(format);
        setStatus('');
        try {
          const data = await call('exportUsage', { format, range: exportRange });
          const file = data.download;
          if (!file || typeof file.content !== 'string' || typeof file.filename !== 'string') throw new Error('导出内容为空。');
          if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
            throw new Error('当前环境不支持浏览器下载。');
          }
          const blob = new Blob([file.content], { type: file.mime || 'application/octet-stream' });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = file.filename;
          anchor.style.display = 'none';
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          setTimeout(() => URL.revokeObjectURL(url), 2000);
          setStatus(`已生成 ${file.filename}。`);
        } catch (error) {
          setStatus(error.message || '导出失败。');
        } finally {
          setBusyFormat('');
        }
      }
      return h(Section, {
        title: '数据导出',
        sub: '导出白名单聚合字段；含未计价调用的记录金额留空并保留未计价次数，避免把部分金额当作完整账单。',
      },
        h('div', { className: 'dshal-actions' },
          chips(usageRanges, exportRange, setExportRange),
          h('div', { className: 'dshal-export-actions' },
            h('button', { type: 'button', disabled: Boolean(busyFormat), className: 'dshal-btn', onClick: () => void download('dailyCsv') }, busyFormat === 'dailyCsv' ? '导出中…' : '每日明细 CSV'),
            h('button', { type: 'button', disabled: Boolean(busyFormat), className: 'dshal-btn', onClick: () => void download('sessionsCsv') }, busyFormat === 'sessionsCsv' ? '导出中…' : '会话汇总 CSV'),
            h('button', { type: 'button', disabled: Boolean(busyFormat), className: 'dshal-btn', onClick: () => void download('json') }, busyFormat === 'json' ? '导出中…' : '完整 JSON'))),
        h('p', { className: 'dshal-sub' }, 'CSV 带 UTF-8 BOM、公式注入防护与双引号转义。会话 CSV 与 JSON 会在服务端内存中附上当前可见的会话标题（标题可能来自你的输入，分享前请检查），标题不会写入插件账本。'),
        status && h('p', { className: 'dshal-status', role: 'status' }, status));
    }

    const entryPrefs = {
      nav: (() => { try { return localStore()?.getItem(ENTRY_NAV_KEY) === '1'; } catch { return false; } })(),
      floating: (() => { try { return localStore()?.getItem(ENTRY_FLOAT_KEY) === '1'; } catch { return false; } })(),
    };
    const entrySlots = { main: false, nav: false, overlay: false };
    let entryRevision = 0;
    const entryListeners = new Set();
    function publishEntries() {
      entryRevision += 1;
      for (const listener of entryListeners) listener();
    }
    function subscribeEntries(listener) {
      entryListeners.add(listener);
      return () => entryListeners.delete(listener);
    }
    function useEntryPrefs() {
      useSyncExternalStore(subscribeEntries, () => entryRevision, () => 0);
      return { ...entryPrefs, slots: { ...entrySlots } };
    }
    function setEntryPref(which, enabled) {
      entryPrefs[which] = Boolean(enabled);
      const key = which === 'nav' ? ENTRY_NAV_KEY : ENTRY_FLOAT_KEY;
      try { localStore()?.setItem(key, entryPrefs[which] ? '1' : '0'); } catch {}
      publishEntries();
    }

    function EntryPreferences() {
      const prefs = useEntryPrefs();
      const navReady = prefs.slots.main && prefs.slots.nav;
      return h('div', { className: 'dshal-entry-list' },
        h('label', { className: 'dshal-entry-row', title: navReady ? '' : '当前宿主未提供主区域或侧栏导航槽位' },
          h('input', {
            type: 'checkbox', checked: prefs.nav, disabled: !navReady,
            onChange: event => setEntryPref('nav', event.target.checked),
          }),
          '在侧栏显示用量导航页（主区域查看）'),
        h('label', { className: 'dshal-entry-row', title: prefs.slots.overlay ? '' : '当前宿主未挂载 shell.overlay 槽位' },
          h('input', {
            type: 'checkbox', checked: prefs.floating, disabled: !prefs.slots.overlay,
            onChange: event => setEntryPref('floating', event.target.checked),
          }),
          '使用备用悬浮入口（Alt / Option + Shift + U）'),
        !navReady && h('p', { className: 'dshal-sub' }, '当前宿主未同时提供 main 与 sidebar.panellist 槽位，主区域导航页开关不可用。'),
        !prefs.slots.overlay && h('p', { className: 'dshal-sub' }, '当前宿主未挂载 shell.overlay 槽位，备用悬浮入口不可用。'));
    }

    function useDayDrill() {
      const [date, setDate] = useState(null);
      const [day, setDay] = useState(null);
      const [source, setSource] = useState('heat');
      const [error, setError] = useState('');
      useEffect(() => {
        setDay(null);
        setError('');
        if (!date) return undefined;
        let alive = true;
        const controller = new AbortController();
        call('usageDay', { date }, controller.signal)
          .then(data => { if (alive) setDay({ ...data.day, providerNames: data.providerNames }); })
          .catch(err => {
            if (alive && !controller.signal.aborted) { setDay(null); setError(err?.message || '读取当日明细失败。'); }
          });
        return () => { alive = false; controller.abort(); };
      }, [date]);
      return {
        date, day, source, error,
        pick(nextDate, from, element) {
          lastDrillButton = element ?? lastDrillButton;
          if (date === nextDate) { setDate(null); setDay(null); return; }
          setDay(null); setDate(nextDate); setSource(from);
        },
        close() {
          setDate(null); setDay(null);
          const target = lastDrillButton;
          setTimeout(() => target?.focus?.(), 0);
        },
      };
    }

    let lastDrillButton = null;
    let lastMonthButton = null;

    function onHeatGridKeyDown(event) {
      const deltas = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
      if (!Object.hasOwn(deltas, event.key)) return;
      const buttons = [...event.currentTarget.querySelectorAll('button.dshal-heat-cell:not(:disabled)')];
      const index = buttons.indexOf(document.activeElement);
      if (index < 0) return;
      event.preventDefault();
      const next = Math.max(0, Math.min(buttons.length - 1, index + deltas[event.key]));
      buttons[next]?.focus?.();
    }

    function onMonthGridKeyDown(event) {
      const deltas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      if (!Object.hasOwn(deltas, event.key)) return;
      const buttons = [...event.currentTarget.querySelectorAll('button.dshal-month-cell:not(:disabled)')];
      const index = buttons.indexOf(document.activeElement);
      if (index < 0) return;
      event.preventDefault();
      const next = Math.max(0, Math.min(buttons.length - 1, index + deltas[event.key]));
      buttons[next]?.focus?.();
    }

    function UsagePanel() {
      const [range, setRange] = useState('7d');
      const [data, setData] = useState(null);
      const [status, setStatus] = useState('');
      const [busy, setBusy] = useState(true);
      const [tick, setTick] = useState(0);
      const [trendMetric, setTrendMetric] = useState('tokens');
      const [breakTab, setBreakTab] = useState('models');
      const [expanded, setExpanded] = useState(false);
      const [priceOpen, setPriceOpen] = useState(false);
      const tokenUnit = useTokenUnit();
      const [heatView, setHeatView] = useState('weeks');
      const drill = useDayDrill();
      useEffect(() => {
        let alive = true;
        const controller = new AbortController();
        setBusy(true);
        setStatus('');
        call('usage', { range }, controller.signal).then(response => {
          if (!alive) return;
          setData(response.usage);
          setBusy(false);
        }).catch(error => {
          if (!alive || controller.signal.aborted) return;
          setStatus(error.message);
          setBusy(false);
        });
        return () => { alive = false; controller.abort(); };
      }, [range, tick]);
      useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const refresh = () => setTick(value => value + 1);
        window.addEventListener('dsh-api-limit:settings', refresh);
        window.addEventListener('dsh-api-limit:usage', refresh);
        const timer = setInterval(refresh, 60_000);
        return () => {
          window.removeEventListener('dsh-api-limit:settings', refresh);
          window.removeEventListener('dsh-api-limit:usage', refresh);
          clearInterval(timer);
        };
      }, []);
      useEffect(() => { setExpanded(false); }, [range, breakTab]);
      const refreshButton = h('button', {
        type: 'button', className: 'dshal-btn dshal-btn-ghost dshal-usage-refresh', disabled: busy,
        onClick: () => setTick(value => value + 1),
      }, busy ? '刷新中…' : '刷新');
      const headline = '自动记录每次模型调用的 Token，并按内置价目估算花费；估算不是账单。';
      if (!data) {
        return h('div', { className: 'dshal-usage-panel' },
          h(Section, { title: '用量与花费', sub: headline, right: refreshButton },
            h('p', {
              className: 'dshal-status', role: 'status',
              'data-tone': status ? statusTone(status) : undefined,
            }, status || '正在读取本机账本…')));
      }

      const totals = data.totals ?? {};
      const rangeTotals = totals.range ?? {};
      const todayTotals = totals.today ?? {};
      const monthTotals = totals.month ?? {};
      const allTotals = totals.all ?? {};
      const rangeLabel = (usageRanges.find(item => item.id === range) ?? usageRanges[0]).label;
      const calls = Number(rangeTotals.calls) || 0;
      const pricedCalls = Number(rangeTotals.pricedCalls) || 0;
      const unpricedCalls = Number(rangeTotals.unpricedCalls) || 0;
      const hitRate = cacheHitRate(rangeTotals);
      const promptTokens = (Number(rangeTotals.inputTokens) || 0)
        + (Number(rangeTotals.cacheReadTokens) || 0) + (Number(rangeTotals.cacheWriteTokens) || 0);
      const costValue = pricedCalls > 0 ? formatCny(rangeTotals.costCny) : calls > 0 ? '未计价' : '¥0.00';
      const costParts = pricedCalls > 0
        ? [h('span', { key: 'usd' }, `≈ ${formatUsd(rangeTotals.costUsd)}`), h('span', { key: 'priced' }, `${formatInt(pricedCalls)} 次已计价`)]
        : [h('span', { key: 'none' }, calls > 0 ? '未匹配内置价目' : '所选时段暂无调用')];
      if (pricedCalls > 0 && unpricedCalls > 0) costParts.push(h('span', { key: 'unpriced' }, `另有 ${formatInt(unpricedCalls)} 次未计价`));
      const costSubNode = h('div', { className: 'dshal-token-parts' }, costParts);
      const tokenParts = [
        h('span', { key: 'input' }, `输入 ${formatTokenCount(rangeTotals.inputTokens, tokenUnit)}`),
        h('span', { key: 'cacheRead' }, `缓存读 ${formatTokenCount(rangeTotals.cacheReadTokens, tokenUnit)}`),
        h('span', { key: 'output' }, `输出 ${formatTokenCount(rangeTotals.outputTokens, tokenUnit)}`),
      ];
      if ((Number(rangeTotals.cacheWriteTokens) || 0) > 0) tokenParts.push(h('span', { key: 'cacheWrite' }, `缓存写 ${formatTokenCount(rangeTotals.cacheWriteTokens, tokenUnit)}`));
      const tokenSub = h('div', { className: 'dshal-token-parts' }, tokenParts);
      const callsSub = h('div', { className: 'dshal-token-parts' },
        h('span', null, `已计价：峰 ${formatInt(rangeTotals.peakCalls)}`),
        h('span', null, `谷 ${formatInt(rangeTotals.offPeakCalls)}`),
        unpricedCalls > 0 ? h('span', null, `未计价 ${formatInt(unpricedCalls)}`) : null);
      const hitSub = hitRate === null
        ? '暂无提示 Token'
        : `缓存读 ${formatTokenCount(rangeTotals.cacheReadTokens, tokenUnit)} / 提示 ${formatTokenCount(promptTokens, tokenUnit)}`;
      const rangeFacts = [
        h('span', { key: 'today' }, '今日 ', h('b', null, usageCostText(todayTotals)), ` · ${formatInt(todayTotals.calls)} 次`),
        h('span', { key: 'month' }, '本月 ', h('b', null, usageCostText(monthTotals)), ` · ${formatInt(monthTotals.calls)} 次`),
        h('span', { key: 'all' }, '累计 ', h('b', null, usageCostText(allTotals)), ` · ${formatInt(allTotals.calls)} 次`),
      ];
      const topSection = h(Section, { title: '用量与花费', sub: headline, right: refreshButton },
        status && h('p', { className: 'dshal-status', role: 'status', 'data-tone': statusTone(status) }, status),
        h('div', { className: 'dshal-usage-toolbar' },
          chips(usageRanges, range, setRange),
          h('div', { className: 'dshal-toolbar-side' },
            h(TariffBadge),
            h('label', { className: 'dshal-unit-picker' }, '数字单位',
              h('select', {
                className: 'dshal-input', value: tokenUnit, 'aria-label': 'Token 数字单位',
                onChange: event => setTokenUnitPref(event.target.value),
              },
                h('option', { value: 'international' }, 'K / M / B'),
                h('option', { value: 'chinese' }, '中文（万 / 亿）'))),
            h('span', { className: 'dshal-usage-meta' }, busy ? '正在刷新…' : `更新于 ${formatBeijingClock(data.generatedAt)}`))),
        h('p', { className: 'dshal-usage-range-note' }, rangeFacts),
        data.budgets && h(BudgetBlock, { budgets: data.budgets }),
        h('div', { className: 'dshal-usage-kpis' },
          h('div', { className: 'dshal-usage-kpi', 'data-primary': 'true' },
            h('span', { className: 'dshal-usage-kpi-label' }, `估算花费 · ${rangeLabel}`),
            h('span', {
              className: 'dshal-usage-kpi-value',
              title: `估算 ${formatCny(rangeTotals.costCny)} CNY / ${formatUsd(rangeTotals.costUsd)} USD`,
            }, costValue),
            h('span', { className: 'dshal-usage-kpi-sub' }, costSubNode)),
          h('div', { className: 'dshal-usage-kpi' },
            h('span', { className: 'dshal-usage-kpi-label' }, '总 Token'),
            h(TokenCount, {
              value: rangeTotals.tokens, unit: tokenUnit, className: 'dshal-usage-kpi-value', focusable: true,
            }),
            h('span', { className: 'dshal-usage-kpi-sub' }, tokenSub)),
          h('div', { className: 'dshal-usage-kpi' },
            h('span', { className: 'dshal-usage-kpi-label' }, '调用次数'),
            h('span', { className: 'dshal-usage-kpi-value' }, formatInt(rangeTotals.calls)),
            h('span', { className: 'dshal-usage-kpi-sub' }, callsSub)),
          h('div', { className: 'dshal-usage-kpi' },
            h('span', { className: 'dshal-usage-kpi-label' }, '缓存命中率'),
            h('span', {
              className: 'dshal-usage-kpi-value',
              title: hitRate === null ? '暂无提示 Token' : `${trimZeros((hitRate * 100).toFixed(2))}% · 缓存读 ${formatInt(rangeTotals.cacheReadTokens)} / 提示 ${formatInt(promptTokens)} Token`,
            }, hitRate === null ? '—' : formatPercent(hitRate)),
            h('span', { className: 'dshal-usage-kpi-sub' }, hitSub))),
        unpricedCalls > 0 && h('p', { className: 'dshal-usage-note' },
          `有 ${formatInt(unpricedCalls)} 次调用未匹配内置价目，未计入金额；这些调用仍计入 Token 与次数。可在文末「计价与口径」查看覆盖范围。`));

      const calendar = data.calendar ?? {};
      const cells = Array.isArray(calendar.cells) ? calendar.cells : [];
      const weeks = Number(calendar.weeks) > 0 ? Number(calendar.weeks) : Math.ceil(cells.length / 7);
      const maxTokens = Math.max(1, ...cells.map(cell => Number(cell.tokens) || 0));
      const activeCells = cells.filter(cell => !cell.future && (Number(cell.calls) || 0) > 0);
      const peakCell = activeCells.reduce((peak, cell) => (
        !peak || (Number(cell.tokens) || 0) > (Number(peak.tokens) || 0) ? cell : peak
      ), null);
      const avgTokens = activeCells.length
        ? activeCells.reduce((sum, cell) => sum + (Number(cell.tokens) || 0), 0) / activeCells.length
        : null;
      const monthLabels = Array.from({ length: weeks }, (_, column) => {
        const first = cells[column * 7];
        if (!first || first.future) return '';
        const month = Number(String(first.date).slice(5, 7));
        const previous = column > 0 ? cells[(column - 1) * 7] : null;
        const previousMonth = previous ? Number(String(previous.date).slice(5, 7)) : null;
        return month === previousMonth ? '' : `${month}月`;
      });
      const heatTitle = cell => {
        if (cell.future) return `${cell.date}（尚未到来）`;
        const dayCalls = Number(cell.calls) || 0;
        if (dayCalls === 0) return `${cell.date}：无调用`;
        const cellPricedCalls = cell.pricedCalls !== undefined ? Number(cell.pricedCalls) : dayCalls - (Number(cell.unpricedCalls) || 0);
        const costText = cellPricedCalls > 0 ? `估算 ${formatCny(cell.costCny)}` : '未计价';
        const unpriced = Number(cell.unpricedCalls) || 0;
        return `${cell.date}：${formatInt(dayCalls)} 次调用，${formatInt(cell.tokens)} Token，${costText}`
          + (cellPricedCalls > 0 && unpriced > 0 ? `，含 ${formatInt(unpriced)} 次未计价` : '');
      };
      const heatSection = h(Section, {
        title: heatView === 'weeks' ? '近 12 周活跃度' : '月历活跃度',
        sub: heatView === 'weeks'
          ? '每个格子是一天，颜色越深表示当天处理的 Token 越多；点击或 Tab 聚焦后回车查看当天明细。'
          : '按月查看每日 Token 强度，点击日期下钻到当天模型与会话明细。',
        right: h('div', { className: 'dshal-tabs dshal-nowrap-tabs', role: 'group', 'aria-label': '活跃度视图' },
          [{ id: 'weeks', label: '近 12 周' }, { id: 'month', label: '月历' }].map(item => h('button', {
            key: item.id, type: 'button', className: 'dshal-tab',
            'aria-pressed': heatView === item.id, onClick: () => setHeatView(item.id),
          }, item.label))),
      },
        heatView === 'month' ? h(MonthExplorer, { unit: tokenUnit }) : h('div', { className: 'dshal-usage-heat-layout' },
          h('div', { className: 'dshal-usage-heat-wrap' },
            monthLabels.some(Boolean) && h('div', {
              className: 'dshal-heat-months', 'aria-hidden': 'true',
              style: { gridTemplateColumns: `repeat(${weeks},minmax(0,1fr))` },
            }, monthLabels.map((label, index) => h('span', { key: index }, label))),
            h('div', { className: 'dshal-heat-body' },
              h('div', { className: 'dshal-heat-weekdays', 'aria-hidden': 'true' },
                ['一', '二', '三', '四', '五', '六', '日'].map((label, index) => h('span', { key: index }, label))),
              h('div', {
                className: 'dshal-heat-grid', role: 'group', onKeyDown: onHeatGridKeyDown,
                'aria-label': `近 ${weeks} 周 Token 活跃度热力图，活跃 ${activeCells.length} 天`,
              }, cells.map(cell => h('button', {
                key: cell.date, className: 'dshal-heat-cell', type: 'button',
                tabIndex: cell.date === (drill.date && cells.some(c => c.date === drill.date) ? drill.date : cells.find(c => !c.future)?.date) ? 0 : -1,
                'data-level': heatLevel(cell.tokens, maxTokens),
                'data-future': cell.future ? 'true' : 'false',
                'data-drill-date': cell.date,
                'aria-pressed': drill.date === cell.date ? 'true' : 'false',
                disabled: cell.future,
                onClick: event => drill.pick(cell.date, 'heat', event.currentTarget),
                title: heatTitle(cell), 'aria-label': heatTitle(cell),
              }))))),
          h('div', { className: 'dshal-usage-heat-side' },
            h('div', { className: 'dshal-usage-heat-stat' },
              h('span', null, '活跃天数'), h('b', null, `${activeCells.length} 天 / 近 ${weeks} 周`)),
            h('div', { className: 'dshal-usage-heat-stat' },
              h('span', null, '活跃日均 Token'),
              h('b', { title: avgTokens === null ? '—' : `${formatInt(Math.round(avgTokens))} Token` }, avgTokens === null ? '—' : formatTokenCount(Math.round(avgTokens), tokenUnit))),
            h('div', { className: 'dshal-usage-heat-stat' },
              h('span', null, '峰值日'),
              h('b', { title: peakCell ? `${formatInt(peakCell.tokens)} Token` : '' }, peakCell ? `${peakCell.date.slice(5)} · ${formatTokenCount(peakCell.tokens, tokenUnit)} Token` : '暂无')),
            h('div', { className: 'dshal-usage-legend', 'aria-hidden': 'true' }, '少',
              [0, 1, 2, 3, 4].map(level => h('i', {
                key: level, className: 'dshal-heat-key', 'data-level': level,
              })), '多'))));

      const days = Array.isArray(data.days) ? data.days : [];
      const trendValue = day => (trendMetric === 'cost' ? Number(day.costUsd) || 0 : Number(day.tokens) || 0);
      const trendMax = days.reduce((maximum, day) => Math.max(maximum, trendValue(day)), 0);
      const trendEmpty = calls === 0 || days.length === 0 || trendMax <= 0;
      const trendEmptyText = trendMetric === 'cost'
        ? '所选时段的调用均未匹配内置价目，暂无估算花费；切换到 Token 可查看用量。'
        : '所选时段暂无调用记录。安装或启用后，下一次模型调用会自动出现在这里。';
      const axisStep = days.length <= 10 ? 1 : Math.ceil(days.length / 8);
      const metricToggle = h('div', { className: 'dshal-tabs', role: 'group', 'aria-label': '趋势指标' },
        [{ id: 'tokens', label: 'Token' }, { id: 'cost', label: '估算花费' }].map(item => h('button', {
          key: item.id, type: 'button', className: 'dshal-tab', 'aria-pressed': trendMetric === item.id,
          onClick: () => setTrendMetric(item.id),
        }, item.label)));
      const trendSection = h(Section, {
        title: '每日趋势',
        sub: trendMetric === 'cost'
          ? '所选时段内每天的估算花费（仅已计价调用）；点击柱形查看当天明细。'
          : '所选时段内每天的 Token 用量；点击柱形查看当天明细。',
        right: metricToggle,
      },
        trendEmpty
          ? h('div', { className: 'dshal-usage-empty' },
            h('strong', null, trendMetric === 'cost' ? '暂无估算花费' : '暂无调用记录'),
            h('span', null, trendEmptyText))
          : h('div', {
            className: 'dshal-usage-chart', role: 'group',
            'aria-label': `${rangeLabel}每日${trendMetric === 'cost' ? '估算花费' : 'Token 用量'}柱状图，峰值 ${trendMetric === 'cost' ? formatUsd(trendMax) : formatInt(trendMax) + ' Token'}`,
          }, days.map((day, index) => {
            const value = trendValue(day);
            const height = value > 0 && trendMax > 0
              ? Math.max(4, Math.round((value / trendMax) * 100))
              : 0;
            const label = index === 0 || index === days.length - 1 || index % axisStep === 0
              ? String(day.date).slice(5)
              : '';
            const dayCalls = Number(day.calls) || 0;
            const dayPriced = Number(day.pricedCalls) || 0;
            const dayUnpriced = Number(day.unpricedCalls) || 0;
            const dayCost = dayCalls > 0 && dayPriced === 0 ? '未计价' : `估算 ${formatCny(day.costCny)}`;
            const detail = `${day.date}：${formatInt(dayCalls)} 次调用 · ${formatInt(day.tokens)} Token · ${dayCost}`
              + (dayPriced > 0 && dayUnpriced > 0 ? `，含 ${formatInt(dayUnpriced)} 次未计价` : '');
            return h('button', {
              key: day.date, className: 'dshal-usage-col', type: 'button', title: detail,
              'data-drill-date': day.date, 'aria-label': detail, 'aria-pressed': drill.date === day.date ? 'true' : 'false',
              onClick: event => drill.pick(day.date, 'trend', event.currentTarget),
            },
              h('div', { className: 'dshal-usage-plot' },
                h('div', { className: 'dshal-usage-bar', 'data-metric': trendMetric, style: { height: `${height}%` } })),
              h('span', { className: 'dshal-usage-axis', 'aria-hidden': 'true' }, label));
          })));

      const modelList = Array.isArray(data.models) ? data.models : [];
      const providerList = Array.isArray(data.providers) ? data.providers : [];
      const sessionList = Array.isArray(data.sessions) ? data.sessions : [];
      const providerModelCounts = new Map();
      for (const item of modelList) {
        if (!item.provider) continue;
        providerModelCounts.set(item.provider, (providerModelCounts.get(item.provider) ?? 0) + 1);
      }
      const currentSession = readCurrentSessionId();
      const sessionTitles = readSessionTitleMap();
      const totalCostUsd = Number(rangeTotals.costUsd) || 0;
      const totalTok = Number(rangeTotals.tokens) || 0;
      const makeRow = (item, base, sub) => {
        const rowCalls = Number(item.calls) || 0;
        const rowPriced = Number(item.pricedCalls) || 0;
        const rowUnpriced = Number(item.unpricedCalls) || 0;
        const facts = [
          h('span', { key: 'calls' }, h('b', null, formatInt(rowCalls)), ' 次调用'),
          h('span', { key: 'tokens' }, h('b', null, formatInt(item.tokens)), ' Token'),
        ];
        if (rowUnpriced > 0) facts.push(h('span', { key: 'priced' }, `未计价 ${formatInt(rowUnpriced)} 次`));
        if (rowPriced > 0) facts.push(h('span', { key: 'peak' }, `峰 ${formatInt(item.peakCalls)} / 谷 ${formatInt(item.offPeakCalls)}`));
        return {
          key: base.key, label: base.label, sub,
          priced: rowPriced > 0,
          costText: rowPriced > 0 ? formatCny(item.costCny) : '未计价',
          costTitle: rowPriced > 0
            ? `估算 ${formatCny(item.costCny)}${rowPriced > 0 && rowUnpriced > 0 ? `，另有 ${formatInt(rowUnpriced)} 次未计价` : ''}`
            : '未匹配内置价目',
          costWidth: totalCostUsd > 0 ? Math.min(100, ((Number(item.costUsd) || 0) / totalCostUsd) * 100) : 0,
          tokenWidth: totalTok > 0 ? Math.min(100, ((Number(item.tokens) || 0) / totalTok) * 100) : 0,
          facts,
        };
      };
      let breakdownRows = [];
      if (breakTab === 'models') {
        breakdownRows = modelList.map((item, index) => makeRow(item, {
          key: `model-${index}`, label: item.model || '未知模型',
        }, providerDisplayName(data, item.provider)));
      } else if (breakTab === 'providers') {
        breakdownRows = providerList.map((item, index) => makeRow(item, {
          key: `provider-${index}`, label: providerDisplayName(data, item.provider),
        }, `${providerModelCounts.get(item.provider) ?? 0} 个模型有调用`));
      } else {
        breakdownRows = sessionList.map((item, index) => {
          const sid = String(item.sessionId || '');
          let label;
          let sub;
          if (!sid) {
            label = '未关联会话';
            sub = '调用未携带会话 ID';
          } else {
            const title = sessionTitles.get(sid);
            if (sid === currentSession) {
              label = title || '当前会话';
              sub = `当前会话 · ${sid.slice(0, 8)}`;
            } else {
              label = title || `会话 ${sid.slice(0, 8)}${sid.length > 8 ? '…' : ''}`;
              sub = `最近活动 ${formatBeijingShortTime(item.lastAt)}`;
            }
          }
          return makeRow(item, { key: `session-${index}`, label }, sub);
        });
      }
      const renderBreakdownRow = row => h('div', {
        key: row.key, className: 'dshal-usage-row',
      },
        h('div', { className: 'dshal-usage-row-head' },
          h('span', { className: 'dshal-usage-row-name' }, row.label,
            row.sub && h('span', { className: 'dshal-usage-row-sub' }, ' · ', row.sub)),
          h('span', {
            className: 'dshal-usage-row-cost', 'data-unpriced': row.priced ? undefined : 'true',
            title: row.costTitle,
          }, row.costText)),
        h('div', { className: 'dshal-usage-row-facts' }, row.facts),
        h('div', { className: 'dshal-usage-bars2', 'aria-hidden': 'true' },
          h('span', { className: 'dshal-usage-bar2', 'data-kind': 'cost' },
            h('span', { style: { width: `${row.costWidth.toFixed(2)}%` } })),
          h('span', { className: 'dshal-usage-bar2', 'data-kind': 'tokens' },
            h('span', { style: { width: `${row.tokenWidth.toFixed(2)}%` } }))));
      const firstRows = breakdownRows.slice(0, 6);
      const restRows = breakdownRows.slice(6);
      const breakdownSection = h(Section, {
        title: '用量分布',
        sub: '所选时段内按模型、服务商或会话汇总；条形的长度表示在区间合计中的占比。',
      },
        chips(usageBreakdowns, breakTab, setBreakTab),
        breakdownRows.length === 0
          ? h('div', { className: 'dshal-usage-empty' },
            h('strong', null, '暂无用量'),
            h('span', null, '所选时段暂无调用记录。'))
          : h('div', null,
            h('div', { className: 'dshal-usage-breakdown-legend' },
              h('span', null, h('i', { className: 'dshal-dot-key', 'aria-hidden': 'true' }), '花费占比'),
              h('span', null, h('i', { className: 'dshal-dot-key', 'data-kind': 'tokens', 'aria-hidden': 'true' }), 'Token 占比')),
            h('div', { className: 'dshal-usage-list' },
              firstRows.map(renderBreakdownRow),
              restRows.length > 0 && h('div', {
                className: 'dshal-expand', 'data-open': expanded ? 'true' : 'false',
              },
                h('div', { inert: expanded ? undefined : '', 'aria-hidden': expanded ? undefined : 'true' },
                  h('div', { className: 'dshal-usage-list' }, restRows.map(renderBreakdownRow))))),
            breakdownRows.length > 6 && h('button', {
              type: 'button', className: 'dshal-btn dshal-btn-text dshal-usage-expand',
              'aria-expanded': expanded ? 'true' : 'false',
              onClick: () => setExpanded(value => !value),
            }, expanded ? '收起' : `展开其余 ${breakdownRows.length - 6} 项`)));

      const priceEntries = data.prices && typeof data.prices === 'object' ? Object.entries(data.prices) : [];
      const formatRate = value => {
        const number = Number(value);
        return Number.isFinite(number) ? `$${trimZeros(number.toFixed(6))}` : '—';
      };
      const priceTriplet = tier => `${formatRate(tier?.cacheMiss)} / ${formatRate(tier?.cacheHit)} / ${formatRate(tier?.output)}`;
      const notesSection = h(Section, {
        title: '计价与口径',
        sub: '金额按内置参考价自动估算，实际账单请以服务商结算页为准。',
      },
        h('div', { className: 'dshal-usage-notes' },
          h('p', null, '仅对内置价目覆盖的 DeepSeek 系列模型计价；其余或无法识别的模型只统计 Token 并标为「未计价」。'),
          h('p', null, '峰时为北京时间工作日 09:00–12:00、14:00–18:00；周末及已收录的 2026 年法定节假日按谷时。2026 年之后的节假日未收录，按工作日/周末规则计算。'),
          h('p', null, `输入未命中、缓存读取、缓存写入与输出分别计入（缓存写入按缓存命中价）；思考 Token 已包含在输出中，不重复计费。汇率固定按 1 USD = ${data.fx ?? 7.1} CNY。`),
          h('p', null, '账本保存在本机 DSH 数据域，仅记录服务商、模型、会话 ID、时间与 Token 数，不保存对话内容、提示词或密钥。'),
          priceEntries.length > 0 && h('details', {
            className: 'dshal-usage-prices', open: priceOpen,
            onToggle: event => setPriceOpen(Boolean(event.currentTarget.open)),
          },
            h('summary', null, '查看内置价目（美元 / 百万 Token）'),
            h('div', { style: { overflowX: 'auto' } },
              h('table', { className: 'dshal-price-table' },
                h('thead', null, h('tr', null,
                  h('th', null, '模型'),
                  h('th', null, '峰时：输入未命中 / 缓存命中 / 输出'),
                  h('th', null, '谷时：输入未命中 / 缓存命中 / 输出'))),
                h('tbody', null, priceEntries.map(([model, entry]) => h('tr', { key: model },
                  h('td', null, h('code', null, model)),
                  h('td', null, priceTriplet(entry.peak ?? entry)),
                  h('td', null, priceTriplet(entry.offPeak ?? entry))))))))));

      const drillDetail = drill.date
        ? (drill.error
          ? h('p', { className: 'dshal-status', 'data-tone': 'err', role: 'status' }, `当日明细读取失败：${drill.error}`)
          : drill.day && drill.day.date === drill.date
            ? h(DayDetail, { day: drill.day, unit: tokenUnit, providerNames: drill.day.providerNames, onClose: drill.close })
            : h('p', { className: 'dshal-status', role: 'status' }, '正在读取当日明细…'))
        : null;
      return h('div', { className: 'dshal-usage-panel' },
        topSection, heatSection, drill.source === 'heat' ? drillDetail : null,
        trendSection, drill.source === 'trend' ? drillDetail : null,
        breakdownSection, notesSection, h(ExportSection), h(EntryPreferences));
    }

    function Settings({ onSettings }) {
      const [state, setState] = useState(null);
      const [status, setStatus] = useState('');
      const [busy, setBusy] = useState(false);
      const [baseline, setBaseline] = useState(null);
      useEffect(() => {
        const controller = new AbortController();
        call('providers', {}, controller.signal).then(data => {
          setState(data.settings);
          setBaseline(data.settings);
          onSettings(data.settings);
        }).catch(error => {
          if (!controller.signal.aborted) setStatus(error.message);
        });
        return () => controller.abort();
      }, []);
      const set = key => value => setState(current => ({ ...current, [key]: value }));
      const setBudget = (key, value) => setState(current => ({
        ...current,
        budgets: { ...(current.budgets ?? { currency: 'CNY', daily: null, monthly: null }), [key]: value },
      }));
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
            historyRetentionDays: state.historyRetentionDays,
            showUnconfigured: state.showUnconfigured !== false,
            showUsagePill: state.showUsagePill !== false,
            showSidebarLauncher: state.showSidebarLauncher !== false,
            display: state.display ?? { fields: fieldOrder },
            dockPosition: state.dockPosition ?? 'auto',
            sidebarCurrentProviderOnly: state.sidebarCurrentProviderOnly === true,
            cardStyle: state.cardStyle ?? 'list',
            budgets: state.budgets ?? { currency: 'CNY', daily: null, monthly: null },
          });
          setState(data.settings);
          setBaseline(data.settings);
          onSettings(data.settings);
          window.dispatchEvent(new CustomEvent('dsh-api-limit:settings'));
          setStatus('已保存。');
        } catch (error) {
          setStatus(error.message);
        } finally {
          setBusy(false);
        }
      }
      const dirty = state !== null && baseline !== null && !stableEqual(state, baseline);
      useUnsavedGuard(dirty);
      if (!state) return h('div', { className: 'dshal-card' }, h('p', { className: 'dshal-status' }, status || '正在读取设置…'));
      const shown = state.display?.fields ?? fieldOrder;
      return h('form', { className: 'dshal-card', onSubmit: event => { event.preventDefault(); void save(); } },
        h('div', { className: 'dshal-head' },
          h('div', null,
            h('h3', { className: 'dshal-title' }, '全局设置'),
            h('p', { className: 'dshal-sub' }, '额度查询的节奏、用量胶囊的显示方式与提示行为。')),
          h('span', { className: 'dshal-count', 'data-on': state.enabled }, state.enabled ? '已启用' : '已关闭')),
        dirty && dirtyBanner('dshal-global-dirty', '全局设置', '保存设置'),
        h('div', { className: 'dshal-switchrow' },
          h('div', null,
            h('strong', null, '启用用量查询'),
            h('p', null, '关闭后不再查询额度，也不记录新的用量；已有账本仍可在「用量与花费」查看。')),
          h(Toggle, { checked: state.enabled, label: '启用用量查询', onChange: value => set('enabled')(value) })),
        h('div', { className: 'dshal-switchrow' },
          h('div', null,
            h('strong', null, '显示用量与花费快捷提示'),
            h('p', null, '在输入框附近或侧边栏显示今日估算花费和上次调用；关闭只隐藏快捷提示，不影响「用量与花费」账本。')),
          h(Toggle, {
            checked: state.showUsagePill !== false, label: '显示用量与花费快捷提示',
            onChange: value => setState(current => ({ ...current, showUsagePill: value })),
          })),
        h('div', { className: 'dshal-switchrow' },
          h('div', null,
            h('strong', null, '显示侧边栏用量入口'),
            h('p', null, '在左侧边栏底部显示「用量 / 余额」按钮；关闭只隐藏该按钮，不影响账本记录、主区域导航页、备用悬浮入口或输入框附近的额度行。')),
          h(Toggle, {
            checked: state.showSidebarLauncher !== false, label: '显示侧边栏用量入口',
            onChange: value => setState(current => ({ ...current, showSidebarLauncher: value })),
          })),
        h('div', { className: 'dshal-grid2' },
          field('超时时间（秒）', state.timeoutSeconds, set('timeoutSeconds'), null, { type: 'number', min: 3, max: 60 }),
          field('自动查询间隔（分钟，0 表示不自动查询）', state.intervalMinutes, set('intervalMinutes'), null, { type: 'number', min: 0, max: 1440 }),
          field('历史保留天数', state.historyRetentionDays ?? 30, set('historyRetentionDays'), null, { type: 'number', min: 1, max: 365 })),
        h('div', { className: 'dshal-grid2' },
          field('预算币种', state.budgets?.currency ?? 'CNY', value => setBudget('currency', value), { CNY: '人民币（CNY）', USD: '美元（USD）' }),
          field('每日估算预算上限（留空关闭）', state.budgets?.daily ?? '', value => setBudget('daily', value), null, { type: 'number', min: 0.01, step: 'any' }),
          field('每月估算预算上限（留空关闭）', state.budgets?.monthly ?? '', value => setBudget('monthly', value), null, { type: 'number', min: 0.01, step: 'any' })),
        h('p', { className: 'dshal-sub' }, '费用预算按北京时间日/月边界计算：低于 80% 正常，达到 80% 接近预算，达到 100% 已超预算；含未计价调用且尚未超支时显示「费用不完整」。预算与账本同币种口径（人民币按固定汇率折算），不做跨币种混加。'),
        h('div', { className: 'dshal-field' },
          h('span', { className: 'dshal-label' }, '在外显示的字段'),
          h('div', { className: 'dshal-tabs', role: 'group', 'aria-label': '在外显示的字段' },
            fieldOrder.map(id => h('button', {
              key: id, type: 'button', className: 'dshal-tab', 'aria-pressed': shown.includes(id),
              onClick: () => setDisplay(id, !shown.includes(id)),
            }, fieldLabels[id]))),
          h('p', { className: 'dshal-sub' }, '默认全部显示；影响输入框单行与侧边栏卡片，悬停明细始终完整。')),
        field('额度显示位置', state.dockPosition ?? 'auto', set('dockPosition'), dockPositions),
        state.dockPosition === 'sidebar' && h('div', { className: 'dshal-switchrow' },
          h('div', null,
            h('strong', null, '仅显示当前选中的服务商'),
            h('p', null, '开启后只显示当前会话使用的服务商；无法识别当前服务商时不显示额度卡片。')),
          h(Toggle, {
            checked: state.sidebarCurrentProviderOnly === true,
            label: '仅显示当前选中的服务商',
            onChange: set('sidebarCurrentProviderOnly'),
          })),
        field('侧边栏卡片形式', state.cardStyle ?? 'list', set('cardStyle'), cardStyles, null,
          state.dockPosition === 'sidebar'
            ? '可换算的剩余额度以圆环展示，其余数值仍按明细列出。'
            : '选择「左侧边栏底部」后生效；可换算的剩余额度以圆环展示，其余数值仍按明细列出。'),
        h('div', { className: 'dshal-switchrow' },
          h('div', null,
            h('strong', null, '未开启时给出提示'),
            h('p', null, '当前模型服务商没配置余额查询时显示「未开启余额查询」；关掉则什么都不显示。')),
          h(Toggle, {
            checked: state.showUnconfigured !== false, label: '未开启余额查询时显示提示',
            onChange: value => setState(current => ({ ...current, showUnconfigured: value })),
          })),
        h('div', { className: 'dshal-actions' },
          h('button', {
            type: 'submit', disabled: busy,
            className: `dshal-btn dshal-btn-primary${dirty ? ' dshal-dirty-save' : ''}`,
            'data-dirty': dirty ? 'true' : 'false',
            'aria-describedby': dirty ? 'dshal-global-dirty' : undefined,
          }, busy ? '保存中…' : dirty ? '保存设置（有未保存改动）' : '保存设置'),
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

    function HistoryPanel({ metrics }) {
      return h('section', { className: 'dshal-history', 'aria-label': '额度历史趋势与消耗预测' },
        h('h4', { className: 'dshal-title' }, '历史趋势与消耗速度'),
        metrics.map(metric => {
          const points = Array.isArray(metric.points) ? metric.points : [];
          const values = points.map(point => point.value);
          const min = Math.min(...values);
          const max = Math.max(...values);
          const range = max - min || 1;
          const firstAt = Date.parse(points[0]?.at);
          const timeSpan = Date.parse(points.at(-1)?.at) - firstAt;
          const polyline = points.map((point, index) => {
            const x = points.length < 2 ? 50 : timeSpan > 0
              ? (Date.parse(point.at) - firstAt) / timeSpan * 100
              : index / (points.length - 1) * 100;
            const y = 24 - (point.value - min) / range * 20;
            return `${x},${y}`;
          }).join(' ');
          const asOf = points.at(-1)?.at;
          const estimatedAt = metric.estimatedAt ? new Date(metric.estimatedAt).toLocaleString() : '';
          const forecast = metric.daysToEmpty === null || !estimatedAt
            ? '样本不足、窗口不匹配或变化不满足预测条件，暂不预测。'
            : `估算消耗 ${metric.ratePerDay} ${metric.unit || '单位'}/天；以 ${asOf ? new Date(asOf).toLocaleString() : '最近样本'} 的成功查询为起点，预计于 ${estimatedAt} 耗尽。线性估算可能因额度重置或新消费而变化。`;
          return h('div', { key: `${metric.key}/${metric.label}/${metric.unit}/${metric.scope}`, className: 'dshal-history-row' },
            h('span', { className: 'dshal-history-label' }, `${metric.label} · ${values.at(-1) ?? '—'}${metric.unit ? ` ${metric.unit}` : ''}`),
            h('svg', { className: 'dshal-spark', viewBox: '0 0 100 28', preserveAspectRatio: 'none', role: 'img', 'aria-label': `${metric.label}历史趋势，共 ${points.length} 个点` },
              points.length > 1 ? h('polyline', { points: polyline, fill: 'none', stroke: 'currentColor', strokeWidth: 2, vectorEffect: 'non-scaling-stroke' }) : h('text', { x: 50, y: 20, textAnchor: 'middle', fill: 'currentColor', fontSize: 8 }, '样本不足')),
            h('span', { className: 'dshal-history-meta' }, `${metric.sampleCount} 个匹配快照。${forecast}`),
            points.length > 0 && h('details', { className: 'dshal-history-details' },
              h('summary', null, '查看历史时间与数值'),
              h('ol', null, points.map(point => h('li', { key: `${point.at}/${point.value}` },
                `${new Date(point.at).toLocaleString()}：${point.value}${metric.unit ? ` ${metric.unit}` : ''}`)))));
        }));
    }

    function alertText(alerts) {
      return (alerts ?? []).map(item => `${item.label} ${item.value}${item.unit} ≤ ${item.threshold}${item.unit}`).join('；');
    }

    function Overview({ overview }) {
      const [query, setQuery] = useState('');
      const items = overview?.items ?? [];
      const configuredCount = overview?.configuredProviders?.length ?? items.length;
      const alertCount = items.reduce((sum, item) => sum + (item.triggeredAlerts?.length ?? 0), 0);
      const visible = items.filter(item => providerMatches(item, query));
      const hiddenCount = items.length - visible.length;
      return h(Section, {
        title: '多服务商用量总览',
        sub: `${configuredCount} 个已配置服务商 · ${items.filter(item => item.result).length} 个有缓存结果${alertCount ? ` · ${alertCount} 项额度预警` : ''}`,
      },
        h('div', { className: 'dshal-searchbar' },
          h('label', { className: 'dshal-field' },
            h('span', { className: 'dshal-label' }, '搜索服务商或模型'),
            h('input', {
              className: 'dshal-input', type: 'search', value: query,
              placeholder: '按服务商名、ID 或模型名筛选',
              'aria-label': '搜索服务商或模型',
              onChange: event => setQuery(event.target.value),
            }))),
        items.length === 0
          ? h('p', { className: 'dshal-sub' }, '尚无已配置服务商。')
          : visible.length === 0
            ? h('p', { className: 'dshal-sub' }, `没有匹配的服务商（共 ${items.length} 个）。`)
            : h('div', { className: 'dshal-overview' }, visible.map(item => {
              const metrics = item.result?.metrics ?? [];
              const alert = alertText(item.triggeredAlerts);
              const failure = item.failure ? `最近查询失败（${item.failure.code}，${new Date(item.failure.at).toLocaleString()}）；保留旧结果。` : '';
              const hits = providerModelHits(item, query);
              return h('article', { key: item.provider, className: 'dshal-overview-row' },
                h('div', { className: 'dshal-overview-title' },
                  h('strong', null, item.name),
                  h('span', { className: 'dshal-sub' }, item.result ? `查询于 ${new Date(item.result.checkedAt).toLocaleString()}` : '待查询')),
                metrics.length ? h('div', { className: 'dshal-overview-metrics' }, metrics.map((metric, index) => h('span', { key: `${metric.key}/${metric.label}/${metric.unit}/${index}`, className: 'dshal-sub' },
                  `${metric.label ?? labels[metric.key] ?? metric.key}：${metric.value === null ? '未设上限' : `${metric.value}${metric.unit ? ` ${metric.unit}` : ''}`}`))) : h('span', { className: 'dshal-sub' }, '无额度缓存'),
                hits.length > 0 && h('span', { className: 'dshal-sub' }, `命中模型：${hits.slice(0, 4).map(model => model.name || model.id).join('、')}${hits.length > 4 ? ` 等 ${hits.length} 个` : ''}`),
                alert && h('span', { className: 'dshal-alert-strong', role: 'status' }, `额度预警：${alert}`),
                failure && h('span', { className: 'dshal-alert', role: 'status' }, failure),
                item.history?.length > 0 && h(HistoryPanel, { metrics: item.history }));
            })),
        hiddenCount > 0 && h('p', { className: 'dshal-sub' }, `另有 ${hiddenCount} 个服务商未匹配当前搜索。`));
    }

    function Route({ provider, plans, settings }) {
      const [draft, setDraft] = useState(empty);
      const [saved, setSaved] = useState(false);
      const [status, setStatus] = useState('');
      const [result, setResult] = useState(null);
      const [trialResult, setTrialResult] = useState(null);
      const [history, setHistory] = useState([]);
      const [failure, setFailure] = useState(null);
      const [alert, setAlert] = useState({ balanceThreshold: null, balanceUnit: '', planPercent: null });
      const [triggered, setTriggered] = useState([]);
      const [alertBusy, setAlertBusy] = useState(false);
      const [alertStatus, setAlertStatus] = useState('');
      const [loading, setLoading] = useState(true);
      const [readError, setReadError] = useState('');
      const [readAttempt, setReadAttempt] = useState(0);
      const [busy, setBusy] = useState(false);
      const [savedQuery, setSavedQuery] = useState(empty);
      const [savedAlert, setSavedAlert] = useState({ balanceThreshold: null, balanceUnit: '', planPercent: null });
      useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setReadError('');
        call('read', { provider: provider.id }, controller.signal).then(({ query, cached, history: savedHistory, alert: savedAlert, triggeredAlerts, failure: lastFailure }) => {
          if (controller.signal.aborted) return;
          setDraft(query ? { ...query, kind: query.kind ?? 'api' } : empty());
          setSavedQuery(query ? { ...query, kind: query.kind ?? 'api' } : empty());
          setSaved(Boolean(query));
          setResult(cached ?? null);
          setHistory(savedHistory ?? []);
          setAlert(savedAlert ?? { balanceThreshold: null, balanceUnit: '', planPercent: null });
          setSavedAlert(savedAlert ?? { balanceThreshold: null, balanceUnit: '', planPercent: null });
          setTriggered(triggeredAlerts ?? []);
          setFailure(lastFailure ?? null);
        }).catch(error => {
          if (!controller.signal.aborted) setReadError(`无法读取配置。${error.message}`);
        }).finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
        return () => controller.abort();
      }, [provider.id, readAttempt]);
      useEffect(() => {
        if (loading || readError || busy) return undefined;
        let requestController;
        const refresh = async () => {
          requestController?.abort();
          const controller = new AbortController();
          requestController = controller;
          try {
            const latest = await call('read', { provider: provider.id }, controller.signal);
            if (controller.signal.aborted) return;
            setResult(latest.cached ?? null);
            setHistory(latest.history ?? []);
            setTriggered(latest.triggeredAlerts ?? []);
            setFailure(latest.failure ?? null);
          } catch {}
        };
        const onUsage = () => { void refresh(); };
        window.addEventListener('dsh-api-limit:usage', onUsage);
        window.addEventListener('dsh-api-limit:settings', onUsage);
        const timer = setInterval(onUsage, 60_000);
        void refresh();
        return () => {
          clearInterval(timer);
          requestController?.abort();
          window.removeEventListener('dsh-api-limit:usage', onUsage);
          window.removeEventListener('dsh-api-limit:settings', onUsage);
        };
      }, [provider.id, loading, readError, busy]);
      async function run(action) {
        setBusy(true);
        setStatus('');
        try {
          const data = await call(action, action === 'save' ? { provider: provider.id, query: draft }
            : action === 'trial' ? { provider: provider.id, query: draft, clientMeta: clientMetaPayload() }
              : action === 'query' ? { provider: provider.id, clientMeta: clientMetaPayload() } : { provider: provider.id });
          if (action === 'query' || action === 'trial') {
            if (data.trial) {
              setTrialResult(data.result);
            } else {
              setResult(data.result);
              setTrialResult(null);
              setHistory(data.history ?? []);
              setTriggered(data.triggeredAlerts ?? []);
              setFailure(null);
              window.dispatchEvent(new CustomEvent('dsh-api-limit:usage'));
            }
            setStatus(data.trial ? '草稿查询成功；配置、缓存和历史均未保存。' : '查询完成。');
          }
          else {
            setDraft(data.query ? { ...data.query, kind: data.query.kind ?? 'api' } : empty());
            setSavedQuery(data.query ? { ...data.query, kind: data.query.kind ?? 'api' } : empty());
            setSaved(Boolean(data.query));
            setTrialResult(null);
            setFailure(null);
            window.dispatchEvent(new CustomEvent('dsh-api-limit:settings'));
            setStatus(action === 'save' ? '已保存。' : '已移除查询配置。');
          }
        } catch (error) {
          setStatus(error.message);
          if (action === 'query') {
            try {
              const latest = await call('read', { provider: provider.id });
              setFailure(latest.failure ?? null);
            } catch {}
            window.dispatchEvent(new CustomEvent('dsh-api-limit:usage'));
          }
        } finally {
          setBusy(false);
        }
      }
      const set = key => value => setDraft(current => ({ ...current, [key]: value }));
      const [secret, setSecret] = useState('');
      const [credential, setCredential] = useState(null);
      const [credentialStatus, setCredentialStatus] = useState('');
      const [openDesignAuth, setOpenDesignAuth] = useState(null);
      const [openDesignAuthAttempt, setOpenDesignAuthAttempt] = useState(0);
      const probingOpenDesign = draft.kind === 'plan' && draft.preset === 'openDesign';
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
      useEffect(() => {
        if (!probingOpenDesign) {
          setOpenDesignAuth(null);
          return undefined;
        }
        const controller = new AbortController();
        setOpenDesignAuth(null);
        call('openDesignAuth', {}, controller.signal)
          .then(data => {
            if (!controller.signal.aborted) setOpenDesignAuth(data.auth ?? { available: false });
          })
          .catch(() => {
            if (!controller.signal.aborted) setOpenDesignAuth({ available: false, failed: true });
          });
        return () => controller.abort();
      }, [probingOpenDesign, openDesignAuthAttempt]);
      async function submitCredential(op) {
        setCredentialStatus('');
        try {
          const targetRef = requiresControlKey && !draft.ref ? OPEN_DESIGN_DEFAULT_REF : draft.ref;
          const data = await call('credential', { op, ref: targetRef, value: op === 'save' ? secret : undefined });
          if (requiresControlKey && !draft.ref) setDraft(current => ({ ...current, ref: targetRef }));
          setCredential(data.credential);
          if (op === 'save') setSecret('');
          setCredentialStatus(op === 'save' ? '已保存到 DSH 凭据。' : '已清除该凭据。');
        } catch (error) {
          setCredentialStatus(error.message);
        }
      }
      async function saveAlert() {
        setAlertBusy(true);
        setAlertStatus('');
        try {
          const data = await call('saveAlert', { provider: provider.id, alert: {
            balanceThreshold: alert.balanceThreshold === '' ? null : alert.balanceThreshold,
            balanceUnit: alert.balanceUnit ?? '',
            planPercent: alert.planPercent === '' ? null : alert.planPercent,
          } });
          setAlert(data.alert);
          setSavedAlert(data.alert);
          setTriggered(data.triggeredAlerts ?? []);
          setAlertStatus('预警已保存。');
          window.dispatchEvent(new CustomEvent('dsh-api-limit:settings'));
        } catch (error) {
          setAlertStatus(error.message);
        } finally {
          setAlertBusy(false);
        }
      }
      const mode = draft.kind ?? 'api';
      const plan = plans.find(item => item.id === draft.preset);
      const templateMode = ['general', 'newapi', 'sub2api'].includes(draft.preset);
      const category = groups.find(item => item.items.includes(draft.preset))?.id ?? 'official';
      const reuseRefs = provider.refs ?? [];
      const requiresControlKey = mode === 'plan' && plan?.auth === 'controlKey';
      const isHostAccount = mode === 'api' && draft.preset === 'deepseekAccount';
      const planNoCredential = mode === 'plan' && Boolean(plan?.noCredential);
      const hideKeyBlock = requiresControlKey || isHostAccount || planNoCredential;
      const usesOwnKey = requiresControlKey || Boolean(draft.ref);
      const queryDirty = !loading && !stableEqual({ ...draft, kind: draft.kind ?? 'api' }, savedQuery);
      const alertDirty = !loading && alertKey(alert) !== alertKey(savedAlert);
      useUnsavedGuard(queryDirty || alertDirty);
      const switchMode = kind => setDraft(current => ({
        ...current, kind, preset: kind === 'plan' ? (plans[0]?.id ?? 'kimi') : 'deepseek', auth: 'bearer',
        url: '', userId: '', unit: '', paths: {}, workspaceId: '', queryParam: '', arkExecutable: '', arkProfile: '',
      }));
      const displayResult = trialResult ?? result;
      const hasStoredControlKey = Boolean(credential?.configured);
      const controlKeySummary = hasStoredControlKey
        ? 'DSH 中已保存控制面密钥（优先使用）'
        : openDesignAuth === null
          ? '正在检测 Vela CLI 登录…'
          : openDesignAuth.available
            ? openDesignAuth.source === 'environment'
              ? '已检测到环境变量 VELA_CONTROL_KEY'
              : `已检测到官方 Vela CLI 登录（${openDesignAuth.profile}）`
            : openDesignAuth.failed
              ? '未能检测 Vela CLI 登录'
              : '未检测到 Vela CLI 登录或控制面密钥';
      return h('div', { className: 'dshal-route', 'aria-busy': busy || loading },
        readError && h('div', { className: 'dshal-actions' },
          h('p', { role: 'alert', className: 'dshal-alert' }, readError),
          h('button', { type: 'button', disabled: loading, className: 'dshal-btn', onClick: () => setReadAttempt(value => value + 1) }, '重新读取配置')),
        h('form', { onSubmit: event => { event.preventDefault(); void run('save'); } },
          h('fieldset', { disabled: loading || busy || Boolean(readError), className: 'dshal-fieldset' },
            h('div', { className: 'dshal-head' },
              h('div', { className: 'dshal-head-text' },
                h('h3', { className: 'dshal-title' }, provider.name),
                h('span', { className: 'dshal-mono' }, provider.id)),
              h('span', { className: 'dshal-count', 'data-on': saved }, saved ? '已配置' : '未配置')),
            queryDirty && dirtyBanner('dshal-route-dirty', '查询配置', '保存'),
            h('div', { className: 'dshal-field' },
              h('span', { className: 'dshal-label' }, '查询方式'),
              chips([{ id: 'api', label: 'API 余额接口' }, { id: 'plan', label: 'Token Plan 额度' }, { id: 'script', label: '自定义脚本' }], mode, switchMode)),
            mode === 'api' && h('div', { className: 'dshal-field' },
              h('span', { className: 'dshal-label' }, '接口分类'),
              chips(groups, category, id => setDraft(current => {
                const first = groups.find(item => item.id === id).items[0];
                return {
                  ...current, preset: first,
                  auth: first === 'deepseekAccount' ? 'none' : first === 'custom' ? (current.auth === 'none' ? 'bearer' : current.auth) : 'bearer',
                  ref: first === 'deepseekAccount' ? '' : current.ref,
                };
              }))),
            mode === 'api' && field('查询接口', draft.preset,
              value => setDraft(current => ({
                ...current, preset: value,
                auth: value === 'deepseekAccount' ? 'none' : value === 'custom' ? (current.preset === 'deepseekAccount' ? 'bearer' : current.auth) : 'bearer',
                ref: value === 'deepseekAccount' ? '' : current.ref,
              })),
              Object.fromEntries((groups.find(item => item.id === category)?.items ?? []).map(id => [id, presets[id]]))),
            mode === 'plan' && field('Token Plan 供应商', draft.preset, preset => setDraft(current => selectPlanPreset(current, preset)), Object.fromEntries(plans.map(({ id, label }) => [id, label]))),
            mode === 'plan' && plan?.needsUrl && field(draft.preset === 'volcengine' ? '额度查询地址（含 /api/plan 路径）' : '该供应商的 API Base URL', draft.url ?? '', set('url'), null, { required: true, placeholder: 'https://…' }),
            mode === 'plan' && plan?.needsIds && field('组织 ID（bigmodel-organization）', draft.orgId ?? '', set('orgId'), null, { required: true, maxLength: 128, placeholder: '团队组织 ID' }),
            mode === 'plan' && plan?.needsIds && field('项目 ID（bigmodel-project）', draft.projectId ?? '', set('projectId'), null, { required: true, maxLength: 128, placeholder: '团队项目 ID' }),
            mode === 'plan' && plan?.needsWorkspace && field('工作区 ID（可选，留空自动选择默认工作区）', draft.workspaceId ?? '', set('workspaceId'), null, { maxLength: 128, placeholder: '留空自动获取，或填写 OpenDesign 工作区 ID' }),
            mode === 'api' && draft.preset === 'custom' && field('接口地址', draft.url ?? '', set('url'), null, { required: true, placeholder: 'https://…' }),
            mode === 'api' && draft.preset === 'custom' && field('认证方式', draft.auth, auth => setDraft(current => ({
              ...current, auth, ref: auth === 'none' ? '' : current.ref,
              queryParam: auth === 'query' ? (current.queryParam || 'key') : current.queryParam,
            })), { bearer: 'Bearer', raw: 'Authorization 原值', 'x-api-key': 'X-API-Key', query: 'URL 查询参数', none: '无需认证' }),
            mode === 'api' && draft.preset === 'custom' && draft.auth === 'query'
              && field('查询参数名', draft.queryParam ?? 'key', set('queryParam'), null, { required: true, maxLength: 64, placeholder: 'key' }),
            mode === 'api' && draft.preset === 'custom' && draft.auth === 'query'
              && h('p', { className: 'dshal-sub' }, '查询时才会把密钥注入 URL 参数；接口地址本身不能带查询参数。若支持请求头认证，优先使用请求头。'),
            mode === 'api' && templateMode && field('接口基址（Base URL）', draft.url ?? '', set('url'), null, { placeholder: '粘贴 https://…/v1/chat/completions，或留空复用服务商地址' }),
            mode === 'api' && templateMode && h('p', { className: 'dshal-sub' }, draft.url?.trim()
              ? '已填写基址，保存后按此地址查询。'
              : provider.reuseUrl
                ? `留空将复用该服务商在 DSH 设置里配置的请求地址：${provider.reuseUrl}`
                : '该服务商在 DSH 设置里没有可读的请求地址，请填写基址后再保存。'),
            mode === 'api' && draft.preset === 'newapi' && field('New API 用户 ID（New-Api-User）', draft.userId ?? '', set('userId'), null, { required: true, maxLength: 20, placeholder: '数字 ID，例如 1' }),
            !hideKeyBlock && (mode === 'plan' || mode === 'script' || draft.auth !== 'none') && h('div', { className: 'dshal-switchrow' },
              h('div', null,
                h('strong', null, '使用新的密钥'),
                h('p', null, '不勾选则复用该服务商现有的 DSH 密钥。')),
              h(Toggle, {
                checked: usesOwnKey, label: '使用新的密钥',
                onChange: value => setDraft(current => ({ ...current, ref: value ? (current.ref || reuseRefs[0] || '') : '' })),
              })),
            !hideKeyBlock && (mode === 'plan' || mode === 'script' || draft.auth !== 'none') && h('p', { className: 'dshal-sub' }, reuseRefs.length > 0
              ? `可复用的凭据：${reuseRefs.join(' 或 ')}`
              : '该服务商没有声明可复用的环境密钥，请勾选「使用新的密钥」并填写凭据引用名。'),
            (mode === 'plan' || mode === 'script' || draft.auth !== 'none') && usesOwnKey && !hideKeyBlock && field('DSH 凭据引用名', draft.ref, set('ref'), null, { required: true, placeholder: mode === 'plan' ? '保存该供应商 API Key 的凭据名' : '例如 DEEPSEEK_API_KEY' }),
            (mode === 'plan' || mode === 'script' || draft.auth !== 'none') && usesOwnKey && h('div', { className: 'dshal-cred' },
              h('div', { className: 'dshal-credhead' },
                h('span', { className: 'dshal-check' }, requiresControlKey ? controlKeySummary : credential?.configured ? '凭据已配置' : '凭据未配置'),
                credential?.masked && h('code', { className: 'dshal-mono' }, credential.masked)),
              h('div', { className: 'dshal-credrow' },
                field(requiresControlKey ? '控制面密钥（可选，手动保存到 DSH）' : '密钥（直接写入 DSH 凭据）', secret, setSecret, null, { type: 'password', autoComplete: 'off' }),
                h('div', { className: 'dshal-credbtns' },
                  h('button', { type: 'button', disabled: !secret, className: 'dshal-btn', onClick: () => void submitCredential('save') }, '保存密钥'),
                  credential?.configured && h('button', { type: 'button', className: 'dshal-btn dshal-btn-text', onClick: () => void submitCredential('forget') }, '清除密钥'))),
              credentialStatus && h('p', { role: 'status', className: 'dshal-sub', 'data-tone': statusTone(credentialStatus) }, credentialStatus)),
            requiresControlKey && h('button', { type: 'button', disabled: openDesignAuth === null, className: 'dshal-btn dshal-btn-text', onClick: () => setOpenDesignAuthAttempt(value => value + 1) }, '重新检测 Vela CLI 登录'),
            mode === 'plan' && draft.preset === 'volcengine' && h('p', { className: 'dshal-hint' }, '火山方舟需勾选「使用新的密钥」并填写「AccessKeyID:AccessKeySecret」形式的账号级凭据。'),
            mode === 'plan' && draft.preset === 'zhipu' && h('p', { className: 'dshal-hint' }, '智谱查询接口使用裸 API Key（非 Bearer）。'),
            mode === 'plan' && draft.preset === 'zai' && h('p', { className: 'dshal-hint' }, 'Z.ai 国际站使用 api.z.ai，发送裸 API Key（非 Bearer），请在凭据中配置 ZAI_API_KEY 或勾选「使用新的密钥」。'),
            mode === 'plan' && plan?.needsArk && h('div', { className: 'dshal-fieldset' },
              field('arkcli 原生可执行文件绝对路径', draft.arkExecutable ?? '', set('arkExecutable'), null, { required: true, maxLength: 4096, placeholder: '例如 E:\\tools\\arkcli.exe（勿填 .cmd 或 .js 包装器）' }),
              field('Ark CLI profile 名称', draft.arkProfile ?? '', set('arkProfile'), null, { required: true, maxLength: 64, placeholder: 'personal-coding' }),
              h('p', { className: 'dshal-sub' }, '请先安装并登录官方 Ark CLI，确认 arkcli usage plan --product coding-plan --profile <名称> --format json 可用。插件只读查询个人 coding-plan，不读取 CLI 认证文件、不自动登录或切换 profile，并以非交互方式执行原生二进制。')),
            mode === 'plan' && plan?.oauth && h(QianwenConnect),
            mode === 'plan' && draft.preset === 'hostCredits' && h('p', { className: 'dshal-hint' }, '读取宿主中已挂载的 CreditBalance 服务（由账号池插件提供）的积分包剩余比例与到期时间，不读取 AK/SK。宿主没有该服务时会明确提示不支持，不会显示 0 额度。'),
            isHostAccount && h('p', { className: 'dshal-hint' }, '通过宿主官方账户服务查询已登录 DeepSeek 账号的余额（无需 API Key）。CNY 与 USD 分开显示、充值与赠送分开显示；不参与后台定时轮询，点击「立即查询已保存配置」或侧边栏刷新时查询。未登录时会明确提示未登录。'),
            mode === 'plan' && draft.preset === 'zhipuTeam' && h('p', { className: 'dshal-hint' }, '团队版会发送 bigmodel-organization、bigmodel-project 两个请求头，并在地址后追加 ?type=2。'),
            mode === 'plan' && draft.preset === 'zenmux' && h('p', { className: 'dshal-hint' }, 'ZenMux 直接查询你填写的 Base URL。'),
            mode === 'plan' && draft.preset === 'openDesign' && h('div', { className: 'dshal-hint' },
              h('p', null, '无需手动复制密钥：插件会自动复用本机官方 Vela CLI 的登录状态（已有 OpenDesign 官方登录也可识别），也支持环境变量 VELA_CONTROL_KEY；DSH 中保存的密钥优先。'),
              h('p', null, '第一次使用请安装官方 CLI：', h('code', { className: 'dshal-mono' }, 'npm install -g @powerformer/vela-cli'), '，再运行 ', h('code', { className: 'dshal-mono' }, 'vela login'), '。'),
              h('p', null, '无法自动检测时，可在下方手动保存控制面密钥；不能复用推理 API Key。工作区 ID 留空时自动选择默认工作区（优先个人工作区，其次首个可用工作区）。')),
            mode === 'plan' && !plan?.noCredential && draft.preset !== 'zenmux' && draft.preset !== 'volcengine' && draft.preset !== 'openDesign' && h('p', { className: 'dshal-hint' }, '使用该供应商的 API Key 与官方地址查询套餐额度。'),
            mode === 'script' && h(ScriptFields, { draft, set, setDraft }),
            mode === 'api' && draft.preset === 'openrouterCredits' && h('p', { className: 'dshal-hint' }, '此接口需要 OpenRouter 管理密钥。'),
            mode === 'api' && draft.preset === 'general' && h('p', { className: 'dshal-hint' }, '请求基址 + /user/balance，读取响应中的 balance；进度条按 USD 显示。'),
            mode === 'api' && draft.preset === 'newapi' && h('p', { className: 'dshal-hint' }, '请求基址 + /api/user/self，额度按 1 USD = 500000 quota 换算；用户 ID 取自 New API 后台的账号 ID。'),
            mode === 'api' && draft.preset === 'sub2api' && h('p', { className: 'dshal-hint' }, '自动去掉基址末尾的 /v1 后请求 /v1/usage；订阅不限量（remaining 为 -1）时不显示剩余额度。'),
            mode === 'api' && draft.preset === 'custom' && field('单位', draft.unit ?? '', set('unit'), null, { maxLength: 24 }),
            mode === 'api' && draft.preset === 'custom' && ['balance', 'remaining', 'limit', 'used'].map(key => field(`${labels[key]}字段`, draft.paths?.[key] ?? '', value => setDraft(current => ({ ...current, paths: { ...current.paths, [key]: value } })), null, { placeholder: `/data/${key}`, maxLength: 180 })),
            h('div', { className: 'dshal-fieldset' },
              alertDirty && dirtyBanner('dshal-alert-dirty', '额度阈值预警', '保存预警'),
              h('div', { className: 'dshal-field' },
                h('strong', null, '额度阈值预警'),
                h('p', { className: 'dshal-sub' }, '达到条件时在总览与当前服务商额度行显示提示；不会发送系统通知。单位按完全相同的字符串匹配。')),
              h('div', { className: 'dshal-grid2' },
                field('余额 / 剩余额度阈值（留空关闭）', alert.balanceThreshold ?? '', value => setAlert(current => ({ ...current, balanceThreshold: value })), null, { type: 'number', min: 0, step: 'any' }),
                field('单位（精确匹配；留空只匹配无单位指标）', alert.balanceUnit ?? '', value => setAlert(current => ({ ...current, balanceUnit: value })), null, { maxLength: 24 }),
                field('计划剩余比例阈值 %（留空关闭）', alert.planPercent ?? '', value => setAlert(current => ({ ...current, planPercent: value })), null, { type: 'number', min: 0, max: 100, step: 'any' })),
              h('div', { className: 'dshal-actions' },
                h('button', {
                  type: 'button', disabled: alertBusy || busy || loading,
                  className: `dshal-btn${alertDirty ? ' dshal-dirty-save' : ''}`,
                  'data-dirty': alertDirty ? 'true' : 'false',
                  'aria-describedby': alertDirty ? 'dshal-alert-dirty' : undefined,
                  onClick: () => void saveAlert(),
                }, alertBusy ? '保存预警中…' : alertDirty ? '保存预警（有未保存改动）' : '保存预警'),
                h('p', { role: 'status', className: 'dshal-status', 'data-tone': statusTone(alertStatus) }, alertStatus))),
            h('div', { className: 'dshal-actions' },
              h('button', {
                type: 'submit',
                className: `dshal-btn dshal-btn-primary${queryDirty ? ' dshal-dirty-save' : ''}`,
                'data-dirty': queryDirty ? 'true' : 'false',
                'aria-describedby': queryDirty ? 'dshal-route-dirty' : undefined,
              }, busy ? '保存中…' : queryDirty ? '保存（有未保存改动）' : '保存'),
              h('button', { type: 'button', disabled: !saved || !settings.enabled || busy || loading, className: 'dshal-btn', onClick: () => void run('query') }, '立即查询已保存配置'),
              h('button', { type: 'button', disabled: !settings.enabled || busy || loading, className: 'dshal-btn', onClick: () => void run('trial') }, '试运行草稿'),
              saved && h('button', { type: 'button', className: 'dshal-btn dshal-btn-text dshal-btn-danger', onClick: () => void run('remove') }, '移除配置'),
              h('p', { role: 'status', className: 'dshal-status', 'data-tone': statusTone(status) },
                status || (busy ? '处理中…' : loading ? '正在读取配置…' : !settings.enabled ? '用量查询已关闭；可继续编辑配置与预警，启用后才能查询。' : '')),
            h('p', { className: 'dshal-sub' }, '试运行会发起真实请求，但不保存草稿配置、最新缓存或历史快照。')))),
        failure && !displayResult && h('p', { className: 'dshal-alert', role: 'status' }, `最近一次正式查询失败（${failure.code}，${new Date(failure.at).toLocaleString()}），尚无成功缓存。`),
        displayResult && h('div', { className: 'dshal-result' },
          trialResult && h('p', { className: 'dshal-status', role: 'status', 'data-tone': 'warn' }, '试运行预览（未保存）；以下结果不会更新历史、预警或额度缓存。'),
          !trialResult && failure && h('p', { className: 'dshal-alert', role: 'status' }, `最近一次正式查询失败（${failure.code}，${new Date(failure.at).toLocaleString()}）；以下仍为上次成功结果。`),
          !trialResult && triggered.length > 0 && h('div', { className: 'dshal-alert-strong', role: 'status' }, `额度预警：${triggered.map(item => `${item.label} ${item.value}${item.unit} ≤ ${item.threshold}${item.unit}`).join('；')}`),
          (displayResult.metrics ?? []).length > 0 && h('dl', { className: 'dshal-metrics' }, (displayResult.metrics ?? []).map(item => h('div', { key: `${item.key}/${item.label ?? ''}/${item.unit}`, className: 'dshal-metric' },
            h('dt', null, item.label ?? `${item.scope === 'account' ? '账户 · ' : item.scope === 'key' ? '密钥 · ' : ''}${labels[item.key] ?? item.key}`),
            h('dd', null, item.value === null ? '未设上限' : `${item.value}${item.unit ? ` ${item.unit}` : ''}`)))),
          displayResult.available === false && h('p', { className: 'dshal-status', 'data-tone': 'warn' }, '服务商报告账户余额不可用。'),
          (displayResult.metrics ?? []).length === 0 && h('p', { className: 'dshal-status', 'data-tone': 'warn' }, '服务商未返回额度明细。'),
          h('div', { className: 'dshal-meta' },
            displayResult.resetAt && h('span', null, `${Date.parse(displayResult.resetAt) > Date.now() ? '下次重置' : '重置时间'} ${new Date(displayResult.resetAt).toLocaleString()}（${formatResetCountdown(displayResult.resetAt)}）`),
            h('span', null, `查询于 ${new Date(displayResult.checkedAt).toLocaleString()}`)),
          !trialResult && history.length > 0 && h(HistoryPanel, { metrics: history })));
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

    function formatMetricValue(metric) {
      if (metric.value === null) return '未设上限';
      if (!metric.unit) return `${metric.value}`;
      return metric.unit === '%' ? `${metric.value}%` : `${metric.value} ${metric.unit}`;
    }

    function metricLabel(metric) {
      const scope = metric.scope === 'account' ? '账户 · ' : metric.scope === 'key' ? '密钥 · ' : '';
      return metric.label ?? `${scope}${labels[metric.key] ?? metric.key}`;
    }

    function cardMetrics(result, fields) {
      if (!result || !Array.isArray(result.metrics)) return [];
      const allowed = new Set(Array.isArray(fields) ? fields : fieldOrder);
      const entries = [];
      for (const metric of result.metrics) {
        const bucket = bucketOf(metric);
        if (!allowed.has(bucket)) continue;
        entries.push({
          bucket,
          label: metricLabel(metric),
          value: formatMetricValue(metric),
        });
      }
      return entries;
    }

    function cardRings(result, fields) {
      if (!result || !Array.isArray(result.metrics)) return { rings: [], rows: [] };
      const allowed = new Set(Array.isArray(fields) ? fields : fieldOrder);
      const rings = [];
      const pending = [];
      result.metrics.forEach((metric, order) => {
        const bucket = bucketOf(metric);
        if (!allowed.has(bucket)) return;
        const label = metricLabel(metric);
        const value = formatMetricValue(metric);
        if (metric.unit === '%' && Number.isFinite(metric.value)) {
          rings.push({
            order, bucket, label, value: `${Number(metric.value.toFixed(2))}%`,
            percent: Math.max(0, Math.min(100, metric.value)),
          });
          return;
        }
        pending.push({ metric, bucket, label, value, order });
      });
      const groups = new Map();
      for (const entry of pending) {
        const { metric } = entry;
        if (typeof metric.value !== 'number' || !Number.isFinite(metric.value) || !metric.unit || metric.unit === '%') continue;
        const key = `${entry.bucket}\u0000${metric.unit}\u0000${metric.scope ?? ''}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(entry);
      }
      const consumed = new Set();
      for (const group of groups.values()) {
        const match = key => {
          const found = group.filter(entry => entry.metric.key === key);
          return found.length === 1 ? found[0] : null;
        };
        const remaining = match('remaining');
        const limit = match('limit');
        const used = match('used');
        const balance = match('balance');
        const purchased = match('purchased');
        let participants = [];
        let percent = null;
        let label = '';
        let order = Infinity;
        if (remaining && limit && limit.metric.value > 0) {
          participants = [remaining, limit, ...(used ? [used] : [])];
          percent = remaining.metric.value / limit.metric.value * 100;
          label = remaining.label;
          order = remaining.order;
        } else if (used && limit && limit.metric.value > 0) {
          participants = [used, limit];
          percent = (limit.metric.value - used.metric.value) / limit.metric.value * 100;
          label = metricLabel({ key: 'remaining', scope: used.metric.scope });
          order = Math.min(used.order, limit.order);
        } else if (balance && used && balance.metric.value + used.metric.value > 0) {
          participants = [balance, used, ...(purchased ? [purchased] : [])];
          percent = balance.metric.value / (balance.metric.value + used.metric.value) * 100;
          label = balance.label;
          order = Math.min(balance.order, used.order);
        }
        if (percent !== null && Number.isFinite(percent)) {
          participants.forEach(entry => consumed.add(entry));
          rings.push({
            order, bucket: participants[0].bucket, label,
            value: `${Number(percent.toFixed(2))}%`,
            percent: Math.max(0, Math.min(100, percent)),
          });
        }
      }
      rings.sort((left, right) => left.order - right.order);
      return {
        rings: rings.map(({ bucket, label, value, percent }) => ({ bucket, label, value, percent })),
        rows: pending.filter(entry => !consumed.has(entry)).map(({ bucket, label, value }) => ({ bucket, label, value })),
      };
    }

    function detail(result) {
      if (!result) return '尚未查询。';
      const lines = result.metrics.map(item => `${item.label ?? labels[item.key] ?? item.key}：${item.value === null ? '未设上限' : `${item.value}${item.unit ? ` ${item.unit}` : ''}`}`);
      return lines.length > 0 ? lines.join('；') : '服务商未返回额度明细。';
    }

    function dockLabel(item, fields, busy = false) {
      const showName = !Array.isArray(fields) || fields.includes('name');
      const summary = barText(item, fields);
      const named = showName ? summary : `${item.name ?? ''} ${summary}`.trim();
      const details = detail(item.result).replace(/。$/, '');
      const alerts = alertText(item.triggeredAlerts);
      return `${named}。${details}。${alerts ? `额度预警：${alerts}。` : ''}${item.failure ? '最近查询失败，保留上次成功结果。' : ''}${busy ? '正在刷新额度。' : '按回车或点击刷新额度。'}`;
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

    function dockEntries({ active, unknownService, items, showUnconfigured, onlyCurrentProvider = false }) {
      if (onlyCurrentProvider && unknownService) return [];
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

    const providerFilters = [
      { id: 'all', label: '全部' },
      { id: 'enabled', label: '已开启' },
      { id: 'disabled', label: '未开启' },
      { id: 'models', label: '有模型目录' },
    ];

    function normalizeQueryText(value) {
      return String(value ?? '').trim().toLowerCase();
    }

    function providerMatches(item, query) {
      const needle = normalizeQueryText(query);
      if (!needle) return true;
      // 服务商目录用 id，总览的已配置项用 provider 作为标识；两种形状都要能按 ID 搜到。
      const haystacks = [item?.name, item?.id, item?.provider];
      for (const model of item?.models ?? []) {
        haystacks.push(model?.id, model?.name);
      }
      return haystacks.some(value => normalizeQueryText(value).includes(needle));
    }

    function filterProviders(providers, { query = '', filter = 'all' } = {}) {
      const list = Array.isArray(providers) ? providers : [];
      return list.filter(item => {
        if (!providerMatches(item, query)) return false;
        if (filter === 'enabled') return Boolean(item?.enabled);
        if (filter === 'disabled') return !item?.enabled;
        if (filter === 'models') return (item?.models?.length ?? 0) > 0;
        return true;
      });
    }

    function providerModelHits(item, query) {
      const needle = normalizeQueryText(query);
      if (!needle) return [];
      return (item?.models ?? []).filter(model => (
        normalizeQueryText(model?.id).includes(needle) || normalizeQueryText(model?.name).includes(needle)
      ));
    }

    function modelStateText(item) {
      const state = item?.modelState;
      if (state === 'failed') return '模型目录读取失败';
      if (state === 'loading') return '正在读取模型目录';
      if (state === 'unsupported') return '该宿主未提供模型目录';
      if (state === 'empty') return '该服务商未公布模型';
      const count = item?.modelCount ?? item?.models?.length ?? 0;
      return count > 0 ? `${count} 个模型` : '模型目录未知';
    }

    /**
     * 解析当前主视图会话 id。0.4.0-rc.2 起 `conversation.input.dock` 的 owner data 为
     * `{ session, input }`，而 `conversation.composer.dock` 仍没有 owner props；槽组件
     * 优先使用 props 中的 sessionId / session.sessionId，其次按官方 uiSession 同一口径取
     * `sessions.list` 快照里 `retainedBy.mainView > 0` 的会话，最后保留旧宿主 `current` 兜底。
     */
    function readCurrentSessionId() {
      if (!pluginContext || typeof pluginContext.get !== 'function') return null;
      try {
        const sessions = pluginContext.get('sessions');
        const snapshot = sessions?.list?.getSnapshot?.();
        if (!snapshot) return null;
        const rows = snapshot.byId ?? {};
        for (const [key, row] of Object.entries(rows)) {
          if ((row?.retainedBy?.mainView ?? 0) > 0) return row?.id || key;
        }
        if (typeof snapshot.current === 'string' && snapshot.current) return snapshot.current;
      } catch {
        return null;
      }
      return null;
    }

    function sessionIdFromProps(props) {
      const direct = props?.sessionId;
      if (typeof direct === 'string' && direct) return direct;
      const nested = props?.session?.sessionId;
      return typeof nested === 'string' && nested ? nested : null;
    }

    function readSessionTitleMap() {
      const titles = new Map();
      if (!pluginContext || typeof pluginContext.get !== 'function') return titles;
      try {
        const snapshot = pluginContext.get('sessions')?.list?.getSnapshot?.();
        const rows = snapshot?.byId ?? {};
        for (const [key, row] of Object.entries(rows)) {
          const id = typeof row?.id === 'string' && row.id ? row.id : key;
          const title = typeof row?.title === 'string' ? row.title.trim() : '';
          if (title && title !== id) titles.set(id, title);
        }
      } catch {
        return titles;
      }
      return titles;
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
      const [sessionId, setSessionId] = useState(() => sessionIdFromProps(props) ?? readCurrentSessionId());
      const [state, setState] = useState(null);
      const [status, setStatus] = useState('');
      const [busy, setBusy] = useState(false);
      const [active, setActive] = useState('');
      const [unknownService, setUnknownService] = useState(false);
      const scheme = useScheme();
      const [collapsedCards, setCollapsedCards] = useState(() => readCollapsedCards());
      const [usageTick, setUsageTick] = useState(0);
      useEffect(() => {
        if (props?.surface === 'sidebar') writeCollapsedCards(collapsedCards);
      }, [collapsedCards, props?.surface]);
      ensureStyles();
      useEffect(() => {
        const fromProps = sessionIdFromProps(props);
        if (fromProps) { setSessionId(fromProps); return () => {}; }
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
      }, [props?.sessionId, props?.session?.sessionId]);
      useEffect(() => {
        let alive = true;
        let unsubscribe = () => {};
        setActive('');
        setUnknownService(false);
        try {
          const directory = readActiveProvider(sessionId);
          if (!directory) { setUnknownService(true); return () => {}; }
          const applySelection = selection => {
            if (!alive) return;
            const provider = selection?.provider;
            setActive(typeof provider === 'string' && provider ? provider : '');
            setUnknownService(false);
          };
          const store = directory.store;
          if (!store || typeof store.getSnapshot !== 'function' || typeof store.subscribe !== 'function') {
            setUnknownService(true);
            return () => { alive = false; };
          }
          applySelection(store.getSnapshot()?.current);
          unsubscribe = store.subscribe(() => applySelection(store.getSnapshot()?.current));
          if (typeof directory.load === 'function') {
            Promise.resolve(directory.load()).then(
              response => {
                const selection = response && typeof response === 'object' && 'current' in response
                  ? response.current
                  : response?.value?.current;
                if (selection !== undefined) applySelection(selection);
              },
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
          .then(data => {
            if (!alive) return;
            syncSidebarVisibility(data.settings);
            setState(data);
          })
          .catch(error => { if (alive && !controller.signal.aborted) setStatus(error.message); });
        void load();
        const onSettings = () => { void load(); };
        const onUsage = () => { void load(); };
        if (typeof window !== 'undefined') window.addEventListener('dsh-api-limit:settings', onSettings);
        if (typeof window !== 'undefined') window.addEventListener('dsh-api-limit:usage', onUsage);
        const timer = setInterval(() => { void load(); }, 60_000);
        return () => {
          alive = false;
          clearInterval(timer);
          controller.abort();
          if (typeof window !== 'undefined') window.removeEventListener('dsh-api-limit:settings', onSettings);
          if (typeof window !== 'undefined') window.removeEventListener('dsh-api-limit:usage', onUsage);
        };
      }, [usageTick]);
      if (!state?.enabled) return null;
      if (state.settings?.dockPosition === 'sidebar' && props?.surface !== 'sidebar') return null;
      if (state.settings?.dockPosition !== 'sidebar' && props?.surface === 'sidebar') return null;
      const sidebar = props?.surface === 'sidebar';
      const items = state.items ?? [];
      const entries = dockEntries({
        active, unknownService, items, showUnconfigured: state.settings?.showUnconfigured !== false,
        onlyCurrentProvider: sidebar && state.settings?.sidebarCurrentProviderOnly === true,
      });
      const usageBrief = state.usageBrief;
      const showUsage = state.settings?.showUsagePill !== false && Boolean(usageBrief)
        && (((Number(usageBrief.today?.calls) || 0) > 0) || Boolean(usageBrief.last));
      if (entries.length === 0 && !showUsage) return null;
      async function refreshOne(provider) {
        if (busy) return;
        setBusy(true);
        setStatus('');
        try {
          const { result, history, triggeredAlerts } = await call('query', { provider });
          setState(current => current && ({
            ...current,
            items: current.items.map(item => (item.provider === provider
              ? { ...item, kind: result.kind, preset: result.preset, result, history, triggeredAlerts, failure: null }
              : item)),
          }));
        } catch (error) {
          setStatus(error.message);
            try {
              const latest = await call('overview', {});
              syncSidebarVisibility(latest.settings);
              setState(latest);
            } catch {}
        } finally {
          setBusy(false);
          window.dispatchEvent(new CustomEvent('dsh-api-limit:usage'));
        }
      }
      const surface = props?.surface === 'input' ? 'input' : sidebar ? 'sidebar' : 'composer';
      const fields = state.settings?.display?.fields;
      const cardStyle = state.settings?.cardStyle === 'rings' ? 'rings' : 'list';
      const refreshUsage = () => setUsageTick(value => value + 1);
      return h('div', {
        className: `dshal dshal-dock${sidebar ? ' dshal-sidebar-dock' : ''}`, 'data-scheme': scheme,
        'data-dshal-surface': surface, role: 'group',
        'aria-label': '模型 API 额度快捷查看', 'aria-busy': busy,
      },
        entries.map(entry => {
          if (entry.kind === 'hint') {
            return h('span', {
              key: 'hint', className: `dshal-dock-hint${sidebar ? ' dshal-dock-card-empty' : ''}`,
            }, '未开启余额查询');
          }
          const alerts = alertText(entry.item.triggeredAlerts);
          const title = `${detail(entry.item.result)}${alerts ? ` · 额度预警：${alerts}` : ''}`;
          const action = () => { if (!busy) void refreshOne(entry.item.provider); };
          if (sidebar) {
            const { showName, placeholder } = chipView(entry.item, fields);
            const card = cardStyle === 'rings'
              ? cardRings(entry.item.result, fields)
              : { rings: [], rows: cardMetrics(entry.item.result, fields) };
            const collapsed = Boolean(collapsedCards[entry.item.provider]);
            return h('div', {
              key: entry.item.provider, className: 'dshal-dock-card-wrap',
              'data-collapsed': collapsed ? 'true' : 'false',
            },
              h('button', {
                type: 'button', className: 'dshal-dock-card', title,
                'aria-label': dockLabel(entry.item, fields, busy),
                'aria-busy': busy ? 'true' : undefined,
                'aria-disabled': busy ? 'true' : undefined,
                onClick: action,
              },
                h('span', { className: 'dshal-dock-card-head' },
                  (showName || collapsed) && h('span', { className: 'dshal-dock-name' }, entry.item.name),
                  alerts && h('span', { className: 'dshal-dock-alert', 'aria-hidden': 'true' }, '⚠ 额度预警')),
                !collapsed && card.rings.length > 0 && h('span', { className: 'dshal-dock-card-rings' },
                  card.rings.map((ring, index) => h('span', {
                    key: `${entry.item.provider}-ring-${index}`, className: 'dshal-dock-ring',
                  },
                    h('span', { className: 'dshal-dock-ring-visual', 'aria-hidden': 'true' },
                      h('svg', { viewBox: '0 0 44 44', focusable: 'false' },
                        h('circle', {
                          className: 'dshal-dock-ring-track', cx: 22, cy: 22, r: 18, fill: 'none', strokeWidth: 4,
                        }),
                        ring.percent > 0 && h('circle', {
                          className: 'dshal-dock-ring-value', cx: 22, cy: 22, r: 18, fill: 'none', strokeWidth: 4,
                          pathLength: 100, strokeDasharray: `${ring.percent} 100`, transform: 'rotate(-90 22 22)',
                        })),
                      h('span', { className: 'dshal-dock-ring-number' }, ring.value)),
                    h('span', { className: 'dshal-dock-ring-label' }, ring.label)))),
                !collapsed && card.rows.length > 0 && h('span', {
                  className: `dshal-dock-card-metrics${card.rings.length > 0 ? ' dshal-dock-card-metrics-supplement' : ''}`,
                },
                  card.rows.map((metric, index) => h('span', {
                    key: `${entry.item.provider}-${metric.bucket}-${index}`, className: 'dshal-dock-card-metric',
                  },
                    h('span', { className: 'dshal-dock-card-label' }, metric.label),
                    h('span', { className: 'dshal-dock-card-value' }, metric.value)))),
                !collapsed && card.rings.length === 0 && card.rows.length === 0 && placeholder && h('span', { className: 'dshal-dock-hint' }, placeholder),
                busy && h('span', { className: 'dshal-dock-busy', 'aria-hidden': 'true' },
                  h('span', { className: 'dshal-dock-spinner' }))),
              h('button', {
                type: 'button', className: 'dshal-dock-card-toggle',
                'aria-expanded': collapsed ? 'false' : 'true',
                'aria-label': `${collapsed ? '展开' : '收起'} ${entry.item.name} 额度卡片`,
                title: collapsed ? '展开额度卡片' : '收起额度卡片',
                onClick: () => setCollapsedCards(current => toggleCollapsedCard(current, entry.item.provider)),
              }));
          }
          const { showName, values, placeholder } = chipView(entry.item, fields);
          return h('button', {
            key: entry.item.provider, type: 'button', className: 'dshal-dock-chip', title,
            'aria-label': dockLabel(entry.item, fields, busy),
            'aria-busy': busy ? 'true' : undefined,
            'aria-disabled': busy ? 'true' : undefined,
            onClick: action,
          },
            showName && h('span', { className: 'dshal-dock-name' }, entry.item.name),
            values.map((part, index) =>
              h('span', { key: `${entry.item.provider}-${index}`, className: 'dshal-dock-metric' }, part)),
            alerts && h('span', { className: 'dshal-dock-alert', 'aria-hidden': 'true' }, '⚠ 额度预警'),
            placeholder && h('span', { className: 'dshal-dock-hint' }, placeholder),
            busy && h('span', { className: 'dshal-dock-busy', 'aria-hidden': 'true' },
              h('span', { className: 'dshal-dock-spinner' })));
        }),
        showUsage && h(UsagePill, { key: 'usage', brief: usageBrief, sidebar, onRefresh: refreshUsage }),
        status ? h('span', { role: 'status', className: 'dshal-dock-hint', 'data-tone': statusTone(status) }, status) : null);
    }

    function QuotaDock(props) {
      const surface = props?.surface === 'input' ? 'input' : 'composer';
      const inputHost = useInputDockHost();
      if (!slotVisible(surface, inputHost)) return null;
      const composer = h(Composer, { ...props, surface });
      return surface === 'input' ? h('div', { className: 'dshal-slot', 'data-dshal-slot': 'input' }, composer) : composer;
    }

    function InputDock(props) {
      return h(QuotaDock, { ...props, surface: 'input' });
    }

    function ComposerDock(props) {
      return h(QuotaDock, { ...props, surface: 'composer' });
    }

    function SidebarDock(props) {
      const launcherVisible = useSyncExternalStore(subscribeSidebarVisibility, () => sidebarLauncherVisible, () => sidebarLauncherVisible);
      return h('div', { className: 'dshal-sidebar-stack' },
        h(Composer, { ...props, surface: 'sidebar' }),
        launcherVisible && h(UsageLauncher, { floating: false }));
    }

    function readLocalFlag(key) {
      try { return localStore()?.getItem(key) === '1'; } catch { return false; }
    }

    function readStoredString(key) {
      try {
        const value = localStore()?.getItem(key);
        return typeof value === 'string' && value.length > 0 && value.length <= 256 ? value : '';
      } catch { return ''; }
    }

    function writeStoredString(key, value) {
      try {
        if (value) localStore()?.setItem(key, value);
        else localStore()?.removeItem(key);
      } catch {}
    }

    function resolveAccountSelection({ follow, routeStatus, routeProvider, manualProvider, items }) {
      const list = Array.isArray(items) ? items : [];
      const manualValid = manualProvider && list.some(item => item.provider === manualProvider) ? manualProvider : '';
      const fallback = manualValid || list[0]?.provider || '';
      if (!follow) return { selected: fallback, followStatus: 'off', followMessage: '' };
      if (routeStatus === 'ready' && routeProvider) {
        if (list.some(item => item.provider === routeProvider)) {
          return { selected: routeProvider, followStatus: 'ready', followMessage: '已跟随当前主视图会话的服务商（按完整路由 ID 精确匹配）。' };
        }
        return { selected: fallback, followStatus: 'unmatched', followMessage: '当前会话的服务商不在已开启额度查询的账户中，继续使用手动选择。' };
      }
      const messages = {
        loading: '正在确认当前会话的模型路由…',
        noSession: '当前没有明确的主视图会话，继续使用手动选择。',
        unavailable: '当前宿主暂不能可靠读取会话模型目录，继续使用手动选择。',
      };
      return {
        selected: fallback,
        followStatus: Object.hasOwn(messages, routeStatus) ? routeStatus : 'unavailable',
        followMessage: messages[routeStatus] ?? messages.unavailable,
      };
    }

    function useSessionRouteProvider(enabled) {
      const [route, setRoute] = useState(() => ({ status: enabled ? 'loading' : 'off', provider: '' }));
      useEffect(() => {
        if (!enabled) { setRoute({ status: 'off', provider: '' }); return undefined; }
        let alive = true;
        let dirCleanup = () => {};
        let boundSession = null;
        const readStore = store => {
          if (!alive) return;
          try {
            const snap = store.getSnapshot();
            if (!snap) { setRoute({ status: 'unavailable', provider: '' }); return; }
            if (snap.status === 'loading' || snap.status === 'selecting' || snap.pending != null) {
              setRoute({ status: 'loading', provider: '' }); return;
            }
            if (snap.error != null || snap.status === 'error') {
              setRoute({ status: 'unavailable', provider: '' }); return;
            }
            const selection = snap.current ?? snap;
            if (selection?.routable === false) { setRoute({ status: 'loading', provider: '' }); return; }
            const provider = typeof selection?.provider === 'string' ? selection.provider : '';
            setRoute(provider ? { status: 'ready', provider } : { status: 'loading', provider: '' });
          } catch {
            if (alive) setRoute({ status: 'unavailable', provider: '' });
          }
        };
        const sync = () => {
          if (!alive) return;
          const sid = readCurrentSessionId();
          if (!sid) {
            dirCleanup(); dirCleanup = () => {}; boundSession = null;
            setRoute({ status: 'noSession', provider: '' });
            return;
          }
          if (sid === boundSession) return;
          dirCleanup();
          dirCleanup = () => {};
          boundSession = sid;
          try {
            const directories = typeof pluginContext?.get === 'function' ? pluginContext.get('modelDirectories') : null;
            const directory = directories?.directoryFor?.(sid);
            const store = directory?.store;
            if (!store || typeof store.getSnapshot !== 'function' || typeof store.subscribe !== 'function') {
              setRoute({ status: 'unavailable', provider: '' });
              return;
            }
            dirCleanup = store.subscribe(() => readStore(store)) || (() => {});
            readStore(store);
            if (typeof directory.load === 'function') {
              Promise.resolve(directory.load()).then(() => readStore(store), () => {});
            }
          } catch {
            setRoute({ status: 'unavailable', provider: '' });
          }
        };
        let stopList = () => {};
        try {
          const list = typeof pluginContext?.get === 'function' ? pluginContext.get('sessions')?.list : null;
          if (list && typeof list.subscribe === 'function') stopList = list.subscribe(sync) || (() => {});
        } catch { stopList = () => {}; }
        setRoute({ status: 'loading', provider: '' });
        sync();
        return () => {
          alive = false;
          try { stopList(); } catch {}
          try { dirCleanup(); } catch {}
        };
      }, [enabled]);
      return route;
    }

    function UsageCenter() {
      const [overview, setOverview] = useState(null);
      const [status, setStatus] = useState('');
      const [busy, setBusy] = useState(false);
      const [tick, setTick] = useState(0);
      const [manualProvider, setManualProvider] = useState(() => readStoredString(MANUAL_ACCOUNT_KEY));
      const [follow, setFollow] = useState(() => readLocalFlag(FOLLOW_KEY));
      const route = useSessionRouteProvider(follow);
      useEffect(() => {
        let alive = true;
        const controller = new AbortController();
        call('overview', {}, controller.signal)
          .then(data => { if (alive) { setOverview(data); setStatus(''); } })
          .catch(error => { if (alive && !controller.signal.aborted) setStatus(error.message); });
        return () => { alive = false; controller.abort(); };
      }, [tick]);
      useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const onRefresh = () => setTick(value => value + 1);
        window.addEventListener('dsh-api-limit:settings', onRefresh);
        window.addEventListener('dsh-api-limit:usage', onRefresh);
        const timer = setInterval(onRefresh, 60_000);
        return () => {
          window.removeEventListener('dsh-api-limit:settings', onRefresh);
          window.removeEventListener('dsh-api-limit:usage', onRefresh);
          clearInterval(timer);
        };
      }, []);
      const items = overview?.items ?? [];
      useEffect(() => {
        if (items.length > 0 && manualProvider && !items.some(item => item.provider === manualProvider)) {
          setManualProvider('');
          writeStoredString(MANUAL_ACCOUNT_KEY, '');
        }
      }, [overview, manualProvider]);
      const selection = resolveAccountSelection({
        follow, routeStatus: route.status, routeProvider: route.provider, manualProvider, items,
      });
      const current = items.find(item => item.provider === selection.selected) ?? null;
      const changeFollow = value => {
        setFollow(value);
        writeStoredString(FOLLOW_KEY, value ? '1' : '0');
      };
      async function refreshSelected() {
        if (!selection.selected || busy) return;
        setBusy(true);
        setStatus('');
        try {
          await call('query', { provider: selection.selected, clientMeta: clientMetaPayload() });
          setTick(value => value + 1);
          window.dispatchEvent(new CustomEvent('dsh-api-limit:usage'));
        } catch (error) {
          setStatus(error.message);
          setTick(value => value + 1);
        } finally {
          setBusy(false);
        }
      }
      return h('div', { className: 'dshal-center' },
        h(Section, {
          title: '账户额度速览',
          sub: '一次查看一个已配置服务商的账户；手动切换不会触发其它服务商的批量上游请求。',
        },
          !overview && h('p', { className: 'dshal-status', role: 'status' }, status || '正在读取账户列表…'),
          overview && items.length === 0 && h('p', { className: 'dshal-sub' }, '尚无已开启额度查询的服务商，可先在「设置 → 模型 API 额度 → 模型服务商」中配置。下方仍可查看本机 Token 用量。'),
          overview && items.length > 0 && h('div', { className: 'dshal-account-bar' },
            h('select', {
              className: 'dshal-input dshal-account-select', 'aria-label': '当前查看的账户服务商',
              value: selection.selected,
              onChange: event => {
                setManualProvider(event.target.value);
                writeStoredString(MANUAL_ACCOUNT_KEY, event.target.value);
                if (follow) changeFollow(false);
              },
            }, items.map(item => h('option', { key: item.provider, value: item.provider }, `${item.name}（${item.provider}）`))),
            h('button', {
              type: 'button', className: 'dshal-btn dshal-btn-primary', disabled: busy || !current,
              onClick: () => void refreshSelected(),
            }, busy ? '查询中…' : '查询当前账户'),
            h('button', { type: 'button', className: 'dshal-btn dshal-btn-ghost', disabled: busy, onClick: () => setTick(value => value + 1) }, '刷新列表')),
          overview && items.length > 0 && h('div', { className: 'dshal-switchrow' },
            h('div', null,
              h('strong', null, '跟随当前会话'),
              h('p', null, '开启后自动切换到主视图会话的服务商账户；手动切换下拉框会退出跟随，关闭开关恢复手动选择。')),
            h(Toggle, { checked: follow, label: '跟随当前会话', onChange: changeFollow })),
          follow && selection.followMessage && h('p', {
            className: 'dshal-sub', role: 'status', 'data-tone': selection.followStatus === 'ready' ? undefined : 'warn',
          }, selection.followMessage),
          status && h('p', { className: 'dshal-status', role: 'status', 'data-tone': 'err' }, status),
          current && h('div', { className: 'dshal-fieldset' },
            h('div', { className: 'dshal-head' },
              h('strong', null, current.name),
              h('span', { className: 'dshal-sub' }, current.result?.checkedAt ? `查询于 ${new Date(current.result.checkedAt).toLocaleString()}` : '尚未查询')),
            current.result?.metrics?.length
              ? h('dl', { className: 'dshal-metrics' }, current.result.metrics.map((metric, index) => h('div', {
                key: `${metric.key}/${metric.label}/${index}`, className: 'dshal-metric',
              },
                h('dt', null, metric.label ?? labels[metric.key] ?? metric.key),
                h('dd', null, metric.value === null ? '未设上限' : `${metric.value}${metric.unit ? ` ${metric.unit}` : ''}`))))
              : h('p', { className: 'dshal-sub' }, '暂无成功额度结果。'),
            alertText(current.triggeredAlerts) && h('p', { className: 'dshal-alert-strong', role: 'status' }, `额度预警：${alertText(current.triggeredAlerts)}`),
            current.failure && h('p', { className: 'dshal-alert', role: 'status' }, `最近查询失败（${errors[current.failure.code] ?? current.failure.code}），保留上次成功结果。`),
            current.result?.partial && h('p', { className: 'dshal-sub' }, '部分账号积分未能读取，仅显示可读部分。'))),
        h(UsagePanel));
    }

    function UsageLauncher({ floating = false }) {
      const [open, setOpen] = useState(false);
      const [brief, setBrief] = useState(null);
      const [pos, setPos] = useState(null);
      const buttonRef = useRef(null);
      const panelRef = useRef(null);
      const scheme = useScheme();
      const tokenUnit = useTokenUnit();
      const canPortal = typeof document !== 'undefined' && Boolean(document.body);
      useEffect(() => {
        let alive = true;
        const controller = new AbortController();
        const load = () => call('overview', {}, controller.signal).then(data => {
          if (alive) setBrief(data.usageBrief ?? null);
        }).catch(() => {});
        void load();
        if (typeof window !== 'undefined') {
          window.addEventListener('dsh-api-limit:usage', load);
          window.addEventListener('dsh-api-limit:settings', load);
        }
        return () => {
          alive = false;
          controller.abort();
          if (typeof window !== 'undefined') {
            window.removeEventListener('dsh-api-limit:usage', load);
            window.removeEventListener('dsh-api-limit:settings', load);
          }
        };
      }, []);
      useEffect(() => {
        if (!open || typeof document === 'undefined') return undefined;
        const focusFrame = typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame(() => panelRef.current?.focus?.()) : null;
        const onResize = () => { if (!floating) setPos(computePanelPosition()); };
        window.addEventListener('resize', onResize);
        const onKeyDown = event => {
          if (event.key === 'Escape') {
            event.preventDefault();
            setOpen(false);
            buttonRef.current?.focus?.();
          }
        };
        const onPointerDown = event => {
          const target = event.target;
          if (panelRef.current?.contains?.(target) || buttonRef.current?.contains?.(target)) return;
          setOpen(false);
        };
        document.addEventListener('keydown', onKeyDown);
        document.addEventListener('pointerdown', onPointerDown, true);
        return () => {
          if (focusFrame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(focusFrame);
          window.removeEventListener('resize', onResize);
          document.removeEventListener('keydown', onKeyDown);
          document.removeEventListener('pointerdown', onPointerDown, true);
        };
      }, [open]);
      function computePanelPosition() {
        const rect = buttonRef.current?.getBoundingClientRect?.();
        if (!rect || typeof window === 'undefined') return null;
        const width = Math.min(680, Math.max(240, window.innerWidth - 32));
        const maxLeft = Math.max(12, window.innerWidth - width - 12);
        const left = Math.max(12, Math.min(rect.right + 10, maxLeft));
        const bottom = Math.max(12, window.innerHeight - rect.bottom);
        return { left: `${Math.round(left)}px`, bottom: `${Math.round(bottom)}px`, width: `${Math.round(width)}px` };
      }
      const tokensToday = Number(brief?.today?.tokens) || 0;
      const button = h('button', {
        ref: buttonRef, type: 'button',
        className: `dshal-launcher${floating ? ' dshal-float-btn' : ''}`,
        'aria-expanded': open ? 'true' : 'false', 'aria-haspopup': 'dialog',
        title: '打开用量与余额面板',
        onClick: () => {
          if (!open) setPos(computePanelPosition());
          setOpen(value => !value);
        },
      },
        h('span', null, '用量 / 余额'),
        h('span', { className: 'dshal-sub' }, tokensToday > 0 ? `今日 ${formatTokenCount(tokensToday, tokenUnit)}` : '查看详情'));
      const panel = open && canPortal ? createPortal(h('section', {
        ref: panelRef,
        className: `dshal dshal-popover${floating ? ' dshal-floating-panel' : ''}`,
        'data-scheme': scheme, role: 'dialog', 'aria-modal': 'false', 'aria-label': '用量与余额面板',
        tabIndex: -1,
        style: !floating && pos ? pos : undefined,
      },
        h('div', { className: 'dshal-popover-head' },
          h('strong', null, '用量 / 余额'),
          h('button', {
            type: 'button', className: 'dshal-btn dshal-btn-ghost', 'aria-label': '关闭用量面板',
            onClick: () => { setOpen(false); buttonRef.current?.focus?.(); },
          }, '关闭')),
        h(UsageCenter)), document.body) : null;
      if (floating) {
        if (!canPortal) return null;
        return createPortal(h('div', { className: 'dshal', 'data-scheme': scheme }, button, panel), document.body);
      }
      return h('div', { className: 'dshal', 'data-scheme': scheme }, button, panel);
    }

    function OverlayFloatingEntry() {
      const prefs = useEntryPrefs();
      if (!prefs.floating || !prefs.slots.overlay) return null;
      return h(UsageLauncher, { floating: true });
    }

    function MainUsagePage() {
      const scheme = useScheme();
      return h('div', { className: 'dshal dshal-main-host', 'data-scheme': scheme }, h(UsageCenter));
    }

    function NavPanelIcon({ size = 16 }) {
      const iconSize = Number.isFinite(size) && size > 0 ? size : 16;
      return h('svg', { width: iconSize, height: iconSize, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
        h('rect', { x: 2, y: 8.5, width: 3, height: 5.5, rx: 1, fill: 'currentColor' }),
        h('rect', { x: 6.5, y: 5, width: 3, height: 9, rx: 1, fill: 'currentColor' }),
        h('rect', { x: 11, y: 2, width: 3, height: 12, rx: 1, fill: 'currentColor' }));
    }

    function Config() {
      const [providers, setProviders] = useState([]);
      const [plans, setPlans] = useState([]);
      const [settings, setSettings] = useState({ enabled: true, timeoutSeconds: 10, intervalMinutes: 30, showUnconfigured: true });
      const [overview, setOverview] = useState(null);
      const [activeTab, setActiveTab] = useState(pageTabs[0].id);
      const tabRefs = useRef({});
      const [providerId, setProviderId] = useState('');
      const [providerQuery, setProviderQuery] = useState('');
      const [providerFilter, setProviderFilter] = useState('all');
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
      // 模型目录在后台补齐：拿到目录后再合并进服务商列表，不阻塞首屏。
      useEffect(() => {
        const controller = new AbortController();
        call('modelCatalog', {}, controller.signal).then(data => {
          if (controller.signal.aborted) return;
          const catalogs = new Map((data.catalogs ?? []).map(entry => [entry.provider, entry]));
          setProviders(current => current.map(item => {
            const catalog = catalogs.get(item.id);
            if (!catalog) return item;
            return { ...item, models: catalog.models, modelCount: catalog.modelCount, modelState: catalog.modelState };
          }));
        }).catch(error => {
          if (!controller.signal.aborted) setNotice(error.message);
        });
        return () => controller.abort();
      }, []);
      const provider = providers.find(item => item.id === providerId);
      const opened = providers.filter(item => item.enabled).length;
      const visibleProviders = filterProviders(providers, { query: providerQuery, filter: providerFilter });
      const scheme = useScheme();
      ensureStyles();
      useEffect(() => {
        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined;
        const onBeforeUnload = event => {
          if (!hasUnsavedChanges()) return;
          event.preventDefault();
          event.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
      }, []);
      function onTabKeyDown(event, index) {
        let nextIndex;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % pageTabs.length;
        else if (event.key === 'ArrowLeft') nextIndex = (index + pageTabs.length - 1) % pageTabs.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = pageTabs.length - 1;
        else return;
        event.preventDefault();
        const next = pageTabs[nextIndex];
        if (!confirmDiscardUnsaved()) return;
        setActiveTab(next.id);
        tabRefs.current[next.id]?.focus();
      }
      function tabPanelProps(id) {
        return {
          id: `dshal-panel-${id}`, role: 'tabpanel', tabIndex: 0,
          'aria-labelledby': `dshal-tab-${id}`,
          hidden: activeTab !== id,
          className: 'dshal-page-tabpanel',
        };
      }
      useEffect(() => {
        let alive = true;
        let requestController;
        const refresh = async includeProviders => {
          if (requestController) requestController.abort();
          const controller = new AbortController();
          requestController = controller;
          try {
            if (includeProviders) {
              const data = await call('providers', {}, controller.signal);
              if (alive && !controller.signal.aborted) {
                setProviders(data.providers);
                setPlans(data.plans);
                setSettings(data.settings);
              }
            }
            const data = await call('overview', {}, controller.signal);
            if (alive && !controller.signal.aborted) {
              syncSidebarVisibility(data.settings);
              setOverview(data);
            }
            const catalog = await call('modelCatalog', {}, controller.signal);
            if (alive && !controller.signal.aborted) {
              const byId = new Map((catalog.catalogs ?? []).map(entry => [entry.provider, entry]));
              setProviders(current => current.map(item => {
                const entry = byId.get(item.id);
                if (!entry) return item;
                return { ...item, models: entry.models, modelCount: entry.modelCount, modelState: entry.modelState };
              }));
              setOverview(current => {
                if (!current?.items?.length) return current;
                const items = current.items.map(item => {
                  const entry = byId.get(item.provider);
                  if (!entry) return item;
                  return { ...item, models: entry.models, modelCount: entry.modelCount, modelState: entry.modelState };
                });
                return { ...current, items };
              });
            }
          } catch (error) {
            if (alive && !controller.signal.aborted) setNotice(error.message);
          }
        };
        const onSettings = () => { void refresh(true); };
        const onUsage = () => { void refresh(false); };
        if (typeof window !== 'undefined') {
          window.addEventListener('dsh-api-limit:settings', onSettings);
          window.addEventListener('dsh-api-limit:usage', onUsage);
        }
        void refresh(false);
        const timer = setInterval(() => { void refresh(false); }, 60_000);
        return () => {
          alive = false;
          clearInterval(timer);
          requestController?.abort();
          if (typeof window !== 'undefined') {
            window.removeEventListener('dsh-api-limit:settings', onSettings);
            window.removeEventListener('dsh-api-limit:usage', onUsage);
          }
        };
      }, []);
      return h('div', { className: 'dshal dshal-page', 'data-scheme': scheme },
        h('div', { className: 'dshal-head' },
          h('div', null,
            h('h2', { className: 'dshal-title dshal-page-title' }, '模型 API 额度'),
            h('p', { className: 'dshal-sub' }, `${opened} / ${providers.length} 个服务商已开启额度查询，同一服务商的所有模型共用一份配置；本机模型用量会同时计入「用量与花费」。`))),
        h('div', { className: 'dshal-tabs dshal-page-tabs', role: 'tablist', 'aria-label': '模型 API 额度设置区域' },
          pageTabs.map((item, index) => h('button', {
            key: item.id, id: `dshal-tab-${item.id}`, type: 'button', role: 'tab',
            'aria-selected': activeTab === item.id, 'aria-controls': `dshal-panel-${item.id}`,
            tabIndex: activeTab === item.id ? 0 : -1, className: 'dshal-tab',
            ref: node => { if (node) tabRefs.current[item.id] = node; },
            onClick: () => { if (confirmDiscardUnsaved()) setActiveTab(item.id); },
            onKeyDown: event => onTabKeyDown(event, index),
          }, item.label))),
        notice && h('p', { role: 'status', className: 'dshal-status', 'data-tone': 'err' }, notice),
        h('section', tabPanelProps('overview'), h(Overview, { overview })),
        h('section', tabPanelProps('usage'), activeTab === 'usage' && h(UsagePanel)),
        h('section', tabPanelProps('global'), h(Settings, { onSettings: setSettings })),
        h('section', tabPanelProps('providers'),
          h(Section, { title: '模型服务商', sub: '点选一个服务商配置额度查询；未开启的不参与对话额度显示。' },
            h('div', { className: 'dshal-searchbar' },
              h('label', { className: 'dshal-field' },
                h('span', { className: 'dshal-label' }, '搜索服务商或模型'),
                h('input', {
                  className: 'dshal-input', type: 'search', value: providerQuery,
                  placeholder: '按服务商名、ID 或模型名筛选',
                  'aria-label': '搜索模型服务商或模型',
                  onChange: event => setProviderQuery(event.target.value),
                })),
              h('div', { className: 'dshal-tabs', role: 'group', 'aria-label': '服务商筛选' },
                providerFilters.map(item => h('button', {
                  key: item.id, type: 'button', 'aria-pressed': providerFilter === item.id,
                  className: 'dshal-tab', onClick: () => setProviderFilter(item.id),
                }, item.label)))),
            h('p', { className: 'dshal-sub' },
              `显示 ${visibleProviders.length} / ${providers.length} 个服务商${providerQuery ? `（搜索：${providerQuery}）` : ''}`),
            visibleProviders.length === 0
              ? h('p', { className: 'dshal-sub' }, providers.length === 0 ? '尚未发现可用的模型服务商。' : '没有匹配的服务商，请调整搜索词或筛选条件。')
              : h('div', { className: 'dshal-providers' }, visibleProviders.map(item => {
                const hits = providerModelHits(item, providerQuery);
                return h('button', {
                  key: item.id, type: 'button', className: 'dshal-provider', 'aria-selected': item.id === providerId,
                  onClick: () => {
                    if (!confirmDiscardUnsaved()) return;
                    setProviderId(item.id);
                    setNotice('');
                  },
                },
                  h('span', { className: 'dshal-provider-top' },
                    h('span', { className: 'dshal-provider-name' }, item.name),
                    h('span', { className: 'dshal-dot', 'data-on': item.enabled })),
                  h('span', { className: 'dshal-provider-sum' }, item.enabled ? routeSummary(item) : '未开启额度查询'),
                  h('span', { className: 'dshal-provider-sum' }, modelStateText(item)),
                  hits.length > 0 && h('span', { className: 'dshal-provider-models' },
                    hits.slice(0, 3).map(model => h('span', { key: model.id, className: 'dshal-chip' }, model.name || model.id)),
                    hits.length > 3 && h('span', { className: 'dshal-chip' }, `+${hits.length - 3}`)));
              })),
            provider && h(Route, { key: provider.id, provider, plans, settings }))),
        h(SupportFooter));
    }

    return {
      inject: ['slots'],
      __testing: {
        Route, ScriptFields, HistoryPanel, Overview, barText, chipView, cardMetrics, cardRings, formatMetricValue, visibleValues, bucketOf, fieldOrder, dockEntries, routeSummary, selectPlanPreset,
        filterProviders, providerMatches, providerModelHits, providerFilters, modelStateText, normalizeQueryText,
        COLLAPSED_CARDS_KEY, parseCollapsedCards, readCollapsedCards, writeCollapsedCards, toggleCollapsedCard,
        dockLabel, styles, STYLE_VERSION, ensureStyles,
        UsagePanel, UsagePill, usageRanges, usageBreakdowns, trimZeros, formatInt, compactNumber, formatCny, formatUsd,
        formatPercent, cacheHitRate, formatBeijingClock, formatBeijingShortTime, usageCostText, heatLevel,
        providerDisplayName, usagePillLabel, readSessionTitleMap,
        readCurrentSessionId, sessionIdFromProps, readInputDockHost, subscribeDockHost, slotVisible, QuotaDock, InputDock, ComposerDock, SidebarDock,
        formatTokenCount, readTokenUnit, writeTokenUnit, shiftMonth, formatResetCountdown, tariffWindow, isPeakMinute,
        budgetLevelText, resolveAccountSelection, TokenCount, BudgetBlock, QianwenConnect, DayDetail, MonthExplorer,
        ExportSection, EntryPreferences, UsageCenter, UsageLauncher, OverlayFloatingEntry, MainUsagePage, NavPanelIcon,
        setEntryPref, TOKEN_UNIT_KEY, FOLLOW_KEY, MANUAL_ACCOUNT_KEY,
        subscribeSidebarVisibility, setSidebarLauncherVisible, syncSidebarVisibility,
        stableEqual, alertKey, hasUnsavedChanges, confirmDiscardUnsaved, dirtyBanner, unsavedGuards, Settings,
      },
      apply(ctx) {
        pluginContext = ctx;
        const locale = typeof ctx.get === 'function' ? ctx.get('locale') : null;
        if (typeof locale?.register === 'function' && typeof ctx.effect === 'function') {
          ctx.effect(() => {
            const disposeDictionaries = Object.entries(footerDictionaries).map(([localeId, dictionary]) => (
              locale.register('dsh-api-limit-footer', localeId, dictionary)
            ));
            return () => disposeDictionaries.forEach(dispose => dispose());
          });
        }
        const onShortcut = event => {
          if (!entrySlots.overlay || event.defaultPrevented || event.repeat || !event.altKey || !event.shiftKey
            || event.ctrlKey || event.metaKey || (event.code !== 'KeyU' && String(event.key ?? '').toLowerCase() !== 'u')) return;
          const target = event.target;
          if (target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName ?? '')) return;
          event.preventDefault();
          setEntryPref('floating', !entryPrefs.floating);
        };
        if (typeof ctx.effect === 'function' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          ctx.effect(() => {
            window.addEventListener('keydown', onShortcut);
            return () => window.removeEventListener('keydown', onShortcut);
          });
        }
        ensureStyles();
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: 'dsh-api-limit', order: 11, label: '模型 API 额度',
        }, Config));
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock', id: 'dsh-api-limit-quick', order: 20,
        }, ComposerDock));
        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock', id: 'dsh-api-limit-quick', order: 20,
        }, InputDock));
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action', id: 'dsh-api-limit-sidebar', order: 100,
        }, SidebarDock));
        ctx.slots.inject('main', () => {
          entrySlots.main = true;
          publishEntries();
          const dispose = ctx.slots.register({ name: 'main', key: 'api-limit-usage' }, MainUsagePage);
          return () => { entrySlots.main = false; publishEntries(); dispose(); };
        });
        ctx.slots.inject('shell.overlay', () => {
          entrySlots.overlay = true;
          publishEntries();
          const dispose = ctx.slots.register({ name: 'shell.overlay', id: 'api-limit-floating', order: 10 }, OverlayFloatingEntry);
          return () => { entrySlots.overlay = false; publishEntries(); dispose(); };
        });
        ctx.slots.inject('sidebar.panellist', () => {
          entrySlots.nav = true;
          let dispose = null;
          const sync = () => {
            if (entryPrefs.nav && dispose === null) {
              dispose = ctx.slots.register({
                name: 'sidebar.panellist', id: 'api-limit-usage', order: 10, label: '用量与余额',
              }, NavPanelIcon);
            } else if (!entryPrefs.nav && dispose !== null) {
              const remove = dispose;
              dispose = null;
              remove();
            }
          };
          const unsubscribe = subscribeEntries(sync);
          sync();
          publishEntries();
          return () => {
            unsubscribe();
            dispose?.();
            dispose = null;
            entrySlots.nav = false;
            publishEntries();
          };
        });
      },
    };
  },
});
