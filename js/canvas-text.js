/* SpatialX · canvas-text.js — SKW.CanvasText
 * 画布文本：在 Flow 画布上直接放置自由文本 / 标题 / 便签 / 简单表格。
 * 数据存于当前工作区 ws.texts（独立于节点与右侧文档：不建节点、不写 doc_blocks、不打开文档面板）。
 * 交互：双击内联编辑；拖动移动；面板内「内容 + Aa 工具栏（字号 / 加粗 / 颜色 / 对齐）」联动；删除。
 * 渲染层 #canvas-text-layer 放在 #world 内，随画布平移 / 缩放。
 */
(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};
  const T = s => (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;
  const FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 40, 48];
  const STICKY_BG = '#ffe58a';
  const STICKY_FG = '#3b2f0b';

  let layer = null;
  let panel = null;
  let selectedId = null;
  let editingId = null;
  let drag = null;

  function uid() { return 'ct_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function activeWs() {
    const W = SKW.Workspaces;
    if (W && W.active) return W.active();
    const st = SKW.Store && SKW.Store.state;
    if (!st || !Array.isArray(st.workspaces)) return null;
    return st.workspaces.find(w => w.id === st.activeWorkspaceId) || st.workspaces[0] || null;
  }

  function list() {
    const w = activeWs();
    if (!w) return [];
    if (!Array.isArray(w.texts)) w.texts = [];
    return w.texts;
  }

  function find(id) { return list().find(t => t.id === id) || null; }

  function save() { if (SKW.Store && SKW.Store.scheduleSave) SKW.Store.scheduleSave(); }

  function makeItem(kind, x, y) {
    const it = { id: uid(), kind: kind, x: Math.round(x), y: Math.round(y), fontSize: 16, color: '', align: 'left', bold: false };
    if (kind === 'text') { it.text = '文本'; it.w = 220; }
    else if (kind === 'heading') { it.text = '标题'; it.w = 280; it.fontSize = 30; it.bold = true; }
    else if (kind === 'sticky') { it.text = '便签'; it.w = 200; it.bg = STICKY_BG; }
    else if (kind === 'table') { it.w = 320; it.rowH = 30; it.cols = 3; it.rows = 2; it.fontSize = 14; it.cells = [['列 1', '列 2', '列 3'], ['', '', '']]; }
    return it;
  }

  function spawn(kind) {
    if (!activeWs()) {
      if (SKW.app && SKW.app.toast) SKW.app.toast('请先打开一个 Flow 画布');
      return;
    }
    const cv = SKW.Canvas;
    let cx = 240, cy = 200;
    if (cv && cv.centerWorld) { const c = cv.centerWorld(); cx = c.x; cy = c.y; }
    const n = list().length % 6;
    const it = makeItem(kind, cx - 110 + n * 26, cy - 30 + n * 22);
    list().push(it);
    selectedId = it.id;
    editingId = null;
    render(true);
    syncPanel();
    save();
    if (kind !== 'table') startEdit(it.id);
  }

  function ensureLayer() {
    if (layer && document.body.contains(layer)) return layer;
    const world = document.getElementById('world');
    if (!world) return null;
    layer = document.getElementById('canvas-text-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'canvas-text-layer';
      world.appendChild(layer);
    }
    bindLayer();
    return layer;
  }

  function applyStyle(el, it) {
    el.style.fontSize = (it.fontSize || 16) + 'px';
    el.style.textAlign = it.align || 'left';
    el.style.fontWeight = it.bold ? '700' : '';
    if (it.color) el.style.color = it.color;
    else el.style.color = it.kind === 'sticky' ? STICKY_FG : '';
    if (it.kind === 'sticky') el.style.background = it.bg || STICKY_BG;
  }

  function buildTable(it) {
    const wrap = document.createElement('div');
    wrap.className = 'ct-tbl-wrap';
    const grip = document.createElement('div');
    grip.className = 'ct-grip';
    grip.title = T('拖动移动');
    grip.textContent = '⋮⋮';
    wrap.appendChild(grip);
    const rows = Math.max(1, it.rows || 2);
    const cols = Math.max(1, it.cols || 3);
    it.rows = rows; it.cols = cols;
    if (!Array.isArray(it.cells)) it.cells = [];
    const tbl = document.createElement('table');
    tbl.className = 'ct-table';
    for (let r = 0; r < rows; r++) {
      if (!Array.isArray(it.cells[r])) it.cells[r] = [];
      const tr = document.createElement('tr');
      for (let c = 0; c < cols; c++) {
        const td = document.createElement('td');
        td.dataset.r = r; td.dataset.c = c;
        td.contentEditable = 'true';
        td.textContent = it.cells[r][c] || '';
        tr.appendChild(td);
      }
      tbl.appendChild(tr);
    }
    wrap.appendChild(tbl);
    return wrap;
  }

  function buildItem(it) {
    const el = document.createElement('div');
    el.className = 'ct-item ct-' + it.kind + (selectedId === it.id ? ' selected' : '');
    el.dataset.ctId = it.id;
    el.setAttribute('data-no-i18n', '1');
    el.style.left = it.x + 'px';
    el.style.top = it.y + 'px';
    if (it.w) el.style.width = it.w + 'px';
    applyStyle(el, it);
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'ct-del';
    del.title = T('删除');
    del.setAttribute('data-no-i18n', '1');
    del.textContent = '×';
    el.appendChild(del);
    if (it.kind === 'table') {
      el.appendChild(buildTable(it));
    } else {
      const body = document.createElement('div');
      body.className = 'ct-body';
      body.textContent = it.text || '';
      if (editingId === it.id) { body.contentEditable = 'true'; body.classList.add('editing'); }
      el.appendChild(body);
    }
    return el;
  }

  function render(force) {
    const l = ensureLayer();
    if (!l) return;
    if (editingId && !force) return;
    if (force) editingId = null;
    const w = activeWs();
    if (!w) { l.innerHTML = ''; return; }
    if (!Array.isArray(w.texts)) w.texts = [];
    const keepFocus = document.activeElement && document.activeElement.closest && document.activeElement.closest('.ct-item');
    l.innerHTML = '';
    w.texts.forEach(it => l.appendChild(buildItem(it)));
    if (keepFocus && selectedId) {
      const body = l.querySelector('.ct-item[data-ct-id="' + selectedId + '"] .ct-body');
      if (body && editingId) body.focus();
    }
  }

  function select(id) {
    if (editingId && editingId !== id) endEdit(true);
    selectedId = id;
    if (layer) {
      layer.querySelectorAll('.ct-item').forEach(el => el.classList.toggle('selected', el.dataset.ctId === id));
    }
    syncPanel();
  }

  function startEdit(id) {
    const it = find(id);
    if (!it || it.kind === 'table') return;
    const l = ensureLayer();
    if (!l) return;
    const el = l.querySelector('.ct-item[data-ct-id="' + id + '"]');
    if (!el) return;
    const body = el.querySelector('.ct-body');
    if (!body) return;
    editingId = id;
    body.contentEditable = 'true';
    body.classList.add('editing');
    body.focus();
    try {
      const r = document.createRange();
      r.selectNodeContents(body);
      r.collapse(false);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
    } catch (e) { /* ignore */ }
  }

  function endEdit(commit) {
    if (!editingId) return;
    const id = editingId;
    editingId = null;
    const it = find(id);
    const l = layer || document.getElementById('canvas-text-layer');
    const el = l && l.querySelector('.ct-item[data-ct-id="' + id + '"]');
    const body = el && el.querySelector('.ct-body');
    if (it && body) {
      if (commit) { it.text = body.textContent || ''; save(); }
      else body.textContent = it.text || '';
      body.contentEditable = 'false';
      body.classList.remove('editing');
    }
    syncPanel();
  }

  function removeItem(id) {
    const arr = list();
    const i = arr.findIndex(t => t.id === id);
    if (i < 0) return;
    if (editingId === id) editingId = null;
    arr.splice(i, 1);
    if (selectedId === id) selectedId = null;
    render(true);
    syncPanel();
    save();
  }

  // ---------- canvas layer events ----------
  function bindLayer() {
    if (!layer || layer._ctBound) return;
    layer._ctBound = true;

    layer.addEventListener('pointerdown', e => {
      const el = e.target.closest && e.target.closest('.ct-item');
      if (!el) return;
      e.stopPropagation();
      const id = el.dataset.ctId;
      const it = find(id);
      if (!it) return;
      if (e.target.closest('.ct-del')) return;
      if (e.button !== 0) return;
      select(id);
      if (editingId === id) return;
      if (it.kind === 'table') {
        if (!e.target.closest('.ct-grip')) return;
      } else if (e.target.closest('[contenteditable="true"]')) {
        return;
      }
      const cv = SKW.Canvas;
      const k = (cv && cv.view && cv.view.k) || 1;
      drag = { it: it, el: el, k: k, sx: e.clientX, sy: e.clientY, ox: it.x, oy: it.y, moved: false };
      window.addEventListener('pointermove', onDragMove);
      window.addEventListener('pointerup', onDragUp);
    });

    layer.addEventListener('click', e => {
      const del = e.target.closest && e.target.closest('.ct-del');
      if (!del) return;
      e.stopPropagation();
      const el = del.closest('.ct-item');
      if (el) removeItem(el.dataset.ctId);
    });

    layer.addEventListener('dblclick', e => {
      const el = e.target.closest && e.target.closest('.ct-item');
      if (!el) return;
      e.stopPropagation();
      const it = find(el.dataset.ctId);
      if (!it || it.kind === 'table') return;
      if (editingId === it.id) return;
      startEdit(it.id);
    });

    layer.addEventListener('input', e => {
      const el = e.target.closest && e.target.closest('.ct-item');
      if (!el) return;
      const it = find(el.dataset.ctId);
      if (!it) return;
      if (e.target.classList && e.target.classList.contains('ct-body')) {
        it.text = e.target.textContent || '';
        const inp = panel && panel.querySelector('#ct-input');
        if (inp && document.activeElement !== inp) inp.value = it.text;
        save();
      } else if (e.target.tagName === 'TD') {
        const r = +e.target.dataset.r, c = +e.target.dataset.c;
        if (Array.isArray(it.cells) && it.cells[r]) it.cells[r][c] = e.target.textContent || '';
        save();
      }
    });

    layer.addEventListener('focusout', e => {
      if (!editingId) return;
      const t = e.target;
      if (!t || !t.classList || !t.classList.contains('ct-body')) return;
      const id = editingId;
      setTimeout(() => {
        if (editingId !== id) return;
        const ae = document.activeElement;
        if (ae && ae.classList && ae.classList.contains('ct-body') && ae.closest('.ct-item[data-ct-id="' + id + '"]')) return;
        endEdit(true);
      }, 0);
    });

    layer.addEventListener('keydown', e => {
      if (!editingId) return;
      if (e.key === 'Escape') { e.stopPropagation(); endEdit(true); }
    });
  }

  function onDragMove(e) {
    if (!drag) return;
    const dx = (e.clientX - drag.sx) / drag.k;
    const dy = (e.clientY - drag.sy) / drag.k;
    if (!drag.moved && Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 3) drag.moved = true;
    if (!drag.moved) return;
    drag.it.x = Math.round(drag.ox + dx);
    drag.it.y = Math.round(drag.oy + dy);
    drag.el.style.left = drag.it.x + 'px';
    drag.el.style.top = drag.it.y + 'px';
  }

  function onDragUp() {
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragUp);
    if (drag && drag.moved) save();
    drag = null;
  }

  // ---------- floating panel ----------
  function ensurePanel() {
    if (panel && document.body.contains(panel)) return panel;
    panel = document.getElementById('ct-panel');
    if (panel) { bindPanel(); return panel; }
    panel = document.createElement('div');
    panel.id = 'ct-panel';
    panel.className = 'ct-panel';
    panel.hidden = true;
    panel.innerHTML =
      '<div class="ct-head">' +
        '<span class="ct-title">画布文本</span>' +
        '<button id="ct-close" class="ct-close" type="button" title="收起" aria-label="收起">×</button>' +
      '</div>' +
      '<div class="ct-bodywrap">' +
        '<div class="ct-insert">' +
          '<button type="button" class="ct-add" data-ct-add="text" title="自由文本"><span class="ct-add-ico">T</span><span>自由文本</span></button>' +
          '<button type="button" class="ct-add" data-ct-add="heading" title="标题"><span class="ct-add-ico">H</span><span>标题</span></button>' +
          '<button type="button" class="ct-add" data-ct-add="sticky" title="便签"><span class="ct-add-ico">▤</span><span>便签</span></button>' +
          '<button type="button" class="ct-add" data-ct-add="table" title="简单表格"><span class="ct-add-ico">▦</span><span>表格</span></button>' +
        '</div>' +
        '<div class="ct-sel" hidden>' +
          '<div class="ct-row ct-content-row">' +
            '<textarea id="ct-input" rows="2" placeholder="输入文本内容…"></textarea>' +
          '</div>' +
          '<div class="ct-row ct-aa">' +
            '<select id="ct-size" title="字号" aria-label="字号"></select>' +
            '<button id="ct-bold" class="ct-tbtn" type="button" title="加粗" aria-label="加粗"><b>B</b></button>' +
            '<button id="ct-color" class="ct-tbtn ct-sw" type="button" title="颜色" aria-label="颜色"></button>' +
            '<span class="ct-sep"></span>' +
            '<button class="ct-tbtn ct-align" type="button" data-ct-align="left" title="左对齐" aria-label="左对齐"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.5 4h11"/><path d="M2.5 8h7"/><path d="M2.5 12h9"/></svg></button>' +
            '<button class="ct-tbtn ct-align" type="button" data-ct-align="center" title="居中" aria-label="居中"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.5 4h11"/><path d="M4.5 8h7"/><path d="M3.5 12h9"/></svg></button>' +
            '<button class="ct-tbtn ct-align" type="button" data-ct-align="right" title="右对齐" aria-label="右对齐"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.5 4h11"/><path d="M6.5 8h7"/><path d="M4.5 12h9"/></svg></button>' +
          '</div>' +
          '<div class="ct-row ct-tblrow" hidden>' +
            '<button type="button" class="ct-tbtn ct-txt" id="ct-addrow" title="添加一行">＋ 行</button>' +
            '<button type="button" class="ct-tbtn ct-txt" id="ct-delrow" title="删除最后一行">－ 行</button>' +
            '<button type="button" class="ct-tbtn ct-txt" id="ct-addcol" title="添加一列">＋ 列</button>' +
            '<button type="button" class="ct-tbtn ct-txt" id="ct-delcol" title="删除最后一列">－ 列</button>' +
          '</div>' +
          '<div class="ct-row ct-foot">' +
            '<button type="button" id="ct-delete" class="ct-tbtn ct-txt ct-danger" title="删除选中的画布文本">删除</button>' +
          '</div>' +
        '</div>' +
        '<div class="ct-hint">双击画布文本内联编辑；拖动移动，× 删除</div>' +
      '</div>';
    document.body.appendChild(panel);
    bindPanel();
    return panel;
  }

  function bindPanel() {
    if (!panel || panel._ctBound) return;
    panel._ctBound = true;
    panel.addEventListener('click', e => {
      const add = e.target.closest && e.target.closest('[data-ct-add]');
      if (add) { spawn(add.dataset.ctAdd); return; }
      if (e.target.closest('#ct-close')) { toggle(false); return; }
      if (e.target.closest('#ct-delete')) { if (selectedId) removeItem(selectedId); return; }
      const al = e.target.closest && e.target.closest('[data-ct-align]');
      if (al) {
        const it = find(selectedId);
        if (!it) return;
        it.align = al.dataset.ctAlign;
        applyToSelected(it);
        save();
        syncPanel();
        return;
      }
      if (e.target.closest('#ct-bold')) {
        const it = find(selectedId);
        if (!it) return;
        it.bold = !it.bold;
        applyToSelected(it);
        save();
        syncPanel();
        return;
      }
      if (e.target.closest('#ct-color')) {
        const it = find(selectedId);
        if (!it) return;
        const def = it.color || (it.kind === 'sticky' ? STICKY_FG : '#111827');
        if (SKW.ColorWheel && SKW.ColorWheel.open) {
          SKW.ColorWheel.open(e.target.closest('#ct-color'), {
            value: def,
            onChange: hex => {
              if (!it.color && hex === def) return;
              it.color = hex;
              applyToSelected(it);
              save();
              syncPanel();
            }
          });
        }
        return;
      }
      if (e.target.closest('#ct-addrow')) { tableOp('addrow'); return; }
      if (e.target.closest('#ct-delrow')) { tableOp('delrow'); return; }
      if (e.target.closest('#ct-addcol')) { tableOp('addcol'); return; }
      if (e.target.closest('#ct-delcol')) { tableOp('delcol'); return; }
    });
    panel.addEventListener('input', e => {
      if (e.target.id !== 'ct-input') return;
      const it = find(selectedId);
      if (!it) return;
      it.text = e.target.value;
      const l = layer || document.getElementById('canvas-text-layer');
      const el = l && l.querySelector('.ct-item[data-ct-id="' + it.id + '"] .ct-body');
      if (el) el.textContent = it.text;
      save();
    });
    panel.addEventListener('change', e => {
      if (e.target.id !== 'ct-size') return;
      const it = find(selectedId);
      if (!it) return;
      it.fontSize = +e.target.value || 16;
      applyToSelected(it);
      save();
    });
    // drag panel by head
    const head = panel.querySelector('.ct-head');
    if (head) {
      head.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;
        if (e.button !== 0) return;
        const r = panel.getBoundingClientRect();
        const ox = e.clientX - r.left, oy = e.clientY - r.top;
        panel.style.left = r.left + 'px';
        panel.style.top = r.top + 'px';
        panel.style.right = 'auto';
        const mv = ev => { panel.style.left = Math.max(0, ev.clientX - ox) + 'px'; panel.style.top = Math.max(0, ev.clientY - oy) + 'px'; };
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', mv);
        window.addEventListener('pointerup', up);
      });
    }
  }

  function applyToSelected(it) {
    const l = layer || document.getElementById('canvas-text-layer');
    const el = l && l.querySelector('.ct-item[data-ct-id="' + it.id + '"]');
    if (el) applyStyle(el, it);
  }

  function tableOp(op) {
    const it = find(selectedId);
    if (!it || it.kind !== 'table') return;
    if (op === 'addrow') {
      it.rows++;
      if (!Array.isArray(it.cells)) it.cells = [];
      while (it.cells.length < it.rows) it.cells.push([]);
    } else if (op === 'delrow') {
      if (it.rows <= 1) return;
      it.rows--;
      if (Array.isArray(it.cells)) it.cells.length = it.rows;
    } else if (op === 'addcol') {
      it.cols++;
    } else if (op === 'delcol') {
      if (it.cols <= 1) return;
      it.cols--;
      if (Array.isArray(it.cells)) it.cells.forEach(row => { if (row.length > it.cols) row.length = it.cols; });
    }
    render(true);
    syncPanel();
    save();
  }

  function syncPanel() {
    const p = ensurePanel();
    const it = find(selectedId);
    const selBox = p.querySelector('.ct-sel');
    if (!selBox) return;
    if (!it) {
      selBox.hidden = true;
      const tb = p.querySelector('.ct-tblrow');
      if (tb) tb.hidden = true;
      return;
    }
    selBox.hidden = false;
    const contentRow = p.querySelector('.ct-content-row');
    const tblRow = p.querySelector('.ct-tblrow');
    const isTbl = it.kind === 'table';
    if (contentRow) contentRow.hidden = isTbl;
    if (tblRow) tblRow.hidden = !isTbl;

    const inp = p.querySelector('#ct-input');
    if (inp && !isTbl) inp.value = it.text || '';

    const sizeSel = p.querySelector('#ct-size');
    if (sizeSel) {
      const fs = it.fontSize || 16;
      sizeSel.innerHTML = FONT_SIZES.concat(FONT_SIZES.includes(fs) ? [] : [fs])
        .sort((a, b) => a - b)
        .map(n => '<option value="' + n + '">' + n + '</option>').join('');
      sizeSel.value = String(fs);
    }
    const boldBtn = p.querySelector('#ct-bold');
    if (boldBtn) boldBtn.classList.toggle('on', !!it.bold);
    p.querySelectorAll('.ct-align').forEach(b => b.classList.toggle('on', (it.align || 'left') === b.dataset.ctAlign));
    const sw = p.querySelector('#ct-color');
    if (sw) {
      const c = it.color || (it.kind === 'sticky' ? STICKY_FG : '');
      sw.style.color = c || 'var(--text)';
      sw.style.borderBottomColor = c || 'var(--text)';
      sw.classList.toggle('has-color', !!it.color);
    }
  }

  function toggle(force) {
    const p = ensurePanel();
    const show = force === undefined ? p.hidden : !!force;
    p.hidden = !show;
    if (show) syncPanel();
    else if (editingId) endEdit(true);
    return show;
  }

  function hook() {
    ensureLayer();
    if (SKW.Canvas && !SKW.Canvas._ctHooked) {
      SKW.Canvas._ctHooked = true;
      const orig = SKW.Canvas.renderAll;
      SKW.Canvas.renderAll = function () {
        const r = orig.apply(this, arguments);
        render(false);
        return r;
      };
    }
  }

  function init() {
    ensureLayer();
    ensurePanel();
    hook();
    render(true);
    document.addEventListener('pointerdown', e => {
      if (!selectedId && !editingId) return;
      if (e.target && e.target.closest && e.target.closest('.ct-item, #ct-panel, #tool-canvas-text')) return;
      if (editingId) endEdit(true);
      select(null);
    }, true);
    window.addEventListener('skw-lang-change', () => { render(true); });
  }

  SKW.CanvasText = {
    init: init,
    toggle: toggle,
    open: function () { return toggle(true); },
    close: function () { return toggle(false); },
    isOpen: function () { return !!(panel && !panel.hidden); },
    render: render,
    spawn: spawn
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
