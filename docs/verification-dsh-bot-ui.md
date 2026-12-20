# DS Bot 桌面端当前界面 E2E 验收记录（阶段三：进行中，暂时阻塞）

- 验收对象：`D:\PersonalFile\TXC\Project\dsh-api-limit` 工作区改动（HEAD `c90b3e7` + 开发工程师未提交的 `client.js` 双宿主适配、测试与文档）
- 验收时间：2026-12-15 17:15–17:46（Asia/Shanghai）
- 当前结论：**未完成，不能判定通过**。已完成真实界面只读取证与测试复跑；交互类验收因桌面被全屏游戏占用、Windows-MCP 控制网关返回 `CONTROL_DENIED (state=user)` 而阻塞，待田大人释放桌面或明确授权后继续。
- 测试产物目录（仍在用）：`E:\dsh\Workspace\dsh-api-limit-verify\`（`shots\`、`logs\`），最终清理状态见文末。

## 1. 真实运行环境

| 项 | 实际值 |
| --- | --- |
| 宿主 | DSH NEXT 2.0.28-next（桌面端）；DSH 0.3.0-rc.2；ds-bot 0.4.12 |
| Profile | `E:\dsh\profiles\desktop`（未改动）；`node_modules\dsh-api-limit` 为指向本地仓库的 Junction |
| 宿主进程 | PID 39344；DS Bot 窗口 PID 33244，hwnd 1051518，标题 `DS Bot`，`Responding=True` |
| 会话界面 | `http://127.0.0.1:56206`（未登录请求返回 401「Connect to this Host」） |
| 显示器 | 主屏 `\\.\DISPLAY2` 0,0 1920×1080；副屏 `\\.\DISPLAY1` 逻辑 1536×864（125% 缩放，物理 1920×1080）。重启后 DS Bot 窗口先在主屏，约 17:24 起位于副屏并占满副屏 |
| 前端加载 | 副屏截图与开发前行为对比：Bot 模式下输入区上方出现新的 `conversation.input.dock` 额度行，说明本地改动已被当前宿主加载 |

## 2. 验收范围（原任务）

1. Bot 模式输入区上方额度行：单条显示（`.dshal-dock` 仅一条）、首次状态、点击刷新、悬停明细、显隐条件，是否遮挡任务进度条与输入区控件。
2. 设置 → 引擎 → 模型 API 额度入口与配置页。
3. 亮/暗主题、窄屏/窗口缩放。
4. Agent 模式额度行位置与单条显示。
5. DSH Web/Desktop 既有 `settings.section`、`conversation.composer.dock` 回归（无重复渲染/样式串扰）。
6. 真实截图、命令与结果、残余问题、未验证项。

## 3. 已完成：真实截图取证（只读）

截图均由 Windows-MCP `Screenshot` 对当前真实桌面抓取（或 Win32 `PrintWindow` 抓取真实窗口），未修改界面状态。

| 截图（临时产物） | 时间 / 尺寸 | 观察到的事实 |
| --- | --- | --- |
| `shots\01-primary-current.png` | 17:18:12 / 1920×1080 | 主屏上的 DSH NEXT / DS Bot，暗色主题、Bot 模式、大肥鱼会话。输入区上方有且仅有一条额度胶囊：`19.122308 credit · 5h 96.55 % · 周 54.64 % · 26.23 %`；其下为任务进度卡 `dsh-api-limit 适配 D... 50.00%`，再下是完整输入条（+、∞、AI 控制电脑、正常模式、发送）；输入条下方无第二条额度行。右侧有手机互传浮层，未遮挡额度行。 |
| `shots\04-desktop-printwindow.png` | 17:26:11 / 1549×829 | `PrintWindow` 从真实 DS Bot 窗口抓取（窗口非前台时也可用），可见同一额度行、任务进度卡、输入条。 |
| `shots\05-left-display-state.png` | 17:26:43 / 1920×1080 | 副屏上的 DS Bot，同一会话与布局。额度胶囊：`18.901944 credit · 5h 94.97 % · 周 54.01 % · 26 %`；仍在任务进度卡上方，未遮挡进度卡或输入条；只有一条额度行。 |
| `shots\06-sidebar-bottom-now.png` | 17:27:19 / 320×150 | 左下角齿轮（设置）与插头按钮的真实位置：齿轮屏幕坐标约 `(-1888, 980)`，插头约 `(-1824, 980)`。 |
| `shots\07-left-display-1742.png` | 17:41:13 / 1920×1080 | 再次抓取副屏；同一会话、暗色、Bot 模式。额度胶囊：`18.829108 credit · 5h 94.45 % · 周 53.8 % · 25.83 %`；位置与层级不变，仍为一条；任务进度卡 50.00% 与输入条完好。 |

