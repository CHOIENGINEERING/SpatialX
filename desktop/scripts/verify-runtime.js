// Hard verification of desktop/runtime before packaging.
// Fails the build if the runtime tree contains private data / logs / Pro code
// or references to private project material (beam / stress / FEA direction).
const fs = require('fs');
const path = require('path');

const APP_DIR = path.join(__dirname, '..', 'runtime');

const FORBIDDEN = [
  'data/state.json', 'data/state.json.tmp', 'data/state.public.json', 'data/seed.public.json',
  'assets/uploads', 'backup', 'logs', 'log', '.env', '.env.local', 'PROGRESS.md',
  '.git', 'node_modules', 'scripts', 'docs', 'promo', 'pro', 'paid',
];

const SENSITIVE = /beam|stress|\bFEA\b|howland|kirsch|悬臂|挠度|应力|梁|有限元|材料力学|欧拉-伯努利/i;
const SKIP_SCAN_DIRS = new Set(['vendor']);

function walk(dir, cb) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, cb);
    else cb(full);
  }
}

const problems = [];
for (const rel of FORBIDDEN) {
  if (fs.existsSync(path.join(APP_DIR, rel))) problems.push('forbidden-entry:' + rel);
}
for (const need of ['index.html', 'styles.css', 'server.js', 'sw.js', 'manifest.webmanifest', 'data/seed.json']) {
  if (!fs.existsSync(path.join(APP_DIR, need))) problems.push('missing:' + need);
}

let files = 0;
let scanned = 0;
walk(APP_DIR, (full) => {
  files++;
  const rel = path.relative(APP_DIR, full).replace(/\\/g, '/');
  if (/(^|\/)(pro|paid)[-_/.]/i.test(rel)) problems.push('pro-code:' + rel);
  if (/\.(log|tmp|bak)$/i.test(rel)) problems.push('leftover:' + rel);
  const top = rel.split('/')[0];
  if (SKIP_SCAN_DIRS.has(top)) return;
  if (/\.(png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|zip|mp4|svg)$/i.test(rel)) return;
  let text;
  try { text = fs.readFileSync(full, 'utf8'); } catch (e) { return; }
  if (text.indexOf('\u0000') !== -1) return;
  scanned++;
  const m = text.match(SENSITIVE);
  if (m) problems.push('sensitive:' + rel + ':' + m[0]);
});

console.log('verify-runtime: files=' + files + ' scanned=' + scanned + ' problems=' + problems.length);
if (problems.length) {
  for (const p of problems.slice(0, 40)) console.error('FAIL ' + p);
  process.exit(1);
}
console.log('verify-runtime: OK (clean public export)');
