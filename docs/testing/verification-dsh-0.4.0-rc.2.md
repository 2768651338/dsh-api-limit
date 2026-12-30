# dsh-api-limit 1.8.0 适配 DSH 0.4.0-rc.2 验证记录

日期：2026-12-30（北京时间）。目标宿主：`@deepseek-ai/dsh` `0.4.0-rc.2`（npm 官方包；本机桌面端内置版本同为 0.4.0-rc.2）。插件版本：`dsh-api-limit` `1.8.0`（`package.json.version`、`client.js` 的 `packageVersion`、页脚 `v1.8.0` 一致；`engines.dsh` 为 `>=0.4.0-rc.2 <0.5.0-0`；样式版本 `dsh-api-limit@1.0.9`）。

## 1. 结论

| 验证层面 | 结果 |
| --- | --- |
| 宿主版本准入 | 通过：1.7.0 会被 0.4.0-rc.2 拒绝；1.8.0 在全新 profile 中安装成功，不需要 `allow-version` 豁免 |
| 宿主侧 handler 与配置持久化 | 通过：`providers` / `overview` / `modelCatalog` / `saveSettings` / `save` 均 200，设置写入隔离 profile 的 `cordis.patch.yml` 且可回读 |
| 客户端设置页 | 通过：0.4.0-rc.2 打开「设置 → 模型 API 额度」不再出现 React error #310；四个页签、全局设置表单与保存回显正常 |
| 侧栏与主区域入口 | 通过：`sidebar.footer.action` 弹层、`main` + `sidebar.panellist` 独立用量页、`shell.overlay` 悬浮入口与 `Alt+Shift+U` 快捷键 |
| 隔离真实宿主 E2E | **39/39 通过，0 控制台错误，0 未捕获页面异常，0 失败网络请求，所有 `/api/dsh-api-limit` 请求均 2xx** |
| 自动化回归 | `npm test` 138 项：136 通过、0 失败、2 项默认跳过的在线用例；9 个运行时 JS 入口 `node --check` 通过；`git diff --check` 通过 |
| 最终归档 | `dsh-api-limit-1.8.0.tgz`，139,631 字节，SHA-256 `2427222a10461cce3a5d38568de39b2cd90d4c7b1e2159b630916a1da01175c2`；18 个文件，解包后全部 JS 通过 `node --check` |

发布结果：已提交并推送 `main`（功能提交 `57d6b73908186d21e806e967bbd626c1ba8b579b`），创建并公开 GitHub Release `v1.8.0`，并发布 npm `dsh-api-limit@1.8.0`；详细回执见第 7 节。没有改动用户桌面端生产 profile。工作树中此前未提交的 1.7.0 扩展（用量中心、预算、月历、导出、千问授权等）与本轮适配改动一并通过该提交进入 1.8.0。

## 2. 真实环境与方法

- 操作系统：Windows x64；测试运行 Node `v24.16.0`。
- 隔离宿主：在 `E:\dsh\Workspace\dsh-api-limit-040rc2\iso` 用 npm 安装 `@deepseek-ai/dsh@0.4.0-rc.2`（依赖 391 个 `@deepseek-ai/*` 包，隔离目录约 638 MB）；npm 缓存、pnpm store、`TEMP/TMP/TMPDIR` 全部重定向到 E 盘任务目录，不写 C 盘。
- 启动方式：清空 `DSH_PROFILE`、`DSH_PROFILE_DIR`、`DSH_WEB_URL`、`DSH_SESSION_ID`，设置独立 `DSH_HOME` 后执行 `node <iso>/@deepseek-ai/dsh/lib/bin.js web --no-open --host 127.0.0.1 --port <port>`；全程未修改或重启用户正在运行的桌面宿主（`127.0.0.1:49332`）。
- 安装方式：把 tgz 复制进隔离 profile 的 `profiles/web/`，执行官方 `dsh plugin --profile web add file:./dsh-api-limit-1.8.0.tgz --ignore-scripts`。全新 `home4` 安装最终代码包时没有执行 `allow-version`；全新 `home5` 安装文档更新后重打的最终归档时同样没有执行。
- 浏览器：无头 Microsoft Edge（`msedge`），Playwright 驱动（直接加载 `E:/dsh/profiles/desktop/node_modules/playwright`），每次运行使用全新 browser context、视口 `1440×980`、语言 `zh-CN`；无 cookie/storageState 注入。
- 数据与真实性：隔离 profile 使用宿主内置的 2 个服务商（`DeepSeek API`、`DeepSeek Account`），未配置任何 API Key。服务商查询配置保存使用默认 `deepseek` 预设，未点击「立即查询 / 试运行」，因此没有伪造上游响应或额度数据；用量账本为真实空账本（界面显示 `¥0.00`、0 次调用），本轮未注入假数据或参考项目代码。
- 宿主首次启动会弹出「预览版说明」「开始使用」引导弹窗；自动化脚本按宿主真实界面关闭这些弹窗后继续操作，不绕过宿主逻辑。

