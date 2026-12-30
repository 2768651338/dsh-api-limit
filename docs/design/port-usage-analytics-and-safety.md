# 用量中心、导出与扩展账户适配设计说明

日期：2026-12-30。适用范围：`dsh-api-limit` 现有架构（宿主单 POST 分发 `ctx.connection.fetch` + `configEditor` + `storageDomain` 数据域，客户端手写 `__ModuleLoader__` 模块）。

## 1. 目标与取舍原则

- 只补齐本插件原先没有的独立能力；已有的按服务商配置、凭据复用、Token Plan 窗口解析、自定义沙箱脚本、试运行、历史趋势与耗尽估算、阈值预警、搜索与筛选、额度行/侧边栏卡片/圆环、12 周热力图、按模型/服务商/会话分布、DeepSeek 内置参考价与未计价标记一律保留原实现，不做双轨重写。
- 账本口径保持单一：继续从 `llm/stream` 的 `usage` 事件入账并写入数据域 `dsh_api_limit_usage`，日期按北京时间自然日切分；不引入额外的会话日志全量扫描或会话标题落盘缓存。
- 不引入推广、安装器、目录发布等非核心功能；不在代码、界面、测试或文档中保留外部参考项目的名称、链接、包名、作者标识或数据标识。

## 2. 模块划分

| 文件 | 职责 |
| --- | --- |
| `export.js` | 纯函数白名单导出：`dailyCsv`、`sessionsCsv`、`usageJson`（`schemaVersion: "1.0.0"`）；UTF-8 BOM、RFC 4180 引号转义、公式前缀 `'` 防护；未完整计价金额导出为空白/`null`。 |
| `usage.js` | 扩展账本：`validateBudgets`/`readBudgets`/`budgetSummary`（CNY/USD，80%/100% 阈值，未完整计价且未超支为 `unknown`）；会话 bucket 附 `models` 列表（含旧记录无该字段时的兼容 hydrate）；新增 `dayDetail`、`monthView`、`exportData`。 |
| `providers.js` | 新增 `moonshot`、`moonshotGlobal`、`zhipuBalance`、`zaiBalance`、`deepseekAccount` 预设；自定义接口认证扩展 `raw` 与 `query`（查询参数名校验）；`selectPublicAddresses`（混合私网拦截 + 全为 198.18/15 的 HTTPS 域名 fake-IP 窄例外）；`assertNoCredentialEcho`（原文与 URI 编码回显拦截）。 |
| `plans.js` | 新增 `zai`、`qianwen`、`arkCli`、`hostCredits` 计划元数据（15 项）；Kimi 支持 `usages` 对象形命名窗口（排除 `limit_month_code` 重复计额度）；智谱/Z.ai 优先按 `unit`+`number` 判定窗口时长；OpenCode Go 支持 `usagePercent`/`resetInSec` 并在 404/405 时同密钥重试 `/inference/go/v1/usage`。 |
| `adapters.js` | 宿主 `deepseekAccount` 登录余额（仅 `credential-stored` 与 `ready` 才出值，CNY/USD 与充值/赠送分开）；Ark CLI 原生二进制校验（MZ/ELF/Mach-O 魔数、非 `.cmd`/`.ps1`/`.js`）与只读执行；宿主 `creditBalance` 积分包解析（过期包不参与剩余告警、不透传宿主原始错误）。 |
| `qianwen.js` | PKCE S256 设备授权流（验证 URL 强制 `https://account.qianwenai.com`、禁重定向与域名白名单、大小上限 1 MiB）；固定官方接口换取短期 CLI token 后查订阅/用量/额度配置；`createQianwenService` 将令牌仅存 `credentials`（引用 `API_LIMIT_QIANWEN_AUTH`），并做回读一致性检查。 |
| `index.js` | 单 POST `/api/dsh-api-limit` 分发器新增 `usageMonth`、`usageDay`、`exportUsage`、`qianwenAuth` 动作，`saveSettings` 支持 `budgets`；后台定时刷新跳过 `deepseekAccount` 与非凭据特殊计划；失败日志记录 `action`、`target`、`code`、`status` 与 provider/预算变更日志。 |
| `client.js` | 新增 `UsageCenter`（账户下拉 + 跟随当前会话状态机 + `UsagePanel`）、`UsageLauncher`（贴侧栏弹层 + 悬浮按钮）、`MainUsagePage`（`main` 槽位）、`NavPanelIcon`（`sidebar.panellist`）、`OverlayFloatingEntry`（`shell.overlay` + `Alt/Option+Shift+U`）、`MonthExplorer`、`DayDetail`、`BudgetBlock`、`ExportSection`、`QianwenConnect`、共享 `tokenUnit` store 与 `TariffBadge`。 |

## 3. 关键边界与防呆设计

1. **千问授权**：浏览器只拿 `status`、`configured`、`writable`、`expiresAt`、`verificationUrl`；任何路径都不把 `accessToken` 或 `device token` 返回给前端。PKCE verifier、clientId 只存在服务端闭包内；离开设置面板或插件卸载时取消 pending 流。
2. **导出隐私**：会话标题不写入账本；仅在 `exportUsage` 执行时从宿主 `sessions` 服务读取当前内存标题映射并截断/清洗控制字符，日志只记条数。
3. **多实例界面**：同一页面可能同时挂载设置页、主区域页与弹层。组件内不使用重复的固定 DOM `id` 关联状态；下钻与月历收起用用户实际点击的元素引用归还焦点；下钻数据强制校验 `date` 归属，月份网格强制校验 `month` 归属。
4. **快捷键防误触**：`Alt+Shift+U` 仅在 `shell.overlay` 挂载且可用时生效，排除 `event.repeat`、`defaultPrevented`、`Ctrl`/`Meta` 修饰以及 `INPUT`/`TEXTAREA`/`SELECT`/`isContentEditable` 目标。

## 4. 未纳入本轮的范围

- 主体界面整体中英双语词典（现有界面主体为中文硬编码，保留中文界面一致性）。
- 全量持久化会话日志折叠与 fork 去重账本（避免与现有 `llm/stream` 账本双轨重复计数）。
