/* SKW.Settings — SpatialX 分栏设置模态 + 设置项真实生效与持久化.
 * 只做设置界面 / 语言 / 外观 / 编辑器偏好，不改画布与 Flow 的核心逻辑。
 * Exposes window.SKW.Settings:
 *   init()        -> 绑定 UI、应用面板宽度/文件树/启动视图（main.js 在 Store 加载后调用）
 *   open(sec) / close() / toggle()
 *   get(key) / set(key, val, opts) / reset()
 */
(function () {
  'use strict';
  var SKW = window.SKW = window.SKW || {};
  if (SKW.Settings) return;

  var KEY = 'skw_settings_v1';
  var DEFAULTS = {
    startView: 'home',
    autosave: true,
    themeMode: 'light',
    accent: '',
    canvasBg: 'dots',
    anim: true,
    nodeRadius: 'default',
    density: 'comfortable',
    treeWidth: 256,
    treeVisible: true,
    docWidth: 460,
    toolbarDensity: 'comfortable',
    editorFont: 14,
    editorLine: 1.85,
    codeWrap: false,
    formulaSize: 1,
    formulaCenter: false,
    autoSummary: true
  };

  var state = clone(DEFAULTS);
  var bound = false;
  var ready = false;
  var activeSec = 'general';

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function I() { return SKW.I18n || null; }
  function T(s) { var i = I(); return i ? i.t(s) : s; }
  function $(id) { return document.getElementById(id); }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      Object.keys(DEFAULTS).forEach(function (k) {
        if (o[k] !== undefined && o[k] !== null) state[k] = o[k];
      });
    } catch (e) { /* ignore corrupted prefs */ }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore quota */ }
  }

  function hexToRgb(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }

  function applyAccent() {
    var root = document.documentElement;
    var props = ['--accent', '--accent-soft', '--pol-sel-line', '--pol-sel-ring', '--pol-sel-halo', '--pol-sel-glow', '--pol-sel-tint', '--pol-sel-bg', '--pol-accent-ink'];
    if (!state.accent) {
      props.forEach(function (p) { root.style.removeProperty(p); });
      return;
    }
    var rgb = hexToRgb(state.accent);
    if (!rgb) return;
    var a = rgb.r + ',' + rgb.g + ',' + rgb.b;
    root.style.setProperty('--accent', state.accent);
    root.style.setProperty('--accent-soft', 'rgba(' + a + ', .14)');
    root.style.setProperty('--pol-sel-line', 'rgba(' + a + ', .55)');
    root.style.setProperty('--pol-sel-ring', 'rgba(' + a + ', .22)');
    root.style.setProperty('--pol-sel-halo', 'rgba(' + a + ', .10)');
    root.style.setProperty('--pol-sel-glow', 'rgba(' + a + ', .40)');
    root.style.setProperty('--pol-sel-tint', 'rgba(' + a + ', .035)');
    root.style.setProperty('--pol-sel-bg', 'rgba(' + a + ', .07)');
    root.style.setProperty('--pol-accent-ink', state.accent);
  }

  function applyVisual() {
    var root = document.documentElement;
    try {
      if (SKW.Theme && SKW.Theme.setMode) SKW.Theme.setMode(state.themeMode);
    } catch (e) { /* ignore */ }
    applyAccent();
    root.setAttribute('data-canvas-bg', state.canvasBg || 'dots');
    root.setAttribute('data-anim', state.anim === false ? 'off' : 'on');
    root.setAttribute('data-node-radius', state.nodeRadius || 'default');
    root.setAttribute('data-density', state.density || 'comfortable');
    root.setAttribute('data-toolbar-density', state.toolbarDensity || 'comfortable');
    root.setAttribute('data-code-wrap', state.codeWrap ? 'on' : 'off');
    root.setAttribute('data-formula-center', state.formulaCenter ? 'on' : 'off');
    root.setAttribute('data-auto-summary', state.autoSummary === false ? 'off' : 'on');
    root.style.setProperty('--doc-font', (Number(state.editorFont) || 14) + 'px');
    root.style.setProperty('--doc-lh', String(Number(state.editorLine) || 1.85));
    root.style.setProperty('--formula-scale', String(Number(state.formulaSize) || 1));
    try { localStorage.setItem('skw_start_view', state.startView === 'create' ? 'create' : 'home'); } catch (e) { /* ignore */ }
  }

  function applyTreeWidth() {
    var w = Math.round(Number(state.treeWidth) || 256);
    try { localStorage.setItem('skw_tree_width', String(w)); } catch (e) { /* ignore */ }
    if (SKW.Tree && SKW.Tree._applyWidth) {
      try { SKW.Tree._applyWidth(w); } catch (e) { /* ignore */ }
    }
  }

  function applyDocWidth() {
    var w = Math.round(Number(state.docWidth) || 460);
    try { localStorage.setItem('skw_panel_width', String(w)); } catch (e) { /* ignore */ }
    var doc = SKW.Doc;
    if (doc && doc.els && doc.els.panel) {
      try {
        var max = doc.maxWidth ? doc.maxWidth() : 960;
        doc.els.panel.style.width = Math.min(w, max) + 'px';
        if (doc._positionEdgeToggle) doc._positionEdgeToggle(!doc.els.panel.classList.contains('closed'));
        if (SKW.Canvas && SKW.Canvas.renderLinks) SKW.Canvas.renderLinks();
      } catch (e) { /* ignore */ }
    }
  }

  function applyTreeVisible() {
    if (SKW.Tree && SKW.Tree.togglePanel) {
      try { SKW.Tree.togglePanel(!!state.treeVisible); } catch (e) { /* ignore */ }
    }
  }

  function set(key, val, opts) {
    if (!(key in DEFAULTS) && key !== 'lang') return;
    if (key === 'lang') {
      if (I()) I().set(val === 'en' ? 'en' : 'zh');
      syncUI();
      return;
    }
    state[key] = val;
    save();
    applyVisual();
    if (key === 'treeWidth') applyTreeWidth();
    if (key === 'docWidth') applyDocWidth();
    if (key === 'treeVisible' && !(opts && opts.silent)) applyTreeVisible();
    syncUI();
  }

  /* ---------------- modal ---------------- */
  function open(sec) {
    var modal = $('settings-modal');
    if (!modal) return;
    modal.hidden = false;
    if (sec) activateSec(sec);
    else activateSec(activeSec || 'general');
    syncUI();
    var search = $('settings-search');
    if (search) setTimeout(function () { try { search.focus(); } catch (e) { /* ignore */ } }, 30);
  }

  function close() {
    var modal = $('settings-modal');
    if (modal) modal.hidden = true;
    var b = $('btn-settings');
    if (b) b.setAttribute('aria-expanded', 'false');
  }

  function isOpen() {
    var modal = $('settings-modal');
    return !!(modal && !modal.hidden);
  }

  function toggle() { if (isOpen()) close(); else open(); }

  function activateSec(sec) {
    activeSec = sec || 'general';
    document.querySelectorAll('#settings-nav .settings-nav-item').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-sec') === activeSec);
    });
    document.querySelectorAll('#settings-content .settings-sec').forEach(function (s) {
      s.classList.toggle('active', s.getAttribute('data-sec') === activeSec);
    });
    var title = $('settings-sec-title');
    var item = document.querySelector('#settings-nav .settings-nav-item[data-sec="' + activeSec + '"]');
    if (title && item) title.textContent = item.textContent.trim();
  }

  function filterSearch(q) {
    q = String(q || '').trim().toLowerCase();
    var sections = document.querySelectorAll('#settings-content .settings-sec');
    var firstHit = null;
    sections.forEach(function (sec) {
      var any = false;
      sec.querySelectorAll('.set-row').forEach(function (row) {
        var hay = ((row.getAttribute('data-search') || '') + ' ' + row.textContent + ' ' + (row.getAttribute('title') || '')).toLowerCase();
        var hit = !q || hay.indexOf(q) >= 0;
        row.classList.toggle('is-hidden', !hit);
        if (hit) any = true;
      });
      var isSec = !sec.querySelectorAll('.set-row').length;
      if (isSec) {
        var hay2 = (sec.textContent + '').toLowerCase();
        any = !q || hay2.indexOf(q) >= 0;
      }
      if (q && any && !firstHit) firstHit = sec.getAttribute('data-sec');
      var navBtn = document.querySelector('#settings-nav .settings-nav-item[data-sec="' + sec.getAttribute('data-sec') + '"]');
      if (navBtn) navBtn.style.opacity = q && !any ? '.4' : '';
    });
    if (q && firstHit && firstHit !== activeSec) activateSec(firstHit);
  }

  function syncUI() {
    var lang = I() ? I().lang() : 'zh';
    document.querySelectorAll('#set-lang-seg [data-lang]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-lang') === lang);
    });
    document.querySelectorAll('#set-theme-mode-seg [data-theme-mode]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-theme-mode') === state.themeMode);
    });
    document.querySelectorAll('#set-canvas-bg-seg [data-canvas-bg]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-canvas-bg') === state.canvasBg);
    });
    document.querySelectorAll('#set-node-radius-seg [data-node-radius]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-node-radius') === state.nodeRadius);
    });
    document.querySelectorAll('#set-accent-swatches [data-accent]').forEach(function (b) {
      var on = String(state.accent || '').toLowerCase() === b.getAttribute('data-accent').toLowerCase();
      b.classList.toggle('active', on);
    });
    var setVal = function (id, v) { var el = $(id); if (el && el.value !== String(v)) el.value = v; };
    var setTxt = function (id, v) { var el = $(id); if (el) el.textContent = v; };
    var setChk = function (id, v) { var el = $(id); if (el) el.checked = !!v; };
    setVal('set-start-view', state.startView);
    setChk('set-autosave', state.autosave);
    setVal('set-density', state.density);
    setVal('set-toolbar-density', state.toolbarDensity);
    setVal('set-tree-width', state.treeWidth);
    setTxt('set-tree-width-val', Math.round(Number(state.treeWidth)) + ' px');
    setChk('set-tree-visible', state.treeVisible);
    setVal('set-doc-width', state.docWidth);
    setTxt('set-doc-width-val', Math.round(Number(state.docWidth)) + ' px');
    setVal('set-editor-font', state.editorFont);
    setTxt('set-editor-font-val', Math.round(Number(state.editorFont)) + ' px');
    setVal('set-editor-line', state.editorLine);
    setTxt('set-editor-line-val', Number(state.editorLine).toFixed(2));
    setChk('set-code-wrap', state.codeWrap);
    setVal('set-formula-size', state.formulaSize);
    setTxt('set-formula-size-val', Number(state.formulaSize).toFixed(2) + '×');
    setChk('set-formula-center', state.formulaCenter);
    setChk('set-auto-summary', state.autoSummary);
    setChk('set-anim', state.anim);
    var colorInput = $('set-accent-color');
    if (colorInput && state.accent) colorInput.value = state.accent;
  }

  /* ---------------- file helpers ---------------- */
  function downloadBlob(name, blob) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
  }

  function stamp() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }

  function blockToMd(b) {
    if (!b || typeof b !== 'object') return '';
    switch (b.type) {
      case 'heading': return '#'.repeat(Math.min(4, Math.max(1, Number(b.level) || 2))) + ' ' + (b.text || b.html || '') + '\n\n';
      case 'paragraph': return String(b.text || '').trim() + '\n\n';
      case 'quote': return String(b.text || '').split('\n').map(function (l) { return '> ' + l; }).join('\n') + '\n\n';
      case 'code': return '```' + (b.language && b.language !== 'auto' ? b.language : '') + '\n' + (b.code || '') + '\n```\n\n';
      case 'formula': return '$$\n' + (b.latex || '') + '\n$$\n\n';
      case 'summary': return '> ' + String(b.text || '').trim() + '\n\n';
      case 'table': {
        var t = b;
        var rows = (t.rows || []).map(function (r) { return '| ' + r.join(' | ') + ' |'; });
        var head = t.headers ? ['| ' + t.headers.join(' | ') + ' |', '| ' + t.headers.map(function () { return '---'; }).join(' | ') + ' |'] : [];
        return head.concat(rows).join('\n') + '\n\n';
      }
      case 'media': return (b.caption ? '[[' + b.caption + ']] ' : '') + (b.source || b.src || '') + '\n\n';
      default: return '';
    }
  }

  function buildMarkdown() {
    var st = (SKW.Store && SKW.Store.state) || {};
    var out = ['# SpatialX Export — ' + new Date().toLocaleString(), ''];
    var nodes = st.nodes || [];
    nodes.forEach(function (n) {
      out.push('# ' + (n.title || T('未命名')));
      out.push('');
      (n.doc_blocks || []).forEach(function (b) { out.push(blockToMd(b)); });
      out.push('---');
      out.push('');
    });
    if (nodes.length === 0) out.push('(empty workspace)', '');
    return out.join('\n');
  }

  /* minimal store-only ZIP writer (no external libs, offline) */
  var CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) {
      CRC_TABLE = new Uint32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        CRC_TABLE[n] = c >>> 0;
      }
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  var enc = new TextEncoder();
  function makeZip(entries) {
    var parts = [];
    var central = [];
    var offset = 0;
    entries.forEach(function (e) {
      var name = enc.encode(e.name);
      var data = enc.encode(e.data);
      var crc = crc32(data);
      var local = new Uint8Array(30 + name.length);
      var dv = new DataView(local.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true);
      dv.setUint16(10, 0, true);
      dv.setUint16(12, 0, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, name.length, true);
      dv.setUint16(28, 0, true);
      local.set(name, 30);
      parts.push(local, data);
      var cd = new Uint8Array(46 + name.length);
      var cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint32(42, offset, true);
      cd.set(name, 46);
      central.push(cd);
      offset += local.length + data.length;
    });
    var centralSize = central.reduce(function (s, c) { return s + c.length; }, 0);
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [eocd]), { type: 'application/zip' });
  }

  function toast(msg) {
    try { if (SKW.app && SKW.app.toast) SKW.app.toast(msg); } catch (e) { /* ignore */ }
  }

  async function exportZip() {
    var pkg = await SKW.Store.buildExportPackage();
    var entries = [
      { name: 'spatialx/state.json', data: JSON.stringify(pkg, null, 2) },
      { name: 'spatialx/settings.json', data: JSON.stringify(state, null, 2) },
      { name: 'spatialx/README.md', data: buildMarkdown() }
    ];
    var nodes = (SKW.Store.state && SKW.Store.state.nodes) || [];
    nodes.slice(0, 200).forEach(function (n, i) {
      var md = '# ' + (n.title || T('未命名')) + '\n\n' + (n.doc_blocks || []).map(blockToMd).join('');
      var safe = String(n.title || ('node-' + (i + 1))).replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
      entries.push({ name: 'spatialx/docs/' + (i + 1) + '_' + safe + '.md', data: md });
    });
    downloadBlob('spatialx-' + stamp() + '.zip', makeZip(entries));
    toast(T('导出 ZIP 完成'));
  }

  async function exportBackup() {
    var pkg = await SKW.Store.buildExportPackage();
    var backup = {
      app: 'SpatialX', kind: 'backup', version: '1.0', ts: new Date().toISOString(),
      settings: clone(state), language: I() ? I().lang() : 'zh', package: pkg
    };
    if (SKW.U && SKW.U.download) SKW.U.download('spatialx-backup-' + stamp() + '.json', JSON.stringify(backup, null, 2), 'application/json');
    toast(T('备份已下载'));
  }

  async function restoreBackup(file) {
    try {
      var text = await (SKW.U.readFileText ? SKW.U.readFileText(file) : file.text());
      var data = JSON.parse(text);
      if (data && data.settings && typeof data.settings === 'object') {
        Object.keys(DEFAULTS).forEach(function (k) {
          if (data.settings[k] !== undefined && data.settings[k] !== null) state[k] = data.settings[k];
        });
        save();
        if (data.language && I()) I().set(data.language === 'en' ? 'en' : 'zh');
        applyVisual();
        applyTreeWidth();
        applyDocWidth();
        applyTreeVisible();
        syncUI();
      }
      if (data && data.package) {
        if (data.package.state) {
          var f = new File([JSON.stringify(data.package)], 'restore.json', { type: 'application/json' });
          await SKW.app.handleImportFile(f);
        }
      }
      toast(T('已从备份恢复设置'));
    } catch (err) {
      toast(T('备份恢复失败：') + (err && err.message ? err.message : err));
    }
  }

  /* ---------------- bind ---------------- */
  function bindUI() {
    if (bound) return;
    bound = true;
    var btn = $('btn-settings');
    if (btn) {
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.setAttribute('aria-expanded', 'false');
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        toggle();
        btn.setAttribute('aria-expanded', String(isOpen()));
      });
    }
    var closeBtn = $('settings-close');
    if (closeBtn) closeBtn.addEventListener('click', close);
    var modal = $('settings-modal');
    if (modal) {
      modal.addEventListener('pointerdown', function (e) { if (e.target === modal) close(); });
      modal.addEventListener('click', function (e) { e.stopPropagation(); });
    }
    document.addEventListener('keydown', function (e) {
      if (!isOpen()) return;
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault(); e.stopPropagation();
        close();
      }
    }, true);

    var nav = $('settings-nav');
    if (nav) nav.addEventListener('click', function (e) {
      var b = e.target.closest('.settings-nav-item');
      if (!b) return;
      activateSec(b.getAttribute('data-sec'));
    });

    var search = $('settings-search');
    if (search) search.addEventListener('input', function () { filterSearch(search.value); });

    var langSeg = $('set-lang-seg');
    if (langSeg) langSeg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-lang]');
      if (!b) return;
      set('lang', b.getAttribute('data-lang'));
    });

    var themeSeg = $('set-theme-mode-seg');
    if (themeSeg) themeSeg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-theme-mode]');
      if (!b) return;
      set('themeMode', b.getAttribute('data-theme-mode'));
    });

    var bgSeg = $('set-canvas-bg-seg');
    if (bgSeg) bgSeg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-canvas-bg]');
      if (!b) return;
      set('canvasBg', b.getAttribute('data-canvas-bg'));
    });

    var radSeg = $('set-node-radius-seg');
    if (radSeg) radSeg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-node-radius]');
      if (!b) return;
      set('nodeRadius', b.getAttribute('data-node-radius'));
    });

    var sw = $('set-accent-swatches');
    if (sw) sw.addEventListener('click', function (e) {
      var b = e.target.closest('[data-accent]');
      if (!b) return;
      set('accent', b.getAttribute('data-accent'));
    });
    var colorInput = $('set-accent-color');
    if (colorInput) colorInput.addEventListener('input', function () { set('accent', colorInput.value); });

    var startView = $('set-start-view');
    if (startView) startView.addEventListener('change', function () { set('startView', startView.value); });
    var autosave = $('set-autosave');
    if (autosave) autosave.addEventListener('change', function () { set('autosave', autosave.checked); });
    var density = $('set-density');
    if (density) density.addEventListener('change', function () { set('density', density.value); });
    var tbDensity = $('set-toolbar-density');
    if (tbDensity) tbDensity.addEventListener('change', function () { set('toolbarDensity', tbDensity.value); });
    var anim = $('set-anim');
    if (anim) anim.addEventListener('change', function () { set('anim', anim.checked); });
    var treeW = $('set-tree-width');
    if (treeW) treeW.addEventListener('input', function () { set('treeWidth', Number(treeW.value)); });
    var treeVis = $('set-tree-visible');
    if (treeVis) treeVis.addEventListener('change', function () { set('treeVisible', treeVis.checked); });
    var docW = $('set-doc-width');
    if (docW) docW.addEventListener('input', function () { set('docWidth', Number(docW.value)); });
    var font = $('set-editor-font');
    if (font) font.addEventListener('input', function () { set('editorFont', Number(font.value)); });
    var line = $('set-editor-line');
    if (line) line.addEventListener('input', function () { set('editorLine', Number(line.value)); });
    var wrap = $('set-code-wrap');
    if (wrap) wrap.addEventListener('change', function () { set('codeWrap', wrap.checked); });
    var fsize = $('set-formula-size');
    if (fsize) fsize.addEventListener('input', function () { set('formulaSize', Number(fsize.value)); });
    var fcenter = $('set-formula-center');
    if (fcenter) fcenter.addEventListener('change', function () { set('formulaCenter', fcenter.checked); });
    var autoSum = $('set-auto-summary');
    if (autoSum) autoSum.addEventListener('change', function () {
      set('autoSummary', autoSum.checked);
      try { if (SKW.Doc && SKW.Doc.render) SKW.Doc.render(); } catch (e) { /* ignore */ }
    });

    var resetBtn = $('set-reset-demo');
    if (resetBtn) resetBtn.addEventListener('click', function () {
      if (SKW.app && SKW.app.resetDemo) SKW.app.resetDemo();
    });

    var exJson = $('set-export-json');
    if (exJson) exJson.addEventListener('click', function () {
      if (SKW.app && SKW.app.exportPackage) SKW.app.exportPackage().catch(function (err) { toast(T('导出失败：') + err.message); });
    });
    var exMd = $('set-export-md');
    if (exMd) exMd.addEventListener('click', function () {
      if (SKW.U && SKW.U.download) SKW.U.download('spatialx-' + stamp() + '.md', buildMarkdown(), 'text/markdown');
      toast(T('导出 Markdown 完成'));
    });
    var exZip = $('set-export-zip');
    if (exZip) exZip.addEventListener('click', function () {
      exportZip().catch(function (err) { toast(T('导出失败：') + (err && err.message ? err.message : err)); });
    });
    var impBtn = $('set-import-btn');
    var impFile = $('set-import-file');
    if (impBtn && impFile) {
      impBtn.addEventListener('click', function () { impFile.value = ''; impFile.click(); });
      impFile.addEventListener('change', function () {
        var f = impFile.files && impFile.files[0];
        if (f) SKW.app.handleImportFile(f).catch(function (err) { toast(T('导入失败：') + err.message); });
      });
    }
    var pkBtn = $('set-open-pockets');
    if (pkBtn) pkBtn.addEventListener('click', function () {
      close();
      try {
        if (SKW.Pockets) {
          if (SKW.Pockets.showCreate) SKW.Pockets.showCreate(true);
          if (SKW.Pockets.togglePop) SKW.Pockets.togglePop();
        }
      } catch (e) { /* ignore */ }
    });
    var bkBtn = $('set-backup-btn');
    if (bkBtn) bkBtn.addEventListener('click', function () { exportBackup().catch(function (err) { toast(T('导出失败：') + err.message); }); });
    var rsBtn = $('set-restore-btn');
    var rsFile = $('set-restore-file');
    if (rsBtn && rsFile) {
      rsBtn.addEventListener('click', function () { rsFile.value = ''; rsFile.click(); });
      rsFile.addEventListener('change', function () {
        var f = rsFile.files && rsFile.files[0];
        if (f) restoreBackup(f); else toast(T('未选择备份文件'));
      });
    }

    window.addEventListener('skw-lang-change', function () {
      syncUI();
      var title = $('settings-sec-title');
      var item = document.querySelector('#settings-nav .settings-nav-item[data-sec="' + activeSec + '"]');
      if (title && item) title.textContent = item.textContent.trim();
      /* re-render JS-generated UI so dynamic labels follow the language */
      try { if (SKW.Tree && SKW.Tree.render) SKW.Tree.render(); } catch (e) { /* ignore */ }
      try { if (SKW.Doc && SKW.Doc.render) SKW.Doc.render(); } catch (e) { /* ignore */ }
      try { if (SKW.Canvas && SKW.Canvas.renderAll) SKW.Canvas.renderAll(); } catch (e) { /* ignore */ }
      try { if (SKW.FlowMap && SKW.FlowMap.renderDock) SKW.FlowMap.renderDock(); } catch (e) { /* ignore */ }
      try { if (SKW.Pockets && SKW.Pockets.render) SKW.Pockets.render(); } catch (e) { /* ignore */ }
    });
    window.addEventListener('skw-theme-change', function () {
      applyAccent();
      syncUI();
    });
  }

  function init() {
    ready = true;
    applyTreeWidth();
    applyDocWidth();
    if (!state.treeVisible && SKW.Tree && SKW.Tree.togglePanel) {
      try { SKW.Tree.togglePanel(false); } catch (e) { /* ignore */ }
    }
    syncUI();
  }

  function reset() {
    state = clone(DEFAULTS);
    save();
    applyVisual();
    applyTreeWidth();
    applyDocWidth();
    if (I()) I().set('zh');
    syncUI();
  }

  load();
  bindUI();
  applyVisual();
  syncUI();
  /* main.js calls init() once Store + Doc + Tree are ready */
  if (document.readyState !== 'loading') {
    setTimeout(function () { if (!ready && window.__SKW_READY) init(); }, 600);
  }

  SKW.Settings = {
    init: init,
    open: open,
    close: close,
    toggle: toggle,
    isOpen: isOpen,
    get: function (k) { return state[k]; },
    set: set,
    reset: reset,
    all: function () { return clone(state); },
    applyVisual: applyVisual,
    exportZip: exportZip,
    buildMarkdown: buildMarkdown
  };
})();
