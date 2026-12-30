# 用量中心、导出与扩展适配端到端验证记录

日期：2026-12-30（北京时间）。范围：本轮补齐的预算、月历与按日下钻、安全导出、数字单位偏好、用量中心与三种新入口、跟随当前会话、峰/谷倒计时、新增余额/Token Plan 预设与千问 OAuth、DeepSeek 宿主登录账户、Ark CLI 与宿主 CreditBalance 积分池、代理 fake-IP 兼容与凭据回显拦截，以及全部既有功能回归。

## 1. 测试真实环境与数据口径

- 操作系统：Windows x64；Node `v24.16.0`（测试）与 DSH 自带运行时 `node v24.22.3`（包安装）。
- 真实宿主：本机安装的 DSH Desktop 内置 `@deepseek-ai/dsh` `0.3.0-rc.3`，通过官方 CLI `bin.js web --no-open --port 53321 --host 127.0.0.1` 启动在 **E 盘独立 `DSH_HOME`**（`E:\dsh\Workspace\dsh-usage-port\e2e\home`）中；未修改或重启用户正在运行的主 DSH 实例。
- 安装方式：官方 `dsh plugin --profile web remove dsh-api-limit` + `dsh plugin --profile web add <本地 tgz> --ignore-scripts`（宿主自带 pnpm `10.34.5`）。每轮改动后核对源文件与安装目录 `client.js` 的 SHA-256 完全一致。
- 浏览器：无头 Microsoft Edge（`1440×1050` 视口，独立 E 盘 browser profile），通过 Chrome DevTools Protocol 驱动；每次全量验收均使用全新 Edge profile。
- 测试数据来源：账本为只读复制到隔离目录的**本机真实用量聚合数据**（`dsh_api_limit_usage.json`，不含提示词与密钥）；新增上游连通性使用无凭据/无效探针密钥访问官方 HTTPS 端点；千问 OAuth 只走官方 `start`/`status`/`disconnect` 真实调用，未读取或写入真实账号密码。测试中未使用 Mock 欺骗正式链路，也未在正式代码中设置假数据。

## 2. 自动化单元与组件测试

执行命令：
- `npm test`（含 `plans`、`vela-auth`、`usage`、`usage-extended`、`adapters-export`、`http`、`client` 七组测试文件）
- 补充运行：`tests/script.test.mjs tests/reuse.test.mjs tests/templates.test.mjs tests/live-reuse.test.mjs`
- 在线探测：`DSH_API_LIMIT_LIVE=1` 下的真实 TLS / DNS 用例
- 语法检查：`node --check` 全部 8 个运行时 JS 入口
- 空白检查：`git diff --check`（退出码 0）

结果：
- `npm test`：**133 项：131 通过、0 失败、2 跳过**（跳过项为默认关闭的在线 TLS 探测）。
- 补充离线脚本：20 项中 19 通过、1 跳过（在线公网抓取用例），0 失败。
- `DSH_API_LIMIT_LIVE=1` 在线探测：32/32 通过、0 跳过、0 失败（含真实 Kimi 401 鉴权拒绝与全部内置套餐域名解析）。
- 8 个运行时 JS 文件 `node --check` 全部通过；`git diff --check` 无空白错误。

测试过程中发现并修复的真实缺陷：
- `export.js` 早期版本把裁剪后的 token 字段对象传给金额提取器，导致 CSV/JSON 金额为空；修正为读取原始 bucket 的 `costUsd`/`costCny` 并补测试断言非空金额，已复测通过。

## 3. 真实上游公网探测结果

| 探测项 | 真实结果 |
| --- | --- |
| `moonshot` (`api.moonshot.cn/v1/users/me/balance`) | HTTPS/DNS/请求链路通，返回上游 `401`（`upstreamStatus`，探针令牌预期被拒） |
| `moonshotGlobal` (`api.moonshot.ai`) | 真实 TLS 返回上游 `401` |
| `zhipuBalance` (`open.bigmodel.cn/api/paas/v4/balance`) | 真实 TLS 返回上游 `401` |
| `zaiBalance` (`api.z.ai/api/paas/v4/balance`) | 真实 TLS 返回上游 `401` |
| 千问官方设备码 `/cli/device/code` | 返回 `Success: true`、验证 URL 源为 `https://account.qianwenai.com`、有效期 300 秒、建议间隔 2 秒；立即 `poll` 返回 `pending`，`cancel` 后清空 pending；过期令牌前置校验抛 `qianwenUnauthorized` |
| Ark CLI 原生二进制路径执行 | 用本机真实原生 MZ 可执行文件（`node.exe`）走真实子进程非交互调用，正常拒绝非 Ark JSON 输出（`arkCliQueryFailed`/`invalidResponse`），证明原生魔数校验与进程边界生效 |
| 宿主 `deepseekAccount` 未登录路径 | 隔离宿主内查询返回 400 `deepseekAccountSignedOut`，不写入零额度缓存 |

