(function () {
  const SKW = window.SKW = window.SKW || {};
    const T = s => (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;
    const U = SKW.U;

  const BEAM_DEFS = [
    { key: 'q', label: '均布载荷 q', unit: 'kN/m', min: 1, max: 40, step: 0.5, dec: 1 },
    { key: 'L', label: '跨度 L', unit: 'm', min: 2, max: 12, step: 0.1, dec: 1 },
    { key: 'E', label: '弹性模量 E', unit: 'GPa', min: 10, max: 220, step: 1, dec: 0 },
    { key: 'I', label: '截面惯性矩 I', unit: 'cm⁴', min: 1000, max: 30000, step: 100, dec: 0 }
  ];
  const STRESS_DEFS = [
    { key: 'n', label: '网格密度 n（每边单元数）', unit: '', min: 6, max: 48, step: 1, dec: 0 },
    { key: 'd', label: '孔径 d（板宽 W = 100 mm）', unit: 'mm', min: 10, max: 60, step: 1, dec: 0 },
    { key: 'sigma', label: '远端拉伸载荷 σ₀', unit: 'MPa', min: 10, max: 200, step: 5, dec: 0 }
  ];

  const PALETTE = [
    [0.0, [49, 87, 200]],
    [0.33, [42, 167, 199]],
    [0.55, [124, 207, 106]],
    [0.75, [244, 208, 63]],
    [1.0, [224, 49, 49]]
  ];
  function paletteRGB(t) {
    t = U.clamp(t, 0, 1);
    for (let i = 0; i < PALETTE.length - 1; i++) {
      const [t0, c0] = PALETTE[i];
      const [t1, c1] = PALETTE[i + 1];
      if (t <= t1) {
        const f = (t - t0) / (t1 - t0);
        return [Math.round(c0[0] + (c1[0] - c0[0]) * f), Math.round(c0[1] + (c1[1] - c0[1]) * f), Math.round(c0[2] + (c1[2] - c0[2]) * f)];
      }
    }
    return PALETTE[PALETTE.length - 1][1];
  }
  function rgbStr(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }

  // theme palette for canvas drawing (falls back to the light palette)
  function thColors() {
    const C = (window.SKW && SKW.Theme && SKW.Theme.colors) ? SKW.Theme.colors() : null;
    return C || { bg: '#ffffff', panel: '#F6F7F9', grid: '#EEF1F5', axis: '#CBD5E1', text: '#111827', text2: '#374151', muted: '#6B7280', accent: '#2563EB', accentSoft: '#EFF4FF', good: '#16A34A', bad: '#DC2626' };
  }

  function setupCanvas(canvas, cssHeight) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width || 430));
    const h = cssHeight;
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function makeHead(block, host, fallbackTitle) {
    const head = document.createElement('div');
    head.className = 'widget-head';
    const left = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'widget-title';
    title.textContent = block.title || fallbackTitle;
    const note = document.createElement('div');
    note.className = 'widget-note';
    note.textContent = block.note || '';
    left.appendChild(title);
    if (block.note) left.appendChild(note);
    const badge = document.createElement('span');
    badge.className = 'widget-badge';
    badge.textContent = '可交互';
    head.appendChild(left);
    head.appendChild(badge);
    host.appendChild(head);
  }

  function observeResize(el, fn) {
    let lastW = 0;
    if (typeof ResizeObserver === 'undefined') return function () {};
    const ro = new ResizeObserver(() => {
      const w = el.getBoundingClientRect().width;
      if (Math.abs(w - lastW) > 4) { lastW = w; setTimeout(fn, 50); }
    });
    lastW = el.getBoundingClientRect().width;
    ro.observe(el);
    return function () { ro.disconnect(); };
  }

  // ---------------- Beam deflection widget ----------------
  function renderBeam(block, host, opts) {
    const p = block.params = Object.assign({ q: 10, L: 4, E: 210, I: 8000 }, block.params || {});
    BEAM_DEFS.forEach(d => { p[d.key] = Number(p[d.key]); });
    makeHead(block, host, '交互：拖动参数，看挠曲线与 w_max 实时变化');

    const canvasWrap = document.createElement('div');
    canvasWrap.className = 'canvas-wrap';
    const canvas = document.createElement('canvas');
    canvas.className = 'widget-canvas';
    canvasWrap.appendChild(canvas);
    host.appendChild(canvasWrap);

    const readouts = document.createElement('div');
    readouts.className = 'widget-readouts';
    host.appendChild(readouts);

    const formulaLine = document.createElement('div');
    formulaLine.className = 'widget-formula';
    host.appendChild(formulaLine);

    const slidersEl = document.createElement('div');
    slidersEl.className = 'widget-sliders';
    host.appendChild(slidersEl);

    const tl = document.createElement('div');
    tl.className = 'widget-timeline';
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'play-btn';
    playBtn.textContent = '▶ 变形动画';
    const tlLabel = document.createElement('span');
    tlLabel.className = 'tl-label';
    tlLabel.textContent = '加载时间轴';
    const range = document.createElement('input');
    range.type = 'range'; range.min = '0'; range.max = '100'; range.value = '100';
    const tlVal = document.createElement('span');
    tlVal.className = 'tl-val'; tlVal.textContent = '100%';
    tl.append(playBtn, tlLabel, range, tlVal);
    host.appendChild(tl);

    let progress = 1, playing = false, timer = null, destroyed = false;
    const sliderRefs = {};
    BEAM_DEFS.forEach(def => {
      const row = document.createElement('div');
      row.className = 'slider-row';
      const lab = document.createElement('label');
      lab.textContent = def.label;
      const val = document.createElement('span');
      val.className = 'slider-val';
      const inp = document.createElement('input');
      inp.type = 'range';
      Object.assign(inp, { min: def.min, max: def.max, step: def.step, value: p[def.key] });
      inp.setAttribute('aria-label', def.label);
      inp.dataset.key = def.key;
      row.append(lab, val, inp);
      slidersEl.appendChild(row);
      sliderRefs[def.key] = { inp, val };
      inp.addEventListener('input', () => {
        p[def.key] = parseFloat(inp.value);
        update();
        if (opts && opts.onChange) opts.onChange();
      });
    });

    function compute() {
      const qn = p.q * 1000, Ep = p.E * 1e9, Im = p.I * 1e-8;
      const EI = Ep * Im;
      const wmax = 5 * qn * Math.pow(p.L, 4) / (384 * EI) * 1000;
      return { EI, wmax };
    }

    function draw() {
      const { ctx, w, h } = setupCanvas(canvas, 212);
      const th = thColors();
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = th.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = th.grid;
      ctx.lineWidth = 1;
      for (let gy = 28; gy < h; gy += 28) { ctx.beginPath(); ctx.moveTo(0, gy + 0.5); ctx.lineTo(w, gy + 0.5); ctx.stroke(); }
      for (let gx = 36; gx < w; gx += 44) { ctx.beginPath(); ctx.moveTo(gx + 0.5, 0); ctx.lineTo(gx + 0.5, h); ctx.stroke(); }

      const x0 = 34, x1 = w - 34, yb = 112;
      // distributed load arrows
      ctx.strokeStyle = th.axis; ctx.fillStyle = th.axis; ctx.lineWidth = 1.3;
      const N = 9;
      for (let i = 0; i < N; i++) {
        const ax = x0 + 22 + (i / (N - 1)) * ((x1 - x0) - 44);
        ctx.beginPath(); ctx.moveTo(ax, 42); ctx.lineTo(ax, yb - 12); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ax - 4, yb - 19); ctx.lineTo(ax, yb - 10); ctx.lineTo(ax + 4, yb - 19); ctx.stroke();
      }
      ctx.fillStyle = th.muted; ctx.font = '12px "Segoe UI", Arial, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('q = ' + p.q.toFixed(1) + ' kN/m', x0, 28);
      ctx.textAlign = 'right';
      ctx.fillText('L = ' + p.L.toFixed(1) + ' m', x1, h - 14);

      // original beam dashed
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = th.axis;
      ctx.beginPath(); ctx.moveTo(x0, yb + 0.5); ctx.lineTo(x1, yb + 0.5); ctx.stroke(); ctx.restore();

      // deflection curve
      const pts = [];
      for (let i = 0; i <= 90; i++) {
        const xn = i / 90;
        const sh = (xn * (1 - 2 * xn * xn + xn * xn * xn)) / 0.3125;
        pts.push([x0 + (x1 - x0) * xn, yb + sh * 60 * progress]);
      }
      ctx.beginPath(); ctx.moveTo(pts[0][0], yb);
      pts.forEach(pt => ctx.lineTo(pt[0], pt[1]));
      ctx.lineTo(pts[pts.length - 1][0], yb); ctx.closePath();
      ctx.fillStyle = 'rgba(37,99,235,0.07)'; ctx.fill();
      ctx.beginPath();
      pts.forEach((pt, i) => i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1]));
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();

      // beam
      ctx.beginPath(); ctx.moveTo(x0, yb); ctx.lineTo(x1, yb);
      ctx.strokeStyle = th.text; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.stroke();
      function triangle(cx) {
        ctx.beginPath(); ctx.moveTo(cx, yb); ctx.lineTo(cx - 11, yb + 16); ctx.lineTo(cx + 11, yb + 16); ctx.closePath();
        ctx.fillStyle = th.bg; ctx.fill();
        ctx.strokeStyle = th.text; ctx.lineWidth = 1.6; ctx.stroke();
      }
      triangle(x0); triangle(x1);
      ctx.strokeStyle = th.text; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x1 - 6, yb + 20, 3.2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x1 + 6, yb + 20, 3.2, 0, Math.PI * 2); ctx.stroke();

      // midspan marker
      const mid = pts[45];
      const comp = compute();
      ctx.beginPath(); ctx.arc(mid[0], mid[1], 3.2, 0, Math.PI * 2); ctx.fillStyle = th.accent; ctx.fill();
      ctx.textAlign = 'center'; ctx.fillStyle = th.accent; ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
      ctx.fillText('w_max = ' + comp.wmax.toFixed(2) + ' mm', mid[0], Math.max(18, mid[1] - 10));
    }

    function update() {
      BEAM_DEFS.forEach(def => {
        const r = sliderRefs[def.key];
        r.val.textContent = Number(p[def.key]).toFixed(def.dec) + (def.unit ? ' ' + def.unit : '');
      });
      const { EI, wmax } = compute();
      readouts.innerHTML =
        '<div class="readout"><div class="k">跨中最大挠度 w_max</div><div class="v">' + wmax.toFixed(2) + ' <span>mm</span></div></div>' +
        '<div class="readout"><div class="k">抗弯刚度 EI</div><div class="v">' + (EI / 1e6).toFixed(2) + ' <span>×10⁶ N·m²</span></div></div>';
      formulaLine.innerHTML =
        'w<sub>max</sub> = 5qL⁴ / (384EI) = 5 × ' + p.q.toFixed(1) + '×10³ × ' + p.L.toFixed(1) + '⁴ / (384 × ' +
        p.E.toFixed(0) + '×10⁹ × ' + p.I.toFixed(0) + '×10⁻⁸) = <b>' + wmax.toFixed(2) + ' mm</b>';
      draw();
    }

    function stopAnim() {
      if (timer) clearTimeout(timer);
      timer = null; playing = false;
      playBtn.textContent = '▶ 重播';
    }
    function startAnim() {
      if (playing) { stopAnim(); return; }
      playing = true;
      playBtn.textContent = '⏸ 暂停';
      const t0 = performance.now();
      const dur = 1100;
      const tick = () => {
        if (destroyed || !playing) return;
        const t = Math.min(1, (performance.now() - t0) / dur);
        const ease = 0.5 - 0.5 * Math.cos(Math.PI * t);
        progress = ease;
        range.value = String(Math.round(ease * 100));
        tlVal.textContent = Math.round(ease * 100) + '%';
        draw();
        if (t < 1 && playing) { timer = setTimeout(tick, 16); }
        else { playing = false; timer = null; playBtn.textContent = '▶ 重播'; }
      };
      timer = setTimeout(tick, 16);
    }
    playBtn.addEventListener('click', startAnim);
    range.addEventListener('input', () => {
      progress = parseFloat(range.value) / 100;
      tlVal.textContent = Math.round(progress * 100) + '%';
      draw();
    });

    update();
    const stopObs = observeResize(canvasWrap, draw);
    return function destroy() {
      destroyed = true;
      if (timer) clearTimeout(timer);
      stopObs();
    };
  }

  // ---------------- Stress concentration / mesh widget ----------------
  function renderStress(block, host, opts) {
    const p = block.params = Object.assign({ n: 12, d: 30, sigma: 100, showMesh: true }, block.params || {});
    p.n = Number(p.n); p.d = Number(p.d); p.sigma = Number(p.sigma);
    p.showMesh = p.showMesh !== false;
    makeHead(block, host, '交互：网格加密 / 孔径 / 载荷 → 应力云图与 Kt');

    const canvasWrap = document.createElement('div');
    canvasWrap.className = 'canvas-wrap';
    const canvas = document.createElement('canvas');
    canvas.className = 'widget-canvas';
    canvasWrap.appendChild(canvas);
    host.appendChild(canvasWrap);

    const legend = document.createElement('div');
    legend.className = 'widget-legend';
    legend.innerHTML = '<span>0</span><div class="legend-bar"></div><span id="legendMax">300 MPa</span><span class="legend-note">von Mises（Kirsch 解）/ 3σ₀ 归一化</span>';
    host.appendChild(legend);
    const legendMax = legend.querySelector('#legendMax');

    const readouts = document.createElement('div');
    readouts.className = 'widget-readouts';
    host.appendChild(readouts);

    const slidersEl = document.createElement('div');
    slidersEl.className = 'widget-sliders';
    host.appendChild(slidersEl);

    const sliderRefs = {};
    STRESS_DEFS.forEach(def => {
      const row = document.createElement('div');
      row.className = 'slider-row';
      const lab = document.createElement('label');
      lab.textContent = def.label;
      const val = document.createElement('span');
      val.className = 'slider-val';
      const inp = document.createElement('input');
      inp.type = 'range';
      Object.assign(inp, { min: def.min, max: def.max, step: def.step, value: p[def.key] });
      inp.setAttribute('aria-label', def.label);
      inp.dataset.key = def.key;
      row.append(lab, val, inp);
      slidersEl.appendChild(row);
      sliderRefs[def.key] = { inp, val };
      inp.addEventListener('input', () => {
        p[def.key] = parseFloat(inp.value);
        update();
        if (opts && opts.onChange) opts.onChange();
      });
    });

    // show mesh checkbox
    const checkRow = document.createElement('label');
    checkRow.className = 'check-row';
    const chk = document.createElement('input');
    chk.type = 'checkbox'; chk.checked = !!p.showMesh;
    checkRow.append(chk, document.createTextNode(' 显示有限元网格线'));
    slidersEl.appendChild(checkRow);
    chk.addEventListener('change', () => {
      p.showMesh = chk.checked;
      update();
      if (opts && opts.onChange) opts.onChange();
    });

    function calc() {
      const r = p.d / 100;
      const kt = 3 - 3.13 * r + 3.66 * r * r - 1.53 * r * r * r;
      const peak = kt * p.sigma;
      const err = Math.min(35, 30 / p.n);
      const fea = peak * (1 - err / 100);
      return { kt, peak, err, fea };
    }

    let offCanvas = null;
    function draw() {
      const { ctx, w, h } = setupCanvas(canvas, 252);
      const th = thColors();
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = th.bg; ctx.fillRect(0, 0, w, h);
      const pw = Math.min(w - 80, 370), ph = pw * 0.62;
      const x0 = (w - pw) / 2 - 16, y0 = 26;
      const cx = x0 + pw / 2, cy = y0 + ph / 2;
      const a = (p.d / 100) * 0.5 * pw;

      // low-res field
      const fw = Math.ceil(pw), fh = Math.ceil(ph);
      if (!offCanvas) offCanvas = document.createElement('canvas');
      offCanvas.width = fw; offCanvas.height = fh;
      const octx = offCanvas.getContext('2d');
      const img = octx.createImageData(fw, fh);
      const data = img.data;
      const cell = 3;
      const a2 = a * a;
      for (let yy = 0; yy < fh; yy += cell) {
        for (let xx = 0; xx < fw; xx += cell) {
          const dx = xx - fw / 2, dy = yy - fh / 2;
          const r2 = dx * dx + dy * dy;
          if (r2 < a2) continue;
          const rs = Math.max(r2, a2 * 1.0001);
          const k = a2 / rs, k2 = k * k;
          const cos2 = (dx * dx - dy * dy) / rs;
          const sin2 = 2 * dx * dy / rs;
          const srr = 0.5 * (1 - k) + 0.5 * (1 - 4 * k + 3 * k2) * cos2;
          const stt = 0.5 * (1 + k) - 0.5 * (1 + 3 * k2) * cos2;
          const trt = -0.5 * (1 + 2 * k - 3 * k2) * sin2;
          const vm = Math.sqrt(Math.max(0, srr * srr - srr * stt + stt * stt + 3 * trt * trt)) / 3;
          const c = paletteRGB(vm);
          for (let oy = 0; oy < cell && yy + oy < fh; oy++) {
            for (let ox = 0; ox < cell && xx + ox < fw; ox++) {
              const idx = ((yy + oy) * fw + (xx + ox)) * 4;
              data[idx] = c[0]; data[idx + 1] = c[1]; data[idx + 2] = c[2]; data[idx + 3] = 255;
            }
          }
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.drawImage(offCanvas, x0, y0);

      // hole mask
      ctx.beginPath(); ctx.arc(cx, cy, a, 0, Math.PI * 2); ctx.fillStyle = th.bg; ctx.fill();
      ctx.strokeStyle = th.text2; ctx.lineWidth = 1.2; ctx.stroke();

      const nx = Math.max(2, Math.round(p.n));
      const ny = Math.max(2, Math.round(p.n * ph / pw));
      if (p.showMesh) {
        ctx.save();
        ctx.beginPath(); ctx.rect(x0, y0, pw, ph); ctx.clip();
        ctx.strokeStyle = 'rgba(148,163,184,0.38)';
        ctx.lineWidth = p.n > 28 ? 0.5 : 0.75;
        for (let i = 1; i < nx; i++) {
          const x = x0 + pw * i / nx;
          ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y0 + ph); ctx.stroke();
        }
        for (let j = 1; j < ny; j++) {
          const y = y0 + ph * j / ny;
          ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + pw, y); ctx.stroke();
        }
        ctx.restore();
        // re-mask the hole over mesh lines
        ctx.beginPath(); ctx.arc(cx, cy, a, 0, Math.PI * 2); ctx.fillStyle = th.bg; ctx.fill();
        ctx.strokeStyle = th.text2; ctx.lineWidth = 1.2; ctx.stroke();
      }

      ctx.strokeStyle = th.muted; ctx.lineWidth = 1.2;
      ctx.strokeRect(x0 + 0.5, y0 + 0.5, pw - 1, ph - 1);

      ctx.fillStyle = th.muted; ctx.font = '12px "Segoe UI", Arial, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('W = 100 mm   d = ' + p.d + ' mm   d/W = ' + (p.d / 100).toFixed(2), x0, 16);
      ctx.fillText(T('n × ' + ny + ' 网格'), x0, y0 + ph + 18);
      ctx.textAlign = 'right';
      ctx.fillText('σ₀ = ' + p.sigma + ' MPa →', x0 + pw, y0 + ph + 18);
    }

    function update() {
      STRESS_DEFS.forEach(def => {
        const r = sliderRefs[def.key];
        r.val.textContent = Number(p[def.key]).toFixed(def.dec) + (def.unit ? ' ' + def.unit : '');
      });
      const c = calc();
      legendMax.textContent = c.peak.toFixed(0) + ' MPa';
      readouts.innerHTML =
        '<div class="readout"><div class="k">Kt（Howland）</div><div class="v">' + c.kt.toFixed(3) + '</div></div>' +
        '<div class="readout"><div class="k">解析峰值 σ_max = Kt·σ₀</div><div class="v">' + c.peak.toFixed(1) + ' <span>MPa</span></div></div>' +
        '<div class="readout"><div class="k">FEA 离散峰值（n=' + p.n + '）</div><div class="v">' + c.fea.toFixed(1) + ' <span>MPa</span></div></div>' +
        '<div class="readout"><div class="k">网格离散误差（模型）</div><div class="v">' + c.err.toFixed(1) + ' <span>%</span></div></div>';
      draw();
    }

    update();
    const stopObs = observeResize(canvasWrap, draw);
    return function destroy() { stopObs(); };
  }

  // live scalars for formula binding (tokens: {{key}}) —— 真实按当前 params 重算
  function liveValues(block) {
    const p = block.params || {};
    if (block.kind === 'beam_deflection') {
      const q = Number(p.q), L = Number(p.L), E = Number(p.E), I = Number(p.I);
      const EI = E * 1e9 * I * 1e-8;
      const wmax = 5 * (q * 1000) * Math.pow(L, 4) / (384 * EI) * 1000;
      return { q: q.toFixed(1), L: L.toFixed(1), E: E.toFixed(0), I: I.toFixed(0), EI: (EI / 1e6).toFixed(2), wmax: wmax.toFixed(2) };
    }
    if (block.kind === 'stress_concentration') {
      const n = Number(p.n), d = Number(p.d), sigma = Number(p.sigma);
      const r = d / 100;
      const kt = 3 - 3.13 * r + 3.66 * r * r - 1.53 * r * r * r;
      const peak = kt * sigma;
      const err = Math.min(35, 30 / n);
      return { n: n.toFixed(0), d: d.toFixed(0), sigma: sigma.toFixed(0), ratio: r.toFixed(2), kt: kt.toFixed(3), peak: peak.toFixed(1), fea: (peak * (1 - err / 100)).toFixed(1), err: err.toFixed(1) };
    }
    return {};
  }

  function liveTemplate(kind) {
    if (kind === 'beam_deflection') {
      return 'w_{max} = \\frac{5qL^{4}}{384EI} = \\frac{5\\times{{q}}\\times10^{3}\\times {{L}}^{4}}{384\\times{{EI}}\\times10^{6}} = {{wmax}}\\ \\text{mm}';
    }
    if (kind === 'stress_concentration') {
      return 'K_t = 3 - 3.13\\left({{ratio}}\\right) + 3.66\\left({{ratio}}\\right)^{2} - 1.53\\left({{ratio}}\\right)^{3} = {{kt}},\\qquad \\sigma_{max} = K_t\\sigma_0 = {{peak}}\\ \\text{MPa}';
    }
    return '';
  }

  SKW.Widgets = {
    liveValues,
    liveTemplate,
    defaultParams(kind) {
      if (kind === 'beam_deflection') return { q: 10, L: 4, E: 210, I: 8000 };
      if (kind === 'stress_concentration') return { n: 12, d: 30, sigma: 100, showMesh: true };
      return {};
    },
    defaultTitle(kind) {
      if (kind === 'beam_deflection') return '交互：拖动参数，看挠曲线与 w_max 实时变化';
      if (kind === 'stress_concentration') return '交互：网格加密 / 孔径 / 载荷 → 应力云图与 Kt';
      return '交互块';
    },
    render(block, host, opts) {
      host.classList.add('widget');
      if (block.kind === 'beam_deflection') return renderBeam(block, host, opts || {});
      if (block.kind === 'stress_concentration') return renderStress(block, host, opts || {});
      const note = document.createElement('div');
      note.className = 'widget-note';
      note.textContent = '未知交互块类型：' + block.kind;
      host.appendChild(note);
      return function () {};
    }
  };
})();