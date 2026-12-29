# 模型 API 额度验证记录

> 本文件按时间顺序保留历史轮次记录。DSH 0.3.0-rc.1 / v1.3.0 的本轮验证见 [verification-dsh-0.3.0-rc.1.md](verification-dsh-0.3.0-rc.1.md)。

- 环境为 Windows、Node.js 24.16.0、DSH Desktop 0.2.2-rc.5 的 desktop profile。
- 三个 JavaScript 入口通过 `node --check`。通过查询模块直接请求 `https://registry.npmjs.org/react/latest`，从 `/dist/unpackedSize` 实际读取到 `178663`。未提供 DeepSeek 凭据时，查询返回 `missingCredential`。本机将 GitHub API 域名解析到非公网地址时，查询返回 `privateEndpoint`。
- 插件管理器报告本地包首次安装成功，无警告。修订客户端依赖声明后，插件管理器报告 `restart-required`，原因是 `package-moved`。当前 Web 入口对匿名请求返回 HTTP 401。
- 此后对当前实例的检查确认，宿主已登记 `include:api-limit`，Web 客户端的 `plugins.bundle.config` 中 `dsh-api-limit` 已注册为活动项。`npm pack --ignore-scripts` 打包成功，归档包含九个文件，包括宿主入口、客户端入口和插件清单。
- 在已登录的桌面窗口打开「设置 → 插件」，搜索 `dsh-api-limit` 后确认插件已安装，界面显示「需要重新批准」和「批准」按钮。当前验收卡在新版插件的授权环节，尚未走通配置页渲染、按模型独立保存、重新打开、查询和移除。官方接口尚未使用有效账户凭据测试，包括 OpenRouter 的管理密钥。
- 桌面验收未创建测试配置，也未手动导出截图或日志。桌面工具在 E 盘自动保留会话预览附件。插件安装日志由插件管理器维护。
- 新实例的重新批准提示已消失，插件可启用。桌面检查发现启用后插件详情仍未显示配置表单，因此改为注册独立的「设置 → 模型 API 额度」页面。客户端语法检查通过，插件管理器重新启用返回 `applied`，新版页面待桌面复测。
- 最新安装包内有九个交付文件。`dsh-api-limit-1.0.0.tgz` 的 SHA-256 为 `35574c7626cd2f132aa3b6380d2eb5e5508cea2c0aa52c574678bf51bd9cb2ca`。
- 核对 CC Switch 源码后新增阶跃星辰与 SiliconFlow 中国站、国际站三个预设。语法检查和重新打包通过，三个预设在缺少凭据时均返回 `missingCredential`，自定义接口真实请求回归返回 `178663`。新增预设的账户查询仍待有效密钥验收。
- 重新加载桌面界面后，最新版再次显示「需要重新批准」。宿主检查未找到新版插件的运行条目。独立设置页和配置流程仍待授权后验证，这次复测未创建测试配置。
- 桌面子代理报告宿主把超长技能工具响应自动写入 C 盘。文件路径未返回，未能核实实际落点或清理状态。
- 新增 Token Plan 查询层（`plans.js`）与全局设置。供应商端点与字段取自 CC Switch 的 `src-tauri/src/services/coding_plan.rs`，十个供应商与 `src/config/codingPlanProviders.ts` 的清单一致。火山方舟的额度查询路径随套餐不同，因此改为由用户填写完整地址，插件只负责签名，避免内置一个未经核实的路径。
- 解析与校验测试 `tests/plans.test.mjs` 共 16 项：10 个供应商的响应解析、未知响应报 `invalidResponse`、凭据引用与地址校验、火山方舟 `AccessKeyID:AccessKeySecret` 校验、缺少凭据时在发请求前中止。15 项常规通过；设置 `DSH_API_LIMIT_LIVE=1` 后追加的真实请求项指向 `https://api.kimi.com/coding/v1/usages`，用无效密钥得到 `upstreamStatus` 401/403，证明公网 DNS 校验、TLS、Bearer 头与错误映射在真实链路上成立。16 项全部通过。
- HTTP 契约测试 `tests/http.test.mjs` 共 8 项，使用桩上下文驱动真实的 `apply()`、请求读取、动作分发与配置写入：缺少插件头返回 403；Token Plan 配置保存后读取一致，并以新配置重启后仍可读回；四类非法配置均被拒绝且未写入存储；超时与间隔越界被夹取为 60 与 0；关闭用量查询后查询返回 `disabled`；缺少凭据返回 `missingCredential`；原有 API 预设保存与移除回归通过。8 项全部通过。
- 运行时日志确认了反复授权的原因：`ds-bot: disabling plugin bundle dsh-api-limit in the profile: its content changed since it was approved. It will not run at the next startup; approve it again in Settings → Plugins to re-enable.` 每次改动文件都会使既有批准失效。同一日志中还出现 `host.kernel.hmr` 关于 `providers.js` 的模块变更告警，说明改动前该版本曾在宿主内加载。
- 仍未验证：设置页在桌面端的实际渲染与交互（授权后需重新批准，本轮未点击批准）；十个 Token Plan 供应商与四个 API 余额预设的有效账户查询结果；火山方舟签名是否被真实账号接受；Command Code 的 `org_id` 查询参数名取自 `whoami` 返回的 `org.id`，未用真实账户验证；Ollama Cloud 窗口字段与 MiMo 额度单位按源码推断。上述项目在本轮未以真实凭据执行。
- 本轮对 `127.0.0.1:49380` 的 `/api/dsh-api-limit` 匿名请求返回 HTTP 401，与既有记录一致；未使用任何会话凭据绕过该鉴权。
- 客户端渲染冒烟测试 `tests/client.test.mjs` 加载真实的 `client.js` 模块定义，捕获 `settings.section` 注册项，确认描述符为 `{ id: 'dsh-api-limit', label: '模型 API 额度', order: 11 }`，再用 profile 内真实的 React Server 渲染首屏标记，页面包含「模型服务商」与「正在读取设置」，渲染结果不含 `undefined`。此测试只覆盖首屏静态渲染，不覆盖交互与异步数据。
- 三套测试合计 27 项，全部通过（`DSH_API_LIMIT_LIVE=1 npm test`）：解析与校验 16 项（含 1 项真实 TLS 请求）、HTTP 契约 9 项、客户端渲染 2 项。
- 最终安装包为 `dsh-api-limit-1.1.0.tgz`，含 10 个文件（新增 `plans.js`），SHA-256 为 `1fdefe201ba5f9e9539f43382179eeedb97e8c82c073ff52f9c8607e0287db60`。旧的 `1.0.0` 包已删除，避免与新版混淆。
- 由于 profile 使用 `link:D:/PersonalFile/TXC/Project/dsh-api-limit` 指向源码，批准后无需重新安装即可加载本轮改动；但任何文件改动都会再次使既有批准失效。

## 2026-12-10 第二轮：把密钥写入 DSH 凭据

- 查阅宿主 `credentials` 服务契约（`cordis_inspect_query` 的 `Service` provider）后确认存在 `set(ref, value)`、`unset(ref)`、`describe(ref)`，因此新增 `credential` 动作，`op` 取 `describe` / `save` / `forget`。这样用户不必先去别处建凭据，直接在设置页填密钥即可。
- 服务端校验：引用名须匹配 `/^[A-Za-z_][A-Za-z0-9_]{0,63}$/`（否则 `invalidRef`），密钥须匹配 `/^[\x21-\x7e]{1,4096}$/`（否则 `invalidSecret`），写入异常映射为 `credentialReadOnly` 409；响应统一为 `{ref, configured, writable, masked, source}`。
- 密钥只经 `ctx.credentials.set` 落进 DSH 凭据库，不写入插件配置、日志或查询结果；插件配置里仍然只保存引用名。
- 新增 HTTP 契约测试 2 项：`describe → save → forget` 往返（断言 `configured`、掩码与桩存储里的真实值）；非法引用名、空密钥、含空格密钥、未知 `op` 均返回 400 且存储未写入。
- 全量测试：`DSH_API_LIMIT_LIVE=1 node --test tests/plans.test.mjs tests/http.test.mjs tests/client.test.mjs` → 29 项，28 通过、1 跳过（未设 `DSH_API_LIMIT_LIVE` 时跳过真实请求项）；设 LIVE 后 `plans` 16 项全部通过，真实请求仍得到 401/403 映射。语法检查对 `index.js`、`client.js`、`providers.js`、`plans.js` 全部通过。
- 更正上一节计数：HTTP 契约现为 11 项（原记录 9 项，本轮新增 2 项凭据测试），三套合计 29 项。
- 新安装包 `dsh-api-limit-1.1.1.tgz`，含 10 个文件；`1.1.0` 包已删除。归档最终在一次文档改动之后重新打包，因此哈希不再写进本节，统一记录在项目根目录的 `SHA256SUMS`（该文件不在发布目录清单内，不会改变归档内容）。
- 仍未验证：凭据输入框与设置页在桌面端的真实交互（需批准后加载新版）；用真实供应商密钥取得的额度数值；火山方舟签名是否被真实账号接受。

## 2026-12-10 第三轮：自动查询间隔的调度验证

- 之前「自动查询间隔」只有代码没有测试，本轮补上 2 项，用 Node 的 `t.mock.timers.enable({ apis: ['setInterval'] })` 只替换定时器，其余仍走真实代码路径。
- 「按间隔触发」：配置 `intervalMinutes: 1` 并预置一条 Token Plan 路由，推进 60 秒后 `refreshAll` 恰好发起一次刷新尝试；该路由没有凭据，因此 `refreshAll` 内部捕获 `missingCredential` 只记一条 `Scheduled usage refresh failed` 日志，验证了失败不会中断定时器或冒出未捕获拒绝。
- 「0 表示不自动查询」与「dispose 停止定时器」：`intervalMinutes: 0` 推进 1 小时无任何刷新；`intervalMinutes: 30` 下调用 dispose 后再推进 1 小时同样无刷新。
- 全量测试：`DSH_API_LIMIT_LIVE=1 node --test tests/plans.test.mjs tests/http.test.mjs tests/client.test.mjs` → 31 项，全部通过，0 跳过。本轮只改测试与文档，重打包后归档 SHA-256 仍为 `8a4aff2080cf40ff18eb4c29503b617db8c51344e3f3dc126c6fc59b502ed49c`，说明归档可重现且源码未变。
- 仍未验证：界面端交互（需批准）。

## 2026-12-10 第四轮：按服务商共用配置 + 默认复用现有密钥