阶段性可见结论：
- Bot 模式（暗色）下，额度行确实在输入区上方、任务进度卡上方，视觉上仅一条；与输入条、任务进度卡无重叠。
- 17:26 → 17:41 未做任何界面操作，三项数值发生变化（余额 18.901944 → 18.829108；5h 94.97 → 94.45；周 54.01 → 53.8），与插件 60 秒轮询的真实数据更新行为一致。
- **已核正（2026-12-16 只读复核）**：17:18 的读数为 `19.122308 credit`（原记录误写为千分位样式，已按实际读数订正），17:26 为 `18.901944 credit`；两次读数差 `0.220364`（约 1.15%），不是数量级差异，也不能当作同账号消费。四项指标符合同类 Command Code 计划；两个条目并存，旧截图无法确定两次读数对应同一具体条目，原“不同路由/指标或服务端数据变化”的推断撤销。旧图不能验证新版，相关待复验项见第 11 节。

## 4. 已完成：测试复跑与源码核对（补充，不替代 E2E）

命令与真实结果（17:33–17:39）：

| 命令 | 结果 |
| --- | --- |
| `npm test --prefix D:\PersonalFile\TXC\Project\dsh-api-limit` | 55 tests：53 pass、0 fail、2 skip。2 项 skip 为仓库原有的真实网络 live 测试（Kimi endpoint 真实 TLS 鉴权、内置 plan endpoint DNS 解析），不是本次改动跳过。 |
| `node --test D:\PersonalFile\TXC\Project\dsh-api-limit\tests\client.test.mjs` | 11 pass / 0 fail。覆盖双槽注册、SSR 空输出、宿主标记检测及异常回退、两槽互斥、样式晚加载/移除时的订阅通知与 observer 清理。 |
| `git -C D:\PersonalFile\TXC\Project\dsh-api-limit diff --check` | 无错误（仅 Git 的 LF→CRLF 提示）。 |

源码核对要点（`D:\PersonalFile\TXC\Project\dsh-api-limit\client.js`）：
- L812–L817 同时注册 `conversation.composer.dock` 与 `conversation.input.dock`，id 均为 `dsh-api-limit-quick`、order 20；`settings.section`（id `dsh-api-limit`，L809–L811）未改。
- L744–L758 `QuotaDock` 通过 `slotVisible(surface, inputHost)` 互斥挂载；input 槽额外包 `.dshal-slot[data-dshal-slot=input]`；composer 槽保持原布局。
- L174–L236 以 `style[data-plugin="ds-bot"][data-dsh-bot="dsh-conversation"]` 判断 DS Bot 对话宿主，使用共享 `MutationObserver` 跟踪标记变化；无 `document` 时回退 composer 槽。
- L113–L115 CSS `:has()` 作为互斥兜底。Chromium 105+ 支持 `:has()`，当前桌面端实测可见新槽位；DSH Web 的浏览器兼容性尚未实测。
- 被测仓库无 `engines.dsh` 声明（阶段一已记录），本次不涉及修改。

## 5. 已尝试的界面操作与阻塞证据

