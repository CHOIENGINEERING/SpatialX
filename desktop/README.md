# SpatialX Desktop (Electron)

Electron shell around the existing zero-dependency SpatialX local server.
The main project (`D:\spatial_workbench`) is untouched: this folder only
holds packaging config plus a clean public export (`runtime/`, generated).

## How it works

- On launch `main.js` copies the bundled clean app (`runtime/`) into Electron
  `userData` (`%APPDATA%\SpatialX` on Windows, `~/Library/Application Support/SpatialX`
  on macOS), preserving an existing `data/state.json` and `assets/uploads/`.
- It starts `server.js` with Electron's bundled Node runtime
  (`ELECTRON_RUN_AS_NODE=1`) on `127.0.0.1:<random free port>`, waits for HTTP 200,
  and loads that URL in a BrowserWindow.
- Closing the window stops the local server and exits the app.
- First launch with no `data/state.json` falls back to the clean demo seed
  (`runtime/data/seed.json` = `data/seed.public.json`: generic math demo, no private data).
- `spatialx-startup.log` in userData records start/port/console errors for diagnostics.

## Windows build (verified on this machine)

```bash
cd D:/spatial_workbench/desktop
npm install
npm run dist:win
```

Outputs (`dist/`):

- `SpatialX-Setup-1.0.1.exe` — NSIS installer (per-user, choose install dir, shortcuts)
- `SpatialX-Portable-1.0.1.exe` — single-file portable exe

Note on this machine: electron-builder's `winCodeSign` archive contains macOS
symlinks that fail to extract without Developer Mode. If the build fails with
`Cannot create symbolic link`, pre-seed the cache once:

```bash
# unzip the cached 7z without the darwin/ symlink folder into the expected dir
cd "$LOCALAPPDATA/electron-builder/Cache/winCodeSign"
mkdir -p winCodeSign-2.6.0
# copy an already partially extracted dir or run:
# 7za x <hash>.7z -owinCodeSign-2.6.0 -x!darwin
```

(The build in `desktop/dist` was produced after this one-time cache fix.)

## macOS build

Must be built on macOS (dmg cannot be produced on Windows). Config is in
`package.json` (`build.mac`: dmg + zip, x64 + arm64, hardenedRuntime,
`build/entitlements.mac.plist`).

```bash
cd desktop
npm install
npm run dist:mac
# unsigned local build:
CSC_IDENTITY_AUTO_DISCOVERY=false npm run dist:mac
```

Outputs: `SpatialX-1.0.1-x64.dmg`, `SpatialX-1.0.1-arm64.dmg` (+ zip).
Unsigned builds trigger Gatekeeper ("right-click → Open" or
`xattr -cr /Applications/SpatialX.app`). For distribution, sign + notarize
with an Apple Developer ID (`CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`,
`APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` secrets).

### GitHub Actions CI

`.github/workflows/desktop-build.yml` in this folder builds Windows + macOS
artifacts on `workflow_dispatch` or `v*` tags. To enable it:

1. Copy the `desktop/` source files (not `node_modules/`, `dist/`, `runtime/`,
   `app/`) into the SpatialX repository root as `desktop/`.
2. Copy `.github/workflows/desktop-build.yml` to `.github/workflows/`.
3. The workflow runs `node scripts/export-app.js`, which in repo mode copies
   the public app files from the repository root into `runtime/` (no private
   files: no `state.json`, `assets/uploads`, `backup`, `.env`, Pro code).
4. Trigger the workflow (Actions → Build SpatialX Desktop → Run workflow) or
   push a `v*` tag. Add the signing secrets for signed/notarized macOS builds.

## Safety

`scripts/export-app.js` runs `../scripts/export_public.js` locally, which
enforces: clean seed only from `data/seed.public.json`, banned-term scan
(beam/stress/FEA etc.) = 0, no absolute paths/secrets, no `data/state.json`,
`assets/uploads`, `backup`, `docs`, `scripts`, `PROGRESS.md`, `.env`, Pro/paid code.
