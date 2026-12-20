# DSH API Limit

[简体中文](README.md) | English

[![npm](https://img.shields.io/npm/v/dsh-api-limit)](https://www.npmjs.com/package/dsh-api-limit) ![downloads](https://img.shields.io/npm/dm/dsh-api-limit) ![license](https://img.shields.io/npm/l/dsh-api-limit)

Give every model provider in DeepSeek Harness its own balance / quota query, and show the result on a single line near the composer or at the bottom of the left sidebar. One query per provider, shared by all of its models, reusing the API key you already saved.

It ships 9 API balance presets (including a generic template, New API and Sub2API), 10 Token Plan quota presets, and a sandboxed custom-script mode for any other JSON endpoint.

![Settings page](assets/settings-light.png)

## Features

- **Configure per provider, not per model**: every model under a provider shares one query configuration, so you never fill it in twice.
- **Reuse existing credentials by default**: the plugin reads the provider's saved API key from DSH's credential store; an independent plugin credential is written only when you tick "use a new key".
- **Three query modes**: API balance endpoint, Token Plan quota endpoint, custom script.
- **Built-in presets**: DeepSeek, OpenRouter, StepFun, SiliconFlow (China / Global), generic template, New API, Sub2API, Kimi For Coding, Zhipu GLM, Zhipu GLM Team, MiniMax, ZenMux, OpenCode Go, Command Code, Ollama Cloud, Xiaomi MiMo Token Plan, Volcengine.
- **Dock line**: registered near the composer (under the card in DSH, above it in DS Bot's Bot mode), one line tall, never covering the target-mode hint, the editor or the slash menu; one entry per provider, hover for the full breakdown.
- **Display position**: keep the line near the composer or move it to the left sidebar footer, where each metric is shown on its own row inside a card; collapse a card with its top-right button to show only the provider name and any alert, and the collapsed state is remembered locally.
- **Optional display fields**: provider name, balance/quota values, 5-hour window, weekly window, monthly window and other plan windows, each toggled independently.
- **Circular percentages**: switch sidebar cards to circular percentages. Percentage windows render directly as rings; unambiguous remaining/limit or balance/used amounts are converted into a remaining percentage, while amounts without a verifiable denominator stay in the detail rows.
- **Auto refresh**: every 30 minutes by default, set to 0 to disable; request timeout defaults to 10 seconds.
- **Try drafts before saving**: run a real query against the draft, then decide whether to save; the preview does not update the saved cache or history.
- **Quota history and depletion estimates**: see trends by provider and metric; a linear estimate appears only when the source matches and enough consecutive declining samples exist.
- **Threshold alerts and a multi-provider overview**: set balance or plan-percentage thresholds and see alerts in Settings and the active provider's dock row. Values with different units stay separate.
- **Light and dark themes**: follows DSH theme variables, with weight compensation on dark backgrounds, tabular numbers and respect for the reduced-motion preference.

![Quota rows in the provider settings](assets/route-light.png)

The same card in the dark theme:

![Dark theme](assets/route-dark.png)

## Installation

The npm package is `dsh-api-limit`; install the current version:

```bash
npm view dsh-api-limit version   # 1.5.0
dsh plugin --profile <profile> add dsh-api-limit@1.5.0
```

You can also type `dsh-api-limit` or `dsh-api-limit@1.5.0` in the DSH plugin manager. Without a terminal, download `dsh-api-limit-1.5.0.tgz` from the [GitHub release](https://github.com/2768651338/dsh-api-limit/releases/latest) and install it as a local package.

If the host asks for a restart after upgrading, restart DSH.

From source:

```bash
git clone https://github.com/2768651338/dsh-api-limit
dsh plugin --profile <profile> add ./dsh-api-limit
```

Requires DeepSeek Harness on desktop or web with a host version matching `>=0.3.0-rc.2 <0.4.0-0`, declared in `package.json` under `engines.dsh`. DS Bot's Bot mode needs a host that provides `conversation.input.dock` (available since 0.3.0-rc.2), and sidebar quota cards need the `sidebar.footer.action` slot. The plugin registers the `settings.section`, `conversation.composer.dock`, `conversation.input.dock` and `sidebar.footer.action` slots, and uses the host's `settings`, `credentials`, `modelDirectories` and `llm` services.

## Quick start

1. Open **Settings → 模型 API 额度** and make sure "启用用量查询" is on.
2. Pick a provider under "模型服务商", choose a query mode and preset, and fill in the Base URL (presets fill it for you).
3. If needed, confirm under **Settings → 模型服务商** that the provider has an API key saved; the plugin reuses it by default.
4. Optionally choose **Try draft** to inspect the response first. It sends a real request and may count against the provider's usage, but does not save the configuration, cache or history. Save when ready; the dock line then appears near the composer: above the composer card in DS Bot's Bot mode, and under the composer card in DSH Web/Desktop and DS Bot's Agent mode.

![Dock line under the composer in DSH](assets/dock-light.png)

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
| History retention (days) | 30 | Keep snapshots for 1–365 days; at most 500 snapshots per provider. |
| Visible fields | all | Which values the dock line shows. |
| Hint when not configured | on | Shows "未开启余额查询" for providers without a query. |
| Display position | near composer (auto) | May be changed to the left sidebar footer, where quotas appear in a card. |
| Sidebar card style | detailed list | May be changed to circular percentages: convertible remaining quotas use rings with a centered percentage, and all other values stay in the detail rows. |

Field toggles affect the quick quota display (both the dock line and sidebar cards, whether list or circular-percentage style); the hover breakdown stays complete. With every field off and an existing result, the display shows "暂无显示字段". A sidebar card can be collapsed with its top-right button to keep only the provider name and any alert; the collapsed state is remembered locally.

Circular percentages first show percentage windows returned by the provider. For amounts in the same quota bucket, unit and scope, conversion requires an unambiguous match: remaining ÷ limit is preferred; otherwise (limit − used) ÷ limit or balance ÷ (balance + used) may be used. Duplicate, cross-unit, cross-scope or denominator-less amounts are never guessed and remain in the detail rows. Percentages are shown with at most two decimals; the ring fill is capped at one full circle.

### History, alerts and overview

The **Multi-provider usage overview** lists each configured provider's latest successful result, query time, most recent query error, threshold alerts and metric trends. Values remain in their original units and are never added across currencies or quota windows. The overview refreshes once a minute and after queries or configuration changes.

History snapshots are stored in the local DSH plugin data and contain only timestamps, metric values, labels, units, scope, reset times and a one-way query-source digest; credential values are not stored. Retention is configurable in global settings, with a limit of 500 snapshots per provider. Changing the query source or metric identity prevents old samples from feeding a new estimate.

Each provider can have a balance/remaining threshold with an exact unit match, and a remaining-plan-percentage threshold. Alerts appear in the overview and the active provider's dock row; the plugin does not send operating-system notifications.

**Try draft** sends a real request, so the provider may count the request or usage. The response is only a preview: it does not save the draft, quota cache, history snapshot, alert state or failure state.

Depletion times are estimates. They require the same source, metric and reset window, at least three snapshots spanning an hour, non-increasing values with positive consumption, and a latest value matching the successful result. Plan windows and OpenRouter effective remaining quota also require a valid reset after that query. The UI names the successful sample time and projected calendar date; cached estimates are not presented as days remaining from now.

Source digests distinguish query configuration and credential reference names, without storing key contents. Rotating a key under the same reference cannot be detected; use a new reference name when switching accounts to avoid mixing their history. Ollama allowance limits are displayed and recorded but do not trigger remaining-balance alerts or depletion forecasts.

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

Saving updates configuration status and the cached display without requesting the provider. Run "立即查询" to fetch new usage, or wait for the next automatic query. Failed queries keep the last successful result and show a failure status.

## Development

```bash
npm test                       # offline regression; two online tests skip by default
DSH_API_LIMIT_LIVE=1 npm test   # also hit real endpoints
```

Real provider credentials were not used and the browser extension was disconnected, so live balance reads and interaction E2E for the revised Settings page and dock remain unverified. The suite covers offline paths and component logic; it does not prove that this revision is running in the actual host.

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
