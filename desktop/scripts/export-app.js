// Prepare desktop/runtime with the clean SpatialX public build before packaging.
// - Local dev (D:\spatial_workbench\scripts\export_public.js exists): run the
//   public export script, which enforces the clean seed + sanitize + scan rules.
// - CI / standalone (e.g. GitHub Actions on macOS): copy the whitelisted
//   public app files from the repo root.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const DESKTOP_DIR = path.join(__dirname, '..');
const WORKBENCH_DIR = path.join(DESKTOP_DIR, '..');
const APP_DIR = path.join(DESKTOP_DIR, 'runtime');
const LOCAL_EXPORT = path.join(WORKBENCH_DIR, 'scripts', 'export_public.js');

function copyTree(src, dst) {
  if (!fs.existsSync(src)) return;
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const name of fs.readdirSync(src)) {
      if (name === 'uploads' || name.startsWith('.hermes-tmp') || name === '__pycache__') continue;
      copyTree(path.join(src, name), path.join(dst, name));
    }
  } else if (st.isFile() && !/\.(tmp|log)$/i.test(st.name)) {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

function main() {
  fs.rmSync(APP_DIR, { recursive: true, force: true });
  if (fs.existsSync(LOCAL_EXPORT)) {
    console.log('Running public export script ->', APP_DIR);
    execFileSync(process.execPath, [LOCAL_EXPORT], {
      cwd: WORKBENCH_DIR,
      env: Object.assign({}, process.env, { TARGET_DIR: APP_DIR }),
      stdio: 'inherit'
    });
  } else {
    // Standalone repo mode: repo root is the parent of desktop/.
    const root = WORKBENCH_DIR;
    console.log('Copying public app files from repo root ->', APP_DIR);
    fs.mkdirSync(APP_DIR, { recursive: true });
    for (const f of ['index.html', 'styles.css', 'server.js', 'manifest.webmanifest', 'sw.js', 'LICENSE', 'README.md', 'START.md']) {
      const src = path.join(root, f);
      if (fs.existsSync(src)) {
        fs.mkdirSync(path.dirname(path.join(APP_DIR, f)), { recursive: true });
        fs.copyFileSync(src, path.join(APP_DIR, f));
      }
    }
    for (const d of ['js', 'css', 'vendor', 'assets']) copyTree(path.join(root, d), path.join(APP_DIR, d));
    const seed = path.join(root, 'data', 'seed.json');
    if (!fs.existsSync(seed)) { console.error('Missing data/seed.json'); process.exit(1); }
    fs.mkdirSync(path.join(APP_DIR, 'data'), { recursive: true });
    fs.copyFileSync(seed, path.join(APP_DIR, 'data', 'seed.json'));
  }

  // Hard guards: the packaged tree must never contain private/runtime/pro material.
  const forbidden = [
    'data/state.json', 'data/state.json.tmp', 'data/seed.public.json', 'assets/uploads',
    'backup', '.env', 'PROGRESS.md', '.git', 'node_modules', 'scripts', 'docs'
  ];
  for (const rel of forbidden) {
    if (fs.existsSync(path.join(APP_DIR, rel))) {
      console.error('Forbidden entry present in desktop/runtime:', rel);
      process.exit(1);
    }
  }
  if (!fs.existsSync(path.join(APP_DIR, 'data', 'seed.json'))) {
    console.error('desktop/runtime/data/seed.json missing');
    process.exit(1);
  }
  let fileCount = 0;
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(path.join(dir, e.name));
      else fileCount++;
    }
  })(APP_DIR);
  console.log('desktop/runtime ready: files=' + fileCount);
}

main();
