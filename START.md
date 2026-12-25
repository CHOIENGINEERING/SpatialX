# SpatialX v1.0 启动说明（START）

## 环境要求

- Node.js >= 18（实测 v24.22.1）
- 现代桌面浏览器（Chrome / Edge / Firefox）
- **运行时零 npm 依赖**：KaTeX 与 highlight.js 已放在 `vendor/`，不需要联网安装依赖。

## 启动命令

Windows（命令提示符或 PowerShell，先进入你下载/解压后的 SpatialX-public 目录）：

```bat
cd /d <你的路径>\SpatialX-public
node server.js
```

macOS / Linux：

```bash
cd SpatialX-public
node server.js
```

然后浏览器打开：**http://localhost:8000**

看到终端输出 `Spatial Knowledge Workbench running at http://localhost:8000` 即启动成功。按 `Ctrl+C` 停止服务。

## Windows 双击启动（可选）

双击 `run.bat`，会自动切到脚本目录并执行 `node server.js`。

## 换端口

```bat
set PORT=8091
node server.js
```

然后打开 `http://localhost:8091`。

## 依赖安装说明（可选）

日常使用不需要 `npm install`。只有在你需要重新拉取 / 升级 `vendor/` 对应的库版本时：

```bash
npm install
```

`package.json` 中的 `katex`、`@highlightjs/cdn-assets` 仅作版本声明；页面实际加载 `vendor/` 内的本地副本。

## 重置为默认演示

- 页面右上角菜单选择「重置演示」；或
- 关闭服务，删除 `data/state.json`，重新启动并刷新页面。

首次启动没有 `data/state.json` 时会自动加载 `data/seed.json` 中的干净演示（简支梁挠度 + 圆孔应力集中两个虚构示例）。

## 常见问题

- **端口被占用**：终端会提示 `Port 8000 busy`，用上面「换端口」方式启动。
- **页面 404 / 打不开**：确认在 `SpatialX-public` 目录内执行 `node server.js`，并使用 `http://localhost:端口` 访问，不要直接双击 `index.html`（`file://` 下无法保存数据与上传媒体）。
- **上传的媒体存在哪里**：`assets/uploads/`（运行时自动创建）。