## 3. 0.4.0-rc.2 上的破坏点、修复与兼容核对

| 项目 | 0.3.x 上的原有行为 / 1.7.0 候选的问题 | 0.4.0-rc.2 的处理与结果 |
| --- | --- | --- |
| `engines.dsh` 版本准入 | 1.7.0 声明 `>=0.3.0-rc.2 <0.4.0-0`，0.4.0-rc.2 安装直接拒绝：`Plugin dsh-api-limit@1.7.0 is incompatible with dsh 0.4.0-rc.2: requirements {"engines.dsh":">=0.3.0-rc.2 <0.4.0-0"}`，并回滚 `package.json` / lock / `node_modules` | 1.8.0 改为 `>=0.4.0-rc.2 <0.5.0-0`，全新 profile 安装准入通过（无需豁免）；0.3.x 宿主继续使用 1.7.0 |
| 设置页 React Hook 顺序（`settings.section`） | 1.7.0 候选包在 0.4.0-rc.2 打开插件设置页时抛 `slot entry crashed in 'settings.section': Error: Minified React error #310`（调用栈落在 `useUnsavedGuard` 的 `useEffect`）。根因是 `Settings` 在 `if (!state) return …` 早退之后才调用 `useUnsavedGuard(dirty)`：首轮渲染 5 个 Hook，数据到达后第二轮调用 6 个 Hook | `client.js` 改为先计算 `dirty` 并调用 `useUnsavedGuard(dirty)`，再按 `!state` 早退；`dirty` 在 `state === null` 时为 `false`。0.4.0-rc.2 真实浏览器中设置页与「全局设置」页签正常渲染、保存并回显「已保存。」，无控制台错误 |
| 会话 ID 来源（停靠条 / 侧栏卡片 / 用量中心） | 0.3.0 起 `conversation.composer.dock` 已无 owner props；0.4.0-rc.2 中 `conversation.input.dock` 的 owner data 为 `InputZone = { session, input }`（身份字段为 `session.sessionId`），且 `SessionListState` 不再有旧 `current` 字段 | 新增 `sessionIdFromProps(props)`，依次读取 `props.sessionId`、`props.session.sessionId`；`readCurrentSessionId()` 改为优先取 `sessions.list` 快照中 `retainedBy.mainView > 0` 的会话（与官方 `uiSession` 同口径），最后保留旧宿主 `snapshot.current` 兜底；`tests/client.test.mjs` 补充两种宿主形状与优先级断言 |
| 备用悬浮入口位置 | 真实截图显示 `.dshal-float-btn` 固定在左下角（`left:16px; bottom:16px`），在 0.4.0-rc.2 侧栏底部覆盖宿主「更多」按钮与插件「用量 / 余额」入口 | `.dshal-float-btn` 改为 `right:16px; bottom:16px`；`.dshal-popover.dshal-floating-panel` 改为 `left:auto; right:16px; bottom:62px`；`STYLE_VERSION` 递增为 `dsh-api-limit@1.0.9`。E2E 几何断言：悬浮按钮 `left=1278, right=1424`（1440 视口）、与宿主按钮 `overlaps=[]`；悬浮面板 `left=716, right=1424, bottom=918`，侧栏右缘 `272` |
| 版本标识 | 1.7.0 页脚版本为 `v1.7.0` | `packageVersion` 更新为 `1.8.0`，E2E 读取页脚为 `v1.8.0` |