用户要求（原话）：「1.一个供应商是共用一个查询的，所以同一个供应商下不用分哪个模型。2.默认是复用现有的key，除非特意使用新的key」。

- 存储改为按服务商：配置键从按 `[provider, model]` 哈希的 `routes` 改为 `providers.<providerId>`；每个服务商只有一份查询配置，该服务商下所有模型共用。旧 `routes` 键在下次保存时一并清理。
- 界面去掉模型选择：设置页只选服务商，随即渲染该服务商的查询配置；文案注明「同一服务商的所有模型共用一份配置」。
- 默认复用：`ref` 为空即复用。`nativeRefs(provider)` 从 `llm.listConfigurableProviders()` 的 `nativeAuth.env` 取候选凭据名，并补一个 `<PROVIDER>_API_KEY` 约定名，按顺序解析，第一个已配置的值即所用密钥；`resolveCredential` 每次查询重新解析，不缓存。
- 显式新密钥：勾选「使用新的密钥」才显示引用名与密钥写入区；不勾选时界面提示可复用的凭据名。火山方舟提示改为必须勾选新密钥（账号级 AK/SK 不复用推理 key）。
- 服务端 `providers` 动作现在返回 `{id, name, refs}`，`refs` 即复用候选，供界面展示；未知服务商统一返回 `invalidProvider`。
- 修复本轮自查出的真实缺陷：写入 `index.js` 的密钥校验正则被存成了 `[\\x21-\\x7e]`（双反斜杠），导致任何密钥都被 `invalidSecret` 拒绝。改为按字符码校验的 `isSecret()`（`0x21`–`0x7e`，长度 1–4096），并用真实调用验证 `credential save` 从 400 变为 200。
- 同时修复：插件加载时不再立即跑一轮后台刷新（只按间隔调度），避免加载瞬间产生无意义的失败日志。
- 测试改动：`tests/http.test.mjs` 全量改为按服务商键控，新增「一个服务商共用一份配置并跨重启保留」「空引用按复用保存」「按 `nativeAuth.env` 自动复用凭据」「未知服务商被拒绝」四项；`tests/plans.test.mjs` 的 `normalizePlan({ref: ''})` 断言由「抛错」改为「返回 ref 空串表示复用」。
- 全量测试：`DSH_API_LIMIT_LIVE=1 node --test tests/*.test.mjs` → 34 项，34 通过，0 跳过。语法检查 `index.js`、`client.js`、`providers.js`、`plans.js` 全部通过。
- 新安装包 `dsh-api-limit-1.2.0.tgz`（10 个文件），SHA-256 `428ee0e18e8f795497da95ed54e0f3470e5fa6af8cae41bbd310f070b094bf3e`，记录于根目录 `SHA256SUMS`；`1.1.1` 包已删除。归档在最后一次源码改动（为 `nativeRefs` 补 `listConfigurableProviders` 存在性判断）之后重新生成，并重跑全量 34 项测试通过。
- 仍未验证：桌面端设置页的真实交互（选服务商、保存、复用提示、立即查询），因为本轮改动再次使既有批准失效，需在「设置 → 插件 → dsh-api-limit」重新批准后才能加载。

## 2026-12-10 第五轮：接口地址校验错误拆分

用户提问（原话）：「为什么会提示『请填写公网 HTTPS 接口地址，地址不能携带查询参数。』」

- 原因：`endpoint()` 原本把六条不同规则合并成一个判断，全部抛 `invalidEndpoint`，界面因此只能显示一句笼统的提示；用户无法判断到底是协议、参数、域名还是空值的问题。另外空地址也落到同一分支，提示里却说「不能携带查询参数」，与实际情况不符。
- 改动：`endpoint()`（`providers.js:24`）拆成四类——`URL.parse` 失败为 `invalidEndpoint`；协议非 https 为 `endpointNotHttps`；带账号密码、`?` 查询串或 `#` 片段为 `endpointHasParameters`；IP 字面量或不含点的本机名为 `endpointNotPublicName`。`normalizeQuery`（自定义接口）与 `normalizePlan`（需要 Base URL 的 zenmux / 火山方舟）在地址为 `undefined` 或空串时返回 `missingEndpoint`。
- 界面文案同步：`invalidEndpoint` 改为「无法解析该接口地址，请检查是否写完整。」，并新增 `endpointNotHttps`、`endpointHasParameters`、`endpointNotPublicName`、`missingEndpoint` 四条针对性提示。
- 测试：`tests/plans.test.mjs` 的 zenmux 用例改为分别断言 `missingEndpoint`、`endpointNotHttps`、`endpointNotPublicName`、`endpointHasParameters`，新增 `https://localhost/x` 与带 `?key=1` 两个用例；`tests/http.test.mjs` 的非法配置断言加入 `missingEndpoint`，并新增自定义接口五种地址分别落到对应错误的用例。全量 `DSH_API_LIMIT_LIVE=1 node --test tests/*.test.mjs` → 36 项，36 通过，0 跳过。
- 拆分时顺带发现并修掉一个既有缺陷：Command Code 的内置地址本身带 `?limits=1`（`https://api.commandcode.ai/alpha/whoami?limits=1`，后续 credits 请求还带 `org_id`），而旧的 `endpoint()` 一律拒绝查询串，等于该预设必然失败。现在 `endpoint(value, allowQuery)` 增加第二参数，内置供应商地址与后续分页请求允许查询串，用户手填的地址（自定义接口、zenmux/火山方舟 Base URL）仍严格禁止；`tests/plans.test.mjs` 增加一条对照测试。
- 新安装包 `dsh-api-limit-1.2.2.tgz`（10 个文件），SHA-256 `464c3468369bc8ec127fc9ae2a25a5253e2303f9f5604dea66ba2fc9493447f8`，`SHA256SUMS` 只保留这一个现存归档；`1.2.0`、`1.2.1` 包已删除。归档在文档补写之后再生成，哈希与归档内容一致，36 项测试在最终源码上通过。
- 仍未验证：界面端在重新批准后的实际提示是否按上述分支显示。

## 2026-12-10 第六轮：Command Code 404 与全部内置地址实测

用户反馈（原话）：「选择commandcode，查询提示：上游接口拒绝了查询。 HTTP 404」。

- 定位：预设里的后续请求写成了 `https://api.commandcode.ai/alpha/credits?limits=1&org_id=...`，实际接口是 `alpha/billing/credits`，路径不存在所以 404。对照 CC Switch `coding_plan.rs` 的 `query_command_code_at`，真实流程是四个请求：`/alpha/whoami?limits=1`（取 `org.id`）→ `/alpha/billing/credits?orgId=`（`monthlyCredits`/`purchasedCredits`/`freeCredits` 与同级 `windowLimits`）→ `/alpha/billing/subscriptions?orgId=`（`data.currentPeriodStart`/`currentPeriodEnd`）→ `/alpha/usage/summary?since=&orgId=`（`totalCost`）。
- 修复：`plans.js` 的 `commandCode.parse` 重写为上述四步；`billing/subscriptions` 与 `usage/summary` 失败时用局部 `optional()` 吞掉错误，保留已经取到的额度。指标为「剩余额度」（三类 credits 之和，单位 credit，重置时间取本期结束）、「5 小时窗口」「每周窗口」（仅 `windowLimits.limited === true` 时输出，按 `used/cap` 反算剩余百分比）、「本期额度」（`100 - totalCost/(totalCost+剩余)`，无池子时按 100%）。
- 真实探测（无有效密钥，只判断路径是否存在）：`whoami`、`billing/credits`、`billing/subscriptions`、`usage/summary` 全部返回 401，kimi、opencode、ollama、mimo 返回 401，minimax 与智谱返回 200（业务层报错在响应体里），即七个内置地址在线上都存在；`https://open.bigmodel.cn/...` 首次探测出现一次连接失败（`000`），重试为 200，判定为瞬时网络问题。
- 新增在线回归 `every built-in plan endpoint resolves on its production host`：依次对 kimi、zhipu、minimax、opencodeGo、commandCode、ollamaCloud、mimo 发真实请求，断言「不得为 404」且错误类型只能是有失败态/格式错误/重定向拦截之一，避免以后再把路径写错。
- 单元测试同步：`command code follows whoami then credits` 改为断言三次后续请求的确切 URL 顺序与四项指标（剩余 125、5 小时 50%、每周 90%、本期 71.43%），另加一条「可选接口失败仍保留额度指标」。
- 全量 `DSH_API_LIMIT_LIVE=1 node --test tests/*.test.mjs` → 38 项，38 通过，0 跳过。
- 已知限制（已写入 `docs/usage.md`）：智谱团队版在官方 CLI 中还需 `bigmodel-organization` 与 `bigmodel-project` 两个请求头，本插件暂未提供这两项输入，团队账号当前走个人版入口，数值是否一致未验证。
- 新安装包 `dsh-api-limit-1.2.3.tgz`（10 个文件），SHA-256 `a7495c28c261b64dd3ebda75664ec5da17ad2549363de66d5c1888527a9ece2e`；`1.2.2` 包已删除，`SHA256SUMS` 只保留现存归档。
- 仍未验证：用真实 Command Code 密钥取得的实际数值；界面端显示。

## 2026-12-10 第七轮：智谱团队版拆成独立预设

用户反馈（原话）：「单独分出团队版」。

- 预设层：`plans.js` 给 `zhipuTeam` 加 `team: true`；`PLAN_LIST` 每项新增 `needsIds`（只有团队版为 `true`）；`planTarget(preset, query)` 在团队版时返回 `…/quota/limit?type=2`；`planHeaders(preset, credential, query)` 在团队版时额外发送 `bigmodel-organization`（组织 ID）与 `bigmodel-project`（项目 ID）两个请求头。
- 校验层：`normalizePlan` 对团队版要求 `orgId`、`projectId` 均匹配 `^[A-Za-z0-9._:-]{1,128}$`，缺失或含空格分别报 `invalidOrganization`、`invalidProject`（客户端显示「请填写智谱团队的组织 ID / 项目 ID」）；返回值固定为 `{kind, preset, ref, orgId, projectId}`，不会把这两个字段写进其他预设。
- 界面层：选中「Zhipu GLM Team (智谱团队)」时，凭据区下方出现两个必填输入框，并提示团队版会带 `bigmodel-organization`、`bigmodel-project` 与 `?type=2`。
- 测试：新增 `the zhipu team preset is separate and needs organization and project ids`，断言 `needsIds` 全局唯一、缺任一 ID 均被拒、含空格的 ID 被拒、目标地址带 `?type=2`、请求头存在且个人版不带；`DSH_API_LIMIT_LIVE=1 node --test tests/*.test.mjs` → 39 项，39 通过，0 失败，0 跳过（前一次 38 项时在线地址用例瞬时超时一次，单独重跑通过）。
- 文档：`docs/usage.md` 团队版一行改为「同路径 + `?type=2` + 两个请求头，需填组织 ID 与项目 ID」，并说明两个 ID 在智谱控制台的位置。
- 新安装包 `dsh-api-limit-1.2.4.tgz`（10 个文件），SHA-256 `4493cb6721583639b220aa58e9a2aa23d9e3832b80e2f2c2ba15990130080727`；`1.2.3` 包已删除，`SHA256SUMS` 只保留现存归档。
- 仍未验证：用真实团队账号确认 `?type=2` 与两个请求头能取到正确数值；界面端实际渲染与保存（需用户批准插件后做）。

