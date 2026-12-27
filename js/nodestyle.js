/* SpatialX · nodestyle.js
 * SKW.NodeStyle — 方块样式面板（颜色 / 内框 / 边框 / 尺寸）+ 连线颜色联动规则。
 * 数据：node.map.style（随 ws.nodes 持久化，按 Flow 隔离）；
 *       node.map.w / node.map.h 为几何尺寸；
 *       link.edgeMode ('default'|'source'|'target'|'custom') + link.edgeStyle {color,width,dash,labelColor}
 *       存在 ws.links 里（随 Flow 持久化）。
 */
(function () {
  const SKW = window.SKW = window.SKW || {};
  const U = SKW.U || {};

  const PALETTE = [
    { id: 'cat', label: '分类色', colors: [
      ['#2563EB', '蓝'], ['#0D9488', '青'], ['#16A34A', '绿'], ['#D97706', '琥珀'],
      ['#DC2626', '红'], ['#7C3AED', '紫'], ['#DB2777', '粉'], ['#475569', '石板灰']
    ] },
    { id: 'soft', label: '柔和色', colors: [
      ['#EFF6FF', '浅蓝'], ['#ECFEFF', '浅青'], ['#F0FDF4', '浅绿'], ['#FFFBEB', '浅琥珀'],
      ['#FEF2F2', '浅红'], ['#F5F3FF', '浅紫'], ['#FDF2F8', '浅粉'], ['#F8FAFC', '浅灰']
    ] },
    { id: 'eng', label: '工程标记色', colors: [
      ['#F97316', '安全橙'], ['#FACC15', '警示黄'], ['#64748B', '钢灰'], ['#1E3A8A', '蓝图蓝'],
      ['#15803D', '通过绿'], ['#B91C1C', '禁入红'], ['#0F766E', '水路青'], ['#111827', '墨黑']
    ] }
  ];

  const DEFAULTS = {
    fill: '', border: '', innerTitle: '', innerBody: '', innerFooter: '', text: '',
    borderW: 1, borderStyle: 'solid', radius: 12, opacity: 1, lightBg: false,
    padX: 14, padY: 10, textAuto: true, font: '', glow: false, glowSize: 14,
    shadow: false, shX: 2, shY: 6, shBlur: 16, shAlpha: 0.18,
    emboss: false, depth: 0, texture: 'none'
  };

  // ---------- 特效参数 → CSS（阴影偏移/模糊/强度、发光范围、浮雕、3D 厚度、贴图纹理） ----------
  function texLayer(t) {
    if (t === 'dots') return { img: 'radial-gradient(rgba(127,127,127,.28) 1.2px, transparent 1.4px)', size: '10px 10px' };
    if (t === 'grid') return { img: 'linear-gradient(rgba(127,127,127,.22) 1px, transparent 1px), linear-gradient(90deg, rgba(127,127,127,.22) 1px, transparent 1px)', size: '14px 14px, 14px 14px' };
    if (t === 'diag') return { img: 'repeating-linear-gradient(45deg, rgba(127,127,127,.2) 0 2px, transparent 2px 8px)', size: 'auto' };
    if (t === 'paper') return { img: 'repeating-linear-gradient(0deg, rgba(127,127,127,.14) 0 1px, transparent 1px 6px)', size: 'auto' };
    return null;
  }
  function fxCss(st, isSvg) {
    const n = (v, d) => { if (v === undefined || v === null || v === '') return d; const x = Number(v); return isFinite(x) ? x : d; };
    const gc = st.border || st.text || '#22D3EE';
    const gs = Math.max(0, n(st.glowSize, 14));
    const depth = Math.max(0, n(st.depth, 0));
    const structured = !!st.shadow;
    const legacy = !!st.boxShadow;
    const a = Math.max(0, Math.min(1, n(st.shAlpha, 0.18)));
    const sx = n(st.shX, 2), sy = n(st.shY, 6), sb = Math.max(0, n(st.shBlur, 16));
    if (isSvg) {
      const f = [];
      if (st.glow) f.push('drop-shadow(0 0 ' + Math.max(1, gs) + 'px ' + gc + ')');
      if (structured) f.push('drop-shadow(' + sx + 'px ' + sy + 'px ' + sb + 'px rgba(0,0,0,' + a + '))');
      else if (legacy) {
        const m = /(-?\d+(?:\.\d+)?)px\s+(-?\d+(?:\.\d+)?)px(?:\s+(-?\d+(?:\.\d+)?)px)?\s+(.+)/.exec(String(st.boxShadow));
        if (m) f.push('drop-shadow(' + m[1] + 'px ' + m[2] + 'px ' + (m[3] || '0') + 'px ' + m[4] + ')');
      }
      if (depth) f.push('drop-shadow(' + depth + 'px ' + depth + 'px 0 rgba(0,0,0,.32))');
      if (st.emboss) f.push('drop-shadow(0 1px 0 rgba(255,255,255,.45))');
      return { filter: f.join(' '), boxShadow: '' };
    }
    const parts = [];
    if (st.glow) parts.push('0 0 ' + Math.max(1, gs) + 'px ' + gc);
    if (structured) parts.push(sx + 'px ' + sy + 'px ' + sb + 'px rgba(0,0,0,' + a + ')');
    else if (legacy) parts.push(String(st.boxShadow));
    if (depth) parts.push(depth + 'px ' + depth + 'px 0 rgba(0,0,0,.35)');
    if (st.emboss) parts.push('inset 0 1px 0 rgba(255,255,255,.55)', 'inset 0 -2px 4px rgba(0,0,0,.18)');
    return { filter: '', boxShadow: parts.join(', ') };
  }

  // ---------- color helpers ----------
  function hexOf(v) { v = String(v || '').trim(); return /^#[0-9a-fA-F]{6}$/.test(v) ? v : (/^#[0-9a-fA-F]{3}$/.test(v) ? '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3] : ''); }
  function lum(hex) {
    hex = hexOf(hex); if (!hex) return 1;
    const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
    const f = c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function mixWhite(hex, a) {
    hex = hexOf(hex); if (!hex) return '';
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    const m = (c, w) => Math.round(c * (1 - a) + w * a);
    return '#' + [m(r, 255), m(g, 255), m(b, 255)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  function contrastText(fill) {
    const h = hexOf(fill); if (!h) return '';
    return lum(h) > 0.5 ? '#111827' : '#F8FAFC';
  }

  function styleOf(node) { return (node && node.map && node.map.style && typeof node.map.style === 'object') ? node.map.style : null; }
  function ensure(node) { node.map = node.map || {}; if (!styleOf(node)) node.map.style = {}; return node.map.style; }
  function nodeById(id) { return (SKW.Store && SKW.Store.state.nodes || []).find(n => n.id === id) || null; }

  function effText(node) {
    const st = styleOf(node) || {};
    if (st.textAuto !== false) {
      const fill = st.lightBg && st.fill ? mixWhite(st.fill, 0.84) : st.fill;
      return contrastText(fill) || '';
    }
    return st.text || '';
  }
  function effFill(st) { return st.lightBg && st.fill ? mixWhite(st.fill, 0.84) : (st.fill || ''); }

  // ---------- apply to a card ----------
  function applyCard(card, node) {
    if (!card || !node) return;
    card.querySelectorAll('.ns-layer, .ns-resize').forEach(e => e.remove());
    const st = styleOf(node);
    const svgPath = card.querySelector('.node-shape-svg path');
    const isSvg = !!svgPath;
    const active = !!(panelEl && panelNodeId === node.id && panelEl.classList.contains('open'));
    if (st) {
      const fill = effFill(st);
      const border = st.border || '';
      const bw = st.borderW === undefined ? 1 : Number(st.borderW);
      const bstyle = st.borderStyle || 'solid';
      const dashAttr = bstyle === 'dashed' ? '6 4' : (bstyle === 'dotted' ? '1.5 4' : '');
      if (isSvg) {
        // 用 inline style 而不是 SVG 属性：否则暗色主题 CSS 的 `.node-shape-svg path{fill:var(--t-card)}` 会盖掉样式/预设色
        svgPath.style.fill = fill || (st.lightBg ? '#ffffff' : '#ffffff');
        svgPath.style.stroke = border || '#94A3B8';
        svgPath.style.strokeWidth = String(bw || 1.2);
        if (dashAttr) svgPath.style.strokeDasharray = dashAttr; else svgPath.style.strokeDasharray = '';
      } else {
        const tex = texLayer(st.texture);
        card.style.background = '';
        if (st.grad) {
          card.style.background = String(st.grad);
          if (tex) { card.style.backgroundImage = tex.img + ', ' + String(st.grad); card.style.backgroundSize = tex.size + ', auto'; }
          else { card.style.backgroundSize = ''; }
        } else {
          card.style.backgroundColor = fill || '';
          card.style.backgroundImage = tex ? tex.img : '';
          card.style.backgroundSize = tex ? tex.size : '';
        }
        card.style.backgroundRepeat = tex ? 'repeat' : '';
        card.style.border = (bw > 0 ? bw + 'px ' + bstyle + ' ' + (border || 'var(--border)') : '0px solid transparent');
        if (st.radius !== undefined && !/^(capsule|circle|connector)$/.test(card.dataset.shape || '')) card.style.borderRadius = Number(st.radius) + 'px';
      }
      // 字体风（手绘 / 论文衬线）与特效：结构化阴影 / 发光 / 浮雕 / 3D / 贴图（兼容旧 boxShadow 预设）
      if (st.font) card.dataset.nsFont = st.font; else delete card.dataset.nsFont;
      const fx = fxCss(st, isSvg);
      card.style.boxShadow = fx.boxShadow;
      card.style.filter = fx.filter;
      const px = st.padX === undefined ? 14 : Number(st.padX);
      const py = st.padY === undefined ? 10 : Number(st.padY);
      const main = card.querySelector('.node-main');
      if (main && !isSvg) { main.style.left = px + 'px'; main.style.right = px + 'px'; main.style.top = Math.max(12, py + 2) + 'px'; }
      const foot = card.querySelector('.node-footer');
      if (foot) { foot.style.left = Math.max(8, px - 2) + 'px'; foot.style.right = Math.max(8, px - 2) + 'px'; }
      const badge = card.querySelector('.node-type-badge');
      if (badge) badge.style.left = px + 'px';
      if (st.opacity !== undefined && st.opacity !== null && st.opacity !== '') card.style.opacity = String(Math.max(0.2, Math.min(1, Number(st.opacity))));
      const txt = effText(node);
      if (txt) {
        const title = card.querySelector('.node-title'); if (title) title.style.color = txt;
        const sum = card.querySelector('.node-summary'); if (sum) { sum.style.color = txt; sum.style.opacity = '0.78'; }
        const nf = card.querySelector('.node-footer'); if (nf) nf.style.color = txt;
        card.querySelectorAll('.node-meta, .node-links').forEach(el => { el.style.color = txt; });
      }
      const gcTxt = st.border || st.text || '#22D3EE';
      const tSh = st.emboss ? '0 1px 0 rgba(255,255,255,.6), 0 -1px 2px rgba(0,0,0,.22)'
        : (st.glow ? ('0 0 ' + Math.max(2, Math.round((Number(st.glowSize) || 14) * 0.45)) + 'px ' + gcTxt) : '');
      card.querySelectorAll('.node-title, .node-summary, .node-footer, .node-meta, .node-links').forEach(el => { el.style.textShadow = tSh; });
      // inner containers (标题区 / 内容区 / 底栏) — only for rect-like shapes
      if (!isSvg && (st.innerTitle || st.innerBody || st.innerFooter)) {
        const headH = Math.max(28, py + 26);
        const footH = 28;
        const mk = (cls, css) => {
          const d = document.createElement('div');
          d.className = 'ns-layer ' + cls;
          d.style.cssText = 'position:absolute;pointer-events:none;z-index:1;' + css;
          card.insertBefore(d, card.firstChild);
        };
        if (st.innerBody) mk('ns-l-body', 'left:0;right:0;top:' + headH + 'px;bottom:' + footH + 'px;background:' + st.innerBody + ';');
        if (st.innerTitle) mk('ns-l-head', 'left:0;right:0;top:0;height:' + headH + 'px;background:' + st.innerTitle + ';');
        if (st.innerFooter) mk('ns-l-foot', 'left:0;right:0;bottom:0;height:' + footH + 'px;background:' + st.innerFooter + ';');
      }
    }
    // resize handle: shown for styled nodes or the node whose panel is open
    if (st || active) {
      const h = document.createElement('div');
      h.className = 'ns-resize';
      h.title = '拖拽调整尺寸（同步回填到左侧面板）';
      h.addEventListener('pointerdown', e => startResize(e, node, card));
      card.appendChild(h);
    }
  }

  function startResize(e, node, card) {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const cv = SKW.Canvas;
    const k = (cv && cv.view && cv.view.k) || 1;
    const g = SKW.FlowMap.geom(node);
    const sw = { w: g.w, h: g.h, x: e.clientX, y: e.clientY };
    const onMove = ev => {
      const w = Math.max(120, Math.round(sw.w + (ev.clientX - sw.x) / k));
      const h = Math.max(60, Math.round(sw.h + (ev.clientY - sw.y) / k));
      node.map.w = w; node.map.h = h;
      card.style.width = w + 'px'; card.style.height = h + 'px';
      const svg = card.querySelector('.node-shape-svg');
      if (svg) {
        svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
        svg.setAttribute('width', w); svg.setAttribute('height', h);
        const p = svg.querySelector('path');
        if (p) p.setAttribute('d', SKW.FlowMap.shapePath(card.dataset.shape, w, h));
      }
      if (SKW.Canvas && SKW.Canvas.renderLinks) SKW.Canvas.renderLinks();
      syncSizeInputs(node);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      SKW.app.persist();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  // ---------- panel ----------
  let panelEl = null;
  let panelNodeId = null;
  let panelMode = 'split';

  const COLOR_FIELDS = [
    ['fill', '填充 / 背景色'],
    ['border', '边框颜色'],
    ['innerTitle', '内框 · 标题区'],
    ['innerBody', '内框 · 内容区'],
    ['innerFooter', '内框 · 底栏'],
    ['text', '文字色']
  ];

  function panelHTML() {
    const sw = PALETTE.map(g => `
      <div class="ns-pal-group">
        <div class="ns-pal-label">${g.label}</div>
        <div class="ns-pal-row">${g.colors.map(c => `<button type="button" class="ns-swatch" data-ns-swatch="${c[0]}" title="${c[1]} ${c[0]}" style="background:${c[0]}"></button>`).join('')}</div>
      </div>`).join('');
    const colorRows = COLOR_FIELDS.map(([f, label]) => `
      <label class="ns-colorrow" data-ns-splitrow>
        <span>${label}</span>
        <span class="ns-colorwrap">
          <input type="color" data-ns-color="${f}" value="#ffffff">
          <input type="text" class="ns-hex" data-ns-hex="${f}" maxlength="7" placeholder="HEX" autocomplete="off">
        </span>
      </label>`).join('');
    return `
      <div class="ns-head">
        <div class="ns-head-txt"><div class="ns-title">方块样式</div><div class="ns-sub" id="ns-target">—</div></div>
        <button type="button" id="ns-close" class="ns-close" title="保存并收起（×）">×</button>
      </div>
      <div class="ns-body">
        <div class="ns-lock" id="ns-lock" hidden>
          <div class="ns-lock-txt">🔒 特效皮肤已接管配色，仅可调尺寸 / 大小</div>
          <button type="button" class="ns-iconbtn" id="ns-lock-reset" title="切回原版 / 自定义（解锁颜色）"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button>
        </div>
        <div class="ns-seg" role="tablist">
          <button type="button" data-ns-mode="unified" title="一键统一：一个色管全部部件">统一配色</button>
          <button type="button" data-ns-mode="split" title="分项：填充/边框/内框/文字各自设色">分项配色</button>
        </div>
        <div class="ns-sec">
          <div class="ns-sec-title">调色板 <span class="ns-hint" id="ns-pal-hint">点色块设置填充色</span></div>
          ${sw}
          <div class="ns-unify-row">
            <button type="button" class="ns-btn" id="ns-all-same" title="把当前填充色应用到本 Flow 所有方块">全部方块同色</button>
          </div>
        </div>
        <div class="ns-sec" id="ns-colors">
          <div class="ns-sec-title">分项颜色</div>
          ${colorRows}
          <div class="ns-mini-row">
            <button type="button" class="ns-btn" id="ns-text-auto" title="按填充色亮度自动选深/浅文字">自动对比度</button>
            <button type="button" class="ns-btn" id="ns-text-reset" title="恢复主题默认文字色">恢复默认文字</button>
          </div>
        </div>
        <div class="ns-sec">
          <div class="ns-sec-title">边框与圆角</div>
          <div class="ns-grid">
            <label>粗细 <input type="range" data-ns-range="borderW" min="0" max="6" step="0.5"><output data-ns-out="borderW">1</output>px</label>
            <label>圆角 <input type="range" data-ns-range="radius" min="0" max="32" step="1"><output data-ns-out="radius">12</output>px</label>
          </div>
          <label class="ns-colorrow"><span>边框样式</span>
            <select data-ns-select="borderStyle">
              <option value="solid">实线</option><option value="dashed">虚线</option><option value="dotted">点线</option>
            </select>
          </label>
        </div>
        <div class="ns-sec">
          <div class="ns-sec-title">透明度与浅色底</div>
          <div class="ns-grid">
            <label>不透明度 <input type="range" data-ns-range="opacity" min="0.3" max="1" step="0.05"><output data-ns-out="opacity">1</output></label>
          </div>
          <label class="ns-check"><input type="checkbox" data-ns-check="lightBg"> 浅色底（自动淡化填充色，适合深色主题）</label>
        </div>
        <div class="ns-sec">
          <div class="ns-sec-title">尺寸与内边距 <span class="ns-hint">也可拖方块右下角手柄</span></div>
          <div class="ns-grid">
            <label>宽 <input type="number" data-ns-num="w" min="120" max="900" step="1"><input type="range" data-ns-range="w" min="120" max="720" step="2"></label>
            <label>高 <input type="number" data-ns-num="h" min="60" max="800" step="1"><input type="range" data-ns-range="h" min="60" max="480" step="2"></label>
            <label>内边距X <input type="number" data-ns-num="padX" min="6" max="48" step="1"><input type="range" data-ns-range="padX" min="6" max="48" step="1"></label>
            <label>内边距Y <input type="number" data-ns-num="padY" min="4" max="36" step="1"><input type="range" data-ns-range="padY" min="4" max="36" step="1"></label>
          </div>
        </div>
        <div class="ns-foot">
          <button type="button" class="ns-iconbtn" id="ns-clear" title="清除本方块的全部自定义样式，恢复默认"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 2.6-6.3L3 8"/><path d="M3 3v5h5"/></svg></button>
        </div>
      </div>`;
  }

  function init() {
    const area = document.getElementById('canvas-area');
    if (!area) return;
    panelEl = document.createElement('aside');
    panelEl.id = 'ns-panel';
    panelEl.className = 'ns-panel';
    panelEl.setAttribute('aria-hidden', 'true');
    panelEl.innerHTML = panelHTML();
    area.appendChild(panelEl);
    const body = panelEl.querySelector('.ns-body');
    panelEl.addEventListener('pointerdown', e => e.stopPropagation());
    panelEl.addEventListener('wheel', e => e.stopPropagation(), { passive: true });

    panelEl.querySelector('#ns-close').addEventListener('click', () => close(true));

    // Esc 关闭样式抽屉（输入框在别处时不抢 Esc，避免影响公式/富文本编辑）
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || e.defaultPrevented || !isOpen()) return;
      const t = e.target;
      const editable = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (editable && !panelEl.contains(t)) return;
      e.preventDefault();
      close(true);
    });

    // mode toggle
    panelEl.querySelectorAll('[data-ns-mode]').forEach(b => b.addEventListener('click', () => {
      const n = nodeById(panelNodeId); if (n && skinState(n).locked) return;
      panelMode = b.dataset.nsMode;
      syncPanel();
    }));

    // palette swatches (delegated on body)
    body.addEventListener('click', e => {
      const swatch = e.target.closest('[data-ns-swatch]');
      if (!swatch) return;
      const color = swatch.dataset.nsSwatch;
      const node = nodeById(panelNodeId); if (!node || skinState(node).locked) return;
      const st = ensure(node);
      if (panelMode === 'unified') {
        st.fill = color; st.border = color;
        st.innerTitle = mixWhite(color, 0.72); st.innerBody = mixWhite(color, 0.88); st.innerFooter = mixWhite(color, 0.78);
        st.textAuto = true; delete st.text;
      } else {
        st.fill = color;
        if (st.textAuto !== false) delete st.text;
      }
      commit(node);
    });

    // color inputs + hex inputs
    panelEl.querySelectorAll('[data-ns-color]').forEach(inp => {
      inp.addEventListener('input', () => {
        const node = nodeById(panelNodeId); if (!node || skinState(node).locked) return;
        const st = ensure(node); const f = inp.dataset.nsColor;
        st[f] = inp.value;
        if (f === 'text') { st.textAuto = false; }
        if (f === 'fill' && st.textAuto !== false) delete st.text;
        commit(node);
      });
      inp.addEventListener('change', () => {
        const node = nodeById(panelNodeId); if (!node) return;
        SKW.app.persist();
      });
    });
    panelEl.querySelectorAll('[data-ns-hex]').forEach(inp => {
      inp.addEventListener('change', () => {
        const node = nodeById(panelNodeId); if (!node || skinState(node).locked) return;
        const h = hexOf(inp.value) || hexOf('#' + inp.value.replace(/^#/, ''));
        if (!h) { syncPanel(); return; }
        const st = ensure(node); const f = inp.dataset.nsHex;
        st[f] = h;
        if (f === 'text') st.textAuto = false;
        commit(node);
      });
    });

    // ranges / selects / checks
    panelEl.querySelectorAll('[data-ns-range]').forEach(r => {
      r.addEventListener('input', () => {
        const node = nodeById(panelNodeId); if (!node) return;
        const f = r.dataset.nsRange; const v = Number(r.value);
        if (f === 'w' || f === 'h') { node.map[f] = Math.max(f === 'w' ? 120 : 60, Math.round(v)); }
        else { const st = ensure(node); st[f] = v; }
        commit(node);
      });
    });
    panelEl.querySelectorAll('[data-ns-select]').forEach(s => {
      s.addEventListener('change', () => {
        const node = nodeById(panelNodeId); if (!node || skinState(node).locked) return;
        const st = ensure(node); st[s.dataset.nsSelect] = s.value;
        commit(node); SKW.app.persist();
      });
    });
    panelEl.querySelectorAll('[data-ns-check]').forEach(c => {
      c.addEventListener('change', () => {
        const node = nodeById(panelNodeId); if (!node || skinState(node).locked) return;
        const st = ensure(node); st[c.dataset.nsCheck] = c.checked;
        commit(node); SKW.app.persist();
      });
    });
    panelEl.querySelectorAll('[data-ns-num]').forEach(n => {
      n.addEventListener('change', () => {
        const node = nodeById(panelNodeId); if (!node) return;
        const f = n.dataset.nsNum; const v = Number(n.value);
        if (!isFinite(v)) return;
        if (f === 'w' || f === 'h') node.map[f] = Math.max(f === 'w' ? 120 : 60, Math.round(v));
        else { const st = ensure(node); st[f] = Math.max(f === 'padX' ? 6 : 4, Math.min(f === 'padX' ? 48 : 36, Math.round(v))); }
        commit(node); SKW.app.persist();
      });
    });

    panelEl.querySelector('#ns-text-auto').addEventListener('click', () => {
      const node = nodeById(panelNodeId); if (!node || skinState(node).locked) return;
      const st = ensure(node); st.textAuto = true; delete st.text;
      commit(node); SKW.app.persist();
    });
    panelEl.querySelector('#ns-text-reset').addEventListener('click', () => {
      const node = nodeById(panelNodeId); if (!node || skinState(node).locked) return;
      const st = ensure(node); st.textAuto = true; delete st.text;
      commit(node); SKW.app.persist();
    });
    panelEl.querySelector('#ns-lock-reset').addEventListener('click', () => {
      const node = nodeById(panelNodeId); if (!node) return;
      resetToCustom(node);
    });
    panelEl.querySelector('#ns-clear').addEventListener('click', () => {
      const node = nodeById(panelNodeId); if (!node) return;
      delete node.map.style;
      delete node.map.skinId; delete node.map.skinPrev;
      commit(node); SKW.app.persist();
      if (SKW.CanvasShow && SKW.CanvasShow.refresh) SKW.CanvasShow.refresh();
      if (SKW.app.toast) SKW.app.toast('已恢复默认样式');
    });
    panelEl.querySelector('#ns-all-same').addEventListener('click', () => {
      const node = nodeById(panelNodeId); if (!node || skinState(node).locked) return;
      const st = styleOf(node) || {};
      const color = st.fill || '#2563EB';
      const nodes = SKW.Store.state.nodes || [];
      nodes.forEach(n => {
        const s = ensure(n); s.fill = color;
        if (panelMode === 'unified') {
          s.border = color; s.innerTitle = mixWhite(color, 0.72); s.innerBody = mixWhite(color, 0.88); s.innerFooter = mixWhite(color, 0.78);
        }
        s.textAuto = true;
      });
      SKW.Canvas.renderNodes(); SKW.Canvas.renderLinks(); SKW.app.persist();
      syncPanel();
      if (SKW.app.toast) SKW.app.toast('已把 ' + color + ' 应用到当前 Flow 的 ' + nodes.length + ' 个方块');
    });
    renderPresetBars();
    presetBarBound();
  }

  function commit(node) {
    if (SKW.Canvas && SKW.Canvas.renderNodes) SKW.Canvas.renderNodes();
    if (SKW.Canvas && SKW.Canvas.renderLinks) SKW.Canvas.renderLinks();
    syncPanel();
    SKW.app.persist();
  }

  function syncSizeInputs(node) {
    if (!node || !panelEl) return;
    const g = SKW.FlowMap.geom(node);
    panelEl.querySelectorAll('[data-ns-num="w"], [data-ns-range="w"]').forEach(el => { el.value = g.w; });
    panelEl.querySelectorAll('[data-ns-num="h"], [data-ns-range="h"]').forEach(el => { el.value = g.h; });
    const sub = panelEl.querySelector('#ns-target');
    if (sub) sub.textContent = '「' + (node.title || '未命名') + '」· ' + g.w + '×' + g.h + 'px';
  }

  function syncPanel() {
    if (!panelEl) return;
    const node = nodeById(panelNodeId);
    // 预设锁定：特效皮肤（special / lockColors）接管配色 → 颜色类控件禁用，仅尺寸/大小可调
    const locked = !!(node && skinState(node).locked);
    panelEl.classList.toggle('ns-locked', locked);
    const lockEl = panelEl.querySelector('#ns-lock');
    if (lockEl) lockEl.hidden = !locked;
    panelEl.querySelectorAll('[data-ns-color],[data-ns-hex],[data-ns-swatch],[data-ns-select],[data-ns-check],[data-ns-range="borderW"],[data-ns-mode],#ns-all-same,#ns-text-auto,#ns-text-reset').forEach(el => { el.disabled = locked; });
    panelEl.querySelectorAll('[data-ns-mode]').forEach(b => b.classList.toggle('active', b.dataset.nsMode === panelMode));
    panelEl.querySelector('#ns-pal-hint').textContent = panelMode === 'unified' ? '统一配色：一键全部同色' : '点色块设置填充色';
    panelEl.querySelectorAll('[data-ns-splitrow]').forEach(r => { r.style.opacity = (panelMode === 'unified' && r.dataset.nsSplitrow) ? '0.45' : '1'; });
    if (!node) return;
    const st = styleOf(node) || {};
    const g = SKW.FlowMap.geom(node);
    const skin = skinState(node);
    panelEl.querySelector('#ns-target').textContent = '「' + (node.title || '未命名') + '」· ' + g.w + '×' + g.h + 'px' + (skin.preset ? ' · ' + (skin.special ? '特效皮肤：' : '预设：') + skin.preset.name : '');
    const textEff = effText(node);
    COLOR_FIELDS.forEach(([f]) => {
      const c = panelEl.querySelector('[data-ns-color="' + f + '"]');
      const h = panelEl.querySelector('[data-ns-hex="' + f + '"]');
      let v = f === 'text' ? (hexOf(textEff) || '#111827') : (hexOf(st[f]) || '');
      if (c) c.value = v || '#ffffff';
      if (h) h.value = (f === 'text' && st.textAuto !== false) ? '' : (st[f] || '');
    });
    panelEl.querySelectorAll('[data-ns-range]').forEach(r => {
      const f = r.dataset.nsRange;
      let v;
      if (f === 'w') v = g.w; else if (f === 'h') v = g.h; else v = st[f] === undefined ? DEFAULTS[f] : st[f];
      r.value = v;
      const out = panelEl.querySelector('[data-ns-out="' + f + '"]');
      if (out) out.textContent = (f === 'opacity') ? Number(v).toFixed(2) : v;
    });
    panelEl.querySelectorAll('[data-ns-num]').forEach(n => {
      const f = n.dataset.nsNum;
      let v;
      if (f === 'w') v = g.w; else if (f === 'h') v = g.h; else v = st[f] === undefined ? DEFAULTS[f] : st[f];
      n.value = v;
    });
    const bs = panelEl.querySelector('[data-ns-select="borderStyle"]');
    if (bs) bs.value = st.borderStyle || 'solid';
    const lc = panelEl.querySelector('[data-ns-check="lightBg"]');
    if (lc) lc.checked = !!st.lightBg;
  }

  // 打开面板时把视图让到面板右侧（不遮挡节点），收起时恢复原视图
  function panelShift(on) {
    const cv = SKW.Canvas;
    if (!cv || !cv.els || !cv.els.viewport) return;
    if (on) {
      if (cv._nsSavedView) return;
      cv._nsSavedView = { x: cv.view.x, y: cv.view.y, k: cv.view.k };
      const W = (panelEl && panelEl.offsetWidth) || 304;
      const rect = cv.els.viewport.getBoundingClientRect();
      const nodes = SKW.Store.state.nodes || [];
      if (!nodes.length || rect.width < W + 200) return;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      nodes.forEach(n => {
        const g = SKW.FlowMap.geom(n);
        minX = Math.min(minX, g.x); minY = Math.min(minY, g.y);
        maxX = Math.max(maxX, g.x + g.w); maxY = Math.max(maxY, g.y + g.h);
      });
      const pad = 30;
      // 不改变缩放：只把视图水平右移，让最左侧方块让开面板宽度
      const shift = W + 16 - (cv.view.x + minX * cv.view.k);
      if (shift > 0.5) {
        cv.view.x += shift;
        cv.applyView();
        if (cv.renderLinks) cv.renderLinks();
      }
    } else {
      if (!cv._nsSavedView) return;
      const v = cv._nsSavedView;
      cv._nsSavedView = null;
      cv.view = { x: v.x, y: v.y, k: v.k };
      cv.applyView();
      if (cv.renderLinks) cv.renderLinks();
    }
  }

  // 彻底隐藏：从左侧槽位移除并恢复知识库（互斥抽屉）
  function isOpen() { return !!(panelEl && panelEl.classList.contains('open')); }

  function hidePanel() {
    if (!panelEl) return;
    panelEl.classList.remove('open');
    panelEl.setAttribute('aria-hidden', 'true');
    panelNodeId = null;
    panelShift(false);
    if (SKW.Tree && SKW.Tree.resumeFromStyle) SKW.Tree.resumeFromStyle();
    if (SKW.Canvas && SKW.Canvas.renderLinks) SKW.Canvas.renderLinks();
  }

  function open(nodeId) {
    if (!panelEl) init();
    const node = nodeById(nodeId);
    if (!node || !panelEl) return;
    panelNodeId = nodeId;
    // 互斥：打开样式抽屉先收起知识库，占用同一左侧槽位
    if (SKW.Tree && SKW.Tree.suspendForStyle) SKW.Tree.suspendForStyle();
    panelEl.classList.add('open');
    panelEl.setAttribute('aria-hidden', 'false');
    syncPanel();
    renderPresetBars();
    panelShift(true);
    if (SKW.Canvas && SKW.Canvas.renderNodes) SKW.Canvas.renderNodes();
  }

  function close(save) {
    if (!panelEl) return;
    const id = panelNodeId;
    hidePanel();
    if (save) {
      SKW.app.persist();
      // 画布恢复干净：收起面板并取消选中（右侧文档面板由 Doc.panelClosed/pinNodeId 独立维持）
      if (id && SKW.app.selectedNodeId === id) SKW.app.clearSelection();
      else if (SKW.Canvas && SKW.Canvas.renderNodes) SKW.Canvas.renderNodes();
    } else if (SKW.Canvas && SKW.Canvas.renderNodes) {
      SKW.Canvas.renderNodes();
    }
  }

  function onSelect(id) {
    if (!panelEl) return;
    // 方块样式不再随选中自动弹出：只在右键「方块样式」/ 颜色按钮 / 面板打开时显示
    if (!id) { if (panelNodeId || isOpen()) hidePanel(); return; }
    if (isOpen() && panelNodeId !== id) hidePanel();
  }

  function onCanvasRender() {
    if (SKW.CanvasShow && SKW.CanvasShow.onCanvasRender) SKW.CanvasShow.onCanvasRender();
    if (!panelEl || !panelNodeId) return;
    if (!nodeById(panelNodeId)) hidePanel();
  }

  // ---------- 皮肤 / 颜色预设（内置 + 我的预设；定义存 localStorage，套用结果写进各 Flow 的 node.map.style / link.edge*） ----------
  const PRESETS_KEY = 'skw_flow_presets_v1';
  const esc = s => (U.esc ? U.esc(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]));
  const clone = o => JSON.parse(JSON.stringify(o || {}));
  const L = (edgeMode, color, width, dash, route, arrow) => ({ edgeMode, edgeStyle: { color, width, dash }, route, arrow });
  // special / lockColors = 特效皮肤：接管配色，颜色类控件锁定，只能调尺寸 / 大小 / 圆角
  const BUILTIN_PRESETS = [
    {
      id: 'bi_eng', name: '白底工程风', builtin: true, special: false, lockColors: false,
      node: { fill: '#FFFFFF', border: '#334155', borderW: 1.3, borderStyle: 'solid', radius: 8, textAuto: false, text: '#0F172A', innerTitle: '#F1F5F9', innerBody: '', innerFooter: '#F8FAFC', padX: 14, padY: 10, opacity: 1 },
      link: L('custom', '#334155', 1.5, 'solid', 'ortho', 'end')
    },
    {
      id: 'bi_dark', name: '深色极简', builtin: true, special: false, lockColors: false,
      node: { fill: '#1E293B', border: '#475569', borderW: 1.1, borderStyle: 'solid', radius: 10, textAuto: false, text: '#E2E8F0', innerTitle: '#0F172A', innerBody: '', innerFooter: '#0B1220', padX: 14, padY: 10, opacity: 1 },
      link: L('custom', '#94A3B8', 1.4, 'solid', 'straight', 'end')
    },
    {
      id: 'bi_neon', name: '纯黑霓虹', builtin: true, special: false, lockColors: false,
      node: { fill: '#0B0B0F', border: '#22D3EE', borderW: 1.6, borderStyle: 'solid', radius: 12, textAuto: false, text: '#67E8F9', innerTitle: '#111827', innerBody: '', innerFooter: '#0F172A', padX: 14, padY: 10, opacity: 1, glow: true },
      link: L('custom', '#22D3EE', 1.8, 'solid', 'curve', 'end')
    },
    {
      id: 'bi_sticky', name: '手绘便签', builtin: true, special: false, lockColors: false,
      node: { fill: '#FFF3B0', border: '#C99A2E', borderW: 1.5, borderStyle: 'dashed', radius: 6, textAuto: false, text: '#3F2D0B', innerTitle: '#FFE680', innerBody: '', innerFooter: '', padX: 12, padY: 10, opacity: 1, font: 'hand' },
      link: L('custom', '#8B5E1E', 1.6, 'dashed', 'curve', 'end')
    },
    {
      id: 'bi_paper', name: '论文插图风', builtin: true, special: false, lockColors: false,
      node: { fill: '#FFFFFF', border: '#111111', borderW: 1, borderStyle: 'solid', radius: 2, textAuto: false, text: '#111111', innerTitle: '', innerBody: '', innerFooter: '', padX: 12, padY: 8, opacity: 1, font: 'serif' },
      link: L('custom', '#111111', 1.2, 'solid', 'straight', 'end')
    },
    {
      id: 'bi_toon', name: '卡通特效', builtin: true, special: true, lockColors: true,
      node: { fill: '#FFB347', grad: 'linear-gradient(135deg, #FFE08A 0%, #FFB347 55%, #FF8A5B 100%)', border: '#1F2937', borderW: 2.6, borderStyle: 'solid', radius: 16, textAuto: false, text: '#1F2937', innerTitle: 'rgba(255,255,255,.55)', innerBody: '', innerFooter: 'rgba(255,255,255,.35)', padX: 18, padY: 12, opacity: 1, font: 'hand', boxShadow: '4px 4px 0 #1F2937' },
      link: L('custom', '#1F2937', 2.2, 'solid', 'curve', 'end')
    },
    {
      id: 'bi_3d', name: '3D 立体', builtin: true, special: true, lockColors: true,
      node: { fill: '#93C5FD', grad: 'linear-gradient(140deg, #F8FAFC 0%, #BFDBFE 45%, #60A5FA 100%)', border: '#1D4ED8', borderW: 1.5, borderStyle: 'solid', radius: 14, textAuto: false, text: '#0B1B3A', innerTitle: 'rgba(255,255,255,.5)', innerBody: '', innerFooter: 'rgba(255,255,255,.25)', padX: 16, padY: 11, opacity: 1, boxShadow: '6px 6px 0 rgba(30,58,138,.55)' },
      link: L('custom', '#1D4ED8', 1.8, 'solid', 'ortho', 'end')
    }
  ];

  // ---------- 预设锁定状态（special / lockColors → 锁色，只能调尺寸） ----------
  function isSpecialPreset(p) { return !!(p && (p.special || p.lockColors)); }
  function skinState(node) {
    const id = (node && node.map && node.map.skinId) || null;
    const p = id ? findPreset(id) : null;
    const special = isSpecialPreset(p);
    return { id: p ? id : null, preset: p || null, special, locked: special, mode: p ? 'preset' : 'custom' };
  }
  function resetToCustom(node) {
    if (!node) return;
    node.map = node.map || {};
    const prev = node.map.skinPrev;
    if (prev && typeof prev === 'object' && Object.keys(prev).length) node.map.style = clone(prev);
    else delete node.map.style;
    delete node.map.skinId; delete node.map.skinPrev;
    if (SKW.Canvas && SKW.Canvas.renderNodes) SKW.Canvas.renderNodes();
    if (SKW.Canvas && SKW.Canvas.renderLinks) SKW.Canvas.renderLinks();
    if (panelEl) syncPanel();
    if (SKW.app && SKW.app.persist) SKW.app.persist();
    if (SKW.CanvasShow && SKW.CanvasShow.refresh) SKW.CanvasShow.refresh();
    toast('已切回原版 / 自定义，配色已解锁');
  }
  function saveUserPreset(name, nodeStyle, linkStyle) {
    name = String(name || '').trim();
    if (!name) return null;
    const ns = nodeStyle ? clone(nodeStyle) : {};   // 保留 grad / boxShadow / glow 等阴影特效
    const p = { id: 'up_' + Date.now().toString(36), name: name, node: ns, link: linkStyle ? clone(linkStyle) : null, special: false, lockColors: false };
    const arr = loadUserPresets();
    arr.push(p);
    saveUserPresets(arr);
    return p;
  }
  function renameUserPreset(id, name) {
    const arr = loadUserPresets();
    const p = arr.find(x => x.id === id);
    if (!p) return false;
    p.name = String(name || '').trim() || p.name;
    saveUserPresets(arr);
    return true;
  }
  function loadUserPresets() {
    try { const a = JSON.parse(localStorage.getItem(PRESETS_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function saveUserPresets(arr) {
    try { localStorage.setItem(PRESETS_KEY, JSON.stringify(arr || [])); } catch (e) { /* ignore */ }
  }
  function allPresets() { return BUILTIN_PRESETS.concat(loadUserPresets().map(p => Object.assign({}, p, { builtin: false }))); }
  function findPreset(id) { return allPresets().find(p => p.id === id) || null; }
  function targetNode() { return nodeById(panelNodeId) || nodeById(SKW.app && SKW.app.selectedNodeId); }
  function targetLink() {
    const id = SKW.app && SKW.app.selectedLinkId;
    if (!id) return null;
    return ((SKW.Store && SKW.Store.state.links) || []).find(l => l.id === id) || null;
  }
  function toast(msg) { if (SKW.app && SKW.app.toast) SKW.app.toast(msg, 2400); }

  function presetChipHTML(p) {
    const sw = (p.node && (p.node.fill || p.node.border)) || '#888';
    const isUser = !p.builtin;
    return `<span class="preset-chip" data-preset-id="${esc(p.id)}">` +
      `<button type="button" class="preset-apply" title="套用到选中方块 / 选中连线（无选中时提示）"><span class="preset-dot" style="background:${esc(sw)}"></span>${esc(p.name)}</button>` +
      `<button type="button" class="preset-mini preset-all" title="批量套用到当前 Flow 全部方块与连线">全</button>` +
      (isUser ? `<button type="button" class="preset-mini preset-rename" title="重命名">✎</button><button type="button" class="preset-mini del preset-del" title="删除">×</button>` : '') +
      `</span>`;
  }

  function renderPresetBars() {
    // 预设/画布展示统一由 Tool → 画布展示 管理；旧的左侧 / 抽屉底部预设条已移除
    if (SKW.CanvasShow && SKW.CanvasShow.refresh) SKW.CanvasShow.refresh();
  }

  function applyPresetToLink(link, p) {
    if (!link || !p || !p.link) return;
    const lk = p.link;
    link.edgeMode = lk.edgeMode || 'default';
    if (lk.edgeStyle) link.edgeStyle = clone(lk.edgeStyle);
    if (lk.route) link.route = lk.route;
    if (lk.arrow) link.arrow = lk.arrow;
  }

  function applyPreset(id, opts) {
    const p = findPreset(id);
    if (!p) return;
    opts = opts || {};
    const batch = !!opts.batch;
    const state = (SKW.Store && SKW.Store.state) || {};
    let nodes = [];
    let links = [];
    if (batch) {
      nodes = (state.nodes || []).slice();
      links = (state.links || []).slice();
    } else {
      const n = targetNode(); if (n) nodes = [n];
      const l = targetLink(); if (l) links = [l];
    }
    if (!nodes.length && !links.length) { toast('先在画布上选中一个方块 / 笔记块 / 连线，再点预设；或点「全部套用」图标批量套用'); return; }
    const hasNodeStyle = !!(p.node && Object.keys(p.node).length);
    if (hasNodeStyle) nodes.forEach(n => {
      n.map = n.map || {};
      if (!n.map.skinId && !n.map.skinPrev) { const cur = styleOf(n); n.map.skinPrev = cur ? clone(cur) : {}; }
      n.map.style = clone(p.node);
      n.map.skinId = p.id;
      // 我的预设里保存了尺寸（w/h）→ 一并套用大小
      if (Number(p.node.w) > 20) n.map.w = Math.round(Number(p.node.w));
      if (Number(p.node.h) > 20) n.map.h = Math.round(Number(p.node.h));
    });
    if (p.link) links.forEach(l => applyPresetToLink(l, p));
    if (SKW.app && SKW.app.persist) SKW.app.persist();
    if (SKW.Canvas) { SKW.Canvas.renderNodes(); SKW.Canvas.renderLinks(); }
    if (isOpen()) syncPanel();
    renderPresetBars();
    toast('已套用预设「' + p.name + '」' + (batch ? '（当前 Flow 全部 ' + nodes.length + ' 方块' + (links.length ? ' / ' + links.length + ' 连线' : '') + '）' : (nodes.length ? ' → 「' + nodes[0].title + '」' : ' → 连线')));
  }

  function deleteUserPreset(id) {
    const arr = loadUserPresets().filter(p => p.id !== id);
    saveUserPresets(arr);
    renderPresetBars();
    if (isOpen()) syncPanel();
    toast('已删除我的预设');
  }
  function clearUserPresets() {
    saveUserPresets([]);
    renderPresetBars();
    if (isOpen()) syncPanel();
    toast('已清空我的预设');
  }

  // 保存 / 重命名弹层
  let presetPop = null;
  let presetPopMode = 'save';
  let presetPopId = null;
  function ensurePresetPop() {
    if (presetPop) return presetPop;
    const el = document.createElement('div');
    el.className = 'preset-pop';
    el.id = 'preset-pop';
    el.hidden = true;
    el.innerHTML = `<div class="preset-pop-title" id="preset-pop-title">保存为我的预设</div>
      <input id="preset-pop-input" maxlength="24" placeholder="预设名称…" autocomplete="off">
      <div class="preset-pop-row"><button type="button" id="preset-pop-cancel">取消</button><button type="button" class="primary" id="preset-pop-ok">保存</button></div>`;
    document.body.appendChild(el);
    el.addEventListener('pointerdown', e => e.stopPropagation());
    el.querySelector('#preset-pop-cancel').addEventListener('click', () => { el.hidden = true; });
    el.querySelector('#preset-pop-ok').addEventListener('click', () => {
      const name = String(el.querySelector('#preset-pop-input').value || '').trim();
      if (!name) { el.querySelector('#preset-pop-input').focus(); return; }
      if (presetPopMode === 'rename' && presetPopId) {
        const arr = loadUserPresets();
        const p = arr.find(x => x.id === presetPopId);
        if (p) { p.name = name; saveUserPresets(arr); toast('已重命名为「' + name + '」'); }
      } else {
        const node = targetNode();
        const link = targetLink();
        const nodeStyle = node ? clone(styleOf(node) || {}) : {};
        const linkStyle = link ? { edgeMode: link.edgeMode || 'default', edgeStyle: clone(link.edgeStyle || {}), route: link.route || 'curve', arrow: link.arrow || 'end' } : null;
        if (!Object.keys(nodeStyle).length && !linkStyle) { toast('先选中一个方块 / 连线并调好样式，再保存为预设'); return; }
        const arr = loadUserPresets();
        arr.push({ id: 'up_' + Date.now().toString(36), name: name, node: nodeStyle, link: linkStyle });
        saveUserPresets(arr);
        toast('已保存我的预设「' + name + '」');
      }
      el.hidden = true;
      renderPresetBars();
      if (isOpen()) syncPanel();
    });
    el.querySelector('#preset-pop-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); el.querySelector('#preset-pop-ok').click(); }
      else if (e.key === 'Escape') { e.stopPropagation(); el.hidden = true; }
    });
    document.addEventListener('pointerdown', e => {
      if (!el.hidden && !el.contains(e.target) && !(e.target.closest && e.target.closest('[data-preset-add], .preset-rename'))) el.hidden = true;
    }, true);
    presetPop = el;
    return el;
  }
  function openPresetPop(mode, id, anchor) {
    const el = ensurePresetPop();
    presetPopMode = mode;
    presetPopId = id || null;
    const input = el.querySelector('#preset-pop-input');
    el.querySelector('#preset-pop-title').textContent = mode === 'rename' ? '重命名我的预设' : '保存为我的预设（当前方块 / 选中连线样式）';
    input.value = '';
    if (mode === 'rename' && id) {
      const p = findPreset(id);
      if (p) input.value = p.name;
    } else {
      const n = targetNode();
      input.value = n && n.title ? String(n.title).slice(0, 16) : '我的皮肤';
    }
    el.hidden = false;
    const r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 200, bottom: 200, width: 0 };
    const w = 232, h = el.offsetHeight || 116;
    el.style.left = Math.round(Math.max(8, Math.min(r.left, window.innerWidth - w - 8))) + 'px';
    el.style.top = Math.round(Math.max(8, Math.min(r.bottom + 6, window.innerHeight - h - 8))) + 'px';
    input.focus();
    input.select();
  }

  let presetClickBound = false;
  function presetBarBound() {
    if (presetClickBound) return;
    presetClickBound = true;
    document.addEventListener('click', e => {
      const t = e.target && e.target.closest ? e.target : null;
      if (!t) return;
      const inBar = t.closest('#flow-preset-bar, #ns-presets');
      if (inBar) {
        const del = t.closest('.preset-del');
        if (del) { e.preventDefault(); e.stopPropagation(); const chip = del.closest('.preset-chip'); if (chip) deleteUserPreset(chip.dataset.presetId); return; }
        const ren = t.closest('.preset-rename');
        if (ren) { e.preventDefault(); e.stopPropagation(); const chip = ren.closest('.preset-chip'); if (chip) openPresetPop('rename', chip.dataset.presetId, ren); return; }
        const all = t.closest('.preset-all');
        if (all) { e.preventDefault(); e.stopPropagation(); const chip = all.closest('.preset-chip'); if (chip) applyPreset(chip.dataset.presetId, { batch: true }); return; }
        const add = t.closest('[data-preset-add]');
        if (add) { e.preventDefault(); e.stopPropagation(); openPresetPop('save', null, add); return; }
        const ap = t.closest('.preset-apply');
        if (ap) { e.preventDefault(); e.stopPropagation(); const chip = ap.closest('.preset-chip'); if (chip) applyPreset(chip.dataset.presetId, { batch: false }); return; }
      }
      const pSave = t.closest('#ns-preset-save');
      if (pSave) { e.preventDefault(); openPresetPop('save', null, pSave); return; }
      const pAll = t.closest('#ns-preset-all');
      if (pAll) {
        e.preventDefault();
        const node = targetNode();
        const p = { id: '__cur__', name: '当前样式', builtin: true, node: node ? clone(styleOf(node) || {}) : null, link: (() => { const l = targetLink(); return l ? { edgeMode: l.edgeMode || 'default', edgeStyle: clone(l.edgeStyle || {}), route: l.route || 'curve', arrow: l.arrow || 'end' } : null; })() };
        const state = (SKW.Store && SKW.Store.state) || {};
        if (!p.node || !Object.keys(p.node).length) p.node = null;
        applyPresetObject(p, true);
      }
    }, true);
  }

  function applyPresetObject(p, batch) {
    if (!p) return;
    const state = (SKW.Store && SKW.Store.state) || {};
    const nodes = (state.nodes || []).slice();
    const links = (state.links || []).slice();
    if (!nodes.length && !links.length) { toast('当前 Flow 还没有方块'); return; }
    if (p.node && Object.keys(p.node).length) nodes.forEach(n => { n.map = n.map || {}; n.map.style = clone(p.node); });
    if (p.link) links.forEach(l => applyPresetToLink(l, p));
    if (SKW.app && SKW.app.persist) SKW.app.persist();
    if (SKW.Canvas) { SKW.Canvas.renderNodes(); SKW.Canvas.renderLinks(); }
    if (isOpen()) syncPanel();
    toast('已把当前样式套用到当前 Flow 的 ' + nodes.length + ' 个方块' + (links.length ? ' / ' + links.length + ' 条连线' : ''));
  }

  SKW.NodeStyle = {
    PALETTE, DEFAULTS, init, applyCard, styleOf, ensure, effText, effFill, hexOf, contrastText, mixWhite,
    open, close, onSelect, onCanvasRender,
    isOpen, renderPresetBars, applyPreset, allPresets, BUILTIN_PRESETS,
    skinState, isSpecialPreset, resetToCustom, saveUserPreset, renameUserPreset, deleteUserPreset, clearUserPresets, loadUserPresets, saveUserPresets, findPreset, syncPanel,
    panelWidth() { return (panelEl && panelEl.offsetWidth) || 304; },
    currentId() { return panelNodeId; }
  };
})();