同时从 0.4.0-rc.2 安装包源码核对，本插件依赖的下列契约未发生破坏，并在真实宿主中被实际路径覆盖：

- 客户端模块装载格式仍为 `window.__ModuleLoader__.load({ id, factory(require) { … } })`，`dsh.client.inject` 目标 `@deepseek-ai/dsh-client-ui-settings` 仍存在。
- `dsh.client` 清单（`platform: "web"`、`immediately: true`、`inject`）可被 0.4.0-rc.2 识别，插件设置入口与样式（34,766 字符，version `dsh-api-limit@1.0.9`）正常注入。
- 槽位仍存在：`settings.section`、`conversation.composer.dock`、`conversation.input.dock`、`sidebar.footer.action`、`main`、`shell.overlay`、`sidebar.panellist`。E2E 中「用量与花费」页的入口偏好复选框均可用（`disabled=false`），证明 `main`、`sidebar.panellist`、`shell.overlay` 的 `ctx.slots.inject` 均已触发；`sidebar.footer.action` 的「用量 / 余额」按钮与 `main` 独立页实际打开成功。
- 宿主服务与 API：`connection.fetch.register`（`/api/dsh-api-limit` 200）、`llm.listProviders` / `listConfigurableProviders`、`storageDomain`、`configEditor.edit`、`credentials`、`settings.describe`、`modelDirectories.directoryFor` 均仍存在且签名未变；`llm/stream` 仍是 `(options, next)` 拦截签名（源码 `dsh-llm/src/index.ts:79`）；`deepseekAccount.getState` / `getBalance(client)` 的 `AccountClientMetadata = { version, locale, timezoneOffsetSeconds }` 形状未变。

## 4. 验证结果

### 4.1 自动化单元与静态检查

```text
npm test
ℹ tests 138
ℹ pass 136
ℹ fail 0
ℹ cancelled 0
ℹ skipped 2
```

- 138 项中 2 项为需 `DSH_API_LIMIT_LIVE=1` 的在线 TLS / DNS 用例，本轮未执行在线探测。
- 发布前复核：在仓库执行 `DSH_API_LIMIT_LIVE=1 npm test`，138 项全部通过（0 失败、0 跳过，耗时约 5.7 秒），两项在线 TLS / DNS 用例通过。
- 9 个运行时 JS 入口（`index.js`、`providers.js`、`plans.js`、`usage.js`、`vela-auth.js`、`adapters.js`、`qianwen.js`、`export.js`、`client.js`）全部通过 `node --check`；`git diff --check` 退出码 0。
- `tests/client.test.mjs` 新增覆盖：`sessionIdFromProps({ session: { sessionId } })`、直接 `sessionId`、空对象；`retainedBy.mainView` 优先于旧 `current`；`readCurrentSessionId()` 在 0.4.0 无 `current` 快照下取 `mainView` 会话；`STYLE_VERSION` 断言更新为 `dsh-api-limit@1.0.9`。

### 4.2 隔离真实 0.4.0-rc.2 宿主浏览器 E2E（最终代码包，全新 home4）

安装：`dsh plugin --profile web add file:./dsh-api-limit-1.8.0.tgz --ignore-scripts` 退出码 0，无 `allow-version`；profile `package.json` 依赖为本地 `file:`，bundles 为 `@deepseek-ai/dsh-base`、`@deepseek-ai/dsh-web-app`、`dsh-api-limit`。

