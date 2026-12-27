/* SpatialX · fabbox.js
 * SKW.FabBox — 可拖拽的小方形悬浮盒（便捷小方块）+ 托盘收纳 + 右键菜单 + 便捷模式面板。
 *  · 小方块 38×38，默认收在画布左下角的托盘里（自动换行，宽度/位置受限，不挤爆画布）。
 *  · 按住拖动 >5px 即从托盘拖出为自由小方块，位置存 localStorage（skw_fabbox_pos_v1）。
 *  · 右键菜单（阻止浏览器原生菜单）：打开面板 / 固定·取消固定 / 重置位置（收回托盘）/ 从便捷模式删除。
 *  · 便捷模式面板（Tool → 便捷模式）勾选显示哪些小方块，勾选状态存 skw_fabbox_on_v1；固定状态存 skw_fabbox_pin_v1。
 *  · 只负责「小方块」这一层外观 / 拖拽 / 收纳；面板本身的显示隐藏仍由各模块自己的 API 决定。
 * 纯本地，无网络。
 */
(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};
  const LS_POS = 'skw_fabbox_pos_v1';
  const LS_TRAY = 'skw_fabbox_tray_v1';
  const LS_PIN = 'skw_fabbox_pin_v1';
  const LS_ON = 'skw_fabbox_on_v1';
  const LS_PIE = 'skw_fabbox_pie_v1';        /* 与 settings.js 镜像配置共用：{mode, enabled, size, snap...} */
  const LS_PIE_STATE = 'skw_fabbox_pie_state_v1'; /* 本模块自有：轮盘位置 / 固定 / 收起状态 */
  const SIZE = 38;
  const GAP = 6;
  const COLS = 4;
  const TRAY_PAD = 7;
  const TRAY_MAXW = COLS * SIZE + (COLS - 1) * GAP + TRAY_PAD * 2 + 2; /* +2 = 左右 1px 边框 */

  const items = {};
  const ICONS = {
    flow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="6" rx="1.6"/><rect x="14" y="15" width="7" height="6" rx="1.6"/><path d="M10 6h4a2 2 0 0 1 2 2v5"/><path d="M13 12.6l3 3 3-3"/></svg>',
    canvasshow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 0 18c1.15 0 2-.78 2-1.75 0-.46-.18-.87-.46-1.17a1.7 1.7 0 0 1-.44-1.17c0-.98.8-1.76 1.78-1.76H17a4 4 0 0 0 4-4c0-4.43-4.03-8.15-9-8.15z"/><circle cx="7.6" cy="11.6" r="1.05" fill="currentColor" stroke="none"/><circle cx="10.6" cy="8" r="1.05" fill="currentColor" stroke="none"/><circle cx="15.1" cy="8.7" r="1.05" fill="currentColor" stroke="none"/></svg>',
    fngraph: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4v16h16"/><path d="M7 16c2.2-8 4.2-10.4 6.4-6.2s4.2 4.4 6.8-1.8"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1.2-1.2"/></svg>'
  };
  // 可在「便捷模式」里勾选的小方块（顺序 = 面板 / 托盘顺序）
  const CATALOG = [
    { id: 'flow', zh: '添加流程', icon: ICONS.flow },
    { id: 'freeshapes', zh: '自由形状', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7.5 8.5 4 13 7.5 8.5 11z"/><path d="M13 16.5h7M16.5 13v7"/><circle cx="16.5" cy="8.5" r="3"/></svg>' },
    { id: 'add', zh: '内容块', icon: '＋' },
    { id: 'input', zh: '输入文', icon: '✎' },
    { id: 'formula', zh: '公式区', icon: 'π' },
    { id: 'canvasshow', zh: '画布展示', icon: ICONS.canvasshow },
    { id: 'rt', zh: 'Aa 文本格式', icon: '<span class="fab-aa">Aa</span>' },
    { id: 'hist', zh: '回收站', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V5.2A1.2 1.2 0 0 1 10.2 4h3.6A1.2 1.2 0 0 1 15 5.2V7"/><path d="M6.5 7l.8 11.6A1.6 1.6 0 0 0 8.9 20h6.2a1.6 1.6 0 0 0 1.6-1.4L17.5 7"/><path d="M10 11v5.5"/><path d="M14 11v5.5"/></svg>' },
    { id: 'fngraph', zh: '函数图', icon: ICONS.fngraph },
    { id: 'tree', zh: '文件树', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>' },
    { id: 'undo', zh: '撤销', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12"/><path d="M14 12h0"/></svg>' },
    { id: 'redo', zh: '重做', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 0 0 0 12"/></svg>' },
    { id: 'settings', zh: '设置', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14.2 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5A7 7 0 0 0 5 12a7 7 0 0 0 .1 1.2l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.06-.4.1-.8.1-1.2z"/></svg>' },
    { id: 'newnode', zh: '新建节点', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.4"/><path d="M12 9v6"/><path d="M9 12h6"/></svg>' },
    { id: 'search', zh: '全局搜索', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>' },
    { id: 'link', zh: '反向链接', icon: ICONS.link }
  ];
  // 默认勾选：保留原有 ＋ / Aa / π / ✎ 四个入口；其余按需在便捷模式里勾选
  const DEFAULT_ON = { flow: false, freeshapes: false, add: true, input: true, formula: true, canvasshow: false, rt: true, fngraph: false, tree: false, hist: true, undo: false, redo: false, settings: false, newnode: false, search: false, link: true };

  let trayEl = null;
  let panelEl = null;
  let ctxEl = null;
  let trayPos = null;      // {left, bottom}
  let ctxId = null;
  let inited = false;
  let pieEl = null;
  let pieCtxEl = null;
  let pieState = { on: false, x: null, y: null, pin: false, collapsed: false };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lsGet(key) {
    try { const o = JSON.parse(localStorage.getItem(key) || '{}'); return (o && typeof o === 'object') ? o : {}; }
    catch (e) { return {}; }
  }
  function lsSet(key, obj) { try { localStorage.setItem(key, JSON.stringify(obj)); } catch (e) { /* ignore */ } }
  function lsPos() { return lsGet(LS_POS); }
  function savePos(all) { lsSet(LS_POS, all); }

  function setLabel(el, zh) {
    if (!el) return;
    const I = SKW.I18n;
    if (I && I.setText) { I.setText(el, zh); return; }
    el.textContent = zh;
  }

  function minTop() {
    const tb = document.getElementById('topbar');
    return Math.round(tb ? tb.getBoundingClientRect().bottom : 8) + 4;
  }
  function clampPos(left, top) {
    const vw = window.innerWidth, vh = window.innerHeight;
    return {
      left: clamp(Math.round(left), 4, Math.max(4, vw - SIZE - 4)),
      top: clamp(Math.round(top), minTop(), Math.max(minTop(), vh - SIZE - 4))
    };
  }

  /* ---------------- 勾选 / 固定 状态 ---------------- */
  function isEnabled(id) {
    const o = lsGet(LS_ON);
    if (typeof o[id] === 'boolean') return o[id];
    if (Object.prototype.hasOwnProperty.call(DEFAULT_ON, id)) return DEFAULT_ON[id];
    return true;
  }
  function persistEnabled(id, v) { const o = lsGet(LS_ON); o[id] = !!v; lsSet(LS_ON, o); }
  function isPinned(id) { return !!lsGet(LS_PIN)[id]; }
  function setPinned(id, v) {
    const o = lsGet(LS_PIN);
    if (v) o[id] = 1; else delete o[id];
    lsSet(LS_PIN, o);
    const it = items[id];
    if (it) it.el.classList.toggle('pinned', !!v);
    return !!v;
  }

  /* ---------------- 托盘 ---------------- */
  function ensureTray() {
    if (trayEl) return trayEl;
    trayEl = document.createElement('div');
    trayEl.id = 'fab-tray';
    trayEl.className = 'fab-tray';
    trayEl.setAttribute('role', 'group');
    trayEl.setAttribute('aria-label', '便捷小方块托盘（拖动空白处可移动）');
    trayEl.hidden = true;
    document.body.appendChild(trayEl);
    trayEl.addEventListener('pointerdown', onTrayPointerDown);
    return trayEl;
  }
  function canvasRect() {
    const cv = document.getElementById('canvas-area');
    const r = cv ? cv.getBoundingClientRect() : null;
    if (r && r.width > 120 && r.height > 80) return r;
    return { left: 0, right: window.innerWidth, top: 0, bottom: window.innerHeight, width: window.innerWidth, height: window.innerHeight };
  }
  function defaultTrayPos() {
    const r = canvasRect();
    return clampTray({ left: r.left + 14, bottom: window.innerHeight - r.bottom + 14 });
  }
  function clampTray(p) {
    const vw = window.innerWidth, vh = window.innerHeight, mt = minTop();
    const w = (trayEl && trayEl.offsetWidth) || TRAY_MAXW;
    const oneRow = SIZE + TRAY_PAD * 2;
    const h = (trayEl && trayEl.offsetHeight) || oneRow;
    const maxBottom = Math.max(4, vh - mt - Math.min(h, vh - mt - 8) - 2);
    return {
      left: clamp(Math.round(p.left), 4, Math.max(4, vw - w - 4)),
      bottom: clamp(Math.round(p.bottom), 4, maxBottom)
    };
  }
  function applyTrayPos() {
    if (!trayEl || trayEl.hidden) return;
    if (!trayPos) trayPos = defaultTrayPos();
    trayPos = clampTray(trayPos);
    const vh = window.innerHeight, vw = window.innerWidth, mt = minTop();
    trayEl.style.left = trayPos.left + 'px';
    trayEl.style.bottom = trayPos.bottom + 'px';
    trayEl.style.maxHeight = Math.max(SIZE + TRAY_PAD * 2, vh - mt - trayPos.bottom - 6) + 'px';
    trayEl.style.maxWidth = Math.min(TRAY_MAXW, Math.max(SIZE + TRAY_PAD * 2, vw - trayPos.left - 8)) + 'px';
  }
  function saveTray() { if (trayPos) lsSet(LS_TRAY, { left: trayPos.left, bottom: trayPos.bottom }); }
  function relayoutTray() {
    if (!trayEl) return;
    /* 固定按 CATALOG 顺序排，避免切换轮盘/拖出拖回后 DOM 顺序打乱导致网格错位 */
    CATALOG.forEach(c => {
      const it = items[c.id];
      if (it && it.el.parentNode === trayEl) trayEl.appendChild(it.el);
    });
    let anyVisible = false;
    for (let i = 0; i < trayEl.children.length; i++) {
      if (!trayEl.children[i].classList.contains('fab-hidden')) { anyVisible = true; break; }
    }
    trayEl.hidden = !anyVisible;
    if (!anyVisible) return;
    applyTrayPos();
  }
  function onTrayPointerDown(e) {
    if (e.button !== 0) return;
    if (e.target !== trayEl) return;            // 只拖托盘空白（小方块自己处理拖动）
    e.preventDefault();
    const rect = trayEl.getBoundingClientRect();
    const startLeft = rect.left, startBottom = window.innerHeight - rect.bottom;
    const sx = e.clientX, sy = e.clientY;
    const onMove = ev => {
      trayPos = clampTray({ left: startLeft + (ev.clientX - sx), bottom: startBottom - (ev.clientY - sy) });
      applyTrayPos();
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      saveTray();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  /* ---------------- 轮盘（Pie Menu） ---------------- */
  function pieReadMode() {
    try {
      const m = localStorage.getItem('skw_fabbox_mode_v1');
      if (m === 'pie' || m === 'tray') return m === 'pie';
    } catch (e) { /* ignore */ }
    const p = lsGet(LS_PIE);
    if (p.mode === 'pie' || p.enabled === true || p.on === true) return true;
    return false;
  }
  function pieWriteMode(on) {
    const mode = on ? 'pie' : 'tray';
    try {
      localStorage.setItem('skw_fabbox_mode_v1', mode);
      const cur = lsGet(LS_PIE);
      cur.mode = mode;
      cur.enabled = !!on;
      lsSet(LS_PIE, cur);
    } catch (e) { /* ignore */ }
    const S = SKW.Settings;
    if (S && S.get && S.set) {
      try { if (S.get('fabMode') !== mode) S.set('fabMode', mode); } catch (e) { /* ignore */ }
    }
  }
  function pieApplySize(sz) {
    const n = Number(sz);
    const v = (Number.isFinite(n) && n > 0) ? clamp(n, 70, 130) / 100 : 1;
    if (pieEl) pieEl.style.setProperty('--fab-pie-size', String(v));
  }
  function pieReadSize() {
    try {
      const raw = localStorage.getItem('skw_fabbox_pie_size_v1');
      if (raw !== null && raw !== '' && Number.isFinite(Number(raw))) return Number(raw);
    } catch (e) { /* ignore */ }
    const c = lsGet(LS_PIE);
    return Number.isFinite(c.size) ? c.size : 100;
  }
  function pieLoad() {
    const s = lsGet(LS_PIE_STATE);
    pieState = {
      on: pieReadMode(),
      x: Number.isFinite(s.x) ? s.x : null,
      y: Number.isFinite(s.y) ? s.y : null,
      pin: !!s.pin,
      collapsed: !!s.collapsed
    };
  }
  function pieSave() {
    lsSet(LS_PIE_STATE, {
      x: Number.isFinite(pieState.x) ? Math.round(pieState.x) : null,
      y: Number.isFinite(pieState.y) ? Math.round(pieState.y) : null,
      pin: !!pieState.pin,
      collapsed: !!pieState.collapsed
    });
  }
  function onFabConfigChange(e) {
    const d = e && e.detail;
    if (!d) return;
    if (d.mode === 'pie' || d.mode === 'tray') {
      const want = d.mode === 'pie';
      if (want !== pieState.on) setPieMode(want, true);
    }
    if (d.size !== undefined) pieApplySize(d.size);
  }
  function ensurePie() {
    if (pieEl) return pieEl;
    pieEl = document.createElement('div');
    pieEl.id = 'fab-pie';
    pieEl.className = 'fab-pie';
    pieEl.hidden = true;
    pieApplySize(pieReadSize());
    pieEl.setAttribute('role', 'group');
    pieEl.setAttribute('aria-label', '便捷轮盘（拖动空白处移动；右键固定 / 重置 / 删除轮盘）');
    const hub = document.createElement('button');
    hub.type = 'button';
    hub.className = 'fab-pie-hub';
    hub.title = '展开 / 收起轮盘';
    hub.setAttribute('aria-label', '展开 / 收起轮盘');
    hub.innerHTML = '<span class="fab-pie-dot" aria-hidden="true"></span>';
    pieEl.appendChild(hub);
    document.body.appendChild(pieEl);
    pieEl.addEventListener('pointerdown', onPiePointerDown);
    pieEl.addEventListener('contextmenu', onPieContextMenu);
    return pieEl;
  }
  function pieDefaultPos(half) {
    const r = canvasRect();
    const rightSide = !!(trayPos && trayPos.left > window.innerWidth / 2);
    const x = rightSide ? (r.right - half - 16) : (r.left + half + 16);
    return { x: Math.round(x), y: Math.round(r.top + r.height * 0.42) };
  }
  function clampPie(p, half) {
    const vw = window.innerWidth, vh = window.innerHeight, mt = minTop();
    return {
      x: clamp(Math.round(p.x), half + 4, Math.max(half + 4, vw - half - 4)),
      y: clamp(Math.round(p.y), mt + half, Math.max(mt + half, vh - half - 4))
    };
  }
  function applyPiePos() {
    if (!pieEl || pieEl.hidden) return;
    const half = pieEl._half || 80;
    if (!Number.isFinite(pieState.x) || !Number.isFinite(pieState.y)) {
      const d = pieDefaultPos(half);
      pieState.x = d.x; pieState.y = d.y;
    }
    const p = clampPie({ x: pieState.x, y: pieState.y }, half);
    pieState.x = p.x; pieState.y = p.y;
    pieEl.style.transform = 'translate3d(' + (p.x - half) + 'px,' + (p.y - half) + 'px,0) scale(calc(var(--fab-pie-scale, 1) * var(--fab-pie-size, 1)))';
  }
  function pieDocked() {
    const out = [];
    Object.keys(items).forEach(id => {
      const it = items[id];
      if (!it || it.el.parentNode !== pieEl) return;
      if (it.el.classList.contains('fab-hidden')) return;
      out.push(it);
    });
    return out;
  }
  function relayoutPie() {
    if (!pieEl) return;
    const list = pieDocked();
    if (!list.length) { pieEl.hidden = true; return; }
    const ord = {};
    CATALOG.forEach((c, i) => { ord[c.id] = i; });
    list.sort((a, b) => (ord[a.id] == null ? 999 : ord[a.id]) - (ord[b.id] == null ? 999 : ord[b.id]));
    const n = list.length;
    const ITEM_D = 36;
    const ring = n <= 2 ? 48 : Math.round(clamp(Math.ceil((n * 42) / (2 * Math.PI)), 52, 108));
    const rad = n === 1 ? 0 : ring;
    list.forEach((it, i) => {
      const a = n === 1 ? -Math.PI / 2 : (-Math.PI / 2 + i * 2 * Math.PI / n);
      it.el.style.setProperty('--px', Math.round(Math.cos(a) * rad) + 'px');
      it.el.style.setProperty('--py', Math.round(Math.sin(a) * rad) + 'px');
      it.el.style.setProperty('--i', String(i));
    });
    const half = rad + ITEM_D / 2 + 14;
    pieEl._half = half;
    pieEl.style.width = (half * 2) + 'px';
    pieEl.style.height = (half * 2) + 'px';
    pieEl.classList.toggle('single', n === 1);
    pieEl.classList.toggle('collapsed', !!pieState.collapsed);
    pieEl.classList.toggle('pinned', !!pieState.pin);
    pieEl.hidden = false;
    applyPiePos();
  }
  function relayoutDock() {
    if (pieState.on) {
      if (trayEl) trayEl.hidden = true;
      ensurePie();
      relayoutPie();
    } else {
      if (pieEl) pieEl.hidden = true;
      relayoutTray();
    }
  }
  function moveToPie(it) {
    ensurePie();
    it.el.classList.remove('in-tray', 'free');
    it.el.classList.add('in-pie');
    it.el.style.left = '';
    it.el.style.top = '';
    it.pos = null;
    it.inTray = true;
    if (it.el.parentNode !== pieEl) pieEl.appendChild(it.el);
  }
  function moveToTray(it) {
    ensureTray();
    it.el.classList.remove('in-pie', 'free');
    it.el.classList.add('in-tray');
    it.el.style.left = '';
    it.el.style.top = '';
    it.el.style.removeProperty('--px');
    it.el.style.removeProperty('--py');
    it.el.style.removeProperty('--i');
    it.pos = null;
    it.inTray = true;
    if (it.el.parentNode !== trayEl) trayEl.appendChild(it.el);
  }
  function restoreFromPie(it) {
    const saved = lsPos()[it.id];
    if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
      it.el.classList.remove('in-pie', 'in-tray');
      if (it.el.parentNode !== document.body) document.body.appendChild(it.el);
      it.el.classList.add('free');
      it.el.style.removeProperty('--px');
      it.el.style.removeProperty('--py');
      it.el.style.removeProperty('--i');
      const p = clampPos(saved.left, saved.top);
      it.pos = p;
      it.el.style.left = p.left + 'px';
      it.el.style.top = p.top + 'px';
      it.inTray = false;
    } else {
      moveToTray(it);
    }
  }
  function setPieMode(on, fromConfig) {
    on = !!on;
    if (on === pieState.on) { syncPanelMode(); return; }
    pieState.on = on;
    if (on) {
      ensurePie();
      pieApplySize(pieReadSize());
      /* 轮盘模式：所有已勾选的便捷方块（含之前在画布上自由摆放的）统一吸附进轮盘 */
      Object.keys(items).forEach(id => {
        const it = items[id];
        if (it.el.parentNode !== pieEl) moveToPie(it);
      });
    } else {
      Object.keys(items).forEach(id => {
        const it = items[id];
        if (pieEl && it.el.parentNode === pieEl) restoreFromPie(it);
      });
      pieState.collapsed = false;
      if (pieEl) pieEl.hidden = true;
    }
    pieSave();
    relayoutDock();
    syncPanelMode();
    if (!fromConfig) pieWriteMode(on);
  }
  function togglePieCollapsed() {
    if (!pieState.on || !pieEl) return;
    pieState.collapsed = !pieState.collapsed;
    pieEl.classList.toggle('collapsed', !!pieState.collapsed);
    pieSave();
  }
  function resetPiePos() {
    pieState.x = null; pieState.y = null;
    if (pieEl) {
      const half = pieEl._half || 80;
      const d = pieDefaultPos(half);
      pieState.x = d.x; pieState.y = d.y;
      applyPiePos();
    }
    pieSave();
  }
  function deletePie() {
    pieState.on = false;
    pieState.pin = false;
    pieState.collapsed = false;
    pieState.x = null;
    pieState.y = null;
    if (pieEl) {
      Object.keys(items).forEach(id => {
        const it = items[id];
        if (it.el.parentNode === pieEl) restoreFromPie(it);
      });
      pieEl.hidden = true;
    }
    pieSave();
    relayoutDock();
    syncPanelMode();
    pieWriteMode(false);
    toastMsg(tr('已删除轮盘，方块已回到托盘', 'Pie menu deleted; quick buttons kept'));
  }
  function onPiePointerDown(e) {
    if (e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('.fab-box')) return;
    const onHub = !!(e.target && e.target.closest && e.target.closest('.fab-pie-hub'));
    if (pieState.pin && !onHub) return;
    e.preventDefault();
    e.stopPropagation();
    const sx = e.clientX, sy = e.clientY;
    const ox = Number.isFinite(pieState.x) ? pieState.x : 0;
    const oy = Number.isFinite(pieState.y) ? pieState.y : 0;
    let dragging = false;
    const onMove = ev => {
      if (pieState.pin) return;
      if (!dragging) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        dragging = true;
        pieEl.classList.add('dragging');
        document.body.classList.add('fab-dragging');
      }
      const half = pieEl._half || 80;
      const p = clampPie({ x: ox + (ev.clientX - sx), y: oy + (ev.clientY - sy) }, half);
      pieState.x = p.x; pieState.y = p.y;
      applyPiePos();
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      pieEl.classList.remove('dragging');
      document.body.classList.remove('fab-dragging');
      if (dragging) pieSave();
      else if (onHub) togglePieCollapsed();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }
  function onPieContextMenu(e) {
    if (e.target && e.target.closest && e.target.closest('.fab-box')) return;
    e.preventDefault();
    e.stopPropagation();
    openPieCtx(e.clientX, e.clientY);
  }
  function ensurePieCtx() {
    if (pieCtxEl) return pieCtxEl;
    pieCtxEl = document.getElementById('fab-pie-ctx');
    if (!pieCtxEl) {
      pieCtxEl = document.createElement('div');
      pieCtxEl.id = 'fab-pie-ctx';
      pieCtxEl.className = 'fab-ctx';
      pieCtxEl.hidden = true;
      pieCtxEl.innerHTML = '<button type="button" data-pie-act="pin">固定位置</button>'
        + '<button type="button" data-pie-act="reset">重置位置</button>'
        + '<div class="fab-ctx-sep"></div>'
        + '<button type="button" data-pie-act="remove" class="danger">删除轮盘</button>';
      document.body.appendChild(pieCtxEl);
    }
    if (!pieCtxEl._fabBound) {
      pieCtxEl._fabBound = true;
      pieCtxEl.addEventListener('click', e => {
        const b = e.target.closest && e.target.closest('button[data-pie-act]');
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        const act = b.dataset.pieAct;
        closePieCtx();
        if (act === 'pin') {
          pieState.pin = !pieState.pin;
          if (pieEl) pieEl.classList.toggle('pinned', !!pieState.pin);
          pieSave();
        } else if (act === 'reset') resetPiePos();
        else if (act === 'remove') deletePie();
      });
      pieCtxEl.addEventListener('contextmenu', e => e.preventDefault());
    }
    return pieCtxEl;
  }
  function openPieCtx(x, y) {
    ensurePieCtx();
    closeCtx();
    const pinBtn = pieCtxEl.querySelector('[data-pie-act="pin"]');
    setLabel(pinBtn, pieState.pin ? '取消固定' : '固定位置');
    if (pinBtn) pinBtn.classList.toggle('on', !!pieState.pin);
    pieCtxEl.hidden = false;
    const r = pieCtxEl.getBoundingClientRect();
    const w = r.width || 168, h = r.height || 118;
    pieCtxEl.style.left = clamp(Math.round(x), 6, Math.max(6, window.innerWidth - w - 6)) + 'px';
    pieCtxEl.style.top = clamp(Math.round(y), minTop(), Math.max(minTop(), window.innerHeight - h - 6)) + 'px';
  }
  function closePieCtx() { if (pieCtxEl) pieCtxEl.hidden = true; }

  /* ---------------- 小方块 ---------------- */
  function bridgeOpts(id) {
    const b = BRIDGES[id];
    if (!b) return { icon: (CATALOG.find(c => c.id === id) || {}).icon || '•', title: id };
    return { icon: (CATALOG.find(c => c.id === id) || {}).icon || '•', slot: 0, title: b.title, isOpen: b.isOpen, onToggle: b.onToggle };
  }
  const BRIDGES = {
    flow: {
      title: '添加流程：点击展开 / 收起流程面板（可拖动）',
      isOpen: () => !!(SKW.FlowMap && (SKW.FlowMap._dockOpen || (SKW.TopDock && SKW.TopDock.isOpen && SKW.TopDock.isOpen('flow')))),
      onToggle: next => { if (SKW.FlowMap && SKW.FlowMap.toggleDock) SKW.FlowMap.toggleDock(!!next); }
    },
    freeshapes: {
      title: '自由形状：点击展开 / 收起自由形状库（图形 + 独立图案箭头）',
      isOpen: () => !!(SKW.FreeShapes && SKW.FreeShapes.isOpen && SKW.FreeShapes.isOpen()),
      onToggle: next => { if (SKW.FreeShapes) { if (next) SKW.FreeShapes.open(); else SKW.FreeShapes.close(); } }
    },
    add: {
      title: '内容块：点击展开 / 收起面板（可拖动）',
      isOpen: () => !!(SKW.Doc && SKW.Doc._addDrawerVisible && SKW.Doc._addDrawerVisible()),
      onToggle: next => { if (SKW.Doc && SKW.Doc._toggleAddCompact) SKW.Doc._toggleAddCompact(!!next); }
    },
    input: {
      title: '输入文：点击展开 / 收起面板（可拖动）',
      isOpen: () => !!(SKW.InFormula && SKW.InFormula.isOpen && SKW.InFormula.isOpen('input')),
      onToggle: next => { if (SKW.InFormula) { if (next) SKW.InFormula.openFloating('input'); else SKW.InFormula.close('input'); } }
    },
    formula: {
      title: '公式符号：点击弹出 / 收起小窗（可拖动）',
      isOpen: () => !!(SKW.InFormula && SKW.InFormula.isOpen && SKW.InFormula.isOpen('formula')),
      onToggle: next => { if (SKW.InFormula) { if (next) SKW.InFormula.openFloating('formula'); else SKW.InFormula.close('formula'); } }
    },
    canvasshow: {
      title: '画布展示 / 风格设定：点击展开 / 收起（可拖动）',
      isOpen: () => !!(SKW.CanvasShow && SKW.CanvasShow.isOpen && SKW.CanvasShow.isOpen()),
      onToggle: next => { if (SKW.CanvasShow) { if (next) SKW.CanvasShow.open(); else SKW.CanvasShow.close(); } }
    },
    rt: {
      title: '写作条 / 文本格式：点击展开 / 收起（可拖动）',
      isOpen: () => {
        const st = SKW.RichText && SKW.RichText.state;
        return !!(st && !st.off);
      },
      onToggle: next => { if (SKW.RichText && SKW.RichText.toggleBar) SKW.RichText.toggleBar(!!next); }
    },
    fngraph: {
      title: '函数图：点击打开 / 关闭函数绘图工作区（可拖动）',
      isOpen: () => !!(SKW.FunctionGraph && SKW.FunctionGraph.isOpen && SKW.FunctionGraph.isOpen()),
      onToggle: next => { if (SKW.FunctionGraph) { if (next) SKW.FunctionGraph.open(); else SKW.FunctionGraph.close(); } }
    },
    tree: {
      title: '文件树：点击展开 / 收起左侧知识库文件树',
      isOpen: () => { const t = document.getElementById('file-tree'); return !!(t && !t.classList.contains('collapsed')); },
      onToggle: next => { if (SKW.Tree && SKW.Tree.togglePanel) SKW.Tree.togglePanel(!!next); }
    },
    hist: {
      title: '回收站：点击展开 / 收起（恢复已删除的块 / 节点 / 连线）',
      isOpen: () => { const d = document.getElementById('hist-drawer'); return !!(d && !d.hidden); },
      onToggle: next => {
        const d = document.getElementById('hist-drawer');
        const b = document.getElementById('hist-open');
        if (d && b && (d.hidden !== !next)) b.click();
      }
    },
    undo: {
      title: '撤销（Ctrl+Z）',
      isOpen: () => false,
      onToggle: next => { if (next && SKW.History && SKW.History.undo) SKW.History.undo(); }
    },
    redo: {
      title: '重做（Ctrl+Y）',
      isOpen: () => false,
      onToggle: next => { if (next && SKW.History && SKW.History.redo) SKW.History.redo(); }
    },
    settings: {
      title: '设置：点击打开 / 关闭设置面板',
      isOpen: () => { const m = document.getElementById('settings-modal'); return !!(m && !m.hidden); },
      onToggle: next => {
        const m = document.getElementById('settings-modal');
        if (!m) return;
        if (next && m.hidden) { const b = document.getElementById('btn-settings'); if (b) b.click(); }
        else if (!next && !m.hidden) { const c = document.getElementById('settings-close'); if (c) c.click(); }
      }
    },
    newnode: {
      title: '新建节点：在当前 Flow 新建一个节点',
      isOpen: () => false,
      onToggle: next => { if (next && SKW.app && SKW.app.newBlankNode) SKW.app.newBlankNode(); }
    },
    search: {
      title: '全局搜索（Ctrl+K）',
      isOpen: () => !!(SKW.GlobalSearch && SKW.GlobalSearch._opened),
      onToggle: next => {
        const G = SKW.GlobalSearch;
        if (!G) return;
        if (next && G.openPalette) G.openPalette();
        else if (!next && G.closePalette) G.closePalette();
      }
    },
    link: {
      title: '反向链接 / 链接：先划选文字，再点此把文字变成黄色链接并绑定目标文档',
      isOpen: () => false,
      onToggle: next => { if (next) runWikiLinkFromSelection(); }
    }
  };

  /* ---------------- 反向链接 / 链接小方块：划选文字 → 黄色链接 + 自动建/绑定目标 ---------------- */
  let docSel = null;
  function selInsideDoc() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    const r = sel.getRangeAt(0);
    if (r.collapsed) return null;
    const c = r.commonAncestorContainer;
    const node = c.nodeType === 1 ? c : c.parentElement;
    if (!node || !node.closest || !node.closest('#doc-content')) return null;
    const ed = node.closest('.rt-editor');
    if (!ed || !ed._rt) return null;
    const txt = String(r.toString() || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    if (!txt) return null;
    return { range: r.cloneRange(), text: txt };
  }
  function onDocSelectionChange() {
    const s = selInsideDoc();
    if (s) docSel = s;
  }
  function toastMsg(msg) {
    if (SKW.app && SKW.app.toast) SKW.app.toast(msg);
  }
  function tr(zh, en) {
    const I = SKW.I18n;
    return (I && I.lang && I.lang() === 'en') ? en : zh;
  }
  function findExistingTarget(title) {
    const s = (SKW.Store && SKW.Store.state) || {};
    const low = String(title || '').trim().toLowerCase();
    if (!low) return null;
    const active = (SKW.Workspaces && SKW.Workspaces.active) ? SKW.Workspaces.active() : null;
    const wsList = Array.isArray(s.workspaces) ? s.workspaces.slice() : [];
    if (active) { const i = wsList.indexOf(active); if (i > 0) { wsList.splice(i, 1); wsList.unshift(active); } }
    for (const ws of wsList) {
      for (const n of (ws.nodes || [])) {
        if (n && n.id && String(n.title || '').trim().toLowerCase() === low) return { node: n, ws: ws };
      }
    }
    const items = (s.vault && Array.isArray(s.vault.items)) ? s.vault.items : [];
    for (const it of items) {
      if (!it || !(it.kind === 'note' || it.kind === 'project')) continue;
      if (String(it.name || '').trim().toLowerCase() !== low) continue;
      if (it.nodeId) {
        for (const ws of wsList) {
          const n = (ws.nodes || []).find(x => x && x.id === it.nodeId);
          if (n) return { node: n, ws: ws, item: it };
        }
      }
      return { item: it };
    }
    return null;
  }
  function createLinkTarget(title) {
    const app = SKW.app, U = SKW.U, st = SKW.Store && SKW.Store.state;
    if (!app || !st || !U || !U.uid || !Array.isArray(st.nodes)) return null;
    const cv = SKW.Canvas || {};
    const c = (cv.centerWorld && cv.centerWorld()) || { x: 420, y: 300 };
    const W = cv.NODE_W || 240, H = cv.NODE_H || 130;
    const idx = st.nodes.length;
    const node = {
      id: U.uid('node'),
      title: title,
      map: { x: Math.round(c.x - W / 2 + (idx % 5) * 28), y: Math.round(c.y - H / 2 + (idx % 5) * 24), groupId: null },
      summary: '',
      doc_blocks: [{ id: U.uid('b'), type: 'paragraph', text: '' }],
      sources: [],
      status: 'draft'
    };
    st.nodes.push(node);
    try { if (SKW.Tree && SKW.Tree.onNodeCreated) SKW.Tree.onNodeCreated(node, {}); } catch (e) { /* ignore */ }
    try { if (SKW.Tree && SKW.Tree.syncNodeAsFile) SKW.Tree.syncNodeAsFile(node); } catch (e) { /* ignore */ }
    try { if (cv.renderAll) cv.renderAll(); } catch (e) { /* ignore */ }
    try { if (app.persist) app.persist(); } catch (e) { /* ignore */ }
    return node;
  }
  function runWikiLinkFromSelection() {
    const noSel = tr('请先划选要链接的文字', 'Please select the text to link first');
    const RT = SKW.RichText;
    if (!RT || !RT.makeWikiLink) { toastMsg(noSel); return; }
    let s = selInsideDoc();
    if (!s && docSel && docSel.range) {
      // 点击按钮时浏览器可能已折叠选区，回退到最近一次文档内的选区
      const c = docSel.range.commonAncestorContainer;
      const node = c.nodeType === 1 ? c : c.parentElement;
      if (node && node.closest && node.closest('.rt-editor') && document.contains(node)) s = docSel;
    }
    if (!s || !s.text) { toastMsg(noSel); return; }
    const title = s.text.slice(0, 200);
    const existed = findExistingTarget(title);
    const ok = RT.makeWikiLink(s.range, title);
    if (!ok) { toastMsg(noSel); return; }
    let created = null;
    if (!existed) created = createLinkTarget(title);
    try { if (SKW.app && SKW.app.persist) SKW.app.persist(); } catch (e) { /* ignore */ }
    docSel = null;
    if (created) toastMsg(tr('已链接到「' + title + '」并创建目标文档', 'Linked to “' + title + '” and created the target doc'));
    else toastMsg(tr('已链接到现有目标「' + title + '」', 'Linked to existing target “' + title + '”'));
  }

  function placeInitial(it) {
    ensureTray();
    const saved = lsPos()[it.id];
    if (pieState.on) {
      /* 轮盘优先：开启轮盘时所有已勾选方块一律吸附进轮盘（原自由坐标保留在 LS，切回托盘时恢复） */
      moveToPie(it);
    } else if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
      if (it.el.parentNode !== document.body) document.body.appendChild(it.el);
      it.el.classList.remove('in-tray', 'in-pie');
      it.el.classList.add('free');
      const p = clampPos(saved.left, saved.top);
      it.pos = p;
      it.el.style.left = p.left + 'px';
      it.el.style.top = p.top + 'px';
      it.inTray = false;
    } else {
      if (it.el.parentNode !== trayEl) trayEl.appendChild(it.el);
      it.el.classList.add('in-tray');
      it.el.classList.remove('free', 'in-pie');
      it.el.style.left = '';
      it.el.style.top = '';
      it.pos = null;
      it.inTray = true;
    }
    relayoutDock();
  }

  function attach(id, opts) {
    opts = opts || {};
    if (items[id]) { items[id].opts = Object.assign(items[id].opts, opts); applyEnabled(id); sync(id); return items[id].el; }
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'fab-box';
    el.id = 'fab-' + id;
    el.dataset.fabId = id;
    el.title = opts.title || '';
    el.setAttribute('aria-label', opts.title || id);
    el.setAttribute('aria-expanded', 'false');
    el.innerHTML = '<span class="fab-ico" aria-hidden="true">' + (opts.icon || '') + '</span>';

    const it = { id: id, el: el, pos: null, opts: opts, skipClick: 0, inTray: true };
    items[id] = it;
    if (isPinned(id)) el.classList.add('pinned');
    bindFab(it);
    placeInitial(it);
    applyEnabled(id);
    sync(id);
    return el;
  }

  function bindFab(it) {
    const el = it.el, id = it.id;

    // 按住拖动：没有固定且超过 5px 才算拖；从托盘拖出变自由小方块，松手存位置；未拖动则走 click 展开 / 收起
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      if (isPinned(id)) return;                 // 固定后不能拖动（右键仍可取消固定 / 重置）
      e.preventDefault();
      const sx = e.clientX, sy = e.clientY;
      let dragging = false, ox = 0, oy = 0;
      const onMove = ev => {
        if (isPinned(id)) return;
        if (!dragging) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
          dragging = true;
          if (it.inTray) {
            const r = el.getBoundingClientRect();
            it.el.classList.remove('in-tray', 'in-pie');
            document.body.appendChild(el);
            el.classList.add('free');
            el.style.removeProperty('--px');
            el.style.removeProperty('--py');
            el.style.removeProperty('--i');
            it.inTray = false;
            it.pos = clampPos(r.left, r.top);
            el.style.left = it.pos.left + 'px';
            el.style.top = it.pos.top + 'px';
            relayoutDock();
          }
          ox = it.pos ? it.pos.left : 0;
          oy = it.pos ? it.pos.top : 0;
          el.classList.add('dragging');
          document.body.classList.add('fab-dragging');
        }
        const p = clampPos(ox + (ev.clientX - sx), oy + (ev.clientY - sy));
        it.pos = p;
        el.style.left = p.left + 'px';
        el.style.top = p.top + 'px';
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        el.classList.remove('dragging');
        document.body.classList.remove('fab-dragging');
        if (dragging && it.pos) {
          const all2 = lsPos();
          all2[id] = { left: it.pos.left, top: it.pos.top };
          savePos(all2);
          it.skipClick = Date.now();
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });

    el.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      if (it.skipClick && Date.now() - it.skipClick < 320) return;
      toggle(id);
    });

    // 右键菜单（阻止浏览器原生菜单）
    el.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      openCtx(id, e.clientX, e.clientY);
    });
  }

  function isOpen(id) {
    const it = items[id];
    try { return !!(it && it.opts && it.opts.isOpen && it.opts.isOpen()); } catch (e) { return false; }
  }
  function sync(id) {
    const it = items[id];
    if (!it) return;
    const on = isOpen(id);
    it.el.classList.toggle('on', on);
    it.el.setAttribute('aria-expanded', on ? 'true' : 'false');
  }
  function syncAll() { Object.keys(items).forEach(sync); }
  function toggle(id) {
    const it = items[id];
    if (!it) return;
    const next = !isOpen(id);
    if (it.opts && it.opts.onToggle) { try { it.opts.onToggle(next); } catch (e) { /* ignore */ } }
    sync(id);
  }
  function open(id) {
    const it = items[id];
    if (!it) return;
    if (!isOpen(id) && it.opts && it.opts.onToggle) { try { it.opts.onToggle(true); } catch (e) { /* ignore */ } }
    sync(id);
  }
  function close(id) {
    const it = items[id];
    if (!it) return;
    if (isOpen(id) && it.opts && it.opts.onToggle) { try { it.opts.onToggle(false); } catch (e) { /* ignore */ } }
    sync(id);
  }
  function el(id) { return items[id] ? items[id].el : null; }
  function rect(id) { const e = el(id); return e ? e.getBoundingClientRect() : null; }

  function setPos(id, left, top) {
    const it = items[id];
    if (!it) return;
    if (it.inTray) {
      ensureTray();
      it.el.classList.remove('in-tray', 'in-pie');
      document.body.appendChild(it.el);
      it.el.classList.add('free');
      it.el.style.removeProperty('--px');
      it.el.style.removeProperty('--py');
      it.el.style.removeProperty('--i');
      it.inTray = false;
      relayoutDock();
    }
    const p = clampPos(left, top);
    it.pos = p;
    it.el.style.left = p.left + 'px';
    it.el.style.top = p.top + 'px';
    const all = lsPos();
    all[id] = { left: p.left, top: p.top };
    savePos(all);
  }
  // 重置位置：清掉自由坐标，收回托盘 / 轮盘
  function resetPos(id) {
    const it = items[id];
    if (!it) return;
    const all = lsPos();
    delete all[id];
    savePos(all);
    if (pieState.on) moveToPie(it);
    else moveToTray(it);
    relayoutDock();
  }

  /* ---------------- 勾选显示 / 隐藏 ---------------- */
  function applyEnabled(id) {
    const it = items[id];
    if (!it) return;
    const on = isEnabled(id);
    it.el.classList.toggle('fab-hidden', !on);
    if (!on && ctxId === id) closeCtx();
    if (on) sync(id);
    relayoutDock();
    syncPanelChecks();
  }
  function setEnabled(id, on, opts) {
    opts = opts || {};
    on = !!on;
    if (opts.persist !== false) persistEnabled(id, on);
    if (on && !items[id] && BRIDGES[id]) attach(id, bridgeOpts(id));
    applyEnabled(id);
    return on;
  }

  /* ---------------- 右键菜单 ---------------- */
  function ensureCtx() {
    if (ctxEl) return ctxEl;
    ctxEl = document.getElementById('fab-ctx');
    if (!ctxEl) {
      ctxEl = document.createElement('div');
      ctxEl.id = 'fab-ctx';
      ctxEl.className = 'fab-ctx';
      ctxEl.hidden = true;
      ctxEl.innerHTML = '<button type="button" data-fab-act="open">打开面板</button>'
        + '<button type="button" data-fab-act="pin">固定位置</button>'
        + '<button type="button" data-fab-act="reset">重置位置</button>'
        + '<div class="fab-ctx-sep"></div>'
        + '<button type="button" data-fab-act="remove" class="danger">从便捷模式删除</button>';
      document.body.appendChild(ctxEl);
    }
    if (!ctxEl._fabBound) {
      ctxEl._fabBound = true;
      ctxEl.addEventListener('click', e => {
        const b = e.target.closest && e.target.closest('button[data-fab-act]');
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        ctxAct(b.dataset.fabAct);
      });
      ctxEl.addEventListener('contextmenu', e => e.preventDefault());
    }
    return ctxEl;
  }
  function openCtx(id, x, y) {
    const it = items[id];
    if (!it) return;
    ensureCtx();
    closePieCtx();
    ctxId = id;
    const pinned = isPinned(id);
    const pinBtn = ctxEl.querySelector('[data-fab-act="pin"]');
    setLabel(pinBtn, pinned ? '取消固定' : '固定位置');
    if (pinBtn) pinBtn.classList.toggle('on', pinned);
    ctxEl.hidden = false;
    const r = ctxEl.getBoundingClientRect();
    const w = r.width || 168, h = r.height || 148;
    ctxEl.style.left = clamp(Math.round(x), 6, Math.max(6, window.innerWidth - w - 6)) + 'px';
    ctxEl.style.top = clamp(Math.round(y), minTop(), Math.max(minTop(), window.innerHeight - h - 6)) + 'px';
  }
  function closeCtx() {
    if (ctxEl) ctxEl.hidden = true;
    ctxId = null;
  }
  function ctxAct(act) {
    const id = ctxId;
    const it = id ? items[id] : null;
    closeCtx();
    if (!it) return;
    if (act === 'open') open(id);
    else if (act === 'pin') setPinned(id, !isPinned(id));
    else if (act === 'reset') { if (it.inTray) { /* 已在托盘：只清掉遗留坐标 */ const all = lsPos(); delete all[id]; savePos(all); } else resetPos(id); }
    else if (act === 'remove') { if (isOpen(id)) close(id); setEnabled(id, false); }
  }

  /* ---------------- 便捷模式面板 ---------------- */
  function ensurePanel() {
    if (panelEl) return panelEl;
    panelEl = document.getElementById('fab-panel');
    if (!panelEl) return null;
    if (!panelEl._fabBound) {
      panelEl._fabBound = true;
      const x = panelEl.querySelector('#fab-panel-close');
      if (x) x.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); togglePanel(false); });
      const list = panelEl.querySelector('#fab-panel-list');
      if (list) list.addEventListener('change', e => {
        const cb = e.target && e.target.closest ? e.target.closest('input[data-fab-opt]') : null;
        if (!cb) return;
        setEnabled(cb.dataset.fabOpt, !!cb.checked);
      });
      const rst = panelEl.querySelector('#fab-tray-reset');
      if (rst) rst.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        trayPos = defaultTrayPos();
        if (trayEl) { relayoutTray(); applyTrayPos(); }
        saveTray();
      });
      const prst = panelEl.querySelector('#fab-pie-reset');
      if (prst) prst.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        if (pieEl) resetPiePos();
        else { pieState.x = null; pieState.y = null; pieSave(); }
      });
      const mTray = panelEl.querySelector('#fab-mode-tray');
      if (mTray) mTray.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); setPieMode(false); });
      const mPie = panelEl.querySelector('#fab-mode-pie');
      if (mPie) mPie.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); setPieMode(true); });
    }
    buildPanelList();
    return panelEl;
  }
  function buildPanelList() {
    const host = panelEl && panelEl.querySelector('#fab-panel-list');
    if (!host || host.children.length) return;
    CATALOG.forEach(c => {
      const row = document.createElement('label');
      row.className = 'fab-opt';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.dataset.fabOpt = c.id;
      cb.checked = isEnabled(c.id);
      const ico = document.createElement('span');
      ico.className = 'fab-opt-ico';
      ico.setAttribute('aria-hidden', 'true');
      ico.innerHTML = c.icon;
      const lbl = document.createElement('span');
      lbl.className = 'fab-opt-lbl';
      setLabel(lbl, c.zh);
      row.appendChild(cb);
      row.appendChild(ico);
      row.appendChild(lbl);
      host.appendChild(row);
    });
  }
  function syncPanelChecks() {
    if (!panelEl) return;
    const rows = panelEl.querySelectorAll('input[data-fab-opt]');
    for (let i = 0; i < rows.length; i++) {
      const want = isEnabled(rows[i].dataset.fabOpt);
      if (rows[i].checked !== want) rows[i].checked = want;
    }
  }
  function syncPanelMode() {
    if (!panelEl) return;
    const pieOn = !!pieState.on;
    const tp = panelEl.querySelector('#fab-mode-tray');
    const pp = panelEl.querySelector('#fab-mode-pie');
    if (tp) { tp.classList.toggle('active', !pieOn); tp.setAttribute('aria-pressed', !pieOn ? 'true' : 'false'); }
    if (pp) { pp.classList.toggle('active', pieOn); pp.setAttribute('aria-pressed', pieOn ? 'true' : 'false'); }
    const rst = panelEl.querySelector('#fab-tray-reset');
    if (rst) { rst.title = tr('重置托盘位置', 'Reset tray position'); rst.setAttribute('aria-label', rst.title); }
    const prst = panelEl.querySelector('#fab-pie-reset');
    if (prst) { prst.title = tr('重置轮盘位置', 'Reset pie menu position'); prst.setAttribute('aria-label', prst.title); }
    const info = panelEl.querySelector('#fab-hint-btn');
    if (info) {
      info.title = pieOn
        ? tr('拖动轮盘移动 · 右键轮盘固定 / 重置 / 删除', 'Drag pie menu · right-click: pin / reset / delete')
        : tr('勾选显示 · 拖动移动 · 右键固定 / 重置 / 删除', 'Tick to show · drag to move · right-click: pin / reset / delete');
      info.setAttribute('aria-label', info.title);
    }
    const hint = panelEl.querySelector('#fab-panel-hint');
    if (hint) hint.hidden = true;
  }
  function positionPanel() {
    if (!panelEl || panelEl.hidden) return;
    const btn = document.getElementById('tool-fab-mode');
    const r = btn ? btn.getBoundingClientRect() : null;
    const w = panelEl.offsetWidth || 272, h = panelEl.offsetHeight || 300;
    const vw = window.innerWidth, vh = window.innerHeight;
    const left = clamp(r ? r.left : 16, 8, Math.max(8, vw - w - 8));
    const top = clamp(r ? r.bottom + 8 : minTop() + 8, minTop(), Math.max(minTop(), vh - h - 8));
    panelEl.style.left = Math.round(left) + 'px';
    panelEl.style.top = Math.round(top) + 'px';
  }
  function togglePanel(open) {
    ensurePanel();
    if (!panelEl) return;
    const next = (typeof open === 'boolean') ? open : panelEl.hidden;
    if (!next) { panelEl.hidden = true; setToolBtnState(false); return; }
    buildPanelList();
    syncPanelChecks();
    syncPanelMode();
    panelEl.hidden = false;
    positionPanel();
    setToolBtnState(true);
  }
  function setToolBtnState(on) {
    const btn = document.getElementById('tool-fab-mode');
    if (!btn) return;
    btn.classList.toggle('open', !!on);
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
  }

  /* ---------------- 全局监听 / 初始化 ---------------- */
  function onDocPointerDown(e) {
    const t = e.target;
    if (ctxEl && !ctxEl.hidden) {
      if (!(t && t.closest && t.closest('#fab-ctx'))) closeCtx();
    }
    if (pieCtxEl && !pieCtxEl.hidden) {
      if (!(t && t.closest && t.closest('#fab-pie-ctx'))) closePieCtx();
    }
    if (panelEl && !panelEl.hidden) {
      if (!(t && t.closest && (t.closest('#fab-panel') || t.closest('#tool-fab-mode')))) togglePanel(false);
    }
  }
  function onDocKeyDown(e) {
    if (e.key !== 'Escape') return;
    if (ctxEl && !ctxEl.hidden) { e.stopPropagation(); closeCtx(); return; }
    if (pieCtxEl && !pieCtxEl.hidden) { e.stopPropagation(); closePieCtx(); return; }
    if (panelEl && !panelEl.hidden) { togglePanel(false); }
  }
  function onResize() {
    Object.keys(items).forEach(id => {
      const it = items[id];
      if (it.inTray || !it.pos) return;
      const p = clampPos(it.pos.left, it.pos.top);
      if (p.left !== it.pos.left || p.top !== it.pos.top) {
        it.pos = p;
        it.el.style.left = p.left + 'px';
        it.el.style.top = p.top + 'px';
      }
    });
    if (trayEl && !trayEl.hidden) applyTrayPos();
    if (pieEl && !pieEl.hidden) applyPiePos();
    if (panelEl && !panelEl.hidden) positionPanel();
    if (ctxEl && !ctxEl.hidden) closeCtx();
    if (pieCtxEl && !pieCtxEl.hidden) closePieCtx();
  }
  function bindToolBtn() {
    const btn = document.getElementById('tool-fab-mode');
    if (!btn || btn._fabBound) return;
    btn._fabBound = true;
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      togglePanel();
    });
  }

  function init() {
    if (inited) return;
    inited = true;
    ensureTray();
    const tp = lsGet(LS_TRAY);
    trayPos = (Number.isFinite(tp.left) && Number.isFinite(tp.bottom)) ? { left: tp.left, bottom: tp.bottom } : null;
    pieLoad();
    if (pieState.on) ensurePie();
    ensurePanel();
    ensureCtx();
    ensurePieCtx();
    bindToolBtn();
    document.addEventListener('pointerdown', onDocPointerDown, true);
    document.addEventListener('keydown', onDocKeyDown, true);
    document.addEventListener('selectionchange', onDocSelectionChange);
    window.addEventListener('resize', onResize);
    window.addEventListener('skw-fabbox-config-change', onFabConfigChange);
    // 按勾选状态建好默认小方块（add / rt 会由各自模块的 attach 再合并 opts）
    CATALOG.forEach(c => { if (isEnabled(c.id) && !items[c.id] && BRIDGES[c.id]) attach(c.id, bridgeOpts(c.id)); });
    syncPanelChecks();
    syncPanelMode();
    relayoutDock();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  SKW.FabBox = {
    attach: attach, sync: sync, syncAll: syncAll, toggle: toggle, open: open, close: close,
    isOpen: isOpen, el: el, rect: rect, setPos: setPos, setEnabled: setEnabled, isEnabled: isEnabled,
    setPinned: setPinned, isPinned: isPinned, resetPos: resetPos,
    togglePanel: togglePanel, openPanel: () => togglePanel(true), closePanel: () => togglePanel(false),
    tray: () => trayEl, pie: () => pieEl, setPieMode: setPieMode, isPieMode: () => !!pieState.on,
    SIZE: SIZE, GAP: GAP, CATALOG: CATALOG, _items: items
  };
})();