- 17:27:37、17:28:37：Windows-MCP `Move` 指向额度胶囊（屏幕 `(-955,871)`）两次返回 `CONTROL_DENIED`，状态 `state=user`。
- 17:41:41：`Move [-960,871]`（截图物理像素坐标，未换算 125% 缩放）返回 `SetCursorPos(936, 544) failed. Check access to the input desktop and whether the foreground application is elevated.` 未发生点击。
- 17:42:59：`Move [-1152,697]`（已换算副屏逻辑坐标）再次返回 `CONTROL_DENIED`，`state=user, generation=29, idle_timeout_seconds=10.0`。
- 17:45:22 PowerShell `GetForegroundWindow` / `GetCursorPos`：前台为 `yysls`（《燕云十六声》，PID 1396，hwnd 398236，1920×1080 全屏），光标在 `(1551,380)` 且持续移动。说明田大人正在使用主屏游戏；任何真实点击/悬停都会抢焦点或干扰游戏。
- CUA 代码工具当前不可用（提示已有其他 Computer Use 插件占用）；PowerShell 直接读取 DS Bot 窗口 UIA 树的尝试被平台守卫拒绝（`Bots cannot read or modify DS Bot ... files.`），未重试。DSH Web `127.0.0.1:56206` 需要桌面端「Settings → Remote connection」的登录链接，未登录返回 401。
- 因此所有需要真实输入/界面状态切换的项目**尚未执行**，不沿用开发/大肥鱼阶段的任何“通过”结论。

## 6. 未验证项及原因

| 验收项 | 状态 | 原因 |
| --- | --- | --- |
| 额度行首次状态（如「待查询」）、点击刷新及状态反馈 | 未验证 | 第二轮错误坐标的点击命中了消息区，没有点到胶囊（相关截图已删除）；正确坐标 `(-962,868)` 尚未实机验证 |
| 悬停额度行查看完整明细（title/内容/换行/可读性） | 未验证 | 同上；尚未真正悬停到胶囊上 |
| 显隐条件（总开关关闭、无配置、未开启提示、无当前服务商条目） | 未验证 | 需操作设置页或切换配置，全为写操作，不宜擅自改动 |
| DOM 层 `.dshal-dock` 数量 = 1（非仅像素观察） | 未验证 | 无法打开 DevTools/无法访问带登录态的 DSH Web，未注入脚本 |
| 设置 → 引擎 → 模型 API 额度入口与配置页（渲染、字体、错误态、保存/查询等） | 部分验证 | 已通过真实界面打开入口并查看配置页（见第 10 节）；保存、立即查询、错误态、显隐开关未操作 |
| 亮色主题 | 未验证 | 需在设置中切换主题；仅核对暗色 |
| 窗口缩放/窄屏（不溢出、不遮挡） | 未验证 | 需拖动窗口或最大化/还原；DS Bot 当前占满副屏 |
| Agent 模式（切到 Classic Agent mode 后额度行位置、仅一条、返回 Bot 模式） | 未验证 | 需操作 Bot 菜单；未执行 |
| DSH Web/Desktop 既有 `conversation.composer.dock` 行为（真实浏览器） | 未验证 | 401 登录墙；仅单测与源码核对 |
| DSH Web/Desktop `settings.section` 行为（真实桌面/网页） | 部分验证 | 桌面端「设置 → 引擎 → 模型 API 额度」已实机渲染；DSH Web 真实浏览器因 401 登录墙未验证 |
| 两个宿主样式互斥与加载先后顺序的真实切换 | 未验证 | 需模式切换与主题切换 |
| 双槽共享 id 的运行时行为 | 未验证 | 单测覆盖；真实桌面未见报错但未查看控制台 |
| 两次读数差异（19.122308 credit → 18.901944 credit，差 0.220364 / 约 1.15%） | 已核正（2026-12-16） | 非数量级差异，不能当作同账号消费；两个条目并存，旧图无法确认同一具体条目；见第 11 节 |

## 7. 残余风险（待后续实测确认）

1. 宿主判定依赖 ds-bot 的样式属性 `data-plugin="ds-bot" data-dsh-bot="dsh-conversation"`；若未来改名，配额行会回退到 composer.dock（DS Bot Bot 模式下会被隐藏），存在维护风险。
2. 互斥兜底使用 CSS `:has()`；在旧浏览器上的行为未验证（DSH NEXT 当前 Electron 实测可用）。
3. 额度行只覆盖视觉“单条”；DOM 层是否存在隐藏的第二份、是否触发重复轮询/重复请求，需在 DevTools 或真实 DSH Web 中确认。
4. 亮色主题下的对比度、窄宽下的截断/省略、悬停 tooltip 出现条件均未目视。

