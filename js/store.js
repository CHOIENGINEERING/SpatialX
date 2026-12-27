(function () {
  const SKW = window.SKW = window.SKW || {};
  const U = SKW.U;

  // Multi-workspace model:
  //   state.workspaces = [{ id, name, nodes[], links[], groups[], viewport{x,y,k}, doc{document-node} }]
  //   state.activeWorkspaceId + state.openedTabs[]
  // Each Flow owns its own arrays. Top-level state.nodes/links/groups are only *aliases*
  // (same array references) for the active workspace so legacy modules read the active canvas.
  SKW.Store = {
    KEY: 'skw_state_v1',
    state: null,
    source: 'seed',
    onStatus: null,
    _timer: null,

    async fetchJson(url, opts) {
      const r = await fetch(url, opts || {});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    },

    // ---- per-workspace validation ----
    normalizeSpace(ws) {
      ws.nodes = Array.isArray(ws.nodes) ? ws.nodes : [];
      ws.links = Array.isArray(ws.links) ? ws.links : [];
      ws.groups = Array.isArray(ws.groups) ? ws.groups : [];
      // 自由图形 / 独立图案箭头（不粘节点，可自由拖放 / 缩放 / 旋转 / 调色 / 复制 / 删除）
      ws.freeShapes = (Array.isArray(ws.freeShapes) ? ws.freeShapes : []).filter(it => it && typeof it === 'object' && it.kind && it.key);
      ws.freeShapes.forEach((it, i) => {
        if (!it.id) it.id = 'fs_' + i;
        if (typeof it.x !== 'number') it.x = 200 + (i % 5) * 60;
        if (typeof it.y !== 'number') it.y = 200 + (i % 5) * 60;
        if (!(it.w > 0)) it.w = 160;
        if (!(it.h > 0)) it.h = 100;
        if (typeof it.rot !== 'number') it.rot = 0;
        if (it.kind !== 'arrow') it.kind = 'shape';
      });
      ws.groups.forEach(g => {
        if (!g || typeof g !== 'object') return;
        if (g.kind === 'lane' || g.kind === 'zone') {
          if (typeof g.x !== 'number') g.x = 80;
          if (typeof g.y !== 'number') g.y = 80;
          if (typeof g.w !== 'number' || g.w < 60) g.w = g.kind === 'lane' ? 880 : 320;
          if (typeof g.h !== 'number' || g.h < 60) g.h = g.kind === 'lane' ? 260 : 210;
        }
      });
      const seenBlockIds = new Set();
      ws.groups.forEach(g => {
        if (!g || (g.kind !== 'lane' && g.kind !== 'zone')) return;
        if (!g.title) g.title = g.name || '';
        if (!Array.isArray(g.doc_blocks)) g.doc_blocks = [];
        if (!Array.isArray(g.sources)) g.sources = [];
        if (typeof g.summary !== 'string') g.summary = '';
        g.doc_blocks.forEach(b => {
          if (!b || !b.id || seenBlockIds.has(b.id)) { if (b && !b.id) b.id = U.uid('b'); else if (b) b.id = U.uid('b'); }
          if (b) seenBlockIds.add(b.id);
        });
      });
      ws.nodes.forEach((n, ni) => {
        if (!n.id) n.id = 'node_' + ni;
        if (!n.title) n.title = '未命名概念';
        if (!n.map || typeof n.map !== 'object') n.map = {};
        if (typeof n.map.x !== 'number') n.map.x = 80 + (ni % 4) * 280;
        if (typeof n.map.y !== 'number') n.map.y = 120 + (ni % 4) * 150;
        if (n.map.flowType && !(SKW.FlowMap && SKW.FlowMap.FLOW_TYPES && SKW.FlowMap.FLOW_TYPES[n.map.flowType])) n.map.flowType = null;
        if (n.map.shape && !(SKW.FlowMap && SKW.FlowMap.SHAPES && SKW.FlowMap.SHAPES[n.map.shape])) delete n.map.shape;
        if (n.map.w !== undefined && (typeof n.map.w !== 'number' || n.map.w < 20)) delete n.map.w;
        if (n.map.h !== undefined && (typeof n.map.h !== 'number' || n.map.h < 20)) delete n.map.h;
        if (typeof n.summary !== 'string') n.summary = '';
        if (!Array.isArray(n.doc_blocks)) n.doc_blocks = [];
        if (!Array.isArray(n.sources)) n.sources = [];
        n.doc_blocks.forEach(b => {
          if (!b.id || seenBlockIds.has(b.id)) b.id = U.uid('b');
          seenBlockIds.add(b.id);
        });
      });
      const nodeIds = new Set(ws.nodes.map(n => n.id));
      // 允许跨 file 的连线（from 在本画布，to 在其它画布）：to 只要存在于任意工作区就保留，并标记 cross
      const gIds = this._globalNodeIds || nodeIds;
      ws.links = ws.links.filter(l => l && l.from && l.to && nodeIds.has(l.from) && (nodeIds.has(l.to) || gIds.has(l.to)));
      ws.links.forEach(l => { l.cross = !nodeIds.has(l.to); });
      const LK = (SKW.FlowMap && SKW.FlowMap.LINK_KINDS) || { assoc: 1 };
      const RT = (SKW.FlowMap && SKW.FlowMap.ROUTES) || { curve: 1 };
      const AW = (SKW.FlowMap && SKW.FlowMap.ARROWS) || { end: 1 };
      ws.links.forEach(l => {
        if (!l.id) l.id = U.uid('l');
        if (l.label === undefined || l.label === null) l.label = '关联';
        if (!LK[l.kind]) l.kind = 'assoc';
        if (!RT[l.route]) l.route = 'curve';
        if (!AW[l.arrow]) l.arrow = 'end';
      });
      if (!ws.doc || typeof ws.doc !== 'object') ws.doc = null;
      if (ws.doc) {
        if (!ws.doc.id) ws.doc.id = 'doc_' + ws.id;
        if (!ws.doc.title) ws.doc.title = ws.name || 'Flow';
        if (!Array.isArray(ws.doc.doc_blocks)) ws.doc.doc_blocks = [];
        if (!Array.isArray(ws.doc.sources)) ws.doc.sources = [];
        ws.doc.doc_blocks.forEach(b => {
          if (!b.id || seenBlockIds.has(b.id)) b.id = U.uid('b');
          seenBlockIds.add(b.id);
        });
      }
      if (ws.viewport && (typeof ws.viewport.x !== 'number' || typeof ws.viewport.y !== 'number' || typeof ws.viewport.k !== 'number')) ws.viewport = null;
      return ws;
    },

    _shiftNodes(nodes, tx, ty) {
      nodes.forEach(n => {
        if (n.map && typeof n.map.x === 'number') n.map.x += tx;
        if (n.map && typeof n.map.y === 'number') n.map.y += ty;
      });
      nodes.forEach(n => {
        if (n.map && typeof n.map.x === 'number') n.map.x -= tx;
        if (n.map && typeof n.map.y === 'number') n.map.y -= ty;
      });
    },

    // legacy state (single global nodes/links/groups + vault flows) -> isolated workspaces
    migrateWorkspaces(state) {
      const oldNodes = Array.isArray(state.nodes) ? state.nodes : [];
      const oldLinks = Array.isArray(state.links) ? state.links : [];
      const oldGroups = Array.isArray(state.groups) ? state.groups : [];
      const oldItems = (state.vault && Array.isArray(state.vault.items)) ? state.vault.items : [];
      const byId = new Map(oldNodes.map(n => [n.id, n]));
      const taken = new Set();
      const workspaces = [];
      const flows = oldItems.filter(i => i && i.kind === 'flow');
      flows.forEach(f => {
        const ids = (Array.isArray(f.nodeIds) ? f.nodeIds : []).filter(id => byId.has(id) && !taken.has(id));
        if (!ids.length) return;
        const nodes = ids.map(id => byId.get(id));
        const set = new Set(ids);
        const links = oldLinks.filter(l => set.has(l.from) && set.has(l.to));
        const groups = oldGroups.filter(g => g && nodes.some(n => n.map && n.map.groupId === g.id));
        const ownerItem = f.ownerId ? oldItems.find(i => i.id === f.ownerId && (i.kind === 'note' || i.kind === 'project')) : null;
        const ownerNode = ownerItem ? byId.get(ownerItem.nodeId) : null;
        const docBlocks = ownerNode && Array.isArray(ownerNode.doc_blocks) ? U.deepClone(ownerNode.doc_blocks) : (Array.isArray(f.doc_blocks) ? U.deepClone(f.doc_blocks) : []);
        ids.forEach(id => taken.add(id));
        workspaces.push({
          id: f.id, name: f.name || 'Flow', ownerId: f.ownerId || null,
          nodes, links, groups,
          viewport: null,
          doc: { id: 'doc_' + f.id, title: f.name || 'Flow', doc_blocks: docBlocks, sources: [] }
        });
      });
      // remaining nodes -> default workspace
      const rest = oldNodes.filter(n => !taken.has(n.id));
      if (rest.length || !workspaces.length) {
        const set = new Set(rest.map(n => n.id));
        const links = oldLinks.filter(l => set.has(l.from) && set.has(l.to));
        const groups = oldGroups.filter(g => g && rest.some(n => n.map && n.map.groupId === g.id));
        const id = workspaces.length ? U.uid('flow_') : 'flow_main';
        workspaces.push({
          id, name: '主画布', ownerId: null,
          nodes: rest, links, groups,
          viewport: null,
          doc: { id: 'doc_' + id, title: '主画布', doc_blocks: [], sources: [] }
        });
      }
      // re-home each workspace's content to a clean local origin (they are independent canvases)
      workspaces.forEach(ws => {
        if (!ws.nodes.length) return;
        let minX = Infinity, minY = Infinity;
        ws.nodes.forEach(n => {
          if (n.map && typeof n.map.x === 'number') minX = Math.min(minX, n.map.x);
          if (n.map && typeof n.map.y === 'number') minY = Math.min(minY, n.map.y);
        });
        if (isFinite(minX) && isFinite(minY)) {
          ws.nodes.forEach(n => {
            if (n.map && typeof n.map.x === 'number') n.map.x = Math.max(80, n.map.x - minX + 120);
            if (n.map && typeof n.map.y === 'number') n.map.y = Math.max(80, n.map.y - minY + 120);
          });
        }
        (ws.groups || []).forEach(g => {
          if (typeof g.x === 'number' && isFinite(minX)) g.x = Math.max(40, g.x - minX + 80);
          if (typeof g.y === 'number' && isFinite(minY)) g.y = Math.max(40, g.y - minY + 80);
        });
      });
      return workspaces;
    },

    // ---------- Pockets（多个知识库）：顶层 vault/workspaces 永远是当前 Pocket 的活数据 ----------
    normalizePockets(state) {
      let list = Array.isArray(state.pockets) ? state.pockets.filter(p => p && p.id) : [];
      if (!list.length) {
        list = [{ id: 'pk_default', name: '我的知识库', path: 'data/pockets/default', snap: null }];
      }
      const seen = new Set();
      list.forEach(p => {
        if (!p.id || seen.has(p.id)) p.id = 'pk_' + U.uid('x').slice(-8);
        seen.add(p.id);
        if (typeof p.name !== 'string' || !p.name.trim()) p.name = '知识库';
        if (typeof p.path !== 'string' || !p.path.trim()) p.path = 'data/pockets/' + p.id;
        if (p.snap === undefined) p.snap = null;
      });
      state.pockets = list;
      if (!list.some(p => p.id === state.activePocketId)) state.activePocketId = list[0].id;
      return state;
    },

    normalize(state) {
      state = state || {};
      state.version = 1;
      state.assets = state.assets && typeof state.assets === 'object' ? state.assets : {};
      state.settings = state.settings && typeof state.settings === 'object' ? state.settings : {};
      if (state.settings.canvasMode !== 'flow' && state.settings.canvasMode !== 'map' && state.settings.canvasMode !== 'graph') state.settings.canvasMode = 'map';
      this.normalizePockets(state);

      let spaces = Array.isArray(state.workspaces) ? state.workspaces.filter(w => w && w.id) : [];
      if (!spaces.length) spaces = this.migrateWorkspaces(state);
      const seenIds = new Set();
      // 全局节点索引：跨 file 连线校验时要用到（normalizeSpace 里读 this._globalNodeIds）
      this._globalNodeIds = new Set();
      spaces.forEach(w => (w.nodes || []).forEach(n => { if (n && n.id) this._globalNodeIds.add(n.id); }));
      spaces.forEach((ws, i) => {
        if (!ws.id || seenIds.has(ws.id)) ws.id = 'flow_' + U.uid('w') + i;
        seenIds.add(ws.id);
        if (!ws.name) ws.name = 'Flow ' + (i + 1);
        this.normalizeSpace(ws);
        if (!ws.doc) ws.doc = { id: 'doc_' + ws.id, title: ws.name, doc_blocks: [], sources: [] };
        if (typeof ws.ownerId !== 'string') ws.ownerId = ws.ownerId || null;
        ws.auto = !!ws.auto;
        // fileId = 这个 Flow 属于哪个「文件」(左树文件夹条目)；失效/缺失时置 null，绝不回退到默认顶层 Files
        {
          const vt = (state.vault && Array.isArray(state.vault.items)) ? state.vault.items : [];
          const fIds = new Set(vt.filter(i => i && i.kind === 'folder' && i.id !== 'fld_flows').map(i => i.id));
          const hit = vt.find(i => i && i.kind === 'note' && i.nodeId && (ws.nodes || []).some(n => n.id === i.nodeId));
          ws.fileId = (typeof ws.fileId === 'string' && fIds.has(ws.fileId)) ? ws.fileId
            : ((hit && hit.parentId && fIds.has(hit.parentId)) ? hit.parentId : null);
        }
      });
      state.workspaces = spaces;
      if (!spaces.some(w => w.id === state.activeWorkspaceId)) state.activeWorkspaceId = spaces[0].id;
      const open = Array.isArray(state.openedTabs) ? state.openedTabs.filter(id => spaces.some(w => w.id === id)) : [];
      if (open.indexOf(state.activeWorkspaceId) < 0) open.unshift(state.activeWorkspaceId);
      state.openedTabs = open.filter((id, i, a) => a.indexOf(id) === i);

      // aliases -> active workspace arrays (references, never a shared pool)
      const active = spaces.find(w => w.id === state.activeWorkspaceId);
      state.nodes = active.nodes;
      state.links = active.links;
      state.groups = active.groups;

      state.vault = this.normalizeVault(state);
      this.reconcileNoteFlows(state);
      // 文件夹 = 文件：Flow 名字跟它的文件夹保持一致（老数据两边不同名时以文件夹为准）
      {
        const foldersAll = (state.vault.items || []).filter(i => i.kind === 'folder');
        state.workspaces.forEach(w => {
          const f = foldersAll.find(x => x.id === w.fileId);
          if (f && f.name && f.name !== w.name) { w.name = f.name; if (w.doc) w.doc.title = f.name; }
          const fi = (state.vault.items || []).find(i => i.kind === 'flow' && i.id === w.id);
          if (fi) fi.name = w.name;
        });
      }
      return state;
    },

    // ---------- vault (Obsidian-style file tree) ----------
    VAULT_KINDS: ['folder', 'note', 'project', 'flow'],

    normalizeVault(state) {
      const old = state.vault && Array.isArray(state.vault.items) ? state.vault : null;
      const expanded = (old && typeof old.expanded === 'object' && old.expanded) ? Object.assign({}, old.expanded) : {};
      const folders = old
        ? old.items.filter(i => i && i.kind === 'folder' && i.id !== 'fld_notes' && i.id !== 'fld_projects' && i.name !== 'Notes' && i.name !== 'Files' && i.name !== 'Projects')
            .map(i => Object.assign({}, i, { parentId: i.parentId || null }))
        : [];
      // 同一 id 的文件夹只留一条（防重复节点）
      { const seenF = new Set(); for (let k = folders.length - 1; k >= 0; k--) { if (seenF.has(folders[k].id)) folders.splice(k, 1); else seenF.add(folders[k].id); } }
      if (!folders.some(f => f.id === 'fld_flows')) folders.unshift({ id: 'fld_flows', kind: 'folder', name: 'Flows', parentId: null });
      const folderIds = new Set(folders.map(f => f.id));
      folders.forEach(f => { if (f.parentId && !folderIds.has(f.parentId)) f.parentId = null; });
      const oldNoteByNode = new Map();
      const oldNoteNodeById = new Map();
      if (old) old.items.forEach(i => {
        if (i && (i.kind === 'note' || i.kind === 'project') && i.nodeId) { oldNoteByNode.set(i.nodeId, i.id); oldNoteNodeById.set(i.id, i.nodeId); }
      });

      const notes = [];
      const flows = [];
      // 笔记条目独立存在（一个 Flow 里可以有很多 note）；名字跟着节点标题，文件夹归属保留
      // 不再往默认顶层「Files」(fld_notes) 里塞：归属失效时挂到它所在 Flow 的文件夹，再不行挂根级；同一节点只留一条
      const nodeFileId = new Map();
      state.workspaces.forEach(ws => (ws.nodes || []).forEach(n => { if (n && n.id) nodeFileId.set(n.id, ws.fileId || null); }));
      const seenNoteNode = new Set();
      if (old) old.items.forEach(i => {
        if (!i || (i.kind !== 'note' && i.kind !== 'project') || !i.nodeId) return;
        if (seenNoteNode.has(i.nodeId)) return;
        let owner = null;
        state.workspaces.forEach(ws => { const n = (ws.nodes || []).find(x => x.id === i.nodeId); if (n) owner = n; });
        if (!owner) return;
        seenNoteNode.add(i.nodeId);
        let noteParent = i.parentId && folderIds.has(i.parentId) ? i.parentId : null;
        if (!noteParent) { const wf = nodeFileId.get(owner.id); if (wf && folderIds.has(wf)) noteParent = wf; }
        notes.push({ id: i.id, kind: 'note', name: owner.title || i.name || '未命名', parentId: noteParent || null, nodeId: owner.id });
      });
      state.workspaces.forEach((ws, wi) => {
        // Flow 条目挂在它的「文件」文件夹下面（左树不列 flow，只用于删除/归属）
        let parentId = ws.fileId && folderIds.has(ws.fileId) ? ws.fileId : 'fld_flows';
        flows.push({
          id: ws.id, kind: 'flow', name: ws.name, parentId,
          wsId: ws.id, ownerId: null,
          nodeIds: ws.nodes.map(n => n.id), linkIds: ws.links.map(l => l.id),
          summary: (ws.doc && ws.doc.title) || ws.name, mode: 'flow', topicId: '', topicName: '', schemeLabel: ''
        });
      });
      // 不再自动补一个顶层默认「Files / Notes」文件夹：没有笔记挂在里面就不该出现
      const foldersOut = folders.slice();
      const items = foldersOut.concat(notes).concat(flows);
      const liveIds = new Set(items.map(i => i.id));
      Object.keys(expanded).forEach(k => { if (!liveIds.has(k)) delete expanded[k]; });
      delete expanded.fld_notes;
      if (expanded.fld_flows === undefined) expanded.fld_flows = true;
      return { version: 1, items, expanded };
    },

    // 笔记的归属文件夹 = 它在左树里的「文件/分支」；加载时把走错 Flow 的节点搬回所属文件夹自己的 Flow
    reconcileNoteFlows(state) {
      this._reconciled = false;
      const items = (state.vault && state.vault.items) || [];
      const spaces = state.workspaces || [];
      const itemById = new Map(items.map(i => [i.id, i]));
      const flowOfFile = new Map(spaces.filter(w => w.fileId).map(w => [w.fileId, w]));
      items.forEach(it => {
        if (!it || (it.kind !== 'note' && it.kind !== 'project') || !it.nodeId) return;
        const folder = it.parentId ? itemById.get(it.parentId) : null;
        if (!folder || folder.kind !== 'folder') return;
        const target = flowOfFile.get(folder.id);
        if (!target) return;
        if (target.nodes.some(n => n.id === it.nodeId)) return;
        const src = spaces.find(w => w !== target && (w.nodes || []).some(n => n.id === it.nodeId));
        if (!src) return;
        const si = src.nodes.findIndex(n => n.id === it.nodeId);
        const node = src.nodes.splice(si, 1)[0];
        this._reconciled = true;
        const moved = [];
        for (let k = (src.links || []).length - 1; k >= 0; k--) {
          if (src.links[k].from === it.nodeId) moved.unshift(src.links.splice(k, 1)[0]);
        }
        node.map = node.map && typeof node.map === 'object' ? node.map : {};
        if (target.nodes.length) {
          let maxX = 240, minY = 220;
          target.nodes.forEach(n => {
            const m = n.map || {};
            if (typeof m.x === 'number') maxX = Math.max(maxX, m.x);
            if (typeof m.y === 'number') minY = Math.min(minY, m.y);
          });
          node.map.x = maxX + 300;
          node.map.y = minY;
        }
        if (node.map.groupId && !(target.groups || []).some(g => g.id === node.map.groupId)) node.map.groupId = null;
        target.nodes.push(node);
        const tIds = new Set(target.nodes.map(n => n.id));
        moved.forEach(l => { l.cross = !tIds.has(l.to); target.links.push(l); });
      });
      spaces.forEach(ws => {
        const ids = new Set((ws.nodes || []).map(n => n.id));
        (ws.links || []).forEach(l => { l.cross = !ids.has(l.to); });
      });
      return state;
    },

    async load() {
      let state = null;
      this.source = 'seed';
      try {
        const res = await this.fetchJson('/api/state');
        if (res.exists && res.data && (res.data.nodes || res.data.workspaces)) { state = res.data; this.source = 'server'; }
      } catch (e) { /* server API unavailable: fall through */ }
      if (!state) {
        try {
          const ls = localStorage.getItem(this.KEY);
          if (ls) {
            const p = JSON.parse(ls);
            if (p && (p.nodes || p.workspaces)) { state = p; this.source = 'localStorage'; }
          }
        } catch (e) { /* ignore */ }
      }
      if (!state) {
        const seed = await this.fetchJson('/data/seed.json');
        state = U.deepClone(seed);
        this.source = 'seed';
      }
      // Pockets：老数据没有 pockets → 用当前顶层数据建第一个 Pocket；
      // 若当前 Pocket 还留着快照（切换中途中断），以快照恢复顶层数据。
      this.normalizePockets(state);
      const actPk = state.pockets.find(p => p.id === state.activePocketId);
      if (actPk && actPk.snap) {
        const d = actPk.snap;
        state.vault = d.vault || null;
        state.workspaces = Array.isArray(d.workspaces) ? d.workspaces : null;
        state.nodes = []; state.links = []; state.groups = [];
        state.activeWorkspaceId = d.activeWorkspaceId || null;
        state.openedTabs = Array.isArray(d.openedTabs) ? d.openedTabs : [];
        actPk.snap = null;
      }
      this.state = this.normalize(state);
      if (this._reconciled) { this._reconciled = false; this.scheduleSave(); }
      return this.state;
    },

    async loadSeed() {
      const seed = await this.fetchJson('/data/seed.json');
      return this.normalize(U.deepClone(seed));
    },

    scheduleSave() {
      if (SKW.History && SKW.History.tick) SKW.History.tick();
      if (this._timer) clearTimeout(this._timer);
      this._timer = setTimeout(() => { this._timer = null; this.saveNow(); }, 280);
    },

    async saveNow() {
      const state = this.state;
      if (!state) return;
      if (this._conflict) return; // another tab owns the file now; never clobber it
      // 同一页面可能同时触发多次保存（persist + 直接 saveNow）；重叠的 POST 会拿到旧 _rev
      // 而被服务端 409 拒绝（误判成"另一标签页"）。这里串行化：一次只发一个请求，期间的改动合并到下一轮。
      if (this._saving) { this._again = true; return; }
      this._saving = true;
      let serverOk = false;
      try {
        if (SKW.Workspaces && SKW.Workspaces.beforeSave) SKW.Workspaces.beforeSave();
        try { localStorage.setItem(this.KEY, JSON.stringify(state)); } catch (e) { /* quota */ }
        try {
          const r = await fetch('/api/state', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(state)
          });
          if (r.status === 409) {
            this._conflict = true;
            if (this.onStatus) this.onStatus('conflict');
            return;
          }
          if (r.ok) {
            const j = await r.json().catch(() => null);
            if (j && typeof j.rev === 'number') state._rev = j.rev;
            serverOk = true;
          }
        } catch (e) { serverOk = false; }
        if (this.onStatus) this.onStatus(serverOk ? 'saved' : 'local');
      } finally {
        this._saving = false;
        if (this._again) { this._again = false; this.saveNow(); }
      }
    },

    resolveSrc(src) {
      const s = String(src || '');
      if (this.state && this.state.assets && this.state.assets[s]) return this.state.assets[s];
      return s;
    },

    collectMediaSrcs(state) {
      const srcs = new Set();
      const spaces = state.workspaces || [{ nodes: state.nodes || [] }];
      spaces.forEach(ws => (ws.nodes || []).forEach(n => (n.doc_blocks || []).forEach(b => {
        if (b.type === 'media' && b.src) srcs.add(b.src);
        if (b.type === 'compare') {
          if (b.left && b.left.src) srcs.add(b.left.src);
          if (b.right && b.right.src) srcs.add(b.right.src);
        }
      })));
      return Array.from(srcs);
    },

    async buildExportPackage() {
      const state = U.deepClone(this.state);
      state.assets = Object.assign({}, state.assets || {});
      const srcs = this.collectMediaSrcs(state);
      for (const s of srcs) {
        if (!s || /^data:|^https?:|^blob:/.test(s) || state.assets[s]) continue;
        try {
          const r = await fetch('/api/asset?path=' + encodeURIComponent(s));
          if (r.ok) {
            const j = await r.json();
            if (j.dataUrl) state.assets[s] = j.dataUrl;
          }
        } catch (e) { /* skip asset */ }
      }
      return { format: 'skw-workbench-package', version: 1, exportedAt: new Date().toISOString(), state };
    },

    async importPackage(pkg) {
      if (!pkg || typeof pkg !== 'object') throw new Error('不是有效的工作台包');
      const state = pkg.format === 'skw-workbench-package' ? pkg.state : pkg;
      if (!state || (!Array.isArray(state.nodes) && !Array.isArray(state.workspaces))) throw new Error('工作台包缺少 nodes/workspaces 数据');
      this.state = this.normalize(state);
      await this.saveNow();
      return this.state;
    }
  };
})();
