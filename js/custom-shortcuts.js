/* SKW.CustomShortcuts — 快捷键自定义 UI / 按键录制 / 本地存储（仅 UI + 存储接口，不含业务核心）
 *
 * 存储：localStorage['skw_custom_shortcuts_v1'] =
 *   { v: 1, bindings: { <内置动作id>: '<combo>' }, custom: [ { id, name, combo } ] }
 *   · bindings 只存覆盖值：缺省 = 用内置默认；'' = 显式清空（未绑定）；其它 = 自定义按键。
 *   · combo 规范形：修饰键固定顺序 Ctrl+Shift+Alt+Meta + 主键（字母大写，如 Ctrl+Shift+K）。
 *
 * 冲突策略：录制得到的 combo 若已被另一条（内置或自定义）占用，录制条提示「已被 X 占用，是否替换？」；
 *   选择「替换」= 清除对方绑定（对方变未绑定，可再改键或恢复默认），当前条拿到新键；选择「取消」= 不保存。
 *
 * 暴露给其它窗口（window.SKW.CustomShortcuts）：
 *   KEY / defaults() / all() / get(id) / comboFor(id) / bindings() / snapshot()
 *   assign(id, combo, {replace})  内置或自定义改键；返回 {ok, conflict?, replaced?}
 *   reset(id) 内置恢复默认 / clear(id) 清空绑定
 *   addCustom(name, combo, {replace}) / removeCustom(id) / renameCustom(id, name) / updateCustom(id, {name, combo}, {replace})
 *   resetAll({custom}) / matchEvent(e) / actionForCombo(combo) / normalizeCombo(s) / comboFromEvent(e) / comboLabel(combo)
 *   isRecording() / cancelRecording() / onChange(fn) / openEditor()
 *   变更时派发 window 事件 'skw-shortcuts-change'（detail = snapshot()）。
 */
