// SpatialX desktop shell.
// On launch: sync the bundled clean SpatialX app into Electron userData,
// start the local server on 127.0.0.1:<random port> with the bundled Electron
// Node runtime, load it in a BrowserWindow, and kill the server when the
// window closes. User data (data/state.json, assets/uploads) lives only in
// userData: Windows %APPDATA%\SpatialX, macOS ~/Library/Application Support/SpatialX.
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');
const http = require('http');
const { spawn } = require('child_process');

// Deterministic userData folder name on every platform.
const APP_DATA = app.getPath('appData');
const USER_DIR = path.join(APP_DATA, 'SpatialX');
app.setPath('userData', USER_DIR);

const SRC_DIR = path.join(__dirname, 'runtime');
const LOG_FILE = process.env.SX_DEBUG_LOG || path.join(USER_DIR, 'spatialx-startup.log');
let mainWindow = null;
let serverProc = null;

function log(...args) {
  const line = new Date().toISOString() + ' ' + args.map(a => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
  if (!LOG_FILE) return;
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch (e) { /* ignore */ }
}

function copyFile(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function copyTree(src, dst, skipUploads) {
  if (!fs.existsSync(src)) return;
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const name of fs.readdirSync(src)) {
      if (skipUploads && name === 'uploads') continue;
      copyTree(path.join(src, name), path.join(dst, name), skipUploads);
    }
  } else if (st.isFile()) {
    copyFile(src, dst);
  }
}

// Copy/refresh app code + clean seed into userData. Never copies or deletes
// data/state.json or assets/uploads so user edits survive app updates.
function syncRuntime() {
  fs.mkdirSync(path.join(USER_DIR, 'data'), { recursive: true });
  for (const f of ['index.html', 'styles.css', 'server.js', 'manifest.webmanifest', 'sw.js', 'LICENSE']) {
    const src = path.join(SRC_DIR, f);
    if (fs.existsSync(src)) copyFile(src, path.join(USER_DIR, f));
  }
  for (const d of ['js', 'css', 'vendor']) copyTree(path.join(SRC_DIR, d), path.join(USER_DIR, d), false);
  copyTree(path.join(SRC_DIR, 'assets'), path.join(USER_DIR, 'assets'), true);
  const seedSrc = path.join(SRC_DIR, 'data', 'seed.json');
  if (!fs.existsSync(seedSrc)) throw new Error('Bundled clean seed missing: ' + seedSrc);
  copyFile(seedSrc, path.join(USER_DIR, 'data', 'seed.json'));
  // Defensive: a packaged build must never carry runtime state or uploads.
  const badState = path.join(SRC_DIR, 'data', 'state.json');
  if (fs.existsSync(badState)) {
    log('WARN bundled state.json ignored');
  }
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function startServer(port) {
  const serverJs = path.join(USER_DIR, 'server.js');
  const child = spawn(process.execPath, [serverJs], {
    cwd: USER_DIR,
    env: Object.assign({}, process.env, {
      ELECTRON_RUN_AS_NODE: '1',
      PORT: String(port),
      NO_BROWSER: '1'
    }),
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });
  child.stdout.on('data', d => log('SERVER:', String(d).trim()));
  child.stderr.on('data', d => log('SERVER-ERR:', String(d).trim()));
  child.on('exit', (code, sig) => log('SERVER-EXIT', code, sig));
  return child;
}

function stopServer() {
  const proc = serverProc;
  serverProc = null;
  if (!proc || proc.killed) return;
  try { proc.kill(); } catch (e) { /* ignore */ }
  if (process.platform === 'win32') {
    // Make sure the child does not linger after the window is closed.
    try {
      const { execFile } = require('child_process');
      execFile('taskkill', ['/pid', String(proc.pid), '/T', '/F'], () => {});
    } catch (e) { /* ignore */ }
  }
}

function waitForServer(port, timeoutMs) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get({ host: '127.0.0.1', port, path: '/', timeout: 1500 }, res => {
        res.resume();
        if (res.statusCode === 200) resolve();
        else retry(new Error('HTTP ' + res.statusCode));
      });
      req.on('error', retry);
      req.on('timeout', () => { req.destroy(); retry(new Error('timeout')); });
    };
    const retry = err => {
      if (Date.now() - started > timeoutMs) return reject(err || new Error('server timeout'));
      setTimeout(attempt, 200);
    };
    attempt();
  });
}

function createWindow(port) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'SpatialX',
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });
  Menu.setApplicationMenu(null);

  mainWindow.once('ready-to-show', () => {
    if (mainWindow) mainWindow.show();
  });
  mainWindow.webContents.on('did-finish-load', () => log('LOADED', mainWindow ? mainWindow.webContents.getURL() : ''));
  mainWindow.webContents.on('did-fail-load', (e, code, desc, url) => log('FAIL-LOAD', code, desc, url));
  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    // Electron >= 35 passes a details object; older versions pass positional args.
    const lvl = (event && typeof event === 'object' && typeof event.level === 'string') ? event.level : level;
    const msg = (event && typeof event === 'object' && typeof event.message === 'string') ? event.message : message;
    const src = (event && typeof event === 'object' && typeof event.sourceId === 'string') ? event.sourceId : sourceId;
    const ln = (event && typeof event === 'object' && typeof event.lineNumber === 'number') ? event.lineNumber : line;
    if (lvl === 'error' || lvl === 3 || lvl === 2) log('RENDERER-' + lvl + ':', msg, src ? (src + ':' + ln) : '');
  });
  mainWindow.webContents.on('render-process-gone', (e, details) => log('RENDER-GONE', JSON.stringify(details)));
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !url.startsWith('http://127.0.0.1:' + port)) {
      shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
    app.quit();
  });

  mainWindow.loadURL('http://127.0.0.1:' + port + '/');
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      log('START userData=' + USER_DIR + ' version=' + app.getVersion());
      syncRuntime();
      const port = await getFreePort();
      log('PORT ' + port);
      serverProc = startServer(port);
      await waitForServer(port, 20000);
      log('SERVER-READY ' + port);
      createWindow(port);
    } catch (err) {
      log('FATAL', String(err && err.message || err));
      try { dialog.showErrorBox('SpatialX', 'SpatialX failed to start:\n' + String(err && err.message || err)); } catch (e) {}
      stopServer();
      app.quit();
    }
  });

  app.on('before-quit', () => { stopServer(); });
  app.on('window-all-closed', () => { stopServer(); app.quit(); });
  process.on('exit', () => { stopServer(); });
  process.on('SIGINT', () => { stopServer(); app.quit(); });
  process.on('SIGTERM', () => { stopServer(); app.quit(); });
}
