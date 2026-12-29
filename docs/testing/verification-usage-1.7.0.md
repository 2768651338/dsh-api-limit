# dsh-api-limit 1.7.0「模型用量与花费」验收记录

日期：2026-12-23（北京时间）  
范围：本机模型用量账本、计价与区间聚合、设置页「用量与花费」、输入区快捷提示与全局显示开关。  
交付包：`dsh-api-limit-1.7.0.tgz`（已于 2026-12-30 发布到 GitHub Release `v1.7.0` 与 npm `dsh-api-limit@1.7.0`，见第 7 节）。

## 1. 本轮实现

- `usage.js`：新增纯函数计价与账本模块，按 DeepSeek 系列的输入未命中、缓存读、缓存写、输出分别计价；峰时为北京时间工作日 09:00–12:00、14:00–18:00，周末与已收录的 2026 年法定节假日按谷时；人民币展示按固定 1 USD = 7.1 CNY 折算。未收录或未知模型只统计调用次数与 Token，标为「未计价」，不猜测价格。
- 账本通过 DSH 插件数据域 `dsh_api_limit_usage` 保存在本机，只记录服务商 ID、模型、可选会话 ID、调用时间、Token 分类与估算金额；不保存提示词、回复或密钥。区间支持近 7 天、近 30 天、本月、全部，热力日历为周一起点的 12 周（84 格），日期边界按北京时间。
- `index.js`：监听宿主流式响应的 `usage` 事件并写入账本；使用宿主字段 `inputTokens`（未命中输入）、`cacheReadTokens`、`cacheWriteTokens`、`outputTokens`（思考 Token 已含在输出中），不重复累加；提供用量查询、刷新、概览与全局设置。关闭「启用用量查询」会停止新增记录，历史账本仍可查看。
- `client.js`：设置页新增「用量与花费」页签，包括时段切换、KPI、12 周活跃热力图、每日趋势（Token / 估算花费）、按模型/服务商/会话分布、计价口径与内置价目折叠表；有记录后在输入区附近（或侧边栏同一位置）显示快捷提示，可点击刷新并由全局设置独立关闭。
- 界面沿用宿主亮暗主题变量、等宽数字、状态动效与键盘焦点样式；金额说明明确标注为估算，不等同于实际账单。

## 2. 自动化与静态检查

执行时间：2026-12-23。

| 检查 | 结果 |
| --- | --- |
| `npm test` | **117 项：115 通过、0 失败、2 跳过**；跳过项为需显式开启在线探测的真实 TLS / DNS 用例 |
| `node --check` | `index.js`、`client.js`、`providers.js`、`plans.js`、`usage.js`、`vela-auth.js` 与 `tests/usage.test.mjs` 全部通过 |
| `git diff --check` | 退出码 0，无空白错误（仅提示 `package.json` 的 LF/CRLF 规范化将发生） |

新增/扩充测试覆盖：各 Token 分类与峰谷时段、模型别名和视觉模型变体、区间统计与周一起点 12 周热力日历、宿主真实流式 `usage` 事件入账及关闭记录、金额精度、账本持久化、未计价模型保留、7 天展示态与加载态、快捷胶囊、侧栏卡片以及月份标签不重复。

## 3. 真实隔离宿主端到端验证

- 环境：Windows 上真实的 DSH 0.3.0-rc.3 Web 宿主（`DSH NEXT.exe`，`--profile web --no-open --port 53115 --host 127.0.0.1`），使用**新建的 E 盘隔离 `DSH_HOME`**；无头 Microsoft Edge 经 CDP 驱动，视口 1440×1050，使用新浏览器 profile。
- 安装方式：`npm pack --pack-destination . --ignore-scripts` 生成包后，先在隔离 profile 执行 `dsh plugin --profile web remove dsh-api-limit`，再 `dsh plugin --profile web add <tgz> --ignore-scripts`，避免同版本旧缓存被 pnpm 判定为已是较新版本。
- 用户路径：加载真实首页 → 打开账号菜单 → 进入「设置」→ 点击真实设置导航中的「模型 API 额度」→ 进入「用量与花费」。
- 最终报告时间：`2026-12-23T08:16:31.859Z`（北京时间 16:16:31）。最终运行 **14/14 项全部通过，0 失败，无未捕获页面异常或 console error**。

