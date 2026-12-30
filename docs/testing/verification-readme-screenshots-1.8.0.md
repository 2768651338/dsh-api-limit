# dsh-api-limit 1.8.0 README 截图更新验证记录

日期：2026-12-31（北京时间）。

## 1. 结论

README 的旧截图（2026-12-11 初始版本界面）已全部替换为 1.8.0 真实界面截图，并新增「用量与花费」与「左侧边栏圆环额度卡片」两张截图。中英文 README 共引用 7 张本地图片，逐张核对路径存在、PNG 格式与尺寸正常。未改动任何运行时 JS 或测试代码。

| 文件 | 尺寸（px） | 字节数 | 内容 |
| --- | --- | --- | --- |
| `assets/settings-light.png` | 1128×2542 | 394,574 | 亮色「全局设置」页签（开关、预算、字段、显示位置、圆环卡片形式） |
| `assets/route-light.png` | 1128×3702 | 513,170 | 亮色「模型服务商」选中 OpenDesign 的 Token Plan 查询配置与真实额度结果 |
| `assets/route-dark.png` | 1128×3702 | 517,117 | 暗色主题下同一 OpenDesign 查询卡片与结果 |
| `assets/dock-light.png` | 1008×104 | 21,427 | 输入框下方真实额度行（opendesign 5 小时/周窗口 + 用量花费胶囊） |
| `assets/script-light.png` | 1128×4224 | 510,060 | OpenDesign 切换到「自定义脚本」的未保存草稿界面与查询脚本示例 |
| `assets/usage-light.png`（新增） | 1128×3952 | 495,797 | 「用量与花费」：区间、预算、KPI、12 周热力图、每日趋势、用量分布（截止到「计价与口径」之前） |
| `assets/sidebar-light.png`（新增） | 528×614 | 40,294 | 左侧边栏圆环百分比卡片（89.82% / 35.2%）与用量花费卡片、用量入口 |

README 变更：`README.md` 与 `README.en.md` 各新增 4 行（`usage-light.png` 放入「模型用量与估算花费」小节开头，`sidebar-light.png` 放入圆环百分比说明之后），其余 5 条图片引用沿用原文件名与位置。

## 2. 真实环境与截图方法

