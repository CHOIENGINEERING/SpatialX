(function () {
  const SKW = window.SKW;
  const U = SKW.U;
  const Store = SKW.Store;
  const CLIP_PREFIX = 'SKW1:';

  const SAMPLE_MD = [
    '# 示例：二次函数与顶点（粘贴解析示例）',
    '',
    '函数 y = ax² + bx + c 的图像是一条抛物线，顶点横坐标为 x = −b/(2a)。',
    '',
    '$$',
    'x_v = -\\dfrac{b}{2a}, \\qquad y_v = \\dfrac{4ac - b^{2}}{4a}',
    '$$',
    '',
    '> 量级检查：a = 1、b = −4、c = 3 时，顶点为 (2, −1)。',
    '',
    '| 参数 | 数值 |',
    '| --- | --- |',
    '| a | 1 |',
    '| b | −4 |',
    '| c | 3 |',
    '',
    '```python',
    'a, b, c = 1.0, -4.0, 3.0',
    'print(-b / (2 * a), (4 * a * c - b**2) / (4 * a))   # -> 2.0 -1.0',
    '```'
  ].join('\n');

  const app = SKW.app = {
    selectedNodeId: null,
    selectedIds: [],
    selectedLinkId: null,
    selectedFlowId: null,
    lastExport: null,
    _pt: null,

    async init() {
      // 主题：默认纯黑（black）；浅色 / 柔和深色由设置菜单切换并持久化（localStorage）
      if (SKW.Theme) SKW.Theme.init();
      window.addEventListener('skw-theme-change', () => {
        try { SKW.Doc.render(); } catch (e) { /* ignore */ }
        try { SKW.Canvas.renderAll(); } catch (e) { /* ignore */ }
        if (SKW.FlowView && SKW.FlowView.currentId) { try { SKW.FlowView.render(); } catch (e) { /* ignore */ } }
        if (SKW.GraphView && SKW.GraphView.visible && SKW.GraphView.visible()) { try { SKW.GraphView.render(false); } catch (e) { /* ignore */ } }
      });
      Store.onStatus = kind => this.setSaveStatus(kind);
      await Store.load();
      SKW.Canvas.init();
      SKW.Doc.init();
      SKW.FlowView.init();
      SKW.Tree.init();
      SKW.GraphView.init();
      SKW.FlowMap.init();
      if (SKW.NodeStyle) SKW.NodeStyle.init();
      SKW.Workspaces.init();
      this.bindTopbar();
      this.bindMainNav();
      this.bindKeyboard();
      this.bindPaste();
      // restore active Flow workspace + opened tabs from persisted state
      SKW.Workspaces.ensureInitial();
      if (SKW.History) SKW.History.init();
      SKW.Doc.render();
      SKW.Canvas.renderAll();
      SKW.Tree.render();
      if (SKW.FlowMap) { SKW.FlowMap.renderDock(); SKW.FlowMap.syncModeButtons(); }
      if (SKW.Pockets) SKW.Pockets.init();
      if (SKW.Settings) {
        SKW.Settings.init();
        if (SKW.Settings.get('startView') === 'create' && SKW.Pockets) SKW.Pockets.showCreate(true);
      }
      const el = document.getElementById('save-status');
      if (el) {
        el.textContent = '已保存';
        el.title = Store.source === 'server' ? 'data/state.json'
          : Store.source === 'localStorage' ? '浏览器本地' : '内置演示';
      }
      window.__SKW_READY = true;
    },

    setSaveStatus(kind) {
      const el = document.getElementById('save-status');
      if (!el) return;
      if (kind === 'saved') {
        el.textContent = '已保存';
        el.title = '已保存 · ' + U.fmtTime(new Date());
        el.classList.add('saved');
      } else if (kind === 'local') {
        el.textContent = '已保存';
        el.title = '已保存 · 浏览器本地';
      } else if (kind === 'conflict') {
        // 不自动刷新：自动 reload 会把用户正在输入的内容丢掉。只提示并停止本页写入。
        el.textContent = '已被另一标签页更新 · 请按 Ctrl+F5 刷新';
        el.classList.remove('saved');
        this.toast('另一个标签页写入了更新；本页已停止保存，请按 Ctrl+F5 刷新', 6000);
      } else if (kind === 'saving') {
        el.textContent = '保存中…';
        el.classList.remove('saved');
      } else if (kind === 'paused') {
        el.textContent = '自动保存已关闭';
        el.title = '自动保存已关闭 · 可在设置中开启或手动导出';
        el.classList.remove('saved');
      }
    },

    persist() {
      if (SKW.History && SKW.History.tick) SKW.History.tick();
      // 图谱跟随数据变更（删除 / 撤销重做 / 重置 / 切 Pocket 都要重建；自动保存关闭时也一样）
      if (SKW.GraphView && SKW.GraphView.onStateChange) SKW.GraphView.onStateChange();
      if (SKW.Settings && SKW.Settings.get('autosave') === false) { this.setSaveStatus('paused'); return; }
      this.setSaveStatus('saving');
      if (this._pt) clearTimeout(this._pt);
      this._pt = setTimeout(() => { this._pt = null; Store.saveNow(); }, 260);
    },

    getSelectedNode() {
      if (!this.selectedNodeId) return null;
      const st = Store.state;
      const inActive = (st.nodes || []).find(n => n.id === this.selectedNodeId);
      if (inActive) return inActive;
      // 图谱是全局视图：选中的节点可能属于别的 Flow / Pocket 工作区，按全局查找
      const wsList = Array.isArray(st.workspaces) ? st.workspaces : [];
      for (let i = 0; i < wsList.length; i++) {
        const n = (wsList[i].nodes || []).find(x => x.id === this.selectedNodeId);
        if (n) return n;
      }
      return null;
    },

    // 普通模式下所有画布节点（代码流程 / 容器布局 / 笔记节点 / 笔记形状）点击都打开右侧文档；
    // 画布展示 / 风格编辑模式由各入口的 isStyleMode() 以 keepDoc 压制，不自动弹右侧
    nodeOpensDoc(node) {
      if (!node) return false;
      return true;
    },

    // 确保节点有绑定的右侧文档（doc_blocks 非空 + map.docBound 持久化标记）；尚无文档时自动补一个段落块
    ensureNodeDoc(node) {
      if (!node || typeof node !== 'object') return false;
      let touched = false;
      if (!Array.isArray(node.doc_blocks)) { node.doc_blocks = []; touched = true; }
      if (!node.doc_blocks.length) { node.doc_blocks.push({ id: U.uid('b'), type: 'paragraph', text: '' }); touched = true; }
      if (!Array.isArray(node.sources)) { node.sources = []; touched = true; }
      if (!node.map || typeof node.map !== 'object') { node.map = {}; touched = true; }
      if (!node.map.docBound) { node.map.docBound = true; touched = true; }
      return touched;
    },

    // 泳道 / 分区容器同样绑定一份右侧文档（存在容器对象上，随 state.json 持久化）
    ensureGroupDoc(group) {
      if (!group || typeof group !== 'object') return false;
      let touched = false;
      if (!Array.isArray(group.doc_blocks)) { group.doc_blocks = []; touched = true; }
      if (!group.doc_blocks.length) { group.doc_blocks.push({ id: U.uid('b'), type: 'paragraph', text: '' }); touched = true; }
      if (!Array.isArray(group.sources)) { group.sources = []; touched = true; }
      if (!group.title) { group.title = group.name || ''; touched = true; }
      if (typeof group.summary !== 'string') { group.summary = ''; touched = true; }
      if (!group.docBound) { group.docBound = true; touched = true; }
      return touched;
    },

    selectNode(id, opts) {
      // keepDoc：仅选中（画布样式编辑模式 / 非笔记节点），不打开 / 不覆盖右侧文档面板
      const keepDoc = !!(opts && opts.keepDoc);
      const wasClosed = document.getElementById('doc-panel').classList.contains('closed');
      this.selectedNodeId = id || null;
      this.selectedIds = id ? [id] : [];
      this.selectedLinkId = null;
      if (id) {
        this.selectedFlowId = Store.state.activeWorkspaceId;
        if (!keepDoc) {
          // 明确选中节点：打开右侧文档并切到该节点（与左侧样式面板开关无关）
          // 未绑文档的新节点：先自动建好它自己的文档，绝不回落到上次钉住的旧文档（如 Test1）
          const node = (Store.state.nodes || []).find(n => n.id === id) ||
            (SKW.Doc && SKW.Doc._nodeAnywhere ? SKW.Doc._nodeAnywhere(id) : null);
          let touched = false;
          if (node) touched = this.ensureNodeDoc(node) || touched;
          else {
            const grp = (Store.state.groups || []).find(g => g.id === id) ||
              (SKW.Doc && SKW.Doc._groupAnywhere ? SKW.Doc._groupAnywhere(id) : null);
            if (grp) touched = this.ensureGroupDoc(grp) || touched;
          }
          if (touched) this.persist();
          SKW.Doc.panelClosed = false;
          SKW.Doc.pinNodeId = id;
          if (SKW.Doc._savePanelState) SKW.Doc._savePanelState();
        }
      }
      if (!keepDoc) SKW.Doc.selectedBlockId = null;
      SKW.Canvas.clearFlowFocus();
      if (!keepDoc) SKW.Doc.render();
      SKW.Canvas.renderAll();
      if (SKW.NodeStyle) SKW.NodeStyle.onSelect(id || null);
      if (SKW.Tree) {
        if (id) SKW.Tree.highlightNode(id);
        else SKW.Tree.highlightFlow(this.selectedFlowId);
      }
      // when the document panel first opens, only re-fit if the selected card is actually outside the viewport
      if (id && wasClosed && !keepDoc) {
        setTimeout(() => {
          if (SKW.app.selectedNodeId !== id) return;
          const cv = SKW.Canvas;
          if (!cv || !cv.els || !cv.els.nodes || !cv.els.viewport) return;
          const card = cv.els.nodes.querySelector('.node-card[data-node-id="' + id + '"]');
          if (!card) return;
          const vr = cv.els.viewport.getBoundingClientRect();
          const cr = card.getBoundingClientRect();
          const leftBound = vr.left + ((SKW.NodeStyle && SKW.NodeStyle.isOpen && SKW.NodeStyle.isOpen()) ? SKW.NodeStyle.panelWidth() : 0);
          if (cr.left < leftBound + 16 || cr.top < vr.top + 16 || cr.right > vr.right - 16 || cr.bottom > vr.bottom - 16) cv.fit(0.92);
        }, 40);
      }
    },

    // multi-selection helpers (Shift+click / Shift+drag marquee)
    toggleMulti(id) {
      const ids = (this.selectedIds || []).slice();
      const i = ids.indexOf(id);
      if (i >= 0) ids.splice(i, 1); else ids.push(id);
      this.setMultiSelection(ids, true);
    },

    setMultiSelection(ids, keepPrimary) {
      this.selectedLinkId = null;
      this.selectedIds = (ids || []).slice();
      if (keepPrimary && this.selectedNodeId && this.selectedIds.indexOf(this.selectedNodeId) >= 0 && this.selectedIds.length) {
        // primary unchanged
      } else {
        this.selectedNodeId = this.selectedIds.length ? this.selectedIds[this.selectedIds.length - 1] : null;
      }
      if (this.selectedIds.length) this.selectedFlowId = Store.state.activeWorkspaceId;
      const prim = Store.state.nodes.find(n => n.id === this.selectedNodeId);
      const styleOnly = !!(SKW.CanvasShow && SKW.CanvasShow.isStyleMode && SKW.CanvasShow.isStyleMode());
      if (!styleOnly && (!prim || this.nodeOpensDoc(prim))) {
        SKW.Doc.selectedBlockId = null;
        SKW.Doc.render();
      }
      SKW.Canvas.renderAll();
      if (SKW.NodeStyle) SKW.NodeStyle.onSelect(null);
      if (this.selectedIds.length > 1) this.toast('已框选 / 多选 ' + this.selectedIds.length + ' 个节点（拖动任一可整体移动，Delete 删除）');
      else if (this.selectedIds.length === 1) this.toast('已选中「' + ((Store.state.nodes.find(n => n.id === this.selectedIds[0]) || {}).title || '') + '」');
    },

    clearSelection() {
      this.selectedNodeId = null;
      this.selectedIds = [];
      this.selectedLinkId = null;
      this.selectedFlowId = Store.state.activeWorkspaceId;
      SKW.Canvas.clearFlowFocus();
      SKW.Doc.render();
      SKW.Canvas.renderAll();
      if (SKW.NodeStyle) SKW.NodeStyle.onSelect(null);
      if (SKW.Tree) SKW.Tree.highlightFlow(this.selectedFlowId);
    },

    // ---------- vault <-> workspace / doc linkage ----------
    // clicking a note/project opens the isolated Flow workspace that owns its node
    openVaultNode(item) {
      if (!item) return;
      if (item.kind === 'flow') { SKW.Workspaces.openTab(item.id); return; }
      if (item.kind !== 'note' && item.kind !== 'project') return;
      if (!item.nodeId) return;
      const ws = SKW.Workspaces.workspaceOfNode(item.nodeId);
      if (!ws) { this.toast('该条目对应的节点已不存在'); return; }
      Store.state.settings = Store.state.settings || {};
      Store.state.settings.activeFileId = item.id;
      SKW.Workspaces.openTab(ws.id);
      this.selectNode(item.nodeId);
      this.toast('已打开「' + item.name + '」· 该文件的 Flow 画布');
    },

    openProject(item) { this.openVaultNode(item); },

    openFlow(flowId) {
      const ws = SKW.Workspaces.byId(flowId);
      if (!ws) return;
      SKW.Workspaces.openTab(ws.id);
    },

    closeFlow() {
      this.selectedFlowId = Store.state.activeWorkspaceId;
      SKW.Doc.render();
      SKW.Canvas.renderAll();
    },

    // legacy shims (kept for older callers; no-op now)
    migrateFileZones() { return false; },
    ensureProjectFlow() { return null; },
    projectFlow() { return null; },
    openFileWorkspace(item) { this.openVaultNode(item); },

    bindTopbar() {
      document.getElementById('btn-new-node').addEventListener('click', () => this.newBlankNode());
      document.getElementById('btn-paste').addEventListener('click', () => this.openPasteModal());
      document.getElementById('btn-group').addEventListener('click', () => this.newGroup());
      const importInput = document.getElementById('file-import');
      document.getElementById('btn-import').addEventListener('click', () => { importInput.value = ''; importInput.click(); });
      importInput.addEventListener('change', () => {
        const f = importInput.files && importInput.files[0];
        if (f) this.handleImportFile(f).catch(err => this.toast('导入失败：' + err.message));
      });
      document.getElementById('btn-export').addEventListener('click', () => {
        this.exportPackage().catch(err => this.toast('导出失败：' + err.message));
      });
      document.getElementById('btn-reset').addEventListener('click', () => this.resetDemo());

      const modal = document.getElementById('paste-modal');
      document.getElementById('paste-modal-close').addEventListener('click', () => this.closePasteModal());
      document.getElementById('paste-cancel').addEventListener('click', () => this.closePasteModal());
      document.getElementById('paste-submit').addEventListener('click', () => this.submitPasteModal());
      document.getElementById('paste-sample').addEventListener('click', () => {
        document.getElementById('paste-input').value = SAMPLE_MD;
        document.getElementById('paste-error').textContent = '';
      });
      modal.addEventListener('pointerdown', e => { if (e.target === modal) this.closePasteModal(); });
    },

    bindMainNav() {
      const home = document.getElementById('nav-home');
      const create = document.getElementById('nav-create');
      const tool = document.getElementById('nav-tool');
      const menu = document.getElementById('home-menu');
      const toolMenu = document.getElementById('tool-menu');
      if (!home || !create || !menu) return;
      let toolCloseTimer = null;
      const setMenu = open => {
        menu.hidden = !open;
        home.setAttribute('aria-expanded', String(open));
        home.classList.toggle('expanded', !!open);
        const gItem = document.getElementById('home-open-graph');
        if (gItem && SKW.FlowMap && SKW.FlowMap.mode) gItem.classList.toggle('active', SKW.FlowMap.mode() === 'graph');
        const fItem = document.getElementById('home-open-flow');
        if (fItem && SKW.FlowMap && SKW.FlowMap.mode) fItem.classList.toggle('active', SKW.FlowMap.mode() === 'flow');
      };
      const setToolMenu = open => {
        if (!toolMenu || !tool) return;
        if (open) {
          if (toolCloseTimer) { clearTimeout(toolCloseTimer); toolCloseTimer = null; }
          toolMenu.hidden = false;
          document.body.classList.add('tool-mode');
          document.body.classList.remove('tool-closing');
        } else if (!toolMenu.hidden) {
          toolMenu.hidden = true;
          const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          if (reduce) {
            document.body.classList.remove('tool-mode', 'tool-closing');
          } else {
            // 先让顶部条带平滑收回高度，结束再退出 tool-mode（画布下推/回位不硬切）
            document.body.classList.add('tool-closing');
            toolCloseTimer = setTimeout(() => {
              toolCloseTimer = null;
              if (toolMenu.hidden) document.body.classList.remove('tool-mode', 'tool-closing');
            }, 230);
          }
        }
        tool.setAttribute('aria-expanded', String(!!open));
        tool.classList.toggle('expanded', !!open);
      };
      // Home 再点一下：菜单 / 流程图 dock / 历史抽屉收回（文件树不再被连带关闭，由自己的按钮控制）
      const collapseAll = () => {
        setMenu(false);
        if (SKW.FlowMap && SKW.FlowMap.toggleDock && SKW.FlowMap._dockOpen) SKW.FlowMap.toggleDock(false);
        if (SKW.FlowMap && SKW.FlowMap.mode && SKW.FlowMap.mode() === 'flow' && SKW.FlowMap.setMode) {
          SKW.FlowMap.setMode('map');
        }
        if (SKW.History && SKW.History._drawerOpen && SKW.History.closeDrawer) SKW.History.closeDrawer();
      };
      const closeCreateIfOpen = () => {
        if (document.body.classList.contains('create-mode') && SKW.Pockets && SKW.Pockets.showHome) SKW.Pockets.showHome(true);
      };
      // Home →「流程图」：回到 Flow 流程区域（切回流程图模式 + 聚焦当前 Flow 画布）
      const goFlowArea = () => {
        const fm = SKW.FlowMap;
        const st = SKW.Store.state;
        const items = (st.vault && st.vault.items) || [];
        const flows = items.filter(i => i.kind === 'flow');
        const isFlow = id => flows.some(f => f.id === id);
        let fid = isFlow(SKW.app.selectedFlowId) ? SKW.app.selectedFlowId : null;
        if (!fid && isFlow(st.activeWorkspaceId)) fid = st.activeWorkspaceId;
        if (!fid) {
          const ws = (st.workspaces || []).find(w => w.id === st.activeWorkspaceId);
          const fileId = ws && ws.fileId;
          if (fileId) {
            const f = flows.find(x => x.id === fileId || x.ownerId === fileId);
            if (f) fid = f.id;
          }
        }
        if (!fid) {
          const f = flows.find(x => x.mode === 'flow') || flows[0];
          if (f) fid = f.id;
        }
        if (fid && st.activeWorkspaceId !== fid && SKW.Workspaces && SKW.Workspaces.openTab) SKW.Workspaces.openTab(fid);
        if (SKW.app.clearSelection) SKW.app.clearSelection();
        if (fid) SKW.app.selectedFlowId = fid;
        if (fm) {
          if (fm.mode() !== 'flow' && fm.setMode) fm.setMode('flow');
          const flow = fm.activeFlow ? fm.activeFlow() : null;
          if (flow && SKW.Canvas && SKW.Canvas.focusFlow) SKW.Canvas.focusFlow(flow);
          else if (SKW.Canvas && SKW.Canvas.fit) SKW.Canvas.fit(0.95);
        }
        if (SKW.FlowView && SKW.FlowView.render) { try { SKW.FlowView.render(); } catch (e) { /* ignore */ } }
        if (SKW.Tree && SKW.Tree.highlightFlow) SKW.Tree.highlightFlow(fid);
        if (SKW.app.toast) SKW.app.toast('已回到 Flow 流程区域');
      };
      // 顶栏严格互斥：同一时间只允许一个 nav-tab 处于 active（Home / Create 二选一）
      const syncNavActive = () => {
        const createOn = (SKW.Pockets && SKW.Pockets.viewMode)
          ? SKW.Pockets.viewMode() === 'create'
          : document.body.classList.contains('create-mode');
        create.classList.toggle('active', createOn);
        home.classList.toggle('active', !createOn);
        tool.classList.remove('active');
        if (createOn) {
          menu.hidden = true;
          home.classList.remove('expanded');
          home.setAttribute('aria-expanded', 'false');
        }
      };
      document.addEventListener('click', e => {
        const tab = e.target && e.target.closest && e.target.closest('.nav-tab');
        if (!tab) return;
        setTimeout(syncNavActive, 0);
        setTimeout(syncNavActive, 280);
      }, true);
      syncNavActive();
      home.addEventListener('click', e => {
        e.stopPropagation();
        setToolMenu(false);
        closeCreateIfOpen();
        if (menu.hidden) setMenu(true);
        else collapseAll();
      });
      create.addEventListener('click', () => {
        setMenu(false);
        setToolMenu(false);
        const nb = document.getElementById('btn-new-node');
        if (nb) nb.click();
      });
      if (tool) {
        tool.addEventListener('click', e => {
          e.stopPropagation();
          if (!menu.hidden) setMenu(false);
          const willOpen = !!(toolMenu && toolMenu.hidden);
          if (willOpen) closeCreateIfOpen();
          setToolMenu(willOpen);
        });
      }
      if (toolMenu) {
        toolMenu.addEventListener('click', e => {
          if (e.target.closest && e.target.closest('#tool-input-text')) {
            setToolMenu(false);
            if (SKW.InFormula && SKW.InFormula.toggle) SKW.InFormula.toggle('input');
            return;
          }
          if (e.target.closest && e.target.closest('#tool-formula-zone')) {
            setToolMenu(false);
            if (SKW.InFormula && SKW.InFormula.toggle) SKW.InFormula.toggle('formula');
            return;
          }
          if (e.target.closest && e.target.closest('#tool-canvas-show')) {
            setToolMenu(false);
            if (SKW.CanvasShow && SKW.CanvasShow.toggle) SKW.CanvasShow.toggle();
            return;
          }
          if (e.target.closest && e.target.closest('#tool-canvas-text')) {
            setToolMenu(false);
            if (SKW.CanvasText && SKW.CanvasText.toggle) SKW.CanvasText.toggle();
            return;
          }
          if (e.target.closest && e.target.closest('#tool-fn-graph')) {
            setToolMenu(false);
            if (SKW.FunctionGraph && SKW.FunctionGraph.open) SKW.FunctionGraph.open();
            return;
          }
          if (e.target.closest && e.target.closest('.hm-item')) setToolMenu(false);
        });
      }
      menu.addEventListener('click', e => {
        const item = e.target.closest && e.target.closest('.hm-item, .home-item');
        if (item && item.id === 'home-open-flow') {
          setMenu(false);
          goFlowArea();
          return;
        }
        if (item && item.id === 'home-open-graph') {
          setMenu(false);
          const inGraph = SKW.FlowMap && SKW.FlowMap.mode && SKW.FlowMap.mode() === 'graph';
          if (inGraph) {
            if (SKW.FlowMap.setMode) SKW.FlowMap.setMode('map');
          } else {
            const g = document.getElementById('btn-mode-graph');
            if (g) g.click();
          }
          item.classList.toggle('active', !inGraph);
          return;
        }
        if (item) setMenu(false);
      });
      const gExit = document.getElementById('graph-exit-map');
      if (gExit) gExit.addEventListener('click', () => {
        if (SKW.FlowMap && SKW.FlowMap.setMode) SKW.FlowMap.setMode('map');
        const gItem = document.getElementById('home-open-graph');
        if (gItem) gItem.classList.remove('active');
      });
      document.addEventListener('pointerdown', e => {
        if (menu.hidden && (!toolMenu || toolMenu.hidden)) return;
        const t = e.target;
        const inHome = t && t.closest && (t.closest('#home-menu') || t.closest('#nav-home'));
        const inTool = t && t.closest && (t.closest('#tool-menu') || t.closest('#nav-tool') || t.closest('#fab-panel') || t.closest('#fab-ctx'));
        if (!menu.hidden && !inHome) setMenu(false);
        if (toolMenu && !toolMenu.hidden && !inTool) setToolMenu(false);
      }, true);
      document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if (!menu.hidden) setMenu(false);
        if (toolMenu && !toolMenu.hidden) setToolMenu(false);
      });
    },

    bindKeyboard() {
      document.addEventListener('keydown', e => {
        const active = document.activeElement;
        const editable = !!(active && active.closest && active.closest('input, textarea, [contenteditable="true"]'));
        if (e.key === 'Escape') {
          const modal = document.getElementById('paste-modal');
          if (!modal.hidden) { this.closePasteModal(); return; }
          if (this.selectedLinkId) { SKW.FlowMap.selectLink(null); return; }
          if (SKW.Canvas.connectMode) { SKW.Canvas.setConnectMode(false); return; }
          if (document.getElementById('compare-overlay') && !document.getElementById('compare-overlay').hidden) { SKW.FlowMap.closeCompare(); return; }
          if (this.selectedFlowId && !editable) { this.closeFlow(); return; }
          if (this.selectedNodeId && !editable) { this.selectNode(null); return; }
          return;
        }
        if ((e.key === 'Delete' || e.key === 'Backspace') && !editable) {
          if (this.selectedLinkId) { e.preventDefault(); SKW.FlowMap.deleteSelectedLink(); return; }
          if ((this.selectedIds || []).length > 1) { e.preventDefault(); this.deleteMultiNodes(); return; }
          const one = (this.selectedIds || []).length ? this.selectedIds.slice() : (this.selectedNodeId ? [this.selectedNodeId] : []);
          if (one.length) { e.preventDefault(); this.deleteNodes(one); return; }
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          Store.saveNow().then(() => this.toast('已保存到本地'));
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
          if (editable) return;
          const node = this.getSelectedNode();
          if (!node) return;
          if (SKW.Doc.selectedBlockId) {
            const block = node.doc_blocks.find(b => b.id === SKW.Doc.selectedBlockId);
            if (block) { e.preventDefault(); this.copyBlocks([block], node.title); return; }
          }
          e.preventDefault();
          this.copyNode(node.id);
        }
      });
      // 自定义快捷键分发（skw_custom_shortcuts_v1）：在本监听之后注册，默认快捷键 preventDefault 优先
      if (SKW.ShortcutDispatch && SKW.ShortcutDispatch.install) SKW.ShortcutDispatch.install();
    },

    bindPaste() {
      document.addEventListener('paste', e => {
        const dt = e.clipboardData;
        if (!dt) return;
        let text = dt.getData('text/plain') || '';
        let html = dt.getData('text/html') || '';
        // 网页（DeepSeek 等 KaTeX/MathJax 页面）复制的公式：text/plain 是渲染后的扁平文字，
        // 真正的 LaTeX 源码藏在 text/html 的 annotation 里 → 还原成 $..$ / $$..$$ 再走解析
        if (SKW.MathClip && SKW.MathClip.hasMath(html)) {
          html = SKW.MathClip.enrichHtml(html);
          const mt = SKW.MathClip.textFromHtml(html);
          if (mt) text = mt;
        } else if (SKW.MathClip && SKW.MathClip.looksFlattened(text)) {
          text = SKW.MathClip.cleanFlat(text);
        }
        const t = e.target;
        const editable = !!(t && t.closest && t.closest('input, textarea, [contenteditable="true"]'));
        const inDoc = !!(t && t.closest && t.closest('#doc-panel'));
        const inModal = !!(t && t.closest && t.closest('#paste-modal'));
        const inTableCell = !!(t && t.closest && t.closest('.tbl-cell'));
        if (inModal) return;
        // 粘贴图片 / GIF / 视频文件：直接作为媒体块落入当前节点文档（本地保存）
        if (!editable) {
          let files = [];
          try { files = dt.files ? Array.from(dt.files) : []; } catch (err) { files = []; }
          if (!files.length && dt.items) {
            Array.from(dt.items).forEach(it => {
              if (it.kind === 'file') { const f = it.getAsFile && it.getAsFile(); if (f && /^(image|video)\//.test(f.type)) files.push(f); }
            });
          }
          if (files.length && this.getSelectedNode() && SKW.Doc && SKW.Doc.uploadAndAdd) {
            e.preventDefault();
            SKW.Doc.uploadAndAdd(files);
            return;
          }
        }
        const payload = this.parsePayload(text);
        if (payload) {
          e.preventDefault();
          if (inDoc && this.getSelectedNode()) this.applyPayload(payload, true);
          else this.applyPayload(payload, false);
          return;
        }
        // 表格粘贴（Markdown 表格 / TSV / CSV / 网页·Excel HTML 表格）：
        // 表格单元格内由 TableBlock 自己的 paste 处理器接管（已 stopPropagation）；这里处理其余落点。
        if (!inTableCell && SKW.TableParse && SKW.TableParse.looksLikeTable &&
            !(t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]'))) {
          const parsedTable = (SKW.TableParse.looksLikeTable(text, html) && SKW.SmartParse)
            ? SKW.SmartParse.parse(text, { html }) : null;
          if (parsedTable && parsedTable.blocks.length) {
            e.preventDefault();
            if (inDoc && this.getSelectedNode()) {
              SKW.Doc.appendBlocks(parsedTable.blocks);
              this.toast('已解析并粘贴表格块（' + parsedTable.blocks.length + ' 块）');
            } else {
              this.createFromParsed(parsedTable);
              this.toast('已从表格粘贴创建节点');
            }
            return;
          }
        }
        if (inTableCell) return;
        if (editable) return;
        if (!text.trim() && !html.trim()) return;
        if (inDoc) {
          if (!this.getSelectedNode()) return;
          e.preventDefault();
          const parsed = SKW.SmartParse.parse(text, { html });
          if (parsed.blocks.length) {
            SKW.Doc.appendBlocks(parsed.blocks);
            this.toast('已解析并追加 ' + parsed.blocks.length + ' 个块');
          } else this.toast('粘贴内容未解析出块');
          return;
        }
        e.preventDefault();
        const parsed = SKW.SmartParse.parse(text, { html });
        if (parsed.blocks.length) this.createFromParsed(parsed);
        else this.toast('粘贴内容未解析出块');
      });
    },

    // ---------- clipboard ----------
    parsePayload(text) {
      if (!text || typeof text !== 'string') return null;
      const trimmed = text.trim();
      if (!trimmed.startsWith(CLIP_PREFIX)) return null;
      try {
        const obj = JSON.parse(trimmed.slice(CLIP_PREFIX.length));
        return (obj && obj.skw === 1) ? obj : null;
      } catch (e) { return null; }
    },

    async writeClipboard(text) {
      try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fallback */ }
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch (e) { return false; }
    },

    copyNode(id) {
      const node = Store.state.nodes.find(n => n.id === id);
      if (!node) return;
      const payload = { skw: 1, type: 'node', node: U.deepClone(node) };
      this.writeClipboard(CLIP_PREFIX + JSON.stringify(payload));
      this.toast('已复制节点「' + node.title + '」（' + node.doc_blocks.length + ' 个块，富媒体保留）→ 可粘贴到画布或文档');
    },

    copyBlocks(blocks, title) {
      if (!blocks || !blocks.length) return;
      const payload = { skw: 1, type: 'blocks', blocks: U.deepClone(blocks), title: title || '粘贴的节点' };
      this.writeClipboard(CLIP_PREFIX + JSON.stringify(payload));
      this.toast('已复制 ' + blocks.length + ' 个块 → 粘贴到画布会生成新节点，粘贴到文档会追加块');
    },

    applyPayload(payload, intoDoc) {
      if (!payload) return;
      if (payload.type === 'node' && payload.node) {
        const src = payload.node;
        if (intoDoc) {
          SKW.Doc.appendBlocks(src.doc_blocks || []);
          this.toast('已把节点「' + (src.title || '') + '」的 ' + (src.doc_blocks || []).length + ' 个块粘贴到当前文档');
        } else {
          const node = this.createNode({
            title: (src.title || '节点') + '（副本）',
            blocks: U.deepClone(src.doc_blocks || []),
            map: { x: Number(src.map && src.map.x || 200) + 52, y: Number(src.map && src.map.y || 200) + 52, groupId: src.map && src.map.groupId || null }
          });
          this.toast('已粘贴节点副本：' + node.title);
        }
      } else if (payload.type === 'blocks') {
        if (intoDoc) {
          SKW.Doc.appendBlocks(payload.blocks || []);
          this.toast('已粘贴 ' + (payload.blocks || []).length + ' 个块到当前文档');
        } else {
          const blocks = U.deepClone(payload.blocks || []);
          let title = payload.title || '粘贴的节点';
          if (blocks.length && blocks[0].type === 'heading') { title = blocks.shift().text || title; }
          const node = this.createNode({ title, blocks });
          this.toast('已粘贴为新节点：' + node.title);
        }
      }
    },

    async pasteIntoDocFromButton() {
      const node = this.getSelectedNode();
      if (!node) return;
      let text = '';
      try { text = await navigator.clipboard.readText(); } catch (e) { text = ''; }
      if (!text) { this.toast('浏览器未允许读取剪贴板：请先点击文档空白处，然后按 Ctrl+V'); return; }
      const payload = this.parsePayload(text);
      if (payload) { this.applyPayload(payload, true); return; }
      const parsed = SKW.SmartParse.parse(text, {});
      if (parsed.blocks.length) {
        SKW.Doc.appendBlocks(parsed.blocks);
        this.toast('已从剪贴板解析并追加 ' + parsed.blocks.length + ' 个块');
      } else this.toast('剪贴板内容未解析出块');
    },

    // ---------- nodes ----------
    createNode(opts) {
      opts = opts || {};
      const state = Store.state;
      let base = opts.map;
      if (!base) {
        const c = SKW.Canvas.centerWorld();
        const n = state.nodes.length;
        base = {
          x: Math.round(c.x - SKW.Canvas.NODE_W / 2 + (n % 5) * 28),
          y: Math.round(c.y - SKW.Canvas.NODE_H / 2 + (n % 5) * 24)
        };
      }
      const node = {
        id: U.uid('node'),
        title: opts.title || '未命名概念',
        map: Object.assign({ x: base.x, y: base.y, groupId: base.groupId || null },
          opts.flowType ? { flowType: opts.flowType, shape: opts.shape || (SKW.FlowMap.FLOW_TYPES[opts.flowType] || {}).shape || 'round' } : {},
          opts.shape && !opts.flowType ? { shape: opts.shape } : {}),
        summary: opts.summary || '',
        doc_blocks: (opts.blocks || []).map(b => Object.assign({ id: U.uid('b') }, b)),
        sources: opts.sources || [],
        status: 'draft'
      };
      state.nodes.push(node);
      if (SKW.Tree) SKW.Tree.onNodeCreated(node, opts);
      // keepDoc：画布新增节点（流程 / 笔记 / 媒体 / 容器）只选中，不自动打开或切换右侧文档面板
      this.selectNode(node.id, opts.keepDoc ? { keepDoc: true } : undefined);
      this.persist();
      return node;
    },

    newBlankNode() {
      const flowMode = SKW.FlowMap.mode() === 'flow' && !this.selectedFlowId;
      const node = flowMode
        ? this.createNode({ title: '过程节点', flowType: 'process', shape: 'round', blocks: [{ type: 'paragraph', text: '' }] })
        : this.createNode({ title: '未命名概念', blocks: [{ type: 'paragraph', text: '' }] });
      // 语义 = 新建文件/节点：同步成左侧文件树里的文件条目（不再只散落在画布）
      if (SKW.Tree && SKW.Tree.syncNodeAsFile) SKW.Tree.syncNodeAsFile(node);
      this.toast('已新建文件/节点「' + node.title + '」· 已同步到左侧文件树（空白概念标记为「未完成」：添加滑块块后变为「可交互」）');
      return node;
    },

    createFromParsed(parsed) {
      const node = this.createNode({ title: parsed.title, blocks: parsed.blocks, sources: [] });
      this.toast('已创建节点「' + node.title + '」· ' + node.doc_blocks.length + ' 个块');
      return node;
    },

    deleteSelectedNode() {
      const node = this.getSelectedNode();
      if (!node) return;
      this.deleteNodes([node.id]);
    },

    deleteMultiNodes() {
      this.deleteNodes((this.selectedIds || []).slice());
    },

    // shared node deletion (multi-select / Delete key / drag-to-trash / document panel)
    deleteNodes(ids) {
      ids = (ids || []).filter(Boolean);
      if (!ids.length) return;
      const state = Store.state;
      const spaces = (Array.isArray(state.workspaces) && state.workspaces.length)
        ? state.workspaces
        : [{ nodes: state.nodes || [], links: state.links || [], groups: state.groups || [] }];
      const findNode = id => {
        for (let i = 0; i < spaces.length; i++) {
          const n = (spaces[i].nodes || []).find(x => x.id === id);
          if (n) return n;
        }
        return null;
      };
      const titles = ids.map(id => (findNode(id) || {}).title).filter(Boolean);
      // 节点可能属于任意 Flow（知识图谱是全局视图）：在所有工作区里删节点，并清掉所有指向它的连线
      spaces.forEach(w => {
        if (!Array.isArray(w.nodes) || !Array.isArray(w.links)) return;
        for (let i = w.nodes.length - 1; i >= 0; i--) {
          if (ids.indexOf(w.nodes[i].id) >= 0) w.nodes.splice(i, 1);
        }
        for (let k = w.links.length - 1; k >= 0; k--) {
          if (ids.indexOf(w.links[k].from) >= 0 || ids.indexOf(w.links[k].to) >= 0) w.links.splice(k, 1);
        }
      });
      if (SKW.Tree) ids.forEach(id => SKW.Tree.onNodeDeleted(id));
      if (SKW.Canvas && SKW.Canvas.pruneEmptyFrames) SKW.Canvas.pruneEmptyFrames();
      this.selectedIds = (this.selectedIds || []).filter(id => ids.indexOf(id) < 0);
      this.selectNode(null);
      if (SKW.Canvas) SKW.Canvas.renderAll();
      if (SKW.Workspaces && SKW.Workspaces.syncFlowItems) SKW.Workspaces.syncFlowItems();
      if (SKW.GraphView && SKW.GraphView.refresh) SKW.GraphView.refresh();
      this.persist();
      this.toast(ids.length === 1
        ? '已删除节点「' + (titles[0] || '') + '」'
        : '已删除 ' + ids.length + ' 个节点：' + titles.slice(0, 3).join('、') + (titles.length > 3 ? '…' : ''));
    },

    newGroup() {
      const state = Store.state;
      const ids = (this.selectedIds || []).filter(id => state.nodes.some(n => n.id === id));
      const node = this.getSelectedNode();
      if (!ids.length && !node) { this.toast('先在画布上点击选中节点（可 Shift 多选 / Shift 拖动框选），再新建分组'); return; }
      const targets = ids.length ? ids : [node.id];
      let idx = state.groups.length + 1;
      const g = { id: U.uid('g'), name: '分组 ' + idx };
      state.groups.push(g);
      targets.forEach(id => { const n = state.nodes.find(x => x.id === id); if (n) n.map.groupId = g.id; });
      this.persist();
      SKW.Doc.render();
      SKW.Canvas.renderAll();
      this.toast('已新建「' + g.name + '」并加入 ' + targets.length + ' 个节点（双击分组名可重命名）');
    },

    // ---------- smart paste modal ----------
    openPasteModal() {
      const modal = document.getElementById('paste-modal');
      modal.hidden = false;
      document.getElementById('paste-input').value = '';
      document.getElementById('paste-error').textContent = '';
      setTimeout(() => document.getElementById('paste-input').focus(), 30);
    },
    closePasteModal() {
      document.getElementById('paste-modal').hidden = true;
    },
    submitPasteModal() {
      const input = document.getElementById('paste-input');
      const err = document.getElementById('paste-error');
      const text = input.value;
      if (!text.trim()) { err.textContent = '请先粘贴 Markdown / 富文本内容（可点「填入示例」）'; return; }
      const parsed = SKW.SmartParse.parse(text, {});
      if (!parsed.blocks.length) { err.textContent = '没有解析出任何块，请检查内容'; return; }
      this.closePasteModal();
      this.createFromParsed(parsed);
    },

    // ---------- import / export / reset ----------
    async exportPackage() {
      const pkg = await Store.buildExportPackage();
      const json = JSON.stringify(pkg, null, 2);
      const ts = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
      const name = 'spatial-workbench-' + ts + '.json';
      U.download(name, json, 'application/json');
      this.lastExport = pkg;
      this.toast('已导出 ' + name + '（' + Math.round(json.length / 1024) + ' KB，内嵌 ' + Object.keys(pkg.state.assets).length + ' 个资产）');
      return pkg;
    },

    async handleImportFile(file) {
      const text = await U.readFileText(file);
      const pkg = JSON.parse(text);
      await Store.importPackage(pkg);
      this.selectedNodeId = null;
      this.selectedIds = [];
      this.selectedLinkId = null;
      this.selectedFlowId = null;
      SKW.FlowView.currentId = null;
      SKW.Workspaces.ensureInitial();
      SKW.Canvas.flowIds = null;
      SKW.FlowMap.closeCompare();
      SKW.FlowMap.renderDock();
      SKW.FlowMap.syncModeButtons();
      SKW.Doc.selectedBlockId = null;
      SKW.Doc.render();
      SKW.Canvas.renderAll();
      SKW.Tree.render();
      if (SKW.GraphView && SKW.GraphView.refresh) SKW.GraphView.refresh(true);
      setTimeout(() => SKW.Canvas.fit(0.95), 30);
      this.setSaveStatus('saved');
      this.toast('已导入工作台包：' + Store.state.nodes.length + ' 个节点 / ' + Store.state.links.length + ' 条连线');
    },

    async resetDemo() {
      const q = '重置为内置演示内容？当前修改将被覆盖。';
      if (!window.confirm(SKW.I18n && SKW.I18n.t ? SKW.I18n.t(q) : q)) return;
      const keepRev = Store.state && typeof Store.state._rev === 'number' ? Store.state._rev : 0;
      Store.state = await Store.loadSeed();
      Store.state._rev = keepRev;
      this.selectedNodeId = null;
      this.selectedIds = [];
      this.selectedLinkId = null;
      this.selectedFlowId = null;
      SKW.FlowView.currentId = null;
      SKW.Workspaces.ensureInitial();
      SKW.Canvas.flowIds = null;
      SKW.FlowMap.closeCompare();
      SKW.FlowMap.renderDock();
      SKW.FlowMap.syncModeButtons();
      SKW.Doc.selectedBlockId = null;
      await Store.saveNow();
      SKW.Doc.render();
      SKW.Canvas.renderAll();
      SKW.Tree.render();
      if (SKW.GraphView && SKW.GraphView.refresh) SKW.GraphView.refresh(true);
      SKW.Canvas.fit(0.92);
      this.toast('已恢复内置演示内容');
    },

    toast(msg, ms) {
      var el = document.getElementById('toast');
      if (!el) return;
      if (SKW.I18n && SKW.I18n.setText) SKW.I18n.setText(el, msg);
      else el.textContent = msg;
      el.hidden = false;
      el.classList.remove('show');
      void el.offsetWidth;
      el.classList.add('show');
      if (this._toastTimer) clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => { el.classList.remove('show'); }, ms || 2400);
    }
  };

  window.addEventListener('error', e => { window.__SKW_LAST_ERROR = String(e.message || e.error); });
  window.addEventListener('DOMContentLoaded', () => {
    app.init().catch(err => {
      console.error(err);
      const el = document.getElementById('save-status');
      if (el) el.textContent = '初始化失败：' + err.message;
    });
  });
})();