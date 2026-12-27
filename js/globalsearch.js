// Global local search — file-tree search box (top of left tree) + Ctrl/Cmd+K command palette.
// Pure local: scans SKW.Store.state (current Pocket + snapshots of other Pockets) in memory.
// No API calls, no external dependencies.
(function () {
  const SKW = window.SKW;
  if (!SKW) return;
  const esc = s => (SKW.U && SKW.U.esc ? SKW.U.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const $ = (sel, root) => (root || document).querySelector(sel);

  const DEBOUNCE = 140;
  const CAPS = { note: 30, block: 80, node: 40, folder: 20 };
  const GROUP_ORDER = ['note', 'block', 'node', 'folder'];
  const GROUP_LABELS = { note: '笔记', block: '块', node: 'Flow 节点', folder: '文件夹' };
  const BLOCK_LABELS = {
    paragraph: '段落', heading: '标题', quote: '引用', code: '代码', formula: '公式',
    table: '表格', summary: '概括', media: '媒体', compare: '对比', widget: '滑块',
    flowembed: '流程图', minichart: '缩略图', fngraph: '函数图'
  };
  const SCOPE_OPTS = [
    { v: 'all', l: '全部 Pocket' },
    { v: 'pocket', l: '当前 Pocket' },
    { v: 'folder', l: '当前文件夹' }
  ];
  const TYPE_OPTS = [
    { v: 'all', l: '全部类型' },
    { v: 'note', l: '笔记' },
    { v: 'block', l: '块' },
    { v: 'node', l: 'Flow 节点' },
    { v: 'folder', l: '文件夹' }
  ];

  // ---------- text helpers ----------
  function decodeEnt(s) {
    if (s == null) return '';
    try { const t = document.createElement('textarea'); t.innerHTML = String(s); return t.value; } catch (e) { return String(s); }
  }
  function stripHtml(html) {
    if (!html) return '';
    const s = String(html);
    if (!/[<&]/.test(s)) return s;
    try {
      // keep inline math LaTeX source (data-latex) inside rich text
      const withLatex = s.replace(/data-latex="([^"]*)"/g, (m, v) => ' ' + decodeEnt(v) + ' ');
      const d = document.createElement('div');
      d.innerHTML = withLatex;
      return (d.textContent || '').replace(/\u200b/g, ' ');
    } catch (e) { return s.replace(/<[^>]*>/g, ' '); }
  }
  function cleanText(s) {
    return String(s == null ? '' : s).replace(/\u200b/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // Extract searchable plain text from a document block (all text-bearing block types).
  function extractBlockText(b) {
    if (!b || typeof b !== 'object') return '';
    const parts = [];
    const push = v => { if (v != null && v !== '') parts.push(String(v)); };
    const pushRich = (text, html) => {
      push(text);
      if (html) { const t = stripHtml(html); if (t && t !== String(text || '')) push(t); }
    };
    switch (b.type) {
      case 'paragraph': case 'heading': case 'quote': case 'summary':
        pushRich(b.text, b.html); break;
      case 'code': push(b.code); break;
      case 'formula': push(b.latex); push(b.tex); break;
      case 'table': {
        const cells = [];
        const row = r => (Array.isArray(r) ? r : []).forEach(c => { if (c != null && c !== '') cells.push(String(c)); });
        row(b.headers); (Array.isArray(b.rows) ? b.rows : []).forEach(row);
        if (Array.isArray(b.cells)) (Array.isArray(b.cells[0]) ? b.cells.forEach(row) : row(b.cells));
        push(cells.join(' ')); break;
      }
      case 'media': case 'video':
        push(b.caption);
        if (b.captionHtml) { const t = stripHtml(b.captionHtml); if (t && t !== String(b.caption || '')) push(t); }
        push(b.source);
        (Array.isArray(b.notes) ? b.notes : []).forEach(n => {
          if (n == null) return;
          if (typeof n === 'string') push(n);
          else { push(n.content); push(n.text); if (n.html) push(stripHtml(n.html)); }
        });
        break;
      case 'compare':
        ['left', 'right'].forEach(side => {
          const it = b[side]; if (!it) return;
          push(it.caption); if (it.captionHtml) push(stripHtml(it.captionHtml));
        });
        break;
      case 'widget': push(b.label); push(b.title); push(b.unit); break;
      case 'flowembed': push(b.label); push(b.caption); break;
      case 'minichart': case 'fngraph': push(b.title); push(b.label); push(b.caption); break;
      default: push(b.text); push(b.caption); push(b.title); push(b.label);
    }
    return cleanText(parts.filter(Boolean).join(' '));
  }

  // ---------- corpus (every pocket, live + snapshots) ----------
  function pocketList(s) {
    const out = [];
    const pockets = Array.isArray(s.pockets) ? s.pockets.filter(p => p && p.id) : [];
    const activeId = s.activePocketId;
    pockets.forEach(p => {
      if (p.id === activeId) {
        out.push({ id: p.id, name: p.name || '知识库', active: true, vault: s.vault || { items: [], expanded: {} }, workspaces: Array.isArray(s.workspaces) ? s.workspaces : [] });
      } else if (p.snap) {
        out.push({ id: p.id, name: p.name || '知识库', active: false, vault: p.snap.vault || { items: [], expanded: {} }, workspaces: Array.isArray(p.snap.workspaces) ? p.snap.workspaces : [] });
      } else {
        out.push({ id: p.id, name: p.name || '知识库', active: false, vault: { items: [], expanded: {} }, workspaces: [] });
      }
    });
    if (!out.length) {
      out.push({ id: null, name: '当前知识库', active: true, vault: s.vault || { items: [], expanded: {} }, workspaces: Array.isArray(s.workspaces) ? s.workspaces : [] });
    }
    return out;
  }

  function nodeLabels(node, ws, fm) {
    const out = [];
    const m = node.map || {};
    if (m.flowType && fm.FLOW_TYPES && fm.FLOW_TYPES[m.flowType]) out.push(fm.FLOW_TYPES[m.flowType].label);
    if (m.shape && fm.SHAPE_LABELS && fm.SHAPE_LABELS[m.shape]) out.push(fm.SHAPE_LABELS[m.shape]);
    if (m.virtual) out.push('虚拟笔记');
    if (m.canvasOnly) out.push('画布节点');
    const groups = (ws && Array.isArray(ws.groups)) ? ws.groups : [];
    if (m.groupId) {
      const g = groups.find(x => x && x.id === m.groupId);
      if (g && g.name) out.push(g.name);
    }
    // zone / lane containment (node center inside group box)
    const nx = m.x, ny = m.y;
    if (typeof nx === 'number' && typeof ny === 'number') {
      const w = typeof m.w === 'number' ? m.w : 180, h = typeof m.h === 'number' ? m.h : 70;
      const cx = nx + w / 2, cy = ny + h / 2;
      groups.forEach(g => {
        if (!g || (g.kind !== 'zone' && g.kind !== 'lane')) return;
        if (typeof g.x !== 'number' || typeof g.y !== 'number' || typeof g.w !== 'number' || typeof g.h !== 'number') return;
        if (cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h && g.name) out.push(g.name);
      });
    }
    return out;
  }

  function buildCorpus() {
    const s = (SKW.Store && SKW.Store.state) || {};
    const fm = SKW.FlowMap || {};
    const entries = [];
    pocketList(s).forEach(pk => {
      const items = Array.isArray(pk.vault.items) ? pk.vault.items : [];
      const byId = new Map();
      items.forEach(i => { if (i && i.id) byId.set(i.id, i); });
      const chain = startId => {
        const ids = []; let p = startId, g = 0;
        while (p && g++ < 100) { ids.push(p); const it = byId.get(p); p = it ? it.parentId : null; }
        return ids;
      };
      const pathOf = startId => chain(startId).map(id => (byId.get(id) || {}).name).filter(Boolean).reverse().join(' / ');
      const spaces = Array.isArray(pk.workspaces) ? pk.workspaces : [];
      const nodeIdx = new Map();
      spaces.forEach(ws => (ws.nodes || []).forEach(n => { if (n && n.id) nodeIdx.set(n.id, { node: n, ws }); }));

      entries.push({ kind: 'pocket', group: 'folder', pocketId: pk.id, itemId: null, title: pk.name, sub: 'Pocket 知识库', text: pk.name, folderIds: [] });

      const noteNodeIds = new Set();
      items.forEach(it => {
        if (it && (it.kind === 'note' || it.kind === 'project') && it.nodeId) noteNodeIds.add(it.nodeId);
      });

      items.forEach(it => {
        if (!it || !it.id) return;
        if (it.kind === 'folder') {
          entries.push({
            kind: 'folder', group: 'folder', pocketId: pk.id, itemId: it.id,
            title: it.name || '未命名文件夹', sub: pathOf(it.parentId) || '根目录',
            text: it.name || '', folderIds: chain(it.id)
          });
        } else if (it.kind === 'note' || it.kind === 'project') {
          const ni = it.nodeId ? nodeIdx.get(it.nodeId) : null;
          const node = ni ? ni.node : null;
          const ws = ni ? ni.ws : null;
          const title = it.name || (node && node.title) || '未命名';
          const path = pathOf(it.parentId) || '根目录';
          const labels = node ? nodeLabels(node, ws, fm) : [];
          const summary = node && node.summary ? String(node.summary) : '';
          const fids = chain(it.parentId);
          entries.push({
            kind: 'note', group: 'note', pocketId: pk.id, itemId: it.id,
            nodeId: it.nodeId || null, wsId: ws ? ws.id : null,
            title, sub: path, text: cleanText([title, node && node.title, summary, labels.join(' '), ws && ws.name].filter(Boolean).join(' ')),
            nodeTitle: node ? (node.title || '') : '', folderIds: fids
          });
          (node && Array.isArray(node.doc_blocks) ? node.doc_blocks : []).forEach(b => {
            const txt = extractBlockText(b);
            if (!txt) return;
            entries.push({
              kind: 'block', group: 'block', pocketId: pk.id, itemId: it.id,
              nodeId: it.nodeId || null, wsId: ws ? ws.id : null,
              blockId: b.id, blockType: b.type, blockLabel: BLOCK_LABELS[b.type] || b.type,
              title, noteTitle: title, blockText: txt,
              text: txt, sub: path, folderIds: fids
            });
          });
        }
      });

      spaces.forEach(ws => {
        if (!ws || !ws.id) return;
        const wsName = ws.name || 'Flow';
        const fids = ws.fileId ? chain(ws.fileId) : [];
        const wsPath = ws.fileId ? (pathOf(ws.fileId) || wsName) : wsName;
        (ws.nodes || []).forEach(n => {
          if (!n || !n.id) return;
          const title = n.title || '未命名';
          const summary = cleanText(n.summary || '');
          const labels = nodeLabels(n, ws, fm);
          entries.push({
            kind: 'node', group: 'node', pocketId: pk.id, wsId: ws.id, nodeId: n.id,
            title, sub: wsName, wsName, summary, labels: labels.slice(),
            text: cleanText([title, summary, labels.join(' '), wsName, wsPath].join(' ')),
            folderIds: fids
          });
          // node blocks without a vault note item (canvas-only / virtual nodes)
          if (!noteNodeIds.has(n.id)) {
            (Array.isArray(n.doc_blocks) ? n.doc_blocks : []).forEach(b => {
              const txt = extractBlockText(b);
              if (!txt) return;
              entries.push({
                kind: 'block', group: 'block', pocketId: pk.id, itemId: null,
                nodeId: n.id, wsId: ws.id, blockId: b.id, blockType: b.type,
                blockLabel: BLOCK_LABELS[b.type] || b.type, title, noteTitle: title,
                blockText: txt, text: txt, sub: wsName + ' · Flow 节点', folderIds: fids
              });
            });
          }
        });
        const doc = ws.doc || {};
        (Array.isArray(doc.doc_blocks) ? doc.doc_blocks : []).forEach(b => {
          const txt = extractBlockText(b);
          if (!txt) return;
          const dTitle = doc.title || wsName || 'Flow 文档';
          entries.push({
            kind: 'block', group: 'block', pocketId: pk.id, itemId: null,
            nodeId: null, docWsId: ws.id, blockId: b.id, blockType: b.type,
            blockLabel: BLOCK_LABELS[b.type] || b.type, title: dTitle, noteTitle: dTitle,
            blockText: txt, text: txt, sub: wsName + ' · Flow 文档', folderIds: fids
          });
        });
      });
    });
    return entries;
  }

  // ---------- matching / highlighting ----------
  function tokenize(q) {
    return String(q || '').toLowerCase().split(/\s+/).map(t => t.trim()).filter(Boolean).slice(0, 8);
  }
  function matchScore(hay, tokens) {
    if (!hay) return -1;
    let score = 0;
    for (let k = 0; k < tokens.length; k++) {
      const t = tokens[k];
      const i = hay.indexOf(t);
      if (i < 0) return -1;
      if (i === 0) score += 8;
      else {
        const prev = hay.charAt(i - 1);
        score += (/[\s\u3000-\u303f"'([{<>.,;:!?\/\\|]/.test(prev) || /[\u4e00-\u9fff]/.test(prev + t.charAt(0))) ? 4 : 2;
      }
    }
    score += Math.max(0, 5 - Math.min(5, hay.length / 80));
    return score;
  }
  function hlParts(text, tokens) {
    const s = String(text == null ? '' : text);
    if (!tokens || !tokens.length) return esc(s);
    const pat = tokens.slice().sort((a, b) => b.length - a.length)
      .map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).filter(Boolean).join('|');
    if (!pat) return esc(s);
    let re;
    try { re = new RegExp(pat, 'gi'); } catch (e) { return esc(s); }
    let out = '', last = 0, m, guard = 0;
    while ((m = re.exec(s)) && guard++ < 300) {
      if (m.index > last) out += esc(s.slice(last, m.index));
      out += '<mark class="gs-mark">' + esc(m[0]) + '</mark>';
      last = m.index + m[0].length;
      if (!m[0].length) re.lastIndex++;
    }
    out += esc(s.slice(last));
    return out;
  }
  function snippetAround(text, tokens, width) {
    const s = String(text || '');
    const low = s.toLowerCase();
    let idx = -1;
    tokens.forEach(t => { const i = low.indexOf(t); if (i >= 0 && (idx < 0 || i < idx)) idx = i; });
    const w = width || 96;
    if (idx < 0 || s.length <= w) return s.length > w ? s.slice(0, w) + '…' : s;
    const start = Math.max(0, idx - Math.floor(w / 3));
    const end = Math.min(s.length, start + w);
    return (start > 0 ? '…' : '') + s.slice(start, end) + (end < s.length ? '…' : '');
  }

  // ---------- filters ----------
  function currentFolderId() {
    const s = (SKW.Store && SKW.Store.state) || {};
    const items = (s.vault && Array.isArray(s.vault.items)) ? s.vault.items : [];
    const byId = id => items.find(i => i && i.id === id) || null;
    let id = (SKW.Tree && SKW.Tree.lastFolderId) || null;
    if (id && !byId(id)) id = null;
    if (!id && SKW.app && SKW.app.selectedNodeId) {
      const it = items.find(i => i && (i.kind === 'note' || i.kind === 'project') && i.nodeId === SKW.app.selectedNodeId);
      if (it && it.parentId) id = it.parentId;
    }
    if (!id) {
      const f = items.find(i => i && (i.kind === 'note' || i.kind === 'project'));
      if (f && f.parentId) id = f.parentId;
    }
    return id || null;
  }

  function runSearch(query, host) {
    const tokens = tokenize(query);
    if (!tokens.length) return { tokens: [], groups: [], total: 0 };
    const s = (SKW.Store && SKW.Store.state) || {};
    const activePocketId = s.activePocketId || null;
    const scope = host.scope || 'all';
    const type = host.type || 'all';
    const folderId = scope === 'folder' ? currentFolderId() : null;
    if (scope === 'folder' && !folderId) return { tokens, groups: [], total: 0, noFolder: true };

    const entries = buildCorpus();
    const buckets = { note: [], block: [], node: [], folder: [] };
    let total = 0;
    entries.forEach(e => {
      if (type !== 'all' && e.group !== type) return;
      if (scope === 'pocket' && activePocketId && e.pocketId !== activePocketId) return;
      if (scope === 'folder') {
        if (e.kind === 'pocket') return;
        if (!e.folderIds || e.folderIds.indexOf(folderId) < 0) return;
      }
      const hay = ((e.title || '') + ' ' + (e.text || '')).toLowerCase();
      const sc = matchScore(hay, tokens);
      if (sc < 0) return;
      let bonus = 0;
      const titleLow = (e.title || '').toLowerCase();
      if (matchScore(titleLow, tokens) >= 0) {
        bonus = e.group === 'note' ? 12 : e.group === 'folder' ? 10 : e.group === 'node' ? 8 : 0;
      }
      buckets[e.group].push({ e, score: sc + bonus });
      total++;
    });
    const groups = [];
    GROUP_ORDER.forEach(g => {
      const arr = buckets[g].sort((a, b) => b.score - a.score || (a.e.title || '').localeCompare(b.e.title || '', 'zh'));
      if (!arr.length) return;
      groups.push({ group: g, label: GROUP_LABELS[g], total: arr.length, items: arr.slice(0, CAPS[g]).map(x => x.e) });
    });
    return { tokens, groups, total };
  }

  // ---------- result rendering ----------
  function itemHTML(r, tokens, idx, sel) {
    let badge, titleHTML, subHTML;
    if (r.group === 'note') {
      badge = '笔记';
      titleHTML = hlParts(r.title, tokens);
      const subs = [];
      if (r.nodeTitle && r.nodeTitle !== r.title) subs.push(hlParts(r.nodeTitle, tokens));
      subs.push(esc(r.sub || '根目录'));
      const bl = backlinkCount(r);
      if (bl) subs.push('<span class="gs-bl-count">反向链接 ' + bl + '</span>');
      subHTML = subs.join(' · ');
    } else if (r.group === 'block') {
      badge = r.blockLabel || '块';
      const snip = snippetAround(r.blockText, tokens, 110);
      titleHTML = hlParts(snip, tokens);
      subHTML = hlParts(r.noteTitle || r.title || '', tokens) + (r.sub ? ' · ' + esc(r.sub) : '') + ' · ' + esc(r.blockLabel || '');
    } else if (r.group === 'node') {
      badge = '节点';
      titleHTML = hlParts(r.title, tokens);
      const subs = [esc(r.wsName || 'Flow')];
      if (r.labels && r.labels.length) subs.push(hlParts(r.labels.join(' · '), tokens));
      else if (r.summary) subs.push(hlParts(snippetAround(r.summary, tokens, 56), tokens));
      const blN = backlinkCount(r);
      if (blN) subs.push('<span class="gs-bl-count">反向链接 ' + blN + '</span>');
      subHTML = subs.join(' · ');
    } else {
      badge = r.kind === 'pocket' ? 'Pocket' : '文件夹';
      titleHTML = hlParts(r.title, tokens);
      subHTML = esc(r.sub || '');
    }
    return '<button type="button" class="gs-item' + (sel ? ' is-sel' : '') + '" data-gs-i="' + idx + '">' +
      '<span class="gs-badge gs-badge-' + r.group + '">' + esc(badge) + '</span>' +
      '<span class="gs-text"><span class="gs-title">' + titleHTML + '</span>' +
      '<span class="gs-sub">' + subHTML + '</span></span></button>';
  }

  function backlinkCount(r) {
    const bl = SKW.Backlinks;
    if (!bl || !bl.countFor) return 0;
    try { return bl.countFor(r.pocketId, r.itemId, r.nodeId) || 0; } catch (e) { return 0; }
  }

  function resultsHTML(res, host, sel) {
    host._flat = [];
    if (res.noFolder) return '<div class="gs-empty">当前没有可用的「当前文件夹」</div>';
    if (!res.tokens.length) return '<div class="gs-empty">输入关键词搜索：笔记 / 块 / Flow 节点 / 文件夹</div>';
    if (!res.total) return '<div class="gs-empty">没有找到匹配「' + esc(host.lastQuery || '') + '」的结果</div>';
    const flat = [];
    let html = '';
    res.groups.forEach(gr => {
      const more = gr.total > gr.items.length ? ' · 共 ' + gr.total + ' 条，显示前 ' + gr.items.length + ' 条' : '';
      html += '<div class="gs-group"><div class="gs-group-head"><span>' + esc(gr.label) + '</span><span class="gs-group-n">' + gr.total + more + '</span></div>';
      gr.items.forEach(r => {
        const idx = flat.length;
        flat.push(r);
        html += itemHTML(r, res.tokens, idx, idx === sel);
      });
      html += '</div>';
    });
    host._flat = flat;
    return html;
  }

  // ---------- navigation ----------
  function flashClass(el, cls, ms) {
    if (!el) return;
    el.classList.add(cls);
    clearTimeout(el['_gsT_' + cls]);
    el['_gsT_' + cls] = setTimeout(() => el.classList.remove(cls), ms || 1600);
  }
  function flashTreeRow(itemId) {
    if (!itemId || !SKW.Tree || !SKW.Tree.els || !SKW.Tree.els.list) return;
    const row = SKW.Tree.els.list.querySelector('.tree-row[data-id="' + itemId + '"]');
    if (!row) return;
    try { row.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
    flashClass(row, 'gs-row-flash', 1600);
  }
  function ensurePocket(pocketId) {
    if (!pocketId || !SKW.Pockets) return false;
    if (typeof SKW.Pockets.activeId === 'function' && SKW.Pockets.activeId && SKW.Pockets.activeId() === pocketId) return true;
    if (SKW.Pockets.byId && SKW.Pockets.byId(pocketId)) {
      try { SKW.Pockets.activate(pocketId); return true; } catch (e) { /* ignore */ }
    }
    return false;
  }
  function revealTreeFolder(folderId, itemId) {
    const v = (SKW.Store.state && SKW.Store.state.vault) || null;
    if (!v) return;
    if (!v.expanded || typeof v.expanded !== 'object') v.expanded = {};
    const items = Array.isArray(v.items) ? v.items : [];
    const byId = id => items.find(i => i && i.id === id) || null;
    let p = folderId || (itemId ? (byId(itemId) || {}).parentId : null);
    let guard = 0;
    while (p && guard++ < 100) {
      if (!v.expanded[p]) v.expanded[p] = true;
      const pi = byId(p); p = pi ? pi.parentId : null;
    }
    if (folderId && byId(folderId)) v.expanded[folderId] = true;
    if (SKW.Tree && SKW.Tree.render) SKW.Tree.render();
  }
  function scrollToBlock(blockId, tries) {
    const blocks = SKW.Doc && SKW.Doc.els && SKW.Doc.els.blocks;
    if (!blocks) return;
    const el = blocks.querySelector('.block[data-block-id="' + blockId + '"]');
    if (!el) {
      if (!tries) setTimeout(() => scrollToBlock(blockId, 1), 180);
      return;
    }
    try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { try { el.scrollIntoView(); } catch (e2) { /* ignore */ } }
    flashClass(el, 'gs-flash', 1700);
  }
  function flashNode(nodeId) {
    // canvas re-renders can rebuild cards mid-flash; keep re-applying the class until the window ends
    const start = Date.now();
    const apply = () => {
      const el = document.querySelector('#nodes-layer .node-card[data-node-id="' + nodeId + '"]');
      if (el) el.classList.add('gs-node-flash');
      if (Date.now() - start < 1700) setTimeout(apply, 110);
      else if (el) el.classList.remove('gs-node-flash');
    };
    apply();
  }

  function goPocket(r) {
    ensurePocket(r.pocketId);
    if (SKW.app && SKW.app.toast) SKW.app.toast('已切换到 Pocket「' + ((SKW.Pockets && SKW.Pockets.active && SKW.Pockets.active() || {}).name || r.title || '') + '」');
  }
  function goFolder(r) {
    ensurePocket(r.pocketId);
    revealTreeFolder(r.itemId, r.itemId);
    flashTreeRow(r.itemId);
  }
  function goNote(r) {
    ensurePocket(r.pocketId);
    const s = SKW.Store.state || {};
    const items = (s.vault && s.vault.items) || [];
    const item = r.itemId ? items.find(i => i && i.id === r.itemId) : null;
    if (item && SKW.app && SKW.app.openVaultNode) {
      SKW.app.openVaultNode(item);
      flashTreeRow(item.id);
      return;
    }
    // fallback: workspace + node directly
    if (r.wsId && SKW.Workspaces) {
      const ws = SKW.Workspaces.byId(r.wsId);
      if (ws) SKW.Workspaces.openTab(ws.id);
    }
    if (r.nodeId && SKW.app) SKW.app.selectNode(r.nodeId);
    if (item) { revealTreeFolder(null, item.id); flashTreeRow(item.id); }
  }
  function openNodeDoc(r) {
    // open right doc panel for a node (via vault note when available so tree stays synced)
    const s = SKW.Store.state || {};
    const items = (s.vault && s.vault.items) || [];
    const item = r.itemId ? items.find(i => i && i.id === r.itemId)
      : (r.nodeId ? items.find(i => i && (i.kind === 'note' || i.kind === 'project') && i.nodeId === r.nodeId) : null);
    if (r.wsId && SKW.Workspaces) {
      const ws = SKW.Workspaces.byId(r.wsId);
      if (ws) SKW.Workspaces.openTab(ws.id);
    }
    if (item && item.nodeId === r.nodeId && SKW.app && SKW.app.openVaultNode) {
      SKW.app.openVaultNode(item);
      flashTreeRow(item.id);
    } else if (r.nodeId && SKW.app) {
      SKW.app.selectNode(r.nodeId);
    }
  }
  function goBlock(r) {
    ensurePocket(r.pocketId);
    if (r.nodeId) {
      openNodeDoc(r);
      setTimeout(() => scrollToBlock(r.blockId), 160);
    } else if (r.docWsId && SKW.Workspaces) {
      const ws = SKW.Workspaces.byId(r.docWsId);
      if (ws) SKW.Workspaces.openTab(ws.id);
      if (SKW.app && SKW.app.clearSelection) SKW.app.clearSelection();
      if (SKW.Doc) {
        SKW.Doc.panelClosed = false;
        SKW.Doc.pinNodeId = null;
        if (SKW.Doc._savePanelState) SKW.Doc._savePanelState();
        SKW.Doc.render();
      }
      setTimeout(() => scrollToBlock(r.blockId), 160);
    }
  }
  function goNode(r) {
    ensurePocket(r.pocketId);
    if (r.wsId && SKW.Workspaces) {
      const ws = SKW.Workspaces.byId(r.wsId);
      if (ws) SKW.Workspaces.openTab(ws.id);
    }
    if (SKW.app) SKW.app.selectNode(r.nodeId);
    // if card is outside viewport, fit the view (only if needed)
    setTimeout(() => {
      try {
        const cv = SKW.Canvas;
        if (!cv || !cv.els || !cv.els.nodes || !cv.els.viewport) return;
        const card = cv.els.nodes.querySelector('.node-card[data-node-id="' + r.nodeId + '"]');
        if (!card) return;
        const vr = cv.els.viewport.getBoundingClientRect();
        const cr = card.getBoundingClientRect();
        if (cr.left < vr.left + 8 || cr.top < vr.top + 8 || cr.right > vr.right - 8 || cr.bottom > vr.bottom - 8) cv.fit(0.92);
      } catch (e) { /* ignore */ }
    }, 60);
    setTimeout(() => flashNode(r.nodeId), 260);
  }

  function navigate(r) {
    if (!r) return false;
    switch (r.kind) {
      case 'pocket': goPocket(r); break;
      case 'folder': goFolder(r); break;
      case 'note': goNote(r); break;
      case 'block': goBlock(r); break;
      case 'node': goNode(r); break;
      default: return false;
    }
    return true;
  }

  // ---------- search hosts (tree panel + palette) ----------
  const GS = {
    hosts: {},
    _opened: false,

    init() {
      this._injectTreeBox();
      this._injectPalette();
      this._bindKeys();
      if (SKW.Backlinks && SKW.Backlinks.onSearchResult) { /* backlink counts are pulled by backlinkCount() */ }
    },

    _makeHost(name, inputEl, resultsEl) {
      const host = { name, input: inputEl, resultsEl, scope: 'all', type: 'all', q: '', lastQuery: '', _flat: [], sel: -1, timer: null };
      const schedule = () => {
        host.q = inputEl.value || '';
        if (this._syncTreeSearchBadge) this._syncTreeSearchBadge();
        if (host.timer) clearTimeout(host.timer);
        host.timer = setTimeout(() => { host.timer = null; this.renderHost(host); }, DEBOUNCE);
      };
      inputEl.addEventListener('input', schedule);
      inputEl.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); this._move(host, 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); this._move(host, -1); }
        else if (e.key === 'Enter') {
          e.preventDefault();
          if (host.timer) { clearTimeout(host.timer); host.timer = null; this.renderHost(host); }
          const r = host._flat[host.sel >= 0 ? host.sel : 0];
          if (r) this.pick(host, r);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          if (host.name === 'pal') this.closePalette();
          else { host.input.value = ''; host.q = ''; host.lastQuery = ''; this.renderHost(host); host.input.blur(); }
        }
      });
      resultsEl.addEventListener('click', e => {
        const b = e.target.closest('.gs-item');
        if (!b) return;
        const r = host._flat[Number(b.dataset.gsI)];
        if (r) this.pick(host, r);
      });
      resultsEl.addEventListener('pointermove', e => {
        const b = e.target.closest('.gs-item');
        if (!b) return;
        const idx = Number(b.dataset.gsI);
        if (idx !== host.sel) { host.sel = idx; this._paintSel(host); }
      });
      return host;
    },

    _setFilter(host, key, val) {
      host[key] = val;
      if (host.name === 'tree') {
        const sh = document.getElementById('gs-tree-scope');
        const th = document.getElementById('gs-tree-type');
        if (sh) sh.value = host.scope;
        if (th) th.value = host.type;
        if (this._syncTreeSearchBadge) this._syncTreeSearchBadge();
      }
      this._syncChips(host);
      this.renderHost(host);
    },

    _syncChips(host) {
      if (host.name !== 'pal') return;
      document.querySelectorAll('#gs-palette .gs-chip[data-gs-scope]').forEach(c => c.classList.toggle('active', c.dataset.gsScope === host.scope));
      document.querySelectorAll('#gs-palette .gs-chip[data-gs-type]').forEach(c => c.classList.toggle('active', c.dataset.gsType === host.type));
    },

    renderHost(host) {
      const q = host.input.value || '';
      host.q = q;
      host.lastQuery = q;
      const box = host.resultsEl;
      if (!q.trim()) {
        host._flat = []; host.sel = -1;
        if (host.name === 'tree') this._showTreeResults(false);
        else box.innerHTML = resultsHTML({ tokens: [], groups: [], total: 0 }, host, -1);
        return;
      }
      if (host.name === 'tree') this._showTreeResults(true);
      const res = runSearch(q, host);
      host._res = res;
      const sel = host.sel >= 0 ? host.sel : 0;
      box.innerHTML = resultsHTML(res, host, sel);
      if (host._flat.length) { host.sel = Math.min(sel, host._flat.length - 1); if (host._flat.length) this._paintSel(host); } else host.sel = -1;
    },

    _paintSel(host) {
      const items = host.resultsEl.querySelectorAll('.gs-item');
      items.forEach((el, i) => el.classList.toggle('is-sel', i === host.sel));
      const cur = host.resultsEl.querySelector('.gs-item.is-sel');
      if (cur && cur.scrollIntoView) { try { cur.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } }
    },

    _move(host, d) {
      if (!host._flat.length) return;
      const n = host._flat.length;
      host.sel = (host.sel < 0 ? (d > 0 ? 0 : n - 1) : (host.sel + d + n) % n);
      this._paintSel(host);
    },

    pick(host, r) {
      if (host.name === 'pal') this.closePalette();
      else {
        host.input.value = ''; host.q = ''; host.lastQuery = '';
        host._flat = []; host.sel = -1;
        this._showTreeResults(false);
        host.input.blur();
      }
      setTimeout(() => { try { navigate(r); } catch (e) { console.error('GS navigate', e); } }, 0);
    },

    _showTreeResults(on) {
      const scroll = document.getElementById('tree-scroll');
      const panel = document.getElementById('gs-tree-results');
      if (!scroll || !panel) return;
      scroll.classList.toggle('gs-hide', !!on);
      panel.hidden = !on;
      if (on) this._renderTreeFilters(panel);
    },

    _renderTreeFilters(panel) {
      // filters row is injected once before results; handled in _injectTreeBox
    },

    _injectTreeBox() {
      const head = document.getElementById('tree-head');
      if (!head || document.getElementById('gs-tree-wrap')) return;
      const wrap = document.createElement('div');
      wrap.id = 'gs-tree-wrap';
      wrap.innerHTML =
        '<div class="gs-tree-search">' +
          '<svg class="gs-search-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="7" cy="7" r="4.4"/><path d="M10.4 10.4L14 14"/></svg>' +
          '<input id="gs-tree-input" type="search" placeholder="搜索笔记 / 块 / 节点…" autocomplete="off" spellcheck="false" aria-label="全局搜索">' +
          '<kbd class="gs-kbd" title="打开命令式搜索">Ctrl K</kbd>' +
        '</div>' +
        '<div class="gs-tree-filters">' +
          '<select id="gs-tree-scope" aria-label="搜索范围">' + SCOPE_OPTS.map(o => '<option value="' + o.v + '">' + esc(o.l) + '</option>').join('') + '</select>' +
          '<select id="gs-tree-type" aria-label="结果类型">' + TYPE_OPTS.map(o => '<option value="' + o.v + '">' + esc(o.l) + '</option>').join('') + '</select>' +
        '</div>';
      const count = document.getElementById('tree-count');
      if (count && count.parentNode === head) head.insertBefore(wrap, count);
      else head.appendChild(wrap);

      const panel = document.createElement('div');
      panel.id = 'gs-tree-results';
      panel.className = 'gs-results gs-tree-results';
      panel.hidden = true;
      const scroll = document.getElementById('tree-scroll');
      if (scroll && scroll.parentNode) scroll.parentNode.insertBefore(panel, scroll.nextSibling);
      else head.parentNode.appendChild(panel);

      const input = document.getElementById('gs-tree-input');
      const host = this._makeHost('tree', input, panel);
      this.hosts.tree = host;
      const scopeSel = document.getElementById('gs-tree-scope');
      const typeSel = document.getElementById('gs-tree-type');
      scopeSel.addEventListener('change', () => this._setFilter(host, 'scope', scopeSel.value));
      typeSel.addEventListener('change', () => this._setFilter(host, 'type', typeSel.value));
      const kbd = wrap.querySelector('.gs-kbd');
      if (kbd) kbd.addEventListener('click', () => this.openPalette());

      // 默认折叠搜索与筛选区（点标题栏放大镜展开/收起）；折叠只隐藏 UI，不动 host.scope/type
      wrap.classList.add('gs-collapsed');
      const toggleBtn = document.getElementById('tree-search-toggle');
      const setOpen = open => {
        wrap.classList.toggle('gs-collapsed', !open);
        if (toggleBtn) {
          toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
          toggleBtn.classList.toggle('active', !!open);
        }
        if (open) {
          setTimeout(() => { try { input.focus(); } catch (e) { /* ignore */ } }, 0);
        } else if (input.value) {
          // 收起时退出结果模式，把文件树放回来（筛选下拉的值保留）
          input.value = ''; host.q = ''; host.lastQuery = ''; host._flat = []; host.sel = -1;
          this._showTreeResults(false);
        }
      };
      this._setTreeSearchOpen = setOpen;
      this._syncTreeSearchBadge = () => {
        if (!toggleBtn) return;
        const on = host.scope !== 'all' || host.type !== 'all' || !!input.value;
        toggleBtn.classList.toggle('gs-filter-on', on);
      };
      setOpen(false);
      if (toggleBtn) toggleBtn.addEventListener('click', e => {
        e.stopPropagation();
        setOpen(wrap.classList.contains('gs-collapsed'));
      });
      // hide results when clicking elsewhere
      document.addEventListener('pointerdown', e => {
        if (panel.hidden) return;
        if (e.target.closest && (e.target.closest('#gs-tree-wrap') || e.target.closest('#gs-tree-results') || e.target.closest('#tree-search-toggle'))) return;
        input.value = ''; host.q = ''; host.lastQuery = ''; host._flat = []; host.sel = -1;
        this._showTreeResults(false);
      });
    },

    _injectPalette() {
      if (document.getElementById('gs-palette')) return;
      const modal = document.createElement('div');
      modal.id = 'gs-palette';
      modal.className = 'gs-modal';
      modal.hidden = true;
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', '全局搜索');
      modal.innerHTML =
        '<div class="gs-box" role="combobox" aria-expanded="true">' +
          '<div class="gs-pal-row">' +
            '<svg class="gs-search-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="7" cy="7" r="4.4"/><path d="M10.4 10.4L14 14"/></svg>' +
            '<input id="gs-pal-input" type="search" placeholder="全局搜索：笔记标题 / 文档块 / Flow 节点 / 文件夹 / Pocket…" autocomplete="off" spellcheck="false" aria-label="全局搜索关键词">' +
            '<kbd class="gs-kbd">Esc</kbd>' +
          '</div>' +
          '<div class="gs-pal-filters">' +
            '<div class="gs-chip-row" role="group" aria-label="搜索范围">' + SCOPE_OPTS.map(o => '<button type="button" class="gs-chip' + (o.v === 'all' ? ' active' : '') + '" data-gs-scope="' + o.v + '">' + esc(o.l) + '</button>').join('') + '</div>' +
            '<div class="gs-chip-row" role="group" aria-label="结果类型">' + TYPE_OPTS.map(o => '<button type="button" class="gs-chip' + (o.v === 'all' ? ' active' : '') + '" data-gs-type="' + o.v + '">' + esc(o.l) + '</button>').join('') + '</div>' +
          '</div>' +
          '<div id="gs-pal-results" class="gs-results gs-pal-results"></div>' +
          '<div class="gs-pal-foot"><span>↑↓ 选择 · Enter 打开 · Esc 关闭 · 纯本地检索</span><span class="gs-pal-count" id="gs-pal-count"></span></div>' +
        '</div>';
      document.body.appendChild(modal);
      const input = document.getElementById('gs-pal-input');
      const resultsEl = document.getElementById('gs-pal-results');
      const host = this._makeHost('pal', input, resultsEl);
      this.hosts.pal = host;
      modal.addEventListener('pointerdown', e => { if (e.target === modal) this.closePalette(); });
      modal.querySelectorAll('.gs-chip[data-gs-scope]').forEach(c => c.addEventListener('click', () => this._setFilter(host, 'scope', c.dataset.gsScope)));
      modal.querySelectorAll('.gs-chip[data-gs-type]').forEach(c => c.addEventListener('click', () => this._setFilter(host, 'type', c.dataset.gsType)));
      resultsEl.innerHTML = resultsHTML({ tokens: [], groups: [], total: 0 }, host, -1);
    },

    _bindKeys() {
      document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
          e.preventDefault();
          e.stopPropagation();
          if (this._opened) this.closePalette(); else this.openPalette();
        } else if (e.key === 'Escape' && this._opened) {
          e.preventDefault();
          this.closePalette();
        }
      }, true);
    },

    openPalette(initialQuery) {
      const modal = document.getElementById('gs-palette');
      if (!modal) return;
      this._opened = true;
      modal.hidden = false;
      const host = this.hosts.pal;
      const input = document.getElementById('gs-pal-input');
      if (initialQuery != null) input.value = initialQuery;
      host.sel = -1;
      this._syncChips(host);
      setTimeout(() => { try { input.focus(); input.select(); } catch (e) { /* ignore */ } }, 0);
      this.renderHost(host);
      const cnt = document.getElementById('gs-pal-count');
      if (cnt) cnt.textContent = '';
      this._updatePalCount();
    },

    closePalette() {
      const modal = document.getElementById('gs-palette');
      if (!modal) return;
      this._opened = false;
      modal.hidden = true;
      const host = this.hosts.pal;
      if (host) {
        const input = document.getElementById('gs-pal-input');
        if (input) input.value = '';
        host.q = ''; host.lastQuery = ''; host._flat = []; host.sel = -1;
      }
    },

    _updatePalCount() {
      const host = this.hosts.pal;
      const cnt = document.getElementById('gs-pal-count');
      if (!host || !cnt) return;
      const res = host._res;
      cnt.textContent = res && res.tokens && res.tokens.length ? ('共 ' + res.total + ' 条结果') : '';
    },
  };

  // count update after each palette render
  const _origRender = GS.renderHost.bind(GS);
  GS.renderHost = function (host) {
    _origRender(host);
    if (host && host.name === 'pal') this._updatePalCount();
  };

  GS.navigate = navigate;
  GS.runSearch = runSearch;
  GS.currentFolderId = currentFolderId;
  GS.blockText = extractBlockText;
  GS.blockLabel = type => BLOCK_LABELS[type] || type || '块';
  SKW.GlobalSearch = GS;

  function boot() {
    try { GS.init(); } catch (e) { console.error('GlobalSearch init', e); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);

  // re-render open palette results when state changes (edits while palette is open)
  SKW.GlobalSearch.refresh = function () {
    ['tree', 'pal'].forEach(k => {
      const h = this.hosts[k];
      if (h && h.input && h.input.value && h.input.value.trim()) this.renderHost(h);
    });
  };
})();
