# DSH API Limit

[简体中文](README.md) | English

[![npm](https://img.shields.io/npm/v/dsh-api-limit)](https://www.npmjs.com/package/dsh-api-limit) ![downloads](https://img.shields.io/npm/dm/dsh-api-limit) ![license](https://img.shields.io/npm/l/dsh-api-limit)

Give every model provider in DeepSeek Harness its own balance / quota query, and keep a local ledger of each model call's token usage, call count and estimated spend. Quotas are shown on a single line near the composer or at the bottom of the left sidebar; one query per provider is shared by all of its models and reuses the API key you already saved.

It ships 9 API balance presets (including a generic template, New API and Sub2API), 11 Token Plan quota presets, and a sandboxed custom-script mode for any other JSON endpoint.

![Settings page](assets/settings-light.png)

## Features

- **Configure per provider, not per model**: every model under a provider shares one query configuration, so you never fill it in twice.
- **Reuse existing credentials by default**: the plugin reads the provider's saved API key from DSH's credential store; an independent plugin credential is written only when you tick "use a new key".
- **Three query modes**: API balance endpoint, Token Plan quota endpoint, custom script.
- **Built-in presets**: DeepSeek, OpenRouter, StepFun, SiliconFlow (China / Global), generic template, New API, Sub2API, Kimi For Coding, Zhipu GLM, Zhipu GLM Team, MiniMax, ZenMux, OpenCode Go, Command Code, Ollama Cloud, Xiaomi MiMo Token Plan, Volcengine, OpenDesign.
- **Dock line**: registered near the composer (under the card in DSH, above it in DS Bot's Bot mode), one line tall, never covering the target-mode hint, the editor or the slash menu; one entry per provider, hover for the full breakdown.
- **Display position**: keep the line near the composer or move it to the left sidebar footer, where each metric is shown on its own row inside a card; collapse a card with its top-right button to show only the provider name and any alert, and the collapsed state is remembered locally.
- **Optional display fields**: provider name, balance/quota values, 5-hour window, weekly window, monthly window and other plan windows, each toggled independently.
- **Circular percentages**: switch sidebar cards to circular percentages. Percentage windows render directly as rings; unambiguous remaining/limit or balance/used amounts are converted into a remaining percentage, while amounts without a verifiable denominator stay in the detail rows.
- **Auto refresh**: every 30 minutes by default, set to 0 to disable; request timeout defaults to 10 seconds.
- **Try drafts before saving**: run a real query against the draft, then decide whether to save; the preview does not update the saved cache or history.
- **Quota history and depletion estimates**: see trends by provider and metric; a linear estimate appears only when the source matches and enough consecutive declining samples exist.
- **Threshold alerts and a multi-provider overview**: set balance or plan-percentage thresholds and see alerts in Settings and the active provider's dock row. Values with different units stay separate.
- **Searchable usage overview and provider catalog**: filter both the overview and the provider page by name, ID or model name; the provider page also filters by enabled state and model-catalog availability, and shows model counts and matching models.
- **Model usage ledger and cost estimates**: observe model stream events and persist the provider-reported input, cache read, cache write, output and reasoning tokens in a local ledger. The new **Usage & Spend** settings tab shows today / this month / all-time / selected-range totals, a 12-week activity heatmap, daily trend (tokens or estimated cost), breakdowns by model, provider or session, and the built-in reference rates. Only covered DeepSeek V4 family models receive a cost estimate; every other model still counts calls and tokens and is clearly marked "unpriced" rather than guessed.
- **Light and dark themes**: follows DSH theme variables, with weight compensation on dark backgrounds, tabular numbers and respect for the reduced-motion preference.
- **Daily/monthly cost budgets**: configure optional CNY or USD budgets in Global Settings. Below 80% is normal, 80% warns, 100% is critical; windows with unpriced calls below 100% show "cost incomplete" instead of passing off partial spend as total spend.
- **Month calendar and day drill-down**: switch Activity between the 12-week heatmap and a navigable month calendar (future months disabled, "back to today"). Click a date to see per-model, provider and session breakdowns. The 12-week cells and daily trend bars are keyboard-focusable buttons that open the same day detail; closing restores focus to the originating button.
- **Compact token units and live peak/off-peak banner**: switch between `K / M / B` and Chinese units (`万 / 百万 / 千万 / 亿 / 万亿`) with boundary-rounding promotion (999,999 → `1M`), full-value tooltips/accessibility labels, and cross-widget persistence; a live pill shows current peak/off-peak status and time to the next transition.
- **Usage Center and multiple entry points**: the left sidebar bottom "用量 / 余额" button opens a floating panel (Esc or outside click to dismiss, focus moved inside); an optional sidebar navigation entry opens a full-width page in the `main` slot; an optional `shell.overlay` floating entry can also be toggled with `Alt (Option) + Shift + U` (ignored while typing in inputs).
- **Follow current session**: inside the Usage Center, an opt-in toggle matches the main-view session's exact provider route ID. Manually picking a provider exits follow mode and remembers the manual choice; turning follow off restores it. Loading, missing-session or unmatched states keep the manual selection with explicit status text.
- **Unsaved-change guard**: Global Settings, provider query configuration and alert thresholds detect unsaved edits. When anything is pending, a prominent "unsaved" banner appears at the top of the form and the matching save button is emphasized; switching tabs/providers or closing the window asks for confirmation so edits are never silently lost. Instant local preferences (token units, entry toggles) do not trigger false warnings.
- **Extra query adapters and security hardening**: additional presets for DeepSeek host login balance (`deepseekAccount` service), Moonshot / Kimi (CN and Global), Z.ai / Zhipu balance, Z.ai global Token Plan, Qianwen personal Token Plan (PKCE device login, token stored only in DSH credentials), Ark CLI native binary lookup and host `creditBalance` services. Custom API endpoints support raw `Authorization`, `X-API-Key` and query-parameter auth; credentials echoed in upstream responses are rejected and never cached. HTTPS domains resolving entirely to `198.18.0.0/15` are treated as proxy fake-IP mappings, while literal IP or mixed private answers stay blocked. DeepSeek host account, Qianwen, Ark CLI and host credit-pool queries run only on explicit user action, never on the background timer.

![Quota rows in the provider settings](assets/route-light.png)

The same card in the dark theme:

![Dark theme](assets/route-dark.png)

## Installation

The npm package is `dsh-api-limit`; install the current version:

```bash
npm view dsh-api-limit version   # 1.8.0
dsh plugin --profile <profile> add dsh-api-limit@1.8.0
```

You can also type `dsh-api-limit` or `dsh-api-limit@1.8.0` in the DSH plugin manager. Without a terminal, download `dsh-api-limit-1.8.0.tgz` from the [GitHub release](https://github.com/2768651338/dsh-api-limit/releases/latest) and install it as a local package.

If the host asks for a restart after upgrading, restart DSH.

From source:

```bash
git clone https://github.com/2768651338/dsh-api-limit
dsh plugin --profile <profile> add ./dsh-api-limit
```

Requires DeepSeek Harness on desktop or web with a host version matching `>=0.4.0-rc.2 <0.5.0-0`, declared in `package.json` under `engines.dsh`. Hosts still on DSH 0.3.x should keep using 1.7.0. DS Bot's Bot mode needs a host that provides `conversation.input.dock`, and sidebar quota cards need the `sidebar.footer.action` slot. The plugin registers the `settings.section`, `conversation.composer.dock`, `conversation.input.dock`, `sidebar.footer.action`, `shell.overlay`, `sidebar.panellist` and `main` slots, and uses the host's `settings`, `credentials`, `modelDirectories` and `llm` services.

## Quick start

1. Open **Settings → 模型 API 额度** and make sure "启用用量查询" is on.
2. Pick a provider under "模型服务商", choose a query mode and preset, and fill in the Base URL (presets fill it for you).
3. If needed, confirm under **Settings → 模型服务商** that the provider has an API key saved; the plugin reuses it by default.
4. Optionally choose **Try draft** to inspect the response first. It sends a real request and may count against the provider's usage, but does not save the configuration, cache or history. Save when ready; the dock line then appears near the composer: above the composer card in DS Bot's Bot mode, and under the composer card in DSH Web/Desktop and DS Bot's Agent mode.

![Dock line under the composer in DSH](assets/dock-light.png)

### Model usage and estimated spend

While the plugin is enabled, new model stream calls are recorded automatically without configuring a balance preset per provider. Open **Settings → 模型 API 额度 → 用量与花费** to inspect:

![Usage & Spend](assets/usage-light.png)

- **Overview and ranges**: today, this month, all time and the selected range (last 7 days, last 30 days, this month, all) with calls, total tokens, cache hit rate and estimated spend. Days are bucketed in Beijing time (UTC+8).
- **12-week heatmap and daily trend**: token activity per day plus a switchable token / estimated-cost trend.
- **Breakdowns**: by model, provider or session, with calls, tokens, peak/off-peak calls and estimated cost. Up to 20 sessions are listed, using existing DSH session titles when available.
- **Pricing scope and assumptions**: built-in reference prices cover five normalized DeepSeek V4 model names (`deepseek-v4-flash`, `deepseek-v4-flash-vision-exp`, `deepseek-v4.1-flash`, `deepseek-flash`, `deepseek-v4-pro`). Uncached input, cache reads, cache writes (currently priced at the cache-read rate) and output are accounted separately; reasoning tokens are not charged twice. Peak hours are Beijing-time weekdays 09:00–12:00 and 14:00–18:00; weekends and the included 2026 public holidays use off-peak rates. USD is converted at a fixed 7.1 CNY/USD. **These are estimates, not a bill; verify real prices and holiday schedules with your provider.**
- **Unpriced is not free**: models outside the built-in price table still add to call and token totals but are excluded from estimated cost and shown as "unpriced".
- **Quick usage pill**: once there is usage today or earlier, a compact pill appears next to the dock line (composer area or sidebar) showing today's estimate, last-call cost and model. Click it to refresh; turn it off in global settings without stopping the ledger.

The usage ledger lives in the local DSH plugin data domain `dsh_api_limit_usage`. It stores only provider IDs, model names, optional session IDs, call timestamps, token category counts and estimated cost — never prompts, answers or credentials — and sends nothing off-device. It is independent from quota history: the quota "history retention" setting does not prune usage records. Turning off the usage-query master switch stops recording new usage but leaves the existing ledger viewable. See the full [usage notes](docs/usage.md#模型用量与估算花费) (Chinese).

## Supported providers

### API balance presets

| Preset | Endpoint | Shown |
| --- | --- | --- |
| DeepSeek | `api.deepseek.com/user/balance` | balance, currency |
| DeepSeek login account (host) | host `deepseekAccount` service (no API key) | CNY / USD wallets separately (topped-up and granted); explicit signed-out message |
| Moonshot / Kimi (CN) | `api.moonshot.cn/v1/users/me/balance` | available, cash and voucher balances |
| Kimi (Global) | `api.moonshot.ai/v1/users/me/balance` | available, cash and voucher balances |
| Zhipu / Z.ai balance | `open.bigmodel.cn/api/paas/v4/balance` or `api.z.ai/api/paas/v4/balance` | total and available balance |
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

Kimi For Coding, Zhipu GLM, Zhipu GLM Team, MiniMax, ZenMux, OpenCode Go, Command Code, Ollama Cloud, Xiaomi MiMo Token Plan, Volcengine, OpenDesign.

These endpoints return quota windows (5-hour / weekly / monthly) and accumulated usage; the plugin normalizes labels, values and reset times before rendering.

In addition to `Z.ai GLM Coding Plan (Global api.z.ai)`, three Token Plan presets do not use an inference API key:

- **Qianwen Token Plan personal**: PKCE device-code authorization through the official `account.qianwenai.com` verification page; the access token is saved only in the DSH credential store (`API_LIMIT_QIANWEN_AUTH`) and never sent to the browser, with no fallback to the inference API key. Removing local authorization only deletes the local credential. China-region personal plans only (official CLI read-only endpoints).
- **Volcengine Coding Plan (Ark CLI)**: requires the official native `arkcli` binary absolute path (scripts/`.cmd` wrappers rejected) and an explicit profile name; runs read-only `usage plan --product coding-plan` with non-interactive stdin, a minimal environment whitelist, timeout and 1 MiB output cap, without reading CLI auth files.
- **Host credit pool (CreditBalance)**: reads package quotas and expiry from an in-process host `creditBalance` service supplied by an account-pool plugin; never reads AK/SK, never exposes failed accounts' errors and never reports a failed lookup as zero balance.

OpenDesign uses the separate Vela control-plane quota API; its control key is not an inference API key. A key saved manually in DSH takes precedence. Otherwise the plugin automatically checks `VELA_CONTROL_KEY` and then the local official Vela CLI `prod` login profile, so users who have run `vela login` do not need to copy the key again. You can also save a key in the settings page; it stays in the DSH credential store and overrides automatic discovery. The workspace ID is optional: when left blank, the plugin reads the official workspace directory at `/api/v1/workspaces`, selects a workspace whose membership and lifecycle are both `active` (preferring the personal workspace, otherwise the first eligible entry), and queries that workspace's Token Plan. An explicit workspace ID skips the directory request. Each credit window is shown as its own remaining percentage; the 5-hour and weekly windows are never merged or summed. A missing active plan, an undetermined default workspace and control-plane access denial each have their own message and are never reported as zero quota.

### Custom scripts

Any JSON endpoint can be parsed with a script, whose returned fields map to balance, total, used, plan windows and so on. See the next section.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| Enable usage query | on | When off, no quota requests are made, no new model usage is recorded, and nothing is shown under the composer. The existing usage ledger remains viewable. |
| Show usage & spend quick pill | on | Shows today's estimate, last-call cost and model next to the quota line; turning it off hides only the pill and keeps recording usage. |
| Show sidebar usage entry | on | Shows the "用量 / 余额" launcher button at the left sidebar footer; turning it off hides only that button, without affecting the ledger, the sidebar navigation page, the floating entry or the composer quota line. |
| Timeout (seconds) | 10 | Per-request timeout, 3–60 seconds. |
| Auto query interval (minutes) | 30 | 0 means no automatic query; only manual queries. |
| History retention (days) | 30 | Keep snapshots for 1–365 days; at most 500 snapshots per provider. |
| Visible fields | all | Which values the dock line shows. |
| Hint when not configured | on | Shows "未开启余额查询" for providers without a query. |
| Display position | near composer (auto) | May be changed to the left sidebar footer, where quotas appear in a card. |
| Show only the current provider | off | Available when quotas are displayed in the left sidebar. When on, only the provider used by the current conversation is shown; an unrecognised current provider hides the quota card. |
| Sidebar card style | detailed list | May be changed to circular percentages: convertible remaining quotas use rings with a centered percentage, and all other values stay in the detail rows. |

Field toggles affect the quick quota display (both the dock line and sidebar cards, whether list or circular-percentage style); the hover breakdown stays complete. With every field off and an existing result, the display shows "暂无显示字段". A sidebar card can be collapsed with its top-right button to keep only the provider name and any alert; the collapsed state is remembered locally.

Circular percentages first show percentage windows returned by the provider. For amounts in the same quota bucket, unit and scope, conversion requires an unambiguous match: remaining ÷ limit is preferred; otherwise (limit − used) ÷ limit or balance ÷ (balance + used) may be used. Duplicate, cross-unit, cross-scope or denominator-less amounts are never guessed and remain in the detail rows. Percentages are shown with at most two decimals; the ring fill is capped at one full circle.

![Sidebar ring quota cards and usage spend](assets/sidebar-light.png)

### History, alerts and overview

The **Multi-provider usage overview** lists each configured provider's latest successful result, query time, most recent query error, threshold alerts and metric trends. Values remain in their original units and are never added across currencies or quota windows. The overview refreshes once a minute and after queries or configuration changes.

The overview's search box matches provider names, provider IDs, model display names and model IDs, ignoring case and surrounding whitespace. It changes only what is shown: when a model matches, its configured provider keeps its query time, values, alerts and history, and lists the matching model names. When nothing matches, the page reports how many providers were left out; clearing the search restores all results. Searching never changes query configuration, cache or history.

History snapshots are stored in the local DSH plugin data and contain only timestamps, metric values, labels, units, scope, reset times and a one-way query-source digest; credential values are not stored. Retention is configurable in global settings, with a limit of 500 snapshots per provider. Changing the query source or metric identity prevents old samples from feeding a new estimate.

Each provider can have a balance/remaining threshold with an exact unit match, and a remaining-plan-percentage threshold. Alerts appear in the overview and the active provider's dock row; the plugin does not send operating-system notifications.

**Try draft** sends a real request, so the provider may count the request or usage. The response is only a preview: it does not save the draft, quota cache, history snapshot, alert state or failure state.

Depletion times are estimates. They require the same source, metric and reset window, at least three snapshots spanning an hour, non-increasing values with positive consumption, and a latest value matching the successful result. Plan windows and OpenRouter effective remaining quota also require a valid reset after that query. The UI names the successful sample time and projected calendar date; cached estimates are not presented as days remaining from now.

Source digests distinguish query configuration and credential reference names, without storing key contents. Rotating a key under the same reference cannot be detected; use a new reference name when switching accounts to avoid mixing their history. Ollama allowance limits are displayed and recorded but do not trigger remaining-balance alerts or depletion forecasts.

### Model provider catalog

The **模型服务商** tab lists the providers discovered by DSH together with their enabled state. Model catalogs load asynchronously after the first paint; each card shows a model count or a state such as "该服务商未公布模型" or "模型目录读取失败". The search box matches provider names, IDs, model display names and model IDs, and works together with the **All**, **Enabled**, **Disabled** and **Has model catalog** filters. When a search matches models, their names appear as chips on the card, and the summary shows the number matched out of the total. Filtering never changes a provider's enabled state or discards an open configuration draft.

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
- The model usage ledger stays in the local DSH plugin data domain and stores provider, model, optional session ID, call time, token counts and estimated cost only; it never stores prompts, replies or credentials.

## FAQ

**No dock line under the composer?**

Check that "启用用量查询" is on and the provider has a configured query; the dock only lists providers with queries enabled, or shows a hint when "hint when not configured" is on.

**Query failed?**

Click "立即查询" on the provider card for the exact error. `invalidEndpoint` usually means the Base URL is not a valid or safe http(s) address; `missingCredential` means the provider has no usable key.

**Settings saved but the dock line did not change?**

Saving updates configuration status and the cached display without requesting the provider. Run "立即查询" to fetch new usage, or wait for the next automatic query. Failed queries keep the last successful result and show a failure status.

**Where is Usage & Spend?**

Open **Settings → 模型 API 额度 → 用量与花费**. The ledger fills automatically from the next model call while the plugin is enabled; the quick pill can be hidden independently under **全局设置**. Only calls whose provider reports a useable usage chunk are counted — a provider that omits usage or a call that fails before reporting it will not appear, and costs are estimates based on the built-in table.

## Development

```bash
npm test                       # offline regression; two online tests skip by default
DSH_API_LIMIT_LIVE=1 npm test   # also hit real endpoints
```

Automated regression covers offline paths, component logic, pricing and ledger math, budgets, calendar drill-down, CSV/JSON export safety, Qianwen authorization state, host account and credit-pool parsing, stream `usage` event capture and unpriced-model handling. On 2026-12-30, `npm test` ran 138 tests: 136 passed, 0 failed, and 2 online TLS / DNS tests were skipped; all nine runtime JS entry files passed `node --check`. A real-host run installed the 1.8.0 package into an isolated DSH 0.4.0-rc.2 Web host under a fresh `DSH_HOME` on drive E with the official `dsh plugin --profile web add` command, without any version exemption. Walking through **账号菜单 → 设置 → 模型 API 额度** passed 39/39 checks: host provider directory readiness, install admission, all four tabs, global settings save/readback, provider query configuration persistence, sidebar popover focus and Escape round trip, main-panel navigation, floating-entry placement at the bottom-right without covering host buttons, and its keyboard shortcut, with 0 console errors and 0 uncaught page errors; see the [0.4.0-rc.2 verification record](docs/testing/verification-dsh-0.4.0-rc.2.md) (in Chinese). The isolated profile had no model-provider credentials, so no live model call or provider billing reconciliation was performed there, the composer dock and live quota cards were not rendered, and stream `usage` capture is covered by automated tests plus the unchanged 0.4.0 `llm/stream` contract. The earlier full-feature run remains in the [1.7.0 extension verification record](docs/testing/verification-usage-extensions-1.7.0.md). Amounts shown in the UI are estimates from the built-in reference table and are not an actual invoice.

Layout:

```
index.js              # host plugin: services, tools, settings, credentials
providers.js          # presets, HTTP, script sandbox
plans.js              # Token Plan presets and parsing
usage.js              # usage ledger, range aggregation, heatmap calendar, cost estimates
client.js             # settings page, provider cards, dock line
cordis.patch.yml      # bundle patch
docs/usage.md         # detailed usage notes
tests/usage.test.mjs  # offline pricing, ledger and range tests
```

Before publishing: `node --check index.js client.js providers.js plans.js usage.js`, `npm test`, `npm pack --ignore-scripts`, then verify the SHA-256.

## License

MIT, see [LICENSE](LICENSE).
