# SpatialX v1.0 公开导出报告

- 导出时间：2026-12-28T07:43:08.659Z
- 源目录（本地主开发版）：<本地主开发目录>（运行导出脚本的本地目录，不在公开包内）
- 目标目录（公开包）：<公开包根目录>
- 旧版本备份：（目标此前不存在，无需备份）
- 公开包文件数：160（含本报告与清单）
- 公开包总大小：约 4.97 MB
- 安全扫描：PASS（0 项硬性违规）
- 说明：本报告自动脱敏，不含本地绝对路径；完整本地路径仅输出在导出脚本终端日志中。

## 包含清单（源文件）

- `index.html`、`styles.css`、`server.js`、`manifest.webmanifest`、`sw.js`
- `css/`、`js/`、`vendor/`（KaTeX 0.16.9 + highlight.js 11.9.0，已过滤临时文件）
- `assets/icons/`（应用图标 / PWA 图标；旧演示素材已整体排除，`assets/uploads/` 个人上传不导出）
- `data/seed.json`（虚构通用数学演示数据：二次函数 / 等比数列基础示例，来源 `data/seed.public.json`；已与私人 seed/state 做 SHA-256 比对）
- `README.md`、`START.md`、`LICENSE`、`FEATURES_COMPARE.md`、`CREDITS_REFERENCES.md`
- `docs/`（默认不导出；README 仅保留截图 / 视频 / GIF 占位路径，媒体由用户自行放置）
- 自动生成：`package.json`、`run.bat`、`PUBLIC_PACKAGE_MANIFEST.md`、`EXPORT_REPORT.md`

## 排除清单

| 排除项 | 原因 |
|---|---|
| backup/ | 本地历史备份目录 |
| exports/ | 个人导出/导入测试包 |
| screenshots/ | 全部测试截图（默认不导出任何截图 / 视频 / GIF 媒体；--with-screenshots 仅复制 docs/screenshots 图片） |
| docs/ | 内部参考文档与展示媒体（默认整体排除；README 不引用不存在的图片） |
| node_modules/ | 可重装的 npm 目录；运行时可零依赖，需要时 npm install |
| _mathclip_test/ _media_rt_test/ _skin_verify/ _media_test/ | 测试残留目录 |
| _*/ （_bl_verify/ _cluster_verify/ _graphshell_verify/ _nv_verify/ _rt_wc_verify/ _ws2_verify/ 等全部下划线开头目录） | 本地验证 / 测试残留目录 |
| logs/ *.log server.log | 日志 |
| data/state.json | 用户个人笔记与私人状态 |
| data/seed.json（本地真实笔记） | 不导出；公开包 data/seed.json 只来自虚构演示 data/seed.public.json |
| assets/uploads/ | 个人上传媒体 |
| 旧工程演示素材（公开版整体排除） | 不属于公开版通用数学演示内容，导出时过滤 |
| tools/ scripts/ .hermes/ package-lock.json PROGRESS.md run.bat(源) | 本地开发脚本/配置/进度日志，不含商业或运行必需内容 |
| .hermes-tmp.* / *.tmp / *.log | 临时文件 |
| Pro/license/private/.env 相关目录与文件 | 付费/商业配置与密钥（公开包一律排除） |

实际跳过的文件（10 个）：

- js/.hermes-tmp.gNbzdT — 临时/日志文件
- js/.hermes-tmp.Plx2xP — 临时/日志文件
- js/.hermes-tmp.tLEe2N — 临时/日志文件
- assets/uploads — 个人上传媒体 assets/uploads
- 旧演示素材 × 6（公开版整体排除，不随包发布）

## 安全扫描结果

| 检查项 | 结果 |
|---|---|
| 禁用项（state.json/backup/日志/测试残留/密钥目录/私有配置等） | 通过（0 命中） |
| 文本文件本地绝对路径（盘符路径 / 用户目录 / 源路径） | 通过（0 命中） |
| 密钥 / 私钥 / token 赋值模式（硬性） | 通过（0 命中） |
| 公开敏感词扫描（私人方向词 / 旧演示素材名称，硬性，不含 vendor 第三方库） | 通过（0 命中） |
| vendor 第三方库子串统计（信息性） | 2 处（压缩库中与内容无关的子串，如 CSS 属性名 / Unicode 转义） |
| 私人 state 文件 data/state.json | 通过：不存在（仅保留虚构通用数学演示 data/seed.json） |
| data/seed.json 合法性 | 通过（JSON 有效，来源 data/seed.public.json，nodes=16，links=14，groups=5） |
| 扫描范围 | 文本文件 93 个 / 3.90 MB；跳过二进制媒体 65 个 |

### license / token / backup / state.json 字样统计（信息性，不判定失败）

| 关键词 | 项目文件命中次数 | vendor 库命中次数 | 说明 |
|---|---:|---:|---|
| license | 24 | 43 | 包含 LICENSE 文本、package.json license 字段与第三方库许可证声明，属正常 |
| token | 13 | 165 | 多为 CSS/JS 注释中的 design token / highlight token / 公式占位 token，无凭证 |
| backup | 26 | 0 | 仅文档/界面说明或代码兜底措辞，无备份文件进入公开包 |
| state.json | 23 | 0 | 仅文档与代码引用相对路径 data/state.json（运行时本地生成），公开包内不存在该文件 |

## 结论

安全扫描通过：公开包不包含个人 state、备份、日志、绝对路径或密钥。