(function () {
  'use strict';
  var SKW = window.SKW = window.SKW || {};
  if (SKW.CustomShortcuts) return;

  var KEY = 'skw_custom_shortcuts_v1';
  var MODS = ['Ctrl', 'Shift', 'Alt', 'Meta'];
  var MOD_ALIAS = {
    ctrl: 'Ctrl', control: 'Ctrl', ctl: 'Ctrl',
    shift: 'Shift',
    alt: 'Alt', option: 'Alt', opt: 'Alt',
    meta: 'Meta', cmd: 'Meta', command: 'Meta', win: 'Meta', super: 'Meta'
  };
  var KEY_ALIAS = {
    esc: 'Escape', escape: 'Escape',
    del: 'Delete', delete: 'Delete',
    ins: 'Insert', insert: 'Insert',
    space: 'Space', spacebar: 'Space', ' ': 'Space',
    enter: 'Enter', return: 'Enter',
    backspace: 'Backspace',
    tab: 'Tab',
    up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
    arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight',
    home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown',
    '+': 'Plus', 'plus': 'Plus'
  };

  /* 内置动作行（标签用中文源串，i18n 字典负责英文） */
  var DEFAULTS = [
    { id: 'undo', zh: '撤销上一步编辑', def: 'Ctrl+Z' },
    { id: 'redo', zh: '重做', def: 'Ctrl+Y' },
    { id: 'delete', zh: '删除选中节点 / 块', def: 'Delete' },
    { id: 'search', zh: '全局搜索', def: 'Ctrl+K' },
    { id: 'newnode', zh: '新建节点', def: '' },
    { id: 'flow', zh: '添加流程', def: '' },
    { id: 'add', zh: '内容块', def: '' },
    { id: 'input', zh: '输入文', def: '' },
    { id: 'formula', zh: '公式区', def: '' },
    { id: 'canvasshow', zh: '画布展示', def: '' },
    { id: 'rt', zh: '文本格式', def: '' },
    { id: 'fngraph', zh: '函数图', def: '' },
    { id: 'tree', zh: '文件树', def: '' },
    { id: 'hist', zh: '回收站', def: '' },
    { id: 'link', zh: '反向链接', def: '' },
    { id: 'settings', zh: '设置', def: '' },
    { id: 'multi', zh: '多选节点', def: '', gesture: 'Shift+点击' },
    { id: 'boxsel', zh: '框选节点', def: '', gesture: 'Shift+拖动' },
    { id: 'pan', zh: '平移画布', def: '', gesture: '拖动空白处' },
    { id: 'zoom', zh: '缩放画布', def: '', gesture: '滚轮' },
    { id: 'escape', zh: '取消连线 / 关闭面板', def: 'Escape' },
    { id: 'paste', zh: '粘贴节点或块', def: 'Ctrl+V' },
    { id: 'toolbar', zh: '固定 / 跟随文本工具栏', def: '⋯' }
  ];

  /* i18n 追加词条（只追加本功能新增；已存在的键不覆盖也无妨） */
  var I = SKW.I18n;
  if (I && I.addDict) {
    I.addDict({
      '编辑快捷键': 'Edit shortcuts',
      '添加自定义快捷键': 'Add custom shortcut',
      '录制按键': 'Record shortcut',
      '恢复默认': 'Restore default',
      '删除自定义': 'Delete custom',
      '未绑定': 'Unbound',
      '自定义快捷键': 'Custom shortcuts',
      '自定义功能名称': 'Custom function name',
      '点击铅笔录制按键 · 冲突时替换将清除对方绑定': 'Click the pencil to record · Replace clears the other binding on conflict',
      '暂无自定义快捷键': 'No custom shortcuts',
      '请为自定义快捷键输入名称': 'Enter a name for the custom shortcut',
      '已保存快捷键': 'Shortcut saved',
      '已恢复默认': 'Restored to default',
      '已删除自定义快捷键': 'Custom shortcut deleted',
      '按任意键…': 'Press a key…',
      '名称': 'Name'
    });
    if (I.addPattern) {
      I.addPattern(/^正在录制「(.+)」：请按下任意键或组合键（Esc 取消）$/, 'Recording "$1": press any key or combo (Esc to cancel)');
      I.addPattern(/^「(.+)」已被「(.+)」占用，是否替换？$/, '"$1" is already used by "$2". Replace it?');
    }
  }

  /* ---------------- 数据层 ---------------- */
  var data = { v: 1, bindings: {}, custom: [] };
  var listeners = [];
  var rec = null;        // { id, isNew, pending: {combo, conflict} | null }
  var newName = '';
  var transientTimer = 0;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function defaultById(id) {
    for (var i = 0; i < DEFAULTS.length; i++) if (DEFAULTS[i].id === id) return DEFAULTS[i];
    return null;
  }
  function customById(id) {
    for (var i = 0; i < data.custom.length; i++) if (data.custom[i].id === id) return data.custom[i];
    return null;
  }
  function newId() {
    var id;
    do { id = 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
    while (customById(id));
    return id;
  }

  function load() {
    data = { v: 1, bindings: {}, custom: [] };
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      var b = o.bindings && typeof o.bindings === 'object' ? o.bindings : {};
      Object.keys(b).forEach(function (id) {
        if (!defaultById(id)) return;
        data.bindings[id] = normalizeCombo(String(b[id] == null ? '' : b[id]));
      });
      var arr = Array.isArray(o.custom) ? o.custom : [];
      arr.forEach(function (c) {
        if (!c || !c.id || !c.name) return;
        var id = String(c.id);
        if (customById(id)) id = newId();
        data.custom.push({
          id: id,
          name: String(c.name).slice(0, 40),
          combo: normalizeCombo(String(c.combo == null ? '' : c.combo))
        });
      });
    } catch (e) { /* ignore corrupt storage */ }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
  }

  function snapshot() {
    return {
      v: 1,
      bindings: clone(data.bindings),
      custom: clone(data.custom)
    };
  }

  function emit() {
    var snap = snapshot();
    try { window.dispatchEvent(new CustomEvent('skw-shortcuts-change', { detail: snap })); } catch (e) { /* ignore */ }
    try { window.dispatchEvent(new CustomEvent('skw-custom-shortcuts-change', { detail: snap })); } catch (e) { /* ignore */ }
    listeners.slice().forEach(function (fn) { try { fn(snap); } catch (e) { /* ignore */ } });
  }

  /* 录制期间对分发层（SKW.ShortcutDispatch 等）广播暂停标记 */
  function setRecFlags(on) {
    try {
      window.__SKW_SHORTCUT_RECORDING = !!on;
      if (SKW.CustomShortcuts) SKW.CustomShortcuts.recording = !!on;
      var root = document.documentElement;
      if (root && root.setAttribute) {
        if (on) root.setAttribute('data-shortcut-recording', '1');
        else root.removeAttribute('data-shortcut-recording');
      }
      if (document.body && document.body.classList) document.body.classList.toggle('sc-recording', !!on);
    } catch (e) { /* ignore */ }
  }

  function effectiveCombo(id) {
    if (hasOwn(data.bindings, id)) return data.bindings[id] || '';
    var d = defaultById(id);
    return d ? (d.def || '') : '';
  }

  function hasOverride(id) { return hasOwn(data.bindings, id); }

  /* ---------------- 组合键规范化 ---------------- */
  function normalizeCombo(str) {
    if (typeof str !== 'string') return '';
    var parts = str.split('+').map(function (s) { return s.trim(); }).filter(Boolean);
    var mods = {};
    var rest = [];
    parts.forEach(function (p) {
      var low = p.toLowerCase();
      if (hasOwn(MOD_ALIAS, low)) { mods[MOD_ALIAS[low]] = true; return; }
      if (hasOwn(KEY_ALIAS, low)) { rest.push(KEY_ALIAS[low]); return; }
      if (p.length === 1) { rest.push(p.toUpperCase()); return; }
      if (/^f\d{1,2}$/i.test(p)) { rest.push(p.toUpperCase()); return; }
      rest.push(p);
    });
    var out = [];
    MODS.forEach(function (m) { if (mods[m]) out.push(m); });
    rest.forEach(function (r) { if (out.indexOf(r) < 0) out.push(r); });
    return out.join('+');
  }

  function keyFromEvent(e) {
    var k = e.key;
    var code = e.code || '';
    if (k === 'Control' || k === 'Shift' || k === 'Alt' || k === 'Meta' || k === 'AltGraph' ||
        k === 'CapsLock' || k === 'OS' || k === 'Dead' || k === 'Process' || k === 'Unidentified' || !k) {
      /* 某些 IME/键盘布局下 key 名异常，按 code 兜底取字母/数字/F 键 */
      var m = /^Key([A-Z])$/.exec(code);
      if (m) return m[1];
      m = /^Digit(\d)$/.exec(code);
      if (m) return m[1];
      if (/^F\d{1,2}$/.test(code)) return code;
      return '';
    }
    if (k === ' ' || code === 'Space') return 'Space';
    if (k === '+') return 'Plus';
    var low = k.toLowerCase();
    if (hasOwn(KEY_ALIAS, low)) return KEY_ALIAS[low];
    if (k.length === 1) {
      if (/^[a-z]$/i.test(k)) return k.toUpperCase();
      return k;
    }
    /* 单键符号（如 ',' '.' '/'）在 Shift 下会变成 < > ?，取决于布局；保持 e.key 实际字符 */
    return k;
  }

  function comboFromEvent(e) {
    if (!e) return '';
    var k = keyFromEvent(e);
    if (!k) return '';
    var mods = [];
    if (e.ctrlKey) mods.push('Ctrl');
    if (e.shiftKey) mods.push('Shift');
    if (e.altKey) mods.push('Alt');
    if (e.metaKey) mods.push('Meta');
    return mods.concat([k]).join('+');
  }

  function comboLabel(combo) {
    return String(combo || '').split('+').map(function (s) { return s.trim(); }).filter(Boolean);
  }

  /* ---------------- 冲突 / 读取 / 更新 ---------------- */
  function findConflict(combo, exceptId) {
    if (!combo) return null;
    var norm = normalizeCombo(combo);
    for (var i = 0; i < DEFAULTS.length; i++) {
      var d = DEFAULTS[i];
      if (d.id === exceptId) continue;
      var c = effectiveCombo(d.id);
      if (c && normalizeCombo(c) === norm) return { id: d.id, name: d.zh, isCustom: false };
    }
    for (var j = 0; j < data.custom.length; j++) {
      var cu = data.custom[j];
      if (cu.id === exceptId) continue;
      if (cu.combo && normalizeCombo(cu.combo) === norm) return { id: cu.id, name: cu.name, isCustom: true };
    }
    return null;
  }

  function clearOwner(conflict) {
    if (!conflict) return;
    if (conflict.isCustom) {
      var cu = customById(conflict.id);
      if (cu) cu.combo = '';
    } else if (defaultById(conflict.id)) {
      data.bindings[conflict.id] = '';
    }
  }

  function assign(id, combo, opts) {
    opts = opts || {};
    var norm = normalizeCombo(combo == null ? '' : String(combo));
    if (defaultById(id)) {
      var d = defaultById(id);
      var cf = norm ? findConflict(norm, id) : null;
      if (cf && !opts.replace) return { ok: false, error: 'conflict', conflict: cf };
      if (cf) clearOwner(cf);
      if (!norm) data.bindings[id] = '';
      else if (norm === normalizeCombo(d.def || '')) delete data.bindings[id];
      else data.bindings[id] = norm;
      save(); emit();
      return { ok: true, replaced: cf || null };
    }
    var cu = customById(id);
    if (!cu) return { ok: false, error: 'not_found' };
    var cf2 = norm ? findConflict(norm, id) : null;
    if (cf2 && !opts.replace) return { ok: false, error: 'conflict', conflict: cf2 };
    if (cf2) clearOwner(cf2);
    cu.combo = norm;
    save(); emit();
    return { ok: true, replaced: cf2 || null };
  }

  function reset(id) {
    if (defaultById(id)) {
      if (hasOverride(id)) delete data.bindings[id];
      save(); emit();
      return { ok: true };
    }
    return removeCustom(id);
  }

  function clearBinding(id) {
    return assign(id, '', {});
  }

  function addCustom(name, combo, opts) {
    opts = opts || {};
    name = String(name == null ? '' : name).trim().slice(0, 40);
    var norm = normalizeCombo(combo == null ? '' : String(combo));
    if (!name) return { ok: false, error: 'name' };
    if (!norm) return { ok: false, error: 'combo' };
    var cf = findConflict(norm, null);
    if (cf && !opts.replace) return { ok: false, error: 'conflict', conflict: cf };
    if (cf) clearOwner(cf);
    var id = newId();
    data.custom.push({ id: id, name: name, combo: norm });
    save(); emit();
    return { ok: true, id: id, replaced: cf || null };
  }

  function removeCustom(id) {
    var idx = -1;
    for (var i = 0; i < data.custom.length; i++) if (data.custom[i].id === id) { idx = i; break; }
    if (idx < 0) return { ok: false, error: 'not_found' };
    data.custom.splice(idx, 1);
    save(); emit();
    return { ok: true };
  }

  function renameCustom(id, name) {
    var cu = customById(id);
    name = String(name == null ? '' : name).trim().slice(0, 40);
    if (!cu) return { ok: false, error: 'not_found' };
    if (!name) return { ok: false, error: 'name' };
    cu.name = name;
    save(); emit();
    return { ok: true };
  }

  function updateCustom(id, patch, opts) {
    opts = opts || {};
    var cu = customById(id);
    if (!cu) return { ok: false, error: 'not_found' };
    patch = patch || {};
    var name = patch.name !== undefined ? String(patch.name).trim().slice(0, 40) : cu.name;
    if (!name) return { ok: false, error: 'name' };
    var norm = patch.combo !== undefined ? normalizeCombo(String(patch.combo || '')) : cu.combo;
    var cf = norm ? findConflict(norm, id) : null;
    if (cf && !opts.replace) return { ok: false, error: 'conflict', conflict: cf };
    if (cf) clearOwner(cf);
    cu.name = name;
    cu.combo = norm;
    save(); emit();
    return { ok: true, replaced: cf || null };
  }

  function resetAll(opts) {
    opts = opts || {};
    data.bindings = {};
    if (opts.custom) data.custom = [];
    save(); emit();
    return { ok: true };
  }

  function actionForCombo(combo) {
    var norm = normalizeCombo(combo == null ? '' : String(combo));
    if (!norm) return null;
    for (var i = 0; i < DEFAULTS.length; i++) {
      var c = effectiveCombo(DEFAULTS[i].id);
      if (c && normalizeCombo(c) === norm) return DEFAULTS[i].id;
    }
    for (var j = 0; j < data.custom.length; j++) {
      var cu = data.custom[j];
      if (cu.combo && normalizeCombo(cu.combo) === norm) return cu.id;
    }
    return null;
  }

  function matchEvent(e) {
    if (!e) return null;
    var combo = comboFromEvent(e);
    if (!combo) return null;
    return actionForCombo(combo);
  }

  function listAll() {
    var out = [];
    DEFAULTS.forEach(function (d) {
      var combo = effectiveCombo(d.id);
      out.push({
        id: d.id, name: d.zh, zh: d.zh,
        combo: combo,
        defaultCombo: d.def || '',
        gesture: d.gesture || '',
        isCustom: false,
        modified: hasOverride(d.id)
      });
    });
    data.custom.forEach(function (c) {
      out.push({
        id: c.id, name: c.name, zh: c.name,
        combo: c.combo || '',
        defaultCombo: '',
        gesture: '',
        isCustom: true,
        modified: true
      });
    });
    return out;
  }

  function comboFor(id) {
    if (defaultById(id)) return effectiveCombo(id);
    var cu = customById(id);
    return cu ? (cu.combo || '') : '';
  }

  /* ---------------- 录制状态 ---------------- */
  function nameOf(id) {
    if (rec && rec.isNew && id == null) return newName || '…';
    var cu = customById(id);
    if (cu) return cu.name;
    var d = defaultById(id);
    return d ? d.zh : '';
  }

  function blurActive() {
    try {
      var a = document.activeElement;
      if (a && a !== document.body && typeof a.blur === 'function') a.blur();
    } catch (e) { /* ignore */ }
  }

  function startRec(id) {
    if (id != null) {
      if (!defaultById(id) && !customById(id)) return;
      var addRow0 = document.getElementById('shortcuts-add-row');
      if (addRow0) addRow0.hidden = true;
      newName = '';
      rec = { id: id, isNew: false, pending: null };
    } else {
      rec = { id: null, isNew: true, pending: null };
    }
    clearTimeout(transientTimer);
    setRecFlags(true);
    enterEditMode(true);
    blurActive();
    renderAll();
    renderBar();
  }

  function cancelRec() {
    if (!rec) return;
    rec = null;
    newName = '';
    setRecFlags(false);
    var addRow = document.getElementById('shortcuts-add-row');
    if (addRow) addRow.hidden = true;
    var addInp = document.getElementById('shortcuts-add-name');
    if (addInp) addInp.value = '';
    renderAll();
    renderBar();
  }

  function handleCaptured(combo) {
    if (!rec) return;
    var exceptId = rec.isNew ? null : rec.id;
    var cf = findConflict(combo, exceptId);
    if (cf) {
      rec.pending = { combo: combo, conflict: cf };
      renderAll();
      renderBar();
      return;
    }
    commit(combo, false);
  }

  function commit(combo, replace) {
    if (!rec) return;
    var r = rec;
    var res;
    if (r.isNew) {
      var nm = newName || (document.getElementById('shortcuts-add-name') ? document.getElementById('shortcuts-add-name').value.trim() : '');
      res = addCustom(nm, combo, { replace: !!replace });
      if (!res.ok) {
        r.pending = null;
        renderAll(); renderBar();
        return;
      }
      newName = '';
      var inp = document.getElementById('shortcuts-add-name');
      if (inp) inp.value = '';
      var addRow = document.getElementById('shortcuts-add-row');
      if (addRow) addRow.hidden = true;
    } else {
      res = assign(r.id, combo, { replace: !!replace });
      if (!res.ok) {
        r.pending = null;
        renderAll(); renderBar();
        return;
      }
    }
    rec = null;
    setRecFlags(false);
    renderAll();
    renderBar();
    showTransient('已保存快捷键');
  }

  function isRecording() { return !!rec; }

  /* ---------------- 事件拦截（录制时吞掉所有按键） ---------------- */
  function swallow(e) {
    if (!rec) return false;
    var modal = document.getElementById('settings-modal');
    if (modal && modal.hidden) { cancelRec(); return false; }
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    return true;
  }

  function onKeyDown(e) {
    if (!rec) return;
    if (!swallow(e)) return;
    var k = e.key;
    if (k === 'Escape' || k === 'Esc') {
      e.preventDefault(); e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      cancelRec();
      return;
    }
    var combo = comboFromEvent(e);
    if (!combo) return; // 只按下修饰键，继续等待
    handleCaptured(combo);
  }

  function onKeyOther(e) {
    if (!rec) return;
    swallow(e);
  }

  function onDocPointerDown(e) {
    if (!rec) return;
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#sc-rec-bar')) return;
    if (t.closest('.sc-rec-btn')) return;
    if (t.closest('#shortcuts-add-rec')) return;
    cancelRec();
  }

  /* ---------------- UI 渲染 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  function tokensHTML(combo) {
    var toks = comboLabel(combo);
    return toks.map(function (t) { return '<kbd>' + esc(t) + '</kbd>'; }).join('');
  }
  var PENCIL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l4.2-1 9.6-9.6-3.2-3.2L5 15.8z"/><path d="M13.5 5.7l3.2 3.2"/></svg>';
  var RESET_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 9.5A8 8 0 1 1 5 16"/><path d="M4.5 4.5v5h5"/></svg>';
  var TRASH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l.8 12.5h9.4L17.5 7"/><path d="M10 11v5M14 11v5"/></svg>';
  var PLUS_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

  function keysHTMLFor(id, isCustom) {
    var recHere = !!(rec && !rec.isNew && rec.id === id);
    if (recHere && rec.pending) return tokensHTML(rec.pending.combo);
    if (recHere) return '<span class="sc-rec-hint">' + esc('按任意键…') + '</span>';
    if (isCustom) {
      var cu = customById(id);
      var c = cu ? cu.combo : '';
      return c ? tokensHTML(c) : '<span class="sc-unbound">' + esc('未绑定') + '</span>';
    }
    if (hasOverride(id)) {
      var ov = data.bindings[id] || '';
      return ov ? tokensHTML(ov) : '<span class="sc-unbound">' + esc('未绑定') + '</span>';
    }
    var d = defaultById(id);
    if (!d) return '';
    if (d.def) return tokensHTML(d.def);
    if (d.gesture) return tokensHTML(d.gesture);
    return '<span class="sc-unbound">' + esc('未绑定') + '</span>';
  }

  function builtinRowHTML(d) {
    var mod = hasOverride(d.id);
    var isRec = !!(rec && !rec.isNew && rec.id === d.id);
    return '<div class="kbd-row sc-row' + (isRec ? ' is-recording' : '') + '" data-sc-id="' + esc(d.id) + '">' +
      '<span class="sc-name">' + esc(d.zh) + '</span>' +
      '<span class="sc-right">' +
        '<span class="kbd-keys sc-keys">' + keysHTMLFor(d.id, false) + '</span>' +
        '<span class="sc-acts">' +
          '<button type="button" class="sc-icon-btn sc-rec-btn" data-sc-rec="' + esc(d.id) + '" title="录制按键" aria-label="录制按键">' + PENCIL_SVG + '</button>' +
          '<button type="button" class="sc-icon-btn sc-reset-btn" data-sc-reset="' + esc(d.id) + '" title="恢复默认" aria-label="恢复默认"' + (mod ? '' : ' disabled') + '>' + RESET_SVG + '</button>' +
        '</span>' +
      '</span>' +
    '</div>';
  }

  function customRowHTML(c) {
    var isRec = !!(rec && !rec.isNew && rec.id === c.id);
    return '<div class="kbd-row sc-row sc-custom-row' + (isRec ? ' is-recording' : '') + '" data-sc-id="' + esc(c.id) + '" data-custom="1">' +
      '<span class="sc-name" data-no-i18n>' + esc(c.name) + '</span>' +
      '<span class="sc-right">' +
        '<span class="kbd-keys sc-keys">' + keysHTMLFor(c.id, true) + '</span>' +
        '<span class="sc-acts">' +
          '<button type="button" class="sc-icon-btn sc-rec-btn" data-sc-rec="' + esc(c.id) + '" title="录制按键" aria-label="录制按键">' + PENCIL_SVG + '</button>' +
          '<button type="button" class="sc-icon-btn sc-del-btn" data-sc-del="' + esc(c.id) + '" title="删除自定义" aria-label="删除自定义">' + TRASH_SVG + '</button>' +
        '</span>' +
      '</span>' +
    '</div>';
  }

  function renderAll() {
    var list = document.getElementById('shortcuts-list');
    if (list) {
      list.innerHTML = DEFAULTS.map(builtinRowHTML).join('');
    }
    var clist = document.getElementById('shortcuts-custom-list');
    if (clist) {
      if (!data.custom.length) {
        clist.innerHTML = '<div class="kbd-row sc-empty"><span>' + esc('暂无自定义快捷键') + '</span></div>';
      } else {
        clist.innerHTML = data.custom.map(customRowHTML).join('');
      }
    }
    var addBtn = document.getElementById('shortcuts-add-rec');
    if (addBtn) {
      var recNew = !!(rec && rec.isNew);
      addBtn.classList.toggle('is-recording', recNew);
      addBtn.textContent = recNew ? '按任意键…' : '录制按键';
      if (I && I.translate && I.lang && I.lang() === 'en') {
        addBtn.textContent = recNew ? 'Press a key…' : 'Record shortcut';
      }
    }
    var editBtn = document.getElementById('shortcuts-edit-btn');
    if (editBtn) editBtn.setAttribute('aria-pressed', document.querySelector('.settings-sec[data-sec="shortcuts"]') && document.querySelector('.settings-sec[data-sec="shortcuts"]').classList.contains('sc-edit-mode') ? 'true' : 'false');
  }

  function ensureBar() {
    var bar = document.getElementById('sc-rec-bar');
    if (bar) return bar;
    bar = document.createElement('div');
    bar.id = 'sc-rec-bar';
    bar.className = 'sc-rec-bar';
    bar.hidden = true;
    bar.setAttribute('role', 'status');
    document.body.appendChild(bar);
    bar.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-sc-act]') : null;
      if (!b) return;
      var act = b.getAttribute('data-sc-act');
      if (act === 'cancel') { cancelRec(); return; }
      if (act === 'replace' && rec && rec.pending) {
        var combo = rec.pending.combo;
        rec.pending = null;
        commit(combo, true);
      }
    });
    return bar;
  }

  function renderBar() {
    var bar = ensureBar();
    clearTimeout(transientTimer);
    if (!rec) { bar.hidden = true; bar.innerHTML = ''; bar.classList.remove('is-conflict'); return; }
    bar.hidden = false;
    if (rec.pending) {
      bar.classList.add('is-conflict');
      bar.innerHTML = '<span class="sc-rec-dot warn"></span>' +
        '<span class="sc-bar-text">' + esc('「' + rec.pending.combo + '」已被「' + rec.pending.conflict.name + '」占用，是否替换？') + '</span>' +
        '<button type="button" class="sc-btn primary" data-sc-act="replace">' + esc('替换') + '</button>' +
        '<button type="button" class="sc-btn" data-sc-act="cancel">' + esc('取消') + '</button>';
    } else {
      bar.classList.remove('is-conflict');
      var nm = rec.isNew ? (newName || (document.getElementById('shortcuts-add-name') ? document.getElementById('shortcuts-add-name').value.trim() : '')) : nameOf(rec.id);
      bar.innerHTML = '<span class="sc-rec-dot"></span>' +
        '<span class="sc-bar-text">' + esc('正在录制「' + (nm || '…') + '」：请按下任意键或组合键（Esc 取消）') + '</span>' +
        '<button type="button" class="sc-btn" data-sc-act="cancel">' + esc('取消') + '</button>';
    }
  }

  function translateFresh(root) {
    if (!I || !I.translate) return;
    if (I.lang && I.lang() !== 'en') return;
    try {
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      var nodes = [];
      while (w.nextNode()) {
        var p = w.currentNode.parentNode;
        if (p && p.closest && p.closest('[data-no-i18n]')) continue;
        nodes.push(w.currentNode);
      }
      nodes.forEach(function (n) {
        if (!n.nodeValue) return;
        var tr = I.translate(n.nodeValue);
        if (tr && tr !== n.nodeValue) n.nodeValue = tr;
      });
      root.querySelectorAll('[title],[aria-label]').forEach(function (el) {
        ['title', 'aria-label'].forEach(function (a) {
          var v = el.getAttribute(a);
          if (!v) return;
          var tr = I.translate(v);
          if (tr && tr !== v) el.setAttribute(a, tr);
        });
      });
    } catch (e) { /* ignore */ }
  }

  function showTransient(msg) {
    var bar = ensureBar();
    clearTimeout(transientTimer);
    bar.hidden = false;
    bar.classList.remove('is-conflict');
    bar.innerHTML = '<span class="sc-bar-text">' + esc(msg) + '</span>';
    transientTimer = setTimeout(function () {
      if (!rec) { bar.hidden = true; bar.innerHTML = ''; }
    }, 1400);
  }

  function enterEditMode(on) {
    var sec = document.querySelector('.settings-sec[data-sec="shortcuts"]');
    if (!sec) return;
    sec.classList.toggle('sc-edit-mode', on !== false);
    var btn = document.getElementById('shortcuts-edit-btn');
    if (btn) btn.setAttribute('aria-pressed', on !== false ? 'true' : 'false');
  }

  /* ---------------- 绑定 ---------------- */
  function bindUI() {
    var sec = document.querySelector('.settings-sec[data-sec="shortcuts"]');
    if (sec && !sec._scBound) {
      sec._scBound = true;
      sec.addEventListener('click', function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        var recBtn = t.closest('[data-sc-rec]');
        if (recBtn) {
          e.preventDefault();
          e.stopPropagation();
          var id = recBtn.getAttribute('data-sc-rec');
          if (rec && !rec.isNew && rec.id === id && !rec.pending) { cancelRec(); return; }
          startRec(id);
          return;
        }
        var rstBtn = t.closest('[data-sc-reset]');
        if (rstBtn) {
          e.preventDefault();
          e.stopPropagation();
          if (rstBtn.disabled) return;
          if (rec) cancelRec();
          reset(rstBtn.getAttribute('data-sc-reset'));
          renderAll();
          showTransient('已恢复默认');
          return;
        }
        var delBtn = t.closest('[data-sc-del]');
        if (delBtn) {
          e.preventDefault();
          e.stopPropagation();
          var cid = delBtn.getAttribute('data-sc-del');
          if (rec && !rec.isNew && rec.id === cid) cancelRec();
          removeCustom(cid);
          renderAll();
          showTransient('已删除自定义快捷键');
          return;
        }
      });
    }

    var editBtn = document.getElementById('shortcuts-edit-btn');
    if (editBtn && !editBtn._scBound) {
      editBtn._scBound = true;
      editBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var on = !(sec && sec.classList.contains('sc-edit-mode'));
        enterEditMode(on);
        if (!on && rec) cancelRec();
      });
    }

    var addBtn = document.getElementById('shortcuts-add-btn');
    var addRow = document.getElementById('shortcuts-add-row');
    if (addBtn && !addBtn._scBound) {
      addBtn._scBound = true;
      addBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (!addRow) return;
        var show = addRow.hidden;
        addRow.hidden = !show;
        if (show) {
          enterEditMode(true);
          var inp = document.getElementById('shortcuts-add-name');
          if (inp) setTimeout(function () { try { inp.focus(); } catch (err) { /* ignore */ } }, 20);
        } else if (rec && rec.isNew) {
          cancelRec();
        }
      });
    }
    var addRec = document.getElementById('shortcuts-add-rec');
    if (addRec && !addRec._scBound) {
      addRec._scBound = true;
      addRec.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (rec && rec.isNew && !rec.pending) { cancelRec(); return; }
        var inp = document.getElementById('shortcuts-add-name');
        newName = inp ? inp.value.trim() : '';
        if (!newName) {
          showTransient('请为自定义快捷键输入名称');
          if (inp) { try { inp.focus(); } catch (err) { /* ignore */ } }
          return;
        }
        startRec(null);
      });
    }
    var addCancel = document.getElementById('shortcuts-add-cancel');
    if (addCancel && !addCancel._scBound) {
      addCancel._scBound = true;
      addCancel.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (rec && rec.isNew) cancelRec();
        if (addRow) addRow.hidden = true;
        var inp = document.getElementById('shortcuts-add-name');
        if (inp) inp.value = '';
      });
    }

    var fabEdit = document.getElementById('fab-panel-edit-shortcuts');
    if (fabEdit && !fabEdit._scBound) {
      fabEdit._scBound = true;
      fabEdit.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var fp = document.getElementById('fab-panel');
        var fx = document.getElementById('fab-panel-close');
        if (fp && !fp.hidden && fx) fx.click();
        openEditor();
      });
    }
  }

  function openEditor() {
    if (SKW.Settings && SKW.Settings.open) SKW.Settings.open('shortcuts');
    enterEditMode(true);
  }

  function init() {
    load();
    bindUI();
    ensureBar();
    renderAll();
  }

  function onChange(fn) {
    if (typeof fn !== 'function') return function () {};
    listeners.push(fn);
    return function () {
      var i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    };
  }

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyOther, true);
  window.addEventListener('keypress', onKeyOther, true);
  document.addEventListener('pointerdown', onDocPointerDown, true);

  /* i18n 切换时重画（不重绑）并翻译按钮 */
  window.addEventListener('skw-lang-change', function () {
    renderAll();
    if (rec) renderBar();
  });
  window.addEventListener('skw-custom-shortcuts-change', function () {
    load();
    renderAll();
  });

  SKW.CustomShortcuts = {
    KEY: KEY,
    init: init,
    reload: function () { load(); renderAll(); },
    defaults: function () { return DEFAULTS.map(function (d) { return { id: d.id, zh: d.zh, combo: d.def || '', gesture: d.gesture || '' }; }); },
    all: listAll,
    get: function (id) {
      var all = listAll();
      for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
      return null;
    },
    comboFor: comboFor,
    bindings: function () {
      var out = {};
      DEFAULTS.forEach(function (d) {
        var c = effectiveCombo(d.id);
        if (c) out[d.id] = c;
      });
      data.custom.forEach(function (c) { if (c.combo) out[c.id] = c.combo; });
      return out;
    },
    snapshot: snapshot,
    assign: assign,
    clear: clearBinding,
    reset: reset,
    resetAll: resetAll,
    addCustom: addCustom,
    removeCustom: removeCustom,
    renameCustom: renameCustom,
    updateCustom: updateCustom,
    matchEvent: matchEvent,
    actionForCombo: actionForCombo,
    normalizeCombo: normalizeCombo,
    comboFromEvent: comboFromEvent,
    comboLabel: comboLabel,
    isRecording: isRecording,
    _isRecording: isRecording,
    recording: false,
    pause: function () { setRecFlags(true); },
    resume: function () { if (!rec) setRecFlags(false); },
    cancelRecording: cancelRec,
    onChange: onChange,
    openEditor: openEditor
  };

  init();
})();
