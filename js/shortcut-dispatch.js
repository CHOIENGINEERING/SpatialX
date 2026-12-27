/* SKW.ShortcutDispatch — 全局自定义快捷键分发（读取 skw_custom_shortcuts_v1）
 * 只做分发：不改任何界面样式；兼容原有默认快捷键（main.js / history.js 先处理并 preventDefault 的按键不会重复触发）。
 * 存储格式容错：{actionId: combo} | {combo: actionId} | {shortcuts|bindings|items|map: ...} | [{id|action, combo|shortcut|keys, enabled}]。
 * 录制暂停：窗口1 可设 window.__SKW_SHORTCUT_RECORDING = true、SKW.CustomShortcuts.recording = true、
 *   html[data-shortcut-recording="1"] / body.sc-recording / 任意 [data-shortcut-recording="1"] 元素，
 *   或调用 SKW.CustomShortcuts.pause() / resume()，也可广播 window 事件 'skw-custom-shortcuts-change' 刷新缓存。
 */
(function () {
  const SKW = window.SKW = window.SKW || {};
  const KEY = 'skw_custom_shortcuts_v1';

  const KEY_ALIAS = {
    ' ': 'space', spacebar: 'space', space: 'space',
    esc: 'escape', escape: 'escape',
    del: 'delete', delete: 'delete',
    backspace: 'backspace', bksp: 'backspace',
    enter: 'enter', return: 'enter',
    tab: 'tab',
    up: 'arrowup', arrowup: 'arrowup',
    down: 'arrowdown', arrowdown: 'arrowdown',
    left: 'arrowleft', arrowleft: 'arrowleft',
    right: 'arrowright', arrowright: 'arrowright',
    home: 'home', end: 'end', pageup: 'pageup', pagedown: 'pagedown',
    insert: 'insert', ins: 'insert',
    plus: '+', minus: '-', comma: ',', period: '.', slash: '/', backslash: '\\',
    backquote: '`', bracketleft: '[', bracketright: ']', semicolon: ';', quote: "'"
  };
  const MOD_ALIAS = { control: 'primary', ctrl: 'primary', meta: 'primary', cmd: 'primary', command: 'primary', win: 'primary', super: 'primary', '⌘': 'primary', '⌃': 'primary', alt: 'alt', option: 'alt', opt: 'alt', '⌥': 'alt', shift: 'shift', '⇧': 'shift' };
  const MOD_ONLY = { control: 1, alt: 1, shift: 1, meta: 1, os: 1, capslock: 1, dead: 1 };

  function normKey(raw) {
    let k = String(raw == null ? '' : raw).trim();
    if (!k) return '';
    let low = k.toLowerCase();
    if (MOD_ONLY[low]) return '';
    if (/^key[a-z]$/.test(low)) low = low.slice(3);
    else if (/^digit[0-9]$/.test(low)) low = low.slice(5);
    else if (/^numpad(?:enter)$/.test(low)) low = 'enter';
    if (KEY_ALIAS[low]) return KEY_ALIAS[low];
    return low;
  }
  function normMods(list) {
    const m = { primary: false, alt: false, shift: false };
    list.forEach(t => {
      const low = String(t || '').trim().toLowerCase();
      const a = MOD_ALIAS[low];
      if (a) m[a] = true;
    });
    return m;
  }
  function comboFromString(str) {
    if (typeof str !== 'string') return null;
    let s = str.trim();
    if (!s) return null;
    let key = '';
    if (s.endsWith('++')) { key = '+'; s = s.slice(0, -2); }
    const parts = s.split('+').map(x => x.trim()).filter(Boolean);
    if (!key) key = parts.pop() || '';
    const k = normKey(key);
    if (!k) return null;
    const mods = normMods(parts);
    return mods.primary + '|' + mods.alt + '|' + mods.shift + '|' + k;
  }
  function comboFromEvent(e) {
    if (e.isComposing || e.keyCode === 229) return null;
    const raw = e.key == null ? '' : e.key;
    if (!raw) return null;
    if (MOD_ONLY[String(raw).toLowerCase()]) return null;
    const k = normKey(raw);
    if (!k) return null;
    const primary = !!(e.ctrlKey || e.metaKey);
    return primary + '|' + !!e.altKey + '|' + !!e.shiftKey + '|' + k;
  }

  /* ---------------- 动作表（规范化 id → 动作名） ---------------- */
  function nid(s) { return String(s == null ? '' : s).trim().toLowerCase().replace(/[\s_\-./]+/g, ''); }
  const ALIASES = {};
  function alias(names, canon) { names.forEach(n => { ALIASES[nid(n)] = canon; ALIASES[n] = canon; }); }
  alias(['undo', '撤销', '撤销上一步编辑', '撤销上一步'], 'undo');
  alias(['redo', '重做'], 'redo');
  alias(['delete', 'del', 'remove', '删除', 'deletenode', 'deleteSelected', 'delete-selected-node', 'deleteselectednode'], 'delete');
  alias(['flow', 'addflow', 'add-flow', 'toggleflow', 'flowdock', 'flowpanel', '添加流程', '流程'], 'flow');
  alias(['add', 'addblock', 'add-block', 'toggleadd', 'newblock', '添加块', '块'], 'add');
  alias(['input', 'inputtext', '输入文'], 'input');
  alias(['formula', 'formulazone', 'formula-zone', 'formulasym', '公式区', '公式符号', '符号'], 'formula');
  alias(['canvasshow', 'canvas-show', 'style', 'stylepanel', '画布展示', '风格设定'], 'canvasshow');
  alias(['rt', 'aa', 'Aa', 'textformat', 'richtext', '写作条', '文本格式', 'aa文本'], 'rt');
  alias(['fngraph', 'fn-graph', 'functiongraph', 'function-graph', '函数图'], 'fngraph');
  alias(['tree', 'filetree', 'file-tree', '文件树'], 'tree');
  alias(['hist', 'history', 'recycle', 'trash', '历史', '回收站'], 'hist');
  alias(['settings', 'prefs', '设置'], 'settings');
  alias(['newnode', 'new-node', 'addnode', 'new', '新建节点', '新节点'], 'newnode');
  alias(['search', 'globalsearch', 'global-search', 'find', '搜索', '全局搜索'], 'search');
  alias(['link', 'backlink', 'backlinks', 'wikilink', '反向链接', '链接'], 'link');
  function canonAction(id) {
    const r = ALIASES[nid(id)];
    return r || null;
  }

  /* ---------------- 读存储（每次 keydown 按原始串比对，改键即时生效） ---------------- */
  let _raw = null;
  let _map = {};        // comboKey -> canonical action
  let _actCombo = {};   // canonical action -> comboKey (供外部查询)

  function pickComboField(v) {
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) return v.map(x => String(x)).join('+');
    if (v && typeof v === 'object') {
      const c = v.combo || v.shortcut || v.keys || v.accel || v.key || v.value || '';
      if (typeof c === 'string') return c;
      if (Array.isArray(c)) return c.join('+');
    }
    return '';
  }
  function looksLikeCombo(s) {
    if (typeof s !== 'string') return false;
    if (s.indexOf('+') >= 0) return true;
    return !!comboFromString(s) && !!ALIASES[nid(s)] === false;
  }
  function parseStore(rawStr) {
    const map = {};
    const actCombo = {};
    if (!rawStr) return { map, actCombo };
    let root;
    try { root = JSON.parse(rawStr); } catch (e) { return { map, actCombo }; }
    /* 逐层收集（{v,bindings:{...},custom:[...]} 里 bindings 与 custom 都要吃，不能首个对象就 break） */
    const sources = [];
    const seen = new Set();
    (function collect(node, depth) {
      if (!node || typeof node !== 'object' || depth > 4 || seen.has(node)) return;
      seen.add(node);
      sources.push(node);
      if (Array.isArray(node)) return;
      for (const wk of ['shortcuts', 'bindings', 'items', 'list', 'map', 'custom', 'data', 'config']) {
        const inner = node[wk];
        if (inner && typeof inner === 'object') collect(inner, depth + 1);
      }
    })(root, 0);
    const put = (actRaw, comboRaw, enabled) => {
      if (enabled === false) return;
      const act = canonAction(actRaw);
      if (!act) return;
      const ck = comboFromString(pickComboField(comboRaw));
      if (!ck) return;
      map[ck] = act;
      actCombo[act] = ck;
    };
    const WRAP = { shortcuts: 1, bindings: 1, items: 1, list: 1, map: 1, custom: 1, data: 1, config: 1, v: 1, version: 1 };
    sources.forEach(data => {
      if (Array.isArray(data)) {
        data.forEach(it => {
          if (!it || typeof it !== 'object') return;
          const comboRaw = it.combo != null ? it.combo : (it.shortcut != null ? it.shortcut : (it.keys != null ? it.keys : (it.accel != null ? it.accel : (it.binding != null ? it.binding : (it.value != null ? it.value : '')))));
          const enabled = it.enabled !== false && it.disabled !== true;
          const cands = [it.action, it.actionId, it.action_id, it.cmd, it.act, it.id, it.name, it.label, it.title, it.key];
          const named = [it.name, it.label, it.title, it.id, it.action, it.act, it.key];
          const before = Object.keys(map).length;
          for (const c of cands) { if (c) put(c, comboRaw, enabled); if (Object.keys(map).length > before) break; }
          if (Object.keys(map).length === before) {
            for (const c of named) { if (c) put(c, comboRaw, enabled); if (Object.keys(map).length > before) break; }
          }
        });
      } else if (data && typeof data === 'object') {
        Object.keys(data).forEach(k => {
          if (WRAP[k]) return;
          const v = data[k];
          if (v === false || v == null || v === '' || (typeof v === 'object' && !Array.isArray(v))) return;
          const kAct = canonAction(k);
          const vAct = (typeof v === 'string') ? canonAction(v) : null;
          if (kAct) put(k, v, true);
          else if (vAct) put(v, k, true);
          else if (looksLikeCombo(v)) put(k, v, true);
          else if (looksLikeCombo(k)) put(v, k, true);
        });
      }
    });
    return { map, actCombo };
  }
  function syncStore() {
    let raw = '';
    try { raw = localStorage.getItem(KEY) || ''; } catch (e) { raw = ''; }
    if (raw === _raw) return _map;
    _raw = raw;
    const r = parseStore(raw);
    _map = r.map;
    _actCombo = r.actCombo;
    return _map;
  }

  /* ---------------- 防误触 ---------------- */
  let _paused = false;
  const nativeEditKeys = { z: 1, y: 1, c: 1, v: 1, x: 1, a: 1, s: 1, insert: 1 };
  function isEditable(el) {
    if (!el || el.nodeType !== 1) el = el && el.parentElement;
    if (!el || !el.closest) return false;
    return !!el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], .rt-editor');
  }
  function isRecording(e) {
    if (_paused) return true;
    if (window.__SKW_SHORTCUT_RECORDING || window.__SKW_SHORTCUTS_RECORDING) return true;
    const api = SKW.CustomShortcuts || SKW.Shortcuts;
    if (api && (api.recording || (typeof api._isRecording === 'function' && api._isRecording()))) return true;
    try {
      const root = document.documentElement;
      if (root && (root.dataset.shortcutRecording === '1' || root.dataset.scRecording === '1')) return true;
      if (document.body && document.body.classList && (document.body.classList.contains('sc-recording') || document.body.classList.contains('shortcut-recording'))) return true;
      if (document.querySelector('[data-shortcut-recording="1"],[data-sc-recording="1"],.sc-recording,.shortcut-recording')) return true;
      const t = e && e.target && (e.target.nodeType === 1 ? e.target : e.target.parentElement);
      const ae = document.activeElement;
      const sel = '[data-shortcut-recording],[data-sc-record],.sc-rec-input,#set-shortcut-recorder';
      if (t && t.closest && t.closest(sel)) return true;
      if (ae && ae.closest && ae.closest(sel)) return true;
    } catch (err) { /* ignore */ }
    return false;
  }

  /* ---------------- 动作执行 ---------------- */
  const lastFire = {};
  function safe(fn) { try { return fn(); } catch (e) { return undefined; } }
  function isOpenOf(act) {
    switch (act) {
      case 'flow': return !!(SKW.FlowMap && (SKW.FlowMap._dockOpen || (SKW.TopDock && SKW.TopDock.isOpen && SKW.TopDock.isOpen('flow'))));
      case 'add': return !!(SKW.Doc && SKW.Doc._addDrawerVisible && SKW.Doc._addDrawerVisible());
      case 'input': return !!(SKW.InFormula && SKW.InFormula.isOpen && SKW.InFormula.isOpen('input'));
      case 'formula': return !!(SKW.InFormula && SKW.InFormula.isOpen && SKW.InFormula.isOpen('formula'));
      case 'canvasshow': return !!(SKW.CanvasShow && SKW.CanvasShow.isOpen && SKW.CanvasShow.isOpen());
      case 'rt': { const st = SKW.RichText && SKW.RichText.state; return !!(st && !st.off); }
      case 'fngraph': return !!(SKW.FunctionGraph && SKW.FunctionGraph.isOpen && SKW.FunctionGraph.isOpen());
      case 'tree': { const t = document.getElementById('file-tree'); return !!(t && !t.classList.contains('collapsed')); }
      case 'hist': { const d = document.getElementById('hist-drawer'); return !!(d && !d.hidden); }
      case 'settings': { const m = document.getElementById('settings-modal'); return !!(m && !m.hidden); }
      case 'search': return !!(SKW.GlobalSearch && SKW.GlobalSearch._opened);
      default: return false;
    }
  }
  function dispatch(act) {
    if (!act) return false;
    let ok = false;
    switch (act) {
      case 'undo':
        ok = !!(SKW.History && SKW.History.undo) && safe(() => { SKW.History.undo(); return true; }) === true;
        break;
      case 'redo':
        ok = !!(SKW.History && SKW.History.redo) && safe(() => { SKW.History.redo(); return true; }) === true;
        break;
      case 'delete': {
        const app = SKW.app;
        if (!app) break;
        if (app.selectedLinkId) { ok = safe(() => { SKW.FlowMap.deleteSelectedLink(); return true; }) === true; }
        else if ((app.selectedIds || []).length > 1) { ok = safe(() => { app.deleteMultiNodes(); return true; }) === true; }
        else {
          const one = (app.selectedIds || []).length ? app.selectedIds.slice() : (app.selectedNodeId ? [app.selectedNodeId] : []);
          if (one.length) ok = safe(() => { app.deleteNodes(one); return true; }) === true;
        }
        break;
      }
      case 'flow':
        if (SKW.FlowMap && SKW.FlowMap.toggleDock) { ok = safe(() => { SKW.FlowMap.toggleDock(!isOpenOf('flow')); return true; }) === true; }
        break;
      case 'add':
        if (SKW.Doc && SKW.Doc._toggleAddCompact) { ok = safe(() => { SKW.Doc._toggleAddCompact(!isOpenOf('add')); return true; }) === true; }
        break;
      case 'input':
      case 'formula':
        if (SKW.InFormula) {
          ok = safe(() => {
            if (isOpenOf(act)) { if (SKW.InFormula.close) SKW.InFormula.close(act); }
            else if (SKW.InFormula.openFloating) SKW.InFormula.openFloating(act);
            return true;
          }) === true;
        }
        break;
      case 'canvasshow':
        if (SKW.CanvasShow) { ok = safe(() => { if (isOpenOf('canvasshow')) SKW.CanvasShow.close(); else SKW.CanvasShow.open(); return true; }) === true; }
        break;
      case 'rt':
        if (SKW.RichText && SKW.RichText.toggleBar) { ok = safe(() => { SKW.RichText.toggleBar(!isOpenOf('rt')); return true; }) === true; }
        break;
      case 'fngraph':
        if (SKW.FunctionGraph) { ok = safe(() => { if (isOpenOf('fngraph')) SKW.FunctionGraph.close(); else SKW.FunctionGraph.open(); return true; }) === true; }
        break;
      case 'tree':
        if (SKW.Tree && SKW.Tree.togglePanel) { ok = safe(() => { SKW.Tree.togglePanel(!isOpenOf('tree')); return true; }) === true; }
        break;
      case 'hist': {
        const d = document.getElementById('hist-drawer'), b = document.getElementById('hist-open');
        if (d && b) { ok = safe(() => { if (!isOpenOf('hist')) { if (d.hidden) b.click(); } else b.click(); return true; }) === true; }
        break;
      }
      case 'settings': {
        const m = document.getElementById('settings-modal');
        if (m) {
          ok = safe(() => {
            if (m.hidden) { const b = document.getElementById('btn-settings'); if (b) b.click(); }
            else { const c = document.getElementById('settings-close'); if (c) c.click(); }
            return true;
          }) === true;
        }
        break;
      }
      case 'newnode':
        if (SKW.app && SKW.app.newBlankNode) { ok = safe(() => { SKW.app.newBlankNode(); return true; }) === true; }
        break;
      case 'search':
        if (SKW.GlobalSearch) {
          ok = safe(() => {
            if (isOpenOf('search')) { if (SKW.GlobalSearch.closePalette) SKW.GlobalSearch.closePalette(); }
            else if (SKW.GlobalSearch.openPalette) SKW.GlobalSearch.openPalette();
            return true;
          }) === true;
        }
        break;
      case 'link': {
        const el = document.getElementById('fab-link');
        if (el) ok = safe(() => { el.click(); return true; }) === true;
        else if (SKW.FabBox && SKW.FabBox.toggle) ok = safe(() => { SKW.FabBox.toggle('link'); return true; }) === true;
        break;
      }
      default: break;
    }
    if (ok && SKW.FabBox && SKW.FabBox.syncAll) safe(() => SKW.FabBox.syncAll());
    return ok;
  }

  /* ---------------- 监听 ---------------- */
  let installed = false;
  function onKeyDown(e) {
    if (e.defaultPrevented) return;       // 默认快捷键已处理（History Ctrl+Z/Y、main.js Delete/Esc/Ctrl+S…）
    if (e.repeat) return;                  // 长按不连发
    if (isRecording(e)) return;
    const ck = comboFromEvent(e);
    if (!ck) return;
    const map = syncStore();
    const act = map[ck];
    if (!act) return;
    const editable = isEditable(e.target) || isEditable(document.activeElement);
    if (editable) {
      // 输入框内：普通键一律不拦截；显式组合键也避开原生编辑键（Ctrl+Z/Y/C/V/X/A/S）
      const parts = ck.split('|');
      const primary = parts[0] === 'true', alt = parts[1] === 'true';
      const key = parts[3];
      if (!primary && !alt) return;
      if (primary && !alt && nativeEditKeys[key]) return;
    }
    const now = Date.now();
    if (lastFire[act] && now - lastFire[act] < 120) { e.preventDefault(); return; }
    const handled = dispatch(act);
    if (handled) {
      lastFire[act] = now;
      e.preventDefault();
    }
  }
  function simpleInstall() {
    if (installed) return;
    installed = true;
    document.addEventListener('keydown', onKeyDown);
    syncStore();
  }
  try {
    window.addEventListener('storage', ev => { if (!ev || ev.key === KEY) { _raw = null; syncStore(); } });
    window.addEventListener('skw-custom-shortcuts-change', () => { _raw = null; syncStore(); });
  } catch (e) { /* ignore */ }

  const API = {
    KEY: KEY,
    install: simpleInstall,
    reload: () => { _raw = null; return syncStore(); },
    bindings: () => syncStore(),
    actions: () => Object.keys(_map).reduce((o, ck) => { o[_map[ck]] = ck; return o; }, {}),
    comboFor: act => (_actCombo[canonAction(act)] || ''),
    actionFor: ck => (_map[ck] || ''),
    dispatch: id => dispatch(canonAction(id)),
    pause: () => { _paused = true; },
    resume: () => { _paused = false; },
    isPaused: () => _paused,
    recording: false,
    isRecording: () => isRecording(null)
  };
  SKW.ShortcutDispatch = API;
  SKW.Shortcuts = API;
  /* 不覆盖 custom-shortcuts.js 的 UI 模块（它自带 recording/isRecording/_isRecording/openEditor 等），只补缺失方法 */
  if (!SKW.CustomShortcuts) {
    SKW.CustomShortcuts = API;
  } else {
    Object.keys(API).forEach(k => {
      if (k === 'recording' || k === 'isRecording') return;
      if (typeof SKW.CustomShortcuts[k] === 'undefined') SKW.CustomShortcuts[k] = API[k];
    });
  }
})();
