# dsh-api-limit 适配 DSH 0.3.0-rc.1 验证记录

- 日期：2026-12-14
- 插件版本：`dsh-api-limit` 1.3.0（1.2.0 → 1.3.0）
- 目标宿主：DeepSeek Harness `0.3.0-rc.1`（桌面端 2.0.27-next 内置版本）
- 验证环境：Windows；隔离 `DSH_HOME=E:\dsh\Workspace\插件适配030\home`，profile `web`；未触碰用户桌面 profile。

## 1. 结论

| 层面 | 结果 |
|---|---|
| 安装准入 | 通过（本插件未声明 `engines.dsh`，无 `@deepseek-ai/*` peerDependency，0.3.0 的兼容门不拦） |
| 宿主侧 handler | 通过：`POST /api/dsh-api-limit` 的 `providers` / `saveSettings` 均 200 |
| 客户端模块装载 | 通过：模块行加载、无控制台错误 |
| 设置节 UI | 通过：左导航「模型 API 额度」渲染、首屏计数、保存写入并回显「已保存。」 |
| 输入框停靠条 | 未在真机出现（见 §5，属产品逻辑而非兼容破坏） |
| 单元测试 | 52 项：50 通过、2 跳过、0 失败 |

## 2. 0.3.0-rc.1 上的两处破坏与处理

### 2.1 客户端注入目标改名

`package.json` 的 `dsh.client.inject` 原为 `["@deepseek-ai/dsh-client-ui-settings-plugins"]`，该包在 0.3.0-rc.1 中已不存在（asar 内检索无此包；0.3.0 官方 `dsh-client-ui-settings-models` 的 inject 为 `@deepseek-ai/dsh-client-ui-settings`）。

- 处理：`package.json:54-55` 改为 `"inject": ["@deepseek-ai/dsh-client-ui-settings"]`。
- 补充：0.3.0 的客户端模块图对「inject 目标不存在」是静默跳过（`dsh-client-modules/src/client/system.ts:433` 的 `if (dependency !== undefined)`），所以旧写法不会报错，只是失去加载顺序保证；改名是消除隐患而不是修复崩溃。

### 2.2 停靠条拿不到 sessionId

0.3.0 的槽位目录里 `conversation.composer.dock` 的 `ownerProps` 为空数组（0.2.x 由宿主传 `sessionId`），`Composer(props)` 的 `props.sessionId` 恒为 `undefined`，停靠条永远不会产出条目。

- 处理：`client.js:539` 新增 `readCurrentSessionId()`——优先取 `pluginContext.get('sessions').list.getSnapshot()` 中 `retainedBy.mainView > 0` 的会话 id，兜底 `snapshot.current`；`client.js:567` 的 `Composer` 改为 `useState(() => props?.sessionId ?? readCurrentSessionId())`，并在 `client.js:583` 订阅 sessions 列表变化后重算。旧宿主若仍传 `props.sessionId`，走原路径，0.2.x 行为不变。

## 3. 验证证据

### 3.1 单元测试

```text
node --test tests/plans.test.mjs tests/http.test.mjs tests/client.test.mjs
ℹ tests 52  ℹ pass 50  ℹ fail 0  ℹ skipped 2  ℹ duration_ms 620.9
```

跳过的 2 项是真实公网请求（需 `DSH_API_LIMIT_LIVE=1`），本轮未用真实密钥执行。

### 3.2 隔离实例真机（0.3.0-rc.1）

- 运行时：`E:\dsh\Workspace\插件适配030\iso030\node_modules\@deepseek-ai\dsh\lib\bin.js`，`dsh web` + 独立 `DSH_HOME`；插件经 `dsh plugin --profile web add file:./dsh-api-limit-1.3.0.tgz` 安装。
- 浏览器：Edge（playwright，headless），探针 `E:\dsh\Workspace\插件适配030\e2e\probe-al14.mjs`。
- 结果：
  - 设置弹层左导航出现「模型 API 额度」，面板首屏文案 `0 / 3 个服务商已开启额度查询，同一服务商的所有模型共用一份配置。`
  - 点「保存设置」：`POST /api/dsh-api-limit` 200，界面回显「已保存。」
  - 网络记录：`ALL_CALLS=["providers","providers","saveSettings"]`，全部 200；`ERRORS=[]`（无 console error / pageerror）。

### 3.3 安装包

```text
dsh-api-limit-1.3.0.tgz  41523 B  sha256 a101122b8779d2c5b00f2b513211dac746f496f8d321bc99ebe5b7a93f34b5d6
```

## 4. 版本与清单

- `package.json.version` = `1.3.0`；`files` 未变（无新增文件）。
- 未新增 `engines.dsh`：该插件不依赖任何 `@deepseek-ai/*` 运行时包，兼容门不会拦它；如后续需要限制范围，可加 `">=0.3.0-rc.1 <0.4.0-0"`。

## 5. 仍未验证的范围

- **输入框停靠条**：隔离实例无凭据 ⇒ 无法保存额度路由 ⇒ `overview()` 返回空的 `items` ⇒ `dockEntries` 为空 ⇒ 组件按设计返回 `null`（`client.js:635` 未启用、`client.js:640` 无条目）。这是产品逻辑（有已保存路由才显示），不是 0.3.0 兼容问题；本轮没有为它伪造密钥或伪造路由。
- **真实供应商额度数值**：`plans.js` 的十个 Token Plan 端点、火山方舟签名、Ollama Cloud 字段等仍按上一轮记录保持未用真实账户执行。