| 验收点 | 实测结果 |
| --- | --- |
| 设置入口与版本 | 真实设置导航出现插件入口；页面显示标题、0 个已配置服务商、0 个有缓存结果与 `v1.7.0` 页脚；插件作用域 CSS 已加载 |
| 7 天展示 | 「估算花费 · 近 7 天」、调用次数、缓存命中率、估算声明与 v1.7.0 页脚均在真实 DOM；无 `undefined` / `NaN` |
| 热力日历 | 84 个热力格；月份 span 恰为 `["10月","11月","12月"]`，无重复 |
| 空账本 | 隔离 profile 没有服务商凭据，接口返回 0 次调用；空账本时每日趋势与用量分布正确显示空态（2 个 `.dshal-usage-empty`），不绘制无意义柱或列 |
| 时段切换 | 点击「近 30 天」后标题变为「估算花费 · 近 30 天」，`aria-selected=true` 的页签为「用量与花费」「近 30 天」「按模型」；热力格仍为 84 个 |
| 刷新 | 点击「刷新」重新读取真实账本接口；页面更新时间实测由 `更新于 16:16:28` 变为 `更新于 16:16:30` |
| 滚动与下部区块 | 设置对话框内部滚动容器滚动至最大偏移（908/908）；「每日趋势」「用量分布」「计价与口径」可见，页脚仍为 `v1.7.0` |
| 页面稳定性 | 浏览器 console error / 未捕获 exception 计数为 0；真实宿主左下连接正常，无旧 profile 残留会话导致的「连接异常」提示 |

### 本轮发现并修复的界面缺陷

真实宿主首轮验收发现热力日历月份标签重复显示为 `10月`、`11月11月`、`12月12月`。根因是旧算法对每周列内 1–7 日逐格寻找月初，跨月列会被重复标记。已改为按该列首日所在月份与上一列首日月份比较、变化时仅输出一次标签，并在 `tests/client.test.mjs` 增加月份 span 精确数组断言。修复后重新打包、覆盖安装并在真实隔离宿主复测：月份标签为 `10月`、`11月`、`12月`，新 profile 截图中无连接异常。

## 4. 交付包与安装一致性

最终包由 `npm pack --pack-destination . --ignore-scripts` 重新生成：

- 文件：`dsh-api-limit-1.7.0.tgz`，位于项目根目录。
- 大小：**96,660 字节**，共 **15 个文件**。
- SHA-256：`DE7A49AF9433D54AF323124D870F4941ABCEDBA87E41CDF48DDA6ACCA66A5CD2`。
- npm shasum：`351c2ee2430478d8c705085a1de03d7045401da2`。

将最终 tgz 在隔离 profile 再次 remove + add 后，安装目录与工作区的 `client.js`、`usage.js`、`index.js`、`README.md`、`README.en.md`、`docs/usage.md` SHA-256 全部一致。运行时文件 SHA-256（`client.js` `DDA6679F…D8F359`、`usage.js` `231ADDC9…B5547B`、`index.js` `4452D307…D54F96`）与最终真实宿主 E2E 所验证的安装完全相同。最终 E2E 之后仅修正了 README / 使用说明里“入口文件数量”的文案并重打 tar；运行时 JS 未改动，最终包重新安装后只核对了安装哈希，未改称在文案修正后重新跑过界面验收。

## 5. 边界与未验证范围

- 隔离 profile 未配置任何模型服务商凭据，真实宿主内没有发起模型调用，账本为空。真实宿主 E2E 验证的是安装、服务装配、客户端渲染、设置页真实操作、账本查询刷新和界面状态；**不代表**使用真实服务商凭据做了在线账单对账，也未验证真实流式 `usage` 账单。流式事件捕获与有数据时的图表/胶囊/侧栏展示由自动化测试覆盖。
- 界面金额为内置参考价估算值，不是服务商实际账单；不能替代第三方结算。
- 本文件第 1–6 节记录的是 2026-12-23 完成验收时的状态（当时未发布 npm、未推送 GitHub、未创建 Release 或标签）；发布结果见第 7 节。未改动用户主桌面 profile 的安装与真实账号数据。

## 6. 清理结果

