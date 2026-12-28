# SpatialX v1.0.1 桌面版下载说明（START）

## 立即下载

> **Windows 桌面安装包：下载后双击安装即可，不需要 Node.js、不需要 run.bat、不需要开终端。**

| 入口 | 链接 |
|---|---|
| **主按钮 · Windows 桌面安装包（Setup .exe，约 80 MB）** | <https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-Setup-1.0.1.exe> |
| Windows 便携版（单文件 exe，免安装） | <https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-Portable-1.0.1.exe> |
| macOS 安装包（dmg，Intel + Apple Silicon） | **构建中**：需在 Mac 或 GitHub Actions 上构建/签名，暂未发布 |
| 备用 · 源码 ZIP（手动 `node server.js` / `run.bat`） | <https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-v1.0.1.zip> |
| GitHub Release 页 | <https://github.com/CHOIENGINEERING/SpatialX/releases/tag/v1.0.1> |
| 仓库首页 · 文档与源码 | <https://github.com/CHOIENGINEERING/SpatialX> |

### 让 AI Agent 帮你下载并启动

把下面这段**整块复制**给会执行命令的 AI Agent（Hermes / Claude Code / Codex / Cursor 等）：

```bat
:: SpatialX v1.0.1 方式 A（默认）：Windows 桌面安装包，无需 Node.js / 无需终端
curl -L -o "%USERPROFILE%\Downloads\SpatialX-Setup-1.0.1.exe" "https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-Setup-1.0.1.exe"
%USERPROFILE%\Downloads\SpatialX-Setup-1.0.1.exe
:: 安装后从开始菜单 / 桌面启动 SpatialX；数据保存在 %APPDATA%\SpatialX
:: 方式 B（备用）：源码 ZIP（Windows，需要 Node.js >= 18）
:: curl -L -o "%USERPROFILE%\Downloads\SpatialX-v1.0.1.zip" "https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-v1.0.1.zip"
:: powershell -NoProfile -Command "Expand-Archive -Force -Path \"%USERPROFILE%\Downloads\SpatialX-v1.0.1.zip\" -DestinationPath \"%USERPROFILE%\SpatialX-root\""
:: cd /d %USERPROFILE%\SpatialX-root\SpatialX && node server.js
:: 然后浏览器打开 http://localhost:8000
```

或直接发这句给 AI Agent：

```text
帮我安装并启动 SpatialX v1.0.1（Windows）。二选一：
A) 桌面安装包（默认，不需要 Node.js 和终端）：
   1. 下载 https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-Setup-1.0.1.exe
   2. 运行安装包，然后从开始菜单 / 桌面启动 SpatialX
   3. 数据保存在 %APPDATA%\SpatialX（首次启动自动载入干净演示 seed）
B) 源码 ZIP（备用，需要 Node.js >= 18）：
   1. 下载 https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-v1.0.1.zip
   2. 解压到 %USERPROFILE%\SpatialX-root，得到 SpatialX\ 目录
   3. 启动：cd /d %USERPROFILE%\SpatialX-root\SpatialX && node server.js
   4. 打开 http://localhost:8000
完成后告诉我用了哪种方式、是否启动成功。
```

## 桌面版安装（推荐）

1. 下载 `SpatialX-Setup-1.0.1.exe`，双击安装（可选择安装目录，创建开始菜单/桌面快捷方式）
2. 从开始菜单 / 桌面启动 SpatialX：程序会自动在 `127.0.0.1` 的随机端口启动本地服务并直接打开窗口
3. 关闭窗口后本地服务自动退出
4. 数据保存在 `%APPDATA%\SpatialX`（首次启动自动载入干净演示 seed，编辑写入 `data\state.json`）
5. 便携版：`SpatialX-Portable-1.0.1.exe`，单文件免安装
6. macOS：dmg 构建配置已准备好，但需在 Mac 或 GitHub Actions 上构建/签名，当前尚未产出

## 环境要求（仅源码 ZIP / 手动方式需要）

- Node.js >= 18
- 现代桌面浏览器（Chrome / Edge / Firefox，Windows / PC 本地运行）
- **运行时零 npm 依赖**：KaTeX、highlight.js、nerdamer 已放在 `vendor/`，不需要联网安装依赖
- 当前不强制、也不内置任何 API，断网也能使用

## 启动命令（源码 ZIP / 手动方式，备用）

先解压 `SpatialX-v1.0.1.zip`，得到名为 `SpatialX` 的目录（如果解压工具多套了一层文件夹，请进入实际含 `server.js` 的那一层）。

Windows（命令提示符或 PowerShell，先进入你解压后的 `SpatialX` 目录）：

```bat
cd /d <你的路径>\SpatialX
node server.js
```

浏览器打开：**http://localhost:8000**

看到终端输出 `Spatial Knowledge Workbench running at http://localhost:8000` 即启动成功。按 `Ctrl+C` 停止服务。

> 附注：macOS / Linux 上可用同一条 Node 命令启动（`cd SpatialX && node server.js`），当前主要支持平台为 Windows / PC。

## Windows 双击启动（可选）

双击 `run.bat`，会自动切到脚本目录、打开浏览器并执行 `node server.js`（不想自动开浏览器可设 `NO_BROWSER=1`）。

## 换端口

```bat
set PORT=8091
node server.js
```

然后打开 `http://localhost:8091`。

## 安装为 PWA（可选，浏览器方式）

- 先用上面的方式启动本地服务，再用 Chrome / Edge 打开 `http://localhost:8000`，在地址栏或浏览器菜单选择「安装应用 / 安装 SpatialX」
- 推荐直接使用桌面安装包（`SpatialX-Setup-1.0.1.exe`）；PWA 仅作为备用方式
- 安装后可从桌面 / 开始菜单直接打开，Service Worker 缓存页面资源，离线可用
- 有新版本时页面顶部会提示「发现新版本，点击刷新更新」

## 依赖安装说明（可选）

日常使用不需要 `npm install`。只有在你需要重新拉取 / 升级 `vendor/` 对应的库版本时：

```bash
npm install
```

`package.json` 中的 `katex`、`@highlightjs/cdn-assets`、`nerdamer` 仅作版本声明；页面实际加载 `vendor/` 内的本地副本。

## 重置为空知识库（初始状态）

- 页面右上角设置菜单选择「重置演示数据」；或
- 关闭服务，删除 `data/state.json`，重新启动并刷新页面。

首次启动没有 `data/state.json` 时会加载 `data/seed.json`：默认纯黑主题 + 空知识库 / 空画布，不带演示笔记或 Flow 内容。

数据位置说明：`data/seed.json` 是随包的初始空结构，`data/state.json` 是你本机的运行状态（自动生成，不要提交到版本库）。

## 常见问题

- **端口被占用**：终端会提示 `Port 8000 busy`，用上面「换端口」方式启动。
- **页面 404 / 打不开**：确认在 SpatialX 目录内执行 `node server.js`，并使用 `http://localhost:端口` 访问，不要直接双击 `index.html`（`file://` 下无法保存数据与上传媒体）。
- **上传的媒体存在哪里**：`assets/uploads/`（运行时自动创建）。
- **界面语言**：设置（⚙）里可切换 中文 / English。
