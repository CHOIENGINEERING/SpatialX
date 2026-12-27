/* SpatialX · canvasshow.js
 * SKW.CanvasShow — Tool → 画布展示 / 风格设定：
 *   A) 我的自定义（颜色 / 边框 / 不透明度 / 宽高 / 内边距 → 保存并命名「我的预设」，右键 / ⋯ 重命名、删除、套用）
 *   B) 风格预设（白底工程风 / 深色极简 / 纯黑霓虹 / 手绘便签 / 论文插图风 / 特效皮肤）
 * 预设锁定：special / lockColors 的特效皮肤接管配色 → 颜色类控件锁定禁用，仅宽高 / 圆角 / 内边距可调；
 *           点「切回原版 / 自定义」解除预设状态并解锁颜色。
 */
(function () {
  const SKW = window.SKW = window.SKW || {};
  const NS = () => SKW.NodeStyle;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- 极简线性 SVG 图标（统一 24 网格 / currentColor / 无 emoji） ----------
  const ICO = {
    canvas: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18"/>',
    fill: '<path d="M4 12l7-7 6 6-7 7z"/><path d="M9 7l6 6"/><path d="M19 14.2c1 1.6 1.8 2.9 1.8 3.8a1.8 1.8 0 0 1-3.6 0c0-.9.8-2.2 1.8-3.8z"/>',
    border: '<rect x="4" y="4" width="16" height="16" rx="2.5"/>',
    text: '<path d="M6 6h12"/><path d="M12 6v12"/><path d="M9 18h6"/>',
    width: '<path d="M4 12h16"/><path d="M7 9l-3 3 3 3"/><path d="M17 9l3 3-3 3"/>',
    height: '<path d="M12 4v16"/><path d="M9 7l3-3 3 3"/><path d="M9 17l3 3 3-3"/>',
    padX: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8.5 5v14"/><path d="M15.5 5v14"/>',
    padY: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 9.5h16"/><path d="M4 14.5h16"/>',
    opacity: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>',
    radius: '<path d="M5 19v-7a6 6 0 0 1 6-6h8"/>',
    borderW: '<path d="M4 7h16"/><path d="M4 12h16" stroke-width="2.6"/><path d="M4 17h16"/>',
    solid: '<path d="M4 12h16"/>',
    dashed: '<path d="M4 12h4M10 12h4M16 12h4"/>',
    dotted: '<path d="M5 12h.01M9 12h.01M13 12h.01M17 12h.01" stroke-width="2.6" stroke-linecap="round"/>',
    glow: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>',
    shadow: '<rect x="4" y="4" width="12" height="12" rx="2"/><path d="M8 20h10a2 2 0 0 0 2-2V8"/>',
    solid3d: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
    save: '<path d="M12 4v10"/><path d="M8 10l4 4 4-4"/><path d="M5 19h14"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    default: '<path d="M3 12a9 9 0 1 0 2.6-6.3L3 8"/><path d="M3 3v5h5"/>',
    reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 5v4h4"/>',
    apply: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    all: '<path d="M4 9l8-4 8 4-8 4z"/><path d="M4 14l8 4 8-4"/>',
    more: '<circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/>',
    rename: '<path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13 7l4 4"/>',
    delete: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    custom: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2"/><circle cx="8.5" cy="17" r="2"/>',
    preset: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    emboss: '<path d="M12 3l7 3.8-7 3.8-7-3.8L12 3z"/><path d="M5 12.2l7 3.8 7-3.8M5 16.2l7 3.8 7-3.8"/>',
    shX: '<path d="M4 12h16M17 8l4 4-4 4"/>',
    shY: '<path d="M12 4v16M8 17l4 4 4-4"/>',
    blur: '<circle cx="12" cy="12" r="3.4"/><path d="M12 3v2.6M12 18.4V21M3 12h2.6M18.4 12H21M5.4 5.4l1.9 1.9M16.7 16.7l1.9 1.9M18.6 5.4l-1.9 1.9M7.3 16.7l-1.9 1.9"/>',
    strength: '<path d="M12 3.5l2.4 5 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4L4.2 9.3l5.4-.8z"/>',
    glowSize: '<circle cx="12" cy="12" r="7.2" stroke-dasharray="2.5 2.5"/><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/>',
    depth: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
    texNone: '<circle cx="12" cy="12" r="7.5"/><path d="M6.7 17.3L17.3 6.7"/>',
    texDots: '<path d="M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01" stroke-width="2.8" stroke-linecap="round"/>',
    texGrid: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4v16M4 12h16"/>',
    texDiag: '<path d="M4 11l7-7M4 17l13-13M10 20l10-10"/>',
    texPaper: '<path d="M4 7.5h16M4 12h16M4 16.5h16"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>'
  };
  function ico(name) {
    return '<svg class="cs-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICO[name] || '') + '</svg>';
  }
  function ibtn(attrs, name, tip, cls) {
    return '<button type="button" class="cs-iconbtn' + (cls ? ' ' + cls : '') + '" ' + attrs +
      ' data-tip="' + esc(tip) + '" aria-label="' + esc(tip) + '">' + ico(name) + '</button>';
  }

  let panelEl = null;
  let tab = 'node';
  let ctxEl = null;
  let ctxPresetId = null;
  let renamingId = null;
  let selPresetId = null;   // 当前选中的预设（「全部套用」图标用，localStorage 持久）
  let namePopEl = null;     // 保存预设的小输入浮层
  let clearArmedAt = 0;     // 清空我的预设：两次点击确认
  const LS_SEL = 'skw_cs_selpreset_v1';
  function loadSel() {
    try { selPresetId = localStorage.getItem(LS_SEL) || null; } catch (e) { selPresetId = null; }
    if (selPresetId && NS() && NS().findPreset && !NS().findPreset(selPresetId)) selPresetId = null;
  }
  function saveSel() {
    try { if (selPresetId) localStorage.setItem(LS_SEL, selPresetId); else localStorage.removeItem(LS_SEL); } catch (e) { /* ignore */ }
  }

  // ---------- 面板停靠 / 浮动 / 几何持久化（与添加块、添加流程同款） ----------
  const LS_STATE = 'skw_cs_panel_v1';
  let csOpen = false;     // 面板是否打开（浮窗或停靠在顶部）
  let csDocked = false;   // 是否停靠在 #top-dock
  let csGeom = null;      // 浮动态几何（相对 #canvas-area 的 left/top/width/height）

  function nodes() { return (SKW.Store && SKW.Store.state.nodes) || []; }
  function targetNode() {
    const sel = (SKW.app && SKW.app.selectedNodeId) || null;
    if (sel) { const n = nodes().find(x => x.id === sel); if (n) return n; }
    const nsId = SKW.NodeStyle && SKW.NodeStyle.currentId && SKW.NodeStyle.currentId();
    if (nsId) { const n = nodes().find(x => x.id === nsId); if (n) return n; }
    return null;
  }
  function toast(msg) { if (SKW.app && SKW.app.toast) SKW.app.toast(msg, 2300); }
  function styleOf(node) { return (node && node.map && node.map.style && typeof node.map.style === 'object') ? node.map.style : {}; }
  function ensureSt(node) { node.map = node.map || {}; if (!node.map.style || typeof node.map.style !== 'object') node.map.style = {}; return node.map.style; }
  function geom(node) {
    if (SKW.FlowMap && SKW.FlowMap.geom) return SKW.FlowMap.geom(node);
    return { w: (node.map && node.map.w) || 220, h: (node.map && node.map.h) || 120 };
  }
  function skinOf(node) {
    if (SKW.NodeStyle && SKW.NodeStyle.skinState) return SKW.NodeStyle.skinState(node);
    return { id: null, preset: null, special: false, locked: false, mode: 'custom' };
  }

  // ---------- 预设卡片：上面图案（预览），下面名字 ----------
  function miniHTML(st) {
    st = st || {};
    const fill = st.grad ? String(st.grad) : (st.fill || '#ffffff');
    const bw = st.borderW === undefined ? 1 : Number(st.borderW);
    const bstyle = st.borderStyle || 'solid';
    const rad = st.radius === undefined ? 10 : Number(st.radius);
    const gc = st.border || st.text || '#22D3EE';
    const shParts = [];
    if (st.glow) shParts.push('0 0 ' + Math.max(4, Math.min(18, Number(st.glowSize) || 14)) + 'px ' + gc);
    if (st.shadow) shParts.push((Number(st.shX) || 0) + 'px ' + (Number(st.shY) || 0) + 'px ' + (Number(st.shBlur) || 0) + 'px rgba(0,0,0,' + (st.shAlpha === undefined ? 0.18 : Number(st.shAlpha)) + ')');
    else if (st.boxShadow) shParts.push(String(st.boxShadow));
    if (Number(st.depth) > 0) shParts.push(Number(st.depth) + 'px ' + Number(st.depth) + 'px 0 rgba(0,0,0,.35)');
    if (st.emboss) shParts.push('inset 0 1px 0 rgba(255,255,255,.55)');
    const sh = shParts.join(', ');
    const texMap = {
      dots: 'radial-gradient(rgba(127,127,127,.28) 1px, transparent 1.2px)',
      grid: 'linear-gradient(rgba(127,127,127,.22) 1px, transparent 1px), linear-gradient(90deg, rgba(127,127,127,.22) 1px, transparent 1px)',
      diag: 'repeating-linear-gradient(45deg, rgba(127,127,127,.2) 0 2px, transparent 2px 7px)',
      paper: 'repeating-linear-gradient(0deg, rgba(127,127,127,.14) 0 1px, transparent 1px 5px)'
    };
    const tex = texMap[st.texture] || '';
    let css = 'background:' + (fill || 'transparent') + ';';
    if (tex) {
      css += 'background-image:' + tex + (st.grad ? ', ' + fill : '') + ';';
      css += 'background-size:' + (st.texture === 'dots' ? '7px 7px' : (st.texture === 'grid' ? '10px 10px, 10px 10px' : (st.grad ? 'auto, auto' : 'auto'))) + ';';
    }
    css += 'border:' + (bw > 0 ? bw + 'px ' + bstyle + ' ' + (st.border || '#94A3B8') : '0 solid transparent') + ';';
    css += 'border-radius:' + Math.max(0, Math.min(20, rad)) + 'px;';
    if (sh) css += 'box-shadow:' + sh + ';';
    if (st.opacity !== undefined && st.opacity !== null && st.opacity !== '') css += 'opacity:' + Math.max(0.3, Math.min(1, Number(st.opacity))) + ';';
    const fontCss = st.font === 'hand' ? 'font-family:"Segoe Print","Comic Sans MS",cursive;' : (st.font === 'serif' ? 'font-family:Georgia,"Times New Roman",serif;' : '');
    const ns = NS();
    const txt = (st.textAuto === false && st.text)
      ? st.text
      : ((ns && ns.contrastText && st.fill) ? (ns.contrastText(st.fill) || '#111827') : '#111827');
    const head = st.innerTitle ? '<span class="cs-mini-head" style="background:' + esc(st.innerTitle) + '"></span>' : '';
    return '<div class="cs-mini" style="' + esc(css) + '">' + head +
      '<span class="cs-mini-txt" style="color:' + esc(txt) + ';' + fontCss + '">Aa 方块</span></div>';
  }

  function cardHTML(p, isUser, curId) {
    const special = !!(p.special || p.lockColors);
    const active = curId && curId === p.id;
    const nameHTML = (isUser && renamingId === p.id)
      ? '<input class="cs-rename-input" data-cs-rename="' + esc(p.id) + '" value="' + esc(p.name) + '" maxlength="24" autocomplete="off">'
      : '';
    return '<div class="cs-card' + (isUser ? ' user' : '') + (special ? ' special' : '') + (active ? ' active' : '') +
      '" data-cs-preset="' + esc(p.id) + '" data-special="' + (special ? '1' : '0') + '" data-tip="' + esc(p.name) + '">' +
      '<div class="cs-thumb">' + miniHTML(p.node) + (special ? '<span class="cs-badge">特效</span>' : '') +
      '<span class="cs-acts">' +
        (isUser ? ibtn('data-cs-ren="' + esc(p.id) + '"', 'rename', '重命名 · Rename') +
                  ibtn('data-cs-del="' + esc(p.id) + '"', 'delete', '删除 · Delete', 'danger') : '') +
        ibtn('data-cs-all="' + esc(p.id) + '"', 'all', '全部套用 · Apply all') +
      '</span>' +
      '</div>' + nameHTML + '</div>';
  }

  // ---------- 控件（纯图标 + hover tooltip，按 颜色 / 尺寸 / 效果 / 预设 分组） ----------
  function colorRow(f, icon, tip) {
    return '<div class="cs-ctl cs-colorctl">' +
      '<span class="cs-ico" data-tip="' + esc(tip) + '">' + ico(icon) + '</span>' +
      '<button type="button" class="cs-swbtn" data-cs-swatch="' + f + '" data-tip="' + esc(tip) + ' · 色轮 / Wheel" aria-label="' + esc(tip) + '">' +
        '<span class="cs-swdot"></span>' + ico('custom') + '</button>' +
      '</div>';
  }
  function numCtl(f, icon, tip) {
    const mm = f === 'w' ? 'min="120" max="1600"' : (f === 'h' ? 'min="60" max="1200"' : (f === 'padX' ? 'min="0" max="64"' : 'min="0" max="48"'));
    return '<label class="cs-ctl cs-numctl" data-tip="' + esc(tip) + '">' +
      '<span class="cs-ico">' + ico(icon) + '</span>' +
      '<input type="number" data-cs-num="' + f + '" ' + mm + ' step="1" aria-label="' + esc(tip) + '"></label>';
  }
  // ---------- 滑块：统一显示 -100~100 / 0~100（0 居中或 0 为最小值），存储仍用原 px / 比例 ----------
  const RANGE = {
    opacity: { min: 0.2, max: 1, dMin: 0, dMax: 100 },
    radius: { min: 0, max: 48, dMin: 0, dMax: 100 },
    borderW: { min: 0, max: 8, dMin: 0, dMax: 100 },
    shX: { min: -24, max: 24, dMin: -100, dMax: 100 },
    shY: { min: -24, max: 24, dMin: -100, dMax: 100 },
    shBlur: { min: 0, max: 40, dMin: 0, dMax: 100 },
    shAlpha: { min: 0, max: 1, dMin: 0, dMax: 100 },
    glowSize: { min: 0, max: 36, dMin: 0, dMax: 100 },
    depth: { min: 0, max: 16, dMin: 0, dMax: 100 }
  };
  function rawToDisp(f, raw) {
    const r = RANGE[f]; if (!r) return raw;
    let v = Number(raw); if (!isFinite(v)) v = r.min;
    v = Math.max(r.min, Math.min(r.max, v));
    return Math.round(r.dMin + (v - r.min) / (r.max - r.min) * (r.dMax - r.dMin));
  }
  function dispToRaw(f, disp) {
    const r = RANGE[f]; if (!r) return Number(disp);
    let d = Number(disp); if (!isFinite(d)) return r.min;
    d = Math.max(r.dMin, Math.min(r.dMax, d));
    const raw = r.min + (d - r.dMin) / (r.dMax - r.dMin) * (r.max - r.min);
    if (f === 'shAlpha') return Math.round(raw * 100) / 100;
    if (f === 'opacity') return Math.round(raw * 1000) / 1000;
    if (f === 'radius' || f === 'borderW') return Math.round(raw * 10) / 10;
    return Math.round(raw);
  }
  // 可搜索 / 可添加的特效参数组（不常驻：用户添加或当前方块已启用时才展开）
  const FX_STORE = 'skw_cs_fx_added_v1';
  let addedFx = [];
  try { addedFx = JSON.parse(localStorage.getItem(FX_STORE) || '[]') || []; } catch (e) { addedFx = []; }
  if (!Array.isArray(addedFx)) addedFx = [];
  function saveAddedFx() { try { localStorage.setItem(FX_STORE, JSON.stringify(addedFx)); } catch (e) { /* ignore */ } }
  const FX_GROUPS = [
    { key: 'shadow', icon: 'shadow', zh: '阴影', en: 'Shadow', kw: 'shadow 阴影 投影 柔和阴影',
      sliders: [['shX', 'shX', '阴影水平偏移（-100~100，0 居中） · Shadow X'],
                ['shY', 'shY', '阴影垂直偏移（-100~100，0 居中） · Shadow Y'],
                ['shBlur', 'blur', '阴影模糊（0~100） · Shadow blur'],
                ['shAlpha', 'strength', '阴影强度（0~100） · Shadow strength']] },
    { key: 'glow', icon: 'glow', zh: '发光', en: 'Glow', kw: 'glow 发光 外发光 霓虹',
      sliders: [['glowSize', 'glowSize', '发光范围（0~100） · Glow size']] },
    { key: 'solid3d', icon: 'solid3d', zh: '立体', en: '3D depth', kw: '3d 立体 厚度 depth 立体偏移',
      sliders: [['depth', 'depth', '3D 立体厚度（0~100） · 3D depth']] },
    { key: 'emboss', icon: 'emboss', zh: '浮雕', en: 'Emboss', kw: 'emboss 浮雕 凹凸 立体感', sliders: [] },
    { key: 'texture', icon: 'texDots', zh: '纹理', en: 'Texture', kw: 'texture 纹理 贴图 圆点 网格 斜纹 纸纹 pattern', sliders: [], textures: true }
  ];
  const FX_FIELD_GROUP = { shX: 'shadow', shY: 'shadow', shBlur: 'shadow', shAlpha: 'shadow', glowSize: 'glow', depth: 'solid3d' };
  let lastFxSig = '';
  function fxGroupOf(key) { return FX_GROUPS.find(g => g.key === key) || null; }
  function markAdded(key) {
    if (!key) return;
    if (addedFx.indexOf(key) < 0) { addedFx.push(key); saveAddedFx(); }
  }
  function fxActive(st, key) {
    st = st || {};
    const sh = String(st.boxShadow || '');
    const fx3d = (Number(st.depth) || 0) > 0 || /(?:^|\s)\d+px\s+\d+px\s+0(?:\s|$)/.test(sh);
    if (key === 'glow') return !!st.glow;
    if (key === 'shadow') return !!st.shadow || (!!sh && !fx3d);
    if (key === 'solid3d') return fx3d;
    if (key === 'emboss') return !!st.emboss;
    if (key === 'texture') return !!st.texture && st.texture !== 'none';
    return false;
  }

  function sliderCtl(f, icon, tip) {
    const r = RANGE[f];
    return '<div class="cs-ctl cs-sliderctl' + (r && r.dMin < 0 ? ' cs-signed' : '') + '">' +
      '<span class="cs-ico" data-tip="' + esc(tip) + '">' + ico(icon) + '</span>' +
      '<span class="cs-rngwrap" data-tip="' + esc(tip) + '"><input type="range" class="cs-rng" data-cs-range="' + f + '" min="' + r.dMin + '" max="' + r.dMax + '" step="1" aria-label="' + esc(tip) + '"></span>' +
      '<span class="cs-valwrap"><output data-cs-out="' + f + '" data-tip="双击直接输入数值 · Double-click to type">0</output>' +
      '<input type="text" class="cs-outinp" data-cs-outinp="' + f + '" inputmode="numeric" maxlength="5" hidden aria-label="' + esc(tip) + '"></span>' +
      '</div>';
  }
  function fxGroupHTML(g) {
    const head = '<div class="cs-fxg-head">' +
      '<span class="cs-ico" data-tip="' + esc(g.zh + ' · ' + g.en) + '">' + ico(g.icon) + '</span>' +
      '<span class="cs-fxg-name">' + g.zh + '</span>' +
      (g.textures ? '' : ibtn('data-cs-fx="' + g.key + '"', g.icon, '开关 · Toggle ' + g.en)) +
      ibtn('data-cs-fx-remove="' + g.key + '"', 'close', '移除 · Remove ' + g.en, 'cs-fxg-remove') +
      '</div>';
    let body = '';
    if (g.textures) {
      body = '<div class="cs-bstyle cs-textures">' +
        '<span class="cs-ico" data-tip="贴图纹理 · Texture">' + ico('texDots') + '</span>' +
        ibtn('data-cs-tex="none"', 'texNone', '无纹理 · None') +
        ibtn('data-cs-tex="dots"', 'texDots', '圆点纹理 · Dots') +
        ibtn('data-cs-tex="grid"', 'texGrid', '网格纹理 · Grid') +
        ibtn('data-cs-tex="diag"', 'texDiag', '斜纹纹理 · Diagonal') +
        ibtn('data-cs-tex="paper"', 'texPaper', '纸纹纹理 · Paper') +
        '</div>';
    }
    if (g.sliders && g.sliders.length) {
      body += '<div class="cs-sliders">' + g.sliders.map(s => sliderCtl(s[0], s[1], s[2])).join('') + '</div>';
    }
    return '<div class="cs-fxg" data-cs-fxg="' + g.key + '">' + head + body + '</div>';
  }
  function controlsHTML() {
    return '' +
      '<div class="cs-pane cs-custompage" data-cs-pane="custom">' +
      '<div class="cs-sec">' +
        '<div class="cs-sec-title">颜色</div>' +
        '<div class="cs-colors">' +
          colorRow('fill', 'fill', '填充色 · Fill') +
          colorRow('border', 'border', '边框色 · Border') +
          colorRow('text', 'text', '文字色 · Text') +
        '</div>' +
      '</div>' +
      '<div class="cs-sec">' +
        '<div class="cs-sec-title">尺寸与外观</div>' +
        '<div class="cs-numgrid">' +
          numCtl('w', 'width', '宽 · Width') +
          numCtl('h', 'height', '高 · Height') +
          numCtl('padX', 'padX', '内边距X · Padding X') +
          numCtl('padY', 'padY', '内边距Y · Padding Y') +
        '</div>' +
        '<div class="cs-sliders">' +
          sliderCtl('opacity', 'opacity', '不透明度（0~100） · Opacity') +
          sliderCtl('radius', 'radius', '圆角（0~100） · Corner radius') +
          sliderCtl('borderW', 'borderW', '边框粗细（0~100） · Border width') +
        '</div>' +
        '<div class="cs-bstyle">' +
          '<span class="cs-ico" data-tip="边框样式 · Border style">' + ico('border') + '</span>' +
          ibtn('data-cs-bstyle="solid"', 'solid', '实线 · Solid') +
          ibtn('data-cs-bstyle="dashed"', 'dashed', '虚线 · Dashed') +
          ibtn('data-cs-bstyle="dotted"', 'dotted', '点线 · Dotted') +
        '</div>' +
      '</div>' +
      '<div class="cs-sec cs-fxsec">' +
        '<div class="cs-sec-title cs-title-row"><span>特效</span>' +
          '<button type="button" id="cs-fx-add" class="cs-addfx" data-tip="搜索并添加特效或参数组 · Search &amp; add effects">' + ico('plus') + '<span>添加特效</span></button>' +
        '</div>' +
        '<div class="cs-fx-pop" id="cs-fx-pop" hidden>' +
          '<div class="cs-fx-search">' + ico('search') + '<input id="cs-fx-search" type="text" placeholder="搜索特效 · Search" autocomplete="off" aria-label="搜索特效"></div>' +
          '<div class="cs-fx-items" id="cs-fx-items"></div>' +
        '</div>' +
        '<div class="cs-fx-list" id="cs-fx-list"></div>' +
      '</div>' +
      '</div>' +
      '<div class="cs-pane cs-presetpage" data-cs-pane="preset" hidden>' +
        '<div class="cs-save-row cs-preset-actions">' +
          ibtn('id="cs-preset-save"', 'save', '保存当前方案为我的预设 · Save as my preset', 'primary') +
          ibtn('id="cs-apply-all"', 'all', '全部套用到当前 Flow · Apply to all') +
        '</div>' +
        '<div class="cs-subsec">' +
          '<div class="cs-sec-title cs-title-row">我的预设 · My presets' +
            '<button type="button" class="cs-iconbtn cs-clear-all" id="cs-clear-all" data-tip="清空我的预设 · Clear my presets" aria-label="清空我的预设">' + ico('delete') + '</button></div>' +
          '<div class="cs-grid" id="cs-user-list"></div>' +
        '</div>' +
        '<div class="cs-subsec">' +
          '<div class="cs-sec-title">内置风格预设 · Built-in</div>' +
          '<div class="cs-grid" id="cs-builtin-list"></div>' +
        '</div>' +
      '</div>';
  }

  function panelHTML() {
    return '' +
      '<div class="cs-head">' +
        '<div class="cs-tabs" role="tablist">' +
          '<button type="button" class="cs-tab active" data-cs-tab="node" role="tab" aria-selected="true">节点样式</button>' +
        '</div>' +
        '<div class="cs-head-txt"><div class="cs-sub" id="cs-target">未选中 · None</div></div>' +
        '<span class="cs-lockico" id="cs-lockbar" hidden data-tip="特效皮肤已接管配色，仅可调尺寸 · Effect skin locks colors">' + ico('lock') + '</span>' +
        ibtn('id="cs-close"', 'close', '关闭 · Close') +
      '</div>' +
      '<div class="cs-body">' + controlsHTML() + '</div>' +
      '<div class="cs-foot">' +
        ibtn('id="cs-reset"', 'undo', '切回原版 / 解锁配色 · Unlock colors') +
        ibtn('id="cs-default"', 'default', '恢复默认 · Restore default') +
      '</div>' +
      '<div class="cs-resize" id="cs-resize" title="拖动调整大小" aria-hidden="true"></div>';
  }

  // ---------- 读写 ----------
  function repaint() {
    if (SKW.Canvas) {
      if (SKW.Canvas.renderNodes) SKW.Canvas.renderNodes();
      if (SKW.Canvas.renderLinks) SKW.Canvas.renderLinks();
    }
    sync();
    if (renamingId) renderLists();
    if (SKW.NodeStyle && SKW.NodeStyle.syncPanel && SKW.NodeStyle.isOpen && SKW.NodeStyle.isOpen()) SKW.NodeStyle.syncPanel();
    if (SKW.app && SKW.app.persist) SKW.app.persist();
  }

  function setColor(f, hex) {
    const node = targetNode(); if (!node) return;
    if (skinOf(node).locked) { toast('特效皮肤已接管配色，仅可调尺寸 / 大小；先点「切回原版 / 自定义」'); sync(); return; }
    const h = NS().hexOf(hex); if (!h) return;
    const st = ensureSt(node);
    st[f] = h;
    if (f === 'text') st.textAuto = false;
    if (f === 'fill' && st.textAuto !== false) delete st.text;
    repaint();
  }
  function setRange(f, v) {
    const node = targetNode(); if (!node) return;
    let nv = Number(v); if (!isFinite(nv)) return;
    if (f === 'w' || f === 'h') {
      node.map = node.map || {};
      node.map[f] = Math.max(f === 'w' ? 120 : 60, Math.round(nv));
    } else {
      const locked = skinOf(node).locked;
      if (locked && f !== 'opacity' && f !== 'radius') { sync(); return; }
      const st = ensureSt(node);
      if (f === 'borderW') st[f] = Math.round(Math.max(0, Math.min(8, nv)) * 10) / 10;
      else if (f === 'opacity') st[f] = Math.round(Math.max(0.2, Math.min(1, nv)) * 1000) / 1000;
      else if (f === 'radius') st[f] = Math.round(Math.max(0, Math.min(48, nv)) * 10) / 10;
      else if (f === 'shX' || f === 'shY') st[f] = Math.max(-24, Math.min(24, Math.round(nv)));
      else if (f === 'shBlur') st[f] = Math.max(0, Math.min(40, Math.round(nv)));
      else if (f === 'shAlpha') st[f] = Math.max(0, Math.min(1, nv));
      else if (f === 'glowSize') st[f] = Math.max(0, Math.min(36, Math.round(nv)));
      else if (f === 'depth') st[f] = Math.max(0, Math.min(16, Math.round(nv)));
      else st[f] = nv;
      // 调阴影参数自动打开阴影（覆盖旧的字符串阴影，改用结构化参数）
      if (f === 'shX' || f === 'shY' || f === 'shBlur' || f === 'shAlpha') { st.shadow = true; delete st.boxShadow; }
      if (f === 'depth' && Number(st.depth) > 0) delete st.boxShadow;
      if (f === 'glowSize' && Number(st.glowSize) > 0) st.glow = true;
      if (FX_FIELD_GROUP[f]) markAdded(FX_FIELD_GROUP[f]);
    }
    repaint();
  }
  function setNum(f, v) {
    const node = targetNode(); if (!node) return;
    let nv = Number(v); if (!isFinite(nv)) return;
    if (f === 'w' || f === 'h') { node.map = node.map || {}; node.map[f] = Math.max(f === 'w' ? 120 : 60, Math.round(nv)); }
    else {
      const st = ensureSt(node);
      if (f === 'padX') st[f] = Math.max(0, Math.min(64, Math.round(nv)));
      else if (f === 'padY') st[f] = Math.max(0, Math.min(48, Math.round(nv)));
      else st[f] = Math.round(nv);
    }
    repaint();
  }
  function setSelect(f, v) {
    const node = targetNode(); if (!node) return;
    if (skinOf(node).locked) { sync(); return; }
    ensureSt(node)[f] = v;
    repaint();
  }
  function toggleFx(f) {
    const node = targetNode(); if (!node) return;
    if (skinOf(node).locked) { sync(); return; }
    markAdded(f === 'solid3d' ? 'solid3d' : f);
    const st = ensureSt(node);
    const sh = String(st.boxShadow || '');
    const is3d = /(?:^|\s)\d+px\s+\d+px\s+0(?:\s|$)/.test(sh);
    if (f === 'glow') st.glow = !st.glow;
    else if (f === 'shadow') {
      const on = !!st.shadow || (!!sh && !is3d);
      if (on) { delete st.shadow; delete st.boxShadow; }
      else {
        st.shadow = true;
        if (st.shX === undefined) st.shX = 2;
        if (st.shY === undefined) st.shY = 6;
        if (st.shBlur === undefined) st.shBlur = 16;
        if (st.shAlpha === undefined) st.shAlpha = 0.18;
        delete st.boxShadow;
      }
    } else if (f === 'solid3d') {
      const on = (Number(st.depth) || 0) > 0 || is3d;
      if (on) { st.depth = 0; if (is3d) delete st.boxShadow; }
      else { st.depth = 4; delete st.boxShadow; }
    } else if (f === 'emboss') st.emboss = !!st.emboss ? false : true;
    repaint();
  }
  // ---------- 特效参数组：可搜索添加 / 移除（不常驻一大堆） ----------
  function fxVisible() {
    const node = targetNode();
    const st = node ? styleOf(node) : {};
    const keys = [];
    FX_GROUPS.forEach(g => { if (addedFx.indexOf(g.key) >= 0 || fxActive(st, g.key)) keys.push(g.key); });
    return keys;
  }
  function renderFxList() {
    if (!panelEl) return;
    const list = panelEl.querySelector('#cs-fx-list');
    if (!list) return;
    const keys = fxVisible();
    const sig = keys.join(',');
    if (sig === lastFxSig) return;
    lastFxSig = sig;
    list.innerHTML = keys.map(k => fxGroupHTML(fxGroupOf(k))).join('');
  }
  function renderFxItems(q) {
    const box = panelEl && panelEl.querySelector('#cs-fx-items');
    if (!box) return;
    const s = String(q || '').trim().toLowerCase();
    const list = FX_GROUPS.filter(g => !s || (g.zh + ' ' + g.en + ' ' + g.key + ' ' + g.kw).toLowerCase().indexOf(s) >= 0);
    box.innerHTML = list.length
      ? list.map(g => '<button type="button" class="cs-fx-item" data-cs-fx-add="' + g.key + '">' + ico(g.icon) +
          '<span class="cs-fxi-zh">' + g.zh + '</span><span class="cs-fxi-en">' + g.en + '</span>' +
          '<span class="cs-fxi-plus">+</span></button>').join('')
      : '<div class="cs-fx-noresult">无匹配 · No match</div>';
  }
  function toggleFxPop(open) {
    if (!panelEl) return;
    const pop = panelEl.querySelector('#cs-fx-pop');
    const btn = panelEl.querySelector('#cs-fx-add');
    if (!pop) return;
    if (open === undefined) open = pop.hidden;
    pop.hidden = !open;
    if (btn) btn.classList.toggle('active', open);
    if (open) {
      const s = panelEl.querySelector('#cs-fx-search');
      if (s) {
        s.value = '';
        renderFxItems('');
        setTimeout(() => { try { s.focus(); } catch (e) { /* ignore */ } }, 0);
      }
    }
  }
  function closeFxPop() { toggleFxPop(false); }
  function addFxGroup(key) {
    const node = targetNode();
    if (!node) { toast('先在画布上选中一个方块'); return; }
    if (skinOf(node).locked) { toast('特效皮肤已接管配色，仅可调尺寸 / 大小；先点「切回原版 / 自定义」'); return; }
    const g = fxGroupOf(key); if (!g) return;
    markAdded(key);
    const st = styleOf(node);
    if (key === 'texture') {
      if (!st.texture || st.texture === 'none') setSelect('texture', 'dots');
      else { lastFxSig = ''; sync(); }
    } else if (!fxActive(st, key)) {
      toggleFx(key);
    } else { lastFxSig = ''; sync(); }
    closeFxPop();
  }
  function removeFxGroup(key) {
    const node = targetNode(); if (!node) return;
    if (skinOf(node).locked) return;
    const st = styleOf(node);
    const wasActive = fxActive(st, key);
    addedFx = addedFx.filter(k => k !== key);
    saveAddedFx();
    if (key === 'texture') {
      if (wasActive) setSelect('texture', 'none');
    } else if (wasActive) {
      toggleFx(key);
    }
    lastFxSig = '';
    repaint();
  }
  function openOutEdit(out) {
    const f = out.dataset.csOut;
    const wrap = out.closest('.cs-valwrap'); if (!wrap) return;
    const inp = wrap.querySelector('[data-cs-outinp="' + f + '"]'); if (!inp) return;
    inp.value = String(out.textContent || '').trim();
    inp.hidden = false;
    out.hidden = true;
    inp.focus();
    try { inp.select(); } catch (e) { /* ignore */ }
  }
  function closeOutEdit(inp, commit) {
    if (!inp || inp.hidden) return;
    const f = inp.dataset.csOutinp;
    const wrap = inp.closest('.cs-valwrap');
    const out = wrap && wrap.querySelector('[data-cs-out="' + f + '"]');
    inp.hidden = true;
    if (out) out.hidden = false;
    if (commit) {
      const d = Number(String(inp.value || '').trim());
      if (isFinite(d)) setRange(f, dispToRaw(f, d));
    }
    sync();
  }
  function openColorWheel(btn, f) {
    const node = targetNode(); if (!node) { toast('先在画布上选中一个方块'); return; }
    if (skinOf(node).locked) { toast('特效皮肤已接管配色，仅可调尺寸 / 大小；先点「切回原版 / 自定义」'); return; }
    if (!SKW.ColorWheel || !SKW.ColorWheel.open) return;
    const ns = NS();
    const cur = f === 'text'
      ? (ns && ns.hexOf(ns.effText(node)) || '#111827')
      : ((ns && ns.hexOf(styleOf(node)[f])) || '#ffffff');
    SKW.ColorWheel.open(btn, { value: cur, onChange: hex => setColor(f, hex) });
  }

  function syncTabs() {
    if (!panelEl) return;
    panelEl.querySelectorAll('[data-cs-tab]').forEach(b => {
      const on = b.dataset.csTab === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    panelEl.querySelectorAll('[data-cs-pane]').forEach(p => {
      const pane = p.dataset.csPane;
      p.hidden = pane !== 'custom' && pane !== 'preset';
    });
  }

  function renderLists() {
    if (!panelEl) return;
    const node = targetNode();
    const sk = node ? skinOf(node) : {};
    if (selPresetId && NS().findPreset && !NS().findPreset(selPresetId)) { selPresetId = null; saveSel(); }
    const curId = selPresetId || sk.id || null;
    const bl = panelEl.querySelector('#cs-builtin-list');
    if (bl) bl.innerHTML = NS().BUILTIN_PRESETS.map(p => cardHTML(p, false, curId)).join('');
    const ul = panelEl.querySelector('#cs-user-list');
    if (ul) {
      const ups = NS().loadUserPresets();
      ul.innerHTML = ups.length
        ? ups.map(p => cardHTML(p, true, curId)).join('')
        : '<div class="cs-empty">暂无预设 · No presets</div>';
    }
    if (renamingId) {
      const inp = panelEl.querySelector('[data-cs-rename="' + renamingId + '"]');
      if (inp) { inp.focus(); inp.select(); }
    }
  }

  function sync() {
    if (!panelEl || panelEl.hidden) return;
    const node = targetNode();
    const sk = node ? skinOf(node) : { preset: null, locked: false, mode: 'custom' };
    const locked = !!sk.locked;
    const ns = NS();
    panelEl.classList.toggle('cs-locked', locked);
    const lockbar = panelEl.querySelector('#cs-lockbar');
    if (lockbar) lockbar.hidden = !locked;
    const tgt = panelEl.querySelector('#cs-target');
    if (tgt) tgt.textContent = node ? (node.title || '未命名') : '未选中 · None';
    const reset = panelEl.querySelector('#cs-reset');
    if (reset) reset.disabled = !node || !sk.preset;
    const saveBtn = panelEl.querySelector('#cs-preset-save');
    if (saveBtn) saveBtn.disabled = !node;
    const allBtn = panelEl.querySelector('#cs-apply-all');
    if (allBtn) allBtn.disabled = !(selPresetId || (node && sk.id));
    const defBtn = panelEl.querySelector('#cs-default');
    if (defBtn) defBtn.disabled = !node;
    renderFxList();
    const addFxBtn = panelEl.querySelector('#cs-fx-add');
    if (addFxBtn) addFxBtn.disabled = locked || !node;
    panelEl.querySelectorAll('[data-cs-color],[data-cs-hex],[data-cs-swatch],[data-cs-bstyle],[data-cs-fx],[data-cs-fx-remove],[data-cs-tex],[data-cs-range="borderW"],[data-cs-range="shX"],[data-cs-range="shY"],[data-cs-range="shBlur"],[data-cs-range="shAlpha"],[data-cs-range="glowSize"],[data-cs-range="depth"]').forEach(el => { el.disabled = locked || !node; });

    const st = node ? styleOf(node) : {};
    const g = node ? geom(node) : { w: 220, h: 120 };
    ['fill', 'border', 'text'].forEach(f => {
      const btn = panelEl.querySelector('[data-cs-swatch="' + f + '"]');
      const v = f === 'text'
        ? (ns && ns.hexOf(ns.effText(node)) || '#111827')
        : (ns && ns.hexOf(st[f]) || '');
      if (btn) {
        const dot = btn.querySelector('.cs-swdot');
        if (dot) dot.style.background = v || '#ffffff';
        btn.dataset.hex = v || '';
      }
    });
    panelEl.querySelectorAll('[data-cs-range]').forEach(r => {
      const f = r.dataset.csRange;
      const rg = RANGE[f];
      let v;
      if (f === 'w') v = g.w; else if (f === 'h') v = g.h; else v = (st[f] === undefined ? ns.DEFAULTS[f] : st[f]);
      const disp = rg ? rawToDisp(f, v) : v;
      r.value = disp;
      if (rg) {
        const pct = (disp - rg.dMin) / (rg.dMax - rg.dMin) * 100;
        const zero = rg.dMin < 0 ? (0 - rg.dMin) / (rg.dMax - rg.dMin) * 100 : 0;
        r.style.setProperty('--cs-lo', Math.min(zero, pct).toFixed(2) + '%');
        r.style.setProperty('--cs-hi', Math.max(zero, pct).toFixed(2) + '%');
      }
      const out = panelEl.querySelector('[data-cs-out="' + f + '"]');
      if (out) out.textContent = disp;
    });
    panelEl.querySelectorAll('[data-cs-num]').forEach(n => {
      const f = n.dataset.csNum;
      let v;
      if (f === 'w') v = g.w; else if (f === 'h') v = g.h; else v = (st[f] === undefined ? ns.DEFAULTS[f] : st[f]);
      n.value = v;
    });
    const bs = panelEl.querySelector('[data-cs-select="borderStyle"]');
    if (bs) bs.value = st.borderStyle || 'solid';
    const curBs = st.borderStyle || 'solid';
    panelEl.querySelectorAll('[data-cs-bstyle]').forEach(b => b.classList.toggle('active', b.dataset.csBstyle === curBs));
    const sh = String(st.boxShadow || '');
    const fx3d = (Number(st.depth) || 0) > 0 || /(?:^|\s)\d+px\s+\d+px\s+0(?:\s|$)/.test(sh);
    const fxShadow = !!st.shadow || (!!sh && !fx3d);
    panelEl.querySelectorAll('[data-cs-fx]').forEach(b => {
      const f = b.dataset.csFx;
      const on = f === 'glow' ? !!st.glow
        : (f === 'shadow' ? fxShadow : (f === 'solid3d' ? fx3d : !!st.emboss));
      b.classList.toggle('active', on);
    });
    const curTex = st.texture || 'none';
    panelEl.querySelectorAll('[data-cs-tex]').forEach(b => b.classList.toggle('active', b.dataset.csTex === curTex));
  }

  // ---------- 操作 ----------
  function applyP(id, opts) {
    if (!NS()) return;
    NS().applyPreset(id, opts || {});
    refresh();
  }

  function doReset() {
    const node = targetNode();
    if (!node) { toast('先在画布上选中一个方块'); return; }
    const sk = skinOf(node);
    if (!sk.preset) { toast('当前已是自定义状态'); return; }
    NS().resetToCustom(node);
    refresh();
  }

  function autoPresetName() {
    const names = (NS() && NS().loadUserPresets ? NS().loadUserPresets() : []).map(p => String(p.name || ''));
    const en = !!(SKW.I18n && SKW.I18n.lang && SKW.I18n.lang() === 'en');
    const base = en ? 'Preset ' : '预设 ';
    let n = 1;
    while (names.indexOf(base + n) >= 0) n++;
    return base + n;
  }
  function closeNamePop() { if (namePopEl) namePopEl.hidden = true; }
  function ensureNamePop() {
    if (namePopEl) return namePopEl;
    const el = document.createElement('div');
    el.className = 'cs-namepop';
    el.id = 'cs-namepop';
    el.hidden = true;
    el.innerHTML = '<input id="cs-namepop-input" maxlength="24" placeholder="预设名称 · Preset name" autocomplete="off">' +
      '<button type="button" class="cs-iconbtn primary" id="cs-namepop-ok" data-tip="保存 · Save" aria-label="保存">' + ico('save') + '</button>';
    document.body.appendChild(el);
    el.addEventListener('pointerdown', e => e.stopPropagation());
    el.querySelector('#cs-namepop-ok').addEventListener('click', e => { e.preventDefault(); commitNamePop(); });
    el.querySelector('#cs-namepop-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); commitNamePop(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeNamePop(); }
    });
    document.addEventListener('pointerdown', e => {
      if (!el.hidden && !el.contains(e.target) && !(e.target.closest && e.target.closest('#cs-preset-save'))) closeNamePop();
    }, true);
    namePopEl = el;
    return el;
  }
  function openNamePop(anchor) {
    const node = targetNode();
    if (!node) { toast('先在画布上选中一个方块，再保存预设'); return; }
    if (skinOf(node).locked) { toast('特效皮肤已接管配色，先点 ↶ 切回原版再保存自己的预设'); return; }
    const el = ensureNamePop();
    const inp = el.querySelector('#cs-namepop-input');
    inp.value = autoPresetName();
    el.hidden = false;
    const r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 200, bottom: 200 };
    const left = Math.max(8, Math.min(window.innerWidth - 224, r.left - 4));
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(r.bottom + 6) + 'px';
    inp.focus(); inp.select();
  }
  function commitNamePop() {
    const el = namePopEl; if (!el || el.hidden) return;
    const inp = el.querySelector('#cs-namepop-input');
    const name = String(inp && inp.value || '').trim() || autoPresetName();
    closeNamePop();
    saveNamed(name);
  }
  function saveNamed(name) {
    const node = targetNode();
    if (!node) { toast('先在画布上选中一个方块，再保存预设'); return; }
    if (skinOf(node).locked) { toast('特效皮肤已接管配色，先点 ↶ 切回原版再保存自己的预设'); return; }
    const st = styleOf(node);
    const state = (SKW.Store && SKW.Store.state) || {};
    const link = SKW.app && SKW.app.selectedLinkId ? (state.links || []).find(l => l.id === SKW.app.selectedLinkId) : null;
    const linkStyle = link ? { edgeMode: link.edgeMode || 'default', edgeStyle: link.edgeStyle || {}, route: link.route || 'curve', arrow: link.arrow || 'end' } : null;
    if (!Object.keys(st).length && !linkStyle) { toast('先给方块调好颜色 / 边框 / 尺寸再保存'); return; }
    const g = geom(node);
    const style = Object.assign({}, st, { w: Math.round(g.w), h: Math.round(g.h) });
    const p = NS().saveUserPreset(name, style, linkStyle);
    if (!p) return;
    selPresetId = p.id; saveSel();
    toast('已保存我的预设「' + p.name + '」');
    renderLists(); sync();
  }
  function pickPreset(id) {
    if (!NS()) return;
    const p = NS().findPreset(id);
    if (!p) return;
    selPresetId = id; saveSel();
    const node = targetNode();
    const state = (SKW.Store && SKW.Store.state) || {};
    const link = SKW.app && SKW.app.selectedLinkId ? (state.links || []).find(l => l.id === SKW.app.selectedLinkId) : null;
    if (!node && !link) {
      renderLists(); sync();
      toast('已选中预设「' + p.name + '」：选中方块后点击可套用，或点「全部套用」图标');
      return;
    }
    applyP(id, { batch: false });
  }
  function applyAllSelected() {
    if (!NS()) return;
    let id = selPresetId;
    if (!id) { const n = targetNode(); if (n) id = skinOf(n).id || null; }
    const p = id ? NS().findPreset(id) : null;
    if (!p) { toast('先在下方点选一个预设，再点「全部套用」'); return; }
    selPresetId = id; saveSel();
    applyP(id, { batch: true });
  }
  function doDefault() {
    const node = targetNode();
    if (!node) { toast('先在画布上选中一个方块'); return; }
    if (node.map) { delete node.map.style; delete node.map.skinId; delete node.map.skinPrev; }
    renderLists(); repaint();
    toast('已恢复默认样式');
  }
  function deletePresetById(id) {
    if (!NS() || !id) return;
    const p = NS().findPreset(id);
    if (!p || p.builtin) return;
    NS().deleteUserPreset(id);
    if (selPresetId === id) { selPresetId = null; saveSel(); }
    renderLists(); sync();
  }
  function clearAllPresets(force) {
    if (!NS()) return;
    const ups = NS().loadUserPresets();
    if (!ups.length) { toast('还没有我的预设'); return; }
    const btn = panelEl && panelEl.querySelector('#cs-clear-all');
    if (!force) {
      const now = Date.now();
      if (now - clearArmedAt > 2500) {
        clearArmedAt = now;
        if (btn) { btn.classList.add('armed'); btn.setAttribute('data-tip', '再点一次确认清空 · Click again to clear'); }
        toast('再点一次清空我的预设');
        setTimeout(() => {
          if (Date.now() - clearArmedAt >= 2500) {
            clearArmedAt = 0;
            if (btn) { btn.classList.remove('armed'); btn.setAttribute('data-tip', '清空我的预设 · Clear my presets'); }
          }
        }, 2600);
        return;
      }
    }
    clearArmedAt = 0;
    if (btn) { btn.classList.remove('armed'); btn.setAttribute('data-tip', '清空我的预设 · Clear my presets'); }
    NS().clearUserPresets();
    if (selPresetId) { selPresetId = null; saveSel(); }
    renderLists(); sync();
  }

  function commitRename(inp) {
    if (!inp || !renamingId) return;
    const id = inp.dataset.csRename;
    if (id !== renamingId) return;
    const name = String(inp.value || '').trim();
    renamingId = null;
    if (name && NS().renameUserPreset(id, name)) toast('已重命名为「' + name + '」');
    renderLists(); sync();
  }

  function onInput(e) {
    const t = e.target;
    if (!t || !t.dataset) return;
    if (t.dataset.csColor) setColor(t.dataset.csColor, t.value);
    else if (t.dataset.csRange) setRange(t.dataset.csRange, t.value);
    else if (t.id === 'cs-fx-search') renderFxItems(t.value);
  }
  function onChange(e) {
    const t = e.target;
    if (!t || !t.dataset) return;
    if (t.dataset.csHex) setColor(t.dataset.csHex, t.value);
    else if (t.dataset.csNum) setNum(t.dataset.csNum, t.value);
    else if (t.dataset.csSelect) setSelect(t.dataset.csSelect, t.value);
  }

  function onClick(e) {
    const t = e.target;
    if (!t || !t.closest || !panelEl || !panelEl.contains(t)) return;
    const popEl = panelEl.querySelector('#cs-fx-pop');
    if (popEl && !popEl.hidden && !t.closest('#cs-fx-pop') && !t.closest('#cs-fx-add')) toggleFxPop(false);
    if (t.closest('#cs-fx-add')) { e.preventDefault(); e.stopPropagation(); toggleFxPop(); return; }
    const fxa = t.closest('[data-cs-fx-add]');
    if (fxa) { e.preventDefault(); e.stopPropagation(); addFxGroup(fxa.dataset.csFxAdd); return; }
    const fxr = t.closest('[data-cs-fx-remove]');
    if (fxr) { e.preventDefault(); e.stopPropagation(); removeFxGroup(fxr.dataset.csFxRemove); return; }
    if (t.closest('#cs-preset-save')) { e.preventDefault(); e.stopPropagation(); openNamePop(t.closest('#cs-preset-save')); return; }
    if (t.closest('#cs-apply-all')) { e.preventDefault(); e.stopPropagation(); applyAllSelected(); return; }
    if (t.closest('#cs-default')) { e.preventDefault(); e.stopPropagation(); doDefault(); return; }
    if (t.closest('#cs-clear-all')) { e.preventDefault(); e.stopPropagation(); clearAllPresets(false); return; }
    const ren = t.closest('[data-cs-ren]');
    if (ren) { e.preventDefault(); e.stopPropagation(); renamingId = ren.dataset.csRen; renderLists(); return; }
    const del = t.closest('[data-cs-del]');
    if (del) { e.preventDefault(); e.stopPropagation(); deletePresetById(del.dataset.csDel); return; }
    const more = t.closest('[data-cs-more]');
    if (more) { e.preventDefault(); e.stopPropagation(); openCtx(more.dataset.csMore, more); return; }
    const ap = t.closest('[data-cs-apply]');
    if (ap) { e.preventDefault(); e.stopPropagation(); selPresetId = ap.dataset.csApply; saveSel(); applyP(ap.dataset.csApply, { batch: false }); return; }
    const all = t.closest('[data-cs-all]');
    if (all) { e.preventDefault(); e.stopPropagation(); selPresetId = all.dataset.csAll; saveSel(); applyP(all.dataset.csAll, { batch: true }); return; }
    const swb = t.closest('[data-cs-swatch]');
    if (swb) { e.preventDefault(); e.stopPropagation(); openColorWheel(swb, swb.dataset.csSwatch); return; }
    const tx = t.closest('[data-cs-tex]');
    if (tx) {
      e.preventDefault();
      const node = targetNode();
      if (node && !skinOf(node).locked) { markAdded('texture'); setSelect('texture', tx.dataset.csTex); }
      return;
    }
    const bs = t.closest('[data-cs-bstyle]');
    if (bs) {
      e.preventDefault();
      const node = targetNode();
      if (node && !skinOf(node).locked) setSelect('borderStyle', bs.dataset.csBstyle);
      return;
    }
    const fx = t.closest('[data-cs-fx]');
    if (fx) { e.preventDefault(); toggleFx(fx.dataset.csFx); return; }
    const card = t.closest('.cs-card');
    if (card) { e.preventDefault(); pickPreset(card.dataset.csPreset); return; }
  }

  // ---------- 右键 / ⋯ 菜单 ----------
  function ensureCtx() {
    if (ctxEl) return ctxEl;
    const el = document.createElement('div');
    el.className = 'cs-ctx';
    el.id = 'cs-ctx';
    el.hidden = true;
    document.body.appendChild(el);
    el.addEventListener('pointerdown', e => e.stopPropagation());
    el.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-cs-ctx-act]');
      if (!b) return;
      e.preventDefault(); e.stopPropagation();
      doCtxAct(b.dataset.csCtxAct);
    });
    document.addEventListener('pointerdown', e => { if (!el.hidden && !el.contains(e.target)) el.hidden = true; }, true);
    bindTips(el);
    ctxEl = el;
    return el;
  }
  function openCtx(pid, anchor) {
    const p = NS() && NS().findPreset(pid);
    if (!p) return;
    const el = ensureCtx();
    ctxPresetId = pid;
    const isUser = !p.builtin;
    const hasUser = !!(NS().loadUserPresets && NS().loadUserPresets().length);
    el.innerHTML = ibtn('data-cs-ctx-act="apply"', 'apply', '套用到选中方块 · Apply') +
      ibtn('data-cs-ctx-act="all"', 'all', '全部套用 · Apply to all') +
      (isUser ? ibtn('data-cs-ctx-act="rename"', 'rename', '重命名 · Rename') +
        ibtn('data-cs-ctx-act="del"', 'delete', '删除 · Delete', 'danger') : '') +
      (hasUser ? ibtn('data-cs-ctx-act="clear"', 'delete', '清空我的预设 · Clear my presets', 'danger') : '');
    el.title = p.name;
    el.hidden = false;
    const r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 220, bottom: 220 };
    el.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - 190, r.left))) + 'px';
    el.style.top = Math.round(Math.max(8, Math.min(window.innerHeight - 140, r.bottom + 6))) + 'px';
  }
  function doCtxAct(act) {
    const id = ctxPresetId;
    if (ctxEl) ctxEl.hidden = true;
    if (!id) return;
    if (act === 'apply') { selPresetId = id; saveSel(); applyP(id, { batch: false }); }
    else if (act === 'all') { selPresetId = id; saveSel(); applyP(id, { batch: true }); }
    else if (act === 'rename') { const p = NS().findPreset(id); if (p && !p.builtin) { renamingId = id; renderLists(); } }
    else if (act === 'del') { deletePresetById(id); }
    else if (act === 'clear') { clearAllPresets(true); }
  }

  // ---------- 停靠 / 浮动 / 几何持久化 ----------
  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(LS_STATE) || 'null');
      if (!s || typeof s !== 'object') return;
      csOpen = !!s.open;
      csDocked = !!s.docked;
      const g = s.geom;
      if (g && Number.isFinite(g.left) && Number.isFinite(g.top) && Number.isFinite(g.width) && Number.isFinite(g.height)) csGeom = g;
    } catch (e) { /* ignore */ }
  }
  function saveState() {
    try { localStorage.setItem(LS_STATE, JSON.stringify({ open: csOpen, docked: csDocked, geom: csGeom })); } catch (e) { /* ignore */ }
  }
  function areaEl() { return document.getElementById('canvas-area'); }
  function clampGeom(g) {
    const a = areaEl();
    if (!a || !g) return g;
    const ar = a.getBoundingClientRect();
    const minW = 300, minH = 220;
    const maxW = Math.max(minW, Math.floor(ar.width - 16));
    const maxH = Math.max(minH, Math.floor(ar.height - 16));
    const w = Math.min(Math.max(Math.round(g.width || 344), minW), maxW);
    const h = Math.min(Math.max(Math.round(g.height || 420), minH), maxH);
    const left = Math.min(Math.max(Math.round(g.left), 4), Math.max(4, Math.floor(ar.width - w - 4)));
    const top = Math.min(Math.max(Math.round(g.top), 4), Math.max(4, Math.floor(ar.height - h - 4)));
    return { left, top, width: w, height: h };
  }
  function applyGeom(g) {
    if (!panelEl || !g) return;
    panelEl.style.left = g.left + 'px';
    panelEl.style.top = g.top + 'px';
    panelEl.style.width = g.width + 'px';
    panelEl.style.height = g.height + 'px';
    panelEl.style.right = 'auto';
    panelEl.style.bottom = 'auto';
  }
  function currentGeom() {
    const a = areaEl();
    if (!panelEl || !a) return csGeom;
    const ar = a.getBoundingClientRect(), r = panelEl.getBoundingClientRect();
    return { left: Math.round(r.left - ar.left), top: Math.round(r.top - ar.top), width: Math.round(r.width), height: Math.round(r.height) };
  }
  function clearInlineGeom() {
    if (!panelEl) return;
    panelEl.style.left = ''; panelEl.style.top = ''; panelEl.style.width = ''; panelEl.style.height = '';
    panelEl.style.right = ''; panelEl.style.bottom = '';
  }
  function refreshPanel() { syncTabs(); renderLists(); sync(); }

  // 由 SKW.TopDock._buildCsPane 调用：把整块 #cs-panel 搬进停靠 pane 的 body（加 is-docked 紧凑条样式）
  function mountDocked(paneBody) {
    if (!panelEl) init();
    if (!panelEl || !paneBody) return;
    csDocked = true; csOpen = true;
    clearInlineGeom();
    panelEl.hidden = false;
    panelEl.classList.remove('open');
    panelEl.classList.add('is-docked');
    panelEl.setAttribute('aria-hidden', 'false');
    if (panelEl.parentNode !== paneBody) paneBody.appendChild(panelEl);
    refreshPanel(); syncToolTab(); saveState();
    enterStyleDoc();
  }
  // 停靠 pane 被关闭（× / 收起全部 / 文档面板连带）：把面板搬回 #canvas-area；hide=true 表示关闭面板
  function onDockPaneClosed(hide) {
    const a = areaEl();
    if (!panelEl) return;
    panelEl.classList.remove('is-docked');
    panelEl.classList.remove('dragging');
    if (a && panelEl.parentNode !== a) a.appendChild(panelEl);
    csDocked = false;
    if (hide) {
      csOpen = false;
      panelEl.hidden = true;
      panelEl.classList.remove('open');
      panelEl.setAttribute('aria-hidden', 'true');
      exitStyleDoc();
    } else {
      csOpen = true;
      panelEl.hidden = false;
      panelEl.classList.remove('open');
      csGeom = clampGeom(csGeom || currentGeom());
      applyGeom(csGeom);
    }
    if (ctxEl) ctxEl.hidden = true;
    renamingId = null;
    syncToolTab(); saveState();
  }
  // 停靠抓手拖出停靠区 → 在松手位置恢复为浮动面板
  function undockToFloat(x, y) {
    const a = areaEl();
    if (!panelEl) return;
    panelEl.classList.remove('is-docked');
    panelEl.classList.remove('dragging');
    if (a && panelEl.parentNode !== a) a.appendChild(panelEl);
    csDocked = false; csOpen = true;
    panelEl.hidden = false;
    panelEl.classList.remove('open');
    panelEl.setAttribute('aria-hidden', 'false');
    const ar = a ? a.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    const base = csGeom || { width: 344, height: Math.min(520, Math.max(240, Math.round(ar.height - 40))) };
    const g = clampGeom({ left: (x || 0) - ar.left - 28, top: (y || 0) - ar.top - 14, width: base.width, height: base.height });
    csGeom = g; applyGeom(g);
    refreshPanel(); syncToolTab(); saveState();
  }

  // 进入样式模式时自动收起右侧文档面板（退出时若仍处于自动收起状态则恢复）
  let docAutoClosed = false;
  function enterStyleDoc() {
    if (docAutoClosed) return;
    const D = SKW.Doc;
    if (!D || D.panelClosed) return;
    if (D.els && D.els.panel && D.els.panel.classList.contains('closed')) return;
    docAutoClosed = true;
    D.panelClosed = true;
    if (D._savePanelState) D._savePanelState();
    if (D.exitMax) D.exitMax();
    if (SKW.TopDock && SKW.TopDock.closeDocTools) SKW.TopDock.closeDocTools();
    if (D.toggleAddDrawer) D.toggleAddDrawer(false);
    D.render();
  }
  function exitStyleDoc() {
    if (!docAutoClosed) return;
    docAutoClosed = false;
    const D = SKW.Doc;
    if (!D || !D.panelClosed) return;
    D.panelClosed = false;
    if (D._savePanelState) D._savePanelState();
    D.render();
  }
  // 手动关闭右侧文档（× 按钮）后：不再把文档面板当作“样式模式自动收起”，退出样式模式时不强行重开
  function onDocPanelClosed() { docAutoClosed = false; }
  // ---------- 面板开关 ----------
  function isOpen() { return !!(panelEl && !panelEl.hidden); }
  // 画布样式编辑模式：面板打开且（若停靠）停靠 pane 也处于展开状态
  function isStyleMode() {
    if (!isOpen()) return false;
    if (csDocked && SKW.TopDock && SKW.TopDock.isOpen && !SKW.TopDock.isOpen('cs')) return false;
    return true;
  }
  function syncToolTab() {
    const t = document.getElementById('nav-tool');
    if (!t) return;
    const menu = document.getElementById('tool-menu');
    t.classList.toggle('active', isOpen());
    t.setAttribute('aria-expanded', String(!!(menu && !menu.hidden)));
  }
  function open() {
    if (!panelEl) init();
    if (!panelEl) return;
    csOpen = true;
    if (csDocked) {
      panelEl.hidden = false;
      if (SKW.TopDock && SKW.TopDock.open && !(SKW.TopDock.isOpen && SKW.TopDock.isOpen('cs'))) SKW.TopDock.open('cs');
      refreshPanel(); syncToolTab(); saveState();
      enterStyleDoc();
      return;
    }
    panelEl.hidden = false;
    panelEl.classList.remove('is-docked');
    panelEl.classList.add('open');
    panelEl.setAttribute('aria-hidden', 'false');
    if (!csGeom) csGeom = currentGeom();
    csGeom = clampGeom(csGeom);
    applyGeom(csGeom);
    refreshPanel(); syncToolTab(); saveState();
    enterStyleDoc();
  }
  function close() {
    if (!panelEl) return;
    if (csDocked && SKW.TopDock && SKW.TopDock.isOpen && SKW.TopDock.isOpen('cs')) {
      csOpen = false;
      SKW.TopDock.close('cs', { hide: true });
      exitStyleDoc();
      return;
    }
    csOpen = false;
    panelEl.hidden = true;
    panelEl.classList.remove('open');
    panelEl.setAttribute('aria-hidden', 'true');
    hideTip();
    if (ctxEl) ctxEl.hidden = true;
    renamingId = null;
    syncToolTab(); saveState();
    exitStyleDoc();
  }
  function toggle() { if (isOpen()) close(); else open(); }
  function refresh() { if (!isOpen()) return; renderLists(); sync(); }
  function onCanvasRender() {
    if (!isOpen()) return;
    const ae = document.activeElement;
    if (ae && panelEl.contains(ae)) { sync(); return; }
    renderLists(); sync();
  }

  // ---------- 悬浮 tooltip：统一交给全局 SKW.Tip（同一套延迟 / 开关 / 样式），面板内 [data-tip] 自动生效 ----------
  function hideTip() { if (window.SKW && SKW.Tip && SKW.Tip.hide) SKW.Tip.hide(); }
  function bindTips(el) { /* 由 SKW.Tip 文档级指针委托统一渲染 */ }

  function init() {
    if (panelEl) return;
    const area = document.getElementById('canvas-area');
    if (!area) return;
    loadSel();
    panelEl = document.createElement('aside');
    panelEl.id = 'cs-panel';
    panelEl.className = 'cs-panel';
    panelEl.hidden = true;
    panelEl.setAttribute('aria-hidden', 'true');
    panelEl.setAttribute('aria-label', '画布展示 / 风格设定');
    panelEl.innerHTML = panelHTML();
    area.appendChild(panelEl);
    bindTips(panelEl);
    panelEl.addEventListener('pointerdown', e => e.stopPropagation());
    panelEl.addEventListener('wheel', e => e.stopPropagation(), { passive: true });

    panelEl.querySelector('#cs-close').addEventListener('click', close);
    panelEl.querySelector('#cs-reset').addEventListener('click', doReset);
    panelEl.querySelectorAll('[data-cs-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.csTab; syncTabs(); sync(); }));
    panelEl.addEventListener('input', onInput);
    panelEl.addEventListener('change', onChange);
    panelEl.addEventListener('click', onClick);
    panelEl.addEventListener('dblclick', e => {
      const out = e.target && e.target.closest && e.target.closest('[data-cs-out]');
      if (out && !out.hidden) { e.preventDefault(); openOutEdit(out); }
    });
    panelEl.addEventListener('contextmenu', e => {
      const card = e.target && e.target.closest && e.target.closest('.cs-card');
      if (!card) return;
      e.preventDefault();
      e.stopPropagation();
      openCtx(card.dataset.csPreset, card);
    });
    panelEl.addEventListener('keydown', e => {
      const edit = e.target && e.target.closest && e.target.closest('[data-cs-outinp]');
      if (edit) {
        if (e.key === 'Enter') { e.preventDefault(); closeOutEdit(edit, true); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeOutEdit(edit, false); }
        return;
      }
      const inp = e.target && e.target.closest && e.target.closest('[data-cs-rename]');
      if (!inp) return;
      if (e.key === 'Enter') { e.preventDefault(); commitRename(inp); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); renamingId = null; renderLists(); }
    });
    panelEl.addEventListener('focusout', e => {
      const edit = e.target && e.target.closest && e.target.closest('[data-cs-outinp]');
      if (edit) { closeOutEdit(edit, true); return; }
      const inp = e.target && e.target.closest && e.target.closest('[data-cs-rename]');
      if (inp) commitRename(inp);
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || e.defaultPrevented || !isOpen()) return;
      if (ctxEl && !ctxEl.hidden) { ctxEl.hidden = true; return; }
      const fxpop = panelEl.querySelector('#cs-fx-pop');
      if (fxpop && !fxpop.hidden) { toggleFxPop(false); return; }
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) && panelEl.contains(t)) return;
      close();
    });

    // 拖动标题栏移动（拖到顶部停靠区松手 → 停靠；否则停回原位）
    const headEl = panelEl.querySelector('.cs-head');
    if (headEl) {
      headEl.addEventListener('pointerdown', e => {
        if (e.button !== 0 || csDocked || panelEl.hidden) return;
        if (e.target.closest('button,input,select,textarea,a')) return;
        e.preventDefault();
        const a = areaEl();
        if (!a) return;
        const ar = a.getBoundingClientRect();
        const r = panelEl.getBoundingClientRect();
        const offX = e.clientX - r.left, offY = e.clientY - r.top;
        panelEl.classList.add('dragging');
        const td = SKW.TopDock;
        const onMove = ev => {
          const g = clampGeom({ left: ev.clientX - ar.left - offX, top: ev.clientY - ar.top - offY, width: r.width, height: r.height });
          applyGeom(g);
          if (td && td.updateDragPreview) td.updateDragPreview('cs', ev.clientX, ev.clientY);
        };
        const onUp = ev => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          panelEl.classList.remove('dragging');
          if (td && td.endDrag) {
            const docked = td.endDrag('cs', ev.clientX, ev.clientY);
            if (docked) { csOpen = true; saveState(); return; }
          }
          csGeom = clampGeom(currentGeom());
          applyGeom(csGeom);
          saveState();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    // 左下角拖拽缩放（右缘固定）
    const resizeEl = panelEl.querySelector('#cs-resize');
    if (resizeEl) {
      resizeEl.addEventListener('pointerdown', e => {
        if (e.button !== 0 || csDocked || panelEl.hidden) return;
        e.preventDefault();
        e.stopPropagation();
        const a = areaEl();
        if (!a) return;
        const ar = a.getBoundingClientRect();
        const r = panelEl.getBoundingClientRect();
        const sx = e.clientX, sy = e.clientY;
        const sW = r.width, sH = r.height;
        const sLeft = r.left - ar.left, sTop = r.top - ar.top;
        const rightEdge = sLeft + sW;
        panelEl.classList.add('dragging');
        const onMove = ev => {
          const dx = ev.clientX - sx, dy = ev.clientY - sy;
          const minW = 300, minH = 220;
          let left = sLeft + dx;
          if (left < 4) left = 4;
          if (rightEdge - left < minW) left = rightEdge - minW;
          let w = rightEdge - left;
          let h = sH + dy;
          h = Math.min(Math.max(h, minH), Math.max(minH, ar.height - sTop - 4));
          const g = clampGeom({ left: left, top: sTop, width: w, height: h });
          applyGeom(g);
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          panelEl.classList.remove('dragging');
          csGeom = clampGeom(currentGeom());
          applyGeom(csGeom);
          saveState();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    window.addEventListener('resize', () => {
      if (!panelEl || panelEl.hidden || csDocked) return;
      csGeom = clampGeom(currentGeom());
      applyGeom(csGeom);
      saveState();
    });

    // 恢复持久化状态：停靠 → 重新停靠到顶部；浮动打开 → 按保存几何恢复
    loadState();
    if (csOpen) {
      setTimeout(() => {
        if (!csOpen) return;
        if (csDocked && SKW.TopDock && SKW.TopDock.open) { SKW.TopDock.open('cs'); return; }
        csDocked = false;
        open();
      }, 120);
    }
  }

  if (SKW.I18n && SKW.I18n.addDict) {
    SKW.I18n.addDict({
      '按住拖动面板；拖到顶部停靠区可停靠': 'Drag the header to move; drop on the top zone to dock',
      '拖动调整大小': 'Drag to resize',
      '松开即可把「画布展示」停靠到顶部（Home / Create 下方），多个面板纵向叠放': 'Release to dock "Canvas style" at the top (below Home / Create); multiple panels stack vertically',
      '「画布展示」已停靠到顶部（可拖动换序 / 拖出变为浮动）': '"Canvas style" docked at the top (drag grip to reorder / drag out to float)',
      '节点样式': 'Node style'
    });
  }

  init();
  SKW.CanvasShow = {
    init, open, close, toggle, refresh, isOpen, isStyleMode, sync, syncToolTab, onCanvasRender, targetNode, onDocPanelClosed,
    mountDocked, onDockPaneClosed, undockToFloat
  };
})();