- 已停止本轮自建的隔离宿主进程（包括最终验收后的 `DSH NEXT.exe` PID 48436），确认 `127.0.0.1:53115` 释放；未终止用户既有桌面宿主（`127.0.0.1:51015`）。
- 已确认本轮无头 Edge 测试进程与 CDP 9224 残留，再删除本轮自建临时验收目录 `E:\dsh\Workspace\dsh-api-limit-e2e\e2e2`（含隔离 `home`、浏览器 profile、验证脚本、报告与截图）；删除后 `Test-Path` 为 False。
- 测试报告中的报告、截图、脚本、日志仅作临时证据，不进入仓库或 npm 包；最终仅保留本验收文档与项目根目录的最终 tgz。仓库原有未跟踪的 `.production/` 旧资产未动。

## 7. 推送、Release 与 npm 发布核验（2026-12-30）

### 发布范围与提交

- 将工作树中 1.6.0（提交 `61d2499`：OpenDesign、搜索与多服务商用量预览）及 1.7.0 改动按明确路径暂存并打包提交 `de631e44235418d464b6e15df810824ee18702d4`；仓库原有未跟踪 `.production/`、本地 `dsh-api-limit-*.tgz` 与 `.dsh-code-index/` 未入库。暂存前将 Windows 工作树的 CRLF 规范化为 LF 后写入索引，与仓库既有 LF 约定一致。
- 推送前检测到 `git push` 报 `could not read Username`（`gh auth status` 正常但本仓缺少 HTTPS 凭据助手）；参照同级仓 `tokenView` / `track-meet-display` 的设置，仅在本仓配置 `credential.helper=wincred`，随后 `git push origin refs/heads/main:refs/heads/main` 退出码 0。远端 `refs/heads/main` 读回为 `de631e44235418d464b6e15df810824ee18702d4`，`git rev-list --left-right --count origin/main...main` 为 `0 0`。

### GitHub Release

- Release：https://github.com/2768651338/dsh-api-limit/releases/tag/v1.7.0 ，`isDraft=false`、`isPrerelease=false`、Latest；标签 `v1.7.0` 指向发布提交 `de631e44235418d464b6e15df810824ee18702d4`。
- 资产：`dsh-api-limit-1.7.0.tgz`（96,660 字节，SHA-256 `de7a49af9433d54af323124d870f4941abcedba87e41cdf48dda6acca66a5cd2`，state=uploaded）与 `SHA256SUMS`（90 字节，LF 换行）。将两项资产从 Release 下载回 `E:\dsh\Workspace\dsh-api-limit-release\verify` 后执行 `sha256sum -c SHA256SUMS`，结果 `dsh-api-limit-1.7.0.tgz: OK`。

### npm 发布与 registry 读回

- 原有 40 字符 `//registry.npmjs.org/:_authToken` 请求 `/-/whoami` 返回 401；执行 `npm login --auth-type=web --registry=https://registry.npmjs.org/` 后 `/-/whoami` 返回 200（`txc2768651338`）。
- `npm publish --ignore-scripts --access public` 触发网页 2FA，完成浏览器授权后返回 `+ dsh-api-limit@1.7.0`。registry 读回 `version=1.7.0`、`dist.shasum=351c2ee2430478d8c705085a1de03d7045401da2`、`dist.integrity=sha512-X5LPQEmU5dMHS5DlZ0vbA3kb4lew1K23wlvDMexWSOEiBdMCTm4ZK4gPDYXJAdmZz40OH8ebJnM6JoKwCotLVA==`。
- 从 `https://registry.npmjs.org/dsh-api-limit/-/dsh-api-limit-1.7.0.tgz` 下载回抽：96,660 字节、SHA-256 `de7a49af9433d54af323124d870f4941abcedba87e41cdf48dda6acca66a5cd2`，与 GitHub Release 资产及项目根目录交付包逐字节一致；15 个归档文件包含双份 README、`usage.js`、`docs/usage.md` 与 `locale/*.json`，不含本地 `.tgz`、旧校验和或 `.production/`。解包后对 `index.js`、`client.js`、`providers.js`、`plans.js`、`usage.js`、`vela-auth.js` 执行 `node --check` 全部通过。

### 验证边界与清理

- 本轮发布只做源码、归档、registry 与远端引用核验；未改动用户主桌面 profile 的安装与真实账号数据，也未以真实服务商凭据做在线账单对账（真实宿主 E2E 边界同第 5 节）。
- 发布过程临时文件集中在 `E:\dsh\Workspace\dsh-api-limit-release`（Release 说明与下载回读校验目录），不进入仓库或 npm 包；用户可见终端 `npm-publish` 在 publish 完成后仍保持空闲 shell，已关闭。
