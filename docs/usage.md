# 模型 API 额度

在 DSH 的「插件 → 添加插件」中选择本项目目录，启用后打开「设置 → 模型 API 额度」。顶部依次提供「多服务商用量总览」「全局设置」「模型服务商」三个标签，默认显示总览；每次只显示当前标签的内容。在「模型服务商」标签里选择服务商即可打开该服务商的查询配置，不需要再选模型。

切换顶部标签会保留尚未保存的表单内容与当前选中的服务商，但不等于保存配置。聚焦标签后，可用左右方向键切换，用 Home / End 跳到第一个 / 最后一个标签。

每个服务商只保存一份查询配置，该服务商下的所有模型共用同一份额度查询。可分别配置「API 余额接口」或「Token Plan 额度」，两类配置互不影响。

## 凭据：默认复用服务商现有的密钥

查询默认复用该服务商在 DSH 中已有的密钥：插件读取该服务商声明的环境凭据（例如 DeepSeek 对应 `DEEPSEEK_API_KEY`），按顺序取第一个已配置的值，因此同一个 key 只维护一份。

只有需要改用另一个 key（例如 OpenRouter 管理密钥、火山方舟账号级 AK/SK）时，才勾选「使用新的密钥」，填写凭据引用名并写入密钥。留空引用名即表示复用。

## 全局设置

「全局设置」标签中包含全部查询共用的设置，保存后立即生效：

- **启用用量查询**：关闭后所有查询按钮均不可用，后台自动查询也会停止。
- **超时时间（秒）**：单次查询的超时，范围 3–60，默认 10。
- **自动查询间隔（分钟）**：0 表示不自动查询，默认 30。插件按此间隔在后台刷新所有已保存配置，结果缓存供界面展示；手动「立即查询」始终可用。
- **历史保留天数**：默认 30 天，范围 1–365 天；每个服务商最多保留 500 个历史快照。
- **在外显示的字段**：分别开关服务商名称、余额与额度数值、5 小时窗口、周窗口、月窗口及其他计划窗口；同时影响输入框附近的单行与侧边栏卡片。
- **额度显示位置**：默认「输入框附近（自动）」，可改为「左侧边栏底部」。
- **侧边栏卡片形式**：默认「明细列表」，可改为「圆圈百分比」。这个选项在额度显示位置设为左侧边栏后生效；它只改变侧边栏卡片，不影响输入框附近的单行。

## API 余额接口

| 分类 | 内置接口 | 返回数据 | 认证 |
| --- | --- | --- | --- |
| 官方 | DeepSeek 账户余额 | 余额、充值及赠送余额 | DeepSeek API 密钥 |
| 聚合平台 | OpenRouter 密钥额度 | 密钥上限、已用及剩余额度 | OpenRouter API 密钥 |
| 聚合平台 | OpenRouter 账户余额 | 账户剩余、累计充值及已用额度 | OpenRouter 管理密钥 |
| 余额查询 | 阶跃星辰账户余额 | 账户余额（CNY） | 阶跃星辰 API 密钥 |
| 余额查询 | 硅基流动中国站余额 | 账户总余额（CNY） | 中国站 API 密钥 |
| 余额查询 | SiliconFlow 国际站余额 | 账户总余额（USD） | 国际站 API 密钥 |
| 通用模板 | 通用模板 | 响应中的 `balance`（USD） | Bearer |
| 模板 | New API | 剩余、已使用、限额（quota ÷ 500000） | Bearer + `New-Api-User` |
| 模板 | Sub2API | 剩余、已使用、限额 | Bearer |
| 自定义 | 自定义接口 | 由字段路径决定 | Bearer、`X-API-Key` 或无认证 |

