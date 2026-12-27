/* SKW.Tip — 全局统一悬停提示（延迟 / 总开关 / 样式 / 原生 title 转换）。
 * 所有 [data-tip] 元素由文档级指针委托统一渲染为单个 fixed 浮层 .skw-tip，
 * 延迟与开关读 html[data-tip-enabled] / html[data-tip-delay]（settings.js 写入并持久化），
 * 缺失时回退读取 localStorage skw_settings_v1 的同名字段。
 * 原生 title 属性自动转 data-tip 并移除，避免浏览器白色原生提示框乱弹。
 * Exposes window.SKW.Tip: enabled() / delay() / hide() / refresh() / convertAll(root)
 */
(function () {
  'use strict';

  var SKW = window.SKW = window.SKW || {};
  if (SKW.Tip) return;

  var KEY = 'skw_settings_v1';
  var DEFAULT_DELAY = 1000;
  var MAX_DELAY = 2000;
  /* 由各自富内容浮层（回收站统计卡）接管，不走通用文字提示 */
  var SKIP_SEL = '#fab-hist, #hist-open';

  var cfg = { enabled: true, delay: DEFAULT_DELAY };

  function clampDelay(v) {
    var n = Number(v);
    if (!isFinite(n)) n = DEFAULT_DELAY;
    return Math.max(0, Math.min(MAX_DELAY, Math.round(n)));
  }

  function readCfg() {
    var root = document.documentElement;
    var en = root ? root.getAttribute('data-tip-enabled') : null;
    var dl = root ? root.getAttribute('data-tip-delay') : null;
    if (en === 'on' || en === 'off') cfg.enabled = en === 'on';
    if (dl !== null && dl !== '') cfg.delay = clampDelay(dl);
    if (en === null || dl === null) {
      try {
        var o = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (o && typeof o === 'object') {
          if (en === null && o.tooltipEnabled !== undefined) cfg.enabled = o.tooltipEnabled !== false;
          if (dl === null && o.tooltipDelay !== undefined) cfg.delay = clampDelay(o.tooltipDelay);
        }
      } catch (e) { /* ignore */ }
    }
    return cfg;
  }

  function enabled() { readCfg(); return cfg.enabled !== false; }
  function delay() { readCfg(); return cfg.delay; }

  /* ---------------- 原生 title -> data-tip ---------------- */
  function convertEl(el) {
    if (!el || el.nodeType !== 1) return;
    if (!el.hasAttribute || !el.hasAttribute('title')) return;
    var t = el.getAttribute('title');
    if (t && t.trim()) {
      if (!el.hasAttribute('data-tip')) el.setAttribute('data-tip', t);
      el.removeAttribute('title');
    } else {
      el.removeAttribute('title');
    }
  }

  function convertAll(root) {
    if (!root) return;
    if (root.nodeType === 1) convertEl(root);
    if (root.querySelectorAll) {
      var list = root.querySelectorAll('[title]');
      for (var i = 0; i < list.length; i++) convertEl(list[i]);
    }
  }

  /* ---------------- 浮层 ---------------- */
  var tipEl = null;
  var timer = 0;
  var curTarget = null;

  function ensureTip() {
    if (tipEl) return tipEl;
    tipEl = document.createElement('div');
    tipEl.className = 'skw-tip';
    tipEl.id = 'skw-tip';
    tipEl.setAttribute('role', 'tooltip');
    tipEl.hidden = true;
    document.body.appendChild(tipEl);
    return tipEl;
  }

  function clearTimer() {
    if (timer) { clearTimeout(timer); timer = 0; }
  }

  function hide() {
    clearTimer();
    curTarget = null;
    if (tipEl) { tipEl.hidden = true; tipEl.textContent = ''; }
  }

  function place(tip, target) {
    var r = target.getBoundingClientRect();
    var tr = tip.getBoundingClientRect();
    var vw = window.innerWidth, vh = window.innerHeight;
    var left = r.left + r.width / 2 - tr.width / 2;
    left = Math.max(8, Math.min(vw - tr.width - 8, left));
    var top = r.bottom + 8;
    if (top + tr.height > vh - 8) top = Math.max(8, r.top - tr.height - 8);
    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(top) + 'px';
  }

  function showFor(target) {
    if (!target || !target.isConnected) return;
    if (!enabled()) { hide(); return; }
    if (target.closest && target.closest(SKIP_SEL)) return;
    var txt = target.getAttribute('data-tip');
    if (!txt || !String(txt).trim()) return;
    var tip = ensureTip();
    tip.textContent = txt;
    tip.hidden = false;
    place(tip, target);
  }

  function schedule(target) {
    hide();
    curTarget = target;
    if (!enabled()) return;
    var d = delay();
    if (d <= 0) { showFor(target); return; }
    timer = setTimeout(function () {
      timer = 0;
      if (curTarget === target) showFor(target);
    }, d);
  }

  function targetOf(e) {
    var t = e.target;
    if (!t || !t.closest) return null;
    return t.closest('[data-tip]');
  }

  function bindEvents() {
    document.addEventListener('pointerover', function (e) {
      var t = targetOf(e);
      if (!t || t === curTarget) return;
      if (t.closest && t.closest(SKIP_SEL)) { hide(); return; }
      schedule(t);
    }, true);

    document.addEventListener('pointerout', function (e) {
      if (!curTarget) return;
      var t = targetOf(e);
      if (!t || t !== curTarget) return;
      var to = e.relatedTarget;
      if (to && t.contains && t.contains(to)) return;
      hide();
    }, true);

    document.addEventListener('pointerdown', hide, true);
    document.addEventListener('wheel', hide, { passive: true, capture: true });
    document.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' || e.key === 'Esc') hide(); }, true);
    window.addEventListener('skw-tooltip-config', function () { if (!enabled()) hide(); });
  }

  function observeTitles() {
    if (!window.MutationObserver) return;
    var mo = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'attributes') {
          if (m.target && m.target.nodeType === 1) convertEl(m.target);
        } else if (m.type === 'childList') {
          for (var j = 0; j < m.addedNodes.length; j++) {
            var n = m.addedNodes[j];
            if (n && n.nodeType === 1) convertAll(n);
          }
        }
      }
    });
    var start = function () {
      if (!document.body) return;
      convertAll(document.body);
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'] });
    };
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
  }

  function init() {
    readCfg();
    bindEvents();
    observeTitles();
  }

  SKW.Tip = {
    enabled: enabled,
    delay: delay,
    hide: hide,
    refresh: readCfg,
    convertAll: convertAll
  };

  /* 本脚本在 body 底部、i18n.js 之前加载：此时 DOM 已解析，立即把原生 title 转成 data-tip，
   * 让 i18n 随后按 data-tip 正常双语翻译（保留中文原文，切回中文不丢）。 */
  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init, { once: true });
})();
