# 1.5.0 发布验证记录：侧边栏额度卡片、圆环百分比与折叠

记录日期：2026-12-20（Asia/Shanghai）。项目：`D:\PersonalFile\TXC\Project\dsh-api-limit`。

## 范围与版本决定

- 本次发布包含此前未提交的三项客户端功能与相应服务端设置：额度显示位置可选输入框附近（自动）或左侧边栏底部；侧边栏卡片支持明细列表与圆圈百分比两种形式；卡片可折叠并按服务商在本机浏览器保存折叠状态。
- 发布同时带上 `main` 上此前已推送但不在 `v1.4.0` 标签内的 `2024d03`：通用、New API、Sub2API 模板留空地址时复用服务商已配置的 API 基础地址。
- 版本按 semver 从 `1.4.0` 升至 `1.5.0`：`package.json` 与 `client.js` 的 `packageVersion` 同步，双语 README 的安装命令、下载文件名与插槽说明同步更新。npm registry 在发布前没有 `1.5.0`，只有 `1.0.0`–`1.4.0`（另有早期 `0.0.0-stage`）。

## 提交、推送与标签

- 功能提交：`b6c2a611a4f169aaa936d84c7fd09d6abedd17e5`（`feat: add sidebar quota cards, ring percentages and collapse`），8 个文件，626 行新增、34 行删除。
- 归档校验提交：`59322a30078ef67e7235d9cc1aa17506bea01ea1`（`chore: refresh v1.5.0 archive checksum`）。
- 换行规则提交：`10d905167111b3c61ea5670651b122d9da2d906a`（`chore: keep checksum manifest LF on Windows`），新增 `.gitattributes` 固定 `SHA256SUMS text eol=lf`。
- 最终发布提交为 `10d905167111b3c61ea5670651b122d9da2d906a`。`git push origin main` 两次均单独取得退出码 0（`2024d03..59322a3`、`59322a3..10d9051`），GitHub `branches/main` 读回同一 SHA。
- 附注标签 `v1.5.0`（标签对象 `1841c7719ae9fd2db4b82a1239a758c0553ecb04`）剥离后指向最终发布提交；`git ls-remote` 与 GitHub Git refs/tags API 读回一致。

## GitHub Release

- 公开地址：https://github.com/2768651338/dsh-api-limit/releases/tag/v1.5.0 （Release ID `489874741`）。
- 发布后读回：`isDraft=false`、`isPrerelease=false`、`publishedAt=2026-12-20T09:29:27Z`，`gh release list` 标为 `Latest`，标题 `dsh-api-limit 1.5.0`。
- 资产均由 GitHub 记录为 `state=uploaded`，并从公开 Release 重新下载后复核：

| 资产 | 资产 ID | 字节数 | SHA-256 |
| --- | --- | ---: | --- |
| `dsh-api-limit-1.5.0.tgz` | `909924763` | 61,423 | `3750ed15bb5394bc7e77e2a59bd2a4b43bb78d25aa8bfc6d0f2925403bbe03c6` |
| `SHA256SUMS` | `909924765` | 90 | `e4be79b116932161743f8375c6f82100d91d7bdc35cd9d4e9b55da466c5c3557` |

- 公开下载目录执行 `sha256sum -c SHA256SUMS` 返回 `dsh-api-limit-1.5.0.tgz: OK`、退出码 0；GitHub 资产元数据的 `size` 与 `digest` 同本地逐项一致。
- 发布过程中发现：首份草稿资产的 `SHA256SUMS` 是检出时的 CRLF（91 字节），Git Bash 下 `sha256sum -c` 因文件名末尾带 `\r` 失败。已将工作区清单改为 LF（90 字节），新增 `.gitattributes` 防止 Windows 检出再次引入 CRLF，删除本次刚创建的草稿与未公开标签后重新指向最终提交并重建草稿；重新下载核实后才公开。最终标签、仓库 blob、公开资产均为 LF，验证通过。

## 包内容与语法检查