| 编号 | 检查内容 | 实测结果 |
| --- | --- | --- |
| S00 | 宿主 `llm` 服务商目录就绪 | 通过；轮询 `providers` 直到 `{"status":200,"providers":2}` |
| S01 | 账号菜单 → 设置打开；导航含「模型 API 额度」 | 通过；导航按钮：通用设置、模型、模型 API 额度、Agent 预设、远程连接、打开配置文件、关闭 |
| S01 | 插件设置面板、页签、样式、页脚 | 通过；标题「模型 API 额度」；`0 / 2 个服务商已开启额度查询…`；四个页签 `多服务商用量总览 / 用量与花费 / 全局设置 / 模型服务商`；样式 `dsh-api-limit@1.0.9` / 34,766 字符；页脚 `v1.8.0`；无 React 崩溃与控制台错误 |
| S02 | 「全局设置」页签数据就绪后渲染（Hook 修复回归） | 通过；包含「启用用量查询」「保存设置」等完整表单 |
| S02 | 未保存改动提示 | 通过；把自动查询间隔改为 15 后出现 `#dshal-global-dirty` |
| S02 | 保存全局设置并回显 | 通过；`saveSettings` 返回 200，页面状态显示「已保存。」；再调 `providers` 回读 `settings.intervalMinutes === 15`；无控制台错误 |
| S03 | 模型服务商列表来自宿主 `llm` 服务 | 通过；`["DeepSeek API","DeepSeek Account"]` |
| S03 | 服务商查询配置保存 | 通过；点击「保存」后 `.dshal-route` 状态显示「已保存。」；`providers` 回读 `enabled=true, preset="deepseek"`（`kind` 由宿主协议在 API 形状中省略，总览按 `api` 展示） |
| S03 | 持久化到隔离 profile 补丁 | 通过；`home4/profiles/web/cordis.patch.yml` 含 `deepseek-official` 配置项（`configEditor.edit` 路径） |
| S03 | 总览与计数同步 | 通过；`overview.configuredProviders=["deepseek-official"]`；总览页显示「1 个已配置服务商」「DeepSeek API 待查询」；页头计数更新为 `1 / 2 个服务商已开启额度查询` |
| S04 | 侧栏底部入口渲染 | 通过；`sidebar.footer.action` 渲染「用量 / 余额 查看详情」 |
| S04 | 侧栏弹层打开、内容与焦点 | 通过；弹层含「账户额度速览」「用量与花费」；打开后焦点在 dialog 内（`focusedInside=true`）；触发按钮 `aria-expanded=true` |
| S04 | Esc 关闭并归还焦点 | 通过；弹层消失，`document.activeElement` 回到 `.dshal-launcher` |
| S05 | `main`、`sidebar.panellist`、`shell.overlay` 槽位挂载 | 通过；「用量与花费」入口偏好两个复选框均为 `checked=false, disabled=false`（槽位就绪）；勾选后侧栏「用量与余额」导航按钮出现，备用悬浮按钮出现 |
| S06 | 主区域独立用量页 | 通过；点击侧栏「用量与余额」后打开 `.dshal-main-host`，尺寸 `1160×980`，含「账户额度速览」「用量与花费」，不是弹层（`popoverOpen=false`） |
| S07 | 悬浮入口几何与遮挡 | 通过；悬浮按钮 `left=1278, right=1424, top=928, bottom=964`（1440×980 视口），与宿主按钮 `overlaps=[]`；悬浮面板 `left=716, right=1424, bottom=918`，位于侧栏右缘 `272` 之外 |
| S07 | 快捷键开关悬浮入口 | 通过；`.dshal-float-btn` 数量 `1 → 0 → 1`（`Alt+Shift+U` 关闭后再次开启；焦点不在输入控件） |
| S08 | 稳定性 | 通过；全部 `/api/dsh-api-limit` 响应 2xx；`errors=[]`（含所有 console error 与 pageerror）；`failed=[]`；无未捕获异常 |

日志汇总：`SUMMARY pass=39 fail=0`。测试过程中发现的真实问题均闭环修复或记录为环境边界：设置页 Hook 崩溃（修复后复测）、悬浮入口遮挡宿主「更多」（移至右下后几何断言通过）、首启弹窗误当设置弹窗处理（改为按宿主真实弹窗关闭及操作前重新确认后复测通过）。真实宿主测试脚本、截图与报告仅临时存放于 E 盘任务目录，未进入仓库或 npm 包。

### 4.3 最终归档

- 文档更新后重新打包（仅 `README.md`、`README.en.md`、`docs/usage.md` 文本变化；运行时文件未变）：

```text
dsh-api-limit-1.8.0.tgz  139631 B
SHA-256 2427222a10461cce3a5d38568de39b2cd90d4c7b1e2159b630916a1da01175c2
npm shasum ef55b5b6b2e532bd8a4ef01cd4bac2331bf455c2
18 个文件：LICENSE、README.md、README.en.md、adapters.js、client.js、cordis.patch.yml、docs/usage.md、export.js、icon.svg、index.js、locale/en.json、locale/zh-CN.json、package.json、plans.js、providers.js、qianwen.js、usage.js、vela-auth.js
```

