# 留空模板 URL 复用服务商 API 地址修复记录

- 日期：2026-12-18
- 范围：`index.js`、`providers.js` 的 API 查询归一化与地址复用；基于当前 DSH Profile 核对真实服务商地址和模板目标构造。
- 保留边界：工作区原有 README、client.js、package.json 及其它文档未提交改动均保留，本次不触碰。

## 根因与修改

- `providers.js:97-107` 的 `normalizeQuery()` 返回通用 API 模板的 `{ preset, auth, ref, url, userId }`，不会返回 `kind`。
- 原 `index.js` 查询路径在规范化后要求 `query.kind === 'api'` 才复用服务商地址；因此页面能够显示 `reuseUrl`，实际查询却跳过回退并以 `missingEndpoint` 失败。
- 新的 `providers.js:128-134` `resolveApiQuery(input, readProviderBaseUrl)` 在规范化后仅对 `general`、`newapi`、`sub2api` 模板及空 URL 读取共享服务商地址，并通过现有 HTTPS/公网主机校验归一化该地址。显式填写地址不查共享设置；官方固定端点和 custom 接口也不复用。
- `index.js:513-517` 的 `normalizeSaved(saved, provider)` 将 API 归一化和地址回退合并到同一入口；计划和脚本仍走各自原有验证逻辑，运行时解析出的地址不写回用户配置。

## 已验证范围与结果

真实运行环境：DSH Desktop Profile `E:\dsh\profiles\desktop`；实际挂载组件的可用配置目录来自当前 profile。测试只读取已配置的服务商 Base URL，用于构造目标地址；未打印地址、凭据或 profile 配置值。

| 检查 | 结果 | 能证明什么 / 限制 |
| --- | --- | --- |
| `node --test tests/live-reuse.test.mjs` | 1 项通过 | 读取真实 profile 的已配置服务商 Base URL，验证 `general`、`newapi`、`sub2api` 从空 URL 构造出的 origin/path；未向接口发送额度查询请求。 |
| `node --test tests/reuse.test.mjs tests/templates.test.mjs` | 13 项通过 | 现有地址解析、模板 endpoint 构造与字段映射测试通过；这些测试不代替真实宿主查询。 |
| `node --check index.js; node --check providers.js; node --check tests/live-reuse.test.mjs` | 通过 | 被修改 JavaScript 文件语法有效。 |
| `git diff --check` | 通过 | 本次 diff 无空白错误。 |
| `npm test` / `node --test` | 各 67/86 项通过；1 项失败；分别 2/3 项跳过 | 唯一失败是现有 `tests/client.test.mjs:186` 断言期望 `dsh-api-limit@1.0.3`，但当前既有 `client.js` 导出 `dsh-api-limit@1.0.4`。与 URL 查询无关，未擅改该既有 UI 版本检查。`node --test` 中 3 个跳过项是既有真实网络测试条件未满足。 |
| `POST http://127.0.0.1:55353/api/dsh-api-limit` | HTTP 401 | 当前 GUI 端点需已有登录态；未尝试绕过、借用凭据或猜测认证方式。 |
| UI/真实额度请求 | 未执行 | 自动化代理获取 Firefox 应用访问审批不可用；DSH API 端点匿名 401。没有更改用户设置、启动/刷新/导航用户应用或进行未授权请求。 |

Node 测试输出另出现环境警告：`Ignoring extra certs from C:\Users\Administrator\.zcode\certs\sc302-ca.pem, load failed: error:80000003:system library::No such process`。本轮的 profile 地址构造未执行 HTTPS 请求，故该警告不代表成功或失败的真实查询。

## 安全边界检查

- 静态危险模式搜索覆盖本项目 JavaScript 的 `exec/execSync`、`eval/new Function`、`innerHTML` 赋值、关闭 TLS 校验及疑似硬编码 API key/password；该模式检查无匹配。它不等同于完整跨文件安全审计。
- 地址最终仍通过现有 URL 校验与 DNS 公网地址限制；本次没有放宽 HTTPS、凭据或网络策略。

## 测试临时文件清理

- 临时目录：`E:\dsh\Workspace\dsh-api-limit-url-reuse`。测试前确认该目录不存在，本轮只为 Node 测试创建；清理前核对唯一内容是 `node-compile-cache`。
- 清理结果：已删除本轮临时目录并复核目标不存在；项目源码、profile、缓存和既有用户数据均未删除。
