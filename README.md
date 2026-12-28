<div align="center">

<img src="assets/icons/icon-192.png" alt="SpatialX" width="120">

# SpatialX

**Local-first engineering knowledge canvas & visual notes workbench**

v1.0 · Free & Open Source (MIT) · Offline · Zero Built-in API

<a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-yellow?style=for-the-badge" height="40"></a>
<a href="https://github.com/CHOIENGINEERING"><img alt="Follow on GitHub" src="https://img.shields.io/badge/Follow%20on%20GitHub-181717?style=for-the-badge&logo=github&logoColor=white" height="40"></a>
<a href="https://www.youtube.com/@choing1223"><img alt="YouTube" src="https://img.shields.io/badge/YouTube-FF0000?style=for-the-badge&logo=youtube&logoColor=white" height="40"></a>

</div>

## Promo Video

https://github.com/user-attachments/assets/3b5d535a-9c01-43aa-9bc2-b71133863c33

*90-second English overview: infinite canvas, Flow diagrams, Word-like documents, KaTeX math, parameter sliders, function graphs, 2D/3D knowledge graph, and local-first PWA.*

## Preview

<img width="1908" height="1064" alt="SpatialX preview" src="https://github.com/user-attachments/assets/f5e33906-3aa3-4cff-89fc-8fde7a28e5e0" />

*2D / 3D clustered knowledge graph: topics grouped automatically; click a node to jump back to its document.*

<img width="1906" height="1068" alt="image" src="https://github.com/user-attachments/assets/e814e0b1-6bfe-4dc6-97cc-4fa5765b9dbe" />

*SpatialX in English: rich notes + KaTeX formulas + formula library + quick pie menu. Local-first, offline, no cloud API.*

<img width="1908" height="895" alt="image" src="https://github.com/user-attachments/assets/57230711-90c9-43f5-adbc-d3517e23a69c" />

*Flow canvas preview: a custom colored flowchart with varied node shapes, labeled links (solid / dashed / curved), and the quick pie menu — fully customizable, or keep the default style.*

---

## Download SpatialX v1.0.1

> **Windows desktop installer — download, double-click, done. No Node.js, no run.bat, no terminal.**

[**⬇ Download SpatialX-Setup-1.0.1.exe (Windows installer, approx. 80 MB)**](https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-Setup-1.0.1.exe)

| Entry | Link |
|---|---|
| **Primary · Windows desktop installer (.exe)** | <https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-Setup-1.0.1.exe> |
| Windows portable (single .exe, no installation) | <https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-Portable-1.0.1.exe> |
| **macOS desktop installer — Apple Silicon (arm64) `.dmg`** | <https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-1.0.1-mac-arm64.dmg> |
| **macOS desktop installer — Intel (x64) `.dmg`** | <https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-1.0.1-mac-x64.dmg> |
| macOS ZIP backup (arm64 / x64, unsigned) | <https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-1.0.1-mac-arm64.zip> · <https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-1.0.1-mac-x64.zip> |
| Backup · Source ZIP (manual `node server.js` / `run.bat`) | <https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-v1.0.1.zip> |
| Download page (GitHub Pages) | <https://choiengineering.github.io/spatialx-web/> |
| GitHub Release page | <https://github.com/CHOIENGINEERING/SpatialX/releases/tag/v1.0.1> |
| Repository · Docs & Source | <https://github.com/CHOIENGINEERING/SpatialX> |

### Windows desktop install (recommended)

1. Download `SpatialX-Setup-1.0.1.exe` and double-click it. Pick an install folder (default per-user install, shortcuts created).
2. Launch SpatialX from the Start Menu / desktop. The app starts its own local server on `127.0.0.1` (random free port) and opens the SpatialX window directly. Closing the window stops the server automatically.
3. Data is stored in `%APPDATA%\SpatialX`: first launch loads the clean demo seed, and your edits are saved to `data\state.json` there.

Portable alternative: `SpatialX-Portable-1.0.1.exe` — a single executable, no installation needed.
### macOS desktop install (Apple Silicon + Intel)

