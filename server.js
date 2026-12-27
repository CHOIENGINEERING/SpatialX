// Spatial Knowledge Workbench — local static server + tiny JSON/asset API (no deps).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8000);
const DATA_DIR = path.join(ROOT, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const UPLOADS_DIR = path.join(ROOT, 'assets', 'uploads');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.gif': 'image/gif', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.mov': 'video/quicktime', '.m4v': 'video/mp4', '.ogv': 'video/ogg', '.ogg': 'video/ogg',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8'
};

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req, limit = 80 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('payload too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
function safeInside(root, target) {
  const resolved = path.resolve(target);
  const rel = path.relative(root, resolved);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}
function dataUrlFor(file) {
  const ext = path.extname(file).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = decodeURIComponent(u.pathname);

    if (pathname === '/api/state' && req.method === 'GET') {
      if (fs.existsSync(STATE_FILE)) {
        const text = fs.readFileSync(STATE_FILE, 'utf8');
        return sendJson(res, 200, { exists: true, data: JSON.parse(text) });
      }
      return sendJson(res, 200, { exists: false, data: null });
    }
    if (pathname === '/api/state' && req.method === 'POST') {
      const raw = await readBody(req);
      const data = JSON.parse(raw);
      // Reject stale tabs still running the old single-canvas client (no workspaces) once
      // the server already stores the multi-workspace model — otherwise they clobber all flows.
      if (!Array.isArray(data.workspaces) && fs.existsSync(STATE_FILE)) {
        try {
          const cur = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
          if (Array.isArray(cur.workspaces) && cur.workspaces.length) {
            return sendJson(res, 409, { error: 'stale-client', message: '请刷新页面（Ctrl+F5）加载多画布版本' });
          }
        } catch (e) { /* ignore */ }
      }
      // Optimistic lock: each write bumps data._rev; a tab that loaded an older rev is rejected
      // instead of silently overwriting work done in another tab.
      let curRev = 0;
      if (fs.existsSync(STATE_FILE)) {
        try {
          const cur = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
          curRev = typeof cur._rev === 'number' ? cur._rev : 0;
        } catch (e) { curRev = 0; }
      }
      const inRev = typeof data._rev === 'number' ? data._rev : 0;
      if (curRev > 0 && inRev !== curRev) {
        return sendJson(res, 409, { error: 'stale-state', rev: curRev, message: '另一标签页已写入更新，本页未保存（请刷新 Ctrl+F5）' });
      }
      data._rev = curRev + 1;
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = STATE_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmp, STATE_FILE);
      return sendJson(res, 200, { ok: true, rev: data._rev, bytes: raw.length });
    }
    // P3 Pocket：在资源管理器中显示（相对路径按项目根解析并自动建目录）
    if (pathname === '/api/reveal' && req.method === 'POST') {
      let body = {};
      try { body = JSON.parse((await readBody(req)) || '{}'); } catch (e) { body = {}; }
      const raw = String(body.path || '').trim();
      if (!raw) return sendJson(res, 400, { error: 'missing path' });
      const isAbs = path.isAbsolute(raw) || /^[a-zA-Z]:[\\/]/.test(raw);
      const dir = isAbs ? path.resolve(raw) : path.resolve(ROOT, raw);
      if (!isAbs && !safeInside(ROOT, dir)) return sendJson(res, 400, { error: 'path outside project' });
      try {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        if (!fs.statSync(dir).isDirectory()) return sendJson(res, 400, { error: 'not a directory' });
      } catch (e) {
        return sendJson(res, 500, { error: 'mkdir failed: ' + String(e && e.message || e) });
      }
      try {
        if (process.platform === 'win32') execFile('explorer.exe', [dir], () => {});
        else if (process.platform === 'darwin') execFile('open', [dir], () => {});
        else execFile('xdg-open', [dir], () => {});
      } catch (e) {
        return sendJson(res, 500, { error: 'open failed: ' + String(e && e.message || e) });
      }
      return sendJson(res, 200, { ok: true, dir });
    }
    if (pathname === '/api/asset' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      const { name, dataUrl, url: remoteUrl } = body;
      // 远程 URL → 下载并本地保存到 assets/uploads（离线可复现，不依赖外网）
      if (remoteUrl && !dataUrl) {
        let parsed;
        try { parsed = new URL(String(remoteUrl)); } catch (e) { return sendJson(res, 400, { error: 'bad url' }); }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return sendJson(res, 400, { error: 'only http/https' });
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 25000);
        try {
          const r = await fetch(parsed.href, { signal: ctrl.signal, redirect: 'follow' });
          if (!r.ok) return sendJson(res, 502, { error: 'download failed: HTTP ' + r.status });
          const ct = String(r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
          const buf = Buffer.from(await r.arrayBuffer());
          if (!buf.length) return sendJson(res, 502, { error: 'empty download' });
          if (buf.length > 120 * 1024 * 1024) return sendJson(res, 413, { error: 'file too large (>120MB)' });
          const byType = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov', 'image/svg+xml': '.svg' };
          let ext = byType[ct] || path.extname(parsed.pathname).toLowerCase();
          ext = (ext || '.bin').replace(/[^.a-z0-9]/g, '') || '.bin';
          const rawBase = path.basename(parsed.pathname, path.extname(parsed.pathname)) || (name || 'url_media');
          const base = rawBase.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40) || 'url_media';
          const fname = `${base}_${Date.now().toString(36)}${ext}`;
          fs.mkdirSync(UPLOADS_DIR, { recursive: true });
          fs.writeFileSync(path.join(UPLOADS_DIR, fname), buf);
          return sendJson(res, 200, { ok: true, url: `assets/uploads/${fname}`, contentType: ct, bytes: buf.length });
        } catch (e) {
          return sendJson(res, 502, { error: 'download failed: ' + String(e && e.message || e) });
        } finally { clearTimeout(timer); }
      }
      const m = /^data:([^;]+);base64,(.*)$/.exec(dataUrl || '');
      if (!m || !name) return sendJson(res, 400, { error: 'bad asset payload' });
      const ext = (path.extname(name) || '.bin').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
      const base = path.basename(name, path.extname(name)).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40) || 'asset';
      const fname = `${base}_${Date.now().toString(36)}${ext}`;
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      fs.writeFileSync(path.join(UPLOADS_DIR, fname), Buffer.from(m[2], 'base64'));
      return sendJson(res, 200, { ok: true, url: `assets/uploads/${fname}`, contentType: m[1] });
    }
    if (pathname === '/api/asset' && req.method === 'GET') {
      const rel = u.searchParams.get('path') || '';
      const file = path.join(ROOT, rel);
      if (!rel.startsWith('assets/') || !safeInside(ROOT, file) || !fs.existsSync(file)) {
        return sendJson(res, 404, { error: 'asset not found' });
      }
      return sendJson(res, 200, { dataUrl: dataUrlFor(file) });
    }

    // static files
    let relPath = pathname === '/' ? '/index.html' : pathname;
    let file = path.join(ROOT, relPath);
    if (!safeInside(ROOT, file)) { res.writeHead(403); return res.end('forbidden'); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('404 not found: ' + pathname); }
    const ext = path.extname(file).toLowerCase();
    const stat = fs.statSync(file);
    const baseHeaders = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' || ext === '.json' || ext === '.webmanifest' ? 'no-store' : 'public, max-age=3600',
      'Accept-Ranges': 'bytes'
    };
    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = m && m[1] !== '' ? parseInt(m[1], 10) : 0;
      let end = m && m[2] !== '' ? parseInt(m[2], 10) : stat.size - 1;
      if (isNaN(start) || start < 0) start = 0;
      if (isNaN(end) || end >= stat.size) end = stat.size - 1;
      if (start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        return res.end();
      }
      baseHeaders['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
      baseHeaders['Content-Length'] = end - start + 1;
      res.writeHead(206, baseHeaders);
      fs.createReadStream(file, { start, end }).pipe(res);
      return;
    }
    baseHeaders['Content-Length'] = stat.size;
    res.writeHead(200, baseHeaders);
    fs.createReadStream(file).pipe(res);
  } catch (err) {
    sendJson(res, 500, { error: String(err && err.message || err) });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Spatial Knowledge Workbench running at http://localhost:${PORT}`);
  console.log(`data dir: ${DATA_DIR}`);
});
server.on('error', err => {
  if (err.code === 'EADDRINUSE') console.error(`Port ${PORT} busy. Try: PORT=8091 node server.js`);
  else console.error(err);
  process.exit(1);
});
