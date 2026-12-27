// Flow view (right doc panel): shows a Flow item's explanation, steps and linked notes.
// Flow items live in Store.state.vault (kind === 'flow').
// v3 (Tau/Dim0): scheme tabs (multi-scheme topic), per-step flow type / shape, auto layout,
// flow-chart vs knowledge-map presentation mode, side-by-side scheme comparison.
(function () {
  const SKW = window.SKW;
  const U = SKW.U;
  const Store = SKW.Store;
  const LETTERS = 'ABCDEFGHIJKL';
  const T = s => (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;

  SKW.FlowView = {
    els: {},
    currentId: null,

    init() {
      this.els.host = document.getElementById('flow-content');
      const host = this.els.host;
      host.addEventListener('click', e => {
        const btn = e.target.closest('button[data-fact]');
        if (!btn) return;
        this.onAction(btn.dataset.fact, btn.dataset.id || null);
      });
      host.addEventListener('input', e => {
        const field = e.target.closest('[data-field]');
        if (!field) return;
        const flow = this.get();
        if (!flow) return;
        if (field.dataset.field === 'name') {
          const v = field.value.trim() || '未命名流程';
          flow.name = v;
          if (SKW.Tree) SKW.Tree.render();
        } else if (field.dataset.field === 'summary') {
          flow.summary = field.value;
        } else if (field.dataset.field === 'topic') {
          flow.topicName = field.value;
        }
        Store.scheduleSave();
      });
      host.addEventListener('change', e => {
        const sel = e.target.closest('select[data-flow-select]');
        if (sel && sel.value) {
          const flow = this.get();
          if (flow) this.addNode(flow, sel.value);
          sel.value = '';
          return;
        }
        const typeSel = e.target.closest('select[data-flow-type]');
        if (typeSel) {
          const node = this.nodeById(typeSel.dataset.id);
          if (!node) return;
          const v = typeSel.value;
          const FM = SKW.FlowMap;
          if (v === 'concept') { node.map.flowType = null; }
          else if (FM.FLOW_TYPES[v]) { node.map.flowType = v; node.map.shape = FM.FLOW_TYPES[v].shape; }
          SKW.app.persist();
          SKW.Canvas.renderAll();
          if (SKW.Doc) SKW.Doc.render();
          this.render(this.get());
          SKW.app.toast('节点「' + node.title + '」→ ' + (FM.FLOW_TYPES[v] ? FM.FLOW_TYPES[v].label : '概念'));
          return;
        }
        const shapeSel = e.target.closest('select[data-flow-shape]');
        if (shapeSel) {
          const node = this.nodeById(shapeSel.dataset.id);
          if (!node) return;
          node.map.shape = shapeSel.value;
          SKW.app.persist();
          SKW.Canvas.renderAll();
          this.render(this.get());
          SKW.app.toast('节点形状 → ' + (SKW.FlowMap.SHAPE_LABELS[node.map.shape] || node.map.shape));
        }
      });
    },

    get() {
      const id = this.currentId || SKW.app.selectedFlowId;
      if (!id) return null;
      const v = Store.state.vault;
      return v.items.find(i => i.id === id && i.kind === 'flow') || null;
    },

    nodeById(id) {
      return Store.state.nodes.find(n => n.id === id) || null;
    },

    siblings(flow) {
      if (!flow.topicId) return [flow];
      return Store.state.vault.items.filter(i => i.kind === 'flow' && i.topicId === flow.topicId);
    },

    syncLinks(flow) {
      const ids = new Set(flow.nodeIds);
      const links = (Store.state.links || []).filter(l => ids.has(l.from) && ids.has(l.to));
      flow.linkIds = links.map(l => l.id);
      return links;
    },

    render(flow) {
      this.currentId = flow ? flow.id : null;
      const host = this.els.host;
      if (!flow) { host.hidden = true; host.innerHTML = ''; return; }
      const state = Store.state;
      const FM = SKW.FlowMap;
      this.syncLinks(flow);
      const nodes = flow.nodeIds.map(id => this.nodeById(id)).filter(Boolean);
      const links = (state.links || []).filter(l => flow.linkIds.indexOf(l.id) >= 0);
      const candidates = state.nodes.filter(n => flow.nodeIds.indexOf(n.id) < 0);

      // ---- scheme bar (multi-scheme topic, Dim0-style parallel flows) ----
      const sibs = this.siblings(flow);
      let schemeHtml = '';
      if (sibs.length > 1 || flow.topicId) {
        schemeHtml = `<div class="scheme-bar">
          <div class="scheme-tabs">
            <span class="scheme-topic">主题 · ${U.esc(flow.topicName || '未命名主题')}</span>
            ${sibs.map(s => `<button type="button" class="scheme-tab${s.id === flow.id ? ' active' : ''}" data-fact="switchScheme" data-id="${U.esc(s.id)}" title="${U.esc(s.name)}">方案 ${U.esc(s.schemeLabel || '?')}</button>`).join('')}
          </div>
          <div class="scheme-acts">
            <button type="button" class="btn tiny" data-fact="newScheme" title="复制本方案为新的并列方案（节点与文档独立复制）">＋ 新方案</button>
            <button type="button" class="btn tiny" data-fact="compare" title="同主题方案并列对比">⇄ 对比</button>
          </div>
        </div>`;
      } else {
        schemeHtml = `<div class="scheme-bar scheme-bar-single">
          <span class="scheme-topic">多方案 Flow</span>
          <div class="scheme-acts"><button type="button" class="btn tiny" data-fact="newScheme" title="为同一主题创建第二个并列方案（可切换 / 对比）">＋ 新建并列方案</button></div>
        </div>`;
      }

      const typeOpts = Object.keys(FM.FLOW_TYPES).map(k => `<option value="${k}">${FM.FLOW_TYPES[k].label}</option>`).join('');
      const shapeOpts = Object.keys(FM.SHAPES).map(k => `<option value="${k}">${FM.SHAPE_LABELS[k] || k}</option>`).join('');

      const stepHtml = nodes.length ? nodes.map((n, i) => {
        const blocks = n.doc_blocks || [];
        const wc = blocks.filter(b => b.type === 'widget').length;
        const ftKey = n.map.flowType && FM.FLOW_TYPES[n.map.flowType] ? n.map.flowType : 'concept';
        const ft = FM.FLOW_TYPES[ftKey];
        const g = FM.geom(n);
        const shapecell = `<svg class="flow-step-shape" viewBox="0 0 ${g.w} ${g.h}" width="40" height="26" aria-hidden="true">${FM.SVG_SHAPES[g.shape]
          ? `<path d="${FM.shapePath(g.shape, g.w, g.h)}" fill="#fff" stroke="${ft.color}" stroke-width="4"/>`
          : `<rect x="4" y="4" width="${g.w - 8}" height="${g.h - 8}" rx="${g.shape === 'capsule' ? (g.h - 8) / 2 : (g.shape === 'circle' ? (g.w - 8) / 2 : 16)}" fill="#fff" stroke="${ft.color}" stroke-width="4"/>`}</svg>`;
        return `<li class="flow-step" data-node-id="${U.esc(n.id)}">
          <span class="flow-step-no" style="background:${ft.bg};color:${ft.color}">${i + 1}</span>
          <span class="flow-step-main">
            <span class="flow-step-title">${shapecell}${U.esc(n.title)}</span>
            <span class="flow-step-sub">${T(blocks.length + ' 块')} · ${wc ? T('● 可交互') + ' · ' + wc : T('○ 未完成')} · ⌁ ${FM.linkCount(n.id)}</span>
            <span class="flow-step-edit">
              <label>类型 <select data-flow-type data-id="${U.esc(n.id)}">${typeOpts}</select></label>
              <label>形状 <select data-flow-shape data-id="${U.esc(n.id)}">${shapeOpts}</select></label>
            </span>
            <span class="flow-step-acts">
              <button type="button" data-fact="up" data-id="${U.esc(n.id)}" title="上移" ${i === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" data-fact="down" data-id="${U.esc(n.id)}" title="下移" ${i === nodes.length - 1 ? 'disabled' : ''}>↓</button>
              <button type="button" data-fact="open" data-id="${U.esc(n.id)}">打开文档</button>
              <button type="button" data-fact="remove" data-id="${U.esc(n.id)}" class="danger" title="移出流程（不删除节点）">移出</button>
            </span>
          </span>
        </li>`;
      }).join('') : '<li class="flow-empty">这个流程还没有步骤。在下方选择节点加入，或在画布上选中节点后再新建流程。</li>';

      // apply current type/shape select values after innerHTML (options are shared strings)
      const linkHtml = links.length
        ? links.map(l => {
          const a = this.nodeById(l.from), b = this.nodeById(l.to);
          const kind = FM.LINK_KINDS[l.kind] || FM.LINK_KINDS.assoc;
          return `<li class="flow-link-item"><span class="flow-link-dot" style="background:${kind.color}"></span>${U.esc(a ? a.title : l.from)} <span class="flow-arrow">→</span> ${U.esc(b ? b.title : l.to)} <span class="flow-link-label">${U.esc(l.label || '')}</span><span class="flow-link-kind">${kind.label}${l.route ? ' · ' + (FM.ROUTES[l.route] || l.route) : ''}</span></li>`;
        }).join('')
        : '<li class="flow-empty">流程内的节点之间暂无连线（在画布从节点圆点拖到另一节点，或流程图模式自动连线）。</li>';

      const options = candidates.map(n => `<option value="${U.esc(n.id)}">${U.esc(n.title)}</option>`).join('');
      const isFlowMode = flow.mode === 'flow';
      const openCount = nodes.filter(n => (n.doc_blocks || []).length > 0).length;

      host.innerHTML = `
        <div class="flow-head">
          <div class="doc-head-top">
            <span class="eyebrow">流程视图 · FLOW${flow.schemeLabel ? ' · 方案 ' + U.esc(flow.schemeLabel) : ''}</span>
            <div class="doc-head-actions">
              <button type="button" class="btn tiny${isFlowMode ? ' active' : ''}" data-fact="mode" title="在流程图 / 自由知识地图之间切换">${isFlowMode ? '◆ 流程图模式' : '◌ 知识地图模式'}</button>
              <button type="button" class="btn tiny" data-fact="layout" title="按流程方向左→右自动排版">自动排版</button>
              <button type="button" class="btn tiny" data-fact="focus">聚焦画布</button>
              <button type="button" class="btn tiny danger" data-fact="delete">删除流程</button>
              <button type="button" class="btn tiny subtle" data-fact="close" title="关闭">×</button>
            </div>
          </div>
          <input class="doc-title flow-title-input" data-field="name" value="${U.esc(flow.name)}" placeholder="流程名称" autocomplete="off">
          <div class="doc-meta">${nodes.length} 个节点 · ${links.length} 条关联连线 · ${openCount} 个有文档 · ${T(isFlowMode ? '流程图模式（形状 + 分支标签 + 泳道）' : '自由知识地图模式')}</div>
        </div>
        <div class="flow-scroll">
          ${schemeHtml}
          <div class="flow-section">
            <div class="flow-section-title">流程说明</div>
            <textarea class="flow-summary" data-field="summary" rows="3" placeholder="写下这条流程的推理链 / 验收口径（自动保存）…">${U.esc(flow.summary || '')}</textarea>
          </div>
          <div class="flow-section">
            <div class="flow-section-title">步骤（点击左侧节点符号可聚焦画布；直接改类型 / 形状）</div>
            <ol class="flow-steps">${stepHtml}</ol>
            <div class="flow-add">
              <select data-flow-select aria-label="加入节点"><option value="">＋ 把画布节点加入流程…</option>${options}</select>
            </div>
          </div>
          <div class="flow-section">
            <div class="flow-section-title">关联连线（关系类型 / 线型在画布点连线修改）</div>
            <ul class="flow-links">${linkHtml}</ul>
          </div>
          <div class="flow-section">
            <div class="flow-section-title">对应文档</div>
            <div class="flow-docs">${nodes.map(n => `<button type="button" class="flow-doc-chip" data-fact="open" data-id="${U.esc(n.id)}">${U.esc(n.title)}</button>`).join('') || '<span class="flow-empty">暂无节点</span>'}</div>
          </div>
        </div>
        <div class="doc-foot flow-foot">流程与文件树 / 画布节点双向关联 · 本地自动保存</div>`;
      host.hidden = false;

      // set select values (shared option strings above, so values must be applied per node)
      nodes.forEach(n => {
        const ts = host.querySelector('select[data-flow-type][data-id="' + n.id + '"]');
        if (ts) ts.value = n.map.flowType && FM.FLOW_TYPES[n.map.flowType] ? n.map.flowType : 'concept';
        const ss = host.querySelector('select[data-flow-shape][data-id="' + n.id + '"]');
        if (ss) ss.value = FM.geom(n).shape;
      });
    },

    addNode(flow, nodeId) {
      if (flow.nodeIds.indexOf(nodeId) >= 0) return;
      flow.nodeIds.push(nodeId);
      // keep steps in link direction (from → to) when the canvas has arrows between them
      const ordered = Store.orderFlowNodes(flow.nodeIds, Store.state.links || []);
      if (ordered.length === flow.nodeIds.length) flow.nodeIds = ordered;
      this.syncLinks(flow);
      SKW.app.persist();
      this.render(flow);
      SKW.app.toast('已把节点加入流程');
      if (SKW.app.selectedFlowId === flow.id) SKW.Canvas.focusFlow(flow);
      if (SKW.Tree) SKW.Tree.render();
    },

    // Deep-clone the scheme: new flow + independent copies of its nodes (with docs) and inner links.
    newScheme(flow) {
      const state = Store.state;
      const FM = SKW.FlowMap;
      const items = state.vault.items;
      if (!flow.topicId) {
        flow.topicId = 'topic_' + flow.id;
        flow.topicName = flow.name;
        flow.schemeLabel = 'A';
      }
      const sibs = this.siblings(flow);
      const used = {};
      sibs.forEach(s => { if (s.schemeLabel) used[s.schemeLabel] = 1; });
      let label = '';
      for (let i = 0; i < LETTERS.length; i++) { if (!used[LETTERS[i]]) { label = LETTERS[i]; break; } }
      if (!label) label = 'N' + (sibs.length + 1);

      const originals = flow.nodeIds.map(id => this.nodeById(id)).filter(Boolean);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      originals.forEach(n => {
        const g = FM.geom(n);
        minX = Math.min(minX, g.x); minY = Math.min(minY, g.y);
        maxX = Math.max(maxX, g.x + g.w); maxY = Math.max(maxY, g.y + g.h);
      });
      const shiftX = (isFinite(minX) ? (maxX - minX) + 170 : 380);
      const shiftY = 0;
      const idMap = {};
      const newNodes = [];
      originals.forEach(n => {
        const copy = U.deepClone(n);
        copy.id = U.uid('node');
        copy.map.x = (n.map.x || 0) + shiftX;
        copy.map.y = (n.map.y || 0) + shiftY;
        copy.doc_blocks = (copy.doc_blocks || []).map(b => { b.id = U.uid('b'); return b; });
        idMap[n.id] = copy.id;
        state.nodes.push(copy);
        newNodes.push(copy);
        if (SKW.Tree) SKW.Tree.onNodeCreated(copy, {});
      });
      const newLinks = [];
      (state.links || []).forEach(l => {
        if (idMap[l.from] && idMap[l.to]) {
          const cl = U.deepClone(l);
          cl.id = U.uid('l');
          cl.from = idMap[l.from];
          cl.to = idMap[l.to];
          state.links.push(cl);
          newLinks.push(cl);
        }
      });
      const nf = {
        id: U.uid('fl'), kind: 'flow',
        name: (flow.topicName || flow.name) + ' · 方案 ' + label,
        parentId: flow.parentId || null,
        nodeIds: newNodes.map(n => n.id),
        linkIds: newLinks.map(l => l.id),
        summary: flow.summary || '',
        mode: flow.mode || 'flow',
        topicId: flow.topicId, topicName: flow.topicName || flow.name, schemeLabel: label
      };
      items.push(nf);
      if (state.vault.expanded) state.vault.expanded[nf.parentId] = true;
      SKW.app.persist();
      if (SKW.Tree) SKW.Tree.render();
      SKW.app.openFlow(nf.id, false);
      SKW.app.toast('已创建并列方案 ' + label + '：复制 ' + newNodes.length + ' 个节点 / ' + newLinks.length + ' 条连线（原方案保留）');
    },

    onAction(fact, nodeId) {
      const flow = this.get();
      if (!flow) return;
      const FM = SKW.FlowMap;
      if (fact === 'close') { SKW.app.closeFlow(); return; }
      if (fact === 'focus') { SKW.app.openFlow(flow.id, true); return; }
      if (fact === 'delete') { if (SKW.Tree) SKW.Tree.deleteItem(flow.id); return; }
      if (fact === 'mode') {
        flow.mode = flow.mode === 'flow' ? 'map' : 'flow';
        Store.state.settings = Store.state.settings || {};
        Store.state.settings.canvasMode = flow.mode;
        FM.renderDock();
        FM.syncModeButtons();
        SKW.app.persist();
        this.render(flow);
        SKW.app.toast(flow.mode === 'flow' ? '「' + flow.name + '」已切换为流程图模式' : '「' + flow.name + '」已切换为自由知识地图模式');
        return;
      }
      if (fact === 'layout') {
        const n = FM.autoLayout(flow);
        SKW.app.persist();
        SKW.Canvas.focusFlow(flow);
        this.render(flow);
        SKW.app.toast('已按流程方向自动排版 ' + n + ' 个节点（左 → 右分层）');
        return;
      }
      if (fact === 'newScheme') { this.newScheme(flow); return; }
      if (fact === 'compare') { FM.openCompare(flow.topicId); return; }
      if (fact === 'switchScheme') {
        FM.closeCompare();
        SKW.app.openFlow(nodeId, true);
        return;
      }
      const idx = flow.nodeIds.indexOf(nodeId);
      if (idx < 0) return;
      if (fact === 'open') { SKW.app.selectNode(nodeId); return; }
      if (fact === 'remove') {
        flow.nodeIds.splice(idx, 1);
        this.syncLinks(flow);
        SKW.app.persist();
        this.render(flow);
        SKW.app.toast('已移出流程（节点仍保留在画布）');
        if (SKW.Tree) SKW.Tree.render();
        SKW.Canvas.focusFlow(flow);
        return;
      }
      if (fact === 'up' && idx > 0) {
        const t = flow.nodeIds[idx - 1]; flow.nodeIds[idx - 1] = flow.nodeIds[idx]; flow.nodeIds[idx] = t;
      } else if (fact === 'down' && idx < flow.nodeIds.length - 1) {
        const t = flow.nodeIds[idx + 1]; flow.nodeIds[idx + 1] = flow.nodeIds[idx]; flow.nodeIds[idx] = t;
      } else return;
      SKW.app.persist();
      this.render(flow);
    }
  };
})();
