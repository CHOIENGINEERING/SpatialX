// PWA：注册 Service Worker（应用壳离线缓存）+ 版本更新提示条。
// 只在 http/https 下注册；file:// 或浏览器不支持时静默降级，不抛任何错误、不弹提示。
// 更新策略：
//  - 新 sw.js（VERSION 变化）安装完进入 waiting，页面显示「发现新版本，点击刷新更新」提示条；
//  - 也监听 controllerchange（新 SW 已接管，如其它标签页触发切换）同样提示；
//  - 只有用户点击提示条才 postMessage SKIP_WAITING 并 reload，绝不自动刷新丢掉正在编辑的内容；
//  - 首次安装（原本没有 controller）不提示。
(function () {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;

    var BAR_ID = 'pwa-update-bar';
    var updateReloading = false;
    var dismissed = false;
    var hadController = !!navigator.serviceWorker.controller;
    var swReg = null;

    function ensureStyles() {
      if (document.getElementById('pwa-update-style')) return;
      var st = document.createElement('style');
      st.id = 'pwa-update-style';
      st.textContent =
        '#' + BAR_ID + '{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483000;' +
        'display:flex;align-items:center;gap:10px;max-width:calc(100vw - 24px);padding:8px 10px 8px 14px;' +
        'background:#111827;color:#f9fafb;border:1px solid #374151;border-radius:10px;' +
        'box-shadow:0 8px 24px rgba(0,0,0,.28);font:13px/1.4 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}' +
        '#' + BAR_ID + ' button{font:inherit;cursor:pointer;border-radius:7px;padding:4px 10px}' +
        '#' + BAR_ID + ' .pwa-upd-go{background:#2563eb;color:#fff;border:0;font-weight:600}' +
        '#' + BAR_ID + ' .pwa-upd-go:hover{background:#1d4ed8}' +
        '#' + BAR_ID + ' .pwa-upd-later{background:transparent;color:#9ca3af;border:1px solid #4b5563}' +
        '#' + BAR_ID + ' .pwa-upd-later:hover{color:#e5e7eb}';
      (document.head || document.documentElement).appendChild(st);
    }

    function hideBar() {
      var el = document.getElementById(BAR_ID);
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }

    function showBar() {
      if (dismissed || updateReloading) return;
      if (document.getElementById(BAR_ID)) return;
      if (!document.body) { window.addEventListener('DOMContentLoaded', showBar, { once: true }); return; }
      ensureStyles();
      var bar = document.createElement('div');
      bar.id = BAR_ID;
      bar.setAttribute('role', 'status');
      bar.setAttribute('aria-live', 'polite');
      var msg = document.createElement('span');
      msg.textContent = '\u53d1\u73b0\u65b0\u7248\u672c\uff0c\u70b9\u51fb\u5237\u65b0\u66f4\u65b0';
      var go = document.createElement('button');
      go.type = 'button';
      go.className = 'pwa-upd-go';
      go.textContent = '\u7acb\u5373\u66f4\u65b0';
      var later = document.createElement('button');
      later.type = 'button';
      later.className = 'pwa-upd-later';
      later.textContent = '\u7a0d\u540e';
      later.title = '\u5148\u4e0d\u66f4\u65b0\uff0c\u4fdd\u7559\u5f53\u524d\u7f16\u8f91\u5185\u5bb9';
      go.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); applyUpdate(); });
      later.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        dismissed = true;
        hideBar();
      });
      bar.addEventListener('click', function (ev) {
        if (ev.target === later) return;
        applyUpdate();
      });
      bar.appendChild(msg);
      bar.appendChild(go);
      bar.appendChild(later);
      document.body.appendChild(bar);
    }

    function applyUpdate() {
      if (updateReloading) return;
      updateReloading = true;
      hideBar();
      var waited = false;
      try {
        waited = !!(swReg && swReg.waiting);
        if (waited) swReg.waiting.postMessage({ type: 'SKIP_WAITING' });
      } catch (e) { waited = false; }
      if (waited) {
        // 正常路径由 controllerchange 触发 reload；兜底防止 SW 无响应卡住
        setTimeout(function () { location.reload(); }, 2000);
      } else {
        location.reload();
      }
    }

    function onUpdateFound(reg) {
      var nw = reg.installing;
      if (!nw) return;
      nw.addEventListener('statechange', function () {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) showBar();
      });
    }

    function watch(reg) {
      swReg = reg;
      if (reg.waiting && navigator.serviceWorker.controller) showBar();
      if (reg.installing) onUpdateFound(reg);
      reg.addEventListener('updatefound', function () { onUpdateFound(reg); });
      // 主动检查更新：页面加载后、回到前台、重新联网；不打断用户
      var check = function () {
        try { if (navigator.onLine !== false) reg.update().catch(function () {}); } catch (e) {}
      };
      setTimeout(check, 300);
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') check();
      });
      window.addEventListener('online', check);
      window.addEventListener('focus', check);
      setInterval(check, 30 * 60 * 1000);
    }

    // 新 SW 接管（用户点击 SKIP_WAITING 或其它标签页/关闭窗口后自动切换）
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController) { hadController = true; return; } // 首次安装不提示
      if (updateReloading) { location.reload(); return; }
      showBar();
    });

    var register = function () {
      try {
        var p = navigator.serviceWorker.register('sw.js', { scope: './' });
        if (p && typeof p.then === 'function') p.then(watch).catch(function () { /* 静默降级 */ });
      } catch (e) { /* 静默降级 */ }
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);
  } catch (e) { /* 静默降级 */ }
})();