## 4. 真实宿主 E2E（无头 Edge + CDP）

每轮全新 Edge profile 运行，最终候选包报告时间为 `2026-12-30T04:50` 前后（最终微调后又完整复跑 11 组全通过）：

| 编号 | 场景 | 实测结果 |
| --- | --- | --- |
| S01 | 宿主加载与样式注入 | 通过；`dsh-api-limit` 样式标签注入，宿主可正常加载 |
| S02 | 真实入口进入设置 | 关闭宿主引导 → 账号菜单 → 设置 → 模型 API 额度；四个页签（总览 / 用量与花费 / 全局设置 / 模型服务商）全部渲染 |
| S03 | 真实账本加载、单位切换与刷新持久化 | 真实非空账本显示近 7 天估算 `¥142.88`、总 Token `2.3B`、84 格 12 周热力；切 `chinese` 并刷新浏览器后仍为 `chinese`；侧栏 `今日 4.44亿`、峰值 `6.84亿`、日均 `3.73亿` 口径统一；峰/谷倒计时正确显示 |
| S04 | 月历翻页、下钻与焦点归还 | 12 月 31 个日期按钮、下个月禁用；翻上月显示「回到今天」并可返回；点击 `2026-12-23` 显示真实 `4,572` 次调用、`6.84亿` Token、`¥62.01`；收起后焦点归还 `2026-12-23` 按钮；12 周 84 个热力格均为 `<button>` 且可点击下钻；趋势柱下钻收起后焦点回到原趋势柱（`trendFocusBack=true`） |
| S05 | 真实文件下载 | 下载 `dsh-api-limit-all-2026-12-30-daily.csv` 与 `dsh-api-limit-all-2026-12-30.json`；CSV 有 UTF-8 BOM、33 行数据；JSON `schemaVersion="1.0.0"` 且含 8 天真实记录 |
| S06 | 预算设置、保存与展示 | 输入每日 0.5、每月 50 保存成功；用量页显示日/月 `data-budget-level="critical"`（`¥16.67 / ¥0.5 · 已超预算`）；验证后恢复为空关闭预算 |
| S07 | 新预设、千问授权与宿主账户 | 官方分组含 `deepseek`/`deepseekAccount`，余额分组含 `moonshot`/`moonshotGlobal`/`zhipuBalance`/`zaiBalance`；Token Plan 下拉共 15 项；选 `qianwen` 渲染 OAuth 按钮；宿主内真实调用 `qianwenAuth start` 返回 `pending` 且 URL 源为 `https://account.qianwenai.com`，`status` 不含 `accessToken`，`disconnect` 返回 `disconnected`；`deepseekAccount` 查询返回 `deepseekAccountSignedOut` |
| S08 | 侧边栏弹层与 Esc | 弹层左缘 `281px` 在侧栏按钮右缘 `271px` 之外（不遮侧栏）；弹层含账户速览与用量页；打开后焦点在 dialog 内；Esc 关闭并焦点归还触发按钮 |
| S09 | 备用悬浮入口与快捷键 | 勾选后悬浮按钮出现；`Ctrl+Shift+U` 被忽略；`Alt+Shift+U` 可关闭；焦点在真实文本输入控件时 `Alt+Shift+U` 不触发；移出输入框后再按可开启/关闭 |
| S10 | 主区域导航与跟随当前会话 | 开启侧栏导航后点击「用量与余额」进入主区域 `.dshal-main-host`（宽 `1160px`、高 `1050px`）；「跟随当前会话」开关存在并可切换状态提示 |
| S11 | 稳定性与标识检查 | **最终 11/11 全部通过，0 失败，0 控制台错误（consoleErrors=0），0 未捕获异常（exceptions=0）**；真实 DOM 与安装包内无外部参考项目名称、链接或包标识 |

