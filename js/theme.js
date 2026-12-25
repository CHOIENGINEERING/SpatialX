/* SKW.Theme — light / dark / black theme controller (no dependencies).
 * Exposes window.SKW.Theme:
 *   current()  -> 'light' | 'dark' | 'black'
 *   set(name)  -> validate + persist + apply + emit 'skw-theme-change'
 *   colors()   -> fresh canvas palette object for the active theme (never cached)
 *   init()     -> restore stored theme, write html[data-theme], bind settings UI
 *   bindUI()   -> wire #btn-settings / #settings-menu / [data-theme-set]
 *   apply()    -> re-apply current theme (alias for set(current()))
 * Default is always 'light' (prefers-color-scheme is intentionally ignored).
 */
(function () {
  'use strict';

  var SKW = window.SKW = window.SKW || {};
  if (SKW.Theme) return;

  var KEY = 'skw_theme';
  var KEY_MODE = 'skw_theme_mode';
  var THEMES = ['light', 'dark', 'black'];
  var MODES = ['system', 'light', 'dark', 'black'];
  var mode = 'light';

  var PALETTES = {
    light: {
      bg: '#ffffff', panel: '#F6F7F9', grid: '#DFE4EA', axis: '#CBD5E1',
      text: '#111827', text2: '#374151', muted: '#6B7280', faint: '#9CA3AF',
      accent: '#2563EB', accentSoft: '#EFF4FF',
      good: '#15803D', warn: '#B45309', bad: '#DC2626', neutral: '#94A3B8'
    },
    dark: {
      bg: '#15171c', panel: '#1c1f26', grid: '#2a2e37', axis: '#4b5563',
      text: '#e6e9ef', text2: '#c3c9d4', muted: '#9aa3b2', faint: '#828c9e',
      accent: '#60a5fa', accentSoft: '#1b2a40',
      good: '#34d399', warn: '#fbbf24', bad: '#f87171', neutral: '#94a3b8'
    },
    black: {
      bg: '#000000', panel: '#0a0a0c', grid: '#1c1c20', axis: '#3f3f46',
      text: '#f5f5f5', text2: '#d4d4d8', muted: '#a1a1aa', faint: '#7a7a85',
      accent: '#7dd3fc', accentSoft: '#0c2a3a',
      good: '#4ade80', warn: '#facc15', bad: '#fb7185', neutral: '#a1a1aa'
    }
  };

  var uiBound = false;

  function valid(name) {
    return THEMES.indexOf(name) >= 0 ? name : null;
  }

  function validMode(name) {
    return MODES.indexOf(name) >= 0 ? name : null;
  }

  function systemTheme() {
    try {
      return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    } catch (e) {
      return 'light';
    }
  }

  function resolveMode(m) {
    return m === 'system' ? systemTheme() : (valid(m) || 'light');
  }

  function current() {
    if (typeof document === 'undefined') return 'light';
    var attr = document.documentElement.getAttribute('data-theme');
    return valid(attr) || 'light';
  }

  function readStored() {
    try {
      var m = validMode(window.localStorage.getItem(KEY_MODE));
      if (m) { mode = m; return resolveMode(m); }
      var v = valid(window.localStorage.getItem(KEY));
      mode = v || 'light';
      return mode;
    } catch (e) {
      mode = 'light';
      return 'light';
    }
  }

  function writeStored(name) {
    try { window.localStorage.setItem(KEY, name); } catch (e) { /* storage blocked */ }
  }

  function syncUI(name) {
    if (typeof document === 'undefined') return;
    var theme = valid(name) || current();
    var items = document.querySelectorAll('[data-theme-set]');
    for (var i = 0; i < items.length; i++) {
      if (items[i].getAttribute('data-theme-set') === theme) items[i].classList.add('active');
      else items[i].classList.remove('active');
    }
    var mods = document.querySelectorAll('[data-theme-mode]');
    for (var j = 0; j < mods.length; j++) {
      if (mods[j].getAttribute('data-theme-mode') === mode) mods[j].classList.add('active');
      else mods[j].classList.remove('active');
    }
  }

  function emit(theme) {
    try {
      window.dispatchEvent(new CustomEvent('skw-theme-change', { detail: { theme: theme, mode: mode } }));
    } catch (e) { /* very old engine without CustomEvent constructor */ }
  }

  function applyResolved(next, fromMode) {
    var prev = document.documentElement.getAttribute('data-theme') || 'light';
    document.documentElement.setAttribute('data-theme', next);
    writeStored(next);
    try { window.localStorage.setItem(KEY_MODE, fromMode || next); } catch (e) { /* ignore */ }
    mode = fromMode || next;
    syncUI(next);
    if (prev !== next) emit(next);
  }

  function closeMenu() {
    var menu = document.getElementById('settings-menu');
    var btn = document.getElementById('btn-settings');
    if (menu) menu.setAttribute('hidden', '');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function set(name) {
    var next = valid(name);
    if (!next) return current();
    applyResolved(next, next);
    return next;
  }

  function setMode(m) {
    var want = validMode(m);
    if (!want) return mode;
    var resolved = resolveMode(want);
    applyResolved(resolved, want);
    return resolved;
  }

  function apply() {
    return set(current());
  }

  function colors() {
    var p = PALETTES[current()] || PALETTES.light;
    return {
      bg: p.bg, panel: p.panel, grid: p.grid, axis: p.axis,
      text: p.text, text2: p.text2, muted: p.muted, faint: p.faint,
      accent: p.accent, accentSoft: p.accentSoft,
      good: p.good, warn: p.warn, bad: p.bad, neutral: p.neutral
    };
  }

  /* ---- settings menu wiring ---- */

  function onDocPointerDown(e) {
    var menu = document.getElementById('settings-menu');
    var btn = document.getElementById('btn-settings');
    if (!menu || menu.hidden) return;
    var t = e.target;
    if (t && menu.contains(t)) return;
    if (t && btn && (btn === t || btn.contains(t))) return;
    closeMenu();
  }

  function onDocKeydown(e) {
    var menu = document.getElementById('settings-menu');
    if (!menu || menu.hidden) return;
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    /* Only when the menu is open; capture phase keeps the app's Esc handler out. */
    e.preventDefault();
    e.stopPropagation();
    closeMenu();
    var btn = document.getElementById('btn-settings');
    if (btn && btn.focus) btn.focus();
  }

  function onMenuClick(e) {
    var t = e.target;
    var item = t && t.closest ? t.closest('[data-theme-set]') : null;
    if (!item) return;
    var name = item.getAttribute('data-theme-set');
    closeMenu();
    set(name);
  }

  function bindUI() {
    if (typeof document === 'undefined') return false;
    syncUI();
    if (uiBound) return true;
    uiBound = true;
    var btn = document.getElementById('btn-settings');
    var menu = document.getElementById('settings-menu');
    if (menu) {
      if (btn) {
        btn.setAttribute('aria-haspopup', 'true');
        btn.setAttribute('aria-expanded', 'false');
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          if (menu.hidden) {
            menu.removeAttribute('hidden');
            btn.setAttribute('aria-expanded', 'true');
            syncUI();
          } else {
            closeMenu();
          }
        });
      }
      menu.addEventListener('click', onMenuClick);
      document.addEventListener('pointerdown', onDocPointerDown, true);
      document.addEventListener('keydown', onDocKeydown, true);
    } else {
      /* Settings modal (js/settings.js) owns the gear button; just wire quick swatches. */
      document.addEventListener('click', function (e) {
        var item = e.target && e.target.closest ? e.target.closest('[data-theme-set]') : null;
        if (!item) return;
        set(item.getAttribute('data-theme-set'));
      });
    }
    try {
      if (window.matchMedia) {
        var mq = window.matchMedia('(prefers-color-scheme: dark)');
        var onSys = function () { if (mode === 'system') applyResolved(systemTheme(), 'system'); };
        if (mq.addEventListener) mq.addEventListener('change', onSys);
        else if (mq.addListener) mq.addListener(onSys);
      }
    } catch (e) { /* ignore */ }
    return true;
  }

  function init() {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', readStored());
    bindUI();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { bindUI(); });
    }
  }

  SKW.Theme = {
    current: current,
    set: set,
    setMode: setMode,
    mode: function () { return mode; },
    colors: colors,
    init: init,
    bindUI: bindUI,
    apply: apply
  };

  init();
})();
