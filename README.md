# DSH API Limit

简体中文 | [English](README.en.md)

[![npm](https://img.shields.io/npm/v/dsh-api-limit)](https://www.npmjs.com/package/dsh-api-limit) ![downloads](https://img.shields.io/npm/dm/dsh-api-limit) ![license](https://img.shields.io/npm/l/dsh-api-limit)

给 DeepSeek Harness 的每一个模型服务商配置专属的余额 / 额度查询接口，默认把结果显示在对话输入框附近的一行里，也可以放到左侧边栏底部。同一个服务商下的所有模型共用一份查询配置，密钥默认复用你已经在设置里保存的那一个。

内置 9 个 API 余额预设（含通用模板、New API、Sub2API）、10 个 Token Plan 额度预设，也可以写一段沙箱脚本自己解析任意接口。

![设置页](assets/settings-light.png)

## 功能

- **按服务商配置，而不是按模型**：同一服务商下的模型共用一份额度查询，不用为每个模型重复填写。
- **默认复用现有凭据**：读取 DSH 凭据存储里该服务商已保存的 API Key；只有勾选「使用新的密钥」才会写入独立的插件凭据。
- **三种查询模式**：API 余额接口、Token Plan 额度接口、自定义脚本。
- **内置预设**：DeepSeek、OpenRouter、阶跃星辰、硅基流动（中国站 / 国际站）、通用模板、New API、Sub2API、Kimi For Coding、智谱 GLM、智谱 GLM 团队版、MiniMax、ZenMux、OpenCode Go、Command Code、Ollama Cloud、小米 MiMo Token Plan、火山方舟。
- **额度行**：注册在输入框卡片下方，只占一行，不遮挡目标模式提示、编辑器或斜杠菜单；按服务商逐项显示，悬停可看完整明细。
- **可选显示字段**：服务商名称、余额与额度数值、5 小时窗口、周窗口、月窗口、其他计划窗口，可分别开关。
- **圆圈百分比**：侧边栏卡片可切换为圆圈百分比形式；计划窗口返回的百分比直接显示为圆环，明确的剩余/上限或余额/已用数据换算为剩余百分比，无法确认分母的数值仍按明细展示，不猜测额度比例。
- **自动刷新**：默认 30 分钟查询一次，可设为 0 关闭；超时时间默认 10 秒。
- **保存前试运行**：对草稿配置发起真实查询，先看返回值再决定是否保存；试运行不更新正式缓存与历史。
- **额度历史与耗尽估算**：总览按服务商和指标展示历史趋势；只有来源一致且有足够的连续下降样本时才给出线性估算。
- **阈值预警与多服务商总览**：为余额/剩余额度或计划百分比设置提醒，在设置页和当前服务商额度行显示；不同单位分开展示，不混合求和。
- **亮暗主题**：跟随 DSH 的亮色 / 暗色主题，并针对暗色主题补偿字重、等宽数字与低动效偏好。

![模型服务商里的额度查询](assets/route-light.png)

暗色主题下同一张卡片：

![暗色主题](assets/route-dark.png)

## 安装

npm 包名为 `dsh-api-limit`，安装当前版本：

```bash
npm view dsh-api-limit version   # 1.5.0
dsh plugin --profile <profile> add dsh-api-limit@1.5.0
```

也可以在 DSH 的插件管理器里输入 `dsh-api-limit` 或 `dsh-api-limit@1.5.0` 安装。不使用命令行时，从 [GitHub Release](https://github.com/2768651338/dsh-api-limit/releases/latest) 下载 `dsh-api-limit-1.5.0.tgz`，在插件管理器里选择本地包安装。

升级后如果宿主提示需要重启，重启 DSH 即可。

从源码安装：

```bash
git clone https://github.com/2768651338/dsh-api-limit
dsh plugin --profile <profile> add ./dsh-api-limit
```

要求：DeepSeek Harness 桌面端或 Web 端，宿主版本范围为 `>=0.3.0-rc.2 <0.4.0-0`（已在 `package.json` 的 `engines.dsh` 中声明）。DS Bot 的 Bot 模式需要宿主提供 `conversation.input.dock`（0.3.0-rc.2 起）；侧边栏额度卡片需要宿主提供 `sidebar.footer.action` 插槽。插件注册 `settings.section`、`conversation.composer.dock`、`conversation.input.dock` 与 `sidebar.footer.action` 插槽，并读取宿主的 `settings`、`credentials`、`modelDirectories`、`llm` 服务。

## 快速开始

1. 打开 **设置 → 模型 API 额度**，确认「启用用量查询」已打开。
2. 在「模型服务商」里点选一个服务商，选择查询模式与预设，填写 Base URL（预设会自动填好）。
3. 需要时在 **设置 → 模型服务商** 里确认该服务商已经保存了 API Key；插件默认复用它。
4. 可先点「试运行草稿」确认返回值；试运行会真实请求服务商，可能计入对方用量，但不会保存配置、缓存或历史。确认后保存，额度行会显示在输入框附近：DS Bot 的 Bot 模式显示在输入框卡片上方，DSH Web/Desktop 与 DS Bot 的 Agent 模式显示在输入框卡片下方。

![DSH 中输入框下方的额度行](assets/dock-light.png)

## 支持的供应商

### API 余额预设

| 预设 | 接口 | 显示 |
| --- | --- | --- |
| DeepSeek | `api.deepseek.com/user/balance` | 余额、币种 |
| OpenRouter（密钥额度） | `openrouter.ai/api/v1/key` | 剩余额度 |
| OpenRouter（账户余额） | `openrouter.ai/api/v1/credits` | 总额度、已使用、剩余 |
| 阶跃星辰 | `api.stepfun.com/v1/accounts` | 余额 |
| 硅基流动（中国站） | `api.siliconflow.cn/v1/user/info` | 总余额 |
| 硅基流动（国际站） | `api.siliconflow.com/v1/user/info` | 总余额 |
| 通用模板 | `{{baseUrl}}/user/balance` | 余额（USD） |
| New API | `{{baseUrl}}/api/user/self` | 剩余、已使用、限额（quota ÷ 500000） |
| Sub2API | `{{baseUrl}}/v1/usage` | 剩余、已使用、限额 |

三个模板类预设只需填中转站基址：通用模板读取响应里的 `balance`；New API 还需要填 New API 用户 ID（作为 `New-Api-User` 请求头），额度按 1 USD = 500000 quota 换算；Sub2API 会自动去掉基址末尾的 `/v1` 再拼 `/v1/usage`，订阅不限量（`remaining` 为 -1）时只显示账单金额。

### Token Plan 额度预设

Kimi For Coding、智谱 GLM、智谱 GLM 团队版、MiniMax、ZenMux、OpenCode Go、Command Code、Ollama Cloud、小米 MiMo Token Plan、火山方舟。

这些接口返回额度窗口（5 小时 / 周 / 月等）与累计用量，插件会把标签、数值和重置时间归一化后显示。

### 自定义脚本

任何返回 JSON 的接口都能用一段脚本解析，脚本返回的字段会映射成余额、总额度、已使用、计划窗口等。见下一节。

## 设置项

| 设置 | 默认 | 说明 |
| --- | --- | --- |
| 启用用量查询 | 开 | 关闭后不再请求，输入框附近也不显示。 |
| 超时时间（秒） | 10 | 单次请求超时，允许 3–60 秒。 |
| 自动查询间隔（分钟） | 30 | 0 表示不自动查询，只在你手动查询时请求。 |
| 历史保留天数 | 30 | 保留额度快照 1–365 天；每个服务商最多保留 500 个快照。 |
| 在外显示的字段 | 全部 | 决定额度行显示哪些内容。 |
| 未开启时给出提示 | 开 | 服务商没配置查询时，额度行显示「未开启余额查询」。 |
| 额度显示位置 | 输入框附近（自动） | 可改为左侧边栏底部；卡片默认逐行显示各项额度。 |
| 侧边栏卡片形式 | 明细列表 | 可改为「圆圈百分比」：可换算的剩余额度用圆环和居中百分比显示，其余数值仍按明细列出。 |

字段开关只影响快捷额度展示（输入框附近的单行与侧边栏卡片，包括明细列表和圆圈百分比两种形式），悬停明细始终完整；全部取消勾选且已有结果时显示「暂无显示字段」。侧边栏卡片右上角的折叠按钮可以收起或展开卡片，收起后只保留服务商名称和预警（如有）；折叠状态保存在本机浏览器，刷新或重启后保留。

圆圈百分比优先直接展示服务商返回的百分比窗口。对于同一额度分类、单位和作用域的金额，只有对应数值唯一时才换算：优先用「剩余额度 ÷ 上限」，没有唯一剩余值时用「（上限 − 已用）÷ 上限」或「余额 ÷（余额 + 已用）」。重复项、跨单位或跨作用域、缺少分母的数值不换算，继续列在圆环下方的明细行里。百分比最多保留两位小数；圆环的填充最多一圈。

### 历史、预警与总览

设置页的「多服务商用量总览」按服务商列出最新成功结果、查询时间、最近查询错误、阈值预警和历史趋势。额度按原单位分别显示，不会把不同币种或窗口相加。总览每分钟刷新一次，也会在查询或配置更新后刷新。

历史快照保存在本地 DSH 插件数据中，只保留时间、指标数值、标签、单位、范围、重置时间和不可逆的查询来源摘要，不保存密钥值。可在全局设置调整保留天数；每个服务商最多保留 500 个快照。改换查询来源或指标身份后不会把旧数据接入新预测。

在服务商配置中可以设置余额/剩余额度阈值及精确单位，也可以设置计划窗口剩余百分比阈值。触发时在总览和当前服务商额度行中显示提示；插件不发送操作系统通知。

「试运行草稿」会真实请求服务商，因此对方可能计入请求或用量；结果只用于当前预览，不保存草稿、额度缓存、历史快照、预警状态或失败状态。

耗尽时间只是估算：只对同来源、同指标、同重置窗口的余额或计划剩余值计算，至少需要 3 个快照、跨度不少于 1 小时、数值持续下降且最新值与当前结果一致。其他情况只展示趋势并注明样本不足，不外推日期。

## 自定义脚本

模式选「自定义脚本」，填写 Base URL 与脚本。脚本在沙箱里执行：

- 超时 1 秒，禁用代码生成与动态 `import`，不能访问文件系统与网络；
- 脚本是一个用圆括号包住的表达式，返回 `{ request, extractor }`；`request.url` 与 `request.headers` 里可以写 `{{apiKey}}`、`{{baseUrl}}`，发送前替换；
- `extractor(response)` 同步执行，收到解析后的 JSON，返回 `{ isValid, invalidMessage, remaining, unit, planName, total, used, extra }`。

![自定义脚本](assets/script-light.png)

示例：把一个返回 `{ data: { balance: 12.5 } }` 的接口映射成余额。

```js
({
  request: {
    url: "{{baseUrl}}/v1/user/balance",
    method: "GET",
    headers: { "Authorization": "Bearer {{apiKey}}" },
  },
  extractor: function (response) {
    const balance = Number(response && response.data && response.data.balance);
    if (!Number.isFinite(balance)) {
      return { isValid: false, invalidMessage: "响应里没有 balance" };
    }
    return { isValid: true, remaining: balance, unit: "CNY" };
  },
})
```

## 数据与安全

- 插件只读取你在本机保存的凭据，直接向你要查询的接口发请求，不经过任何中转，也不上报任何统计数据。
- 默认复用 DSH 凭据存储里该服务商的 API Key；「使用新的密钥」才会写入插件自己的凭据，且不展示已保存的值。
- 脚本在 `node:vm` 沙箱中执行，1 秒超时、禁用代码生成，不能访问文件系统、网络与宿主全局对象。
- 额度行只渲染纯文本，不注入 HTML。

## 常见问题

**输入框下面没有额度行？**

先确认「启用用量查询」已打开、该服务商已配置查询；看板只展示已开启查询的服务商，或按「未开启时给出提示」显示提示。

**查询失败？**

在服务商卡片上点「立即查询」看具体报错。常见的 `invalidEndpoint` 表示 Base URL 不是合法的 http(s) 地址或不安全；`missingCredential` 表示该服务商还没有可用的密钥。

**保存设置后额度行没变化？**

保存后会更新配置状态和已缓存的显示，不会立即请求服务商。点卡片上的「立即查询」读取新额度，或等待后台自动查询；查询失败时保留上次成功结果并显示失败状态。

## 开发

```bash
npm test                       # 离线回归；两项在线测试默认跳过
DSH_API_LIMIT_LIVE=1 npm test   # 额外请求真实接口
```

本轮验证未使用真实服务商凭据，且浏览器扩展未连接，因此真实额度读取、新版设置页和输入框额度行（dock）的交互端到端验证仍未完成。自动化用例覆盖离线路径与组件逻辑，不能证明本轮修订已在真实宿主中生效。

目录：

```
index.js              # 宿主插件：服务、工具、设置与凭据
providers.js          # 预设、HTTP、脚本沙箱
plans.js              # Token Plan 预设与解析
client.js             # 设置页、服务商卡片、输入框额度行
cordis.patch.yml      # 插件包补丁
docs/usage.md         # 详细使用说明
```

发布前检查：`node --check index.js client.js providers.js plans.js`、`npm test`、`npm pack --ignore-scripts` 并核对 SHA-256。

## 许可

MIT，见 [LICENSE](LICENSE)。
