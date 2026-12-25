/*!
 * vizcards.js — SKW.Viz：3 类可交互微可视化卡片（纯本地 Canvas / SVG，无外部库、无网络、无存储）
 * 导出（window.SKW.Viz）：
 *   KINDS  [{id,label}]：sort / net / orbit
 *   defaultParams(kind) / defaultTitle(kind) / defaultNote(kind) / makeBlock(kind) → {type:'viz',kind,title,note,params}
 *   render(block, host, {onChange, compact}) → destroy()；previewSVG(block) → 96×40 内联 SVG（无 <script>，颜色内联）
 *   liveValues(block) → {status, ...}：已渲染取实时状态，否则由参数确定性推导
 * 参数键（block.params）：
 *   sort  n:4..16（9，柱数）  speed:1..10（5，每步 260→40 ms）  seed:整数（7，初始排列种子）
 *   net   x1:-1..1 步0.05（0.6）  x2:-1..1 步0.05（-0.4）  h:2..5（3，隐藏神经元）  seed:权重种子（11）
 *   orbit M:0.6..1.6 步0.05（1.0）  v:0.5..1.4 步0.02（1.0，v/v_circ）  dt:0.002..0.012 步0.001（0.005）；G=1，r0=1
 * 主题：绘制时读 SKW.Theme.colors()（可能不存在）并回退浅色默认；不定义 SKW.Theme。
 * 新增 DOM class 均以 vz- 开头；滑块/readout 复用现有 widget-sliders / slider-row / widget-readouts / readout。
 */
