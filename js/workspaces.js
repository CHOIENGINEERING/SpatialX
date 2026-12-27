// Multi-workspace (Flow tabs) manager.
// Every Flow is an isolated canvas workspace: its own nodes[], links[], groups[],
// viewport {x,y,k} and doc. Left tree / tab bar switch the active workspace; only
// the active workspace's arrays are rendered (Store.state.nodes is an alias of them).
(function () {
  const SKW = window.SKW = window.SKW || {};
  const U = SKW.U;

  const Workspaces = {
    els: {},

    init() {
      this.els.bar = document.getElementById('ws-tabs');
      if (!this.els.bar) return;
      this.els.bar.addEventListener('click', e => {
        const closeBtn = e.target.closest('[data-close]');
        if (closeBtn) { e.stopPropagation(); this.closeTab(closeBtn.dataset.close); return; }
        const addBtn = e.target.closest('#ws-add');
        // 顶部标签栏的 ＋ = 新建文件（左树新文件夹 + 它自己的 Flow）
        if (addBtn) {
          const folder = this.newFileFlow();
          if (SKW.Tree && folder) { SKW.Tree.render(); SKW.Tree.startRename(folder.id, folder.name); }
          return;
        }
        const tab = e.target.closest('.ws-tab');
        if (tab) this.activate(tab.dataset.ws);
      });
      this.els.bar.addEventListener('dblclick', e => {
        const tab = e.target.closest('.ws-tab');
        if (!tab) return;
        const ws = this.byId(tab.dataset.ws);
        if (!ws) return;
        const name = window.prompt('重命名 Flow', ws.name);
        if (name && name.trim()) { this.renameFlow(ws.id, name.trim()); if (SKW.Tree) SKW.Tree.render(); SKW.app.persist(); }
      });
      this.initChromeFold();
    },

    // 顶栏右侧 ⌃：只收起「工作区标签栏」这一条（#ws-tabs + #ws-hist，38px），画布视口顶到 0 腾出垂直空间；
    // 左侧知识库树、顶部停靠面板（Create/Tool/公式/输入/添加块）、画布节点和已开小插件全部保持原状。
    // 收起后在画布右上角留一个极简小图标（#wsbar-open-fab），点它展开回来；状态（skw_wsbar_fold_v1）存 localStorage。
    initChromeFold() {
      const tg = document.getElementById('ws-hist-toggle');
      if (!tg) return;
      const KEY = 'skw_wsbar_fold_v1';
      const i18nT = s => { try { return (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s; } catch (e) { return s; } };
      const area = document.getElementById('canvas-area');
      // 清掉旧版「整条 chrome 折叠」遗留状态（那一版会连文件树 / 顶部面板一起藏掉）
      try { localStorage.removeItem('skw_chrome_fold_v1'); localStorage.removeItem('skw_chrome_fold_fab_v1'); } catch (e) { /* ignore */ }
      let folded = false;
      try { folded = localStorage.getItem(KEY) === '1'; } catch (e) { /* ignore */ }
      let fab = null;
      const makeFab = () => {
        if (fab) return fab;
        fab = document.createElement('button');
        fab.type = 'button';
        fab.id = 'wsbar-open-fab';
        fab.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4.5h10"/><path d="M4.6 8l3.4 3.4L11.4 8"/></svg>';
        (area || document.body).appendChild(fab);
        fab.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); setFolded(false); });
        return fab;
      };
      const apply = () => {
        document.body.classList.toggle('wsbar-folded', folded);
        if (area) area.classList.remove('hist-folded');
        tg.textContent = '⌃';
        const label = folded ? '展开工作区标签栏' : '收起工作区标签栏';
        tg.title = i18nT(label);
        tg.setAttribute('aria-label', i18nT('收起或展开工作区标签栏'));
        tg.setAttribute('aria-expanded', folded ? 'false' : 'true');
        if (folded) {
          makeFab();
          fab.hidden = false;
          fab.title = i18nT('展开工作区标签栏');
          fab.setAttribute('aria-label', i18nT('展开工作区标签栏'));
        } else if (fab) {
          fab.hidden = true;
        }
      };
      const setFolded = v => {
        folded = !!v;
        try { localStorage.setItem(KEY, folded ? '1' : '0'); } catch (e) { /* ignore */ }
        apply();
      };
      tg.addEventListener('click', () => setFolded(!folded));
      window.addEventListener('skw-lang-change', apply);
      this.setChromeFolded = setFolded;
      apply();
    },

    list() { return SKW.Store.state.workspaces || []; },
    byId(id) { return this.list().find(w => w.id === id) || null; },
    active() {
      const s = SKW.Store.state;
      if (!s) return null;
      return this.byId(s.activeWorkspaceId) || this.list()[0] || null;
    },

    ensureInitial() {
      const s = SKW.Store.state;
      if (!s || !this.list().length) return;
      const id = this.byId(s.activeWorkspaceId) ? s.activeWorkspaceId : this.list()[0].id;
      this.activate(id, { silent: true, keepState: true });
    },

    syncAliases() {
      const s = SKW.Store.state;
      const ws = this.active();
      if (!ws) return;
      s.nodes = ws.nodes;
      s.links = ws.links;
      s.groups = ws.groups;
    },

    captureView() {
      const ws = this.active();
      if (!ws || !SKW.Canvas || !SKW.Canvas.view) return;
      const v = SKW.Canvas.view;
      if (isFinite(v.x) && isFinite(v.y) && isFinite(v.k) && v.k > 0) {
        ws.viewport = { x: Math.round(v.x * 100) / 100, y: Math.round(v.y * 100) / 100, k: Math.round(v.k * 1000) / 1000 };
      }
    },

    // called from Canvas.applyView (pan/zoom/fit) — keep active workspace's viewport fresh
    noteView(view) {
      const ws = this.active();
      if (!ws || !view) return;
      if (isFinite(view.x) && isFinite(view.y) && isFinite(view.k) && view.k > 0) {
        ws.viewport = { x: Math.round(view.x * 100) / 100, y: Math.round(view.y * 100) / 100, k: Math.round(view.k * 1000) / 1000 };
        if (SKW.Store && SKW.Store.scheduleSave) SKW.Store.scheduleSave();
      }
    },

    beforeSave() {
      this.captureView();
      this.syncFlowItems();
      this.syncAliases();
    },

    syncFlowItems() {
      const s = SKW.Store.state;
      if (!s || !Array.isArray(s.workspaces)) return;
      const items = (s.vault && s.vault.items) || [];
      s.workspaces.forEach(ws => {
        const item = items.find(i => i && i.kind === 'flow' && i.id === ws.id);
        if (!item) return;
        item.nodeIds = ws.nodes.map(n => n.id);
        item.linkIds = ws.links.map(l => l.id);
        item.name = ws.name;
        if (ws.doc) item.summary = ws.doc.title || ws.name;
      });
    },

    renderTabs() {
      const bar = this.els.bar;
      if (!bar) return;
      const s = SKW.Store.state;
      if (!s) return;
      this.list().forEach(ws => { this.syncFlowItems(); });
      s.openedTabs = (s.openedTabs || []).filter(id => this.byId(id));
      if (s.openedTabs.indexOf(s.activeWorkspaceId) < 0) s.openedTabs.unshift(s.activeWorkspaceId);
      const html = s.openedTabs.map(id => {
        const ws = this.byId(id);
        if (!ws) return '';
        const active = id === s.activeWorkspaceId;
        return '<div class="ws-tab' + (active ? ' active' : '') + '" data-ws="' + U.esc(id) + '" title="' + U.esc(ws.name) + '（双击重命名）">' +
          '<span class="ws-tab-ico">▤</span>' +
          '<span class="ws-tab-name">' + U.esc(ws.name) + '</span>' +
          '<span class="ws-tab-ct">' + ws.nodes.length + '</span>' +
          '<button type="button" class="ws-x" data-close="' + U.esc(id) + '" title="关闭标签">×</button>' +
          '</div>';
      }).join('');
      bar.innerHTML = '<div class="ws-tabs-scroll">' + html + '</div>' +
        '<button type="button" class="ws-add" id="ws-add" title="新建文件（file 自带一个 Flow）" aria-label="新建文件">＋</button>';
      const sc = bar.querySelector('.ws-tabs-scroll');
      if (sc) {
        const act = sc.querySelector('.ws-tab.active');
        if (act && sc.scrollWidth > sc.clientWidth) {
          const aL = act.offsetLeft - sc.offsetLeft;
          const aR = aL + act.offsetWidth;
          if (aL < sc.scrollLeft) sc.scrollLeft = Math.max(0, aL - 6);
          else if (aR > sc.scrollLeft + sc.clientWidth) sc.scrollLeft = aR - sc.clientWidth + 6;
        }
        sc.addEventListener('wheel', ev => {
          if (Math.abs(ev.deltaY) <= Math.abs(ev.deltaX)) return;
          if (sc.scrollWidth <= sc.clientWidth) return;
          sc.scrollLeft += ev.deltaY;
          ev.preventDefault();
        }, { passive: false });
      }
    },

    openTab(id) { this.activate(id); },

    activate(id, opts) {
      opts = opts || {};
      const s = SKW.Store.state;
      const ws = this.byId(id);
      if (!ws) return;
      const prev = this.active();
      if (prev && prev.id !== id) this.captureView();
      if (s.openedTabs.indexOf(id) < 0) s.openedTabs.push(id);
      s.activeWorkspaceId = id;
      this.syncAliases();

      const app = SKW.app;
      if (app && !opts.keepState) {
        app.selectedNodeId = null;
        app.selectedIds = [];
        app.selectedLinkId = null;
      }
      if (app) app.selectedFlowId = id;
      if (SKW.Doc) SKW.Doc.selectedBlockId = null;
      if (SKW.FlowMap) {
        try { SKW.FlowMap.closeCompare && SKW.FlowMap.closeCompare(); } catch (e) { /* ignore */ }
        SKW.FlowMap.lastNodeId = null;
        try { SKW.FlowMap.closeGallery && SKW.FlowMap.closeGallery(); } catch (e) { /* ignore */ }
        try { SKW.FlowMap.closeNodeMenu && SKW.FlowMap.closeNodeMenu(); } catch (e) { /* ignore */ }
      }
      const cv = SKW.Canvas;
      if (cv) {
        // 连线模式跨文件：切标签时保留起点，继续点目标节点即可完成跨 file 连线
        const keepConnect = !!(cv.connectMode && cv.connectFrom);
        cv.flowIds = null;
        if (!keepConnect) {
          cv.connectMode = false; cv.connectFrom = null;
          if (cv.els && cv.els.connectBtn) cv.els.connectBtn.classList.remove('active');
          if (cv.els && cv.els.connectHint) cv.els.connectHint.hidden = true;
          if (cv.els && cv.els.canvasArea) cv.els.canvasArea.classList.remove('connecting');
        }
        cv._switching = true;
        const v = ws.viewport;
        const hasView = v && isFinite(v.x) && isFinite(v.y) && isFinite(v.k) && v.k > 0;
        cv.view = hasView ? { x: v.x, y: v.y, k: v.k } : { x: 60, y: 50, k: 1 };
        cv.applyView();
        cv.renderGroups(); cv.renderNodes(); cv.renderLinks();
        if (SKW.NodeStyle) SKW.NodeStyle.onSelect(null);
        if (!hasView) {
          if (ws.nodes.length) cv.fit(1.0);
          else { cv.view = { x: 60, y: 50, k: 1 }; cv.applyView(); cv.renderLinks(); }
          this.captureView();
        }
        cv._switching = false;
      }
      this.renderTabs();
      if (SKW.Tree) SKW.Tree.render();
      if (SKW.FlowMap) { try { SKW.FlowMap.renderDock(); SKW.FlowMap.syncModeButtons(); } catch (e) { /* ignore */ } }
      if (SKW.Doc) SKW.Doc.render();
      if (!opts.silent && app && app.persist) app.persist();
      else if (SKW.Store && SKW.Store.scheduleSave) SKW.Store.scheduleSave();
    },

    // 每个「文件」(左树文件夹) 对应一个 Flow；没有就建一个
    flowForFile(fileId) {
      const s = SKW.Store.state;
      const fid = fileId || null;
      const ws = this.list().find(w => (w.fileId || null) === fid);
      if (ws) return ws;
      const folder = fid ? (s.vault.items || []).find(i => i.kind === 'folder' && i.id === fid) : null;
      return this.newFlow(folder ? folder.name : '未命名文件', { fileId: fid, noPersist: true, noToast: true });
    },

    // 新建文件 = 左树新建一个文件夹 + 它自己的 Flow 画布；parentId 传了就作为那个文件夹的分支嵌套进去
    newFileFlow(name, parentId) {
      const s = SKW.Store.state;
      if (!s.vault) s.vault = { version: 1, items: [], expanded: {} };
      if (!s.vault.expanded) s.vault.expanded = {};
      const parentFolder = parentId ? s.vault.items.find(i => i.kind === 'folder' && i.id === parentId && i.id !== 'fld_flows') : null;
      const parent = parentFolder ? parentFolder.id : null;
      let nm = (name && String(name).trim()) || '';
      if (!nm) { let n = this.list().length + 1; do { nm = '文件 ' + n++; } while (s.vault.items.some(i => i.kind === 'folder' && i.name === nm)); }
      const folder = { id: U.uid('fld'), kind: 'folder', name: nm, parentId: parent };
      s.vault.items.push(folder);
      s.vault.expanded = s.vault.expanded || {};
      if (parent) s.vault.expanded[parent] = true;
      s.vault.expanded[folder.id] = true;
      this.newFlow(nm, { fileId: folder.id, noPersist: true, noToast: true });
      SKW.app.persist();
      return folder;
    },

    // 把某个节点（笔记）搬进 fileId 对应「文件/分支」的 Flow 里；跨 Flow 时把节点连同从它出发的连线一起搬过去
    adoptNodeIntoFile(nodeId, fileId) {
      const s = SKW.Store.state;
      if (!nodeId || !fileId) return null;
      const target = this.flowForFile(fileId);
      if (!target) return null;
      const src = this.workspaceOfNode(nodeId);
      if (!src || src.id === target.id) return target;
      const node = src.nodes.find(n => n.id === nodeId);
      if (!node) return target;
      // 1) 把节点从 src 拿出来
      const si = src.nodes.findIndex(n => n.id === nodeId);
      if (si >= 0) src.nodes.splice(si, 1);
      // 2) 从该节点出发的连线跟着走（指向它的留在原画布当跨文件连线）
      const movingLinks = [];
      for (let k = src.links.length - 1; k >= 0; k--) {
        if (src.links[k].from === nodeId) movingLinks.unshift(src.links.splice(k, 1)[0]);
      }
      // 3) 放进 target：有节点就排到右侧，空画布保留原坐标
      node.map = node.map && typeof node.map === 'object' ? node.map : {};
      if (target.nodes.length) {
        let maxX = 240, minY = 220;
        target.nodes.forEach(n => {
          const m = n.map || {};
          if (typeof m.x === 'number') maxX = Math.max(maxX, m.x);
          if (typeof m.y === 'number') minY = Math.min(minY, m.y);
        });
        node.map.x = maxX + 300; node.map.y = minY;
      }
      if (node.map.groupId && !(target.groups || []).some(g => g.id === node.map.groupId)) node.map.groupId = null;
      target.nodes.push(node);
      const targetIds = new Set(target.nodes.map(n => n.id));
      movingLinks.forEach(l => {
        l.cross = !targetIds.has(l.to);
        target.links.push(l);
      });
      // 4) src 里剩下的连线重算 cross 标记
      (src.links || []).forEach(l => { l.cross = !src.nodes.some(n => n.id === l.to); });
      return target;
    },

    newFlow(name, opts) {
      opts = opts || {};
      const s = SKW.Store.state;
      const id = U.uid('flow_');
      const nm = (name && String(name).trim()) || ('Flow ' + (this.list().length + 1));
      if (!s.vault) s.vault = { version: 1, items: [], expanded: {} };
      if (!s.vault.items.some(i => i.kind === 'folder' && i.id === 'fld_flows')) {
        s.vault.items.unshift({ id: 'fld_flows', kind: 'folder', name: 'Flows', parentId: null });
      }
      const ws = {
        id, name: nm, ownerId: null, fileId: opts.fileId || null,
        nodes: [], links: [], groups: [],
        viewport: { x: 60, y: 50, k: 1 },
        doc: { id: 'doc_' + id, title: nm, doc_blocks: [], sources: [] }
      };
      s.workspaces.push(ws);
      s.vault.items.push({ id, kind: 'flow', name: nm, parentId: (opts.fileId || 'fld_flows'), ownerId: null, nodeIds: [], linkIds: [], summary: nm, mode: 'flow' });
      s.vault.expanded = s.vault.expanded || {};
      s.vault.expanded.fld_flows = true;
      s.openedTabs.push(id);
      this.activate(id, { silent: true });
      if (!opts.noPersist) SKW.app.persist();
      if (!opts.noToast) SKW.app.toast('已新建独立 Flow「' + nm + '」· 空白画布');
      return ws;
    },

    // 新建笔记：加到当前 Flow 画布里（一个 Flow 里可以有很多 note），不新建 Flow
    // 返回新建的 vault note item（供左树立刻进入改名）
    // parentId: 文件夹 id → 放进该文件夹；'__root__' → 顶层（parentId=null，不硬编码回退到 Files）
    newFile(name, kind, parentId) {
      const s = SKW.Store.state;
      if (!s.vault) s.vault = { version: 1, items: [], expanded: {} };
      if (!Array.isArray(s.vault.items)) s.vault.items = [];
      // 笔记属于哪个「文件」→ 就进那个文件的 Flow（一个文件的所有笔记在同一张画布）
      const cur = this.active();
      const isRoot = parentId === '__root__';
      const fileFolders = s.vault.items.filter(i => i.kind === 'folder' && i.id !== 'fld_flows');
      const explicit = !isRoot && parentId && fileFolders.some(i => i.id === parentId) ? parentId : null;
      let fid = explicit;
      if (!fid && !isRoot) {
        if (cur && cur.fileId && fileFolders.some(f => f.id === cur.fileId)) fid = cur.fileId;
        else if (fileFolders.length) fid = fileFolders[0].id;
      }
      const nm = (name && String(name).trim()) || '未命名文件';
      // fid 为空（顶层新建 / 库里还没有文件夹）→ 给它自己开一张 file 为空的 Flow，绝不回退到默认顶层 Files
      let ws = fid ? this.flowForFile(fid) : this.newFlow(nm, { fileId: null, noPersist: true, noToast: true });
      if (!ws) return null;
      if (ws.id !== s.activeWorkspaceId) this.activate(ws.id, { silent: true });
      const nodeId = U.uid('node');
      const blocks = [{ id: U.uid('b'), type: 'paragraph', text: '' }];
      // 放在当前画布已有节点的右侧，避免叠在一起
      let maxX = 240, minY = 220;
      (ws.nodes || []).forEach(n => { const m = n.map || {}; if (typeof m.x === 'number') maxX = Math.max(maxX, m.x); if (typeof m.y === 'number') minY = Math.min(minY, m.y); });
      const node = { id: nodeId, title: nm, map: { x: maxX + 300, y: minY, groupId: null }, summary: '', doc_blocks: blocks, sources: [], status: 'draft' };
      ws.nodes.push(node);
      // 新笔记要立刻出现在视野里（别被左上角「流程图模式 · 插入」面板挡住）
      if (SKW.Canvas) { try { SKW.Canvas.renderNodes(); SKW.Canvas.fit(0.9); } catch (e) { /* ignore */ } }
      if (!s.vault) s.vault = { version: 1, items: [], expanded: {} };
      if (!s.vault.expanded) s.vault.expanded = {};
      const parent = (fid && s.vault.items.some(i => i.kind === 'folder' && i.id === fid && i.id !== 'fld_flows')) ? fid : null;
      const item = { id: 'it_' + nodeId, kind: 'note', name: nm, parentId: parent, nodeId };
      s.vault.items.push(item);
      // 展开父文件夹及其所有祖先，保证新文件在树里立刻可见
      let pcur = parent, guard = 0;
      while (pcur && guard++ < 60) {
        s.vault.expanded[pcur] = true;
        const pi = s.vault.items.find(i => i.id === pcur);
        pcur = pi ? pi.parentId : null;
      }
      SKW.app.selectNode && SKW.app.selectNode(nodeId);
      SKW.app.persist();
      return item;
    },

    closeTab(id) {
      const s = SKW.Store.state;
      s.openedTabs = (s.openedTabs || []).filter(x => x !== id);
      if (s.activeWorkspaceId === id) {
        const next = s.openedTabs[0] || (this.list().find(w => w.id !== id) || {}).id;
        if (next) this.activate(next, { silent: true });
        else { this.newFlow(); return; }
      }
      this.renderTabs();
      SKW.app.persist();
    },

    renameFlow(id, name) {
      const ws = this.byId(id);
      if (!ws) return;
      const nm = String(name).trim() || ws.name;
      const old = ws.name;
      ws.name = nm;
      if (ws.doc && (!ws.doc.title || ws.doc.title === old)) ws.doc.title = nm;
      const items = SKW.Store.state.vault.items || [];
      const item = items.find(i => i.kind === 'flow' && i.id === id);
      if (item) item.name = nm;
      // 标签改名 = 文件改名：同步左树文件夹名
      const folder = ws.fileId ? items.find(i => i.kind === 'folder' && i.id === ws.fileId) : null;
      if (folder) { folder.name = nm; if (SKW.Tree) SKW.Tree.render(); }
      this.renderTabs();
    },

    deleteFlow(id) {
      const s = SKW.Store.state;
      const ws = this.byId(id);
      if (!ws) return;
      s.workspaces = s.workspaces.filter(w => w.id !== id);
      s.vault.items = s.vault.items.filter(i => !(i.kind === 'flow' && i.id === id));
      s.openedTabs = (s.openedTabs || []).filter(x => x !== id);
      if (s.activeWorkspaceId === id) {
        const next = s.openedTabs[0] || (s.workspaces[0] || {}).id;
        if (next) { s.activeWorkspaceId = next; this.activate(next, { silent: true }); }
        else { s.activeWorkspaceId = null; SKW.app.selectedFlowId = null; this.newFlow(); return; }
      }
      this.renderTabs();
      if (SKW.Tree) SKW.Tree.render();
      SKW.app.persist();
    },

    // find the workspace owning a node id
    workspaceOfNode(nodeId) {
      return this.list().find(w => w.nodes.some(n => n.id === nodeId)) || null;
    },
    // flow item helper used by diagram embed: resolve nodes for any workspace
    nodesOfFlow(flowId) {
      const ws = this.byId(flowId);
      return ws ? ws.nodes : [];
    }
  };

  SKW.Workspaces = Workspaces;
})();