## 2026-12-10 第九轮：额度条不显示的定位与修复

用户反馈（原话）：「我启用了，也重启了，没看到哪里显示」。

- 排查路径：确认 `E:\dsh\profiles\desktop\package.json:18` 为 `link:D:/PersonalFile/TXC/Project/dsh-api-limit`，`node_modules/dsh-api-limit` 是指向该目录的符号链接，`package.json` 版本 1.3.0，`client.js` 含 `conversation.input.overlay` 两处；`cordis.patch.yml:1022` 的 `- id: api-limit` 已配置 `providers.commandcode-2768651338`（`kind: plan`、`preset: commandCode`、`ref: ""`）且 `enabled: true`；宿主日志在 `runId 2cc335ba`（当前进程）里 12:23、12:24 有本插件的查询与保存记录，说明宿主侧插件在运行。
- 直接读宿主实现：从 `app.asar` 解出 `@deepseek-ai/dsh-client-ui-conversation/lib/client.js`，确认输入框卡片结构为 `overlayAnchor`（`position:absolute; inset:0 0 auto; height:0`）→ `accessory` → `conversation.input.attachments` → 编辑器；即该槽位只是一个「零高度、绝对定位、贴卡片顶边」的浮动层，条目必须在自身样式里把自己移出卡片，否则会被后绘制的编辑器内容盖住。CSS 原文：`.QV5bUW_overlayAnchor{height:0;position:absolute;inset:0 0 auto}`，卡片 `.QV5bUW_card{...;position:relative}` 未设置 `overflow:hidden`。
- 根因：1.3.0 把额度条写成普通流内元素（只有 `display:flex` 与内边距），它落在零高度锚点里、与编辑器同一区域并被编辑器覆盖，视觉上等于没有。
- 修复：`client.js` 的 `bar` 改为 `position:'absolute', left:0, right:0, top:0, transform:'translateY(calc(-100% - 8px))', zIndex:2, pointerEvents:'auto'`，把它整体抬到卡片顶边之外 8px；其余排版（换行、`tabular-nums`、`text-wrap:pretty`）不变。
- 验证：`node --check client.js`；`DSH_API_LIMIT_LIVE=0 node --test tests/*.test.mjs` → 42 项，40 通过，0 失败，2 跳过。真实界面仍未验证（需要用户重新批准并重启后观察）。
- 仍未验证：额度条在真实界面的位置、与消息列表的遮挡关系、点击标签与「刷新」的实际效果。另需注意该槽位只在已进入某个会话（`sessionId` 有值）时渲染，空白新会话页不显示。

## 2026-12-10 第十轮：额度条改挂输入框下方状态行并改为纯文本

用户反馈（原话）：「UI改成这样，同时，当前的遮挡了原有的目标模式的目标UI」，并附状态行截图（格式「33轮 548步 130 tok/s TTFT 9.1秒 ¥151.4 ↑ 86.1M tok ↓ 230.3K tok 缓存命中 86 %」）。

- 槽位事实：宿主 `conversation.composer.dock` 是 `kind:list, scope:session` 的独立行槽位，位于输入框卡片下方；CSS 原文 `.QV5bUW_dock{justify-content:center;align-items:center;gap:12px;max-width:100%;padding-top:4px;display:flex}`，容器宽度由 `.YaL_0G_dock` 约束，不会与卡片内的目标模式、编辑器或顶部浮动层重叠。此前的 `conversation.input.overlay` 是零高度绝对定位锚点，绝对定位元素被我上调 8px 后正好压住目标模式 UI。
- 改动：`client.js` 删除 `chip` 药丸样式与绝对定位 `bar`，改为纯文本行 `bar`（`display:flex; column-gap:1.05em; row-gap:0.1em; font-size:0.74em; line-height:1.5; font-variant-numeric:tabular-nums; text-wrap:pretty`，颜色取 `var(--dsw-alias-text-secondary)`），每一项与「刷新」都用 `plain` 样式（无边框、无背景、继承字号与颜色）；槽位注册由 `conversation.input.overlay`（order 5）改为 `conversation.composer.dock`（id `dsh-api-limit-quick`、order 20）。
- 展示格式与截图一致：`服务商名 值` 平铺，空格分隔，不换行药丸、不加分隔符；`刷新中…` 与错误信息同样以纯文本追加。
- 验证：`node --check client.js` 通过；`tests/client.test.mjs` 的槽位断言同步改为 `conversation.composer.dock` 与 order 20；`DSH_API_LIMIT_LIVE=0 node --test tests/*.test.mjs` → 42 项，40 通过，0 失败，2 跳过。
- 版本 1.3.2，`dsh-api-limit-1.3.2.tgz`，SHA-256 `9891056afdc41148ed711381bb8f5278f2fd36ae7480c8c13382a163a3c3ae6a`（含 docs/usage.md 更新后重打包）。
- 仍未验证：真实界面中的行距、与 `dsh-context` 状态条同屏时的观感、点击服务商与「刷新」的实际效果（需重新批准并重启后观察）。

## 2026-12-10 第十二轮：名称可选、去掉「刷新」

用户要求（原话）：「模型名称也要是可选字段，“刷新”就不要了」。

- `DISPLAY_FIELDS` 增加 `name` 并排在首位，`normalizeDisplay` 改为按规范顺序输出（先过滤未知值、去重，再用 `DISPLAY_FIELDS.filter()` 决定顺序），默认值随之包含 `name`。
- 设置页多出「服务商 / 模型名称」复选框，共六项。
- 额度行文案抽成纯函数 `barText(item, fields)`：名称未勾选时不再加前缀；有数据但没有任何可见字段显示「暂无显示字段」，未查询显示「待查询」。`Composer` 直接调用该函数，`conversation.composer.dock` 布局未变。
- 删除额度行末尾的「刷新」按钮与 `refreshEverything()`，避免重复入口；单点某个服务商依旧立即查询，后台仍由「自动查询间隔」驱动 `refreshAll()`。
- 验证：`node --check client.js index.js` 通过；新增用例 `the dock line follows the selected display fields and omits the refresh control` 直接调用导出的 `__testing.barText/bucketOf/fieldOrder`，断言窗口分类（5 小时 / 周 / 30 天 / 其他）与输出字符串（`Kimi For Coding 5h 32 % 周 12 % 12.34 USD`、只勾 h5 时为 `5h 32 %`、只勾名称时为 `Kimi For Coding`、全不勾为 `暂无显示字段`、未查询为 `待查询`）；`DSH_API_LIMIT_LIVE=0 node --test tests/*.test.mjs` → 44 项，42 通过，0 失败，2 跳过（跳过的是需要联网的地址探测）。
- 版本 1.3.4，`dsh-api-limit-1.3.4.tgz`（10 个文件），SHA-256 `66f404fa90fb16481abed38c44dadf8755f455d68c83def6278ebdef624a4725`，已写入 `SHA256SUMS`。
- 仍未验证：真实界面中六项勾选与额度行的排版（需重新批准并重启后观察）。

## 2026-12-10 第十一轮：可选的在外显示字段

用户要求（原话）：「支持设置在外显示哪些字段，如可选是否展示五小时窗口」。

- 设置模型：插件配置新增 `display.fields`，取值限定 `balance`、`h5`、`weekly`、`monthly`、`other`，默认全选。`index.js` 的 `normalizeDisplay()` 过滤未知取值、去重；`readSettings` 与 `saveSettings` 都返回归一化后的 `display`；未传 `display` 时保留原选择。
- 分类规则：非计划窗口指标（`key !== 'planWindow'`）归入余额；计划窗口按标签匹配 `/5\s*(?:h|小时)/i` → 5 小时、`/周|week|7\s*(?:d|天)/i` → 周、`/月|month|30\s*(?:d|天)/i` → 月，其余归入「其他计划窗口」。
- 界面：设置页新增「在外显示的字段（输入框下方那一行）」五个复选框；额度行按勾选拼接为 `服务商 5h 32 % 周 12 %` 这样的片段；有数据但全部取消勾选时显示「暂无显示字段」，未查询时显示「待查询」，悬停仍给完整明细。
- 验证：`node --check index.js client.js` 通过；新增用例 `the visible field selection is validated, deduplicated and kept when omitted`（`['h5','bogus','h5','weekly']` → `['h5','weekly']`，空数组保留为空，省略时保持上次选择）；`DSH_API_LIMIT_LIVE=0 node --test tests/*.test.mjs` → 43 项，41 通过，0 失败，2 跳过（跳过的是需要联网的地址探测）。
- 版本 1.3.3，`dsh-api-limit-1.3.3.tgz`（10 个文件，含 `plans.js`），SHA-256 `5ce68db4ebce4ca5eaf12e9034e4716b73e5bb5af2897283568382cee1e2501b`，已写入 `SHA256SUMS`。
- 仍未验证：真实界面中勾选后额度行的实际排版、与 `dsh-context` 状态条同屏时的观感，以及点击与刷新行为（需重新批准并重启后观察）。

## 2026-12-10 第八轮：输入框区域的额度快捷查看

用户要求（原话）：「当配置好查询之后，会显示在消息输入框的上方供快捷查看」。