- `sha256sum -c SHA256SUMS` 结果：`dsh-api-limit-1.8.0.tgz: OK`。
- 解包最终归档后确认：`name=dsh-api-limit`、`version=1.8.0`、`engines.dsh=">=0.4.0-rc.2 <0.5.0-0"`；18 个归档文件中全部 JS 通过 `node --check`；`client.js` 含 `dsh-api-limit@1.0.9`、`packageVersion='1.8.0'` 与右下停靠 CSS。
- 最终归档重新安装到全新 `home5`：`dsh plugin --profile web add file:./dsh-api-limit-1.8.0.tgz --ignore-scripts` 退出码 0，安装版本 `1.8.0`，无版本豁免记录。
- 运行时文件哈希核对（仓库 / home4 上 39 项全通过的安装包 / home5 上最终归档的安装包）逐文件一致，包括：`client.js` `bd104dcc9b2d2d47bce60db3d1d05d6e64c36def247625e0408bfb74b1b753ed`、`index.js` `70f76436aea51c854caa7c3fe6cd8aa1dc042f7228ab5916816899db97190c1a`、`package.json` `878ecd630499eabff0f5d63a2739c0b68c99a882181f947efa3d914a96396d17`，以及其余 6 个运行时 JS、`adapters.js` 等业务文件、`cordis.patch.yml`、locale 与 icon。最终归档仅在文档文本上与前一次打包不同，因此未对最终归档重复完整浏览器流程；39 项全通过针对的是运行时文件逐字节相同的代码包。

## 5. 未验证范围与边界说明

1. **真实模型流式调用与用量入账未在 0.4.0-rc.2 上实测**：隔离 profile 没有模型服务商凭据，未发起真实对话或 `llm/stream` 流式调用，也未做真实服务商余额账单对账。`llm/stream` 契约经 0.4.0-rc.2 源码核对仍为 `(options, next)`，入账逻辑由单元测试覆盖；本轮不声称真实调用入账或账单准确性已在 0.4.0-rc.2 实测。
2. **输入框附近停靠条与侧边栏额度卡片未在隔离环境实际显示**：0.4.0-rc.2 的 `conversation.composer.dock` / `conversation.input.dock` 已由宿主槽位目录与插件注册确认存在（组件单元测试通过，入口偏好槽位就绪），但隔离 profile 没有可选中的模型路由（会话显示「请选择模型」），无法触发停靠条的可见分支；该限制与 0.3.0-rc.1 时的验证边界一致，不是本轮兼容失败的替代结论。
3. **未验证 DS Bot 模式在 0.4.0-rc.2 下的行为**：本轮仅启动独立 DSH Web profile，未加载 `ds-bot`；`conversation.input.dock` 的 Bot 模式显示与双宿主互斥逻辑仍以组件单元测试为准。
4. **未验证在线供应商探测与人工授权**：未调用真实 Moonshot / Kimi、智谱 / Z.ai、OpenRouter 等余额接口，未完成千问网页人工授权，未安装 Ark CLI，也未挂载第三方 `creditBalance` 宿主服务；这些边界沿用 1.7.0 扩展验证记录。
5. **暗色主题实机截图未单独留存**：本轮悬浮入口位置调整仅修改定位相关 CSS（继续使用既有主题变量与圆角阴影），实机截图审阅为亮色主题；暗色主题代码级样式与对比度检查由 `npm test` 中的主题测试覆盖，未在 0.4.0-rc.2 实机逐屏复查暗色。
6. **发布与生产安装范围**：代码与文档已推送到 GitHub `main`、GitHub Release `v1.8.0` 已公开、npm `1.8.0` 已发布并读回（见第 7 节）。桌面生产 profile 未替换，仍使用原有 `1.7.0` 安装文件；如需在桌面端使用 1.8.0 需用户自行重新安装并重启，本记录不将其计为已验证项。npm 网页 2FA 的一次性授权由账号持有人在浏览器完成；本轮没有在日志或文档中记录任何密码、验证码或 token 值（临时 npmrc 已随任务临时目录清理删除）。

## 6. 临时产物清理结果

