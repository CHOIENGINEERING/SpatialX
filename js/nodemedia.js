(function () {
  const SKW = window.SKW;
  const U = SKW.U;

  // 方块节点的媒体显示（每个节点独立保存在 node.map.mediaCfg，随所在 Flow 一起持久化）
  //   node.map.mediaCfg = {
  //     mode: 'cover' | 'overlay' | 'free' | 'hidden',
  //     blockId: '<media block id>'（也支持 compare 的 '<id>:left' / '<id>:right'）
  //     showSummary: true, showBorder: true,
  //     overlays: { [blockId]: {x, y, w, h} },                 // 覆盖模式：相对方块左上角的 px
  //     frees:    { [blockId]: {x, y, w, h, scale, bw, z, lock} } // 自由模式：Flow 画布世界坐标
  //   }
  const MODES = [
    { id: 'cover', label: '封面' },
    { id: 'overlay', label: '覆盖' },
    { id: 'free', label: '自由' },
    { id: 'hidden', label: '隐藏' }
  ];
  const MIN_W = 48, MIN_H = 36;
  const FREE_MIN_W = 72, FREE_MIN_H = 54;
  const FREE_Z_FRONT = 500;
  const FREE_Z_BACK = -1;
  const DIRS = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  let menuEl = null;
  let menuDocCleanup = null;
  let freeEdit = null; // { nodeId, blockId } 当前处于画布自由编辑态（不落盘）
  let suppressClickUntil = 0; // 双击进入自由编辑后吞掉紧随的 click（防止误开文档/媒体块）
  const dblTrack = {};
  const clickTimers = {};

  function mediaItems(node) {
    const out = [];
    ((node && node.doc_blocks) || []).forEach(b => {
      if (b.type === 'media' && b.src) {
        const kind = b.mediaType === 'video' ? 'video' : (b.mediaType === 'gif' || /\.gif(\?|$)/i.test(b.src) ? 'gif' : 'image');
        out.push({ id: b.id, src: b.src, kind, caption: b.caption || '' });
      } else if (b.type === 'compare') {
        if (b.left && b.left.src) out.push({ id: b.id + ':left', src: b.left.src, kind: 'image', caption: b.left.caption || '对比 · 左' });
        if (b.right && b.right.src) out.push({ id: b.id + ':right', src: b.right.src, kind: 'image', caption: b.right.caption || '对比 · 右' });
      }
    });
    return out;
  }

  function config(node) {
    const raw = (node && node.map && node.map.mediaCfg) || {};
    const items = mediaItems(node);
    const ids = items.map(i => i.id);
    // 图片 / GIF / 视频走同一套：默认封面缩略图，可双击进入覆盖/自由拖拽缩放；
    // 用户手动在「媒体」菜单里选了 封面/覆盖/自由/隐藏 照常生效（不再对 video 单独降级）。
    let mode = raw.mode;
    if (mode !== 'cover' && mode !== 'overlay' && mode !== 'free' && mode !== 'hidden') mode = items.length ? 'cover' : 'hidden';
    let blockId = raw.blockId && ids.indexOf(raw.blockId) >= 0 ? raw.blockId : ((items[0] || {}).id || '');
    const overlays = raw.overlays || {};
    const frees = raw.frees || {};
    return {
      raw, items, mode, blockId,
      current: items.find(i => i.id === blockId) || null,
      showSummary: raw.showSummary !== false,
      showBorder: raw.showBorder !== false,
      overlaySaved: overlays[blockId] || null,
      freeSaved: frees[blockId] || null
    };
  }

  function clampNum(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // 当前生效的覆盖矩形（没存过 = 铺满方块）；锁定态永远收在方块内（旧数据里拖出方块的坐标也会被吸回）
  function overlayRect(node, g, c) {
    c = c || config(node);
    const o = c.overlaySaved || {};
    const w = typeof o.w === 'number' ? clampNum(o.w, 24, g.w) : g.w;
    const h = typeof o.h === 'number' ? clampNum(o.h, 24, g.h) : g.h;
    const x = clampNum(typeof o.x === 'number' ? o.x : 0, 0, Math.max(0, g.w - w));
    const y = clampNum(typeof o.y === 'number' ? o.y : 0, 0, Math.max(0, g.h - h));
    return { x, y, w, h };
  }

  function ensureCfg(node) {
    if (!node.map.mediaCfg || typeof node.map.mediaCfg !== 'object') node.map.mediaCfg = {};
    return node.map.mediaCfg;
  }

  function saveOverlay(node, blockId, rect, persist) {
    const cfg = ensureCfg(node);
    const ovs = cfg.overlays = Object.assign({}, cfg.overlays || {});
    ovs[blockId] = {
      x: Math.round(rect.x), y: Math.round(rect.y),
      w: Math.max(MIN_W, Math.round(rect.w)), h: Math.max(MIN_H, Math.round(rect.h))
    };
    if (persist && SKW.app && SKW.app.persist) SKW.app.persist();
  }

  // ---------- 自由模式（画布世界坐标）----------
  function defaultFreeRect(g) {
    const w = Math.max(220, Math.round(g.w * 0.95));
    const h = Math.max(150, Math.round(w * 0.72));
    return { x: Math.round(g.x + (g.w - w) / 2), y: Math.round(g.y + (g.h - h) / 2), w, h };
  }

  function freeRect(node, g, c) {
    c = c || config(node);
    const s = c.freeSaved;
    if (s) {
      const w = Math.max(FREE_MIN_W, Number(s.w) || 200);
      const h = Math.max(FREE_MIN_H, Number(s.h) || 140);
      return {
        x: Number(s.x) || 0, y: Number(s.y) || 0, w, h,
        scale: Number(s.scale) || 1,
        bw: Number(s.bw) || w,
        z: typeof s.z === 'number' ? s.z : FREE_Z_FRONT,
        lock: s.lock !== false
      };
    }
    const d = defaultFreeRect(g);
    return Object.assign(d, { scale: 1, bw: d.w, z: FREE_Z_FRONT, lock: true });
  }

  function saveFree(node, blockId, rect, persist) {
    const cfg = ensureCfg(node);
    const frees = cfg.frees = Object.assign({}, cfg.frees || {});
    const prev = frees[blockId] || {};
    const w = Math.max(FREE_MIN_W, Math.round(Number(rect.w) || FREE_MIN_W));
    const h = Math.max(FREE_MIN_H, Math.round(Number(rect.h) || FREE_MIN_H));
    const bw = Number(rect.bw) || Number(prev.bw) || w;
    const scale = rect.scale !== undefined ? Math.round(Number(rect.scale) * 100) / 100 : Math.round((w / bw) * 100) / 100;
    frees[blockId] = {
      x: Math.round(Number(rect.x) || 0),
      y: Math.round(Number(rect.y) || 0),
      w, h,
      scale,
      bw,
      z: typeof rect.z === 'number' ? rect.z : (typeof prev.z === 'number' ? prev.z : FREE_Z_FRONT),
      lock: rect.lock !== undefined ? !!rect.lock : (prev.lock !== undefined ? !!prev.lock : true)
    };
    if (persist && SKW.app && SKW.app.persist) SKW.app.persist();
    return frees[blockId];
  }

  function seedFromOverlay(node, g, c) {
    // 自由编辑起点 = 覆盖矩形原样（世界坐标），保证进出编辑态时尺寸/位置不跳
    const o = overlayRect(node, g, c);
    return {
      x: Math.round(g.x + o.x), y: Math.round(g.y + o.y),
      w: Math.max(FREE_MIN_W, Math.round(o.w)), h: Math.max(FREE_MIN_H, Math.round(o.h))
    };
  }

  function seedFromDom(nodeId, domEl) {
    const vp = SKW.Canvas && SKW.Canvas.els && SKW.Canvas.els.viewport;
    const view = (SKW.Canvas && SKW.Canvas.view) || { x: 0, y: 0, k: 1 };
    if (!domEl || !vp) return null;
    const cr = domEl.getBoundingClientRect(), vr = vp.getBoundingClientRect();
    if (!cr.width || !cr.height) return null;
    const k = view.k || 1;
    let w = cr.width / k, h = cr.height / k;
    let x = (cr.left - vr.left - view.x) / k, y = (cr.top - vr.top - view.y) / k;
    if (w < 200) {
      const cx = x + w / 2, cy = y + h / 2, asp = (w && h) ? (h / w) : 0.72;
      w = 200; h = Math.round(w * asp);
      x = cx - w / 2; y = cy - h / 2;
    }
    return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
  }

  function seedFreeRect(node, g, c, fromMode) {
    if (fromMode === 'overlay') return seedFromOverlay(node, g, c);
    if (fromMode === 'cover') {
      const card = cardOf(node.id);
      const coverEl = card && card.querySelector('.node-media-cover');
      const seeded = seedFromDom(node.id, coverEl);
      if (seeded) return seeded;
    }
    return defaultFreeRect(g);
  }

  function ensureFree(node, g, c, fromMode) {
    c = c || config(node);
    if (c.freeSaved) return c.freeSaved;
    const r = seedFreeRect(node, g, c, fromMode);
    return saveFree(node, c.blockId, Object.assign({ bw: r.w, scale: 1, z: FREE_Z_FRONT, lock: true }, r), false);
  }

  function setMode(node, mode) {
    const cfg = ensureCfg(node);
    const c = config(node);
    if (SKW.NodeVideo && SKW.NodeVideo.captureNow) SKW.NodeVideo.captureNow(node.id, c.blockId);
    const prevMode = c.mode;
    cfg.mode = mode;
    if (!cfg.blockId && c.blockId) cfg.blockId = c.blockId;
    if (mode === 'overlay' && c.current) {
      const g = SKW.FlowMap.geom(node);
      const ovs = cfg.overlays = Object.assign({}, cfg.overlays || {});
      if (!ovs[c.blockId]) ovs[c.blockId] = { x: 0, y: 0, w: g.w, h: g.h };
    }
    if (mode === 'free' && c.current) {
      const g = SKW.FlowMap.geom(node);
      const frees = cfg.frees || {};
      if (!frees[c.blockId]) ensureFree(node, g, c, prevMode);
    }
    if (mode !== 'free' && freeEdit && freeEdit.nodeId === node.id) freeEdit = null;
    if (SKW.app && SKW.app.persist) SKW.app.persist();
  }

  function resolvedSrc(item) {
    return (SKW.Store && SKW.Store.resolveSrc) ? SKW.Store.resolveSrc(item.src) : item.src;
  }

  function mediaTag(item, cls, node) {
    const url = U.esc(resolvedSrc(item));
    if (item.kind === 'video') {
      // 已开启「同步视频」的节点视频不要 #t=0.1 首帧片段：由 NodeVideo 按文档侧进度定位，避免片段跳转顶掉同步进度
      const synced = !!(node && SKW.NodeVideo && SKW.NodeVideo.isSynced && SKW.NodeVideo.isSynced(node, item.id));
      const frag = synced ? '' : '#t=0.1';
      return `<video class="${cls}" data-media-block="${U.esc(item.id)}" src="${url}${frag}" muted loop playsinline preload="metadata"></video>`;
    }
    return `<img class="${cls}" data-media-block="${U.esc(item.id)}" src="${url}" alt="" draggable="false">`;
  }

  function coverHTML(node, g, c) {
    c = c || config(node);
    if (c.mode !== 'cover' || !c.current) return '';
    const it = c.current;
    const badge = it.kind === 'video' ? '<span class="nmc-badge">▶</span>' : (it.kind === 'gif' ? '<span class="nmc-badge">GIF</span>' : '');
    return `<div class="node-media-cover" data-block-id="${U.esc(it.id)}" title="${U.esc((it.caption || '封面缩略图') + ' · 单击在右侧打开 · 双击自由拖到画布')}">${mediaTag(it, 'nmc-media', node)}${badge}</div>`;
  }

  function overlayHTML(node, g, c) {
    c = c || config(node);
    if (c.mode !== 'overlay' || !c.current) return '';
    const it = c.current;
    const r = overlayRect(node, g, c);
    const title = node.title || '未命名';
    const sum = (c.showSummary && SKW.FlowMap && SKW.FlowMap.summaryOf) ? SKW.FlowMap.summaryOf(node) : '';
    // 锁定态不渲染缩放手柄（避免命中内部媒体）；要缩放/拖出 → 双击进入自由编辑
    // 名字/摘要固定在方块左上角（跟随方块，不随图片拖走），所以覆盖后始终看得见「名 + 图」
    return `<div class="node-media-overlay${c.showBorder ? ' has-border' : ''}" data-block-id="${U.esc(it.id)}" title="拖动方块 = 整体移动（含媒体）· 双击进入自由编辑" ` +
      `style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px">` +
      `${mediaTag(it, 'nmo-media', node)}</div>` +
      `<div class="node-media-cap"><div class="nmo-title">${U.esc(title)}</div>` +
      (sum ? `<div class="nmo-summary">${U.esc(sum)}</div>` : '') + `</div>`;
  }

  // 锁定态（覆盖 / 缩略图 / 卡片）：拖拽一律作用于整个方块（节点 + 覆盖媒体一起动），
  // 绝不拦截 canvas 的节点拖拽，也不允许单独拖走媒体 —— 只有双击进入自由编辑态才可拖出/缩放。
  function intercepts(node, e) {
    return false;
  }

  function cardOf(nodeId) {
    const layer = SKW.Canvas && SKW.Canvas.els && SKW.Canvas.els.nodes;
    if (!layer) return null;
    return Array.from(layer.querySelectorAll('.node-card')).find(c => c.dataset.nodeId === nodeId) || null;
  }

  function freeElOf(nodeId) {
    const layer = SKW.Canvas && SKW.Canvas.els && SKW.Canvas.els.nodes;
    if (!layer) return null;
    return Array.from(layer.querySelectorAll('.node-free-media')).find(c => c.dataset.nodeId === nodeId) || null;
  }

  function zoomK() { return (SKW.Canvas && SKW.Canvas.view && SKW.Canvas.view.k) || 1; }

  // 双击判定（不依赖 dblclick 事件：单击会触发重绘，DOM 被替换后 dblclick 会丢）
  function hitDbl(key, nodeId) {
    const now = Date.now();
    const prev = dblTrack[key];
    dblTrack[key] = { id: nodeId, t: now };
    return !!(prev && prev.id === nodeId && (now - prev.t) < 420);
  }

  function isEditingFree(nodeId, blockId) {
    return !!(freeEdit && freeEdit.nodeId === nodeId && freeEdit.blockId === blockId);
  }

  function enterFreeEdit(nodeId, blockId) {
    freeEdit = { nodeId, blockId };
    if (SKW.Canvas && SKW.Canvas.renderNodes) SKW.Canvas.renderNodes();
    if (SKW.app && SKW.app.toast) SKW.app.toast('自由编辑：鼠标拖动移动 · 拖边/角缩放 · 双击或「确定」退出');
  }

  function exitFreeEdit() {
    if (!freeEdit) return;
    const fe = freeEdit;
    const node = SKW.Store.state.nodes.find(n => n.id === fe.nodeId);
    if (SKW.NodeVideo && SKW.NodeVideo.captureNow) SKW.NodeVideo.captureNow(fe.nodeId, fe.blockId);
    // 点「✓确定」/ 点外面 / Esc：媒体若压在所属方块上 → 自动吸附并锁定回该方块（覆盖模式 = 一个整体）
    if (node && snapBackIfOverNode(node, fe.blockId)) return;
    freeEdit = null;
    if (SKW.Canvas && SKW.Canvas.renderNodes) SKW.Canvas.renderNodes();
  }

  function toggleFreeEdit(nodeId, blockId) {
    if (isEditingFree(nodeId, blockId)) { exitFreeEdit(); return; }
    enterFreeEdit(nodeId, blockId);
  }

  // ---------- 吸附回方块（自由 → 覆盖锁定） ----------
  function freeWorldRect(nodeId) {
    const el = freeElOf(nodeId);
    if (!el) return null;
    const w = parseFloat(el.style.width) || 0, h = parseFloat(el.style.height) || 0;
    if (!w || !h) return null;
    return { x: parseFloat(el.style.left) || 0, y: parseFloat(el.style.top) || 0, w, h };
  }

  function rectsOverlapArea(a, b) {
    const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    return x * y;
  }

  // 覆盖矩形（方块局部坐标）收进方块范围内（吸附）
  function seatInNode(g, r) {
    const maxW = Math.max(1, g.w), maxH = Math.max(1, g.h);
    const w = clampNum(Math.round(r.w), Math.min(MIN_W, maxW), maxW);
    const h = clampNum(Math.round(r.h), Math.min(MIN_H, maxH), maxH);
    const x = clampNum(Math.round(r.x), 0, maxW - w);
    const y = clampNum(Math.round(r.y), 0, maxH - h);
    return { x, y, w, h };
  }

  // 自由媒体压在所属方块内/上方 → 吸附为方块内覆盖（overlay）并锁定
  function snapBackIfOverNode(node, blockId) {
    const c = config(node);
    if (!node || c.mode !== 'free') return false;
    const bid = blockId || c.blockId;
    if (!bid || !c.items.some(i => i.id === bid)) return false;
    if (SKW.NodeVideo && SKW.NodeVideo.captureNow) SKW.NodeVideo.captureNow(node.id, bid);
    const r = freeWorldRect(node.id);
    if (!r) return false;
    const g = SKW.FlowMap.geom(node);
    const margin = 12;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    const centerIn = cx >= g.x - margin && cx <= g.x + g.w + margin && cy >= g.y - margin && cy <= g.y + g.h + margin;
    const overlap = rectsOverlapArea(r, { x: g.x, y: g.y, w: g.w, h: g.h });
    const ratio = overlap / Math.max(1, Math.min(r.w * r.h, g.w * g.h));
    if (!centerIn && ratio < 0.5) return false;
    const local = seatInNode(g, { x: r.x - g.x, y: r.y - g.y, w: r.w, h: r.h });
    saveOverlay(node, bid, local, false);
    const cfg = ensureCfg(node);
    cfg.blockId = bid;
    cfg.mode = 'overlay';
    if (cfg.frees && cfg.frees[bid]) {
      cfg.frees = Object.assign({}, cfg.frees);
      delete cfg.frees[bid];
    }
    freeEdit = null;
    if (SKW.app && SKW.app.persist) SKW.app.persist();
    if (SKW.Canvas && SKW.Canvas.renderNodes) SKW.Canvas.renderNodes();
    syncMenuValues(node, g);
    return true;
  }

  // 从方块内媒体（封面 / 覆盖 / 预览 / 节点上的媒体）进入画布自由编辑态
  function promoteToFree(node, from, blockId, domEl) {
    const g = SKW.FlowMap.geom(node);
    const c = config(node);
    const bid = blockId || c.blockId;
    if (!bid || !c.items.some(i => i.id === bid)) return;
    const cfg = ensureCfg(node);
    const cc = Object.assign({}, c, { blockId: bid, current: c.items.find(i => i.id === bid) || c.current });
    // 起点取「当前视觉位置」（覆盖矩形 / 封面缩略图），不复用旧 free 坐标
    let rect;
    if (from === 'overlay' || c.mode === 'overlay') rect = seedFromOverlay(node, g, cc);
    else rect = seedFromDom(node.id, domEl) || seedFromCoverDom(node, g) || defaultFreeRect(g);
    saveFree(node, bid, Object.assign({ bw: rect.w, scale: 1, z: FREE_Z_FRONT, lock: true }, rect), false);
    cfg.blockId = bid;
    cfg.mode = 'free';
    freeEdit = { nodeId: node.id, blockId: bid };
    if (SKW.app && SKW.app.persist) SKW.app.persist();
    if (SKW.Canvas && SKW.Canvas.renderNodes) SKW.Canvas.renderNodes();
    if (SKW.app && SKW.app.toast) SKW.app.toast('自由编辑：拖动移动 / 拉边角缩放 / 拖回方块内松手或点「✓确定」自动吸附锁定');
  }

  function seedFromCoverDom(node, g) {
    const card = cardOf(node.id);
    const coverEl = card && card.querySelector('.node-media-cover');
    return seedFromDom(node.id, coverEl) || defaultFreeRect(g);
  }

  // ---------- 画布自由媒体渲染（节点层内，随 #world 视图平移/缩放） ----------
  function renderFree(layer) {
    if (!layer) return;
    if (freeEdit) {
      const n = SKW.Store.state.nodes.find(x => x.id === freeEdit.nodeId);
      const c = n && config(n);
      if (!n || !c || c.mode !== 'free' || c.blockId !== freeEdit.blockId) freeEdit = null;
    }
    const flowIds = SKW.Canvas && SKW.Canvas.flowIds;
    SKW.Store.state.nodes.forEach(node => {
      const c = config(node);
      if (c.mode !== 'free' || !c.current) return;
      if (flowIds && !flowIds.has(node.id)) return;
      const g = SKW.FlowMap.geom(node);
      const r = freeRect(node, g, c);
      const editing = isEditingFree(node.id, c.blockId);
      const it = c.current;
      const el = document.createElement('div');
      el.className = 'node-free-media' + (editing ? ' is-editing' : '') + (c.showBorder ? ' has-border' : '');
      el.dataset.nodeId = node.id;
      el.dataset.blockId = c.blockId;
      el.style.left = r.x + 'px';
      el.style.top = r.y + 'px';
      el.style.width = r.w + 'px';
      el.style.height = r.h + 'px';
      el.style.zIndex = String(r.z);
      const badge = it.kind === 'video' ? '<span class="nfm-badge">▶ 视频</span>'
        : (it.kind === 'gif' ? '<span class="nfm-badge">GIF</span>' : '');
      const handles = editing ? DIRS.map(d => `<span class="nfm-handle nfm-h-${d}" data-dir="${d}"></span>`).join('') : '';
      const isVid = it.kind === 'video';
      const synced = !!(isVid && SKW.NodeVideo && SKW.NodeVideo.isSynced && SKW.NodeVideo.isSynced(node, c.blockId));
      const iT = (s) => (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;
      const syncBtn = isVid
        ? `<button type="button" data-act="sync" class="nfm-sync${synced ? ' active' : ''}" aria-pressed="${synced ? 'true' : 'false'}" title="${U.esc(iT('同步视频：与右侧文档视频同步（播放/暂停、进度、静音、循环）；再点取消'))}">${U.esc(iT('同步视频'))}</button>`
        : '';
      const bar = editing
        ? `<div class="nfm-bar">` +
            `<span class="nfm-tag">自由</span>` +
            `<button type="button" data-act="front" title="置前（浮到节点上方）">置前</button>` +
            `<button type="button" data-act="back" title="置后（放到节点下方）">置后</button>` +
            `<button type="button" data-act="cover" title="回到节点右上角缩略图">缩略图</button>` +
            `<button type="button" data-act="overlay" title="回到节点方块内覆盖">覆盖</button>` +
            `<button type="button" data-act="hidden" title="回到普通卡片（隐藏媒体）">卡片</button>` +
            syncBtn +
            `<button type="button" data-act="done" class="nfm-done">✓ 确定</button>` +
          `</div>`
        : '';
      el.innerHTML =
        `<div class="nfm-wrap">${mediaTag(it, 'nfm-media', node)}` +
          `<div class="nfm-cap">${U.esc(node.title || '')}</div>${badge}</div>` +
        `${handles}${bar}`;
      layer.appendChild(el);
      attachFree(el, node, g, c, r, editing);
    });
    // 画布节点视频与右侧文档视频的同步标记 / 状态恢复（节点重绘后重新挂上）
    if (SKW.NodeVideo && SKW.NodeVideo.applySync) SKW.NodeVideo.applySync();
  }

  // 同步按钮高亮状态刷新（NodeVideo 切换/恢复同步后回写模式栏）
  function refreshSyncButtons(nodeId, blockId) {
    document.querySelectorAll('.node-free-media .nfm-bar button[data-act="sync"]').forEach(btn => {
      const el = btn.closest('.node-free-media');
      if (!el || (nodeId && el.dataset.nodeId !== nodeId)) return;
      const bid = blockId || el.dataset.blockId;
      if (blockId && el.dataset.blockId && el.dataset.blockId !== blockId) return;
      const on = !!(SKW.NodeVideo && SKW.NodeVideo.isSynced && SKW.NodeVideo.isSynced(nodeId || el.dataset.nodeId, bid));
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function attachFree(el, node, g, c, r0, editing) {
    const item = c.current;
    const st = { bw: r0.bw, z: r0.z, lock: r0.lock !== false };
    let lastDragAt = 0;

    const rectOf = () => {
      const w = parseFloat(el.style.width) || r0.w;
      const h = parseFloat(el.style.height) || r0.h;
      return {
        x: parseFloat(el.style.left) || 0, y: parseFloat(el.style.top) || 0,
        w, h, bw: st.bw, scale: w / (st.bw || w), z: st.z, lock: st.lock
      };
    };
    const apply = r => {
      el.style.left = Math.round(r.x) + 'px';
      el.style.top = Math.round(r.y) + 'px';
      el.style.width = Math.round(r.w) + 'px';
      el.style.height = Math.round(r.h) + 'px';
      el.style.zIndex = String(r.z !== undefined ? r.z : st.z);
    };

    // 拖动自由媒体（编辑态直接可拖；非编辑态也支持整块拖到新位置/拖回方块，单击仍走 click 选择）
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      if (e.target.closest && e.target.closest('.nfm-handle, .nfm-bar')) return;
      e.stopPropagation();
      e.preventDefault();
      const start = rectOf();
      const sx = e.clientX, sy = e.clientY;
      let moved = false;
      const onMove = ev => {
        const dx = (ev.clientX - sx) / zoomK(), dy = (ev.clientY - sy) / zoomK();
        if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 3) moved = true;
        if (!moved) return;
        apply({ x: start.x + dx, y: start.y + dy, w: start.w, h: start.h, z: st.z });
        syncMenuValues(node, g);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (!moved) return;
        lastDragAt = Date.now();
        clearTimeout(clickTimers[node.id + '|' + item.id]);
        // 拖到方块内部/上方松手 → 自动吸附并锁定回该方块（整体绑定）
        if (snapBackIfOverNode(node, item.id)) {
          if (SKW.app && SKW.app.toast) SKW.app.toast('已吸附并锁定回方块（拖动方块 = 整体移动）');
          return;
        }
        saveFree(node, item.id, rectOf(), true);
        syncMenuValues(node, g);
        if (SKW.app && SKW.app.toast && editing) SKW.app.toast('媒体已移动到画布新位置');
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    el.addEventListener('click', e => {
      if (e.target.closest && e.target.closest('.nfm-handle, .nfm-bar')) return;
      e.stopPropagation();
      if (Date.now() - lastDragAt < 160) return; // 刚拖完不算点击
      if (editing) {
        // 编辑态单击同步中的视频 = 播放/暂停（经 NodeVideo 同步到右侧文档视频）
        if (item.kind === 'video' && SKW.NodeVideo && SKW.NodeVideo.isSynced && SKW.NodeVideo.isSynced(node.id, item.id)) {
          const v = el.querySelector('video');
          if (v) {
            if (v.paused) { try { const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch (e2) { /* ignore */ } }
            else { try { v.pause(); } catch (e2) { /* ignore */ } }
          }
        }
        return;
      }
      clearTimeout(clickTimers[node.id + '|' + item.id]);
      clickTimers[node.id + '|' + item.id] = setTimeout(() => {
        const styleOnly = !!(SKW.CanvasShow && SKW.CanvasShow.isStyleMode && SKW.CanvasShow.isStyleMode());
        const noteClick = !(SKW.app && SKW.app.nodeOpensDoc) || SKW.app.nodeOpensDoc(node);
        const keepDoc = styleOnly || !noteClick;
        if (SKW.app && SKW.app.selectNode) SKW.app.selectNode(node.id, keepDoc ? { keepDoc: true } : undefined);
        if (!keepDoc && item.id.indexOf(':') < 0 && SKW.Doc && SKW.Doc.openMediaBlock) SKW.Doc.openMediaBlock(node.id, item.id);
      }, 340);
    });

    el.addEventListener('dblclick', e => {
      if (e.target.closest && e.target.closest('.nfm-handle, .nfm-bar')) return;
      e.stopPropagation();
      e.preventDefault();
      clearTimeout(clickTimers[node.id + '|' + item.id]);
      toggleFreeEdit(node.id, item.id);
    });

    if (!editing) return;

    // 拖动边 / 角缩放（保持比例 / 自由拉伸）
    el.querySelectorAll('.nfm-handle').forEach(h => {
      h.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        const dir = h.dataset.dir || '';
        const s = rectOf();
        const sx = e.clientX, sy = e.clientY;
        const onMove = ev => {
          const dx = (ev.clientX - sx) / zoomK(), dy = (ev.clientY - sy) / zoomK();
          let x = s.x, y = s.y, w = s.w, hh = s.h;
          if (dir.indexOf('e') >= 0) w = s.w + dx;
          if (dir.indexOf('w') >= 0) w = s.w - dx;
          if (dir.indexOf('s') >= 0) hh = s.h + dy;
          if (dir.indexOf('n') >= 0) hh = s.h - dy;
          if (s.lock) {
            const asp = (s.h > 0 && s.w > 0) ? (s.w / s.h) : 1.5;
            if (dir === 'n' || dir === 's') w = hh * asp;
            else hh = w / asp;
          }
          w = Math.max(FREE_MIN_W, w);
          hh = Math.max(FREE_MIN_H, hh);
          if (s.lock && (dir === 'n' || dir === 's')) {
            // 已按比例算 w，无需再改
          }
          if (dir.indexOf('w') >= 0) x = s.x + (s.w - w);
          if (dir.indexOf('n') >= 0) y = s.y + (s.h - hh);
          apply({ x, y, w, h: hh, z: st.z });
          syncMenuValues(node, g);
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          // 缩放后仍压在所属方块上 → 自动吸附回方块内覆盖并锁定
          if (snapBackIfOverNode(node, item.id)) {
            if (SKW.app && SKW.app.toast) SKW.app.toast('已吸附并锁定回方块（拖动方块 = 整体移动）');
            return;
          }
          saveFree(node, item.id, rectOf(), true);
          syncMenuValues(node, g);
          if (SKW.app && SKW.app.toast) SKW.app.toast('媒体尺寸已更新');
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });

    // 工具条：置前 / 置后 / 回缩略图 / 覆盖 / 卡片 / 确定
    el.querySelectorAll('.nfm-bar button').forEach(btn => {
      btn.addEventListener('pointerdown', e => e.stopPropagation());
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const act = btn.dataset.act;
        const cur = config(node);
        const s = cur.freeSaved || {};
        const gnode = SKW.FlowMap.geom(node);
        const r = rectOf();
        if (act === 'done') { if (SKW.NodeVideo && SKW.NodeVideo.captureNow) SKW.NodeVideo.captureNow(node.id, item.id); exitFreeEdit(); return; }
        if (act === 'sync') {
          if (SKW.NodeVideo && SKW.NodeVideo.toggleSync) {
            const on = SKW.NodeVideo.toggleSync(node.id, item.id);
            btn.classList.toggle('active', !!on);
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
            if (SKW.app && SKW.app.toast) SKW.app.toast(on ? '已开启视频同步：画布视频跟随右侧文档视频' : '已取消视频同步');
          }
          return;
        }
        if (act === 'front' || act === 'back') {
          let z;
          if (act === 'front') {
            const all = Object.values(ensureCfg(node).frees || {}).map(x => Number(x.z) || 0);
            z = Math.max(FREE_Z_FRONT, (Math.max.apply(null, all.concat([0])) + 10));
            if (r.z >= z) z = r.z + 10;
          } else {
            const all = Object.values(ensureCfg(node).frees || {}).map(x => Number(x.z) || 0);
            z = Math.min(FREE_Z_BACK, Math.min.apply(null, all.concat([0])) - 1);
            if (r.z <= z) z = r.z - 1;
          }
          st.z = z;
          el.style.zIndex = String(z);
          saveFree(node, item.id, Object.assign({}, r, { z }), true);
          syncMenuValues(node, gnode);
          if (SKW.app && SKW.app.toast) SKW.app.toast(act === 'front' ? '已置前（浮到节点上方）' : '已置后（放到节点下方）');
          return;
        }
        if (act === 'cover') { setMode(node, 'cover'); exitFreeEdit(); if (SKW.Canvas) SKW.Canvas.renderNodes(); if (SKW.app && SKW.app.toast) SKW.app.toast('已回到右上角缩略图'); return; }
        if (act === 'hidden') { setMode(node, 'hidden'); exitFreeEdit(); if (SKW.Canvas) SKW.Canvas.renderNodes(); if (SKW.app && SKW.app.toast) SKW.app.toast('已回到普通卡片'); return; }
        if (act === 'overlay') {
          const local = seatInNode(gnode, { x: r.x - gnode.x, y: r.y - gnode.y, w: r.w, h: r.h });
          saveOverlay(node, item.id, local, false);
          const cfg2 = ensureCfg(node);
          if (cfg2.frees && cfg2.frees[item.id]) { cfg2.frees = Object.assign({}, cfg2.frees); delete cfg2.frees[item.id]; }
          setMode(node, 'overlay');
          exitFreeEdit();
          if (SKW.Canvas) SKW.Canvas.renderNodes();
          if (SKW.app && SKW.app.toast) SKW.app.toast('已回方块内覆盖（锁定，拖动方块 = 整体移动）');
          return;
        }
      });
    });
  }

  // 方块内媒体（覆盖 / 缩略图）：锁定态拖拽一律命中方块容器（canvas 拖整个方块 + 媒体同步移动），
  // 只有双击方块内媒体 / 方块本身才进入自由编辑态（可拖出/缩放）。
  function attach(card, node, g) {
    const c = config(node);
    const coverEl = card.querySelector('.node-media-cover');
    if (coverEl) {
      coverEl.addEventListener('pointerdown', e => {
        e.stopPropagation();
        if (e.button !== 0) return;
        if (hitDbl('cover', node.id)) {
          e.preventDefault();
          suppressClickUntil = Date.now() + 420;
          promoteToFree(node, 'cover');
        }
      });
      coverEl.addEventListener('click', e => {
        e.stopPropagation();
        if (Date.now() < suppressClickUntil) return; // 双击进入自由编辑中，别误开文档
        const it = c.current;
        if (!it) return;
        const styleOnly = !!(SKW.CanvasShow && SKW.CanvasShow.isStyleMode && SKW.CanvasShow.isStyleMode());
        const noteClick = !(SKW.app && SKW.app.nodeOpensDoc) || SKW.app.nodeOpensDoc(node);
        if (styleOnly || !noteClick) { if (SKW.app && SKW.app.selectNode) SKW.app.selectNode(node.id, { keepDoc: true }); }
        else if (it.id.indexOf(':') < 0 && SKW.Doc && SKW.Doc.openMediaBlock) SKW.Doc.openMediaBlock(node.id, it.id);
        else if (SKW.app && SKW.app.selectNode) SKW.app.selectNode(node.id);
      });
    }
    // 节点上普通媒体预览缩略图：双击也可进入画布自由编辑
    const prevEl = card.querySelector('.node-preview-media');
    if (prevEl) {
      prevEl.addEventListener('pointerdown', e => {
        e.stopPropagation();
        if (e.button !== 0) return;
        if (hitDbl('preview', node.id)) {
          e.preventDefault();
          const fm = SKW.FlowMap && SKW.FlowMap.firstMedia ? SKW.FlowMap.firstMedia(node) : null;
          if (fm) promoteToFree(node, 'preview', fm.id, prevEl);
        }
      });
    }
    if (!c.current || (c.mode !== 'overlay' && c.mode !== 'cover')) return;
    // 捕获阶段监听：只识别「双击」进入自由编辑，其余 pointerdown 原样放行给 canvas → 拖整个方块
    card.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('.node-actions, .node-handle, button, .node-media-cover, .node-media-in, .node-xref, .node-preview-media, .nmo-handle, .node-video')) return;
      if (!hitDbl('node', node.id)) return;
      e.stopPropagation();
      e.preventDefault();
      suppressClickUntil = Date.now() + 420;
      promoteToFree(node, c.mode === 'overlay' ? 'overlay' : 'cover', c.blockId);
    }, true);
  }


  // 点击外部 / Esc 退出自由编辑（保留位置尺寸）
  document.addEventListener('pointerdown', e => {
    if (!freeEdit) return;
    const t = e.target;
    if (t && t.closest && (t.closest('.node-free-media.is-editing') || t.closest('#node-media-menu') || t.closest('.node-actions'))) return;
    exitFreeEdit();
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && freeEdit) { e.stopPropagation(); exitFreeEdit(); }
  }, true);

  // ---------- 设置菜单（节点操作条「媒体」按钮） ----------
  function closeMenu() {
    if (menuDocCleanup) { menuDocCleanup(); menuDocCleanup = null; }
    if (menuEl && menuEl.parentNode) menuEl.parentNode.removeChild(menuEl);
    menuEl = null;
  }

  function overlayElOf(nodeId) {
    const card = cardOf(nodeId);
    return card ? card.querySelector('.node-media-overlay') : null;
  }

  function syncMenuValues(node, g) {
    if (!menuEl || menuEl.dataset.nodeId !== node.id) return;
    const c = config(node);
    let r = null;
    if (c.mode === 'free') {
      const el = freeElOf(node.id);
      if (!el) return;
      const s = c.freeSaved || {};
      const w = parseFloat(el.style.width) || 0, h = parseFloat(el.style.height) || 0;
      const bw = Number(s.bw) || w || 1;
      r = {
        x: parseFloat(el.style.left) || 0, y: parseFloat(el.style.top) || 0,
        w, h, scale: Math.round((w / bw) * 100)
      };
    } else {
      const ov = overlayElOf(node.id);
      if (!ov) return;
      r = { x: parseFloat(ov.style.left) || 0, y: parseFloat(ov.style.top) || 0, w: parseFloat(ov.style.width) || g.w, h: parseFloat(ov.style.height) || g.h };
    }
    menuEl.querySelectorAll('[data-num]').forEach(inp => {
      if (document.activeElement === inp) return;
      const k = inp.dataset.num;
      if (r[k] !== undefined) inp.value = Math.round(r[k]);
    });
  }

  function applyMenuValue(node, g, key, val, persist) {
    const c = config(node);
    const n = Number(val);
    if (!isFinite(n)) return;
    if (c.mode === 'free') {
      const el = freeElOf(node.id);
      if (!el || !c.blockId) return;
      const s = c.freeSaved || {};
      const ow = parseFloat(el.style.width) || 200, oh = parseFloat(el.style.height) || 140;
      const bw = Number(s.bw) || ow;
      const r = {
        x: parseFloat(el.style.left) || 0, y: parseFloat(el.style.top) || 0, w: ow, h: oh,
        bw, scale: s.scale || (ow / bw), z: typeof s.z === 'number' ? s.z : FREE_Z_FRONT,
        lock: s.lock !== false
      };
      if (key === 'w') r.w = Math.max(FREE_MIN_W, n);
      else if (key === 'h') r.h = Math.max(FREE_MIN_H, n);
      else if (key === 'x') r.x = n;
      else if (key === 'y') r.y = n;
      else if (key === 'scale') {
        const sc = Math.max(0.1, Math.min(4, n / 100));
        const nw = Math.max(FREE_MIN_W, Math.round(bw * sc));
        const nh = Math.max(FREE_MIN_H, Math.round(oh * (nw / ow)));
        r.x = r.x + (ow - nw) / 2;
        r.y = r.y + (oh - nh) / 2;
        r.w = nw; r.h = nh; r.scale = sc;
      }
      el.style.left = Math.round(r.x) + 'px'; el.style.top = Math.round(r.y) + 'px';
      el.style.width = Math.round(r.w) + 'px'; el.style.height = Math.round(r.h) + 'px';
      el.style.zIndex = String(r.z);
      if (persist) saveFree(node, c.blockId, r, true);
      syncMenuValues(node, g);
      return;
    }
    const ov = overlayElOf(node.id);
    if (!ov || !c.blockId) return;
    let r = {
      x: parseFloat(ov.style.left) || 0, y: parseFloat(ov.style.top) || 0,
      w: parseFloat(ov.style.width) || g.w, h: parseFloat(ov.style.height) || g.h
    };
    if (key === 'w') r.w = Math.max(MIN_W, n);
    else if (key === 'h') r.h = Math.max(MIN_H, n);
    else if (key === 'x') r.x = n;
    else if (key === 'y') r.y = n;
    ov.style.left = Math.round(r.x) + 'px'; ov.style.top = Math.round(r.y) + 'px';
    ov.style.width = Math.round(r.w) + 'px'; ov.style.height = Math.round(r.h) + 'px';
    if (persist) saveOverlay(node, c.blockId, r, true);
    syncMenuValues(node, g);
  }

  function openMenu(nodeId, anchor) {
    closeMenu();
    const vp = document.getElementById('canvas-viewport');
    const node = SKW.Store.state.nodes.find(n => n.id === nodeId);
    if (!vp || !node) return;
    const g = SKW.FlowMap.geom(node);
    const c = config(node);
    const o = overlayRect(node, g, c);
    const fr = freeRect(node, g, c);

    const menu = document.createElement('div');
    menu.id = 'node-media-menu';
    menu.className = 'node-menu node-media-menu';
    menu.dataset.nodeId = node.id;
    menu.addEventListener('pointerdown', e => e.stopPropagation());
    menu.addEventListener('click', e => e.stopPropagation());

    const modeBtns = MODES.map(m => `<button type="button" class="nmm-mode${c.mode === m.id ? ' active' : ''}" data-mode="${m.id}">${m.label}</button>`).join('');
    const thumbs = c.items.length ? c.items.map(it => {
      const url = U.esc(resolvedSrc(it));
      const inner = it.kind === 'video'
        ? `<span class="nmm-play">▶</span>`
        : `<img src="${url}" alt="" draggable="false">`;
      const kindLabel = it.kind === 'video' ? '视频' : (it.kind === 'gif' ? 'GIF' : '图片');
      return `<button type="button" class="nmm-thumb${it.id === c.blockId ? ' active' : ''}" data-item="${U.esc(it.id)}" title="${U.esc(it.caption || it.id)}">${inner}<span class="nmm-kind">${kindLabel}</span></button>`;
    }).join('') : '<div class="nmm-empty">该节点文档里还没有图片 / GIF / 视频</div>';

    const row = (key, label, min, max, val, step) =>
      `<div class="nmm-row"><span class="nmm-lbl">${label}</span>` +
      `<input type="range" data-num="${key}" data-key="${key}" min="${min}" max="${max}" step="${step || 1}" value="${val}">` +
      `<input type="number" data-num="${key}" data-key="${key}" min="${min}" max="${max}" step="${step || 1}" value="${val}"></div>`;

    menu.innerHTML =
      `<div class="nmm-head"><span class="node-menu-title">节点媒体 · ${U.esc(node.title || '')}</span><button type="button" class="nmm-close" title="关闭">×</button></div>` +
      `<div class="nmm-sec"><div class="nmm-sec-title">显示模式</div><div class="nmm-modes">${modeBtns}</div></div>` +
      `<div class="nmm-sec"><div class="nmm-sec-title">封面 / 覆盖 / 自由用哪一张</div><div class="nmm-thumbs">${thumbs}</div></div>` +
      `<div class="nmm-sec" data-sec="overlay"${c.mode === 'overlay' ? '' : ' hidden'}>` +
        `<div class="nmm-sec-title">覆盖微调（相对方块左上角）</div>` +
        row('x', 'X', -300, 600, Math.round(o.x)) +
        row('y', 'Y', -300, 600, Math.round(o.y)) +
        row('w', '宽', MIN_W, 600, Math.round(o.w)) +
        row('h', '高', MIN_H, 400, Math.round(o.h)) +
        `<div class="nmm-checks">` +
          `<label><input type="checkbox" data-chk="showSummary"${c.showSummary ? ' checked' : ''}> 显示摘要</label>` +
          `<label><input type="checkbox" data-chk="showBorder"${c.showBorder ? ' checked' : ''}> 显示边框</label>` +
        `</div>` +
        `<div class="nmm-actions">` +
          `<button type="button" data-fill="fill">铺满方块</button>` +
          `<button type="button" data-fill="center">居中</button>` +
          `<button type="button" data-fill="reset">重置</button>` +
        `</div>` +
        `<div class="nmm-tip">覆盖（锁定）：拖动方块 = 方块和覆盖媒体整体移动；双击方块 / 覆盖图进入自由编辑，可拖出、缩放，拖回方块内或点「✓确定」自动吸附锁定</div>` +
      `</div>` +
      `<div class="nmm-sec" data-sec="free"${c.mode === 'free' ? '' : ' hidden'}>` +
        `<div class="nmm-sec-title">自由媒体微调（画布坐标）</div>` +
        row('x', 'X', -4000, 8000, Math.round(fr.x)) +
        row('y', 'Y', -4000, 6000, Math.round(fr.y)) +
        row('w', '宽', FREE_MIN_W, 2000, Math.round(fr.w)) +
        row('h', '高', FREE_MIN_H, 2000, Math.round(fr.h)) +
        row('scale', '缩', 10, 400, Math.round((fr.scale || 1) * 100)) +
        `<div class="nmm-checks">` +
          `<label><input type="checkbox" data-chk="freeLock"${fr.lock !== false ? ' checked' : ''}> 保持比例</label>` +
          `<label><input type="checkbox" data-chk="showBorder"${c.showBorder ? ' checked' : ''}> 显示边框</label>` +
        `</div>` +
        `<div class="nmm-actions">` +
          `<button type="button" data-free="front">置前</button>` +
          `<button type="button" data-free="back">置后</button>` +
          `<button type="button" data-free="cover">回缩略图</button>` +
        `</div>` +
        `<div class="nmm-tip">画布中双击媒体进入自由编辑：拖动 / 拉边角缩放 / 拖回方块内或「确定」自动锁定回方块</div>` +
      `</div>`;
    vp.appendChild(menu);
    menuEl = menu;

    const rerender = () => {
      if (SKW.Canvas) SKW.Canvas.renderNodes();
      if (SKW.Doc) SKW.Doc.render();
    };

    menu.querySelector('.nmm-close').addEventListener('click', e => { e.stopPropagation(); closeMenu(); });
    menu.querySelectorAll('.nmm-mode').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const m = b.dataset.mode;
      const cur = config(node);
      if (!cur.items.length && m !== 'hidden') {
        if (SKW.app && SKW.app.toast) SKW.app.toast('该节点还没有媒体块，先在右侧文档添加图片 / GIF / 视频');
        return;
      }
      setMode(node, m);
      rerender();
      openMenu(node.id);
    }));
    menu.querySelectorAll('.nmm-thumb').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const cfg = ensureCfg(node);
      cfg.blockId = b.dataset.item;
      if (SKW.app && SKW.app.persist) SKW.app.persist();
      rerender();
      openMenu(node.id);
    }));
    menu.querySelectorAll('[data-key]').forEach(inp => {
      const key = inp.dataset.key;
      inp.addEventListener('input', e => { applyMenuValue(node, g, key, inp.value, false); });
      inp.addEventListener('change', e => { applyMenuValue(node, g, key, inp.value, true); });
    });
    menu.querySelectorAll('[data-chk]').forEach(chk => chk.addEventListener('change', e => {
      e.stopPropagation();
      const name = chk.dataset.chk;
      if (name === 'freeLock') {
        const cur = config(node);
        if (cur.freeSaved) saveFree(node, cur.blockId, Object.assign({}, cur.freeSaved, { lock: !!chk.checked }), true);
        return;
      }
      const cfg = ensureCfg(node);
      cfg[name] = !!chk.checked;
      if (SKW.app && SKW.app.persist) SKW.app.persist();
      rerender();
    }));
    menu.querySelectorAll('[data-fill]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const cur = config(node);
      if (!cur.blockId) return;
      let r;
      if (b.dataset.fill === 'center') {
        const w = Math.round(g.w * 0.7), h = Math.round(g.h * 0.7);
        r = { x: Math.round((g.w - w) / 2), y: Math.round((g.h - h) / 2), w, h };
      } else {
        r = { x: 0, y: 0, w: g.w, h: g.h };
      }
      saveOverlay(node, cur.blockId, r, true);
      rerender();
      openMenu(node.id);
    }));
    menu.querySelectorAll('[data-free]').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation();
      const cur = config(node);
      if (!cur.blockId || !cur.freeSaved) return;
      const f = cur.freeSaved;
      const all = Object.values(ensureCfg(node).frees || {}).map(x => Number(x.z) || 0);
      const act = btn.dataset.free;
      if (act === 'cover') {
        setMode(node, 'cover');
        if (freeEdit && freeEdit.nodeId === node.id) freeEdit = null;
        rerender();
        openMenu(node.id);
        return;
      }
      const z = act === 'front'
        ? Math.max(FREE_Z_FRONT, Math.max.apply(null, all.concat([f.z || 0])) + 10)
        : Math.min(FREE_Z_BACK, Math.min.apply(null, all.concat([f.z || 0])) - 1);
      saveFree(node, cur.blockId, Object.assign({}, f, { z }), true);
      rerender();
      syncMenuValues(node, g);
    }));

    // 定位：优先后下/上方（不遮住方块），实在放不下再贴右侧/左侧
    const vpRect = vp.getBoundingClientRect();
    const cardRect = ((cardOf(node.id) || anchor).getBoundingClientRect());
    const w = menu.offsetWidth || 252, h = menu.offsetHeight || 320;
    let left = Math.max(8, Math.min(cardRect.left - vpRect.left, vpRect.width - w - 8));
    let top;
    if (cardRect.bottom - vpRect.top + 8 + h <= vpRect.height - 8) {
      top = cardRect.bottom - vpRect.top + 8;
    } else if (cardRect.top - vpRect.top - 8 - h >= 8) {
      top = cardRect.top - vpRect.top - 8 - h;
    } else {
      top = Math.max(8, Math.min(cardRect.top - vpRect.top, vpRect.height - h - 8));
      if (cardRect.right - vpRect.left + 10 + w <= vpRect.width - 8) left = cardRect.right - vpRect.left + 10;
      else if (cardRect.left - vpRect.left - 10 - w >= 8) left = cardRect.left - vpRect.left - 10 - w;
    }
    menu.style.left = Math.round(left) + 'px';
    menu.style.top = Math.round(top) + 'px';

    const onDocDown = e => {
      if (menuEl && menuEl.contains(e.target)) return;
      if (e.target.closest && e.target.closest('.node-actions')) return;
      closeMenu();
    };
    document.addEventListener('pointerdown', onDocDown, true);
    menuDocCleanup = () => document.removeEventListener('pointerdown', onDocDown, true);
  }

  SKW.NodeMedia = {
    MODES, mediaItems, config, overlayRect, freeRect, coverHTML, overlayHTML, intercepts, attach,
    renderFree, openMenu, closeMenu, saveOverlay, saveFree, setMode, promoteToFree, refreshSyncButtons,
    isEditingFree, enterFreeEdit, exitFreeEdit, snapBackIfOverNode
  };
})();