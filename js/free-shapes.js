/* SpatialX · free-shapes.js — 自由形状库（仅 Create 入口，独立于添加流程「笔记形状」） + 独立图案线 / 箭头
 * - Draw.io 风格通用图形 / 流程图 / 块箭头 / 框面板，分类折叠 + 搜索
 * - 独立图案线 / 箭头：粗块实心 / 空心 / 双头 / U 型 / 回路 / 顺逆时针弧线 / 波浪 / 虚线 / 编号链
 * - 自由放在画布任意位置（不粘节点）：拖动、四角缩放、旋转、调色、复制、删除
 * - 数据：workspace.freeShapes = [{ id, kind:'shape'|'arrow', key, x, y, w, h, rot, color, fill, sw, dash, both }]
 * - 与普通连线共存：选中自由形状时隐藏 edge-bar，选中连线 / 节点时自动取消自由形状选择
 */
(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};
  const LS_CATS = 'skw_fs_cats_v1';

  const clamp = (v, lo, hi) => { v = Number(v); if (!isFinite(v)) v = lo; return Math.max(lo, Math.min(hi, v)); };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tr = s => (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;
  const lang = () => (SKW.I18n && SKW.I18n.lang) ? SKW.I18n.lang() : 'zh';
  const toast = msg => { if (SKW.app && SKW.app.toast) SKW.app.toast(tr(msg)); };
  const f = n => { const v = Math.round(Number(n) * 100) / 100; return Number.isFinite(v) ? String(v) : '0'; };
  const uid = p => (SKW.U && SKW.U.uid) ? SKW.U.uid(p || 'fs') : ((p || 'fs') + '_' + Math.random().toString(36).slice(2, 9));
  const hexOk = (v, fb) => /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v) : fb;

  // =====================================================================
  // 图形几何（本地坐标 0..w, 0..h）
  // =====================================================================
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    return `M ${f(x + r)} ${f(y)} H ${f(x + w - r)} Q ${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)} V ${f(y + h - r)} Q ${f(x + w)} ${f(y + h)} ${f(x + w - r)} ${f(y + h)} H ${f(x + r)} Q ${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - r)} V ${f(y + r)} Q ${f(x)} ${f(y)} ${f(x + r)} ${f(y)} Z`;
  }
  function dashAttr(st) {
    if (!st.dash) return '';
    const g = st.sw > 0 ? st.sw : 2;
    if (st.dash === 'dashed') return ` stroke-dasharray="${f(Math.max(5, g * 4))} ${f(Math.max(3, g * 2.5))}"`;
    if (st.dash === 'dotted') return ` stroke-dasharray="${f(Math.max(1.2, g))} ${f(Math.max(2.4, g * 2))}" stroke-linecap="round"`;
    return '';
  }
  function shapeBody(key, w, h, st) {
    const stroke = st.stroke || '#334155';
    const fill = st.fill || '#ffffff';
    const sw = st.sw > 0 ? st.sw : 2;
    const A = `fill="${fill}" stroke="${stroke}" stroke-width="${f(sw)}" stroke-linejoin="round" stroke-linecap="round"${dashAttr(st)}`;
    const P = d => `<path d="${d}" ${A}/>`;
    const L = (x1, y1, x2, y2) => `<path d="M ${f(x1)} ${f(y1)} L ${f(x2)} ${f(y2)}" fill="none" stroke="${stroke}" stroke-width="${f(sw)}" stroke-linecap="round"/>`;
    const X = u => f(w * u), Y = v => f(h * v);
    const p = 2, cx = w / 2, cy = h / 2;

    switch (key) {
      case 'rect': return P(`M ${p} ${p} H ${f(w - p)} V ${f(h - p)} H ${p} Z`);
      case 'round': return P(rr(p, p, w - 2 * p, h - 2 * p, Math.min(w, h) * 0.16));
      case 'ellipse':
      case 'circle':
      case 'connector':
        return `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(w / 2 - p)}" ry="${f(h / 2 - p)}" ${A}/>`;
      case 'capsule':
        return P(rr(p, p, w - 2 * p, h - 2 * p, (h - 2 * p) / 2));
      case 'triangle':
        return P(`M ${f(cx)} ${p} L ${f(w - p)} ${f(h - p)} H ${p} Z`);
      case 'diamond':
        return P(`M ${f(cx)} ${p} L ${f(w - p)} ${f(cy)} L ${f(cx)} ${f(h - p)} L ${p} ${f(cy)} Z`);
      case 'parallelogram': {
        const sk = Math.min(w * 0.2, h * 0.55);
        return P(`M ${f(sk)} ${p} H ${f(w - p)} L ${f(w - sk)} ${f(h - p)} H ${p} Z`);
      }
      case 'trapezoid': {
        const k = w * 0.2;
        return P(`M ${f(k)} ${p} H ${f(w - k)} L ${f(w - p)} ${f(h - p)} H ${p} Z`);
      }
      case 'hexagon':
      case 'prep': {
        const ins = Math.min(w * 0.24, h * 0.5);
        return P(`M ${f(ins)} ${p} H ${f(w - ins)} L ${f(w - p)} ${f(cy)} L ${f(w - ins)} ${f(h - p)} H ${f(ins)} L ${p} ${f(cy)} Z`);
      }
      case 'pentagon':
        return P(`M ${f(cx)} ${p} L ${f(w - p)} ${f(h * 0.4)} L ${f(w * 0.82)} ${f(h - p)} H ${f(w * 0.18)} L ${p} ${f(h * 0.4)} Z`);
      case 'octagon': {
        const c = Math.min(w, h) * 0.28;
        return P(`M ${f(c)} ${p} H ${f(w - c)} L ${f(w - p)} ${f(c)} V ${f(h - c)} L ${f(w - c)} ${f(h - p)} H ${f(c)} L ${p} ${f(h - c)} V ${f(c)} Z`);
      }
      case 'star': {
        const ox = cx, oy = cy, R = Math.min(w, h) / 2 - p, r = R * 0.42;
        let d = '';
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + i * Math.PI / 5;
          const rad = i % 2 ? r : R;
          d += (i ? ' L ' : 'M ') + f(ox + Math.cos(a) * rad) + ' ' + f(oy + Math.sin(a) * rad);
        }
        return P(d + ' Z');
      }
      case 'cross': {
        const t = Math.min(w, h) * 0.34;
        const x1 = cx - t / 2, x2 = cx + t / 2, y1 = cy - t / 2, y2 = cy + t / 2;
        return P(`M ${f(x1)} ${p} H ${f(x2)} V ${f(y1)} H ${f(w - p)} V ${f(y2)} H ${f(x2)} V ${f(h - p)} H ${f(x1)} V ${f(y2)} H ${p} V ${f(y1)} H ${f(x1)} Z`);
      }
      case 'cloud':
        return P(`M ${X(.26)} ${Y(.82)} C ${X(.10)} ${Y(.82)} ${X(.05)} ${Y(.60)} ${X(.20)} ${Y(.50)} C ${X(.18)} ${Y(.26)} ${X(.44)} ${Y(.14)} ${X(.58)} ${Y(.32)} C ${X(.70)} ${Y(.16)} ${X(.90)} ${Y(.26)} ${X(.86)} ${Y(.48)} C ${X(.99)} ${Y(.56)} ${X(.96)} ${Y(.82)} ${X(.80)} ${Y(.82)} C ${X(.72)} ${Y(.94)} ${X(.34)} ${Y(.94)} ${X(.26)} ${Y(.82)} Z`);
      case 'cylinder':
      case 'database': {
        const ry = Math.min(h * 0.15, w * 0.32);
        return `<ellipse cx="${f(cx)}" cy="${f(h - p - ry)}" rx="${f(w / 2 - p)}" ry="${f(ry)}" ${A}/>` +
          `<ellipse cx="${f(cx)}" cy="${f(p + ry)}" rx="${f(w / 2 - p)}" ry="${f(ry)}" ${A}/>` +
          `<path d="M ${p} ${f(p + ry)} V ${f(h - p - ry)} M ${f(w - p)} ${f(p + ry)} V ${f(h - p - ry)}" fill="none" stroke="${stroke}" stroke-width="${f(sw)}"/>`;
      }
      case 'document':
      case 'fc-document': {
        const r = 8, wy = h - p, amp = Math.min(h * 0.14, 14);
        return P(`M ${f(p + r)} ${p} H ${f(w - p - r)} Q ${f(w - p)} ${p} ${f(w - p)} ${f(p + r)} V ${f(wy - amp * 0.9)} ` +
          `C ${f(w * 0.78)} ${f(wy - amp * 2.2)} ${f(w * 0.66)} ${f(wy + amp * 0.6)} ${f(w * 0.5)} ${f(wy - amp * 0.8)} ` +
          `S ${f(w * 0.22)} ${f(wy + amp * 0.2)} ${f(p + r)} ${f(wy - amp * 0.9)} V ${f(p + r)} Q ${p} ${p} ${f(p + r)} ${p} Z`);
      }
      case 'note': {
        const c = Math.min(16, w * 0.2);
        return P(`M ${p} ${p} H ${f(w - c)} L ${f(w - p)} ${f(p + c)} V ${f(h - p)} H ${p} Z`) +
          `<path d="M ${f(w - c)} ${p} V ${f(p + c)} H ${f(w - p)}" fill="none" stroke="${stroke}" stroke-width="${f(sw)}"/>`;
      }
      case 'callout': {
        const bh = h * 0.76;
        return P(rr(p, p, w - 2 * p, bh - p, Math.min(10, w * 0.08))) +
          P(`M ${f(w * 0.2)} ${f(bh)} L ${f(w * 0.14)} ${f(h - p)} L ${f(w * 0.38)} ${f(bh)} Z`);
      }
      case 'panel': {
        const hy = Math.min(30, h * 0.26);
        return P(rr(p, p, w - 2 * p, h - 2 * p, 10)) +
          `<path d="M ${p + 8} ${p} H ${f(w - p - 8)} Q ${f(w - p)} ${p} ${f(w - p)} ${f(p + 8)} V ${f(p + hy)} H ${p} V ${f(p + 8)} Q ${p} ${p} ${f(p + 8)} ${p} Z" fill="${fill}" stroke="${stroke}" stroke-width="${f(sw)}"${dashAttr(st)}/>` +
          L(p, p + hy, w - p, p + hy) +
          `<circle cx="${f(p + 13)}" cy="${f(p + hy / 2)}" r="2.2" fill="${stroke}"/><circle cx="${f(p + 21)}" cy="${f(p + hy / 2)}" r="2.2" fill="${stroke}" opacity=".65"/><circle cx="${f(p + 29)}" cy="${f(p + hy / 2)}" r="2.2" fill="${stroke}" opacity=".4"/>`;
      }
      case 'frame':
      case 'lane': {
        const hy = Math.min(30, h * 0.24);
        let out = P(rr(p, p, w - 2 * p, h - 2 * p, 2)) + L(p, p + hy, w - p, p + hy);
        if (key === 'lane') out += L(f(w * 0.18), p + hy, f(w * 0.18), h - p);
        else out += `<path d="M ${f(w - p - 18)} ${f(p + hy / 2 + 4)} V ${h - p - 12}" fill="none" stroke="${stroke}" stroke-width="${f(sw)}" opacity=".35"/>`;
        return out;
      }
      case 'manual-op': {
        const k = w * 0.18;
        return P(`M ${p} ${p} H ${f(w - p)} L ${f(w - k)} ${f(h - p)} H ${f(k)} Z`);
      }
      case 'manual-input': {
        const sk = h * 0.22;
        return P(`M ${p} ${f(p + sk)} L ${f(w - p)} ${p} V ${f(h - p)} H ${p} Z`);
      }
      case 'delay': {
        const r = (h - 2 * p) / 2;
        return P(`M ${p} ${p} H ${f(w * 0.58)} A ${f(r)} ${f(r)} 0 0 1 ${f(w * 0.58)} ${f(h - p)} H ${p} Z`);
      }
      case 'display':
        return P(`M ${f(w * 0.16)} ${p} H ${f(w - p)} L ${f(w * 0.82)} ${f(cy)} L ${f(w - p)} ${f(h - p)} H ${f(w * 0.16)} C ${p} ${f(h * 0.78)} ${p} ${f(h * 0.22)} ${f(w * 0.16)} ${p} Z`);
      case 'offpage':
        return P(`M ${p} ${p} H ${f(w - p)} V ${f(h * 0.7)} L ${f(cx)} ${f(h - p)} L ${p} ${f(h * 0.7)} Z`);
      case 'stored-data':
        return P(`M ${f(w * 0.16)} ${p} H ${f(w * 0.84)} C ${f(w - p)} ${f(h * 0.3)} ${f(w - p)} ${f(h * 0.7)} ${f(w * 0.84)} ${f(h - p)} H ${f(w * 0.16)} C ${p} ${f(h * 0.7)} ${p} ${f(h * 0.3)} ${f(w * 0.16)} ${p} Z`);
      case 'internal-storage': {
        const vx = w * 0.22, hy2 = h * 0.28;
        return P(`M ${p} ${p} H ${f(w - p)} V ${f(h - p)} H ${p} Z`) + L(vx, p, vx, h - p) + L(vx, hy2, w - p, hy2);
      }
      case 'subprocess': {
        const bx = Math.min(w * 0.12, 22);
        return P(rr(p, p, w - 2 * p, h - 2 * p, 3)) + L(p + bx, p + 7, p + bx, h - p - 7) + L(w - p - bx, p + 7, w - p - bx, h - p - 7);
      }
      // ---- 块箭头 / 燕尾 ----
      case 'block-right': {
        const sh = h * 0.36, sy = (h - sh) / 2, hx = w * 0.62;
        return P(`M ${p} ${f(sy)} H ${f(hx)} V ${f(h * 0.06)} L ${f(w - p)} ${f(cy)} L ${f(hx)} ${f(h * 0.94)} V ${f(sy + sh)} H ${p} Z`);
      }
      case 'block-left': {
        const sh = h * 0.36, sy = (h - sh) / 2, hx = w * 0.38;
        return P(`M ${f(w - p)} ${f(sy)} H ${f(hx)} V ${f(h * 0.06)} L ${p} ${f(cy)} L ${f(hx)} ${f(h * 0.94)} V ${f(sy + sh)} H ${f(w - p)} Z`);
      }
      case 'block-up': {
        const sw2 = w * 0.36, sx = (w - sw2) / 2, hy = h * 0.38;
        return P(`M ${f(sx)} ${f(h - p)} V ${f(hy)} H ${f(w * 0.06)} L ${f(cx)} ${p} L ${f(w * 0.94)} ${f(hy)} H ${f(sx + sw2)} V ${f(h - p)} Z`);
      }
      case 'block-down': {
        const sw2 = w * 0.36, sx = (w - sw2) / 2, hy = h * 0.62;
        return P(`M ${f(sx)} ${p} V ${f(hy)} H ${f(w * 0.06)} L ${f(cx)} ${f(h - p)} L ${f(w * 0.94)} ${f(hy)} H ${f(sx + sw2)} V ${p} Z`);
      }
      case 'block-double-h': {
        const sh = h * 0.36, sy = (h - sh) / 2, hl = w * 0.2, hr = w * 0.8;
        return P(`M ${p} ${f(cy)} L ${f(hl)} ${f(h * 0.06)} V ${f(sy)} H ${f(hr)} V ${f(h * 0.06)} L ${f(w - p)} ${f(cy)} L ${f(hr)} ${f(h * 0.94)} V ${f(sy + sh)} H ${f(hl)} V ${f(h * 0.94)} Z`);
      }
      case 'block-double-v': {
        const sw2 = w * 0.36, sx = (w - sw2) / 2, ht = h * 0.2, hb = h * 0.8;
        return P(`M ${f(cx)} ${p} L ${f(w * 0.94)} ${f(ht)} H ${f(sx + sw2)} V ${f(hb)} H ${f(w * 0.94)} L ${f(cx)} ${f(h - p)} L ${f(w * 0.06)} ${f(hb)} H ${f(sx)} V ${f(ht)} H ${f(w * 0.06)} Z`);
      }
      case 'block-u': {
        const t = Math.min(h * 0.26, w * 0.22);
        const xL = p, xRw = w - p, xc = xRw - t / 2, hb = h * 0.38, hw = Math.max(t * 0.95, 10);
        return P(`M ${f(xL)} ${p} H ${f(xL + t)} V ${f(h - p - t)} H ${f(xRw - t)} V ${f(hb)} H ${f(xc - hw)} L ${f(xc)} ${p} L ${f(xc + hw)} ${f(hb)} H ${f(xRw)} V ${f(h - p)} H ${f(xL)} Z`);
      }
      case 'chevron-shape': {
        return P(`M ${p} ${p} H ${f(w * 0.7)} L ${f(w - p)} ${f(cy)} L ${f(w * 0.7)} ${f(h - p)} H ${p} L ${f(w * 0.36)} ${f(cy)} Z`);
      }
      default:
        return P(`M ${p} ${p} H ${f(w - p)} V ${f(h - p)} H ${p} Z`);
    }
  }

  // =====================================================================
  // 独立图案线 / 箭头几何（本地坐标 0..w, 0..h）
  // =====================================================================
  // 空心预设箭头：默认实心填充当前颜色，这三种默认无填充（用户选填充色后照样生效）
  const HOLLOW_KEYS = { 'a-block-hollow': 1, 'a-double-hollow': 1, 'a-fat-hollow': 1 };
  function arrowFillOf(it) {
    const col = hexOk(it && it.color, '#2563EB');
    const fv = String((it && it.fill) || '');
    if (/^#[0-9a-fA-F]{6}$/.test(fv)) return fv;
    return HOLLOW_KEYS[it && it.key] ? 'none' : col;
  }
  function triHead(tipX, tipY, ang, L, W, col, sw, fillCol) {
    const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx;
    const bx = tipX - dx * L, by = tipY - dy * L;
    const x1 = bx + px * W, y1 = by + py * W, x2 = bx - px * W, y2 = by - py * W;
    const fl = (fillCol === 'none' || fillCol === false) ? 'none' : (fillCol || col);
    return `<path d="M ${f(tipX)} ${f(tipY)} L ${f(x1)} ${f(y1)} L ${f(x2)} ${f(y2)} Z" fill="${fl}" stroke="${col}" stroke-width="${f(sw)}" stroke-linejoin="round"/>`;
  }
  function chevHead(tipX, tipY, ang, L, W, col, sw, fillCol) {
    const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx;
    const bx = tipX - dx * L, by = tipY - dy * L;
    const x1 = bx + px * W, y1 = by + py * W, x2 = bx - px * W, y2 = by - py * W;
    const nx = tipX - dx * L * 0.6, ny = tipY - dy * L * 0.6;
    const fl = (fillCol === 'none' || fillCol === false) ? 'none' : (fillCol || col);
    return `<path d="M ${f(tipX)} ${f(tipY)} L ${f(x1)} ${f(y1)} L ${f(nx)} ${f(ny)} L ${f(x2)} ${f(y2)} Z" fill="${fl}" stroke="${col}" stroke-width="${f(sw)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  function arrowDash(key, st) {
    let d = st.dash || '';
    if (!d && key === 'a-dashed') d = 'dashed';
    if (!d && key === 'a-dotted') d = 'dotted';
    if (!d) return '';
    const sw = st.sw > 0 ? st.sw : 2;
    if (d === 'dashed') return ` stroke-dasharray="${f(Math.max(6, sw * 3.6))} ${f(Math.max(4, sw * 2.4))}"`;
    if (d === 'dotted') return ` stroke-dasharray="${f(Math.max(1.2, sw * 0.9))} ${f(Math.max(3, sw * 2.2))}" stroke-linecap="round"`;
    return '';
  }
  function arrowBody(key, w, h, st) {
    const col = st.color || '#2563EB';
    const sw = st.sw > 0 ? st.sw : 2;
    const both = !!st.both;
    // 轮廓 = col（边框色），内部 = F（填充色；默认实心跟随当前颜色，空心预设默认 none）
    const F = (st.fill && st.fill !== 'none') ? st.fill : (HOLLOW_KEYS[key] ? 'none' : col);
    const X0 = 4, X1 = w - 4, CY = h / 2;
    // 箭头大小随线宽同步缩放（sw 0.5–40）
    const L = Math.max(8, Math.min(Math.max(22, h * 0.95), Math.max(h * 0.34, sw * 2.6))), W = L * 0.46;
    const line = d => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(sw)}" stroke-linecap="round" stroke-linejoin="round"${arrowDash(key, st)}/>`;
    let out = '';

    switch (key) {
      case 'a-thin':
      case 'a-chevron': {
        const heavy = key === 'a-chevron' ? 1.7 : 1;
        const n = key === 'a-chevron' ? 3 : 1;
        out += line(`M ${X0} ${f(CY)} H ${X1 - L * 0.6}`);
        for (let i = 0; i < n; i++) {
          const tx = X1 - i * L * 1.35;
          const op = i ? (1 - i * 0.22).toFixed(2) : '1';
          out += `<g${i ? ` opacity="${op}"` : ''}>` + chevHead(tx, CY, 0, L * (i ? 0.9 : 1.05), W * (i ? 0.85 : 1), col, sw * (i ? 0.85 : 1) * heavy, F) + `</g>`;
        }
        if (both) out += chevHead(X0, CY, Math.PI, L, W, col, sw * heavy, F);
        return out;
      }
      case 'a-block-solid':
      case 'a-dashed':
      case 'a-dotted': {
        const sx = X0 + (both ? L * 0.85 : 0), ex = X1 - L * 0.85;
        out += line(`M ${f(sx)} ${f(CY)} H ${f(ex)}`);
        out += triHead(X1, CY, 0, L, W * 1.12, col, sw, F);
        if (both) out += triHead(X0, CY, Math.PI, L, W * 1.12, col, sw, F);
        return out;
      }
      case 'a-block-hollow': {
        const sx = X0 + (both ? L * 0.85 : 0), ex = X1 - L * 0.85;
        out += line(`M ${f(sx)} ${f(CY)} H ${f(ex)}`);
        out += triHead(X1, CY, 0, L, W * 1.08, col, sw, F);
        if (both) out += triHead(X0, CY, Math.PI, L, W * 1.08, col, sw, F);
        return out;
      }
      case 'a-double':
      case 'a-double-hollow': {
        const sx = X0 + (both ? L * 0.85 : 0), ex = X1 - L * 0.85;
        out += line(`M ${f(sx)} ${f(CY)} H ${f(ex)}`);
        if (both) out += triHead(X0, CY, Math.PI, L, W, col, sw, F);
        out += triHead(X1, CY, 0, L, W, col, sw, F);
        return out;
      }
      case 'a-round': {
        const R = Math.max(6, Math.min(14, h * 0.22));
        const sx = X0 + (both ? R * 1.4 : 0), ex = X1 - R * 1.1;
        out += line(`M ${f(sx)} ${f(CY)} H ${f(ex)}`);
        const cx = X1 - R * 1.1 - R, cy = CY;
        out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R * 0.62)}" fill="${F}" stroke="${col}" stroke-width="${f(sw)}"/>`;
        if (both) out += `<circle cx="${f(X0 + R)}" cy="${f(CY)}" r="${f(R * 0.62)}" fill="${F}" stroke="${col}" stroke-width="${f(sw)}"/>`;
        return out;
      }
      case 'a-curve': {
        const y0 = h * 0.76, y1 = h * 0.24;
        const sx = X0 + (both ? L * 0.8 : 0);
        out += line(`M ${f(sx)} ${f(y0)} C ${f(w * 0.32)} ${f(y0)} ${f(w * 0.32)} ${f(y1)} ${f(w * 0.58)} ${f(y1)} H ${f(X1 - L * 0.85)}`);
        out += triHead(X1, y1, 0, L, W, col, sw, F);
        if (both) out += triHead(X0, y0, Math.PI, L, W, col, sw, F);
        return out;
      }
      case 'a-ortho': {
        const y0 = h * 0.72, y1 = h * 0.24;
        const sx = X0 + (both ? L * 0.8 : 0);
        out += line(`M ${f(sx)} ${f(y0)} H ${f(w * 0.4)} V ${f(y1)} H ${f(X1 - L * 0.85)}`);
        out += triHead(X1, y1, 0, L, W, col, sw, F);
        if (both) out += triHead(X0, y0, Math.PI, L, W, col, sw, F);
        return out;
      }
      case 'a-loop': {
        const e0 = { x: w * 0.62, y: h * 0.8 };
        const e1 = { x: w * 0.78, y: h * 0.56 };
        out += line(`M ${f(e0.x)} ${f(e0.y)} C ${f(w * 0.26)} ${f(h * 0.8)} ${f(w * 0.12)} ${f(h * 0.42)} ${f(w * 0.34)} ${f(h * 0.26)} C ${f(w * 0.54)} ${f(h * 0.10)} ${f(w * 0.84)} ${f(h * 0.24)} ${f(e1.x)} ${f(e1.y + L * 0.8)}`);
        out += triHead(e1.x, e1.y, Math.PI * 0.42, L, W, col, sw, F);
        if (both) out += triHead(e0.x, e0.y, 0, L, W, col, sw, F);
        out += `<circle cx="${f(e0.x)}" cy="${f(e0.y)}" r="${f(Math.max(3, sw * 1.4))}" fill="${col}"/>`;
        return out;
      }
      case 'a-u': {
        const lx = X0 + 10, rx = X1 - 10, top = h * 0.16, base = h * 0.52;
        out += line(`M ${f(lx)} ${f(top)} V ${f(base)} C ${f(lx)} ${f(h * 0.9)} ${f(rx)} ${f(h * 0.9)} ${f(rx)} ${f(base)} V ${f(top + L * 0.85)}`);
        out += triHead(rx, top, -Math.PI / 2, L, W, col, sw, F);
        if (both) out += triHead(lx, top, Math.PI / 2, L, W, col, sw, F);
        return out;
      }
      case 'a-arc-cw':
      case 'a-arc-ccw': {
        const cw = key === 'a-arc-cw';
        const cx = w / 2, cy = h * 0.56;
        const rx = Math.max(10, (w - 2 * X0 - 2 * L) / 2), ry = Math.max(8, h * 0.34);
        const rad = d => d * Math.PI / 180;
        const a0 = cw ? rad(160) : rad(20);
        const a1 = cw ? rad(345) : rad(-165);
        const dir = cw ? 1 : -1;
        const pt = a => ({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
        const trim = Math.min(0.5, (L * 0.9) / Math.max(rx, 10)) * dir;
        const p0 = pt(a0), pa = pt(a1 - trim), pe = pt(a1);
        const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
        const sweep = cw ? 1 : 0;
        out += line(`M ${f(p0.x)} ${f(p0.y)} A ${f(rx)} ${f(ry)} 0 ${large} ${sweep} ${f(pa.x)} ${f(pa.y)}`);
        const tang = a => cw ? Math.atan2(ry * Math.cos(a), -rx * Math.sin(a)) : Math.atan2(-ry * Math.cos(a), rx * Math.sin(a));
        out += triHead(pe.x, pe.y, tang(a1), L, W, col, sw, F);
        if (both) out += triHead(p0.x, p0.y, tang(a0) + Math.PI, L, W, col, sw, F);
        return out;
      }
      case 'a-wave': {
        const amp = h * 0.26, N = 28;
        const xs = w - 2 * X0 - L;
        const pts = [];
        for (let i = 0; i <= N; i++) {
          const t = i / N;
          pts.push({ x: X0 + xs * t, y: CY + amp * Math.sin(t * Math.PI * 4) });
        }
        let d = 'M ' + pts.map(p => f(p.x) + ' ' + f(p.y)).join(' L ');
        d += ` H ${f(X1 - L * 0.85)}`;
        out += line(d);
        out += triHead(X1, CY, 0, L, W, col, sw, F);
        if (both) out += triHead(X0, CY, Math.PI, L, W, col, sw, F);
        return out;
      }
      case 'a-number-chain': {
        const R = Math.max(5, Math.min(h * 0.26, 13));
        const ex = X1 - L * 0.85;
        const sx0 = X0 + (both ? L * 0.9 : 0);
        out += line(`M ${f(sx0)} ${f(CY)} H ${f(ex)}`);
        out += triHead(X1, CY, 0, L * 0.9, W * 0.95, col, sw, F);
        if (both) out += triHead(X0, CY, Math.PI, L * 0.9, W * 0.95, col, sw, F);
        const xs = [0.12, 0.34, 0.56, 0.77].map(t => sx0 + (ex - sx0) * t);
        xs.forEach((x, i) => {
          out += `<circle cx="${f(x)}" cy="${f(CY)}" r="${f(R)}" fill="${col}"/>` +
            `<text x="${f(x)}" y="${f(CY)}" dy=".35em" text-anchor="middle" font-size="${f(R * 0.95)}" font-weight="700" fill="#ffffff" font-family="system-ui, sans-serif">${'0' + (i + 1)}</text>`;
        });
        return out;
      }
      case 'a-ppt': {
        out += line(`M ${f(X0 + (both ? L * 1.1 : 0))} ${f(CY)} H ${f(w * 0.32)}`);
        for (let i = 0; i < 3; i++) {
          const tx = w * 0.3 + i * L * 1.5;
          const op = [0.95, 0.68, 0.42][i];
          out += `<path d="M ${f(tx + L)} ${f(CY)} L ${f(tx)} ${f(CY - W)} L ${f(tx + L * 0.55)} ${f(CY)} L ${f(tx)} ${f(CY + W)} Z" fill="${F}" stroke="${col}" stroke-width="${f(sw * 0.9)}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`;
        }
        if (both) {
          for (let i = 0; i < 3; i++) {
            const tx = w * 0.7 - i * L * 1.5;
            const op = [0.95, 0.68, 0.42][i];
            out += `<path d="M ${f(tx - L)} ${f(CY)} L ${f(tx)} ${f(CY - W)} L ${f(tx - L * 0.55)} ${f(CY)} L ${f(tx)} ${f(CY + W)} Z" fill="${F}" stroke="${col}" stroke-width="${f(sw * 0.9)}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`;
          }
        }
        return out;
      }
      case 'a-fat-solid':
      case 'a-fat-hollow':
      case 'a-fat-double': {
        const sh = h * 0.38, sy = (h - sh) / 2, hx = w * 0.62;
        let d;
        // 双头开关：勾选 → 对称双头几何；取消 → 单头（含粗块双头预设）
        if (both) {
          const hl = w * 0.22, hr = w * 0.78;
          d = `M ${p0x(w, 4)} ${f(CY)} L ${f(hl)} ${f(h * 0.06)} V ${f(sy)} H ${f(hr)} V ${f(h * 0.06)} L ${f(w - 4)} ${f(CY)} L ${f(hr)} ${f(h * 0.94)} V ${f(sy + sh)} H ${f(hl)} V ${f(h * 0.94)} Z`;
        } else {
          d = `M 4 ${f(sy)} H ${f(hx)} V ${f(h * 0.06)} L ${f(w - 4)} ${f(CY)} L ${f(hx)} ${f(h * 0.94)} V ${f(sy + sh)} H 4 Z`;
        }
        out += `<path d="${d}" fill="${F}" stroke="${col}" stroke-width="${f(sw)}" stroke-linejoin="round"/>`;
        return out;
      }
      default:
        out += line(`M ${f(X0 + (both ? L * 0.85 : 0))} ${f(CY)} H ${f(X1 - L * 0.85)}`);
        out += triHead(X1, CY, 0, L, W, col, sw, F);
        if (both) out += triHead(X0, CY, Math.PI, L, W, col, sw, F);
        return out;
    }
  }
  function p0x(w, v) { return v; }

  // =====================================================================
  // 目录（Draw.io 风格通用 / 流程图 + 独立图案箭头）
  // =====================================================================
  const SHAPES = {
    rect: { zh: '矩形', en: 'Rectangle', w: 160, h: 100, kw: 'rectangle box 方框' },
    round: { zh: '圆角矩形', en: 'Rounded rectangle', w: 160, h: 100, kw: 'rounded' },
    ellipse: { zh: '椭圆', en: 'Ellipse', w: 150, h: 96, kw: 'oval' },
    circle: { zh: '圆形', en: 'Circle', w: 110, h: 110, kw: 'round' },
    capsule: { zh: '胶囊', en: 'Capsule', w: 160, h: 64, kw: 'pill terminator 终端' },
    triangle: { zh: '三角形', en: 'Triangle', w: 140, h: 104, kw: 'tri' },
    diamond: { zh: '菱形', en: 'Diamond', w: 150, h: 110, kw: 'rhombus decision 判断' },
    parallelogram: { zh: '平行四边形', en: 'Parallelogram', w: 170, h: 90, kw: 'data io 输入输出' },
    trapezoid: { zh: '梯形', en: 'Trapezoid', w: 160, h: 96, kw: 'trap' },
    hexagon: { zh: '六边形', en: 'Hexagon', w: 170, h: 96, kw: 'hex preparation 准备' },
    pentagon: { zh: '五边形', en: 'Pentagon', w: 130, h: 110, kw: 'pent' },
    octagon: { zh: '八边形', en: 'Octagon', w: 130, h: 106, kw: 'oct stop' },
    star: { zh: '星形', en: 'Star', w: 120, h: 110, kw: 'star' },
    cross: { zh: '十字', en: 'Cross', w: 120, h: 110, kw: 'plus' },
    cloud: { zh: '云', en: 'Cloud', w: 180, h: 110, kw: 'cloud' },
    cylinder: { zh: '圆柱', en: 'Cylinder', w: 130, h: 124, kw: 'cylinder database 数据库' },
    document: { zh: '波浪文档', en: 'Document', w: 170, h: 116, kw: 'wave doc 文档 波浪' },
    note: { zh: '注释框', en: 'Note', w: 170, h: 110, kw: 'note 注释 便签' },
    callout: { zh: '气泡标注', en: 'Callout', w: 180, h: 110, kw: 'callout balloon 对话框 气泡' },
    panel: { zh: '面板', en: 'Panel', w: 210, h: 140, kw: 'panel card window 卡片' },
    frame: { zh: '框 / 面板', en: 'Frame / Panel', w: 240, h: 160, kw: 'frame panel container 容器 框' },
    'block-right': { zh: '右块箭头', en: 'Right block arrow', w: 170, h: 84, kw: 'block arrow right 块箭头' },
    'block-left': { zh: '左块箭头', en: 'Left block arrow', w: 170, h: 84, kw: 'left' },
    'block-up': { zh: '上块箭头', en: 'Up block arrow', w: 110, h: 110, kw: 'up' },
    'block-down': { zh: '下块箭头', en: 'Down block arrow', w: 110, h: 110, kw: 'down' },
    'block-double-h': { zh: '左右双块箭头', en: 'Left-right block arrow', w: 180, h: 84, kw: 'double block 双向' },
    'block-double-v': { zh: '上下双块箭头', en: 'Up-down block arrow', w: 110, h: 120, kw: 'double vertical' },
    'block-u': { zh: 'U 型块箭头', en: 'U-turn block arrow', w: 150, h: 110, kw: 'u turn loop 回路' },
    'chevron-shape': { zh: '燕尾箭头', en: 'Chevron', w: 150, h: 84, kw: 'chevron 燕尾' },
    // 流程图
    'fc-process': { zh: '过程', en: 'Process', geo: 'rect', w: 160, h: 96, kw: 'process 流程' },
    'fc-decision': { zh: '判断', en: 'Decision', geo: 'diamond', w: 160, h: 112, kw: 'decision 判断' },
    'fc-terminator': { zh: '开始 / 结束', en: 'Terminator', geo: 'capsule', w: 160, h: 64, kw: 'start end terminator 开始 结束 终端' },
    'fc-data': { zh: '数据', en: 'Data', geo: 'parallelogram', w: 170, h: 90, kw: 'data io 输入输出' },
    'fc-document': { zh: '文档', en: 'Document', geo: 'document', w: 170, h: 116, kw: 'document 文档 波浪' },
    'fc-database': { zh: '数据库', en: 'Database', geo: 'cylinder', w: 130, h: 124, kw: 'database cylinder 圆柱 数据库' },
    'fc-manual-op': { zh: '手动操作', en: 'Manual operation', geo: 'manual-op', w: 160, h: 96, kw: 'manual 手动' },
    'fc-manual-input': { zh: '手动输入', en: 'Manual input', geo: 'manual-input', w: 160, h: 96, kw: 'manual input 手动输入' },
    'fc-prep': { zh: '准备', en: 'Preparation', geo: 'hexagon', w: 160, h: 92, kw: 'prep hex 准备 六边形' },
    'fc-delay': { zh: '延迟 / 等待', en: 'Delay', geo: 'delay', w: 160, h: 90, kw: 'delay 延迟 等待' },
    'fc-display': { zh: '显示', en: 'Display', geo: 'display', w: 170, h: 92, kw: 'display 显示' },
    'fc-offpage': { zh: '离页连接', en: 'Off-page connector', geo: 'offpage', w: 120, h: 110, kw: 'offpage 离页' },
    'fc-stored': { zh: '存储数据', en: 'Stored data', geo: 'stored-data', w: 170, h: 96, kw: 'stored data 存储' },
    'fc-internal': { zh: '内部存储', en: 'Internal storage', geo: 'internal-storage', w: 160, h: 100, kw: 'internal storage 内部存储' },
    'fc-connector': { zh: '连接符', en: 'Connector', geo: 'circle', w: 90, h: 90, kw: 'connector 连接' },
    'fc-subprocess': { zh: '子流程', en: 'Subprocess', geo: 'subprocess', w: 170, h: 96, kw: 'subprocess 子流程' },
    'fc-lane': { zh: '泳道 / 分区', en: 'Lane / Zone', geo: 'lane', w: 240, h: 150, kw: 'lane zone 泳道 分区' }
  };
  const ARROWS = {
    'a-thin': { zh: '细箭头', en: 'Thin arrow', w: 220, h: 70, kw: 'thin 细线 箭头' },
    'a-block-solid': { zh: '粗块实心箭头', en: 'Solid block arrow', w: 220, h: 80, kw: 'block solid 粗块 实心 箭头' },
    'a-block-hollow': { zh: '粗块空心箭头', en: 'Hollow block arrow', w: 220, h: 80, kw: 'block hollow 粗块 空心 箭头' },
    'a-double': { zh: '双头箭头', en: 'Double-headed arrow', w: 220, h: 80, kw: 'double both 双头 双向', both: true },
    'a-double-hollow': { zh: '双头空心箭头', en: 'Hollow double arrow', w: 220, h: 80, kw: 'double hollow 双头 空心', both: true },
    'a-round': { zh: '圆头箭头', en: 'Round-head arrow', w: 220, h: 70, kw: 'round 圆头' },
    'a-dashed': { zh: '虚线箭头', en: 'Dashed arrow', w: 220, h: 70, kw: 'dashed 虚线', dash: 'dashed' },
    'a-dotted': { zh: '点线箭头', en: 'Dotted arrow', w: 220, h: 70, kw: 'dotted 点线', dash: 'dotted' },
    'a-ortho': { zh: '直角折线箭头', en: 'Elbow arrow', w: 190, h: 110, kw: 'ortho elbow 折线 直角' },
    'a-curve': { zh: '曲线箭头', en: 'Curved arrow', w: 200, h: 110, kw: 'curve 曲线' },
    'a-loop': { zh: '回环 / 回路箭头', en: 'Loop-back arrow', w: 180, h: 120, kw: 'loop 回环 回路' },
    'a-u': { zh: 'U 型箭头', en: 'U-shape arrow', w: 170, h: 130, kw: 'u shape 回路 u型' },
    'a-arc-cw': { zh: '顺时针弧线箭头', en: 'Clockwise arc arrow', w: 170, h: 120, kw: 'clockwise arc 顺时针 弧线' },
    'a-arc-ccw': { zh: '逆时针弧线箭头', en: 'Counter-clockwise arc arrow', w: 170, h: 120, kw: 'counterclockwise ccw 逆时针 弧线' },
    'a-wave': { zh: '波浪箭头', en: 'Wave arrow', w: 230, h: 84, kw: 'wave 波浪 曲线' },
    'a-number-chain': { zh: '编号链箭头', en: 'Numbered chain arrow', w: 280, h: 64, kw: 'number chain 编号 步骤 链条' },
    'a-ppt': { zh: 'PPT 装饰箭头', en: 'PPT decorative arrow', w: 230, h: 70, kw: 'ppt 装饰' },
    'a-chevron': { zh: '叠彩箭头', en: 'Layered chevron arrow', w: 220, h: 80, kw: 'chevron 叠箭头' },
    'a-fat-solid': { zh: '粗块实心直箭头', en: 'Solid fat arrow', w: 220, h: 84, kw: 'fat block arrow 粗块 实心' },
    'a-fat-hollow': { zh: '粗块空心直箭头', en: 'Hollow fat arrow', w: 220, h: 84, kw: 'fat hollow 粗块 空心' },
    'a-fat-double': { zh: '粗块双头直箭头', en: 'Double fat arrow', w: 220, h: 84, kw: 'fat double 粗块 双头' }
  };
  const MAPS = { shape: SHAPES, arrow: ARROWS };
  const CATS = [
    { key: 'general', zh: '通用图形', en: 'General shapes', kind: 'shape', ids: ['rect', 'round', 'ellipse', 'circle', 'capsule', 'triangle', 'diamond', 'parallelogram', 'trapezoid', 'hexagon', 'pentagon', 'octagon', 'star', 'cross', 'cloud', 'cylinder', 'document', 'note', 'callout'] },
    { key: 'flowchart', zh: '流程图', en: 'Flowchart', kind: 'shape', ids: ['fc-process', 'fc-decision', 'fc-terminator', 'fc-data', 'fc-document', 'fc-database', 'fc-manual-op', 'fc-manual-input', 'fc-prep', 'fc-delay', 'fc-display', 'fc-offpage', 'fc-stored', 'fc-internal', 'fc-connector', 'fc-subprocess'] },
    { key: 'blockarrow', zh: '块箭头', en: 'Block arrows', kind: 'shape', ids: ['block-right', 'block-left', 'block-up', 'block-down', 'block-double-h', 'block-double-v', 'block-u', 'chevron-shape'] },
    { key: 'frame', zh: '框 / 面板', en: 'Frames / panels', kind: 'shape', ids: ['panel', 'frame', 'fc-lane'] },
    { key: 'arrowbase', zh: '基础箭头', en: 'Basic arrows', kind: 'arrow', ids: ['a-thin', 'a-block-solid', 'a-block-hollow', 'a-double', 'a-double-hollow', 'a-round', 'a-dashed', 'a-dotted'] },
    { key: 'arrowpattern', zh: '特殊图案线', en: 'Pattern lines', kind: 'arrow', ids: ['a-fat-solid', 'a-fat-hollow', 'a-fat-double', 'a-u', 'a-loop', 'a-arc-cw', 'a-arc-ccw', 'a-wave', 'a-ortho', 'a-curve', 'a-number-chain', 'a-ppt', 'a-chevron'] }
  ];

  // =====================================================================
  // 预览 / 条目渲染
  // =====================================================================
  function previewSVG(kind, key) {
    const vbW = 64, vbH = 42, pad = 5;
    const st = { stroke: 'currentColor', fill: 'none', sw: 1.7, dash: '', both: false, preview: true, color: 'currentColor' };
    let inner;
    if (kind === 'arrow') {
      st.sw = 1.8;
      st.fill = HOLLOW_KEYS[key] ? 'none' : 'currentColor';
      st.both = !!(ARROWS[key] && ARROWS[key].both);
      inner = arrowBody(key, vbW - pad * 2, vbH - pad * 2, st);
      inner = `<g transform="translate(${pad},${pad})">${inner}</g>`;
    } else {
      const sq = (key === 'circle' || key === 'connector' || key === 'star' || key === 'cross' || key === 'block-up' || key === 'block-down' || key === 'block-double-v');
      const sw2 = sq ? 30 : vbW - pad * 2;
      const sh2 = sq ? 30 : vbH - pad * 2;
      const ox = (vbW - sw2) / 2, oy = (vbH - sh2) / 2;
      inner = shapeBody(key, sw2, sh2, st);
      inner = `<g transform="translate(${ox},${oy})">${inner}</g>`;
    }
    return `<svg class="fs-thumb" viewBox="0 0 ${vbW} ${vbH}" fill="none" aria-hidden="true">${inner}</svg>`;
  }
  function itemSVG(it, selected, k) {
    const st = {
      stroke: hexOk(it.color, it.kind === 'arrow' ? '#2563EB' : '#334155'),
      color: hexOk(it.color, it.kind === 'arrow' ? '#2563EB' : '#334155'),
      fill: it.kind === 'arrow' ? arrowFillOf(it) : hexOk(it.fill, '#FFFFFF'),
      sw: Number(it.sw) > 0 ? Number(it.sw) : (it.kind === 'arrow' ? 2.2 : 2),
      dash: it.dash || '', both: !!it.both, preview: false
    };
    const inner = it.kind === 'arrow' ? arrowBody(it.key, it.w, it.h, st) : shapeBody(it.key, it.w, it.h, st);
    const rot = Number(it.rot) || 0;
    const hit = `<rect class="fs-hit" x="-5" y="-5" width="${f(it.w + 10)}" height="${f(it.h + 10)}" fill="transparent"/>`;
    return `<g class="fs-item${selected ? ' selected' : ''}" data-fs-id="${esc(it.id)}" transform="translate(${f(it.x)} ${f(it.y)}) rotate(${f(rot)}) translate(${f(-it.w / 2)} ${f(-it.h / 2)})">${inner}${hit}</g>`;
  }
  function overlaySVG(it, k) {
    const w = it.w, h = it.h, rot = Number(it.rot) || 0;
    const hs = 9 / k, hs2 = hs / 2;
    const col = '#2563EB';
    let out = `<g class="fs-sel" transform="translate(${f(it.x)} ${f(it.y)}) rotate(${f(rot)}) translate(${f(-w / 2)} ${f(-h / 2)})">`;
    out += `<rect x="0" y="0" width="${f(w)}" height="${f(h)}" fill="none" stroke="${col}" stroke-width="${f(1.5 / k)}" stroke-dasharray="${f(5 / k)} ${f(4 / k)}" pointer-events="none"/>`;
    const corners = [['nw', 0, 0, 'nwse-resize'], ['ne', w, 0, 'nesw-resize'], ['se', w, h, 'nwse-resize'], ['sw', 0, h, 'nesw-resize']];
    corners.forEach(c => {
      out += `<rect data-fs-handle="${c[0]}" x="${f(c[1] - hs2)}" y="${f(c[2] - hs2)}" width="${f(hs)}" height="${f(hs)}" rx="${f(2 / k)}" fill="#ffffff" stroke="${col}" stroke-width="${f(1.5 / k)}" style="cursor:${c[3]}"/>`;
    });
    out += `<path d="M ${f(w / 2)} 0 V ${f(-26 / k)}" stroke="${col}" stroke-width="${f(1.4 / k)}" fill="none" pointer-events="none"/>`;
    out += `<circle data-fs-handle="rot" cx="${f(w / 2)}" cy="${f(-34 / k)}" r="${f(6 / k)}" fill="#ffffff" stroke="${col}" stroke-width="${f(1.6 / k)}" style="cursor:grab"/>`;
    out += `</g>`;
    return out;
  }

  // =====================================================================
  // 模块状态 & 数据
  // =====================================================================
  let layerEl = null, panelEl = null, barEl = null;
  let selId = null;
  let lastWsId = null;
  let searchQ = '';
  let catsState = null;
  let suppressClick = false;
  let boundGlobal = false;

  function loadCats() {
    if (catsState) return catsState;
    let s = null;
    try { s = JSON.parse(localStorage.getItem(LS_CATS) || 'null'); } catch (e) { s = null; }
    catsState = {};
    CATS.forEach(c => { catsState[c.key] = !(s && typeof s === 'object' && s[c.key] === false); });
    return catsState;
  }
  function saveCats() { try { localStorage.setItem(LS_CATS, JSON.stringify(catsState || {})); } catch (e) { /* ignore */ } }

  function getWs() {
    const st = SKW.Store && SKW.Store.state;
    if (!st) return null;
    if (Array.isArray(st.workspaces) && st.workspaces.length) {
      const ws = st.workspaces.find(w => w.id === st.activeWorkspaceId) || st.workspaces[0];
      if (ws) { if (!Array.isArray(ws.freeShapes)) ws.freeShapes = []; return ws; }
    }
    if (!Array.isArray(st.freeShapes)) st.freeShapes = [];
    return st;
  }
  function wsItems() { const ws = getWs(); return ws && Array.isArray(ws.freeShapes) ? ws.freeShapes : []; }
  function findItem(id) { return wsItems().find(it => it && it.id === id) || null; }
  function selItem() { return selId ? findItem(selId) : null; }
  function persist() { if (SKW.app && SKW.app.persist) SKW.app.persist(); }
  function viewK() { return (SKW.Canvas && SKW.Canvas.view && SKW.Canvas.view.k) || 1; }

  function initLayer() {
    if (layerEl) return;
    const world = document.getElementById('world');
    if (!world) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'free-shapes-layer';
    svg.setAttribute('class', 'free-shapes-layer');
    svg.setAttribute('width', '8000');
    svg.setAttribute('height', '6000');
    svg.setAttribute('aria-hidden', 'true');
    world.appendChild(svg);
    layerEl = svg;
  }

  // =====================================================================
  // 渲染
  // =====================================================================
  function render() {
    initLayer();
    if (!layerEl) return;
    renderLayer();
  }
  function renderLayer() {
    if (!layerEl) return;
    const ws = getWs();
    const items = wsItems();
    lastWsId = ws ? (ws.id || 'state') : null;
    if (selId) {
      const it = items.find(x => x && x.id === selId);
      const app = SKW.app;
      const extSel = app && (app.selectedNodeId || app.selectedLinkId || (app.selectedIds && app.selectedIds.length));
      if (!it || extSel) selId = null;
    }
    const k = viewK();
    const sel = selId ? items.find(x => x && x.id === selId) : null;
    let html = '';
    items.forEach(it => {
      if (!it || typeof it !== 'object') return;
      if (typeof it.x !== 'number' || typeof it.y !== 'number') return;
      if (!(typeof it.w === 'number' && it.w > 0 && typeof it.h === 'number' && it.h > 0)) { it.w = 160; it.h = 100; }
      html += itemSVG(it, it.id === selId, k);
    });
    if (sel) html += overlaySVG(sel, k);
    layerEl.innerHTML = html;
    bindLayerEvents();
    syncBar();
  }
  function syncSelection() {
    if (!layerEl) {
      if (SKW.Store && SKW.Store.state) render();
      return;
    }
    const ws = getWs();
    const wsId = ws ? (ws.id || 'state') : null;
    if (lastWsId !== null && wsId !== lastWsId) {
      selId = null;
      renderLayer();
      return;
    }
    if (!selId) return;
    const app = SKW.app;
    if (app && (app.selectedNodeId || app.selectedLinkId || (app.selectedIds && app.selectedIds.length))) {
      selId = null;
      renderLayer();
      return;
    }
    // 若外部数据变化（例如撤销 / 切换流程）重绘一次条目
    const items = wsItems();
    if (!items.some(x => x && x.id === selId)) { selId = null; renderLayer(); }
  }
  function onView() {
    if (selId) {
      // 缩放变化时刷新选中手柄尺寸；平移只更新工具栏位置
      renderLayer();
    } else if (barEl && !barEl.hidden) {
      barEl.hidden = true;
    }
  }

  // =====================================================================
  // 选择 / 交互
  // =====================================================================
  function select(id) {
    if (id === selId) { renderLayer(); return; }
    selId = id || null;
    if (id) {
      const app = SKW.app;
      if (app) { app.selectedNodeId = null; app.selectedIds = []; app.selectedLinkId = null; }
      if (SKW.NodeStyle && SKW.NodeStyle.onSelect) { try { SKW.NodeStyle.onSelect(null); } catch (e) { /* ignore */ } }
      if (SKW.Canvas) {
        if (SKW.Canvas.renderNodes) SKW.Canvas.renderNodes();
        if (SKW.Canvas.renderLinks) SKW.Canvas.renderLinks();
      }
    }
    renderLayer();
    if (SKW.EdgeArrows && SKW.EdgeArrows.syncPanel) SKW.EdgeArrows.syncPanel();
  }
  function deselect() {
    if (!selId) { if (barEl) barEl.hidden = true; return; }
    selId = null;
    renderLayer();
    if (SKW.EdgeArrows && SKW.EdgeArrows.syncPanel) SKW.EdgeArrows.syncPanel();
  }
  function addItem(spec, worldPt) {
    const ws = getWs();
    if (!ws) return null;
    const kind = spec.kind === 'arrow' ? 'arrow' : 'shape';
    const map = MAPS[kind];
    const meta = map[spec.id] || {};
    const key = spec.key || meta.geo || spec.id;
    const c = worldPt || (SKW.Canvas && SKW.Canvas.centerWorld ? SKW.Canvas.centerWorld() : { x: 400, y: 300 });
    // 避免完全叠在一起：同类落点在中心附近轻微偏移
    let ox = 0, oy = 0;
    const base = { x: Math.round(c.x + ox), y: Math.round(c.y + oy) };
    for (let i = 0; i < 12; i++) {
      const clash = ws.freeShapes.some(it => it && Math.abs(it.x - (base.x + ox)) < 24 && Math.abs(it.y - (base.y + oy)) < 24);
      if (!clash) break;
      ox += 26; oy += 24;
    }
    const it = {
      id: uid('fs'), kind, key,
      x: Math.round(base.x + ox), y: Math.round(base.y + oy),
      w: Number(spec.w) > 0 ? Number(spec.w) : (Number(meta.w) || 160),
      h: Number(spec.h) > 0 ? Number(spec.h) : (Number(meta.h) || 100),
      rot: 0,
      color: kind === 'arrow' ? '#2563EB' : '#334155',
      fill: kind === 'arrow' ? (HOLLOW_KEYS[key] ? 'none' : '#2563EB') : '#FFFFFF',
      sw: kind === 'arrow' ? 2.2 : 2,
      dash: spec.dash || meta.dash || '',
      both: !!(spec.both || meta.both)
    };
    ws.freeShapes.push(it);
    persist();
    select(it.id);
    const label = lang() === 'en' ? (meta.en || it.key) : (meta.zh || it.key);
    toast(tr('已添加') + ' ' + label + ' · ' + tr('可拖动 / 缩放 / 旋转 / 调色 / 复制 / 删除'));
    return it;
  }
  function duplicateSelected() {
    const it = selItem();
    if (!it) return;
    const ws = getWs();
    if (!ws) return;
    const copy = JSON.parse(JSON.stringify(it));
    copy.id = uid('fs');
    copy.x = Math.round(it.x + 28); copy.y = Math.round(it.y + 28);
    ws.freeShapes.push(copy);
    selId = copy.id;
    persist();
    renderLayer();
    toast('已复制图形');
  }
  function deleteSelected() {
    const it = selItem();
    if (!it) return;
    const ws = getWs();
    if (!ws) return;
    const i = ws.freeShapes.indexOf(it);
    if (i >= 0) ws.freeShapes.splice(i, 1);
    selId = null;
    persist();
    renderLayer();
  }

  function bindLayerEvents() {
    if (!layerEl) return;
    layerEl.querySelectorAll('.fs-item').forEach(g => {
      g.addEventListener('pointerdown', onItemDown);
    });
    layerEl.querySelectorAll('[data-fs-handle]').forEach(h => {
      h.addEventListener('pointerdown', onHandleDown);
    });
  }
  function onItemDown(e) {
    if (e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('[data-fs-handle]')) return;
    const g = e.currentTarget;
    const id = g && g.dataset ? g.dataset.fsId : '';
    if (!id) return;
    e.stopPropagation();
    e.preventDefault();
    select(id);
    const it = findItem(id);
    if (!it) return;
    const sx = e.clientX, sy = e.clientY, ox = it.x, oy = it.y;
    let moved = false;
    const onMove = ev => {
      const k = viewK();
      const dx = (ev.clientX - sx) / k, dy = (ev.clientY - sy) / k;
      if (Math.abs(dx) + Math.abs(dy) > 0.5) moved = true;
      if (!moved) return;
      it.x = Math.round((ox + dx) * 10) / 10;
      it.y = Math.round((oy + dy) * 10) / 10;
      renderLayer();
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (moved) persist();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }
  function onHandleDown(e) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const handle = e.currentTarget.dataset.fsHandle;
    const it = selItem();
    if (!it) return;
    const cv = SKW.Canvas;
    if (!cv || !cv.screenToWorld) return;
    const rot = (Number(it.rot) || 0) * Math.PI / 180;
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const cx0 = it.x, cy0 = it.y, w0 = it.w, h0 = it.h;
    if (handle === 'rot') {
      const p0 = cv.screenToWorld(e.clientX, e.clientY);
      const a0 = Math.atan2(p0.y - cy0, p0.x - cx0);
      const rot0 = Number(it.rot) || 0;
      const onMove = ev => {
        const p = cv.screenToWorld(ev.clientX, ev.clientY);
        const a = Math.atan2(p.y - cy0, p.x - cx0);
        let deg = rot0 + (a - a0) * 180 / Math.PI;
        if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
        it.rot = Math.round(deg * 10) / 10;
        renderLayer();
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        persist();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }
    const sx = handle.indexOf('e') >= 0 ? 1 : -1;
    const sy = handle.indexOf('s') >= 0 ? 1 : -1;
    const R = (x, y) => ({ x: x * cos - y * sin, y: x * sin + y * cos });
    const oc = R(-sx * w0 / 2, -sy * h0 / 2);
    const opp = { x: cx0 + oc.x, y: cy0 + oc.y };
    const onMove = ev => {
      const p = cv.screenToWorld(ev.clientX, ev.clientY);
      const dx = p.x - opp.x, dy = p.y - opp.y;
      const lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos;
      const nw = Math.max(16, sx * lx), nh = Math.max(16, sy * ly);
      const nc = R(sx * nw / 2, sy * nh / 2);
      it.w = Math.round(nw);
      it.h = Math.round(nh);
      it.x = Math.round((opp.x + nc.x) * 10) / 10;
      it.y = Math.round((opp.y + nc.y) * 10) / 10;
      renderLayer();
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      persist();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  // =====================================================================
  // 选中工具栏（与普通连线 edge-bar 互斥同步）
  // =====================================================================
  const FS_ICONS = {
    stroke: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20 20 4"/><path d="M14 4h6v6"/></svg>`,
    fill: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12 12 4l8 8-8 8z"/><path d="M20 17c0 1.5-1.2 2.5-2.5 2.5S15 18.5 15 17c0-1 2.5-4 2.5-4s2.5 3 2.5 4z"/></svg>`,
    sw: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/></svg>`,
    w: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h18"/><path d="M7 8l-4 4 4 4"/><path d="M17 8l4 4-4 4"/></svg>`,
    h: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M8 7l4-4 4 4"/><path d="M8 17l4 4 4-4"/></svg>`,
    rot: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v4h-4"/></svg>`,
    both: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v16"/><path d="M8 9.5 4 12l4 2.5z"/><path d="M16 9.5 20 12l-4 2.5z"/></svg>`,
    dup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>`,
    del: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/></svg>`,
    close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`
  };
  function buildBar() {
    const vp = document.getElementById('canvas-viewport');
    if (!vp) return;
    let bar = document.getElementById('fs-bar');
    if (bar) bar.remove();
    bar = document.createElement('div');
    bar.id = 'fs-bar';
    bar.className = 'edge-bar fs-bar';
    bar.hidden = true;
    bar.innerHTML =
      `<div class="fs-g fs-g1">` +
        `<label class="edge-lbl fs-ico fs-cbtn" title="${esc(tr('边框色'))}">${FS_ICONS.stroke}<input id="fs-color" type="color" value="#2563EB" aria-label="${esc(tr('边框色'))}"></label>` +
        `<label class="edge-lbl fs-ico fs-cbtn fs-fill-lbl" title="${esc(tr('填充色'))}">${FS_ICONS.fill}<input id="fs-fill" type="color" value="#FFFFFF" aria-label="${esc(tr('填充色'))}"></label>` +
        `<label class="edge-lbl fs-ico fs-num" title="${esc(tr('线条粗细（0.5–40）'))}">${FS_ICONS.sw}<input id="fs-sw" type="number" min="0.5" max="40" step="0.5" value="2" aria-label="${esc(tr('线条粗细'))}"></label>` +
      `</div>` +
      `<div class="fs-g fs-g2">` +
        `<label class="edge-lbl fs-ico fs-num" title="${esc(tr('宽度'))}">${FS_ICONS.w}<input id="fs-w" type="number" min="16" max="2000" step="4" value="220" aria-label="${esc(tr('宽度'))}"></label>` +
        `<label class="edge-lbl fs-ico fs-num" title="${esc(tr('高度'))}">${FS_ICONS.h}<input id="fs-h" type="number" min="16" max="2000" step="4" value="80" aria-label="${esc(tr('高度'))}"></label>` +
        `<label class="edge-lbl fs-ico fs-num fs-rot-lbl" title="${esc(tr('旋转角度'))}">${FS_ICONS.rot}<input id="fs-rot" class="fs-rot" type="number" min="-360" max="360" step="1" value="0" aria-label="${esc(tr('旋转角度'))}"></label>` +
      `</div>` +
      `<div class="fs-g fs-g3">` +
        `<label class="edge-lbl fs-check fs-both-lbl" title="${esc(tr('双头箭头'))}"><input id="fs-both" type="checkbox" aria-label="${esc(tr('双头箭头'))}">${FS_ICONS.both}</label>` +
      `</div>` +
      `<div class="fs-g fs-g4">` +
        `<button type="button" id="fs-dup" class="fs-ibtn" title="${esc(tr('复制图形'))}" aria-label="${esc(tr('复制图形'))}">${FS_ICONS.dup}</button>` +
        `<button type="button" id="fs-del" class="fs-ibtn danger" title="${esc(tr('删除图形'))}" aria-label="${esc(tr('删除图形'))}">${FS_ICONS.del}</button>` +
        `<button type="button" id="fs-bar-close" class="fs-ibtn" title="${esc(tr('关闭'))}" aria-label="${esc(tr('关闭'))}">${FS_ICONS.close}</button>` +
      `</div>`;
    vp.appendChild(bar);
    barEl = bar;
  }
  function syncBar() {
    if (!barEl) return;
    const it = selItem();
    if (!it) { barEl.hidden = true; return; }
    const q = id => barEl.querySelector('#' + id);
    const colorEl = q('fs-color'), fillEl = q('fs-fill'), swEl = q('fs-sw'), wEl = q('fs-w'), hEl = q('fs-h');
    const rotEl = q('fs-rot'), bothEl = q('fs-both');
    const bothLbl = barEl.querySelector('.fs-both-lbl');
    if (bothLbl) bothLbl.hidden = it.kind !== 'arrow';
    const act = document.activeElement;
    if (colorEl && act !== colorEl) colorEl.value = hexOk(it.color, it.kind === 'arrow' ? '#2563EB' : '#334155');
    if (fillEl && act !== fillEl) fillEl.value = /^#[0-9a-fA-F]{6}$/.test(String(it.fill || '')) ? it.fill : (it.kind === 'arrow' ? hexOk(it.color, '#2563EB') : '#FFFFFF');
    if (swEl && act !== swEl) swEl.value = Number(it.sw) > 0 ? it.sw : 2;
    if (wEl && act !== wEl) wEl.value = it.w;
    if (hEl && act !== hEl) hEl.value = it.h;
    if (rotEl && act !== rotEl) rotEl.value = Number(it.rot) || 0;
    if (bothEl) bothEl.checked = !!it.both;
    barEl.hidden = false;
    positionBar(it);
  }
  function positionBar(it) {
    if (!barEl || !SKW.Canvas) return;
    const vp = document.getElementById('canvas-viewport');
    if (!vp) return;
    const v = SKW.Canvas.view;
    const rect = vp.getBoundingClientRect();
    const sx = v.x + it.x * v.k;
    const sy = v.y + (it.y - it.h / 2) * v.k;
    const bw = barEl.offsetWidth || 560, bh = barEl.offsetHeight || 40;
    let left = clamp(sx - bw / 2, 8, Math.max(8, rect.width - bw - 8));
    // 上方留出旋转手柄空间（手柄在图形上沿再往上 34px），避免工具栏遮挡旋转调节
    let top = sy - bh - 48;
    if (top < 8) top = clamp(sy + (it.h / 2) * v.k + 48, 8, Math.max(8, rect.height - bh - 8));
    barEl.style.left = Math.round(left) + 'px';
    barEl.style.top = Math.round(top) + 'px';
  }
  function bindBarEvents() {
    if (!barEl) return;
    const q = id => barEl.querySelector('#' + id);
    const notifyEA = () => { if (SKW.EdgeArrows && SKW.EdgeArrows.syncPanel) SKW.EdgeArrows.syncPanel(); };
    const paint = () => { persist(); renderLayer(); notifyEA(); };
    q('fs-color').addEventListener('input', e => { const it = selItem(); if (!it) return; it.color = e.target.value; renderLayer(); notifyEA(); });
    q('fs-color').addEventListener('change', () => persist());
    q('fs-fill').addEventListener('input', e => { const it = selItem(); if (!it) return; it.fill = e.target.value; renderLayer(); notifyEA(); });
    q('fs-fill').addEventListener('change', () => persist());
    const num = (id, fn, commit) => {
      const el = q(id); if (!el) return;
      el.addEventListener('input', e => {
        const it = selItem(); if (!it) return;
        const v = parseFloat(e.target.value);
        if (!Number.isFinite(v)) return;
        fn(it, v);
        renderLayer();
        notifyEA();
      });
      el.addEventListener('change', () => { if (commit) commit(); else persist(); });
    };
    num('fs-sw', (it, v) => { it.sw = clamp(v, 0.5, 40); });
    num('fs-w', (it, v) => { it.w = clamp(v, 16, 2000); });
    num('fs-h', (it, v) => { it.h = clamp(v, 16, 2000); });
    num('fs-rot', (it, v) => { it.rot = clamp(v, -360, 360); });
    q('fs-both').addEventListener('change', e => { const it = selItem(); if (!it) return; it.both = !!e.target.checked; paint(); });
    q('fs-dup').addEventListener('click', e => { e.stopPropagation(); duplicateSelected(); });
    q('fs-del').addEventListener('click', e => { e.stopPropagation(); deleteSelected(); });
    q('fs-bar-close').addEventListener('click', e => { e.stopPropagation(); deselect(); });
    barEl.addEventListener('pointerdown', e => e.stopPropagation());
    barEl.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
  }

  // =====================================================================
  // 图形 / 箭头库面板（分类折叠 + 搜索 + 点击/拖拽落画布）
  // =====================================================================
  function labelOf(meta, fallback) {
    if (!meta) return fallback || '';
    return lang() === 'en' ? (meta.en || meta.zh || fallback) : (meta.zh || meta.en || fallback);
  }
  function itemsOfCat(cat) {
    const map = MAPS[cat.kind] || {};
    return cat.ids.map(id => ({ id, meta: map[id] })).filter(x => x.meta).map(x => ({
      id: x.id, kind: cat.kind, meta: x.meta,
      key: x.meta.geo || x.id,
      text: ((x.meta.zh || '') + ' ' + (x.meta.en || '') + ' ' + (x.meta.kw || '') + ' ' + x.id).toLowerCase()
    }));
  }
  function buildPanel() {
    if (panelEl) return panelEl;
    const el = document.createElement('div');
    el.id = 'fs-panel';
    el.className = 'add-drawer fs-panel';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', tr('自由形状库'));
    el.innerHTML =
      `<div class="add-drawer-head" id="fs-panel-head">` +
        `<span class="add-grip" aria-hidden="true">⋮⋮</span>` +
        `<span class="add-drawer-title">${esc(tr('自由形状'))}</span>` +
        `<input id="fs-search" class="add-search" type="search" placeholder="${esc(tr('搜索图形 / 箭头…'))}" autocomplete="off" spellcheck="false">` +
        `<button id="fs-panel-close" class="add-close" type="button" title="${esc(tr('关闭'))}" aria-label="${esc(tr('关闭'))}">×</button>` +
      `</div>` +
      `<div class="add-drawer-body" id="fs-panel-body"></div>`;
    document.body.appendChild(el);
    panelEl = el;
    bindPanelEvents();
    return el;
  }
  function renderPanel() {
    if (!panelEl) buildPanel();
    if (!panelEl) return;
    const body = panelEl.querySelector('#fs-panel-body');
    if (!body) return;
    const q = searchQ.trim().toLowerCase();
    const cs = loadCats();
    let html = '';
    CATS.forEach(cat => {
      const items = itemsOfCat(cat);
      const hits = items.filter(it => !q || it.text.indexOf(q) >= 0);
      if (q && !hits.length) return;
      const open = q ? true : cs[cat.key] !== false;
      html += `<div class="add-cat${open ? ' open' : ' collapsed'}" data-fs-cat="${cat.key}">` +
        `<div class="add-cat-title" role="button" tabindex="0" aria-expanded="${open}">${esc(lang() === 'en' ? cat.en : cat.zh)}</div>` +
        `<div class="add-grid">` +
        hits.map(it => {
          const lab = labelOf(it.meta, it.id);
          return `<button type="button" class="dock-item fs-lib-item" data-fs-kind="${cat.kind}" data-fs-id="${esc(it.id)}" data-fs-key="${esc(it.key)}" data-fs-w="${it.meta.w || 160}" data-fs-h="${it.meta.h || 100}"${it.meta.both ? ' data-fs-both="1"' : ''}${it.meta.dash ? ` data-fs-dash="${esc(it.meta.dash)}"` : ''} title="${esc(lab)}" aria-label="${esc(lab)}">` +
            `<span class="ab-ico" aria-hidden="true">${previewSVG(cat.kind, it.key)}</span><span class="ab-lbl dock-lbl">${esc(lab)}</span></button>`;
        }).join('') +
        `</div></div>`;
    });
    if (!html) html = `<div class="add-empty">${esc(tr('没有匹配的图形或箭头'))}</div>`;
    body.innerHTML = html;
  }
  function openPanel() {
    const el = buildPanel();
    if (!el) return;
    el.hidden = false;
    renderPanel();
    const btn = document.getElementById('btn-free-shapes');
    if (btn) { btn.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); }
  }
  function closePanel() {
    if (panelEl) panelEl.hidden = true;
    const btn = document.getElementById('btn-free-shapes');
    if (btn) { btn.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
  }
  function togglePanel() {
    if (panelEl && !panelEl.hidden) closePanel(); else openPanel();
  }
  function bindPanelEvents() {
    if (!panelEl || panelEl.dataset.bound === '1') return;
    panelEl.dataset.bound = '1';
    const body = panelEl.querySelector('#fs-panel-body');
    const head = panelEl.querySelector('#fs-panel-head');
    const search = panelEl.querySelector('#fs-search');
    const closeBtn = panelEl.querySelector('#fs-panel-close');

    closeBtn.addEventListener('click', e => { e.stopPropagation(); closePanel(); });
    search.addEventListener('input', () => { searchQ = search.value || ''; renderPanel(); });
    body.addEventListener('click', e => {
      const title = e.target.closest('.add-cat-title');
      if (title) {
        const cat = title.closest('.add-cat');
        const key = cat && cat.dataset.fsCat;
        if (key) {
          const cs = loadCats();
          cs[key] = cs[key] === false;
          saveCats();
          renderPanel();
        }
        return;
      }
      const btn = e.target.closest('.fs-lib-item');
      if (!btn) return;
      if (suppressClick) { suppressClick = false; return; }
      addFromButton(btn, null);
    });
    body.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('add-cat-title')) {
        e.preventDefault();
        e.target.click();
      }
    });
    // drag from palette to canvas
    body.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const btn = e.target.closest('.fs-lib-item');
      if (!btn) return;
      const sx = e.clientX, sy = e.clientY;
      let ghost = null;
      const onMove = ev => {
        if (!ghost && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 6) return;
        if (!ghost) {
          ghost = document.createElement('div');
          ghost.className = 'dock-ghost';
          const lbl = btn.querySelector('.ab-lbl');
          ghost.textContent = '+' + (lbl ? lbl.textContent : '');
          document.body.appendChild(ghost);
        }
        ghost.style.left = ev.clientX + 'px';
        ghost.style.top = ev.clientY + 'px';
        const vp = document.getElementById('canvas-viewport');
        if (vp) {
          const r = vp.getBoundingClientRect();
          const over = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
          ghost.classList.toggle('over', over);
        }
      };
      const onUp = ev => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (!ghost) return;
        ghost.remove();
        suppressClick = true;
        const vp = document.getElementById('canvas-viewport');
        if (!vp || !SKW.Canvas || !SKW.Canvas.screenToWorld) return;
        const r = vp.getBoundingClientRect();
        if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return;
        const wp = SKW.Canvas.screenToWorld(ev.clientX, ev.clientY);
        addFromButton(btn, wp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
    // panel drag by header
    if (head) {
      head.addEventListener('pointerdown', e => {
        if (e.target.closest('input, button')) return;
        if (e.button !== 0) return;
        e.preventDefault();
        const r = panelEl.getBoundingClientRect();
        const offX = e.clientX - r.left, offY = e.clientY - r.top;
        panelEl.classList.add('dragging');
        const onMove = ev => {
          const w = panelEl.offsetWidth || 400, h = panelEl.offsetHeight || 500;
          panelEl.style.left = clamp(ev.clientX - offX, 4, Math.max(4, window.innerWidth - w - 4)) + 'px';
          panelEl.style.top = clamp(ev.clientY - offY, 4, Math.max(4, window.innerHeight - h - 4)) + 'px';
          panelEl.style.right = 'auto';
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          panelEl.classList.remove('dragging');
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }
  }
  function addFromButton(btn, worldPt) {
    if (!btn) return null;
    const spec = {
      kind: btn.dataset.fsKind,
      id: btn.dataset.fsId,
      key: btn.dataset.fsKey,
      w: parseFloat(btn.dataset.fsW),
      h: parseFloat(btn.dataset.fsH),
      both: btn.dataset.fsBoth === '1',
      dash: btn.dataset.fsDash || ''
    };
    return addItem(spec, worldPt);
  }

  // =====================================================================
  // 入口按钮（Create 工具栏「添加流程」右侧）
  // =====================================================================
  function ensureEntry() {
    if (document.getElementById('btn-free-shapes')) return;
    const flowGroup = document.querySelector('#create-view .cr-group-flow') || document.querySelector('.create-ribbon .cr-group-flow');
    if (!flowGroup) return;
    const html =
      `<div class="cr-group cr-group-free">` +
        `<div class="cr-items">` +
          `<button id="btn-free-shapes" class="cr-item cr-item-add" type="button" aria-haspopup="true" aria-expanded="false" title="${esc(tr('自由形状：图形库 + 独立图案箭头（可拖到画布任意位置）'))}">` +
            `<span class="cr-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7.5 8.5 4 13 7.5 8.5 11z"/><path d="M13 16.5h7M16.5 13v7"/><circle cx="16.5" cy="8.5" r="3"/></svg></span>` +
            `<span class="cr-lbl">${esc(tr('自由形状'))}</span>` +
          `</button>` +
        `</div>` +
        `<div class="cr-group-name">${esc(tr('自由形状'))}</div>` +
      `</div>`;
    flowGroup.insertAdjacentHTML('afterend', html);
    const btn = document.getElementById('btn-free-shapes');
    if (btn) btn.addEventListener('click', e => { e.stopPropagation(); togglePanel(); });
  }

  // =====================================================================
  // 全局事件
  // =====================================================================
  function isEditable(t) {
    if (!t || !t.closest) return false;
    if (t.isContentEditable) return true;
    return !!t.closest('input, textarea, select, [contenteditable="true"], .rt-editor');
  }
  function bindGlobal() {
    if (boundGlobal) return;
    boundGlobal = true;
    // 点画布其他位置（空白 / 节点 / 连线 / 背景）→ 取消自由形状选中
    const vp = document.getElementById('canvas-viewport');
    if (vp) {
      vp.addEventListener('pointerdown', e => {
        if (!selId) return;
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('.fs-item, #fs-bar, [data-fs-handle]')) return;
        deselect();
      }, true);
    }
    document.addEventListener('keydown', e => {
      if (!selId) return;
      if (isEditable(e.target)) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        deleteSelected();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        deselect();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        duplicateSelected();
      }
    }, true);
    window.addEventListener('skw-lang-change', () => {
      const wasOpen = !!(panelEl && !panelEl.hidden);
      if (panelEl) { panelEl.setAttribute('aria-label', tr('自由形状库')); const title = panelEl.querySelector('.add-drawer-title'); if (title) title.textContent = tr('自由形状'); const ph = panelEl.querySelector('#fs-search'); if (ph) ph.placeholder = tr('搜索图形 / 箭头…'); const cl = panelEl.querySelector('#fs-panel-close'); if (cl) cl.title = tr('关闭'); }
      buildBar();
      if (barEl) bindBarEvents();
      if (wasOpen) renderPanel();
      syncBar();
    });
  }

  let booted = false;
  function boot() {
    const world = document.getElementById('world');
    if (!world || !SKW.Canvas || !SKW.Store) { setTimeout(boot, 120); return; }
    if (!booted) {
      booted = true;
      loadCats();
      ensureEntry();
      bindGlobal();
      buildBar();
      bindBarEvents();
    }
    // Store.load 是异步的：已有 state 后开始渲染
    if (SKW.Store.state) render();
    else setTimeout(boot, 120);
  }

  SKW.FreeShapes = {
    CATS, SHAPES, ARROWS,
    shapeBody, arrowBody, previewSVG, itemSVG, overlaySVG,
    init: boot, render, renderLayer, syncSelection, onView,
    open: openPanel, close: closePanel, toggle: togglePanel, isOpen: () => !!(panelEl && !panelEl.hidden),
    select, deselect, addItem, duplicateSelected, deleteSelected,
    list: wsItems, selected: selItem
  };

  if (SKW.I18n && SKW.I18n.addDict) {
    SKW.I18n.addDict({
      '自由形状': 'Free Shapes',
      '自由形状库': 'Free Shapes library',
      '自由形状：图形库 + 独立图案箭头（可拖到画布任意位置）': 'Free Shapes: shape library + standalone pattern arrows (drag anywhere on the canvas)',
      '搜索图形 / 箭头…': 'Search shapes / arrows…',
      '没有匹配的图形或箭头': 'No matching shapes or arrows',
      '通用图形': 'General shapes',
      '流程图': 'Flowchart',
      '块箭头': 'Block arrows',
      '框 / 面板': 'Frames / panels',
      '基础箭头': 'Basic arrows',
      '特殊图案线': 'Pattern lines',
      '颜色': 'Color',
      '填充': 'Fill',
      '粗细': 'Stroke',
      '宽': 'W',
      '高': 'H',
      '旋转': 'Rotate',
      '线型': 'Line style',
      '实线': 'Solid',
      '虚线': 'Dashed',
      '点线': 'Dotted',
      '实线 / 虚线 / 点线': 'Solid / dashed / dotted',
      '双头': 'Double head',
      '双头箭头': 'Double-headed arrow',
      '复制': 'Duplicate',
      '复制图形': 'Duplicate shape',
      '删除': 'Delete',
      '删除图形': 'Delete shape',
      '关闭': 'Close',
      '边框色': 'Stroke color',
      '填充色': 'Fill color',
      '线条颜色': 'Stroke color',
      '填充颜色': 'Fill color',
      '线条粗细': 'Stroke width',
      '宽度': 'Width',
      '高度': 'Height',
      '旋转角度': 'Rotation angle',
      '已复制图形': 'Shape duplicated',
      '已添加': 'Added',
      '可拖动 / 缩放 / 旋转 / 调色 / 复制 / 删除': 'drag / resize / rotate / recolor / duplicate / delete',
      '线条粗细（0.5–40）': 'Line width (0.5–40)'
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