(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};
  const T = s => (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;
  const U = SKW.U || {
    uid: p => (p || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    clamp: (v, a, b) => Math.max(a, Math.min(b, v))
  };
  const clamp = U.clamp, esc = U.esc;
  const FONT_S = '11px "Segoe UI", Arial, sans-serif', FONT_B = '600 12px "Segoe UI", Arial, sans-serif';
  const LIVE = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;
  const FALLBACK_THEME = { bg: '#ffffff', grid: '#EEF1F5', text: '#111827', text2: '#374151', muted: '#6B7280', accent: '#2563EB', good: '#16A34A', bad: '#DC2626' };
  function theme() {
    const C = (window.SKW && SKW.Theme && SKW.Theme.colors) ? SKW.Theme.colors() : null;
    return C || FALLBACK_THEME;
  }

  // ---- deterministic PRNG (mulberry32) ----
  function mulberry32(a) {
    let s = a | 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const nextSeed = s => (Math.imul((s | 0) + 0x9E3779B9, 1664525) + 1013904223) >>> 0;

  // ---- metadata ----
  const KINDS = [{ id: 'sort', label: '排序 / 状态变化' }, { id: 'net', label: '神经网络前向' }, { id: 'orbit', label: '轨道动力学' }];
  const DEFAULTS = {
    sort: { n: 9, speed: 5, seed: 7 }, net: { x1: 0.6, x2: -0.4, h: 3, seed: 11 }, orbit: { M: 1.0, v: 1.0, dt: 0.005 }
  };
  const PARAM_DEFS = {
    sort: [{ key: 'n', label: '柱子数量 n（4..16）', min: 4, max: 16, step: 1, dec: 0 },
      { key: 'speed', label: '播放速度 1..10（每步 260→40 ms）', min: 1, max: 10, step: 1, dec: 0 }],
    net: [{ key: 'x1', label: '输入 x₁（-1..1）', min: -1, max: 1, step: 0.05, dec: 2 },
      { key: 'x2', label: '输入 x₂（-1..1）', min: -1, max: 1, step: 0.05, dec: 2 },
      { key: 'h', label: '隐藏层神经元数 H（2..5）', min: 2, max: 5, step: 1, dec: 0 }],
    orbit: [{ key: 'M', label: '中心天体质量 M（0.6..1.6）', min: 0.6, max: 1.6, step: 0.05, dec: 2 },
      { key: 'v', label: '初速度比 v / v_circ（0.5..1.4）', min: 0.5, max: 1.4, step: 0.02, dec: 2 },
      { key: 'dt', label: '积分时间步 dt（0.002..0.012）', min: 0.002, max: 0.012, step: 0.001, dec: 3 }]
  };
  const TITLES = {
    sort: '交互：冒泡排序逐步执行，看比较与交换',
    net: '交互：小神经网络前向传播（tanh）',
    orbit: '交互：中心引力下的轨道积分（velocity-Verlet）'
  };
  const NOTES = {
    sort: '橙=比较中，红=刚交换，绿=已就位；暂停后可用 ⏭ 步进逐次观察',
    net: '2 输入 → H 隐藏（tanh）→ 1 输出；圆点颜色/半径随激活值，连线粗细随权重',
    orbit: 'G=1、r₀=1，速度-Verlet 积分；E、L 守恒，偏心率 e 由 E、L 解析估算'
  };
  function defaultParams(kind) { return Object.assign({}, DEFAULTS[kind] || {}); }
  const defaultTitle = kind => TITLES[kind] || '微可视化';
  const defaultNote = kind => NOTES[kind] || '';
  function makeBlock(kind) {
    return { type: 'viz', kind: kind, title: defaultTitle(kind), note: defaultNote(kind), params: defaultParams(kind) };
  }
  function normalizeParams(kind, p) {
    (PARAM_DEFS[kind] || []).forEach(d => {
      let v = Number(p[d.key]);
      if (!isFinite(v)) v = DEFAULTS[kind][d.key];
      p[d.key] = clamp(v, d.min, d.max);
    });
    return p;
  }

  // ---- shared DOM / canvas helpers (same conventions as widgets.js) ----
  function setupCanvas(canvas, cssHeight) {
    const dpr = window.devicePixelRatio || 1, rect = canvas.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width || 430)), h = cssHeight;
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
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
  const el = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
  function paintBg(ctx, w, h, th, sy, sx) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = th.bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = th.grid; ctx.lineWidth = 1;
    for (let y = sy; y < h; y += sy) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke(); }
    for (let x = sx; x < w; x += sx) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); ctx.stroke(); }
  }
  function makeHead(block, host, kind, compact) {
    const head = el('div', 'widget-head'), left = el('div');
    const title = el('div', 'widget-title');
    title.textContent = block.title || defaultTitle(kind);
    left.appendChild(title);
    const noteText = (block.note != null && block.note !== '') ? block.note : defaultNote(kind);
    if (noteText && !compact) { const note = el('div', 'widget-note'); note.textContent = noteText; left.appendChild(note); }
    const badge = el('span', 'widget-badge vz-badge');
    badge.textContent = '可交互';
    head.appendChild(left); head.appendChild(badge); host.appendChild(head);
  }
  function cardDom(host, extraLabel) {
    const wrap = el('div', 'canvas-wrap vz-canvas-wrap'), canvas = el('canvas', 'widget-canvas vz-canvas');
    wrap.appendChild(canvas); host.appendChild(wrap);
    const bar = el('div', 'vz-controls');
    bar.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px';
    const mk = (label, cls) => { const b = el('button', 'btn tiny vz-btn ' + cls); b.type = 'button'; b.textContent = label; bar.appendChild(b); return b; };
    const playBtn = mk('▶ 播放', 'vz-play'), stepBtn = mk('⏭ 步进', 'vz-step'), resetBtn = mk('↺ 重置', 'vz-reset');
    const extraBtn = extraLabel ? mk(extraLabel, 'vz-extra') : null;
    host.appendChild(bar);
    const readouts = el('div', 'widget-readouts vz-readouts'); host.appendChild(readouts);
    const slidersEl = el('div', 'widget-sliders vz-sliders'); host.appendChild(slidersEl);
    return { wrap: wrap, canvas: canvas, playBtn: playBtn, stepBtn: stepBtn, resetBtn: resetBtn, extraBtn: extraBtn, readouts: readouts, slidersEl: slidersEl };
  }
  function buildSliders(container, defs, p, onInput) {
    defs.forEach(def => {
      const row = el('div', 'slider-row'), lab = el('label'), val = el('span', 'slider-val'), inp = el('input');
      lab.textContent = def.label;
      inp.type = 'range';
      inp.min = def.min; inp.max = def.max; inp.step = def.step; inp.value = p[def.key];
      inp.setAttribute('aria-label', def.label); inp.dataset.key = def.key;
      row.appendChild(lab); row.appendChild(val); row.appendChild(inp); container.appendChild(row);
      const refresh = () => { val.textContent = Number(p[def.key]).toFixed(def.dec); };
      refresh();
      inp.addEventListener('input', () => { p[def.key] = parseFloat(inp.value); refresh(); onInput(def.key, p[def.key]); });
    });
  }

  // ================ 1) sort：冒泡排序状态机（比较 / 交换各为一步） ================
  function renderSort(block, host, opts) {
    const p = block.params, H = (opts && opts.compact) ? 200 : 212;
    const dom = cardDom(host, '🔀 重新打乱'), canvas = dom.canvas, readouts = dom.readouts;
    let playing = false, timer = null, destroyed = false;
    let baseArr = [], arr = [], ops = [], cursor = 0, comparisons = 0, swaps = 0, passNo = 0, sortedFrom = 0, done = false;
    let hl = { type: null, j: -1, k: -1 };
    const stageMs = () => Math.round(260 - (clamp(p.speed, 1, 10) - 1) * (220 / 9));
    const setPlaying = v => { playing = v; dom.playBtn.textContent = v ? '⏸ 暂停' : '▶ 播放'; };

    function makeBase() {
      const n = Math.round(clamp(p.n, 4, 16)), a = [];
      for (let i = 0; i < n; i++) a.push(i + 1);
      const rng = mulberry32((p.seed >>> 0) || 1);
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
      baseArr = a;
    }
    function buildOps(aIn) {
      const a = aIn.slice(), n = a.length, list = [];
      for (let pass = 1; pass <= n - 1; pass++) {
        let swapped = false;
        for (let j = 0; j <= n - 1 - pass; j++) {
          list.push({ t: 'cmp', j: j, k: j + 1, pass: pass });
          if (a[j] > a[j + 1]) { list.push({ t: 'swap', j: j, k: j + 1, pass: pass }); const t = a[j]; a[j] = a[j + 1]; a[j + 1] = t; swapped = true; }
        }
        list.push({ t: 'mark', idx: n - pass, pass: pass });
        if (!swapped) { list.push({ t: 'mark', idx: 0, pass: pass }); break; }
      }
      return list;
    }
    function stepOnce() {
      if (done) return false;
      while (cursor < ops.length) {
        const op = ops[cursor++];
        if (op.t === 'mark') { sortedFrom = Math.min(sortedFrom, op.idx); continue; }
        passNo = op.pass;
        if (op.t === 'cmp') { comparisons++; hl = { type: 'cmp', j: op.j, k: op.k }; }
        else { const t = arr[op.j]; arr[op.j] = arr[op.k]; arr[op.k] = t; swaps++; hl = { type: 'swap', j: op.j, k: op.k }; }
        return true;
      }
      done = true; sortedFrom = 0; hl = { type: null, j: -1, k: -1 };
      return false;
    }
    const actionText = () => done ? '完成' : hl.type === 'cmp' ? ('比较 a[' + hl.j + '], a[' + hl.k + ']') : hl.type === 'swap' ? ('交换 a[' + hl.j + '], a[' + hl.k + ']') : '未开始';

    function paint(notifyParent) {
      readouts.innerHTML =
        '<div class="readout"><div class="k">比较次数</div><div class="v">' + comparisons + '</div></div>' +
        '<div class="readout"><div class="k">交换次数</div><div class="v">' + swaps + '</div></div>' +
        '<div class="readout"><div class="k">轮次</div><div class="v">' + passNo + '</div></div>' +
        '<div class="readout"><div class="k">当前动作</div><div class="v">' + esc(actionText()) + '</div></div>';
      draw();
      if (notifyParent && opts && opts.onChange) opts.onChange();
    }
    function draw() {
      const th = theme(), g = setupCanvas(canvas, H), ctx = g.ctx, w = g.w, h = g.h;
      paintBg(ctx, w, h, th, 24, 40);
      const n = arr.length || 1, x0 = 16, x1 = w - 16, baseY = h - 28, topY = 40;
      const slot = (x1 - x0) / n, bw = Math.max(5, Math.min(40, slot * 0.62)), maxH = baseY - topY;
      for (let i = 0; i < n; i++) {
        const v = arr[i] || 0, bh = Math.max(4, (v / n) * maxH), cx = x0 + slot * (i + 0.5), bx = cx - bw / 2, by = baseY - bh;
        let fill = '#A3B3C6';
        if (i >= sortedFrom) fill = th.good;
        if (hl.j === i || hl.k === i) fill = (hl.type === 'swap') ? th.bad : '#F59E0B';
        ctx.fillStyle = fill; ctx.fillRect(bx, by, bw, bh);
        if (hl.j === i || hl.k === i) { ctx.strokeStyle = fill; ctx.lineWidth = 1.5; ctx.strokeRect(bx - 1, by - 1, bw + 2, bh + 2); }
        ctx.fillStyle = th.muted; ctx.font = FONT_S; ctx.textAlign = 'center';
        ctx.fillText(String(v), cx, by - 5); ctx.fillText(String(i), cx, baseY + 15);
      }
      ctx.save(); ctx.strokeStyle = th.text2; ctx.globalAlpha = 0.35; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0, baseY + 0.5); ctx.lineTo(x1, baseY + 0.5); ctx.stroke(); ctx.restore();
      ctx.font = FONT_B; ctx.textAlign = 'left'; ctx.fillStyle = th.text2; ctx.fillText(T('冒泡排序（升序）'), x0, 18);
      ctx.font = FONT_S; ctx.fillStyle = th.muted; ctx.textAlign = 'right'; ctx.fillText(T(done ? '完成' : ('第 ' + passNo + ' 轮')), x1, 18);
    }
    function resetState(notifyParent) {
      if (timer) { clearTimeout(timer); timer = null; }
      setPlaying(false);
      arr = baseArr.slice(); ops = buildOps(arr);
      cursor = 0; comparisons = 0; swaps = 0; passNo = 0; sortedFrom = arr.length; done = false;
      hl = { type: null, j: -1, k: -1 };
      paint(notifyParent);
    }
    function tick() {
      timer = null;
      if (destroyed || !playing) return;
      const moved = stepOnce();
      paint(true);
      if (!moved) { setPlaying(false); return; }
      if (destroyed || !playing) return;
      timer = setTimeout(tick, stageMs());
    }
    function togglePlay() {
      if (destroyed) return;
      if (playing) { if (timer) clearTimeout(timer); timer = null; setPlaying(false); return; }
      if (done) resetState(false);
      setPlaying(true); tick();
    }
    function doStep() {
      if (destroyed || done) return;
      if (playing) { if (timer) clearTimeout(timer); timer = null; setPlaying(false); }
      stepOnce(); paint(true);
    }
    function doReset() { if (!destroyed) resetState(true); }
    function doShuffle() { if (destroyed) return; p.seed = nextSeed(p.seed); makeBase(); resetState(true); }
    function onSlider(key) {
      if (key === 'speed') {
        if (playing) { if (timer) clearTimeout(timer); timer = setTimeout(tick, stageMs()); }
        if (opts && opts.onChange) opts.onChange();
        return;
      }
      makeBase(); resetState(true);
    }
    const snap = () => {
      const act = actionText();
      const status = done ? ('排序完成：' + comparisons + ' 次比较 / ' + swaps + ' 次交换')
        : !hl.type ? ('冒泡排序待开始：n=' + arr.length) : ('排序中：第 ' + passNo + ' 轮 · ' + act);
      return { kind: 'sort', status: status, n: arr.length, comparisons: comparisons, swaps: swaps, pass: passNo, action: act, done: done };
    };

    dom.playBtn.onclick = togglePlay; dom.stepBtn.onclick = doStep; dom.resetBtn.onclick = doReset; dom.extraBtn.onclick = doShuffle;
    buildSliders(dom.slidersEl, PARAM_DEFS.sort, p, onSlider);
    makeBase(); resetState(false);
    if (LIVE) LIVE.set(block, snap);
    const stopObs = observeResize(dom.wrap, () => { if (!destroyed) draw(); });
    return function destroy() {
      destroyed = true; if (timer) { clearTimeout(timer); timer = null; } playing = false;
      if (LIVE) LIVE.delete(block); stopObs();
    };
  }

  // ================ 2) net：2 输入 → H 隐藏(tanh) → 1 输出(tanh) ================
  function netWeights(seed, h) {
    const rng = mulberry32((seed >>> 0) || 1);
    const gauss = () => { let u = 0, v = 0; while (u === 0) u = rng(); v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const gw = () => clamp(gauss() * 0.85, -1.6, 1.6), gb = () => clamp(gauss() * 0.4, -0.8, 0.8);
    const W1 = [], b1 = [], W2 = [];
    for (let j = 0; j < h; j++) { W1.push([gw(), gw()]); b1.push(gb()); }
    for (let j = 0; j < h; j++) W2.push(gw());
    return { W1: W1, b1: b1, W2: W2, b2: gb() };
  }
  function netForward(net, x1, x2) {
    const hid = [];
    for (let j = 0; j < net.W1.length; j++) hid.push(Math.tanh(net.b1[j] + net.W1[j][0] * x1 + net.W1[j][1] * x2));
    let z = net.b2;
    for (let j = 0; j < hid.length; j++) z += net.W2[j] * hid[j];
    return { hid: hid, zo: z, y: Math.tanh(z) };
  }
  function renderNet(block, host, opts) {
    const p = block.params, H = (opts && opts.compact) ? 204 : 220;
    const dom = cardDom(host, '🔀 新权重'), canvas = dom.canvas, readouts = dom.readouts;
    let playing = false, timer = null, destroyed = false, stage = 0, net = null, fwd = null;
    const rebuild = () => { net = netWeights(p.seed, Math.round(clamp(p.h, 2, 5))); fwd = netForward(net, p.x1, p.x2); };
    const setPlaying = v => { playing = v; dom.playBtn.textContent = v ? '⏸ 暂停' : '▶ 播放'; };

    function paint(notifyParent) {
      const N = net.W1.length;
      const outTxt = stage >= 2 ? fwd.y.toFixed(3) : '—';
      const hidTxt = stage >= 1 ? fwd.hid.map(v => (v >= 0 ? '+' : '') + v.toFixed(2)).join(' ') : '—';
      readouts.innerHTML =
        '<div class="readout"><div class="k">输出 y（tanh）</div><div class="v">' + outTxt + '</div></div>' +
        '<div class="readout"><div class="k">隐藏层激活（' + N + ' 个）</div><div class="v">' + esc(hidTxt) + '</div></div>' +
        '<div class="readout"><div class="k">迭代步（层）</div><div class="v">' + stage + ' <span>/ 2</span></div></div>';
      draw();
      if (notifyParent && opts && opts.onChange) opts.onChange();
    }
    function draw() {
      const th = theme(), g = setupCanvas(canvas, H), ctx = g.ctx, w = g.w, h = g.h;
      paintBg(ctx, w, h, th, 22, 46);
      const N = net.W1.length, inX = clamp(w * 0.2, 52, 92), outX = w - clamp(w * 0.22, 58, 96), hidX = (inX + outX) / 2;
      const inY = [h / 2 - 34, h / 2 + 34], hstep = (h - 62) / N, hidY = j => 36 + (j + 0.5) * hstep;
      const nr = a => 7 + 8 * clamp(Math.abs(a), 0, 1);
      const inR = [nr(p.x1), nr(p.x2)], hidR = fwd.hid.map(nr), outR = nr(fwd.y);
      const wire = (ax, ay, ar, bx, by, br, wgt, active) => {
        const dx = bx - ax, dy = by - ay, len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len, t = clamp(Math.abs(wgt) / 1.6, 0, 1);
        ctx.beginPath();
        ctx.moveTo(ax + ux * ar, ay + uy * ar); ctx.lineTo(bx - ux * br, by - uy * br);
        ctx.strokeStyle = wgt >= 0 ? '#DC2626' : '#2563EB';          // 正红负蓝
        ctx.globalAlpha = (active ? 1 : 0.28) * (0.25 + 0.6 * t);
        ctx.lineWidth = 0.7 + 2.4 * t; ctx.stroke(); ctx.globalAlpha = 1;
      };
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < 2; i++) wire(inX, inY[i], inR[i], hidX, hidY(j), hidR[j], net.W1[j][i], stage >= 1);
        wire(hidX, hidY(j), hidR[j], outX, h / 2, outR, net.W2[j], stage >= 2);
      }
      const ball = (x, y, r, val, on) => {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
        if (!on) { ctx.fillStyle = 'rgba(148,163,184,0.30)'; ctx.fill(); ctx.strokeStyle = th.muted; ctx.lineWidth = 1; ctx.stroke(); return; }
        const al = (0.34 + 0.6 * clamp(Math.abs(val), 0, 1)).toFixed(2);
        ctx.fillStyle = val >= 0 ? 'rgba(249,115,22,' + al + ')' : 'rgba(37,99,235,' + al + ')'; ctx.fill();
        ctx.strokeStyle = val >= 0 ? '#C2410C' : '#1D4ED8'; ctx.lineWidth = 1.3; ctx.stroke();
      };
      for (let i = 0; i < 2; i++) ball(inX, inY[i], inR[i], i === 0 ? p.x1 : p.x2, true);
      for (let j = 0; j < N; j++) ball(hidX, hidY(j), stage >= 1 ? hidR[j] : 7, fwd.hid[j], stage >= 1);
      ball(outX, h / 2, stage >= 2 ? outR : 7, fwd.y, stage >= 2);
      ctx.font = FONT_S; ctx.textAlign = 'center'; ctx.fillStyle = th.muted;
      ctx.fillText(T('输入'), inX, 13); ctx.fillText(T('隐藏层 tanh'), hidX, 13); ctx.fillText(T('输出 tanh'), outX, 13);
      ctx.fillStyle = th.text2;
      ctx.fillText('x₁ = ' + p.x1.toFixed(2), inX, inY[0] - inR[0] - 5);
      ctx.fillText('x₂ = ' + p.x2.toFixed(2), inX, inY[1] - inR[1] - 5);
      for (let j = 0; j < N; j++) {
        ctx.fillStyle = stage >= 1 ? th.text2 : th.muted;
        ctx.fillText(stage >= 1 ? ((fwd.hid[j] >= 0 ? '+' : '') + fwd.hid[j].toFixed(2)) : '—', hidX, hidY(j) - (stage >= 1 ? hidR[j] : 7) - 5);
      }
      ctx.fillStyle = stage >= 2 ? th.text2 : th.muted;
      ctx.fillText('y = ' + (stage >= 2 ? fwd.y.toFixed(3) : '?'), outX, h / 2 - (stage >= 2 ? outR : 7) - 5);
      ctx.fillStyle = th.muted; ctx.textAlign = 'right'; ctx.fillText(T('第 ' + stage + ' / 2 层'), w - 10, h - 8);
      if (w >= 360) { ctx.textAlign = 'left'; ctx.fillText(T('橙=正 蓝=负 · 圆点∝|a| · 连线粗细∝|w|'), 10, h - 8); }
    }
    function tick() {
      timer = null;
      if (destroyed || !playing) return;
      if (stage < 2) stage++;
      paint(true);
      if (stage >= 2) { setPlaying(false); return; }
      if (destroyed || !playing) return;
      timer = setTimeout(tick, 600);
    }
    function togglePlay() {
      if (destroyed) return;
      if (playing) { if (timer) clearTimeout(timer); timer = null; setPlaying(false); return; }
      if (stage >= 2) stage = 0;
      setPlaying(true); tick();
    }
    function doStep() {
      if (destroyed || stage >= 2) return;
      if (playing) { if (timer) clearTimeout(timer); timer = null; setPlaying(false); }
      stage++; paint(true);
    }
    function doReset() {
      if (destroyed) return;
      if (timer) { clearTimeout(timer); timer = null; }
      setPlaying(false); stage = 0; rebuild(); paint(true);     // 回到 seed 决定的同一组权重
    }
    function doNewWeights() {
      if (destroyed) return;
      if (timer) { clearTimeout(timer); timer = null; }
      setPlaying(false); p.seed = nextSeed(p.seed); stage = 0; rebuild(); paint(true);
    }
    const onSlider = () => { rebuild(); paint(true); };
    const snap = () => ({
      kind: 'net', status: '神经网络 y = ' + fwd.y.toFixed(3) + '（第 ' + stage + '/2 层）',
      y: fwd.y, hidden: fwd.hid.slice(), stage: stage, h: net.W1.length, x1: p.x1, x2: p.x2
    });

    dom.playBtn.onclick = togglePlay; dom.stepBtn.onclick = doStep; dom.resetBtn.onclick = doReset; dom.extraBtn.onclick = doNewWeights;
    buildSliders(dom.slidersEl, PARAM_DEFS.net, p, onSlider);
    rebuild(); paint(false);
    if (LIVE) LIVE.set(block, snap);
    const stopObs = observeResize(dom.wrap, () => { if (!destroyed) draw(); });
    return function destroy() {
      destroyed = true; if (timer) { clearTimeout(timer); timer = null; } playing = false;
      if (LIVE) LIVE.delete(block); stopObs();
    };
  }

  // ================ 3) orbit：velocity-Verlet 中心引力（G=1，r0=1） ================
  function renderOrbit(block, host, opts) {
    const p = block.params, H = (opts && opts.compact) ? 210 : 226;
    const dom = cardDom(host, null), canvas = dom.canvas, readouts = dom.readouts;
    const MAX_TRAIL = 600, STEP_N = 10, RAF_SUB = 2;
    const hasRAF = (typeof requestAnimationFrame === 'function');
    const reqFrame = hasRAF ? requestAnimationFrame.bind(window) : cb => setTimeout(cb, 16);
    const cancelFrame = hasRAF ? cancelAnimationFrame.bind(window) : id => clearTimeout(id);
    let s = null, trail = [], stepsCount = 0, playing = false, raf = null, destroyed = false, lastNotify = 0;

    function init() {
      const v0 = p.v * Math.sqrt(p.M);          // v_circ = sqrt(G M / r0)，r0 = 1
      s = { x: 1, y: 0, vx: 0, vy: v0, t: 0 };
      trail = [[1, 0]]; stepsCount = 0;
    }
    const setPlaying = v => { playing = v; dom.playBtn.textContent = v ? '⏸ 暂停' : '▶ 播放'; };
    const energy = () => 0.5 * (s.vx * s.vx + s.vy * s.vy) - p.M / Math.sqrt(s.x * s.x + s.y * s.y);
    const elem = () => s.x * s.vy - s.y * s.vx;                                         // 比角动量 L = r × v
    const ecc = (E, L) => Math.sqrt(Math.max(0, 1 + 2 * E * L * L / (p.M * p.M)));       // e = sqrt(1 + 2 E L² / M²)
    const E0 = () => { const v0 = p.v * Math.sqrt(p.M); return 0.5 * v0 * v0 - p.M; };   // 解析初值（v=1 时 = −M/(2r0)）

    function substeps(n) {
      for (let k = 0; k < n; k++) {
        let r2 = s.x * s.x + s.y * s.y, inv = 1 / (r2 * Math.sqrt(r2));
        let ax = -p.M * s.x * inv, ay = -p.M * s.y * inv;
        const vxH = s.vx + 0.5 * p.dt * ax, vyH = s.vy + 0.5 * p.dt * ay;
        s.x += p.dt * vxH; s.y += p.dt * vyH;
        r2 = s.x * s.x + s.y * s.y; inv = 1 / (r2 * Math.sqrt(r2));
        ax = -p.M * s.x * inv; ay = -p.M * s.y * inv;
        s.vx = vxH + 0.5 * p.dt * ax; s.vy = vyH + 0.5 * p.dt * ay;
        s.t += p.dt; stepsCount++;
        trail.push([s.x, s.y]);
        if (trail.length > MAX_TRAIL) trail.shift();
      }
    }
    function paint(notifyParent) {
      const E = energy(), L = elem(), e = ecc(E, L), Ea = E0(), dE = E - Ea;
      readouts.innerHTML =
        '<div class="readout"><div class="k">比能 E（解析初值 E₀=' + Ea.toFixed(4) + '）</div><div class="v">' + E.toFixed(5) + '</div></div>' +
        '<div class="readout"><div class="k">守恒漂移 E − E₀</div><div class="v">' + (dE >= 0 ? '+' : '') + dE.toExponential(2) + '</div></div>' +
        '<div class="readout"><div class="k">角动量 L</div><div class="v">' + L.toFixed(5) + '</div></div>' +
        '<div class="readout"><div class="k">偏心率 e（由 E、L 推）</div><div class="v">' + e.toFixed(4) + '</div></div>';
      draw();
      if (notifyParent && opts && opts.onChange) opts.onChange();
    }
    function draw() {
      const th = theme(), g = setupCanvas(canvas, H), ctx = g.ctx, w = g.w, h = g.h;
      paintBg(ctx, w, h, th, 24, 32);
      const M = p.M, ratio = p.v, a = 1 / (2 - ratio * ratio), e = Math.abs(ratio * ratio - 1);
      const rView = Math.max(1.06, a * (1 + e)) * 1.08, cx = w / 2, cy = h / 2 - 2;
      const scale = (Math.min(w, h) / 2 - 14) / rView, X = x => cx + x * scale, Y = y => cy - y * scale;
      if (e > 0.02) {            // 初始圆轨道 r0 = 1 参考
        ctx.save(); ctx.setLineDash([3, 4]); ctx.lineWidth = 1; ctx.strokeStyle = th.muted; ctx.globalAlpha = 0.4;
        ctx.beginPath(); ctx.arc(cx, cy, scale, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      // 解析开普勒椭圆：焦点在原点，r0 在近/远心点，中心 x_c = ∓a·e
      const b = a * Math.sqrt(Math.max(0, 1 - e * e)), xc = (ratio >= 1 ? -1 : 1) * a * e;
      ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2; ctx.strokeStyle = th.muted; ctx.globalAlpha = 0.7;
      ctx.beginPath(); ctx.ellipse(cx + xc * scale, cy, a * scale, b * scale, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      if (trail.length > 1) {    // 数值尾迹
        ctx.save(); ctx.beginPath();
        for (let i = 0; i < trail.length; i++) { const px = X(trail[i][0]), py = Y(trail[i][1]); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
        ctx.strokeStyle = th.accent; ctx.globalAlpha = 0.85; ctx.lineWidth = 1.7; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.stroke(); ctx.restore();
      }
      const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, 18);   // 中心天体
      grad.addColorStop(0, 'rgba(245,158,11,0.45)'); grad.addColorStop(1, 'rgba(245,158,11,0)');
      ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#F59E0B'; ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
      const px = X(s.x), py = Y(s.y);                                 // 行星
      ctx.beginPath(); ctx.arc(px, py, 4.2, 0, Math.PI * 2); ctx.fillStyle = '#EF4444'; ctx.fill();
      ctx.strokeStyle = th.bg; ctx.lineWidth = 1.2; ctx.stroke();
      const rNow = Math.sqrt(s.x * s.x + s.y * s.y);
      ctx.font = FONT_S; ctx.textAlign = 'left'; ctx.fillStyle = th.text2;
      ctx.fillText(T('r = ' + rNow.toFixed(3) + '  t = ' + s.t.toFixed(2) + '  步数 ' + stepsCount), 10, 17);
      ctx.textAlign = 'right'; ctx.fillStyle = th.muted;
      if (w >= 330) ctx.fillText(T('虚线 = 解析椭圆'), w - 10, 17);
      ctx.textAlign = 'left';
      ctx.fillText(w >= 360 ? ('M = ' + M.toFixed(2) + ' · v/v_circ = ' + ratio.toFixed(2) + ' · dt = ' + p.dt.toFixed(3) + ' · r₀ = 1')
        : ('M=' + M.toFixed(2) + ' v/vc=' + ratio.toFixed(2) + ' dt=' + p.dt.toFixed(3)), 10, h - 8);
    }
    function frame() {
      raf = null;
      if (destroyed || !playing) return;
      substeps(RAF_SUB); paint(false);
      const now = Date.now();
      if (now - lastNotify > 120) { lastNotify = now; if (opts && opts.onChange) opts.onChange(); }
      if (!destroyed && playing && raf == null) raf = reqFrame(frame);
    }
    const startAnim = () => { if (destroyed || playing) return; lastNotify = 0; setPlaying(true); raf = reqFrame(frame); };
    const stopAnim = () => { if (raf != null) { cancelFrame(raf); raf = null; } setPlaying(false); };
    function togglePlay() { if (destroyed) return; if (playing) stopAnim(); else startAnim(); }
    function doStep() { if (destroyed) return; if (playing) stopAnim(); substeps(STEP_N); paint(true); }
    function doReset() { if (destroyed) return; stopAnim(); init(); paint(true); }
    function onSlider(key) {
      if (key === 'dt') { paint(true); return; }
      const keep = playing;
      stopAnim(); init(); paint(true);       // M / v 变 → 新初始条件，清空轨迹
      if (keep) startAnim();
    }
    const snap = () => {
      const E = energy(), L = elem(), e = ecc(E, L), Ea = E0();
      return {
        kind: 'orbit', status: '轨道 · E=' + E.toFixed(4) + ' · e=' + e.toFixed(3) + ' · ΔE=' + (E - Ea).toExponential(1),
        E: E, E0: Ea, drift: E - Ea, L: L, e: e, r: Math.sqrt(s.x * s.x + s.y * s.y), t: s.t, steps: stepsCount, M: p.M, v: p.v, dt: p.dt
      };
    };

    dom.playBtn.onclick = togglePlay; dom.stepBtn.onclick = doStep; dom.resetBtn.onclick = doReset;
    buildSliders(dom.slidersEl, PARAM_DEFS.orbit, p, onSlider);
    init(); paint(false);
    if (LIVE) LIVE.set(block, snap);
    const stopObs = observeResize(dom.wrap, () => { if (!destroyed) draw(); });
    return function destroy() {
      destroyed = true; if (raf != null) { cancelFrame(raf); raf = null; } playing = false;
      if (LIVE) LIVE.delete(block); stopObs();
    };
  }

  // ---- render dispatcher ----
  function render(block, host, opts) {
    if (!block || !host || typeof host.appendChild !== 'function') return function () {};
    const kind = block.kind;
    if (!DEFAULTS[kind]) {
      host.classList.add('widget');
      const note = el('div', 'widget-note vz-note');
      note.textContent = '未知可视化类型：' + kind;
      host.appendChild(note);
      return function () {};
    }
    opts = opts || {};
    host.classList.add('widget');
    block.params = normalizeParams(kind, Object.assign(defaultParams(kind), block.params || {}));
    makeHead(block, host, kind, !!opts.compact);
    return kind === 'sort' ? renderSort(block, host, opts) : kind === 'net' ? renderNet(block, host, opts) : renderOrbit(block, host, opts);
  }

  // ---- previewSVG：96×40 确定性缩略图（内联颜色属性，无 <script>） ----
  function previewSVG(block) {
    const kind = block && block.kind;
    const open = '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="40" viewBox="0 0 96 40" role="img" aria-label="可视化缩略预览">';
    if (kind === 'net') {
      const ins = [[15, 11], [15, 29]], hids = [[48, 7.5], [48, 20], [48, 32.5]], out = [81, 20];
      let s = open;
      ins.forEach((a, i) => hids.forEach((b, j) => {
        s += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + (((i + j) % 2) ? '#F87171' : '#60A5FA') +
          '" stroke-width="' + (((i + j) % 3 === 0) ? 1.8 : 1.1) + '" stroke-opacity="0.85" stroke-linecap="round"/>';
      }));
      hids.forEach((a, j) => {
        s += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + out[0] + '" y2="' + out[1] + '" stroke="' + ((j % 2) ? '#F87171' : '#60A5FA') +
          '" stroke-width="' + ((j === 1) ? 2.1 : 1.2) + '" stroke-opacity="0.9" stroke-linecap="round"/>';
      });
      ins.forEach((q, i) => { s += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="3.6" fill="' + (i ? '#2563EB' : '#F59E0B') + '"/>'; });
      hids.forEach((q, j) => { s += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="3.4" fill="' + (j === 1 ? '#2563EB' : '#F59E0B') + '"/>'; });
      return s + '<circle cx="' + out[0] + '" cy="' + out[1] + '" r="4" fill="#F59E0B"/></svg>';
    }
    if (kind === 'orbit') {
      return open + '<ellipse cx="48" cy="20" rx="33" ry="12.5" fill="none" stroke="#60A5FA" stroke-width="1.6"/>' +
        '<circle cx="48" cy="20" r="4.2" fill="#F59E0B"/><circle cx="76.9" cy="13.9" r="3.2" fill="#F87171"/></svg>';
    }
    const bars = [[8, 14, '#F59E0B'], [20, 26, '#60A5FA'], [32, 19, '#7C3AED'], [44, 32, '#F87171'], [56, 22, '#0891B2'], [68, 29, '#60A5FA'], [80, 16, '#34D399']];
    return open + bars.map(b => '<rect x="' + b[0] + '" y="' + (36 - b[1]) + '" width="8" height="' + b[1] + '" rx="1.5" fill="' + b[2] + '"/>').join('') + '</svg>';
  }

  // ---- liveValues：公式联动用的当前关键标量 ----
  function liveValues(block) {
    const b = block || {}, kind = DEFAULTS[b.kind] ? b.kind : null;
    if (!kind) return { status: '未知可视化类型' };
    const p = normalizeParams(kind, Object.assign(defaultParams(kind), b.params || {}));
    const live = LIVE ? LIVE.get(b) : null;
    if (typeof live === 'function') return live();
    if (kind === 'sort') {
      return {
        kind: 'sort', status: '冒泡排序（未渲染）：n = ' + Math.round(p.n) + ' · 速度 ' + Math.round(p.speed),
        n: Math.round(p.n), speed: p.speed, comparisons: 0, swaps: 0, pass: 0, action: '未开始', done: false
      };
    }
    if (kind === 'net') {
      const hN = Math.round(clamp(p.h, 2, 5)), f = netForward(netWeights(p.seed, hN), p.x1, p.x2);
      return { kind: 'net', status: '神经网络 y = ' + f.y.toFixed(3) + '（未渲染）', y: f.y, hidden: f.hid.slice(), stage: 0, h: hN, x1: p.x1, x2: p.x2 };
    }
    const M = p.M, v0 = p.v * Math.sqrt(M), E = 0.5 * v0 * v0 - M, L = v0, e = Math.sqrt(Math.max(0, 1 + 2 * E * L * L / (M * M)));
    return {
      kind: 'orbit', status: '轨道（未渲染）E = ' + E.toFixed(4) + ' · e = ' + e.toFixed(3),
      E: E, E0: E, drift: 0, L: L, e: e, r: 1, t: 0, steps: 0, M: M, v: p.v, dt: p.dt
    };
  }

  SKW.Viz = {
    KINDS: KINDS, defaultParams: defaultParams, defaultTitle: defaultTitle, defaultNote: defaultNote,
    makeBlock: makeBlock, render: render, previewSVG: previewSVG, liveValues: liveValues
  };
})();
