// Obsidian-style file tree (vault) — folders + Note / Project / Flow items.
// Binds to Store.state.vault; two-way synced with canvas nodes & document panel.
(function () {
  const SKW = window.SKW;
  const U = SKW.U;
  const Store = SKW.Store;

  const ICON = {
    folder: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M1.8 4.3c0-.6.5-1.1 1.1-1.1h2.9l1.4 1.5h5.9c.6 0 1.1.5 1.1 1.1v6c0 .6-.5 1.1-1.1 1.1H2.9c-.6 0-1.1-.5-1.1-1.1z"/></svg>',
    note: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M3.2 2.2h6l3.6 3.6v8H3.2z"/><path d="M9.2 2.2v3.6h3.6M5.4 8.4h5.2M5.4 10.8h5.2"/></svg>',
    project: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2" y="2.6" width="12" height="10.8" rx="1.4"/><path d="M2 5.6h12M6 5.6v7.8M10.2 5.6v7.8"/></svg>',
    flow: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="3.4" cy="4" r="1.7"/><circle cx="12.6" cy="12" r="1.7"/><path d="M5.1 4h4.3a2 2 0 0 1 2 2v2.2M10.9 12H6.6a2 2 0 0 1-2-2V7.8"/><path d="M9.6 6.6l1.8 1.8 1.8-1.8M6.4 9.4L4.6 7.6 2.8 9.4"/></svg>'
  };
  const KIND_LABEL = { folder: '文件夹', note: '文件', project: '文件', flow: '流程' };
  const ORDER = { folder: 0, note: 1, project: 2, flow: 3 };

  SKW.Tree = {
    els: {},
    _dragId: null,
    _renamingId: null,
    menuParentId: null,
    lastFolderId: null,

    init() {
      this.els.panel = document.getElementById('file-tree');
      this.els.list = document.getElementById('tree-list');
      this.els.count = document.getElementById('tree-count');
      if (this.els.count) {
        const titleEl = document.querySelector('#tree-head .tree-title');
        if (titleEl) {
          titleEl.addEventListener('mouseenter', () => this.els.count.classList.add('show'));
          titleEl.addEventListener('mouseleave', () => this.els.count.classList.remove('show'));
        }
      }
      this.els.rootDrop = document.getElementById('tree-root-drop');
      this.els.menu = document.getElementById('tree-menu');
      this.els.toggle = document.getElementById('btn-tree-toggle');
      this._applyWidth(this._loadWidth());
      this._bindResizer();
      const closeBtn = document.getElementById('tree-close');
      if (closeBtn) closeBtn.addEventListener('click', () => this.togglePanel(false));

      document.getElementById('tree-new').addEventListener('click', e => {
        e.stopPropagation();
        // top-level "+" always files by kind (Note → Notes, Project → Projects, Flow → Flows);
        // only a folder's own "+" button creates inside that folder
        this.openMenu(e.currentTarget, null);
      });
      document.getElementById('tree-collapse').addEventListener('click', () => this.collapseAll());
      this.els.toggle.addEventListener('click', () => this.togglePanel());

      try {
        if (localStorage.getItem('skw_tree_hidden') === '1') this.togglePanel(false);
      } catch (e) { /* ignore */ }

      const rd = this.els.rootDrop;
      if (rd) {
        rd.addEventListener('dragover', e => { if (this._dragId) { e.preventDefault(); rd.classList.add('over'); } });
        rd.addEventListener('dragleave', () => rd.classList.remove('over'));
        rd.addEventListener('drop', e => {
          e.preventDefault(); rd.classList.remove('over');
          const id = this._dragId || e.dataTransfer.getData('text/plain');
          this._dragId = null;
          if (id) this.moveItem(id, null);
        });
      }
      // 左下角提示框已移除：拖到文件树空白区同样移回根目录（文件夹行仍由行内 drop 处理并 stopPropagation）
      const rootZone = document.getElementById('tree-scroll');
      if (rootZone) {
        rootZone.addEventListener('dragover', e => { if (this._dragId) e.preventDefault(); });
        rootZone.addEventListener('drop', e => {
          if (!this._dragId) return;
          e.preventDefault();
          const id = this._dragId || e.dataTransfer.getData('text/plain');
          this._dragId = null;
          if (id) this.moveItem(id, null);
        });
      }

      this.els.menu.addEventListener('click', e => {
        const b = e.target.closest('button[data-new]');
        if (!b) return;
        const parent = this.menuParentId;
        this.closeMenu();
        this.createItem(b.dataset.new, parent);
      });
      document.addEventListener('pointerdown', e => {
        if (!this.els.menu || this.els.menu.hidden) return;
        if (e.target.closest('#tree-menu') || e.target.closest('#tree-new')) return;
        this.closeMenu();
      });
      window.addEventListener('resize', () => this.closeMenu());
    },

    _treeMaxWidth() {
      return Math.max(220, Math.min(640, Math.round(window.innerWidth * 0.5)));
    },
    _loadWidth() {
      try {
        const w = Number(localStorage.getItem('skw_tree_width'));
        if (w >= 180) return w;
      } catch (e) { /* ignore */ }
      return 256;
    },
    _applyWidth(w) {
      const v = Math.round(U.clamp(Number(w) || 256, 180, this._treeMaxWidth()));
      const p = this.els.panel;
      if (p && p.style) { p.style.flexBasis = v + 'px'; p.style.width = v + 'px'; }
      this._treeW = v;
      return v;
    },
    _bindResizer() {
      const resizer = document.getElementById('tree-resizer');
      this.els.resizer = resizer;
      if (!resizer) return;
      resizer.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault();
        const panel = this.els.panel;
        const startX = e.clientX;
        const startW = panel.getBoundingClientRect().width || this._treeW || 256;
        resizer.classList.add('dragging');
        document.body.classList.add('tree-resizing');
        const onMove = ev => {
          this._applyWidth(startW + (ev.clientX - startX));
          if (SKW.Canvas && SKW.Canvas.renderLinks) SKW.Canvas.renderLinks();
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          resizer.classList.remove('dragging');
          document.body.classList.remove('tree-resizing');
          try { localStorage.setItem('skw_tree_width', String(this._treeW)); } catch (err) { /* ignore */ }
          if (SKW.Canvas && SKW.Canvas.renderLinks) SKW.Canvas.renderLinks();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
      window.addEventListener('resize', () => {
        if (!this._treeW) return;
        const max = this._treeMaxWidth();
        if (this._treeW > max) this._applyWidth(max);
      });
    },

    togglePanel(force) {
      const hidden = force === undefined ? !this.els.panel.classList.contains('collapsed') : !force;
      // 左侧互斥：要显示知识库时，先关闭方块样式抽屉
      if (!hidden && SKW.NodeStyle && SKW.NodeStyle.isOpen && SKW.NodeStyle.isOpen()) {
        SKW.NodeStyle.close(true);
      }
      this.els.panel.classList.toggle('collapsed', hidden);
      this.els.toggle.classList.toggle('active', !hidden);
      try { localStorage.setItem('skw_tree_hidden', hidden ? '1' : '0'); } catch (e) { /* ignore */ }
      if (SKW.Canvas) SKW.Canvas.renderLinks();
      // 宽度过渡结束后再刷一次连线层，保证动画落位对齐
      setTimeout(() => { if (SKW.Canvas && SKW.Canvas.renderLinks) SKW.Canvas.renderLinks(); }, 240);
    },

    // 方块样式抽屉打开时临时收起知识库（不写入用户偏好），关闭时按原状态恢复
    suspendForStyle() {
      if (!this.els.panel) return;
      if (this._nsSuspend) return;
      this._nsSuspend = this.els.panel.classList.contains('collapsed') ? 'was-hidden' : 'was-visible';
      this.els.panel.classList.add('collapsed');
      this.els.toggle.classList.remove('active');
      if (SKW.Canvas && SKW.Canvas.renderLinks) SKW.Canvas.renderLinks();
    },
    resumeFromStyle() {
      if (!this.els.panel || !this._nsSuspend) return;
      const wasHidden = this._nsSuspend === 'was-hidden';
      this._nsSuspend = null;
      if (wasHidden) return;
      this.els.panel.classList.remove('collapsed');
      this.els.toggle.classList.add('active');
      if (SKW.Canvas && SKW.Canvas.renderLinks) SKW.Canvas.renderLinks();
    },

    // ---------- data helpers ----------
    vault() { return Store.state.vault; },
    items() { return this.vault().items; },
    byId(id) { return this.items().find(i => i.id === id) || null; },
    findItemByNode(nodeId) { return this.items().find(i => i.nodeId === nodeId && (i.kind === 'note' || i.kind === 'project')) || null; },
    folderByName(name) {
      // 只找已存在的文件夹，绝不自动新建默认顶层文件夹（旧的 Files / Notes 误建源头）
      return this.items().find(i => i.kind === 'folder' && i.name === name && i.id !== 'fld_flows') || null;
    },
    defaultParentName(kind) {
      if (kind === 'project') return 'Projects';
      if (kind === 'flow') return 'Flows';
      return 'Files';
    },
    decideParent() { return null; },
    parentForKind(kind) {
      const f = this.folderByName(this.defaultParentName(kind));
      return f ? f.id : null;
    },
    childrenOf(pid) {
      // 左树只显示文件（Notes）；Flow 只在画布顶部标签页里切换，不在左侧列出
      const all = this.items();
      const kids = all.filter(i => (i.parentId || null) === (pid || null) && i.kind !== 'flow' && i.id !== 'fld_flows');
      const hasChild = id => all.some(k => (k.parentId || null) === id && k.kind !== 'flow');
      // 空文件夹也显示：用户新建文件夹后要看得见它才能往里拖文件（只隐藏 Flow 的容器 fld_flows）
      void hasChild;
      return kids.sort((a, b) => (ORDER[a.kind] - ORDER[b.kind]) || String(a.name).localeCompare(String(b.name), 'zh'));
    },
    isExpanded(id) { return !!this.vault().expanded[id]; },
    setExpanded(id, on) { this.vault().expanded[id] = !!on; SKW.app.persist(); },
    toggle(id) {
      const open = !this.isExpanded(id);
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const sel = 'li[data-id="' + String(id).replace(/"/g, '\\"') + '"]';
      const findUl = () => {
        const li = this.els.list && this.els.list.querySelector(sel);
        return li ? li.querySelector(':scope > ul.tree-children') : null;
      };
      const oldUl = findUl();
      if (!open && oldUl && !reduce) {
        // 收起：先把子项高度收到 0，再重绘（避免瞬间消失）
        const h = oldUl.getBoundingClientRect().height;
        oldUl.style.overflow = 'hidden';
        oldUl.style.height = h + 'px';
        oldUl.style.transition = 'height 200ms cubic-bezier(.22,.61,.36,1), opacity 180ms ease';
        void oldUl.offsetHeight;
        oldUl.style.height = '0px';
        oldUl.style.opacity = '0';
        this.vault().expanded[id] = false;
        SKW.app.persist();
        setTimeout(() => this.render(), 205);
        return;
      }
      this.setExpanded(id, open);
      this.render();
      if (open && !reduce) {
        const ul = findUl();
        if (ul) {
          // 展开：从 0 高度平滑撑开
          const h = ul.getBoundingClientRect().height;
          ul.style.overflow = 'hidden';
          ul.style.height = '0px';
          ul.style.opacity = '0';
          void ul.offsetHeight;
          ul.style.transition = 'height 200ms cubic-bezier(.22,.61,.36,1), opacity 185ms ease';
          ul.style.height = h + 'px';
          ul.style.opacity = '1';
          setTimeout(() => {
            ul.style.height = ''; ul.style.overflow = ''; ul.style.opacity = ''; ul.style.transition = '';
          }, 225);
        }
      }
    },
    collapseAll() {
      const v = this.vault();
      Object.keys(v.expanded).forEach(k => { v.expanded[k] = false; });
      SKW.app.persist();
      this.render();
    },
    expandAncestors(parentId) {
      let p = parentId, guard = 0;
      const v = this.vault();
      while (p && guard++ < 60) {
        v.expanded[p] = true;
        const it = this.byId(p);
        p = it ? it.parentId : null;
      }
    },
    countInputs() {
      const c = { note: 0, project: 0, flow: 0 };
      this.items().forEach(i => { if (c[i.kind] !== undefined) c[i.kind] += 1; });
      return c;
    },

    // ---------- render ----------
    render() {
      if (!this.els.list) return;
      if (this._renamingId) {
        // keep the inline rename input alive until it commits / cancels
        if (this.els.list.querySelector('.tree-rename')) return;
        this._renamingId = null;
      }
      this.els.list.innerHTML = '';
      const roots = this.childrenOf(null);
      if (!roots.length) {
        const empty = document.createElement('li');
        empty.className = 'tree-empty';
        empty.textContent = '空知识库 — 点 ＋ 新建文件 / Flow 画布 / 文件夹';
        this.els.list.appendChild(empty);
      }
      roots.forEach(it => { const li = this.buildNode(it, 0, new Set()); if (li) this.els.list.appendChild(li); });
      const c = this.countInputs();
      if (this.els.count) this.els.count.textContent = c.note + ' 文件 · ' + c.flow + ' Flow';
      if (SKW.Pockets && SKW.Pockets.onTreeChange) { try { SKW.Pockets.onTreeChange(); } catch (e) { /* ignore */ } }
    },

    buildNode(item, depth, seen) {
      if (!item || (seen && seen.has(item.id))) return null; // 同一 id 只渲染一次，防重复/环路
      if (seen) seen.add(item.id);
      const li = document.createElement('li');
      li.className = 'tree-li';
      li.dataset.id = item.id;
      const row = this.buildRow(item, depth);
      li.appendChild(row);
      if (item.kind === 'folder' && this.isExpanded(item.id)) {
        const kids = this.childrenOf(item.id).filter(k => !(seen && seen.has(k.id)));
        if (kids.length) {
          const ul = document.createElement('ul');
          ul.className = 'tree-children';
          kids.forEach(k => { const kl = this.buildNode(k, depth + 1, seen); if (kl) ul.appendChild(kl); });
          li.appendChild(ul);
        } else {
          const hint = document.createElement('ul');
          hint.className = 'tree-children';
          const h = document.createElement('li');
          h.className = 'tree-empty-sub';
          h.style.paddingLeft = (20 + (depth + 1) * 14) + 'px';
          h.textContent = '（空）';
          hint.appendChild(h);
          li.appendChild(hint);
        }
      }
      return li;
    },

    buildRow(item, depth) {
      const row = document.createElement('div');
      row.className = 'tree-row kind-' + item.kind;
      row.dataset.id = item.id;
      row.dataset.kind = item.kind;
      row.style.paddingLeft = (8 + depth * 14) + 'px';
      row.draggable = true;
      row.title = KIND_LABEL[item.kind] + ' · 拖到文件夹可归类';

      const selected = (item.kind === 'flow' && Store.state.activeWorkspaceId === item.id) ||
        ((item.kind === 'note' || item.kind === 'project') && item.nodeId && SKW.app.selectedNodeId === item.nodeId);
      if (selected) row.classList.add('selected');

      const caret = document.createElement('button');
      caret.className = 'tree-caret' + (item.kind === 'folder' ? '' : ' leaf');
      caret.type = 'button';
      caret.tabIndex = -1;
      if (item.kind === 'folder') caret.textContent = this.isExpanded(item.id) ? '▾' : '▸';
      row.appendChild(caret);

      const ico = document.createElement('span');
      ico.className = 'tree-ico';
      ico.innerHTML = ICON[item.kind] || ICON.note;
      row.appendChild(ico);

      const name = document.createElement('span');
      name.className = 'tree-name';
      name.textContent = item.name;
      row.appendChild(name);

      const meta = document.createElement('span');
      meta.className = 'tree-meta';
      if (item.kind === 'flow') { const ws = SKW.Workspaces && SKW.Workspaces.byId(item.id); meta.textContent = (ws ? ws.nodes.length : (item.nodeIds || []).length) + ' 节点'; }
      else if (item.kind === 'note' || item.kind === 'project') {
        const ws = SKW.Workspaces && SKW.Workspaces.workspaceOfNode(item.nodeId);
        const n = ws ? ws.nodes.find(x => x.id === item.nodeId) : null;
        meta.textContent = n ? (n.doc_blocks || []).length + ' 块' : '已失效';
      }
      row.appendChild(meta);

      const acts = document.createElement('span');
      acts.className = 'tree-acts';
      if (item.kind === 'folder') acts.innerHTML += '<button type="button" data-act="add" title="在此新建">＋</button>';
      acts.innerHTML += '<button type="button" data-act="rename" title="重命名（或双击）">✎</button><button type="button" data-act="del" title="删除" class="danger">×</button>';
      row.appendChild(acts);

      row.addEventListener('click', e => {
        const b = e.target.closest('button[data-act]');
        if (b) {
          e.stopPropagation();
          const act = b.dataset.act;
          if (act === 'add') this.openMenu(b, item.id);
          else if (act === 'rename') this.startRename(item.id);
          else if (act === 'del') this.deleteItem(item.id);
          return;
        }
        this.openItem(item);
      });
      row.addEventListener('dblclick', e => {
        if (e.target.closest('button')) return;
        e.preventDefault();
        this.startRename(item.id);
      });
      row.addEventListener('dragstart', e => {
        this._dragId = item.id;
        try {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', item.id);
        } catch (err) { /* ignore */ }
        row.classList.add('dragging');
      });
      row.addEventListener('dragend', () => {
        this._dragId = null;
        row.classList.remove('dragging');
        document.querySelectorAll('.tree-row.drop-into').forEach(r => r.classList.remove('drop-into'));
      });
      if (item.kind === 'folder') {
        row.addEventListener('dragover', e => {
          if (!this._dragId || this._dragId === item.id) return;
          e.preventDefault();
          row.classList.add('drop-into');
        });
        row.addEventListener('dragleave', () => row.classList.remove('drop-into'));
        row.addEventListener('drop', e => {
          e.preventDefault();
          e.stopPropagation();
          row.classList.remove('drop-into');
          const dragId = this._dragId || e.dataTransfer.getData('text/plain');
          this._dragId = null;
          if (dragId && dragId !== item.id) this.moveItem(dragId, item.id);
        });
      }
      // 右键行 = 在该位置新建：文件夹=它自己；文件/笔记=它的父文件夹（不会冒出顶层 Files）
      row.addEventListener('contextmenu', e => {
        e.preventDefault();
        let pid = null;
        if (item.kind === 'folder' && item.id !== 'fld_flows') pid = item.id;
        else if (item.parentId) {
          const pf = this.byId(item.parentId);
          if (pf && pf.kind === 'folder' && pf.id !== 'fld_flows') pid = pf.id;
        }
        this.openMenu(row, pid);
      });
      return row;
    },

    openItem(item) {
      if (item.kind === 'folder') {
        this.lastFolderId = item.id;
        this.toggle(item.id);
        return;
      }
      if (item.kind === 'flow') { SKW.Workspaces.openTab(item.id); return; }
      SKW.app.openVaultNode(item);
    },

    // ---------- menu ----------
    openMenu(anchor, parentId) {
      this.menuParentId = parentId;
      if (parentId) this.lastFolderId = parentId;
      const m = this.els.menu;
      m.hidden = false;
      const r = anchor.getBoundingClientRect();
      const mw = m.offsetWidth || 170;
      const left = Math.min(window.innerWidth - mw - 8, Math.max(8, r.left));
      const top = Math.min(window.innerHeight - 200, r.bottom + 6);
      m.style.left = left + 'px';
      m.style.top = top + 'px';
    },
    closeMenu() { if (this.els.menu) this.els.menu.hidden = true; },

    // ---------- create / rename / delete / move ----------
    createItem(kind, parentId) {
      const pItem = parentId ? this.byId(parentId) : null;
      // 在当前条目上新建：文件夹=它自己；文件/笔记=它的父文件夹（父级无效时回退 null，由创建逻辑按当前 Flow 决定）
      let explicitFolder = null;
      if (pItem) {
        if (pItem.kind === 'folder' && pItem.id !== 'fld_flows') explicitFolder = pItem.id;
        else if (pItem.kind !== 'flow' && pItem.parentId) {
          const pf = this.byId(pItem.parentId);
          if (pf && pf.kind === 'folder' && pf.id !== 'fld_flows') explicitFolder = pf.id;
        }
      }
      if (explicitFolder) this.lastFolderId = explicitFolder;
      if (kind === 'folder') {
        // 在某个文件夹里新建 = 它的子文件夹（分支，带自己的 Flow）；文件夹默认名「新建文件夹」，不叫「新建文件」
        const it = SKW.Workspaces.newFileFlow('新建文件夹', explicitFolder);
        if (explicitFolder) { const pf = this.byId(explicitFolder); if (pf) SKW.app.toast('已在「' + pf.name + '」下新建文件夹「' + it.name + '」'); }
        else SKW.app.toast('已新建文件夹「' + it.name + '」');
        this.render();
        this.startRename(it.id, it.name);
        return it;
      }
      // explicit folder "+" keeps that folder; top-level "+" files by kind (note → Notes, project → Projects)
      const explicit = explicitFolder;
      if (kind === 'flow') {
        const ws = SKW.Workspaces.newFlow();
        const item = this.byId(ws.id);
        if (item) this.startRename(item.id, item.name);
        return item;
      }
      if (kind === 'note' || kind === 'project') {
        // 笔记加到当前 Flow 里（一个 Flow 可以有很多 note），不新开 Flow
        const item = SKW.Workspaces.newFile('未命名文件', 'note', explicit);
        if (item) { this.render(); this.startRename(item.id, item.name); }
        return item;
      }
      return null;
    },

    startRename(id, initial) {
      const item = this.byId(id);
      if (!item) return;
      const row = this.els.list.querySelector('.tree-row[data-id="' + id + '"]');
      if (!row) return;
      const nameEl = row.querySelector('.tree-name');
      if (!nameEl) return;
      const input = document.createElement('input');
      input.className = 'tree-rename';
      input.type = 'text';
      input.value = initial !== undefined ? initial : item.name;
      nameEl.replaceWith(input);
      this._renamingId = id;
      try { input.focus(); input.select(); } catch (e) { /* ignore */ }
      let done = false;
      const commit = save => {
        if (done) return;
        done = true;
        this._renamingId = null;
        const v = input.value.trim();
        if (save && v) this.applyRename(item, v);
        this.render();
        SKW.app.persist();
      };
      const cancel = () => {
        if (done) return;
        done = true;
        this._renamingId = null;
        this.render();
      };
      input.addEventListener('click', e => e.stopPropagation());
      input.addEventListener('dblclick', e => e.stopPropagation());
      input.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); commit(true); try { input.blur(); } catch (err) { /* ignore */ } }
        else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
      });
      input.addEventListener('blur', () => commit(true));
    },

    applyRename(item, newName) {
      const prevName = item.name;
      item.name = newName;
      if (item.kind === 'note' || item.kind === 'project') {
        const node = Store.state.nodes.find(n => n.id === item.nodeId);
        if (node) {
          node.title = newName;
          const titleInput = document.getElementById('doc-title');
          if (SKW.app.selectedNodeId === node.id && titleInput) titleInput.value = newName;
          const cardTitle = document.querySelector('.node-card[data-node-id="' + node.id + '"] .node-title');
          if (cardTitle) cardTitle.textContent = newName;
        }
      }
      if ((item.kind === 'note' || item.kind === 'project') && SKW.Workspaces) {
        // 笔记改名：更新节点标题即可；只有当这个 Flow 名字本来就跟旧笔记名一样（老数据）时才一起改，
        // 否则一个 Flow 里有多个 note，改名会误改整个 Flow 的名字。
        const oldName = prevName;
        const ws = SKW.Workspaces.list().find(w => w.ownerId === item.id) || SKW.Workspaces.workspaceOfNode(item.nodeId);
        if (ws) {
          if (ws.name === oldName) { ws.name = newName; if (ws.doc) ws.doc.title = newName; }
          SKW.Workspaces.renderTabs();
          if (SKW.Store.state.activeWorkspaceId === ws.id && SKW.Doc) SKW.Doc.render();
        }
      }
      if (item.kind === 'folder' && SKW.Workspaces) {
        // 文件夹 = 文件：改名同步它那张 Flow 的名字/标签
        const ws = SKW.Workspaces.list().find(x => x.fileId === item.id);
        if (ws) {
          ws.name = newName;
          if (ws.doc) ws.doc.title = newName;
          const fi = this.items().find(i => i.kind === 'flow' && i.id === ws.id);
          if (fi) fi.name = newName;
          SKW.Workspaces.renderTabs();
        }
      }
      if (item.kind === 'flow' && SKW.Workspaces) { SKW.Workspaces.renameFlow(item.id, newName); }
    },

    deleteItem(id) {
      const it = this.byId(id);
      if (!it) return;
      if (this._renamingId === id) this._renamingId = null;
      const state = Store.state;
      if (it.kind === 'flow') {
        if (!window.confirm('删除 Flow「' + it.name + '」？该画布内的节点 / 连线 / 文档将一并删除')) return;
        SKW.Workspaces.deleteFlow(id);
        this.render();
        SKW.app.toast('已删除 Flow「' + it.name + '」');
        return;
      }
      const ids = [id];
      if (it.kind === 'folder') {
        const collect = pid => this.items().filter(x => x.parentId === pid).forEach(c => {
          ids.push(c.id);
          if (c.kind === 'folder') collect(c.id);
        });
        collect(id);
      }
      const targets = ids.map(x => this.byId(x)).filter(Boolean);
      const flowTargets = targets.filter(t => t.kind === 'flow');
      const nodeTargets = targets.filter(t => (t.kind === 'note' || t.kind === 'project') && t.nodeId);
      const desc = it.kind === 'folder'
        ? '文件夹「' + it.name + '」' + (targets.length > 1 ? '及其中的 ' + (targets.length - 1) + ' 项' : '')
        : it.name;
      if (!window.confirm('删除' + desc + '？')) return;
      // delete flows inside the folder (their isolated canvases go with them)
      flowTargets.forEach(f => { if (SKW.Workspaces.byId(f.id)) SKW.Workspaces.deleteFlow(f.id); });
      // notes: remove their node from the owning workspace only
      nodeTargets.forEach(t => {
        const ws = SKW.Workspaces.workspaceOfNode(t.nodeId);
        if (!ws) return;
        const i = ws.nodes.findIndex(n => n.id === t.nodeId);
        if (i >= 0) ws.nodes.splice(i, 1);
        for (let k = ws.links.length - 1; k >= 0; k--) {
          if (ws.links[k].from === t.nodeId || ws.links[k].to === t.nodeId) ws.links.splice(k, 1);
        }
        if (SKW.app.selectedNodeId === t.nodeId) { SKW.app.selectedNodeId = null; SKW.app.selectedIds = []; }
      });
      // 清掉其它工作区里指向被删节点的连线（跨 file 连线）
      nodeTargets.forEach(t => {
        (state.workspaces || []).forEach(w => {
          if (!Array.isArray(w.links)) return;
          for (let k = w.links.length - 1; k >= 0; k--) {
            if (w.links[k].from === t.nodeId || w.links[k].to === t.nodeId) w.links.splice(k, 1);
          }
        });
      });
      const drop = new Set(ids);
      state.vault.items = state.vault.items.filter(x => !drop.has(x.id));
      ids.forEach(x => { delete state.vault.expanded[x]; });
      this.render();
      SKW.app.persist();
      if (SKW.GraphView && SKW.GraphView.refresh) SKW.GraphView.refresh();
      SKW.Canvas.renderAll();
      SKW.Doc.render();
      SKW.app.toast('已删除' + desc);
    },

    moveItem(id, newParentId) {
      const it = this.byId(id);
      if (!it) return;
      const target = newParentId || null;
      if ((it.parentId || null) === target) return;
      if (target) {
        const tf = this.byId(target);
        if (!tf || tf.kind !== 'folder') return;
        if (it.kind === 'folder') {
          let p = target, guard = 0;
          while (p && guard++ < 60) {
            if (p === id) { SKW.app.toast('不能把文件夹拖进自己的子目录'); return; }
            const pi = this.byId(p);
            p = pi ? pi.parentId : null;
          }
        }
      }
      it.parentId = target;
      // 笔记拖进别的「文件/分支」→ 节点跟着搬进那个文件夹自己的 Flow（不只是改树上的归属）
      if ((it.kind === 'note' || it.kind === 'project') && it.nodeId && target && SKW.Workspaces) {
        const ws = SKW.Workspaces.adoptNodeIntoFile(it.nodeId, target);
        if (ws) {
          if (SKW.Store.state.activeWorkspaceId !== ws.id) {
            SKW.Workspaces.activate(ws.id, { silent: true });
          }
          if (SKW.app.selectNode) SKW.app.selectNode(it.nodeId);
        }
      }
      if (target) { this.expandAncestors(target); this.lastFolderId = target; }
      this.render();
      SKW.app.persist();
      SKW.app.toast('已把「' + it.name + '」移到 ' + (target ? this.byId(target).name : '根目录'));
    },

    // ---------- two-way sync hooks (called by main.js / document.js) ----------
    // 「＋ 新建节点」= 新建文件/节点：把画布节点同步成左树里的文件条目（不再只散落在画布）
    syncNodeAsFile(node, parentId) {
      if (!node || !node.id) return null;
      const s = Store.state;
      if (!s.vault) s.vault = { version: 1, items: [], expanded: {} };
      if (!s.vault.expanded) s.vault.expanded = {};
      const folders = () => this.items().filter(i => i.kind === 'folder' && i.id !== 'fld_flows');
      let existing = this.items().find(i => (i.kind === 'note' || i.kind === 'project') && i.nodeId === node.id);
      const ws = SKW.Workspaces && (SKW.Workspaces.workspaceOfNode(node.id) || SKW.Workspaces.active());
      // 归属：显式父文件夹 → 节点所在 Flow 的文件夹 → 第一个真实文件夹；都没有就挂根级（绝不自动建顶层 Files）
      let fid = null;
      if (parentId && folders().some(f => f.id === parentId)) fid = parentId;
      else if (ws && ws.fileId && folders().some(f => f.id === ws.fileId)) fid = ws.fileId;
      else { const first = folders()[0]; fid = first ? first.id : null; }
      if (existing) {
        existing.name = node.title;
        existing.parentId = fid;
      } else {
        existing = { id: 'it_' + node.id, kind: 'note', name: node.title || '未命名文件', parentId: fid, nodeId: node.id };
        this.items().push(existing);
      }
      if (fid) { this.expandAncestors(fid); s.vault.expanded[fid] = true; }
      if (SKW.Workspaces && SKW.Workspaces.syncFlowItems) SKW.Workspaces.syncFlowItems();
      this.render();
      this.highlightNode(node.id);
      return existing;
    },

    onNodeCreated(node, opts) {
      // Canvas nodes inside a Flow are NOT notes/files — only the two file workspaces own a note.
      this.render();
      return null;
    },

    onNodeDeleted(nodeId) {
      const v = this.vault();
      v.items.forEach(f => { if (f.kind === 'flow') f.nodeIds = f.nodeIds.filter(id => id !== nodeId); });
      v.items = v.items.filter(i => !((i.kind === 'note' || i.kind === 'project') && i.nodeId === nodeId));
      this.render();
    },

    onNodeRenamed(node) {
      let touched = false;
      this.items().forEach(i => {
        if ((i.kind === 'note' || i.kind === 'project') && i.nodeId === node.id && i.name !== node.title) {
          i.name = node.title;
          touched = true;
        }
      });
      if (touched) this.render();
    },

    highlightNode(nodeId) {
      if (!nodeId) { this.els.list.querySelectorAll('.tree-row.selected').forEach(r => r.classList.remove('selected')); return; }
      const item = this.findItemByNode(nodeId);
      if (!item) return;
      // reveal: expand collapsed ancestors so the active file is visible
      let p = item.parentId, guard = 0, needRender = false;
      while (p && guard++ < 60) {
        if (!this.vault().expanded[p]) { this.vault().expanded[p] = true; needRender = true; }
        const pi = this.byId(p);
        p = pi ? pi.parentId : null;
      }
      if (needRender) this.render();
      this.els.list.querySelectorAll('.tree-row.selected').forEach(r => r.classList.remove('selected'));
      const row = this.els.list.querySelector('.tree-row[data-id="' + item.id + '"]');
      if (row) {
        row.classList.add('selected');
        try { row.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
      }
    },

    highlightFlow(flowId) {
      this.els.list.querySelectorAll('.tree-row.selected').forEach(r => r.classList.remove('selected'));
      if (!flowId) return;
      const row = this.els.list.querySelector('.tree-row[data-id="' + flowId + '"]');
      if (row) row.classList.add('selected');
    }
  };
})();