1. Pick the build for your Mac: `SpatialX-1.0.1-mac-arm64.dmg` (Apple Silicon: M1/M2/M3/M4) or `SpatialX-1.0.1-mac-x64.dmg` (Intel). Open the `.dmg` and drag **SpatialX** into **Applications**.
2. **The macOS build is NOT code-signed and NOT notarized** (no Apple Developer ID). On first launch macOS Gatekeeper will block it: right-click (or Control-click) **SpatialX.app → Open → Open**, or go to **System Settings → Privacy & Security → Open Anyway**. You only need to do this once.
3. Data is stored in `~/Library/Application Support/SpatialX` (`data/state.json`); the bundled app contains only the clean public demo seed.

### Let an AI Agent Download & Start It

Copy the block below into an AI Agent that can run commands (Hermes / Claude Code / Codex / Cursor, etc.). It will download and start SpatialX automatically — the desktop installer is the default, or choose the source ZIP if Node.js is available:

```bat
:: SpatialX v1.0.1 — Option A (default): Windows desktop installer, no Node.js / no terminal needed
curl -L -o "%USERPROFILE%\Downloads\SpatialX-Setup-1.0.1.exe" "https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-Setup-1.0.1.exe"
%USERPROFILE%\Downloads\SpatialX-Setup-1.0.1.exe
:: Option B (backup): source ZIP manual mode (Windows, Node.js >= 18, zero npm runtime deps)
:: curl -L -o "%USERPROFILE%\Downloads\SpatialX-v1.0.1.zip" "https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-v1.0.1.zip"
:: powershell -NoProfile -Command "Expand-Archive -Force -Path \"%USERPROFILE%\Downloads\SpatialX-v1.0.1.zip\" -DestinationPath \"%USERPROFILE%\SpatialX-root\""
:: cd /d %USERPROFILE%\SpatialX-root\SpatialX && node server.js
:: then open http://localhost:8000
```

Or copy this instruction directly to an AI Agent:

```text
Install and start SpatialX v1.0.1 on Windows. Choose one option:
A) Desktop installer (default, no Node.js and no terminal needed):
   1. Download https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-Setup-1.0.1.exe
   2. Run the installer, then launch SpatialX from the Start Menu / desktop.
   3. Data is saved in %APPDATA%\SpatialX (first launch uses the clean demo seed).
B) Source ZIP (backup, requires Node.js >= 18, zero npm runtime deps):
   1. Download https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-v1.0.1.zip
   2. Extract to %USERPROFILE%\SpatialX-root to get the SpatialX\ folder (keep the directory structure intact).
   3. Start: cd /d %USERPROFILE%\SpatialX-root\SpatialX && node server.js
   4. Open http://localhost:8000 in the browser.
5. Report which option was used and whether SpatialX started; do not modify files outside the app's data folder.
```

---

## Overview

SpatialX is a **local-first engineering knowledge canvas & visual notes workbench**. All data stays on your own computer. It works **fully offline**, requires no account, and needs no network connection.

It combines an **infinite canvas + Flow diagrams + Word-like rich-media documents + clustered knowledge graph** in one workspace:

- **Left**: Knowledge base file tree (multiple Pockets, folders, and notes)
- **Center**: Flow canvas (shape nodes, lanes, links, free shapes, canvas text)
- **Right**: Rich-media document panel (paragraphs, formulas, code, media, tables, parameter sliders, function graphs, etc.)
- **Graph view**: 2D / 3D clustered knowledge graph

Built for engineering notes, study materials, project planning, derivations, and workflow organization.

| Item | Details |
|---|---|
| Version | v1.0.1 (Free & Open Source, MIT License) |
| Languages | Chinese / English (switch in Settings) |
| Platform | Windows desktop installer / portable `.exe` (recommended); macOS `.dmg` (Apple Silicon + Intel, unsigned — right-click → Open on first launch); source ZIP + `node server.js` / PWA as backup |
| Mobile | Android / iOS are **roadmap only**; not included in v1.0 |
| Network & API | Fully local; **no built-in or required API**; no data upload, no telemetry |

---

## Core Features (v1.0, all available)

### 1. Multiple Pockets & File Tree
- Switch between multiple Pockets (knowledge bases); each Pocket keeps its own file tree and Flows
- Obsidian-style folder / note tree: create notes, folders, Flows; drag to move; collapse / expand; resizable width
- Click any tree item to open its note or Flow

### 2. Multiple Flow Tabs
- Open multiple Flow tabs within the same Pocket; switch anytime; close and reopen later
- Each Flow has its own canvas view and linked document

