// Cluster knowledge-graph view (SKW.GraphView)
// - Auto-clusters nodes into colored bubbles (by vault folder / canvas group / title topic)
// - Each cluster = one circle with label + node count; edges follow state.links
// - Pan / zoom / click node -> right doc panel / click bubble -> focus left file tree
(function () {
  const SKW = window.SKW;
  const Store = SKW.Store;
  const U = SKW.U;

  const PALETTE = ['#2563EB', '#E11D48', '#0D9488', '#D97706', '#7C3AED', '#059669',
    '#DB2777', '#0891B2', '#CA8A04', '#4F46E5', '#DC2626', '#0F766E'];
  const NONE_COLOR = '#94A3B8';

  function esc(s) { return U && U.esc ? U.esc(s == null ? '' : String(s)) : String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function short(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  const GraphView = SKW.GraphView = {
    cam: { k: 1, tx: 0, ty: 0 },
    clusterBy: 'folder',
    selectedCluster: null,
    selectedNode: null,
    model: null,
    _moved: false,
    _timer: null,
    _userCam: false,
    _els: {},

    init() {
      if (this._els.view) return;
      const view = document.getElementById('graph-view');
      const svg = document.getElementById('graph-svg');
      if (!view || !svg) return;
      this._els = {
        view, svg,
        sel: document.getElementById('graph-cluster-by'),
        stats: document.getElementById('graph-stats'),
        legend: document.getElementById('graph-legend'),
        tip: document.getElementById('graph-tip'),
        zoomLabel: document.getElementById('graph-zoom-label'),
        area: document.getElementById('canvas-area')
      };

      const sel = this._els.sel;
      if (sel) sel.addEventListener('change', () => {
        this.clusterBy = sel.value;
        this.selectedCluster = null;
        this._clearTreeMarks();
        this.render(true);
      });

      document.getElementById('graph-zoom-in').addEventListener('click', () => this.zoomBy(1.22));
      document.getElementById('graph-zoom-out').addEventListener('click', () => this.zoomBy(1 / 1.22));
      document.getElementById('graph-fit').addEventListener('click', () => this.fit());

      const legend = this._els.legend;
      if (legend) legend.addEventListener('click', e => {
        const b = e.target.closest('[data-gcluster]');
        if (!b) return;
        const key = b.dataset.gcluster;
        if (this.selectedCluster === key) this.clearSpotlight();
        else this.focusCluster(key);
      });

      // wheel zoom around cursor
      svg.addEventListener('wheel', e => {
        e.preventDefault();
        const r = svg.getBoundingClientRect();
        const mx = e.clientX - r.left, my = e.clientY - r.top;
        this._userCam = true;
        const k2 = clamp(this.cam.k * Math.exp(-e.deltaY * 0.0015), 0.2, 4);
        const wx = (mx - this.cam.tx) / this.cam.k, wy = (my - this.cam.ty) / this.cam.k;
        this.cam.k = k2;
        this.cam.tx = mx - wx * k2;
        this.cam.ty = my - wy * k2;
        this.applyCam();
      }, { passive: false });

      // pan (drag anywhere; click still fires when barely moved)
      svg.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        const start = { x: e.clientX, y: e.clientY, tx: this.cam.tx, ty: this.cam.ty };
        this._moved = false;
        svg.classList.add('grabbing');
        const move = ev => {
          const dx = ev.clientX - start.x, dy = ev.clientY - start.y;
          if (Math.abs(dx) + Math.abs(dy) > 4) { this._moved = true; this._userCam = true; }
          this.cam.tx = start.tx + dx;
          this.cam.ty = start.ty + dy;
          this.applyCam();
        };
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          svg.classList.remove('grabbing');
          if (this._moved) setTimeout(() => { this._moved = false; }, 0);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      });

      svg.addEventListener('click', e => {
        if (this._moved) { this._moved = false; return; }
        const nEl = e.target.closest && e.target.closest('[data-gnode]');
        if (nEl) { this.openNode(nEl.dataset.gnode); return; }
        const cEl = e.target.closest && e.target.closest('[data-gcluster]');
        if (cEl) { this.focusCluster(cEl.dataset.gcluster); return; }
        this.clearSpotlight();
      });

      svg.addEventListener('pointermove', e => this.onHover(e));
      svg.addEventListener('pointerleave', () => { if (this._els.tip) this._els.tip.hidden = true; this._highlightLinks(null); });

      window.addEventListener('keydown', e => {
        if (e.key === 'Escape' && this.visible() && this.selectedCluster) {
          this.clearSpotlight();
          e.stopPropagation();
        }
      }, true);

      window.addEventListener('resize', () => { if (this.visible()) this.render(!this._userCam); });
    },

    visible() {
      const v = this._els.view;
      return !!(v && !v.hidden);
    },

    // called from FlowMap.syncModeButtons() on every mode change
    sync(mode) {
      if (!this._els.view) return;
      if (mode === 'graph') this.enter();
      else this.leave();
    },

    enter() {
      const v = this._els.view;
      if (!v) return;
      v.hidden = false;
      this.selectedNode = SKW.app.selectedNodeId || null;
      this._userCam = false;
      this.render(true);
    },

    leave() {
      if (!this._els.view) return;
      this._els.view.hidden = true;
      if (this._els.tip) this._els.tip.hidden = true;
      this._clearTreeMarks();
    },

    // debounced re-render when state changes while graph is visible
    onStateChange() {
      if (!this.visible()) return;
      if (this._timer) clearTimeout(this._timer);
      this._timer = setTimeout(() => {
        this._timer = null;
        if (!this.visible()) return;
        this.selectedNode = SKW.app.selectedNodeId || null;
        this.render(false);
      }, 140);
    },

    // ---------- model ----------
    buildModel(st) {
      // Global knowledge graph: aggregate EVERY workspace (one file = one circle/cluster).
      const spaces = (st.workspaces && st.workspaces.length)
        ? st.workspaces.filter(w => (w.nodes || []).length > 0)
        : [{ id: 'main', name: '主画布', nodes: st.nodes || [], links: st.links || [], groups: st.groups || [] }];
      const nodes = [];
      const links = [];
      const nodeWs = {}; // nodeId -> 所属 workspace id（跨 file 连线解析端点用）
      spaces.forEach(ws => (ws.nodes || []).forEach(n => { nodeWs[n.id] = ws.id; }));
      const wmap = new Map();
      spaces.forEach(ws => {
        const key = 'ws:' + ws.id;
        wmap.set(key, { key, label: ws.name || 'Flow', nodes: [], color: NONE_COLOR });
        (ws.nodes || []).forEach(n => {
          const nid = ws.id + '::' + n.id;
          nodes.push({
            id: nid, nodeId: n.id, wsId: ws.id, wsName: ws.name || 'Flow',
            title: n.title || '未命名', raw: n,
            _deg: 0, _r: 17, _cluster: null, _lx: 0, _ly: 0, _x: 0, _y: 0
          });
        });
        (ws.links || []).forEach(l => {
          if (l.from === l.to) return;
          // 跨 file 连线：to 落在别的工作区，这里按全局节点归属取前缀
          const fw = nodeWs[l.from], tw = nodeWs[l.to];
          if (!fw || !tw) return;
          links.push({ id: ws.id + '::' + (l.id || (l.from + '-' + l.to)), from: fw + '::' + l.from, to: tw + '::' + l.to, cross: fw !== tw, raw: l });
        });
      });
      const cmap = wmap;
      const nodeMap = {};
      nodes.forEach(n => {
        cmap.get('ws:' + n.wsId).nodes.push(n);
        nodeMap[n.id] = n;
      });
      const clusters = [...cmap.values()];
      clusters.sort((a, b) => b.nodes.length - a.nodes.length || a.label.localeCompare(b.label, 'zh'));
      let ci = 0;
      clusters.forEach(c => { c.color = c.key === 'none' || c.key === 'grp:none' ? NONE_COLOR : PALETTE[(ci++) % PALETTE.length]; });
      clusters.forEach(c => c.nodes.forEach(n => { n._cluster = c; }));

      const aLinks = links.filter(l => nodeMap[l.from] && nodeMap[l.to]);
      // degrees -> node radius
      const deg = {};
      aLinks.forEach(l => { deg[l.from] = (deg[l.from] || 0) + 1; deg[l.to] = (deg[l.to] || 0) + 1; });
      nodes.forEach(n => { n._deg = deg[n.id] || 0; n._r = 17 + Math.min(9, n._deg * 2.5); });

      // ---- cluster internal layout ----
      clusters.forEach(c => {
        const n = c.nodes.length;
        let rings;
        if (n <= 1) rings = [{ r: 0, count: n }];
        else if (n <= 8) rings = [{ r: 36 + n * 8, count: n }];
        else {
          rings = [];
          let rem = n, k = 0;
          const SP = 86; // min arc spacing per node (px in world space)
          while (rem > 0 && k < 8) {
            const rad = 48 + k * 86;
            const cap = Math.max(1, Math.floor(2 * Math.PI * rad / SP));
            const take = Math.min(rem, cap);
            rings.push({ r: rad, count: take });
            rem -= take;
            k++;
          }
        }
        const maxR = rings.reduce((m, r) => Math.max(m, r.r), 0);
        c.R = Math.max(88, maxR + 70);
        let idx = 0;
        rings.forEach((ring, ri) => {
          for (let i = 0; i < ring.count; i++) {
            const node = c.nodes[idx++];
            if (!node) break;
            const ang = (i / ring.count) * Math.PI * 2 - Math.PI / 2 + ri * 0.4;
            node._lx = ring.r ? ring.r * Math.cos(ang) : 0;
            node._ly = (ring.r ? ring.r * Math.sin(ang) : 0) + 14; // shift below bubble header
          }
        });
      });

      // ---- pack cluster bubbles without overlapping ----
      const placed = [];
      clusters.forEach((c, i) => {
        if (!placed.length) { c.cx = 0; c.cy = 0; placed.push(c); return; }
        const stepA = Math.PI * 2 / 36;
        let found = null;
        for (let rad = 0; rad <= 6000 && !found; rad += 16) {
          const startA = i * 0.85;
          for (let s = 0; s < 36; s++) {
            const a = startA + s * stepA;
            const x = rad * Math.cos(a), y = rad * Math.sin(a);
            if (placed.every(p => Math.hypot(p.cx - x, p.cy - y) >= p.R + c.R + 56)) { found = { x, y }; break; }
          }
        }
        c.cx = found ? found.x : 0;
        c.cy = found ? found.y : 0;
        placed.push(c);
      });
      clusters.forEach(c => c.nodes.forEach(n => { n._x = c.cx + n._lx; n._y = c.cy + n._ly; }));

      return { nodes, links: aLinks, clusters, nodeMap };
    },

    // ---------- render ----------
    render(fitAfter) {
      if (!this._els.svg) return;
      const svg = this._els.svg;
      const st = Store.state;
      const m = this.model = this.buildModel(st);
      const { nodes, links, clusters } = m;

      // stats
      if (this._els.stats) this._els.stats.textContent = clusters.length + ' 群 · ' + nodes.length + ' 节点 · ' + links.length + ' 连线';

      // legend
      if (this._els.legend) {
        this._els.legend.innerHTML = clusters.map(c =>
          `<button type="button" class="g-legend-chip${this.selectedCluster === c.key ? ' active' : ''}" data-gcluster="${esc(c.key)}" title="点击聚焦该群（左侧文件树）">
            <i style="background:${c.color}"></i><span>${esc(short(c.label, 18))}</span><b>${c.nodes.length}</b></button>`).join('');
      }

      if (!nodes.length) {
        svg.innerHTML = `<text x="50%" y="46%" text-anchor="middle" class="g-empty">还没有节点 · 切回「知识地图」新建或智能粘贴后再回来</text>`;
        return;
      }

      // bounds for fit
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      clusters.forEach(c => {
        minX = Math.min(minX, c.cx - c.R); maxX = Math.max(maxX, c.cx + c.R);
        minY = Math.min(minY, c.cy - c.R); maxY = Math.max(maxY, c.cy + c.R);
      });
      nodes.forEach(n => {
        minX = Math.min(minX, n._x - n._r - 24); maxX = Math.max(maxX, n._x + n._r + 24);
        minY = Math.min(minY, n._y - n._r - 4); maxY = Math.max(maxY, n._y + n._r + 22);
      });
      this._bounds = { minX, minY, maxX, maxY };

      // defs (arrow markers per cluster color + cross-cluster slate)
      let defs = '<defs>';
      clusters.forEach((c, i) => {
        defs += `<marker id="gmk-${i}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="${c.color}"/></marker>`;
      });
      defs += '<marker id="gmk-x" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="#64748B"/></marker>';
      defs += '</defs>';

      const cIdx = {};
      clusters.forEach((c, i) => { cIdx[c.key] = i; });

      // cluster bubbles
      let ch = '';
      clusters.forEach(c => {
        const sel = this.selectedCluster === c.key;
        const dim = this.selectedCluster && !sel;
        const maxCh = Math.max(4, Math.min(26, Math.floor((c.R * 1.5) / 14)));
        ch += `<g class="gcluster${sel ? ' sel' : ''}${dim ? ' dim' : ''}" data-gcluster="${esc(c.key)}">
          <circle class="gcl-hit" cx="${c.cx}" cy="${c.cy}" r="${c.R}" fill="${c.color}" fill-opacity="${sel ? 0.14 : 0.07}" stroke="${c.color}" stroke-opacity="${sel ? 0.95 : 0.5}" stroke-width="${sel ? 2.4 : 1.5}" ${sel ? '' : 'stroke-dasharray="7 6"'}/>
          ${sel ? `<circle cx="${c.cx}" cy="${c.cy}" r="${c.R + 7}" fill="none" stroke="${c.color}" stroke-opacity="0.35" stroke-width="1.2"/>` : ''}
          <text class="gcl-label" x="${c.cx}" y="${c.cy - c.R + 26}" text-anchor="middle" fill="${c.key === 'none' || c.key === 'grp:none' ? '#64748B' : c.color}">${esc(short(c.label, maxCh))}</text>
          <text class="gcl-count" x="${c.cx}" y="${c.cy - c.R + 44}" text-anchor="middle">${c.nodes.length} 个节点</text>
        </g>`;
      });

      // links
      let eh = '';
      links.forEach((l, i) => {
        const a = m.nodeMap[l.from], b = m.nodeMap[l.to];
        const dx = b._x - a._x, dy = b._y - a._y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const off = Math.min(52, len * 0.16) * (i % 2 ? -1 : 1);
        const nx = -uy, ny = ux;
        const mx = (a._x + b._x) / 2 + nx * off, my = (a._y + b._y) / 2 + ny * off;
        if (len < 4) return;
        const sx = a._x + ux * (a._r + 3), sy = a._y + uy * (a._r + 3);
        const ex = b._x - ux * (b._r + 8), ey = b._y - uy * (b._r + 8);
        const same = a._cluster && b._cluster && a._cluster.key === b._cluster.key;
        const color = same ? a._cluster.color : '#64748B';
        const mk = same ? 'gmk-' + cIdx[a._cluster.key] : 'gmk-x';
        const cross = !same;
        const dim = this.selectedCluster && !(a._cluster && a._cluster.key === this.selectedCluster || b._cluster && b._cluster.key === this.selectedCluster);
        eh += `<g class="glink${cross ? ' cross' : ''}${dim ? ' dim' : ''}" data-glink="${esc(l.id)}" data-from="${esc(l.from)}" data-to="${esc(l.to)}">
          <path d="M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${cross ? 1.7 : 1.25}" stroke-opacity="${cross ? 0.7 : 0.34}" marker-end="url(#${mk})"/>
          ${cross && l.label ? `<text class="glink-label" x="${((sx + ex) / 2 * 0.5 + mx * 0.5).toFixed(1)}" y="${((sy + ey) / 2 * 0.5 + my * 0.5).toFixed(1)}" text-anchor="middle">${esc(short(l.label, 12))}</text>` : ''}
        </g>`;
      });

      // nodes
      let nh = '';
      nodes.forEach(n => {
        const c = n._cluster;
        const sel = this.selectedNode === n.id || SKW.app.selectedNodeId === n.id;
        const dim = this.selectedCluster && c.key !== this.selectedCluster;
        const tt = String(n.title || '?').trim();
        const glyph = (/^[A-Za-z0-9_]+/.test(tt) ? tt.slice(0, 2) : tt.charAt(0)) || '?';
        nh += `<g class="gnode${sel ? ' sel' : ''}${dim ? ' dim' : ''}" data-gnode="${esc(n.id)}" transform="translate(${n._x.toFixed(1)} ${n._y.toFixed(1)})">
          <circle class="gn-halo" r="${n._r + 5.5}" fill="none" stroke="${sel ? '#2563EB' : c.color}" stroke-opacity="${sel ? 0.95 : 0}" stroke-width="2"/>
          <circle class="gn-dot" r="${n._r}" fill="${c.color}" fill-opacity="${sel ? 0.22 : 0.13}" stroke="${c.color}" stroke-width="2"/>
          <text class="gn-glyph" text-anchor="middle" dy="4.5" fill="${c.color}">${esc(glyph)}</text>
          <text class="gn-title" text-anchor="middle" y="${n._r + 15}" title="${esc(n.title || '未命名')}">${esc(short(n.title || '未命名', 7))}</text>
        </g>`;
      });

      const tr = `translate(${this.cam.tx.toFixed(2)} ${this.cam.ty.toFixed(2)}) scale(${this.cam.k.toFixed(4)})`;
      svg.innerHTML = defs + `<g id="graph-cam" transform="${tr}">
        <rect x="-9000" y="-9000" width="18000" height="18000" fill="transparent"/>
        <g class="g-clusters">${ch}</g>
        <g class="g-links">${eh}</g>
        <g class="g-nodes">${nh}</g>
      </g>`;
      this._camEl = svg.querySelector('#graph-cam');
      this._hlId = undefined;

      if (fitAfter) this.fit();
      else this.applyCam();
    },

    applyCam() {
      if (!this._camEl) return;
      this._camEl.setAttribute('transform', `translate(${this.cam.tx.toFixed(2)} ${this.cam.ty.toFixed(2)}) scale(${this.cam.k.toFixed(4)})`);
      if (this._els.zoomLabel) this._els.zoomLabel.textContent = Math.round(this.cam.k * 100) + '%';
    },

    fit() {
      this._userCam = false;
      const b = this._bounds;
      const svg = this._els.svg;
      if (!b || !svg) return;
      const vw = svg.clientWidth || 1000, vh = svg.clientHeight || 700;
      const padX = 70, padY = 96;
      const bw = Math.max(1, (b.maxX - b.minX) + padX * 2);
      const bh = Math.max(1, (b.maxY - b.minY) + padY * 2);
      const k = clamp(Math.min(vw / bw, vh / bh), 0.2, 1.45);
      this.cam.k = k;
      this.cam.tx = vw / 2 - k * (b.minX + b.maxX) / 2;
      this.cam.ty = vh / 2 - k * (b.minY + b.maxY) / 2;
      this.applyCam();
    },

    _highlightLinks(nodeId) {
      const svg = this._els.svg;
      if (!svg) return;
      if (this._hlId === nodeId) return;
      this._hlId = nodeId;
      svg.querySelectorAll('.glink').forEach(g => {
        const on = !!nodeId && (g.dataset.from === nodeId || g.dataset.to === nodeId);
        g.classList.toggle('hl', on);
        g.classList.toggle('fade', !!nodeId && !on);
      });
    },

    zoomBy(f) {
      this._userCam = true;
      const svg = this._els.svg;
      if (!svg) return;
      const vw = svg.clientWidth || 1000, vh = svg.clientHeight || 700;
      const cx = vw / 2, cy = vh / 2;
      const wx = (cx - this.cam.tx) / this.cam.k, wy = (cy - this.cam.ty) / this.cam.k;
      const k2 = clamp(this.cam.k * f, 0.2, 4);
      this.cam.k = k2;
      this.cam.tx = cx - wx * k2;
      this.cam.ty = cy - wy * k2;
      this.applyCam();
    },

    // ---------- interactions ----------
    openNode(id) {
      if (!id) return;
      const mn = this.model && this.model.nodeMap && this.model.nodeMap[id];
      const realId = mn ? mn.nodeId : id;
      if (mn && mn.wsId && SKW.Workspaces && SKW.Workspaces.byId(mn.wsId)) SKW.Workspaces.activate(mn.wsId, { silent: true });
      this.selectedNode = id;
      SKW.app.selectNode(realId);
      this.selectedCluster = null;
      this._clearTreeMarks();
      this.render(false);
    },

    focusCluster(key) {
      const c = this.model && this.model.clusters.find(x => x.key === key);
      if (!c) return;
      this.selectedCluster = key;
      this.selectedNode = null;
      this._focusTreeForCluster(c);
      this.render(false);
      if (SKW.app.toast) SKW.app.toast('已聚焦群「' + c.label + '」· ' + c.nodes.length + ' 个节点 · 左侧文件树已展开高亮');
    },

    clearSpotlight() {
      if (!this.selectedCluster && !this.selectedNode) return;
      this.selectedCluster = null;
      this.selectedNode = null;
      this._clearTreeMarks();
      if (this.visible()) this.render(false);
    },

    _memberItems(cluster) {
      const items = (Store.state.vault && Store.state.vault.items) || [];
      const ids = new Set(cluster.nodes.map(n => n.nodeId || n.id));
      return items.filter(it => it.nodeId && ids.has(it.nodeId));
    },

    _focusTreeForCluster(cluster) {
      const Tree = SKW.Tree;
      this._clearTreeMarks();
      if (!Tree) return;
      const memberItems = this._memberItems(cluster);
      // expand all ancestor folders of member items
      let touched = false;
      const v = Tree.vault();
      memberItems.forEach(it => {
        let p = it.parentId, guard = 0;
        while (p && guard++ < 40) {
          if (!v.expanded[p]) { v.expanded[p] = true; touched = true; }
          const pi = Tree.byId(p);
          p = pi ? pi.parentId : null;
        }
      });
      const firstNode = cluster.nodes.find(n => memberItems.some(it => it.nodeId === n.id));
      if (firstNode) Tree.highlightNode(firstNode.id);
      else if (touched) Tree.render();
      // mark every member row in this cluster
      const itemIds = new Set(memberItems.map(it => it.id));
      const rows = document.querySelectorAll('#tree-list .tree-row');
      let firstRow = null;
      rows.forEach(r => {
        if (itemIds.has(r.dataset.id)) { r.classList.add('graph-cluster-row'); if (!firstRow) firstRow = r; }
      });
      if (firstRow && firstRow.scrollIntoView) { try { firstRow.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } }
    },

    _clearTreeMarks() {
      document.querySelectorAll('#tree-list .tree-row.graph-cluster-row').forEach(r => r.classList.remove('graph-cluster-row'));
    },

    onHover(e) {
      const tip = this._els.tip;
      if (!tip) return;
      const el = e.target.closest && e.target.closest('[data-gnode]');
      if (!el || this._moved) { tip.hidden = true; this._highlightLinks(null); return; }
      const node = this.model && this.model.nodes.find(x => x.id === el.dataset.gnode);
      if (!node) { tip.hidden = true; return; }
      const c = node._cluster || { label: '', color: '#64748B', nodes: [] };
      const blocks = (node.raw.doc_blocks || node.raw.blocks || []).length;
      tip.innerHTML = `<div class="gt-title">${esc(node.title || '未命名')}</div>
        <div class="gt-row"><i style="background:${c.color}"></i>${esc(c.label)} · 群内 ${c.nodes.length} 节点</div>
        <div class="gt-row">文档 ${blocks} 块 · 连线 ${node._deg || 0} 条</div>
        <div class="gt-hint">点击打开右侧文档</div>`;
      tip.hidden = false;
      this._highlightLinks(el.dataset.gnode);
      const area = this._els.area.getBoundingClientRect();
      const x = clamp(e.clientX - area.left + 14, 8, area.width - 236);
      const y = clamp(e.clientY - area.top + 16, 8, area.height - 110);
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
    }
  };
})();