- 宿主：在 `E:\dsh\Workspace\dsh-api-limit-readme-shots\iso` 安装 npm 官方 `@deepseek-ai/dsh@0.4.0-rc.2`（666 个包），独立 `DSH_HOME` 为任务目录下 `home`；通过 `node .../lib/bin.js web --no-open --host 127.0.0.1 --port 53480` 启动。未启动、修改或重启用户桌面端生产宿主与生产 profile。
- 插件：从仓库交付归档 `dsh-api-limit-1.8.0.tgz` 通过 `dsh plugin --profile web add file:./dsh-api-limit-1.8.0.tgz --ignore-scripts` 安装；实际显示页脚 `v1.8.0`。
- 数据：把本机 `E:\dsh\.credentials.yaml` 与 `E:\dsh\storages\dsh_api_limit_{cache,history,usage}.json` 复制到隔离 `home` 作为真实本地数据（不显示密钥/账号名称）。隔离 profile 只保留真实可用的 2 个查询配置：`deepseek-official`（显式引用 `DEEPSEEK_API_KEY`）与 `opendesign`（OpenDesign Token Plan）；宿主内置的 3 个服务商中 `DeepSeek Account` 未开启额度查询。截图顶部显示「2 / 3 个服务商已开启额度查询」。DeepSeek API 未在最终截图前重新查询，因此概览显示「待查询」；OpenDesign 展示真实缓存结果（5 小时 89.816%、7 天 35.199%）。
- 一次真实模型调用：为让输入框下方 `conversation.composer.dock` 渲染（该槽位仅在真实会话视图中出现），在隔离宿主中新建会话并选择 `opendesign / deepseek-v4.1-flash-eco-1214` 发送一条极短消息「你好」，使用真实 OpenDesign 额度完成应答；该调用只计入隔离 `home` 的用量副本（今日估算由 ¥0.85 变为 ¥0.875），未写入生产 `E:\dsh\storages`。`dock-light.png`、`usage-light.png`、`sidebar-light.png` 均使用该真实会话/账本状态。
- 浏览器：Playwright 驱动无头 Microsoft Edge，视口 1440×3600、`deviceScaleFactor: 2`、`locale: zh-CN`；每次流程新建 browser context；无网络拦截、无注入数据、无 Mock 响应。所有图片都裁剪自真实 DSH 页面，未包含宿主侧栏、用户头像、账号名称或聊天内容。
- 长图截取：设置弹窗内部滚动容器限制了高度（800px），为完整呈现长页面，仅在截图前用页面内样式把弹窗高度改为 `auto`、滚动容器改为 `visible`（不改插件 DOM、样式表或数据），再对 `.dshal-page` 元素执行浏览器截图；`usage-light.png` 另按页面「计价与口径」小节上沿裁剪，保留预算/热力图/趋势/分布等核心视觉内容。
- 输入框额度行：`dock-light.png` 使用隔离会话页面中 `.dshal-dock` 元素的真实渲染截图（2x），包含 opendesign 额度胶囊与「用量花费」胶囊两行。
- 侧边栏：在隔离 profile 的「全局设置」中把「额度显示位置」改为「左侧边栏底部」、卡片形式设为「圆圈百分比」并点击「保存设置」（状态显示「已保存。」），关闭设置后截取 `.dshal-sidebar-stack`。该保存只写入隔离 profile 的 `cordis.patch.yml`，未影响生产 profile。

## 3. 验证与回归

- `README.md` 的 7 个本地 `assets/*.png` 引用、`README.en.md` 的同 7 个引用全部存在且大小非零；图片徽章为外链，未做本地存在性要求。
- 7 张图片文件均为有效 PNG，按 IHDR 读取尺寸与上表一致。
- `npm test`：138 项，136 通过、0 失败、2 跳过（需 `DSH_API_LIMIT_LIVE=1` 的在线用例，未设置该环境变量）。
- `git diff --check`：退出码 0。
- 未修改任何 `.js`/`.mjs`/`.json`/`.yml` 运行时文件，故未重新执行完整宿主功能 E2E；本轮仅验证 README 渲染所需截图与文档引用。

## 4. 未验证范围与边界

- 截图为隔离 profile 的精选配置（2 个已配置查询），不是用户生产 profile 的完整服务商清单；生产 `E:\dsh\profiles\desktop` 的 12 个查询配置、私有中转站地址与余额均未进入截图。
- 仅对 `route` 页面分别截取亮/暗主题；`usage-light.png`、`sidebar-light.png`、`settings-light.png`、`script-light.png` 只截取亮色主题。
- `script-light.png` 是未保存的草稿状态（切换查询方式后界面显示的未保存提示与高亮保存按钮属于 1.8.0 真实行为），不表示脚本已保存或已试运行。
- README.en.md 原有正文与中文版的历史差异未在本轮调整，本轮只更新图片引用与新增截图说明。

## 5. 临时产物清理

- 停止隔离宿主后确认 53480 端口无监听；删除任务目录 `E:\dsh\Workspace\dsh-api-limit-readme-shots`（含隔离 DSH 安装与依赖、`home`、复制的凭据与存储副本、Playwright 脚本、全部探索与最终截图、npm/pnpm 缓存、日志），删除后 `Test-Path` 为 `False`（输出 `REMOVED`）。
- 未删除或修改仓库内交付的 `assets/*.png`、`README.md`、`README.en.md`、源码、既有文档与其他任务目录；未改动生产 `E:\dsh\storages` 与 `E:\dsh\profiles\desktop`；本轮未执行 git 提交或推送。