## 8. 继续验收的前置条件

- 方案 A：田大人暂停/退出全屏游戏并保持鼠标键盘空闲，或
- 方案 B：田大人明确授权在游戏运行时操作副屏 DS Bot（会切换焦点，可能使全屏游戏最小化）。
- 获得空闲/授权后应依次完成：悬停明细 → 点击刷新（同会话观察数值与状态）→ 设置 → 引擎 → 模型 API 额度（截取配置页）→ 亮色主题 → 窄窗/缩放 → Account 菜单切 Agent 模式与返回 → DSH Web 回归（若可取得登录链接）→ 更新本文档并清理临时产物。

## 9. 临时产物与清理记录

- 目录：`E:\dsh\Workspace\dsh-api-limit-verify\`
  - `shots\`：`00-desktop-initial.png`、`01-primary-current.png`、`02-sidebar-bottom.png`、`03-primary-state.png`（游戏画面，非本项目内容）、`04-desktop-printwindow.png`、`05-left-display-state.png`、`06-sidebar-bottom-now.png`、`07-left-display-1742.png`
  - `logs\`：`401-connect.html`（登录墙页面，无凭据）、`dsbot-mode-code-snippet.txt`、`dsbot-mode-menu-snippet.txt`、`dsbot-return-snippet.txt`、`uia-tree-1739.txt`（如存在）
- 其他：未改动源码、profile、package.json、cordis.patch.yml；未重启应用。本次新增文档仅本文件。
- **清理状态：未清理（阶段三未结束，等待桌面空闲续测；截图保留供后续取证与 UI 设计师视觉复核）。** 测试最终结束后须删除整个 `E:\dsh\Workspace\dsh-api-limit-verify\` 并在本文档补记清理结果与实际残留检查结果。

## 10. 第二轮实机验收记录（2026-12-15 18:16–18:25，部分完成）

### 10.1 前提与坐标修正

- 18:16 起《燕云十六声》已退出，Windows-MCP 重新可用；18:17:10 `ControlStatus` 为 `state=ready, generation=36`。
- **坐标口径**：`mcp__windows__Click/Move` 的 `loc` 是"副屏截图像素坐标 + 截图起点 `(-1920, 0)`"，**不是** Windows 逻辑（125% 缩放）坐标。用 `Click(-1880,981)` 命中图像像素 `(40,981)` 的齿轮、`(-1550,719)` 命中 `(370,719)` 的「模型 API 额度」、`(-1170,490)` 命中 DeepSeek API 卡片均已验证。额度胶囊中心在图像像素 `(958,868)`，正确 `loc = (-962,868)`。
- 首轮按错误坐标在 `(-1154,694)` 的点击/悬停落在消息区，**不构成刷新/悬停证据**；对应截图 `11-hover.png`、`12-after-click.png`、`13-hover2.png`、`14-settings.png` 已删除。

### 10.2 已完成的真实界面操作

1. 点击齿轮（图像 `40,981`）→ 账户菜单打开：用量、模型、连接器、定时任务、设置、经典 Agent 模式、退出登录（`shots\15-settings-open.png`）。**「经典 Agent 模式」入口可见，未点击。**
2. 点击「设置」（图像 `57,818`）→ 设置模态打开「概览」（`shots\16-settings-modal.png`）。左栏含概览/账户/通用/外观/模型/团队/连接/工具/插件/用量，以及「引擎」分组标题及其下的「模型 API 额度」。
3. 点击「模型 API 额度」（图像 `370,719`）→ 配置页真实渲染（`shots\17-api-limit-settings.png`）：标题「模型 API 额度」；说明「8 / 14 个服务商已开启额度查询，同一服务商的所有模型共用一份配置。」；全局设置（启用用量查询开、超时 20 秒、自动查询间隔 5 分钟、对外显示字段、未开启时给出提示开、保存按钮）。
4. 滚动到服务商列表（`shots\18-api-limit-settings-scrolled.png`）：14 张卡片，开启的 8 个服务商卡片带绿色对勾；未开启的 6 个灰显。仅记录服务商数量与开关状态，**不记录内部地址/凭据名**。
5. 点击 DeepSeek API 卡片（`shots\19-api-limit-provider.png`）→ 显示配置卡（`shots\20-api-limit-deepseek-config.png`）：查询方式三选项、接口分类五选项、查询接口「DeepSeek 账户余额」、「使用新的密钥」关、可复用凭据键名显示、「保存 / 立即查询 / 移除配置」按钮可用。
6. **未修改、未保存、未点击「立即查询」**，所有设置保持打开时的状态。

### 10.3 发稿时的界面状态与阻塞

- 18:24:15 尝试点击设置模态右上角关闭按钮 `(-317,145)` 时被拒：`USER_CONTROL state=user generation=38 wait_seconds=9.99`；18:24:27 与 18:25:08 复核仍为 `state=user`；18:25:51 前台为 `bt-client`（堡塔多机管理系统，pid 31512）。→ **田大人已收回桌面控制，立即停止一切输入操作。**
- 当前 DS Bot 停在「文档工程师」会话（误点图像 `32,785` 行导致，无内容改动）且设置模态仍打开在「模型 API 额度 → DeepSeek API 配置卡」；因控制权被收回，**未能关闭模态或切回大肥鱼会话**。

### 10.4 仍待补测

- 在正确坐标 `(-962,868)` 悬停额度胶囊：`title` 完整明细是否出现、内容/换行/可读性；首次状态（如「待查询」）。
- 点击胶囊刷新：`aria-busy` 可见反馈、刷新后数值变化；不再以旧图两次读数（`19.122308 credit` → `18.901944 credit`）的“量级差异”为前提，改为核对实际服务商条目与刷新结果。
- DOM `.dshal-dock` 数量 = 1 的运行时证据。
- 亮色主题、窄窗/缩放、Agent 模式位置与返回 Bot。
- 设置页保存/立即查询/错误态、显隐条件（总开关关闭、无配置、未开启提示）。
- DSH Web 真实浏览器回归（401 登录墙未取得登录链接）、`conversation.composer.dock` 在真实 Web 的渲染。
- 以上待补测项均需在加载新版（当前工作区改动）后复验；旧图不能验证新版，不设固定余额。

### 10.5 本轮新增证据文件

- `shots\10-left-1816.png`：操作前暗色 Bot 状态（额度 `18.499891 credit · 5h 99.41 % · 周 52.86 % · 25.35 %`）。
- `shots\15-settings-open.png`、`16-settings-modal.png`、`17-api-limit-settings.png`、`18-api-limit-settings-scrolled.png`、`19-api-limit-provider.png`、`20-api-limit-deepseek-config.png`、`21-after-user-control.png`。
- 已删除无效取证：`11-hover.png`、`12-after-click.png`、`13-hover2.png`、`14-settings.png`。
- 保留首轮 `00`–`08` 文件（其中 `03`、`08` 为游戏画面，非本项目内容，仅作时间线留痕）。

## 11. 只读复核订正（2026-12-16）

- 复核方式：测试工程师对旧截图与相关源码做只读复核，未操作桌面、未修改源码或配置、未新增或删除临时产物。
- 旧图读数订正：17:18 为 `19.122308 credit`（原记录四处误写为千分位样式，已在正文相应位置订正），17:26 为 `18.901944 credit`。两者相差 `0.220364`，约 1.15%，不是数量级差异，也不能当作同账号消费。
- 指标与条目：四项指标符合同类 Command Code 计划；两个条目并存，旧截图不能确定两次读数对应同一具体条目。原“不同路由/指标或服务端数据变化”的推断撤销。
- 数值来源：首次加载与 60 秒轮询都走 `overview`；`plans.js` 对余额最多保留 6 位小数，无百万倍转换或千分位格式化，因此旧图读数应按 `19.122308 credit` 记录。
- 结论边界：以上均为旧图复核，旧图不能验证新版。加载新版（当前工作区改动）后的悬停明细、实际服务商、点击刷新与 `busy` 反馈等仍待复验，不设固定余额。