### UI/UX 独立评审与修复闭环

独立 UI/UX 评审子代理先后进行两轮只读审查与一轮最终复核。首轮与次轮提出的实质问题均已修复并复测：月历/日明细数据归属守卫、弹层动态定位避免遮挡侧栏、dialog 打开聚焦与收起明细焦点精确归还（按实际点击元素引用而非全局选择器）、筛选 `chips` 语义改为 `role="group"`+`aria-pressed`、数字单位共享 store 全局联动、热力格与趋势柱键盘可达下钻、`.dshal-expand` 丝滑折叠与收起态 `inert`、`aria-expanded`、下钻失败错误态、热力格与月历方向键导航及 roving tabindex、月历色阶对比度、`nowrap` 副标题消除行首标点孤字、KPI 四卡同行与去除装饰性内描边。评审结论：**通过**。

## 5. 未验证范围与边界说明

1. **真实账号账单对账未做**：未使用用户的真实 API Key 调用新加的 Moonshot/Kimi、智谱/Z.ai 余额接口核对具体数字（只验证到官方端点真实返回 401 的链路可达性及解析器对官方响应结构的纯函数解析）；账本中已有的金额来自本机内置参考价估算，不等同于服务商实际账单。
2. **千问完整授权后的套餐查询未实测**：完成了真实设备码申请、轮询间隔、状态与撤销本机授权验证，但未在浏览器中完成人工扫码/点击确认授权（需用户本人操作）；查询解析与过期拦截由离线测试覆盖。
3. **外部依赖未安装环境**：本机未安装 Ark CLI，也未挂载第三方 `creditBalance` 宿主服务；两者分别验证了原生可执行文件子进程执行与错误码路径、宿主无服务时的明确「不支持」提示路径。Ark 成功响应与积分包多账号聚合由契约测试覆盖。
4. **暗色主题实机截图未单独留存**：暗色字重补偿、CSS 变量主题与颜色对比已在代码级核验，自动化 CSS 检查通过；本轮实机截图留存与审阅均为亮色主题，暗色实机渲染建议在后续日常使用中抽查。
5. **界面语言**：现有插件主体界面为中文硬编码，本轮新增界面沿用中文，未做完整英文界面切换。

## 6. 去标识化核查

- 对全部运行时文件（`index.js`、`client.js`、`providers.js`、`plans.js`、`usage.js`、`adapters.js`、`qianwen.js`、`export.js`、`package.json`、`cordis.patch.yml`、`locale/`）以及 `README.md`、`README.en.md`、`docs/` 执行正则检索（外部参考项目的 owner 名、仓库名、包名、品牌短名等），结果为 0 命中。
- 对安装到隔离 profile 的 `node_modules/dsh-api-limit` 目录执行同样的正则检索，0 命中。
- 在真实浏览器运行态的 `document.documentElement.innerHTML` 上检查参考名称，结果为 `false`。
- 没有复制参考仓库的安装器、市场 catalog、发布工作流、推广跳转或 git 元数据。

## 7. 清理结果

- 最终测试完成后，停止自建隔离宿主及其子进程，并结束所有以本任务目录为 `--user-data-dir` 的测试浏览器进程；实测 `127.0.0.1:53321` 与 CDP 端口 `9228/9229/9231/9233` 均返回无监听，未触碰用户正在运行的 DSH 主实例或日常浏览器。
- 删除本轮自建临时目录 `E:\dsh\Workspace\dsh-usage-port`（内含参考源码克隆/zip、E2E 隔离 `DSH_HOME`、Edge 测试 profile、pnpm 缓存、测试脚本、截图与下载文件），删除后核验目录不存在（`CLEANUP_VERIFIED_DIR_GONE`）。此前其他任务遗留的 E 盘目录未在本轮清理范围内，保持原样。
- 测试报告仅保留本文件；未向仓库根目录或 `docs/` 根目录散落临时报告。测试命令产生的临时目录/缓存均已重定向到 E 盘任务目录并随任务目录清理；仓库原有未跟踪的 `.production/`、`.dsh-code-index/` 与旧版本发布包未改动。
