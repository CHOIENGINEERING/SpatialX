// SpatialX · P3 — Create 主标签面板 + Pocket（多知识库管理）+ 新建文件/文件夹联动。
// Pocket 模型：Store.state.pockets = [{id, name, path, snap}]；顶层 vault/workspaces/activeWorkspaceId/openedTabs
// 永远是「当前 Pocket」的活数据，其它 Pocket 把快照存在自己的 snap 里（切换时互换）。
(function () {
  const SKW = window.SKW = window.SKW || {};
  const U = SKW.U;
  const LS_VIEW = 'skw_main_view';
  const LS_NEW_COLLAPSED = 'skw_create_new_collapsed';

  const Pockets = {
    els: {},
    _menuPocketId: null,
    _editing: null,        // {id, field:'name'|'path'}
    _editDone: false,
    _targetId: undefined,  // undefined = 跟随左侧文件树选中的文件夹/文件
    _lastSeenFolder: undefined,
    _selItemId: null,      // 左侧文件树当前选中的条目（folder 或 note/project/flow）
    _targetValue: '',      // 上次渲染出的 select 值（''/__root__ 表示未渲染）

    // ---------- init ----------
    init() {
      this.els.view = document.getElementById('create-view');
      if (!this.els.view) return;
      this.els.list = document.getElementById('pocket-list');
      this.els.count = document.getElementById('pocket-count');
      this.els.menu = document.getElementById('pocket-menu');
      this.els.pop = document.getElementById('pocket-pop');
      this.els.pocketBtn = document.getElementById('pocket-current');
      this.els.groupName = document.getElementById('pocket-group-name');
      this.els.newSec = document.getElementById('create-new-sec');
      this.els.newBody = document.getElementById('create-new-body');
      this.els.newToggle = document.getElementById('create-new-toggle');
      this.els.target = document.getElementById('create-target-folder');

      // 顶栏 Create / Home（捕获阶段接管：Create = 打开 Create 面板，不再触发旧「新建节点」）
      const createTab = document.getElementById('nav-create');
      const homeTab = document.getElementById('nav-home');
      if (createTab) {
        createTab.addEventListener('click', e => {
          e.preventDefault(); e.stopImmediatePropagation();
          // 同一个键点一下打开、再点一下收回（修复 Create 二次点击不关闭）
          if (this.viewMode() === 'create') { this.showHome(); return; }
          this.showCreate();
        }, true);
      }
      if (homeTab) {
        homeTab.addEventListener('click', () => { if (this.viewMode() === 'create') this.showHome(); });
      }

      // Pocket 列表（事件委托）
      this.els.list.addEventListener('click', e => {
        if (this._editing && e.target.closest('.pocket-edit-input')) return;
        const more = e.target.closest('[data-pk-more]');
        if (more) {
          e.stopPropagation();
          const id = more.dataset.pkMore;
          if (this._menuPocketId === id && this.els.menu && !this.els.menu.hidden) this.closeMenu();
          else this.openMenu(id, more);
          return;
        }
        const row = e.target.closest('.pocket-row');
        if (row && !(this._editing && this._editing.id === row.dataset.pkId)) {
          this.activate(row.dataset.pkId);
          this.closePop();
        }
      });

      const newBtn = document.getElementById('pocket-new');
      if (newBtn) newBtn.addEventListener('click', () => this.create());

      // 点 Pocket 按钮展开 / 收起 Pocket 弹出面板
      if (this.els.pocketBtn) {
        this.els.pocketBtn.addEventListener('click', e => {
          e.stopPropagation();
          this.togglePop();
        });
      }

      // new 区开合（右侧小箭头）
      if (this.els.newToggle) {
        this.els.newToggle.addEventListener('click', () => this.toggleNew());
        let collapsed = false;
        try { collapsed = localStorage.getItem(LS_NEW_COLLAPSED) === '1'; } catch (e) { /* ignore */ }
        this.toggleNew(collapsed);
      }

      // 目标文件夹
      if (this.els.target) {
        this.els.target.addEventListener('change', () => {
          const v = this.els.target.value;
          this._targetId = (v === '__root__' || !v) ? null : v;
          this.renderTarget();
        });
      }

      // 左侧文件树选中项 → 「新建位置」严格跟随：选中文件夹=它本身，选中文件=它的父级目录
      const treeList = document.getElementById('tree-list');
      if (treeList) {
        treeList.addEventListener('click', e => {
          const row = e.target.closest ? e.target.closest('.tree-row') : null;
          if (!row || !row.dataset.id) return;
          if (e.target.closest && e.target.closest('button[data-act]')) return;
          const prev = this._selItemId;
          this._selItemId = row.dataset.id;
          if (prev !== this._selItemId) this._targetId = undefined;
          this.renderTarget();
        }, true);
      }

      // 新建按钮
      const nf = document.getElementById('create-new-file');
      if (nf) nf.addEventListener('click', () => this.newFile());
      const nd = document.getElementById('create-new-folder');
      if (nd) nd.addEventListener('click', () => this.newFolder());
      const nn = document.getElementById('create-new-node');
      if (nn) nn.addEventListener('click', () => this.newText());

      // ⋯ 菜单
      if (this.els.menu) {
        this.els.menu.addEventListener('click', e => {
          const b = e.target.closest('button[data-pk-act]');
          if (!b) return;
          const id = this._menuPocketId;
          this.closeMenu();
          this.onMenuAction(b.dataset.pkAct, id);
        });
      }
      document.addEventListener('pointerdown', e => {
        const t = e.target;
        if (this.els.menu && !this.els.menu.hidden) {
          if (!(t.closest && (t.closest('#pocket-menu') || t.closest('[data-pk-more]')))) this.closeMenu();
        }
        if (this.els.pop && !this.els.pop.hidden) {
          if (!(t.closest && (t.closest('#pocket-pop') || t.closest('#pocket-current') || t.closest('#pocket-menu')))) this.closePop();
        }
      }, true);
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
          if (this.els.menu && !this.els.menu.hidden) { this.closeMenu(); e.stopPropagation(); return; }
          if (this.els.pop && !this.els.pop.hidden) { this.closePop(); e.stopPropagation(); return; }
          if (this._editing) { this.commitEdit(false); e.stopPropagation(); }
        }
      }, true);

      // 恢复上次主视图（默认 Home）
      let view = 'home';
      try { view = localStorage.getItem(LS_VIEW) || 'home'; } catch (e) { /* ignore */ }
      if (view === 'create') this.showCreate(true); else this.showHome(true);
      this.render();
    },

    // ---------- Home / Create 视图 ----------
    viewMode() {
      return (document.body.classList.contains('create-mode') && !document.body.classList.contains('create-closing')) ? 'create' : 'home';
    },

    showCreate(silent) {
      if (this._homeTimer) { clearTimeout(this._homeTimer); this._homeTimer = null; }
      document.body.classList.remove('create-closing');
      document.body.classList.add('create-mode');
      // 进 Create 时收起 Tool 条带，避免两条 ribbon 叠加（平滑收回）
      const tm = document.getElementById('tool-menu');
      const nt = document.getElementById('nav-tool');
      if (nt) { nt.setAttribute('aria-expanded', 'false'); nt.classList.remove('expanded'); }
      if (tm && !tm.hidden) {
        tm.hidden = true;
        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduce) {
          document.body.classList.remove('tool-mode', 'tool-closing');
        } else {
          document.body.classList.add('tool-closing');
          setTimeout(() => { if (tm.hidden) document.body.classList.remove('tool-mode', 'tool-closing'); }, 230);
        }
      } else if (tm) {
        document.body.classList.remove('tool-mode', 'tool-closing');
      }
      const ct = document.getElementById('nav-create');
      const ht = document.getElementById('nav-home');
      if (ct) ct.classList.add('active');
      if (ht) ht.classList.remove('active');
      const hm = document.getElementById('home-menu');
      if (hm) hm.hidden = true;
      if (ht) { ht.setAttribute('aria-expanded', 'false'); ht.classList.remove('expanded'); }
      try { localStorage.setItem(LS_VIEW, 'create'); } catch (e) { /* ignore */ }
      this.render();
      if (!silent && SKW.app && SKW.app.toast) { /* no toast noise */ }
    },

    showHome(silent) {
      const wasCreate = document.body.classList.contains('create-mode');
      const ct = document.getElementById('nav-create');
      const ht = document.getElementById('nav-home');
      if (ct) ct.classList.remove('active');
      if (ht) ht.classList.add('active');
      try { localStorage.setItem(LS_VIEW, 'home'); } catch (e) { /* ignore */ }
      const finish = () => document.body.classList.remove('create-mode', 'create-closing');
      if (wasCreate && !document.body.classList.contains('create-closing')) {
        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const cv = document.getElementById('create-view');
        if (!reduce && cv) {
          // 先播放 Create 条带收回过渡，再退出 create-mode（避免高度/画布瞬间跳变）
          document.body.classList.add('create-closing');
          this._homeTimer = setTimeout(() => {
            this._homeTimer = null;
            if (document.body.classList.contains('create-closing')) finish();
          }, 230);
        } else finish();
      } else if (!wasCreate) finish();
      if (SKW.Canvas) {
        try { SKW.Canvas.applyView && SKW.Canvas.applyView(); } catch (e) { /* ignore */ }
        try { SKW.Canvas.renderLinks && SKW.Canvas.renderLinks(); } catch (e) { /* ignore */ }
      }
      void silent;
    },

    // ---------- Pocket 数据 ----------
    state() { return SKW.Store.state || {}; },
    list() { return Array.isArray(this.state().pockets) ? this.state().pockets : []; },
    activeId() { return this.state().activePocketId; },
    active() { return this.list().find(p => p.id === this.activeId()) || this.list()[0] || null; },
    byId(id) { return this.list().find(p => p.id === id) || null; },

    _snapshotActive() {
      const s = this.state();
      const cur = this.list().find(p => p.id === s.activePocketId);
      if (!cur) return;
      if (SKW.Workspaces && SKW.Workspaces.beforeSave) SKW.Workspaces.beforeSave();
      cur.snap = U.deepClone({
        vault: s.vault || null,
        workspaces: s.workspaces || [],
        activeWorkspaceId: s.activeWorkspaceId || null,
        openedTabs: s.openedTabs || []
      });
    },

    _applyData(p) {
      const s = this.state();
      const d = p.snap || null;
      s.vault = d && d.vault ? d.vault : { version: 1, items: [], expanded: {} };
      s.workspaces = d && Array.isArray(d.workspaces) ? d.workspaces : [];
      s.nodes = []; s.links = []; s.groups = [];
      s.activeWorkspaceId = d ? d.activeWorkspaceId : null;
      s.openedTabs = d && Array.isArray(d.openedTabs) ? d.openedTabs.slice() : [];
      p.snap = null;
    },

    _refreshAll() {
      const s = this.state();
      const app = SKW.app;
      if (app) {
        app.selectedNodeId = null; app.selectedIds = []; app.selectedLinkId = null;
        app.selectedFlowId = s.activeWorkspaceId || null;
      }
      if (SKW.Doc) SKW.Doc.selectedBlockId = null;
      if (SKW.NodeStyle && SKW.NodeStyle.isOpen && SKW.NodeStyle.isOpen()) { try { SKW.NodeStyle.close(true); } catch (e) { /* ignore */ } }
      if (SKW.Tree) { SKW.Tree._renamingId = null; SKW.Tree.lastFolderId = null; }
      this._targetId = undefined; this._lastSeenFolder = undefined; this._selItemId = null;
      try { SKW.Workspaces.ensureInitial(); } catch (e) { /* ignore */ }
      try { SKW.Doc.render(); } catch (e) { /* ignore */ }
      try { SKW.Canvas.renderAll(); } catch (e) { /* ignore */ }
      try { SKW.Tree.render(); } catch (e) { /* ignore */ }
      if (SKW.FlowMap) { try { SKW.FlowMap.renderDock(); SKW.FlowMap.syncModeButtons(); } catch (e) { /* ignore */ } }
      // 切 Pocket 后图谱必须按新知识库的 nodes/links 重建，不能沿用旧 Pocket 的节点/聚类
      if (SKW.GraphView && SKW.GraphView.refresh) { try { SKW.GraphView.refresh(true); } catch (e) { /* ignore */ } }
    },

    activate(id) {
      const s = this.state();
      if (!id || id === s.activePocketId) return;
      const target = this.byId(id);
      if (!target) return;
      if (this._editing) { this._editing = null; }
      this._snapshotActive();
      s.activePocketId = id;
      this._applyData(target);
      SKW.Store.normalize(s);
      this._refreshAll();
      SKW.app.persist();
      this.render();
      SKW.app.toast('已切换到 Pocket「' + target.name + '」· 文件树 / 画布已同步');
    },

    create(name) {
      const s = this.state();
      const list = this.list();
      let nm = (name && String(name).trim()) || '';
      if (!nm) { let n = list.length + 1; do { nm = '知识库 ' + n++; } while (list.some(p => p.name === nm)); }
      const id = U.uid('pk');
      const p = { id, name: nm, path: 'data/pockets/' + id, snap: { vault: null, workspaces: [], activeWorkspaceId: null, openedTabs: [] } };
      if (!Array.isArray(s.pockets)) s.pockets = list;
      s.pockets.push(p);
      this.activate(id);
      this.closePop();
      SKW.app.toast('已新建 Pocket「' + nm + '」并切换到它');
      return p;
    },

    rename(id, name) {
      const p = this.byId(id);
      if (!p) return;
      const nm = String(name || '').trim();
      if (!nm || nm === p.name) return;
      p.name = nm;
      SKW.app.persist();
      this.render();
      SKW.app.toast('Pocket 已重命名为「' + nm + '」');
    },

    setPath(id, path) {
      const p = this.byId(id);
      if (!p) return;
      const v = String(path || '').trim();
      if (!v) return;
      p.path = v;
      SKW.app.persist();
      this.render();
      SKW.app.toast('Pocket 路径已更新为 ' + v);
    },

    remove(id) {
      const s = this.state();
      const list = this.list();
      const p = this.byId(id);
      if (!p) return;
      if (list.length <= 1) { SKW.app.toast('至少保留一个 Pocket，不能移除最后一个'); return; }
      if (!window.confirm('从列表移除 Pocket「' + p.name + '」？\n（只从 Pocket 列表移除，不会删除本地文件）')) return;
      if (s.activePocketId === id) {
        const next = list.find(x => x.id !== id);
        if (next) this.activate(next.id);
      }
      const s2 = this.state();
      s2.pockets = (s2.pockets || []).filter(x => x.id !== id);
      SKW.app.persist();
      this.render();
      SKW.app.toast('已从列表移除 Pocket「' + p.name + '」');
    },

    async reveal(id) {
      const p = this.byId(id);
      if (!p) return;
      try {
        const r = await fetch('/api/reveal', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: p.path })
        });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j && j.ok) SKW.app.toast('已在资源管理器中显示：' + j.dir);
        else SKW.app.toast('无法在资源管理器中显示：' + ((j && j.error) || ('HTTP ' + r.status)));
      } catch (e) {
        SKW.app.toast('无法在资源管理器中显示：' + e.message);
      }
    },

    onMenuAction(act, id) {
      const p = this.byId(id);
      if (!p) return;
      if (act === 'copyId') {
        const pr = SKW.app.writeClipboard(p.id);
        Promise.resolve(pr).then(ok => SKW.app.toast(ok ? '已复制 Pocket ID：' + p.id : '复制失败：' + p.id));
      } else if (act === 'rename') {
        this.startEdit(id, 'name');
      } else if (act === 'path') {
        this.startEdit(id, 'path');
      } else if (act === 'reveal') {
        this.reveal(id);
      } else if (act === 'remove') {
        this.remove(id);
      }
    },

    // ---------- Pocket 弹出面板（ribbon 里 Pocket 按钮下方） ----------
    togglePop(force) {
      if (!this.els.pop) return;
      const open = force === undefined ? this.els.pop.hidden : !!force;
      this.els.pop.hidden = !open;
      if (this.els.pocketBtn) {
        this.els.pocketBtn.classList.toggle('open', open);
        this.els.pocketBtn.setAttribute('aria-expanded', String(open));
      }
      if (open) this.render();
    },
    closePop() {
      if (!this.els.pop) return;
      this.els.pop.hidden = true;
      if (this.els.pocketBtn) {
        this.els.pocketBtn.classList.remove('open');
        this.els.pocketBtn.setAttribute('aria-expanded', 'false');
      }
      this.closeMenu();
    },

    // ---------- ⋯ 菜单定位 ----------
    openMenu(id, anchor) {
      const m = this.els.menu;
      if (!m) return;
      this._menuPocketId = id;
      m.hidden = false;
      const r = anchor.getBoundingClientRect();
      const w = m.offsetWidth || 190;
      const h = m.offsetHeight || 200;
      let left = Math.min(window.innerWidth - w - 8, Math.max(8, r.right - w));
      let top = r.bottom + 6;
      if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
      m.style.left = left + 'px';
      m.style.top = top + 'px';
    },
    closeMenu() { if (this.els.menu) this.els.menu.hidden = true; this._menuPocketId = null; },

    // ---------- 行内改名 / 改路径 ----------
    startEdit(id, field) {
      this._editing = { id, field };
      this._editDone = false;
      this.render();
      const input = this.els.list.querySelector('.pocket-edit-input');
      if (input) { try { input.focus(); input.select(); } catch (e) { /* ignore */ } }
    },
    commitEdit(save) {
      if (!this._editing || this._editDone) return;
      this._editDone = true;
      const input = this.els.list.querySelector('.pocket-edit-input');
      const val = input ? input.value.trim() : '';
      const ed = this._editing;
      this._editing = null;
      if (save && val) {
        if (ed.field === 'name') this.rename(ed.id, val);
        else this.setPath(ed.id, val);
      } else {
        this.render();
      }
      this._editDone = false;
    },
    _bindEditInputs() {
      const input = this.els.list.querySelector('.pocket-edit-input');
      if (!input) return;
      input.addEventListener('click', e => e.stopPropagation());
      input.addEventListener('dblclick', e => e.stopPropagation());
      input.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); this.commitEdit(true); }
        else if (e.key === 'Escape') { e.preventDefault(); this.commitEdit(false); }
      });
      input.addEventListener('blur', () => { if (!this._editDone) this.commitEdit(true); });
    },

    // ---------- 渲染 ----------
    render() {
      if (!this.els.list) return;
      const active = this.active();
      const list = this.list();
      // 左侧知识库标题跟随当前 Pocket，保证「当前 Pocket 与左侧文件树一致」
      const tt = document.querySelector('#tree-head .tree-title');
      if (tt) tt.textContent = active ? ('知识库 · ' + active.name) : '知识库';
      if (this.els.groupName) this.els.groupName.textContent = active ? ('知识库 · ' + active.name) : '知识库';
      if (this.els.count) {
        this.els.count.textContent = '共 ' + list.length + ' 个 Pocket · 当前：' + (active ? active.name : '—');
      }
      const esc = U.esc;
      this.els.list.innerHTML = list.map(p => {
        const isActive = active && p.id === active.id;
        const ed = this._editing && this._editing.id === p.id ? this._editing.field : null;
        const nameHtml = ed === 'name'
          ? '<input class="pocket-edit-input" type="text" value="' + esc(p.name) + '" placeholder="Pocket 名称" autocomplete="off">'
          : '<span class="pocket-nm">' + esc(p.name) + '</span>' + (isActive ? '<span class="pocket-badge">当前</span>' : '');
        const pathHtml = ed === 'path'
          ? '<input class="pocket-edit-input path" type="text" value="' + esc(p.path || '') + '" placeholder="路径（相对项目根目录或绝对路径）" autocomplete="off">'
          : '<span>路径 <code>' + esc(p.path || '') + '</code></span>';
        return '<div class="pocket-row' + (isActive ? ' active' : '') + '" data-pk-id="' + esc(p.id) + '" title="点击切换到该 Pocket">' +
          '<span class="pocket-ico">◈</span>' +
          '<div class="pocket-main">' +
            '<div class="pocket-name">' + nameHtml + '</div>' +
            '<div class="pocket-sub">' + pathHtml + '<span>ID <code>' + esc(p.id) + '</code></span></div>' +
          '</div>' +
          '<span class="pocket-stat">' + esc(this._statsOf(p)) + '</span>' +
          '<button type="button" class="pocket-more" data-pk-more="' + esc(p.id) + '" title="Pocket 菜单：复制 ID / 重命名 / 移动路径 / 在资源管理器中显示 / 移除" aria-label="Pocket 菜单">⋯</button>' +
        '</div>';
      }).join('') || '<div class="pocket-empty">还没有 Pocket，点右上角「＋ 新建 Pocket」创建。</div>';
      this._bindEditInputs();
      this.renderTarget();
    },

    _statsOf(p) {
      const s = this.state();
      const live = p.id === s.activePocketId;
      const d = live ? s : (p.snap || null);
      if (!d) return '空';
      const items = (d.vault && d.vault.items) || [];
      const files = items.filter(i => i.kind === 'note' || i.kind === 'project').length;
      const folders = items.filter(i => i.kind === 'folder' && i.id !== 'fld_flows' && i.id !== 'fld_notes').length;
      const flows = (d.workspaces || []).length;
      return files + ' 文件 · ' + folders + ' 文件夹 · ' + flows + ' Flow';
    },

    // ---------- 新建区 ----------
    toggleNew(force) {
      if (!this.els.newSec) return;
      const collapsed = force === undefined ? !this.els.newSec.classList.contains('collapsed') : !!force;
      this.els.newSec.classList.toggle('collapsed', collapsed);
      if (this.els.newBody) this.els.newBody.hidden = collapsed;
      if (this.els.newToggle) {
        this.els.newToggle.textContent = collapsed ? '▸' : '▾';
        this.els.newToggle.setAttribute('aria-expanded', String(!collapsed));
        this.els.newToggle.title = collapsed ? '展开新建区' : '收起新建区';
      }
      try { localStorage.setItem(LS_NEW_COLLAPSED, collapsed ? '1' : '0'); } catch (e) { /* ignore */ }
    },

    _folders() {
      const s = this.state();
      const items = (s.vault && s.vault.items) || [];
      return items.filter(i => i.kind === 'folder' && i.id !== 'fld_flows');
    },
    _folderPath(id) {
      const items = (this.state().vault && this.state().vault.items) || [];
      const names = [];
      let cur = items.find(i => i.id === id), guard = 0;
      while (cur && guard++ < 60) {
        names.unshift(cur.name || '未命名');
        cur = cur.parentId ? items.find(i => i.id === cur.parentId) : null;
      }
      return names.join(' / ') || '未命名';
    },

    // 左侧文件树当前选中条目：点过的树行优先，其次画布选中节点对应的文件，最后 Tree.lastFolderId
    _selItem() {
      const items = (this.state().vault && this.state().vault.items) || [];
      if (this._selItemId) {
        const it = items.find(i => i.id === this._selItemId);
        if (it) return it;
        this._selItemId = null;
      }
      const nid = SKW.app && SKW.app.selectedNodeId;
      if (nid) {
        const it = items.find(i => (i.kind === 'note' || i.kind === 'project') && i.nodeId === nid);
        if (it) return it;
      }
      const tf = SKW.Tree && SKW.Tree.lastFolderId;
      if (tf) {
        const it = items.find(i => i.kind === 'folder' && i.id === tf);
        if (it) return it;
      }
      return null;
    },
    // 选中条目 → 目标文件夹：文件夹=它本身；文件/笔记=它的父级目录；Flow=它所属的文件；没有=顶层(null)
    _folderForSel(it) {
      if (!it) return null;
      const items = (this.state().vault && this.state().vault.items) || [];
      if (it.kind === 'folder') return it.id !== 'fld_flows' ? it.id : null;
      if (it.kind === 'flow') {
        const ws = SKW.Workspaces && SKW.Workspaces.byId(it.id);
        const fid = ws && ws.fileId;
        return fid && items.some(i => i.kind === 'folder' && i.id === fid && i.id !== 'fld_flows') ? fid : null;
      }
      const p = it.parentId ? items.find(i => i.id === it.parentId) : null;
      return p && p.kind === 'folder' && p.id !== 'fld_flows' ? p.id : null;
    },

    targetFolderId() {
      const folders = this._folders();
      const sel = this._selItem();
      const key = sel ? sel.id : '';
      if (this._lastSeenFolder !== key) { this._lastSeenFolder = key; this._targetId = undefined; }
      if (this._targetId !== undefined) {
        if (this._targetId === null) return null;
        if (folders.some(f => f.id === this._targetId)) return this._targetId;
        this._targetId = undefined;
      }
      const id = this._folderForSel(sel);
      return id && folders.some(f => f.id === id) ? id : null;
    },

    renderTarget() {
      const sel = this.els.target;
      if (!sel) return;
      const cur = this.targetFolderId();
      const folders = this._folders();
      const opts = ['<option value="__root__">根目录（顶层）</option>'];
      folders.forEach(f => {
        opts.push('<option value="' + U.esc(f.id) + '">' + U.esc(this._folderPath(f.id)) + '</option>');
      });
      sel.innerHTML = opts.join('');
      sel.value = cur || '__root__';
    },

    // 新建文本：只在选中位置建一个文本笔记（未命名文本），不多建任何文件/Flow
    newText() {
      const fid = this.targetFolderId();
      const it = SKW.Workspaces.newFile('未命名文本', 'note', fid || '__root__');
      if (!it) return;
      if (SKW.Tree && SKW.Tree.render) SKW.Tree.render();
      if (SKW.Tree && SKW.Tree.startRename) SKW.Tree.startRename(it.id, it.name);
      this.render();
      SKW.app.toast('已新建文本「' + it.name + '」' + (fid ? '（在「' + this._folderPath(fid) + '」内）' : ''));
    },
    // 新建文件：只在选中位置建一个文件（note 节点 + 左树条目），绝不建成文件夹/分组
    newFile() {
      const fid = this.targetFolderId();
      const it = SKW.Workspaces.newFile('未命名文件', 'note', fid || '__root__');
      if (!it) return;
      if (SKW.Tree && SKW.Tree.render) SKW.Tree.render();
      if (SKW.Tree && SKW.Tree.startRename) SKW.Tree.startRename(it.id, it.name);
      this.render();
      SKW.app.toast('已新建文件「' + it.name + '」' + (fid ? '（在「' + this._folderPath(fid) + '」内）' : ''));
    },
    // 新建文件夹：只建一个 folder 条目（不建文件、不建 Flow）
    newFolder() {
      const s = this.state();
      if (!s.vault) s.vault = { version: 1, items: [], expanded: {} };
      if (!Array.isArray(s.vault.items)) s.vault.items = [];
      if (!s.vault.expanded) s.vault.expanded = {};
      const items = s.vault.items;
      const folders = this._folders();
      const fid = this.targetFolderId();
      const parentId = fid && folders.some(f => f.id === fid) ? fid : null;
      let nm = '新建文件夹', n = 2;
      while (items.some(i => i.kind === 'folder' && i.name === nm && (i.parentId || null) === parentId)) nm = '新建文件夹 ' + (n++);
      const folder = { id: U.uid('fld'), kind: 'folder', name: nm, parentId: parentId };
      items.push(folder);
      if (parentId) s.vault.expanded[parentId] = true;
      s.vault.expanded[folder.id] = true;
      if (SKW.Tree && SKW.Tree.expandAncestors && parentId) SKW.Tree.expandAncestors(parentId);
      if (SKW.Tree && SKW.Tree.render) SKW.Tree.render();
      if (SKW.Tree && SKW.Tree.startRename) SKW.Tree.startRename(folder.id, folder.name);
      SKW.app.persist();
      this.render();
      SKW.app.toast('已新建文件夹「' + nm + '」' + (parentId ? '（在「' + this._folderPath(parentId) + '」内）' : ''));
    },

    // Tree 每次 render 后同步下拉（不重渲染 Pocket 行，避免打断行内编辑）
    onTreeChange() {
      if (!this.els.target) return;
      this.renderTarget();
    }
  };

  SKW.Pockets = Pockets;
})();