阶跃星辰和 SiliconFlow 的接口与余额字段参考 [CC Switch 的余额查询实现](https://github.com/farion1231/cc-switch/blob/main/src-tauri/src/services/balance.rs)。

三个模板类预设（通用模板、New API、Sub2API）的接口基址有两种填法，路径都由插件拼接，接口地址同样要求公网 `https://`。通用模板请求 `{{baseUrl}}/user/balance` 并读取 `balance`；New API 请求 `{{baseUrl}}/api/user/self`，额外需要填写后台上看到的数字用户 ID（作为 `New-Api-User` 请求头），额度按 `1 USD = 500000 quota` 换算，读取 `quota`、`used_quota` 与两者之和；Sub2API 会先去掉基址末尾的 `/v1`，再请求 `{{baseUrl}}/v1/usage`，读取 `remaining`、`quota.limit`、`quota.used` 与 `quota.unit`，当 `remaining` 为 -1 时视为不限量订阅，只显示账单金额。

**复用请求链接**：可以直接把中转站或服务商给出的完整请求链接粘进「接口基址」，插件会先校验它是公网 `https://` 地址，再逐段剥掉端点部分——`/chat/completions`、`/completions`、`/responses`、`/messages`、`/embeddings`、`/moderations`、`/images/generations`、`/audio/speech`、`/user/balance`、`/api/user/self`、`/v1/usage` 等；如果剥掉的是对话类端点，链接末尾剩余的 `/v1` 也会一并去掉（`https://relay.example/v1/chat/completions` → `https://relay.example`），而单独填写的 `https://relay.example/v1` 会原样保留。**留空**则复用该模型服务商在 DSH 设置里已经配置的请求地址：插件通过 `llm.listConfigurableProviders()` 找到该服务商的 `settingsNs` 与 `settingsPath`，再从 `settings.describe({ redactSecrets: true })` 的 live 配置里读出 `baseURL`（兼容 `baseUrl`、`url` 字段与 `{ config: … }` 包装），结果缓存 15 秒。服务商没有可读地址时，保存仍会成功，查询时以 `missingEndpoint` 提示手动填写；读到的地址不合法（例如 `http://` 或 IP）同样不会用于请求。

自定义接口通过 HTTPS GET 返回 JSON，响应字段以 `/` 分隔路径，例如 `/data/balance` 和 `/balances/0/remaining`。至少填写一个数值字段。接口地址使用公网域名，直接填写最终地址。

手填的接口地址会逐项校验，报错会指明具体原因：必须以 `https://` 开头（`endpointNotHttps`）、必须是公网域名而不能是 IP 或本机名（`endpointNotPublicName`）、不能带账号密码、`?` 查询串或 `#` 片段（`endpointHasParameters`）、不能为空（`missingEndpoint`）、写不完整（`invalidEndpoint`）。这条限制只针对手填地址；内置供应商的官方地址（例如 Command Code 的 `?limits=1`）由插件自己携带，不受影响。

### 自定义脚本

「自定义脚本」用于字段路径表达不了、需要自己拼请求或算数值的接口。用法与 [CC Switch 的脚本余额查询](https://github.com/farion1231/cc-switch) 一致：填写接口基址，再写一段用 `()` 包裹的对象字面量，包含 `request` 与 `extractor` 两部分。

```js
({
  request: {
    url: "{{baseUrl}}/api/usage",
    method: "POST",
    headers: { "Authorization": "Bearer {{apiKey}}" },
    body: { scope: "coding" },
  },
  extractor: function (response) {
    return {
      isValid: !response.error,
      invalidMessage: response.error,
      remaining: response.balance,
      unit: "USD",
      planName: response.plan,
      total: response.total,
      used: response.used,
      extra: response.note,
    };
  },
})
```

- `{{apiKey}}` 与 `{{baseUrl}}` 会在发请求前替换成实际值；其他 `{{...}}` 原样保留。脚本里没有用到 `{{apiKey}}` 时，可以配「无需认证」或不复用密钥。
- `request.method` 只接受 `GET` 和 `POST`；不写 `body` 时，POST 会发送 `{}`。`headers` 不允许覆盖 `host`、`content-length`、`transfer-encoding` 这类由运行时决定的请求头，值不能含换行等控制字符。
- `extractor` 必须同步执行，参数是解析后的 JSON，返回值字段都是可选的：`isValid`（套餐是否有效）、`invalidMessage`（失效原因，`isValid: false` 时显示）、`remaining`（剩余额度）、`unit`（单位，例如 `USD`、`次`）、`planName`（套餐名）、`total`（总额度）、`used`（已用额度）、`extra`（自由文本，显示在鼠标悬停的明细里）。
- 返回里一个数值都没有、也没有 `planName` 时，插件报「接口响应格式不符合预期」；`isValid: false` 时直接显示 `invalidMessage`，不出数值。
- 脚本在独立沙箱里执行，单次限时 1 秒，禁用了运行时生成代码；脚本与接口基址都会先校验，保存时就会报错，不会等到查询时才失败。基址只接受公网 `https://` 域名，请求同样走公网地址校验。

## Token Plan 额度

「Token Plan 额度」用于查询编程套餐的剩余额度，自动使用该供应商的 API Key 与官方地址。十个内置供应商与 [CC Switch 的进行中套餐查询](https://github.com/farion1231/cc-switch/blob/main/src-tauri/src/services/coding_plan.rs) 对齐：

| 供应商 | 查询地址 | 凭据 |
| --- | --- | --- |
| Kimi For Coding | `https://api.kimi.com/coding/v1/usages` | API Key（Bearer） |
| Zhipu GLM (智谱) | `https://open.bigmodel.cn/api/monitor/usage/quota/limit` | API Key（直接放入 Authorization，不加 Bearer） |
| Zhipu GLM Team (智谱团队) | `https://open.bigmodel.cn/api/monitor/usage/quota/limit?type=2`，并带 `bigmodel-organization`、`bigmodel-project` 两个请求头 | 团队 API Key + 组织 ID + 项目 ID |
| MiniMax | `https://api.minimaxi.com/v1/api/openplatform/coding_plan/remains` | API Key |
| ZenMux | 你填写的 Base URL | API Key |
| 火山方舟 (Volcengine) | 你填写的额度查询地址 | `AccessKeyID:AccessKeySecret` |
| OpenCode Go | `https://opencode.ai/zen/go/v1/usage` | API Key |
| Command Code | `whoami?limits=1` → `alpha/billing/credits`、`alpha/billing/subscriptions`、`alpha/usage/summary` | API Key |
| Ollama Cloud | `https://ollama.com/api/balance` | API Key |
| Xiaomi MiMo Token Plan | `https://token-plan-cn.xiaomimimo.com/v1/platform/token_plan` | API Key（`tp-` 前缀） |

智谱个人版与团队版共用同一查询地址，只能手动选择，无法从地址区分。团队版是独立预设：除了团队 API Key，还要填组织 ID 与项目 ID，插件会额外发送 `bigmodel-organization`、`bigmodel-project` 两个请求头，并在地址后追加 `?type=2`；组织 ID 通常出现在智谱控制台的组织设置页，项目 ID 在项目设置页。火山方舟需要用账号级 AccessKey 签名，且不同套餐的路径不同，因此要求填写完整查询地址；签名使用 `HMAC-SHA256`，区域固定 `cn-beijing`、服务名 `ark`。ZenMux 直接查询你填写的地址，需包含协议与完整路径。

Command Code 一次查询会连发四个请求：先 `whoami` 拿组织 ID，再用它查 `billing/credits`（月度/购买/赠送三类额度）与 `billing/subscriptions`（本期起止），最后按本期起始时间查 `usage/summary` 得到已消费金额，用「已消费 ÷（已消费 + 剩余）」算出本期用量。后三步任意一步失败都不会影响已经取到的额度，只是少显示对应指标。

额度窗口按供应商原样展示（例如「5h」「weekly」「5 小时窗口」「每周」），并显示最近的重置时间。供应商未返回可识别字段时，插件报告「接口响应格式不符合预期」而不是猜测数值。

## 凭据

默认复用服务商现有的密钥：引用名留空时，插件按该服务商声明的环境凭据依次解析（例如 `DEEPSEEK_API_KEY`），取第一个已配置的值。每次查询都会重新解析引用，插件配置只保存引用名（或空字符串表示复用）；凭据值不会写入配置、日志或查询结果。

勾选「使用新的密钥」后才需要填写引用名，例如 OpenRouter 管理密钥或火山方舟账号级 AK/SK。引用名须以字母或下划线开头，只含字母、数字与下划线。

引用名下方的「密钥」输入框可以直接把密钥写进 DSH 的凭据存储：填好后点「保存密钥」，插件调用宿主的 `credentials.set`，密钥落在 DSH 自己的凭据库里，不经过插件配置。旁边的状态提示会显示「凭据已配置（掩码）」或「凭据未配置」，「清除密钥」会把这个引用从凭据库移除。密钥不能为空，也不能含空格或非 ASCII 字符。

## 输入框附近的快捷查看

为至少一个服务商保存查询配置后，输入框附近的状态行只显示当前会话正在使用的那个服务商：文案为「名称 数值」（例如「DeepSeek 12.5 CNY」），鼠标悬停可以看到该项的全部额度明细与查询时间。还没有查过数时显示「待查询」，点击它会立刻查询这一家；最近一次查询结果会保存在 DSH 数据目录，重启后仍会显示，刷新中或新一次查询失败时继续显示上次缓存，只有成功后才会替换。额度行每 60 秒自动读一次服务端缓存的最近结果，后台按「设置」里的「自动查询间隔」刷新数据，两者互不影响。切换模型服务商时这一行自动跟着换；当前服务商没有开启余额查询时，显示「未开启余额查询」——这条提示可以在设置页关掉，关掉后该服务商不显示任何内容。没有配置任何查询、或「启用用量查询」关闭时，这一行不会出现。

这行额度默认在 DSH Web/Desktop 与 DS Bot 的 Agent 模式注册在 `conversation.composer.dock` 槽位上，是输入框卡片下方的独立一行；在 DS Bot 的 Bot 模式（宿主注入 `style[data-plugin="ds-bot"][data-dsh-bot="dsh-conversation"]` 时）改注册在 `conversation.input.dock` 槽位上，显示在输入框卡片上方。设置页可以把「额度显示位置」改为「左侧边栏底部」，此时使用宿主的 `sidebar.footer.action` 槽位，输入框附近不再显示重复行。侧边栏中额度以卡片形式展示：顶部是服务商名称，卡片本身就是刷新入口，点击即可重新查询，不另设刷新图标。默认的「明细列表」形式下，每项额度占一行（标签在左、数值在右），数值过长时换行而不是截断。

把「侧边栏卡片形式」设为「圆圈百分比」后，卡片改为用圆环显示可确认的剩余比例，百分比数字居中，额度分类名称显示在圆环下方；其余额度仍列在下方明细区。服务商直接返回的百分比窗口原样换算为圆环；同一额度分类、单位和作用域的金额只有在对应关系唯一时才换算：优先采用「剩余额度 ÷ 上限」，没有唯一剩余值时采用「（上限 − 已用）÷ 上限」或「余额 ÷（余额 + 已用）」。出现重复项、跨单位或跨作用域、缺少分母时不会猜测比例，数值留在明细区。百分比最多保留两位小数，圆环的填充最多一圈。字段开关会同时过滤圆环和明细，全部取消勾选且已有结果时显示「暂无显示字段」。

两种卡片形式都可以通过右上角的按钮折叠：收起后只保留服务商名称和额度预警（如有），点击卡片仍可刷新；展开后恢复圆环、明细或空状态提示。每张卡片的折叠状态保存在本机浏览器（`localStorage` 键 `dsh-api-limit:collapsed-cards`），刷新页面或重启后保留；清空站点数据会恢复为展开。默认的自动位置会根据宿主样式在两个输入槽位之间切换。没有配置任何查询、或「启用用量查询」关闭时，这一行不会出现。

### 设置页的开通一览

「模型服务商」标签以卡片列出当前所有模型服务商（取自 DSH 的模型服务目录），显示名称、开通状态点与查询方式摘要。页面顶部显示 `已开启数 / 总数`。点选卡片会在该标签下方打开对应配置表单，表单中显示内部 id 与「已配置」/「未配置」徽标；保存后列表状态随之更新。未开启的服务商不会被后台定时查询，也不会在对话里显示额度。

### 试运行、额度历史与预警

「试运行草稿」会用当前未保存的表单发起真实请求，结果只在当前预览中显示。它不会保存草稿、最新缓存、历史快照、预警状态或失败状态；由于请求确实发往服务商，对方仍可能计入请求次数或用量。全局关闭用量查询时不能试运行。

「多服务商用量总览」为每个已配置的服务商分别显示最新成功结果、查询时间、最近查询失败、预警和趋势。不同单位的值逐项显示，不会相加；总览在配置/查询变动时更新，并每 60 秒轮询一次。查询失败时保留上次成功缓存，同时显示最近失败状态。

历史快照写入本地 DSH 插件数据域，只包含时间、指标数值、标签、单位、范围、重置时间和查询来源的单向摘要，不保存密钥值。全局设置可调整保留天数，每个服务商最多 500 个快照。历史趋势按指标 key、标签、单位和范围匹配；查询来源变化或重置窗口不一致时，不跨来源或窗口合并预测。

在每个服务商配置中可以设置余额/剩余额度阈值与精确单位，也可以设置计划窗口的剩余百分比阈值。阈值为空表示关闭；余额阈值按单位完全匹配，百分比只匹配 `%` 计划窗口。提醒显示在总览与当前服务商的额度行中，不发送操作系统通知。

耗尽时间只作线性估算：需要同一查询来源、指标身份与重置窗口下至少 3 个快照，跨度不少于 1 小时，额度连续下降且最新值匹配当前成功结果。计划窗口和 OpenRouter 的有效剩余额度还须有晚于成功查询时间的有效重置时间。结果明确标出作为起点的成功查询时间与估算耗尽日期，旧缓存的估算不会被解读为从现在起的剩余天数。未满足条件时不作预测；充值、重置或消费模式变化都可能使估算失准。

查询来源摘要区分查询配置及凭据引用名，不包含密钥内容；同一引用名下更换密钥无法自动区分为新来源。更换账号时应使用新的凭据引用名，以免混用历史。Ollama 的「额度上限」仅展示和记录趋势，不会作为剩余额度触发提醒或耗尽预测。

### 选择显示哪些字段

设置页「在外显示的字段」一组勾选框决定这一行展示什么，默认全开：

- **服务商 / 模型名称**：这一项的名字（关掉后只剩数值）；
- **余额与额度数值**：余额、剩余额度、额度上限、已使用、累计充值、赠送余额等非计划窗口字段；
- **5 小时窗口**：标签里含 `5h` / `5 小时` 的计划窗口（例如 Kimi For Coding、智谱）；
- **周窗口**：标签里含「周」「week」「7 天」的窗口；
- **月窗口**：标签里含「月」「month」「30 天」的窗口；
- **其他计划窗口**：剩下无法归类的窗口标签。

勾选结果随「保存设置」一起写入插件配置（`settings.display.fields`），服务端会过滤未知取值并去重。全部取消勾选时，这一行只显示服务商名称，不再显示数值；鼠标悬停仍能看到全部明细。分类靠标签文字判断，供应商换了窗口措辞时会落到「其他计划窗口」，不会被隐藏。

「服务商 / 模型名称」控制额度行开头的名字：取消后只显示数值，数值也全部关掉时显示「暂无显示字段」。计划额度里带「剩余额度」「总量」「credit」字样的余额类数值归入「余额与额度数值」，不会因为供应商用了 `planWindow` 这个字段名而被错分到窗口分类。

## 安全边界

查询地址必须是公网 HTTPS 域名，不接受 IP 字面量、账号密码、查询参数或片段。域名解析结果中只要出现私有、环回、链路本地或保留地址，查询会被拒绝。重定向不会被跟随，需要填写最终地址。响应体上限 256 KB。

自定义脚本由你本人编写并在本机执行，沙箱只负责限制运行时生成代码与单次时长，不是完整的安全隔离；请只粘贴自己写或来源可信的脚本。脚本发出的请求同样受上面这条地址规则约束。
