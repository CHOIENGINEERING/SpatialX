# 开源组件、渲染器与参考资料（CREDITS & REFERENCES）

本文件如实列出 SpatialX v1.0 使用的第三方组件、演示内容引用的理论/文献，以及**未使用**的库（避免误解）。

## 已使用的第三方开源组件（本地化在 `vendor/`）

| 组件 | 版本 | 用途 | 许可证 |
|---|---|---|---|
| [KaTeX](https://katex.org/) | 0.16.9 | 本地数学公式渲染（`vendor/katex/`，含 CSS 与字体文件） | MIT License |
| [highlight.js](https://highlightjs.org/) | 11.9.0 | 代码块语法高亮（`vendor/highlight/`，github.min.css 主题） | BSD-3-Clause License |
| [Node.js](https://nodejs.org/) | >= 18（实测 v24） | 本地静态服务器与本地 JSON API 运行时 | Node.js License (MIT 等) |

第三方组件的版权归各自作者所有；使用时请遵守各自许可证（MIT / BSD-3-Clause）。本项目未修改其源码，仅本地托管副本。

## 演示内容的参考资料与文献

以下内容用于内置演示文档（简支梁挠度、圆孔应力集中两个虚构演示示例）的通用公式说明：

- Euler–Bernoulli 梁理论（均布载荷简支梁挠度公式 `w_max = 5qL⁴ / (384EI)` 等）。
- G. Kirsch (1898)：无限大板圆孔应力集中解析解（用于应力场云图着色）。
- R. C. J. Howland (1930)：有限宽板圆孔应力集中近似公式 `Kt = 3 − 3.13r + 3.66r² − 1.53r³`（r = d/W）。
- Peterson's Stress Concentration Factors（应力集中系数参考资料）。

> 说明：FEA 卡片中的应力云图与 Kt 为基于上述解析公式的**教学演示模型**，不是真实有限元求解结果；离散误差 `30/n %` 为教学用收敛模型。

## 演示资产

- `assets/` 下的 SVG / GIF / WebM 由项目本地脚本（PIL 绘制）生成，用于演示媒体块与滑块动画。
- `docs/screenshots/` 为实际运行 SpatialX 的浏览器截图。

## 未使用的技术（如实说明）

- 当前**未使用**任何前端框架（无 React / Vue / Svelte）、无构建工具（无 Webpack / Vite）。
- 当前**未使用** D3.js、Three.js、Mermaid、Pyodide 或任何云端 / LLM API。
- 当前**未使用**任何第三方付费字体；界面使用系统字体栈。

## 许可证

SpatialX 本体采用 MIT License（见 `LICENSE`），版权占位为 `SpatialX / Your Name`，可自行替换。
