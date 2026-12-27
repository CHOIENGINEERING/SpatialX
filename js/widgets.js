(function () {
  const SKW = window.SKW = window.SKW || {};
  const T = s => (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;
  const U = SKW.U;

  // 公开版参数滑块教学演示（数学 / 通用函数示例，纯虚构）
  const QUAD_DEFS = [
    { key: 'a', label: '二次项系数 a', unit: '', min: -3, max: 3, step: 0.1, dec: 1 },
    { key: 'b', label: '一次项系数 b', unit: '', min: -10, max: 10, step: 0.5, dec: 1 },
    { key: 'c', label: '常数项 c', unit: '', min: -10, max: 10, step: 0.5, dec: 1 }
  ];
  const SERIES_DEFS = [
    { key: 'r', label: '公比 r', unit: '', min: -0.9, max: 0.9, step: 0.05, dec: 2 },
    { key: 'n', label: '项数 n', unit: '', min: 1, max: 40, step: 1, dec: 0 }
  ];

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

  function buildSliders(defs, p, slidersEl, opts, onChange) {
    const refs = {};
    defs.forEach(def => {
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
      refs[def.key] = { inp, val };
      inp.addEventListener('input', () => {
        p[def.key] = parseFloat(inp.value);
        onChange();
        if (opts && opts.onChange) opts.onChange();
      });
    });
    return refs;
  }

  function writeSliderVals(defs, refs, p) {
    defs.forEach(def => {
      const r = refs[def.key];
      r.val.textContent = Number(p[def.key]).toFixed(def.dec) + (def.unit ? ' ' + def.unit : '');
    });
  }

  // ---------------- 二次函数曲线 widget ----------------
  function renderQuadratic(block, host, opts) {
    const p = block.params = Object.assign({ a: 1, b: 0, c: -2 }, block.params || {});
    QUAD_DEFS.forEach(d => { p[d.key] = Number(p[d.key]); });
    makeHead(block, host, '交互：拖动参数，看抛物线图像与顶点实时变化');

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

    const sl = buildSliders(QUAD_DEFS, p, slidersEl, opts, update);

    function calc() {
      const a = p.a, b = p.b, c = p.c;
      const disc = b * b - 4 * a * c;
      const vx = Math.abs(a) < 1e-9 ? 0 : -b / (2 * a);
      const vy = a * vx * vx + b * vx + c;
      const roots = disc > 1e-9 ? 2 : (Math.abs(disc) <= 1e-9 ? 1 : 0);
      return { disc, vx, vy, roots };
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

      const padL = 34, padR = w - 34, xMin = -6, xMax = 6;
      const xs = [], ys = [];
      for (let i = 0; i <= 160; i++) {
        const x = xMin + (xMax - xMin) * i / 160;
        const y = p.a * x * x + p.b * x + p.c;
        xs.push(x); ys.push(y);
      }
      let yMin = Math.min.apply(null, ys), yMax = Math.max.apply(null, ys);
      if (!isFinite(yMin) || !isFinite(yMax) || yMax - yMin < 1) { yMin -= 1; yMax += 1; }
      const span = yMax - yMin;
      const toX = x => padL + (x - xMin) / (xMax - xMin) * (padR - padL);
      const toY = y => h - 24 - (y - yMin) / span * (h - 48);

      // 坐标轴
      ctx.save();
      ctx.strokeStyle = th.axis; ctx.lineWidth = 1.2;
      const y0 = Math.max(12, Math.min(h - 12, toY(0)));
      const x0 = Math.max(padL, Math.min(padR, toX(0)));
      ctx.beginPath(); ctx.moveTo(padL, y0); ctx.lineTo(padR, y0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0, 10); ctx.lineTo(x0, h - 10); ctx.stroke();
      ctx.restore();

      // 抛物线
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < xs.length; i++) {
        const px = toX(xs[i]), py = toY(ys[i]);
        if (py < 4 || py > h - 4) { started = false; continue; }
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();

      // 顶点
      const c0 = calc();
      const vpx = toX(c0.vx), vpy = toY(c0.vy);
      if (vpx >= padL && vpx <= padR && vpy >= 6 && vpy <= h - 6) {
        ctx.beginPath(); ctx.arc(vpx, vpy, 3.4, 0, Math.PI * 2); ctx.fillStyle = th.accent; ctx.fill();
        ctx.textAlign = 'center'; ctx.fillStyle = th.accent; ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
        ctx.fillText('顶点 (' + c0.vx.toFixed(2) + ', ' + c0.vy.toFixed(2) + ')', vpx, Math.max(16, vpy - 10));
      }
      ctx.fillStyle = th.muted; ctx.font = '12px "Segoe UI", Arial, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('x ∈ [' + xMin + ', ' + xMax + ']', padL, 16);
    }

    function update() {
      writeSliderVals(QUAD_DEFS, sl, p);
      const c = calc();
      readouts.innerHTML =
        '<div class="readout"><div class="k">顶点坐标 (x_v, y_v)</div><div class="v">(' + c.vx.toFixed(2) + ', ' + c.vy.toFixed(2) + ')</div></div>' +
        '<div class="readout"><div class="k">判别式 Δ = b² − 4ac</div><div class="v">' + c.disc.toFixed(2) + '</div></div>' +
        '<div class="readout"><div class="k">与 x 轴交点个数</div><div class="v">' + c.roots + '</div></div>';
      formulaLine.innerHTML =
        'y = ' + p.a.toFixed(1) + 'x² ' + (p.b < 0 ? '− ' : '+ ') + Math.abs(p.b).toFixed(1) + 'x ' + (p.c < 0 ? '− ' : '+ ') + Math.abs(p.c).toFixed(1) +
        '，x<sub>v</sub> = −b/(2a) = <b>' + c.vx.toFixed(2) + '</b>，y<sub>v</sub> = <b>' + c.vy.toFixed(2) + '</b>';
      draw();
    }

    update();
    const stopObs = observeResize(canvasWrap, draw);
    return function destroy() { stopObs(); };
  }

  // ---------------- 等比数列部分和 widget ----------------
  function renderSeries(block, host, opts) {
    const p = block.params = Object.assign({ r: 0.5, n: 12 }, block.params || {});
    SERIES_DEFS.forEach(d => { p[d.key] = Number(p[d.key]); });
    makeHead(block, host, '交互：拖动参数，看部分和与极限实时变化');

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

    const sl = buildSliders(SERIES_DEFS, p, slidersEl, opts, update);

    function calc() {
      const r = p.r, n = Math.max(1, Math.round(p.n));
      const limit = 1 / (1 - r);
      let sn = 0, term = 1;
      const seq = [];
      for (let k = 1; k <= n; k++) {
        sn += term;
        seq.push(sn);
        term *= r;
      }
      const err = Math.abs(limit - sn);
      return { r, n, limit, sn, err, seq };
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

      const c = calc();
      const padL = 38, padR = w - 24, padT = 26, padB = h - 28;
      const vals = c.seq.concat([c.limit]);
      let vMin = Math.min.apply(null, vals), vMax = Math.max.apply(null, vals);
      if (vMax - vMin < 1e-6) { vMin -= 0.5; vMax += 0.5; }
      const span = vMax - vMin;
      const toX = k => padL + (k - 1) / Math.max(1, c.n - 1) * (padR - padL);
      const toY = v => padB - (v - vMin) / span * (padB - padT);

      // 极限渐近线
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = th.axis; ctx.lineWidth = 1.4;
      const ly = toY(c.limit);
      ctx.beginPath(); ctx.moveTo(padL, ly); ctx.lineTo(padR, ly); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = th.muted; ctx.font = '12px "Segoe UI", Arial, sans-serif'; ctx.textAlign = 'right';
      ctx.fillText('极限 S∞ = ' + c.limit.toFixed(3), padR, Math.max(14, ly - 6));

      // 部分和折线 + 点
      ctx.beginPath();
      c.seq.forEach((v, i) => {
        const px = toX(i + 1), py = toY(v);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.fillStyle = th.accent;
      const step = Math.max(1, Math.ceil(c.n / 40));
      for (let i = 0; i < c.n; i += step) {
        ctx.beginPath(); ctx.arc(toX(i + 1), toY(c.seq[i]), 2.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = th.muted; ctx.font = '12px "Segoe UI", Arial, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('k = 1 … ' + c.n, padL, 16);
    }

    function update() {
      writeSliderVals(SERIES_DEFS, sl, p);
      const c = calc();
      readouts.innerHTML =
        '<div class="readout"><div class="k">前 n 项部分和 S_n</div><div class="v">' + c.sn.toFixed(5) + '</div></div>' +
        '<div class="readout"><div class="k">极限 S∞ = 1/(1−r)</div><div class="v">' + c.limit.toFixed(5) + '</div></div>' +
        '<div class="readout"><div class="k">误差 |S_n − S∞|</div><div class="v">' + c.err.toExponential(2) + '</div></div>';
      formulaLine.innerHTML =
        'S<sub>n</sub> = (1 − r<sup>n</sup>)/(1 − r) = (1 − ' + p.r.toFixed(2) + '<sup>' + c.n + '</sup>)/(1 − ' + p.r.toFixed(2) + ') = <b>' + c.sn.toFixed(5) + '</b>';
      draw();
    }

    update();
    const stopObs = observeResize(canvasWrap, draw);
    return function destroy() { stopObs(); };
  }

  // live scalars for formula binding (tokens: {{key}}) —— 真实按当前 params 重算
  function liveValues(block) {
    const p = block.params || {};
    if (block.kind === 'quadratic_curve') {
      const a = Number(p.a), b = Number(p.b), c = Number(p.c);
      const disc = b * b - 4 * a * c;
      const vx = Math.abs(a) < 1e-9 ? 0 : -b / (2 * a);
      const vy = a * vx * vx + b * vx + c;
      return { a: a.toFixed(1), b: b.toFixed(1), c: c.toFixed(1), disc: disc.toFixed(2), vx: vx.toFixed(2), vy: vy.toFixed(2) };
    }
    if (block.kind === 'series_sum') {
      const r = Number(p.r), n = Math.max(1, Math.round(Number(p.n)));
      const limit = 1 / (1 - r);
      const sn = (1 - Math.pow(r, n)) / (1 - r);
      return { r: r.toFixed(2), n: String(n), sn: sn.toFixed(5), limit: limit.toFixed(5), err: Math.abs(limit - sn).toExponential(2) };
    }
    return {};
  }

  function liveTemplate(kind) {
    if (kind === 'quadratic_curve') {
      return 'y = ax^{2}+bx+c,\\\\qquad \\\\Delta = b^{2}-4ac = {{disc}},\\\\qquad x_v = -\\\\dfrac{b}{2a} = {{vx}},\\\\quad y_v = {{vy}}';
    }
    if (kind === 'series_sum') {
      return 'S_n = \\\\dfrac{1-r^{n}}{1-r} = {{sn}},\\\\qquad S_\\\\infty = \\\\dfrac{1}{1-r} = {{limit}}';
    }
    return '';
  }

  SKW.Widgets = {
    liveValues,
    liveTemplate,
    defaultParams(kind) {
      if (kind === 'quadratic_curve') return { a: 1, b: 0, c: -2 };
      if (kind === 'series_sum') return { r: 0.5, n: 12 };
      return {};
    },
    defaultTitle(kind) {
      if (kind === 'quadratic_curve') return '交互：拖动参数，看抛物线图像与顶点实时变化';
      if (kind === 'series_sum') return '交互：拖动参数，看部分和与极限实时变化';
      return '交互块';
    },
    render(block, host, opts) {
      host.classList.add('widget');
      if (block.kind === 'quadratic_curve') return renderQuadratic(block, host, opts || {});
      if (block.kind === 'series_sum') return renderSeries(block, host, opts || {});
      const note = document.createElement('div');
      note.className = 'widget-note';
      note.textContent = '未知交互块类型：' + block.kind;
      host.appendChild(note);
      return function () {};
    }
  };
})();
