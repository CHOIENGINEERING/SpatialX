# 开源组件、渲染器与参考资料（CREDITS & REFERENCES）

本文件如实列出 SpatialX v1.0 **实际使用**的第三方组件、演示内容引用的理论/文献，以及**未使用**的库（避免误解）。

## 已使用的第三方开源组件（本地化在 `vendor/`）

| 组件 | 版本 | 用途 | 许可证 |
|---|---|---|---|
| [KaTeX](https://katex.org/) | 0.16.9 | 本地数学公式渲染（`vendor/katex/`，含 CSS 与字体文件） | MIT License |
| [highlight.js](https://highlightjs.org/) | 11.9.0 | 代码块语法高亮（`vendor/highlight/`） | BSD-3-Clause License |
| [nerdamer](https://nerdamer.com/) | 2.1.0 | 离线符号数学库（`vendor/nerdamer/`，供公式工具使用） | Apache License 2.0 |
| [Node.js](https://nodejs.org/) | >= 18 | 本地静态服务器与本地 JSON API 运行时 | Node.js License（MIT 等） |

第三方组件的版权归各自作者所有；使用时请遵守各自许可证（MIT / BSD-3-Clause / Apache-2.0）。本项目未修改其源码，仅本地托管副本。

## 演示内容的通用公式说明

内置演示文档（二次函数曲线、等比数列部分和两个完全虚构的数学演示示例）使用以下通用基础公式，均为公开教材内容：

- 一元二次函数 `y = ax² + bx + c` 的顶点坐标 `x_v = −b/(2a)`、`y_v = (4ac − b²)/(4a)` 与判别式 `Δ = b² − 4ac`。
- 等比数列前 n 项部分和 `S_n = (1 − rⁿ)/(1 − r)`（|r| < 1），极限 `S∞ = 1/(1 − r)`。

> 说明：参数滑块演示的数值由上述公式直接计算，仅用于教学演示，不对应任何真实项目或工程计算。

## 资源文件

- `assets/icons/` 下的应用图标随仓库提供（PWA 图标）。
- 公开包不再附带演示图片 / GIF / 视频素材；README 中的截图 / 视频 / GIF 为占位路径，由发布者自行放置。

## 未使用的技术（如实说明）

- 当前**未使用**任何前端框架（无 React / Vue / Svelte）、无构建工具（无 Webpack / Vite）。
- 当前**未使用** D3.js、Three.js、Mermaid、MuJoCo、Pyodide 或任何云端 / LLM API。
- 当前**未使用**任何第三方付费字体；界面使用系统字体栈。

## 许可证

SpatialX 本体采用 MIT License（见 `LICENSE`），版权归 SpatialX 项目所有。