- 本轮临时产物集中在 `E:\dsh\Workspace\dsh-api-limit-040rc2`（隔离 DSH 安装与依赖约 638 MB、`home` / `home2`~`home5`、`e2e` 脚本/截图/报告、`logs`、`npm-cache` / `pnpm-store` / `tmp`、解包核对目录）；均为本任务自建，不含用户原有文件、源码、依赖或业务数据。
- 清理前已将测试范围、真实环境、执行方法、关键结果、失败项/修复闭环与未验证边界汇总至本文件；测试截图与脚本不随交付物保留。
- 清理执行：已停止全部本轮隔离宿主进程，确认 `53472`/`53474`/`53475` 端口无监听；删除 `E:\dsh\Workspace\dsh-api-limit-040rc2` 后核实路径不存在。未删除仓库内交付的 `dsh-api-limit-1.8.0.tgz`、`SHA256SUMS`、文档与测试源码，未触碰其他任务目录与桌面 profile。上述清理结果经删除后残留检查确认。
- 发布阶段临时目录 `E:\dsh\Workspace\dsh-api-limit-release`（含隔离 npm 登录配置 `npmrc`、npm 缓存与日志、Release 说明、草稿资产下载核验目录、解包核验目录、审计与发布日志）在发布读回与文档更新后删除并核实无残留；该临时 `npmrc` 中由 `npm login` 生成的 token 随目录一并销毁，未复制到项目或保留在 C 盘用户配置（桌面 `C:\Users\Administrator\.npmrc` 仅原有空 token 项，本轮未写入）。npm 发布进程已结束，临时终端会话已不再用于发布。

## 7. 推送、GitHub Release 与 npm 发布核验（2026-12-30）

### 7.1 提交与推送

- 按显式路径暂存本次范围（共 21 个文件）：源码与测试 `client.js`、`index.js`、`providers.js`、`plans.js`、`usage.js`、`adapters.js`、`qianwen.js`、`export.js`、`tests/client.test.mjs`、`tests/http.test.mjs`、`tests/plans.test.mjs`、`tests/adapters-export.test.mjs`、`tests/usage-extended.test.mjs`；清单与文档 `package.json`、`SHA256SUMS`、`README.md`、`README.en.md`、`docs/usage.md`、`docs/design/port-usage-analytics-and-safety.md`、`docs/testing/verification-usage-extensions-1.7.0.md`、`docs/testing/verification-dsh-0.4.0-rc.2.md`。未暂存仓库原有未跟踪 `.production/` 旧资产、本机 `.tgz` 产物或缓存目录。
- 暂存区 `git diff --cached --check` 退出码 0；提交 `feat: release 1.8.0 with DSH 0.4.0-rc.2 adaptation and usage extensions` 得到发布提交 `57d6b73908186d21e806e967bbd626c1ba8b579b`。
- `git push origin refs/heads/main:refs/heads/main` 单独执行并返回退出码 0，输出 `1234162..57d6b73 main -> main`；远端 `gh api repos/2768651338/dsh-api-limit/branches/main` 与 `git ls-remote origin refs/heads/main` 均读回 `57d6b73908186d21e806e967bbd626c1ba8b579b`，与本地发布提交一致。

### 7.2 GitHub Release

- 草稿先以 `--target 57d6b73908186d21e806e967bbd626c1ba8b579b --draft` 创建，标题 `dsh-api-limit 1.8.0`，Release 说明在任务临时目录编写，含适配修复、验证摘要、安装命令与校验值。
- 草稿读回：标签 `v1.8.0`、`isDraft=true`、`targetCommitish=57d6b73908186d21e806e967bbd626c1ba8b579b`；资产 id `972315549`（`dsh-api-limit-1.8.0.tgz`，`state=uploaded`，139,631 字节，`digest=sha256:2427222a10461cce3a5d38568de39b2cd90d4c7b1e2159b630916a1da01175c2`）与 id `972315554`（`SHA256SUMS`，`state=uploaded`，90 字节，`digest=sha256:48aa813739b947822c63d06b6e16f67fb52c474eedb75bf04de7177e877d0298`）。两个资产 id 单独读回一致。
- 从草稿下载两个资产到同一目录后执行 `sha256sum -c SHA256SUMS`：`dsh-api-limit-1.8.0.tgz: OK`。
- `gh release edit v1.8.0 --repo 2768651338/dsh-api-limit --draft=false --latest` 退出码 0，返回发布 URL `https://github.com/2768651338/dsh-api-limit/releases/tag/v1.8.0`。
- 正式发布读回：Release id `504090026`，`tag_name=v1.8.0`，`draft=false`，`prerelease=false`，`published_at=2026-12-30T15:00:21Z`，`target_commitish=57d6b73908186d21e806e967bbd626c1ba8b579b`；两个资产仍为 `uploaded` 且字节数、`sha256:` 摘要与本地一致。`gh release list` 显示 `dsh-api-limit 1.8.0` 为 `Latest`，1.7.0 不再标记 Latest。
- 标签 `v1.8.0` 为轻量标签，GitHub `git/ref/tags/v1.8.0` 与 `git ls-remote` 均解析到提交 `57d6b73908186d21e806e967bbd626c1ba8b579b`。

