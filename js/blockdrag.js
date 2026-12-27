(function () {
  // 文档块长按 / 手柄拖拽排序（只作用于 #doc-blocks 内的 .block，不改菜单与块内容）
  const SKW = window.SKW;
  const LONG_PRESS_MS = 250;
  const MOVE_CANCEL_PX = 6;

  SKW.BlockDrag = {
    active: null,
    lp: null,
    line: null,
    dropTarget: null,
    raf: 0,
    bound: false,
    container: null,
    lastX: 0,
    lastY: 0,

    bind() {
      if (this.bound) return;
      const c = document.getElementById('doc-blocks');
      if (!c) return;
      this.bound = true;
      this.container = c;
      document.addEventListener('pointerdown', e => this._onDown(e));
      window.addEventListener('pointermove', e => this._onMove(e), { passive: false });
      window.addEventListener('pointerup', e => this._onUp(e));
      window.addEventListener('pointercancel', e => this._onUp(e));
      window.addEventListener('blur', () => { this._cancelLp(); this._finish(false); });
    },

    makeHandle(block) {
      const h = document.createElement('div');
      h.className = 'block-drag-handle';
      h.title = '按住拖拽调整块顺序';
      h.setAttribute('aria-label', '拖动排序');
      h.dataset.dragHandle = '1';
      h.textContent = '⋮⋮';
      return h;
    },

    _isInteractive(t) {
      if (!t || !t.closest) return false;
      if (t.isContentEditable) return true;
      return !!t.closest([
        'input', 'textarea', 'select', 'button', 'a', 'label',
        'video', 'audio', 'canvas', '[contenteditable="true"]',
        '.resize-handle', '.block-menu-wrap', '.block-drag-handle',
        '.media-drawer', '.media-dbl-layer', '.media-move-handle', '.media-rt',
        '#rt-bar', '.rt-bar', '.rt-editor', '.formula-edit-bar',
        '.tbl-cell', '.tbl-ui', '.node-free-media', '.nfm-bar',
        '.fng-plot', '.fng-acts'
      ].join(','));
    },

    _onDown(e) {
      if (this.active) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType !== 'touch') return;
      const t = e.target;
      if (!t || !t.closest) return;
      const handle = t.closest('.block-drag-handle');
      const blockEl = handle ? handle.closest('.block') : t.closest('.block');
      if (!blockEl || !blockEl.parentElement || blockEl.parentElement.id !== 'doc-blocks') return;
      if (handle) {
        e.preventDefault();
        this._begin(blockEl, e.clientX, e.clientY);
        return;
      }
      if (this._isInteractive(t)) return;
      this._cancelLp();
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.lp = {
        el: blockEl,
        pointerId: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        timer: setTimeout(() => {
          const lp = this.lp;
          this.lp = null;
          if (!lp) return;
          this._begin(lp.el, this.lastX, this.lastY);
        }, LONG_PRESS_MS)
      };
    },

    _cancelLp() {
      if (this.lp) {
        clearTimeout(this.lp.timer);
        this.lp = null;
      }
    },

    _begin(blockEl, x, y) {
      if (this.active || !blockEl || !blockEl.parentElement) return;
      this.active = { el: blockEl, id: blockEl.dataset.blockId, pointerId: null, x: x, y: y, moved: false };
      this.lastX = x;
      this.lastY = y;
      blockEl.classList.add('is-dragging');
      if (this.container) this.container.classList.add('is-block-dragging');
      document.body.classList.add('skw-block-dragging');
      const line = document.createElement('div');
      line.className = 'block-drop-line';
      this.line = line;
      this.dropTarget = null;
      this._updateLine();
      const tick = () => {
        if (!this.active) return;
        this._autoScroll();
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    },

    _blocks() {
      const c = this.container;
      if (!c) return [];
      return Array.from(c.children).filter(el => el.classList && el.classList.contains('block') && el !== (this.active && this.active.el));
    },

    _updateLine() {
      const c = this.container, line = this.line;
      if (!c || !line) return;
      const y = this.lastY;
      const list = this._blocks();
      let target = null;
      for (const b of list) {
        const r = b.getBoundingClientRect();
        if (y < r.top + r.height / 2) { target = b; break; }
      }
      this.dropTarget = target;
      if (target) c.insertBefore(line, target);
      else c.appendChild(line);
    },

    _autoScroll() {
      const c = this.container;
      if (!c) return;
      const r = c.getBoundingClientRect();
      const y = this.lastY;
      const edge = Math.min(64, r.height / 4);
      let dy = 0;
      if (y < r.top + edge) dy = -Math.ceil((r.top + edge - y) / 4);
      else if (y > r.bottom - edge) dy = Math.ceil((y - (r.bottom - edge)) / 4);
      if (!dy) return;
      dy = Math.max(-16, Math.min(16, dy));
      const before = c.scrollTop;
      c.scrollTop += dy;
      if (c.scrollTop !== before) this._updateLine();
    },

    _onMove(e) {
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      if (this.lp) {
        if (Math.abs(e.clientX - this.lp.x) > MOVE_CANCEL_PX || Math.abs(e.clientY - this.lp.y) > MOVE_CANCEL_PX) this._cancelLp();
        return;
      }
      if (!this.active) return;
      if (e.cancelable) e.preventDefault();
      this.active.moved = true;
      this._updateLine();
    },

    _onUp(e) {
      if (this.lp) { this._cancelLp(); return; }
      if (!this.active) return;
      this._finish(true);
    },

    _guardClick() {
      // 拖拽/长按结束后吞掉紧随其后的 click / dblclick，避免误触公式双击编辑、媒体设置等
      let done = false;
      const stop = ev => {
        if (done) return;
        done = true;
        ev.stopPropagation();
        ev.preventDefault();
        cleanup();
      };
      const cleanup = () => {
        window.removeEventListener('click', stop, true);
        window.removeEventListener('dblclick', stop, true);
        clearTimeout(timer);
      };
      const timer = setTimeout(cleanup, 420);
      window.addEventListener('click', stop, true);
      window.addEventListener('dblclick', stop, true);
    },

    _finish(commit) {
      const a = this.active;
      if (!a) return;
      this.active = null;
      if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
      a.el.classList.remove('is-dragging');
      if (this.container) this.container.classList.remove('is-block-dragging');
      document.body.classList.remove('skw-block-dragging');
      const line = this.line;
      this.line = null;
      if (line && line.parentElement) line.parentElement.removeChild(line);
      const targetId = this.dropTarget && this.dropTarget.dataset ? this.dropTarget.dataset.blockId : null;
      this.dropTarget = null;
      this._guardClick();
      if (!commit) return;
      this._applyOrder(a.id, targetId);
    },

    _applyOrder(draggedId, targetId) {
      if (!draggedId) return;
      const doc = SKW.Doc;
      const node = doc && doc.getNode ? doc.getNode() : null;
      if (!node || !Array.isArray(node.doc_blocks)) return;
      const blocks = node.doc_blocks;
      if (blocks.length < 2) return;
      const byId = new Map(blocks.map(b => [b.id, b]));
      if (!byId.has(draggedId)) return;
      const currentIds = blocks.map(b => b.id);
      const domOrder = Array.from(this.container.children)
        .filter(el => el.classList && el.classList.contains('block'))
        .map(el => el.dataset.blockId)
        .filter(id => byId.has(id));
      const base = domOrder.length === blocks.length ? domOrder : currentIds;
      const rest = base.filter(id => id !== draggedId);
      let idx = rest.length;
      if (targetId && rest.indexOf(targetId) >= 0) idx = rest.indexOf(targetId);
      const next = rest.slice();
      next.splice(idx, 0, draggedId);
      if (next.every((id, i) => id === currentIds[i])) return;
      const ordered = next.map(id => byId.get(id));
      // 就地改数组，保持 node.doc_blocks 引用不变
      blocks.length = 0;
      for (const b of ordered) blocks.push(b);
      const scroller = this.container;
      const top = scroller ? scroller.scrollTop : 0;
      if (doc.render) doc.render();
      if (scroller) scroller.scrollTop = top;
      if (SKW.app && SKW.app.persist) SKW.app.persist();
      if (SKW.Canvas && SKW.Canvas.renderAll) SKW.Canvas.renderAll();
      if (SKW.app && SKW.app.toast) SKW.app.toast('块顺序已更新');
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => SKW.BlockDrag.bind());
  else SKW.BlockDrag.bind();
})();
