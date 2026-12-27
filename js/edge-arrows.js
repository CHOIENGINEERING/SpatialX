/* SpatialX · edge-arrows.js — 连线箭头图案库 / edge arrow pattern library
 * 入口：连线工具栏图标、添加流程面板「连线与布局」、画布展示面板头部图标。
 * 数据：link.edgeArrow = { pattern, color, width, size, gap, prev:{arrow,route} }
 * 本地常用样式：localStorage.skw_edge_arrows_v1（saved / draft / defaultStyle）
 */
(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};
  const LS_KEY = 'skw_edge_arrows_v1';
  const W_MIN = 0.5, W_MAX = 40, W_DEF = 1.8;

  const clamp = (v, lo, hi) => {
    v = Number(v);
    if (!isFinite(v)) v = lo;
    return Math.max(lo, Math.min(hi, v));
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tr = s => (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;
  const toast = msg => { if (SKW.app && SKW.app.toast) SKW.app.toast(tr(msg)); };

  // ---------- 图案目录 ----------
  // cat: 'link' = 连接线端点箭头；'pattern' = 自由图案线（沿整条线布置）
  const PATTERNS = [
    { id: 'thin',        zh: '细箭头',             en: 'Thin arrow',               cat: 'link' },
    { id: 'blockSolid',  zh: '粗块实心箭头',       en: 'Solid block arrow',        cat: 'link' },
    { id: 'blockHollow', zh: '粗块空心箭头',       en: 'Hollow block arrow',       cat: 'link' },
    { id: 'double',      zh: '双头箭头',           en: 'Double-headed arrow',      cat: 'link', both: true },
    { id: 'round',       zh: '圆头箭头',           en: 'Round-head arrow',         cat: 'link' },
    { id: 'ortho',       zh: '直角 / 折角箭头',    en: 'Right-angle / elbow arrow', cat: 'pattern', route: 'ortho' },
    { id: 'curve',       zh: '曲线箭头',           en: 'Curved arrow',             cat: 'pattern', route: 'curve' },
    { id: 'dashed',      zh: '虚线箭头',           en: 'Dashed arrow',             cat: 'pattern' },
    { id: 'numberChain', zh: '编号圆点箭头链 01-04', en: 'Numbered arrow chain 01-04', cat: 'pattern' }
  ];
  const CAT_LABEL = { link: '连接线', pattern: '自由图案线' };
  const PMAP = {};
  PATTERNS.forEach(p => { PMAP[p.id] = p; });
  const getPat = id => PMAP[id] || null;

  // 纯 SVG 缩略图（64×32，currentColor）
  const THUMB = {
    thin: '<path d="M6 16h42" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M42 9l12 7-12 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    blockSolid: '<path d="M6 16h40" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M41 7L60 16 41 25Z" fill="currentColor"/>',
    blockHollow: '<path d="M6 16h36" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M41 7L60 16 41 25Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
    double: '<path d="M18 16h30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M37 8L56 16 37 24Z" fill="currentColor"/><path d="M27 8L8 16 27 24Z" fill="currentColor"/>',
    round: '<path d="M6 16h36" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="48" cy="16" r="7.5" fill="currentColor"/><circle cx="48" cy="16" r="2.9" class="ea-hollow"/>',
    ortho: '<path d="M5 23h20V9h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M39 3l13 6-13 6Z" fill="currentColor"/>',
    curve: '<path d="M5 24C16 24 16 9 31 9h9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M40 3l13 6-13 6Z" fill="currentColor"/>',
    dashed: '<path d="M5 16h6M15 16h6M25 16h6M35 16h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M42 7L60 16 42 25Z" fill="currentColor"/>',
    numberChain: '<path d="M15 16h4M30 16h4M45 16h4" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="11" cy="16" r="6.4" fill="currentColor"/><text x="11" y="16" dy=".35em" text-anchor="middle" font-size="5.2" font-weight="700" fill="#fff">01</text>' +
      '<circle cx="26" cy="16" r="6.4" fill="currentColor"/><text x="26" y="16" dy=".35em" text-anchor="middle" font-size="5.2" font-weight="700" fill="#fff">02</text>' +
      '<circle cx="41" cy="16" r="6.4" fill="currentColor"/><text x="41" y="16" dy=".35em" text-anchor="middle" font-size="5.2" font-weight="700" fill="#fff">03</text>' +
      '<circle cx="56" cy="16" r="6.4" fill="currentColor"/><text x="56" y="16" dy=".35em" text-anchor="middle" font-size="5.2" font-weight="700" fill="#fff">04</text>'
  };
  function thumbSVG(id, color) {
    const inner = THUMB[id] || '';
    const style = color ? ` style="color:${esc(color)}"` : '';
    return `<svg class="ea-thumb-svg" viewBox="0 0 64 32" fill="none" aria-hidden="true"${style}>${inner}</svg>`;
  }

  // UI 小图标
  const ICON = {
    entry: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h11"/><path d="M10 6l6 6-6 6"/><path d="M18 5v14" opacity=".55"/></svg>',
    head: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h12"/><path d="M11 6l6 6-6 6"/><path d="M20 7v10"/></svg>',
    palette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="8.5" cy="10" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="7.6" r="1.1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="10" r="1.1" fill="currentColor" stroke="none"/><path d="M12 20.2c1.2-1.6.4-3.7-1.6-3.7"/></svg>',
    auto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 5v4h4"/></svg>',
    width: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16"/><path d="M7 9l-3 3 3 3"/><path d="M17 9l3 3-3 3"/></svg>',
    size: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19l7-14 7 14"/><path d="M8 14h8"/></svg>',
    gap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8v8M9 8v8M15 8v8M20 8v8"/></svg>',
    save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>'
  };

  // ---------- 渲染：箭头图案（SVG overlay） ----------
  function wrap(out, pat, linkId) {
    const lid = linkId !== undefined ? linkId : curLinkId;
    return out ? `<g class="edge-arrow-pattern" data-pattern="${pat.id}"${lid ? ` data-link-id="${esc(lid)}"` : ''}>${out}</g>` : '';
  }
  let curLinkId = '';
  function tri(tipX, tipY, ang, L, W, fill, attrs) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const bx = tipX - dx * L, by = tipY - dy * L;
    const px = -dy, py = dx;
    const x1 = bx + px * W, y1 = by + py * W;
    const x2 = bx - px * W, y2 = by - py * W;
    return `<path d="M ${tipX.toFixed(1)} ${tipY.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${fill}"${attrs || ''}/>`;
  }
  function chev(tipX, tipY, ang, L, W, col, sw, op) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const bx = tipX - dx * L, by = tipY - dy * L;
    const px = -dy, py = dx;
    const x1 = bx + px * W, y1 = by + py * W;
    const x2 = bx - px * W, y2 = by - py * W;
    return `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${tipX.toFixed(1)} ${tipY.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${col}" stroke-width="${sw.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" opacity="${op == null ? 1 : op}"/>`;
  }

  function resolve(ea, ctx) {
    const pat = ea && getPat(ea.pattern);
    if (!pat) return null;
    const width = Number(ea.width) > 0 ? clamp(ea.width, W_MIN, W_MAX) : ctx.width;
    let dash = null;
    if (pat.id === 'dashed') {
      const g = clamp(ea.gap || 16, 4, 60);
      dash = g.toFixed(1) + ' ' + (g * 0.62).toFixed(1);
    }
    return {
      route: null,
      color: ea.color || ctx.color,
      width: width,
      dash: dash,
      arrow: pat.both ? 'both' : ctx.arrow
    };
  }

  function overlay(ea, r, ctx) {
    const pat = ea && getPat(ea.pattern);
    if (!pat || !r || !r.at) return '';
    curLinkId = (ctx && ctx.linkId) || '';
    const k = ctx.k || 1;
    const col = ea.color || ctx.color || '#2563EB';
    const size = clamp(ea.size || 100, 40, 260) / 100;
    const gap = clamp(ea.gap || 16, 3, 60) / k;
    const wBase = (Number(ctx.w) > 0 ? Number(ctx.w) : W_DEF) / k;
    // 线宽 → 箭头同步放大（粗细 0.5–40 时箭头 0.7×–4×）
    const wBoost = clamp(Math.pow(Math.max(W_MIN, wBase) / W_DEF, 0.55), 0.7, 4);
    const u = size * wBoost / k;
    const angF = clamp(Math.tan(clamp(ctx.angle || 40, 10, 120) * Math.PI / 360) / Math.tan(20 * Math.PI / 180), 0.2, 1.6);
    const L = 12.5 * u, W = 5.6 * u * angF;
    const arrow = ctx.arrow || 'end';
    const both = pat.both ? true : arrow === 'both';
    const noHead = (arrow === 'none' && !pat.both);
    const p0 = r.at(0), p1 = r.at(1);
    let out = '';

    if (pat.id === 'thin') {
      if (!noHead) {
        const swc = Math.max(wBase, 1.1 * u);
        if (both) out += chev(p0.x, p0.y, p0.ang + Math.PI, L * 0.95, W * 0.95, col, swc, 1);
        out += chev(p1.x, p1.y, p1.ang, L * 0.95, W * 0.95, col, swc, 1);
      }
      return wrap(out, pat);
    }
    if (pat.id === 'blockSolid' || pat.id === 'ortho' || pat.id === 'curve' || pat.id === 'dashed') {
      if (!noHead) {
        const ww = pat.id === 'blockSolid' ? W * 1.12 : W;
        if (both) out += tri(p0.x, p0.y, p0.ang + Math.PI, L, ww, col);
        out += tri(p1.x, p1.y, p1.ang, L, ww, col);
      }
      return wrap(out, pat);
    }
    if (pat.id === 'blockHollow') {
      if (!noHead) {
        const attrs = ` class="ea-hollow" stroke="${col}" stroke-width="${(Math.max(wBase, 1.1 * u)).toFixed(2)}" stroke-linejoin="round"`;
        if (both) out += tri(p0.x, p0.y, p0.ang + Math.PI, L, W, 'none', attrs);
        out += tri(p1.x, p1.y, p1.ang, L, W, 'none', attrs);
      }
      return wrap(out, pat);
    }
    if (pat.id === 'double') {
      out += tri(p0.x, p0.y, p0.ang + Math.PI, L, W, col);
      out += tri(p1.x, p1.y, p1.ang, L, W, col);
      return wrap(out, pat);
    }
    if (pat.id === 'round') {
      if (!noHead) {
        const dot = (pt, ang) => {
          const cx = pt.x - Math.cos(ang) * 4.2 * u, cy = pt.y - Math.sin(ang) * 4.2 * u;
          const rr = (4.9 * u).toFixed(1), ri = (1.9 * u).toFixed(1);
          return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rr}" fill="${col}"/>` +
                 `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${ri}" class="ea-hollow"/>`;
        };
        if (both) out += dot(p0, p0.ang + Math.PI);
        out += dot(p1, p1.ang);
      }
      return wrap(out, pat);
    }
    if (pat.id === 'numberChain') {
      const dist = Math.hypot(r.tx - r.sx, r.ty - r.sy);
      const n = dist < 110 ? 3 : 4;
      const ts = n === 4 ? [0.13, 0.37, 0.61, 0.85] : [0.16, 0.5, 0.84];
      const badges = ts.map(t => r.at(t));
      const rad = 9.4 * u;
      const thick = Math.max(wBase * 2.0, 3.4 * u);
      for (let i = 0; i < badges.length; i++) {
        const b = badges[i];
        if (i < badges.length - 1) {
          const nb = badges[i + 1];
          const ang = Math.atan2(nb.y - b.y, nb.x - b.x);
          const dx = Math.cos(ang), dy = Math.sin(ang);
          const x1 = b.x + dx * rad, y1 = b.y + dy * rad;
          const x2 = nb.x - dx * (rad + 2 * u), y2 = nb.y - dy * (rad + 2 * u);
          if (Math.hypot(x2 - x1, y2 - y1) > 2 * u) {
            out += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="${thick.toFixed(2)}" stroke-linecap="round"/>`;
            out += tri(x2 + dx * 2 * u, y2 + dy * 2 * u, ang, 8.6 * u, 4.4 * u, col);
          }
        } else if (!noHead) {
          const ang = p1.ang;
          const dx = Math.cos(ang), dy = Math.sin(ang);
          const x1 = b.x + dx * rad, y1 = b.y + dy * rad;
          const x2 = p1.x - dx * L * 0.9, y2 = p1.y - dy * L * 0.9;
          if (Math.hypot(x2 - x1, y2 - y1) > 2 * u) {
            out += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="${thick.toFixed(2)}" stroke-linecap="round"/>`;
          }
          out += tri(p1.x, p1.y, ang, L, W, col);
        }
      }
      badges.forEach((b, i) => {
        const num = '0' + (i + 1);
        out += `<circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${rad.toFixed(1)}" fill="${col}" stroke="var(--ea-hollow, #fff)" stroke-width="${(1.3 * u).toFixed(2)}"/>`;
        out += `<text x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" dy=".35em" text-anchor="middle" font-size="${(8.6 * u).toFixed(1)}" font-weight="700" fill="#ffffff" style="pointer-events:none;font-family:inherit;letter-spacing:-.02em">${num}</text>`;
      });
      return wrap(out, pat);
    }
    return '';
  }

  // ---------- 本地数据 ----------
  const SHAPES_OK = { solid: 1, hollow: 1, both: 1, none: 1 };
  const ENDS_OK = { touch: 1, gap: 1, edge: 1 };
  const DEF_DRAFT = {
    pattern: 'thin', color: '', width: 1.8, size: 100, gap: 16,
    arrowShape: 'solid', arrowSize: 1, arrowAngle: 40, cornerRadius: 8, endMode: 'touch', endGap: 8, dash: 'solid'
  };
  let data = { saved: [], draft: Object.assign({}, DEF_DRAFT), defaultStyle: null };
  const legalColor = v => /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v) : '';

  function normalize(src) {
    const s = src && typeof src === 'object' ? src : {};
    const sz = Number(s.size) > 0 ? clamp(s.size, 40, 260) : 100;
    return {
      pattern: getPat(s.pattern) ? s.pattern : '',
      color: legalColor(s.color),
      width: Number(s.width) > 0 ? clamp(s.width, W_MIN, W_MAX) : W_DEF,
      size: sz,
      gap: Number(s.gap) > 0 || s.gap === 0 ? clamp(s.gap, 3, 60) : 16,
      arrowShape: SHAPES_OK[s.arrowShape] ? s.arrowShape : 'solid',
      arrowSize: Number(s.arrowSize) > 0 ? clamp(s.arrowSize, 0.4, 3) : Math.round(sz) / 100,
      arrowAngle: Number(s.arrowAngle) > 0 ? clamp(s.arrowAngle, 10, 120) : 40,
      cornerRadius: (s.cornerRadius === 0 || Number(s.cornerRadius) > 0) ? clamp(s.cornerRadius, 0, 48) : 8,
      endMode: ENDS_OK[s.endMode] ? s.endMode : 'touch',
      endGap: (s.endGap === 0 || Number(s.endGap) > 0) ? clamp(s.endGap, 0, 48) : 8,
      dash: (s.dash === 'dashed' || s.dash === 'dotted') ? s.dash : 'solid'
    };
  }
  function normalizeSavedStyle(src) {
    const n = normalize(src);
    if (!n.pattern) n.pattern = DEF_DRAFT.pattern;
    return n;
  }
  function load() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { raw = null; }
    raw = raw && typeof raw === 'object' ? raw : {};
    data.saved = Array.isArray(raw.saved) ? raw.saved.filter(x => x && getPat(x.pattern)).map(x => Object.assign({ id: String(x.id || ('eas' + Math.random().toString(36).slice(2, 8))), name: String(x.name || '') }, normalizeSavedStyle(x))) : [];
    data.draft = Object.assign({}, DEF_DRAFT, normalize(raw.draft));
    if (!data.draft.pattern) data.draft.pattern = DEF_DRAFT.pattern;
    data.defaultStyle = raw.defaultStyle && typeof raw.defaultStyle === 'object' && Object.keys(raw.defaultStyle).length ? normalize(raw.defaultStyle) : null;
  }
  function saveLocal() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
  }

  // ---------- 链接操作 ----------
  function selectedLink() {
    if (SKW.FlowMap && SKW.FlowMap.selectedLink) {
      try { return SKW.FlowMap.selectedLink(); } catch (e) { /* ignore */ }
    }
    const id = SKW.app && SKW.app.selectedLinkId;
    if (!id) return null;
    const links = (SKW.Store && SKW.Store.state && SKW.Store.state.links) || [];
    return links.find(l => l.id === id) || null;
  }
  function linkById(id) {
    const links = (SKW.Store && SKW.Store.state && SKW.Store.state.links) || [];
    return links.find(l => l.id === id) || null;
  }
  function persistRender() {
    if (SKW.app && SKW.app.persist) SKW.app.persist();
    if (SKW.Canvas && SKW.Canvas.renderLinks) SKW.Canvas.renderLinks();
  }
  function styleMeta(style) {
    const st = normalize(style);
    const sm = st.arrowShape;
    const arrow = sm === 'both' ? 'both' : (sm === 'none' ? 'none' : 'end');
    const shape = (sm === 'both' || sm === 'none') ? 'solid' : sm;
    return { st: st, arrow: arrow, shape: shape };
  }
  function edgeStylePatch(style) {
    const m = styleMeta(style);
    const st = m.st;
    return {
      arrow: m.arrow,
      patch: {
        arrowShape: m.shape,
        arrowSize: clamp(st.arrowSize, 0.4, 3),
        arrowAngle: st.arrowAngle,
        cornerRadius: st.cornerRadius,
        endMode: st.endMode,
        endGap: st.endGap,
        width: clamp(st.width, W_MIN, W_MAX),
        dash: st.dash
      }
    };
  }
  function applyLink(link, style, opts) {
    if (!link) return false;
    if (style && style.pattern && !getPat(style.pattern)) return false;
    const st = normalize(style);
    const pat = st.pattern ? getPat(st.pattern) : null;
    const prev = (link.edgeArrow && link.edgeArrow.prev) ? link.edgeArrow.prev : { arrow: link.arrow || 'end', route: link.route || 'curve' };
    const meta = edgeStylePatch(st);
    if (pat) {
      link.edgeArrow = {
        pattern: pat.id,
        color: st.color,
        width: Number(st.width) > 0 ? clamp(st.width, W_MIN, W_MAX) : null,
        size: clamp(st.size || 100, 40, 260),
        gap: clamp(st.gap || 16, 3, 60),
        prev: prev
      };
      if (pat.route) link.route = pat.route;
      link.arrow = pat.both ? 'both' : meta.arrow;
    } else {
      if (link.edgeArrow) delete link.edgeArrow;
      link.arrow = meta.arrow;
    }
    link.edgeStyle = Object.assign({}, link.edgeStyle || {}, meta.patch);
    if (st.color) {
      link.edgeStyle.color = st.color;
      link.edgeMode = 'custom';
    } else if (!pat) {
      delete link.edgeStyle.color;
      if (link.edgeMode === 'custom') link.edgeMode = 'default';
    }
    if (opts && opts.skipRender) return true;
    persistRender();
    syncToolbars();
    return true;
  }
  function clearLink(link) {
    if (!link || !link.edgeArrow) return false;
    const ea = link.edgeArrow, pat = getPat(ea.pattern), prev = ea.prev || {};
    delete link.edgeArrow;
    if (prev.arrow) link.arrow = prev.arrow;
    if (pat && pat.route && prev.route) link.route = prev.route;
    persistRender();
    syncToolbars();
    return true;
  }
  function applyDefaultNew(link) {
    const st = data.defaultStyle ? normalize(data.defaultStyle) : null;
    if (!link || !st) return false;
    const pat = st.pattern ? getPat(st.pattern) : null;
    const meta = edgeStylePatch(st);
    if (pat) {
      link.edgeArrow = {
        pattern: pat.id,
        color: st.color,
        width: Number(st.width) > 0 ? clamp(st.width, W_MIN, W_MAX) : null,
        size: clamp(st.size || 100, 40, 260),
        gap: clamp(st.gap || 16, 3, 60),
        prev: { arrow: link.arrow || 'end', route: link.route || 'curve' }
      };
      if (pat.route) link.route = pat.route;
      link.arrow = pat.both ? 'both' : meta.arrow;
    } else {
      link.arrow = meta.arrow;
    }
    link.edgeStyle = Object.assign({}, link.edgeStyle || {}, meta.patch);
    if (st.color) { link.edgeStyle.color = st.color; link.edgeMode = 'custom'; }
    return true;
  }

  function patTitle(p) {
    const lang = (SKW.I18n && SKW.I18n.lang) ? SKW.I18n.lang() : 'zh';
    return lang === 'zh' ? (p.zh + ' · ' + p.en) : p.en;
  }

  function styleFromLink(link) {
    if (!link) return null;
    const D = (SKW.FlowMap && SKW.FlowMap.EDGE_GEOM_DEFAULTS) || {};
    const es = (link.edgeStyle && typeof link.edgeStyle === 'object') ? link.edgeStyle : {};
    const ea = link.edgeArrow || null;
    const pat = ea && getPat(ea.pattern);
    let shape = SHAPES_OK[es.arrowShape] ? es.arrowShape : (D.arrowShape || 'solid');
    if (link.arrow === 'both') shape = 'both';
    else if (link.arrow === 'none') shape = 'none';
    const col = ea ? (ea.color || '') : (link.edgeMode === 'custom' ? legalColor(es.color) : '');
    return normalize({
      pattern: pat ? pat.id : '',
      color: col,
      width: (ea && Number(ea.width) > 0) ? ea.width : (Number(es.width) > 0 ? es.width : 1.8),
      size: (ea && Number(ea.size) > 0) ? ea.size : Math.round((Number(es.arrowSize) > 0 ? Number(es.arrowSize) : 1) * 100),
      gap: (ea && Number(ea.gap) > 0) ? ea.gap : 16,
      arrowShape: shape,
      arrowSize: Number(es.arrowSize) > 0 ? es.arrowSize : 1,
      arrowAngle: Number(es.arrowAngle) > 0 ? es.arrowAngle : (D.arrowAngle || 40),
      cornerRadius: (es.cornerRadius === 0 || Number(es.cornerRadius) > 0) ? es.cornerRadius : (D.cornerRadius === undefined ? 8 : D.cornerRadius),
      endMode: ENDS_OK[es.endMode] ? es.endMode : (D.endMode || 'touch'),
      endGap: (es.endGap === 0 || Number(es.endGap) > 0) ? es.endGap : (D.endGap === undefined ? 8 : D.endGap),
      dash: es.dash || 'solid'
    });
  }

  function selectedFreeArrow() {
    if (SKW.FreeShapes && SKW.FreeShapes.selected) {
      try {
        const it = SKW.FreeShapes.selected();
        if (it && it.kind === 'arrow') return it;
      } catch (e) { /* ignore */ }
    }
    return null;
  }
  function styleFromFreeArrow(it) {
    if (!it) return null;
    return normalize({
      pattern: '',
      color: legalColor(it.color),
      width: Number(it.sw) > 0 ? clamp(it.sw, W_MIN, W_MAX) : 2.2,
      size: 100, gap: 16,
      arrowShape: it.both ? 'both' : 'solid',
      arrowSize: 1, arrowAngle: 40, cornerRadius: 8, endMode: 'touch', endGap: 8,
      dash: (it.dash === 'dashed' || it.dash === 'dotted') ? it.dash : 'solid'
    });
  }
  function applyFreeArrowStyle(it, style, opts) {
    if (!it) return false;
    const st = normalize(style);
    const pat = st.pattern ? getPat(st.pattern) : null;
    if (st.color) it.color = st.color;
    it.sw = clamp(st.width, W_MIN, W_MAX);
    it.dash = st.dash === 'dashed' ? 'dashed' : (st.dash === 'dotted' ? 'dotted' : '');
    it.both = st.arrowShape === 'both' || !!(pat && pat.both);
    if (!(opts && opts.skipRender)) {
      if (SKW.app && SKW.app.persist) SKW.app.persist();
      if (SKW.FreeShapes && SKW.FreeShapes.render) SKW.FreeShapes.render();
    }
    return true;
  }
  function allFreeArrows() {
    const out = [], seen = {};
    const st = (SKW.Store && SKW.Store.state) || {};
    const add = arr => (arr || []).forEach(it => {
      if (it && it.kind === 'arrow' && it.id && !seen[it.id]) { seen[it.id] = 1; out.push(it); }
    });
    add(st.freeShapes);
    (st.workspaces || []).forEach(w => add(w.freeShapes));
    return out;
  }

  function clearCurrent() {
    const link = selectedLink();
    const fa = !link ? selectedFreeArrow() : null;
    if (link) {
      if (link.edgeArrow) { clearLink(link); toast('已恢复原箭头'); }
      else toast('当前连线未使用图案箭头');
    } else if (fa) {
      fa.dash = '';
      fa.both = false;
      if (SKW.app && SKW.app.persist) SKW.app.persist();
      if (SKW.FreeShapes && SKW.FreeShapes.render) SKW.FreeShapes.render();
      toast('已恢复原箭头');
    } else if (data.defaultStyle) {
      data.defaultStyle = null;
      saveLocal();
      toast('已取消新连线默认箭头图案');
    }
    syncToolbars();
  }

  // ---------- 工具栏同步 ----------
  function syncToolbars() {
    const link = selectedLink();
    const ea = link && link.edgeArrow;
    if (link) {
      const dockA = document.getElementById('dock-edge-arrow');
      if (dockA && dockA.options && dockA.options.length) dockA.value = ARROW_SAFE(link.arrow);
      const dockR = document.getElementById('dock-edge-route');
      if (dockR && dockR.options && dockR.options.length) dockR.value = link.route || 'curve';
    }
    if (ea) {
      const eColor = document.getElementById('edge-color');
      if (eColor && ea.color) eColor.value = ea.color;
      const eWidth = document.getElementById('edge-width');
      if (eWidth && Number(ea.width) > 0 && document.activeElement !== eWidth) eWidth.value = ea.width;
      const eASize = document.getElementById('edge-arrow-size');
      if (eASize && document.activeElement !== eASize) eASize.value = (clamp(ea.size || 100, 40, 220) / 100).toFixed(2);
      const eDash = document.getElementById('edge-dash');
      if (eDash && ea.pattern === 'dashed') eDash.value = 'dashed';
      const preset = document.getElementById('edge-preset');
      if (preset) preset.value = '';
    }
  }
  function ARROW_SAFE(v) { return (v === 'both' || v === 'none') ? v : 'end'; }

  // ---------- 初始化 ----------
  function onLang() { syncToolbars(); }

  function init() {
    load();
    window.addEventListener('skw-lang-change', onLang);
    syncToolbars();
  }

  SKW.EdgeArrows = {
    PATTERNS,
    list: () => PATTERNS.slice(),
    get: getPat,
    thumb: thumbSVG,
    resolve,
    overlay,
    applyLink,
    clearLink,
    applyDefaultNew,
    applyPatternSelected(pattern) {
      const link = selectedLink();
      const style = normalize({ pattern: pattern, color: data.draft.color, width: data.draft.width, size: data.draft.size, gap: data.draft.gap });
      data.draft = Object.assign({}, data.draft, style);
      saveLocal();
      if (link) return applyLink(link, style);
      data.defaultStyle = normalizeSavedStyle(style);
      saveLocal();
      return true;
    },
    clearSelected() { return clearCurrent(); },
    syncToolbars: syncToolbars,
    styleFromLink: styleFromLink,
    savedList: () => data.saved.slice(),
    init: init
  };

  if (SKW.I18n && SKW.I18n.addDict) {
    SKW.I18n.addDict({
      '箭头图案库': 'Arrow pattern library',
      '箭头图案库 · Arrow patterns': 'Arrow pattern library',
      '箭头图案': 'Arrow patterns',
      '箭头图案 · Arrow patterns': 'Arrow patterns',
      '关闭': 'Close',
      '颜色': 'Color',
      '颜色 · Color': 'Color',
      '线宽': 'Line width',
      '线宽 · Line width': 'Line width',
      '大小': 'Size',
      '大小 · Size': 'Size',
      '间距': 'Gap',
      '间距 · Gap': 'Gap',
      '跟随连线颜色': 'Follow link color',
      '保存当前样式到本地': 'Save current style locally',
      '保存当前样式到本地 · Save style': 'Save current style locally',
      '取消图案 / 恢复原箭头': 'Cancel pattern / restore original arrow',
      '取消图案 / 恢复原箭头 · Restore original arrow': 'Cancel pattern / restore original arrow',
      '删除': 'Delete',
      '细箭头': 'Thin arrow',
      '粗块实心箭头': 'Solid block arrow',
      '粗块空心箭头': 'Hollow block arrow',
      '双头箭头': 'Double-headed arrow',
      '圆头箭头': 'Round-head arrow',
      '直角 / 折角箭头': 'Right-angle / elbow arrow',
      '曲线箭头': 'Curved arrow',
      '虚线箭头': 'Dashed arrow',
      '编号圆点箭头链 01-04': 'Numbered arrow chain 01-04',
      'PPT 装饰箭头': 'PPT decorative arrow',
      '回环 / 回路箭头': 'Loop-back arrow',
      '已应用箭头图案': 'Arrow pattern applied',
      '已设为新连线默认箭头': 'Set as default arrow for new links',
      '已保存箭头样式到本地': 'Arrow style saved locally',
      '已恢复原箭头': 'Original arrow restored',
      '当前连线未使用图案箭头': 'This link has no pattern arrow',
      '已取消新连线默认箭头图案': 'Default arrow pattern cleared for new links',
      '已删除保存的箭头样式': 'Saved arrow style deleted',
      '先选一种箭头图案': 'Pick an arrow pattern first',
      '已应用到指定连线': 'Applied to link',
      '参数': 'Parameters',
      '形状': 'Shape',
      '实心箭头': 'Solid arrow',
      '空心箭头': 'Hollow arrow',
      '线形箭头': 'Line arrow',
      '粗块箭头': 'Block arrow',
      '无箭头': 'No arrow',
      '粗细': 'Width',
      '角度': 'Angle',
      '圆角': 'Corner radius',
      '端距': 'End gap',
      '虚线/实线': 'Dashed / solid',
      '实线': 'Solid',
      '虚线': 'Dashed',
      '点线': 'Dotted',
      '端接': 'End mode',
      '贴边': 'Touch',
      '留间距': 'Gap',
      '穿过': 'Through',
      '回到节点边': 'Node edge',
      '图案间距': 'Pattern gap',
      '预设': 'Presets',
      '全部同款': 'Apply to all',
      '把当前箭头样式一键套用到全部连线': 'Apply current arrow style to all links',
      '保存当前': 'Save',
      '保存当前箭头设计到本地': 'Save current arrow design locally',
      '清除图案': 'Clear pattern',
      '恢复默认': 'Restore default',
      '恢复默认箭头设置': 'Restore default arrow settings',
      '我的箭头样式': 'My arrow styles',
      '暂无保存的箭头样式': 'No saved arrow styles yet',
      '重命名': 'Rename',
      '样式': 'Style',
      '已重命名': 'Renamed',
      '已恢复默认箭头': 'Default arrow restored',
      '已全部套用同款箭头': 'Applied same arrow style to all links',
      '已套用箭头预设': 'Arrow preset applied',
      '没有可套用的连线': 'No links to apply',
      '已绑定选中连线：点其他连线自动切换': 'Bound to selected link: click another link to auto-switch',
      '未选中连线：当前参数作为新连线默认': 'No link selected: current params become default for new links',
      '已绑定独立图案箭头：改参数实时生效': 'Bound to standalone pattern arrow: edits apply live',
      '独立图案箭头': 'Standalone pattern arrow',
      '连接线': 'Links',
      '自由图案线': 'Pattern lines',
      '端点箭头': 'endpoint arrow',
      '整线图案': 'line-wide pattern',
      '当前线型不适用': 'Not applicable to this line type',
      '标准蓝 · 实心单向': 'Standard blue · solid single',
      '粗块黑 · 加粗单向': 'Bold black · thick single',
      '空心橙 · 单向': 'Hollow orange · single',
      '线形青 · 单向': 'Line teal · single',
      '双头紫 · 双向': 'Double purple · both ends',
      '虚线灰 · 留间距': 'Dashed gray · gap',
      '无箭头 · 细线': 'No arrow · thin line'
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