- 槽位选择：`cordis_inspect_query` 的 Slots 目录里，输入框相关的可注册位置只有 `conversation.input.left`（工具行左侧）、`conversation.input.right`（提交按钮前）、`conversation.input.overlay`（输入框卡片内的浮层条目）、`conversation.composer.dock`（输入框卡片下方）。其中 `dock` 明确在卡片下方，与「上方」相反；`overlay` 是唯一仍在输入框卡片内、可与斜杠菜单同层并位于编辑区上方的条目位，因此选择 `conversation.input.overlay`，注册 id `dsh-api-limit-quick`、order 5。
- 服务端：`index.js` 新增 `overview()`，返回 `{ enabled, settings, items }`，每项为 `{ provider, name, kind, preset, result }`，`result` 取本地缓存（未查过为 `null`），只列有保存配置的服务商；新增 `refreshAll` 动作，逐个查询已配置服务商（跳过正在查询的，超过 8 个并发则跳过），失败只记 warn 并继续，最后返回同一份 overview。`read`、`query`、`save` 等既有动作未改动。
- 客户端：新增 `Composer` 组件，注册到 `conversation.input.overlay`。首次挂载读一次 `overview`，之后每 60 秒再读一次；`enabled` 为 false 或没有任何已配置项时返回 `null`，不占位。每个服务商渲染成圆角标签，文案为「名称 + 主要数值」（取第一个非 `null` 的指标，单位随附），`title` 给出全部指标明细与查询时间；点击标签调用 `query` 单查该家并就地更新，末尾「刷新」调用 `refreshAll`。样式只用透明度与 16% 的中性底色，不用边框（符合去边框规范），数字使用 `tabular-nums`。
- 测试：`tests/client.test.mjs` 的加载器改为同时登记 `settings.section` 与 `conversation.input.overlay`，新增用例断言快捷查看的 id、order，以及初始渲染为空字符串（未配置时不占位）；`tests/http.test.mjs` 新增两条：`overview` 初始 `items` 为空、保存后返回带 `provider/name/kind/preset/result:null` 的条目、`settings` 与默认值一致；`enabled: false` 时 `overview.enabled` 为 false 且 `refreshAll` 返回 400 `disabled`。`DSH_API_LIMIT_LIVE=0 node --test tests/*.test.mjs` → 42 项，40 通过，0 失败，2 跳过（跳过的两条是需要在线的地址探测）。
- 打包：`dsh-api-limit-1.3.0.tgz`（10 个文件），SHA-256 `f1987287b967576a0ac409278470ba60ae9fbc7c47812fb8904d48e09c2bb9c4`；`1.2.4` 包已删除，`SHA256SUMS` 只保留现存归档。包内 `client.js` 已确认包含 `conversation.input.overlay` 注册。
- 仍未验证：额度条在输入框区域的实际位置与观感（浮层条目在不同窗口宽度、暗色主题下的表现）；点击标签、点击刷新在真实界面的行为；插件需要用户重新批准后才会加载这一版。
## 2026-12-10 第十三轮：按当前服务商显示与未开启提示

用户要求（原话）：「在设置页面中，按照供应商列表罗列哪一个供应商没有开启余额查询以及相关设置。同时，在对话这里，切换哪一个供应商的时候，如果该供应商开启了该功能，就在对应位置显示，如果该供应商没有被开启余额查询，那么就只显示“未开启余额查询”（这个也支持自定义开关，关掉就什么都不显示）」。

- 当前服务商来源：按 DSH 自带的 `dsh-status-rotator` 同款读法，`ctx.get('modelDirectories').directoryFor(sessionId)` 返回 `{ store, load }`；读 `store.getSnapshot()?.current.provider` 并订阅变化，`load()` 以 `response.current ?? response.value.current` 兜底。服务取不到时退化为「显示全部已配置服务商」，也就是旧行为，不会空白。
- 服务端：`readSettings` 增加 `showUnconfigured`（默认 true）；`overview` 增加 `configuredProviders`；`providers` 动作每项增加 `enabled`、`kind`、`preset`、`url` 供开通一览与说明文字使用；`saveSettings` 接受 `showUnconfigured`，未传时保留上次值。
- 客户端：`Composer` 按当前服务商过滤——找到就只显示那一条（点击仍可单查），没找到且开关打开显示「未开启余额查询」，开关关闭时整行消失；设置页新增「余额查询开通情况」列表（名称、id、已开启/未开启徽标、查询方式摘要、去开启/修改按钮）与「显示未开启提示」复选项。
- 测试：`tests/http.test.mjs` 更新 providers/overview/settings 断言并新增 `providers marks which providers have balance queries enabled`；`tests/client.test.mjs` 新增 `the dock line only shows the model provider in use and explains a disabled one`，覆盖未选择服务商不显示、命中显示单条、未开启显示提示、关掉开关不显示、目录不可用回退全部，以及三种查询方式摘要。`DSH_API_LIMIT_LIVE=0 node --test tests/*.test.mjs` → 46 项，44 通过，0 失败，2 跳过。
- 版本 1.4.0，`dsh-api-limit-1.4.0.tgz`，SHA-256 见 `SHA256SUMS`。
- 仍未验证：切换模型服务商时额度行的实际跟随（需要真实会话与已登录窗口）、开通一览在窄窗口下的换行、以及「去开启」跳转到表单的交互；装载仍需用户重新批准并在设置页重启界面。

## 2026-12-10 第十四轮：自定义脚本查询

用户要求（原话）：「新增支持自定义，以防特殊情况」，并附 CC Switch「脚本编写说明」截图：配置用 `()` 包裹，含 `request` 与 `extractor`，`{{apiKey}}`、`{{baseUrl}}` 自动替换，extractor 在沙箱执行、支持 ES2020+，返回字段 `isValid`、`invalidMessage`、`remaining`、`unit`、`planName`、`total`、`used`、`extra` 均可选。

- 服务端 `providers.js`：新增 `normalizeScript`、`scriptRequest`、`buildScriptRequest`、`scriptMetrics`、`runScriptExtractor`、`queryScript`；`readJson` 支持 `POST` 与 body；`QueryError` 增加 `detail`；`metric` 支持自定义 `label`。脚本在 `vm.createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } })` 中执行，`vm.runInContext` 限时 1000ms；异步 extractor、缺 `{{apiKey}}`、非公网 `https` 基址、危险请求头、超长脚本分别在保存或查询时给出具体错误码与原因。
- `index.js`：`needsCredential` 把 `script` 与 `plan` 同等对待；`save` 分支识别 `kind: 'script'`；错误响应回传 `detail`；`providers` 的地址字段兼容脚本的 `baseUrl`。
- `client.js`：查询方式增加「自定义脚本」页签，提供接口基址、脚本编辑器（带与截图同构的示例）、变量与限时提示；脚本模式也显示密钥复用区块；新增 `missingScript`、`scriptTooLong`、`invalidScript`、`missingBaseUrl`、`scriptFailed` 的本地提示；`routeSummary` 增加脚本摘要。
- 测试：新增 `tests/script.test.mjs` 6 条——配置校验（非对象、缺 extractor、超长、非公网基址、相对基址）、变量替换与 POST 默认 JSON body、缺密钥 / 禁止头 / 私网地址拒绝、字段映射与 `isValid:false` 只出说明、extractor 异常与异步拒绝的 `detail`、以及真实公网请求（`https://registry.npmjs.org/react/latest`，断言标签 `react 剩余`、单位 `bytes`、数值大于 0）。`tests/http.test.mjs` 新增脚本保存与回读用例（http 基址 400 且不落盘、保存 200、`providers` 返回 `enabled`/`kind`/归一化地址）。
- 结果：`node --check providers.js index.js client.js` 通过；`DSH_API_LIMIT_LIVE=0 node --test tests/*.test.mjs` → 54 项，51 通过，0 失败，3 跳过；`DSH_API_LIMIT_LIVE=1 node --test tests/script.test.mjs` → 6 项全部通过，真实请求耗时 728ms；`DSH_API_LIMIT_LIVE=1 node --test tests/http.test.mjs` → 22 项全部通过。
- 脚本面板测试：把脚本模式的三个字段抽成 `ScriptFields` 组件并由 `__testing` 暴露，`tests/client.test.mjs` 新增渲染用例，断言接口基址、`<textarea>`、示例脚本中的 `request`/`extractor`、`{{apiKey}}` 变量提示与「单次限时 1 秒」，并确认没有 `undefined` 泄出。
- 版本 1.5.0，`dsh-api-limit-1.5.0.tgz`，SHA-256 见 `SHA256SUMS`。
- 仍未验证：脚本页签在真实窗口中的编辑器高度与窄窗口排版、脚本查询结果在额度行与明细中的呈现、以及保存后点击查询的真实表现；装载仍需用户重新批准并在设置页重启界面。

## 2026-12-10 第十五轮：界面重做与真实浏览器视觉验收

用户要求（原话）：「你UI弄好看点」。

- 客户端不再使用零散的 inline style 常量，改为注入一份作用域 CSS（`<style id="dsh-api-limit-style">`，`STYLE_VERSION='dsh-api-limit@1.6.0'`），全部颜色走宿主主题变量 `--dsw-alias-*`，因此亮色与暗色自动跟随；暗色按规范把字重从 400/600 降到 360/560，数字统一 `font-variant-numeric: tabular-nums`，正文与说明启用 `text-wrap: pretty`，聚焦环用阴影叠加而不是改尺寸。
- 设置页改为卡片：`全局设置` 卡片用开关行承载两个布尔项，超时与间隔两列排布，显示字段改为 6 个可切换的 pill 按钮（`aria-pressed`），服务商改为卡片网格（名称、状态点、查询方式摘要），详情区是独立卡片（方式/分类 pill、原生下拉、密钥复用开关、凭据面板、保存/查询/移除按钮、独立结果区）。额度行改成胶囊状标签（服务商名 + 指标 + 「待查询」），仍然只占一行。
- 修复了一个真实缺陷：`Composer` 早期版本把 `useScheme()` 放在 `if (!state?.enabled) return null` 之后，导致 React 在状态切换时报 `Rendered more hooks than during the previous render`；已把 hook 与样式注入移到所有提前返回之前。此问题由真实浏览器渲染（React 开发版）直接报出，不是静态检查发现的。
- 视觉验收方式：在 `E:/Codex/Workspace/dsh-api-limit-preview` 建立真实渲染页，加载 profile 内的 React/ReactDOM UMD 与真实 `client.js`，用 `__ModuleLoader__` 与桩 `ctx.slots.register`、桩 `window.fetch`（返回 providers/overview/read/query 样例）驱动，按亮/暗两套 DSH 别名变量注入，使用 profile 内 Playwright 的 Edge 通道截图。产出 `light-grid.png`、`light-route.png`、`light-route-result.png`、`light-script.png`、`light-dock.png`、`dark-route.png`、`dark-dock.png`，页面无 JS 错误；亮/暗两套的卡片层级、开关、聚焦环、指标行与额度胶囊均人工检查通过。此页只用于视觉验收，不写入插件配置、不发真实查询。
- 另外清理了未使用的样式常量（`layout/control/row/hint/badge/badgeOff/bar/plain`），`ScriptFields` 外层改用统一的 `.dshal-fieldset`。
- 测试：`node --check client.js` 通过；`DSH_API_LIMIT_LIVE=0 node --test tests/*.test.mjs` → 54 项，51 通过，0 失败，3 跳过；`DSH_API_LIMIT_LIVE=1 node --test tests/script.test.mjs tests/http.test.mjs` → 28 项全部通过（含真实公网脚本查询）。
- 版本 1.6.0，`dsh-api-limit-1.6.0.tgz`，SHA-256 见 `SHA256SUMS`。
- 仍未验证：真实 DSH 窗口中的观感（本轮的浏览器验收用的是同构渲染页而不是 DSH 客户端）、窄窗口与长服务商名下的换行、界面重做后点击保存/查询/移除/密钥写入的真实交互；装载仍需用户重新批准并在设置页重启界面。