### 3. 6 Shape Categories (Add Flow Panel)
Shapes are grouped into 6 categories and placed onto the canvas by click:
1. Code Flow (start / end, process, decision, input / output, and standard flowchart symbols)
2. Container Layout (lanes and zones)
3. Note Nodes (annotation and note nodes)
4. Note Shapes (document / shape-style note nodes)
5. Links & Arrows (connectors, relation types, link labels)
6. Canvas Text (free text, headings, sticky notes, tables)

### 4. Links & Standalone Arrows
- Node-to-node links: straight / orthogonal / curved; arrow styles (solid / hollow / bidirectional / none), color, width, dashed lines, relation type and label display
- Link & arrow style presets; save your own custom link presets
- **Standalone arrows**: a free-shape library with multiple arrow patterns (generic shapes, block arrows, special patterned lines, etc.) that can be dropped anywhere on the canvas independently of nodes and links

### 5. Document Blocks (Rich Media)
The right document panel supports:
- **Rich text / paragraphs, headings, quotes**: Word-like editing with toolbar and format presets
- **Formulas**: locally rendered KaTeX, inline and block formulas, LaTeX editing and copy
- **Code**: highlight.js syntax highlighting, language selection, and folding
- **Media**: images / GIF / video, with layout, alignment, rounded corners, borders, and enlarged preview
- **Tables**: add/remove rows and columns, merge / split cells, edit
- **Parameter sliders (interactive blocks)**: drag parameters to recompute and redraw formulas and curves in real time (includes two built-in math teaching demos: quadratic function curve and geometric series partial sums)
- **Function graphs**: configure curves via Tool → Function Graph, save as a persistent document block
- **Embedded flows / mini charts / summary blocks**: embed flow subgraphs and mini statistical charts; summary blocks sync to node card summaries

### 6. 2D / 3D Clustered Knowledge Graph
- Automatic clustering by folder / group, colored cluster rings and legend focus
- Switch between 2D graph and 3D clustered knowledge graph views
- Click a graph node to open its corresponding document

### 7. Rich-Text Toolbar & Presets
- Input / rich-text toolbar: clipboard, font, font size, bold / italic / underline / strikethrough, superscript / subscript, color, highlight, code, formula, lists, indentation, alignment, line / paragraph spacing, borders, shading, etc.
- Format presets: save the current writing format and switch with one click (1 2 3 …)

### 8. Global Search / Backlinks / Undo History
- Global search: full-text search and quick jump across Pockets / Flows / nodes / document blocks
- Backlinks: see which notes reference the current note
- Undo / redo and history, including trash

### 9. Themes, Density, Shortcuts, Quick Pie Menu & Smart Scrollbar
- Themes: Black / Dark / Light
- UI density: independently adjustable for toolbar / file tree / tabs / document panel (spacious / comfortable / compact / minimal)
- Keyboard shortcuts: built-in shortcut list with custom shortcut support
- Quick Pie Menu: shortcut tray and radial menu mode
- Smart scrollbar: smooth scrollbars for panels and documents, with adjustable style and speed in Settings
- Node style & canvas appearance panel: color, corner radius, shadow, glow, texture, 3D depth, etc., with built-in and custom presets

### 10. Local Storage / Import & Export / PWA
- Local storage: auto-save to browser `localStorage` and local `data/state.json`, with multi-tab conflict protection
- Import / export: export a single JSON workspace package (with embedded media), import to restore; one-click reset to demo data
- PWA: installable as a desktop app, Service Worker offline cache, automatic new-version update prompt
- First launch automatically loads `data/seed.json` demo data (fully fictional demo content)

---

## Quick Start

### Option A — Desktop app (recommended, no Node.js / no terminal)

1. Download [`SpatialX-Setup-1.0.1.exe`](https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-Setup-1.0.1.exe) and double-click to install (or use `SpatialX-Portable-1.0.1.exe` for a no-install single file)
2. Launch SpatialX from the Start Menu / desktop — the window opens directly, no server command needed
3. Data is stored in `%APPDATA%\SpatialX` (`data\state.json`)

### Option B — Source ZIP / manual mode (backup)

Requires Node.js (>= 18 recommended). **Zero npm runtime dependencies** — KaTeX / highlight.js / nerdamer are bundled locally in `vendor/`.

