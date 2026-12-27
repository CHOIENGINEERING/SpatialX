(function () {
  const SKW = window.SKW;
  const U = SKW.U;
  const NODE_W = 236;
  const NODE_H = 118;

  SKW.Canvas = {
    NODE_W, NODE_H,
    view: { x: 40, y: 30, k: 1 },
    els: {},
    connectMode: false,
    connectFrom: null,
    flowIds: null,

    init() {
      this.els.viewport = document.getElementById('canvas-viewport');
      this.els.grid = document.getElementById('canvas-grid');
      this.els.world = document.getElementById('world');
      this.els.groups = document.getElementById('groups-layer');
      this.els.nodes = document.getElementById('nodes-layer');
      this.els.links = document.getElementById('links-layer');
      this.els.zoomLabel = document.getElementById('zoom-label');
      this.els.empty = document.getElementById('canvas-empty');
      this.els.connectBtn = document.getElementById('btn-connect');
      this.els.connectHint = document.getElementById('connect-hint');
      this.els.canvasArea = document.getElementById('canvas-area');

      const vp = this.els.viewport;

      // background pan / Shift+drag marquee box-select
      vp.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        if (e.target.closest && e.target.closest('.node-card, .node-free-media, .group-label, .group-handle, .group-input, button, #zoom-controls, .flow-dock, .edge-bar, .compare-overlay, [data-link-id]')) return;
        e.preventDefault();
        if (e.shiftKey) { this.startBoxSelect(e); return; }
        const start = { x: e.clientX, y: e.clientY, vx: this.view.x, vy: this.view.y, moved: false };
        const onMove = ev => {
          const dx = ev.clientX - start.x, dy = ev.clientY - start.y;
          if (Math.abs(dx) + Math.abs(dy) > 3) start.moved = true;
          this.view.x = start.vx + dx;
          this.view.y = start.vy + dy;
          this.applyView();
          this.renderLinks();
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          if (!start.moved) SKW.app.clearSelection();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      // wheel zoom
      vp.addEventListener('wheel', e => {
        e.preventDefault();
        const rect = vp.getBoundingClientRect();
        const mx = e.clientX - rect.left, my = e.clientY - rect.top;
        const wx = (mx - this.view.x) / this.view.k;
        const wy = (my - this.view.y) / this.view.k;
        const nk = U.clamp(this.view.k * Math.exp(-e.deltaY * 0.0012), 0.25, 2.4);
        this.view.x = mx - wx * nk;
        this.view.y = my - wy * nk;
        this.view.k = nk;
        this.applyView();
        this.renderLinks();
      }, { passive: false });

      document.getElementById('zoom-in').addEventListener('click', () => this.zoomBy(1.2));
      document.getElementById('zoom-out').addEventListener('click', () => this.zoomBy(1 / 1.2));
      document.getElementById('zoom-fit').addEventListener('click', () => this.fit(1.1));
      this.els.connectBtn.addEventListener('click', () => this.toggleConnect());
      window.addEventListener('resize', () => { this.renderLinks(); });
    },

    setConnectMode(on) {
      this.connectMode = !!on;
      if (!on) this.connectFrom = null;
      this.els.connectBtn.classList.toggle('active', this.connectMode);
      this.els.connectHint.hidden = !this.connectMode;
      this.els.canvasArea.classList.toggle('connecting', this.connectMode);
      this.renderNodes();
    },
    toggleConnect() {
      this.setConnectMode(!this.connectMode);
      if (this.connectMode) SKW.app.toast('连线模式：点击起点节点，再点击终点节点（Esc 取消）');
    },

    applyView() {
      const { x, y, k } = this.view;
      this.els.world.style.transform = 'translate(' + x + 'px, ' + y + 'px) scale(' + k + ')';
      this.els.grid.style.backgroundSize = (28 * k) + 'px ' + (28 * k) + 'px';
      this.els.grid.style.backgroundPosition = x + 'px ' + y + 'px';
      this.els.zoomLabel.textContent = Math.round(k * 100) + '%';
      if (SKW.FlowMap) { SKW.FlowMap.closeGallery(); SKW.FlowMap.closeNodeMenu(); }
      if (SKW.Workspaces && SKW.Workspaces.noteView && !this._switching) SKW.Workspaces.noteView(this.view);
      if (SKW.FreeShapes && SKW.FreeShapes.onView) SKW.FreeShapes.onView();
    },

    // readable starting view: keep zoom >= 0.6 and centre on the main knowledge-map cluster
    // (nodes that do not belong to a multi-scheme topic flow); "适应" still fits everything.
    homeView() {
      const state = SKW.Store.state;
      if (!state.nodes.length) {
        this.view = { x: 60, y: 50, k: 1 };
        this.applyView(); this.renderLinks();
        return;
      }
      this.fit(0.92);
      const minK = 0.62;
      if (this.view.k >= minK) return;
      const schemeIds = new Set();
      state.vault.items.forEach(i => { if (i.kind === 'flow' && i.topicId) (i.nodeIds || []).forEach(id => schemeIds.add(id)); });
      const primary = state.nodes.filter(n => !schemeIds.has(n.id));
      const focus = primary.length ? primary : state.nodes;
      const rect = this.els.viewport.getBoundingClientRect();
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      focus.forEach(n => {
        const g = SKW.FlowMap.geom(n);
        minX = Math.min(minX, g.x); minY = Math.min(minY, g.y);
        maxX = Math.max(maxX, g.x + g.w); maxY = Math.max(maxY, g.y + g.h);
      });
      const bw = (maxX - minX) + 90, bh = (maxY - minY) + 90;
      const k = U.clamp(Math.min((rect.width - 20) / bw, (rect.height - 20) / bh), minK, 0.92);
      this.view.k = k;
      this.view.x = (rect.width - bw * k) / 2 - (minX - 45) * k;
      this.view.y = (rect.height - bh * k) / 2 - (minY - 45) * k;
      this.applyView();
      this.renderLinks();
    },

    screenToWorld(sx, sy) {
      const rect = this.els.viewport.getBoundingClientRect();
      return { x: (sx - rect.left - this.view.x) / this.view.k, y: (sy - rect.top - this.view.y) / this.view.k };
    },

    centerWorld() {
      const rect = this.els.viewport.getBoundingClientRect();
      return {
        x: (rect.width / 2 - this.view.x) / this.view.k,
        y: (rect.height / 2 - this.view.y) / this.view.k
      };
    },

    zoomBy(f) {
      const rect = this.els.viewport.getBoundingClientRect();
      const mx = rect.width / 2, my = rect.height / 2;
      const wx = (mx - this.view.x) / this.view.k;
      const wy = (my - this.view.y) / this.view.k;
      const nk = U.clamp(this.view.k * f, 0.25, 2.4);
      this.view.x = mx - wx * nk;
      this.view.y = my - wy * nk;
      this.view.k = nk;
      this.applyView();
      this.renderLinks();
    },

    fit(maxK, ids) {
      const allNodes = SKW.Store.state.nodes;
      const filter = Array.isArray(ids) && ids.length ? new Set(ids) : null;
      const nodes = filter ? allNodes.filter(n => filter.has(n.id)) : allNodes;
      const rect = this.els.viewport.getBoundingClientRect();
      if (!nodes.length || rect.width < 50) {
        this.view = { x: 60, y: 50, k: 1 };
        this.applyView();
        this.renderLinks();
        return;
      }
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      nodes.forEach(n => {
        const g = SKW.FlowMap.geom(n);
        minX = Math.min(minX, g.x); minY = Math.min(minY, g.y);
        maxX = Math.max(maxX, g.x + g.w); maxY = Math.max(maxY, g.y + g.h);
      });
      const pad = 46;
      minX -= pad; minY -= pad; maxX += pad; maxY += pad;
      const bw = maxX - minX, bh = maxY - minY;
      // 左侧样式面板展开时，可用区域让开面板宽度，避免 fit 后节点落到面板下面
      const insetL = (SKW.NodeStyle && SKW.NodeStyle.isOpen && SKW.NodeStyle.isOpen()) ? (SKW.NodeStyle.panelWidth ? SKW.NodeStyle.panelWidth() : 304) : 0;
      const usableW = Math.max(120, rect.width - insetL);
      const k = U.clamp(Math.min((usableW - 50) / bw, (rect.height - 90) / bh), 0.3, maxK || 1.1);
      this.view.k = k;
      this.view.x = insetL + (usableW - bw * k) / 2 - minX * k;
      this.view.y = (rect.height - bh * k) / 2 - minY * k;
      this.applyView();
      this.renderLinks();
    },

    // focus a subset of nodes (vault note click / flow focus)
    focusNodes(ids, maxK) {
      if (!ids || !ids.length) return;
      this.fit(maxK || 1.05, ids);
    },

    // fit the active workspace's flow nodes (no hiding / filtering — isolation is by workspace data)
    focusFlow(flow) {
      this.flowIds = null;
      this.renderNodes();
      this.renderGroups();
      const s = SKW.Store.state;
      const ids = ((flow && flow.nodeIds) || []).filter(id => s.nodes.some(n => n.id === id));
      if (ids.length) this.fit(1.0, ids);
      else { this.applyView(); this.renderLinks(); }
    },

    clearFlowFocus() {
      if (!this.flowIds) return;
      this.flowIds = null;
      this.renderNodes();
      this.renderGroups();
    },

    renderAll() {
      if (SKW.NodeStyle) SKW.NodeStyle.onCanvasRender();
      this.applyView();
      this.renderGroups();
      this.renderNodes();
      this.renderLinks();
      if (SKW.FreeShapes && SKW.FreeShapes.render) SKW.FreeShapes.render();
    },

    nodeById(id) {
      return SKW.Store.state.nodes.find(n => n.id === id);
    },

    // 跨 file 连线：本节点指向别的文件的节点（在画布上画不出来，用小标签显示并可跳转）
    xrefsOf(node) {
      const st = SKW.Store.state;
      const out = [];
      const seen = new Set();
      const allLinks = [];
      (st.workspaces || []).forEach(w => (w.links || []).forEach(l => allLinks.push(l)));
      if (!st.workspaces || !st.workspaces.length) (st.links || []).forEach(l => allLinks.push(l));
      allLinks.forEach(l => {
        let other = null;
        if (l.from === node.id) other = l.to;
        else if (l.to === node.id) other = l.from;
        if (!other || seen.has(other)) return;
        if ((st.nodes || []).some(n => n.id === other)) return; // 同画布连线的正常渲染
        (st.workspaces || []).forEach(w => {
          const n = (w.nodes || []).find(x => x.id === other);
          if (n) { seen.add(other); out.push({ wsId: w.id, wsName: w.name || 'Flow', nodeId: other, nodeTitle: n.title || '未命名' }); }
        });
      });
      return out;
    },

    renderNodes() {
      const state = SKW.Store.state;
      const FM = SKW.FlowMap;
      const selectedId = SKW.app.selectedNodeId;
      const multi = SKW.app.selectedIds || [];
      const layer = this.els.nodes;
      layer.innerHTML = '';
      this.els.empty.hidden = state.nodes.length > 0;

      state.nodes.forEach(node => {
        const g = FM.geom(node);
        const ft = (node.map.flowType && FM.FLOW_TYPES[node.map.flowType]) || FM.FLOW_TYPES.concept;
        const isFlowTyped = !!node.map.flowType;
        const NM = SKW.NodeMedia || null;
        const nmCfg = NM ? NM.config(node) : null;
        const hasMediaCfg = !!(node.map && node.map.mediaCfg);
        // 节点一旦配置过媒体模式（封面/覆盖/隐藏）或正显示封面/覆盖，媒体槽位由 NodeMedia 接管，不再显示旧的预览缩略图
        const nmCover = nmCfg && nmCfg.mode === 'cover' && nmCfg.current;
        const nmOverlay = nmCfg && nmCfg.mode === 'overlay' && nmCfg.current;
        const prev = (hasMediaCfg || nmCover || nmOverlay) ? '' : FM.previewHTML(node);
        const card = document.createElement('div');
        const isVNote = !!(node.map && node.map.virtual);
        card.className = 'node-card shape-' + g.shape +
          (FM.SVG_SHAPES[g.shape] ? ' shape-svg' : '') +
          (g.shape === 'connector' ? ' shape-circle' : '') +
          ' ft-' + (node.map.flowType || 'concept') +
          (isVNote ? ' virtual-note' : '') +
          (selectedId === node.id ? ' selected' : '') +
          (multi.indexOf(node.id) >= 0 && selectedId !== node.id ? ' multi' : '') +
          (prev ? ' has-preview' : '') +
          (nmCover ? ' has-cover' : '') +
          (nmOverlay ? ' has-overlay' : '') +
          (this.connectFrom === node.id ? ' connect-source' : '') +
          (this.flowIds ? (this.flowIds.has(node.id) ? ' flow-member' : ' flow-dim') : '');
        card.dataset.nodeId = node.id;
        card.dataset.shape = g.shape;
        card.style.left = g.x + 'px';
        card.style.top = g.y + 'px';
        card.style.width = g.w + 'px';
        card.style.height = g.h + 'px';

        // 卡片只留干净标题 + 摘要；节点类型只在左下角放一个小线性图标（悬停提示类型名），
        // 顶部不再有任何文字徽章 / 高亮条，也不显示块数等统计文字。
        let html = '';
        if (FM.SVG_SHAPES[g.shape]) {
          html += `<svg class="node-shape-svg" viewBox="0 0 ${g.w} ${g.h}" width="${g.w}" height="${g.h}" aria-hidden="true"><path d="${FM.shapePath(g.shape, g.w, g.h)}" fill="#ffffff" stroke="#64748B" stroke-width="1.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
        }
        html += prev;
        html += NM ? NM.coverHTML(node, g, nmCfg) : '';
        const summary = FM.summaryOf(node);
        html += `<div class="node-main">
          <div class="node-title" title="${U.esc(node.title || '')}">${U.esc(node.title || '未命名概念')}</div>
          ${summary ? `<div class="node-summary">${U.esc(summary)}</div>` : ''}
        </div>`;
        const xrefs = this.xrefsOf(node);
        const mediaIn = (state.links || []).filter(l => l.media && l.to === node.id);
        const typeLabel = isVNote ? '笔记' : ft.label;
        const typeIcon = (isVNote ? (FM.FLOW_ICONS && FM.FLOW_ICONS.note) : (isFlowTyped && FM.FLOW_ICONS && FM.FLOW_ICONS[node.map.flowType]))
          || (FM.SHAPE_ICONS && FM.SHAPE_ICONS[g.shape]) || (FM.FLOW_ICONS && FM.FLOW_ICONS.note) || '';
        html += `<div class="node-footer">
          <span class="node-ft-left"><span class="node-type-ico" style="--ftc:${ft.color}" title="${U.esc(typeLabel)}">${typeIcon}</span></span>
        </div>`;
        html += `<div class="node-handle" title="拖到另一节点创建连线"></div>`;
        html += FM.nodeActionsHTML(node);
        html += NM ? NM.overlayHTML(node, g, nmCfg) : '';
        card.innerHTML = html;

        if (xrefs.length) {
          const xbox = document.createElement('div');
          xbox.className = 'node-xrefs';
          xrefs.forEach(x => {
            const chip = document.createElement('span');
            chip.className = 'node-xref';
            chip.dataset.node = x.nodeId;
            chip.title = '跨文件连线：点击跳到「' + x.wsName + '」里的这个节点';
            chip.textContent = '⇄ ' + x.wsName + ' · ' + x.nodeTitle;
            chip.addEventListener('click', e => {
              e.stopPropagation();
              const it = (SKW.Store.state.vault.items || []).find(i => i.nodeId === x.nodeId);
              if (it && SKW.app.openVaultNode) SKW.app.openVaultNode(it);
              else { SKW.Workspaces.openTab(x.wsId); SKW.app.selectNode && SKW.app.selectNode(x.nodeId); }
            });
            xbox.appendChild(chip);
          });
          card.appendChild(xbox);
        }
        // 关联到本节点的媒体块：显示缩略图 / 视频标记（来自流程/地图里的箭头关联）
        if (mediaIn.length) {
          const mbox = document.createElement('div');
          mbox.className = 'node-media-ins';
          mediaIn.forEach(l => {
            const srcNode = state.nodes.find(n => n.id === l.from);
            const blk = srcNode && (srcNode.doc_blocks || []).find(b => b.id === l.mediaBlockId);
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'node-media-in' + (blk && blk.mediaType === 'video' ? ' is-video' : '');
            chip.dataset.mediaBlock = (blk && blk.id) || '';
            chip.dataset.srcNode = (srcNode && srcNode.id) || '';
            chip.title = '关联媒体 · 来自「' + (srcNode ? srcNode.title : '?') + '」· 点击打开右侧媒体+说明文档';
            const src = blk && blk.src ? SKW.Store.resolveSrc(blk.src) : '';
            const shortCap = String((blk && blk.caption) || '').replace(/\s+/g, ' ').trim().slice(0, 12);
            if (src && blk.mediaType !== 'video') {
              chip.innerHTML = `<img src="${U.esc(src)}" alt="" draggable="false"><span class="nmi-lbl">${U.esc(blk.mediaType === 'gif' ? 'GIF' : (shortCap || '媒体'))}</span>`;
            } else if (src) {
              chip.innerHTML = `<span class="nmi-ico">▶</span><span class="nmi-lbl">${U.esc(shortCap || '视频')}</span>`;
            } else {
              chip.innerHTML = `<span class="nmi-ico">🖼</span><span class="nmi-lbl">媒体</span>`;
            }
            chip.addEventListener('pointerdown', e => e.stopPropagation());
            chip.addEventListener('click', e => {
              e.stopPropagation();
              if (srcNode && blk && SKW.Doc && SKW.Doc.openMediaBlock) SKW.Doc.openMediaBlock(srcNode.id, blk.id);
            });
            mbox.appendChild(chip);
          });
          card.appendChild(mbox);
        }
        // 媒体节点 / 带媒体的卡片：点击缩略图打开右侧媒体+说明文档并定位到该媒体块
        const prevEl = card.querySelector('.node-preview-media');
        if (prevEl) {
          const fm = FM.firstMedia(node);
          if (fm) {
            prevEl.addEventListener('pointerdown', e => e.stopPropagation());
            prevEl.addEventListener('click', e => {
              e.stopPropagation();
              const styleOnly = !!(SKW.CanvasShow && SKW.CanvasShow.isStyleMode && SKW.CanvasShow.isStyleMode());
              const noteClick = !(SKW.app && SKW.app.nodeOpensDoc) || SKW.app.nodeOpensDoc(node);
              if (styleOnly || !noteClick) {
                if (SKW.app && SKW.app.selectNode) SKW.app.selectNode(node.id, { keepDoc: true });
                return;
              }
              if (SKW.Doc && SKW.Doc.openMediaBlock) SKW.Doc.openMediaBlock(node.id, fm.id);
            });
          }
        }
        const handle = card.querySelector('.node-handle');
        if (handle) handle.addEventListener('pointerdown', e => this.onHandlePointerDown(e, node));
        card.addEventListener('pointerdown', e => this.onNodePointerDown(e, node));
        if (isVNote) {
          card.addEventListener('dblclick', e => {
            if (e.target.closest('.node-actions, .node-handle, .node-xref, .node-media-in, .node-preview-media')) return;
            e.preventDefault();
            e.stopPropagation();
            if (SKW.CanvasShow && SKW.CanvasShow.isStyleMode && SKW.CanvasShow.isStyleMode()) return;
            if (SKW.FlowMap && SKW.FlowMap.openNoteEditor) SKW.FlowMap.openNoteEditor(node.id);
          });
        } else {
          // 双击显式打开右侧文档（点击只选中调样式，不自动弹；画布展示编辑模式下仍不弹）
          card.addEventListener('dblclick', e => {
            if (e.target.closest('.node-actions, .node-handle, .node-xref, .node-media-in, .node-preview-media')) return;
            e.preventDefault();
            e.stopPropagation();
            if (SKW.CanvasShow && SKW.CanvasShow.isStyleMode && SKW.CanvasShow.isStyleMode()) return;
            if (SKW.app && SKW.app.selectNode) SKW.app.selectNode(node.id);
          });
        }
        layer.appendChild(card);
        if (NM) NM.attach(card, node, g);
        if (SKW.NodeStyle) SKW.NodeStyle.applyCard(card, node);
        // 节点内视频预览/播放（与右侧文档面板视频双向同步，按媒体块 id 匹配）
        if (SKW.NodeVideo) SKW.NodeVideo.mount(card, node, g);
      });
      // 画布自由媒体（悬浮在 Flow 画布上的图片/GIF/视频，随 #world 平移缩放）
      if (SKW.NodeMedia && SKW.NodeMedia.renderFree) SKW.NodeMedia.renderFree(layer);
    },

    // drag-to-delete drop target (bottom-centre pill, shown only while dragging)
    trashEl() {
      if (this._trash) return this._trash;
      const t = document.createElement('div');
      t.className = 'canvas-trash';
      t.textContent = '拖到这里删除';
      (this.els.canvasArea || this.els.viewport).appendChild(t);
      this._trash = t;
      return t;
    },
    showTrash(on) {
      const t = this.trashEl();
      t.classList.toggle('show', !!on);
      if (!on) t.classList.remove('hot');
    },
    overTrash(clientX, clientY) {
      const t = this._trash;
      if (!t || !t.classList.contains('show')) return false;
      const r = t.getBoundingClientRect();
      const pad = 10;
      const hot = clientX >= r.left - pad && clientX <= r.right + pad && clientY >= r.top - pad && clientY <= r.bottom + pad;
      t.classList.toggle('hot', hot);
      return hot;
    },

    onNodePointerDown(e, node) {
      if (e.button !== 0) return;
      if (e.target.closest && e.target.closest('.node-handle')) return;
      // 覆盖模式：方块内拖动 = 移动覆盖媒体（Alt+拖动仍是移动节点），交给 SKW.NodeMedia 处理
      if (!this.connectMode && SKW.NodeMedia && SKW.NodeMedia.intercepts(node, e)) return;
      e.preventDefault();
      if (this.connectMode) {
        this.handleConnectClick(node.id);
        return;
      }
      const state = SKW.Store.state;
      const app = SKW.app;
      // shift-click toggles multi selection
      if (e.shiftKey) {
        app.toggleMulti(node.id);
        return;
      }
      // moving a node that is part of a multi-selection moves the whole selection
      let moving = [node];
      if ((app.selectedIds || []).length > 1 && app.selectedIds.indexOf(node.id) >= 0) {
        moving = app.selectedIds.map(id => state.nodes.find(n => n.id === id)).filter(Boolean);
      }
      const start = { x: e.clientX, y: e.clientY, moved: false };
      const items = moving.map(n => ({ node: n, sx: n.map.x, sy: n.map.y, el: this.els.nodes.querySelector('.node-card[data-node-id="' + n.id + '"]') }));
      // frame-group snapshots before the drag: dropping a card outside its frame detaches it (map.groupId = null)
      const frameSnaps = moving.filter(n => n.map.groupId).map(n => {
        const grp = (state.groups || []).find(g => g.id === n.map.groupId && g.kind !== 'lane' && g.kind !== 'zone');
        return grp ? { node: n, groupId: n.map.groupId, rect: this.groupRect(grp, state) } : null;
      }).filter(Boolean);
      const onMove = ev => {
        const dx = (ev.clientX - start.x) / this.view.k;
        const dy = (ev.clientY - start.y) / this.view.k;
        if (Math.abs(ev.clientX - start.x) + Math.abs(ev.clientY - start.y) > 4) start.moved = true;
        items.forEach(item => {
          item.node.map.x = Math.round((item.sx + dx) * 10) / 10;
          item.node.map.y = Math.round((item.sy + dy) * 10) / 10;
          if (item.el) { item.el.style.left = item.node.map.x + 'px'; item.el.style.top = item.node.map.y + 'px'; }
        });
        if (start.moved) { this.showTrash(true); this.overTrash(ev.clientX, ev.clientY); }
        this.renderGroupsKeep();
        this.renderLinks();
      };
      const onUp = ev => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (!start.moved) {
          // 点击解耦：画布展示 / 风格设定模式下，或非笔记节点（代码流程 / 容器布局 / 自由图形 / 画布文本等）：
          // 只选中调样式，不打开 / 不覆盖右侧文档；只有笔记节点点击才自动展开右侧（双击 / 右键文档显式打开照常）
          const styleOnly = !!(SKW.CanvasShow && SKW.CanvasShow.isStyleMode && SKW.CanvasShow.isStyleMode());
          const noteClick = !(app && app.nodeOpensDoc) || app.nodeOpensDoc(node);
          const keepDoc = styleOnly || !noteClick;
          if ((app.selectedIds || []).length > 1 && app.selectedIds.indexOf(node.id) >= 0) {
            // keep multi selection, just make this node primary for the doc panel
            app.selectedNodeId = node.id;
            if (!keepDoc) SKW.Doc.render();
            this.renderNodes();
          } else app.selectNode(node.id, keepDoc ? { keepDoc: true } : undefined);
          return;
        }
        const dropDelete = this.overTrash(ev.clientX, ev.clientY);
        this.showTrash(false);
        if (dropDelete) {
          SKW.app.deleteNodes(items.map(i => i.node.id));
          return;
        }
        // dragged out of its 分组框? detach from the frame group
        let detached = 0;
        frameSnaps.forEach(s => {
          if (!s.rect || s.node.map.groupId !== s.groupId) return;
          const g = SKW.FlowMap.geom(s.node);
          const cx = g.x + g.w / 2, cy = g.y + g.h / 2;
          const r = s.rect, m = 12;
          const inside = cx >= r.x - m && cx <= r.x + r.w + m && cy >= r.y - m && cy <= r.y + r.h + m;
          if (!inside) { s.node.map.groupId = null; detached++; }
        });
        if (detached) { this.pruneEmptyFrames(); this.renderGroups(); }
        app.persist();
        SKW.app.toast(detached ? '已移出分组（拖出分组框即脱离）' : (items.length > 1 ? '已移动 ' + items.length + ' 个节点' : '节点已移动'));
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },

    // Shift+drag marquee box-select over nodes
    startBoxSelect(e) {
      const vp = this.els.viewport;
      const rect = vp.getBoundingClientRect();
      const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
      const box = document.createElement('div');
      box.className = 'marquee';
      box.style.left = sx + 'px'; box.style.top = sy + 'px';
      vp.appendChild(box);
      const onMove = ev => {
        const cx = ev.clientX - rect.left, cy = ev.clientY - rect.top;
        const x = Math.min(sx, cx), y = Math.min(sy, cy);
        box.style.left = x + 'px'; box.style.top = y + 'px';
        box.style.width = Math.abs(cx - sx) + 'px'; box.style.height = Math.abs(cy - sy) + 'px';
      };
      const onUp = ev => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        const cx = ev.clientX - rect.left, cy = ev.clientY - rect.top;
        const x1 = Math.min(sx, cx), y1 = Math.min(sy, cy), x2 = Math.max(sx, cx), y2 = Math.max(sy, cy);
        box.remove();
        if (x2 - x1 < 6 && y2 - y1 < 6) return;
        const w1 = { x: (x1 - this.view.x) / this.view.k, y: (y1 - this.view.y) / this.view.k };
        const w2 = { x: (x2 - this.view.x) / this.view.k, y: (y2 - this.view.y) / this.view.k };
        const ids = SKW.Store.state.nodes.filter(n => {
          const g = SKW.FlowMap.geom(n);
          const cxw = g.x + g.w / 2, cyw = g.y + g.h / 2;
          return cxw >= w1.x && cxw <= w2.x && cyw >= w1.y && cyw <= w2.y;
        }).map(n => n.id);
        SKW.app.setMultiSelection(ids);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },

    handleConnectClick(nodeId) {
      if (!this.connectFrom) {
        this.connectFrom = nodeId;
        this.renderNodes();
        this.els.connectHint.textContent = '连线模式：已选起点，再点击终点节点（Esc 取消）';
        return;
      }
      if (this.connectFrom === nodeId) { this.connectFrom = null; this.renderNodes(); return; }
      this.createLink(this.connectFrom, nodeId);
      this.connectFrom = null;
      this.setConnectMode(false);
      this.els.connectHint.textContent = '连线模式：点击起点节点，再点击终点节点（Esc 取消）';
    },

    createLink(from, to, label, props) {
      const st = SKW.Store.state;
      if (from === to) return;
      const spaces = st.workspaces || [{ id: st.activeWorkspaceId, nodes: st.nodes, links: st.links }];
      const wsOf = id => spaces.find(w => (w.nodes || []).some(n => n.id === id)) || null;
      const fromWs = wsOf(from), toWs = wsOf(to);
      if (!fromWs || !toWs) { SKW.app.toast('找不到节点'); return; }
      const owned = fromWs;                       // 连线存在 from 所在的 Flow 里
      const cross = fromWs !== toWs;              // 跨文件连线
      const ownLinks = owned.links || (owned.links = []);
      if (ownLinks.some(l => (l.from === from && l.to === to) || (l.from === to && l.to === from))) {
        SKW.app.toast('这两个节点之间已有连线');
        return;
      }
      const local = owned.id === st.activeWorkspaceId || (!spaces[0].id && owned.nodes === st.nodes);
      const flowMode = SKW.FlowMap.mode() === 'flow';
      const prefs = (SKW.FlowMap && SKW.FlowMap.edgePrefs) ? SKW.FlowMap.edgePrefs() : {};
      const link = Object.assign({
        id: U.uid('l'), from, to, label: label || '',
        kind: flowMode && !cross ? 'flow' : 'assoc',
        route: prefs.route || (flowMode && !cross ? 'ortho' : 'curve'),
        arrow: prefs.arrow || 'end'
      }, props || {});
      link.cross = cross;
      if (SKW.EdgeArrows && SKW.EdgeArrows.applyDefaultNew) SKW.EdgeArrows.applyDefaultNew(link);
      ownLinks.push(link);
      const flow = SKW.FlowMap.activeFlow();
      if (!cross && local && flow && flow.nodeIds.indexOf(from) >= 0 && flow.nodeIds.indexOf(to) >= 0) {
        if (SKW.FlowView) SKW.FlowView.syncLinks(flow);
      }
      SKW.app.persist();
      if (local) { this.renderLinks(); this.renderNodes(); }
      if (!cross && flow && SKW.FlowView) SKW.FlowView.render(flow);
      if (cross) {
        SKW.app.toast('已建立跨文件连线：' + (owned.name || 'Flow') + ' ⇄ ' + (toWs.name || 'Flow') + '（卡片上的 ⇄ 标签可跳转）', 4000);
      } else {
        SKW.app.toast('已创建连线（点击连线可改标签 / 关系 / 线型）');
      }
    },

    onHandlePointerDown(e, node) {
      e.stopPropagation();
      e.preventDefault();
      if (e.button !== 0) return;
      const svg = this.els.links;
      const temp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      temp.setAttribute('class', 'temp-link');
      temp.setAttribute('stroke-width', (1.8 / this.view.k).toFixed(3));
      const g = SKW.FlowMap.geom(node);
      const sx = g.x + g.w;
      const sy = g.y + g.h / 2;
      svg.appendChild(temp);
      const onMove = ev => {
        const p = this.screenToWorld(ev.clientX, ev.clientY);
        const tx = p.x, ty = p.y;
        const off = Math.max(40, Math.abs(tx - sx) * 0.4);
        temp.setAttribute('d', `M ${sx} ${sy} C ${sx + off} ${sy}, ${tx - off} ${ty}, ${tx} ${ty}`);
      };
      const onUp = ev => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        temp.remove();
        const el = document.elementFromPoint(ev.clientX, ev.clientY);
        const targetCard = el && el.closest ? el.closest('.node-card') : null;
        if (targetCard && targetCard.dataset.nodeId && targetCard.dataset.nodeId !== node.id) {
          this.createLink(node.id, targetCard.dataset.nodeId);
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },

    groupRect(group, state) {
      if (group.kind === 'lane' || group.kind === 'zone') {
        return { x: group.x, y: group.y, w: group.w, h: group.h };
      }
      const members = (state ? state.nodes : SKW.Store.state.nodes).filter(n => n.map.groupId === group.id);
      if (!members.length) return null;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      members.forEach(n => {
        const g = SKW.FlowMap.geom(n);
        minX = Math.min(minX, g.x); minY = Math.min(minY, g.y);
        maxX = Math.max(maxX, g.x + g.w); maxY = Math.max(maxY, g.y + g.h);
      });
      return { x: minX - 30, y: minY - 34, w: (maxX - minX) + 60, h: (maxY - minY) + 64 };
    },

    // drop 分组框 entries that no longer contain any member card (invisible leftovers in state)
    pruneEmptyFrames() {
      const st = SKW.Store.state;
      const gs = st.groups || [];
      for (let i = gs.length - 1; i >= 0; i--) {
        const g = gs[i];
        if (g.kind === 'lane' || g.kind === 'zone') continue;
        if (!(st.nodes || []).some(n => n.map && n.map.groupId === g.id)) gs.splice(i, 1);
      }
    },

    deleteGroup(groupId) {
      const st = SKW.Store.state;
      const g = (st.groups || []).find(x => x.id === groupId);
      if (!g) return;
      // mutate in place: state.groups is an alias of the active workspace's groups array
      for (let i = st.groups.length - 1; i >= 0; i--) if (st.groups[i].id === groupId) st.groups.splice(i, 1);
      if (g.kind !== 'lane' && g.kind !== 'zone') {
        // frame group: release member cards so no stale groupId lingers
        (st.nodes || []).forEach(n => { if (n.map && n.map.groupId === groupId) n.map.groupId = null; });
      }
      SKW.app.persist();
      this.renderGroups();
      this.renderNodes();
      if (SKW.app && SKW.app.toast) SKW.app.toast('已删除「' + (g.name || '分组') + '」');
    },

    renderGroups() {
      const state = SKW.Store.state;
      const layer = this.els.groups;
      layer.innerHTML = '';
      state.groups.forEach(group => {
        const r = this.groupRect(group, state);
        if (!r) return;
        // 聚焦某张流程图时：不含该流程节点的分区/泳道不渲染，避免两张图堆在一个画布上
        if (this.flowIds && this.flowIds.size) {
          const inside = state.nodes.some(n => {
            if (!this.flowIds.has(n.id)) return false;
            const g = SKW.FlowMap.geom(n);
            const cx = g.x + g.w / 2, cy = g.y + g.h / 2;
            return cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h;
          });
          if (!inside) return;
        }
        const kind = group.kind === 'lane' || group.kind === 'zone' ? group.kind : 'frame';
        const box = document.createElement('div');
        box.className = 'group-box kind-' + kind;
        box.dataset.groupId = group.id;
        box.style.left = r.x + 'px';
        box.style.top = r.y + 'px';
        box.style.width = r.w + 'px';
        box.style.height = r.h + 'px';

        const label = document.createElement('div');
        label.className = 'group-label';
        label.textContent = (kind === 'lane' ? '▤ ' : kind === 'zone' ? '▢ ' : '') + group.name;
        label.title = kind === 'frame' ? '拖动移动分组 · 双击重命名' : '拖动移动' + (kind === 'lane' ? '泳道' : '分区') + '（含内部节点）· 双击重命名 · 右下角手柄改尺寸';
        label.addEventListener('pointerdown', e => this.onGroupPointerDown(e, group));
        label.addEventListener('dblclick', e => {
          e.stopPropagation(); e.preventDefault();
          this.startRenameGroup(group, label, box);
        });
        box.appendChild(label);

        // 删除按钮（分区 / 泳道 / 分组都能删）
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'group-del';
        del.title = '删除' + (kind === 'lane' ? '泳道' : kind === 'zone' ? '分区' : '分组');
        del.textContent = '×';
        del.addEventListener('pointerdown', e => e.stopPropagation());
        del.addEventListener('click', e => {
          e.stopPropagation(); e.preventDefault();
          this.deleteGroup(group.id);
        });
        box.appendChild(del);

        if (kind !== 'frame') {
          const handle = document.createElement('div');
          handle.className = 'group-handle';
          handle.title = '拖动改尺寸';
          handle.addEventListener('pointerdown', e => this.onGroupResize(e, group));
          box.appendChild(handle);
        }
        layer.appendChild(box);
      });
    },

    onGroupResize(e, group) {
      if (e.button !== 0) return;
      e.stopPropagation(); e.preventDefault();
      const start = { x: e.clientX, y: e.clientY, w: group.w, h: group.h };
      const onMove = ev => {
        const dx = (ev.clientX - start.x) / this.view.k;
        const dy = (ev.clientY - start.y) / this.view.k;
        group.w = Math.max(140, Math.round(start.w + dx));
        group.h = Math.max(90, Math.round(start.h + dy));
        this.renderGroupsKeep();
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        SKW.app.persist();
        SKW.app.toast('已调整尺寸 ' + Math.round(group.w) + ' × ' + Math.round(group.h));
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },

    onGroupPointerDown(e, group) {
      if (e.button !== 0) return;
      if (e.target.closest && e.target.closest('.group-input')) return;
      e.stopPropagation();
      e.preventDefault();
      const state = SKW.Store.state;
      const isBox = group.kind === 'lane' || group.kind === 'zone';
      let members;
      if (isBox) {
        // geometric containment: nodes whose center is inside the lane/zone move with it
        members = state.nodes.filter(n => {
          const g = SKW.FlowMap.geom(n);
          const cx = g.x + g.w / 2, cy = g.y + g.h / 2;
          return cx >= group.x && cx <= group.x + group.w && cy >= group.y && cy <= group.y + group.h;
        });
      } else {
        members = state.nodes.filter(n => n.map.groupId === group.id);
      }
      const start = {
        x: e.clientX, y: e.clientY, moved: false,
        gx: group.x, gy: group.y,
        nodes: members.map(n => ({ node: n, sx: n.map.x, sy: n.map.y }))
      };
      const onMove = ev => {
        const dx = (ev.clientX - start.x) / this.view.k;
        const dy = (ev.clientY - start.y) / this.view.k;
        if (Math.abs(ev.clientX - start.x) + Math.abs(ev.clientY - start.y) > 4) start.moved = true;
        if (!start.moved) return;
        if (isBox) {
          group.x = Math.round((start.gx + dx) * 10) / 10;
          group.y = Math.round((start.gy + dy) * 10) / 10;
        }
        start.nodes.forEach(item => {
          item.node.map.x = Math.round((item.sx + dx) * 10) / 10;
          item.node.map.y = Math.round((item.sy + dy) * 10) / 10;
          const card = this.els.nodes.querySelector('.node-card[data-node-id="' + item.node.id + '"]');
          if (card) { card.style.left = item.node.map.x + 'px'; card.style.top = item.node.map.y + 'px'; }
        });
        this.showTrash(true);
        this.overTrash(ev.clientX, ev.clientY);
        this.renderGroupsKeep();
        this.renderLinks();
      };
      const onUp = ev => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (!start.moved) {
          this.showTrash(false);
          // 泳道 / 分区容器：普通模式单击（未拖动）打开它自己的右侧文档；样式编辑模式不弹右侧
          const styleOnly = !!(SKW.CanvasShow && SKW.CanvasShow.isStyleMode && SKW.CanvasShow.isStyleMode());
          if (!styleOnly && isBox && SKW.app && SKW.app.selectNode) SKW.app.selectNode(group.id);
          return;
        }
        const dropDelete = this.overTrash(ev.clientX, ev.clientY);
        this.showTrash(false);
        if (dropDelete) { this.deleteGroup(group.id); return; }
        this.renderGroups(); SKW.app.persist(); SKW.app.toast(isBox ? (group.kind === 'lane' ? '泳道已移动' : '分区已移动') : '分组已移动');
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },

    // re-render group boxes without rebuilding the label under the pointer
    renderGroupsKeep() {
      const state = SKW.Store.state;
      this.els.groups.querySelectorAll('.group-box').forEach(box => {
        const gid = box.dataset.groupId;
        const group = state.groups.find(g => g.id === gid);
        if (!group) return;
        const r = this.groupRect(group, state);
        if (!r) return;
        box.style.left = r.x + 'px'; box.style.top = r.y + 'px';
        box.style.width = r.w + 'px'; box.style.height = r.h + 'px';
      });
    },

    startRenameGroup(group, labelEl, box) {
      labelEl.style.display = 'none';
      const input = document.createElement('input');
      input.className = 'group-input';
      input.value = group.name;
      input.addEventListener('pointerdown', e => e.stopPropagation());
      input.addEventListener('click', e => e.stopPropagation());
      const commit = save => {
        if (save) {
          const v = input.value.trim();
          if (v) group.name = v;
          SKW.app.persist();
        }
        input.remove();
        labelEl.style.display = '';
        if (save) this.renderAll();
      };
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); commit(true); }
        else if (e.key === 'Escape') { e.preventDefault(); commit(false); }
      });
      input.addEventListener('blur', () => commit(true));
      box.appendChild(input);
      input.focus();
      input.select();
    },

    refreshLink(id) {
      // 局部更新单条连线（颜色 / 粗细 / 箭头参数 / 标签样式），避免整图 innerHTML 重算造成调色卡顿
      if (!id) return this.renderLinks();
      const state = SKW.Store.state;
      const svg = this.els.links;
      const FM = SKW.FlowMap;
      if (!svg || !FM) return;
      let g = null;
      const gs = svg.querySelectorAll('g.edge[data-link-id]');
      for (let i = 0; i < gs.length; i++) { if (gs[i].dataset.linkId === id) { g = gs[i]; break; } }
      const link = (state.links || []).find(l => l.id === id);
      const a = link && state.nodes.find(n => n.id === link.from);
      const b = link && state.nodes.find(n => n.id === link.to);
      if (!link || !a || !b || !g) return this.renderLinks();
      const k = this.view.k || 1;
      const color = FM.edgeColor(link, a, b);
      const html = FM.edgeSVG(link, FM.geom(a), FM.geom(b), { k, selected: SKW.app.selectedLinkId === id, dim: false, color });
      g.insertAdjacentHTML('afterend', html);
      const ng = g.nextElementSibling;
      g.remove();
      if (!ng) return;
      const hit = ng.querySelector('.edge-hit');
      if (hit) {
        hit.addEventListener('pointerdown', e => { e.stopPropagation(); });
        hit.addEventListener('click', e => { e.stopPropagation(); FM.selectLink(hit.dataset.linkId); });
      }
      const pat = ng.querySelector('.edge-arrow-pattern[data-link-id]');
      if (pat) {
        pat.addEventListener('pointerdown', e => { e.stopPropagation(); });
        pat.addEventListener('click', e => { e.stopPropagation(); if (FM.selectLink) FM.selectLink(pat.dataset.linkId); });
      }
      if (FM.renderEdgeBar) FM.renderEdgeBar();
    },

    renderLinks() {
      // Links live inside #world (SVG is a child of #world), so coordinates are world coordinates
      // and pan/zoom transform applies automatically. Stroke/font sizes divide by k to stay screen-constant.
      const state = SKW.Store.state;
      const svg = this.els.links;
      const FM = SKW.FlowMap;
      const k = this.view.k || 1;
      const selId = SKW.app.selectedLinkId;
      const flowIds = this.flowIds;
      // 先算每条连线的生效颜色（跟随源/目标方块颜色、自定义固定色、默认蓝），再按颜色生成箭头 marker
      const colors = [];
      const edgeColors = new Map();
      state.links.forEach(link => {
        const a = state.nodes.find(n => n.id === link.from);
        const b = state.nodes.find(n => n.id === link.to);
        if (!a || !b) return;
        if (flowIds && !(flowIds.has(link.from) && flowIds.has(link.to))) return;
        const c = FM.edgeColor(link, a, b);
        edgeColors.set(link.id, c);
        if (colors.indexOf(c) < 0) colors.push(c);
      });
      let html = FM.defsSVG(k, colors);

      state.links.forEach(link => {
        const a = state.nodes.find(n => n.id === link.from);
        const b = state.nodes.find(n => n.id === link.to);
        if (!a || !b) return;
        // 聚焦某张流程图时：不属于该流程的连线直接不渲染（只看这一张图，不淡化堆叠）
        if (flowIds && !(flowIds.has(link.from) && flowIds.has(link.to))) return;
        const dim = false;
        const color = edgeColors.get(link.id) || FM.edgeColor(link, a, b);
        const mk = 'c' + colors.indexOf(color);
        html += FM.edgeSVG(link, FM.geom(a), FM.geom(b), { k, selected: selId === link.id, dim, color, mk });
      });
      svg.innerHTML = html;

      svg.querySelectorAll('.edge-hit').forEach(p => {
        p.addEventListener('pointerdown', e => { e.stopPropagation(); });
        p.addEventListener('click', e => {
          e.stopPropagation();
          FM.selectLink(p.dataset.linkId);
        });
      });
      svg.querySelectorAll('.edge-arrow-pattern[data-link-id]').forEach(g => {
        g.addEventListener('pointerdown', e => { e.stopPropagation(); });
        g.addEventListener('click', e => {
          e.stopPropagation();
          if (FM.selectLink) FM.selectLink(g.dataset.linkId);
        });
      });
      FM.renderEdgeBar();
      if (SKW.FreeShapes && SKW.FreeShapes.syncSelection) SKW.FreeShapes.syncSelection();
    }
  };
})();