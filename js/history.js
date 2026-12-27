// Undo / Redo + deleted-items recycle bin (per Flow, local persisted).
// Centralised: every mutation in the app ends with SKW.app.persist() / Store.scheduleSave(),
// so History.tick() compares the active workspace against its last baseline snapshot and
// pushes the previous snapshot onto that Flow's undo stack; anything that disappeared
// (blocks, nodes, links) is derived by diff and recorded in the Flow's recycle bin.
(function () {
  const SKW = window.SKW = window.SKW || {};
  const U = SKW.U;

  const KEY_PREFIX = 'skw_hist_v1::';
  const MAX_UNDO = 80;      // steps per Flow
  const MAX_TRASH = 80;     // deleted entries per Flow
  const MAX_SERIAL = 1200000; // chars per Flow in localStorage (trim oldest if exceeded)

  const TYPE_LABEL = {
    paragraph: '文本', heading: '标题', quote: '引用', summary: '概括', formula: '公式', code: '代码',
    media: '媒体', table: '表格', widget: '滑块块', flowembed: '流程图嵌入',
    minichart: '缩略图', compare: '并排对比',
    node: '节点', link: '连线'
  };

  function stripHtml(s) {
    return String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function blockLabel(b) {
    if (!b || typeof b !== 'object') return '块';
    const t = b.type || 'block';
    if (t === 'paragraph' || t === 'heading' || t === 'quote' || t === 'summary') {
      return (stripHtml(b.html) || stripHtml(b.text) || '').slice(0, 42) || '（空文本）';
    }
    if (t === 'formula') return String(b.latex || '').replace(/\s+/g, ' ').slice(0, 42) || '（空公式）';
    if (t === 'code') return (b.code || '').split('\n')[0].slice(0, 42) || '（空代码）';
    if (t === 'media') {
      const kind = b.mediaType === 'video' ? '视频' : b.mediaType === 'gif' ? 'GIF' : '图片';
      const cap = stripHtml(b.captionHtml) || stripHtml(b.caption) || '';
      const src = String(b.src || '').split('/').pop();
      return kind + ' · ' + (cap.slice(0, 30) || src || '未命名');
    }
    if (t === 'table') {
      const rows = Array.isArray(b.rows) ? b.rows : [];
      const head = (Array.isArray(b.headers) ? b.headers : (rows[0] || [])).map(x => String(x || '')).join(' | ');
      return head.slice(0, 42) || '表格';
    }
    if (t === 'widget') return b.title || b.name || '滑块块';
    if (t === 'flowembed') return b.title || '流程图嵌入';
    if (t === 'minichart') return b.title || '缩略图';
    return t;
  }

  function snapOf(ws) {
    return JSON.stringify({
      nodes: ws.nodes || [],
      links: ws.links || [],
      groups: ws.groups || [],
      doc: ws.doc || null
    });
  }

  function replaceArr(target, src) {
    target.length = 0;
    (src || []).forEach(x => target.push(x));
  }

  function fmtTs(ts) {
    const d = new Date(ts || Date.now());
    const p = n => (n < 10 ? '0' : '') + n;
    const today = new Date();
    const sameDay = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
    return (sameDay ? '' : p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ') + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  // ---- diff previous -> current snapshot: what disappeared? ----
  function diffTrash(prev, cur, ts) {
    const out = [];
    const prevNodes = new Map((prev.nodes || []).map(n => [n.id, n]));
    const curNodes = new Map((cur.nodes || []).map(n => [n.id, n]));
    const linkIds = new Set((cur.links || []).map(l => l.id));
    const removedLinks = (prev.links || []).filter(l => !linkIds.has(l.id));
    const removedNodeIds = new Set();

    (prev.nodes || []).forEach((n, ni) => {
      const c = curNodes.get(n.id);
      if (c) {
        const curBlocks = new Set((c.doc_blocks || []).map(b => b.id));
        (n.doc_blocks || []).forEach((b, i) => {
          if (!b || curBlocks.has(b.id)) return;
          out.push({
            kind: 'block', type: b.type || 'block', label: blockLabel(b), nodeId: n.id,
            title: n.title || '未命名节点', index: i, data: U.deepClone(b), ts
          });
        });
      } else {
        removedNodeIds.add(n.id);
        out.push({
          kind: 'node', type: 'node', label: n.title || '未命名节点', nodeId: n.id,
          title: '节点 · ' + (n.title || '未命名'),
          index: ni, data: U.deepClone(n), ts,
          links: removedLinks.filter(l => l.from === n.id || l.to === n.id).map(l => U.deepClone(l))
        });
      }
    });

    // Flow-level document blocks
    const prevDocBlocks = (prev.doc && prev.doc.doc_blocks) || [];
    const curDocSet = new Set(((cur.doc && cur.doc.doc_blocks) || []).map(b => b.id));
    prevDocBlocks.forEach((b, i) => {
      if (!b || curDocSet.has(b.id)) return;
      out.push({
        kind: 'block', type: b.type || 'block', label: blockLabel(b), nodeId: null,
        title: 'Flow 文档 · ' + ((prev.doc && prev.doc.title) || ''), index: i, data: U.deepClone(b), ts
      });
    });

    // Standalone links (not already bundled with a removed node)
    removedLinks.forEach(l => {
      if (removedNodeIds.has(l.from) || removedNodeIds.has(l.to)) return;
      const from = prevNodes.get(l.from), to = prevNodes.get(l.to);
      out.push({
        kind: 'link', type: 'link', label: (l.label || '关联'),
        title: ((from && from.title) || '?') + ' → ' + ((to && to.title) || '?'),
        index: (prev.links || []).indexOf(l), data: U.deepClone(l), ts
      });
    });
    return out;
  }

  const History = SKW.History = {
    ready: false,
    _active: null,
    _busy: false,
    _cache: {},   // wsId -> { undo:[{s,ts}], redo:[], trash:[] }
    _base: {},    // wsId -> snapshot JSON string

    // ---------- storage ----------
    _blank() { return { undo: [], redo: [], trash: [] }; },

    _data(wsId) {
      if (this._cache[wsId]) return this._cache[wsId];
      let d = null;
      try {
        const raw = localStorage.getItem(KEY_PREFIX + wsId);
        if (raw) d = JSON.parse(raw);
      } catch (e) { d = null; }
      if (!d || typeof d !== 'object') d = this._blank();
      d.undo = Array.isArray(d.undo) ? d.undo : [];
      d.redo = Array.isArray(d.redo) ? d.redo : [];
      d.trash = Array.isArray(d.trash) ? d.trash : [];
      this._cache[wsId] = d;
      return d;
    },

    _save(wsId) {
      const d = this._data(wsId);
      const write = () => localStorage.setItem(KEY_PREFIX + wsId, JSON.stringify(d));
      try {
        write();
      } catch (e) {
        // quota: shrink oldest history first, keep the recycle bin when possible
        let guard = 0;
        while (guard++ < 40) {
          if (d.undo.length > 5) d.undo.splice(0, Math.ceil(d.undo.length / 4));
          else if (d.trash.length > 5) d.trash.length = Math.max(5, Math.floor(d.trash.length / 2));
          else break;
          try { write(); return; } catch (e2) { /* keep shrinking */ }
        }
        try { localStorage.setItem(KEY_PREFIX + wsId, JSON.stringify({ undo: [], redo: [], trash: d.trash.slice(0, 10) })); } catch (e3) { /* give up */ }
      }
    },

    _ws() {
      const st = SKW.Store && SKW.Store.state;
      if (!st) return null;
      if (SKW.Workspaces && SKW.Workspaces.active) return SKW.Workspaces.active();
      const list = st.workspaces || [];
      return list.find(w => w.id === st.activeWorkspaceId) || list[0] || null;
    },

    _syncActive() {
      const ws = this._ws();
      if (!ws) return null;
      if (this._active !== ws.id) {
        this._active = ws.id;
        this._data(ws.id);
      }
      return ws;
    },

    // ---------- lifecycle ----------
    init() {
      if (this.ready) return;
      this.ready = true;
      this.els = {
        undo: document.getElementById('hist-undo'),
        redo: document.getElementById('hist-redo'),
        open: document.getElementById('hist-open'),
        count: document.getElementById('hist-count'),
        drawer: document.getElementById('hist-drawer'),
        list: document.getElementById('hist-list'),
        foot: document.getElementById('hist-foot'),
        clear: document.getElementById('hist-clear')
      };
      const els = this.els;
      if (els.undo) els.undo.addEventListener('click', () => this.undo());
      if (els.redo) els.redo.addEventListener('click', () => this.redo());
      if (els.open) els.open.addEventListener('click', () => this.toggleDrawer());
      if (els.clear) els.clear.addEventListener('click', () => this.clearAll());
      if (els.list) {
        els.list.addEventListener('click', e => {
          const btn = e.target.closest('[data-hist-act]');
          if (!btn) return;
          const id = btn.dataset.id;
          const act = btn.dataset.histAct;
          if (act === 'restore') this.restore(id);
          else if (act === 'purge') this.purge(id);
        });
      }
      document.addEventListener('pointerover', e => this._onHover(e));
      document.addEventListener('pointerout', e => this._onHoverOut(e));
      document.addEventListener('pointerdown', e => this._onDocDown(e), true);
      document.addEventListener('keydown', e => this._onKey(e), true);
      // rebase baseline for the current Flow without creating a step
      const ws = this._ws();
      if (ws && this._base[ws.id] === undefined) { this._base[ws.id] = snapOf(ws); this._active = ws.id; }
      this.updateButtons();
    },

    _onKey(e) {
      if (e.key === 'Escape' && this._drawerOpen) { this.closeDrawer(); return; }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = String(e.key || '').toLowerCase();
      if (k !== 'z' && k !== 'y') return;
      if (this._isEditable(e.target)) return; // native text undo inside inputs / rich-text editors
      e.preventDefault();
      if (k === 'y' || e.shiftKey) this.redo(); else this.undo();
    },

    _isEditable(el) {
      if (!el || !el.tagName) return false;
      const tag = el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (el.isContentEditable) return true;
      if (el.closest && el.closest('[contenteditable="true"],[contenteditable=""],.rt-editor')) return true;
      return false;
    },

    // ---------- recorder ----------
    tick() {
      if (!this.ready || this._busy) return;
      const st = SKW.Store && SKW.Store.state;
      if (!st) return;
      const ws = this._syncActive();
      if (!ws) return;
      const cur = snapOf(ws);
      if (this._base[ws.id] === undefined) {
        this._base[ws.id] = cur;
        this.updateButtons();
        return;
      }
      if (cur === this._base[ws.id]) { this.updateButtons(); return; }
      const prevStr = this._base[ws.id];
      const h = this._data(ws.id);
      const ts = Date.now();
      try {
        h.undo.push({ s: JSON.parse(prevStr), ts });
      } catch (e) { /* corrupt baseline: rebase */ }
      if (h.undo.length > MAX_UNDO) h.undo.splice(0, h.undo.length - MAX_UNDO);
      h.redo.length = 0;
      try {
        const removed = diffTrash(JSON.parse(prevStr), JSON.parse(cur), ts);
        removed.forEach(en => {
          en.id = U.uid('tr');
          h.trash.unshift(en);
        });
        if (h.trash.length > MAX_TRASH) h.trash.length = MAX_TRASH;
      } catch (e) { /* diff is best-effort */ }
      this._base[ws.id] = cur;
      this._save(ws.id);
      this.updateButtons();
      if (this._drawerOpen) this.renderDrawer();
    },

    // ---------- snapshots apply ----------
    _apply(ws, snap) {
      const data = U.deepClone(snap);
      replaceArr(ws.nodes, data.nodes);
      replaceArr(ws.links, data.links);
      replaceArr(ws.groups, data.groups);
      if (data.doc) {
        if (!ws.doc || typeof ws.doc !== 'object') ws.doc = data.doc;
        else {
          ws.doc.id = data.doc.id || ws.doc.id || ('doc_' + ws.id);
          ws.doc.title = data.doc.title;
          replaceArr(ws.doc.doc_blocks, data.doc.doc_blocks);
          if (Array.isArray(data.doc.sources)) replaceArr(ws.doc.sources || (ws.doc.sources = []), data.doc.sources);
        }
      }
    },

    undo() {
      this._syncActive();
      const ws = this._ws();
      if (!ws) return;
      const h = this._data(ws.id);
      if (!h.undo.length) { this.updateButtons(); if (SKW.app && SKW.app.toast) SKW.app.toast('没有可撤销的操作'); return; }
      const cur = snapOf(ws);
      this._busy = true;
      let entry;
      try {
        entry = h.undo.pop();
        h.redo.push({ s: JSON.parse(cur), ts: Date.now() });
        if (h.redo.length > MAX_UNDO) h.redo.splice(0, h.redo.length - MAX_UNDO);
        this._apply(ws, entry.s);
        this._base[ws.id] = snapOf(ws);
      } catch (e) {
        this._busy = false;
        if (SKW.app && SKW.app.toast) SKW.app.toast('撤销失败：' + (e.message || e));
        return;
      }
      this._busy = false;
      this._save(ws.id);
      this._refreshUI(ws);
      if (SKW.app && SKW.app.toast) SKW.app.toast('已撤销' + (h.undo.length ? '（还可撤销 ' + h.undo.length + ' 步）' : ''));
    },

    redo() {
      this._syncActive();
      const ws = this._ws();
      if (!ws) return;
      const h = this._data(ws.id);
      if (!h.redo.length) { this.updateButtons(); if (SKW.app && SKW.app.toast) SKW.app.toast('没有可重做的操作'); return; }
      const cur = snapOf(ws);
      this._busy = true;
      let entry;
      try {
        entry = h.redo.pop();
        h.undo.push({ s: JSON.parse(cur), ts: Date.now() });
        if (h.undo.length > MAX_UNDO) h.undo.splice(0, h.undo.length - MAX_UNDO);
        this._apply(ws, entry.s);
        this._base[ws.id] = snapOf(ws);
      } catch (e) {
        this._busy = false;
        if (SKW.app && SKW.app.toast) SKW.app.toast('重做失败：' + (e.message || e));
        return;
      }
      this._busy = false;
      this._save(ws.id);
      this._refreshUI(ws);
      if (SKW.app && SKW.app.toast) SKW.app.toast('已重做' + (h.redo.length ? '（还可重做 ' + h.redo.length + ' 步）' : ''));
    },

    // Repaint everything that mirrors the workspace: canvas cards, summary, media, doc panel, tree.
    _refreshUI(ws) {
      const app = SKW.app || {};
      const nodeIds = new Set((ws.nodes || []).map(n => n.id));
      if (app.selectedNodeId && !nodeIds.has(app.selectedNodeId)) app.selectedNodeId = null;
      app.selectedIds = (app.selectedIds || []).filter(id => nodeIds.has(id));
      if (app.selectedLinkId && !(ws.links || []).some(l => l.id === app.selectedLinkId)) app.selectedLinkId = null;
      if (SKW.Doc) { SKW.Doc.selectedBlockId = null; try { SKW.Doc.render(); } catch (e) { /* ignore */ } }
      if (SKW.Canvas) { try { SKW.Canvas.renderAll(); } catch (e) { /* ignore */ } }
      if (SKW.Workspaces) {
        try { SKW.Workspaces.syncFlowItems(); } catch (e) { /* ignore */ }
        try { SKW.Workspaces.syncAliases(); } catch (e) { /* ignore */ }
        if (SKW.Workspaces.renderTabs) { try { SKW.Workspaces.renderTabs(); } catch (e) { /* ignore */ } }
      }
      // keep left-tree note names in sync with node titles
      const st = SKW.Store && SKW.Store.state;
      if (st && st.vault && Array.isArray(st.vault.items)) {
        st.vault.items.forEach(it => {
          if ((it.kind === 'note' || it.kind === 'project') && it.nodeId) {
            const n = (ws.nodes || []).find(x => x.id === it.nodeId);
            if (n && n.title && it.name !== n.title) it.name = n.title;
          }
        });
      }
      if (SKW.Tree) { try { SKW.Tree.render(); } catch (e) { /* ignore */ } }
      if (SKW.FlowMap && SKW.FlowMap.renderDock) { try { SKW.FlowMap.renderDock(); } catch (e) { /* ignore */ } }
      // 撤销 / 重做 / 回收站恢复后，图谱必须按最新 nodes/links 重建（删除的节点/连线/孤立聚类圈不能残留）
      if (SKW.GraphView && SKW.GraphView.refresh) { try { SKW.GraphView.refresh(); } catch (e) { /* ignore */ } }
      if (app.persist) app.persist();
      this.updateButtons();
      if (this._drawerOpen) this.renderDrawer();
    },

    // ---------- recycle bin actions ----------
    restore(entryId) {
      this._syncActive();
      const ws = this._ws();
      if (!ws) return;
      const h = this._data(ws.id);
      const i = h.trash.findIndex(e => e.id === entryId);
      if (i < 0) return;
      const e = h.trash[i];
      let ok = false;
      let msg = '';
      if (e.kind === 'block') {
        const blk = U.deepClone(e.data);
        const node = e.nodeId ? (ws.nodes || []).find(n => n.id === e.nodeId) : null;
        if (node) {
          if (!Array.isArray(node.doc_blocks)) node.doc_blocks = [];
          if (node.doc_blocks.some(b => b.id === blk.id)) msg = '该块当前仍在文档中，无需恢复';
          else {
            const at = Math.max(0, Math.min(e.index | 0, node.doc_blocks.length));
            node.doc_blocks.splice(at, 0, blk);
            ok = true;
            msg = '已恢复「' + (TYPE_LABEL[e.type] || e.type || '块') + '」到「' + (node.title || '节点') + '」原位置';
          }
        } else {
          if (!ws.doc || typeof ws.doc !== 'object') ws.doc = { id: 'doc_' + ws.id, title: ws.name || 'Flow', doc_blocks: [], sources: [] };
          if (!Array.isArray(ws.doc.doc_blocks)) ws.doc.doc_blocks = [];
          if (ws.doc.doc_blocks.some(b => b.id === blk.id)) msg = '该块当前仍在 Flow 文档中';
          else {
            ws.doc.doc_blocks.push(blk);
            ok = true;
            msg = '原节点已不存在，已恢复到当前 Flow 文档末尾';
          }
        }
      } else if (e.kind === 'node') {
        const nd = U.deepClone(e.data);
        if (!Array.isArray(ws.nodes)) ws.nodes = [];
        if (ws.nodes.some(n => n.id === nd.id)) msg = '该节点已存在，无需恢复';
        else {
          const at = Math.max(0, Math.min(e.index | 0, ws.nodes.length));
          ws.nodes.splice(at, 0, nd);
          let lc = 0;
          (e.links || []).forEach(l => {
            if (!l || ws.links.some(x => x.id === l.id)) return;
            const hasFrom = ws.nodes.some(n => n.id === l.from);
            const hasTo = ws.nodes.some(n => n.id === l.to) || (SKW.Store && SKW.Store._globalNodeIds && SKW.Store._globalNodeIds.has(l.to));
            if (hasFrom && hasTo) {
              const nl = U.deepClone(l);
              nl.cross = !ws.nodes.some(n => n.id === nl.to);
              ws.links.push(nl);
              lc++;
            }
          });
          // restore the note entry in the left file tree (deletion removed it)
          const st = SKW.Store && SKW.Store.state;
          if (st && st.vault && Array.isArray(st.vault.items) && !st.vault.items.some(it => (it.kind === 'note' || it.kind === 'project') && it.nodeId === nd.id)) {
            st.vault.items.push({ id: 'it_' + nd.id, kind: 'note', name: nd.title || '未命名', parentId: ws.fileId || null, nodeId: nd.id });
          }
          ok = true;
          msg = '已恢复节点「' + (nd.title || '') + '」' + (lc ? ' 及 ' + lc + ' 条连线' : '');
        }
      } else if (e.kind === 'link') {
        const l = U.deepClone(e.data);
        if (!Array.isArray(ws.links)) ws.links = [];
        const hasFrom = ws.nodes.some(n => n.id === l.from);
        const hasTo = ws.nodes.some(n => n.id === l.to) || (SKW.Store && SKW.Store._globalNodeIds && SKW.Store._globalNodeIds.has(l.to));
        if (ws.links.some(x => x.id === l.id)) msg = '该连线已存在';
        else if (!hasFrom || !hasTo) msg = '连线两端的节点已不存在，无法恢复';
        else {
          l.cross = !ws.nodes.some(n => n.id === l.to);
          ws.links.push(l);
          ok = true;
          msg = '已恢复连线「' + (l.label || '关联') + '」';
        }
      }
      if (ok) {
        h.trash.splice(i, 1);
        this._save(ws.id);
        this._refreshUI(ws);
      }
      if (SKW.app && SKW.app.toast && msg) SKW.app.toast(msg);
    },

    purge(entryId) {
      this._syncActive();
      const ws = this._ws();
      if (!ws) return;
      const h = this._data(ws.id);
      const i = h.trash.findIndex(e => e.id === entryId);
      if (i < 0) return;
      h.trash.splice(i, 1);
      this._save(ws.id);
      this.updateButtons();
      if (this._drawerOpen) this.renderDrawer();
    },

    clearAll() {
      this._syncActive();
      const ws = this._ws();
      if (!ws) return;
      if (!window.confirm('清空当前 Flow 的撤销 / 重做历史与回收站？此操作不可恢复。')) return;
      this._cache[ws.id] = this._blank();
      this._base[ws.id] = snapOf(ws);
      this._save(ws.id);
      this.updateButtons();
      if (this._drawerOpen) this.renderDrawer();
      if (SKW.app && SKW.app.toast) SKW.app.toast('已清空当前 Flow 的历史与回收站');
    },

    // ---------- UI ----------
    updateButtons() {
      if (!this.ready) return;
      const ws = this._ws();
      const h = ws ? this._data(ws.id) : this._blank();
      const els = this.els || {};
      if (els.undo) {
        els.undo.disabled = !h.undo.length;
        els.undo.title = h.undo.length ? '撤销（Ctrl+Z）· 还可撤销 ' + h.undo.length + ' 步' : '撤销（暂无历史）';
      }
      if (els.redo) {
        els.redo.disabled = !h.redo.length;
        els.redo.title = h.redo.length ? '重做（Ctrl+Y / Ctrl+Shift+Z）· 还可重做 ' + h.redo.length + ' 步' : '重做（暂无历史）';
      }
      if (els.count) {
        els.count.textContent = String(h.trash.length);
        els.count.hidden = !h.trash.length;
      }
      if (els.open) els.open.title = h.trash.length ? ('回收站：已删除 ' + h.trash.length + ' 项') : '回收站：无已删除项';
    },

    toggleDrawer() { if (this._drawerOpen) this.closeDrawer(); else this.openDrawer(); },

    openDrawer() {
      this._syncActive();
      this._drawerOpen = true;
      const els = this.els || {};
      if (els.drawer) els.drawer.hidden = false;
      if (els.open) els.open.classList.add('active');
      this._hideTip();
      this.updateButtons();
      this.renderDrawer();
    },

    closeDrawer() {
      this._drawerOpen = false;
      const els = this.els || {};
      if (els.drawer) els.drawer.hidden = true;
      if (els.open) els.open.classList.remove('active');
    },

    renderDrawer() {
      if (!this.ready) return;
      const ws = this._ws();
      const els = this.els || {};
      if (!ws || !els.list) return;
      const h = this._data(ws.id);
      if (els.foot) els.foot.hidden = !h.trash.length;
      if (!h.trash.length) {
        els.list.innerHTML = '<div class="hd-empty">暂无已删除项</div>';
        this._placeDrawer();
        return;
      }
      els.list.innerHTML = h.trash.map(e => {
        const typeName = e.kind === 'node' ? '节点' : e.kind === 'link' ? '连线' : (TYPE_LABEL[e.type] || e.type || '块');
        const sub = e.kind === 'block'
          ? (e.nodeId ? '所属：' + (e.title || '节点') : (e.title || 'Flow 文档'))
          : (e.kind === 'node' ? (e.data && e.data.doc_blocks ? (e.data.doc_blocks.length + ' 个块') : '') : (e.title || ''));
        return '<div class="hd-item" data-kind="' + U.esc(e.kind) + '" data-id="' + U.esc(e.id) + '">' +
          '<div class="hd-item-main">' +
            '<div class="hd-item-top"><span class="hd-badge k-' + U.esc(e.kind) + '">' + U.esc(typeName) + '</span>' +
            '<span class="hd-item-label">' + U.esc((e.label || '').toString().slice(0, 60) || '（无标题）') + '</span></div>' +
            '<div class="hd-item-sub">' + U.esc(sub) + '<span class="hd-dot">·</span>' + U.esc(fmtTs(e.ts)) + '</div>' +
          '</div>' +
          '<div class="hd-item-acts">' +
            '<button type="button" class="hd-btn restore" data-hist-act="restore" data-id="' + U.esc(e.id) + '" title="放回原位置（节点/箭头放回当前 Flow）">恢复</button>' +
            '<button type="button" class="hd-btn purge" data-hist-act="purge" data-id="' + U.esc(e.id) + '" title="彻底删除这条记录">彻底删除</button>' +
          '</div>' +
        '</div>';
      }).join('');
      this._placeDrawer();
    },

    // ---------- icon-only popover: hover tip + anchored placement ----------
    _anchorEl() {
      const fab = document.getElementById('fab-hist');
      if (fab && fab.offsetParent !== null) return fab;
      const open = this.els && this.els.open;
      if (open && open.offsetParent !== null) return open;
      return null;
    },

    _placeDrawer() {
      const els = this.els || {};
      const d = els.drawer;
      if (!d || d.hidden) return;
      d.style.left = ''; d.style.top = ''; d.style.right = ''; d.style.bottom = '';
      const a = this._anchorEl();
      if (!a) return;
      const r = a.getBoundingClientRect();
      const tray = a.closest && a.closest('#fab-tray');
      const box = tray ? tray.getBoundingClientRect() : r;
      const dw = d.offsetWidth || 300, dh = d.offsetHeight || 120;
      let left = Math.min(Math.max(8, box.left), Math.max(8, window.innerWidth - dw - 8));
      let top = box.top - dh - 10;
      if (top < 52) top = Math.min(box.bottom + 10, Math.max(52, window.innerHeight - dh - 8));
      d.style.left = Math.round(left) + 'px';
      d.style.top = Math.round(top) + 'px';
      d.style.right = 'auto'; d.style.bottom = 'auto';
    },

    _statsLabel(h) {
      return h.trash.length ? ('回收站 · 已删除 ' + h.trash.length + ' 项') : '回收站 · 无已删除项';
    },

    _onHover(e) {
      if (this._drawerOpen) return;
      const anchor = e.target && e.target.closest ? e.target.closest('#fab-hist, #hist-open') : null;
      if (!anchor) return;
      if (window.SKW && SKW.Tip && SKW.Tip.enabled && !SKW.Tip.enabled()) { this._hideTip(); return; }
      const d = (window.SKW && SKW.Tip && SKW.Tip.delay) ? SKW.Tip.delay() : 0;
      clearTimeout(this._tipTimer);
      if (d <= 0) { this._showTip(anchor); return; }
      this._tipTimer = setTimeout(() => { if (!this._drawerOpen) this._showTip(anchor); }, d);
    },

    _onHoverOut(e) {
      const anchor = e.target && e.target.closest ? e.target.closest('#fab-hist, #hist-open') : null;
      if (!anchor) return;
      const to = e.relatedTarget;
      if (to && to.closest && to.closest('#fab-hist, #hist-open')) return;
      this._hideTip();
    },

    _showTip(anchor) {
      if (window.SKW && SKW.Tip && SKW.Tip.enabled && !SKW.Tip.enabled()) { this._hideTip(); return; }
      const fab = document.getElementById('fab-hist');
      if (fab) fab.removeAttribute('title');
      const ws = this._ws();
      const h = ws ? this._data(ws.id) : this._blank();
      let tip = document.getElementById('hist-tip');
      if (!tip) {
        tip = document.createElement('div');
        tip.id = 'hist-tip';
        tip.className = 'hist-tip';
        tip.hidden = true;
        document.body.appendChild(tip);
      }
      let html = '<div class="ht-head">' + U.esc(this._statsLabel(h)) + '</div>';
      if (h.trash.length) {
        html += '<div class="ht-list">' + h.trash.slice(0, 3).map(en =>
          '<div class="ht-row">' + U.esc((en.label || '').toString().slice(0, 28) || '（无标题）') + '</div>'
        ).join('') + '</div>';
      }
      tip.innerHTML = html;
      tip.hidden = false;
      const r = anchor.getBoundingClientRect();
      const tw = tip.offsetWidth || 180, th = tip.offsetHeight || 30;
      let left = r.right + 10;
      if (left + tw > window.innerWidth - 8) left = r.left - tw - 10;
      let top = r.top + r.height / 2 - th / 2;
      top = Math.min(Math.max(52, top), Math.max(52, window.innerHeight - th - 8));
      tip.style.left = Math.round(Math.max(8, left)) + 'px';
      tip.style.top = Math.round(top) + 'px';
    },

    _hideTip() {
      clearTimeout(this._tipTimer);
      const tip = document.getElementById('hist-tip');
      if (tip) tip.hidden = true;
    },

    _onDocDown(e) {
      if (!this._drawerOpen) return;
      const t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('#hist-drawer') || t.closest('#fab-hist') || t.closest('#hist-open')) return;
      this.closeDrawer();
    }
  };
})();
