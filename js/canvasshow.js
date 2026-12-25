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

  let panelEl = null;
  let tab = 'custom';
  let ctxEl = null;
  let ctxPresetId = null;
  let renamingId = null;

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
    const sh = st.glow ? ('0 0 10px ' + (st.border || st.text || '#22D3EE')) : (st.boxShadow || '');
    let css = 'background:' + (fill || 'transparent') + ';';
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
      : '<div class="cs-card-name">' + esc(p.name) + '</div>';
    const title = special ? '特效皮肤：接管配色，仅可调尺寸 / 大小' : (isUser ? '我的预设：左键套用，右键 / ⋯ 管理' : '风格预设：套用后可继续改颜色 / 尺寸');
    return '<div class="cs-card' + (isUser ? ' user' : '') + (special ? ' special' : '') + (active ? ' active' : '') +
      '" data-cs-preset="' + esc(p.id) + '" data-special="' + (special ? '1' : '0') + '" title="' + esc(title) + '">' +
      '<div class="cs-thumb">' + miniHTML(p.node) + (special ? '<span class="cs-badge">特效</span>' : '') +
      '<span class="cs-acts"><button type="button" class="cs-mini-btn" data-cs-all="' + esc(p.id) + '" title="套用到当前 Flow 全部方块">全</button>' +
      '<button type="button" class="cs-mini-btn" data-cs-more="' + esc(p.id) + '" title="更多：套用 / 重命名 / 删除">⋯</button></span>' +
      '</div>' + nameHTML + '</div>';
  }

  // ---------- 我的自定义 控件 ----------
  function colorRow(f, label) {
    return '<label class="cs-colorrow"><span>' + label + '</span><span class="cs-colorwrap">' +
      '<input type="color" data-cs-color="' + f + '" value="#ffffff">' +
      '<input type="text" class="cs-hex" data-cs-hex="' + f + '" maxlength="7" placeholder="HEX" autocomplete="off"></span></label>';
  }
  function controlsHTML() {
    return '' +
      '<div class="cs-sec">' +
        '<div class="cs-sec-title">颜色</div>' +
        colorRow('fill', '填充色') + colorRow('border', '边框色') + colorRow('text', '文字色') +
      '</div>' +
      '<div class="cs-sec">' +
        '<div class="cs-sec-title">边框与圆角</div>' +
        '<div class="cs-grid2">' +
          '<label>边框粗细 <input type="range" data-cs-range="borderW" min="0" max="6" step="0.5"><output data-cs-out="borderW">1</output>px</label>' +
          '<label>圆角 <input type="range" data-cs-range="radius" min="0" max="32" step="1"><output data-cs-out="radius">12</output>px</label>' +
        '</div>' +
        '<label class="cs-colorrow"><span>边框样式</span><select data-cs-select="borderStyle">' +
          '<option value="solid">实线</option><option value="dashed">虚线</option><option value="dotted">点线</option></select></label>' +
      '</div>' +
      '<div class="cs-sec">' +
        '<div class="cs-sec-title">不透明度与尺寸</div>' +
        '<div class="cs-grid2">' +
          '<label>不透明度 <input type="range" data-cs-range="opacity" min="0.3" max="1" step="0.05"><output data-cs-out="opacity">1</output></label>' +
          '<label>宽 <input type="number" data-cs-num="w" min="120" max="900" step="1"></label>' +
          '<label>高 <input type="number" data-cs-num="h" min="60" max="800" step="1"></label>' +
          '<label>内边距X <input type="number" data-cs-num="padX" min="6" max="48" step="1"></label>' +
          '<label>内边距Y <input type="number" data-cs-num="padY" min="4" max="36" step="1"></label>' +
        '</div>' +
      '</div>' +
      '<div class="cs-sec cs-save">' +
        '<div class="cs-sec-title">保存为「我的预设」 <span class="cs-hint">保存当前选中方块的颜色 / 边框 / 尺寸</span></div>' +
        '<div class="cs-save-row"><input id="cs-preset-name" maxlength="24" placeholder="给这套设置起个名字…" autocomplete="off">' +
        '<button type="button" id="cs-preset-save" class="cs-btn primary">保存预设</button></div>' +
      '</div>';
  }

  function panelHTML() {
    return '' +
      '<div class="cs-head">' +
        '<div class="cs-head-txt"><div class="cs-title">画布展示 · 风格设定</div><div class="cs-sub" id="cs-target">未选中方块</div></div>' +
        '<button type="button" id="cs-close" class="ns-close" title="关闭（×）">×</button>' +
      '</div>' +
      '<div class="cs-state">' +
        '<div class="cs-state-txt" id="cs-state-txt">当前：自定义（自己设定）</div>' +
        '<button type="button" class="cs-btn" id="cs-reset" title="解除预设，回到原版 / 自定义并解锁颜色">切回原版 / 自定义</button>' +
      '</div>' +
      '<div class="cs-seg" role="tablist">' +
        '<button type="button" data-cs-tab="custom" class="active">我的自定义</button>' +
        '<button type="button" data-cs-tab="preset">风格预设</button>' +
      '</div>' +
      '<div class="cs-body">' +
        '<div class="cs-lockbar" id="cs-lockbar" hidden>🔒 特效皮肤已接管配色，仅可调尺寸 / 大小；点右上「切回原版 / 自定义」解锁颜色。</div>' +
        '<div class="cs-pane" data-cs-pane="custom">' +
          controlsHTML() +
          '<div class="cs-sec">' +
            '<div class="cs-sec-title">我的预设 <span class="cs-hint">点卡片套用 · 右键 / ⋯ 重命名、删除</span></div>' +
            '<div class="cs-grid" id="cs-user-list"></div>' +
          '</div>' +
        '</div>' +
        '<div class="cs-pane" data-cs-pane="preset" hidden>' +
          '<div class="cs-sec">' +
            '<div class="cs-sec-title">风格预设 <span class="cs-hint">上面图案 / 下面名字 · 点卡片套用到选中方块</span></div>' +
            '<div class="cs-grid" id="cs-builtin-list"></div>' +
          '</div>' +
          '<div class="cs-tip">普通配色预设（白底工程风 / 深色极简 / 纯黑霓虹 / 手绘便签 / 论文插图风）套用后仍可继续改颜色、边框、大小、内边距；标「特效」的皮肤接管配色，只可调尺寸 / 大小 / 圆角，点「切回原版 / 自定义」解锁。</div>' +
        '</div>' +
      '</div>';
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
      if (skinOf(node).locked && f === 'borderW') { sync(); return; }
      ensureSt(node)[f] = (f === 'borderW') ? Math.max(0, Math.min(6, nv)) : nv;
    }
    repaint();
  }
  function setNum(f, v) {
    const node = targetNode(); if (!node) return;
    let nv = Number(v); if (!isFinite(nv)) return;
    if (f === 'w' || f === 'h') { node.map = node.map || {}; node.map[f] = Math.max(f === 'w' ? 120 : 60, Math.round(nv)); }
    else {
      const st = ensureSt(node);
      st[f] = Math.max(f === 'padX' ? 6 : 4, Math.min(f === 'padX' ? 48 : 36, Math.round(nv)));
    }
    repaint();
  }
  function setSelect(f, v) {
    const node = targetNode(); if (!node) return;
    if (skinOf(node).locked) { sync(); return; }
    ensureSt(node)[f] = v;
    repaint();
  }

  function syncTabs() {
    if (!panelEl) return;
    panelEl.querySelectorAll('[data-cs-tab]').forEach(b => b.classList.toggle('active', b.dataset.csTab === tab));
    panelEl.querySelectorAll('[data-cs-pane]').forEach(p => { p.hidden = p.dataset.csPane !== tab; });
  }

  function renderLists() {
    if (!panelEl) return;
    const node = targetNode();
    const sk = node ? skinOf(node) : {};
    const curId = sk.id || null;
    const bl = panelEl.querySelector('#cs-builtin-list');
    if (bl) bl.innerHTML = NS().BUILTIN_PRESETS.map(p => cardHTML(p, false, curId)).join('');
    const ul = panelEl.querySelector('#cs-user-list');
    if (ul) {
      const ups = NS().loadUserPresets();
      ul.innerHTML = ups.length
        ? ups.map(p => cardHTML(p, true, curId)).join('')
        : '<div class="cs-empty">还没有我的预设：调好颜色 / 边框 / 尺寸后，在上面输入名字点「保存预设」。</div>';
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
    if (tgt) tgt.textContent = node ? ('「' + (node.title || '未命名') + '」') : '未选中方块（先在画布上选中一个方块）';
    const stTxt = panelEl.querySelector('#cs-state-txt');
    if (stTxt) {
      stTxt.textContent = !node ? '当前：未选中方块'
        : (sk.preset
          ? ('当前：' + (sk.special ? '特效皮肤' : '风格预设') + '「' + sk.preset.name + '」' + (sk.special ? '（配色已锁定，仅可调尺寸 / 大小）' : '（可继续改颜色 / 尺寸）'))
          : '当前：自定义（自己设定）');
    }
    const reset = panelEl.querySelector('#cs-reset');
    if (reset) reset.disabled = !node || !sk.preset;
    panelEl.querySelectorAll('[data-cs-color],[data-cs-hex],[data-cs-select],[data-cs-range="borderW"],#cs-preset-name,#cs-preset-save').forEach(el => { el.disabled = locked || !node; });

    const st = node ? styleOf(node) : {};
    const g = node ? geom(node) : { w: 220, h: 120 };
    ['fill', 'border', 'text'].forEach(f => {
      const c = panelEl.querySelector('[data-cs-color="' + f + '"]');
      const h = panelEl.querySelector('[data-cs-hex="' + f + '"]');
      let v = f === 'text'
        ? (ns && ns.hexOf(ns.effText(node)) || '#111827')
        : (ns && ns.hexOf(st[f]) || '');
      if (c) c.value = v || '#ffffff';
      if (h) h.value = (f === 'text' && st.textAuto !== false) ? '' : (st[f] || '');
    });
    panelEl.querySelectorAll('[data-cs-range]').forEach(r => {
      const f = r.dataset.csRange;
      let v;
      if (f === 'w') v = g.w; else if (f === 'h') v = g.h; else v = (st[f] === undefined ? ns.DEFAULTS[f] : st[f]);
      r.value = v;
      const out = panelEl.querySelector('[data-cs-out="' + f + '"]');
      if (out) out.textContent = (f === 'opacity') ? Number(v).toFixed(2) : v;
    });
    panelEl.querySelectorAll('[data-cs-num]').forEach(n => {
      const f = n.dataset.csNum;
      let v;
      if (f === 'w') v = g.w; else if (f === 'h') v = g.h; else v = (st[f] === undefined ? ns.DEFAULTS[f] : st[f]);
      n.value = v;
    });
    const bs = panelEl.querySelector('[data-cs-select="borderStyle"]');
    if (bs) bs.value = st.borderStyle || 'solid';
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

  function saveCurrent() {
    const node = targetNode();
    if (!node) { toast('先在画布上选中一个方块，再保存预设'); return; }
    if (skinOf(node).locked) { toast('特效皮肤已接管配色，先点「切回原版 / 自定义」再保存自己的预设'); return; }
    const inp = panelEl.querySelector('#cs-preset-name');
    const name = String(inp && inp.value || '').trim();
    if (!name) { toast('请先输入预设名称'); if (inp) inp.focus(); return; }
    const style = styleOf(node);
    const state = (SKW.Store && SKW.Store.state) || {};
    const link = SKW.app && SKW.app.selectedLinkId ? (state.links || []).find(l => l.id === SKW.app.selectedLinkId) : null;
    const linkStyle = link ? { edgeMode: link.edgeMode || 'default', edgeStyle: link.edgeStyle || {}, route: link.route || 'curve', arrow: link.arrow || 'end' } : null;
    if (!Object.keys(style).length && !linkStyle) { toast('先给方块调好颜色 / 边框 / 尺寸再保存'); return; }
    const p = NS().saveUserPreset(name, style, linkStyle);
    if (!p) return;
    if (inp) inp.value = '';
    toast('已保存我的预设「' + p.name + '」');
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
    if (t.closest('#cs-preset-save')) { e.preventDefault(); saveCurrent(); return; }
    const more = t.closest('[data-cs-more]');
    if (more) { e.preventDefault(); e.stopPropagation(); openCtx(more.dataset.csMore, more); return; }
    const all = t.closest('[data-cs-all]');
    if (all) { e.preventDefault(); e.stopPropagation(); applyP(all.dataset.csAll, { batch: true }); return; }
    const card = t.closest('.cs-card');
    if (card) { e.preventDefault(); applyP(card.dataset.csPreset, { batch: false }); return; }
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
    ctxEl = el;
    return el;
  }
  function openCtx(pid, anchor) {
    const p = NS() && NS().findPreset(pid);
    if (!p) return;
    const el = ensureCtx();
    ctxPresetId = pid;
    const isUser = !p.builtin;
    el.innerHTML = '<div class="cs-ctx-title">' + esc(p.name) + '</div>' +
      '<button type="button" data-cs-ctx-act="apply">套用到选中方块</button>' +
      '<button type="button" data-cs-ctx-act="all">套用到当前 Flow 全部</button>' +
      (isUser ? '<button type="button" data-cs-ctx-act="rename">重命名…</button><button type="button" data-cs-ctx-act="del" class="danger">删除</button>' : '');
    el.hidden = false;
    const r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 220, bottom: 220 };
    el.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - 190, r.left))) + 'px';
    el.style.top = Math.round(Math.max(8, Math.min(window.innerHeight - 140, r.bottom + 6))) + 'px';
  }
  function doCtxAct(act) {
    const id = ctxPresetId;
    if (ctxEl) ctxEl.hidden = true;
    if (!id) return;
    if (act === 'apply') applyP(id, { batch: false });
    else if (act === 'all') applyP(id, { batch: true });
    else if (act === 'rename') { renamingId = id; renderLists(); }
    else if (act === 'del') {
      const p = NS().findPreset(id);
      if (p && p.builtin) return;
      NS().deleteUserPreset(id);
      toast('已删除我的预设');
      renderLists(); sync();
    }
  }

  // ---------- 面板开关 ----------
  function isOpen() { return !!(panelEl && !panelEl.hidden); }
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
    panelEl.hidden = false;
    panelEl.classList.add('open');
    panelEl.setAttribute('aria-hidden', 'false');
    syncTabs(); renderLists(); sync(); syncToolTab();
  }
  function close() {
    if (!panelEl) return;
    panelEl.hidden = true;
    panelEl.classList.remove('open');
    panelEl.setAttribute('aria-hidden', 'true');
    if (ctxEl) ctxEl.hidden = true;
    renamingId = null;
    syncToolTab();
  }
  function toggle() { if (isOpen()) close(); else open(); }
  function refresh() { if (!isOpen()) return; renderLists(); sync(); }
  function onCanvasRender() {
    if (!isOpen()) return;
    const ae = document.activeElement;
    if (ae && panelEl.contains(ae)) { sync(); return; }
    renderLists(); sync();
  }

  function init() {
    if (panelEl) return;
    const area = document.getElementById('canvas-area');
    if (!area) return;
    panelEl = document.createElement('aside');
    panelEl.id = 'cs-panel';
    panelEl.className = 'cs-panel';
    panelEl.hidden = true;
    panelEl.setAttribute('aria-hidden', 'true');
    panelEl.setAttribute('aria-label', '画布展示 / 风格设定');
    panelEl.innerHTML = panelHTML();
    area.appendChild(panelEl);
    panelEl.addEventListener('pointerdown', e => e.stopPropagation());
    panelEl.addEventListener('wheel', e => e.stopPropagation(), { passive: true });

    panelEl.querySelector('#cs-close').addEventListener('click', close);
    panelEl.querySelector('#cs-reset').addEventListener('click', doReset);
    panelEl.querySelectorAll('[data-cs-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.csTab; syncTabs(); sync(); }));
    panelEl.addEventListener('input', onInput);
    panelEl.addEventListener('change', onChange);
    panelEl.addEventListener('click', onClick);
    panelEl.addEventListener('contextmenu', e => {
      const card = e.target && e.target.closest && e.target.closest('.cs-card');
      if (!card) return;
      e.preventDefault();
      e.stopPropagation();
      openCtx(card.dataset.csPreset, card);
    });
    panelEl.addEventListener('keydown', e => {
      const inp = e.target && e.target.closest && e.target.closest('[data-cs-rename]');
      if (!inp) return;
      if (e.key === 'Enter') { e.preventDefault(); commitRename(inp); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); renamingId = null; renderLists(); }
    });
    panelEl.addEventListener('focusout', e => {
      const inp = e.target && e.target.closest && e.target.closest('[data-cs-rename]');
      if (inp) commitRename(inp);
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || e.defaultPrevented || !isOpen()) return;
      if (ctxEl && !ctxEl.hidden) { ctxEl.hidden = true; return; }
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) && panelEl.contains(t)) return;
      close();
    });
  }

  init();
  SKW.CanvasShow = { init, open, close, toggle, refresh, isOpen, sync, syncToolTab, onCanvasRender, targetNode };
})();
