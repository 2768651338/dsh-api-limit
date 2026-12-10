# DSH API Limit

![license](https://img.shields.io/badge/license-MIT-blue) ![version](https://img.shields.io/badge/version-1.0.0-informational)

给 DeepSeek Harness 的每一个模型服务商配置专属的余额 / 额度查询接口，把结果显示在对话输入框下方的一行里。同一个服务商下的所有模型共用一份查询配置，密钥默认复用你已经在设置里保存的那一个。

内置 6 个 API 余额预设、10 个 Token Plan 额度预设，也可以写一段沙箱脚本自己解析任意接口。

![设置页](assets/settings-light.png)

## 功能

- **按服务商配置，而不是按模型**：同一服务商下的模型共用一份额度查询，不用为每个模型重复填写。
- **默认复用现有凭据**：读取 DSH 凭据存储里该服务商已保存的 API Key；只有勾选「使用新的密钥」才会写入独立的插件凭据。
- **三种查询模式**：API 余额接口、Token Plan 额度接口、自定义脚本。
- **内置预设**：DeepSeek、OpenRouter、阶跃星辰、硅基流动（中国站 / 国际站）、Kimi For Coding、智谱 GLM、智谱 GLM 团队版、MiniMax、ZenMux、OpenCode Go、Command Code、Ollama Cloud、小米 MiMo Token Plan、火山方舟。
- **额度行**：注册在输入框卡片下方，只占一行，不遮挡目标模式提示、编辑器或斜杠菜单；按服务商逐项显示，悬停可看完整明细。
- **可选显示字段**：服务商名称、余额与额度数值、5 小时窗口、周窗口、月窗口、其他计划窗口，可分别开关。
- **自动刷新**：默认 30 分钟查询一次，可设为 0 关闭；超时时间默认 10 秒。
- **亮暗主题**：跟随 DSH 的亮色 / 暗色主题，并针对暗色主题补偿字重、等宽数字与低动效偏好。

![模型服务商里的额度查询](assets/route-light.png)

暗色主题下同一张卡片：

![暗色主题](assets/route-dark.png)

## 安装

在 DSH 的插件管理器里添加本仓库地址，或使用命令行：

```bash
dsh plugin --profile <profile> add https://github.com/2768651338/dsh-api-limit
```

升级后如果宿主提示需要重启，重启 DSH 即可。

从源码安装：

```bash
git clone https://github.com/2768651338/dsh-api-limit
dsh plugin --profile <profile> add ./dsh-api-limit
```

要求：DeepSeek Harness 桌面端或 Web 端。插件注册 `settings.section`、`models.provider-card` 与 `conversation.composer.dock` 三个插槽，并读取宿主的 `settings`、`credentials`、`modelDirectories`、`llm` 服务。

## 快速开始

1. 打开 **设置 → 模型 API 额度**，确认「启用用量查询」已打开。
2. 在「模型服务商」里点选一个服务商，选择查询模式与预设，填写 Base URL（预设会自动填好）。
3. 需要时在 **设置 → 模型服务商** 里确认该服务商已经保存了 API Key；插件默认复用它。
4. 保存设置，回到对话页，输入框卡片下方会出现额度行。

![输入框下方的额度行](assets/dock-light.png)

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

### Token Plan 额度预设

Kimi For Coding、智谱 GLM、智谱 GLM 团队版、MiniMax、ZenMux、OpenCode Go、Command Code、Ollama Cloud、小米 MiMo Token Plan、火山方舟。

这些接口返回额度窗口（5 小时 / 周 / 月等）与累计用量，插件会把标签、数值和重置时间归一化后显示。

### 自定义脚本

任何返回 JSON 的接口都能用一段脚本解析，脚本返回的字段会映射成余额、总额度、已使用、计划窗口等。见下一节。

## 设置项

| 设置 | 默认 | 说明 |
| --- | --- | --- |
| 启用用量查询 | 开 | 关闭后不再请求，输入框下方也不显示。 |
| 超时时间（秒） | 10 | 单次请求超时，允许 3–60 秒。 |
| 自动查询间隔（分钟） | 30 | 0 表示不自动查询，只在你手动查询时请求。 |
| 在外显示的字段 | 全部 | 决定额度行显示哪些内容。 |
| 未开启时给出提示 | 开 | 服务商没配置查询时，额度行显示「未开启余额查询」。 |

字段开关只影响输入框下方那一行，悬停明细始终完整；全部取消勾选且已有结果时，这一行显示「暂无显示字段」。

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

保存会自动触发一次刷新；如果仍然没变，点卡片上的「立即查询」手动执行，或等下一个轮询周期。

## 开发

```bash
npm test                       # 49 项测试，2 项需要显式开启的在线测试
DSH_API_LIMIT_LIVE=1 npm test   # 额外请求真实接口
```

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

## English

DSH API Limit adds per-provider balance and quota queries to DeepSeek Harness. Configure one query per model provider (shared by every model under it), reuse the API key you already saved, and see the result on a single line under the composer card.

- 6 built-in balance presets (DeepSeek, OpenRouter ×2, StepFun, SiliconFlow CN/Global), 10 Token Plan presets, and a sandboxed custom-script mode.
- Three query modes: API balance, Token Plan quota, custom script.
- Optional display fields, 10–120 s timeout, 30-minute polling by default (0 disables auto refresh).
- Light/dark theme aware; the dock line renders plain text only and never covers the composer controls.
- Credentials are read from DSH's own credential store; requests go directly to the endpoint you configure, with no telemetry.

Install with `dsh plugin --profile <profile> add https://github.com/2768651338/dsh-api-limit`, then open **Settings → 模型 API 额度**.

Licensed under MIT.
