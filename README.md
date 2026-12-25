# SpatialX v1.0

**本地离线的空间知识工作台**：无限画布 / Flow 流程图 + 类 Word 富媒体文档 + 参数滑块微仿真 + 聚类知识图谱。
纯前端（原生 JS）+ 零依赖 Node 静态服务器；**完全本地离线运行，不调用任何云端 API，不训练模型**。

> 版本：v1.0（免费开源版，MIT License）。主开发版持续更新，公开发布包仅在用户明确发布版本时由导出脚本生成。

---

## 核心功能（v1.0）

- **无限画布 / Flow 流程图**：空白拖动平移、滚轮缩放、节点拖动、框选、分组、连线（含标签 / 颜色 / 虚实线 / 方向反转）、多 Flow 标签页、关闭后重新打开。
- **左侧知识库文件树**：Obsidian 风格文件夹与笔记树；支持多个 Pocket（知识库）切换；拖拽归位、新建笔记 / 文件夹 / Flow。
- **类 Word 富媒体文档面板**：段落（支持 `$...$` 行内公式）、标题、引用、公式（KaTeX 本地渲染）、代码（highlight.js 高亮、折叠）、图片 / GIF、视频、并排对比、表格（合并 / 拆分 / 行列编辑）、块上移下移 / 复制 / 删除 / 拖拽调整。
- **交互参数滑块块**：
  - 简支梁挠度演示：滑动 `q / L / E / I` 实时重绘挠曲线、`w_max`、公式代入值，支持加载动画时间轴。
  - 圆孔应力集中演示：Kirsch 应力场云图 + 网格线；Howland 近似 `Kt`、`σ_max`、教学用离散误差模型。
- **交互可视化卡片**：排序算法可视化（sort）、神经网络前向演示（net）、轨道运动演示（orbit）；公式块可绑定滑块参数实时联动。
- **流程图嵌入 / 迷你图表**：在文档中嵌入画布流程子图、迷你聚类图与组成统计图。
- **聚类知识图谱**：按文件夹 / 分组 / 主题自动聚类，彩色聚类圈、图例聚焦、点击节点打开文档。
- **三主题**：浅色 / 深色 / 黑色；画布风格预设（工程风 / 极简 / 霓虹 / 便签 / 论文插图风 / 自定义）。
- **本地智能粘贴解析（无 API）**：Markdown / 富文本 / HTML → 自动拆块（标题、段落、公式、代码、图片/GIF/视频、表格、引用、列表）生成笔记节点。
- **复制粘贴协议**：节点 / 块在画布与文档之间双向复制粘贴（`SKW1:` JSON 文本剪贴板协议）。
- **导入 / 导出**：导出单个 JSON 工作台包（内嵌本地资产 data URL），导入整包恢复。
- **本地持久化**：防抖自动保存到 `localStorage` + `data/state.json`；多标签页乐观锁冲突保护；撤销 / 重做、历史与回收站。
- **数学剪贴板与媒体管理**：粘贴公式自动识别、LaTeX 规范化；媒体按需上传至 `assets/uploads/` 并本地加载。

---

## 截图

精选公开截图位于 `docs/screenshots/`：

![画布与文档面板（浅色主题）](docs/screenshots/spatialx_01_canvas_doc_light.png)

![聚类知识图谱](docs/screenshots/spatialx_02_knowledge_graph.png)

![深色主题](docs/screenshots/spatialx_03_dark_theme.png)

![黑色主题](docs/screenshots/spatialx_04_black_theme.png)

---

## 目录结构

```
SpatialX-public/
  index.html                 页面结构
  styles.css                 主样式
  css/                       主题、富文本、表格、节点样式、Pocket 等样式
  js/                        前端模块（画布、文档、图表、卡片、存储等）
  vendor/                    KaTeX 0.16.9 + highlight.js 11.9.0（本地化，含字体）
  assets/                    演示用 SVG / GIF / WebM 资产
  data/seed.json             干净初始演示数据（启动默认加载）
  server.js                  零依赖 Node 本地服务器 + JSON/资产 API
  package.json               项目元信息与可选依赖声明
  run.bat                    Windows 双击启动脚本（可选）
  README.md                  本文件
  START.md                   启动说明
  LICENSE                    MIT License
  FEATURES_COMPARE.md        Free v1.0 功能清单 vs 未来 Pro 规划
  CREDITS_REFERENCES.md      开源库、渲染器、参考资料与文献
  docs/screenshots/          精选公开截图
  PUBLIC_PACKAGE_MANIFEST.md 公开包文件清单（导出时生成）
  EXPORT_REPORT.md           导出包含/排除报告与安全扫描结果（导出时生成）
```

运行时数据：首次打开自动加载 `data/seed.json` 演示；编辑后自动保存到本地 `data/state.json`（该文件仅存在于你的本地运行目录，不在公开包中）。

---

## 快速启动

需要 Node.js（建议 >= 18，实测 v24）。**运行时零 npm 依赖**，KaTeX / highlight.js 已内置于 `vendor/`。

```bash
cd SpatialX-public
node server.js
```

浏览器打开：**http://localhost:8000**

更多说明（换端口、Windows 双击、重置演示、依赖重装）见 `START.md`。

---

## 本地离线 / 无 API 说明

- 页面资源全部来自本目录（`css/`、`js/`、`vendor/`、`assets/`），不引用任何 CDN。
- `server.js` 只监听 `127.0.0.1`，仅提供静态文件与本地 `/api/state`、`/api/asset`、`/api/reveal`。
- 唯一可能访问网络的功能是你主动在文档中添加远程媒体链接时，服务器会下载该链接到 `assets/uploads/` 以便离线使用；不添加远程链接则全程零外网访问。
- 不调用任何 LLM / 付费 API，不上传数据，不遥测。
- 演示中的 FEA 云图为 Kirsch 解析场着色 + 网格叠加，滑块数值为解析/教学收敛模型，**不是真实有限元求解器**。

---

## 当前限制（如实说明）

1. **无真实 FEA 求解器**：应力云图与 Kt 使用 Kirsch / Howland 解析公式着色与读数；离散误差为教学用收敛模型。
2. **视频播放在无头测试浏览器中未验证**：仅验证了 video 块 DOM / 控件 / 预加载属性；桌面浏览器预期可播。
3. **导出为单个 JSON 包**（资产内嵌 data URL），不是 zip；无 OCR、无浏览器剪藏扩展、无 PWA 安装。
4. **块排序**目前用上移 / 下移按钮，未做块级拖拽排序；表格支持编辑与合并拆分，但复杂表格公式能力有限。
5. **协作与云同步未实现**：数据只保存在本机 `data/state.json` / `localStorage`。
6. **移动端完整版未完成**：当前主要面向桌面浏览器（>1200px 宽度体验最佳）。
7. 需要文件上传 / 保存时请通过 `node server.js` 访问，直接 `file://` 打开无法写入本地数据。

---

## 许可证

MIT License，见 `LICENSE`。第三方开源组件与参考资料见 `CREDITS_REFERENCES.md`。

---

## Android 路线图

- 计划先推出 **Android 免费试用版并上架**（离线查看 / 编辑笔记与 Flow 画布）。
- 后续推出 **Pro 付费版**（高级图表、Mermaid、3D 皮肤特效、PDF 文献整理、移动端完整功能等）；Pro 功能与商业逻辑不在本开源包内。
