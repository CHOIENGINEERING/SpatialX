(function () {
  const SKW = window.SKW;
  const U = SKW.U;

  SKW.Doc = {
    selectedBlockId: null,
    _mediaEditId: null,
    cleanups: [],
    els: {},

    init() {
      this.els.panel = document.getElementById('doc-panel');
      this.els.resizer = document.getElementById('panel-resizer');
      this.els.content = document.getElementById('doc-content');
      this.els.empty = document.getElementById('doc-empty');
      this.els.title = document.getElementById('doc-title');
      this.els.meta = document.getElementById('doc-meta');
      this.els.blocks = document.getElementById('doc-blocks');
      this.els.toolbar = document.getElementById('doc-toolbar');
      this.els.foot = document.getElementById('doc-foot');
      this._openSettings = {};
      this._loadPanelState();
      this._restoreMax();

      try {
        const w = Number(localStorage.getItem('skw_panel_width'));
        if (w >= 380) this.els.panel.style.width = Math.min(w, this.maxWidth()) + 'px';
      } catch (e) { /* ignore */ }
      window.addEventListener('resize', () => {
        const onMax = this.els.panel.classList.contains('doc-max');
        const cur = this.els.panel.getBoundingClientRect().width;
        if (!onMax && cur > this.maxWidth()) this.els.panel.style.width = this.maxWidth() + 'px';
        this._syncMaxUI();
        if (!onMax) this._positionEdgeToggle(!this.els.panel.classList.contains('closed'));
        SKW.Canvas.renderLinks();
      });
      // 顶部停靠区开合会改变 #workspace 顶部位置 → 放大模式下跟随（顶栏/停靠区不被遮挡）
      const wsEl = document.getElementById('workspace');
      if (wsEl && window.ResizeObserver) {
        try {
          new ResizeObserver(() => {
            if (this.els.panel && this.els.panel.classList.contains('doc-max')) this._syncMaxUI();
          }).observe(wsEl);
        } catch (e) { /* ignore */ }
      }

      this.els.title.addEventListener('input', () => {
        const node = this.getNode();
        if (!node) return;
        node.title = this.els.title.value;
        const card = document.querySelector('.node-card[data-node-id="' + node.id + '"] .node-title');
        if (card) card.textContent = node.title || '未命名概念';
        if (SKW.Tree) SKW.Tree.onNodeRenamed(node);
        SKW.app.persist();
      });

      document.getElementById('btn-copy-node').addEventListener('click', () => {
        const node = this.getNode();
        if (node) SKW.app.copyNode(node.id);
      });
      const sumRefresh = document.getElementById('doc-summary-refresh');
      if (sumRefresh) sumRefresh.addEventListener('click', () => {
        const node = this.getNode();
        if (!node) return;
        node.summary = this.summaryText(node);
        this.renderSummary(node);
        if (SKW.Canvas) SKW.Canvas.renderNodes();
        SKW.app.persist();
        SKW.app.toast('摘要已从正文刷新');
      });
      document.getElementById('btn-paste-doc').addEventListener('click', () => SKW.app.pasteIntoDocFromButton());
      document.getElementById('btn-delete-node').addEventListener('click', () => SKW.app.deleteSelectedNode());
      document.getElementById('btn-close-doc').addEventListener('click', () => this.closePanel());

      // 文档面板「放大 / 缩小」：一键放大到主体全宽，再点回到左右分栏
      const maxBtn = document.getElementById('btn-doc-max');
      if (maxBtn) maxBtn.addEventListener('click', () => this.toggleMax());

      // 最右侧小折叠把手：收起 / 展开整个文档面板
      const edgeBtn = document.getElementById('doc-edge-toggle');
      if (edgeBtn) edgeBtn.addEventListener('click', () => {
        if (!this.panelClosed && !this.els.panel.classList.contains('closed')) { this.closePanel(); return; }
        this.panelClosed = false;
        this._savePanelState();
        this.render();
        if (this.els.panel.classList.contains('closed')) {
          const s = SKW.Store.state;
          const ws = (s.workspaces || []).find(w => w.id === s.activeWorkspaceId);
          const cand = this.pinNodeId || SKW.app.selectedNodeId || ((ws && ws.nodes && ws.nodes[0]) || {}).id;
          if (cand) SKW.app.selectNode(cand);
        }
      });

      // 「＋ 添加块」抽屉：默认收起，点开才显示，带搜索与分类
      this._initAddDrawer();
      if (SKW.TopDock) SKW.TopDock.init();

      // media drag & drop onto the document panel
      const panel = this.els.panel;
      panel.addEventListener('dragover', e => {
        if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
          e.preventDefault();
          panel.classList.add('dragging');
        }
      });
      panel.addEventListener('dragleave', e => {
        if (e.target === panel) panel.classList.remove('dragging');
      });
      panel.addEventListener('drop', e => {
        panel.classList.remove('dragging');
        if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
        e.preventDefault();
        this.uploadAndAdd(e.dataTransfer.files);
      });

      // panel width resizer
      this.els.resizer.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault();
        const startX = e.clientX;
        const startW = panel.getBoundingClientRect().width;
        panel.classList.add('resizing');
        const onMove = ev => {
          const w = U.clamp(startW + (startX - ev.clientX), 380, this.maxWidth());
          panel.style.width = w + 'px';
          this._positionEdgeToggle(true);
          SKW.Canvas.renderLinks();
        };
        const onUp = () => {
          panel.classList.remove('resizing');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          try { localStorage.setItem('skw_panel_width', String(panel.getBoundingClientRect().width)); } catch (err) { /* ignore */ }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    },

    _initAddDrawer() {
      this.els.addBtn = document.getElementById('btn-add-block');
      this.els.drawer = document.getElementById('add-drawer');
      this.els.addSearch = document.getElementById('add-search');
      this.els.addEmpty = document.getElementById('add-empty');
      this.els.addTarget = document.getElementById('add-drawer-target');
      this.els.addHead = document.getElementById('add-drawer-head');
      this.els.addResize = document.getElementById('add-resize');
      if (!this.els.addBtn || !this.els.drawer) return;
      this.els.addBtn.addEventListener('click', e => {
        e.stopPropagation();
        const willOpen = this.els.drawer.hidden;
        this.toggleAddDrawer();
        if (willOpen) {
          // Create 只负责入口：点添加块后退出 Create 面板，只保留添加块小面板
          this.els.drawer.classList.add('is-liberated');
          if (SKW.Pockets && SKW.Pockets.showHome && SKW.Pockets.viewMode() === 'create') SKW.Pockets.showHome(true);
        }
      });
      const closeBtn = document.getElementById('add-drawer-close');
      if (closeBtn) closeBtn.addEventListener('click', () => this.toggleAddDrawer(false));
      const dockBtn = document.getElementById('add-drawer-dock');
      if (dockBtn) dockBtn.addEventListener('click', () => this.dockAddDrawer());
      // 面板常驻：选中类型添加后不自动关闭 / 不重置，可连续点击；只有 × 或入口按钮才关闭
      this.els.drawer.addEventListener('click', e => {
        const btn = e.target.closest('button[data-add]');
        if (!btn) return;
        this.addBlockByType(btn.dataset.add);
      });
      if (this.els.addSearch) this.els.addSearch.addEventListener('input', () => this.filterAddDrawer(this.els.addSearch.value));
      this._initAddDrawerDrag();
      this._initAddDrawerResize();
      window.addEventListener('resize', () => {
        if (this.els.drawer && !this.els.drawer.hidden) this._clampAddDrawer();
      });
    },

    _initAddDrawerDrag() {
      const head = this.els.addHead;
      const drawer = this.els.drawer;
      if (!head || !drawer) return;
      head.addEventListener('pointerdown', e => {
        if (e.button !== 0 || drawer.hidden) return;
        if (e.target.closest('input,button,select,textarea')) return;
        e.preventDefault();
        const r = drawer.getBoundingClientRect();
        const offX = e.clientX - r.left;
        const offY = e.clientY - r.top;
        drawer.classList.add('dragging');
        const td = SKW.TopDock;
        const onMove = ev => {
          // 面板再大也保证标题栏可抓：top 上限留出头部高度，且不遮住顶栏
          const minTop = this._addDrawerMinTop();
          const maxLeft = Math.max(4, window.innerWidth - Math.min(r.width, window.innerWidth - 8) - 4);
          const maxTop = Math.max(minTop, window.innerHeight - Math.min(r.height, window.innerHeight - minTop - 8) - 4);
          const left = U.clamp(ev.clientX - offX, 4, maxLeft);
          const top = U.clamp(ev.clientY - offY, minTop, maxTop);
          drawer.style.left = left + 'px';
          drawer.style.top = top + 'px';
          drawer.style.right = 'auto';
          drawer.style.bottom = 'auto';
          if (td) td.updateDragPreview('add', ev.clientX, ev.clientY);
        };
        const onUp = ev => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          drawer.classList.remove('dragging');
          const docked = td ? td.endDrag('add', ev.clientX, ev.clientY) : false;
          if (!docked) {
            this._clampAddDrawer();
            this._saveAddDrawerGeom();
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    },

    _addDrawerMinTop() {
      const tb = document.getElementById('topbar');
      const bottom = tb ? tb.getBoundingClientRect().bottom : 58;
      return Math.round(bottom) + 4;
    },

    // 把面板夹回可见区域，保证头部始终可抓（不盖住顶栏、不跑到屏幕外）
    _clampAddDrawer() {
      const drawer = this.els.drawer;
      if (!drawer || drawer.hidden) return;
      const minTop = this._addDrawerMinTop();
      const vw = window.innerWidth, vh = window.innerHeight;
      const r = drawer.getBoundingClientRect();
      const w = U.clamp(Math.round(r.width) || 318, 236, Math.max(236, vw - 8));
      const h = U.clamp(Math.round(r.height) || 420, 190, Math.max(190, vh - minTop - 8));
      const left = U.clamp(Math.round(r.left), 4, Math.max(4, vw - w - 4));
      const top = U.clamp(Math.round(r.top), minTop, Math.max(minTop, vh - h - 8));
      drawer.style.width = w + 'px';
      drawer.style.height = h + 'px';
      drawer.style.left = left + 'px';
      drawer.style.top = top + 'px';
      drawer.style.right = 'auto';
      drawer.style.bottom = 'auto';
    },

    _initAddDrawerResize() {
      const handle = this.els.addResize;
      const drawer = this.els.drawer;
      if (!handle || !drawer) return;
      handle.addEventListener('pointerdown', e => {
        if (e.button !== 0 || drawer.hidden) return;
        e.preventDefault();
        e.stopPropagation();
        const r = drawer.getBoundingClientRect();
        const startX = e.clientX, startY = e.clientY;
        const startW = r.width;
        const startH = r.height;
        drawer.classList.add('dragging');
        const onMove = ev => {
          const maxW = Math.max(236, window.innerWidth - r.left - 8);
          const maxH = Math.max(190, window.innerHeight - r.top - 8);
          const w = U.clamp(startW + (ev.clientX - startX), 236, maxW);
          const h = U.clamp(startH + (ev.clientY - startY), 190, maxH);
          drawer.style.width = Math.round(w) + 'px';
          drawer.style.height = Math.round(h) + 'px';
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          drawer.classList.remove('dragging');
          this._clampAddDrawer();
          this._saveAddDrawerGeom();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    },

    // 停靠：贴到 Create ribbon 下方左侧
    dockAddDrawer() {
      const drawer = this.els.drawer;
      if (!drawer) return;
      const ribbon = document.querySelector('#create-view .create-ribbon');
      const rr = ribbon ? ribbon.getBoundingClientRect() : null;
      const minTop = this._addDrawerMinTop();
      const vw = window.innerWidth, vh = window.innerHeight;
      const w = U.clamp(Math.round(drawer.offsetWidth) || 318, 236, Math.max(236, vw - 8));
      const h = U.clamp(Math.round(drawer.offsetHeight) || 420, 190, Math.max(190, vh - minTop - 8));
      const left = rr ? U.clamp(Math.round(rr.left), 4, Math.max(4, vw - w - 4)) : 24;
      const top = rr ? U.clamp(Math.round(rr.bottom) + 12, minTop, Math.max(minTop, vh - h - 8)) : minTop + 58;
      drawer.style.width = w + 'px';
      drawer.style.height = h + 'px';
      drawer.style.left = left + 'px';
      drawer.style.top = top + 'px';
      drawer.style.right = 'auto';
      drawer.style.bottom = 'auto';
      this._addGeomRestored = true;
      this._saveAddDrawerGeom();
    },

    _saveAddDrawerGeom() {
      const drawer = this.els.drawer;
      if (!drawer || drawer.hidden) return;
      try {
        const r = drawer.getBoundingClientRect();
        if (r.width < 10 || r.height < 10) return;
        localStorage.setItem('skw_add_drawer_geom', JSON.stringify({
          left: Math.round(r.left), top: Math.round(r.top),
          width: Math.round(r.width), height: Math.round(r.height)
        }));
      } catch (err) { /* ignore */ }
    },

    _restoreAddDrawerGeom() {
      const drawer = this.els.drawer;
      if (!drawer) return;
      this._addGeomRestored = true;
      let g = null;
      try { g = JSON.parse(localStorage.getItem('skw_add_drawer_geom') || 'null'); } catch (err) { /* ignore */ }
      if (!g || !Number.isFinite(g.left) || !Number.isFinite(g.top) || g.width < 10 || g.height < 10) { this.dockAddDrawer(); return; }
      const minTop = this._addDrawerMinTop();
      const vw = window.innerWidth, vh = window.innerHeight;
      const w = U.clamp(g.width || 318, 236, Math.max(236, vw - 8));
      const h = U.clamp(g.height || 420, 190, Math.max(190, vh - minTop - 8));
      const left = U.clamp(g.left, 4, Math.max(4, vw - w - 4));
      const top = U.clamp(g.top, minTop, Math.max(minTop, vh - h - 8));
      drawer.style.width = w + 'px';
      drawer.style.height = h + 'px';
      drawer.style.left = left + 'px';
      drawer.style.top = top + 'px';
      drawer.style.right = 'auto';
      drawer.style.bottom = 'auto';
    },

    // 右侧当前真正打开的文档 / 节点（右栏关闭或无文档时返回 null）
    _currentOpenDoc() {
      if (this.panelClosed) return null;
      const panel = this.els.panel;
      if (!panel || panel.classList.contains('closed')) return null;
      if (!this.els.content || this.els.content.hidden) return null;
      return this.getNode();
    },

    _refreshAddTarget(node) {
      const el = this.els.addTarget;
      if (!el) return;
      if (node) {
        el.textContent = '添加到：' + (node.title || '未命名文档');
        el.classList.remove('no-target');
        el.title = el.textContent;
      } else {
        el.textContent = '请先在右侧打开一个节点/文档';
        el.classList.add('no-target');
        el.title = '右侧没有打开的文档时禁止添加，避免加错位置';
      }
    },

    toggleAddDrawer(open) {
      const drawer = this.els.drawer;
      if (!drawer) return;
      const next = typeof open === 'boolean' ? open : drawer.hidden;
      drawer.hidden = !next;
      if (!next) {
        // 先播完收回过渡，再摘掉 is-liberated（否则会立刻被 body 规则 display:none 打断）
        setTimeout(() => { if (drawer.hidden) drawer.classList.remove('is-liberated'); }, 230);
      }
      if (this.els.addBtn) {
        this.els.addBtn.setAttribute('aria-expanded', next ? 'true' : 'false');
        this.els.addBtn.classList.toggle('open', next);
      }
      if (next) {
        if (!this._addGeomRestored) this._restoreAddDrawerGeom();
        this._refreshAddTarget(this._currentOpenDoc());
        if (this.els.addSearch) {
          this.els.addSearch.value = '';
          this.filterAddDrawer('');
          this.els.addSearch.focus();
        }
      }
    },

    filterAddDrawer(q) {
      const drawer = this.els.drawer;
      if (!drawer) return;
      const query = String(q || '').trim().toLowerCase();
      let visible = 0;
      drawer.querySelectorAll('.add-cat').forEach(cat => {
        let catVisible = 0;
        cat.querySelectorAll('button[data-add]').forEach(btn => {
          const hay = ((btn.textContent || '') + ' ' + (btn.dataset.kw || '')).toLowerCase();
          const hit = !query || hay.indexOf(query) >= 0;
          btn.hidden = !hit;
          if (hit) catVisible++;
        });
        cat.hidden = catVisible === 0;
        visible += catVisible;
      });
      if (this.els.addEmpty) this.els.addEmpty.hidden = visible > 0;
    },

    // 文档面板自身的开关 / 当前展示节点独立持久化（与左侧方块样式面板、画布选择解耦）
    _loadPanelState() {
      this.panelClosed = false;
      this.pinNodeId = null;
      try {
        const raw = localStorage.getItem('skw_doc_panel_v1');
        if (raw) {
          const st = JSON.parse(raw);
          this.panelClosed = !!st.closed;
          this.pinNodeId = st.nodeId || null;
        }
      } catch (e) { /* ignore */ }
    },

    _savePanelState() {
      try {
        localStorage.setItem('skw_doc_panel_v1', JSON.stringify({ closed: !!this.panelClosed, nodeId: this.pinNodeId || null }));
      } catch (e) { /* ignore */ }
    },

    // 只关闭右侧文档面板：不动左侧方块样式面板、不动画布选中、不动左侧添加块面板
    closePanel() {
      this.panelClosed = true;
      this._savePanelState();
      this.exitMax();
      if (SKW.TopDock) SKW.TopDock.closeAll();
      this.toggleAddDrawer(false);
      this.render();
    },

    // 放大 / 缩小右侧文档面板（只切 class，不动左右分栏的宽度、选中等状态）
    toggleMax(force) {
      const p = this.els.panel;
      const on = force === undefined ? !p.classList.contains('doc-max') : !!force;
      p.classList.toggle('doc-max', on);
      document.body.classList.toggle('doc-maximized', on);
      this._saveMaxState(on);
      this._syncMaxUI();
      if (SKW.Canvas && SKW.Canvas.renderLinks) SKW.Canvas.renderLinks();
      return on;
    },

    exitMax() {
      const p = this.els.panel;
      if (!p.classList.contains('doc-max') && !document.body.classList.contains('doc-maximized')) return;
      p.classList.remove('doc-max');
      document.body.classList.remove('doc-maximized');
      this._saveMaxState(false);
      this._syncMaxUI();
    },

    // 放大状态持久化：刷新后仍保持放大（面板关闭时 exitMax 自动清掉）
    _saveMaxState(on) {
      try { localStorage.setItem('skw_doc_max_v1', on ? '1' : '0'); } catch (e) { /* ignore */ }
    },

    _restoreMax() {
      try {
        if (localStorage.getItem('skw_doc_max_v1') !== '1') return;
      } catch (e) { return; }
      if (this.panelClosed) return;
      const p = this.els.panel;
      if (!p) return;
      p.classList.add('doc-max');
      document.body.classList.add('doc-maximized');
      this._syncMaxUI();
    },

    _syncMaxUI() {
      const p = this.els.panel;
      const on = p.classList.contains('doc-max');
      if (on) {
        const ws = document.getElementById('workspace');
        const top = ws ? ws.getBoundingClientRect().top : 48;
        p.style.top = Math.max(0, Math.round(top)) + 'px';
      } else if (p.style.top) {
        p.style.top = '';
      }
      const b = this.els.maxBtn || document.getElementById('btn-doc-max');
      if (b) {
        b.textContent = on ? '⤡' : '⤢';
        b.title = on ? '缩小（回到左右分栏）' : '放大展开文档';
        b.setAttribute('aria-label', b.title);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      if (!on) this._positionEdgeToggle(!p.classList.contains('closed'));
    },

    // 折叠把手贴在面板左缝（面板收起时贴窗口最右边）
    _positionEdgeToggle(open) {
      const b = document.getElementById('doc-edge-toggle');
      if (!b) return;
      const w = (open && this.els.panel && !this.els.panel.classList.contains('closed')) ? Math.round(this.els.panel.getBoundingClientRect().width) : 0;
      b.style.right = w + 'px';
      b.textContent = open ? '›' : '‹';
      b.title = open ? '收起文档面板' : '展开文档面板';
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
    },

    getNode() {
      const id = SKW.app.selectedNodeId;
      if (id) {
        const n = SKW.Store.state.nodes.find(n => n.id === id);
        if (n) return n;
      }
      // 画布未选中时，继续展示上次在文档面板里打开的节点（面板开关独立于画布选择）
      if (this.pinNodeId) {
        const pinned = (SKW.Store.state.nodes || []).find(n => n.id === this.pinNodeId);
        if (pinned) return pinned;
        this.pinNodeId = null;
        this._savePanelState();
      }
      // no node selected: show the active Flow workspace's own document
      const s = SKW.Store.state;
      const ws = (s.workspaces || []).find(w => w.id === s.activeWorkspaceId);
      if (ws && ws.doc && Array.isArray(ws.doc.doc_blocks) && ws.doc.doc_blocks.length) return ws.doc;
      return null;
    },

    // 摘要（仅取「概括」块内容，截断），显示在标题下方
    summaryText(node) {
      if (!node) return '';
      if (SKW.FlowMap && SKW.FlowMap.extractSummary) return SKW.FlowMap.extractSummary(node, 140);
      return String(node.summary || '').replace(/\s+/g, ' ').trim();
    },

    renderSummary(node) {
      const el = document.getElementById('doc-summary');
      const txt = document.getElementById('doc-summary-text');
      if (!el || !txt || !node) return;
      const s = this.summaryText(node);
      el.hidden = !s;
      txt.textContent = s || '';
      if (node.summary !== s) node.summary = s;
      if (node.id) {
        const cardSum = document.querySelector('.node-card[data-node-id="' + node.id + '"] .node-summary');
        if (cardSum) {
          const short = SKW.FlowMap && SKW.FlowMap.summaryOf ? SKW.FlowMap.summaryOf(node) : s;
          cardSum.textContent = short;
          cardSum.hidden = !short;
        }
      }
    },

    // keep the canvas usable when the file tree is open: panel can't eat the whole viewport
    maxWidth() {
      const tree = document.getElementById('file-tree');
      const treeW = tree && !tree.classList.contains('collapsed') ? tree.getBoundingClientRect().width : 0;
      return Math.max(340, Math.min(960, window.innerWidth - treeW - 300));
    },

    schedule() { SKW.app.persist(); },

    runCleanups() {
      this.cleanups.forEach(fn => { try { fn(); } catch (e) { /* ignore */ } });
      this.cleanups = [];
    },

    render() {
      const node = this.getNode();
      this._refreshAddTarget((this.panelClosed || !node) ? null : node);
      if (SKW.FlowMap && SKW.FlowMap.refreshTarget) SKW.FlowMap.refreshTarget();
      if (this._mediaEditId && !((node && node.doc_blocks) || []).some(b => b.id === this._mediaEditId)) this._mediaEditId = null;
      const panel = this.els.panel;
      const resizer = this.els.resizer;
      const flowHost = document.getElementById('flow-content');
      if (flowHost) { flowHost.hidden = true; flowHost.innerHTML = ''; }
      if (SKW.FlowView) SKW.FlowView.currentId = null;
      if (this.panelClosed || !node) {
        this.runCleanups();
        // 文档面板被动关闭（例如 Delete 删掉当前选中节点后没有可显示文档）只收文档相关工具（添加块 / 文本工具栏），
        // 保留 Flow 画布自己的「添加流程」停靠条，否则按一下 Delete 顶部添加流程就消失
        if (SKW.TopDock) (SKW.TopDock.closeDocTools ? SKW.TopDock.closeDocTools() : SKW.TopDock.closeAll());
        panel.classList.add('closed');
        resizer.classList.add('closed');
        this.exitMax();
        this._positionEdgeToggle(false);
        this.els.content.hidden = true;
        this.els.empty.hidden = false;
        this._savePanelState();
        return;
      }
      // 记录当前展示的节点（刷新后仍能独立恢复右侧文档，不依赖画布选中）
      if (node.id && (SKW.Store.state.nodes || []).some(n => n.id === node.id) && this.pinNodeId !== node.id) {
        this.pinNodeId = node.id;
        this._savePanelState();
      }
      panel.classList.remove('closed');
      resizer.classList.remove('closed');
      this._positionEdgeToggle(true);
      this.els.empty.hidden = true;
      this.els.content.hidden = false;
      if (document.activeElement !== this.els.title) this.els.title.value = node.title || '';
      this.renderSummary(node);

      this.runCleanups();
      if (SKW.RichBlocks && SKW.RichBlocks.onDocRender) SKW.RichBlocks.onDocRender();
      if (SKW.RichText && SKW.RichText.onDocRender) SKW.RichText.onDocRender();
      this._boundFormulas = [];
      this._headingNums = this.computeHeadingNumbers(node.doc_blocks || []);
      this.els.blocks.innerHTML = '';
      (node.doc_blocks || []).forEach(block => {
        const el = this.renderBlock(block);
        this.els.blocks.appendChild(el);
      });

      const widgetCount = (node.doc_blocks || []).filter(b => b.type === 'widget').length;
      const vizCount = (node.doc_blocks || []).filter(b => b.type === 'viz').length;
      const embedCount = (node.doc_blocks || []).filter(b => b.type === 'flowembed' || b.type === 'minichart').length;
      const st = SKW.Store.state;
      const aws = (st.workspaces || []).find(w => w.id === st.activeWorkspaceId);
      const isWsDoc = aws && node === aws.doc;
      this.els.meta.textContent = (aws ? 'Flow：' + aws.name + (isWsDoc ? ' · 关联文档' : ' · 节点「' + (node.title || '') + '」') + ' · ' : '') +
        (node.doc_blocks || []).length + ' 个块 · ' + (widgetCount + vizCount) + ' 个可交互块' +
        (embedCount ? ' · ' + embedCount + ' 个嵌入块' : '') + ' · 本地自动保存';
      this.renderFoot(node);
      this.els.blocks.scrollTop = 0;
    },

    renderFoot(node) {
      let html = '';
      if (node.sources && node.sources.length) {
        html += '<div class="doc-sources"><b>来源</b> ' + node.sources.map(s => U.esc(s)).join(' · ') + '</div>';
      }
      html += '<div class="doc-saved-note">数据模型：node.map / links / doc_blocks / widget.params · 本地 localStorage + data/state.json</div>';
      this.els.foot.innerHTML = html;
    },

    selectBlock(id) {
      this.selectedBlockId = id;
      this.els.blocks.querySelectorAll('.block').forEach(el => {
        el.classList.toggle('selected', el.dataset.blockId === id);
      });
    },

    closeAllBlockMenus() {
      if (!this.els.blocks) return;
      this.els.blocks.querySelectorAll('.block-menu-wrap').forEach(w => {
        const m = w.querySelector('.block-menu');
        if (m) m.hidden = true;
        const b = w.querySelector('.block-menu-btn');
        if (b) b.setAttribute('aria-expanded', 'false');
      });
    },

    blockMenu(block) {
      const wrap = document.createElement('div');
      wrap.className = 'block-menu-wrap';
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'block-menu-btn';
      trigger.title = '块操作';
      trigger.setAttribute('aria-label', '块操作');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.textContent = '⋯';
      const menu = document.createElement('div');
      menu.className = 'block-menu';
      menu.hidden = true;
      const items = [['up', '上移'], ['down', '下移'], ['copy', '复制']];
      if (block.type === 'quote') items.push(['copyMdQuote', '复制为 Markdown 引用']);
      if (block.type === 'formula') items.push(['copyLatex', '复制 LaTeX'], ['copyRendered', '复制公式']);
      items.push(['fold', block.collapsed ? '展开' : '折叠']);
      if (block.type === 'code') items.push(['settings', '设置']);
      items.push(['del', '删除']);
      items.forEach(([act, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.act = act;
        b.textContent = label;
        if (act === 'del') b.className = 'danger';
        menu.appendChild(b);
      });
      trigger.addEventListener('click', e => {
        e.stopPropagation();
        const wasHidden = menu.hidden;
        this.closeAllBlockMenus();
        menu.hidden = !wasHidden;
        trigger.setAttribute('aria-expanded', wasHidden ? 'true' : 'false');
      });
      menu.addEventListener('click', e => {
        const btn = e.target.closest('button[data-act]');
        if (!btn) return;
        e.stopPropagation();
        menu.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        this.onBlockAction(btn.dataset.act, block.id);
      });
      const onDocDown = e => {
        if (!wrap.contains(e.target)) {
          menu.hidden = true;
          trigger.setAttribute('aria-expanded', 'false');
        }
      };
      document.addEventListener('pointerdown', onDocDown);
      this.cleanups.push(() => document.removeEventListener('pointerdown', onDocDown));
      wrap.append(trigger, menu);
      return wrap;
    },

    // 折叠块：先把当前块高度收回到 0，再落状态重渲染（避免直接重绘硬切）
    _foldCollapseAnimate(blockId, done) {
      const el = this.els.blocks && this.els.blocks.querySelector('.block[data-block-id="' + blockId + '"]');
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!el || reduce) { done(); return; }
      const h = el.getBoundingClientRect().height;
      el.style.boxSizing = 'border-box';
      el.style.overflow = 'hidden';
      el.style.height = h + 'px';
      el.style.transition = 'height 205ms cubic-bezier(.22,.61,.36,1), opacity 180ms ease, margin 205ms cubic-bezier(.22,.61,.36,1)';
      void el.offsetHeight;
      el.style.height = '0px';
      el.style.opacity = '0';
      el.style.marginTop = '0px';
      el.style.marginBottom = '0px';
      setTimeout(done, 210);
    },

    wrapBlock(block, bodyEl, typeLabel) {
      const wrap = document.createElement('div');
      wrap.className = 'block block-' + block.type + (this.selectedBlockId === block.id ? ' selected' : '');
      wrap.dataset.blockId = block.id;
      wrap.dataset.blockType = block.type;
      const fxFold = this._foldBlockId === block.id;
      if (fxFold) this._foldBlockId = null;
      if (this._unfoldBlockId === block.id) {
        wrap.classList.add('fx-unfold');
        this._unfoldBlockId = null;
      }
      if (typeLabel) {
        const tag = document.createElement('span');
        tag.className = 'block-tag';
        tag.textContent = typeLabel;
        wrap.appendChild(tag);
      }
      // 非代码块：通用折叠（折叠后只留一条占位，点开恢复）
      if (block.type !== 'code' && block.collapsed) {
        wrap.classList.add('is-collapsed');
        bodyEl.hidden = true;
        const stub = document.createElement('button');
        stub.type = 'button';
        stub.className = 'block-fold-stub' + (fxFold ? ' fx-fold' : '');
        stub.textContent = '已折叠 · 点击展开';
        stub.addEventListener('click', e => {
          e.stopPropagation();
          this._unfoldBlockId = block.id;
          block.collapsed = false;
          this.render();
          this.schedule();
        });
        wrap.appendChild(stub);
      }
      wrap.appendChild(bodyEl);
      if (SKW.BlockDrag && SKW.BlockDrag.makeHandle) wrap.appendChild(SKW.BlockDrag.makeHandle(block));
      wrap.appendChild(this.blockMenu(block));
      wrap.addEventListener('pointerdown', e => {
        if (e.target.closest && e.target.closest('button, input, textarea, select, .resize-handle')) return;
        this.selectBlock(block.id);
      });
      return wrap;
    },

    renderBlock(block) {
      switch (block.type) {
        case 'heading': return this.renderHeading(block);
        case 'formula': return this.renderFormula(block);
        case 'code': return this.renderCode(block);
        case 'media': return this.renderMedia(block);
        case 'compare': return this.renderCompare(block);
        case 'table': return this.renderTable(block);
        case 'quote': return this.renderQuote(block);
        case 'widget': return this.renderWidget(block);
        case 'viz': return this.renderViz(block);
        case 'flowembed': return this.renderFlowEmbed(block);
        case 'minichart': return this.renderMiniChart(block);
        case 'summary': return this.renderSummaryBlock(block);
        case 'paragraph':
        default: return this.renderParagraph(block);
      }
    },

    fillRichText(el, text) {
      el.innerHTML = '';
      const parts = String(text == null ? '' : text).split(/(\$[^$\n]+\$)/g);
      parts.forEach(part => {
        if (!part) return;
        if (/^\$[^$]+\$$/.test(part) && window.katex) {
          const span = document.createElement('span');
          span.className = 'math-inline';
          span.contentEditable = 'false';
          const latex = part.slice(1, -1);
          span.dataset.latex = latex;
          try {
            window.katex.render(latex, span, { throwOnError: false, strict: 'ignore', trust: false });
          } catch (e) { span.textContent = part; }
          el.appendChild(span);
        } else {
          el.appendChild(document.createTextNode(part));
        }
      });
    },

    serializeRichText(el) {
      let out = '';
      const walk = n => {
        if (n.nodeType === 3) { out += n.nodeValue; return; }
        if (n.nodeType !== 1) return;
        if (n.classList && n.classList.contains('math-inline')) {
          out += '$' + (n.dataset.latex || '') + '$';
          return;
        }
        if (n.tagName === 'BR') { out += '\n'; return; }
        if (n.tagName === 'DIV' || n.tagName === 'P') {
          if (out && !out.endsWith('\n')) out += '\n';
          Array.from(n.childNodes).forEach(walk);
          return;
        }
        Array.from(n.childNodes).forEach(walk);
      };
      Array.from(el.childNodes).forEach(walk);
      return out.replace(/\u00a0/g, ' ');
    },

    renderParagraph(block) {
      const el = document.createElement('div');
      el.className = 'editable paragraph';
      el.contentEditable = 'true';
      el.spellcheck = false;
      el.dataset.placeholder = '输入段落，可用 $x^2$ 写行内公式…';
      if (SKW.RichText && SKW.RichText.mount) {
        SKW.RichText.mount(el, block, { onChange: () => this.schedule() });
        return this.wrapBlock(block, el, '');
      }
      this.fillRichText(el, block.text || '');
      el.addEventListener('input', () => {
        block.text = this.serializeRichText(el);
        this.schedule();
      });
      return this.wrapBlock(block, el, '');
    },

    // 概括块（Summary）：只有此块内容进入 Flow 节点卡片摘要区
    renderSummaryBlock(block) {
      const el = document.createElement('div');
      el.className = 'summary-block';
      const ta = document.createElement('textarea');
      ta.className = 'summary-input';
      ta.spellcheck = false;
      ta.rows = 2;
      ta.placeholder = '写一句概括，显示在 Flow 节点卡片上…';
      ta.value = block.text || '';
      const fit = () => {
        ta.style.height = 'auto';
        ta.style.height = Math.min(240, Math.max(44, ta.scrollHeight)) + 'px';
      };
      const sync = () => {
        const node = this.getNode();
        if (!node) return;
        this.renderSummary(node);
        if (SKW.Canvas && SKW.Canvas.renderAll) SKW.Canvas.renderAll();
        SKW.app.persist();
      };
      let timer = null;
      ta.addEventListener('input', () => {
        block.text = ta.value;
        fit();
        clearTimeout(timer);
        timer = setTimeout(() => { timer = null; sync(); }, 140);
      });
      ta.addEventListener('blur', () => {
        if (timer) { clearTimeout(timer); timer = null; sync(); }
      });
      el.appendChild(ta);
      const wrap = this.wrapBlock(block, el, '');
      fit();
      return wrap;
    },

    // 标题自动编号：simple 按出现顺序 1. 2. 3.；outline 按 H1–H4 层级 1 / 1.1 / 1.1.1
    computeHeadingNumbers(blocks) {
      const nums = {};
      let simple = 0;
      const oc = [0, 0, 0, 0];
      (blocks || []).forEach(b => {
        if (!b || b.type !== 'heading') return;
        const mode = b.numbering || 'off';
        if (mode === 'off') return;
        if (mode === 'simple') { simple++; nums[b.id] = simple + '.'; return; }
        const lv = Math.max(0, Math.min(3, (Number(b.level) || 3) - 1));
        oc[lv]++;
        for (let i = lv + 1; i < 4; i++) oc[i] = 0;
        const parts = oc.slice(0, lv + 1).filter((n, i) => n > 0 || i === lv);
        nums[b.id] = parts.join('.');
      });
      return nums;
    },

    refreshHeadingNumbers() {
      const node = this.getNode();
      if (!node) return;
      const nums = this.computeHeadingNumbers(node.doc_blocks || []);
      this._headingNums = nums;
      if (SKW.RichBlocks && SKW.RichBlocks.setNumber) {
        this.els.blocks.querySelectorAll('.block-heading').forEach(w => {
          const el = w.querySelector('.hd-wrap');
          if (el) SKW.RichBlocks.setNumber(el, nums[w.dataset.blockId] || '');
        });
      }
    },

    renderHeading(block) {
      if (SKW.RichBlocks && SKW.RichBlocks.renderHeading) {
        const el = SKW.RichBlocks.renderHeading(block, {
          getNumber: id => (this._headingNums || {})[id] || '',
          onChange: () => this.schedule(),
          onStructure: () => { this.refreshHeadingNumbers(); this.schedule(); }
        });
        return this.wrapBlock(block, el, '');
      }
      const el = document.createElement('div');
      el.className = 'editable heading heading-' + (block.level || 3);
      el.contentEditable = 'true';
      el.spellcheck = false;
      el.dataset.placeholder = '小标题';
      el.textContent = block.text || '';
      el.addEventListener('input', () => {
        block.text = el.innerText;
        this.schedule();
      });
      return this.wrapBlock(block, el, '');
    },

    renderQuote(block) {
      if (SKW.RichBlocks && SKW.RichBlocks.renderQuote) {
        const el = SKW.RichBlocks.renderQuote(block, {
          onChange: () => this.schedule()
        });
        return this.wrapBlock(block, el, '');
      }
      const el = document.createElement('blockquote');
      el.className = 'editable quote';
      el.contentEditable = 'true';
      el.spellcheck = false;
      el.dataset.placeholder = '引用 / 工程经验…';
      this.fillRichText(el, block.text || '');
      el.addEventListener('input', () => {
        block.text = this.serializeRichText(el);
        this.schedule();
      });
      return this.wrapBlock(block, el, '');
    },

    renderMath(latex, target) {
      target.innerHTML = '';
      if (!window.katex) { target.textContent = latex || ''; return; }
      try {
        window.katex.render(String(latex || ''), target, {
          displayMode: true, throwOnError: false, strict: 'ignore', trust: false
        });
      } catch (e) {
        target.textContent = '公式解析失败：' + e.message;
      }
    },

    // 公式源码清洗/修复统一入口：Unicode °/∘/π 规范成 LaTeX；扁平网页文字按 MathClip 还原
    _formulaTex(raw) {
      const s = String(raw == null ? '' : raw);
      return (SKW.MathClip && SKW.MathClip.repairTex) ? SKW.MathClip.repairTex(s) : s;
    },

    _applyBind(block, tex) {
      let s = String(tex == null ? '' : tex);
      if (!block.bind) return s;
      const node = this.getNode();
      if (!node) return s;
      const wb = (node.doc_blocks || []).find(b => b.id === block.bind && b.type === 'widget');
      if (!wb || !SKW.Widgets || !SKW.Widgets.liveValues) return s;
      const vals = SKW.Widgets.liveValues(wb) || {};
      return s.replace(/\{\{\s*([a-zA-Z_][\w]*)\s*\}\}/g, (m, k) => (vals[k] != null ? String(vals[k]) : m));
    },

    formulaLatex(block) {
      return this._formulaTex(this._applyBind(block, block.latex));
    },

    refreshBindings(widgetId) {
      (this._boundFormulas || []).forEach(ref => {
        if (ref.block.bind === widgetId) { try { ref.refresh(); } catch (e) { /* ignore */ } }
      });
    },

    copyText(text) {
      const t = String(text == null ? '' : text);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(t).then(() => true).catch(() => this._copyFallback(t));
      }
      return Promise.resolve(this._copyFallback(t));
    },

    _copyFallback(t) {
      try {
        const tmp = document.createElement('textarea');
        tmp.value = t;
        tmp.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.body.appendChild(tmp);
        tmp.select();
        const ok = document.execCommand('copy');
        tmp.remove();
        return !!ok;
      } catch (e) { return false; }
    },

    // 复制渲染后的公式：离屏渲染取 katex-html 可见文本，失败回退 LaTeX
    copyRenderedFormula(block, latexOverride) {
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none;';
      document.body.appendChild(host);
      this.renderMath(latexOverride != null ? this._formulaTex(this._applyBind(block, latexOverride)) : this.formulaLatex(block), host);
      const html = host.querySelector('.katex-html');
      let text = html ? (html.textContent || '') : (host.textContent || '');
      host.remove();
      text = text.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim() || String(latexOverride != null ? latexOverride : block.latex || '');
      return this.copyText(text);
    },

    renderFormula(block) {
      // 展示态：只有渲染后的公式；双击进入编辑态（源码 + 实时预览）
      const box = document.createElement('div');
      box.className = 'formula-box';

      const renderEl = document.createElement('div');
      renderEl.className = 'formula-render';
      renderEl.title = '双击编辑公式';

      // 网页复制来的渲染文字（LaTeX 已丢）提示：双击进编辑，从 DeepSeek 重新粘贴会自动还原
      const warnEl = document.createElement('div');
      warnEl.className = 'formula-warn';
      warnEl.hidden = true;
      warnEl.textContent = '⚠ 这段是网页渲染后的公式文字（LaTeX 分式/上下标已丢）。双击进入编辑，重新从 DeepSeek 复制公式粘贴，会自动还原 LaTeX。';

      const editor = document.createElement('div');
      editor.className = 'formula-editor';
      editor.hidden = true;

      const ta = document.createElement('textarea');
      ta.className = 'formula-src';
      ta.spellcheck = false;
      ta.wrap = 'off';
      ta.rows = 2;
      ta.placeholder = '输入 LaTeX（支持多行，Shift+Enter 换行）';
      ta.value = block.latex || '';
      if (SKW.MathClip && SKW.MathClip.bindTexPaste) SKW.MathClip.bindTexPaste(ta);

      const preview = document.createElement('div');
      preview.className = 'formula-preview';

      const bar = document.createElement('div');
      bar.className = 'formula-edit-bar';
      const hint = document.createElement('span');
      hint.className = 'formula-edit-hint';
      hint.textContent = 'Enter 保存 · Shift+Enter 换行 · Esc 取消';

      const mkBtn = (text, title, cls) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'formula-ebtn' + (cls ? ' ' + cls : '');
        b.textContent = text;
        if (title) b.title = title;
        // 不抢焦点，避免点按钮触发 textarea blur
        b.addEventListener('pointerdown', e => e.preventDefault());
        return b;
      };

      // 对齐（左 / 中 / 右）
      const alignWrap = document.createElement('div');
      alignWrap.className = 'formula-align';
      const alignBtns = [];
      [['left', '左'], ['center', '中'], ['right', '右']].forEach(([val, lab]) => {
        const b = mkBtn(lab, '公式对齐：' + lab, 'formula-align-btn');
        b.dataset.align = val;
        b.addEventListener('click', () => {
          block.align = val;
          applyAlign();
          this.schedule();
        });
        alignBtns.push(b);
        alignWrap.appendChild(b);
      });
      bar.appendChild(alignWrap);

      // 绑定滑块：仅当本节点确有 widget 块时才出现（没有就完全不显示下拉）
      const node = this.getNode();
      const widgets = node ? (node.doc_blocks || []).filter(b => b.type === 'widget') : [];
      let bindSel = null;
      if (widgets.length) {
        bindSel = document.createElement('select');
        bindSel.className = 'formula-bind';
        bindSel.title = '随滑块块参数实时联动（公式里用 {{key}} 占位，如 {{wmax}}）';
        const oNone = document.createElement('option');
        oNone.value = ''; oNone.textContent = '不联动';
        bindSel.appendChild(oNone);
        widgets.forEach(wb => {
          const o = document.createElement('option');
          o.value = wb.id;
          o.textContent = '联动：' + (wb.title || wb.kind);
          bindSel.appendChild(o);
        });
        if (block.bind && widgets.some(w => w.id === block.bind)) bindSel.value = block.bind;
        else { block.bind = null; bindSel.value = ''; }
        bar.appendChild(bindSel);
      } else {
        block.bind = null;
      }

      const btnCopyTex = mkBtn('复制 LaTeX', '复制 LaTeX 源码');
      const btnCopyRender = mkBtn('复制公式', '复制渲染后的公式文本');
      const btnCancel = mkBtn('取消', '取消 (Esc)');
      const btnSave = mkBtn('保存', '保存 (Enter)', 'primary');
      bar.append(hint, btnCopyTex, btnCopyRender, btnCancel, btnSave);
      editor.append(ta, preview, bar);
      box.append(renderEl, warnEl, editor);

      let editing = false;
      let working = String(block.latex || '');
      let origLatex = working;
      let origBind = block.bind || null;

      const refresh = () => {
        const tex = this._formulaTex(this._applyBind(block, editing ? working : block.latex));
        this.renderMath(tex, renderEl);
        warnEl.hidden = editing || !(SKW.MathClip && SKW.MathClip.looksFlattened(tex));
      };

      const applyAlign = () => {
        const a = block.align === 'left' || block.align === 'right' ? block.align : 'center';
        box.dataset.align = a;
        renderEl.dataset.align = a;
        preview.dataset.align = a;
        alignBtns.forEach(b => b.classList.toggle('active', b.dataset.align === a));
      };

      const renderPreview = () => {
        preview.innerHTML = '';
        if (!String(working || '').trim()) {
          const ph = document.createElement('span');
          ph.className = 'formula-empty-hint';
          ph.textContent = '实时预览';
          preview.appendChild(ph);
          return;
        }
        this.renderMath(this._formulaTex(this._applyBind(block, working)), preview);
      };

      const autoGrow = () => {
        ta.style.height = 'auto';
        ta.style.height = Math.min(Math.max(ta.scrollHeight, 56), 220) + 'px';
      };

      const enterEdit = () => {
        if (editing) return;
        editing = true;
        // 编辑框里直接显示修复后的源码（旧的扁平公式文字会自动还原成分式/^{\circ}），保存即落盘
        working = this._formulaTex(block.latex);
        origLatex = working;
        origBind = block.bind || null;
        ta.value = working;
        box.classList.add('is-editing');
        renderEl.hidden = true;
        editor.hidden = false;
        applyAlign();
        renderPreview();
        autoGrow();
        this.selectBlock(block.id);
        ta.focus();
        try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { /* ignore */ }
      };

      const exitEdit = () => {
        editing = false;
        box.classList.remove('is-editing');
        editor.hidden = true;
        renderEl.hidden = false;
        // 退出编辑即回到干净展示态：不保留选中框
        this.selectBlock(null);
        refresh();
      };

      const save = () => {
        if (!editing) return;
        block.latex = this._formulaTex(ta.value);
        block.bind = origBind;
        working = block.latex;
        origLatex = working;
        if (block.bind && !(this._boundFormulas || []).some(r => r.block === block)) {
          this._boundFormulas = this._boundFormulas || [];
          this._boundFormulas.push({ block, refresh });
        }
        exitEdit();
        this.schedule();
      };

      const cancel = () => {
        if (!editing) return;
        block.bind = origBind;
        if (bindSel) bindSel.value = block.bind || '';
        working = origLatex;
        ta.value = origLatex;
        exitEdit();
      };

      applyAlign();
      refresh();
      if (block.bind) this._boundFormulas.push({ block, refresh });

      if (bindSel) {
        bindSel.addEventListener('change', () => {
          block.bind = bindSel.value || null;
          if (block.bind) {
            const wb = widgets.find(w => w.id === block.bind);
            const tpl = wb && SKW.Widgets && SKW.Widgets.liveTemplate ? SKW.Widgets.liveTemplate(wb.kind) : '';
            if (tpl && !/\{\{/.test(working || '')) {
              working = tpl;
              ta.value = tpl;
              renderPreview();
              autoGrow();
            }
            if (!(this._boundFormulas || []).some(r => r.block === block)) {
              this._boundFormulas = this._boundFormulas || [];
              this._boundFormulas.push({ block, refresh });
            }
          }
          refresh();
        });
      }

      // 双击进入编辑（编辑态内不拦截选字双击）
      box.addEventListener('dblclick', e => {
        if (editing) return;
        if (e.target.closest && e.target.closest('.formula-edit-bar, .block-menu-wrap')) return;
        e.preventDefault();
        enterEdit();
      });

      ta.addEventListener('input', () => {
        working = ta.value;
        autoGrow();
        renderPreview();
      });

      ta.addEventListener('keydown', e => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          cancel();
        } else if (e.key === 'Enter') {
          if (e.ctrlKey || e.metaKey || (!e.shiftKey && !e.altKey)) {
            e.preventDefault();
            save();
          }
          // Shift+Enter：默认换行
        }
      });

      ta.addEventListener('blur', e => {
        if (!editing) return;
        const rt = e.relatedTarget;
        if (rt && editor.contains(rt)) return;
        save();
      });

      btnSave.addEventListener('click', () => save());
      btnCancel.addEventListener('click', () => cancel());
      btnCopyTex.addEventListener('click', () => {
        const src = editing ? ta.value : (block.latex || '');
        this.copyText(src).then(ok => { if (SKW.app && SKW.app.toast) SKW.app.toast(ok ? '已复制 LaTeX 源码' : '复制失败'); });
      });
      btnCopyRender.addEventListener('click', () => {
        const tex = editing ? working : null;
        this.copyRenderedFormula(block, tex).then(ok => { if (SKW.app && SKW.app.toast) SKW.app.toast(ok ? '已复制渲染公式' : '复制失败'); });
      });

      return this.wrapBlock(block, box, '');
    },

    highlight(code, lang) {
      if (SKW.CodeLang) {
        const r = SKW.CodeLang.resolve(code, lang);
        return SKW.CodeLang.highlightHtml(code, r.lang);
      }
      return U.esc(String(code == null ? '' : code));
    },

    renderCode(block) {
      const CL = SKW.CodeLang;
      const MAX_OPEN_H = 440;      // 展开时最大高度，超出内部滚动
      const MAX_COLLAPSED_H = 92;  // 折叠时只露几行
      const MAX_HL_CHARS = 120000; // 超长内容跳过高亮，防卡

      const box = document.createElement('div');
      box.className = 'code-box';

      // ---------- 头部：语言下拉 + 自动标签 + 复制 / 折叠 ----------
      const head = document.createElement('div');
      head.className = 'code-head';
      const langWrap = document.createElement('div');
      langWrap.className = 'code-lang-wrap';
      const sel = document.createElement('select');
      sel.className = 'code-lang-select';
      sel.title = '语言（手动选择覆盖自动识别）';
      sel.setAttribute('aria-label', '代码语言');
      (CL ? CL.LIST : [['auto', '自动识别'], ['plaintext', '纯文本']]).forEach(pair => {
        const o = document.createElement('option');
        o.value = pair[0];
        o.textContent = pair[1];
        sel.appendChild(o);
      });
      let langVal = CL ? CL.normalize(block.language) : 'auto';
      if (!Array.prototype.some.call(sel.options, o => o.value === langVal)) {
        const o = document.createElement('option');
        o.value = langVal;
        o.textContent = CL ? CL.label(langVal) : langVal;
        sel.appendChild(o);
      }
      sel.value = langVal;
      let resolved = CL ? CL.resolve(block.code || '', langVal) : { lang: 'plaintext', auto: false };
      const autoTag = document.createElement('span');
      autoTag.className = 'code-auto-tag';
      const updateTag = () => {
        if (langVal === 'auto') {
          autoTag.hidden = false;
          autoTag.textContent = '自动 · ' + (CL ? CL.label(resolved.lang) : '纯文本');
        } else {
          autoTag.hidden = true;
          autoTag.textContent = '';
        }
      };
      langWrap.append(sel, autoTag);
      const headActions = document.createElement('div');
      headActions.className = 'code-actions';
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'block-mini-btn';
      copyBtn.textContent = '复制';
      copyBtn.title = '复制原始代码（不改写内容）';
      const foldBtn = document.createElement('button');
      foldBtn.type = 'button';
      foldBtn.className = 'block-mini-btn';
      foldBtn.textContent = block.collapsed ? '展开' : '折叠';
      headActions.append(copyBtn, foldBtn);
      head.append(langWrap, headActions);

      // ---------- 设置条（块菜单 → 设置；仅代码块） ----------
      const settings = document.createElement('div');
      settings.className = 'code-settings';
      settings.hidden = !(this._openSettings && this._openSettings[block.id]);
      const lnLabel = document.createElement('label');
      lnLabel.className = 'code-setting';
      const lnCb = document.createElement('input');
      lnCb.type = 'checkbox';
      lnCb.checked = block.lineNumbers !== false;
      let showLn = block.lineNumbers !== false;
      lnLabel.append(lnCb, document.createTextNode(' 显示行号'));
      const setHint = document.createElement('span');
      setHint.className = 'code-setting-hint';
      setHint.textContent = '原样记录 · 不格式化 · 不执行';
      settings.append(lnLabel, setHint);

      // ---------- 编辑区：高亮层 + 行号 + 透明输入层 ----------
      const body = document.createElement('div');
      body.className = 'code-body' + (block.collapsed ? ' collapsed' : '');
      const editor = document.createElement('div');
      editor.className = 'code-editor';
      const gutter = document.createElement('div');
      gutter.className = 'code-gutter';
      gutter.setAttribute('aria-hidden', 'true');
      const gutterInner = document.createElement('div');
      gutterInner.className = 'code-gutter-inner';
      gutter.appendChild(gutterInner);
      const pre = document.createElement('pre');
      pre.className = 'code-pre';
      pre.setAttribute('aria-hidden', 'true');
      const codeEl = document.createElement('code');
      codeEl.className = 'hljs';
      pre.appendChild(codeEl);
      const ta = document.createElement('textarea');
      ta.className = 'code-input';
      ta.spellcheck = false;
      ta.wrap = 'off';
      ta.setAttribute('autocomplete', 'off');
      ta.setAttribute('autocapitalize', 'off');
      ta.setAttribute('autocorrect', 'off');
      ta.setAttribute('aria-label', '代码内容');
      ta.placeholder = '在此输入或直接粘贴任意代码 / 纯文本（原样保留，不自动运行）';
      ta.value = block.code || '';
      editor.append(gutter, pre, ta);

      const footer = document.createElement('button');
      footer.type = 'button';
      footer.className = 'code-expand-btn';
      body.append(editor, footer);
      box.append(head, settings, body);

      // 行号 / 高亮 / 尺寸 / 滚动同步
      const applyHighlight = () => {
        const text = ta.value;
        if (text.length > MAX_HL_CHARS) {
          codeEl.textContent = text;
        } else {
          const eff = langVal === 'auto' ? resolved.lang : langVal;
          const html = CL ? CL.highlightHtml(text, eff) : U.esc(text);
          codeEl.innerHTML = html + ((text === '' || /\n$/.test(text)) ? '\n ' : '');
        }
        const lines = text.split('\n').length;
        const digits = String(lines).length;
        box.style.setProperty('--ln-w', showLn ? (Math.max(2, digits) * 7.6 + 18) + 'px' : '0px');
        box.classList.toggle('ln-off', !showLn);
        if (showLn) {
          const nums = new Array(lines);
          for (let i = 0; i < lines; i++) nums[i] = i + 1;
          gutterInner.textContent = nums.join('\n');
        } else {
          gutterInner.textContent = '';
        }
      };

      const syncScroll = () => {
        pre.scrollTop = ta.scrollTop;
        pre.scrollLeft = ta.scrollLeft;
        gutter.scrollTop = ta.scrollTop;
      };

      const applySize = () => {
        const maxH = block.collapsed ? MAX_COLLAPSED_H : MAX_OPEN_H;
        const keepScroll = ta.scrollTop;
        ta.style.height = 'auto';
        const full = ta.scrollHeight;
        const h = Math.max(40, Math.min(full, maxH));
        ta.style.height = h + 'px';
        pre.style.height = h + 'px';
        gutter.style.height = h + 'px';
        editor.style.height = h + 'px';
        ta.scrollTop = keepScroll;
        body.classList.toggle('collapsed', !!block.collapsed);
        foldBtn.textContent = block.collapsed ? '展开' : '折叠';
        const lines = ta.value.split('\n').length;
        const longContent = lines > 8 || full > MAX_OPEN_H;
        footer.hidden = !longContent && !block.collapsed;
        footer.textContent = block.collapsed ? '展开全部 ▾' : '收起 ▴';
        syncScroll();
      };

      updateTag();
      applyHighlight();
      applySize();

      // ---------- 交互 ----------
      let hlTimer = null;
      const reHighlight = () => {
        if (langVal === 'auto' && CL) resolved = CL.resolve(ta.value, 'auto');
        updateTag();
        applyHighlight();
        applySize();
      };
      ta.addEventListener('input', () => {
        block.code = ta.value;
        this.schedule();
        applySize(); // 高度即时自适应
        if (hlTimer) clearTimeout(hlTimer);
        hlTimer = setTimeout(reHighlight, 140);
      });
      ta.addEventListener('scroll', syncScroll);
      ta.addEventListener('keydown', e => {
        // Tab 直接输入制表符，保留用户原文
        if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
          e.preventDefault();
          ta.setRangeText('\t', ta.selectionStart, ta.selectionEnd, 'end');
          block.code = ta.value;
          this.schedule();
          reHighlight();
        }
      });
      this.cleanups.push(() => { if (hlTimer) clearTimeout(hlTimer); });

      sel.addEventListener('change', () => {
        langVal = CL ? CL.normalize(sel.value) : 'plaintext';
        block.language = langVal;
        resolved = CL ? CL.resolve(ta.value, langVal) : { lang: langVal, auto: false };
        updateTag();
        applyHighlight();
        applySize();
        this.schedule();
      });
      lnCb.addEventListener('change', () => {
        showLn = lnCb.checked;
        block.lineNumbers = showLn;
        applyHighlight();
        applySize();
        this.schedule();
      });
      copyBtn.addEventListener('click', () => {
        const text = ta.value;
        const ok = () => { if (SKW.app && SKW.app.toast) SKW.app.toast('已复制代码'); };
        const fallback = () => {
          try {
            ta.focus();
            ta.select();
            document.execCommand('copy');
            ta.setSelectionRange(ta.value.length, ta.value.length);
            ok();
          } catch (err) { /* ignore */ }
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(ok, fallback);
        } else fallback();
      });
      const animateCodeFold = () => {
        const host = box.closest && box.closest('.block');
        if (!host) return;
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        host.classList.add('is-folding');
        setTimeout(() => host.classList.remove('is-folding'), 230);
      };
      foldBtn.addEventListener('click', () => {
        block.collapsed = !block.collapsed;
        animateCodeFold();
        applySize();
        this.schedule();
      });
      footer.addEventListener('click', () => {
        block.collapsed = !block.collapsed;
        animateCodeFold();
        applySize();
        this.schedule();
      });
      return this.wrapBlock(block, box, '');
    },

    // ---------- 统一媒体能力（图片 / GIF / 视频） ----------
    mediaKindOf(name, mime) {
      if (/^video\//.test(mime || '') || /\.(mp4|webm|mov|m4v|ogv|ogg|mkv)$/i.test(String(name || ''))) return 'video';
      if (/gif/i.test(mime || '') || /\.gif(\?|$)/i.test(String(name || ''))) return 'gif';
      return 'image';
    },

    ensureMediaBlock(block) {
      if (!block.align) block.align = 'center';
      if (!block.layout) block.layout = 'top';
      if (!block.freeSide) block.freeSide = 'left';
      if (block.radius == null) block.radius = 10;
      if (block.border == null) block.border = true;
      if (!block.video || typeof block.video !== 'object') block.video = { loop: false, muted: false, autoplay: false };
      if (!Array.isArray(block.notes)) block.notes = [];
      if (block.mediaType !== 'video' && /\.gif(\?|$)/i.test(block.src || '')) block.mediaType = 'gif';
      return block;
    },

    newMediaBlock(kind, src, name, extra) {
      const caption = String(name || '').replace(/\.[^.]+$/, '');
      return Object.assign({
        id: U.uid('b'), type: 'media', mediaType: kind, src: src || '',
        caption: caption, source: '', align: 'center', layout: 'top', freeSide: 'left', radius: 10, border: true,
        width: null, video: { loop: false, muted: false, autoplay: false },
        notes: [], linkedNodeId: null
      }, extra || {});
    },

    makeMediaEl(src, mediaType, caption, opts) {
      opts = opts || {};
      const resolved = src ? SKW.Store.resolveSrc(src) : '';
      if (!resolved) {
        const d = document.createElement('div');
        d.className = 'media-empty';
        d.textContent = '未选择媒体 —— 选择文件 / 拖拽到文档面板 / 粘贴图片 / 输入 URL，全部本地保存';
        return d;
      }
      if (mediaType === 'video') {
        const v = document.createElement('video');
        v.controls = true; v.preload = 'metadata'; v.playsInline = true; v.src = resolved;
        const vo = opts.video || {};
        v.loop = !!vo.loop; v.muted = !!vo.muted; v.autoplay = !!vo.autoplay;
        v.title = caption || '';
        v.dataset.mediaEl = '1';
        return v;
      }
      const img = document.createElement('img');
      img.src = resolved;
      img.alt = caption || '';
      img.loading = 'lazy';
      img.draggable = false;
      img.dataset.mediaEl = '1';
      return img;
    },

    openMediaDrawer(block) {
      this._mediaEditId = block.id;
      this._mdCollapsed = false;
      this._mdPos = null;
      this.selectBlock(block.id);
      this.render();
      const wrap = this.els.blocks.querySelector('.block[data-block-id="' + block.id + '"]');
      if (wrap && wrap.scrollIntoView) { try { wrap.scrollIntoView({ block: 'start' }); } catch (e) { /* ignore */ } }
    },

    closeMediaDrawer(block) {
      this._mediaEditId = null;
      this._mdCollapsed = false;
      this._mdPos = null;
      this.selectBlock(null);
      this.render();
      this.schedule();
      SKW.Canvas.renderAll();
    },

    renderMedia(block) {
      this.ensureMediaBlock(block);
      const editing = this._mediaEditId === block.id;
      const layout = block.layout || 'top';
      const fig = document.createElement('figure');
      fig.className = 'media-card layout-' + layout + ' align-' + (block.align || 'center')
        + (layout === 'free' && block.freeSide === 'right' ? ' free-right' : '')
        + (block.border === false ? ' no-border' : '')
        + (editing ? ' is-editing' : '')
        + (block.src ? '' : ' is-empty');
      fig.dataset.layout = layout;
      if (layout === 'free') fig.dataset.freeSide = block.freeSide === 'right' ? 'right' : 'left';
      fig.dataset.mediaId = block.id;
      fig.style.setProperty('--media-radius', (Number(block.radius) || 0) + 'px');
      if (block.width) fig.style.setProperty('--media-w', Math.max(60, Number(block.width)) + 'px');

      const layoutBox = document.createElement('div');
      layoutBox.className = 'media-layout';

      // ---------- 媒体本体（干净展示：只有媒体本身，不常显按钮/工具条） ----------
      const main = document.createElement('div');
      main.className = 'media-main';
      const mediaWrap = document.createElement('div');
      mediaWrap.className = 'media-wrap';
      mediaWrap.appendChild(this.makeMediaEl(block.src, block.mediaType, block.caption, { video: block.video }));
      if (block.mediaType === 'video') mediaWrap.classList.add('is-video');
      if (block.mediaType === 'video' && block.src) {
        // 原生 video 控件会吞掉双击事件：盖一层透明热区（底部让出控件条）接管双击/选中
        const dblLayer = document.createElement('div');
        dblLayer.className = 'media-dbl-layer';
        dblLayer.title = '双击打开媒体设置';
        mediaWrap.appendChild(dblLayer);
      }

      // 拖拽手柄：仅选中或编辑态出现，没文字也能改宽
      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'resize-handle';
      handle.title = '拖拽调整媒体宽度';
      handle.textContent = '⤡';
      main.append(mediaWrap, handle);

      const hooks = { setWidth: null };
      handle.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        const startX = e.clientX;
        const startW = main.getBoundingClientRect().width;
        const maxW = Math.max(200, Math.round((this.els.blocks.clientWidth || 520) - 44));
        const onMove = ev => {
          const w = U.clamp(Math.round(startW + (ev.clientX - startX)), 60, maxW);
          block.width = w;
          fig.style.setProperty('--media-w', w + 'px');
          if (hooks.setWidth) hooks.setWidth(w);
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          this.schedule();
          SKW.Canvas.renderAll();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      // 自由模式：拖动媒体到左/右半区即换边（配合尺寸手柄 / 滑块调整大小，刷新后保留）
      if (layout === 'free' && !editing) {
        main.classList.add('media-move-handle');
        let fdrag = null;
        main.addEventListener('pointerdown', e => {
          if (e.target.closest && e.target.closest('.resize-handle')) return;
          fdrag = { sx: e.clientX, sy: e.clientY, moved: false };
          const onMove = ev => {
            if (!fdrag) return;
            const dx = ev.clientX - fdrag.sx, dy = ev.clientY - fdrag.sy;
            if (!fdrag.moved && Math.hypot(dx, dy) < 8) return;
            fdrag.moved = true;
            fig.classList.add('is-dragging');
            main.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
            main.style.zIndex = '5';
          };
          const onUp = ev => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            if (!fdrag) return;
            const moved = fdrag.moved; fdrag = null;
            fig.classList.remove('is-dragging');
            main.style.transform = ''; main.style.zIndex = '';
            if (!moved) return;
            const fr = fig.getBoundingClientRect();
            block.freeSide = ev.clientX < fr.left + fr.width / 2 ? 'left' : 'right';
            this.render();
            this.schedule();
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
      }

      // ---------- 干净展示：文字用富文本呈现（点选即出富文本工具栏，空内容不显示） ----------
      const desc = document.createElement('div');
      desc.className = 'media-desc';
      const capView = document.createElement('div');
      capView.className = 'media-caption-view media-rt';
      capView.dataset.mediaRich = 'caption';
      desc.appendChild(capView);
      const capModel = this.mediaRichModel(block, 'captionHtml', 'caption');
      this.mountMediaRich(capView, capModel, '图注 / 说明…', () => { this.schedule(); syncDesc(); });
      block.notes.forEach(note => {
        const v = this.renderMediaNoteView(note, block, { onChange: () => { this.schedule(); syncDesc(); } });
        if (v) desc.appendChild(v);
      });
      const srcView = document.createElement('div');
      srcView.className = 'media-source-view';
      desc.appendChild(srcView);
      const syncDesc = () => {
        const capHas = !this.mediaRichEmpty(block.captionHtml, block.caption);
        capView.classList.toggle('is-empty', !capHas);
        const noteHas = (block.notes || []).some(n => n.type === 'text'
          ? !this.mediaRichEmpty(n.html, n.content)
          : !!String(n.content || '').trim());
        const has = capHas || noteHas || !!String(block.source || '').trim();
        const focusedInside = document.activeElement && desc.contains(document.activeElement);
        desc.classList.toggle('is-empty', !has && !focusedInside);
        srcView.textContent = String(block.source || '').trim() ? '↗ ' + block.source : '';
        srcView.style.display = String(block.source || '').trim() ? '' : 'none';
      };
      syncDesc();

      layoutBox.append(main, desc);
      fig.appendChild(layoutBox);

      // 双击媒体块 → 打开设置抽屉（视频也拦下原生双击全屏；文字区双击用于选词/编辑）
      fig.addEventListener('dblclick', e => {
        if (e.target.closest && (e.target.closest('.media-drawer') || e.target.closest('.media-rt'))) return;
        e.preventDefault(); e.stopPropagation();
        if (!editing) this.openMediaDrawer(block);
      }, true);

      if (editing) fig.appendChild(this.buildMediaDrawer(block, fig, desc, capView, srcView, syncDesc, hooks));
      return this.wrapBlock(block, fig, '');
    },

    buildMediaDrawer(block, fig, desc, capView, srcView, syncDesc, hooks) {
      const redraw = () => { this.render(); this.schedule(); SKW.Canvas.renderAll(); };
      const drawer = document.createElement('div');
      drawer.className = 'media-drawer' + (this._mdCollapsed ? ' is-collapsed' : '');
      if (this._mdPos) {
        drawer.style.left = this._mdPos.left + 'px';
        drawer.style.top = this._mdPos.top + 'px';
        drawer.style.bottom = 'auto';
        drawer.style.height = this._mdPos.height + 'px';
      }
      drawer.addEventListener('pointerdown', e => e.stopPropagation());
      drawer.addEventListener('dblclick', e => e.stopPropagation());
      drawer.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.closeMediaDrawer(block); }
      });

      const mkBtn = (label, title, onClick, active) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mt-btn' + (active ? ' active' : '');
        b.textContent = label; b.title = title || label;
        b.addEventListener('click', e => { e.stopPropagation(); onClick(e); });
        return b;
      };
      const section = title => {
        const s = document.createElement('div');
        s.className = 'md-sec';
        const t = document.createElement('div');
        t.className = 'md-sec-title';
        t.textContent = title;
        s.appendChild(t);
        return s;
      };
      const row = parent => { const r = document.createElement('div'); r.className = 'md-row'; parent.appendChild(r); return r; };
      const contentW = () => Math.max(220, (this.els.blocks.clientWidth || 520) - 40);

      // 头部（可拖动；右侧「«」收起成左侧细轨道）
      const head = document.createElement('div');
      head.className = 'md-head';
      const headTxt = document.createElement('div');
      headTxt.className = 'md-head-txt';
      const ht = document.createElement('div'); ht.className = 'md-title'; ht.textContent = '媒体设置';
      const hint = document.createElement('div'); hint.className = 'md-hint'; hint.textContent = '双击媒体块打开 · 点「确定」保存并收起';
      headTxt.append(ht, hint);
      const headBtns = document.createElement('div');
      headBtns.className = 'md-head-btns';
      const collapse = document.createElement('button');
      collapse.type = 'button'; collapse.className = 'md-collapse'; collapse.textContent = '«';
      collapse.title = '收起面板（只留左侧细轨道，不挡预览）';
      collapse.addEventListener('click', e => {
        e.stopPropagation();
        this._mdCollapsed = true;
        drawer.classList.add('is-collapsed');
      });
      headBtns.appendChild(collapse);
      head.append(headTxt, headBtns);
      drawer.appendChild(head);

      // 收起态轨道：点它重新展开
      const rail = document.createElement('button');
      rail.type = 'button'; rail.className = 'md-rail'; rail.textContent = '媒体设置 ›';
      rail.title = '展开媒体设置';
      rail.addEventListener('click', e => {
        e.stopPropagation();
        this._mdCollapsed = false;
        drawer.classList.remove('is-collapsed');
      });
      drawer.appendChild(rail);

      // 头部拖动：把面板拖到任意位置（松手记位置，重绘后保持）
      let drag = null;
      const onMove = e => {
        if (!drag) return;
        const nx = Math.max(0, Math.min(window.innerWidth - 80, drag.x + (e.clientX - drag.sx)));
        const ny = Math.max(0, Math.min(window.innerHeight - 60, drag.y + (e.clientY - drag.sy)));
        drag.cx = nx; drag.cy = ny;
        drawer.style.left = nx + 'px';
        drawer.style.top = ny + 'px';
        drawer.style.bottom = 'auto';
        drawer.style.height = drag.h + 'px';
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (drag) { this._mdPos = { left: drag.cx, top: drag.cy, height: drag.h }; drag = null; }
      };
      head.addEventListener('pointerdown', e => {
        if (e.target.closest && e.target.closest('button')) return;
        e.preventDefault();
        const r = drawer.getBoundingClientRect();
        drag = { sx: e.clientX, sy: e.clientY, x: r.left, y: r.top, cx: r.left, cy: r.top, h: r.height };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });

      // 布局（图文混排，图/GIF/视频统一）
      const secLayout = section('图文布局');
      const lrow = row(secLayout);
      [['top', '上图下字'], ['bottom', '下图上字'], ['left', '左图右字'], ['right', '右图左字'], ['float-left', '浮动左'], ['float-right', '浮动右'], ['free', '自由']]
        .forEach(([k, lbl]) => lrow.appendChild(mkBtn(lbl, '图文布局：' + lbl, () => { block.layout = k; redraw(); }, (block.layout || 'top') === k)));
      drawer.appendChild(secLayout);

      // 尺寸（拖拽手柄 / 滑块 20%-100% / 自定义 px）
      const secSize = section('尺寸（宽度 / 缩放）');
      const srow = row(secSize);
      const slider = document.createElement('input');
      slider.type = 'range'; slider.min = '20'; slider.max = '100'; slider.step = '1';
      slider.className = 'md-range'; slider.dataset.role = 'media-width-range';
      slider.title = '媒体宽度 20% – 100%';
      const pctLab = document.createElement('span'); pctLab.className = 'md-val'; pctLab.dataset.role = 'media-width-pct';
      const num = document.createElement('input');
      num.type = 'number'; num.min = '60'; num.step = '10'; num.className = 'md-num'; num.dataset.role = 'media-width-px';
      num.title = '自定义宽度（像素）';
      const pxLab = document.createElement('span'); pxLab.className = 'md-unit'; pxLab.textContent = 'px';
      const applyW = (w, from) => {
        const cw = contentW();
        const ww = w == null ? null : U.clamp(Math.round(w), 60, Math.round(cw));
        if (from !== 'init') block.width = ww;
        if (ww == null) fig.style.removeProperty('--media-w'); else fig.style.setProperty('--media-w', ww + 'px');
        const pct = U.clamp(Math.round((ww == null ? 100 : ww / cw * 100)), 20, 100);
        slider.value = String(pct);
        pctLab.textContent = pct + '%';
        num.value = ww == null ? '' : String(ww);
      };
      hooks.setWidth = w => applyW(w, 'live');
      slider.addEventListener('input', () => { applyW(Math.round(Number(slider.value) / 100 * contentW()), 'slider'); this.schedule(); SKW.Canvas.renderAll(); });
      slider.addEventListener('change', () => { this.schedule(); });
      num.addEventListener('change', () => {
        const v = Number(num.value);
        applyW(v > 0 ? v : null, 'num');
        this.schedule();
      });
      const resetW = mkBtn('自适应', '清除自定义宽度，恢复容器自适应', () => { applyW(null, 'reset'); this.schedule(); SKW.Canvas.renderAll(); });
      srow.append(slider, pctLab, num, pxLab, resetW);
      applyW(block.width == null ? null : Number(block.width), 'init');
      drawer.appendChild(secSize);

      // 对齐
      const secAlign = section('对齐');
      const arow = row(secAlign);
      [['left', '左对齐'], ['center', '居中'], ['right', '右对齐']]
        .forEach(([a, lbl]) => arow.appendChild(mkBtn(lbl, '媒体对齐：' + lbl, () => { block.align = a; redraw(); }, (block.align || 'center') === a)));
      arow.appendChild(mkBtn('自由', '自由环绕：媒体与文字自由排布，可拖动/拉宽调整', () => { block.layout = 'free'; redraw(); }, (block.layout || 'top') === 'free'));
      drawer.appendChild(secAlign);

      // 外观
      const secLook = section('外观');
      const krow = row(secLook);
      krow.appendChild(mkBtn('圆角 ' + (Number(block.radius) || 0), '循环切换圆角 0 / 6 / 12 / 20', () => {
        const seq = [0, 6, 12, 20];
        const i = seq.indexOf(Number(block.radius) || 0);
        block.radius = seq[(i + 1) % seq.length];
        redraw();
      }));
      krow.appendChild(mkBtn(block.border === false ? '无边框' : '有边框', '切换边框', () => { block.border = block.border === false; redraw(); }, block.border !== false));
      drawer.appendChild(secLook);

      // 媒体来源（替换 / URL / 放大 / 关联节点）
      const secMedia = section('媒体');
      const mrow = row(secMedia);
      if (block.src) {
        mrow.appendChild(mkBtn('放大预览', '放大预览当前媒体', () => this.openLightbox(SKW.Store.resolveSrc(block.src), block.mediaType, block.caption)));
      }
      mrow.appendChild(mkBtn(block.src ? '替换文件' : '选择文件', '从本地选择图片 / GIF / 视频', () => {
        this.pickMedia(block.mediaType === 'video' ? 'video' : 'image', { replaceBlockId: block.id });
      }));
      const urlRow = document.createElement('div');
      urlRow.className = 'media-url-row md-url-row';
      urlRow.hidden = true;
      const urlInput = document.createElement('input');
      urlInput.type = 'url'; urlInput.className = 'media-url-input'; urlInput.spellcheck = false;
      urlInput.placeholder = '粘贴图片 / GIF / 视频 URL，回车或点「添加」本地保存…';
      const urlGo = document.createElement('button');
      urlGo.type = 'button'; urlGo.className = 'mt-btn primary'; urlGo.textContent = '添加 URL';
      const doUrl = async () => {
        const u = urlInput.value.trim();
        if (!u) { urlInput.focus(); return; }
        urlGo.disabled = true; urlGo.textContent = '下载中…';
        const ok = await this.addMediaFromUrl(u, { block: block, node: this.getNode() });
        urlGo.disabled = false; urlGo.textContent = '添加 URL';
        if (ok) this.render();
      };
      urlGo.addEventListener('click', doUrl);
      urlInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doUrl(); } });
      urlRow.append(urlInput, urlGo);
      mrow.appendChild(mkBtn('URL', '通过 URL 替换/添加媒体（下载到本地 assets/uploads）', () => { urlRow.hidden = !urlRow.hidden; if (!urlRow.hidden) urlInput.focus(); }));
      mrow.appendChild(mkBtn('关联节点', '关联到流程图 / 知识地图中的节点', () => this.openNodePicker(block)));
      if (block.linkedNodeId) {
        const tgt = (SKW.Store.state.nodes || []).find(n => n.id === block.linkedNodeId);
        mrow.appendChild(mkBtn('已关联：' + (tgt ? tgt.title : '（节点已删）') + ' ×', '解除媒体关联', () => { this.unlinkMediaFromNode(block); redraw(); }, true));
      }
      drawer.appendChild(secMedia);
      drawer.appendChild(urlRow);

      if (block.mediaType === 'video') {
        const vopts = document.createElement('div');
        vopts.className = 'media-video-opts md-video-opts';
        [['loop', '循环'], ['muted', '静音'], ['autoplay', '自动播放']].forEach(([key, lbl]) => {
          const lab = document.createElement('label');
          lab.className = 'mv-opt';
          const cb = document.createElement('input');
          cb.type = 'checkbox'; cb.checked = !!block.video[key];
          cb.dataset.vopt = key;
          cb.addEventListener('change', () => {
            block.video[key] = cb.checked;
            const v = fig.querySelector('video');
            if (v) { v[key] = cb.checked; if (key === 'autoplay' && cb.checked) { try { v.play(); } catch (err) { /* ignore */ } } }
            this.schedule();
          });
          lab.append(cb, document.createTextNode(' ' + lbl));
          vopts.appendChild(lab);
        });
        drawer.appendChild(vopts);
      }

      // 文字内容（媒体块的子块：图注 / 文字 / 公式 / 代码 / 来源）—— 图注/文字接入富文本工具栏
      const secText = section('文字内容（媒体块的子块）');
      const capEd = document.createElement('div');
      capEd.className = 'md-rt';
      capEd.dataset.role = 'media-caption-input';
      const capEdModel = this.mediaRichModel(block, 'captionHtml', 'caption');
      this.mountMediaRich(capEd, capEdModel, '图注 / 说明（可多行）…', () => {
        this.schedule();
        syncDesc();
        this.syncMediaViewRich(fig, capEdModel, 'caption');
      });
      secText.appendChild(capEd);
      const notesWrap = document.createElement('div');
      notesWrap.className = 'md-notes';
      block.notes.forEach((note, idx) => notesWrap.appendChild(this.renderMediaNoteEditor(block, note, idx, fig, syncDesc)));
      secText.appendChild(notesWrap);
      const addRow = row(secText);
      addRow.appendChild(mkBtn('＋文字', '追加文字子块', () => { block.notes.push({ id: U.uid('n'), type: 'text', content: '' }); redraw(); }));
      addRow.appendChild(mkBtn('＋公式', '追加公式子块', () => { block.notes.push({ id: U.uid('n'), type: 'formula', content: '' }); redraw(); }));
      addRow.appendChild(mkBtn('＋代码', '追加代码子块', () => { block.notes.push({ id: U.uid('n'), type: 'code', content: '' }); redraw(); }));
      const srcIn = document.createElement('input');
      srcIn.type = 'text'; srcIn.className = 'md-in md-src'; srcIn.spellcheck = false;
      srcIn.dataset.role = 'media-source-input';
      srcIn.placeholder = '来源引用（论文 / 链接 / 截图出处）…';
      srcIn.value = block.source || '';
      srcIn.addEventListener('input', () => {
        block.source = srcIn.value;
        srcView.textContent = srcIn.value.trim() ? '↗ ' + srcIn.value : '';
        syncDesc();
        this.schedule();
      });
      secText.appendChild(srcIn);
      drawer.appendChild(secText);

      // 底部：确定（保存并收起）
      const foot = document.createElement('div');
      foot.className = 'md-foot';
      const done = document.createElement('button');
      done.type = 'button'; done.className = 'mt-btn primary md-done'; done.textContent = '确定';
      done.title = '保存并收起，回到干净展示态';
      done.addEventListener('click', e => { e.stopPropagation(); this.closeMediaDrawer(block); });
      foot.appendChild(done);
      drawer.appendChild(foot);
      return drawer;
    },

    renderMediaNoteView(note, block, opts) {
      const content = String(note.content || '');
      const html = String(note.html || '');
      if (note.type === 'formula') {
        if (!content.trim()) return null;
        const d = document.createElement('div');
        d.className = 'media-note-view media-note-formula';
        if (window.katex) {
          try { window.katex.render(content, d, { displayMode: true, throwOnError: false, strict: 'ignore' }); }
          catch (e) { d.textContent = content; }
        } else d.textContent = content;
        return d;
      }
      if (note.type === 'code') {
        if (!content.trim()) return null;
        const pre = document.createElement('pre');
        pre.className = 'media-note-view media-note-code-view';
        const code = document.createElement('code');
        code.textContent = content;
        pre.appendChild(code);
        return pre;
      }
      if (this.mediaRichEmpty(html, content)) return null;
      const d = document.createElement('div');
      d.className = 'media-note-view media-note-text-view media-rt';
      d.dataset.mediaRich = 'note:' + (note.id || '');
      const model = this.mediaRichModel(note, 'html', 'content');
      this.mountMediaRich(d, model, '说明文字…', () => { if (opts && opts.onChange) opts.onChange(); });
      return d;
    },

    mediaRichModel(target, htmlKey, textKey) {
      return {
        type: 'paragraph',
        get html() { return target[htmlKey] || ''; },
        set html(v) { target[htmlKey] = String(v == null ? '' : v); },
        get text() { return target[textKey] || ''; },
        set text(v) { target[textKey] = String(v == null ? '' : v); }
      };
    },

    mediaRichEmpty(html, text) {
      if (String(text || '').replace(/\u200b/g, '').trim()) return false;
      const h = String(html || '').trim();
      if (!h) return true;
      const tmp = document.createElement('div');
      tmp.innerHTML = SKW.RichText ? SKW.RichText.sanitize(h) : h;
      if (tmp.querySelector('.math-inline, hr')) return false;
      return !String(tmp.textContent || '').replace(/\u200b/g, '').trim();
    },

    mountMediaRich(el, model, placeholder, onChange) {
      el.contentEditable = 'true';
      el.spellcheck = false;
      el.dataset.rtAnchor = 'self';
      if (placeholder) el.dataset.placeholder = placeholder;
      el.classList.add('rt-editor', 'editable');
      if (SKW.RichText && SKW.RichText.mount) {
        SKW.RichText.mount(el, model, { onChange: () => { if (onChange) onChange(); } });
      } else {
        el.innerHTML = SKW.RichText ? SKW.RichText.plainToHTML(model.text || '') : (model.text || '');
      }
      return el;
    },

    syncMediaViewRich(fig, model, key) {
      if (!fig) return;
      const view = fig.querySelector('[data-media-rich="' + key + '"]');
      if (!view || document.activeElement === view) return;
      const html = SKW.RichText ? SKW.RichText.sanitize(model.html || '') : (model.html || '');
      view.innerHTML = html;
      if (SKW.RichText && SKW.RichText.hydrateMath) SKW.RichText.hydrateMath(view);
      view.classList.toggle('is-empty', this.mediaRichEmpty(model.html, model.text));
    },

    renderMediaNoteEditor(block, note, idx, fig, syncDesc) {
      const redraw = () => { this.render(); this.schedule(); SKW.Canvas.renderAll(); };
      const row = document.createElement('div');
      row.className = 'md-note md-note-' + (note.type || 'text');
      const top = document.createElement('div');
      top.className = 'md-note-top';
      const lbl = document.createElement('span');
      lbl.className = 'md-note-type';
      lbl.textContent = note.type === 'formula' ? '公式' : note.type === 'code' ? '代码' : '文字';
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'media-note-del'; del.textContent = '×'; del.title = '删除这段说明';
      del.addEventListener('click', e => { e.stopPropagation(); block.notes.splice(idx, 1); redraw(); });
      top.append(lbl, del);
      row.appendChild(top);
      if (note.type === 'formula') {
        const preview = document.createElement('div');
        preview.className = 'media-note-formula';
        const ta = document.createElement('textarea');
        ta.className = 'md-ta md-mono'; ta.spellcheck = false; ta.rows = 1;
        ta.placeholder = 'LaTeX 公式，如 \\sigma = F / A';
        ta.value = note.content || '';
        if (SKW.MathClip && SKW.MathClip.bindTexPaste) SKW.MathClip.bindTexPaste(ta);
        const paint = () => {
          preview.innerHTML = '';
          if (window.katex && ta.value.trim()) {
            try { window.katex.render(ta.value, preview, { displayMode: true, throwOnError: false, strict: 'ignore' }); }
            catch (e) { preview.textContent = ta.value; }
          } else preview.textContent = ta.value || '公式预览';
        };
        paint();
        let timer = null;
        ta.addEventListener('input', () => { note.content = ta.value; clearTimeout(timer); timer = setTimeout(paint, 140); this.schedule(); });
        row.append(preview, ta);
      } else if (note.type === 'code') {
        const ta = document.createElement('textarea');
        ta.className = 'md-ta md-mono'; ta.spellcheck = false; ta.rows = 3;
        ta.placeholder = '代码 / 命令（原样保存，不执行）';
        ta.value = note.content || '';
        ta.addEventListener('input', () => { note.content = ta.value; this.schedule(); });
        row.appendChild(ta);
      } else {
        const ed = document.createElement('div');
        ed.className = 'md-rt';
        ed.dataset.role = 'media-note-input';
        const model = this.mediaRichModel(note, 'html', 'content');
        this.mountMediaRich(ed, model, '说明文字（可多行）…', () => {
          this.schedule();
          this.syncMediaViewRich(fig, model, 'note:' + (note.id || ''));
          if (typeof syncDesc === 'function') syncDesc();
        });
        row.appendChild(ed);
      }
      return row;
    },

    // ---------- 放大预览（图片 / GIF / 视频） ----------
    openLightbox(src, mediaType, caption) {
      this.closeLightbox();
      if (!src) return;
      const ov = document.createElement('div');
      ov.id = 'media-lightbox';
      ov.className = 'media-lightbox';
      const inner = document.createElement('div');
      inner.className = 'media-lightbox-inner';
      const close = document.createElement('button');
      close.type = 'button'; close.className = 'media-lightbox-close'; close.title = '关闭 (Esc)'; close.textContent = '×';
      inner.appendChild(close);
      if (mediaType === 'video') {
        const v = document.createElement('video');
        v.src = src; v.controls = true; v.autoplay = true; v.playsInline = true;
        inner.appendChild(v);
      } else {
        const img = document.createElement('img');
        img.src = src; img.alt = caption || ''; img.draggable = false;
        inner.appendChild(img);
      }
      if (caption) {
        const c = document.createElement('div');
        c.className = 'media-lightbox-cap'; c.textContent = caption;
        inner.appendChild(c);
      }
      ov.appendChild(inner);
      ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('.media-lightbox-close')) this.closeLightbox(); });
      this._lbKey = e => { if (e.key === 'Escape') this.closeLightbox(); };
      document.addEventListener('keydown', this._lbKey);
      document.body.appendChild(ov);
      this._lightbox = ov;
    },

    closeLightbox() {
      if (this._lbKey) { document.removeEventListener('keydown', this._lbKey); this._lbKey = null; }
      if (this._lightbox) { this._lightbox.remove(); this._lightbox = null; }
    },

    // ---------- 媒体块 ↔ 流程/地图节点 关联 ----------
    openNodePicker(block) {
      const owner = this.getNode();
      if (!owner) return;
      this.closeNodePicker();
      const st = SKW.Store.state;
      const candidates = (st.nodes || []).filter(n => n.id !== owner.id);
      const ov = document.createElement('div');
      ov.className = 'media-picker-overlay';
      const card = document.createElement('div');
      card.className = 'media-picker-card';
      const head = document.createElement('div');
      head.className = 'mp-head';
      const ttl = document.createElement('span');
      ttl.textContent = '关联到流程图 / 知识地图节点';
      const close = document.createElement('button');
      close.type = 'button'; close.className = 'mp-close'; close.textContent = '×';
      head.append(ttl, close);
      const sub = document.createElement('div');
      sub.className = 'mp-sub';
      sub.textContent = '「' + owner.title + '」的媒体块 → 目标节点：建立一条带箭头的「媒体」连线（保留关系与标签，可再点连线修改 / 删除）';
      const list = document.createElement('div');
      list.className = 'mp-list';
      candidates.forEach(n => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mp-item' + (block.linkedNodeId === n.id ? ' active' : '');
        b.dataset.nodeId = n.id;
        const dot = document.createElement('span'); dot.className = 'mp-dot';
        const nm = document.createElement('span'); nm.className = 'mp-name'; nm.textContent = n.title || '未命名';
        b.append(dot, nm);
        if (block.linkedNodeId === n.id) { const tg = document.createElement('span'); tg.className = 'mp-tag'; tg.textContent = '当前'; b.appendChild(tg); }
        b.addEventListener('click', () => { this.linkMediaToNode(owner, block, n); this.closeNodePicker(); });
        list.appendChild(b);
      });
      if (!candidates.length) {
        const empty = document.createElement('div');
        empty.className = 'mp-empty';
        empty.textContent = '当前画布还没有其他节点（先在流程图里插入一个节点）';
        list.appendChild(empty);
      }
      close.addEventListener('click', () => this.closeNodePicker());
      ov.addEventListener('click', e => { if (e.target === ov) this.closeNodePicker(); });
      card.append(head, sub, list);
      ov.appendChild(card);
      document.body.appendChild(ov);
      this._picker = ov;
    },

    closeNodePicker() {
      if (this._picker) { this._picker.remove(); this._picker = null; }
    },

    linkMediaToNode(ownerNode, block, targetNode) {
      const st = SKW.Store.state;
      const spaces = st.workspaces || [{ id: st.activeWorkspaceId, nodes: st.nodes, links: st.links }];
      const wsOf = id => spaces.find(w => (w.nodes || []).some(n => n.id === id)) || null;
      const fromWs = wsOf(ownerNode.id), toWs = wsOf(targetNode.id);
      if (!fromWs || !toWs) { SKW.app.toast('找不到节点'); return; }
      const links = fromWs.links || (fromWs.links = []);
      const kindName = block.mediaType === 'video' ? '视频' : block.mediaType === 'gif' ? 'GIF' : '图片';
      const shortCap = String(block.caption || '').replace(/\s+/g, ' ').trim().slice(0, 14);
      const label = '媒体·' + kindName + (shortCap ? '：' + shortCap : '');
      const cross = fromWs !== toWs;
      let link = links.find(l => l.media && l.mediaBlockId === block.id);
      if (link) { link.to = targetNode.id; link.cross = cross; }
      else {
        link = { id: U.uid('l'), from: ownerNode.id, to: targetNode.id, label: label, kind: 'assoc', route: 'curve', arrow: 'end', media: true, mediaBlockId: block.id, cross: cross };
        links.push(link);
      }
      const flow = (st.vault && st.vault.items || []).find(i => i.kind === 'flow' && i.id === fromWs.id);
      if (flow && SKW.FlowView && flow.nodeIds.indexOf(ownerNode.id) >= 0 && flow.nodeIds.indexOf(targetNode.id) >= 0) SKW.FlowView.syncLinks(flow);
      block.linkedNodeId = targetNode.id;
      SKW.app.persist();
      this.render();
      SKW.Canvas.renderAll();
      SKW.app.toast('已建立媒体关联箭头：' + ownerNode.title + ' → ' + targetNode.title + '（点连线可改标签 / 箭头 / 删除）', 3600);
    },

    unlinkMediaFromNode(block) {
      const st = SKW.Store.state;
      const spaces = st.workspaces || [{ id: st.activeWorkspaceId, nodes: st.nodes, links: st.links }];
      spaces.forEach(ws => {
        if (!Array.isArray(ws.links)) return;
        for (let i = ws.links.length - 1; i >= 0; i--) {
          const l = ws.links[i];
          if (l.media && l.mediaBlockId === block.id) {
            const id = l.id;
            ws.links.splice(i, 1);
            (st.vault && st.vault.items || []).forEach(it => { if (it.kind === 'flow' && Array.isArray(it.linkIds)) it.linkIds = it.linkIds.filter(x => x !== id); });
          }
        }
      });
      block.linkedNodeId = null;
      SKW.app.persist();
      SKW.app.toast('已解除媒体关联');
    },

    // 从画布/缩略图定位并打开右侧媒体+说明文档
    clearLinkedByLinkId() {
      const st = (SKW.Store && SKW.Store.state) || {};
      const spaces = st.workspaces || [{ links: st.links || [], nodes: st.nodes || [] }];
      const alive = new Set();
      spaces.forEach(ws => (ws.links || []).forEach(l => { if (l.media && l.mediaBlockId) alive.add(l.mediaBlockId); }));
      spaces.forEach(ws => (ws.nodes || []).forEach(n => (n.doc_blocks || []).forEach(b => {
        if (b.type === 'media' && b.linkedNodeId && !alive.has(b.id)) b.linkedNodeId = null;
      })));
    },

    openMediaBlock(nodeId, blockId) {
      SKW.app.selectNode(nodeId);
      setTimeout(() => {
        if (!this.els.blocks) return;
        let el = blockId ? this.els.blocks.querySelector('.block[data-block-id="' + blockId + '"]') : null;
        if (!el) el = this.els.blocks.querySelector('.block-media');
        if (!el) return;
        try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ }
        el.classList.add('media-flash');
        setTimeout(() => el.classList.remove('media-flash'), 1400);
      }, 70);
    },

    renderCompare(block) {
      const grid = document.createElement('div');
      grid.className = 'compare-grid';
      ['left', 'right'].forEach(side => {
        const item = block[side] = block[side] || { src: '', caption: '' };
        const fig = document.createElement('figure');
        fig.className = 'compare-figure';
        const wrap = document.createElement('div');
        wrap.className = 'media-wrap';
        wrap.appendChild(this.makeMediaEl(item.src, item.mediaType || 'image', item.caption));
        const cap = document.createElement('figcaption');
        cap.className = 'editable caption';
        cap.contentEditable = 'true';
        cap.spellcheck = false;
        cap.textContent = item.caption || '';
        cap.addEventListener('input', () => { item.caption = cap.innerText; this.schedule(); });
        fig.append(wrap, cap);
        grid.appendChild(fig);
      });
      return this.wrapBlock(block, grid, '');
    },

    renderTable(block) {
      if (!Array.isArray(block.headers)) block.headers = [];
      if (!Array.isArray(block.rows)) block.rows = [];
      if (SKW.TableBlock && SKW.TableBlock.render) {
        const body = SKW.TableBlock.render(block, this);
        return this.wrapBlock(block, body, '');
      }
      // 回退：无 tableblock.js 时的最小渲染
      const table = document.createElement('table');
      table.className = 'doc-table';
      const thead = document.createElement('thead');
      const htr = document.createElement('tr');
      block.headers.forEach((h, c) => {
        const th = document.createElement('th');
        th.contentEditable = 'true';
        th.spellcheck = false;
        th.textContent = h == null ? '' : h;
        th.addEventListener('input', () => { block.headers[c] = th.innerText; this.schedule(); });
        htr.appendChild(th);
      });
      thead.appendChild(htr);
      const tbody = document.createElement('tbody');
      block.rows.forEach((row, r) => {
        if (!Array.isArray(block.rows[r])) block.rows[r] = [];
        const tr = document.createElement('tr');
        block.headers.forEach((_, c) => {
          const td = document.createElement('td');
          td.contentEditable = 'true';
          td.spellcheck = false;
          td.textContent = row[c] == null ? '' : row[c];
          td.addEventListener('input', () => { block.rows[r][c] = td.innerText; this.schedule(); });
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.append(thead, tbody);
      const body = document.createElement('div');
      body.className = 'table-scroll';
      body.appendChild(table);
      return this.wrapBlock(block, body, '');
    },

    renderWidget(block) {
      const hostEl = document.createElement('div');
      hostEl.className = 'widget-host';
      const destroy = SKW.Widgets.render(block, hostEl, {
        onChange: () => { this.schedule(); this.refreshBindings(block.id); }
      });
      if (typeof destroy === 'function') this.cleanups.push(destroy);
      return this.wrapBlock(block, hostEl, '');
    },

    renderViz(block) {
      const hostEl = document.createElement('div');
      hostEl.className = 'widget-host viz-host';
      if (!SKW.Viz) { hostEl.textContent = '交互卡片模块未加载'; return this.wrapBlock(block, hostEl, ''); }
      const bar = document.createElement('div');
      bar.className = 'viz-kindbar';
      const sel = document.createElement('select');
      sel.className = 'viz-kind-select';
      sel.title = '切换微可视化类型';
      (SKW.Viz.KINDS || []).forEach(k => {
        const o = document.createElement('option');
        o.value = k.id; o.textContent = k.label;
        if (k.id === block.kind) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', () => {
        const k = sel.value;
        block.kind = k;
        block.params = SKW.Viz.defaultParams(k);
        block.title = SKW.Viz.defaultTitle(k);
        block.note = SKW.Viz.defaultNote(k);
        this.render(); SKW.app.persist(); SKW.Canvas.renderAll();
      });
      bar.appendChild(sel);
      const body = document.createElement('div');
      body.className = 'viz-body';
      block.type = 'viz';
      block.params = Object.assign(SKW.Viz.defaultParams(block.kind), block.params || {});
      const destroy = SKW.Viz.render(block, body, { onChange: () => this.schedule() });
      if (typeof destroy === 'function') this.cleanups.push(destroy);
      hostEl.append(bar, body);
      return this.wrapBlock(block, hostEl, '');
    },

    renderFlowEmbed(block) {
      const hostEl = document.createElement('div');
      hostEl.className = 'embed-host';
      if (!SKW.Embed) { hostEl.textContent = '嵌入模块未加载'; return this.wrapBlock(block, hostEl, ''); }
      const flows = (SKW.Store.state.vault && SKW.Store.state.vault.items || []).filter(i => i.kind === 'flow');
      const pick = document.createElement('div');
      pick.className = 'embed-picker';
      const sel = document.createElement('select');
      sel.className = 'embed-pick-select';
      sel.title = '选择要嵌入的流程（或局部流程）';
      flows.forEach(f => {
        const o = document.createElement('option');
        o.value = f.id; o.textContent = 'Flow：' + (f.name || '未命名流程') + '（' + (f.nodeIds || []).length + ' 步）';
        sel.appendChild(o);
      });
      const oLocal = document.createElement('option');
      oLocal.value = '__local__'; oLocal.textContent = '局部流程：画布节点子集';
      sel.appendChild(oLocal);
      const isLocal = !flows.some(f => f.id === block.flowId);
      sel.value = isLocal ? '__local__' : block.flowId;
      sel.addEventListener('change', () => {
        if (sel.value === '__local__') {
          const ids = (SKW.app.selectedFlowId && (flows.find(f => f.id === SKW.app.selectedFlowId) || {}).nodeIds) || SKW.Store.state.nodes.map(n => n.id);
          block.flowId = '__local__';
          block.nodeIds = ids.slice();
          block.title = '局部流程 · 节点子集';
        } else {
          block.nodeIds = null;
          block.flowId = sel.value;
          const f = flows.find(x => x.id === sel.value);
          block.title = '流程图：' + (f ? f.name : '');
        }
        this.render(); SKW.app.persist();
      });
      pick.appendChild(sel);
      const bodyWrap = document.createElement('div');
      bodyWrap.className = 'embed-body-wrap';
      const destroy = SKW.Embed.renderFlowEmbed(block, bodyWrap, {
        onChange: () => this.schedule(),
        onOpenFlow: id => { if (id && SKW.app.openFlow) SKW.app.openFlow(id); }
      });
      if (typeof destroy === 'function') this.cleanups.push(destroy);
      hostEl.append(pick, bodyWrap);
      return this.wrapBlock(block, hostEl, '');
    },

    renderMiniChart(block) {
      const hostEl = document.createElement('div');
      hostEl.className = 'embed-host';
      if (!SKW.Embed) { hostEl.textContent = '嵌入模块未加载'; return this.wrapBlock(block, hostEl, ''); }
      const bar = document.createElement('div');
      bar.className = 'viz-kindbar';
      const sel = document.createElement('select');
      sel.className = 'viz-kind-select';
      [['cluster', '聚类图谱 · 缩略图'], ['composition', '块类型构成 · 条形图']].forEach(([id, label]) => {
        const o = document.createElement('option');
        o.value = id; o.textContent = label;
        if (id === block.kind) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', () => {
        block.kind = sel.value;
        this.render(); SKW.app.persist();
      });
      bar.appendChild(sel);
      const body = document.createElement('div');
      body.className = 'embed-body-wrap';
      const destroy = SKW.Embed.renderMiniChart(block, body, {
        onChange: () => this.schedule(),
        onOpenGraph: () => { if (SKW.FlowMap && SKW.FlowMap.setMode) SKW.FlowMap.setMode('graph'); }
      });
      if (typeof destroy === 'function') this.cleanups.push(destroy);
      hostEl.append(bar, body);
      return this.wrapBlock(block, hostEl, '');
    },

    onBlockAction(act, blockId) {
      const node = this.getNode();
      if (!node) return;
      const idx = node.doc_blocks.findIndex(b => b.id === blockId);
      if (idx < 0) return;
      if (act === 'up' && idx > 0) {
        const tmp = node.doc_blocks[idx - 1]; node.doc_blocks[idx - 1] = node.doc_blocks[idx]; node.doc_blocks[idx] = tmp;
      } else if (act === 'down' && idx < node.doc_blocks.length - 1) {
        const tmp = node.doc_blocks[idx + 1]; node.doc_blocks[idx + 1] = node.doc_blocks[idx]; node.doc_blocks[idx] = tmp;
      } else if (act === 'copy') {
        SKW.app.copyBlocks([node.doc_blocks[idx]], node.title);
        return;
      } else if (act === 'copyMdQuote') {
        if (SKW.RichBlocks && SKW.RichBlocks.copyMarkdown) SKW.RichBlocks.copyMarkdown(node.doc_blocks[idx]);
        return;
      } else if (act === 'copyLatex') {
        this.copyText(node.doc_blocks[idx].latex || '').then(ok => {
          if (SKW.app.toast) SKW.app.toast(ok ? '已复制 LaTeX 源码' : '复制失败');
        });
        return;
      } else if (act === 'copyRendered') {
        this.copyRenderedFormula(node.doc_blocks[idx]).then(ok => {
          if (SKW.app.toast) SKW.app.toast(ok ? '已复制渲染公式' : '复制失败');
        });
        return;
      } else if (act === 'fold') {
        const blk = node.doc_blocks[idx];
        if (!blk.collapsed) {
          this._foldCollapseAnimate(blockId, () => {
            blk.collapsed = true;
            this._foldBlockId = blockId;
            this.render();
            SKW.app.persist();
            SKW.Canvas.renderAll();
          });
          return;
        }
        blk.collapsed = false;
        this._unfoldBlockId = blockId;
      } else if (act === 'settings') {
        if (node.doc_blocks[idx].type === 'code') {
          this._openSettings = this._openSettings || {};
          this._openSettings[blockId] = !this._openSettings[blockId];
          this.render();
          return;
        }
        return;
      } else if (act === 'del') {
        node.doc_blocks.splice(idx, 1);
        if (this.selectedBlockId === blockId) this.selectedBlockId = null;
      } else {
        return;
      }
      this.render();
      SKW.app.persist();
      SKW.Canvas.renderAll();
    },

    addBlockByType(type) {
      // 自动绑定右侧当前打开的文档 / 节点；右栏关闭或没有文档时拒绝添加并轻提示
      const node = this._currentOpenDoc();
      if (!node) {
        this._refreshAddTarget(null);
        if (SKW.app && SKW.app.toast) SKW.app.toast('请先在右侧打开一个节点/文档');
        return;
      }
      this._refreshAddTarget(node);
      if (type === 'media' || type === 'video') {
        const kind = type === 'video' ? 'video' : 'image';
        const block = this.newMediaBlock(kind, '', '');
        block.caption = '';
        block.id = U.uid('b');
        node.doc_blocks.push(block);
        this.render();
        SKW.app.persist();
        SKW.Canvas.renderAll();
        this.els.blocks.scrollTop = this.els.blocks.scrollHeight;
        // 立即弹出本地文件选择；取消也没关系，空媒体块留在原地，可用「选择文件」或 URL 添加
        this.pickMedia(kind, { replaceBlockId: block.id });
        return;
      }
      let block;
      if (type === 'summary') block = { type: 'summary', text: '' };
      else if (type === 'paragraph') block = { type: 'paragraph', text: '' };
      else if (type === 'heading') block = { type: 'heading', level: 3, text: '小标题' };
      else if (type === 'formula') block = { type: 'formula', latex: 'E = mc^{2}' };
      else if (type === 'code') block = { type: 'code', language: 'auto', code: '', collapsed: false, lineNumbers: true };
      else if (type === 'table') block = { type: 'table', headers: ['列 1', '列 2'], rows: [['', '']] };
      else if (type === 'quote') block = { type: 'quote', text: '' };
      else if (type === 'widget') block = {
        type: 'widget', kind: 'beam_deflection',
        title: SKW.Widgets.defaultTitle('beam_deflection'),
        note: '均匀载荷简支梁 · 欧拉-伯努利理论',
        params: SKW.Widgets.defaultParams('beam_deflection')
      };
      else if (type === 'viz') block = SKW.Viz ? SKW.Viz.makeBlock('sort') : { type: 'viz', kind: 'sort', params: {} };
      else if (type === 'flowembed') {
        const flows = (SKW.Store.state.vault && SKW.Store.state.vault.items || []).filter(i => i.kind === 'flow');
        const cur = flows.find(f => f.id === SKW.app.selectedFlowId);
        if (cur) block = SKW.Embed.makeFlowEmbedBlock(cur.id, {});
        else block = SKW.Embed.makeFlowEmbedBlock('__local__', {
          nodeIds: SKW.Store.state.nodes.map(n => n.id),
          title: '局部流程 · 画布节点子集',
          caption: '画布全部节点构成的部分流程'
        });
      }
      else if (type === 'minichart') block = SKW.Embed.makeChartBlock('cluster', {});
      else return;
      block.id = U.uid('b');
      node.doc_blocks.push(block);
      this.render();
      SKW.app.persist();
      SKW.Canvas.renderAll();
      this.els.blocks.scrollTop = this.els.blocks.scrollHeight;
    },

    pickMedia(kind, opts) {
      opts = opts || {};
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = opts.accept || (kind === 'video' ? 'video/*' : 'image/*,video/*');
      if (!opts.replaceBlockId) input.multiple = true;
      input.style.display = 'none';
      input.dataset.skwTmpFile = '1';
      document.querySelectorAll('input[type=file][data-skw-tmp-file]').forEach(el => el.remove());
      document.body.appendChild(input);
      input.addEventListener('change', () => {
        const picked = input.files ? Array.from(input.files) : [];
        input.remove();
        if (!picked.length) return;
        if (typeof opts.onFiles === 'function') { opts.onFiles(picked); return; }
        if (opts.replaceBlockId) this.replaceMedia(opts.replaceBlockId, picked[0], kind);
        else this.uploadAndAdd(picked);
      });
      input.click();
    },

    async storeAssetFile(file) {
      let dataUrl;
      try { dataUrl = await U.readFileDataURL(file); } catch (e) { return null; }
      let url = null;
      try {
        const r = await fetch('/api/asset', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: file.name || ('paste_' + Date.now()), dataUrl })
        });
        if (r.ok) { const j = await r.json(); if (j.url) url = j.url; }
      } catch (e) { /* fall back to data URL */ }
      if (!url) url = dataUrl;
      const kind = this.mediaKindOf(file.name || '', file.type || '');
      return { url: url, kind: kind };
    },

    async addMediaToNode(node, files, extra) {
      if (!node) return [];
      if (!Array.isArray(node.doc_blocks)) node.doc_blocks = [];
      const added = [];
      for (const f of Array.from(files || [])) {
        const saved = await this.storeAssetFile(f);
        if (!saved) continue;
        const block = this.newMediaBlock(saved.kind, saved.url, f.name || ('media_' + Date.now()), extra);
        node.doc_blocks.push(block);
        added.push(block);
      }
      if (added.length) {
        this.render();
        SKW.app.persist();
        SKW.Canvas.renderAll();
      }
      return added;
    },

    async replaceMedia(blockId, file, kind) {
      const node = this.getNode();
      if (!node) return;
      const block = (node.doc_blocks || []).find(b => b.id === blockId);
      if (!block || !file) return;
      const saved = await this.storeAssetFile(file);
      if (!saved) { SKW.app.toast('读取文件失败'); return; }
      block.src = saved.url;
      block.mediaType = kind === 'video' || saved.kind === 'video' ? 'video' : saved.kind;
      if (block.mediaType === 'video') this.ensureMediaBlock(block);
      this.render();
      SKW.app.persist();
      SKW.Canvas.renderAll();
      SKW.app.toast('已替换媒体（本地保存）');
    },

    async addMediaFromUrl(url, opts) {
      opts = opts || {};
      const node = opts.node || this.getNode();
      if (!node) { SKW.app.toast('先选中一个节点再添加媒体'); return false; }
      let src = url;
      let contentType = '';
      try {
        const r = await fetch('/api/asset', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: url })
        });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.url) { src = j.url; contentType = j.contentType || ''; }
        else if (!r.ok) {
          SKW.app.toast('URL 下载失败：' + (j.error || ('HTTP ' + r.status)) + '（已按外链保存）', 3600);
        }
      } catch (e) { /* keep raw url */ }
      let name = '';
      try { name = decodeURIComponent(new URL(url, location.href).pathname.split('/').pop() || ''); } catch (e) { name = 'url_media'; }
      const kind = this.mediaKindOf(src + ' ' + name, contentType);
      if (opts.block) {
        opts.block.src = src;
        opts.block.mediaType = kind;
        this.ensureMediaBlock(opts.block);
      } else {
        if (!Array.isArray(node.doc_blocks)) node.doc_blocks = [];
        node.doc_blocks.push(this.newMediaBlock(kind, src, name || 'url_media'));
      }
      this.render();
      SKW.app.persist();
      SKW.Canvas.renderAll();
      SKW.app.toast('已添加 URL 媒体' + (src.startsWith('assets/') ? '（已下载到本地 assets/uploads）' : '（外链，离线时不可用）'));
      return true;
    },

    async uploadAndAdd(files, opts) {
      opts = opts || {};
      const node = opts.node || this.getNode();
      if (!node) { SKW.app.toast('先在画布上选中一个节点，再上传 / 拖入媒体'); return; }
      const added = await this.addMediaToNode(node, files, null);
      if (added.length) SKW.app.toast('已添加 ' + added.length + ' 个媒体块（本地 assets/uploads，刷新不丢）');
      return added;
    },

    appendBlocks(blocks) {
      const node = this.getNode();
      if (!node) return false;
      const cloned = U.deepClone(blocks || []);
      cloned.forEach(b => { b.id = U.uid('b'); });
      node.doc_blocks.push(...cloned);
      this.render();
      SKW.app.persist();
      SKW.Canvas.renderAll();
      this.els.blocks.scrollTop = this.els.blocks.scrollHeight;
      return true;
    },

    // 在指定块后面插入新块（段落里粘贴表格时用：表格块紧跟当前段落）
    insertBlocksAfter(blockId, blocks) {
      const node = this.getNode();
      if (!node || !Array.isArray(blocks) || !blocks.length) return false;
      const arr = node.doc_blocks || (node.doc_blocks = []);
      const cloned = U.deepClone(blocks);
      cloned.forEach(b => { b.id = U.uid('b'); });
      const idx = arr.findIndex(b => b.id === blockId);
      if (idx < 0) arr.push(...cloned);
      else arr.splice(idx + 1, 0, ...cloned);
      this.render();
      SKW.app.persist();
      if (SKW.Canvas && SKW.Canvas.renderAll) SKW.Canvas.renderAll();
      try {
        const first = this.els && this.els.blocks && this.els.blocks.querySelector('.block[data-block-id="' + cloned[0].id + '"]');
        if (first && first.scrollIntoView) first.scrollIntoView({ block: 'nearest' });
      } catch (e) { /* ignore */ }
      return true;
    }
  };

  // ---------------- 顶部停靠工具区（Home / Create 顶栏正下方，全宽长条） ----------------
  SKW.TopDock = {
    inited: false,
    el: null,
    tabsEl: null,
    bodyEl: null,
    previewEl: null,
    panes: {},
    active: null,
    collapsed: false,

    init() {
      if (this.inited) return;
      this.el = document.getElementById('top-dock');
      this.tabsEl = document.getElementById('top-dock-tabs');
      this.bodyEl = document.getElementById('top-dock-body');
      this.previewEl = document.getElementById('top-dock-preview');
      if (!this.el) return;
      this.inited = true;
      const col = document.getElementById('top-dock-collapse');
      const cls = document.getElementById('top-dock-close');
      if (col) col.addEventListener('click', () => this.setCollapsed(!this.collapsed));
      if (cls) cls.addEventListener('click', () => { if (this.active) this.close(this.active, { hide: true }); });
    },

    // 顶部停靠判定区：顶栏下边缘附近到下方约 120px
    inZone(x, y) {
      const tb = document.getElementById('topbar');
      if (!tb) return false;
      const r = tb.getBoundingClientRect();
      return y >= r.bottom - 18 && y <= r.bottom + 120 && x >= 0 && x <= window.innerWidth;
    },

    updateDragPreview(kind, x, y) {
      if (!this.previewEl) this.previewEl = document.getElementById('top-dock-preview');
      const p = this.previewEl;
      if (!p) return;
      const inz = this.inZone(x, y);
      if (inz) {
        const tb = document.getElementById('topbar');
        const bottom = tb ? Math.round(tb.getBoundingClientRect().bottom) : 58;
        p.style.top = Math.max(0, bottom - 2) + 'px';
        const lbl = p.querySelector('.top-dock-preview-lbl');
        if (lbl) lbl.textContent = kind === 'rt'
          ? '松开即可把「文本格式工具栏」固定停靠到顶部（Home / Create 下方）'
          : kind === 'flow'
            ? '松开即可把「添加流程」停靠到顶部（Home / Create 下方）'
            : '松开即可把「添加块」停靠到顶部（Home / Create 下方）';
      }
      p.hidden = !inz;
    },

    endDrag(kind, x, y) {
      if (this.previewEl) this.previewEl.hidden = true;
      document.body.classList.remove('td-dragging');
      if (!this.inZone(x, y)) return false;
      if (kind === 'rt') {
        if (SKW.RichText && SKW.RichText.setFixed) SKW.RichText.setFixed(true);
        else this.open('rt');
      } else if (kind === 'add') {
        this.open('add');
        if (SKW.Doc && SKW.Doc.toggleAddDrawer) SKW.Doc.toggleAddDrawer(false);
      } else if (kind === 'flow') {
        this.open('flow');
        if (SKW.FlowMap && SKW.FlowMap.closeDrawer) SKW.FlowMap.closeDrawer();
      }
      if (SKW.app && SKW.app.toast) SKW.app.toast(kind === 'rt' ? '文本格式工具栏已固定到顶部' : kind === 'flow' ? '添加流程已停靠到顶部' : '添加块已停靠到顶部');
      return true;
    },

    open(kind) {
      if (!this.inited) this.init();
      if (!this.el) return;
      if (!this.panes[kind]) {
        if (kind === 'add') this._buildAddPane();
        else if (kind === 'rt') this._buildRtPane();
        else if (kind === 'flow') this._buildFlowPane();
        else return;
      }
      if (!this.panes[kind]) return;
      this.el.hidden = false;
      this.setCollapsed(false);
      this.setActive(kind);
      this._refresh();
    },

    _buildRtPane() {
      if (!SKW.RichText || !SKW.RichText.onDock) return;
      const pane = document.createElement('div');
      pane.className = 'top-dock-pane top-dock-pane-rt';
      const body = document.createElement('div');
      body.className = 'td-rt-body';
      pane.appendChild(body);
      this.bodyEl.appendChild(pane);
      this.panes.rt = {
        pane: pane, body: body, title: '文本格式', icon: 'Aa',
        onRemove: hide => { if (SKW.RichText && SKW.RichText.onUndock) SKW.RichText.onUndock(hide); }
      };
      SKW.RichText.onDock(body);
    },

    _buildAddPane() {
      const pane = document.createElement('div');
      pane.className = 'top-dock-pane top-dock-pane-add';
      const inner = document.createElement('div');
      inner.className = 'td-ribbon-inner';
      const src = document.getElementById('add-drawer-body');
      if (src) {
        Array.from(src.querySelectorAll('.add-cat')).forEach(cat => {
          const items = Array.from(cat.querySelectorAll('button[data-add]'));
          if (!items.length) return;
          const g = document.createElement('div');
          g.className = 'td-group';
          const row = document.createElement('div');
          row.className = 'td-items';
          items.forEach(orig => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'td-item';
            b.dataset.add = orig.dataset.add;
            b.innerHTML = orig.innerHTML;
            b.title = orig.title || orig.dataset.kw || orig.textContent;
            row.appendChild(b);
          });
          const name = cat.querySelector('.add-cat-title');
          const lab = document.createElement('div');
          lab.className = 'td-group-name';
          lab.textContent = name ? name.textContent : '';
          g.append(row, lab);
          inner.appendChild(g);
        });
      }
      pane.appendChild(inner);
      pane.addEventListener('click', e => {
        const b = e.target.closest('button[data-add]');
        if (!b) return;
        e.preventDefault();
        if (SKW.Doc && SKW.Doc.addBlockByType) SKW.Doc.addBlockByType(b.dataset.add);
      });
      this.bodyEl.appendChild(pane);
      this.panes.add = { pane: pane, title: '添加块', icon: '＋' };
    },

    _buildFlowPane() {
      const pane = document.createElement('div');
      pane.className = 'top-dock-pane top-dock-pane-add top-dock-pane-flow';
      const inner = document.createElement('div');
      inner.className = 'td-ribbon-inner';
      const src = document.getElementById('flow-drawer-body');
      if (src) {
        Array.from(src.querySelectorAll('.add-cat')).forEach(cat => {
          const name = cat.querySelector('.add-cat-title');
          const catName = name ? name.textContent : '';
          const acts = Array.from(cat.querySelectorAll('button[data-flow-act]'));
          if (acts.length) {
            const g = document.createElement('div');
            g.className = 'td-group';
            const row = document.createElement('div');
            row.className = 'td-items';
            acts.forEach(orig => {
              const b = document.createElement('button');
              b.type = 'button';
              b.className = 'td-item';
              b.dataset.flowAct = orig.dataset.flowAct;
              b.innerHTML = orig.innerHTML;
              b.title = orig.title || orig.textContent;
              row.appendChild(b);
            });
            const lab = document.createElement('div');
            lab.className = 'td-group-name';
            lab.textContent = catName || '操作';
            g.append(row, lab);
            inner.appendChild(g);
            return;
          }
          // 容器与扩展分组里可能有多排网格（容器 + 虚拟笔记形状），全部收集
          const items = Array.from(cat.querySelectorAll('button[data-type]'));
          if (!items.length) return;
          const g = document.createElement('div');
          g.className = 'td-group';
          const row = document.createElement('div');
          row.className = 'td-items';
          items.forEach(orig => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'td-item';
            b.dataset.type = orig.dataset.type;
            if (orig.dataset.shape) b.dataset.shape = orig.dataset.shape;
            b.innerHTML = orig.innerHTML;
            b.title = orig.title || orig.textContent;
            row.appendChild(b);
          });
          const lab = document.createElement('div');
          lab.className = 'td-group-name';
          lab.textContent = catName;
          g.append(row, lab);
          inner.appendChild(g);
        });
      }
      pane.appendChild(inner);
      pane.addEventListener('click', e => {
        const b = e.target.closest('button[data-type],button[data-flow-act]');
        if (!b) return;
        e.preventDefault();
        if (b.dataset.type) {
          if (SKW.FlowMap && SKW.FlowMap.addFlowNode) SKW.FlowMap.addFlowNode(b.dataset.type);
        } else if (b.dataset.flowAct) {
          const act = b.dataset.flowAct;
          if (act === 'connect') { const o = document.getElementById('btn-connect'); if (o) o.click(); }
          else if (act === 'layout') { if (SKW.FlowMap) SKW.FlowMap.layoutAction('layout'); }
          else if (act === 'fit') { if (SKW.FlowMap) SKW.FlowMap.layoutAction('fit'); }
          else if (act === 'exit') { if (SKW.FlowMap) SKW.FlowMap.exitFlow(); }
        }
      });
      this.bodyEl.appendChild(pane);
      this.panes.flow = { pane: pane, title: '添加流程', icon: '▤' };
    },

    close(kind, opts) {
      const p = this.panes[kind];
      if (!p) return;
      if (p.onRemove) { try { p.onRemove(!!(opts && opts.hide)); } catch (e) { /* ignore */ } }
      if (p.pane && p.pane.parentNode) p.pane.parentNode.removeChild(p.pane);
      delete this.panes[kind];
      if (this.active === kind) {
        const rest = Object.keys(this.panes);
        this.active = rest.length ? rest[0] : null;
      }
      if (this.active) this.setActive(this.active);
      this._refresh();
    },

    // 只收文档面板相关的停靠工具（添加块 / 文本工具栏），保留 Flow 画布的「添加流程」
    closeDocTools() {
      Object.keys(this.panes).forEach(k => {
        if (k === 'add' || k === 'rt') this.close(k, { hide: true });
      });
      this._refresh();
    },

    closeAll() {
      if (this.previewEl) this.previewEl.hidden = true;
      document.body.classList.remove('td-dragging');
      Object.keys(this.panes).forEach(k => this.close(k, { hide: true }));
      if (this.el) this.el.hidden = true;
    },

    isOpen(kind) { return !!this.panes[kind]; },

    setActive(kind) {
      if (!this.panes[kind]) return;
      this.active = kind;
      Object.keys(this.panes).forEach(k => { this.panes[k].pane.hidden = (k !== kind); });
      this._refresh();
    },

    setCollapsed(v) {
      this.collapsed = !!v;
      if (!this.el) return;
      this.el.classList.toggle('collapsed', this.collapsed);
      const btn = document.getElementById('top-dock-collapse');
      if (btn) {
        btn.textContent = this.collapsed ? '⌄' : '⌃';
        btn.title = this.collapsed ? '展开顶部工具区' : '收回顶部工具区';
      }
    },

    _refresh() {
      if (!this.el) return;
      const kinds = Object.keys(this.panes);
      if (!kinds.length) { this.el.hidden = true; this.active = null; this._renderTabs(); return; }
      this.el.hidden = false;
      if (!this.active || !this.panes[this.active]) this.active = kinds[0];
      Object.keys(this.panes).forEach(k => { this.panes[k].pane.hidden = (k !== this.active); });
      this._renderTabs();
      this._syncHead();
    },

    // 只有一个停靠面板时不再显示顶部标签条（标题/关闭都不占顶部，⌃/× 在右下角）
    _syncHead() {
      const head = this.el && this.el.querySelector('.top-dock-head');
      if (head) head.hidden = Object.keys(this.panes).length <= 1;
    },

    _renderTabs() {
      if (!this.tabsEl) return;
      this.tabsEl.innerHTML = '';
      Object.keys(this.panes).forEach(k => {
        const p = this.panes[k];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'top-dock-tab' + (k === this.active ? ' active' : '');
        b.dataset.dockKind = k;
        const ico = document.createElement('span');
        ico.className = 'td-tab-ico';
        ico.textContent = p.icon || '';
        const tx = document.createElement('span');
        tx.textContent = p.title || k;
        b.append(ico, tx);
        b.addEventListener('click', () => this.setActive(k));
        this.tabsEl.appendChild(b);
      });
      this._syncHead();
    }
  };
})();