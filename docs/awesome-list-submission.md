# awesome-dsh-plugin 收录提交记录

日期：2026-12-12

## 目标

按 https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md 的规则，
把本仓库（https://github.com/2768651338/dsh-api-limit）作为单条条目提交收录。

## 规则核对（提交时状态）

| 要求 | 本仓库情况 |
| --- | --- |
| 只加一个文件 `data/plugins/<owner>__<repo>.yml`，不手改 README | 仅新增 `data/plugins/2768651338__dsh-api-limit.yml`（+6 行） |
| `package.json` 有 `dsh.bundle` | `dsh.bundle.patch = ./cordis.patch.yml`；另有 `dsh.client`（web） |
| 仓库存在 ≥ 1 天 | 创建于 2026-12-10T18:03:28Z，提交时约 34 小时 |
| npm registry 有可解析版本 | `dsh-api-limit@1.2.0`（latest 与仓库版本一致，tarball 返回 HTTP 200） |
| GitHub topic `dsh-plugin` | 已添加 |
| 描述单行英文短句、含中文可选 | `en` 单行带句号，`zh` 提供中文描述 |
| 分类取官方列表 | `usage`（余额 / 额度查询类） |

## 条目内容

```yaml
url: https://github.com/2768651338/dsh-api-limit
name: 2768651338/dsh-api-limit
category: usage
description:
  en: Per-provider API balance and token-plan quota in a one-line composer dock, with built-in presets and sandboxed custom scripts.
  zh: 按模型服务商查询 API 余额与 Token Plan 额度，在输入框下方以一行显示，内置预设并支持沙箱自定义脚本。
```

描述与实现一致：`providers.js` 用 `vm.Script(...).runInContext(...)` 带超时执行自定义脚本；
`client.js` 注册 `settings.section` 与 `conversation.composer.dock`，在输入框下方渲染一行额度信息；
按服务商读取配置并复用 `ctx.credentials.resolve(ref)` 取凭据。

## 本地校验

- `scripts/lib/entries.mjs` 的 `validateEntries` 校验该条目：problems 为空；全量 15450 条无重复 URL。
- `node scripts/check-submission.mjs --only-list ...`：输出 `ok https://github.com/2768651338/dsh-api-limit`，全部通过。
- README 预览渲染结果正确，`usage` 分类第 16/814 位。

## PR 与 CI

- PR：https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/22527 （分支 `2768651338:add/dsh-api-limit`，基于 upstream `a5fe445`）
- `check` 工作流（run 48930488468）：npm ci、stale-fork guard、README 同步、awesome-lint、分类 / locale / 描述回归测试、站点构建（15450 条目，约 40 分钟）全部通过。
- `Submission gate`（workflow run 48934321395，针对提交 `3339286`）：`success`，输出标题 “Entries look good”，PR 未被标记 `held`。

## 状态与后续

当前状态：PR 已提交，CI 与收录门槛检查均为绿，等待维护者评审合并。
若维护者要求修改条目（分类、描述措辞等），在提交工作副本
`E:/Codex/Workspace/dsh-api-limit/awesome-submission/awesome-dsh-plugin`
中修改后再推送同一分支即可。

## 产物清理

本次未产生截图、录屏等测试产物；临时 npm 缓存与 PR 正文草稿位于 `E:/Codex/Temp`，已删除。
保留提交工作副本用于后续维护者反馈，未纳入本仓库版本管理。
