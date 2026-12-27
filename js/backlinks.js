// Internal links — written as [[笔记标题]] / [[node:标题|id]] / [[block:id]] in doc text.
// This module is the single source of truth for RESOLVING and JUMPING an internal link:
//   SKW.Backlinks.openTarget(raw)  → click a yellow link → open the doc/node NAMED by raw
//   SKW.Backlinks.resolve(raw)     → pure lookup (no side effects), same resolution order
//   SKW.Backlinks.scan/incoming/brokenOutgoing/countFor → safe read-only index (never throws)
//
// The old right-panel 「反向链接」 UI (title count, node badges, source rows, grey preview box)
// is intentionally GONE: jumping to a target shows a clean document, nothing is injected above it.
// Targets that do not exist yet are auto-created (same-name note + node) or bound to an orphan
// note item, then opened. Raw text is never rewritten; broken / duplicate refs degrade silently.
(function () {
  const SKW = window.SKW;
  if (!SKW) return;

  const REF_RE = /\[\[([^\[\]\n]{1,200})\]/g;
  const REF_RE_G = () => new RegExp(REF_RE.source, 'g');
  const REF_RE_TEST = /\[\[([^\[\]\n]{1,200})\]/;

  function parseTarget(raw) {
    let s = String(raw == null ? '' : raw).trim();
    let kind = null;
    const m = /^(note|node|block)\s*[:：]\s*(.+)$/i.exec(s);
    if (m) { kind = m[1].toLowerCase(); s = m[2].trim(); }
    return { kind, query: s, raw: String(raw == null ? '' : raw) };
  }

  function blockTextOf(b) {
    try {
      if (SKW.GlobalSearch && SKW.GlobalSearch.blockText) return String(SKW.GlobalSearch.blockText(b) || '');
      if (!b) return '';
      if (typeof b.text === 'string' && b.text) return b.text;
      if (typeof b.latex === 'string') return b.latex;
      if (typeof b.code === 'string') return b.code;
    } catch (e) { /* ignore */ }
    return '';
  }

  // Active pocket data lives at the top level; other pockets keep their data in `snap`.
  // The active pocket is listed first so same-pocket matches win.
  function pocketData(s) {
    s = s || {};
    const out = [];
    const activeId = s.activePocketId || null;
    const pockets = Array.isArray(s.pockets) ? s.pockets.filter(p => p && p.id) : [];
    pockets.forEach(p => {
      if (p.id === activeId) out.push({ id: p.id, name: p.name || '知识库', vault: s.vault || { items: [] }, workspaces: Array.isArray(s.workspaces) ? s.workspaces : [] });
      else if (p.snap) out.push({ id: p.id, name: p.name || '知识库', vault: p.snap.vault || { items: [] }, workspaces: Array.isArray(p.snap.workspaces) ? p.snap.workspaces : [] });
      else out.push({ id: p.id, name: p.name || '知识库', vault: { items: [] }, workspaces: [] });
    });
    if (!out.length) out.push({ id: null, name: '当前知识库', vault: s.vault || { items: [] }, workspaces: Array.isArray(s.workspaces) ? s.workspaces : [] });
    out.sort((a, b) => (b.id === activeId ? 1 : 0) - (a.id === activeId ? 1 : 0));
    return out;
  }

  // ---------- index ----------
  function buildIndex() {
    const s = (SKW.Store && SKW.Store.state) || {};
    const pockets = pocketData(s);
    const idx = {
      pockets,
      nodes: new Map(),        // nodeId -> {pocketId, wsId, nodeId, title}
      nodesByTitle: new Map(), // lower title -> [rec]
      notesByName: new Map(),  // lower name -> [rec]
      notesById: new Map(),    // itemId -> rec
      blocks: new Map()        // blockId -> rec
    };
    pockets.forEach(pk => {
      const items = Array.isArray(pk.vault && pk.vault.items) ? pk.vault.items : [];
      const spaces = Array.isArray(pk.workspaces) ? pk.workspaces : [];
      spaces.forEach(ws => {
        if (!ws || !ws.id) return;
        (Array.isArray(ws.nodes) ? ws.nodes : []).forEach(n => {
          if (!n || !n.id) return;
          const title = String(n.title || '未命名').trim();
          const rec = { pocketId: pk.id, wsId: ws.id, nodeId: n.id, title };
          idx.nodes.set(n.id, rec);
          const low = title.toLowerCase();
          if (low) {
            if (!idx.nodesByTitle.has(low)) idx.nodesByTitle.set(low, []);
            idx.nodesByTitle.get(low).push(rec);
          }
          (Array.isArray(n.doc_blocks) ? n.doc_blocks : []).forEach(b => {
            if (b && b.id) idx.blocks.set(b.id, { pocketId: pk.id, wsId: ws.id, nodeId: n.id, docWsId: null, title });
          });
        });
        const doc = ws.doc || {};
        (Array.isArray(doc.doc_blocks) ? doc.doc_blocks : []).forEach(b => {
          if (b && b.id) idx.blocks.set(b.id, { pocketId: pk.id, wsId: ws.id, nodeId: null, docWsId: ws.id, title: String(doc.title || ws.name || 'Flow 文档') });
        });
      });
      items.forEach(it => {
        if (!it || !it.id || (it.kind !== 'note' && it.kind !== 'project')) return;
        const name = String(it.name || '').trim();
        const rec = { pocketId: pk.id, itemId: it.id, nodeId: it.nodeId || null, name };
        idx.notesById.set(it.id, rec);
        const low = name.toLowerCase();
        if (low) {
          if (!idx.notesByName.has(low)) idx.notesByName.set(low, []);
          idx.notesByName.get(low).push(rec);
        }
      });
    });
    return idx;
  }

  function pickPocket(list, preferPocketId) {
    if (!Array.isArray(list) || !list.length) return null;
    return list.find(x => x.pocketId === preferPocketId) || list[0];
  }

  // Resolution order: block id → node id → note id/name → node title.
  // `type` mirrors `kind` for legacy readers.
  function resolveTarget(t, idx, preferPocketId) {
    if (!t || !t.query) return null;
    const q = t.query;
    const low = q.toLowerCase();
    const kind = t.kind || null;
    if (!kind || kind === 'block') {
      const b = idx.blocks.get(q);
      if (b) return { type: 'block', kind: 'block', pocketId: b.pocketId, wsId: b.wsId, nodeId: b.nodeId || null, docWsId: b.docWsId || null, blockId: q, title: b.title || '' };
      if (kind === 'block') return null;
    }
    if (!kind || kind === 'node') {
      const n = idx.nodes.get(q);
      if (n) return { type: 'node', kind: 'node', pocketId: n.pocketId, wsId: n.wsId, nodeId: n.nodeId, title: n.title };
    }
    if (!kind || kind === 'note') {
      const byId = idx.notesById.get(q);
      if (byId) return { type: 'note', kind: 'note', pocketId: byId.pocketId, itemId: byId.itemId, nodeId: byId.nodeId, title: byId.name };
      const hit = pickPocket(idx.notesByName.get(low), preferPocketId);
      if (hit) return { type: 'note', kind: 'note', pocketId: hit.pocketId, itemId: hit.itemId, nodeId: hit.nodeId, title: hit.name };
      if (kind === 'note') return null;
    }
    if (!kind || kind === 'node') {
      const hit = pickPocket(idx.nodesByTitle.get(low), preferPocketId);
      if (hit) return { type: 'node', kind: 'node', pocketId: hit.pocketId, wsId: hit.wsId, nodeId: hit.nodeId, title: hit.title };
    }
    return null;
  }

  function resolve(raw, preferPocketId) {
    try {
      const t = parseTarget(raw);
      if (!t.query) return null;
      const s = (SKW.Store && SKW.Store.state) || {};
      const idx = buildIndex();
      return resolveTarget(t, idx, preferPocketId || s.activePocketId || null);
    } catch (e) { return null; }
  }

  // ---------- safe reverse index (read-only API kept for callers like global search) ----------
  function scan() {
    const s = (SKW.Store && SKW.Store.state) || {};
    const idx = buildIndex();
    const refs = [];
    const seen = new Set();
    const addRefs = (src, blocksArr) => {
      (Array.isArray(blocksArr) ? blocksArr : []).forEach(b => {
        if (!b || !b.id) return;
        const txt = blockTextOf(b);
        if (!txt || txt.indexOf('[[') < 0) return;
        const re = REF_RE_G();
        let m, guard = 0;
        while ((m = re.exec(txt)) && guard++ < 200) {
          const raw = m[1];
          const key = [src.pocketId, src.wsId, src.nodeId || '', src.docWsId || '', b.id, raw].join('|');
          if (seen.has(key)) continue;
          seen.add(key);
          const t = parseTarget(raw);
          let resolved = null;
          try { resolved = resolveTarget(t, idx, src.pocketId); } catch (e) { resolved = null; }
          refs.push({
            pocketId: src.pocketId, pocketName: src.pocketName || '', wsId: src.wsId || null,
            nodeId: src.nodeId || null, itemId: src.itemId || null, docWsId: src.docWsId || null,
            blockId: b.id, blockType: b.type || 'paragraph',
            blockLabel: (SKW.GlobalSearch && SKW.GlobalSearch.blockLabel ? SKW.GlobalSearch.blockLabel(b.type) : (b.type || '块')),
            noteTitle: src.noteTitle || '', blockText: txt, raw: String(raw),
            targetKind: t.kind || '', targetQuery: t.query, resolved: resolved || null
          });
        }
      });
    };
    idx.pockets.forEach(pk => {
      try {
        const items = Array.isArray(pk.vault && pk.vault.items) ? pk.vault.items : [];
        const spaces = Array.isArray(pk.workspaces) ? pk.workspaces : [];
        const nodeIdx = new Map();
        spaces.forEach(ws => (ws.nodes || []).forEach(n => { if (n && n.id) nodeIdx.set(n.id, { node: n, ws }); }));
        const claimed = new Set();
        items.forEach(it => {
          if (!it || !(it.kind === 'note' || it.kind === 'project') || !it.nodeId) return;
          const ni = nodeIdx.get(it.nodeId);
          if (!ni) return;
          claimed.add(it.nodeId);
          addRefs({ pocketId: pk.id, pocketName: pk.name, wsId: ni.ws.id, nodeId: it.nodeId, itemId: it.id, noteTitle: it.name || (ni.node.title || ''), docWsId: null }, ni.node.doc_blocks);
        });
        spaces.forEach(ws => {
          if (!ws || !ws.id) return;
          (ws.nodes || []).forEach(n => {
            if (!n || !n.id || claimed.has(n.id)) return;
            addRefs({ pocketId: pk.id, pocketName: pk.name, wsId: ws.id, nodeId: n.id, itemId: null, noteTitle: n.title || '未命名', docWsId: null }, n.doc_blocks);
          });
          const doc = ws.doc || {};
          addRefs({ pocketId: pk.id, pocketName: pk.name, wsId: ws.id, nodeId: null, itemId: null, noteTitle: doc.title || ws.name || 'Flow 文档', docWsId: ws.id }, doc.doc_blocks);
        });
      } catch (e) { /* one bad pocket must not break the rest */ }
    });
    return refs;
  }

  let _cache = null;
  let _cacheAt = 0;
  const TTL = 250;
  function getRefs(force) {
    const now = Date.now();
    if (!force && _cache && (now - _cacheAt) < TTL) return _cache;
    try { _cache = scan(); } catch (e) { _cache = []; }
    _cacheAt = now;
    return _cache;
  }
  function invalidate() { _cache = null; _cacheAt = 0; }

  function targetMatches(t, q) {
    if (!t || !q) return false;
    if (q.pocketId && t.pocketId && t.pocketId !== q.pocketId) return false;
    if (t.type === 'note') return !!((q.itemId && t.itemId === q.itemId) || (q.nodeId && t.nodeId === q.nodeId));
    if (t.type === 'block') {
      if (q.blockId) return t.blockId === q.blockId;
      return !!((q.itemId && t.itemId === q.itemId) || (q.nodeId && t.nodeId === q.nodeId));
    }
    if (t.type === 'node') return !!(q.nodeId && t.nodeId === q.nodeId);
    return false;
  }

  function incoming(pocketId, itemId, nodeId) {
    try { return getRefs().filter(r => r.resolved && targetMatches(r.resolved, { pocketId, itemId, nodeId })); } catch (e) { return []; }
  }

  function brokenOutgoing(pocketId, nodeId) {
    if (!nodeId) return [];
    try { return getRefs().filter(r => !r.resolved && r.pocketId === pocketId && r.nodeId === nodeId); } catch (e) { return []; }
  }

  function countFor(pocketId, itemId, nodeId) {
    try { return incoming(pocketId, itemId, nodeId).length; } catch (e) { return 0; }
  }

  // ---------- jump / auto-create ----------
  function persist() {
    try {
      if (SKW.Store && SKW.Store.scheduleSave) SKW.Store.scheduleSave();
      if (SKW.app && SKW.app.persist) SKW.app.persist();
    } catch (e) { /* ignore */ }
  }

  function toast(msg) {
    try { if (SKW.app && SKW.app.toast) SKW.app.toast(msg); } catch (e) { /* ignore */ }
  }

  function createNoteViaNewFile(name) {
    if (!SKW.Workspaces || typeof SKW.Workspaces.newFile !== 'function') return null;
    let parentId;
    try {
      const cur = SKW.Workspaces.active && SKW.Workspaces.active();
      parentId = cur && cur.fileId ? cur.fileId : undefined;
    } catch (e) { /* ignore */ }
    let item = null;
    try { item = SKW.Workspaces.newFile(name, 'note', parentId); } catch (e) { item = null; }
    return item || null;
  }

  // Target missing → bind an orphan same-name note item to an existing node, or create a fresh
  // same-name note (vault item + canvas node) so the jump always lands somewhere real.
  function createTarget(t, activePocketId) {
    if (!t || !t.query || t.kind === 'block') return null;
    const q = t.query;
    const low = q.toLowerCase();
    const s = (SKW.Store && SKW.Store.state) || {};
    const items = (s.vault && Array.isArray(s.vault.items)) ? s.vault.items : [];
    const wsOf = (id) => {
      try { return SKW.Workspaces && SKW.Workspaces.workspaceOfNode ? SKW.Workspaces.workspaceOfNode(id) : null; } catch (e) { return null; }
    };
    // 1) existing node with that title (same pocket; loose canvas node not yet bound to a file)
    let nodeHit = null;
    (s.workspaces || []).forEach(ws => {
      if (nodeHit) return;
      (ws.nodes || []).forEach(n => {
        if (nodeHit || !n || !n.id) return;
        if (String(n.title || '').trim().toLowerCase() === low) nodeHit = { wsId: ws.id, nodeId: n.id, title: String(n.title || '').trim() };
      });
    });
    // 2) orphan vault note item with the same name (nodeId missing / dangling) → bind it
    const orphan = items.find(it => it && (it.kind === 'note' || it.kind === 'project')
      && String(it.name || '').trim().toLowerCase() === low
      && (!it.nodeId || !wsOf(it.nodeId)));
    if (orphan) {
      if (nodeHit) {
        orphan.nodeId = nodeHit.nodeId;
        persist();
        invalidate();
        if (SKW.Tree && SKW.Tree.render) { try { SKW.Tree.render(); } catch (e) { /* ignore */ } }
        return { type: 'note', kind: 'note', pocketId: activePocketId, itemId: orphan.id, nodeId: nodeHit.nodeId, title: orphan.name || q };
      }
      const created = createNoteViaNewFile(q);
      if (created && created.nodeId) {
        const ix = items.indexOf(created);
        if (ix >= 0) items.splice(ix, 1);
        orphan.nodeId = created.nodeId;
        persist();
        invalidate();
        if (SKW.Tree && SKW.Tree.render) { try { SKW.Tree.render(); } catch (e) { /* ignore */ } }
        return { type: 'note', kind: 'note', pocketId: activePocketId, itemId: orphan.id, nodeId: created.nodeId, title: orphan.name || q };
      }
    }
    if (nodeHit && (!t.kind || t.kind === 'node')) {
      return { type: 'node', kind: 'node', pocketId: activePocketId, wsId: nodeHit.wsId, nodeId: nodeHit.nodeId, title: nodeHit.title };
    }
    // 3) nothing usable → create a brand new same-name note (appears in tree + current Flow)
    const created = createNoteViaNewFile(q);
    if (created && created.nodeId) {
      invalidate();
      toast('未找到「' + q + '」，已自动创建同名笔记并跳转');
      return { type: 'note', kind: 'note', pocketId: activePocketId, itemId: created.id, nodeId: created.nodeId, title: created.name || q };
    }
    return null;
  }

  function navigateTo(hit) {
    if (!hit) return false;
    try {
      if (SKW.GlobalSearch && SKW.GlobalSearch.navigate) {
        const ok = SKW.GlobalSearch.navigate(hit);
        if (ok !== false) return true;
      }
    } catch (e) { /* fall through */ }
    try {
      if (hit.kind === 'note' && hit.itemId && SKW.app && SKW.app.openVaultNode) {
        const items = (SKW.Store.state.vault && SKW.Store.state.vault.items) || [];
        const item = items.find(i => i && i.id === hit.itemId);
        if (item) { SKW.app.openVaultNode(item); return true; }
      }
      if ((hit.kind === 'note' || hit.kind === 'node') && hit.nodeId && SKW.app && SKW.app.selectNode) {
        SKW.app.selectNode(hit.nodeId);
        return true;
      }
    } catch (e) { /* ignore */ }
    return false;
  }

  // Click entry point. `raw` is what sits between [[ ]] (prefixes note:/node:/block: allowed).
  function openTarget(raw) {
    let t;
    try { t = parseTarget(raw); } catch (e) { return false; }
    if (!t.query) return false;
    let hit = null;
    let idx = null;
    try {
      const s = (SKW.Store && SKW.Store.state) || {};
      idx = buildIndex();
      hit = resolveTarget(t, idx, s.activePocketId || null);
    } catch (e) { hit = null; }
    // note hit whose nodeId is dangling → try binding by node title, else create/bind below
    if (hit && hit.kind === 'note' && (!hit.nodeId || !idx || !idx.nodes.has(hit.nodeId))) {
      const n = pickPocket(idx && idx.nodesByTitle.get(String(hit.title || t.query).toLowerCase()), (SKW.Store.state || {}).activePocketId || null);
      const items = (SKW.Store.state.vault && SKW.Store.state.vault.items) || [];
      const item = items.find(i => i && i.id === hit.itemId);
      if (n && item) {
        item.nodeId = n.nodeId;
        persist();
        hit = { type: 'note', kind: 'note', pocketId: hit.pocketId, itemId: hit.itemId, nodeId: n.nodeId, title: hit.title };
      } else {
        hit = null;
      }
    }
    if (!hit) {
      try { hit = createTarget(t, (SKW.Store.state || {}).activePocketId || null); } catch (e) { hit = null; }
    }
    if (!hit) return false;
    const ok = navigateTo(hit);
    invalidate();
    return ok;
  }

  const BL = {
    scan,
    resolve,
    openTarget,
    jumpTo: openTarget,
    incoming,
    brokenOutgoing,
    countFor,
    invalidate,
    hasRefs: text => REF_RE_TEST.test(String(text || '')),
    // no-op kept so any stale caller (cached script / old hook) cannot break
    render() {},
    scheduleRefresh() {}
  };

  SKW.Backlinks = BL;
})();
