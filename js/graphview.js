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
  // 节点标题字符上限随缩放放宽（不再写死 9）：k≤1 → 9，k=2 → 20，k≥2.18 → 封顶 22（深放大时 Coordina…/Trigonom… 不再过早截断）
  function titleMaxFor(k) { return Math.max(9, Math.min(22, Math.round(9 + (Math.max(0.2, k || 1) - 1) * 11))); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  // 2D 缩放范围：可缩到很远（类似 Obsidian 大空间感），也能放到很深
  const MIN_K = 0.05, MAX_K = 8;
  const ZOOM_FIT_MIN = 0.05;

  // ---- display / forces panel (persisted, real-time) ----
  const FORCE_KEY = 'skw_graph_forces_v1';
  const FORCE_DEFAULTS = { center: 1, repel: 1, link: 1, dist: 1, labelAlpha: 1, sphereAlpha: 1, lod: 1 };
  const FORCE_DEFS = [
    ['center', '中心力', 'Center force', 0.2, 2, 0.05],
    ['repel', '排斥力', 'Repulsion', 0.3, 2.2, 0.05],
    ['link', '连线力', 'Link force', 0, 2, 0.05],
    ['dist', '距离', 'Distance', 0.5, 2, 0.05],
    ['labelAlpha', '标签透明度', 'Label opacity', 0.1, 1, 0.05],
    ['sphereAlpha', '球体透明度', 'Sphere opacity', 0.1, 1, 0.05],
    ['lod', '显现阈值', 'Reveal threshold', 0.4, 2.2, 0.05]
  ];
  // stable colour per folder / cluster key: independent of sibling order, selection or edits elsewhere
  function hashKey(s) {
    let h = 2166136261 >>> 0;
    s = String(s == null ? '' : s);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function colorForKey(key) {
    if (key === 'none' || key === 'grp:none') return NONE_COLOR;
    return PALETTE[hashKey(key) % PALETTE.length];
  }

  // ---- nested-circle helpers ----
  function hexToHsl(hex) {
    const str = String(hex || '').trim();
    if (str.indexOf('hsl') === 0) {
      const mm = str.match(/hsl\(\s*([\d.]+)[,\s]+([\d.]+)%[,\s]+([\d.]+)%/i);
      if (mm) return [parseFloat(mm[1]), parseFloat(mm[2]), parseFloat(mm[3])];
    }
    let h = str.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const r = parseInt(h.slice(0, 2), 16) / 255, g = parseInt(h.slice(2, 4), 16) / 255, b = parseInt(h.slice(4, 6), 16) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    let hu = 0, s = 0;
    if (mx !== mn && !isNaN(mx)) {
      const d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) hu = (g - b) / d + (g < b ? 6 : 0);
      else if (mx === g) hu = (b - r) / d + 2;
      else hu = (r - g) / d + 4;
      hu *= 60;
    }
    return [hu, s * 100, l * 100];
  }
  // child folders stay in the parent's colour family: same hue, lighter / slightly calmer per depth
  function tone(hex, depth) {
    if (!depth) return hex;
    const hsl = hexToHsl(hex);
    const h = Math.round(hsl[0]);
    const s = Math.round(clamp(hsl[1] - depth * 5, 36, 96));
    const l = Math.round(clamp(hsl[2] + depth * 10, 30, 78));
    return 'hsl(' + h + ' ' + s + '% ' + l + '%)';
  }
  function isDarkTheme() {
    const th = (document.documentElement && document.documentElement.getAttribute('data-theme')) || 'black';
    return th === 'dark' || th === 'black';
  }
  // label / title ink in the same colour family, readable on the current canvas background
  function inkFor(hex, dark) {
    const hsl = hexToHsl(hex);
    if (isNaN(hsl[0]) || isNaN(hsl[1]) || isNaN(hsl[2])) return dark ? '#cbd5e1' : '#475569';
    const h = Math.round(hsl[0]), sat = Math.round(hsl[1]), l = hsl[2];
    if (dark) return 'hsl(' + h + ' ' + Math.round(clamp(sat + 6, 54, 95)) + '% ' + Math.round(clamp(Math.max(l + 8, 62), 62, 92)) + '%)';
    return 'hsl(' + h + ' ' + Math.round(clamp(sat, 42, 88)) + '% ' + Math.round(clamp(l - 4, 26, 48)) + '%)';
  }
  // deterministic circle packing: items get {x,y} around origin, no two overlap (gap = edge-to-edge spacing)
  function packCircles(items, gap) {
    items.sort((a, b) => (b.r - a.r) || String(a.key).localeCompare(String(b.key)));
    const placed = [];
    items.forEach((it, idx) => {
      if (!placed.length) { it.x = 0; it.y = 0; placed.push(it); return; }
      const startA = idx * 0.9;
      let best = null;
      for (let rad = 0; rad <= 9000 && !best; rad += (rad < 40 ? 4 : rad * 0.055)) {
        const nA = Math.max(8, Math.min(64, Math.ceil((2 * Math.PI * Math.max(rad, 1)) / Math.max(18, gap * 0.9 + 6))));
        for (let s = 0; s < nA; s++) {
          const a = startA + (s / nA) * Math.PI * 2;
          const x = rad * Math.cos(a), y = rad * Math.sin(a);
          let ok = true;
          for (let k = 0; k < placed.length; k++) {
            const p = placed[k];
            if (Math.hypot(p.x - x, p.y - y) < p.r + it.r + gap) { ok = false; break; }
          }
          if (ok) { best = { x: x, y: y }; break; }
        }
      }
      it.x = best ? best.x : 0; it.y = best ? best.y : 0;
      placed.push(it);
    });
    return placed;
  }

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
    forces: Object.assign({}, FORCE_DEFAULTS),
    _colorCache: {},
    _seenClusters: null,
    _seenNodes: null,
    _prevClusterPos: {},
    _prevNodePos: {},
    _ghosts: [],
    _ghostRaf: 0,
    _forceQueued: false,
    _wandMs: 0,

    init() {
      if (this._els.view) return;
      const view = document.getElementById('graph-view');
      const svg = document.getElementById('graph-svg');
      if (!view || !svg) return;
      this._loadForces();
      this._els = {
        view, svg,
        sel: document.getElementById('graph-cluster-by'),
        stats: document.getElementById('graph-stats'),
        legend: document.getElementById('graph-legend'),
        legendToggle: document.getElementById('graph-legend-toggle'),
        legendCount: document.getElementById('graph-legend-count'),
        tip: document.getElementById('graph-tip'),
        zoomLabel: document.getElementById('graph-zoom-label'),
        dive: document.getElementById('graph-dive'),
        area: document.getElementById('canvas-area')
      };

      const sel = this._els.sel;
      const selLabel = sel ? sel.closest('.graph-sel') : null;
      const syncSelMode = () => { if (selLabel && sel) selLabel.dataset.mode = sel.value; };
      if (sel) syncSelMode();
      if (sel) sel.addEventListener('change', () => {
        syncSelMode();
        this.clusterBy = sel.value;
        this.selectedCluster = null;
        this._clearTreeMarks();
        this.render(true);
      });

      document.getElementById('graph-zoom-in').addEventListener('click', () => this.zoomBy(1.22));
      document.getElementById('graph-zoom-out').addEventListener('click', () => this.zoomBy(1 / 1.22));
      document.getElementById('graph-fit').addEventListener('click', () => this.fit());
      if (this._els.dive) this._els.dive.addEventListener('click', () => this._diveDefault());

      const legend = this._els.legend;
      if (legend) legend.addEventListener('click', e => {
        const b = e.target.closest('[data-gcluster]');
        if (!b) return;
        const key = b.dataset.gcluster;
        if (this.selectedCluster === key) this.clearSpotlight();
        else this.focusCluster(key);
      });
      if (legend) {
        legend.addEventListener('pointermove', e => this.onLegendHover(e));
        legend.addEventListener('pointerleave', () => { if (this._els.tip) this._els.tip.hidden = true; });
      }
      const legendToggle = this._els.legendToggle;
      if (legendToggle) legendToggle.addEventListener('click', () => this.toggleLegend());

      // wheel zoom around cursor — deeper zoom levels uncover inner circles / labels / nodes (see _updateLod)
      svg.addEventListener('wheel', e => {
        e.preventDefault();
        const r = svg.getBoundingClientRect();
        const mx = e.clientX - r.left, my = e.clientY - r.top;
        if (this._fitAnim) { this._fitAnim.cancelled = true; this._fitAnim = null; }
        this._userCam = true;
        const k2 = clamp(this.cam.k * Math.exp(-e.deltaY * 0.0015), MIN_K, MAX_K);
        const wx = (mx - this.cam.tx) / this.cam.k, wy = (my - this.cam.ty) / this.cam.k;
        this.cam.k = k2;
        this.cam.tx = mx - wx * k2;
        this.cam.ty = my - wy * k2;
        this.applyCam();
      }, { passive: false });

      // pointerdown: drag a node / a circle (elastic, bounded by its owning circle) — otherwise pan the canvas
      svg.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        const nEl = e.target.closest && e.target.closest('[data-gnode]');
        const cEl = !nEl && e.target.closest && e.target.closest('[data-gcluster]');
        if ((nEl || cEl) && this._startObjDrag(e, nEl, cEl)) return;
        const start = { x: e.clientX, y: e.clientY, tx: this.cam.tx, ty: this.cam.ty };
        if (this._fitAnim) { this._fitAnim.cancelled = true; this._fitAnim = null; }
        this._moved = false;
        svg.classList.add('grabbing');
        this._setHover(null, null);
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
          if (this._moved) {
            this._suppressClick = true;
            setTimeout(() => { this._moved = false; this._suppressClick = false; }, 60);
          }
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      });

      svg.addEventListener('click', e => {
        if (this._moved || this._suppressClick) { this._moved = false; return; }
        const nEl = e.target.closest && e.target.closest('[data-gnode]');
        if (nEl) {
          this._lastClick = null;
          this.openNode(nEl.dataset.gnode);
          // 点选后把指针下的悬停高光补回来（pointerdown 为准备拖动会先清掉 hover），视图/相机不动
          if (!this._drag) { this._setHover('node', nEl); this._highlightLinks(nEl.dataset.gnode); }
          return;
        }
        const cEl = e.target.closest && e.target.closest('[data-gcluster]');
        if (cEl) {
          const key = cEl.dataset.gcluster;
          const now = (window.performance && performance.now) ? performance.now() : Date.now();
          if (this._lastClick && this._lastClick.key === key && now - this._lastClick.t < 380) {
            this._lastClick = null;
            this.diveTo(key);
            return;
          }
          this._lastClick = { key: key, t: now };
          this.focusCluster(key);
          return;
        }
        this._lastClick = null;
        this.clearSpotlight();
      });

      svg.addEventListener('pointermove', e => this.onHover(e));
      svg.addEventListener('pointerleave', () => {
        if (this._els.tip) this._els.tip.hidden = true;
        this._setHover(null, null);
        this._highlightLinks(null);
      });

      window.addEventListener('keydown', e => {
        if (e.key === 'Escape' && this.visible() && this.selectedCluster) {
          this.clearSpotlight();
          e.stopPropagation();
        }
      }, true);

      // 窗口 / 侧栏尺寸变化：rAF 节流 + 防抖，保持当前视角（不重算重置、不跳回）
      window.addEventListener('resize', () => this._onHostResize());
      if (window.ResizeObserver && this._els.view) {
        this._ro = new ResizeObserver(() => this._onHostResize());
        this._ro.observe(this._els.view);
      }
      this._initExtras();
      if (SKW.Graph3D) SKW.Graph3D.init(this);
    },

    // 拖动侧栏 / 开合面板 / 缩放窗口：每帧最多一次极轻的 applyCam（不重建模型、不动相机），
    // 停手 160ms 后再补一次，保证不闪、节点与视角原地不动。
    _onHostResize() {
      if (this._rsRaf) return;
      this._rsRaf = requestAnimationFrame(() => {
        this._rsRaf = 0;
        if (this.visible()) this.applyCam();
      });
      if (this._rsTimer) clearTimeout(this._rsTimer);
      this._rsTimer = setTimeout(() => {
        this._rsTimer = null;
        if (this.visible()) this.applyCam();
      }, 160);
    },

    // ---------- persistent Display / Forces params + injected toolbar icons ----------
    _loadForces() {
      const out = Object.assign({}, FORCE_DEFAULTS);
      try {
        const raw = localStorage.getItem(FORCE_KEY);
        if (raw) {
          const o = JSON.parse(raw);
          FORCE_DEFS.forEach(d => {
            const k = d[0];
            if (o && typeof o[k] === 'number' && isFinite(o[k])) out[k] = clamp(o[k], d[3], d[4]);
          });
        }
      } catch (e) { /* ignore */ }
      this.forces = out;
    },

    _saveForces() {
      try { localStorage.setItem(FORCE_KEY, JSON.stringify(this.forces)); } catch (e) { /* ignore */ }
    },

    _initExtras() {
      const view = this._els.view;
      const zoom = view && view.querySelector('.graph-zoom');
      if (!view || !zoom || document.getElementById('graph-wand')) return;
      const wand = document.createElement('button');
      wand.id = 'graph-wand';
      wand.type = 'button';
      wand.className = 'graph-exit-btn graph-icon-btn';
      wand.title = '宇宙魔棒：球体先隐去，再如宇宙诞生般缓缓显现';
      wand.setAttribute('aria-label', '宇宙魔棒动画');
      wand.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 19.5l10-10"/><path d="M12.6 7.6l3.8 3.8"/><path d="M17.4 3.2l.55 1.65L19.6 5.4l-1.65.55L17.4 7.6l-.55-1.65L15.2 5.4l1.65-.55z"/><path d="M20.4 11.2l.4 1.2 1.2.4-1.2.4-.4 1.2-.4-1.2-1.2-.4 1.2-.4z"/><path d="M8.2 3.6l.35 1.05 1.05.35-1.05.35L8.2 6.4l-.35-1.05L6.8 5l1.05-.35z"/></svg>';
      wand.addEventListener('click', () => this.playWand());
      zoom.appendChild(wand);

      const fbtn = document.createElement('button');
      fbtn.id = 'graph-force-toggle';
      fbtn.type = 'button';
      fbtn.className = 'graph-exit-btn graph-icon-btn';
      fbtn.title = 'Display / Forces 显示 · 力（中心力 / 排斥力 / 连线力 / 距离 / 透明度 / 显现阈值）';
      fbtn.setAttribute('aria-label', '显示与力参数面板');
      fbtn.setAttribute('aria-expanded', 'false');
      fbtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10"/><path d="M18 7h2"/><circle cx="16" cy="7" r="2"/><path d="M4 12h4"/><path d="M12 12h8"/><circle cx="10" cy="12" r="2"/><path d="M4 17h12"/><path d="M20 17h0"/><circle cx="18" cy="17" r="2"/></svg>';
      zoom.appendChild(fbtn);

      const panel = document.createElement('div');
      panel.id = 'graph-force-panel';
      panel.hidden = true;
      panel.innerHTML = '<div class="gfp-head"><span>Display / Forces</span><button type="button" class="gfp-reset" title="恢复默认">↺</button></div>' +
        FORCE_DEFS.map(d =>
          '<label class="gfp-row" title="' + esc(d[2]) + '"><span class="gfp-lbl">' + esc(d[1]) + '</span>' +
          '<input type="range" data-gforce="' + d[0] + '" min="' + d[3] + '" max="' + d[4] + '" step="' + d[5] + '">' +
          '<b class="gfp-val" data-gfval="' + d[0] + '"></b></label>').join('') +
        '<div class="gfp-hint">实时生效 · 自动保存</div>';
      view.appendChild(panel);
      const sync = () => {
        FORCE_DEFS.forEach(d => {
          const inp = panel.querySelector('[data-gforce="' + d[0] + '"]');
          const val = panel.querySelector('[data-gfval="' + d[0] + '"]');
          if (inp) inp.value = this.forces[d[0]];
          if (val) val.textContent = Number(this.forces[d[0]]).toFixed(2);
        });
      };
      sync();
      panel.addEventListener('input', e => {
        const inp = e.target.closest && e.target.closest('[data-gforce]');
        if (!inp) return;
        const k = inp.dataset.gforce;
        const def = FORCE_DEFS.find(d => d[0] === k);
        if (!def) return;
        this.forces[k] = clamp(parseFloat(inp.value), def[3], def[4]);
        this._saveForces();
        sync();
        this._queueForceApply();
      });
      panel.querySelector('.gfp-reset').addEventListener('click', () => {
        this.forces = Object.assign({}, FORCE_DEFAULTS);
        this._saveForces();
        sync();
        this._queueForceApply();
      });
      fbtn.addEventListener('click', () => {
        const open = panel.hidden;
        panel.hidden = !open;
        fbtn.classList.toggle('active', open);
        fbtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      this._forcePanel = panel;
      this._applyForcesToSvg();
    },

    _queueForceApply() {
      if (this._forceQueued) return;
      this._forceQueued = true;
      requestAnimationFrame(() => {
        this._forceQueued = false;
        this._applyForcesToSvg();
        if (this.visible() && this._els.svg && this.model) this.render(false);
        if (SKW.Graph3D && SKW.Graph3D.applyForces) SKW.Graph3D.applyForces();
      });
    },

    _applyForcesToSvg() {
      const svg = this._els.svg;
      if (!svg) return;
      const f = this.forces;
      svg.style.setProperty('--g-alpha', String(f.sphereAlpha));
      svg.style.setProperty('--g-lalpha', String(f.labelAlpha));
      svg.style.setProperty('--g-link', String(f.link));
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
      // 已经在图谱里（例如在图谱内点左侧文本 / 切文件触发的 mode 同步）：保持当前视角与节点位置，不重新 fit；
      // 但若节点/连线数据已变（删除、撤销重做、重置、切 Pocket），必须按最新状态重建，不能沿用旧模型。
      if (!v.hidden && this.model) {
        this.selectedNode = SKW.app.selectedNodeId || null;
        if (this._stateSig() !== this._renderedSig) this.render(false);
        else this._syncNodeSel();
        if (SKW.Graph3D && SKW.Graph3D.onEnter) SKW.Graph3D.onEnter();
        return;
      }
      v.hidden = false;
      this.selectedNode = SKW.app.selectedNodeId || null;
      this._userCam = false;
      this.toggleLegend(false);
      this.render(true);
      if (SKW.Graph3D) SKW.Graph3D.onEnter();
    },

    leave() {
      if (!this._els.view) return;
      this._els.view.hidden = true;
      if (this._els.tip) this._els.tip.hidden = true;
      this.toggleLegend(false);
      this._setHover(null, null);
      this._clearTreeMarks();
      if (SKW.Graph3D) SKW.Graph3D.onLeave();
    },

    // 图例抽屉：默认收起，点一次展开、再点收起
    toggleLegend(open) {
      const legend = this._els.legend, btn = this._els.legendToggle;
      if (!legend) return;
      const next = typeof open === 'boolean' ? open : legend.hidden;
      legend.hidden = !next;
      if (btn) {
        btn.classList.toggle('open', next);
        btn.setAttribute('aria-expanded', next ? 'true' : 'false');
      }
    },

    // debounced re-render when state changes while graph is visible
    onStateChange() {
      if (!this.visible()) { this._renderedSig = null; return; }
      if (this._timer) clearTimeout(this._timer);
      this._timer = setTimeout(() => {
        this._timer = null;
        if (!this.visible()) return;
        this.selectedNode = SKW.app.selectedNodeId || null;
        // 仅选中 / 文档变化（点左侧文本、开合侧栏）→ 模型没变就不重建 SVG，视角与节点位置原样保留
        const sig = this._stateSig();
        if (this.model && sig === this._renderedSig) { this._syncNodeSel(); return; }
        this.render(false);
      }, 140);
    },

    // 同步刷新（删除 / 撤销重做 / 重置 / 切换 Pocket 等数据变更后立即对账）：
    // 可见时按最新 nodes/links 重建模型与 SVG/3D 场景；隐藏时丢弃模型，下次进入图谱必按最新状态重建。
    refresh(force) {
      if (this._timer) { clearTimeout(this._timer); this._timer = null; }
      if (!this._els || !this._els.view) return;
      if (this.visible()) {
        this.selectedNode = SKW.app.selectedNodeId || null;
        const sig = this._stateSig();
        if (!force && this.model && sig === this._renderedSig) { this._syncNodeSel(); return; }
        this.render(false);
      } else {
        // 隐藏时也把旧模型 / 旧 SVG / 旧图例清空，绝不留旧节点或旧聚类 DOM
        this._renderedSig = null;
        this.model = null;
        this.selectedCluster = null;
        this.selectedNode = null;
        this._seenClusters = null;
        this._seenNodes = null;
        this._prevClusterPos = {};
        this._prevNodePos = {};
        this._camEl = null;
        this._ghostLayer = null;
        this._ghosts = [];
        this._enters = [];
        if (this._els.svg) this._els.svg.innerHTML = '';
        if (this._els.legend) this._els.legend.innerHTML = '';
        if (this._els.stats) this._els.stats.textContent = '';
        if (this._els.tip) this._els.tip.hidden = true;
      }
    },

    // 图谱模型数据指纹（只含渲染真正读到的字段）
    _stateSig() {
      const st = Store.state || {};
      let s = this.clusterBy + '|';
      const ws = st.workspaces || [];
      for (let i = 0; i < ws.length; i++) {
        const w = ws[i];
        s += w.id + ',' + (w.fileId || '') + ',' + (w.name || '') + ',';
        const ns = w.nodes || [];
        for (let j = 0; j < ns.length; j++) s += ns[j].id + ':' + (ns[j].title || '') + ',';
        const ls = w.links || [];
        for (let j = 0; j < ls.length; j++) s += (ls[j].from || '') + '>' + (ls[j].to || '') + ',';
        s += ';';
      }
      const items = (st.vault && st.vault.items) || [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        s += it.id + ':' + it.kind + ':' + (it.name || '') + ':' + (it.parentId || '') + ':' + (it.nodeId || '') + ';';
      }
      return s;
    },

    // 只切节点选中态（不重建 SVG、不动相机）
    _syncNodeSel() {
      const svg = this._els.svg;
      if (!svg) return;
      svg.querySelectorAll('.gnode').forEach(g => {
        const id = g.dataset.gnode;
        const on = this.selectedNode === id || SKW.app.selectedNodeId === id;
        g.classList.toggle('sel', on);
        const halo = g.querySelector('.gn-halo');
        if (halo) halo.setAttribute('stroke-opacity', on ? '0.95' : '0');
      });
    },

    // ---------- model ----------
    buildModel(st) {
      // Global knowledge graph: aggregate EVERY workspace.
      const spaces = (st.workspaces && st.workspaces.length)
        ? st.workspaces.filter(w => (w.nodes || []).length > 0)
        : [{ id: 'main', name: '主画布', nodes: st.nodes || [], links: st.links || [], groups: st.groups || [] }];
      const nodes = [];
      const links = [];
      const nodeWs = {};
      const wsFile = {};
      spaces.forEach(ws => {
        wsFile[ws.id] = ws.fileId || null;
        (ws.nodes || []).forEach(n => { nodeWs[n.id] = ws.id; });
      });
      spaces.forEach(ws => {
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
      const nodeMap = {};
      nodes.forEach(n => { nodeMap[n.id] = n; });
      const aLinks = links.filter(l => nodeMap[l.from] && nodeMap[l.to]);
      // degrees -> node radius
      const deg = {};
      aLinks.forEach(l => { deg[l.from] = (deg[l.from] || 0) + 1; deg[l.to] = (deg[l.to] || 0) + 1; });
      nodes.forEach(n => { n._deg = deg[n.id] || 0; n._r = 17 + Math.min(9, n._deg * 2.5); });
      const byWs = {};
      nodes.forEach(n => { (byWs[n.wsId] = byWs[n.wsId] || []).push(n); });

      // ---- cluster tree ----
      // folder mode: vault folder tree -> nested circles (parent big circle, child folders inside, recursive)
      // other cluster modes: flat bubbles per workspace/flow (previous behaviour)
      let roots = [];
      if (this.clusterBy === 'folder') roots = this._folderTree(st, byWs, wsFile, nodes);
      else {
        roots = spaces.map(ws => ({
          key: 'ws:' + ws.id, label: ws.name || 'Flow', children: [],
          nodes: byWs[ws.id] || [], _total: (byWs[ws.id] || []).length
        })).filter(c => c.nodes.length);
      }
      roots = roots.filter(c => c.nodes.length || c.children.length);
      roots.sort((a, b) => (b._total || 0) - (a._total || 0) || String(a.label || '').localeCompare(String(b.label || ''), 'zh'));

      const clusters = [];
      const lay = (c, depth, baseHex, parent) => {
        c.depth = depth; c.parent = parent || null;
        c.children = c.children || [];
        c.baseColor = baseHex;
        c.color = depth === 0 ? baseHex : tone(baseHex, depth);
        clusters.push(c);
        c.children.forEach(ch => lay(ch, depth + 1, baseHex, c));
        c.total = c.nodes.length + c.children.reduce((s, ch) => s + ch.total, 0);
        c.subCount = c.children.length + c.children.reduce((s, ch) => s + ch.subCount, 0);
        c.nodes.forEach(n => { n._cluster = c; });
      };
      roots.forEach((r, i) => {
        const base = colorForKey(r.key);
        if (!this._colorCache[r.key] || this._colorCache[r.key] !== base) this._colorCache[r.key] = base;
        lay(r, 0, this._colorCache[r.key], null);
      });
      this._layoutModel(roots);
      return { nodes, links: aLinks, clusters, nodeMap, roots };
    },

    // vault folders -> nested cluster tree; nodes attach to the folder owning their workspace (ws.fileId)
    _folderTree(st, byWs, wsFile, nodes) {
      const items = (st.vault && st.vault.items) || [];
      const folders = items.filter(it => it.kind === 'folder' && it.id !== 'fld_flows');
      const fById = {};
      folders.forEach(f => { fById[f.id] = f; });
      const noteParent = {};
      items.forEach(it => { if (it.kind === 'note' && it.nodeId) noteParent[it.nodeId] = it.parentId; });
      const direct = {};
      const orphan = [];
      nodes.forEach(n => {
        let fid = wsFile[n.wsId];
        if (!fid || !fById[fid]) fid = (noteParent[n.nodeId] && fById[noteParent[n.nodeId]]) ? noteParent[n.nodeId] : null;
        if (fid) (direct[fid] = direct[fid] || []).push(n);
        else orphan.push(n);
      });
      const cmap = {};
      folders.forEach(f => {
        cmap[f.id] = { key: 'fld:' + f.id, fid: f.id, label: f.name || '文件夹', children: [], nodes: direct[f.id] || [] };
      });
      const roots = [];
      folders.forEach(f => {
        const p = f.parentId && fById[f.parentId] ? f.parentId : null;
        if (p) cmap[p].children.push(cmap[f.id]);
        else roots.push(cmap[f.id]);
      });
      const cnt = c => (c._total = c.nodes.length + c.children.reduce((s, ch) => s + cnt(ch), 0));
      roots.forEach(cnt);
      const sortRec = c => {
        c.children.sort((a, b) => b._total - a._total || String(a.label || '').localeCompare(String(b.label || ''), 'zh'));
        c.children.forEach(sortRec);
      };
      roots.forEach(sortRec);
      const visibleRoots = roots.filter(c => c._total > 0);
      if (orphan.length) visibleRoots.push({ key: 'none', label: '未归类', children: [], nodes: orphan, _total: orphan.length });
      return visibleRoots;
    },

    // bottom-up circle packing: children circles + direct nodes packed inside the parent circle, no overlap
    _layoutModel(roots) {
      const f = this.forces || FORCE_DEFAULTS;
      const PAD_IN = 16, TITLE_PAD = 36, GAP = 12 * clamp(f.repel || 1, 0.3, 2.2);
      const lay = c => {
        c.children.forEach(lay);
        const items = [];
        c.children.forEach(ch => items.push({ r: ch.R, kind: 'cluster', ref: ch, key: ch.key }));
        c.nodes.forEach(n => items.push({ r: n._r + 10, kind: 'node', ref: n, key: n.id }));
        if (!items.length) {
          c.R = 18; c._empty = true; c._items = [];
          return;
        }
        c._empty = false;
        packCircles(items, GAP);
        // recentre the packed items so the parent circle wraps them tightly (balanced, no hollow side)
        let bMinX = Infinity, bMinY = Infinity, bMaxX = -Infinity, bMaxY = -Infinity;
        items.forEach(it => {
          bMinX = Math.min(bMinX, it.x - it.r); bMaxX = Math.max(bMaxX, it.x + it.r);
          bMinY = Math.min(bMinY, it.y - it.r); bMaxY = Math.max(bMaxY, it.y + it.r);
        });
        const ox = (bMinX + bMaxX) / 2, oy = (bMinY + bMaxY) / 2;
        items.forEach(it => { it.x -= ox; it.y -= oy; });
        let R_items = 0;
        items.forEach(it => { R_items = Math.max(R_items, Math.hypot(it.x, it.y) + it.r); });
        const topPad = c.children.length ? 48 : 34;
        c.R = R_items + PAD_IN + topPad;
        const shiftY = topPad / 2;
        items.forEach(it => {
          const y = it.y + shiftY;
          if (it.kind === 'cluster') { it.ref.lx = it.x; it.ref.ly = y; }
          else { it.ref._lx = it.x; it.ref._ly = y; }
        });
        c._items = items;
      };
      roots.forEach(lay);
      const rootItems = roots.map(c => ({ r: c.R, kind: 'cluster', ref: c, key: c.key }));
      packCircles(rootItems, 60 * clamp(f.dist || 1, 0.5, 2));
      // centre force pulls roots inward, distance force pushes them apart (both real-time)
      if (rootItems.length > 1) {
        const net = (1.25 - 0.35 * clamp(f.center || 1, 0.2, 2)) * clamp(f.dist || 1, 0.5, 2);
        let mx = 0, my = 0;
        rootItems.forEach(it => { mx += it.x; my += it.y; });
        mx /= rootItems.length; my /= rootItems.length;
        rootItems.forEach(it => { it.x = mx + (it.x - mx) * net; it.y = my + (it.y - my) * net; });
      }
      rootItems.forEach(it => { it.ref.cx = it.x; it.ref.cy = it.y; it.ref.lx = it.x; it.ref.ly = it.y; });
      const absolute = (c, px, py) => {
        c.cx = px; c.cy = py;
        c.nodes.forEach(n => { n._x = c.cx + n._lx; n._y = c.cy + n._ly; });
        c.children.forEach(ch => absolute(ch, c.cx + (ch.lx || 0), c.cy + (ch.ly || 0)));
      };
      roots.forEach(r => absolute(r, r.lx, r.ly));
    },

    // ---------- render ----------
    render(fitAfter) {
      if (!this._els.svg) return;
      const svg = this._els.svg;
      const st = Store.state;
      const prevModel = this.model;
      const prevBy = this._prevClusterBy;
      const m = this.model = this.buildModel(st);
      this._renderedSig = this._stateSig();
      // 删除 / 重置 / 切 Pocket 后，选中态若指向已不存在的节点或聚类必须清掉
      if (this.selectedCluster && !m.clusters.some(c => c.key === this.selectedCluster)) this.selectedCluster = null;
      if (this.selectedNode && !m.nodeMap[this.selectedNode]) this.selectedNode = null;
      const modeSwitched = prevBy && prevBy !== this.clusterBy;
      this._prevClusterBy = this.clusterBy;
      if (SKW.Graph3D) SKW.Graph3D.onModel(m, this);
      const { nodes, links, clusters, roots } = m;

      // stats
      if (this._els.stats) this._els.stats.textContent = roots.length + ' 群 · ' + clusters.length + ' 圈 · ' + nodes.length + ' 节点';

      // legend（隐藏也更新内容；显示名用完整标签 + CSS 省略号，悬停出完整名 tooltip）— top-level groups only
      if (this._els.legend) {
        this._els.legend.innerHTML = roots.map(c => {
          const full = String(c.label || '未分组');
          const n = c.total != null ? c.total : c.nodes.length;
          return `<button type="button" class="g-legend-chip${this.selectedCluster === c.key ? ' active' : ''}" data-gcluster="${esc(c.key)}" data-full="${esc(full)}" title="${esc(full)}">
            <i style="background:${c.color}"></i><span class="g-legend-name">${esc(full)}</span><b>${n}</b></button>`;
        }).join('');
      }
      if (this._els.legendCount) this._els.legendCount.textContent = roots.length ? String(roots.length) : '';

      if (!nodes.length) {
        // 空知识库 / 空画布：清掉旧节点、旧聚类、旧连线与入场/离场动画数据，不留任何残留 DOM
        this._camEl = null;
        this._ghostLayer = null;
        this._ghosts = [];
        this._enters = [];
        this._seenClusters = null;
        this._seenNodes = null;
        this._prevClusterPos = {};
        this._prevNodePos = {};
        this._hlId = undefined;
        this._hovKey = '';
        this._drag = null;
        this.selectedCluster = null;
        this.selectedNode = null;
        svg.classList.remove('has-hov', 'dragging');
        svg.innerHTML = `<text x="50%" y="46%" text-anchor="middle" class="g-empty">还没有节点 · 切回「知识地图」新建或智能粘贴后再回来</text>`;
        return;
      }

      // bounds for fit — root circles already enclose every child circle / node
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      roots.forEach(c => {
        minX = Math.min(minX, c.cx - c.R); maxX = Math.max(maxX, c.cx + c.R);
        minY = Math.min(minY, c.cy - c.R); maxY = Math.max(maxY, c.cy + c.R);
      });
      nodes.forEach(n => {
        minX = Math.min(minX, n._x - n._r - 12); maxX = Math.max(maxX, n._x + n._r + 12);
        minY = Math.min(minY, n._y - n._r - 4); maxY = Math.max(maxY, n._y + n._r + 20);
      });
      this._bounds = { minX, minY, maxX, maxY };

      const cIdx = {};
      clusters.forEach((c, i) => { cIdx[c.key] = i; });

      // defs: one feathered radial gradient + arrow marker per circle
      // interior glow fades with nesting depth so stacked circles don't turn muddy; rim band feathers out to transparent
      let defs = '<defs>';
      clusters.forEach((c, i) => {
        const a = Math.max(0.42, 1 - (c.depth || 0) * 0.17);
        defs += `<radialGradient id="gcg-${i}" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="${c.color}" stop-opacity="${(0.16 * a).toFixed(3)}"/>
          <stop offset="0.5" stop-color="${c.color}" stop-opacity="${(0.06 * a).toFixed(3)}"/>
          <stop offset="0.78" stop-color="${c.color}" stop-opacity="0.05"/>
          <stop offset="0.86" stop-color="${c.color}" stop-opacity="0.16"/>
          <stop offset="0.9" stop-color="${c.color}" stop-opacity="0.32"/>
          <stop offset="0.94" stop-color="${c.color}" stop-opacity="0.16"/>
          <stop offset="0.975" stop-color="${c.color}" stop-opacity="0.05"/>
          <stop offset="1" stop-color="${c.color}" stop-opacity="0"/>
        </radialGradient>`;
        defs += `<marker id="gmk-${i}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="${c.color}"/></marker>`;
      });
      defs += '<marker id="gmk-x" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="#64748B"/></marker>';
      defs += '</defs>';

      const selC = this.selectedCluster ? clusters.find(c => c.key === this.selectedCluster) : null;
      const isAnc = (a, d) => { let p = d && d.parent; while (p) { if (p === a) return true; p = p.parent; } return false; };
      const related = c => {
        if (!selC) return true;
        if (c === selC) return true;
        if (isAnc(c, selC)) return true;
        if (isAnc(selC, c)) return true;
        return false;
      };

      // nodes (rendered inside their owning circle group so dragging a circle moves its whole subtree)
      const darkTheme = isDarkTheme();
      const gs = Math.min(2.2, 1 / Math.max(0.2, this.cam.k || 1));
      // 深放大时节点标题放宽（titleMaxFor(缩放 k)：9 → 最多 22 字符，见 _updateLod 里实时改写）
      const titleMax = titleMaxFor(this.cam.k || 1);
      const nodeHTML = n => {
        const c = n._cluster;
        const sel = this.selectedNode === n.id || SKW.app.selectedNodeId === n.id;
        const dim = selC && !related(c);
        const tt = String(n.title || '?').trim();
        const glyph = (/^[A-Za-z0-9_]+/.test(tt) ? tt.slice(0, 2) : tt.charAt(0)) || '?';
        return `<g class="gnode${sel ? ' sel' : ''}${dim ? ' dim' : ''}" data-gnode="${esc(n.id)}" data-gtitle="${esc(tt)}" data-gr="${n._r.toFixed(1)}" transform="translate(${n._x.toFixed(1)} ${n._y.toFixed(1)})" style="--gc:${esc(c.color)}">
          <circle class="gn-halo" r="${(n._r + 5.5).toFixed(1)}" fill="none" stroke="${sel ? '#2563EB' : c.color}" stroke-opacity="${sel ? 0.95 : 0}" stroke-width="2"/>
          <circle class="gn-dot" r="${n._r.toFixed(1)}" fill="${c.color}" fill-opacity="${sel ? 0.22 : 0.13}" stroke="${c.color}" stroke-width="2"/>
          <text class="gn-glyph" text-anchor="middle" dy="5" fill="${c.color}">${esc(glyph)}</text>
          <text class="gn-title" text-anchor="middle" y="${(n._r + 15).toFixed(1)}">${esc(short(n.title || '未命名', titleMax))}</text>
        </g>`;
      };

      // nested circles, recursive: big parent circle -> child folder circles -> their children -> nodes
      const clusterHTML = c => {
        const gi = cIdx[c.key];
        const sel = this.selectedCluster === c.key;
        const dim = selC && !related(c);
        const tiny = !!c._empty;
        const maxCh = Math.max(6, Math.min(34, Math.floor((c.R * 1.7) / (12.5 * gs * 0.62))));
        const labelFill = c.key === 'none' || c.key === 'grp:none' ? (darkTheme ? '#cbd5e1' : '#475569') : inkFor(c.color, darkTheme);
        const total = c.total != null ? c.total : c.nodes.length;
        let h = `<g class="gcluster${sel ? ' sel' : ''}${dim ? ' dim' : ''}${c.parent ? ' gcl-sub' : ''}${tiny ? ' gcl-tiny' : ''}" data-gcluster="${esc(c.key)}" data-gdepth="${c.depth}" data-gr="${c.R.toFixed(1)}" style="--gc:${esc(c.color)}">`;
        h += `<circle class="gcl-bg" cx="${c.cx.toFixed(1)}" cy="${c.cy.toFixed(1)}" r="${c.R.toFixed(1)}" fill="url(#gcg-${gi})"/>`;
        if (!tiny) {
          const rw = Math.max(1.05, 1.75 - (c.depth || 0) * 0.26).toFixed(2);
          h += `<circle class="gcl-ring" cx="${c.cx.toFixed(1)}" cy="${c.cy.toFixed(1)}" r="${(c.R * 0.9).toFixed(1)}" fill="none" stroke="${inkFor(c.color, darkTheme)}" stroke-width="${rw}"/>`;
        }
        h += `<circle class="gcl-glow" cx="${c.cx.toFixed(1)}" cy="${c.cy.toFixed(1)}" r="${(c.R + 1).toFixed(1)}" fill="none" stroke="${c.color}" stroke-width="1.4" stroke-opacity="0"/>`;
        if (tiny) {
          h += `<text class="gcl-label" x="${c.cx.toFixed(1)}" y="${(c.cy + c.R + 13).toFixed(1)}" text-anchor="middle" fill="${labelFill}">${esc(short(c.label || '', 16))}</text>`;
        } else {
          h += `<text class="gcl-label" x="${c.cx.toFixed(1)}" y="${(c.cy - c.R + 24).toFixed(1)}" text-anchor="middle" fill="${labelFill}">${esc(short(c.label || '', maxCh))}<tspan class="gcl-n" dx="5">· ${total}</tspan></text>`;
        }
        c.children.forEach(ch => { h += clusterHTML(ch); });
        c.nodes.forEach(n => { h += nodeHTML(n); });
        return h + '</g>';
      };
      let ch = '';
      roots.forEach(c => { ch += clusterHTML(c); });

      // links (drawn under the feathered glass so edges glow through the circles)
      const linkForce = clamp((this.forces && this.forces.link) != null ? this.forces.link : 1, 0, 2);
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
        const dim = selC && !(related(a._cluster) || related(b._cluster));
        eh += `<g class="glink${cross ? ' cross' : ''}${dim ? ' dim' : ''}" data-glink="${esc(l.id)}" data-from="${esc(l.from)}" data-to="${esc(l.to)}">
          <path d="M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${cross ? 1.7 : 1.25}" stroke-opacity="${((cross ? 0.7 : 0.4) * linkForce).toFixed(3)}" marker-end="url(#${mk})"/>
          ${cross && l.label ? `<text class="glink-label" x="${((sx + ex) / 2 * 0.5 + mx * 0.5).toFixed(1)}" y="${((sy + ey) / 2 * 0.5 + my * 0.5).toFixed(1)}" text-anchor="middle">${esc(short(l.label, 12))}</text>` : ''}
        </g>`;
      });

      const tr = `translate(${this.cam.tx.toFixed(2)} ${this.cam.ty.toFixed(2)}) scale(${this.cam.k.toFixed(4)})`;
      svg.innerHTML = defs + `<g id="graph-cam" transform="${tr}">
        <rect x="-9000" y="-9000" width="18000" height="18000" fill="transparent"/>
        <g class="g-links">${eh}</g>
        <g class="g-clusters">${ch}</g>
        <g class="g-ghosts"></g>
      </g>`;
      this._camEl = svg.querySelector('#graph-cam');
      this._ghostLayer = svg.querySelector('.g-ghosts');
      this._hlId = undefined;
      this._hovKey = '';
      this._drag = null;
      svg.classList.remove('has-hov', 'dragging');

      // node / folder enter + exit animations (diffed against the previous model)
      this._trackModelFx(m, prevModel, modeSwitched);
      this._applyForcesToSvg();

      if (fitAfter) this.fit();
      else this.applyCam();
    },

    // 2D enter (drift in from outside) / exit (drift out to space & fade) for nodes + folders
    _trackModelFx(m, prevModel, modeSwitched) {
      const cKeys = new Set(m.clusters.map(c => c.key));
      const nIds = new Set(m.nodes.map(n => n.id));
      const clusterPos = {}, nodePos = {};
      m.clusters.forEach(c => { clusterPos[c.key] = { x: c.cx, y: c.cy, R: c.R, color: c.color, parent: c.parent ? c.parent.key : null }; });
      m.nodes.forEach(n => { nodePos[n.id] = { x: n._x, y: n._y, r: n._r, color: n._cluster ? n._cluster.color : NONE_COLOR }; });
      const first = this._seenClusters === null || modeSwitched || !prevModel;
      if (first) {
        this._seenClusters = cKeys; this._seenNodes = nIds;
        this._prevClusterPos = clusterPos; this._prevNodePos = nodePos;
        return;
      }
      const newC = [], newN = [];
      cKeys.forEach(k => { if (!this._seenClusters.has(k)) newC.push(k); });
      nIds.forEach(id => { if (!this._seenNodes.has(id)) newN.push(id); });
      const goneC = [], goneN = [];
      this._seenClusters.forEach(k => { if (!cKeys.has(k)) goneC.push(k); });
      this._seenNodes.forEach(id => { if (!nIds.has(id)) goneN.push(id); });
      // prev positions survive one render for the exit ghosts
      const pC = Object.keys(clusterPos).length ? this._prevClusterPos : clusterPos;
      const pN = Object.keys(nodePos).length ? this._prevNodePos : nodePos;
      this._seenClusters = cKeys; this._seenNodes = nIds;
      // scene centre (world) for radial drift direction
      let sx = 0, sy = 0, sn = 0;
      m.roots.forEach(r => { sx += r.cx; sy += r.cy; sn++; });
      sx = sn ? sx / sn : 0; sy = sn ? sy / sn : 0;
      goneC.forEach(k => {
        const p = pC[k]; if (!p) return;
        this._spawnGhost2D(p.x, p.y, p.R * 0.72, p.color, sx, sy, 1.35);
      });
      goneN.forEach(id => {
        const p = pN[id]; if (!p) return;
        this._spawnGhost2D(p.x, p.y, p.r, p.color, sx, sy, 1.25);
      });
      // flying-in spheres for newly added folders / nodes (start outside the viewport)
      newC.forEach(k => {
        const el = this._els.svg.querySelector('.gcluster[data-gcluster="' + (window.CSS && CSS.escape ? CSS.escape(k) : k.replace(/"/g, '\\"')) + '"]');
        const info = clusterPos[k];
        if (el && info) this._enter2D(el, 'cluster', info.x, info.y, info.parent ? clusterPos[info.parent] : null, sx, sy, Math.max(140, info.R * 2.4));
      });
      newN.forEach(id => {
        const el = this._els.svg.querySelector('.gnode[data-gnode="' + (window.CSS && CSS.escape ? CSS.escape(id) : id.replace(/"/g, '\\"')) + '"]');
        const info = nodePos[id];
        if (el && info) this._enter2D(el, 'node', info.x, info.y, null, sx, sy, 170);
      });
      this._prevClusterPos = clusterPos; this._prevNodePos = nodePos;
    },

    _spawnGhost2D(x, y, r, color, sx, sy, life) {
      const layer = this._ghostLayer;
      if (!layer) return;
      let dx = x - sx, dy = y - sy;
      const dl = Math.hypot(dx, dy) || 1;
      dx /= dl; dy /= dl;
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      el.setAttribute('class', 'g-ghost');
      el.setAttribute('cx', x.toFixed(1)); el.setAttribute('cy', y.toFixed(1));
      el.setAttribute('r', Math.max(2, r).toFixed(1));
      el.setAttribute('fill', color || NONE_COLOR);
      el.setAttribute('stroke', color || NONE_COLOR);
      el.setAttribute('fill-opacity', '0.28');
      el.setAttribute('stroke-width', '1.6');
      el.setAttribute('stroke-opacity', '0.8');
      layer.appendChild(el);
      this._ghosts.push({ el, x: x, y: y, vx: dx * 150 + (Math.random() - 0.5) * 60, vy: dy * 150 + (Math.random() - 0.5) * 60 - 60, r: Math.max(2, r), age: 0, life: life || 1.3 });
      this._pumpGhosts2D();
    },

    _pumpGhosts2D() {
      if (this._ghostRaf) return;
      const nowMs = () => (window.performance && performance.now) ? performance.now() : Date.now();
      let last = nowMs();
      const step = () => {
        this._ghostRaf = 0;
        const now = nowMs(), dt = Math.min(0.05, (now - last) / 1000); last = now;
        for (let i = this._ghosts.length - 1; i >= 0; i--) {
          const g = this._ghosts[i];
          g.age += dt;
          const t = g.age / g.life;
          if (t >= 1) { if (g.el && g.el.parentNode) g.el.parentNode.removeChild(g.el); this._ghosts.splice(i, 1); continue; }
          const k = 1 - Math.pow(1 - t, 2);
          g.x += g.vx * dt * (1 + t * 1.2); g.y += g.vy * dt * (1 + t * 1.2);
          g.el.setAttribute('cx', g.x.toFixed(1)); g.el.setAttribute('cy', g.y.toFixed(1));
          g.el.setAttribute('r', Math.max(0.4, g.r * (1 - t * 0.55)).toFixed(1));
          g.el.setAttribute('opacity', (Math.pow(1 - t, 1.4) * 0.9).toFixed(3));
          void k;
        }
        if (this._ghosts.length) this._ghostRaf = requestAnimationFrame(step);
      };
      this._ghostRaf = requestAnimationFrame(step);
    },

    _enter2D(el, kind, homeX, homeY, parentInfo, sx, sy, dist) {
      // start far outside (away from parent / scene centre) and drift into place
      let dx = parentInfo ? homeX - parentInfo.x : homeX - sx;
      let dy = parentInfo ? homeY - parentInfo.y : homeY - sy;
      const dl = Math.hypot(dx, dy) || 1;
      dx = dx / dl * dist; dy = dy / dl * dist;
      const dur = kind === 'cluster' ? 1.15 : 0.95;
      const box = { el, kind, hx: homeX, hy: homeY, dx, dy, t: 0, dur };
      if (!this._enters) this._enters = [];
      this._enters.push(box);
      this._pumpEnters2D();
    },

    _pumpEnters2D() {
      if (this._enterRaf) return;
      const nowMs = () => (window.performance && performance.now) ? performance.now() : Date.now();
      let last = nowMs();
      const step = () => {
        this._enterRaf = 0;
        const now = nowMs(), dt = Math.min(0.05, (now - last) / 1000); last = now;
        const list = this._enters || [];
        for (let i = list.length - 1; i >= 0; i--) {
          const e = list[i];
          if (!e.el || !e.el.parentNode) { list.splice(i, 1); continue; }
          e.t += dt / e.dur;
          const t = Math.min(1, e.t);
          const k = ease(t); // cubic ease in-out
          const ox = e.dx * (1 - k), oy = e.dy * (1 - k);
          if (e.kind === 'node') {
            e.el.setAttribute('transform', 'translate(' + (e.hx + ox).toFixed(1) + ' ' + (e.hy + oy).toFixed(1) + ')');
          } else {
            e.el.setAttribute('transform', 'translate(' + ox.toFixed(1) + ' ' + oy.toFixed(1) + ')');
          }
          e.el.style.opacity = (0.15 + 0.85 * t).toFixed(3);
          if (t >= 1) {
            if (e.kind === 'node') e.el.setAttribute('transform', 'translate(' + e.hx.toFixed(1) + ' ' + e.hy.toFixed(1) + ')');
            else e.el.removeAttribute('transform');
            e.el.style.opacity = '';
            list.splice(i, 1);
          }
        }
        if (list.length) this._enterRaf = requestAnimationFrame(step);
      };
      this._enterRaf = requestAnimationFrame(step);
    },

    // magic wand: spheres vanish first, then are born again from the centre outward
    playWand() {
      this._wandMs = (window.performance && performance.now) ? performance.now() : Date.now();
      if (SKW.Graph3D && SKW.Graph3D.active) { if (SKW.Graph3D.playWand) SKW.Graph3D.playWand(); return; }
      const svg = this._els.svg;
      if (!svg || !svg.animate && !Element.prototype.animate) return;
      const cs = Array.from(svg.querySelectorAll('.gcluster'));
      const ns = Array.from(svg.querySelectorAll('.gnode'));
      const ls = Array.from(svg.querySelectorAll('.glink path, .glink'));
      const rbox = svg.getBoundingClientRect();
      const cx = rbox.left + rbox.width / 2, cy = rbox.top + rbox.height / 2;
      const distOf = el => {
        try { const r = el.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy); }
        catch (e) { return 0; }
      };
      cs.sort((a, b) => distOf(a) - distOf(b));
      ns.sort((a, b) => distOf(a) - distOf(b));
      cs.forEach((el, i) => {
        if (!el.animate) return;
        el.style.transformBox = 'fill-box'; el.style.transformOrigin = 'center';
        const d1 = i * 14;
        const hide = el.animate([
          { opacity: 1, transform: 'scale(1)' },
          { opacity: 0, transform: 'scale(.04)' }
        ], { duration: 420, delay: d1, easing: 'cubic-bezier(.55,0,.9,.45)', fill: 'forwards' });
        const birthDelay = 480 + i * 70;
        hide.onfinish = () => {
          el.animate([
            { opacity: 0, transform: 'scale(.04)' },
            { opacity: .72, transform: 'scale(1.07)', offset: .68 },
            { opacity: 1, transform: 'scale(1)' }
          ], { duration: 1250, delay: birthDelay, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' })
            .onfinish = () => { try { el.style.transform = ''; el.style.opacity = ''; } catch (e) { /* ignore */ } };
        };
      });
      ns.forEach((el, i) => {
        if (!el.animate) return;
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, delay: i * 8, easing: 'ease-in', fill: 'forwards' })
          .onfinish = () => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: 700 + i * 22, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' });
      });
      ls.forEach((el, i) => {
        if (!el.animate) return;
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: 'forwards' })
          .onfinish = () => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1000, delay: 800 + i * 10, fill: 'both' });
      });
    },

    applyCam() {
      if (SKW.Graph3D && SKW.Graph3D.active) return;
      if (!this._camEl) return;
      this._camEl.setAttribute('transform', `translate(${this.cam.tx.toFixed(2)} ${this.cam.ty.toFixed(2)}) scale(${this.cam.k.toFixed(4)})`);
      if (this._els.zoomLabel) this._els.zoomLabel.textContent = Math.round(this.cam.k * 100) + '%';
      const gs = Math.min(2.2, 1 / Math.max(0.2, this.cam.k || 1));
      this._els.svg.style.setProperty('--gscale', gs.toFixed(3));
      this._updateLod();
    },

    // depth-of-field level of detail: zooming in uncovers inner circles, labels, glyphs and node titles
    _updateLod() {
      const svg = this._els.svg;
      if (!svg || !this.model) return;
      const k = this.cam.k || 1;
      const lodF = clamp((this.forces && this.forces.lod) || 1, 0.4, 2.2);
      svg.querySelectorAll('.gcluster').forEach(g => {
        const R = parseFloat(g.dataset.gr) || 10;
        const nested = g.classList.contains('gcl-sub');
        const tiny = g.classList.contains('gcl-tiny');
        const scr = R * k;
        g.classList.toggle('lod-hidden', nested && scr < 13 * lodF);
        g.classList.toggle('lod-nolabel', nested && !tiny && scr < 30 * lodF);
        g.classList.toggle('lod-nocount', scr < 54 * lodF || tiny);
      });
      const tMax = titleMaxFor(k);
      svg.querySelectorAll('.gnode').forEach(g => {
        const r = parseFloat(g.dataset.gr) || 17;
        const scr = r * k;
        g.classList.toggle('lod-node-hidden', scr < 4.2 * lodF);
        g.classList.toggle('lod-node-mini', scr < 7.6 * lodF);
        g.classList.toggle('lod-node-notitle', scr < 20 * lodF);
        // 标题字符数随缩放实时放宽/收紧（滚轮缩放不重渲染 SVG，这里按 data-gtitle 改文字，值没变不写 DOM）
        const tt = g.querySelector('.gn-title');
        if (tt) {
          const want = short(g.dataset.gtitle || '未命名', tMax);
          if (tt.textContent !== want) tt.textContent = want;
        }
      });
    },

    _animateCam(target, done) {
      if (this._fitAnim) { this._fitAnim.cancelled = true; this._fitAnim = null; }
      const from = { k: this.cam.k, tx: this.cam.tx, ty: this.cam.ty };
      const nowMs = () => (window.performance && performance.now) ? performance.now() : Date.now();
      const t0 = nowMs();
      const DUR = 520;
      const step = () => {
        const t = Math.min(1, (nowMs() - t0) / DUR);
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        this.cam.k = from.k + (target.k - from.k) * e;
        this.cam.tx = from.tx + (target.tx - from.tx) * e;
        this.cam.ty = from.ty + (target.ty - from.ty) * e;
        this.applyCam();
        if (t < 1) requestAnimationFrame(step);
        else if (done) done();
      };
      requestAnimationFrame(step);
    },

    // zoom the camera into a circle; inner folders / nodes reveal themselves via _updateLod
    diveTo(key) {
      const c = this.model && this.model.clusters.find(x => x.key === key);
      if (!c) return;
      this.selectedCluster = key;
      this.selectedNode = null;
      this._focusTreeForCluster(c);
      this.render(false);
      const svg = this._els.svg;
      if (!svg) return;
      const vw = svg.clientWidth || 1000, vh = svg.clientHeight || 700;
      // fit the circle if it is smaller than the viewport, otherwise keep zooming deeper (>= 1.35x per dive)
      const fitK = Math.min(vw / (c.R * 2.05), vh / (c.R * 2.25));
      const k2 = clamp(Math.max(fitK, this.cam.k * 1.35), Math.min(MAX_K, Math.max(this.cam.k * 1.05, 0.5)), MAX_K);
      this._userCam = true;
      this._animateCam({ k: k2, tx: vw / 2 - k2 * c.cx, ty: vh / 2 - k2 * c.cy });
    },

    _diveDefault() {
      const m = this.model;
      if (!m || !m.clusters.length) return;
      if (this.selectedCluster && m.clusters.some(c => c.key === this.selectedCluster)) { this.diveTo(this.selectedCluster); return; }
      const svg = this._els.svg;
      if (!svg) return;
      const vw = svg.clientWidth || 1000, vh = svg.clientHeight || 700;
      const wx = (vw / 2 - this.cam.tx) / this.cam.k, wy = (vh / 2 - this.cam.ty) / this.cam.k;
      let best = null, bd = Infinity;
      m.clusters.forEach(c => {
        const d = Math.hypot(c.cx - wx, c.cy - wy);
        const score = d <= c.R ? (d / Math.max(1, c.R) - 2) : (d / Math.max(1, c.R));
        if (score < bd) { bd = score; best = c; }
      });
      if (best) this.diveTo(best.key);
    },

    fit() {
      if (SKW.Graph3D && SKW.Graph3D.active) { SKW.Graph3D.fit(); return; }
      this._userCam = false;
      const b = this._bounds;
      const svg = this._els.svg;
      if (!b || !svg) return;
      const vw = svg.clientWidth || 1000, vh = svg.clientHeight || 700;
      const padX = 70, padY = 96;
      const bw = Math.max(1, (b.maxX - b.minX) + padX * 2);
      const bh = Math.max(1, (b.maxY - b.minY) + padY * 2);
      const k = clamp(Math.min(vw / bw, vh / bh), ZOOM_FIT_MIN, 1.45);
      const target = {
        k: k,
        tx: vw / 2 - k * (b.minX + b.maxX) / 2,
        ty: vh / 2 - k * (b.minY + b.maxY) / 2
      };
      // 从远处慢慢滑入（与 3D 的「远处来近」一致）：起点视野中心对齐目标区域但更远，
      // 缓动收拢到 fit 区域；首次进入图谱与点复位图标都走这条平滑过渡。
      if (this._fitAnim) this._fitAnim.cancelled = true;
      const box = { cancelled: false };
      this._fitAnim = box;
      const cxw = (b.minX + b.maxX) / 2, cyw = (b.minY + b.maxY) / 2;
      const farK = Math.max(ZOOM_FIT_MIN, target.k * 0.26);
      const from = { k: farK, tx: vw / 2 - farK * cxw, ty: vh / 2 - farK * cyw };
      const nowMs = () => (window.performance && performance.now) ? performance.now() : Date.now();
      const t0 = nowMs(), DUR = 820;
      const step = () => {
        if (box.cancelled) return;
        const t = Math.min(1, (nowMs() - t0) / DUR);
        const e = ease(t);
        this.cam.k = from.k + (target.k - from.k) * e;
        this.cam.tx = from.tx + (target.tx - from.tx) * e;
        this.cam.ty = from.ty + (target.ty - from.ty) * e;
        this.applyCam();
        if (t < 1) requestAnimationFrame(step);
        else { this._fitAnim = null; this._fitReady = true; }
      };
      this._fitReady = true;
      requestAnimationFrame(step);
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
      if (SKW.Graph3D && SKW.Graph3D.active) { SKW.Graph3D.zoomBy(f); return; }
      if (this._fitAnim) { this._fitAnim.cancelled = true; this._fitAnim = null; }
      this._userCam = true;
      const svg = this._els.svg;
      if (!svg) return;
      const vw = svg.clientWidth || 1000, vh = svg.clientHeight || 700;
      const cx = vw / 2, cy = vh / 2;
      const wx = (cx - this.cam.tx) / this.cam.k, wy = (cy - this.cam.ty) / this.cam.k;
      const k2 = clamp(this.cam.k * f, MIN_K, MAX_K);
      this.cam.k = k2;
      this.cam.tx = cx - wx * k2;
      this.cam.ty = cy - wy * k2;
      this.applyCam();
    },

    // ---------- object drag + elastic spring back ----------
    _startObjDrag(e, nEl, cEl) {
      const m = this.model;
      const svg = this._els.svg;
      if (!m || !svg) return false;
      let drag = null;
      if (nEl) {
        const n = m.nodeMap[nEl.dataset.gnode];
        if (!n || !n._cluster) return false;
        drag = { kind: 'node', obj: n, el: nEl, homeX: n._x, homeY: n._y, dx: 0, dy: 0 };
      } else {
        const c = m.clusters.find(x => x.key === cEl.dataset.gcluster);
        if (!c) return false;
        drag = { kind: 'cluster', obj: c, el: cEl, homeX: c.cx, homeY: c.cy, dx: 0, dy: 0 };
      }
      if (this._spring) { this._spring.cancelled = true; this._spring = null; }
      this._moved = false;
      this._drag = drag;
      this._setHover(null, null);
      if (this._els.tip) this._els.tip.hidden = true;
      drag.el.classList.add('dragging');
      svg.classList.add('dragging');
      const sx = e.clientX, sy = e.clientY;
      const move = ev => {
        const px = ev.clientX - sx, py = ev.clientY - sy;
        if (Math.abs(px) + Math.abs(py) > 4) { this._moved = true; this._userCam = true; }
        if (!this._moved) return;
        const con = this._constrainDrag(drag, px / this.cam.k, py / this.cam.k);
        drag.dx = con.dx; drag.dy = con.dy;
        this._renderDragOffset(drag, con.dx, con.dy);
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        this._drag = null;
        if (this._moved) {
          this._suppressClick = true;
          this._springBack(drag);
          setTimeout(() => { this._moved = false; this._suppressClick = false; }, 60);
        } else {
          drag.el.classList.remove('dragging');
          svg.classList.remove('dragging');
        }
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      return true;
    },

    // keep a dragged node / circle inside its owning circle; soft rubber-band overshoot past the edge
    _constrainDrag(drag, dx, dy) {
      const soft = (val, max) => {
        const a = Math.abs(val);
        if (a <= max) return val;
        const over = a - max;
        const extra = Math.min(max * 0.3 + 6, over * 0.26 + (1 - Math.exp(-over / 34)) * 9);
        return Math.sign(val) * (max + extra);
      };
      if (drag.kind === 'node') {
        const n = drag.obj, c = n._cluster;
        const hx = n._lx, hy = n._ly;
        const maxR = Math.max(4, c.R - n._r - 14);
        let tx = hx + dx, ty = hy + dy;
        const d = Math.hypot(tx, ty);
        if (d > maxR) { const f = soft(d, maxR) / Math.max(d, 1e-6); tx *= f; ty *= f; }
        return { dx: tx - hx, dy: ty - hy };
      }
      const c = drag.obj;
      if (c.parent) {
        const hx = c.lx, hy = c.ly;
        const maxR = Math.max(3, c.parent.R - c.R - 12);
        let tx = hx + dx, ty = hy + dy;
        const d = Math.hypot(tx, ty);
        if (d > maxR) { const f = soft(d, maxR) / Math.max(d, 1e-6); tx *= f; ty *= f; }
        return { dx: tx - hx, dy: ty - hy };
      }
      // top-level circle: never overlap a sibling circle (elastic push-back instead of crossing over)
      let tx = c.cx + dx, ty = c.cy + dy;
      (this.model.roots || []).forEach(o => {
        if (o === c) return;
        const ddx = tx - o.cx, ddy = ty - o.cy;
        const d = Math.hypot(ddx, ddy) || 1e-6;
        const minD = c.R + o.R + 24;
        if (d < minD) {
          const nd = minD - (minD - d) * 0.22;
          tx = o.cx + (ddx / d) * nd;
          ty = o.cy + (ddy / d) * nd;
        }
      });
      return { dx: tx - c.cx, dy: ty - c.cy };
    },

    _renderDragOffset(drag, dx, dy) {
      if (!drag || !drag.el) return;
      if (drag.kind === 'node') {
        drag.el.setAttribute('transform', `translate(${(drag.homeX + dx).toFixed(1)} ${(drag.homeY + dy).toFixed(1)})`);
      } else {
        drag.el.setAttribute('transform', `translate(${dx.toFixed(1)} ${dy.toFixed(1)})`);
      }
    },

    // damped spring back to the home position: overshoots, wobbles, settles — layout data never mutates
    _springBack(drag) {
      const dx0 = drag.dx, dy0 = drag.dy;
      const svg = this._els.svg;
      if (!dx0 && !dy0) {
        drag.el.classList.remove('dragging');
        if (svg) svg.classList.remove('dragging');
        return;
      }
      const box = { cancelled: false };
      this._spring = box;
      const nowMs = () => (window.performance && performance.now) ? performance.now() : Date.now();
      const t0 = nowMs();
      const DUR = 720;
      const step = () => {
        if (box.cancelled) return;
        const t = Math.min(1, (nowMs() - t0) / DUR);
        const f = t >= 1 ? 0 : Math.exp(-4.4 * t) * Math.cos(9.4 * t);
        this._renderDragOffset(drag, dx0 * f, dy0 * f);
        if (t < 1) requestAnimationFrame(step);
        else {
          this._renderDragOffset(drag, 0, 0);
          drag.el.classList.remove('dragging');
          if (svg) svg.classList.remove('dragging');
          if (this._spring === box) this._spring = null;
        }
      };
      requestAnimationFrame(step);
    },

    // ---------- interactions ----------
    openNode(id) {
      if (!id) return;
      const mn = this.model && this.model.nodeMap && this.model.nodeMap[id];
      const realId = mn ? mn.nodeId : id;
      // 图谱模式：只打开 / 更新右侧文档面板 + 选中高亮，留在图谱原地 —— 不切 active tab、不重画画布、
      // 不重建 SVG（否则会重置缩放 / dive 内圈层级 / 3D 相机 / 悬停高光 / 聚焦圈高亮）；只有显式「返回画布」才退出图谱
      const inGraph = this.visible() || (SKW.FlowMap && SKW.FlowMap.mode && SKW.FlowMap.mode() === 'graph');
      const styleOnly = !!(SKW.CanvasShow && SKW.CanvasShow.isStyleMode && SKW.CanvasShow.isStyleMode());
      if (inGraph) {
        const app = SKW.app;
        app.selectedNodeId = realId;
        app.selectedIds = [realId];
        app.selectedLinkId = null;
        if (!styleOnly) {
          SKW.Doc.panelClosed = false;
          SKW.Doc.pinNodeId = realId;
          if (SKW.Doc._savePanelState) SKW.Doc._savePanelState();
          SKW.Doc.selectedBlockId = null;
          SKW.Doc.render();
        }
        this.selectedNode = id;
        this._syncNodeSel();
        // 3D：不重建场景、不动 _innerKey / 相机，只同步选中态（内圈连线高亮）
        if (SKW.Graph3D && SKW.Graph3D.active && this.model) SKW.Graph3D.onModel(this.model, this);
        return;
      }
      if (mn && mn.wsId && SKW.Workspaces && SKW.Workspaces.byId(mn.wsId)) SKW.Workspaces.activate(mn.wsId, { silent: true });
      this.selectedNode = id;
      SKW.app.selectNode(realId, styleOnly ? { keepDoc: true } : undefined);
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
    },

    clearSpotlight() {
      if (!this.selectedCluster && !this.selectedNode) return;
      this.selectedCluster = null;
      this.selectedNode = null;
      this._clearTreeMarks();
      if (this.visible()) this.render(false);
    },

    _subtreeNodes(cluster) {
      const out = (cluster.nodes || []).slice();
      (cluster.children || []).forEach(ch => { out.push.apply(out, this._subtreeNodes(ch)); });
      return out;
    },

    _memberItems(cluster) {
      const items = (Store.state.vault && Store.state.vault.items) || [];
      const ids = new Set(this._subtreeNodes(cluster).map(n => n.nodeId || n.id));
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

    _placeTip(e) {
      const tip = this._els.tip;
      if (!tip || !this._els.area) return;
      const area = this._els.area.getBoundingClientRect();
      const x = clamp(e.clientX - area.left + 14, 8, Math.max(8, area.width - 236));
      const y = clamp(e.clientY - area.top + 16, 8, Math.max(8, area.height - 110));
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
    },

    onLegendHover(e) {
      const tip = this._els.tip;
      if (!tip) return;
      if (window.SKW && SKW.Tip && SKW.Tip.enabled && !SKW.Tip.enabled()) { tip.hidden = true; return; }
      const chip = e.target.closest && e.target.closest('.g-legend-chip');
      const c = chip && this.model && this.model.clusters.find(x => x.key === chip.dataset.gcluster);
      if (!chip || !c) { tip.hidden = true; return; }
      const full = String(c.label || chip.dataset.full || '未分组');
      const n = c.total != null ? c.total : c.nodes.length;
      tip.innerHTML = `<div class="gt-title">${esc(full)}</div>
        <div class="gt-row"><i style="background:${c.color}"></i>${n} 个节点</div>
        <div class="gt-hint">单击聚焦（左侧文件树）· 双击 / 「进入」放大进内圈</div>`;
      tip.hidden = false;
      // 浮在图例抽屉左侧，避免遮住列表其它项
      const area = this._els.area.getBoundingClientRect();
      const lr = this._els.legend.getBoundingClientRect();
      const cr = chip.getBoundingClientRect();
      const tw = tip.offsetWidth || 224;
      tip.style.left = clamp(lr.left - area.left - tw - 12, 8, Math.max(8, area.width - tw - 8)) + 'px';
      tip.style.top = clamp(cr.top - area.top, 8, Math.max(8, area.height - 110)) + 'px';
    },

    _setHover(kind, el) {
      const svg = this._els.svg;
      if (!svg) return;
      const key = (kind && el) ? kind + '|' + (el.dataset.gnode || el.dataset.gcluster || '') : '';
      if (this._hovKey === key) return;
      this._hovKey = key;
      svg.querySelectorAll('.hov, .hov-anc, .hov-desc').forEach(x => x.classList.remove('hov', 'hov-anc', 'hov-desc'));
      if (!kind || !el) { svg.classList.remove('has-hov'); return; }
      svg.classList.add('has-hov');
      el.classList.add('hov');
      if (kind === 'node') {
        let p = el.parentElement;
        while (p && p !== svg) {
          if (p.classList && p.classList.contains('gcluster')) p.classList.add('hov-anc');
          p = p.parentElement;
        }
      } else {
        el.querySelectorAll('.gcluster').forEach(x => x.classList.add('hov-desc'));
        el.querySelectorAll('.gnode').forEach(x => x.classList.add('hov'));
        let p = el.parentElement;
        while (p && p !== svg) {
          if (p.classList && p.classList.contains('gcluster')) p.classList.add('hov-anc');
          p = p.parentElement;
        }
      }
    },

    onHover(e) {
      const tip = this._els.tip;
      if (!tip) return;
      if (window.SKW && SKW.Tip && SKW.Tip.enabled && !SKW.Tip.enabled()) { tip.hidden = true; this._setHover(null, null); return; }
      if (this._moved || this._drag) { tip.hidden = true; this._highlightLinks(null); return; }
      const nodeEl = e.target.closest && e.target.closest('[data-gnode]');
      if (nodeEl) {
        const node = this.model && this.model.nodes.find(x => x.id === nodeEl.dataset.gnode);
        if (!node) { tip.hidden = true; this._setHover(null, null); return; }
        const c = node._cluster || { label: '', color: '#64748B', nodes: [], total: 0 };
        const blocks = (node.raw.doc_blocks || node.raw.blocks || []).length;
        tip.innerHTML = `<div class="gt-title">${esc(node.title || '未命名')}</div>
          <div class="gt-row"><i style="background:${c.color}"></i>${esc(c.label)} · 圈内 ${c.total != null ? c.total : c.nodes.length} 节点</div>
          <div class="gt-row">文档 ${blocks} 块 · 连线 ${node._deg || 0} 条</div>
          <div class="gt-hint">点击打开右侧文档 · 可拖动（松手弹性回位）</div>`;
        tip.hidden = false;
        this._setHover('node', nodeEl);
        this._highlightLinks(nodeEl.dataset.gnode);
        this._placeTip(e);
        return;
      }
      const cEl = e.target.closest && e.target.closest('.gcluster');
      if (cEl) {
        const c = this.model && this.model.clusters.find(x => x.key === cEl.dataset.gcluster);
        if (!c) { tip.hidden = true; this._setHover(null, null); this._highlightLinks(null); return; }
        const sub = c.children.length ? ' · ' + c.children.length + ' 个子圈' : '';
        tip.innerHTML = `<div class="gt-title">${esc(c.label || '未分组')}</div>
          <div class="gt-row"><i style="background:${c.color}"></i>${c.total != null ? c.total : c.nodes.length} 个节点${sub}</div>
          <div class="gt-hint">单击聚焦（左侧文件树）· 双击 / 「进入」放大进内圈</div>`;
        tip.hidden = false;
        this._setHover('cluster', cEl);
        this._highlightLinks(null);
        this._placeTip(e);
        return;
      }
      tip.hidden = true;
      this._setHover(null, null);
      this._highlightLinks(null);
    }
  };
})();