- 在最终提交的源码上执行 `npm pack --ignore-scripts`，生成项目根的 `dsh-api-limit-1.5.0.tgz`（既有 `.tgz` 已被 `.gitignore` 排除，未提交；旧归档保留不动）。
- dry-run 与 `tar -tzf` 均为 13 个文件：`LICENSE`、`README.md`、`README.en.md`、`docs/usage.md`、`package.json`、`index.js`、`providers.js`、`plans.js`、`client.js`、`cordis.patch.yml`、`icon.svg`、`locale/en.json`、`locale/zh-CN.json`。不包含 `.git`、`.dsh-code-index`、测试、本地 `.tgz`、`SHA256SUMS` 或发布日志。
- 源码树与从公开 Release 下载并解包的包内 `index.js`、`providers.js`、`plans.js`、`client.js` 均通过 `node --check`（退出码 0）；包内 `name=dsh-api-limit`、`version=1.5.0`、`license=MIT`，`client.js` 的 `packageVersion` 为 `1.5.0`；包内 README、文档、入口与工作树逐文件 SHA-256 一致。

## 自动化测试

| 检查 | 结果 | 范围与限制 |
| --- | --- | --- |
| `npm test`（脚本中的 plans、http、client 三个文件） | 79 项：77 通过、0 失败、2 跳过，退出码 0 | 覆盖预设解析、HTTP 处理器、设置持久化/归一化、注册槽位、侧边栏定位、圆环换算、折叠状态读写、样式与渲染断言。 |
| 全部离线测试文件：plans、reuse、templates、script、http、client、live-reuse（`DSH_API_LIMIT_LIVE=0`） | 99 项：96 通过、0 失败、3 跳过，退出码 0 | `live-reuse` 读取本机 `E:\dsh\profiles\desktop` 的已配置服务商地址做地址构造校验，不发送额度查询。3 项跳过需要显式开启真实外部网络探测。 |
| 跳过项 | Kimi 真实 TLS 鉴权探测、所有内置计划端点生产 DNS 探测、脚本真实公网请求 | 测试文件以 `DSH_API_LIMIT_LIVE=1` 才启用，本次发布未开启；Node 另输出本机额外证书路径失效的环境警告，未影响离线测试结果。 |

## 未完成的 npm 发布与后续动作

- `npm whoami` 通过（账号 `txc2768651338`）；`npm publish --ignore-scripts --access public` 实际执行并返回退出码 1、`npm error code EOTP`，npm 要求账号持有人在浏览器完成一次性授权。发布没有成功，也没有产生 registry 版本。
- 发布尝试后读回 registry：`latest` 仍为 `1.4.0`，修改时间仍为 `2026-12-17T17:10:52.135Z`；`npm view dsh-api-limit@1.5.0` 返回 404。npm 列表仍只有 `1.0.0`–`1.4.0` 与早期 `0.0.0-stage`。
- 按 npm EOTP 规则未重试。需要账号持有人在自己终端执行以下命令并完成浏览器授权；完成后还必须重新读回 registry、下载公开 tarball 并解包校验，不能以本记录代替：

```powershell
Set-Location D:\PersonalFile\TXC\Project\dsh-api-limit
npm publish --ignore-scripts --access public
```

## 审计、未验证范围与清理

- 发布前运行技能自带 `audit_public_project.sh`：33 个文件、0 个 issues、2 个 warnings。警告一为历史 `docs/verification.md` 记录了本机额外证书路径失效的环境提示（无凭据）；警告二为父目录仓库检测提示。已复核，待发布源码与归档未含令牌、密钥、本地诊断索引或私有素材。
- 本次发布验证没有重新执行真实 DSH 宿主窗口中的交互式 E2E：侧边栏底部的实际观感、圆环在不同服务商数据下的显示、折叠按钮点击与刷新后的持久化、亮暗主题与窄窗口排版均只有客户端自动化断言覆盖，未在本轮真实界面验收。3 项在线测试也未运行。Git push、GitHub API/资产下载与 npm registry 查询均使用真实远端。
- 临时目录 `E:\dsh\Workspace\dsh-api-limit-release-1.5.0` 仅用于本轮 npm 缓存/日志、测试输出、dry-run 清单、草稿与公开资产下载、解包校验。清理前已解析核实绝对路径与内容，随后整目录删除，`Test-Path` 返回 `False`。项目根的正式归档 `dsh-api-limit-1.5.0.tgz`、既有旧版本归档、源码与用户文件均保留。npm 待授权完成后另建临时目录做 registry 核验并在完成时清理。