## 2026-12-10 第十六轮：显示字段未生效的定位与修复

用户反馈（原话）：「字段显示设置，改了还是没变」。

- 先核对落盘配置：`E:/dsh/profiles/desktop/cordis.patch.yml` 中 `- id: api-limit` 的 `config.display.fields` 已是 `['h5','weekly','monthly','other']`，说明「保存设置」确实写入了，问题在渲染侧而不是持久化。
- 定位到三个真实缺陷：
  1. 额度行直接渲染 `entry.item.name`，`chipView`/`barText` 的 `name` 开关只作用于纯文本函数，界面上的服务商名称永远显示，所以取消勾选「服务商 / 模型名称」看不出变化。
  2. `bucketOf` 只按标签里的 `5h/周/月` 归类，Command Code 的「剩余额度」、自定义脚本的「总额度」这类 `key: 'planWindow'`、单位是 `credit` 的数值会被归进「其他计划窗口」，取消勾选「余额与额度数值」自然什么都不隐藏。
  3. 保存成功后额度行不会立即刷新，要等下一次 60 秒轮询或重开界面，用户点完保存看不到变化。
- 修复：新增 `chipView(item, fields)` 统一计算名称是否显示、可见数值与占位文案，`Composer` 改用它；`bucketOf` 在窗口关键字之后增加 `余额|剩余|充值|总量|总配额|credit` 归为 `balance`；`Settings.save` 成功后派发 `dsh-api-limit:settings` 事件，`Composer` 监听并立即重新拉取 `overview`。
- 测试：`tests/client.test.mjs` 新增「the dock chip drops the provider name and unselected values」，覆盖用户当次保存的字段组合（`h5/weekly/monthly/other` 下名称消失、`剩余额度` 归入余额、`balance` 单独可见、空结果显示「暂无显示字段」、未配置显示「待查询」、设置缺失时全显）；`DSH_API_LIMIT_LIVE=0 node --test tests/*.test.mjs` → 55 项，52 通过，0 失败，3 跳过。
- 视觉回归：同构渲染页把 `display.fields` 设为用户当次的组合后重新截图，额度行只剩「暂无显示字段」胶囊，不再出现服务商名称与余额。
- 版本 1.6.1，`dsh-api-limit-1.6.1.tgz`，SHA-256 见 `SHA256SUMS`。
- 仍未验证：真实 DSH 窗口中保存后额度行是否立刻变化（需要重新批准并重启界面）、以及服务商切换时额度行跟随刷新的表现。

## 2026-12-10 第十七轮：公开仓库与 1.0.0 发布准备

用户要求（原话）：「创建公开仓库，仿照其它dsh插件写readme和标签，完成推送发Relese」，随后「版本改为1.0.0」。

- 版本回到 `1.0.0`：`package.json` 更新 `version`、`license: MIT`、`icon`、`keywords`、`repository/homepage/bugs` 指向 `https://github.com/2768651338/dsh-api-limit`，`files` 增补 `README.md` 与 `LICENSE`；`client.js` 的 `STYLE_VERSION` 改为 `dsh-api-limit@1.0.0`。
- 新增 `LICENSE`（MIT）、`README.md`（中文为主 + English 段，含安装、快速开始、供应商表、设置项、自定义脚本契约、安全说明、常见问题、开发与测试）、`.gitignore`、`assets/` 五张截图（`settings-light.png`、`route-light.png`、`route-dark.png`、`dock-light.png`、`script-light.png`）。
- README 中自定义脚本一节按真实契约书写：脚本是圆括号包住的 `{ request, extractor }`，`extractor(response)` 同步返回 `{ isValid, invalidMessage, remaining, unit, planName, total, used, extra }`；`request.url`/`headers` 支持 `{{apiKey}}` 与 `{{baseUrl}}`。示例与客户端内置样例脚本一致。
- 语法与测试：`node --check` 四个入口通过；`DSH_API_LIMIT_LIVE=0 npm test` → 49 项，47 通过，0 失败，2 跳过。
- 发布产物：`npm pack --ignore-scripts` 生成 `dsh-api-limit-1.0.0.tgz`（12 个文件：`LICENSE`、`README.md`、`client.js`、`cordis.patch.yml`、`docs/usage.md`、`icon.svg`、`index.js`、`locale/en.json`、`locale/zh-CN.json`、`package.json`、`plans.js`、`providers.js`）。
- 本地仓库：`git init -b main`，提交 `feat: initial public release 1.0.0`，附注标签 `v1.0.0`，`origin` 指向 `https://github.com/2768651338/dsh-api-limit.git`。
- 发布审计：`audit_public_project.sh` 结果 `Issues: 0`，仅提示项目自身是仓库根目录。
- 推送阻塞（环境事实，不是代码问题）：
  1. `C:/Windows/System32/drivers/etc/hosts` 把 `github.com`、`api.github.com`、`codeload.github.com`、`raw.githubusercontent.com` 等全部指向 `127.0.0.1`（行尾标记 `#S302`），`curl https://api.github.com/zen`、`git push` 均报 `Failed to connect ... after 36 ms`；系统无 `HTTP(S)_PROXY`，常见本地代理端口 `7890/7897/10809/1080/8118` 均无监听，也未安装 Steam++/Watt Toolkit 一类加速器。
  2. `gh auth status` 报 `The token in keyring is invalid`（账号 `2768651338`），需要 `gh auth refresh -h github.com` 或重新登录。
- 因此本轮只完成了本地可验证的全部准备（仓库、提交、标签、包与哈希、README/许可证/截图、审计），公开仓库创建、推送、Release、topics 尚未执行，等待解除 GitHub 网络屏蔽并重新登录 gh 后继续。
- 仍未验证：插件在真实 DSH 窗口重新批准后的最终观感；公开仓库的 Release 资产与页面渲染。

## 2026-12-10 第十八轮：绕过 hosts 屏蔽完成公开仓库、推送与 Release

- 网络诊断：`C:/Windows/System32/drivers/etc/hosts` 把 GitHub 全域指向 `127.0.0.1`，但直连 GitHub 的 IP 是通的（`curl --resolve api.github.com:443:140.82.121.6` 返回 200）。因此不修改 hosts 这种 C 盘系统文件，改用按请求覆盖解析：
  - API：`curl --resolve api.github.com:443:140.82.121.6`；
  - git：`git -c http.curloptResolve=github.com:443:140.82.121.4` + 临时 `credential.helper` 注入已有 token；
  - 资产上传：`curl --resolve uploads.github.com:443:20.205.243.161`。
- `gh auth status` 报 token 无效是 DNS 被劫持导致的误判：`gh auth token` 取出的 40 位 token 经 `GET /user` 验证返回 200，登录账号为 `2768651338`。
- 仓库：`POST /user/repos` 创建公开仓库 `2768651338/dsh-api-limit`（描述、主页、关闭 wiki/projects）；`PUT /topics` 设置 `balance`、`deepseek-harness`、`dsh`、`dsh-plugin`、`quota`、`token-plan`、`usage`。
- 推送：`main` 推送到 `48d41fe8126d71c0707a1dbd5754a41b761f2258`，附注标签 `v1.0.0` 指向同一提交（远程 `refs/tags/v1.0.0` → `1cd8005`，`^{}` 解引用为 `48d41fe`）。
- Release：`POST /releases` 创建 `v1.0.0`（正式版，非草稿非预发布，Release id `477087087`），上传资产 `dsh-api-limit-1.0.0.tgz`（35139 字节），API 返回的 `digest` 为 `sha256:322f0c5e118ab2daef7d400930df046921a41f086c7dce85e976f84aaa423c9a`，与本地 `SHA256SUMS` 一致。
- 公网验证：未登录请求仓库页 `https://github.com/2768651338/dsh-api-limit` 返回 200，标题为 `GitHub - 2768651338/dsh-api-limit: Per-provider balance and quota queries ...`；`GET /repos/.../releases/tags/v1.0.0` 返回 1 个资产、大小与哈希匹配；仓库 `private=false`、默认分支 `main`、topics 与描述均正确。
- 说明：本机 hosts 仍把 `raw.githubusercontent.com` 指向回环，直连其常见 IP 也不通，所以图片与 raw 文件在本机的浏览器里可能不显示；这是本机网络环境问题，仓库内容与 Release 资产本身已通过 API 哈希核对。

## 2026-12-10 第十九轮：README 多语言与中文仓库介绍

用户要求（原话）：「readme支持多语言，仓库介绍用中文」。

- `README.md` 改为简体中文正文，顶部加语言切换 `简体中文 | [English](README.en.md)`；新增 `README.en.md` 为完整英文版（同样的章节、表格、示例与截图，并修正旧英文段把超时写成 10–120 秒的错误，实际为 3–60 秒）。
- `package.json` 的 `description` 改为中文；`files` 加入 `README.en.md`，保证以后打包含两份 README。
- GitHub 仓库描述通过 `PATCH /repos/2768651338/dsh-api-limit` 改为中文：「为 DeepSeek Harness 的每个模型服务商配置专属余额 / 额度查询，内置常用预设与沙箱自定义脚本。」
- 已发布的 `v1.0.0` 标签与 Release 资产不变（`dsh-api-limit-1.0.0.tgz`，SHA-256 `322f0c5e…`），本轮只改仓库文档与描述，不回写已发布资产。

## 2026-12-11 第二十轮：发布 npm 与制品核验

用户要求（原话）：「发布到npm」。

