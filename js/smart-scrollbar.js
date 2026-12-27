/* SKW.SmartScrollbar — 全局智能滚动条（无依赖，不触碰各面板业务逻辑）
 *
 * 用法：页面末尾引入即自动接管所有 overflow-y:auto / scroll 的纵向滚动容器
 *       （右侧文档面板、画布、添加块/添加流程/公式/输入面板、文件树、历史/下拉等，动态生成的也生效）。
 *
 * 行为：
 *   - 默认隐藏原生纵向滚动条（细、不占空间）；鼠标进入 / 靠近容器右侧感应区才渐显
 *   - 指针在右侧感应区上下移动时，悬浮滑块平滑跟随鼠标 Y（悬浮预览），按住拖动即滚动（带缓动，慢慢滑）
 *   - 离开后延迟淡出；滚轮 / 触控 / 键盘滚动完全保留（滚动时短暂显示真实位置滑块）
 *   - 触屏 / 粗指针设备不接管（保留原生滚动条，避免 iOS 惯性滚动与遮挡问题）
 *
 * 配置：window.SmartScrollbar.config({ thickness: 8, autoHide: true, colorDark: 'rgba(...)' })
 *       window.SmartScrollbar.config() 读取当前配置；reset() 恢复默认（写入 localStorage skw_smart_scrollbar_v1）
 *       theme: 'auto' | 'light' | 'dark' | 'black'，'auto' 跟随 html[data-theme]（白 / 深 / 纯黑）
 */
