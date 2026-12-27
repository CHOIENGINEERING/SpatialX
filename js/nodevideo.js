(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};
  const U = SKW.U;

  // Flow 节点内视频预览 / 播放 + 与右侧文档面板视频的双向同步
  //  - 节点卡片内：紧凑首帧缩略图 + 播放按钮；点击播放 → 在节点内（卡片范围内）播放，带最小控件条
  //  - 同步键：媒体块 id（video[data-nv-block]），左侧 data-nv-side="node"，右侧 data-nv-side="doc"
  //  - 音频策略：同一时刻只有「主动触发侧」出声，另一侧强制静音；不自动播放，只响应用户点击/手势
  //  - 监听全部委托在 document 捕获阶段（不逐元素挂监听），元素被移除即自动解绑，无泄漏

  const leaders = new Map();   // blockId -> <video>（当前主动侧）
  const selection = new Map(); // nodeId -> 当前显示的视频索引（不落盘，仅内存）

  const ICON_PLAY = '<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true"><path d="M8 5.2v13.6L19 12z" fill="currentColor"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>';
  const ICON_SND = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4z" fill="currentColor"/><path d="M15.6 9.2a4 4 0 010 5.6M18 6.8a7.2 7.2 0 010 10.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const ICON_MUTE = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4z" fill="currentColor"/><path d="M15.8 9.5l4.6 5M20.4 9.5l-4.6 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const ICON_X = '<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

  function videosOf(node) {
    return ((node && node.doc_blocks) || []).filter(b => b && b.type === 'media' && b.mediaType === 'video' && b.src);
  }

  function srcOf(block) {
    const s = String((block && block.src) || '');
    return (SKW.Store && SKW.Store.resolveSrc) ? SKW.Store.resolveSrc(s) : s;
  }

  function isVid(el) {
    return !!(el && el.tagName === 'VIDEO' && el.dataset && el.dataset.nvBlock);
  }

  function peerOf(el, blockId) {
    const side = el.dataset.nvSide;
    const list = document.querySelectorAll('video[data-nv-block]');
    for (const v of list) {
      if (v !== el && v.dataset.nvBlock === blockId && v.dataset.nvSide !== side) return v;
    }
    return null;
  }

  function setMuted(el, muted) {
    el.__nvProgMute = true;
    try { el.muted = !!muted; } catch (e) { /* ignore */ }
    el.__nvProgMute = false;
  }

  function setTime(el, t) {
    el.__nvProgSeekUntil = Date.now() + 400;
    try { el.currentTime = t; } catch (e) { /* ignore */ }
  }

  function progPause(el) {
    el.__nvProgPauseUntil = Date.now() + 400;
    try { el.pause(); } catch (e) { /* ignore */ }
  }

  function safePlay(el) {
    try {
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) { /* ignore */ }
  }

  function leaderOf(blockId) {
    const el = leaders.get(blockId);
    if (el && !el.isConnected) { leaders.delete(blockId); return null; }
    return el || null;
  }

  function prune() {
    for (const [k, el] of Array.from(leaders.entries())) {
      if (!el || !el.isConnected) leaders.delete(k);
    }
  }

  function becomeLeader(el, blockId) {
    leaders.set(blockId, el);
    // 记住用户原本的静音意愿（在程序改 muted 之前先取值）
    if (el.__nvWantMuted === undefined) el.__nvWantMuted = !!el.muted;
    const other = peerOf(el, blockId);
    const want = !!el.__nvWantMuted;
    if (el.muted !== want) setMuted(el, want); // 主动侧按用户意愿出声/静音
    if (!other) return null;
    if (other.__nvWantMuted === undefined) other.__nvWantMuted = !!other.muted;
    setMuted(other, true); // 对侧一律静音（避免双音频重叠回声）
    return other;
  }

  // ---------- 同步事件（document 捕获阶段委托；媒体事件不冒泡但捕获阶段能收到） ----------
  function onPlay(e) {
    const el = e.target;
    if (!isVid(el)) return;
    const id = el.dataset.nvBlock;
    if (Date.now() < (el.__nvProgPlayUntil || 0)) { setMuted(el, true); return; } // 程序触发的跟随侧，保持静音
    // 用户主动在某一侧点播放 → 该侧成为主动侧（即使此前因拖进度/预览处于暂停态也同样重新确立）
    const other = becomeLeader(el, id);
    if (!other) return;
    const d = Math.abs((other.currentTime || 0) - (el.currentTime || 0));
    if (d > 0.25) setTime(other, el.currentTime || 0);
    try { other.playbackRate = el.playbackRate || 1; } catch (e2) { /* ignore */ }
    if (other.paused) {
      other.__nvProgPlayUntil = Date.now() + 1200;
      safePlay(other);
    }
  }

  function onPause(e) {
    const el = e.target;
    if (!isVid(el)) return;
    const id = el.dataset.nvBlock;
    const cur = leaderOf(id);
    if (cur === el) {
      const other = peerOf(el, id);
      if (other && !other.paused) progPause(other);
      return;
    }
    if (Date.now() < (el.__nvProgPauseUntil || 0)) return; // 我们这边程序性暂停的跟随侧
    // 用户暂停了跟随侧 → 它也变成主动侧，并同步暂停另一侧
    leaders.set(id, el);
    const other = peerOf(el, id);
    if (other && !other.paused) progPause(other);
  }

  function onTime(e) {
    const el = e.target;
    if (!isVid(el)) return;
    const id = el.dataset.nvBlock;
    if (leaderOf(id) !== el) return;
    const other = peerOf(el, id);
    if (!other || other.paused) return;
    const d = Math.abs((other.currentTime || 0) - (el.currentTime || 0));
    if (d > 0.35) setTime(other, el.currentTime || 0);
  }

  function onSeek(e) {
    const el = e.target;
    if (!isVid(el)) return;
    if (Date.now() < (el.__nvProgSeekUntil || 0)) return; // 程序同步过来的 seek，不回环
    const id = el.dataset.nvBlock;
    const cur = leaderOf(id);
    if (cur && cur !== el) {
      // 用户在另一侧拖进度 → 这一侧接管主动位（保证进度以用户操作那侧为准）
      const other = becomeLeader(el, id);
      const t = el.currentTime || 0;
      if (other) setTime(other, t);
      return;
    }
    if (!cur) leaders.set(id, el);
    const other = peerOf(el, id);
    if (other) setTime(other, el.currentTime || 0);
  }

  function onEnded(e) {
    const el = e.target;
    if (!isVid(el)) return;
    const id = el.dataset.nvBlock;
    if (leaderOf(id) !== el) return;
    const other = peerOf(el, id);
    if (!other) return;
    if (!other.paused) progPause(other);
    setTime(other, other.duration && isFinite(other.duration) ? other.duration : (el.currentTime || 0));
  }

  function onRate(e) {
    const el = e.target;
    if (!isVid(el)) return;
    const id = el.dataset.nvBlock;
    if (leaderOf(id) !== el) return;
    const other = peerOf(el, id);
    if (other) { try { other.playbackRate = el.playbackRate || 1; } catch (e2) { /* ignore */ } }
  }

  function onVolume(e) {
    const el = e.target;
    if (!isVid(el)) return;
    if (el.__nvProgMute) return;
    if (Date.now() < (el.__nvRestoreUntil || 0)) return;
    if (leaderOf(el.dataset.nvBlock) === el) el.__nvWantMuted = !!el.muted;
    // 同步中的视频：静音切换镜像到另一侧（对侧暂停时同步；播放中由主动位策略保持跟随侧静音）
    const bid = el.dataset.nvBlock;
    const node = nodeOfBlock(bid);
    if (node && isSynced(node, bid)) {
      const other = peerOf(el, bid);
      if (other && other.paused) { try { other.muted = !!el.muted; other.__nvWantMuted = !!el.muted; } catch (e2) { /* ignore */ } }
      try { other && (other.loop = el.loop); } catch (e2) { /* ignore */ }
      scheduleCapture(bid, el);
    }
  }

  let globalBound = false;
  function bindGlobal() {
    if (globalBound) return;
    globalBound = true;
    document.addEventListener('play', onPlay, true);
    document.addEventListener('pause', onPause, true);
    document.addEventListener('timeupdate', onTime, true);
    document.addEventListener('seeking', onSeek, true);
    document.addEventListener('seeked', onSeek, true);
    document.addEventListener('ended', onEnded, true);
    document.addEventListener('ratechange', onRate, true);
    document.addEventListener('volumechange', onVolume, true);
    document.addEventListener('pause', onStateEvt, true);
    document.addEventListener('seeked', onStateEvt, true);
    document.addEventListener('ended', onStateEvt, true);
    document.addEventListener('volumechange', onStateEvt, true);
  }

  // ---------- 右侧文档面板：给已有 video 打上同步标记（按媒体块 id 匹配） ----------
  function onDocRender() {
    prune();
    const blocks = document.querySelectorAll('#doc-blocks .block[data-block-id]');
    blocks.forEach(blk => {
      const id = blk.dataset.blockId;
      if (!id) return;
      blk.querySelectorAll('video[data-media-el]').forEach(v => {
        v.dataset.nvBlock = id;
        v.dataset.nvSide = 'doc';
        if (v.__nvWantMuted === undefined) v.__nvWantMuted = !!v.muted;
      });
    });
    applySync();
  }

  // ---------- 「同步视频」开关：画布节点/自由媒体视频 ↔ 右侧文档视频 ----------
  // 持久化在 node.map.videoSync = { [blockId]: { on, time, muted, loop, paused, rate } }
  function allNodes() {
    const out = [], seen = new Set();
    const st = SKW.Store && SKW.Store.state;
    if (!st) return out;
    const push = n => { if (n && n.id && !seen.has(n.id)) { seen.add(n.id); out.push(n); } };
    (st.workspaces || []).forEach(ws => (ws.nodes || []).forEach(push));
    (st.nodes || []).forEach(push);
    return out;
  }
  function nodeById(id) { return allNodes().find(n => n.id === id) || null; }
  function nodeOfBlock(blockId) {
    return allNodes().find(n => (n.doc_blocks || []).some(b => b && b.id === blockId)) || null;
  }
  function syncRec(node, blockId, create) {
    if (!node) return null;
    if (!node.map || typeof node.map !== 'object') { if (!create) return null; node.map = {}; }
    if (!node.map.videoSync || typeof node.map.videoSync !== 'object') { if (!create) return null; node.map.videoSync = {}; }
    const m = node.map.videoSync;
    if (!m[blockId]) { if (!create) return null; m[blockId] = { on: false }; }
    return m[blockId];
  }
  function isSynced(nodeOrId, blockId) {
    const node = typeof nodeOrId === 'string' ? nodeById(nodeOrId) : nodeOrId;
    const r = node && syncRec(node, blockId, false);
    return !!(r && r.on);
  }
  function docVideoFor(blockId) {
    const list = document.querySelectorAll('video[data-nv-block]');
    for (const v of list) {
      if (v.dataset.nvBlock === blockId && v.dataset.nvSide === 'doc' && v.isConnected) return v;
    }
    return null;
  }
  function nodeVideoFor(blockId) {
    const list = document.querySelectorAll('video[data-nv-block]');
    for (const v of list) {
      if (v.dataset.nvBlock === blockId && v.dataset.nvSide === 'node' && v.isConnected) return v;
    }
    return null;
  }
  function captureFromElInto(rec, el) {
    if (!rec || !el) return rec;
    rec.time = Math.round((el.currentTime || 0) * 100) / 100;
    rec.muted = !!el.muted;
    rec.loop = !!el.loop;
    rec.paused = !!el.paused;
    rec.rate = Number(el.playbackRate) || 1;
    return rec;
  }
  function persistNow() {
    if (SKW.app && SKW.app.persist) SKW.app.persist();
  }
  function bindMetaSeek(v) {
    if (!v || v.__nvMetaBound) return;
    v.__nvMetaBound = true;
    v.addEventListener('loadedmetadata', function () {
      const t = v.__nvWantTime;
      if (typeof t === 'number' && t > 0.05) {
        const d = v.duration;
        setTime(v, (isFinite(d) && d > 0) ? Math.min(t, Math.max(0, d - 0.05)) : t);
      }
    });
  }
  function applyTimeTo(v, t) {
    t = Number(t) || 0;
    v.__nvWantTime = t;
    bindMetaSeek(v);
    if (v.readyState >= 1 && Math.abs((v.currentTime || 0) - t) > 0.05) { setTime(v, t); return true; }
    return false;
  }

  // 给左侧节点视频挂/摘同步标记，并把右侧文档视频的状态镜像到左侧（节点重绘后调用）
  function applySync() {
    bindGlobal();
    const vids = document.querySelectorAll('#nodes-layer video[data-media-block], .node-free-media video[data-media-block], .node-card video[data-media-block]');
    vids.forEach(v => {
      const bid = v.dataset.mediaBlock;
      if (!bid) return;
      const holder = v.closest('.node-free-media') || v.closest('.node-card');
      const nid = holder && holder.dataset.nodeId;
      if (nid && isSynced(nid, bid)) {
        v.dataset.nvBlock = bid;
        v.dataset.nvSide = 'node';
      } else {
        delete v.dataset.nvBlock;
        delete v.dataset.nvSide;
      }
    });
    allNodes().forEach(node => {
      const m = node.map && node.map.videoSync;
      if (!m) return;
      Object.keys(m).forEach(bid => {
        const rec = m[bid];
        if (!rec || !rec.on) return;
        const block = (node.doc_blocks || []).find(b => b && b.id === bid);
        const bv = (block && block.video) || {};
        const docV = docVideoFor(bid);
        const nodeV = nodeVideoFor(bid);
        if (docV) {
          let touched = false;
          const justRestored = !docV.__nvRestored;
          if (justRestored) {
            docV.__nvRestored = true;
            touched = true;
            try {
              if (docV.muted !== !!bv.muted) { docV.muted = !!bv.muted; }
              if (docV.loop !== !!bv.loop) { docV.loop = !!bv.loop; }
            } catch (e) { /* ignore */ }
            const t = Number(rec.time) || 0;
            if (t > 0.05) applyTimeTo(docV, t);
          }
          docV.__nvWantMuted = !!docV.muted;
          if (nodeV) {
            if (!nodeV.__nvGuardDone) {
              nodeV.__nvGuardDone = true;
              // 节点视频 src 的 #t=0.1 首帧媒体片段会触发 seeking，别让它把文档侧的恢复进度顶掉
              nodeV.__nvProgSeekUntil = Date.now() + 1500;
            }
            try {
              if (nodeV.loop !== !!docV.loop) { nodeV.loop = !!docV.loop; touched = true; }
              if (nodeV.muted !== !!docV.muted) { nodeV.muted = !!docV.muted; touched = true; }
            } catch (e) { /* ignore */ }
            nodeV.__nvWantMuted = !!docV.muted;
            let desiredT;
            if (justRestored) desiredT = (Number(rec.time) > 0.05) ? Number(rec.time) : 0;
            else if (docV.paused && (docV.currentTime || 0) < 0.05 && Number(docV.__nvWantTime) > 0.05) desiredT = Number(docV.__nvWantTime); // 文档侧恢复 seek 尚未落地
            else desiredT = docV.currentTime || 0;
            if (applyTimeTo(nodeV, desiredT)) touched = true;
            if (touched) { docV.__nvRestoreUntil = Date.now() + 800; nodeV.__nvRestoreUntil = Date.now() + 800; }
            if (!docV.paused) {
              leaders.set(bid, docV);
              if (nodeV.paused) {
                setMuted(nodeV, true);
                nodeV.__nvProgPlayUntil = Date.now() + 1200;
                safePlay(nodeV);
              }
            } else if (!nodeV.paused) {
              progPause(nodeV);
            }
          } else if (touched) {
            docV.__nvRestoreUntil = Date.now() + 800;
          }
        } else if (nodeV) {
          const wantMuted = bv.muted !== undefined && bv.muted !== null ? !!bv.muted : !!rec.muted;
          try { nodeV.loop = bv.loop !== undefined && bv.loop !== null ? !!bv.loop : !!rec.loop; } catch (e) { /* ignore */ }
          try { nodeV.muted = wantMuted; } catch (e) { /* ignore */ }
          nodeV.__nvWantMuted = wantMuted;
          const t = Number(rec.time) || 0;
          if (t > 0.05) applyTimeTo(nodeV, t);
          nodeV.__nvRestoreUntil = Date.now() + 500;
          if (!nodeV.paused) progPause(nodeV);
        }
        if (SKW.NodeMedia && SKW.NodeMedia.refreshSyncButtons) SKW.NodeMedia.refreshSyncButtons(node.id, bid);
      });
    });
  }

  function toggleSync(nodeId, blockId) {
    const node = nodeById(nodeId);
    if (!node) return false;
    const block = (node.doc_blocks || []).find(b => b && b.id === blockId);
    if (!block || block.mediaType !== 'video') return false;
    bindGlobal();
    const on = !isSynced(node, blockId);
    const rec = syncRec(node, blockId, true);
    rec.on = on;
    let docV = docVideoFor(blockId);
    if (!docV) {
      const blk = document.querySelector('#doc-blocks .block[data-block-id="' + String(blockId).replace(/"/g, '\\"') + '"] video[data-media-el]');
      if (blk && blk.isConnected) {
        blk.dataset.nvBlock = blockId;
        blk.dataset.nvSide = 'doc';
        if (blk.__nvWantMuted === undefined) blk.__nvWantMuted = !!blk.muted;
        docV = blk;
      }
    }
    let nodeV = nodeVideoFor(blockId);
    if (!nodeV) {
      const card = Array.from(document.querySelectorAll('.node-card')).find(c => c.dataset.nodeId === nodeId);
      const freeEl = Array.from(document.querySelectorAll('.node-free-media')).find(c => c.dataset.nodeId === nodeId);
      nodeV = (freeEl && freeEl.querySelector('video')) || (card && card.querySelector('.node-media-overlay video, .node-media-cover video')) || null;
      if (nodeV) { nodeV.dataset.nvBlock = blockId; nodeV.dataset.nvSide = 'node'; }
    }
    if (on) {
      if (docV) {
        docV.__nvRestored = true;
        captureFromElInto(rec, docV);
        const bv = block.video || {};
        rec.muted = !!bv.muted;
        rec.loop = !!bv.loop;
        rec.time = Math.round((docV.currentTime || 0) * 100) / 100;
        leaders.set(blockId, docV);
      } else if (nodeV) {
        captureFromElInto(rec, nodeV);
        rec.muted = !!(block.video && block.video.muted);
        rec.loop = !!(block.video && block.video.loop);
        rec.paused = true;
      } else {
        rec.time = 0; rec.paused = true;
        rec.muted = !!(block.video && block.video.muted);
        rec.loop = !!(block.video && block.video.loop);
      }
      applySync();
    } else {
      if (docV) captureFromElInto(rec, leaderOf(blockId) || docV);
      else if (nodeV) captureFromElInto(rec, nodeV);
      if (leaders.get(blockId) === nodeV) leaders.delete(blockId);
      if (nodeV) {
        if (!nodeV.paused) progPause(nodeV);
        delete nodeV.dataset.nvBlock;
        delete nodeV.dataset.nvSide;
        try { nodeV.muted = true; nodeV.loop = true; } catch (e) { /* ignore */ }
      }
      applySync();
    }
    persistNow();
    if (SKW.NodeMedia && SKW.NodeMedia.refreshSyncButtons) SKW.NodeMedia.refreshSyncButtons(nodeId, blockId);
    return on;
  }

  // 切换/确认/吸附/重绘前，把当前视频状态写回持久化记录
  function captureNow(nodeId, blockId) {
    const node = nodeById(nodeId);
    if (!node || !blockId) return;
    if (!isSynced(node, blockId)) return;
    const rec = syncRec(node, blockId, true);
    const el = leaderOf(blockId) || docVideoFor(blockId) || nodeVideoFor(blockId);
    if (el) captureFromElInto(rec, el);
    persistNow();
  }

  let _capTimer = null;
  function scheduleCapture(bid, el) {
    if (_capTimer) clearTimeout(_capTimer);
    _capTimer = setTimeout(() => {
      _capTimer = null;
      if (!el || !el.isConnected) return;
      if (Date.now() < (el.__nvRestoreUntil || 0)) return;
      const node = nodeOfBlock(bid);
      if (!node || !isSynced(node, bid)) return;
      const rec = syncRec(node, bid, true);
      captureFromElInto(rec, el);
      persistNow();
    }, 160);
  }
  function onStateEvt(e) {
    const el = e.target;
    if (!isVid(el)) return;
    if (Date.now() < (el.__nvProgSeekUntil || 0)) return; // 程序恢复进度/同步 seek 不回写记录
    if (Date.now() < (el.__nvRestoreUntil || 0)) return;
    const bid = el.dataset.nvBlock;
    const node = nodeOfBlock(bid);
    if (!node || !isSynced(node, bid)) return;
    const cur = leaderOf(bid);
    if (cur && cur !== el && el.dataset.nvSide === 'node') return; // 跟随侧的临时静音/seek 不覆盖用户状态
    scheduleCapture(bid, el);
  }

  // ---------- 节点卡片内视频控件 ----------
  function mount(card, node, g) {
    const vids = videosOf(node);
    if (!vids.length || !card) return;
    // 节点媒体预览统一由 SKW.NodeMedia（封面缩略图 / 覆盖 / 自由）渲染：视频和图片/GIF 同一套，
    // 节点内不再另挂悬停才出现的缩略图 / 悬浮播放器芯片（避免重复预览 + 悬停弹层）。
    if (SKW.NodeMedia && SKW.NodeMedia.config) return;
    bindGlobal();
    prune();
    let idx = selection.get(node.id) || 0;
    if (idx < 0 || idx >= vids.length) idx = 0;
    const block = vids[idx];

    const box = document.createElement('div');
    box.className = 'node-video' +
      ((g && (Number(g.h) < 104 || Number(g.w) < 140)) ? ' nv-sm' : '') +
      (card.querySelector('.node-media-ins') ? ' nv-above-ins' : '');
    box.dataset.nodeId = node.id;
    box.dataset.blockId = block.id;
    box.innerHTML =
      '<video class="nv-media" muted playsinline preload="metadata" tabindex="-1"></video>' +
      '<button type="button" class="nv-play" title="在节点内播放视频" aria-label="播放视频">' + ICON_PLAY + '</button>' +
      '<div class="nv-bar">' +
        '<button type="button" class="nv-btn nv-toggle" title="播放 / 暂停" aria-label="播放 / 暂停">' + ICON_PLAY + '</button>' +
        '<input type="range" class="nv-seek" min="0" max="1000" step="1" value="0" aria-label="进度">' +
        '<button type="button" class="nv-btn nv-mute" title="静音 / 取消静音" aria-label="静音">' + ICON_SND + '</button>' +
        '<button type="button" class="nv-btn nv-collapse" title="收起播放器" aria-label="收起">' + ICON_X + '</button>' +
      '</div>' +
      (vids.length > 1 ? '<button type="button" class="nv-count" title="切换节点内视频">' + (idx + 1) + '/' + vids.length + '</button>' : '');

    const video = box.querySelector('.nv-media');
    const btnToggle = box.querySelector('.nv-toggle');
    const btnMute = box.querySelector('.nv-mute');
    const btnCollapse = box.querySelector('.nv-collapse');
    const btnCount = box.querySelector('.nv-count');
    const seek = box.querySelector('.nv-seek');

    video.dataset.nvBlock = block.id;
    video.dataset.nvSide = 'node';
    video.__nvWantMuted = false; // 节点内播放默认出声；静音按钮可改

    // 未播放时拿到首帧当封面：metadata 一就绪就静默定位到 0.1s（带程序标记，不触发与右侧的进度同步）
    function loadBlock(b) {
      video.dataset.nvBlock = b.id;
      video.addEventListener('loadedmetadata', function onMeta() {
        if (video.currentTime > 0.05) return;
        const d = video.duration;
        const t = (isFinite(d) && d > 0) ? Math.min(0.1, d / 2) : 0.1;
        video.__nvProgSeekUntil = Date.now() + 1500;
        try { video.currentTime = t; } catch (e) { /* ignore */ }
      }, { once: true });
      video.src = srcOf(b);
    }
    loadBlock(block);

    function paintSeek(p) {
      p = Math.max(0, Math.min(1, Number(p) || 0));
      seek.style.setProperty('--nv-p', Math.round(p * 1000) / 10 + '%');
    }
    function syncIcons() {
      btnToggle.innerHTML = video.paused ? ICON_PLAY : ICON_PAUSE;
      btnMute.innerHTML = video.muted ? ICON_MUTE : ICON_SND;
      btnMute.classList.toggle('is-muted', !!video.muted);
      box.classList.toggle('is-playing', !video.paused);
    }
    function openStage() { box.classList.add('is-open'); syncIcons(); }
    function closeStage() {
      if (!video.paused) progPause(video);
      box.classList.remove('is-open');
      syncIcons();
    }
    function togglePlay() {
      if (video.paused) {
        openStage();
        try {
          const p = video.play();
          if (p && typeof p.catch === 'function') p.catch(() => {
            // 浏览器拒绝播放（无手势 / 解码失败）→ 静默降级回缩略图
            box.classList.remove('is-open', 'is-playing');
            syncIcons();
          });
        } catch (e) {
          box.classList.remove('is-open', 'is-playing');
          syncIcons();
        }
      } else {
        progPause(video);
      }
      syncIcons();
    }

    // 隔离：节点内视频与控件不触发节点拖拽 / 框选 / 连线
    box.addEventListener('pointerdown', e => e.stopPropagation());
    box.addEventListener('mousedown', e => e.stopPropagation());
    box.addEventListener('dblclick', e => { e.preventDefault(); e.stopPropagation(); });
    box.addEventListener('click', e => {
      e.stopPropagation();
      if (e.target.closest && e.target.closest('.nv-bar, .nv-count')) return;
      e.preventDefault();
      togglePlay();
    });

    btnToggle.addEventListener('click', e => { e.stopPropagation(); togglePlay(); });
    btnMute.addEventListener('click', e => {
      e.stopPropagation();
      video.muted = !video.muted;
      video.__nvWantMuted = !!video.muted;
      syncIcons();
    });
    btnCollapse.addEventListener('click', e => { e.stopPropagation(); closeStage(); });
    seek.addEventListener('click', e => e.stopPropagation());
    seek.addEventListener('pointerdown', e => e.stopPropagation());
    seek.addEventListener('input', () => {
      const d = video.duration;
      const p = Number(seek.value) / 1000;
      if (isFinite(d) && d > 0) setTime(video, p * d);
      paintSeek(p);
    });

    video.addEventListener('timeupdate', () => {
      const d = video.duration;
      const p = (isFinite(d) && d > 0) ? (video.currentTime / d) : 0;
      if (document.activeElement !== seek) {
        seek.value = Math.round(p * 1000);
        paintSeek(p);
      } else {
        paintSeek(Number(seek.value) / 1000);
      }
      syncIcons();
    });
    video.addEventListener('play', () => { openStage(); syncIcons(); });
    video.addEventListener('pause', () => { syncIcons(); });
    video.addEventListener('ended', () => { syncIcons(); });
    video.addEventListener('volumechange', () => syncIcons());
    video.addEventListener('loadedmetadata', () => syncIcons());

    if (btnCount) {
      btnCount.addEventListener('click', e => {
        e.stopPropagation();
        e.preventDefault();
        const wasOpen = box.classList.contains('is-open');
        const oldBlockId = video.dataset.nvBlock;
        // 若当前是主动侧：让出主动位并暂停对侧
        if (leaders.get(oldBlockId) === video) {
          const other = peerOf(video, oldBlockId);
          if (other && !other.paused) progPause(other);
          leaders.delete(oldBlockId);
        }
        if (!video.paused) progPause(video);
        const nextIdx = ((selection.get(node.id) || 0) + 1) % vids.length;
        selection.set(node.id, nextIdx);
        const nb = vids[nextIdx];
        box.dataset.blockId = nb.id;
        try { video.load(); } catch (e2) { /* ignore */ }
        loadBlock(nb);
        seek.value = 0;
        paintSeek(0);
        btnCount.textContent = (nextIdx + 1) + '/' + vids.length;
        syncIcons();
        if (wasOpen) {
          openStage();
          try {
            const p = video.play();
            if (p && typeof p.catch === 'function') p.catch(() => { box.classList.remove('is-open', 'is-playing'); syncIcons(); });
          } catch (e2) { box.classList.remove('is-open', 'is-playing'); syncIcons(); }
        }
      });
    }

    syncIcons();
    paintSeek(0);
    // 暂停后鼠标离开卡片 → 自动收起回缩略图（避免展开的播放器挡住节点拖拽/标题）
    card.addEventListener('mouseleave', () => {
      if (!video.paused) return;
      if (box.classList.contains('is-open')) { box.classList.remove('is-open'); syncIcons(); }
    });
    card.appendChild(box);
  }

  bindGlobal();
  SKW.NodeVideo = {
    videosOf, mount, onDocRender,
    applySync, toggleSync, captureNow, isSynced,
    _leaders: leaders,
    _selection: selection
  };
})();