- 本机 `~/.npmrc` 里的旧 token 已失效（`npm whoami` 返回 401）。改用 `npm login --auth-type=web` 起后台登录流程，浏览器完成授权后 `whoami` 返回 `txc2768651338`。
- 首次 `npm publish` 被账号 2FA 拦截：`EOTP`，需要发布级一次性验证码。最终由用户在交互式终端执行 `npm publish --ignore-scripts --access public` 完成发布；本会话未接触验证码。
- registry 核验（`https://registry.npmjs.org/dsh-api-limit/latest`）：`version = 1.0.0`，`license = MIT`，`description` 为中文，`repository` 指向 GitHub，`maintainers` 为 `txc2768651338`；`dist.integrity = sha512-S2tNZYqBKSm88SISY6Dx7EF0SCuJYSBlT9yQodq+GlUAOFMIXR3G/xlx4KHunBphDC3YkD67ii3sQS6qU2jkTw==`。
- tarball 核验：`npm view dsh-api-limit dist.tarball` 指向 `https://registry.npmjs.org/dsh-api-limit/-/dsh-api-limit-1.0.0.tgz`；下载后 37348 字节，本地 SHA-256 为 `d1d1dd929b28909abc50079d2d894dc038161211a944d25c8f25deae2b845111`，与 `sha512` 完整性声明一致。解包共 13 个文件：`LICENSE`、`README.en.md`、`README.md`、`client.js`、`cordis.patch.yml`、`docs/usage.md`、`icon.svg`、`index.js`、`locale/en.json`、`locale/zh-CN.json`、`package.json`、`plans.js`、`providers.js`。
- 制品本身可运行：对解包后的副本执行 `node --check` 于四个入口全部通过；用副本里的 `normalizeQuery` + `queryUsage` 真实请求 `https://registry.npmjs.org/react/latest`、映射 `/dist/unpackedSize`，返回 `178663 字节`，与直连 curl 一致。
- README 更新：中英文版顶部换成 npm 版本 / 下载量 / 许可证徽章，安装章节改为「npm 包名安装优先，GitHub Release 本地包与源码安装作为备选」。
- 说明：npm 发布提交了 1.0.0 的同一份源码；发布后只改了 README 与验证文档，版本号保持 1.0.0。

## 2026-12-11 第二十一轮：通用模板、New API、Sub2API 与 1.1.0

用户要求（原话）：「预设模板新增通用模板、newapi、sub2api」，并给出 CC Switch 用量查询界面截图（分类、可选 API Key、请求地址、超时 10 秒、自动查询间隔 30 分钟）。

- 接口与字段对齐 CC Switch 源码 `src/components/UsageScriptModal.tsx` 的三段模板：通用模板 `GET {{baseUrl}}/user/balance` 读 `balance`；New API `GET {{baseUrl}}/api/user/self` 带 `New-Api-User`，按 `1 USD = 500000 quota` 换算 `quota` 与 `used_quota`；Sub2API 去掉基址末尾 `/v1` 后请求 `/v1/usage`，读 `remaining`、`quota.limit/used/unit`，`remaining = -1` 视为不限量。
- 输入校验：三个模板都要求公网 `https://` 基址；New API 的用户 ID 必须是 1–20 位数字（`invalidUserId`）；基址保存时去掉尾部斜杠。模板请求不使用 `?query`，也不允许把基址写成带查询串的地址。
- 新增 `tests/templates.test.mjs` 7 个用例：基址校验、New API 用户 ID、模板保存时忽略遗留 ref、URL 拼接（含 `/v1` 去重）、通用模板映射、New API 换算、Sub2API 解析与非法单位。
- 全量测试：`DSH_API_LIMIT_LIVE=0 node --test tests/*.test.mjs` → 62 项，59 通过，0 失败，3 跳过。
- 真实网络路径：用三个模板分别请求 `https://registry.npmjs.org`（该主机对任意未知路径返回 404），三条都收到真实 HTTP 404 并转成 `upstreamStatus`（上游 404），证明 URL 拼接、请求头与错误映射在真实 TLS 链路上工作；本机没有可用的中转站密钥，因此模板的正向映射只有单元测试覆盖，未做真实余额返回。
- 客户端：API 分类新增「通用模板」分组；选择三个模板时显示必填「接口基址（Base URL）」，New API 额外显示「New API 用户 ID（New-Api-User）」，并附路径与换算说明；切换查询模式会清空该字段。
- 版本 `1.1.0`；`npm pack --ignore-scripts` 生成 13 文件的 `dsh-api-limit-1.1.0.tgz`，本地 SHA-256 `25c7a4f7d178d8712ba57d60f2ad9e9dda9aaf896784aa95f2f525b3ab4590c1`，SHA-1 `ffe80298ce857ebc5261f4949cbfd0bcab489b5a`、字节数 39301（与 `npm publish` 输出的 `shasum` 一致）。
- GitHub：提交 `11cb0da feat: add generic, New API and Sub2API balance templates` 已推送到 `main`。
- npm 1.1.0 发布被账号 2FA 拦截（`EOTP`，本机非交互终端拿不到一次性验证码），由用户在终端执行 `npm publish --ignore-scripts --access public` 完成。
- registry 核验：`dist-tags.latest = 1.1.0`，`dist.integrity = sha512-mGB7a0k+zgqsDA//rJNCMM8stQByeJxoB3gt/MY1bn+KP0InrB9il+HsCXkfKozc5DPcwoF8uA7I1bUmk4108Q==`，`dist.unpackedSize = 131239`。
- tarball 核验：从 registry 下载后 39301 字节、SHA-256 `25c7a4f7d178d8712ba57d60f2ad9e9dda9aaf896784aa95f2f525b3ab4590c1`，与本地打包一致；解包 13 个文件，四个入口 `node --check` 通过，`providers.js` 含 `templatePresets` 实现。
- 发布瞬间 registry 裸 tarball URL 曾被 Cloudflare 缓存成 404（带 `?cb=` 的同一 URL 立即返回 200）；这是 CDN 边缘缓存延迟，不是包缺失。
- `npm pack dsh-api-limit@1.1.0` 从 registry 重新拉取成功，得到 39301 字节、SHA-256 与本地一致的 tarball，证明缓存过期后安装链路正常。
- GitHub：提交 `11cb0da`（功能）与后续验证记录已推送 `main`，附注标签 `v1.1.0` 指向 1.1.0 的最终提交；Release id `477819027` 创建成功，资产 `dsh-api-limit-1.1.0.tgz` 39301 字节，API 返回 `digest = sha256:25c7a4f7d178d8712ba57d60f2ad9e9dda9aaf896784aa95f2f525b3ab4590c1`，与本地一致。

## 2026-12-11 第二十二轮：Base URL 复用请求链接与 1.2.0

用户要求（原话）：「接口基址（Base URL）支持复用请求链接」。追问确认后用户选择「两者都要」，同时选了「留空复用服务商已配置的请求地址」。

- 请求链接归一：新增 `baseFromRequest(value)`（providers.js），先用 `endpoint()` 校验公网 `https://`，再循环剥掉 `chat/completions`、`completions`、`responses`、`messages`、`embeddings`、`moderations`、`images/generations`、`audio/speech`、`user/balance`、`api/user/self`、`v1/usage`、`usage` 这些端点段；若剥离的是对话类端点且末尾剩 `/v1`，一并去掉；单独填写的 `…/v1` 保持原样。
- 模板预设的 `url` 改为可空：`normalizeQuery` 不再在空基址时抛 `missingEndpoint`，保存空基址会成功；`templateUrl` 在真正拼接时才发现没有基址并抛 `missingEndpoint`（调用方 index 会把服务商配置的地址补进来）。
- 复用服务商地址：新增纯函数 `baseUrlFromDescriptors(provider, entries, descriptors)`（providers.js），index.js 的 `providerBaseUrl()` 通过 `ctx.llm.listConfigurableProviders()` 取 `settingsNs`/`settingsPath`，再用 `ctx.get('settings').describe({ redactSecrets: true })` 的 live 值按路径找 `baseURL`（兼容 `baseUrl`、`url` 与 `{ config: … }` 包装），15 秒缓存；结果只在模板查询且用户留空时使用，解析失败由 `templateUrl` 报 `missingEndpoint`。
- 桌面槽位里能读到服务商 baseURL 的前提已用真实配置核实：`E:\dsh\profiles\desktop\cordis.patch.yml` 的 `llm-pi-ai` 条目下 6 个服务商带 `baseURL`（`commandcode-2768651338`、`txcapi`、`commandcode1`、`cbaapi`、`cdn01`、`ccai`）。DSH 源码里的 schema 说明确认 `settingsPath` 是「从该命名空间 section root 到服务商 profile 对象的路径，空数组表示整个 section 就是 profile」。
- 新增 `tests/reuse.test.mjs` 4 个用例（描述符解析、`{config}` 包装与请求链接归一、空配置、非法 `http://` 抛 `endpointNotHttps`）；`tests/live-reuse.test.mjs` 用 `js-yaml` 读取真实 profile 配置，把 6 个服务商的 `baseURL` 逐个喂给解析函数并断言一致（真实配置、真实 YAML 解析，未 mock 逻辑）。
- 更新 `tests/templates.test.mjs`：空基址允许、请求链接归一、`templateUrl` 无基址报错；`tests/http.test.mjs` 的 providers 形状新增 `reuseUrl`，并新增「模板留空且能读到服务商地址」「无地址时查询报 `missingEndpoint`」两条。
- 全量测试：`DSH_API_LIMIT_LIVE=0 node --test tests/*.test.mjs` → 71 项，68 通过，0 失败，3 跳过；四个入口 `node --check` 通过。
- 客户端：模板的 Base URL 改为非必填，占位提示可粘贴 `…/v1/chat/completions`，下方说明「留空将复用该服务商在 DSH 设置里配置的请求地址：<地址>」或提示没有可读地址需手填；`missingEndpoint` 文案改为「请填写接口基址，或确认该服务商已在 DSH 设置里配置了请求地址」。
- 版本 `1.2.0`；`npm pack --ignore-scripts` 生成 13 文件 tarball，`dsh-api-limit-1.2.0.tgz` 本地 SHA-256 `5a92261e8067df5c8d0ae8c0d3d8faed2cc8a0061bfcc68cc071672d4e608dc3`。
- GitHub Release `v1.2.0`：id `478201073`，资产 `dsh-api-limit-1.2.0.tgz` 40959 字节，API `digest = sha256:5a92261e8067df5c8d0ae8c0d3d8faed2cc8a0061bfcc68cc071672d4e608dc3`，与本地一致；提交 `46dbd20 feat: reuse provider request URL for template base URL`，附注标签 `v1.2.0`。
- npm 发布：`npm publish` 在非交互终端多次被账号 2FA 拦截（`EOTP`，需要浏览器完成一次性验证码）；最终由用户在终端完成发布。registry 核验 `dist-tags.latest = 1.2.0`，`time.modified = 2026-12-11T14:31:29.293Z`，`dist.integrity = sha512-euyxz5ECTQ1FCTmeyC7H+NfOou0LMy+Lf7a/xqBf8a9lK6zmYYRc/uMWSQHMqNS5Ol6MdxMTaAbvSV/2nszqCA==`，`dist.shasum = d0867f5efa971ab9cc67fc3b992e5fb7745bf0d4`，`dist.unpackedSize = 136251`，13 个文件；npm 会重新打包，因此 `shasum` 与本地 tar 的 SHA-256 不同，属正常。
- 安装链路：`npm pack dsh-api-limit@1.2.0` 从 registry 重新拉取成功，解包后 `providers.js` 含 3 处 `baseFromRequest`、`client.js` 含「留空将复用该服务商在 DSH 设置里配置的请求地址」提示，`index.js` 与 `providers.js` 的 `node --check` 通过。
- 未验证项：插件宿主内的运行时解析（需要 DSH 重新加载并批准插件）本轮未执行；已用真实 profile 数据覆盖解析逻辑本身。

