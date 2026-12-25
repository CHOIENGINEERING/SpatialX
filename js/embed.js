// js/embed.js — SKW.Embed：文档面板的「嵌入块」渲染器（只读 SKW.Store.state，不改状态、不启动任何 IO）
// 块字段（make* 返回可序列化对象，不带 id，由父模块添加后 push 进 node.doc_blocks）：
//   { type:'flowembed', flowId, title, caption, nodeIds?:string[] }
//       flowId → state.vault.items 里 kind==='flow' 的条目；nodeIds 非空数组 = 局部流程（画布节点子集），优先于 flowId
//   { type:'minichart', kind:'cluster'|'composition', title, note }
//       cluster = 聚类知识图谱缩略图 SVG（文件夹 > 画布分组 > 未分组）；composition = 全部节点 doc_blocks 的块类型条形图
// API：
//   SKW.Embed.makeFlowEmbedBlock(flowId, opts{nodeIds,title,caption})   → 块对象
//   SKW.Embed.makeChartBlock(kind, opts{title,note})                    → 块对象
//   SKW.Embed.renderFlowEmbed(block, host, opts{onChange,onOpenFlow(id),onPickFlow(id)}) → destroy()
//   SKW.Embed.renderMiniChart(block, host, opts{onChange,onOpenGraph()})                 → destroy()
//   SKW.Embed.describe(block) → 一行中文摘要
// DOM class 一律 embed- 前缀：embed-card/embed-head/embed-title/embed-badge/embed-body/embed-legend/embed-actions/
//   embed-flow-select/embed-bar-row/embed-bar-label/embed-bar-track/embed-bar-fill/embed-bar-val（+ embed-meta/embed-btn/...）
// ---------------------------------------------------------------------------
(function () {
  const SKW = window.SKW = window.SKW || {};
  const PALETTE = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444', '#06B6D4', '#EC4899', '#84CC16'];
  const NONE_COLOR = '#94A3B8', TEXT = 'var(--text, #111827)', MUTED = 'var(--muted, #6B7280)';
  const COMP_KINDS = [['paragraph', '段落'], ['heading', '标题'], ['formula', '公式'], ['code', '代码'], ['media', '图片媒体'],
    ['widget', '滑块'], ['viz', '交互卡片'], ['table', '表格'], ['quote', '引用'], ['flowembed', '流程图嵌入']];
  const SVG_W = 480, SVG_H = 150, MAX_CLUSTERS = 8, GOLDEN = 2.3999632297;

  // ---------- tiny utils ----------
  function esc(s) {
    if (SKW.U && typeof SKW.U.esc === 'function') return SKW.U.esc(s == null ? '' : s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function short(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; }
  function stateOf() { return (SKW.Store && SKW.Store.state) || {}; }
  function nodesOf() { const s = stateOf(); return Array.isArray(s.nodes) ? s.nodes : []; }
  function linksOf() { const s = stateOf(); return Array.isArray(s.links) ? s.links : []; }
  function flowItems() {
    const v = stateOf().vault, items = v && Array.isArray(v.items) ? v.items : [];
    return items.filter(it => it && it.kind === 'flow');
  }
  function findFlow(id) { return id ? (flowItems().find(it => it.id === id) || null) : null; }
  function linkCountOf(flow) {
    const set = new Set(flow.nodeIds || []);
    return linksOf().filter(l => l && set.has(l.from) && set.has(l.to)).length;
  }

  // ---------- flowembed data ----------
  // 返回 { local, flow:{id,title,nodeIds,linkIds}|null, flowId }
  function resolveFlow(block) {
    const nodes = nodesOf();
    const has = id => nodes.some(n => n && n.id === id);
    if (Array.isArray(block.nodeIds) && block.nodeIds.length) {
      const ids = [], seen = new Set();
      block.nodeIds.forEach(id => { if (!seen.has(id) && has(id)) { seen.add(id); ids.push(id); } });
      if (!ids.length) return { local: true, flow: null, flowId: null };
      const linkIds = linksOf().filter(l => l && seen.has(l.from) && seen.has(l.to)).map(l => l.id);
      return { local: true, flow: { id: 'local', title: block.title || '局部流程', nodeIds: ids, linkIds }, flowId: null };
    }
    const f = findFlow(block.flowId);
    if (!f) return { local: false, flow: null, flowId: block.flowId || null };
    const ids = (Array.isArray(f.nodeIds) ? f.nodeIds : []).filter(has);
    if (!ids.length) return { local: false, flow: null, flowId: f.id };
    return { local: false, flow: { id: f.id, title: f.name || '未命名流程', nodeIds: ids, linkIds: Array.isArray(f.linkIds) ? f.linkIds.slice() : [] }, flowId: f.id };
  }
  function flowTitle(block, res) {
    if (block.title) return block.title;
    if (res.flow) return res.flow.title;
    return res.local ? '局部流程' : (res.flowId ? '已删除的流程' : '流程图');
  }

  // ---------- DOM helpers ----------
  function mk(tag, cls) { const e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function mkMsg(text) { const d = mk('div', 'embed-msg'); d.textContent = text; return d; }
  function mkBtn(text, onClick, tip) {
    const b = mk('button', 'embed-btn'); b.type = 'button'; b.textContent = text;
    if (tip) b.title = tip;
    b.addEventListener('click', e => { if (e && e.preventDefault) e.preventDefault(); try { onClick(); } catch (err) { /* parent handler */ } });
    return b;
  }
  function makeHead(title, badgeText) {
    const head = mk('div', 'embed-head'), main = mk('div', 'embed-head-main');
    const t = mk('span', 'embed-title'); t.textContent = title;
    const bg = mk('span', 'embed-badge'); bg.textContent = badgeText;
    main.append(t, bg);
    const actions = mk('div', 'embed-actions');
    head.append(main, actions);
    return { head, main, actions };
  }
  function mount(host, card) { if (!host) return; try { host.innerHTML = ''; host.appendChild(card); } catch (e) { /* detached host */ } }
  function makeDestroy(host, card) {
    let done = false;
    return function destroy() {
      if (done) return; done = true;
      try { if (host) host.innerHTML = ''; else if (card && card.parentNode) card.parentNode.removeChild(card); } catch (e) { /* ignore */ }
    };
  }

  // ---------- clustering (independent of SKW.GraphView internals) ----------
  function topFolderName(parentId, byId) {
    let cur = parentId, name = '', guard = 0;
    const seen = new Set();
    while (cur && guard++ < 40 && !seen.has(cur)) {
      seen.add(cur);
      const it = byId[cur];
      if (!it) break;
      if (it.kind === 'folder' && it.name) name = it.name;
      cur = it.parentId;
    }
    return name;
  }

  // 返回 { clusters:[{key,label,color,nodeIds,cx,cy,r,dotR,dots{}}], links:[], labelY, cell } | null
  function clusterData() {
    const nodes = nodesOf();
    if (!nodes.length) return null;
    const st = stateOf();
    const items = (st.vault && st.vault.items) || [], groups = st.groups || [];
    const byId = {}, noteByNode = {};
    items.forEach(it => {
      if (!it) return;
      if (it.id) byId[it.id] = it;
      if ((it.kind === 'note' || it.kind === 'project') && it.nodeId && !noteByNode[it.nodeId]) noteByNode[it.nodeId] = it;
    });
    const cmap = new Map();
    nodes.forEach(n => {
      if (!n || !n.id) return;
      let key = 'none', label = '未分组';
      const it = noteByNode[n.id];
      const top = it ? topFolderName(it.parentId, byId) : '';
      if (top) { key = 'dir:' + top; label = top; }
      else {
        const gid = n.map && n.map.groupId;
        const g = gid ? groups.find(x => x && x.id === gid) : null;
        if (g) { key = 'grp:' + g.id; label = g.name || '群组'; }
      }
      if (!cmap.has(key)) cmap.set(key, { key, label, color: NONE_COLOR, nodeIds: [] });
      cmap.get(key).nodeIds.push(n.id);
    });
    let clusters = [...cmap.values()];
    clusters.sort((a, b) => b.nodeIds.length - a.nodeIds.length || String(a.label).localeCompare(String(b.label), 'zh'));
    if (clusters.length > MAX_CLUSTERS) {
      const merged = { key: 'other', label: '其他', color: NONE_COLOR, nodeIds: [] };
      clusters.slice(MAX_CLUSTERS - 1).forEach(c => { merged.nodeIds = merged.nodeIds.concat(c.nodeIds); });
      clusters = clusters.slice(0, MAX_CLUSTERS - 1).concat([merged]);
    }
    let ci = 0;
    clusters.forEach(c => { c.color = (c.key === 'none' || c.key === 'other') ? NONE_COLOR : PALETTE[(ci++) % PALETTE.length]; });
    const cell = SVG_W / clusters.length, rCap = Math.min(46, cell * 0.42);
    clusters.forEach((c, i) => {
      const cnt = c.nodeIds.length;
      c.cx = cell * (i + 0.5); c.cy = 62;
      c.r = Math.max(8, Math.min(rCap, 14 + 5 * Math.sqrt(cnt)));
      c.dots = {};
      const inner = Math.max(1, c.r - 5);
      c.nodeIds.forEach((id, k) => {
        const rad = cnt === 1 ? 0 : inner * Math.sqrt((k + 0.5) / cnt) * 0.96, ang = k * GOLDEN;
        c.dots[id] = { x: c.cx + rad * Math.cos(ang), y: c.cy + rad * Math.sin(ang) };
      });
      c.dotR = Math.max(1.1, Math.min(2.8, inner * 0.55 / Math.sqrt(Math.max(1, cnt))));
    });
    const cl = {};
    clusters.forEach(c => c.nodeIds.forEach(id => { cl[id] = c; }));
    const links = linksOf().filter(l => l && l.from !== l.to && cl[l.from] && cl[l.from] === cl[l.to]);
    const labelY = Math.min(SVG_H - 8, Math.max.apply(null, clusters.map(c => c.cy + c.r)) + 14);
    return { clusters, links, labelY, cell };
  }

  function buildCluster(body, opts) {
    const d = clusterData();
    if (!d) { body.appendChild(mkMsg('暂无可聚类的节点')); return 0; }
    const titles = {};
    nodesOf().forEach(n => { if (n && n.id) titles[n.id] = n.title || '未命名'; });
    const dots = {};
    d.clusters.forEach(c => c.nodeIds.forEach(id => { dots[id] = { p: c.dots[id], c }; }));
    let s = `<svg class="embed-cluster-svg" viewBox="0 0 ${SVG_W} ${SVG_H}" preserveAspectRatio="xMidYMid meet" width="100%" height="${SVG_H}" role="img" aria-label="聚类知识图谱缩略图" style="display:block;width:100%;height:${SVG_H}px">`;
    d.clusters.forEach(c => {
      s += `<circle cx="${c.cx.toFixed(1)}" cy="${c.cy.toFixed(1)}" r="${c.r.toFixed(1)}" fill="${c.color}" fill-opacity="0.16" stroke="${c.color}" stroke-width="1.6" data-ck="${esc(c.key)}" style="cursor:pointer"><title>${esc(c.label)} · ${c.nodeIds.length} 节点</title></circle>`;
    });
    d.links.forEach(l => {
      const a = dots[l.from], b = dots[l.to];
      if (!a || !b) return;
      s += `<line x1="${a.p.x.toFixed(1)}" y1="${a.p.y.toFixed(1)}" x2="${b.p.x.toFixed(1)}" y2="${b.p.y.toFixed(1)}" stroke="${a.c.color}" stroke-opacity="0.55" stroke-width="1"/>`;
    });
    d.clusters.forEach(c => c.nodeIds.forEach(id => {
      const p = c.dots[id];
      s += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${c.dotR.toFixed(1)}" fill="${c.color}" data-ck="${esc(c.key)}" style="cursor:pointer"><title>${esc(titles[id] || id)}</title></circle>`;
    }));
    const fs = 10.5, maxChars = Math.max(3, Math.floor(d.cell / fs));
    d.clusters.forEach(c => {
      s += `<text x="${c.cx.toFixed(1)}" y="${d.labelY.toFixed(1)}" text-anchor="middle" font-size="${fs}" fill="${TEXT}">${esc(short(c.label, maxChars))}</text>`;
    });
    s += '</svg>';
    const svgBox = mk('div', 'embed-cluster-svg-box');
    svgBox.innerHTML = s;
    svgBox.addEventListener('click', e => {
      const t = e.target, hit = t && t.closest ? (t.closest('[data-ck]') || t.closest('svg')) : null;
      if (hit && typeof opts.onOpenGraph === 'function') opts.onOpenGraph();
    });
    body.appendChild(svgBox);
    const legend = mk('div', 'embed-legend');
    d.clusters.forEach(c => {
      const it = mk('span', 'embed-legend-item');
      const dot = mk('i', 'embed-dot'); dot.style.background = c.color;
      const nm = mk('span', 'embed-legend-name'); nm.textContent = short(c.label, 14); nm.style.color = TEXT;
      const nb = mk('b', 'embed-legend-num'); nb.textContent = String(c.nodeIds.length); nb.style.color = MUTED;
      it.append(dot, nm, nb);
      legend.appendChild(it);
    });
    body.appendChild(legend);
    return d.clusters.length;
  }

  // ---------- composition (block-type bar chart) ----------
  function compositionStats() {
    const nodes = nodesOf(), counts = {};
    COMP_KINDS.forEach(k => { counts[k[0]] = 0; });
    let total = 0;
    nodes.forEach(n => {
      const blocks = n && Array.isArray(n.doc_blocks) ? n.doc_blocks : [];
      blocks.forEach(b => {
        if (!b) return;
        let key = b.type;
        if (key === 'compare' || key === 'video') key = 'media';
        if (counts[key] === undefined) return;
        counts[key] += 1; total += 1;
      });
    });
    return { counts, total, nodeCount: nodes.length };
  }

  function buildComposition(body) {
    const st = compositionStats();
    const totalLine = mk('div', 'embed-total');
    totalLine.textContent = '共 ' + st.total + ' 个块 · ' + st.nodeCount + ' 个节点';
    totalLine.style.color = MUTED;
    body.appendChild(totalLine);
    if (!st.total) { body.appendChild(mkMsg('暂无内容块，先在节点文档里添加内容')); return 0; }
    let max = 1;
    COMP_KINDS.forEach(k => { max = Math.max(max, st.counts[k[0]]); });
    COMP_KINDS.forEach((k, i) => {
      const cnt = st.counts[k[0]];
      const row = mk('div', 'embed-bar-row');
      const lab = mk('span', 'embed-bar-label'); lab.textContent = k[1]; lab.style.color = TEXT;
      const track = mk('div', 'embed-bar-track');
      const fill = mk('div', 'embed-bar-fill');
      fill.style.width = (cnt ? Math.max(2, Math.round(cnt / max * 100)) : 0) + '%';
      fill.style.background = PALETTE[i % PALETTE.length];
      track.appendChild(fill);
      const val = mk('span', 'embed-bar-val'); val.textContent = String(cnt); val.style.color = MUTED;
      row.append(lab, track, val);
      body.appendChild(row);
    });
    return st.total;
  }

  // ---------- public API ----------
  SKW.Embed = {
    makeFlowEmbedBlock(flowId, opts) {
      opts = opts && typeof opts === 'object' ? opts : {};
      const f = flowId ? findFlow(flowId) : null;
      const ids = Array.isArray(opts.nodeIds) ? opts.nodeIds.filter(x => typeof x === 'string' && x) : [];
      const b = { type: 'flowembed', flowId: flowId ? String(flowId) : '', title: '' };
      if (ids.length) b.nodeIds = ids.slice();
      const custom = opts.title != null && String(opts.title).trim() !== '' ? String(opts.title) : '';
      b.title = custom || (f ? (f.name || '流程图') : (ids.length ? '局部流程' : ''));
      b.caption = opts.caption != null ? String(opts.caption) : '';
      return b;
    },

    makeChartBlock(kind, opts) {
      opts = opts && typeof opts === 'object' ? opts : {};
      const k = kind === 'composition' ? 'composition' : 'cluster';
      const def = k === 'cluster' ? '聚类知识图谱 · 缩略图' : '块类型构成 · 图表';
      const t = opts.title != null && String(opts.title).trim() !== '' ? String(opts.title) : def;
      return { type: 'minichart', kind: k, title: t, note: opts.note != null ? String(opts.note) : '' };
    },

    renderFlowEmbed(block, host, opts) {
      opts = opts && typeof opts === 'object' ? opts : {};
      block = block && typeof block === 'object' ? block : {};
      const card = mk('div', 'embed-card flowembed');
      const res = resolveFlow(block), flow = res.flow;
      const h = makeHead(flowTitle(block, res), '流程图嵌入');
      const meta = mk('span', 'embed-meta');
      meta.textContent = flow ? (flow.nodeIds.length + ' 节点 · ' + linkCountOf(flow) + ' 连线') : '0 节点 · 0 连线';
      meta.style.color = MUTED;
      h.main.appendChild(meta);
      if (typeof opts.onPickFlow === 'function') {
        const sel = mk('select', 'embed-flow-select');
        sel.title = '切换嵌入的流程';
        const flows = flowItems();
        if (!flows.length) {
          const o = mk('option'); o.value = ''; o.textContent = '（暂无流程）'; sel.appendChild(o); sel.disabled = true;
        } else {
          if (!flows.some(f => f.id === block.flowId)) { const o = mk('option'); o.value = ''; o.textContent = '（选择流程…）'; sel.appendChild(o); }
          flows.forEach(f => {
            const o = mk('option'); o.value = f.id; o.textContent = f.name || '未命名流程';
            if (f.id === block.flowId) o.selected = true;
            sel.appendChild(o);
          });
        }
        sel.addEventListener('change', () => {
          const id = sel.value;
          if (id && typeof opts.onPickFlow === 'function') { try { opts.onPickFlow(id); } catch (e) { /* parent handler */ } }
        });
        h.actions.appendChild(sel);
      }
      if (typeof opts.onOpenFlow === 'function' && !res.local && res.flowId) {
        h.actions.appendChild(mkBtn('打开流程', () => opts.onOpenFlow(res.flowId), '在流程视图中打开该流程'));
      }
      card.appendChild(h.head);
      const body = mk('div', 'embed-body flowembed-svg');
      if (!flow) {
        body.appendChild(mkMsg('该流程已被删除或暂无节点'));
      } else {
        try {
          const html = SKW.FlowMap && typeof SKW.FlowMap.diagramSVG === 'function' ? SKW.FlowMap.diagramSVG(flow) : '';
          if (html) body.innerHTML = html; else body.appendChild(mkMsg('流程图渲染不可用'));
        } catch (e) {
          body.innerHTML = '';
          body.appendChild(mkMsg('流程图渲染失败：' + (e && e.message ? e.message : String(e))));
        }
      }
      card.appendChild(body);
      if (block.caption) {
        const cap = mk('div', 'embed-caption'); cap.textContent = block.caption; cap.style.color = MUTED;
        card.appendChild(cap);
      }
      mount(host, card);
      return makeDestroy(host, card);
    },

    renderMiniChart(block, host, opts) {
      opts = opts && typeof opts === 'object' ? opts : {};
      block = block && typeof block === 'object' ? block : {};
      const kind = block.kind === 'composition' ? 'composition' : 'cluster';
      const title = block.title || (kind === 'cluster' ? '聚类知识图谱 · 缩略图' : '块类型构成 · 图表');
      const card = mk('div', 'embed-card minichart');
      card.dataset.kind = kind;
      const h = makeHead(title, '缩略图');
      if (kind === 'cluster' && typeof opts.onOpenGraph === 'function') {
        h.actions.appendChild(mkBtn('打开图谱', () => opts.onOpenGraph(), '打开聚类知识图谱视图'));
      }
      card.appendChild(h.head);
      const body = mk('div', 'embed-body');
      try {
        if (kind === 'cluster') buildCluster(body, opts);
        else buildComposition(body);
      } catch (e) {
        body.innerHTML = '';
        body.appendChild(mkMsg('缩略图渲染失败：' + (e && e.message ? e.message : String(e))));
      }
      card.appendChild(body);
      if (block.note) {
        const note = mk('div', 'embed-note'); note.textContent = block.note; note.style.color = MUTED;
        card.appendChild(note);
      }
      mount(host, card);
      return makeDestroy(host, card);
    },

    describe(block) {
      block = block && typeof block === 'object' ? block : {};
      if (block.type === 'flowembed' || (!block.type && block.flowId)) {
        const res = resolveFlow(block);
        const n = res.flow ? res.flow.nodeIds.length : 0;
        return '流程图：' + flowTitle(block, res) + ' · ' + n + ' 步';
      }
      if (block.type === 'minichart' || block.kind) {
        if (block.kind === 'composition') return '块类型构成 · ' + compositionStats().total + ' 个块';
        const d = clusterData();
        return '聚类缩略图 · ' + (d ? d.clusters.length : 0) + ' 群 ' + nodesOf().length + ' 节点';
      }
      return block.title || block.type || '嵌入块';
    }
  };
})();