### 7.3 npm 发布与归档校验

- 初始状态：用户级 `C:\Users\Administrator\.npmrc` 只有空值 `//registry.npmjs.org/:_authToken=`，`npm whoami` 返回 401。为遵守不写 C 盘约束，本轮把 npm 登录配置、缓存与临时目录都放到任务临时目录（`npm_config_userconfig` 指向 E 盘临时 `npmrc`），执行 `npm login --auth-type=web --registry=https://registry.npmjs.org/` 后 `npm whoami` 返回 `txc2768651338`。
- 非交互首次 `npm publish` 返回 `EOTP`（PUT 401，需一次性密码）；改为在持久终端运行 `npm publish --ignore-scripts --access public --registry=https://registry.npmjs.org/`，npm 通过网页授权完成 2FA（日志中 `GET /-/v1/done?authId=***` 最终 200，`PUT https://registry.npmjs.org/dsh-api-limit` 返回 202），命令退出码 0 并输出 `+ dsh-api-limit@1.8.0`。网页授权由账号持有人在浏览器完成，未在对话、日志或文件中记录密码、验证码或 token。
- npm 提示“Your package is being processed and may take a few minutes to become available”；发布后轮询 registry 约 7 分钟，`/dsh-api-limit/1.8.0` 由 404 变为 200，`dist-tags.latest` 由 `1.7.0` 更新为 `1.8.0`（`time["1.8.0"]=2026-12-30T15:52:55.408Z`）。
- `npm view dsh-api-limit version dist.shasum dist.integrity dist.tarball maintainers` 读回：`version=1.8.0`，`dist.shasum=ef55b5b6b2e532bd8a4ef01cd4bac2331bf455c2`，`dist.integrity=sha512-JoY/E5Ufa7vcSfgLeckA0wCvAoCh9aEpC83R/7Winod2FAMqxVxyvh8SJ1FXwn32jvgtL/xFEg6Tk5xpu5xLHQ==`，`dist.tarball=https://registry.npmjs.org/dsh-api-limit/-/dsh-api-limit-1.8.0.tgz`，维护者 `txc2768651338`。
- Registry `latest` JSON：`fileCount=18`、`unpackedSize=502135`、`engines.dsh=">=0.4.0-rc.2 <0.5.0-0"`；下载 registry tarball 到任务目录核对：139,631 字节、SHA-256 `2427222a10461cce3a5d38568de39b2cd90d4c7b1e2159b630916a1da01175c2`，与本机交付归档及 GitHub Release 资产逐字节一致（`cmp` 字节相同）；解包 18 个文件全部齐全，全部 JS `node --check` 通过，`package/client.js` SHA-256 `bd104dcc9b2d2d47bce60db3d1d05d6e64c36def247625e0408bfb74b1b753ed` 与仓库一致。
- 发布前仓库 `DSH_API_LIMIT_LIVE=1 npm test`：138 项全部通过（136 项离线 + 2 项在线 TLS/DNS），0 失败、0 跳过。
- Release 之后的验证记录更新提交（仅文档变更）另行推送到 `main`；`v1.8.0` 标签与 GitHub Release 仍指向发布提交 `57d6b73908186d21e806e967bbd626c1ba8b579b`，npm 包以 `dsh-api-limit-1.8.0.tgz` 字节为准。