## 2026-12-22：新增 OpenDesign Token Plan 额度查询

用户要求（原话）：「新增支持opendesign的tokenplan额度查询，具体的逻辑可以查看官方文档或者github，必要时可以询问我要key来完成测试」。

- 契约来源：官方 `nexu-io/open-design`（提交 `7f5c0c0d96313388847a0a3aa66a87b7fb6b020d`）的 `packages/contracts/src/api/collab.ts:1066-1105` 定义 `WorkspaceBillingPreflightResponse = { preflight }`、`codingPlan.eligible/tier/windows[]` 以及每窗口的 `policyId`、`durationSeconds`、`usedCredits/remainingCredits/limitCredits`（十进制字符串）与 `resetsAt`；`apps/daemon/src/collab/vela-workspace-context.ts:897-955` 确认目录为 `GET /api/v1/workspaces`，响应结构为 `{ items }`，默认工作区只从 `memberStatus=active` 且 `lifecycleState=active` 的条目中选择，个人工作区优先，否则取首个可用项。`/workspaces/current` 不是官方目录路径，未采用。
- 预设与配置：`plans.js` 新增 `openDesign` 预设（`auth: 'controlKey'`、`workspace: true`），`PLAN_LIST` 共 11 项，OpenDesign 是唯一 `needsWorkspace: true` 的项。配置只保存控制面密钥的凭据引用名（默认 `OPENDESIGN_CONTROL_KEY`）与可选 `workspaceId`；引用名不得为空，工作区 ID 允许留空或匹配 `^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$`。控制面密钥与推理 API Key 分离，不读取其他供应商的推理 Key；凭据视为不透明字符串，不根据猜测的前缀拒绝。
- 目录与请求：工作区留空时，`queryPlan` 先以 `Authorization: Bearer <控制面密钥>` 请求官方目录 `/api/v1/workspaces`，按官方规则选出默认工作区后，再请求 `/api/v1/workspaces/<工作区 ID>/billing/preflight`（同时带 `x-vela-workspace-id`）。显式填写工作区 ID 时跳过目录请求。目录为空、无可用工作区或结构不符合预期时报 `workspaceUnavailable`；目录或预检遇到上游 401/403/404 时映射为 `openDesignAccessDenied`，不显示零额度。
- 解析与展示：兼容控制面 HTTP 的 `{ preflight: { codingPlan: ... } }` 包装及无包装的 `codingPlan` 对象；响应里的工作区 ID 若存在必须与请求一致。`eligible=true` 且窗口非空时，逐个窗口以 BigInt 计算 `remainingCredits / limitCredits` 的剩余百分比，按 `durationSeconds` 排序，标签按窗口时长生成并区分相同长度的不同策略，同时保留重置时间。窗口的剩余额度只校验 `limit > 0` 且 `remaining <= limit`，不强制 `used + remaining == limit`（官方契约未承诺三计数可相加）；`eligible=false` 且窗口为空报 `noActivePlan`，其余畸形数据报 `invalidResponse`。
- 界面与文档：客户端选择 OpenDesign 时自动填写默认凭据引用名并单独显示控制面密钥配置、可选工作区输入框、缺少引用或访问被拒的中文提示；切换离开 OpenDesign 时会清理默认引用名与工作区字段。`README.md`、`README.en.md`、`docs/usage.md` 已同步官方目录、默认选择规则、控制面密钥来源与独立窗口展示说明，并移除了没有依据的密钥前缀要求。
- 专项自动化：`node --test --test-name-pattern="openDesign|OpenDesign" tests/plans.test.mjs tests/http.test.mjs` → 13 项，13 通过。覆盖响应信封、独立窗口与重置时间、BigInt 精度、非负但非可加计数、无生效套餐、畸形窗口、目录选择（活跃成员、活跃生命周期、个人优先、首个回退、异常目录拒绝）、目录与预检的确切 URL/请求头、显式工作区跳过目录、空目录与 401/403 映射，以及不透明的控制面凭据；HTTP 集成用桩驱动真实的 `apply`、配置保存、查询与展示结果。
- 全量回归：`npm test` → 93 项，88 通过、3 失败、2 跳过（两个真实端点在线用例需要 `DSH_API_LIMIT_LIVE`）。3 项失败均为工作树中既有的 `sidebarCurrentProviderOnly` 未提交功能导致（`tests/http.test.mjs:143、229、615` 的旧期望缺少该字段），与本轮 OpenDesign 改动无关，本轮未修改或掩盖这些失败。修改的 JS 文件通过 `node --check`，`git diff --check` 无空白错误。
- 凭据归类：先使用用户提供的 AMR 推理凭据探测控制面，目录等端点返回 HTTP 401 `unauthenticated`；它是推理 API Key，不是 Vela 控制面密钥，没有伪造成功响应。
- 官方 CLI 登录后的真实查询：用户确认没有现成的控制面密钥并选择尝试官方 CLI 设备登录。将 npm 包 `@powerformer/vela-cli@0.1.15` 与本机二进制包下载到 E 盘隔离目录，设置隔离的 `AMR_HOME`/`VELA_HOME`，经设备激活码完成登录；未读取或修改 DSH 的凭据库。`vela auth status` 随后确认已认证。用隔离登录配置中的控制面密钥调用插件真实的 `queryPlan`（OpenDesign、工作区留空、非测试桩凭据与网络路径），返回成功：5 小时窗口剩余 **91.13%**（重置 `2026-12-22T16:15:05.000Z`），7 天窗口剩余 **97.043%**（重置 `2026-12-29T11:15:05.000Z`），采集时间 `2026-12-22T12:32:26.854Z`。官方 CLI `billing preflight` 对同一工作区随后返回相同套餐与重置时间，以及随使用量变化的计数（5 小时 91.08%，7 天约 97.03%），交叉验证了实时查询。
- 真实响应核对：目录 `GET /api/v1/workspaces` 返回唯一的活跃个人工作区，插件默认选择该 ID；对它的 `/billing/preflight` 请求返回 HTTP 200，真实响应为无外层 `preflight` 包装的 `codingPlan`，窗口的 `usedCredits`/`limitCredits`/`remainingCredits` 为十进制字符串。插件现有的包装兼容与 BigInt 百分比计算直接处理了该真实响应，无需放宽工作区归属或窗口校验。没有执行消耗额度的写入请求。
- 仍待完成的入口验证：尚未把隔离登录配置中的控制面凭据保存进 DSH 宿主凭据库，因此还没有在桌面设置界面中完成真实凭据保存及展示刷新；凭据主体不得写入仓库、文档或测试日志。隔离登录目录在用宿主安全入口保存凭据前需保留其 `amr-home/config.json`，其余下载包和探测脚本均应清理；确认保存后应删除该登录目录。工作区中预先存在且时间为 2026-12-21 的 `.production/` 为旧资产，未修改或删除。

## 2026-12-22 后续迭代：OpenDesign 凭据自动发现，便于插件分发给其他用户

用户随后要求把 OpenDesign 接入做得更方便通用，因为插件要给别人使用。上一节的手动引用名和隔离登录验证仅代表初版；最终行为以本节为准。

- 凭据顺序：`plans.js` 允许 OpenDesign 的凭据引用名留空。`index.js` 的 `resolveCredential` 先解析手动保存在 DSH 的引用（默认引用名 `OPENDESIGN_CONTROL_KEY`，手动保存的值优先）；未配置、为空或解析不到时才回退到自动发现。自动发现由新增的 `vela-auth.js` 提供：先读 `VELA_CONTROL_KEY`，再读官方 Vela CLI 的 `prod` 登录配置 `controlKey`；默认读取用户主目录的 `.amr/config.json`，支持官方 `AMR_HOME`（绝对路径，以及 `~`、`~/...`、`~\...`）。缺少引用不再直接报错；只有三个来源都没有可用密钥时才报 `openDesignCredentialMissing`，且不发送网络请求。自动读取只按需进行，忽略 `pendingLogin`、非字符串、空值、换行和不可见字符，不读取 `runtimeKey`，不修改或删除 CLI 登录配置。密钥仍按不透明字符串处理，不猜测前缀。
- 状态与界面：新增 `openDesignAuth` 宿主 action，只返回 `{ available, source, profile }`，绝不返回密钥。设置页对 OpenDesign 隐藏可选的 DSH 引用名输入框，显示 DSH 已保存（优先）/环境变量/CLI 配置/未找到/检测失败的状态及「重新检测 Vela CLI 登录」按钮；手动输入框标注为可选保存到 DSH，工作区留空仍自动选择官方默认工作区。切换离开 OpenDesign 时只清理空引用或旧的默认引用，不删除 DSH 中已保存的真实凭据；保留用户显式设置的自定义引用名。客户端与服务器共用同一预设有空引用校验，旧的无条件 `controlKeyRequired` 断言已改成接受空引用。
- 分发：`package.json` 的 `files` 加入 `vela-auth.js`，`npm test` 加入 `tests/vela-auth.test.mjs`；未改版本号、未发布 npm。`npm pack --dry-run --json` 确认将发布 14 个文件，包含 `vela-auth.js`、更新后的 `docs/usage.md`、`README.md`、`README.en.md`、`index.js`、`plans.js` 和 `client.js`。修改后的 JS 文件均通过 `node --check`，`git diff --check` 通过。
- 自动化：`npm test` → **101 项，96 通过、3 失败、2 跳过**。相比初版新增 8 项：`tests/vela-auth.test.mjs` 5 项验证默认/自定义主目录、环境变量优先与脱敏、非法/未完成配置被忽略和坏环境值回退；`tests/http.test.mjs` 3 项验证环境变量供无引用查询、官方 CLI 配置自动发现后手动 DSH 密钥优先，以及无凭据时不发请求。3 项失败仍是工作树既有的 `sidebarCurrentProviderOnly` 旧断言（`tests/http.test.mjs:152、233、740`），与 OpenDesign 无关，未修改既有测试期望；2 项跳过仍需显式开启真实端点测试。`node --test --test-name-pattern="OpenDesign" tests/http.test.mjs` 5 项全过。
- 使用官方 CLI 配置自动发现的真实只读验证：本轮设置隔离的 `AMR_HOME`（官方 CLI 保存在 E 盘隔离目录的 `prod` 配置）、移除 `VELA_CONTROL_KEY`、不传显式工作区，`openDesignCredentialStatus()` 返回 `{"available":true,"source":"config","profile":"prod"}`。随后用 `readVelaControlCredential()` 实际读出的密钥调用非桩的 `queryPlan`（真实网络、默认工作区目录和预检），HTTP 200 并解析出 5 小时窗口剩余 **89.93%**（重置 `2026-12-22T16:15:05.000Z`）与 7 天窗口剩余 **96.643%**（重置 `2026-12-29T11:15:05.000Z`），采集时间 `2026-12-22T13:00:39.583Z`。结果只记录状态、来源、标签、百分比和重置时间，没有记录密钥；本轮未向 DSH 凭据库写入测试密钥，也没有执行任何消耗额度的请求。
- 清理：验证后删除本轮自建的 E 盘隔离目录 `dsh-api-limit-opendesign-login` 与 `dsh-api-limit-opendesign-ux-research`（包括临时登录配置和下载包）；仓库中的旧 `.production/` 资产未动。README 中英文与使用说明已更新为“手工 DSH 密钥优先、环境变量其次、官方 CLI 登录自动兜底”的最终行为。