1. Download [`SpatialX-v1.0.1.zip`](https://github.com/CHOIENGINEERING/SpatialX/releases/download/v1.0.1/SpatialX-v1.0.1.zip) — **direct download, no need to search Assets** (backup: [GitHub Release v1.0.1](https://github.com/CHOIENGINEERING/SpatialX/releases/tag/v1.0.1))
2. Extract to get the `SpatialX/` folder (do not change the directory structure)
3. Double-click `run.bat`, or run in the `SpatialX` folder:

```bat
cd /d <your path>\SpatialX
node server.js
```

4. Open `http://localhost:8000` in your browser

- On Windows, you can also double-click `run.bat` (automatically switches to the script directory, starts the server, and opens the browser)
- Change port: `set PORT=8091` then `node server.js`
- PWA (optional, browser-based): after opening the local server in Chrome / Edge, use the address bar / menu → "Install app" to add it to your desktop; works offline. The desktop installer is the recommended way — PWA is only a fallback.
- For details (requirements, changing port, resetting demo, FAQ), see [`START.md`](START.md)

---

## Data & Privacy

- All data is stored locally: browser `localStorage` + `data/state.json` in the run directory
- The public package contains **no** personal notes or runtime state files; only a fictional demo `data/seed.json`
- No LLM / paid API calls, no data upload, no telemetry
- `server.js` listens only on `127.0.0.1` and provides only local static files and local `/api/state`, `/api/asset`, `/api/reveal` endpoints
- The only possible network access: when you actively add a remote media link in a document, the local server downloads that file to `assets/uploads/` for offline use

---

## Directory Structure

```
SpatialX/
  index.html                 Page structure
  styles.css                 Main stylesheet
  css/                       Module styles (themes, density, rich text, tables, graph, Pocket, etc.)
  js/                        Frontend modules (canvas, document, graph, storage, i18n, etc.)
  vendor/                    KaTeX 0.16.9 + highlight.js 11.9.0 + nerdamer 2.1.0 (bundled locally)
  assets/                    App icons and demo media assets
  data/seed.json             Fictional demo data (loaded by default on first launch)
  server.js                  Zero-dependency Node local server
  package.json               Project metadata and dependency declarations
  run.bat                    Windows double-click launch script (generated on export)
  manifest.webmanifest       PWA manifest
  sw.js                      Service Worker (offline cache)
  README.md                  This file
  START.md                   Startup guide
  LICENSE                    MIT License
  FEATURES_COMPARE.md        Free v1.0 vs. future Pro / Pro Max roadmap
  CREDITS_REFERENCES.md      Open-source components and references
  PUBLIC_PACKAGE_MANIFEST.md Public package file manifest (generated on export)
  EXPORT_REPORT.md           Export include / exclude report and security scan results (generated on export)
```

Runtime data: first open automatically loads `data/seed.json`; edits auto-save to local `data/state.json` (exists only in your run directory, not in the public package).

---

## Current Limitations

1. Platform: currently targets Windows / PC desktop browsers; **Android / iOS are not yet available** (roadmap only). The small-screen experience is not as good as desktop (width > 1200px recommended).
2. Collaboration and cloud sync are not yet implemented: data is saved locally only.
3. Export is a single JSON workspace package (with embedded media), not a zip; no OCR and no browser clipper extension yet.
4. The parameter slider blocks currently include two built-in math demo examples (quadratic function curve and geometric series partial sums); their results are computed directly from the displayed teaching formulas.
5. Must be accessed via `node server.js` (`http://localhost:...`); opening `file://` directly cannot save data or upload media.
6. The current version does not include any AI / cloud API features.

---

## Roadmap: Pro / Pro Max (Planned)

The free open-source v1.0 already includes the full local offline feature set, with **no paywall currently** and no feature locks. The following are future plans (**not yet implemented**, to be added later via monthly / yearly subscriptions):

| Version | Planned Content (planned) |
|---|---|
| **Free v1.0** (current) | All features in this repository, free and open source (MIT) |
| **Pro** (planned) | Mermaid / Markdown to Flow; PDF / material auto-organizing; preference-based auto layout; Word / PDF / PPT export; advanced templates; cloud sync |
| **Pro Max** (planned) | More AI quota or BYOK (bring your own key); paper-framework / architecture diagram generation; embedded AI assistant sidebar; team collaboration; version history |

See [`FEATURES_COMPARE.md`](FEATURES_COMPARE.md). Pro / Pro Max features, release dates, and subscription methods may change; refer to the official release.

---

## License

MIT License, see [`LICENSE`](LICENSE). Third-party open-source components and references: see [`CREDITS_REFERENCES.md`](CREDITS_REFERENCES.md).
