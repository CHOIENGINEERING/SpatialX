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
      this.fngRegisterDict();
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
        const grp = this._groupAnywhere ? this._groupAnywhere(node.id) : null;
        if (grp && grp === node) {
          node.name = node.title;
          if (SKW.Canvas && SKW.Canvas.renderGroups) SKW.Canvas.renderGroups();
        }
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
        if (willOpen) {
          // Create 只负责入口：点添加块后退出 Create 面板，只保留添加块紧凑小面板（贴小方块）
          this._toggleAddCompact(true);
        } else {
          this.toggleAddDrawer(false);
        }
      });
      const closeBtn = document.getElementById('add-drawer-close');
      if (closeBtn) closeBtn.addEventListener('click', () => this.toggleAddDrawer(false));
      const dockBtn = document.getElementById('add-drawer-dock');
      if (dockBtn) dockBtn.addEventListener('click', () => this._toggleAddCompact(false));
      // 常驻小方块（悬浮盒）：点一下展开 / 收纳，可拖到任意位置
      if (SKW.FabBox) {
        SKW.FabBox.attach('add', {
          icon: '＋',
          slot: 0,
          title: '内容块：点击展开 / 收起面板（可拖动）',
          isOpen: () => this._addDrawerVisible(),
          onToggle: next => this._toggleAddCompact(next)
        });
      }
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
      const h = U.clamp(Math.min(Math.round(drawer.offsetHeight) || 420, 440), 190, Math.max(190, vh - minTop - 8));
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
      const w = U.clamp(g.width || 318, 236, Math.max(236, Math.min(330, vw - 8)));
      const h = U.clamp(g.height || 420, 190, Math.max(190, Math.min(440, vh - minTop - 8)));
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
      // 不再显示「请先在右侧打开一个节点/文档」提示；未打开文档时添加会自动打开默认文档
      el.hidden = true;
      el.classList.remove('no-target');
      el.textContent = '';
      el.title = node ? ('添加到：' + (node.title || '未命名文档')) : '';
    },

    // 未打开文档时：自动打开 / 选中当前（或默认第一个）可写节点文档；没有节点就新建一个
    ensureOpenDoc() {
      let node = this._currentOpenDoc();
      if (node) return node;
      const st = SKW.Store && SKW.Store.state;
      if (!st) return null;
      const nodes = Array.isArray(st.nodes) ? st.nodes : [];
      const pick = () => {
        const selId = SKW.app && SKW.app.selectedNodeId;
        let n = nodes.find(x => x.id === selId);
        if (n) return n;
        n = nodes.find(x => x.id === this.pinNodeId);
        if (n) return n;
        return nodes.find(x => (x.doc_blocks || []).length) || nodes[0] || null;
      };
      let target = pick();
      if (!target && SKW.app && SKW.app.createNode) {
        target = SKW.app.createNode({ title: '未命名概念', blocks: [{ type: 'paragraph', text: '' }] });
      }
      if (!target) return null;
      if (this.panelClosed) { this.panelClosed = false; if (this._savePanelState) this._savePanelState(); }
      if (SKW.app && SKW.app.selectNode) SKW.app.selectNode(target.id);
      else { this.pinNodeId = target.id; this.render(); }
      return this._currentOpenDoc() || this.getNode() || target;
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
      if (SKW.FabBox) SKW.FabBox.sync('add');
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

    // 添加块面板当前是否真的显示在屏幕上（Create 面板开着或已「独立」）
    _addDrawerVisible() {
      const d = this.els.drawer;
      if (!d || d.hidden) return false;
      return document.body.classList.contains('create-mode') || d.classList.contains('is-liberated');
    },

    // 小方块悬浮盒 ↔ 添加块面板：展开（贴着小方块）或收纳为小方块
    _toggleAddCompact(next) {
      const drawer = this.els.drawer;
      if (!drawer) return;
      if (next) {
        drawer.classList.add('is-liberated');
        if (SKW.Pockets && SKW.Pockets.viewMode && SKW.Pockets.viewMode() === 'create' && SKW.Pockets.showHome) SKW.Pockets.showHome(true);
        this.toggleAddDrawer(true);
        this._anchorAddDrawerToFab();
        this._refreshAddTarget(this._currentOpenDoc());
        if (SKW.FabBox) SKW.FabBox.sync('add');
      } else {
        this.toggleAddDrawer(false);
        if (SKW.FabBox) SKW.FabBox.sync('add');
      }
    },

    // 把添加块面板摆到小方块旁边（上方放不下就放右下），保持紧凑不盖整行
    _anchorAddDrawerToFab() {
      const drawer = this.els.drawer;
      if (!drawer || !SKW.FabBox) return;
      const fr = SKW.FabBox.rect('add');
      if (!fr) return;
      const minTop = this._addDrawerMinTop();
      const vw = window.innerWidth, vh = window.innerHeight;
      const w = U.clamp(Math.round(drawer.offsetWidth) || 300, 236, Math.max(236, Math.min(330, vw - 8)));
      const h = U.clamp(Math.round(drawer.offsetHeight) || 420, 190, Math.max(190, Math.min(440, vh - minTop - 8)));
      let left = fr.right + 8;
      if (left + w > vw - 6) left = fr.left - w - 8;
      let top = fr.top - h + SKW.FabBox.SIZE;
      if (top < minTop) top = minTop;
      drawer.style.width = w + 'px';
      drawer.style.height = h + 'px';
      drawer.style.left = U.clamp(Math.round(left), 4, Math.max(4, vw - w - 4)) + 'px';
      drawer.style.top = U.clamp(Math.round(top), minTop, Math.max(minTop, vh - h - 8)) + 'px';
      drawer.style.right = 'auto';
      drawer.style.bottom = 'auto';
      this._saveAddDrawerGeom();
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
      if (SKW.TopDock) (SKW.TopDock.closeDocTools ? SKW.TopDock.closeDocTools() : SKW.TopDock.closeAll());
      if (SKW.CanvasShow && SKW.CanvasShow.onDocPanelClosed) SKW.CanvasShow.onDocPanelClosed();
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

    // 跨 Flow 找节点：图谱里点到的节点可能属于别的工作区，不切 active tab 也能打开它的文档
    _nodeAnywhere(id) {
      if (!id) return null;
      const st = SKW.Store && SKW.Store.state;
      if (!st) return null;
      const ws = st.workspaces || [];
      for (let i = 0; i < ws.length; i++) {
        const hit = (ws[i].nodes || []).find(n => n.id === id);
        if (hit) return hit;
      }
      return null;
    },

    _groupAnywhere(id) {
      if (!id) return null;
      const st = SKW.Store && SKW.Store.state;
      if (!st) return null;
      const hit = (st.groups || []).find(g => g && g.id === id);
      if (hit) return hit;
      const wss = st.workspaces || [];
      for (let i = 0; i < wss.length; i++) {
        const g = (wss[i].groups || []).find(x => x && x.id === id);
        if (g) return g;
      }
      return null;
    },

    // 泳道 / 分区容器充当文档宿主：补全 title / doc_blocks / sources 字段后可直接渲染
    _asGroupDoc(g) {
      if (!g || (g.kind !== 'lane' && g.kind !== 'zone' && g.kind !== 'frame')) return null;
      if (!Array.isArray(g.doc_blocks)) g.doc_blocks = [];
      if (!Array.isArray(g.sources)) g.sources = [];
      if (!g.title) g.title = g.name || '';
      if (typeof g.summary !== 'string') g.summary = '';
      return g;
    },

    getNode() {
      const id = SKW.app.selectedNodeId;
      if (id) {
        const n = SKW.Store.state.nodes.find(n => n.id === id) || this._nodeAnywhere(id);
        if (n) return n;
        const g = this._asGroupDoc(this._groupAnywhere(id));
        if (g) return g;
      }
      // 画布未选中时，继续展示上次在文档面板里打开的节点（面板开关独立于画布选择）
      if (this.pinNodeId) {
        const pinned = (SKW.Store.state.nodes || []).find(n => n.id === this.pinNodeId) || this._nodeAnywhere(this.pinNodeId);
        if (pinned) return pinned;
        const pg = this._asGroupDoc(this._groupAnywhere(this.pinNodeId));
        if (pg) return pg;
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
      const isDocTarget = (SKW.Store.state.nodes || []).some(n => n.id === node.id) || !!this._groupAnywhere(node.id);
      if (node.id && isDocTarget && this.pinNodeId !== node.id) {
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
      // 右侧文档里的视频打上同步标记（与 Flow 节点内视频按媒体块 id 双向同步）
      if (SKW.NodeVideo && SKW.NodeVideo.onDocRender) SKW.NodeVideo.onDocRender();

      const widgetCount = (node.doc_blocks || []).filter(b => b.type === 'widget').length;
      const embedCount = (node.doc_blocks || []).filter(b => b.type === 'flowembed' || b.type === 'minichart').length;
      const st = SKW.Store.state;
      const aws = (st.workspaces || []).find(w => w.id === st.activeWorkspaceId);
      const hasIn = w => !!(w && (w.nodes || []).some(n => n.id === node.id));
      const nodeWs = (hasIn(aws) ? aws : (st.workspaces || []).find(hasIn)) || aws;
      const isWsDoc = nodeWs && node === nodeWs.doc;
      this.els.meta.textContent = (nodeWs ? 'Flow：' + nodeWs.name + (isWsDoc ? ' · 关联文档' : ' · 节点「' + (node.title || '') + '」') + ' · ' : '') +
        (node.doc_blocks || []).length + ' 个块 · ' + widgetCount + ' 个可交互块' +
        (embedCount ? ' · ' + embedCount + ' 个嵌入块' : '') + ' · 本地自动保存';
      this.renderFoot(node);
      this.els.blocks.scrollTop = 0;
    },

    renderFoot(node) {
      let html = '';
      if (node.sources && node.sources.length) {
        html += '<div class="doc-sources"><b>来源</b> ' + node.sources.map(s => U.esc(s)).join(' · ') + '</div>';
      }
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
        case 'flowembed': return this.renderFlowEmbed(block);
        case 'minichart': return this.renderMiniChart(block);
        case 'fngraph': return this.renderFnGraph(block);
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
      const svl = d => '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
      const mkBtn = (text, title, cls) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'formula-ebtn' + (cls ? ' ' + cls : '');
        if (/^\s*</.test(text)) b.innerHTML = text; else b.textContent = text;
        if (title) { b.title = title; b.setAttribute('aria-label', title); }
        // 不抢焦点，避免点按钮触发 textarea blur
        b.addEventListener('pointerdown', e => e.preventDefault());
        return b;
      };

      // 对齐（左 / 中 / 右）：纯线性图标
      const alignWrap = document.createElement('div');
      alignWrap.className = 'formula-align';
      const alignBtns = [];
      const ALIGN_ICO = {
        left: svl('<path d="M4 6h16M4 12h10M4 18h16"/>'),
        center: svl('<path d="M4 6h16M7 12h10M4 18h16"/>'),
        right: svl('<path d="M4 6h16M10 12h10M4 18h16"/>')
      };
      [['left', '左对齐'], ['center', '居中'], ['right', '右对齐']].forEach(([val, lab]) => {
        const b = mkBtn(ALIGN_ICO[val], '公式对齐：' + lab, 'formula-align-btn');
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

      const btnCopyTex = mkBtn(svl('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>'), '复制 LaTeX 源码');
      const btnCopyRender = mkBtn(svl('<path d="M17 5H7l5 7-5 7h10"/>'), '复制渲染后的公式文本');
      const btnCancel = mkBtn(svl('<path d="M6 6l12 12M18 6L6 18"/>'), '取消 (Esc)');
      const btnSave = mkBtn(svl('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), '保存 (Enter)', 'primary');
      bar.append(btnCopyTex, btnCopyRender, btnCancel, btnSave);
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

      // 右键：干净基础菜单（编辑公式 / 复制 LaTeX；由 SKW.FormulaAnalyze.openMenu 挂 body）
      box.addEventListener('contextmenu', e => {
        if (editing) return;
        if (!SKW.FormulaAnalyze || typeof SKW.FormulaAnalyze.openMenu !== 'function') return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        SKW.FormulaAnalyze.openMenu(e.clientX, e.clientY, block, this.formulaLatex(block));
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
        dblLayer.title = '双击打开图片设置';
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
      const snap = JSON.stringify({ layout: block.layout, width: block.width, align: block.align, radius: block.radius, border: block.border, freeSide: block.freeSide, caption: block.caption, captionHtml: block.captionHtml, notes: block.notes, source: block.source, video: block.video, linkedNodeId: block.linkedNodeId });
      const redraw = () => { this.render(); this.schedule(); SKW.Canvas.renderAll(); };
      const drawer = document.createElement('div');
      drawer.className = 'media-drawer' + (this._mdCollapsed ? ' is-collapsed' : '');
      if (this._mdW) drawer.style.width = this._mdW + 'px';
      if (this._mdPos) {
        drawer.style.left = this._mdPos.left + 'px';
        drawer.style.top = this._mdPos.top + 'px';
      }
      drawer.addEventListener('pointerdown', e => e.stopPropagation());
      drawer.addEventListener('dblclick', e => e.stopPropagation());
      drawer.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.closeMediaDrawer(block); }
      });

      const svgIco = d => '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
      const IC = {
        top: svgIco('<rect x="4" y="4" width="16" height="9" rx="1.5"/><path d="M4 17h16M4 20.5h10"/>'),
        bottom: svgIco('<rect x="4" y="11" width="16" height="9" rx="1.5"/><path d="M4 5h16M4 8.5h10"/>'),
        left: svgIco('<rect x="3" y="5" width="8" height="14" rx="1.5"/><path d="M14 7h7M14 11h7M14 15h5"/>'),
        right: svgIco('<rect x="13" y="5" width="8" height="14" rx="1.5"/><path d="M3 7h7M3 11h7M3 15h5"/>'),
        floatLeft: svgIco('<rect x="3" y="4" width="7" height="6" rx="1.5"/><path d="M12 5h9M12 8.5h9M3 13h18M3 17h18M3 21h12"/>'),
        floatRight: svgIco('<rect x="14" y="4" width="7" height="6" rx="1.5"/><path d="M3 5h9M3 8.5h9M3 13h18M3 17h18M3 21h12"/>'),
        free: svgIco('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'),
        alignLeft: svgIco('<path d="M4 6h16M4 11h11M4 16h16M4 21h11"/>'),
        alignCenter: svgIco('<path d="M4 6h16M6.5 11h11M4 16h16M6.5 21h11"/>'),
        alignRight: svgIco('<path d="M4 6h16M9 11h11M4 16h16M9 21h11"/>'),
        fit: svgIco('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 12h8M8 12l2-2M8 12l2 2M16 12l-2-2M16 12l-2 2"/>'),
        radius: svgIco('<path d="M4 20V10a6 6 0 0 1 6-6h10"/>'),
        border: svgIco('<rect x="4" y="4" width="16" height="16" rx="2"/>'),
        zoom: svgIco('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.2-4.2M8.5 11h5M11 8.5v5"/>'),
        file: svgIco('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="M4 17l5-5 4 4 3-3 4 4"/>'),
        url: svgIco('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
        link: svgIco('<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 11l7.6-4M8.2 13l7.6 4"/>'),
        unlink: svgIco('<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 11l7.6-4M8.2 13l7.6 4M4 4l16 16"/>'),
        wider: svgIco('<path d="M3 5v14M21 5v14M7 12h10M7 12l2.5-2.5M7 12l2.5 2.5M17 12l-2.5-2.5M17 12l-2.5 2.5"/>'),
        narrower: svgIco('<path d="M3 5v14M21 5v14M7 12h10M10 9.5L7.5 12 10 14.5M14 9.5L16.5 12 14 14.5"/>'),
        check: svgIco('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
        cancel: svgIco('<path d="M6 6l12 12M18 6L6 18"/>'),
        collapse: svgIco('<path d="M14 6l-6 6 6 6"/>')
      };
      const mkBtn = (label, title, onClick, active, cls) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mt-btn' + (active ? ' active' : '') + (cls ? ' ' + cls : '');
        if (/^\s*</.test(label)) b.innerHTML = label; else b.textContent = label;
        b.title = title || ''; b.setAttribute('aria-label', title || '');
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
      const ht = document.createElement('div'); ht.className = 'md-title'; ht.textContent = '图片设置';
      headTxt.append(ht);
      const headBtns = document.createElement('div');
      headBtns.className = 'md-head-btns';
      const collapse = document.createElement('button');
      collapse.type = 'button'; collapse.className = 'md-collapse'; collapse.innerHTML = IC.collapse;
      collapse.title = '收起面板（只留左侧细轨道，不挡预览）';
      collapse.addEventListener('click', e => {
        e.stopPropagation();
        this._mdCollapsed = true;
        drawer.classList.add('is-collapsed');
      });
      const stepW = delta => {
        const cur = drawer.getBoundingClientRect().width || 232;
        const w = U.clamp(Math.round(cur + delta), 140, 560);
        drawer.style.width = w + 'px';
        this._mdW = w;
      };
      const btnNarrow = document.createElement('button');
      btnNarrow.type = 'button'; btnNarrow.className = 'md-collapse'; btnNarrow.innerHTML = IC.narrower;
      btnNarrow.title = '缩小面板宽度'; btnNarrow.setAttribute('aria-label', '缩小面板宽度');
      btnNarrow.addEventListener('click', e => { e.stopPropagation(); stepW(-28); });
      const btnWide = document.createElement('button');
      btnWide.type = 'button'; btnWide.className = 'md-collapse'; btnWide.innerHTML = IC.wider;
      btnWide.title = '放大面板宽度'; btnWide.setAttribute('aria-label', '放大面板宽度');
      btnWide.addEventListener('click', e => { e.stopPropagation(); stepW(28); });
      headBtns.append(btnNarrow, btnWide, collapse);
      head.append(headTxt, headBtns);
      drawer.appendChild(head);

      // 收起态轨道：点它重新展开
      const rail = document.createElement('button');
      rail.type = 'button'; rail.className = 'md-rail'; rail.textContent = '图片设置 ›';
      rail.title = '展开图片设置';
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
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (drag) { this._mdPos = { left: drag.cx, top: drag.cy }; drag = null; }
      };
      head.addEventListener('pointerdown', e => {
        if (e.target.closest && e.target.closest('button')) return;
        e.preventDefault();
        const r = drawer.getBoundingClientRect();
        drag = { sx: e.clientX, sy: e.clientY, x: r.left, y: r.top, cx: r.left, cy: r.top };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });

      // 布局（图文混排，图/GIF/视频统一）
      const secLayout = section('图文布局');
      const lrow = row(secLayout);
      [['top', '上图下字', 'top'], ['bottom', '下图上字', 'bottom'], ['left', '左图右字', 'left'], ['right', '右图左字', 'right'], ['float-left', '浮动左', 'floatLeft'], ['float-right', '浮动右', 'floatRight'], ['free', '自由', 'free']]
        .forEach(([k, lbl, ico]) => lrow.appendChild(mkBtn(IC[ico], '图文布局：' + lbl, () => { block.layout = k; redraw(); }, (block.layout || 'top') === k)));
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
      const resetW = mkBtn(IC.fit, '清除自定义宽度，恢复容器自适应', () => { applyW(null, 'reset'); this.schedule(); SKW.Canvas.renderAll(); });
      srow.append(slider, pctLab, num, pxLab, resetW);
      applyW(block.width == null ? null : Number(block.width), 'init');
      drawer.appendChild(secSize);

      // 对齐
      const secAlign = section('对齐');
      const arow = row(secAlign);
      [['left', '左对齐', 'alignLeft'], ['center', '居中', 'alignCenter'], ['right', '右对齐', 'alignRight']]
        .forEach(([a, lbl, ico]) => arow.appendChild(mkBtn(IC[ico], '媒体对齐：' + lbl, () => { block.align = a; redraw(); }, (block.align || 'center') === a)));
      arow.appendChild(mkBtn(IC.free, '自由环绕：媒体与文字自由排布，可拖动/拉宽调整', () => { block.layout = 'free'; redraw(); }, (block.layout || 'top') === 'free'));
      drawer.appendChild(secAlign);

      // 外观
      const secLook = section('外观');
      const krow = row(secLook);
      krow.appendChild(mkBtn(IC.radius, '循环切换圆角 0 / 6 / 12 / 20', () => {
        const seq = [0, 6, 12, 20];
        const i = seq.indexOf(Number(block.radius) || 0);
        block.radius = seq[(i + 1) % seq.length];
        redraw();
      }));
      krow.appendChild(mkBtn(IC.border, '切换边框', () => { block.border = block.border === false; redraw(); }, block.border !== false));
      drawer.appendChild(secLook);

      // 媒体来源（替换 / URL / 放大 / 关联节点）
      const secMedia = section('媒体');
      const mrow = row(secMedia);
      if (block.src) {
        mrow.appendChild(mkBtn(IC.zoom, '放大预览当前媒体', () => this.openLightbox(SKW.Store.resolveSrc(block.src), block.mediaType, block.caption)));
      }
      mrow.appendChild(mkBtn(IC.file, '从本地选择图片 / GIF / 视频', () => {
        this.pickMedia(block.mediaType === 'video' ? 'video' : 'image', { replaceBlockId: block.id });
      }));
      const urlRow = document.createElement('div');
      urlRow.className = 'media-url-row md-url-row';
      urlRow.hidden = true;
      const urlInput = document.createElement('input');
      urlInput.type = 'url'; urlInput.className = 'media-url-input'; urlInput.spellcheck = false;
      urlInput.placeholder = '粘贴图片 / GIF / 视频 URL，回车或点「添加」本地保存…';
      const urlGo = document.createElement('button');
      urlGo.type = 'button'; urlGo.className = 'mt-btn primary'; urlGo.innerHTML = IC.check;
      urlGo.title = '添加 URL'; urlGo.setAttribute('aria-label', '添加 URL');
      const doUrl = async () => {
        const u = urlInput.value.trim();
        if (!u) { urlInput.focus(); return; }
        urlGo.disabled = true; urlGo.title = '下载中…';
        const ok = await this.addMediaFromUrl(u, { block: block, node: this.getNode() });
        urlGo.disabled = false; urlGo.title = '添加 URL';
        if (ok) this.render();
      };
      urlGo.addEventListener('click', doUrl);
      urlInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doUrl(); } });
      urlRow.append(urlInput, urlGo);
      mrow.appendChild(mkBtn(IC.url, '通过 URL 替换/添加媒体（下载到本地 assets/uploads）', () => { urlRow.hidden = !urlRow.hidden; if (!urlRow.hidden) urlInput.focus(); }));
      mrow.appendChild(mkBtn(IC.link, '关联到流程图 / 知识地图中的节点', () => this.openNodePicker(block)));
      if (block.linkedNodeId) {
        const tgt = (SKW.Store.state.nodes || []).find(n => n.id === block.linkedNodeId);
        mrow.appendChild(mkBtn(IC.unlink, '解除媒体关联', () => { this.unlinkMediaFromNode(block); redraw(); }, true));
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

      // 底部：确定 / 取消（纯图标）
      const foot = document.createElement('div');
      foot.className = 'md-foot';
      foot.appendChild(mkBtn(IC.cancel, '取消 (Esc)', () => {
        try { Object.assign(block, JSON.parse(snap)); } catch (e) { /* ignore */ }
        this.closeMediaDrawer(block);
        this.render(); this.schedule(); SKW.Canvas.renderAll();
      }));
      foot.appendChild(mkBtn(IC.check, '保存并收起，回到干净展示态', () => this.closeMediaDrawer(block), false, 'md-done'));
      drawer.appendChild(foot);

      // 右侧拖拽边缘：调整面板宽度（记住宽度）
      const rz = document.createElement('div');
      rz.className = 'md-resize';
      rz.title = '拖拽调整图片设置面板宽度';
      rz.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        const sx = e.clientX, sw = drawer.getBoundingClientRect().width;
        const mv = ev => {
          const w = U.clamp(Math.round(sw + (ev.clientX - sx)), 160, 520);
          drawer.style.width = w + 'px';
          this._mdW = w;
        };
        const up = () => {
          window.removeEventListener('pointermove', mv);
          window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', up);
        };
        window.addEventListener('pointermove', mv);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
      });
      drawer.appendChild(rz);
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

    // ══════════════════════════════════════════════════════════════════
    // 可视化 → 函数图块（fngraph）：选 Tool → 函数图 保存的快照，在文档里持续运行
    //   快照数据存 localStorage 'skw_tg_snaps_v1'（由 js/tool-graph.js 读写）；
    //   块里内嵌一份快照副本（block.snap），刷新后不依赖 localStorage 也在。
    // ══════════════════════════════════════════════════════════════════
    fngRegisterDict() {
      if (this._fngDictDone || !SKW.I18n || !SKW.I18n.addDict) return;
      this._fngDictDone = true;
      SKW.I18n.addDict({
        '可视化': 'Visualization',
        '选择已保存的快照': 'Choose a saved snapshot',
        '替换快照': 'Replace snapshot',
        '还没有保存的快照 · 在函数图里点右上角「保存」创建': 'No snapshots yet — click "Save" at the top right of Function Graph',
        '打开函数图 →': 'Open Function Graph →',
        '继续': 'Resume',
        '快照': 'Snapshot',
        '条曲线': 'curves',
        '条曲线单': 'curve',
        '重新选择快照': 'Choose snapshot',
        '暂停 / 继续': 'Pause / Resume',
        '快照已被删除或不可用': 'Snapshot was deleted or is unavailable'
      });
    },
    fngSnapshots() {
      try {
        if (SKW.FunctionGraph && typeof SKW.FunctionGraph.getSnapshots === 'function') return SKW.FunctionGraph.getSnapshots() || [];
      } catch (e) { /* ignore */ }
      return [];
    },
    fngSnapshot(id) {
      try {
        if (SKW.FunctionGraph && typeof SKW.FunctionGraph.getSnapshot === 'function') return SKW.FunctionGraph.getSnapshot(id);
      } catch (e) { /* ignore */ }
      return null;
    },
    fngSnapOf(block) {
      if (block && block.snap && typeof block.snap === 'object') return block.snap;
      const live = this.fngSnapshot(block && block.snapId);
      return live ? live.data : null;
    },
    fngFmt(v) {
      if (!isFinite(v)) return '–';
      const a = Math.abs(v);
      if (a < 1e-9) return '0';
      let s = a >= 100 ? Number(v).toFixed(1) : Number(v).toFixed(2);
      if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
      if (s === '-0') s = '0';
      return s;
    },
    fngSnapMeta(it) {
      const T = s => (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;
      const d = (it && it.data) || {};
      const tg = d.toggles || {};
      const rows = Array.isArray(d.rows) ? d.rows : [];
      const names = rows.map(r => String((r && r.expr) || '').trim()).filter(Boolean);
      const parts = [names.length + ' ' + T(names.length === 1 ? '条曲线单' : '条曲线')];
      if (names[0]) {
        const first = names[0].replace(/^y\s*=\s*/, '');
        parts.push('y = ' + (first.length > 18 ? first.slice(0, 17) + '…' : first));
      }
      const onNames = [];
      if (tg.trace) onNames.push(T('追踪点'));
      if (tg.ext) onNames.push(T('极值'));
      if (tg.mid) onNames.push(T('中点'));
      if (tg.zero) onNames.push(T('零点'));
      if (tg.inter) onNames.push(T('交点'));
      if (tg.infl) onNames.push(T('拐点'));
      if (tg.area) onNames.push(T('面积'));
      if (onNames.length) parts.push(onNames.join(' · '));
      return parts.join(' · ');
    },
    openFnGraphPicker(opts) {
      opts = opts || {};
      this.fngRegisterDict();
      const T = s => (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;
      let node = opts.node || this._currentOpenDoc() || this.ensureOpenDoc();
      if (!node) { if (SKW.app && SKW.app.toast) SKW.app.toast('没有可写入的文档'); return; }
      const snaps = this.fngSnapshots();
      document.querySelectorAll('.fng-pick-mask').forEach(el => el.remove());
      const mask = document.createElement('div');
      mask.className = 'fng-pick-mask';
      const box = document.createElement('div');
      box.className = 'fng-pick';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      const head = document.createElement('div');
      head.className = 'fng-pick-head';
      const title = document.createElement('div');
      title.className = 'fng-pick-title';
      title.textContent = opts.replaceBlockId ? T('替换快照') : T('选择已保存的快照');
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'fng-pick-x'; x.textContent = '×';
      x.title = T('关闭') || '关闭'; x.setAttribute('aria-label', '关闭');
      head.append(title, x);
      const list = document.createElement('div');
      list.className = 'fng-pick-list';
      const foot = document.createElement('div');
      foot.className = 'fng-pick-foot';
      const close = () => { mask.remove(); document.removeEventListener('keydown', onKey, true); };
      const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
      x.addEventListener('click', close);
      mask.addEventListener('pointerdown', e => { if (e.target === mask) close(); });
      if (!snaps.length) {
        const empty = document.createElement('div');
        empty.className = 'fng-pick-empty';
        empty.textContent = T('还没有保存的快照 · 在函数图里点右上角「保存」创建');
        list.appendChild(empty);
      } else {
        snaps.forEach(it => {
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'fng-pick-row';
          row.dataset.snapId = it.id;
          if (opts.replaceBlockId) {
            const cur = (node.doc_blocks || []).find(b => b.id === opts.replaceBlockId);
            if (cur && cur.snapId === it.id) row.classList.add('is-current');
          }
          const top = document.createElement('span');
          top.className = 'fng-pick-top';
          const nm = document.createElement('span');
          nm.className = 'fng-pick-name';
          nm.textContent = it.name || it.id || '—';
          const dots = document.createElement('span');
          dots.className = 'fng-pick-dots';
          ((it.data && it.data.rows) || []).slice(0, 6).forEach(r => {
            const d = document.createElement('i');
            d.className = 'fng-dot';
            d.style.background = (r && r.color) || '';
            dots.appendChild(d);
          });
          top.append(nm, dots);
          const meta = document.createElement('span');
          meta.className = 'fng-pick-meta';
          meta.textContent = this.fngSnapMeta(it);
          row.append(top, meta);
          row.addEventListener('click', () => {
            const live = this.fngSnapshot(it.id);
            const data = live ? live.data : it.data;
            if (!data) return;
            close();
            if (opts.replaceBlockId) {
              const blk = (node.doc_blocks || []).find(b => b.id === opts.replaceBlockId);
              if (!blk) return;
              blk.snapId = it.id;
              blk.snapName = it.name || '';
              blk.snap = U.deepClone(data);
            } else {
              node.doc_blocks.push({
                type: 'fngraph', id: U.uid('b'),
                snapId: it.id, snapName: it.name || '', snap: U.deepClone(data)
              });
            }
            this.render();
            SKW.app.persist();
            SKW.Canvas.renderAll();
            if (!opts.replaceBlockId) this.els.blocks.scrollTop = this.els.blocks.scrollHeight;
            if (SKW.app.toast) SKW.app.toast((opts.replaceBlockId ? '已替换快照：' : '已添加函数图：') + (it.name || ''));
          });
          list.appendChild(row);
        });
      }
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'fng-pick-open';
      openBtn.textContent = T('打开函数图 →');
      openBtn.addEventListener('click', () => {
        close();
        if (SKW.FunctionGraph && SKW.FunctionGraph.open) SKW.FunctionGraph.open();
      });
      foot.appendChild(openBtn);
      box.append(head, list, foot);
      mask.appendChild(box);
      document.body.appendChild(mask);
      document.addEventListener('keydown', onKey, true);
    },
    renderFnGraph(block) {
      this.fngRegisterDict();
      const T = s => (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;
      const host = document.createElement('div');
      host.className = 'fng-host';
      const data = this.fngSnapOf(block);
      if (!SKW.FunctionGraph || typeof SKW.FunctionGraph.mountView !== 'function') {
        const msg = document.createElement('div');
        msg.className = 'fng-empty';
        msg.textContent = '函数图模块未加载';
        host.appendChild(msg);
        return this.wrapBlock(block, host, '');
      }
      if (!data) {
        const empty = document.createElement('div');
        empty.className = 'fng-empty';
        const txt = document.createElement('span');
        txt.textContent = '「' + (block.snapName || block.snapId || '') + '」' + T('快照已被删除或不可用');
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'fng-linkbtn'; b.textContent = T('重新选择快照');
        b.addEventListener('click', () => this.openFnGraphPicker({ replaceBlockId: block.id }));
        empty.append(txt, b);
        host.appendChild(empty);
        return this.wrapBlock(block, host, '');
      }

      const card = document.createElement('div');
      card.className = 'fng-card';

      const head = document.createElement('div');
      head.className = 'fng-head';
      const ico = document.createElement('span');
      ico.className = 'fng-ico';
      ico.setAttribute('aria-hidden', 'true');
      ico.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4v16h16"/><path d="M7 16c2.2-8 4.2-10.4 6.4-6.2s4.2 4.4 6.8-1.8"/></svg>';
      const name = document.createElement('span');
      name.className = 'fng-name';
      name.textContent = block.snapName || '函数图';
      name.title = block.snapName || '';
      const acts = document.createElement('span');
      acts.className = 'fng-acts';
      const btnPlay = document.createElement('button');
      btnPlay.type = 'button'; btnPlay.className = 'fng-act'; btnPlay.textContent = T('暂停'); btnPlay.title = T('暂停 / 继续');
      const btnSwap = document.createElement('button');
      btnSwap.type = 'button'; btnSwap.className = 'fng-act'; btnSwap.textContent = T('替换快照');
      const btnOpen = document.createElement('button');
      btnOpen.type = 'button'; btnOpen.className = 'fng-act'; btnOpen.textContent = T('函数图');
      btnOpen.title = T('在函数图中打开');
      acts.append(btnPlay, btnSwap, btnOpen);
      head.append(ico, name, acts);

      const plot = document.createElement('div');
      plot.className = 'fng-plot';
      const cv = document.createElement('canvas');
      cv.className = 'fng-canvas';
      plot.appendChild(cv);
      const formulas = document.createElement('div');
      formulas.className = 'fng-formulas';
      const vals = document.createElement('div');
      vals.className = 'fng-vals';
      card.append(head, plot, formulas, vals);
      host.appendChild(card);

      let lastSummary = null;
      const paintInfo = (summary) => {
        if (!summary) return;
        lastSummary = summary;
        const Tr = s => (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;
        btnPlay.textContent = summary.playing ? Tr('暂停') : Tr('继续');
        formulas.innerHTML = '';
        const hidden = summary.hiddenRows || [];
        const rows = (summary.rows || []).concat(hidden);
        rows.forEach(r => {
          const chip = document.createElement('span');
          chip.className = 'fng-frow' + (hidden.indexOf(r) >= 0 ? ' is-hidden' : '');
          const dot = document.createElement('i');
          dot.className = 'fng-dot';
          if (r.color) dot.style.background = r.color;
          const tx = document.createElement('span');
          tx.className = 'fng-expr';
          tx.textContent = 'y = ' + String(r.expr || '').trim().replace(/^y\s*=\s*/, '');
          chip.append(dot, tx);
          formulas.appendChild(chip);
        });
        formulas.hidden = rows.length === 0;
        vals.innerHTML = '';
        const F = summary.feats || {};
        const items = [];
        const add = (label, list, fmt) => {
          if (!list || !list.length) return;
          const shown = list.slice(0, 3).map(fmt);
          let txt = label + ' ' + shown.join('，');
          if (list.length > 3) txt += ' +' + (list.length - 3);
          items.push(txt);
        };
        add(Tr('极值'), F.ext, e => '(' + this.fngFmt(e.x) + ', ' + this.fngFmt(e.y) + ')');
        add(Tr('中点'), F.mid, m => '(' + this.fngFmt(m.x) + ', ' + this.fngFmt(m.y) + ')');
        add(Tr('零点'), F.zero, z => '(' + this.fngFmt(z.x) + ', 0)');
        add(Tr('交点'), F.inter, p => '(' + this.fngFmt(p.x) + ', ' + this.fngFmt(p.y) + ')');
        add(Tr('拐点'), F.infl, p => '(' + this.fngFmt(p.x) + ', ' + this.fngFmt(p.y) + ')');
        add(Tr('面积'), F.area, a => this.fngFmt(a.value));
        items.forEach(t => {
          const el = document.createElement('span');
          el.className = 'fng-val';
          el.textContent = t;
          vals.appendChild(el);
        });
        vals.hidden = items.length === 0;
      };

      const api = SKW.FunctionGraph.mountView(cv, data, { onSummary: paintInfo });
      if (!api) {
        const msg = document.createElement('div');
        msg.className = 'fng-empty';
        msg.textContent = T('函数图模块未加载');
        host.innerHTML = '';
        host.appendChild(msg);
        return this.wrapBlock(block, host, '');
      }
      if (typeof api.destroy === 'function') this.cleanups.push(() => api.destroy());
      paintInfo(api.getSummary());

      btnPlay.addEventListener('click', () => {
        if (api.isPlaying()) api.pause(); else api.play();
        paintInfo(api.getSummary());
      });
      btnSwap.addEventListener('click', () => this.openFnGraphPicker({ replaceBlockId: block.id }));
      btnOpen.addEventListener('click', () => {
        if (!SKW.FunctionGraph || !SKW.FunctionGraph.open) return;
        try { if (block.snapId && SKW.FunctionGraph.loadSnapshot) SKW.FunctionGraph.loadSnapshot(block.snapId); } catch (e) { /* ignore */ }
        SKW.FunctionGraph.open();
      });
      const onLang = () => {
        btnSwap.textContent = T('替换快照');
        btnOpen.textContent = T('函数图');
        btnPlay.title = T('暂停 / 继续');
        btnOpen.title = T('在函数图中打开');
        paintInfo(lastSummary || api.getSummary());
      };
      window.addEventListener('skw-lang-change', onLang);
      this.cleanups.push(() => window.removeEventListener('skw-lang-change', onLang));

      return this.wrapBlock(block, host, '');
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
      // 自动绑定右侧当前打开的文档 / 节点；未打开时自动打开（或新建）默认文档，直接进入操作
      let node = this._currentOpenDoc();
      if (!node) node = this.ensureOpenDoc();
      if (!node) {
        this._refreshAddTarget(null);
        if (SKW.app && SKW.app.toast) SKW.app.toast('没有可写入的文档');
        return;
      }
      this._refreshAddTarget(node);
      if (type === 'fngraph') {
        // 可视化 → 函数图：先弹快照选择器（无快照时给轻提示并可打开函数图），选中后建块
        this.openFnGraphPicker({ node: node });
        return;
      }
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
        type: 'widget', kind: 'quadratic_curve',
        title: SKW.Widgets.defaultTitle('quadratic_curve'),
        note: '二次函数 · 抛物线演示',
        params: SKW.Widgets.defaultParams('quadratic_curve')
      };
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

  // ---------------- 顶部停靠工具区（Home / Create 顶栏正下方，全宽长条；多面板纵向叠放） ----------------
  SKW.TopDock = {
    inited: false,
    el: null,
    tabsEl: null,
    bodyEl: null,
    previewEl: null,
    panes: {},
    active: null,
    collapsed: false,
    order: null,
    LS_ORDER: 'skw_topdock_order_v1',
    // 允许停靠在顶部的面板（写作条 rt 已下线：只走悬浮态）
    KINDS: ['add', 'input', 'formula', 'flow', 'cs'],
    isDockable(kind) { return kind !== 'rt' && this.KINDS.indexOf(kind) >= 0; },

    init() {
      if (this.inited) return;
      this.el = document.getElementById('top-dock');
      this.tabsEl = document.getElementById('top-dock-tabs');
      this.bodyEl = document.getElementById('top-dock-body');
      this.previewEl = document.getElementById('top-dock-preview');
      if (!this.el) return;
      this.inited = true;
      try { this.order = JSON.parse(localStorage.getItem(this.LS_ORDER) || 'null'); } catch (e) { this.order = null; }
      if (!Array.isArray(this.order)) this.order = [];
      // 旧 localStorage 里可能存过已下线的 rt 面板或未知项：静默忽略，只保留可停靠类型且去重
      const raw = this.order;
      this.order = raw.filter((k, i) => this.isDockable(k) && raw.indexOf(k) === i);
      const col = document.getElementById('top-dock-collapse');
      const cls = document.getElementById('top-dock-close');
      if (col) col.addEventListener('click', () => this.setCollapsed(!this.collapsed));
      if (cls) cls.addEventListener('click', () => { if (this.active) this.close(this.active, { hide: true }); });
      this._initStackDrag();
    },

    _lsSaveOrder() {
      try { localStorage.setItem(this.LS_ORDER, JSON.stringify(this.order || [])); } catch (e) { /* ignore */ }
    },

    _sortedKinds() {
      const keys = Object.keys(this.panes);
      const ord = this.order || [];
      return keys.sort((a, b) => {
        const ia = ord.indexOf(a), ib = ord.indexOf(b);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
    },

    _applyOrder() {
      if (!this.bodyEl) return;
      const seq = this._sortedKinds();
      seq.forEach(k => { const p = this.panes[k]; if (p && p.pane && p.pane.parentNode === this.bodyEl) this.bodyEl.appendChild(p.pane); });
      this.order = seq;
    },

    // 顶部停靠判定区：顶栏下边缘附近到下方约 120px；已有停靠区时延伸到停靠区下方，方便叠放
    inZone(x, y) {
      const tb = document.getElementById('topbar');
      if (!tb) return false;
      const r = tb.getBoundingClientRect();
      let bottom = r.bottom + 120;
      if (this.el && !this.el.hidden) bottom = Math.max(bottom, this.el.getBoundingClientRect().bottom + 30);
      return y >= r.bottom - 18 && y <= bottom && x >= 0 && x <= window.innerWidth;
    },

    updateDragPreview(kind, x, y) {
      // 拖拽/停靠提示文字已全部下线：拖动时不显示任何预览条/文案（只保留 td-dragging 拖拽态类）
      if (!this.previewEl) this.previewEl = document.getElementById('top-dock-preview');
      const p = this.previewEl;
      if (p) {
        p.hidden = true;
        const lbl = p.querySelector('.top-dock-preview-lbl');
        if (lbl) lbl.textContent = '';
      }
      // 写作条（rt）只走悬浮态
      if (!this.isDockable(kind)) { document.body.classList.remove('td-dragging'); return; }
      document.body.classList.toggle('td-dragging', this.inZone(x, y));
    },

    endDrag(kind, x, y) {
      if (this.previewEl) this.previewEl.hidden = true;
      document.body.classList.remove('td-dragging');
      if (!this.inZone(x, y)) return false;
      if (kind === 'rt') {
        // 写作条只在悬浮态：拒绝停靠，保持浮动条不动
        return false;
      } else if (kind === 'add') {
        // 添加块拖到顶部：收掉浮动小窗，停靠成顶部单行 ribbon 条
        if (SKW.Doc && SKW.Doc.toggleAddDrawer) SKW.Doc.toggleAddDrawer(false);
        this.open('add');
      } else if (kind === 'flow') {
        this.open('flow');
        if (SKW.FlowMap && SKW.FlowMap.closeDrawer) SKW.FlowMap.closeDrawer();
      } else if (kind === 'input' || kind === 'formula') {
        // 先收浮动窗再停靠：closeFloating 会清掉内容根上的 is-docked，若在 open(kind) 之后调用
        // 会把刚挂上的停靠态一起清掉（停靠条退化成大面板/写作条重新露出来）
        if (SKW.InFormula && SKW.InFormula.closeFloating) SKW.InFormula.closeFloating(kind);
        this.open(kind);
      } else if (kind === 'cs') {
        this.open('cs');
      } else {
        return false;
      }
      return true;
    },

    open(kind) {
      if (!this.inited) this.init();
      if (!this.el) return;
      // 顶部停靠区不再承载写作条（rt）：只允许悬浮（Aa 小方块 / 点文字唤出），这里直接拒绝
      if (!this.isDockable(kind)) {
        if (kind === 'rt') this._releaseRtFloat();
        return;
      }
      // 添加块 / 画布展示 都可在顶部停靠成紧凑条；拖出停靠区恢复浮动
      if (!this.panes[kind]) {
        if (kind === 'flow') this._buildFlowPane();
        else if (kind === 'add') this._buildAddPane();
        else if (kind === 'cs') this._buildCsPane();
        else if (kind === 'input' || kind === 'formula') this._buildIfPane(kind);
        else return;
      }
      if (!this.panes[kind]) return;
      this.el.hidden = false;
      this.setCollapsed(false);
      this.active = kind;
      this._refresh();
    },

    // 每个停靠面板：自带头行（拖动抓手 / 标题 / 收起 / ×）+ 主体
    _makePane(kind, title, icon, paneCls) {
      const pane = document.createElement('div');
      pane.className = 'top-dock-pane ' + paneCls;
      pane.dataset.dockKind = kind;
      const head = document.createElement('div');
      head.className = 'td-pane-head';
      const grip = document.createElement('span');
      grip.className = 'td-grip';
      grip.setAttribute('aria-hidden', 'true');
      grip.textContent = '⋮⋮';
      const ico = document.createElement('span');
      ico.className = 'td-pane-ico';
      ico.setAttribute('aria-hidden', 'true');
      ico.textContent = icon || '';
      const ttl = document.createElement('span');
      ttl.className = 'td-pane-title';
      ttl.textContent = title || kind;
      const fold = document.createElement('button');
      fold.type = 'button';
      fold.className = 'td-pane-btn td-pane-fold';
      fold.title = '收起 / 展开';
      fold.setAttribute('aria-label', '收起或展开面板');
      fold.textContent = '⌃';
      fold.addEventListener('click', e => {
        e.stopPropagation();
        const folded = pane.classList.toggle('is-folded');
        fold.textContent = folded ? '⌄' : '⌃';
      });
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'td-pane-btn td-pane-x';
      x.title = '关闭';
      x.setAttribute('aria-label', '关闭面板');
      x.textContent = '×';
      x.addEventListener('click', e => { e.stopPropagation(); this.close(kind, { hide: true }); });
      head.append(grip, ico, ttl, fold, x);
      const body = document.createElement('div');
      body.className = 'td-pane-body';
      pane.append(head, body);
      return { pane: pane, head: head, body: body };
    },

    _buildRtPane() {
      // 停靠的写作条已下线（rt 只走悬浮态）；旧调用方调到这里也只做空操作，绝不搬 #rt-bar 进顶部停靠区
      return null;
    },

    _buildAddPane() {
      const p = this._makePane('add', '内容块', '＋', 'top-dock-pane-add');
      const pane = p.pane;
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
      p.body.appendChild(inner);
      pane.addEventListener('click', e => {
        const b = e.target.closest('button[data-add]');
        if (!b) return;
        e.preventDefault();
        if (SKW.Doc && SKW.Doc.addBlockByType) SKW.Doc.addBlockByType(b.dataset.add);
      });
      this.bodyEl.appendChild(pane);
      this.panes.add = {
        pane: pane, body: p.body, title: '内容块', icon: '＋',
        // 拖出停靠区 → 恢复为浮动「添加块」小面板（贴小方块）
        onDetach: () => { if (SKW.Doc && SKW.Doc._toggleAddCompact) SKW.Doc._toggleAddCompact(true); }
      };
    },

    _buildFlowPane() {
      const p = this._makePane('flow', '添加流程', '▤', 'top-dock-pane-add top-dock-pane-flow');
      const pane = p.pane;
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
      p.body.appendChild(inner);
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
      this.panes.flow = {
        pane: pane, body: p.body, title: '添加流程', icon: '▤',
        // 拖出停靠区 → 恢复为浮动「添加流程」面板
        onDetach: () => { if (SKW.FlowMap && SKW.FlowMap.toggleDock) SKW.FlowMap.toggleDock(true); }
      };
    },

    // 输入 / 公式：内容由 SKW.InFormula 提供（写入/公式面板同一份 DOM，停靠/浮动之间搬移）
    _buildIfPane(kind) {
      const isInput = kind === 'input';
      const p = this._makePane(kind, isInput ? '输入文' : '公式库', isInput ? '文' : 'Σ', 'top-dock-pane-if top-dock-pane-' + kind);
      p.body.className = 'td-pane-body td-if-body';
      p.head.classList.add('td-if-head');
      this.bodyEl.appendChild(p.pane);
      this.panes[kind] = {
        pane: p.pane, body: p.body, title: isInput ? '输入' : '公式', icon: isInput ? '文' : 'Σ',
        onRemove: (hide, detach) => {
          if (detach) return;
          if (SKW.InFormula && SKW.InFormula.onDockPaneClosed) SKW.InFormula.onDockPaneClosed(kind, hide);
        },
        onDetach: (x, y) => { if (SKW.InFormula && SKW.InFormula.undockToFloat) SKW.InFormula.undockToFloat(kind, x, y); }
      };
      if (SKW.InFormula && SKW.InFormula.mountIntoDock) SKW.InFormula.mountIntoDock(kind, p.body);
      this._releaseDockedRtBar(kind);
    },

    // 画布展示 · 风格设定：同一块 #cs-panel 在本体与停靠 pane 之间搬移（SKW.CanvasShow 提供挂载/卸下）
    _buildCsPane() {
      const p = this._makePane('cs', '画布展示 · 风格设定', '◈', 'top-dock-pane-cs');
      p.body.className = 'td-pane-body td-cs-body';
      this.bodyEl.appendChild(p.pane);
      this.panes.cs = {
        pane: p.pane, body: p.body, title: '画布展示 · 风格设定', icon: '◈',
        onRemove: (hide, detach) => {
          if (!detach && SKW.CanvasShow && SKW.CanvasShow.onDockPaneClosed) SKW.CanvasShow.onDockPaneClosed(hide);
        },
        onDetach: (x, y) => { if (SKW.CanvasShow && SKW.CanvasShow.undockToFloat) SKW.CanvasShow.undockToFloat(x, y); }
      };
      if (SKW.CanvasShow && SKW.CanvasShow.mountDocked) SKW.CanvasShow.mountDocked(p.body);
    },

    // 停靠态输入文面板不再驻留写作条：mountIntoDock 会把 #rt-bar 搬进面板的 .inp-rt-host（等于把写作条载入 #top-dock），
    // 这里立刻撤回（写作条回 body 隐藏），并挡住 InFormula.ensureDockedRtBar 在下一次 pointerdown/focusin 时又搬回来。
    // 停靠面板于是只剩 24px 标题行；拖出/浮动时 openFloating / undockToFloat 会重新把写作条挂回输入面板的富文本工具栏。
    _releaseDockedRtBar(kind) {
      if (kind !== 'input') return;
      if (SKW.RichText && SKW.RichText.onUndock) { try { SKW.RichText.onUndock(true); } catch (e) { /* ignore */ } }
      const u = SKW.InFormula && SKW.InFormula._ui && SKW.InFormula._ui.input;
      // ensureDockedRtBar 只在 mode==='dock' 时工作；记为 'docked' 表示停靠面板在、但富文本条不驻留（不是浮动也不是关闭）
      if (u && u.mode === 'dock') u.mode = 'docked';
    },

    // 停靠区里拖动抓手：区内上下换序（实时），拖出停靠区松手 → 变为浮动面板
    _initStackDrag() {
      if (!this.bodyEl) return;
      this.bodyEl.addEventListener('pointerdown', e => {
        const grip = e.target.closest ? e.target.closest('.td-grip') : null;
        if (!grip || e.button !== 0) return;
        const pane = grip.closest('.top-dock-pane');
        if (!pane) return;
        e.preventDefault();
        const kind = pane.dataset.dockKind;
        pane.classList.add('td-pane-moving');
        const panes = () => Array.from(this.bodyEl.children).filter(el => el.classList && el.classList.contains('top-dock-pane'));
        const onMove = ev => {
          const r = this.el.getBoundingClientRect();
          if (ev.clientY > r.bottom + 26 || ev.clientY < r.top - 26) { pane.style.opacity = '.55'; return; }
          pane.style.opacity = '';
          const list = panes().filter(el => el !== pane);
          let done = false;
          for (let i = 0; i < list.length; i++) {
            const s = list[i];
            const sr = s.getBoundingClientRect();
            if (ev.clientY < sr.top + sr.height / 2) {
              if (pane.nextElementSibling !== s) this.bodyEl.insertBefore(pane, s);
              done = true;
              break;
            }
          }
          if (!done && pane !== this.bodyEl.lastElementChild) this.bodyEl.appendChild(pane);
        };
        const onUp = ev => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          pane.classList.remove('td-pane-moving');
          pane.style.opacity = '';
          const r = this.el.getBoundingClientRect();
          const out = ev.clientY > r.bottom + 26 || ev.clientY < r.top - 26;
          this.order = panes().map(el => el.dataset.dockKind);
          if (out) {
            const p = this.panes[kind];
            this.order = this.order.filter(k => k !== kind);
            this._lsSaveOrder();
            this.close(kind, { hide: false, detach: true });
            if (p && p.onDetach) { try { p.onDetach(ev.clientX, ev.clientY); } catch (err) { /* ignore */ } }
          } else {
            this._lsSaveOrder();
            this._refresh();
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    },

    close(kind, opts) {
      const p = this.panes[kind];
      if (!p) return;
      const detach = !!(opts && opts.detach);
      const hide = detach ? false : !!(opts && opts.hide);
      if (p.onRemove) { try { p.onRemove(hide, detach); } catch (e) { /* ignore */ } }
      if (p.pane && p.pane.parentNode) p.pane.parentNode.removeChild(p.pane);
      delete this.panes[kind];
      if (this.order) this.order = this.order.filter(k => k !== kind);
      if (this.active === kind) {
        const rest = this._sortedKinds();
        this.active = rest.length ? rest[0] : null;
      }
      this._refresh();
    },

    // 只收文档面板相关的停靠工具（添加块 / 输入 / 公式），保留 Flow 画布的「添加流程」
    closeDocTools() {
      Object.keys(this.panes).forEach(k => {
        if (k === 'add' || k === 'input' || k === 'formula') this.close(k, { hide: true });
      });
      if (SKW.InFormula && SKW.InFormula.closeAll) SKW.InFormula.closeAll(true);
      this._refresh();
    },

    closeAll() {
      if (this.previewEl) this.previewEl.hidden = true;
      document.body.classList.remove('td-dragging');
      Object.keys(this.panes).forEach(k => this.close(k, { hide: true }));
      if (this.el) this.el.hidden = true;
    },

    isOpen(kind) { return !!this.panes[kind]; },

    // 兼容旧调用（含 toggle('rt')）：rt 已被 open/close 拒绝，不会生成面板
    toggle(kind) {
      if (this.isOpen(kind)) this.close(kind, { hide: true });
      else this.open(kind);
    },

    // richtext.js 的 setFixed(true) 仍会调 open('rt')：拒绝后把它复原为悬浮，避免状态卡在 fixed
    _releaseRtFloat() {
      try {
        const st = SKW.RichText && SKW.RichText.state;
        // dockedBody 有值说明写作条寄居在输入面板等外部宿主里（那是正常悬浮用法），不要动它
        if (SKW.RichText && SKW.RichText.setFixed && st && st.fixed && !st.dockedBody) SKW.RichText.setFixed(false);
      } catch (e) { /* ignore */ }
    },

    // 纵向叠放：所有面板都显示；setActive 只记录焦点面板（不再隐藏其它面板）
    setActive(kind) {
      if (!this.panes[kind]) return;
      this.active = kind;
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
      const kinds = this._sortedKinds();
      if (!kinds.length) { this.el.hidden = true; this.active = null; this._renderTabs(); return; }
      this.el.hidden = false;
      this._applyOrder();
      Object.keys(this.panes).forEach(k => { if (this.panes[k].pane) this.panes[k].pane.hidden = false; });
      if (!this.active || !this.panes[this.active]) this.active = kinds[0];
      this._renderTabs();
      this._syncHead();
    },

    // 每个面板自带标题行（拖动抓手 / 收起 / ×），旧的共享顶部标签条不再显示
    _syncHead() {
      const head = this.el && this.el.querySelector('.top-dock-head');
      if (head) head.hidden = true;
    },

    _renderTabs() {
      if (!this.tabsEl) return;
      this.tabsEl.innerHTML = '';
    }
  };
})();