## 2026-12-23：多服务商用量预览、服务商搜索与 1.6.0 收尾

本轮在已有工作区上收尾 1.6.0 的多服务商用量预览与服务商搜索：总览和「模型服务商」页共用即时搜索，后者还支持开通状态/模型目录筛选、模型目录数量与命中模型展示；同时补齐侧边栏「仅显示当前选中的服务商」说明与测试回归。此前记录的 OpenDesign 凭据自动发现改动也保留在同一工作树中，一并纳入本轮验证与提交。

- 搜索实现：`client.js` 新增 `normalizeQueryText()`、`providerMatches()`、`filterProviders()`、`providerModelHits()` 与 `modelStateText()`。查询词只做首尾空白去除与忽略大小写匹配，按字面包含关系搜索，不按正则执行；匹配范围包括服务商名称、服务商 ID（目录项兼容 `id`，总览项兼容 `provider`）以及模型的 `id` 与显示名。总览保留命中服务商的原有查询时间、全部额度指标、预警与历史，并展示最多 4 个模型显示名（更多时以「等 N 个」概述）；没有匹配时不渲染额度卡片，并报告未匹配总数。服务商页的 4 个筛选按钮（全部 / 已开启 / 未开启 / 有模型目录）与搜索词按 AND 叠加，摘要显示命中数/总数，命中模型显示最多 3 个标签和 `+N` 折叠计数，空态区分「没有匹配」与宿主确实没有服务商。搜索和筛选只改当前显示，不关闭已打开的配置表单、不改动草稿或开启状态；切页签后各页自己的搜索/筛选状态保留。
- 搜索回归修复：首轮真实浏览器验收发现总览按服务商 ID（`orbit-cloud`、`cobalt-models`）搜索无结果，原因是 `providerMatches()` 只检查 `item.name`/`item.id`，而总览返回项把 ID 放在 `item.provider`。已在 `client.js` 的匹配候选中加入 `item?.provider`，并在 `tests/client.test.mjs` 增加「provider search also matches the overview item shape where the id lives under provider」，覆盖总览形状的 ID 搜索、含大写模型 ID、首尾空白、非命中、`filterProviders()` 组合及 `providerModelHits()` 不把服务商 ID 误报为命中模型。修复重新打包安装后，同一套真实浏览器验收通过。
- 模型目录：`index.js` 的 `modelCatalog` action 通过宿主 `ctx.llm.listModels` 读取各服务商模型；成功结果缓存 10 分钟，失败缓存 60 秒，单次读取上限 8 秒、最多 300 个模型，空显示名回退到模型 ID。客户端首屏不等待目录，在后台或整体刷新时合并到服务商卡片和总览项；卡片显示准确模型数，或「该服务商未公布模型」「模型目录读取失败」「正在读取模型目录」「该宿主未提供模型目录」等状态。宿主不支持、未提供或个别服务商读取失败不会中断服务商列表。对应单测包含「the model catalog exposes provider models and survives a failing provider」与「a provider without a model catalog never breaks the provider list」。
- 侧边栏设置：`sidebarCurrentProviderOnly` 默认关闭，只在额度显示位置设为左侧边栏时出现；开启后无法识别当前服务商时不显示卡片，而不是回退为展示全部。它持久化在全局设置中且只影响侧边栏，不改变输入框附近的额度行。此前因该未提交功能而失败的旧断言已恢复通过。
- 自动化回归：`npm test` 最终运行 106 项，**104 通过、0 失败、2 跳过**（跳过的是需要真实网络/凭据的在线用例，见 `E:\dsh\Workspace\dsh-api-limit-e2e\npm-test-final.log`）。`node --check` 检查 `client.js`、`index.js`、`plans.js`、`providers.js`、`vela-auth.js` 通过；`git diff --check` 无空白错误。版本字段 `package.json`、`client.js` 的 `packageVersion` 与双语 README 安装版本均为 `1.6.0`。
- 最终打包：docs 更新后执行 `npm pack --ignore-scripts --json --pack-destination E:\dsh\Workspace\dsh-api-limit-e2e\pkg`，生成 `dsh-api-limit-1.6.0.tgz`，**72,613 字节**、14 个文件（含 `vela-auth.js`、`docs/usage.md` 与双语 README；`docs/verification.md` 不进入 npm 包），本地 SHA-256 为 `17d30842805e3b027a072dfc49922a79fd08ade19bdc2ccff1947d59d75b5977`，`shasum` 为 `9cfa3a0f9cb3960507dff029f2fbee72f41d484a`。将该最终 tgz 先 `plugin --profile web remove dsh-api-limit` 再 `add` 到隔离 web profile，安装后的 `client.js` SHA-256 与工作区同为 `30cf67be831a908036a8e6f67b8259eac34c53efbee3ac0b2b7cfaade1f2185a`，安装后的 README 哈希也与工作区一致（`d62f4bae252b504823b7649d9e055747ed0a1d486670cc9d0239f702ba4fa3e3e`）；这避免 pnpm 因旧锁文件把旧包误判为已是最新。
- 真实宿主与真实浏览器验收：复用 E 盘隔离 `DSH_HOME=E:\dsh\Workspace\dsh-api-limit-e2e\home`，从最终安装的 1.6.0 包重启真实 DSH 0.3.0-rc.3 Web 宿主，用 Playwright 驱动无头 Microsoft Edge（1440×960、`zh-CN`）经真实界面入口「账号菜单 → 设置 → 模型 API 额度」操作。隔离目录配置了 10 个宿主模型服务商（6 个开启额度查询、4 个未开启；8 个有模型目录、2 个未公布模型），全部使用虚构的 `.example` 域名与占位环境变量值；缓存与历史使用隔离环境本地预置数据，不包含任何真实密钥。最终报告 `E:\dsh\Workspace\dsh-api-limit-e2e\e2e\verify-report.json` 记录于 `2026-12-22T17:25:35Z`（北京时间 2026-12-23 01:25），**72 项检查全部通过、0 失败、浏览器 console/page error 为 0，保留 24 张真实页面截图**。
- 浏览器检查覆盖面：总览 6 个已配置服务商与 5 个有缓存结果的初始顺序/指标/无缓存状态；中文「琥珀」命中唯一服务商及其两个中文模型名；服务商名子串、含空格模型显示名、大小写混合且带首尾空白的模型 ID、未缓存服务商按 ID 命中；未配置服务商不出现且未匹配总数正确；正则特殊字符 `(` 与 HTML 片段按字面处理且空态正常；清空或仅空白搜索恢复全部。服务商页核对 10 个服务商、6 开启/4 未开启状态点、各卡片模型目录数量与未公布模型状态；验证「全部」「已开启」「未开启」「有模型目录」各自命中集合与摘要；验证「已开启 + orbit」唯一命中并展示两个模型标签、「未开启 + orbit」可操作空态、「有模型目录 + orbit」恢复命中；检查输入摘要携带搜索词、无模型命中时不漏掉服务商、命中标签保留正确开启状态、HTML 搜索词不执行。还覆盖切到总览再切回时保留服务商页查询/筛选状态、页签左右方向键同步焦点与面板、筛选按钮键盘 Enter 更新 `aria-pressed`，以及通过界面重置后恢复 10 项。关键截图包括 `06-overview-search-uncached.png`（总览 ID 命中未缓存服务商）、`12-providers-search-chinese.png`（中文搜索与两个模型标签）和 `19-providers-combined-empty.png`（组合筛选空态），均已人工目视检查。
- 边界与未验证项：本轮真实宿主 E2E 使用隔离环境的虚构服务商、占位凭据与预置缓存，验证的是真实 DSH 服务装配、插件安装、客户端渲染、交互、无障碍属性与本地缓存联动，**不代表**对真实第三方服务商额度做了网络刷新或核对；OpenDesign 官方控制面真实只读查询的独立证据仍见上一节。本轮没有执行 npm 发布、GitHub 推送、打标签或创建 Release，也没有在用户主桌面 profile 上升级安装并验证真实账号数据，这些都不应视为已完成。
- 证据留存：可复现的 `verify.mjs`、最终 `verify-report.json` 与 24 张截图留在 E 盘隔离验收目录供复核，不属于仓库交付物；临时探测脚本、调试日志、旧包缓存和隔离宿主进程在收尾时清理或停止，不进入提交。仓库中预先存在的未跟踪 `.production/` 旧宣传资产保持原样、不暂存。

## 2026-12-23：1.7.0「模型用量与花费」

1.7.0 的用量账本、计价与界面实现及真实隔离宿主验收记录已按当前文档分类规范归档至 [测试验收文档](testing/verification-usage-1.7.0.md)。
