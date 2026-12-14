# DSH API Limit

[简体中文](README.md) | English

[![npm](https://img.shields.io/npm/v/dsh-api-limit)](https://www.npmjs.com/package/dsh-api-limit) ![downloads](https://img.shields.io/npm/dm/dsh-api-limit) ![license](https://img.shields.io/npm/l/dsh-api-limit)

Give every model provider in DeepSeek Harness its own balance / quota query, and show the result on a single line under the composer card. One query per provider, shared by all of its models, reusing the API key you already saved.

It ships 9 API balance presets (including a generic template, New API and Sub2API), 10 Token Plan quota presets, and a sandboxed custom-script mode for any other JSON endpoint.

![Settings page](assets/settings-light.png)

## Features

- **Configure per provider, not per model**: every model under a provider shares one query configuration, so you never fill it in twice.
- **Reuse existing credentials by default**: the plugin reads the provider's saved API key from DSH's credential store; an independent plugin credential is written only when you tick "use a new key".
- **Three query modes**: API balance endpoint, Token Plan quota endpoint, custom script.
- **Built-in presets**: DeepSeek, OpenRouter, StepFun, SiliconFlow (China / Global), generic template, New API, Sub2API, Kimi For Coding, Zhipu GLM, Zhipu GLM Team, MiniMax, ZenMux, OpenCode Go, Command Code, Ollama Cloud, Xiaomi MiMo Token Plan, Volcengine.
- **Dock line**: registered under the composer card, one line tall, never covering the target-mode hint, the editor or the slash menu; one entry per provider, hover for the full breakdown.
- **Optional display fields**: provider name, balance/quota values, 5-hour window, weekly window, monthly window and other plan windows, each toggled independently.
- **Auto refresh**: every 30 minutes by default, set to 0 to disable; request timeout defaults to 10 seconds.
- **Light and dark themes**: follows DSH theme variables, with weight compensation on dark backgrounds, tabular numbers and respect for the reduced-motion preference.

![Quota rows in the provider settings](assets/route-light.png)

The same card in the dark theme:

![Dark theme](assets/route-dark.png)

## Installation

The npm package is `dsh-api-limit`; install the current version:

```bash
npm view dsh-api-limit version   # 1.3.0
dsh plugin --profile <profile> add dsh-api-limit@1.3.0
```

You can also type `dsh-api-limit` or `dsh-api-limit@1.3.0` in the DSH plugin manager. Without a terminal, download `dsh-api-limit-1.3.0.tgz` from the [GitHub release](https://github.com/2768651338/dsh-api-limit/releases/latest) and install it as a local package.

If the host asks for a restart after upgrading, restart DSH.

From source:

```bash
git clone https://github.com/2768651338/dsh-api-limit
dsh plugin --profile <profile> add ./dsh-api-limit
```

Requires DeepSeek Harness on desktop or web. The plugin registers the `settings.section`, `models.provider-card` and `conversation.composer.dock` slots, and uses the host's `settings`, `credentials`, `modelDirectories` and `llm` services.

## Quick start

1. Open **Settings → 模型 API 额度** and make sure "启用用量查询" is on.
2. Pick a provider under "模型服务商", choose a query mode and preset, and fill in the Base URL (presets fill it for you).
3. If needed, confirm under **Settings → 模型服务商** that the provider has an API key saved; the plugin reuses it by default.
4. Save, go back to the conversation, and the dock line appears under the composer card.

![Dock line under the composer](assets/dock-light.png)

## Supported providers

### API balance presets

| Preset | Endpoint | Shown |
| --- | --- | --- |
| DeepSeek | `api.deepseek.com/user/balance` | balance, currency |
| OpenRouter (key limit) | `openrouter.ai/api/v1/key` | remaining |
| OpenRouter (credits) | `openrouter.ai/api/v1/credits` | total, used, remaining |
| StepFun | `api.stepfun.com/v1/accounts` | balance |
| SiliconFlow (China) | `api.siliconflow.cn/v1/user/info` | total balance |
| SiliconFlow (Global) | `api.siliconflow.com/v1/user/info` | total balance |
| Generic template | `{{baseUrl}}/user/balance` | balance (USD) |
| New API | `{{baseUrl}}/api/user/self` | remaining, used, limit (quota ÷ 500000) |
| Sub2API | `{{baseUrl}}/v1/usage` | remaining, used, limit |

The three template presets only need the relay base URL: the generic template reads `balance`; New API additionally needs the numeric New API user id sent as `New-Api-User`, and converts quota at 1 USD = 500000 quota; Sub2API strips a trailing `/v1` and then appends `/v1/usage`, showing only the billed amount when the subscription is unlimited (`remaining` is -1).

### Token Plan presets

Kimi For Coding, Zhipu GLM, Zhipu GLM Team, MiniMax, ZenMux, OpenCode Go, Command Code, Ollama Cloud, Xiaomi MiMo Token Plan, Volcengine.

These endpoints return quota windows (5-hour / weekly / monthly) and accumulated usage; the plugin normalizes labels, values and reset times before rendering.

### Custom scripts

Any JSON endpoint can be parsed with a script, whose returned fields map to balance, total, used, plan windows and so on. See the next section.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| Enable usage query | on | When off, no requests are made and nothing is shown under the composer. |
| Timeout (seconds) | 10 | Per-request timeout, 3–60 seconds. |
| Auto query interval (minutes) | 30 | 0 means no automatic query; only manual queries. |
| Visible fields | all | Which values the dock line shows. |
| Hint when not configured | on | Shows "未开启余额查询" for providers without a query. |

Field toggles only affect the dock line; the hover breakdown stays complete. With every field off and an existing result, the line shows "暂无显示字段".

## Custom script

Choose the "自定义脚本" mode and fill in the Base URL and the script. The script runs in a sandbox:

- 1-second timeout, code generation and dynamic `import` disabled, no file-system or network access;
- the script is a parenthesized expression returning `{ request, extractor }`; `request.url` and `request.headers` support `{{apiKey}}` and `{{baseUrl}}`, replaced before sending;
- `extractor(response)` runs synchronously with the parsed JSON and returns `{ isValid, invalidMessage, remaining, unit, planName, total, used, extra }`.

![Custom script](assets/script-light.png)

Example: map an endpoint returning `{ data: { balance: 12.5 } }` to a balance.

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
      return { isValid: false, invalidMessage: "no balance in the response" };
    }
    return { isValid: true, remaining: balance, unit: "CNY" };
  },
})
```

## Data and security

- The plugin only reads credentials stored on your machine and sends requests directly to the endpoint you configure: no relay, no telemetry.
- The provider's API key from DSH's credential store is reused by default; "use a new key" writes a plugin-owned credential and never displays the saved value.
- Scripts run in a `node:vm` sandbox with a 1-second timeout and code generation disabled; no access to the file system, the network or host globals.
- The dock line renders plain text only and never injects HTML.

## FAQ

**No dock line under the composer?**

Check that "启用用量查询" is on and the provider has a configured query; the dock only lists providers with queries enabled, or shows a hint when "hint when not configured" is on.

**Query failed?**

Click "立即查询" on the provider card for the exact error. `invalidEndpoint` usually means the Base URL is not a valid or safe http(s) address; `missingCredential` means the provider has no usable key.

**Settings saved but the dock line did not change?**

Saving triggers a refresh; if nothing changed, run "立即查询" manually or wait for the next polling cycle.

## Development

```bash
npm test                       # 52 tests: 50 pass, 2 online tests skipped
DSH_API_LIMIT_LIVE=1 npm test   # also hit real endpoints
```

This release was not validated with real provider credentials, so live balance reads and the end-to-end dock line under real credentials remain unverified; the suite covers the offline paths and the in-host rendering logic.

Layout:

```
index.js              # host plugin: services, tools, settings, credentials
providers.js          # presets, HTTP, script sandbox
plans.js              # Token Plan presets and parsing
client.js             # settings page, provider cards, dock line
cordis.patch.yml      # bundle patch
docs/usage.md         # detailed usage notes
```

Before publishing: `node --check index.js client.js providers.js plans.js`, `npm test`, `npm pack --ignore-scripts`, then verify the SHA-256.

## License

MIT, see [LICENSE](LICENSE).
