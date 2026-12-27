/* SpatialX · color-wheel.js — SKW.ColorWheel
 * 纯本地 SVG/Canvas 圆形色轮调色弹层（无外部依赖、离线可用）：
 *   - 圆形 HSV 色轮（Canvas 逐像素渲染，点击 / 拖动选色）
 *   - 悬停显示颜色名称（中文 / English）+ HEX
 *   - 常用色板（带色名悬停提示，点选即应用并关闭）
 *   - HEX 输入框 + H / S / V 精细滑块
 * API:
 *   SKW.ColorWheel.open(anchorEl, { value, onChange(hex) })
 *   SKW.ColorWheel.close()
 *   SKW.ColorWheel.isOpen()
 *   SKW.ColorWheel.syncValue(hex)   // 外部状态变化时同步（不触发 onChange）
 */
(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};
  const T = s => (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;

  // ---------- 常用色板（带色名） ----------
  const SWATCHES = [
    ['#ffffff', '纯白'], ['#f8fafc', '雪白'], ['#e5e7eb', '浅灰'], ['#94a3b8', '石板灰'],
    ['#475569', '铅灰'], ['#1f2937', '炭黑'], ['#111827', '墨黑'], ['#000000', '纯黑'],
    ['#fee2e2', '浅红'], ['#ef4444', '红'], ['#b91c1c', '深红'], ['#f97316', '安全橙'],
    ['#facc15', '警示黄'], ['#fde68a', '浅黄'], ['#ffb347', '琥珀'], ['#fef3c7', '米黄'],
    ['#dcfce7', '浅绿'], ['#22c55e', '绿'], ['#15803d', '通过绿'], ['#0d9488', '青'],
    ['#06b6d4', '天青'], ['#2563eb', '蓝'], ['#1e3a8a', '蓝图蓝'], ['#7c3aed', '紫'],
    ['#a855f7', '紫罗兰'], ['#db2777', '粉'], ['#f472b6', '浅粉'], ['#ecfeff', '浅青'],
    ['#eff6ff', '浅蓝'], ['#f5f3ff', '浅紫'], ['#fdf2f8', '淡粉'], ['#0b0b0f', '夜幕黑']
  ];
  // 悬停色名补充（更细的常用名）
  const EXTRA_NAMES = [
    ['#ff0000', '正红'], ['#ff4500', '橘红'], ['#ff8c00', '深橙'], ['#ffd700', '金'],
    ['#ffff00', '黄'], ['#adff2f', '黄绿'], ['#00ff00', '亮绿'], ['#008000', '绿'],
    ['#00ced1', '暗青'], ['#00ffff', '青'], ['#1e90ff', '道奇蓝'], ['#0000ff', '蓝'],
    ['#4b0082', '靛蓝'], ['#800080', '紫'], ['#ff00ff', '洋红'], ['#ffc0cb', '粉'],
    ['#a52a2a', '棕'], ['#8b4513', '赭石'], ['#808080', '灰'], ['#c0c0c0', '银'],
    ['#ffffff', '白'], ['#000000', '黑']
  ];
  const NAMES = SWATCHES.concat(EXTRA_NAMES);

  const hexOf = v => {
    v = String(v || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(v)) return ('#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3]).toLowerCase();
    return '';
  };
  function rgbOf(hex) {
    hex = hexOf(hex); if (!hex) return null;
    return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  }
  const to2 = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  const hexFromRgb = (r, g, b) => '#' + to2(r) + to2(g) + to2(b);

  function hsvToRgb(h, s, v) {
    h = ((h % 360) + 360) % 360;
    const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }
  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d) {
      if (max === r) h = 60 * (((g - b) / d) % 6);
      else if (max === g) h = 60 * ((b - r) / d + 2);
      else h = 60 * ((r - g) / d + 4);
    }
    if (h < 0) h += 360;
    return [h, max ? d / max : 0, max];
  }
  function nameOf(hex) {
    const rgb = rgbOf(hex); if (!rgb) return '';
    let best = null, bd = Infinity;
    for (let i = 0; i < NAMES.length; i++) {
      const c = rgbOf(NAMES[i][0]); if (!c) continue;
      const dr = rgb[0] - c[0], dg = rgb[1] - c[1], db = rgb[2] - c[2];
      const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
      if (d < bd) { bd = d; best = NAMES[i][1]; }
    }
    // 距离过大（非常规色）就当自定义色
    return bd <= 5200 ? best : '自定义色';
  }
  function labelOf(hex) {
    const h = hexOf(hex); if (!h) return '';
    return T(nameOf(h)) + ' · ' + h;
  }

  // ---------- 状态 ----------
  let pop = null;
  let anchorEl = null;
  let opts = null;
  let st = { h: 0, s: 0, v: 1, hex: '#ffffff' };
  let dragging = false;
  let canvasEl = null, handleEl = null, capEl = null, hexInp = null;
  let wheelV = -1;                      // 已绘制色轮对应的 V（只有明度变化才整轮重绘）
  let emitRaf = 0, pendingHex = null;   // onChange 按 rAF 合并，拖动时不每帧重算连线
  const WHEEL = 176; // css px

  function updateHandle() {
    if (!handleEl) return;
    const hx = 50 + Math.cos(st.h * Math.PI / 180) * st.s * 47;
    const hy = 50 - Math.sin(st.h * Math.PI / 180) * st.s * 47;
    handleEl.style.left = hx + '%';
    handleEl.style.top = hy + '%';
    handleEl.style.background = st.hex;
  }

  function drawWheel() {
    if (!canvasEl) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(WHEEL * dpr);
    if (canvasEl.width !== px || canvasEl.height !== px) { canvasEl.width = px; canvasEl.height = px; }
    const ctx = canvasEl.getContext('2d');
    const img = ctx.createImageData(px, px);
    const data = img.data;
    const c = px / 2, R = px / 2 - dpr;
    const v = st.v;
    for (let y = 0; y < px; y++) {
      const ly = y + 0.5 - c;
      for (let x = 0; x < px; x++) {
        const lx = x + 0.5 - c;
        const r = Math.sqrt(lx * lx + ly * ly);
        const i = (y * px + x) * 4;
        if (r > R + dpr) { data[i + 3] = 0; continue; }
        const s = Math.min(1, r / R);
        let h = Math.atan2(-ly, lx) * 180 / Math.PI;
        if (h < 0) h += 360;
        const rgb = hsvToRgb(h, s, v);
        data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2];
        data[i + 3] = r > R - dpr * 0.8 ? Math.max(0, Math.round(255 * (R + dpr * 0.2 - r) / dpr)) : 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    wheelV = v;
    updateHandle();
  }

  function setStateFromHex(hex, keepHue) {
    const h = hexOf(hex); if (!h) return false;
    const rgb = rgbOf(h);
    if (!keepHue || st.s <= 0.001 || st.v <= 0.001) {
      const hsv = rgbToHsv(rgb[0], rgb[1], rgb[2]);
      if (keepHue && (hsv[0] === 0 && hsv[1] === 0)) { /* 灰度保留当前 h */ }
      else st.h = hsv[0];
      st.s = hsv[1];
      st.v = hsv[2];
    } else {
      const hsv = rgbToHsv(rgb[0], rgb[1], rgb[2]);
      st.h = hsv[0]; st.s = hsv[1]; st.v = hsv[2];
    }
    st.hex = h;
    return true;
  }

  function refreshUI() {
    if (!pop) return;
    const chip = pop.querySelector('.cw-chip');
    if (chip) chip.style.background = st.hex;
    if (capEl) capEl.textContent = labelOf(st.hex);
    if (hexInp && document.activeElement !== hexInp) hexInp.value = st.hex;
    const sl = (k) => pop.querySelector('[data-cw-slider="' + k + '"]');
    const sh = sl('h'), ss = sl('s'), sv = sl('v');
    if (sh && document.activeElement !== sh) sh.value = Math.round(st.h);
    if (ss && document.activeElement !== ss) ss.value = Math.round(st.s * 100);
    if (sv && document.activeElement !== sv) sv.value = Math.round(st.v * 100);
    if (wheelV !== st.v || !canvasEl) drawWheel(); else updateHandle();
  }

  function flushEmit() {
    if (emitRaf) { try { (window.cancelAnimationFrame || clearTimeout)(emitRaf); } catch (e) { /* ignore */ } emitRaf = 0; }
    if (pendingHex != null) {
      const hx = pendingHex; pendingHex = null;
      if (opts && typeof opts.onChange === 'function') opts.onChange(hx);
    }
  }

  function emit(hex) {
    st.hex = hex;
    refreshUI();
    pendingHex = hex;
    if (!emitRaf) {
      const raf = (window.requestAnimationFrame || (fn => setTimeout(fn, 16)));
      emitRaf = raf(() => {
        emitRaf = 0;
        const hx = pendingHex; pendingHex = null;
        if (hx != null && opts && typeof opts.onChange === 'function') opts.onChange(hx);
      });
    }
  }

  function setFromHsv(h, s, v) {
    st.h = ((h % 360) + 360) % 360;
    st.s = Math.max(0, Math.min(1, s));
    st.v = Math.max(0, Math.min(1, v));
    const rgb = hsvToRgb(st.h, st.s, st.v);
    emit(hexFromRgb(rgb[0], rgb[1], rgb[2]));
  }

  function wheelPick(clientX, clientY) {
    if (!canvasEl) return;
    const r = canvasEl.getBoundingClientRect();
    const lx = clientX - r.left - r.width / 2;
    const ly = clientY - r.top - r.height / 2;
    const R = r.width / 2;
    const dist = Math.sqrt(lx * lx + ly * ly);
    const s = Math.min(1, dist / R);
    let h = Math.atan2(-ly, lx) * 180 / Math.PI;
    if (h < 0) h += 360;
    setFromHsv(h, s, st.v);
  }

  function clampPos() {
    if (!pop) return;
    const r = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight / 2, bottom: window.innerHeight / 2, width: 0 };
    const pr = pop.getBoundingClientRect();
    const pw = pr.width || 236, ph = pr.height || 380;
    let left = Math.round(r.left + r.width / 2 - pw / 2);
    left = Math.max(8, Math.min(window.innerWidth - pw - 8, left));
    let top = Math.round(r.bottom + 6);
    if (top + ph > window.innerHeight - 8) top = Math.max(8, Math.round(r.top - ph - 6));
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }

  function close() {
    if (!pop) return;
    flushEmit();
    const p = pop;
    pop = null; anchorEl = null; opts = null; dragging = false;
    canvasEl = null; handleEl = null; capEl = null; hexInp = null; wheelV = -1;
    p.remove();
  }

  function build() {
    const el = document.createElement('div');
    el.className = 'cw-pop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', '色轮');
    const sw = SWATCHES.map(c =>
      '<button type="button" class="cw-sw" data-cw-hex="' + c[0] + '" style="background:' + c[0] + '" title="' + T(c[1]) + ' ' + c[0] + '" aria-label="' + T(c[1]) + '"></button>'
    ).join('');
    el.innerHTML =
      '<div class="cw-head">' +
        '<span class="cw-cap" title="悬停查看色名">选择颜色</span>' +
        '<button type="button" class="cw-x" title="关闭色轮" aria-label="关闭色轮">×</button>' +
      '</div>' +
      '<div class="cw-main">' +
        '<div class="cw-wheelwrap">' +
          '<canvas class="cw-wheel" width="' + WHEEL + '" height="' + WHEEL + '" aria-label="色轮"></canvas>' +
          '<span class="cw-handle"></span>' +
        '</div>' +
        '<div class="cw-side">' +
          '<div class="cw-chip" title="当前颜色"></div>' +
          '<div class="cw-hexrow"><input type="text" class="cw-hex" maxlength="7" placeholder="#RRGGBB" autocomplete="off" spellcheck="false" aria-label="HEX"></div>' +
        '</div>' +
      '</div>' +
      '<div class="cw-sec-lbl" title="点选常用色">常用色板</div>' +
      '<div class="cw-swatches">' + sw + '</div>' +
      '<div class="cw-sliders">' +
        '<label title="色相"><span>H</span><input type="range" data-cw-slider="h" min="0" max="360" step="1"></label>' +
        '<label title="饱和度"><span>S</span><input type="range" data-cw-slider="s" min="0" max="100" step="1"></label>' +
        '<label title="明度"><span>V</span><input type="range" data-cw-slider="v" min="0" max="100" step="1"></label>' +
      '</div>';
    return el;
  }

  function open(anchor, o) {
    close();
    anchorEl = anchor || null;
    opts = o || {};
    pop = build();
    document.body.appendChild(pop);
    canvasEl = pop.querySelector('.cw-wheel');
    handleEl = pop.querySelector('.cw-handle');
    capEl = pop.querySelector('.cw-cap');
    hexInp = pop.querySelector('.cw-hex');

    setStateFromHex(opts.value || '#ffffff', false);
    refreshUI();
    clampPos();

    // 色轮：点击 / 拖动选色（首次点击若明度为 0 自动提亮，避免一按变纯黑）；悬停只读色名
    const onWheelDown = e => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      dragging = true;
      if (st.v < 0.15) st.v = 0.85;
      try { canvasEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      wheelPick(e.clientX, e.clientY);
    };
    canvasEl.addEventListener('pointerdown', onWheelDown);
    canvasEl.addEventListener('pointermove', e => {
      if (dragging) { wheelPick(e.clientX, e.clientY); return; }
      const r = canvasEl.getBoundingClientRect();
      const lx = e.clientX - r.left - r.width / 2, ly = e.clientY - r.top - r.height / 2;
      if (Math.sqrt(lx * lx + ly * ly) > r.width / 2) return;
      let h = Math.atan2(-ly, lx) * 180 / Math.PI; if (h < 0) h += 360;
      const s = Math.min(1, Math.sqrt(lx * lx + ly * ly) / (r.width / 2));
      const rgb = hsvToRgb(h, s, Math.max(st.v, 0.35));
      if (capEl) capEl.textContent = labelOf(hexFromRgb(rgb[0], rgb[1], rgb[2]));
    });
    canvasEl.addEventListener('pointerleave', () => { if (!dragging && capEl) capEl.textContent = labelOf(st.hex); });
    const endDrag = e => {
      if (!dragging) return;
      dragging = false;
      flushEmit();
      try { canvasEl.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    };
    canvasEl.addEventListener('pointerup', endDrag);
    canvasEl.addEventListener('pointercancel', endDrag);

    // 色板：悬停显示色名，点选立即应用并关闭
    pop.querySelectorAll('.cw-sw').forEach(b => {
      b.addEventListener('mouseenter', () => { if (capEl) capEl.textContent = labelOf(b.dataset.cwHex); });
      b.addEventListener('mouseleave', () => { if (capEl) capEl.textContent = labelOf(st.hex); });
      b.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        const h = hexOf(b.dataset.cwHex); if (!h) return;
        setStateFromHex(h, false);
        refreshUI();
        if (opts && typeof opts.onChange === 'function') opts.onChange(h);
        close();
      });
    });

    // H / S / V 滑块
    pop.querySelectorAll('[data-cw-slider]').forEach(sl => {
      sl.addEventListener('input', () => {
        const k = sl.dataset.cwSlider;
        const v = Number(sl.value);
        if (k === 'h') setFromHsv(v, st.s, st.v);
        else if (k === 's') setFromHsv(st.h, v / 100, st.v);
        else setFromHsv(st.h, st.s, v / 100);
      });
    });

    // HEX 输入
    hexInp.addEventListener('input', () => {
      let v = hexInp.value.trim();
      if (/^[0-9a-fA-F]{6}$/.test(v)) v = '#' + v;
      const h = hexOf(v);
      if (!h) return;
      if (st.hex === h) return;
      setStateFromHex(h, false);
      drawWheel();
      const chip = pop.querySelector('.cw-chip'); if (chip) chip.style.background = st.hex;
      if (capEl) capEl.textContent = labelOf(st.hex);
      const sh = pop.querySelector('[data-cw-slider="h"]'), ss = pop.querySelector('[data-cw-slider="s"]'), sv = pop.querySelector('[data-cw-slider="v"]');
      if (sh) sh.value = Math.round(st.h);
      if (ss) ss.value = Math.round(st.s * 100);
      if (sv) sv.value = Math.round(st.v * 100);
      if (opts && typeof opts.onChange === 'function') opts.onChange(st.hex);
    });
    hexInp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); hexInp.blur(); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    });
    hexInp.addEventListener('change', () => { hexInp.value = st.hex; });

    pop.querySelector('.cw-x').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); close(); });

    // 面板内点击不冒泡到画布
    pop.addEventListener('pointerdown', e => e.stopPropagation());
    pop.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
  }

  // 全局关闭：点外部 / Esc / 窗口尺寸变化
  document.addEventListener('pointerdown', e => {
    if (!pop) return;
    if (pop.contains(e.target) || (anchorEl && anchorEl.contains(e.target))) return;
    close();
  }, true);
  document.addEventListener('keydown', e => {
    if (!pop || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    close();
  }, true);
  window.addEventListener('resize', () => close());

  SKW.ColorWheel = {
    open,
    close,
    isOpen: () => !!pop,
    labelOf,
    nameOf,
    hexOf,
    syncValue(hex) {
      if (!pop || dragging) return;
      const h = hexOf(hex); if (!h || h === st.hex) return;
      setStateFromHex(h, false);
      refreshUI();
    }
  };

  if (SKW.I18n && SKW.I18n.addDict) {
    SKW.I18n.addDict({
      '纯白': 'Pure white', '雪白': 'Snow', '浅灰': 'Light gray', '石板灰': 'Slate gray',
      '铅灰': 'Lead gray', '炭黑': 'Charcoal', '墨黑': 'Ink black', '纯黑': 'Black',
      '浅红': 'Light red', '红': 'Red', '深红': 'Dark red', '安全橙': 'Safety orange',
      '警示黄': 'Warning yellow', '浅黄': 'Light yellow', '琥珀': 'Amber', '米黄': 'Cream',
      '浅绿': 'Light green', '绿': 'Green', '通过绿': 'Pass green', '青': 'Teal',
      '天青': 'Sky cyan', '蓝': 'Blue', '蓝图蓝': 'Blueprint blue', '紫': 'Purple',
      '紫罗兰': 'Violet', '粉': 'Pink', '浅粉': 'Light pink', '浅青': 'Light cyan',
      '浅蓝': 'Light blue', '浅紫': 'Light purple', '淡粉': 'Pale pink', '夜幕黑': 'Night black',
      '正红': 'Red', '橘红': 'Orange red', '深橙': 'Dark orange', '金': 'Gold',
      '黄': 'Yellow', '黄绿': 'Yellow green', '亮绿': 'Bright green', '暗青': 'Dark cyan',
      '道奇蓝': 'Dodger blue', '靛蓝': 'Indigo', '洋红': 'Magenta', '棕': 'Brown',
      '赭石': 'Sienna', '灰': 'Gray', '银': 'Silver', '白': 'White', '黑': 'Black',
      '自定义色': 'Custom color',
      '选择颜色': 'Pick a color', '悬停查看色名': 'Hover to see the color name',
      '关闭色轮': 'Close color picker', '常用色板': 'Common palette', '点选常用色': 'Click a swatch to apply',
      '色轮': 'Color wheel', '色相': 'Hue', '饱和度': 'Saturation', '明度': 'Value',
      '当前颜色': 'Current color'
    });
  }
})();