(function () {
  'use strict';

  var SKW = window.SKW = window.SKW || {};
  if (SKW.SmartScrollbar) return;

  var STORE_KEY = 'skw_smart_scrollbar_v1';
  var DEFAULTS = {
    enabled: true,          // 总开关（false = 恢复原生滚动条）
    autoHide: true,         // 是否智能隐藏（默认隐藏，悬停右侧感应区渐显）
    follow: true,           // 指针在右侧感应区时滑块跟随鼠标 Y（悬浮预览）
    thickness: 7,           // 细滑块宽度 px
    thicknessActive: 10,    // 悬停 / 拖动时宽度 px
    minThumb: 28,           // 滑块最小高度 px
    radius: 99,             // 圆角 px
    margin: 3,              // 滑块距容器右边缘 px
    pad: 3,                 // 滑轨上下留白 px
    zone: 56,               // 右侧感应区宽度 px
    fadeDelay: 380,         // 离开右侧感应区后延迟淡出 ms
    fadeMs: 240,            // 淡出时长 ms
    scrollShowMs: 900,      // 滚轮 / 键盘滚动后保持显示 ms
    followEase: 0.28,       // 跟随鼠标的平滑系数（0~1，越大越快）
    dragEase: 0.34,         // 拖动时滚动缓动系数
    scrollEase: 0.5,        // 滑块→内容 scrollTop 的同步缓动系数（独立于滑块动画，保证内容跟得上）
    opacity: 0.85,          // 智能滚动条整体不透明度（0 = 完全透明隐藏，1 = 最清晰）
    theme: 'auto',          // auto | light | dark | black
    colorLight: '',         // 可选：白主题滑块颜色（CSS 颜色），空 = 用内置半透明灰
    colorDark: '',          // 可选：深主题滑块颜色
    colorBlack: '',         // 可选：纯黑主题滑块颜色
    colorHot: ''            // 可选：悬停 / 拖动时颜色（三主题通用），空 = 用内置提亮色
  };

  var baseCfg = null;                     // 用户 API 配置（localStorage）
  var cfg = null;                         // 生效配置 = baseCfg + 设置→外观「智能滚动条」桥接
  var syncQueued = false;
  var layer = null;
  var rail = null;
  var thumb = null;
  var fine = false;                       // 精细指针且支持 hover（鼠标 / 触控笔）
  var host = null;                        // 当前接管的滚动容器
  var zone = false;                       // 指针是否在其右侧感应区
  var mode = 'real';                      // 'real' 跟随滚动位置 | 'follow' 跟随鼠标 | 'drag' 拖动
  var pointer = { x: -1, y: -1, target: null };
  var curY = null;
  var dragging = false;
  var dragPending = null;
  var suppressClick = false;
  var rafId = 0;
  var lastTs = 0;
  var moveQueued = false;
  var fadeTimer = 0;
  var hideTimer = 0;
  var lastSetHost = null;                 // 上次由本模块程序化写入的滚动容器
  var lastSetTop = -1;                    // 上次写入后的 scrollTop（用于过滤自身 scroll 事件）
  var userScrollTs = 0;                   // 最近一次用户主动滚动（滚轮/触摸/键盘）的时间戳

  /* ---------------- utils ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* 功能控件排除：参数滑块 / 数值输入 / 按钮 / 弹层等一律不归智能滚动条管（不跟随、不劫持、不 preventDefault） */
  var CONTROL_SEL = 'input, textarea, select, option, button, output, label, a[href], summary, [contenteditable="true"], ' +
    '.param-slider, .cs-ctl, .cs-sliderctl, .cs-sliders, .cs-rngwrap, .cs-rng, .cs-outinp, .cs-swbtn, .cs-numctl, ' +
    '.rt-bar, .rt-pop, .tg-param-range, .set-range, .set-ctrl, .nv-seek, .tg-r-lw, [data-cs-range], [data-ns-range], ' +
    '[data-cw-slider], [data-num], [data-gforce], [data-slider], [data-ssb-skip], .ssb-skip, ' +
    '[role="slider"], [role="button"], [role="textbox"], [role="spinbutton"], [role="combobox"], [role="listbox"], [role="switch"]';

  function isControlTarget(t) {
    if (t && t.nodeType !== 1) t = t && t.parentElement;
    if (!t || !t.closest) return false;
    try { return !!t.closest(CONTROL_SEL); } catch (e) { return false; }
  }

  /* 事件级控件判定：优先看事件派发路径（含 Shadow DOM），命中控件直接跳过、绝不 preventDefault */
  function isControlEvent(e) {
    if (!e) return false;
    try {
      if (typeof e.composedPath === 'function') {
        var path = e.composedPath();
        for (var i = 0; i < path.length && i < 12; i++) {
          if (path[i] && path[i].nodeType === 1 && isControlTarget(path[i])) return true;
        }
      }
    } catch (err) {}
    return isControlTarget(e.target);
  }

  /* 指针命中控件时：退出右侧感应区/跟随模式，滑块回到真实滚动位置并准备淡出 */
  function leaveControlZone() {
    dragPending = null;
    if (!host || dragging) return;
    zone = false;
    if (mode === 'follow') mode = 'real';
    if (layer) layer.classList.remove('is-hot');
    if (!fadeTimer && !hideTimer) scheduleFade(Math.min(cfg ? cfg.fadeDelay : 200, 200));
  }

  function loadCfg() {
    var out = {};
    for (var k in DEFAULTS) out[k] = DEFAULTS[k];
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved === 'object') {
          for (var k2 in DEFAULTS) {
            if (Object.prototype.hasOwnProperty.call(saved, k2) && typeof saved[k2] === typeof DEFAULTS[k2]) out[k2] = saved[k2];
          }
        }
      }
    } catch (e) {}
    return out;
  }

  function saveCfg() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(baseCfg)); } catch (e) {}
  }

  /* 桥接 js/settings.js 的「设置 → 外观 → 智能滚动条」四项（存在时覆盖 API 配置）：
   *   html[data-scrollbar-smart="on|off"]   关闭（off）= 恢复常显原生滚动条
   *   html[data-scrollbar-theme]             auto | light | dark | black
   *   html --skw-sb-w / --skw-sb-thumb / --skw-sb-thumb-hover（settings.js 按主题解析写入）
   *   localStorage.skw_settings_v1 { smartScrollbar, scrollbarDelay, scrollbarWidth, scrollbarTheme }
   */
  function readSettings() {
    var root = document.documentElement;
    if (!root.hasAttribute('data-scrollbar-smart') && !root.hasAttribute('data-scrollbar-theme')) return null;
    var store = {};
    try { store = JSON.parse(localStorage.getItem('skw_settings_v1') || '{}') || {}; } catch (e) { store = {}; }
    var out = { present: true };
    out.smart = root.getAttribute('data-scrollbar-smart') !== 'off' && store.smartScrollbar !== false;
    var cs = null;
    try { cs = window.getComputedStyle(root); } catch (e2) {}
    var w = root.style && root.style.getPropertyValue('--skw-sb-w');
    if (!w && cs) w = cs.getPropertyValue('--skw-sb-w');
    w = parseFloat(w) || Number(store.scrollbarWidth) || 0;
    if (w > 0) out.width = w;
    var d = Number(store.scrollbarDelay);
    if (!(d > 0)) d = 900;
    out.delay = d;
    out.theme = root.getAttribute('data-scrollbar-theme') || store.scrollbarTheme || 'auto';
    /* 设置→外观：滚动速度（1~10，慢→快）与透明度（0~100，0 = 完全透明隐藏） */
    var rawSp = (root.style && root.style.getPropertyValue('--skw-sb-speed') || '').trim();
    var sp = rawSp === '' ? NaN : parseFloat(rawSp);
    if (isNaN(sp)) sp = store.scrollbarSpeed === undefined || store.scrollbarSpeed === null || store.scrollbarSpeed === '' ? NaN : Number(store.scrollbarSpeed);
    if (isNaN(sp)) sp = 5;
    out.speed = clamp(sp, 1, 10);
    var rawOp = (root.style && root.style.getPropertyValue('--skw-sb-opacity') || '').trim();
    var op = rawOp === '' ? NaN : parseFloat(rawOp);
    if (isNaN(op)) op = store.scrollbarOpacity === undefined || store.scrollbarOpacity === null || store.scrollbarOpacity === '' ? NaN : Number(store.scrollbarOpacity);
    if (isNaN(op)) op = 85;
    out.opacity = clamp(op, 0, 100) / 100;
    if (cs) {
      var thumb = (cs.getPropertyValue('--skw-sb-thumb') || '').trim();
      var hover = (cs.getPropertyValue('--skw-sb-thumb-hover') || '').trim();
      if (thumb) out.thumb = thumb;
      if (hover) out.thumbHover = hover;
    }
    return out;
  }

  function recompute() {
    var k;
    for (k in DEFAULTS) cfg[k] = baseCfg[k];
    var s = null;
    try { s = readSettings(); } catch (e) { s = null; }
    if (s) {
      if (!s.smart) cfg.enabled = false;
      if (s.width) { cfg.thickness = s.width; cfg.thicknessActive = s.width + 3; }
      if (s.delay) { cfg.scrollShowMs = s.delay; cfg.fadeDelay = Math.min(380, s.delay); }
      if (s.theme === 'light' || s.theme === 'dark' || s.theme === 'black' || s.theme === 'auto') cfg.theme = s.theme;
      if (s.thumb) { cfg.colorLight = s.thumb; cfg.colorDark = s.thumb; cfg.colorBlack = s.thumb; }
      if (s.thumbHover) cfg.colorHot = s.thumbHover;
      if (s.speed) {
        /* 1 → 很慢，5 → 适中（接近默认），10 → 很快 */
        cfg.followEase = clamp(0.08 + s.speed * 0.04, 0.05, 0.95);
        cfg.dragEase = clamp(cfg.followEase * 1.2, 0.05, 0.95);
        /* 内容 scrollTop 跟随独立设定，始终比滑块动画快一档，避免「滑块动了内容没动/滞后」 */
        cfg.scrollEase = clamp(cfg.followEase * 1.9, 0.2, 0.92);
      }
      if (typeof s.opacity === 'number' && !isNaN(s.opacity)) cfg.opacity = s.opacity;
    }
    clampNums();
    applyConfig();
  }

  function scheduleRecompute() {
    if (syncQueued) return;
    syncQueued = true;
    setTimeout(function () { syncQueued = false; recompute(); }, 0);
  }

  function clampNums() {
    cfg.thickness = clamp(+cfg.thickness || 7, 2, 24);
    cfg.thicknessActive = clamp(+cfg.thicknessActive || 10, cfg.thickness, 32);
    cfg.minThumb = clamp(+cfg.minThumb || 28, 12, 200);
    cfg.radius = clamp(+cfg.radius, 0, 99);
    cfg.margin = clamp(+cfg.margin, 0, 24);
    cfg.pad = clamp(+cfg.pad, 0, 24);
    cfg.zone = clamp(+cfg.zone || 56, 16, 200);
    cfg.fadeDelay = clamp(+cfg.fadeDelay, 0, 5000);
    cfg.fadeMs = clamp(+cfg.fadeMs, 0, 2000);
    cfg.scrollShowMs = clamp(+cfg.scrollShowMs || 900, 100, 5000);
    cfg.followEase = clamp(+cfg.followEase || 0.28, 0.05, 0.95);
    cfg.dragEase = clamp(+cfg.dragEase || 0.34, 0.05, 0.95);
    cfg.scrollEase = clamp(+cfg.scrollEase || 0.5, 0.05, 0.95);
    cfg.opacity = clamp(isNaN(+cfg.opacity) ? 0.85 : +cfg.opacity, 0, 1);
    if (cfg.theme !== 'light' && cfg.theme !== 'dark' && cfg.theme !== 'black') cfg.theme = 'auto';
  }

  function snapshot() {
    var out = {};
    for (var k in DEFAULTS) out[k] = cfg[k];
    return out;
  }

  function docEl() { return document.scrollingElement || document.documentElement; }

  /* ---------------- 滚动容器识别 ---------------- */
  function isScrollable(el) {
    if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement) return false;
    if (isControlTarget(el)) return false;
    var cs;
    try { cs = window.getComputedStyle(el); } catch (e) { return false; }
    var oy = cs.overflowY;
    if (oy !== 'auto' && oy !== 'scroll' && oy !== 'overlay') return false;
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    return el.scrollHeight > el.clientHeight + 2;
  }

  function docHost() {
    var se = docEl();
    if (!se || !document.body) return null;
    if (se.scrollHeight <= se.clientHeight + 2) return null;
    var oy = window.getComputedStyle(document.documentElement).overflowY;
    var by = window.getComputedStyle(document.body).overflowY;
    if (oy === 'hidden' && by === 'hidden') return null;
    return se;
  }

  function rectOf(h) {
    if (h === docEl()) return { top: 0, left: 0, right: window.innerWidth, bottom: window.innerHeight };
    return h.getBoundingClientRect();
  }

  function inZone(h, x, y) {
    var r = rectOf(h);
    return x >= r.right - cfg.zone && x <= Math.min(window.innerWidth, r.right + 6) && y >= r.top + 1 && y <= r.bottom - 1;
  }

  function findHost(target, x, y, onlyZone) {
    var el = target && target.nodeType === 1 ? target : (target && target.parentElement) || null;
    if (el && el.closest && el.closest('#ssb-layer')) return null;
    /* 命中任何功能控件（range 滑块 / 数值输入 / 文本域等）：直接跳过，不找宿主、不拦截 */
    if (isControlTarget(el)) return null;
    while (el && el !== document.body && el !== document.documentElement) {
      if (isScrollable(el)) {
        if (!onlyZone) return el;
        if (inZone(el, x, y)) return el;
      }
      el = el.parentElement;
    }
    var dh = docHost();
    if (dh) {
      if (!onlyZone) return dh;
      if (inZone(dh, x, y)) return dh;
    }
    return null;
  }

  function adoptHost(h) {
    if (!h || h === docEl() || !h.classList) return;
    if (!h.classList.contains('ssb-host')) h.classList.add('ssb-host');
  }

  function metrics(h) {
    var dh = docHost();
    var isDoc = !!(dh && h === dh);
    var r, clientH, scrollH, scrollTop;
    if (isDoc) {
      r = { top: 0, left: 0, right: window.innerWidth, bottom: window.innerHeight };
      clientH = h.clientHeight || window.innerHeight;
      scrollH = h.scrollHeight;
      scrollTop = h.scrollTop || window.pageYOffset || 0;
    } else {
      r = h.getBoundingClientRect();
      clientH = h.clientHeight;
      scrollH = h.scrollHeight;
      scrollTop = h.scrollTop;
    }
    if (!(clientH > 0) || !(scrollH > 0)) return null;
    var maxScroll = scrollH - clientH;
    if (maxScroll <= 1) return null;
    var trackTop = Math.max(r.top + cfg.pad, 0);
    var trackBottom = Math.min(r.bottom - cfg.pad, window.innerHeight);
    var trackH = trackBottom - trackTop;
    if (trackH < 24 || r.right < 8 || r.left > window.innerWidth - 8) return null;
    var thumbH = Math.min(trackH, Math.max(cfg.minThumb, trackH * clientH / scrollH));
    return {
      right: r.right, trackTop: trackTop, trackBottom: trackBottom, trackH: trackH,
      thumbH: thumbH, maxScroll: maxScroll, scrollTop: scrollTop, isDoc: isDoc
    };
  }

  /* 写容器 scrollTop（文档或普通容器都走真实滚动；记录写入值用于过滤自身触发的 scroll 事件） */
  function writeScroll(h, y, isDoc) {
    try {
      if (isDoc && !(h.scrollTop > 0) && y > 0 && window.scrollTo) {
        try { window.scrollTo(0, y); } catch (e1) {}
      }
      h.scrollTop = y;
      if (isDoc && Math.abs((h.scrollTop || 0) - y) > 2 && window.scrollTo) {
        try { window.scrollTo(0, y); } catch (e2) {}
      }
    } catch (e3) {}
    lastSetHost = h;
    lastSetTop = h.scrollTop;
  }

  /* ---------------- 渲染 ---------------- */
  function place(m, y) {
    var rightPx = Math.max(0, window.innerWidth - m.right + cfg.margin);
    thumb.style.right = rightPx + 'px';
    thumb.style.height = m.thumbH + 'px';
    thumb.style.transform = 'translate3d(0,' + y.toFixed(2) + 'px,0)';
    rail.style.right = (rightPx + cfg.thickness / 2 - 1) + 'px';
    rail.style.height = m.trackH + 'px';
    rail.style.transform = 'translate3d(0,' + m.trackTop.toFixed(2) + 'px,0)';
  }

  function frame(ts) {
    rafId = 0;
    if (!cfg || !cfg.enabled || !host) return;
    var dt = lastTs ? Math.min(64, Math.max(4, ts - lastTs)) : 16.7;
    lastTs = ts;
    var m = metrics(host);
    if (!m) { if (!fadeTimer && !hideTimer) scheduleFade(120); stopLoop(); return; }
    layer.classList.toggle('is-hot', dragging || (zone && mode === 'follow'));
    var bottom = m.trackBottom - m.thumbH;
    var realY = m.trackTop + (m.maxScroll > 0 ? (m.scrollTop / m.maxScroll) : 0) * (bottom - m.trackTop);
    var active = dragging || (zone && mode === 'follow');
    var targetY;
    if (active) {
      targetY = clamp(pointer.y - m.thumbH / 2, m.trackTop, bottom);
    } else {
      targetY = realY;
    }
    if (curY == null) curY = targetY;
    var k = dragging ? cfg.dragEase : cfg.followEase;
    var a = 1 - Math.pow(1 - clamp(k, 0.05, 0.95), dt / 16.7);
    curY += (targetY - curY) * a;
    if (Math.abs(targetY - curY) < 0.25) curY = targetY;
    place(m, curY);
    if (active) {
      /* 拖动 + 右侧感应区悬浮跟随：同步驱动真实滚动容器的 scrollTop（独立缓动，平滑跟随，不再只动装饰滑块） */
      var span = Math.max(1, bottom - m.trackTop);
      var ratio = clamp((curY - m.trackTop) / span, 0, 1);
      var want = ratio * m.maxScroll;
      var st = m.scrollTop;
      var sk = clamp(cfg.scrollEase, 0.05, 0.95);
      var sa = 1 - Math.pow(1 - sk, dt / 16.7);
      var next = st + (want - st) * sa;
      if (Math.abs(want - next) < 1) next = want;
      next = clamp(next, 0, m.maxScroll);
      if (Math.abs(next - st) > 0.01) writeScroll(host, next, m.isDoc);
    }
    rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (!rafId) { lastTs = 0; rafId = requestAnimationFrame(frame); }
  }

  function stopLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    lastTs = 0;
  }

  function markShow(on) {
    if (!host || !host.classList) return;
    if (on) { if (!host.classList.contains('skw-sb-show')) host.classList.add('skw-sb-show'); }
    else if (host.classList.contains('skw-sb-show')) host.classList.remove('skw-sb-show');
  }

  function ensureVisible() {
    if (!cfg || !cfg.enabled) return;
    if (fadeTimer) { clearTimeout(fadeTimer); fadeTimer = 0; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
    layer.classList.add('is-on');
    markShow(true);
    startLoop();
  }

  function doHide() {
    if (dragging) return;
    if (fadeTimer) { clearTimeout(fadeTimer); fadeTimer = 0; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
    layer.classList.remove('is-on', 'is-hot');
    if (!host) { stopLoop(); return; }
    hideTimer = setTimeout(function () {
      hideTimer = 0;
      if (layer.classList.contains('is-on') || dragging) return;
      markShow(false);
      stopLoop();
      host = null; zone = false; mode = 'real'; curY = null;
    }, (cfg.fadeMs || 0) + 80);
  }

  function finishHide() {
    if (fadeTimer) { clearTimeout(fadeTimer); fadeTimer = 0; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
    if (layer) layer.classList.remove('is-on', 'is-hot');
    markShow(false);
    stopLoop();
    host = null; zone = false; mode = 'real'; curY = null;
  }

  function scheduleFade(ms) {
    if (dragging || !cfg) return;
    if (fadeTimer) { clearTimeout(fadeTimer); fadeTimer = 0; }
    fadeTimer = setTimeout(function () { fadeTimer = 0; doHide(); }, Math.max(0, ms));
  }

  /* ---------------- 指针 / 滚动事件 ---------------- */
  function processMove() {
    moveQueued = false;
    if (!cfg || !cfg.enabled || dragging) return;
    if (isControlTarget(pointer.target)) { leaveControlZone(); return; }
    var h = findHost(pointer.target, pointer.x, pointer.y, !!cfg.autoHide);
    if (h) {
      if (host !== h) { host = h; curY = null; }
      adoptHost(h);
      var z = inZone(h, pointer.x, pointer.y);
      zone = z;
      mode = (z && cfg.follow) ? 'follow' : 'real';
      ensureVisible();
    } else if (host) {
      if (zone) layer.classList.remove('is-hot');
      zone = false;
      if (mode === 'follow') mode = 'real';
      if (!fadeTimer && !hideTimer) scheduleFade(cfg.fadeDelay);
    }
  }

  function onPointerMove(e) {
    if (!cfg || !cfg.enabled || !fine) return;
    if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.target = e.target;
    if (!dragging && isControlEvent(e)) { leaveControlZone(); return; }
    if (dragPending) {
      var d = Math.abs(e.clientX - dragPending.x) + Math.abs(e.clientY - dragPending.y);
      if (d <= 3) return;
      beginDrag(e);
      return;
    }
    if (dragging) return;
    if (!moveQueued) { moveQueued = true; requestAnimationFrame(processMove); }
  }

  function onPointerDown(e) {
    if (!cfg || !cfg.enabled || !fine) return;
    if (e.button !== 0) return;
    if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    suppressClick = false;
    /* 控件（range 滑块 / 数值输入 / 按钮 / 弹层）上的按下直接放行，不进入拖动候选、不 preventDefault */
    if (isControlEvent(e) || isControlTarget(pointer.target)) { leaveControlZone(); return; }
    if (dragging || !host || !zone) return;
    dragPending = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
  }

  function beginDrag(e) {
    dragPending = null;
    if (!host || !cfg || !cfg.enabled) return;
    if (isControlEvent(e) || isControlTarget((e && e.target) || pointer.target)) return;
    dragging = true;
    mode = 'drag';
    layer.classList.add('is-hot');
    thumb.classList.add('is-dragging');
    document.documentElement.classList.add('ssb-dragging');
    if (e && e.preventDefault) { try { e.preventDefault(); } catch (err) {} }
    ensureVisible();
  }

  function endDrag() {
    if (!dragging) return;
    dragging = false;
    thumb.classList.remove('is-dragging');
    document.documentElement.classList.remove('ssb-dragging');
    suppressClick = true;
    setTimeout(function () { suppressClick = false; }, 80);
    if (cfg && cfg.enabled && host && inZone(host, pointer.x, pointer.y)) {
      zone = true;
      mode = cfg.follow ? 'follow' : 'real';
      ensureVisible();
    } else {
      zone = false;
      mode = 'real';
      scheduleFade(cfg ? cfg.fadeDelay : 300);
    }
  }

  function onPointerUp() {
    if (dragPending) dragPending = null;
    if (dragging) endDrag();
  }

  function onScroll(e) {
    if (!cfg || !cfg.enabled || !fine || !layer) return;
    if (dragging) return;
    var t = e.target;
    var h = null;
    if (t === document || t === document.documentElement || t === document.body) {
      h = docHost();
    } else if (t && t.nodeType === 1 && isScrollable(t)) {
      h = t;
    }
    if (!h) return;
    var now = Date.now();
    var user = (now - userScrollTs) < 250;
    /* 过滤本模块自己写 scrollTop / 缓动触发的 scroll 事件：绝不把跟随/拖动踢回 real（否则滑块跟着鼠标但内容不滚） */
    if (!user && h === lastSetHost && Math.abs((h.scrollTop || 0) - lastSetTop) <= 2) return;
    if (!user && h === host && mode === 'follow') { ensureVisible(); return; }
    adoptHost(h);
    if (h === host && zone) {
      // 指针停在右侧感应区但用滚轮 / 键盘滚动：滑块回到真实滚动位置并保持显示
      mode = 'real';
      curY = null;
      ensureVisible();
      return;
    }
    if (host !== h) { host = h; curY = null; }
    zone = false;
    mode = 'real';
    ensureVisible();
    scheduleFade(cfg.scrollShowMs);
  }

  function onDocLeave() {
    dragPending = null;
    if (cfg && cfg.enabled && host && !dragging) scheduleFade(Math.min(cfg.fadeDelay, 160));
  }

  function onWindowBlur() {
    dragPending = null;
    if (dragging) endDrag();
    if (cfg && cfg.enabled && host && !zone && !dragging) scheduleFade(0);
  }

  function onResize() {
    if (host) curY = null;
  }

  /* ---------------- 配置应用 ---------------- */
  function setTintVar(n, color, hot) {
    var base = '--ssb-thumb-' + n;
    if (color) layer.style.setProperty(base, color);
    else layer.style.removeProperty(base);
    if (hot) layer.style.setProperty(base + '-hot', hot);
    else if (color) layer.style.setProperty(base + '-hot', color);
    else layer.style.removeProperty(base + '-hot');
  }

  function applyConfig() {
    if (!layer) return;
    var root = document.documentElement;
    if (cfg.theme === 'light' || cfg.theme === 'dark' || cfg.theme === 'black') layer.setAttribute('data-ssb-theme', cfg.theme);
    else layer.removeAttribute('data-ssb-theme');
    layer.style.setProperty('--ssb-w', cfg.thickness + 'px');
    layer.style.setProperty('--ssb-w-active', cfg.thicknessActive + 'px');
    layer.style.setProperty('--ssb-min-h', cfg.minThumb + 'px');
    layer.style.setProperty('--ssb-radius', cfg.radius + 'px');
    layer.style.setProperty('--ssb-fade', cfg.fadeMs + 'ms');
    layer.style.setProperty('--ssb-opacity', String(clamp(isNaN(+cfg.opacity) ? 0.85 : +cfg.opacity, 0, 1)));
    setTintVar('light', cfg.colorLight, cfg.colorHot);
    setTintVar('dark', cfg.colorDark, cfg.colorHot);
    setTintVar('black', cfg.colorBlack, cfg.colorHot);
    var on = !!cfg.enabled && fine;
    if (on) root.classList.add('ssb-on'); else root.classList.remove('ssb-on');
    layer.style.display = on ? '' : 'none';
    if (!on) finishHide();
  }

  function apiConfig(next) {
    if (next && typeof next === 'object') {
      for (var k in DEFAULTS) {
        if (!Object.prototype.hasOwnProperty.call(next, k)) continue;
        if (typeof next[k] !== typeof DEFAULTS[k]) continue;
        baseCfg[k] = next[k];
      }
      saveCfg();
      recompute();
    }
    return snapshot();
  }

  function apiReset() {
    baseCfg = {};
    for (var k in DEFAULTS) baseCfg[k] = DEFAULTS[k];
    saveCfg();
    recompute();
    return snapshot();
  }

  function apiRefresh() {
    curY = null;
    if (host && cfg && cfg.enabled) startLoop();
  }

  function apiShow(el) {
    if (!cfg || !cfg.enabled || !fine) return;
    if (el && el.nodeType === 1) {
      host = el;
      adoptHost(el);
      zone = false;
      mode = 'real';
      curY = null;
    }
    if (host) { ensureVisible(); scheduleFade(cfg.scrollShowMs); }
  }

  /* ---------------- 初始化 ---------------- */
  function updateFine() {
    fine = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
    applyConfig();
  }

  function init() {
    if (layer || !document.body) return;
    baseCfg = loadCfg();
    cfg = {};
    for (var dk in DEFAULTS) cfg[dk] = DEFAULTS[dk];

    layer = document.createElement('div');
    layer.id = 'ssb-layer';
    layer.setAttribute('aria-hidden', 'true');
    rail = document.createElement('div');
    rail.className = 'ssb-rail';
    thumb = document.createElement('div');
    thumb.className = 'ssb-thumb';
    layer.appendChild(rail);
    layer.appendChild(thumb);
    document.body.appendChild(layer);

    fine = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
    recompute();

    /* 设置→外观 或主题切换后重算配色 / 粗细 / 开关（只观察 html 属性，不触碰业务 DOM） */
    window.addEventListener('skw-theme-change', scheduleRecompute);
    if (window.MutationObserver) {
      try {
        var mo = new MutationObserver(scheduleRecompute);
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-scrollbar-smart', 'data-scrollbar-theme', 'style', 'data-theme'] });
      } catch (e3) {}
    }

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
    window.addEventListener('pointerup', onPointerUp, { capture: true, passive: true });
    window.addEventListener('pointercancel', onPointerUp, { capture: true, passive: true });
    document.addEventListener('pointerleave', onDocLeave, { passive: true });
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('click', function (e) {
      if (!suppressClick) return;
      /* 只吞掉拖动结束瞬间落在滚动容器区域内的误点击；落在任何功能控件上的点击永远放行 */
      if (isControlEvent(e)) return;
      suppressClick = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
    /* 标记用户主动滚动（滚轮 / 触摸 / 键盘），只有这些才允许把跟随状态切回真实位置 */
    window.addEventListener('wheel', function () { userScrollTs = Date.now(); }, { capture: true, passive: true });
    window.addEventListener('touchmove', function () { userScrollTs = Date.now(); }, { capture: true, passive: true });
    window.addEventListener('keydown', function (e) {
      var k = e && e.key;
      if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'PageUp' || k === 'PageDown' || k === 'Home' || k === 'End' || k === ' ' || e.keyCode === 32) {
        userScrollTs = Date.now();
      }
    }, true);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) finishHide();
    });

    if (window.matchMedia) {
      var mq = window.matchMedia('(hover: hover) and (pointer: fine)');
      if (mq.addEventListener) mq.addEventListener('change', updateFine);
      else if (mq.addListener) mq.addListener(updateFine);
    }
  }

  var API = {
    version: '1.0.0',
    config: apiConfig,
    reset: apiReset,
    refresh: apiRefresh,
    show: apiShow,
    hide: function () { doHide(); },
    defaults: function () { var o = {}; for (var k in DEFAULTS) o[k] = DEFAULTS[k]; return o; }
  };

  SKW.SmartScrollbar = API;
  window.SmartScrollbar = API;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
