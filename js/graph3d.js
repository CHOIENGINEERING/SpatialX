/* SKW.Graph3D — optional "3D cell nucleus / universe" mode for the cluster graph.
 * Pure black space + translucent glowing nucleus spheres + starfield, drawn with
 * raw WebGL1 (no library, no network):
 *   - one additive glow shader per sphere (fresnel rim = soft edge glow, double-sided
 *     for a translucent membrane look), per-sphere uniforms (cheap, no re-upload)
 *   - point-sprite halos / child-preview spores / starfield (1 draw call per buffer)
 *   - depth-of-field: far spheres dim, far halos soften & spread
 *   - micro rotation: slow idle auto-orbit + per-sphere floating bob in the shader
 *   - nested sub-spheres: outer layer = each root folder as a nucleus that already
 *     holds its child folders as smaller spheres; click a nucleus to dive into its
 *     inner layer (child folders + direct nodes as spheres, links glowing), click a
 *     nested folder sphere to dive deeper, click a node sphere to open its document,
 *     click empty / Esc = back to the outer layer.
 * Performance: quality tiers drop stars / sphere faces / nested meshes when the graph
 * is large, DPR is capped, the frame-time EMA downgrades further if frames run long,
 * the rAF loop stops when the graph view is left or the tab is hidden, and the hot
 * frame path allocates nothing. Canvas2D fallback when WebGL is unavailable.
 * Toggled by #graph-3d-toggle (localStorage skw_graph3d_v1, default OFF = 2D).
 */
(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};
  if (SKW.Graph3D) return;

  const LS_KEY = 'skw_graph3d_v1';
  const FOV = 44 * Math.PI / 180;
  const NEAR = 4, FAR = 60000;
  const TAU = Math.PI * 2;
  const STAR_MAX = 460, DUST_MAX = 30;
  const MAX_SPORES = 1500;
  const MAX_OUTER_LINES = 320;
  const GL_OPTS = {
    alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false,
    preserveDrawingBuffer: false, powerPreference: 'high-performance'
  };

  // Quality tiers: fewer particles / lower tessellation when the graph grows.
  // Deep-space pure black background: only 1–2 very faint stars / dust specks.
  const TIERS = [
    { name: 'high', stars: 1, dust: 1, nucLat: 22, nucLon: 15, childLat: 12, childLon: 8, maxChild: 160, maxSub: 90, dpr: 1.5 },
    { name: 'mid',  stars: 1, dust: 0, nucLat: 14, nucLon: 10, childLat: 9,  childLon: 6, maxChild: 90,  maxSub: 45, dpr: 1.25 },
    { name: 'low',  stars: 1, dust: 0, nucLat: 9,  nucLon: 6,  childLat: 6,  childLon: 4, maxChild: 36,  maxSub: 18, dpr: 1.0 }
  ];

  // ---------- math helpers ----------
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function ease(k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    s = String(s == null ? '' : s);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360; s = clamp(s / 100, 0, 1); l = clamp(l / 100, 0, 1);
    if (s === 0) return [l, l, l];
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = (t) => {
      t = (t + 1) % 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
  }
  // cluster colours may be #hex, hsl(h s% l%) (nested folder tones) or rgb()
  function parseColor(s) {
    s = String(s == null ? '' : s).trim();
    if (s.charAt(0) === '#') {
      let h = s.slice(1);
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      const n = parseInt(h, 16);
      if (isFinite(n)) return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    }
    let m = /^hsla?\(\s*([-\d.]+)[,\s]+([\d.]+)%[,\s]+([\d.]+)%/i.exec(s);
    if (m) return hslToRgb(parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]));
    m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(s);
    if (m) return [clamp(parseFloat(m[1]) / 255, 0, 1), clamp(parseFloat(m[2]) / 255, 0, 1), clamp(parseFloat(m[3]) / 255, 0, 1)];
    return [0.45, 0.55, 0.72];
  }
  function clone3(c, k) { return [clamp(c[0] * k, 0, 1), clamp(c[1] * k, 0, 1), clamp(c[2] * k, 0, 1)]; }
  function mixWhite(c, k) { return [lerp(c[0], 1, k), lerp(c[1], 1, k), lerp(c[2], 1, k)]; }
  function cssRgb(c) { return 'rgb(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ')'; }
  function shortTitle(s, n) { s = String(s == null ? '' : s).trim() || '—'; return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function glyphOf(title) {
    const tt = String(title || '?').trim();
    return (/^[A-Za-z0-9_]+/.test(tt) ? tt.slice(0, 2) : tt.charAt(0)) || '?';
  }
  function esc(s) {
    const U = SKW.U;
    if (U && U.esc) return U.esc(String(s == null ? '' : s));
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; });
  }

  // ---------- shaders (GLSL ES 1.0) ----------
  const VS_SPHERE = [
    'attribute vec3 aPos;',
    'uniform mat4 uView;',
    'uniform mat4 uProj;',
    'uniform vec3 uCenter;',
    'uniform vec3 uColor;',
    'uniform float uRadius;',
    'uniform float uPhase;',
    'uniform float uTime;',
    'uniform float uBob;',
    'uniform float uAlpha;',
    'uniform float uFocus;',
    'uniform float uDepthRange;',
    'varying vec3 vN;',
    'varying vec3 vView;',
    'varying vec3 vCol;',
    'varying float vA;',
    'void main() {',
    '  vec3 c = uCenter;',
    '  c.y += sin(uTime * 0.55 + uPhase) * uBob;',
    '  vec4 vp = uView * vec4(c + aPos * uRadius, 1.0);',
    '  gl_Position = uProj * vp;',
    '  vN = aPos;',
    '  vView = -vp.xyz;',
    '  vCol = uColor;',
    '  float dof = clamp(((-vp.z) - uFocus) / max(1.0, uDepthRange), 0.0, 1.0);',
    '  vA = uAlpha * mix(1.0, 0.34, dof);',
    '}'
  ].join('\n');
  const FS_SPHERE = [
    'precision mediump float;',
    'varying vec3 vN;',
    'varying vec3 vView;',
    'varying vec3 vCol;',
    'varying float vA;',
    'uniform float uRimPow;',
    'uniform float uCore;',
    'uniform float uRimGain;',
    'uniform float uGlow;',
    'uniform vec3 uRimTint;',
    'void main() {',
    '  vec3 n = normalize(vN);',
    '  vec3 v = normalize(vView);',
    '  float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);',
    '  float rim = pow(1.0 - ndv, uRimPow);',
    '  float feather = smoothstep(0.0, 0.26, ndv);',            // soft feathered silhouette
    '  float nucleus = pow(ndv, 2.4);',                         // translucent glowing nucleus core
    '  float body = uCore * (0.42 + 0.58 * nucleus) + rim * uRimGain * feather;',
    '  vec3 col = vCol * body + uRimTint * (rim * rim) * feather;',
    '  col += vCol * (uGlow * (0.16 + 0.42 * nucleus + 0.55 * rim * feather));', // proximity / hover highlight
    '  gl_FragColor = vec4(col * vA, 1.0);',
    '}'
  ].join('\n');
  const VS_POINT = [
    'attribute vec3 aPos;',
    'attribute vec3 aColor;',
    'attribute float aSize;',
    'attribute float aPhase;',
    'uniform mat4 uView;',
    'uniform mat4 uProj;',
    'uniform float uTime;',
    'uniform float uBob;',
    'uniform float uFocalPx;',
    'uniform float uPxMode;',
    'uniform float uAlpha;',
    'uniform float uMaxPx;',
    'uniform float uFocus;',
    'uniform float uDepthRange;',
    'varying vec3 vCol;',
    'varying float vA;',
    'void main() {',
    '  vec3 p = aPos;',
    '  p.y += sin(uTime * 0.55 + aPhase) * uBob;',
    '  vec4 vp = uView * vec4(p, 1.0);',
    '  gl_Position = uProj * vp;',
    '  float d = max(1.0, -vp.z);',
    '  float px;',
    '  float dof = 0.0;',
    '  if (uPxMode > 0.5) {',
    '    px = aSize;',
    '  } else {',
    '    dof = clamp((d - uFocus) / max(1.0, uDepthRange), 0.0, 1.0);',
    '    px = aSize * uFocalPx / d * 2.0 * (1.0 + dof * 0.6);',
    '  }',
    '  gl_PointSize = clamp(px, 1.0, uMaxPx);',
    '  vCol = aColor;',
    '  vA = uAlpha * mix(1.0, 0.4, dof);',
    '}'
  ].join('\n');
  const FS_POINT = [
    'precision mediump float;',
    'varying vec3 vCol;',
    'varying float vA;',
    'uniform float uPow;',
    'void main() {',
    '  vec2 q = gl_PointCoord - 0.5;',
    '  float d2 = dot(q, q) * 4.0;',
    '  float a = pow(max(0.0, 1.0 - d2), uPow);',
    '  gl_FragColor = vec4(vCol * a * vA, a * vA);',
    '}'
  ].join('\n');
  const VS_LINE = [
    'attribute vec3 aPos;',
    'attribute vec3 aColor;',
    'attribute float aAlpha;',
    'attribute float aPhase;',
    'uniform mat4 uView;',
    'uniform mat4 uProj;',
    'uniform float uTime;',
    'uniform float uBob;',
    'uniform float uAlpha;',
    'varying vec3 vCol;',
    'varying float vA;',
    'void main() {',
    '  vec3 p = aPos;',
    '  p.y += sin(uTime * 0.55 + aPhase) * uBob;',
    '  gl_Position = uProj * uView * vec4(p, 1.0);',
    '  vCol = aColor;',
    '  vA = aAlpha * uAlpha;',
    '}'
  ].join('\n');
  const FS_LINE = [
    'precision mediump float;',
    'varying vec3 vCol;',
    'varying float vA;',
    'void main() {',
    '  gl_FragColor = vec4(vCol * vA, vA);',
    '}'
  ].join('\n');

  const Graph3D = SKW.Graph3D = {
    active: false,
    ready: false,
    gl: null,
    cam: { yaw: -0.42, pitch: 0.2, dist: 1400, tx: 0, ty: 0, tz: 0 },
    stats: { fps: 0, frameMs: 0, tier: 'high', layer: 'outer', gl: false, clusters: 0, nodes: 0, stars: 0, subSpheres: 0, childSpheres: 0, childHidden: 0, nucFaces: 0, childFaces: 0, draws: 0 },

    // ---------------- lifecycle ----------------
    init(gv) {
      if (this._inited) return;
      this._inited = true;
      this._gv = gv;
      const view = document.getElementById('graph-view');
      const stage = document.getElementById('graph3d-stage');
      if (!view || !stage) return;
      this._view = view;
      this._stage = stage;
      this._glCanvas = document.getElementById('graph3d-gl');
      this._lblCanvas = document.getElementById('graph3d-lbl');
      this._hintEl = document.getElementById('graph3d-hint');
      this._btn = document.getElementById('graph-3d-toggle');
      this._tip = (gv && gv._els && gv._els.tip) || document.getElementById('graph-tip');
      this._zoomLabel = (gv && gv._els && gv._els.zoomLabel) || document.getElementById('graph-zoom-label');
      this._area = (gv && gv._els && gv._els.area) || document.getElementById('canvas-area');

      this.view = new Float32Array(16);
      this.proj = new Float32Array(16);
      this._R = new Float32Array(9);
      this._t = 0; this._mix = 0; this._inner = null; this._innerKey = null; this._children = null;
      this._scene = null; this._sceneSig = ''; this._sceneReady = false; this._sceneDirty = false;
      this._tween = null; this._hover = null; this._dragging = false; this._moved = false; this._down = null;
      this._running = false; this._raf = 0; this._last = 0; this._lastInput = 0; this._tierIdx = 0; this._tierInit = false; this._baseTier = 0;
      this._emaFrame = 0; this._slowFrames = 0; this._fastFrames = 0; this._fpsN = 0; this._fpsT = 0;
      this._W = 0; this._H = 0; this._dpr = 1; this._projX = 1; this._projY = 1; this._focalCss = 1;
      this._nucHaloCount = 0; this._sporeCount = 0; this._outerLineCount = 0;
      this._childCount = 0; this._innerLineCount = 0; this._childOfNode = null; this._lastSel = undefined;
      this._dt = 0.016; this._mouse = null;
      this._fx = []; this._fxCount = 0; this._fxCpu = new Float32Array(8 * 96);
      this._prevItems = null; this._prevModelNodes = null; this._nodeOwner = {};
      this._objDrag = null; this._springObj = null; this._wand = null; this._sporeLod = 1;
      this.stats.fx = 0;
      this._frame = this._frame.bind(this);

      if (SKW.I18n && SKW.I18n.addDict) {
        SKW.I18n.addDict({
          '3D 细胞核': '3D Nucleus',
          '切回 2D': 'Back to 2D',
          '切换到 3D 细胞核宇宙模式（拖拽旋转 / 滚轮缩放 / 点击球体进入内层）': 'Switch to 3D nucleus universe mode (drag to rotate / scroll to zoom / click a sphere to dive in)',
          '切回基础 2D 知识图谱': 'Back to the basic 2D knowledge graph'
        });
      }
      if (this._btn) this._btn.addEventListener('click', () => this.toggle());
      this._syncBtn();
      this._hint();

      // 侧栏拖拽 / 面板开合 / 窗口缩放：rAF 节流到每帧最多一次，并在同一帧内立刻重绘
      // （改 canvas.width 会清空画布，不马上重画就会露出空白帧 → 3D 拖侧栏狂闪）。
      window.addEventListener('resize', () => { if (this.active) this._queueResize(); });
      // the doc panel / file tree / top-dock can change the stage size without a window resize
      if (window.ResizeObserver) {
        this._ro = new ResizeObserver(() => { if (this.active) this._queueResize(); });
        this._ro.observe(stage);
      }
      window.addEventListener('skw-lang-change', () => { this._syncBtn(); this._hint(); });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.stop();
        else if (this.active && this.visible()) this.start();
      });

      let on = false;
      try { on = localStorage.getItem(LS_KEY) === '1'; } catch (e) { on = false; }
      this._activePending = on;
    },

    visible() { return !!(this._gv && this._gv.visible && this._gv.visible()); },

    _forces() {
      const f = this._gv && this._gv.forces;
      return f || { center: 1, repel: 1, link: 1, dist: 1, labelAlpha: 1, sphereAlpha: 1, lod: 1 };
    },

    applyForces() {
      // opacity / link / lod are read every frame; layout forces rebuild through GraphView.render → onModel
      this._sceneDirty = true;
    },

    playWand() {
      this._wand = { t: 0, dur: 3.0 };
      if (!this._running && this.visible() && (this.gl || this._ctx2d)) this.start();
    },

    _wandGlobal() {
      const w = this._wand;
      if (!w) return 1;
      const t = w.t;
      if (t < 0.55) return clamp(1 - t / 0.45, 0, 1);
      const b = clamp((t - 0.55) / 1.25, 0, 1);
      return ease(b);
    },

    _wandItem(it) {
      const w = this._wand;
      if (!w) return null;
      const t = w.t;
      if (t < 0.55) {
        const k = clamp(1 - t / 0.45, 0, 1);
        return { k: k * k, a: k, x: it.x + (it._ox || 0), y: it.y + (it._oy || 0), z: it.z + (it._oz || 0) };
      }
      const delay = it._wandDelay || 0;
      const b = clamp((t - 0.55 - delay) / 1.15, 0, 1);
      if (b <= 0) return { k: 0, a: 0, x: it.x + (it._ox || 0), y: it.y + (it._oy || 0), z: it.z + (it._oz || 0) };
      const e = ease(b);
      const back = 1 + 1.4 * Math.pow(b - 1, 3) + 0.4 * Math.pow(b - 1, 2); // soft overshoot
      let cx = 0, cy = 0, cz = 0;
      const sc = this._scene;
      const par = it.parentKey && sc ? sc.byKey.get(it.parentKey) : null;
      if (par) { cx = par.x + (par._ox || 0); cy = par.y + (par._oy || 0); cz = par.z + (par._oz || 0); }
      else if (sc) { cx = sc.cx; cy = sc.cy; cz = sc.cz; }
      const ix = it.x + (it._ox || 0), iy = it.y + (it._oy || 0), iz = it.z + (it._oz || 0);
      // split out from the parent nucleus / scene centre while growing
      const split = 0.12 + 0.88 * e;
      return {
        k: Math.max(0, 0.06 + 0.94 * back) * e,
        a: clamp(b * 1.6, 0, 1),
        x: cx + (ix - cx) * split,
        y: cy + (iy - cy) * split,
        z: cz + (iz - cz) * split
      };
    },

    onEnter() {
      if (this._activePending) { this._activePending = false; this.setActive(true); return; }
      if (!this.active) return;
      if (!this._glTried) this._initGL();
      this._resize();
      this._zoomLabelUpdate();
      const gv = this._gv;
      if (gv && gv.model) this.onModel(gv.model, gv);
      this.start();
    },

    onLeave() {
      this.stop();
      this._leaveHover();
      if (this._tip) this._tip.hidden = true;
    },

    toggle() { this.setActive(!this.active); },

    setActive(on) {
      on = !!on;
      if (on === this.active) return;
      this.active = on;
      try { localStorage.setItem(LS_KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
      if (this._view) this._view.classList.toggle('graph-3d-on', on);
      this._syncBtn();
      if (on) {
        if (!this._glTried) this._initGL();
        this._resize();
        this._zoomLabelUpdate();
        const gv = this._gv;
        if (gv && gv.model) this.onModel(gv.model, gv);
        else if (gv && gv.render) gv.render(true);
        this._hint();
        if (this.visible()) this.start();
      } else {
        this.stop();
        this._leaveHover();
        if (this._tip) this._tip.hidden = true;
        const gv = this._gv;
        if (gv && gv.render && this.visible()) gv.render(false);
        else if (gv && gv.applyCam) gv.applyCam();
      }
    },

    // called by GraphView.render() with the freshly built model
    onModel(m, gv) {
      this._model = m;
      if (gv) this._gv = gv;
      if (!this.active) {
        // 3D 未激活时模型变化也要让旧场景失效：下次切到 3D 必按最新 nodes/links 重建，绝不复用旧场景
        if (this._scene && (!m || !m.clusters || !m.clusters.length || this._sig(m) !== this._sceneSig)) this._sceneSig = null;
        if (this._scene && (!m || !m.clusters || !m.clusters.length)) {
          this._innerKey = null; this._inner = null; this._children = null;
          this._prevModelNodes = null; this._nodeOwner = {};
        }
        return;
      }
      if (!this._glTried) this._initGL();
      const sig = this._sig(m);
      if (sig !== this._sceneSig || !this._scene) {
        this._sceneSig = sig;
        this._buildScene(m);
      }
      const sc = this._scene;
      // 空图谱（所有笔记/节点都删掉）：清掉内层与悬停状态，场景保持空，不留旧 3D 结构
      if (!m || !m.clusters || !m.clusters.length) {
        if (this._innerKey) this._leaveInner(false);
        this._hover = null;
        this._prevModelNodes = {};
        this._nodeOwner = {};
        this._lastSel = (this._gv && this._gv.selectedNode) || null;
        if (this.visible() && !this._running) this.start();
        return;
      }
      const selC = (this._gv && this._gv.selectedCluster) || null;
      if (selC && sc && sc.byKey.get(selC)) {
        if (selC !== this._innerKey) this._setInner(sc.byKey.get(selC), true);
      } else if (this._innerKey) {
        this._leaveInner(true);
      }
      const selN = (this._gv && this._gv.selectedNode) || null;
      if (this._innerKey && selN !== this._lastSel) this._uploadInnerLines();
      this._lastSel = selN;
      if (this.visible() && !this._running) this.start();
    },

    fit() {
      const sc = this._scene;
      if (!sc) return;
      if (this._innerKey && this._inner) {
        const cl = this._inner;
        this._tweenTo({ tx: cl.x, ty: cl.y, tz: cl.z, dist: Math.max(cl.R * 3.05, 52) }, 0.45);
      } else {
        this._tweenTo({ tx: sc.cx, ty: sc.cy, tz: sc.cz, dist: this._fitDist }, 0.45);
      }
    },

    zoomBy(f) {
      this._tween = null;
      this._lastInput = this._t;
      this.cam.dist = clamp(this.cam.dist / (f || 1), this._minDist(), this._maxDist());
      this._zoomLabelUpdate();
    },

    // ---------------- WebGL setup ----------------
    _initGL() {
      if (this._glTried) return;
      this._glTried = true;
      this._lctx2d = this._lblCanvas ? this._lblCanvas.getContext('2d') : null;
      this._starCpu = this._genStars();
      let c = this._glCanvas;
      if (!c) return;
      let gl = null;
      try { gl = c.getContext('webgl', GL_OPTS) || c.getContext('experimental-webgl', GL_OPTS); } catch (e) { gl = null; }
      if (gl) {
        this.gl = gl;
        try {
          this._setupGL();
          this.ready = true;
        } catch (e) {
          this.gl = null;
          this._glErr = String((e && e.message) || e);
          try { console.warn('[Graph3D] WebGL setup failed, using 2D canvas fallback:', e); } catch (e2) { /* ignore */ }
        }
      }
      if (!this.gl) {
        // a canvas keeps its first context type → swap in a fresh canvas for the 2D fallback
        const nc = c.cloneNode(false);
        if (c.parentNode) c.parentNode.replaceChild(nc, c);
        this._glCanvas = c = nc;
        this._ctx2d = c.getContext('2d');
        if (this._ctx2d) this.ready = true;
      }
      this._bindCanvas(c);
      this._resize();
      if (this._scene && this.gl) this._uploadScene();
    },

    _bindCanvas(c) {
      if (!c || c._g3dBound) return;
      c._g3dBound = true;
      c.addEventListener('pointerdown', (e) => this._onDown(e));
      c.addEventListener('pointermove', (e) => this._onMove(e));
      c.addEventListener('pointerup', (e) => this._onUp(e));
      c.addEventListener('pointercancel', (e) => this._onUp(e));
      c.addEventListener('pointerleave', () => { this._mouse = null; if (!this._dragging) this._leaveHover(); });
      c.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
      c.addEventListener('contextmenu', (e) => e.preventDefault());
    },

    _shader(type, src) {
      const gl = this.gl;
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s) || 'shader compile failed';
        gl.deleteShader(s);
        throw new Error(log);
      }
      return s;
    },

    _program(vsSrc, fsSrc, attribs, uniforms) {
      const gl = this.gl;
      const vs = this._shader(gl.VERTEX_SHADER, vsSrc);
      const fs = this._shader(gl.FRAGMENT_SHADER, fsSrc);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(prog) || 'program link failed';
        gl.deleteShader(vs); gl.deleteShader(fs); gl.deleteProgram(prog);
        throw new Error(log);
      }
      gl.deleteShader(vs); gl.deleteShader(fs);
      const p = { prog: prog, a: {}, u: {} };
      attribs.forEach((n) => { p.a[n] = gl.getAttribLocation(prog, n); });
      uniforms.forEach((n) => { p.u[n] = gl.getUniformLocation(prog, n); });
      return p;
    },

    _setupGL() {
      const gl = this.gl;
      this._pSphere = this._program(VS_SPHERE, FS_SPHERE, ['aPos'],
        ['uView', 'uProj', 'uCenter', 'uColor', 'uRadius', 'uPhase', 'uTime', 'uBob', 'uAlpha', 'uFocus', 'uDepthRange', 'uRimPow', 'uCore', 'uRimGain', 'uRimTint', 'uGlow']);
      this._pPoint = this._program(VS_POINT, FS_POINT, ['aPos', 'aColor', 'aSize', 'aPhase'],
        ['uView', 'uProj', 'uTime', 'uBob', 'uFocalPx', 'uPxMode', 'uAlpha', 'uMaxPx', 'uFocus', 'uDepthRange', 'uPow']);
      this._pLine = this._program(VS_LINE, FS_LINE, ['aPos', 'aColor', 'aAlpha', 'aPhase'],
        ['uView', 'uProj', 'uTime', 'uBob', 'uAlpha']);
      const r = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
      this._maxPx = Math.min(1024, (r && r[1]) || 64);
      this._bufStars = gl.createBuffer();
      this._bufNucHalo = gl.createBuffer();
      this._bufSpores = gl.createBuffer();
      this._bufOuterLines = gl.createBuffer();
      this._bufChildHalo = gl.createBuffer();
      this._bufChildDots = gl.createBuffer();
      this._bufInnerLines = gl.createBuffer();
      this._bufFx = gl.createBuffer();
      this._upStars();
      this.stats.gl = true;
    },

    _mesh(lat, lon) {
      const gl = this.gl;
      const pos = [], idx = [];
      for (let y = 0; y <= lat; y++) {
        const ph = (y / lat) * Math.PI, cy = Math.cos(ph), sy = Math.sin(ph);
        for (let x = 0; x <= lon; x++) {
          const th = (x / lon) * TAU;
          pos.push(Math.cos(th) * sy, cy, Math.sin(th) * sy);
        }
      }
      for (let y = 0; y < lat; y++) {
        for (let x = 0; x < lon; x++) {
          const a = y * (lon + 1) + x, b = a + lon + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
      const ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
      return { vbo: vbo, ibo: ibo, count: idx.length };
    },

    _buildMeshes() {
      if (!this.gl) {
        const t = TIERS[this._tierIdx];
        this.stats.nucFaces = t.nucLat * t.nucLon * 2;
        this.stats.childFaces = t.childLat * t.childLon * 2;
        return;
      }
      const del = (m) => { if (m) { try { this.gl.deleteBuffer(m.vbo); this.gl.deleteBuffer(m.ibo); } catch (e) { /* ignore */ } } };
      del(this._sphNuc); del(this._sphChild);
      const t = TIERS[this._tierIdx];
      this._sphNuc = this._mesh(t.nucLat, t.nucLon);
      this._sphChild = this._mesh(t.childLat, t.childLon);
      this.stats.nucFaces = t.nucLat * t.nucLon * 2;
      this.stats.childFaces = t.childLat * t.childLon * 2;
    },

    _genStars() {
      const arr = new Float32Array((STAR_MAX + DUST_MAX) * 8);
      const rnd = rng(0xC0FFEE);
      let o = 0;
      // exactly two very faint fixed stars inside the initial view direction of the
      // idle camera (yaw -0.42, pitch 0.2), so deep space is never completely empty
      const R0 = [0.9131, 0, -0.4078], R1 = [-0.0816, 0.9801, -0.1790], R2 = [0.4000, 0.1990, 0.8950];
      const fixed = [
        { x: -R2[0] * 7000 + R0[0] * 2000 + R1[0] * 1500, y: -R2[1] * 7000 + R0[1] * 2000 + R1[1] * 1500, z: -R2[2] * 7000 + R0[2] * 2000 + R1[2] * 1500, b: 0.42, s: 2.0 },
        { x: -R2[0] * 7000 - R0[0] * 2400 - R1[0] * 1600, y: -R2[1] * 7000 - R0[1] * 2400 - R1[1] * 1600, z: -R2[2] * 7000 - R0[2] * 2400 - R1[2] * 1600, b: 0.32, s: 1.7 },
        { x: -R2[0] * 7000 - R0[0] * 1500 + R1[0] * 2100, y: -R2[1] * 7000 - R0[1] * 1500 + R1[1] * 2100, z: -R2[2] * 7000 - R0[2] * 1500 + R1[2] * 2100, b: 0.16, s: 8.0, warm: 1 }
      ];
      for (let i = 0; i < STAR_MAX + DUST_MAX; i++) {
        const isDust = i >= STAR_MAX;
        if (i === 0) {
          arr[o++] = fixed[0].x; arr[o++] = fixed[0].y; arr[o++] = fixed[0].z;
          arr[o++] = 0.82 * fixed[0].b; arr[o++] = 0.88 * fixed[0].b; arr[o++] = fixed[0].b;
          arr[o++] = fixed[0].s; arr[o++] = 0;
          continue;
        }
        if (i === 1) {
          arr[o++] = fixed[1].x; arr[o++] = fixed[1].y; arr[o++] = fixed[1].z;
          arr[o++] = 0.82 * fixed[1].b; arr[o++] = 0.88 * fixed[1].b; arr[o++] = fixed[1].b;
          arr[o++] = fixed[1].s; arr[o++] = 0;
          continue;
        }
        if (i === STAR_MAX && DUST_MAX > 0) {
          arr[o++] = fixed[2].x; arr[o++] = fixed[2].y; arr[o++] = fixed[2].z;
          arr[o++] = 0.55 * fixed[2].b; arr[o++] = 0.68 * fixed[2].b; arr[o++] = fixed[2].b;
          arr[o++] = fixed[2].s; arr[o++] = 0;
          continue;
        }
        const z = rnd() * 2 - 1, a = rnd() * TAU, rr = Math.sqrt(Math.max(0, 1 - z * z));
        const R = isDust ? 8200 : 7600 + rnd() * 600;
        arr[o++] = Math.cos(a) * rr * R; arr[o++] = z * R; arr[o++] = Math.sin(a) * rr * R;
        if (isDust) {
          arr[o++] = 0.05 + rnd() * 0.08; arr[o++] = 0.08 + rnd() * 0.09; arr[o++] = 0.2 + rnd() * 0.2;
          arr[o++] = 14 + rnd() * 24; arr[o++] = 0;
        } else {
          const b = 0.14 + Math.pow(rnd(), 2.2) * 0.2, warm = rnd();
          arr[o++] = b * (0.82 + warm * 0.18); arr[o++] = b * (0.88 + warm * 0.06); arr[o++] = b;
          arr[o++] = 0.9 + Math.pow(rnd(), 3) * 0.7; arr[o++] = 0;
        }
      }
      return arr;
    },

    _upStars() {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this._bufStars);
      gl.bufferData(gl.ARRAY_BUFFER, this._starCpu, gl.STATIC_DRAW);
    },

    _resize() {
      const st = this._stage;
      if (!st) return;
      const w = st.clientWidth || 1, h = st.clientHeight || 1;
      const tier = TIERS[this._tierIdx];
      const dpr = Math.min(window.devicePixelRatio || 1, tier.dpr);
      this._W = w; this._H = h; this._dpr = dpr;
      const dw = Math.max(1, Math.round(w * dpr)), dh = Math.max(1, Math.round(h * dpr));
      const c = this._glCanvas, lb = this._lblCanvas;
      if (c && (c.width !== dw || c.height !== dh)) { c.width = dw; c.height = dh; }
      if (lb && (lb.width !== dw || lb.height !== dh)) { lb.width = dw; lb.height = dh; }
      if (this.gl) this.gl.viewport(0, 0, dw, dh);
      this._updateMatrices();
    },

    // rAF 合并 resize：每帧最多一次，改完画布尺寸立刻在同一帧重绘，避免空白帧闪烁
    _queueResize() {
      if (this._rsQueued) return;
      this._rsQueued = true;
      requestAnimationFrame(() => {
        this._rsQueued = false;
        if (!this.active) return;
        this._resize();
        if (this._running) this._redrawNow();
      });
    },

    _redrawNow() {
      if (!this.gl && !this._ctx2d) return;
      this._updateMatrices();
      this._projectAll();
      if (this.gl) {
        if (this._sceneDirty) { this._uploadScene(); this._sceneDirty = false; if (this._innerKey) this._uploadInner(); }
        this._drawGL();
      } else if (this._ctx2d) {
        this._draw2D();
      }
      this._drawLabels();
    },

    // ---------------- scene build (from the nested cluster model) ----------------
    _sig(m) {
      if (!m || !m.clusters) return '0';
      let h = 5381;
      const cs = m.clusters;
      for (let ci = 0; ci < cs.length; ci++) {
        const c = cs[ci];
        const s = c.key + '|' + c.color + '|' + (c.label || '') + '|' + (c.parent ? c.parent.key : '-') + '|' + c.nodes.length + '|' + (c.total || 0) + '|';
        for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
        for (let i = 0; i < c.nodes.length; i++) {
          const nd = c.nodes[i];
          const id = (nd.id || '') + ',' + (nd.title || '') + ',';
          for (let k = 0; k < id.length; k++) h = ((h * 33) ^ id.charCodeAt(k)) >>> 0;
        }
      }
      const f = this._forces();
      return cs.length + ':' + h + ':f' + (f.center || 1).toFixed(2) + ',' + (f.repel || 1).toFixed(2) + ',' + (f.dist || 1).toFixed(2);
    },

    _buildScene(m) {
      const all = (m && m.clusters) || [];
      const SCALE = 0.6;
      const prevScene = this._scene;
      const prevBy = prevScene ? prevScene.byKey : null;
      const wasReady = !!this._sceneReady && !!prevBy;
      const prevNodeOwners = this._nodeOwner || {};
      const list = [], byKey = new Map();
      let rootCount = 0;
      for (let i = 0; i < all.length; i++) if (!all[i].parent) rootCount++;
      for (let i = 0; i < all.length; i++) {
        const c = all[i];
        const seed = hashStr(c.key || String(i));
        const rnd = rng(seed);
        const R3 = Math.max(14, (c.R || 40) * SCALE);
        const dep = c.depth || 0;
        let z;
        if (!c.parent) {
          z = (rnd() * 2 - 1) * (110 + 70 * Math.sqrt(Math.max(1, rootCount)));
        } else {
          const p = byKey.get(c.parent.key);
          z = (p ? p.z : 0) + (rnd() * 2 - 1) * R3 * 0.25;
        }
        const it = {
          key: c.key, label: c.label || '', color: parseColor(c.color), hex: cssRgb(parseColor(c.color)),
          depth: dep, parentKey: c.parent ? c.parent.key : null, _m: c,
          childKeys: (c.children || []).map((ch) => ch.key),
          nodes: c.nodes || [], count: (c.total != null ? c.total : (c.nodes || []).length),
          subCount: c.subCount || 0, _empty: !!c._empty,
          x: (c.cx || 0) * SCALE, y: -(c.cy || 0) * SCALE, z: z, R: R3,
          phase: rnd() * TAU, seed: seed,
          _px: 0, _py: 0, _pw: 1, _pr: 0, _vis: false,
          _ox: 0, _oy: 0, _oz: 0, _gx: 0, _gy: 0, _gz: 0,
          _appear: 1, _lodA: 1, _born: null, _sx: 0, _sy: 0, _sz: 0, _wandDelay: 0, _glow: 0
        };
        list.push(it);
        byKey.set(it.key, it);
      }
      const roots = [];
      for (let i = 0; i < list.length; i++) if (list[i].depth === 0) roots.push(list[i]);
      let cx = 0, cy = 0, cz = 0;
      if (roots.length) {
        roots.forEach((c) => { cx += c.x; cy += c.y; cz += c.z; });
        cx /= roots.length; cy /= roots.length; cz /= roots.length;
      }
      let rad = 90;
      roots.forEach((c) => { rad = Math.max(rad, Math.hypot(c.x - cx, c.y - cy, c.z - cz) + c.R); });

      // ---- preserve positions / birth state across rebuilds (no colour or position pops) ----
      if (wasReady) {
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          it._gx = it.x; it._gy = it.y; it._gz = it.z;
          const old = prevBy.get(it.key);
          if (old) {
            it.x = old.x; it.y = old.y; it.z = old.z;
            it._appear = old._appear == null ? 1 : old._appear;
            it._lodA = old._lodA == null ? 1 : old._lodA;
            it._ox = old._ox || 0; it._oy = old._oy || 0; it._oz = old._oz || 0;
            if (old._born != null) { it._born = old._born; it._sx = old._sx; it._sy = old._sy; it._sz = old._sz; }
          } else {
            // brand-new sphere: drift in from far outside toward its home
            const dx = it._gx - cx, dy = it._gy - cy, dz = it._gz - cz;
            const dl = Math.hypot(dx, dy, dz) || 1;
            const far = rad * 2.2 + 420;
            it._sx = cx + (dx / dl) * far; it._sy = cy + (dy / dl) * far + 60; it._sz = cz + (dz / dl) * far;
            it.x = it._sx; it.y = it._sy; it.z = it._sz;
            it._born = 0; it._appear = 0;
          }
        }
      } else {
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          it._gx = it.x; it._gy = it.y; it._gz = it.z;
        }
      }
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        const d = Math.hypot(it._gx - cx, it._gy - cy, it._gz - cz) / Math.max(1, rad);
        it._wandDelay = clamp(d * 0.42 + (hashStr(it.key) % 100) / 100 * 0.32, 0, 0.85);
      }

      // ---- node / cluster enter + exit fx (diff against the previous model) ----
      const nodeOwners = {};
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        for (let j = 0; j < it.nodes.length; j++) { const nd = it.nodes[j]; if (nd && nd.id) nodeOwners[nd.id] = it.key; }
      }
      if (wasReady && this._prevModelNodes) {
        const prevN = this._prevModelNodes;
        // new nodes: small ball flies in from far space into its folder sphere
        for (const nid in nodeOwners) {
          if (prevN[nid]) continue;
          const ck = nodeOwners[nid];
          const it = byKey.get(ck);
          if (!it) continue;
          const rndn = rng(hashStr(nid) || 7);
          const ox = (rndn() * 2 - 1) * it.R * 0.35, oy = (rndn() * 2 - 1) * it.R * 0.35, oz = (rndn() * 2 - 1) * it.R * 0.35;
          this._spawnFxIn(it.x + ox, it.y + oy, it.z + oz, mixWhite(it.color, 0.2), Math.max(7, it.R * 0.12), cx, cy, cz, rad);
        }
        // deleted nodes: small ball leaves the sphere and drifts out to deep space
        for (const nid in prevN) {
          if (nodeOwners[nid]) continue;
          const ck = prevN[nid];
          const oldC = prevBy.get(ck);
          if (!oldC) continue;
          this._spawnFxOut(oldC.x, oldC.y, oldC.z, mixWhite(oldC.color, 0.2), Math.max(7, oldC.R * 0.12), cx, cy, cz);
        }
        // deleted folder spheres float out and fade
        prevBy.forEach((oldC, key) => {
          if (byKey.has(key)) return;
          this._spawnFxOut(oldC.x, oldC.y, oldC.z, oldC.color, Math.max(12, oldC.R * 0.6), cx, cy, cz);
        });
      }
      this._prevModelNodes = nodeOwners;
      this._nodeOwner = nodeOwners;
      this._prevItems = prevBy;

      const aspect = (this._W > 0 && this._H > 0) ? this._W / this._H : 1.6;
      const halfV = FOV / 2;
      const halfH = Math.atan(Math.tan(halfV) * aspect);
      const fitDist = clamp(rad * 1.1 / Math.sin(Math.min(halfV, halfH)), 180, 12000);
      this._scene = { clusters: list, byKey: byKey, roots: roots, cx: cx, cy: cy, cz: cz, radius: rad, fitDist: fitDist, model: m };
      this._fitDist = fitDist;

      if (!this._sceneReady) {
        this._sceneReady = true;
        this.cam.tx = cx; this.cam.ty = cy; this.cam.tz = cz;
        this.cam.dist = fitDist;
        this.cam.yaw = -0.42; this.cam.pitch = 0.2;
      }

      // base quality tier chosen from graph size (adaptive guard may drop below it)
      let total = list.length;
      for (let i = 0; i < list.length; i++) total += list[i].nodes.length;
      const base = total > 260 ? 2 : (total > 60 ? 1 : 0);
      this._baseTier = base;
      if (!this._tierInit || base > this._tierIdx) {
        this._tierInit = true;
        this._tierIdx = base;
        this._buildMeshes();
        this._resize();
      }

      this._hover = null;
      if (this._innerKey) {
        const cl = byKey.get(this._innerKey);
        if (cl) this._setInner(cl, false); else this._leaveInner(false);
      }
      this._zoomLabelUpdate();
      if (this.gl) this._uploadScene();
    },

    _rootOfCluster(item) {
      let it = item, guard = 0;
      while (it && it.parentKey && guard++ < 40) {
        const p = this._scene.byKey.get(it.parentKey);
        if (!p) break;
        it = p;
      }
      return it;
    },

    _uploadScene() {
      const gl = this.gl, sc = this._scene;
      if (!gl || !sc) return;
      const cs = sc.clusters;
      // halos for every cluster nucleus
      const h = new Float32Array(Math.max(1, cs.length) * 8);
      let o = 0;
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i];
        const cc = clone3(c.color, 0.85);
        h[o++] = c.x + (c._ox || 0); h[o++] = c.y + (c._oy || 0); h[o++] = c.z + (c._oz || 0);
        h[o++] = cc[0]; h[o++] = cc[1]; h[o++] = cc[2];
        h[o++] = c.R * 2.3; h[o++] = c.phase;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this._bufNucHalo);
      gl.bufferData(gl.ARRAY_BUFFER, h, gl.DYNAMIC_DRAW);
      this._nucHaloCount = cs.length;

      // spore previews: one tiny light per direct node, floating inside its nucleus
      const sp = [];
      let cnt = 0;
      for (let i = 0; i < cs.length && cnt < MAX_SPORES; i++) {
        const c = cs[i];
        if (!c.nodes.length) continue;
        const pr = rng((c.seed ^ 0x9E3779B9) >>> 0);
        const cc = mixWhite(c.color, 0.22);
        const sz = clamp(c.R * 0.09, 2.4, 7.5);
        const cx0 = c.x + (c._ox || 0), cy0 = c.y + (c._oy || 0), cz0 = c.z + (c._oz || 0);
        for (let j = 0; j < c.nodes.length; j++) {
          if (cnt >= MAX_SPORES) break;
          const z = pr() * 2 - 1, a = pr() * TAU, rr = Math.sqrt(Math.max(0, 1 - z * z));
          const dist = 0.72 * c.R * Math.cbrt(pr());
          sp.push(cx0 + Math.cos(a) * rr * dist, cy0 + z * dist, cz0 + Math.sin(a) * rr * dist);
          sp.push(cc[0] * 0.9, cc[1] * 0.9, cc[2] * 0.9);
          sp.push(sz, c.phase);
          cnt++;
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this._bufSpores);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sp.length ? sp : new Array(8).fill(0)), gl.DYNAMIC_DRAW);
      this._sporeCount = cnt;

      // faint links between root nuclei (deduped)
      const seen = new Set(), ol = [];
      const m = sc.model;
      if (m && m.links && m.nodeMap) {
        for (let i = 0; i < m.links.length; i++) {
          const l = m.links[i];
          const a = m.nodeMap[l.from], b = m.nodeMap[l.to];
          if (!a || !b || !a._cluster || !b._cluster) continue;
          const ca0 = sc.byKey.get(a._cluster.key), cb0 = sc.byKey.get(b._cluster.key);
          if (!ca0 || !cb0) continue;
          const ca = this._rootOfCluster(ca0), cb = this._rootOfCluster(cb0);
          if (ca === cb) continue;
          const pk = ca.key < cb.key ? ca.key + '\u0001' + cb.key : cb.key + '\u0001' + ca.key;
          if (seen.has(pk)) continue;
          if (ol.length / 16 >= MAX_OUTER_LINES) break;
          seen.add(pk);
          ol.push(ca.x, ca.y, ca.z, 0.34, 0.5, 0.92, 0.15, ca.phase);
          ol.push(cb.x, cb.y, cb.z, 0.34, 0.5, 0.92, 0.15, cb.phase);
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this._bufOuterLines);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ol.length ? ol : new Array(8).fill(0)), gl.DYNAMIC_DRAW);
      this._outerLineCount = ol.length / 8;
      this._sceneDirty = false;
    },

    _setInner(cl, tween) {
      const changed = cl.key !== this._innerKey;
      this._innerKey = cl.key;
      this._inner = cl;
      if (changed) this._kidsSeen = null;
      this._buildChildren(cl);
      if (tween) {
        this._tweenTo({ tx: cl.x, ty: cl.y, tz: cl.z, dist: Math.max(cl.R * 3.05, 52) }, 0.7);
        this.cam.dist = clamp(this.cam.dist, this._minDist(), this._maxDist());
      }
      this._hover = null;
      this._hint();
    },

    _leaveInner(tween) {
      if (!this._innerKey) return;
      this._innerKey = null; this._inner = null; this._children = null; this._childOfNode = null;
      this._kidsSeen = null;
      this._hover = null;
      if (tween && this._scene) {
        this._tweenTo({ tx: this._scene.cx, ty: this._scene.cy, tz: this._scene.cz, dist: this._fitDist }, 0.6);
      }
      this._hint();
      this._zoomLabelUpdate();
    },

    // inner layer of a cluster: its child-folder nuclei + its own direct nodes
    _buildChildren(cl) {
      const sc = this._scene;
      const kids = [];
      const byNode = new Map();
      // child folder nuclei keep their own 3D position / size (true nesting)
      for (let i = 0; i < cl.childKeys.length; i++) {
        const ch = sc.byKey.get(cl.childKeys[i]);
        if (!ch) continue;
        const col = mixWhite(ch.color, 0.1);
        kids.push({
          kind: 'cluster', item: ch, node: null, i: i, key: 'c:' + ch.key, parentKey: cl.key,
          x: ch.x, y: ch.y, z: ch.z, r: ch.R, phase: ch.phase, color: col,
          _px: 0, _py: 0, _pw: 1, _pr: 0, _vis: false,
          _ox: 0, _oy: 0, _oz: 0, _gx: ch._gx, _gy: ch._gy, _gz: ch._gz,
          _appear: 1, _lodA: 1, _born: null, _sx: 0, _sy: 0, _sz: 0
        });
      }
      // direct nodes sit on a golden-spiral shell inside the membrane
      const nodes = cl.nodes || [];
      const n = nodes.length;
      const shellR = cl.R * 0.58;
      const ga = Math.PI * (3 - Math.sqrt(5));
      const baseR = clamp(shellR * 0.52 / Math.sqrt(Math.max(1, n)) * 1.12, 3.0, shellR * 0.26);
      for (let i = 0; i < n; i++) {
        const nd = nodes[i];
        const y = n > 1 ? 1 - (i + 0.5) * 2 / n : 0;
        const rr = Math.sqrt(Math.max(0, 1 - y * y));
        const th = i * ga;
        const rnd = rng(((cl.seed ^ (nd.id ? hashStr(nd.id) : i)) >>> 0) || 1);
        const deg = Math.min(4, nd._deg || 0);
        const r = baseR * (0.86 + 0.16 * deg) * (0.9 + rnd() * 0.2);
        const col = (i % 2 ? mixWhite(cl.color, 0.22) : clone3(cl.color, 1.05));
        kids.push({
          kind: 'node', item: null, node: nd, i: i, key: 'n:' + nd.id, parentKey: cl.key,
          x: cl.x + shellR * rr * Math.cos(th),
          y: cl.y + shellR * y,
          z: cl.z + shellR * rr * Math.sin(th),
          r: r, phase: rnd() * TAU, color: col,
          _px: 0, _py: 0, _pw: 1, _pr: 0, _vis: false,
          _ox: 0, _oy: 0, _oz: 0, _gx: 0, _gy: 0, _gz: 0,
          _appear: 1, _lodA: 1, _born: null, _sx: 0, _sy: 0, _sz: 0
        });
      }
      // newly added node spheres drift in from outside the membrane
      const prevSeen = this._kidsSeen;
      const seen = {};
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        k._gx = k.x; k._gy = k.y; k._gz = k.z;
        seen[k.key] = 1;
        if (prevSeen && !prevSeen[k.key] && k.kind === 'node') {
          const dx = k.x - cl.x, dy = k.y - cl.y, dz = k.z - cl.z;
          const dl = Math.hypot(dx, dy, dz) || 1;
          const far = cl.R * 3.2 + 260;
          k._sx = cl.x + (dx / dl) * far; k._sy = cl.y + (dy / dl) * far + 40; k._sz = cl.z + (dz / dl) * far;
          k.x = k._sx; k.y = k._sy; k.z = k._sz;
          k._appear = 0; k._born = 0;
        }
      }
      this._kidsSeen = seen;
      // node id → inner element (direct nodes + every node in a child cluster's subtree)
      const directIds = new Set();
      for (let i = 0; i < nodes.length; i++) if (nodes[i].id) directIds.add(nodes[i].id);
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        if (k.kind === 'node') { if (k.node && k.node.id) byNode.set(k.node.id, k); continue; }
        // subtree nodes of this child cluster
        const stack = [k.item._m];
        let guard = 0;
        while (stack.length && guard++ < 4000) {
          const mc = stack.pop();
          if (!mc) continue;
          const mns = mc.nodes || [];
          for (let j = 0; j < mns.length; j++) if (mns[j].id && !directIds.has(mns[j].id)) byNode.set(mns[j].id, k);
          const chs = mc.children || [];
          for (let j = 0; j < chs.length; j++) stack.push(chs[j]);
        }
      }
      this._children = kids;
      this._childOfNode = byNode;
      if (this.gl) this._uploadInner();
    },

    _uploadInner() {
      const gl = this.gl;
      if (!gl) return;
      const kids = this._children || [];
      const h = new Float32Array(Math.max(1, kids.length) * 8);
      const d = new Float32Array(Math.max(1, kids.length) * 8);
      let o = 0;
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        const c = k.color;
        const kx = k.x + (k._ox || 0), ky = k.y + (k._oy || 0), kz = k.z + (k._oz || 0);
        h[o++] = kx; h[o++] = ky; h[o++] = kz;
        h[o++] = c[0]; h[o++] = c[1]; h[o++] = c[2];
        h[o++] = k.r * (k.kind === 'cluster' ? 2.4 : 3.0); h[o++] = k.phase;
        d[o++] = kx; d[o++] = ky; d[o++] = kz;
        d[o++] = c[0]; d[o++] = c[1]; d[o++] = c[2];
        d[o++] = k.r * 1.5; d[o++] = k.phase;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this._bufChildHalo);
      gl.bufferData(gl.ARRAY_BUFFER, h, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._bufChildDots);
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
      this._childCount = kids.length;
      this._uploadInnerLines();
    },

    _uploadInnerLines() {
      const gl = this.gl;
      if (!gl) return;
      const arr = [];
      const m = this._scene && this._scene.model;
      const hv = this._hover && (this._hover.kind === 'node' || this._hover.kind === 'cluster') ? this._hover.item : null;
      const sel = (this._gv && this._gv.selectedNode) || null;
      if (m && m.links && this._childOfNode) {
        for (let i = 0; i < m.links.length; i++) {
          const l = m.links[i];
          const ka = this._childOfNode.get(l.from), kb = this._childOfNode.get(l.to);
          if (!ka || !kb || ka === kb) continue;
          const hot = hv && (ka === hv || kb === hv);
          const on = sel && ((ka.node && ka.node.id === sel) || (kb.node && kb.node.id === sel));
          const al = hot ? 1.0 : (on ? 0.8 : (ka.kind === 'cluster' || kb.kind === 'cluster' ? 0.32 : 0.52));
          const col = hot ? [0.82, 0.9, 1.0] : mixWhite(ka.color, 0.1);
          arr.push(ka.x, ka.y, ka.z, col[0], col[1], col[2], al, ka.phase);
          arr.push(kb.x, kb.y, kb.z, col[0], col[1], col[2], al, kb.phase);
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this._bufInnerLines);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr.length ? arr : new Array(8).fill(0)), gl.DYNAMIC_DRAW);
      this._innerLineCount = arr.length / 8;
    },

    // ---------------- node enter / exit fx + soft scene animation ----------------
    _spawnFxIn(tx, ty, tz, color, size, cx, cy, cz, rad) {
      if (this._fx.length >= 88) return;
      let dx = tx - cx, dy = ty - cy, dz = tz - cz;
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl; dy /= dl; dz /= dl;
      const far = rad * 3.0 + 520;
      this._fx.push({
        kind: 'in', age: 0, life: 1.45,
        sx: cx + dx * far + (Math.random() - 0.5) * 160,
        sy: cy + dy * far + 60 + (Math.random() - 0.5) * 160,
        sz: cz + dz * far + (Math.random() - 0.5) * 160,
        tx: tx, ty: ty, tz: tz,
        x: 0, y: 0, z: 0,
        color: color, size: Math.max(12, size * 2.4), phase: Math.random() * 6.28
      });
    },

    _spawnFxOut(x, y, z, color, size, cx, cy, cz) {
      if (this._fx.length >= 88) return;
      let dx = x - cx, dy = y - cy, dz = z - cz;
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl; dy /= dl; dz /= dl;
      const sp = 110 + Math.random() * 90;
      this._fx.push({
        kind: 'out', age: 0, life: 1.6,
        x: x, y: y, z: z,
        vx: dx * sp + (Math.random() - 0.5) * 50,
        vy: dy * sp + 42 + Math.random() * 40,
        vz: dz * sp + (Math.random() - 0.5) * 50,
        color: color, size: Math.max(12, size * 2.4), phase: Math.random() * 6.28
      });
    },

    _updateFx(dt) {
      const fx = this._fx;
      const gl = this.gl;
      if (!fx.length) {
        if (this._fxCount) {
          this._fxCount = 0; this.stats.fx = 0;
          if (gl) { gl.bindBuffer(gl.ARRAY_BUFFER, this._bufFx); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(8), gl.DYNAMIC_DRAW); }
        }
        return;
      }
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i];
        f.age += dt;
        const t = f.age / f.life;
        if (t >= 1) { fx.splice(i, 1); continue; }
        if (f.kind === 'in') {
          const k = 1 - Math.pow(1 - t, 3);
          f.x = lerp(f.sx, f.tx, k); f.y = lerp(f.sy, f.ty, k); f.z = lerp(f.sz, f.tz, k);
          f.alpha = Math.min(1, t * 3.2) * (t > 0.86 ? (1 - t) / 0.14 : 1);
        } else {
          f.x += f.vx * dt * (1 + t * 1.4); f.y += f.vy * dt * (1 + t * 1.4); f.z += f.vz * dt * (1 + t * 1.4);
          f.alpha = Math.pow(1 - t, 1.6);
        }
      }
      const n = Math.min(fx.length, 96);
      this._fxCount = n;
      this.stats.fx = n;
      const arr = this._fxCpu;
      for (let i = 0; i < n; i++) {
        const f = fx[i], o = i * 8, a = f.alpha == null ? 1 : f.alpha;
        arr[o] = f.x; arr[o + 1] = f.y; arr[o + 2] = f.z;
        arr[o + 3] = f.color[0] * a; arr[o + 4] = f.color[1] * a; arr[o + 5] = f.color[2] * a;
        arr[o + 6] = f.size; arr[o + 7] = f.phase || 0;
      }
      if (gl) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this._bufFx);
        gl.bufferData(gl.ARRAY_BUFFER, arr.subarray(0, Math.max(8, n * 8)), gl.DYNAMIC_DRAW);
      }
    },

    _updateSceneAnim(dt) {
      const animPos = (it) => {
        if (it._gx == null) return false;
        let moved = false;
        if (it._born != null) {
          it._born += dt;
          const t = Math.min(1, it._born / 1.25);
          const k = ease(t);
          it.x = lerp(it._sx, it._gx, k); it.y = lerp(it._sy, it._gy, k); it.z = lerp(it._sz, it._gz, k);
          it._appear = Math.min(1, (it._appear || 0) + dt / 0.85);
          moved = true;
          if (t >= 1) { it._born = null; it.x = it._gx; it.y = it._gy; it.z = it._gz; it._appear = 1; }
        } else {
          const dx = it._gx - it.x, dy = it._gy - it.y, dz = it._gz - it.z;
          if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 0.08) {
            const k = Math.min(1, dt * 5);
            it.x += dx * k; it.y += dy * k; it.z += dz * k; moved = true;
          } else if (dx || dy || dz) { it.x = it._gx; it.y = it._gy; it.z = it._gz; moved = true; }
          if ((it._appear == null ? 1 : it._appear) < 1) {
            it._appear = Math.min(1, (it._appear || 0) + dt / 0.85); moved = true;
          }
        }
        return moved;
      };
      const sc = this._scene;
      let moved = false;
      if (sc) {
        for (let i = 0; i < sc.clusters.length; i++) if (animPos(sc.clusters[i])) moved = true;
      }
      const kids = this._children;
      let kidMoved = false;
      if (kids) {
        for (let i = 0; i < kids.length; i++) if (animPos(kids[i])) kidMoved = true;
      }
      // elastic spring back for a dragged sphere
      const spr = this._springObj;
      if (spr) {
        spr.t += dt;
        const tt = Math.min(1, spr.t / 0.85);
        const f = tt >= 1 ? 0 : Math.exp(-4.4 * tt) * Math.cos(9.4 * tt);
        const it = spr.item;
        it._ox = spr.x0 * f; it._oy = spr.y0 * f; it._oz = spr.z0 * f;
        if (tt >= 1) { it._ox = 0; it._oy = 0; it._oz = 0; this._springObj = null; }
        moved = true; kidMoved = true;
      }
      if (moved && this.gl) this._sceneDirty = true;
      if (moved && this._dragObj) this._sceneDirty = true;
      if (this._innerKey && kidMoved && this.gl) { this._uploadInner(); }
    },

    // bounded drag clamping (soft rubber-band past the owning sphere edge)
    _softLimit(val, max) {
      const a = Math.abs(val);
      if (a <= max) return val;
      const over = a - max;
      const extra = Math.min(max * 0.3 + 6, over * 0.26 + (1 - Math.exp(-over / 34)) * 9);
      return Math.sign(val) * (max + extra);
    },

    // ---------------- camera ----------------
    _minDist() { return this._inner ? Math.max(18, this._inner.R * 1.25) : Math.max(40, this._fitDist * 0.16); },
    _maxDist() { return Math.max(600, this._fitDist * 2.8); },
    _bobAmp() { return this._inner ? Math.max(1.5, this._inner.R * 0.045) : 12; },

    _tweenTo(to, dur) {
      const cam = this.cam;
      this._tween = { t: 0, dur: dur || 0.6, fx: cam.tx, fy: cam.ty, fz: cam.tz, fd: cam.dist, tx: to.tx, ty: to.ty, tz: to.tz, td: to.dist };
    },

    _zoomLabelUpdate() {
      if (this._zoomLabel) this._zoomLabel.textContent = Math.round(100 * this._fitDist / this.cam.dist) + '%';
    },

    _updateCam(dt) {
      const cam = this.cam;
      if (this._tween) {
        const tw = this._tween;
        tw.t += dt;
        const k = ease(clamp(tw.t / tw.dur, 0, 1));
        cam.tx = lerp(tw.fx, tw.tx, k); cam.ty = lerp(tw.fy, tw.ty, k); cam.tz = lerp(tw.fz, tw.tz, k);
        cam.dist = lerp(tw.fd, tw.td, k);
        this._zoomLabelUpdate();
        if (tw.t >= tw.dur) this._tween = null;
      }
      if (!this._dragging && (this._t - this._lastInput) > 2.2) cam.yaw += dt * 0.055;
      const target = this._innerKey ? 1 : 0;
      this._mix += (target - this._mix) * Math.min(1, dt * 6.5);
      if (Math.abs(target - this._mix) < 0.002) this._mix = target;
    },

    _updateMatrices() {
      const cam = this.cam;
      const aspect = this._W / Math.max(1, this._H);
      const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
      const R = this._R, v = this.view, P = this.proj;
      R[0] = cy; R[1] = 0; R[2] = sy;
      R[3] = sp * sy; R[4] = cp; R[5] = -sp * cy;
      R[6] = -cp * sy; R[7] = sp; R[8] = cp * cy;
      v[0] = R[0]; v[1] = R[3]; v[2] = R[6]; v[3] = 0;
      v[4] = R[1]; v[5] = R[4]; v[6] = R[7]; v[7] = 0;
      v[8] = R[2]; v[9] = R[5]; v[10] = R[8]; v[11] = 0;
      v[12] = -(R[0] * cam.tx + R[1] * cam.ty + R[2] * cam.tz);
      v[13] = -(R[3] * cam.tx + R[4] * cam.ty + R[5] * cam.tz);
      v[14] = -(R[6] * cam.tx + R[7] * cam.ty + R[8] * cam.tz) - cam.dist;
      v[15] = 1;
      const f = 1 / Math.tan(FOV / 2), nf = 1 / (NEAR - FAR);
      P[0] = f / aspect; P[1] = 0; P[2] = 0; P[3] = 0;
      P[4] = 0; P[5] = f; P[6] = 0; P[7] = 0;
      P[8] = 0; P[9] = 0; P[10] = (FAR + NEAR) * nf; P[11] = -1;
      P[12] = 0; P[13] = 0; P[14] = 2 * FAR * NEAR * nf; P[15] = 0;
      this._projX = f / aspect;
      this._projY = f;
      this._focalCss = 0.5 * this._H * f;
    },

    _projOne(it, r, phase) {
      const t = this._t;
      const x0 = it.x + (it._ox || 0), z0 = it.z + (it._oz || 0);
      const y = it.y + (it._oy || 0) + Math.sin(t * 0.55 + phase) * this._bobAmp();
      const R = this._R, v = this.view;
      const vx = R[0] * x0 + R[1] * y + R[2] * z0 + v[12];
      const vy = R[3] * x0 + R[4] * y + R[5] * z0 + v[13];
      const vz = R[6] * x0 + R[7] * y + R[8] * z0 + v[14];
      const w = -vz;
      if (w <= 1) { it._vis = false; return; }
      it._pw = w;
      it._px = (vx * this._projX / w * 0.5 + 0.5) * this._W;
      it._py = (1 - (vy * this._projY / w * 0.5 + 0.5)) * this._H;
      it._pr = r * this._focalCss / w;
      it._vis = true;
      // depth LOD: small inner spheres / nodes fade out smoothly when zoomed far away,
      // and reappear gradually when zooming back in
      const isRoot = !it.kind && (it.depth === 0 || it.depth == null);
      if (isRoot || it.kind === 'membrane') {
        it._lodA = 1;
      } else {
        const lodF = this._forces().lod || 1;
        const zr = this._fitDist / Math.max(1, this.cam.dist);
        const zoomLod = clamp((zr - 0.5) / 0.5, 0, 1);
        const frac = it._pr / Math.max(1, this._H);
        const sizeLod = clamp((frac - 0.012 * lodF) / (0.03 * lodF), 0, 1);
        const target = Math.min(zoomLod, sizeLod) * clamp(1.6 / lodF, 0, 1);
        const cur = it._lodA == null ? 1 : it._lodA;
        it._lodA = cur + (target - cur) * Math.min(1, this._dt * 5.5);
        if (it._lodA < 0.02) it._lodA = 0;
        if (it._lodA > 0.98) it._lodA = 1;
      }
    },

    _projectAll() {
      const sc = this._scene;
      if (!sc) return;
      const cs = sc.clusters;
      for (let i = 0; i < cs.length; i++) this._projOne(cs[i], cs[i].R, cs[i].phase);
      const kids = this._children;
      if (kids) for (let i = 0; i < kids.length; i++) this._projOne(kids[i], kids[i].r, kids[i].phase);
    },

    // ---------------- picking / interaction ----------------
    _pick(sx, sy) {
      const sc = this._scene;
      if (!sc) return null;
      let best = null, bestScore = 1e9, bestPr = 1e9;
      // inner layer elements (child nuclei + node spheres) win over the dim background
      const kids = this._children;
      if (kids) {
        for (let i = 0; i < kids.length; i++) {
          const it = kids[i];
          if (!it._vis) continue;
          if ((it._lodA == null ? 1 : it._lodA) * (it._appear == null ? 1 : it._appear) < 0.25) continue;
          const dx = sx - it._px, dy = sy - it._py;
          const hitR = Math.max(it._pr * 1.1, 13);
          if (dx * dx + dy * dy > hitR * hitR) continue;
          const score = it._pw * 0.4;
          if (score < bestScore) { bestScore = score; best = { kind: it.kind, item: it, cluster: it.kind === 'cluster' ? it.item : null, node: it.node }; }
        }
      }
      const cs = sc.clusters;
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i];
        if (!c._vis) continue;
        if ((c._lodA == null ? 1 : c._lodA) * (c._appear == null ? 1 : c._appear) < 0.25) continue;
        // outer layer: roots + their direct children; inner layer: other roots only (context)
        if (!this._innerKey && c.depth > 1) continue;
        if (this._innerKey && c.depth !== 0) continue;
        if (this._innerKey && c === this._inner) continue;
        const dx = sx - c._px, dy = sy - c._py;
        const hitR = Math.max(c._pr * 1.08, 14);
        if (dx * dx + dy * dy > hitR * hitR) continue;
        // nested spheres: the deeper (smaller) one under the cursor wins
        const score = c._pw + (this._innerKey ? 1e6 : 0);
        if (score < bestScore || (Math.abs(score - bestScore) < 1e-6 && c._pr < bestPr)) {
          bestScore = score; bestPr = c._pr; best = { kind: 'cluster', item: c, cluster: c, node: null };
        }
      }
      return best;
    },

    _onDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this._down = { x: e.clientX, y: e.clientY, yaw: this.cam.yaw, pitch: this.cam.pitch };
      this._dragging = true;
      this._moved = false;
      this._objDrag = null;
      this._lastInput = this._t;
      const c = this._glCanvas;
      c.style.cursor = '';
      c.classList.add('dragging');
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (this._tip) this._tip.hidden = true;
      // grabbing a sphere drags it (elastic, bounded, springs back); empty space orbits the camera
      const r = c.getBoundingClientRect();
      const hit = this._pick(e.clientX - r.left, e.clientY - r.top);
      if (hit && (hit.kind === 'cluster' || hit.kind === 'node')) {
        if (this._springObj) { const sp = this._springObj.item; sp._ox = 0; sp._oy = 0; sp._oz = 0; this._springObj = null; }
        const it = hit.item;
        this._objDrag = {
          hit: hit, item: it, kind: hit.kind,
          sx: e.clientX, sy: e.clientY,
          x0: it._ox || 0, y0: it._oy || 0, z0: it._oz || 0,
          homeX: it.x, homeY: it.y, homeZ: it.z
        };
      }
    },

    _onMove(e) {
      if (this._dragging && this._down) {
        const dx = e.clientX - this._down.x, dy = e.clientY - this._down.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) this._moved = true;
        if (this._moved) {
          this._tween = null;
          if (this._objDrag) {
            this._dragObject(this._objDrag, e.clientX, e.clientY);
            this._lastInput = this._t;
            return;
          }
          this.cam.yaw = this._down.yaw + dx * 0.0055;
          this.cam.pitch = clamp(this._down.pitch + dy * 0.0045, -1.25, 1.25);
          this._lastInput = this._t;
          if (this._hover) this._leaveHover();
          return;
        }
      }
      this._trackMouse(e);
      this._hoverAt(e.clientX, e.clientY);
    },

    _trackMouse(e) {
      const c = this._glCanvas;
      if (!c) return;
      const r = c.getBoundingClientRect();
      this._mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
    },

    _dragObject(d, cx, cy) {
      const it = d.item;
      const s = (it._pw || this.cam.dist || 400) / Math.max(1, this._focalCss);
      const R = this._R;
      const ddx = cx - d.sx, ddy = cy - d.sy;
      let offx = d.x0 + (R[0] * ddx - R[3] * ddy) * s;
      let offy = d.y0 + (R[1] * ddx - R[4] * ddy) * s;
      let offz = d.z0 + (R[2] * ddx - R[5] * ddy) * s;
      let nx = d.homeX + offx, ny = d.homeY + offy, nz = d.homeZ + offz;
      const sc = this._scene;
      let bx = 0, by = 0, bz = 0, maxR = 400;
      if (d.kind === 'node' && this._inner) {
        const cl = this._inner;
        bx = cl.x + (cl._ox || 0); by = cl.y + (cl._oy || 0); bz = cl.z + (cl._oz || 0);
        maxR = Math.max(5, cl.R * 0.92 - it.r);
      } else if (it.parentKey && sc && sc.byKey.get(it.parentKey)) {
        const par = sc.byKey.get(it.parentKey);
        bx = par.x + (par._ox || 0); by = par.y + (par._oy || 0); bz = par.z + (par._oz || 0);
        maxR = Math.max(5, par.R - it.R - 4);
      } else if (sc) {
        bx = sc.cx; by = sc.cy; bz = sc.cz;
        maxR = Math.max(80, sc.radius * 0.95);
      }
      const vx = nx - bx, vy = ny - by, vz = nz - bz;
      const dl = Math.hypot(vx, vy, vz);
      if (dl > maxR) {
        const nd = this._softLimit(dl, maxR);
        const f = nd / Math.max(dl, 1e-6);
        nx = bx + vx * f; ny = by + vy * f; nz = bz + vz * f;
      }
      it._ox = nx - d.homeX; it._oy = ny - d.homeY; it._oz = nz - d.homeZ;
      this._sceneDirty = true;
      if (this._innerKey) this._uploadInner();
    },

    _onUp(e) {
      const wasDrag = this._moved;
      const od = this._objDrag;
      this._objDrag = null;
      this._dragging = false;
      this._down = null;
      this._moved = false;
      const c = this._glCanvas;
      if (c) {
        c.classList.remove('dragging');
        try { c.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
      this._lastInput = this._t;
      if (od && wasDrag) {
        const it = od.item;
        if (it._ox || it._oy || it._oz) this._springObj = { item: it, x0: it._ox, y0: it._oy, z0: it._oz, t: 0 };
        return;
      }
      if (!wasDrag) this._clickAt(e.clientX, e.clientY);
    },

    _onWheel(e) {
      e.preventDefault();
      this._tween = null;
      this._lastInput = this._t;
      const k = Math.exp(clamp(e.deltaY, -240, 240) * 0.0012);
      this.cam.dist = clamp(this.cam.dist * k, this._minDist(), this._maxDist());
      this._zoomLabelUpdate();
    },

    _clickAt(cx, cy) {
      const c = this._glCanvas;
      const r = c.getBoundingClientRect();
      const hit = this._pick(cx - r.left, cy - r.top);
      const gv = this._gv;
      if (hit) {
        if (hit.kind === 'node') {
          const nd = hit.node;
          if (gv && nd && nd.id) gv.openNode(nd.id);
          return;
        }
        // folder nucleus (root or nested child)
        const cl = hit.cluster;
        if (!cl || cl.key === this._innerKey) return;
        if (gv && gv.diveTo) gv.diveTo(cl.key);
        else this._setInner(cl, true);
        return;
      }
      if (this._innerKey) {
        if (gv && gv.clearSpotlight) gv.clearSpotlight();
        if (this._innerKey) this._leaveInner(true);
      }
    },

    _hoverAt(clientX, clientY) {
      const c = this._glCanvas;
      if (!c) return;
      const r = c.getBoundingClientRect();
      this._mouse = { x: clientX - r.left, y: clientY - r.top };
      const hit = this._pick(clientX - r.left, clientY - r.top);
      const prev = this._hover;
      const same = prev && hit && prev.kind === hit.kind && prev.item === hit.item && prev.cluster === hit.cluster;
      if (!same) {
        this._hover = hit || null;
        c.style.cursor = hit ? 'pointer' : '';
        if (this._innerKey) this._uploadInnerLines();
      }
      this._showTip(hit, clientX, clientY);
    },

    _leaveHover() {
      const had = !!this._hover;
      this._hover = null;
      this._mouse = null;
      if (this._glCanvas) this._glCanvas.style.cursor = '';
      if (this._tip) this._tip.hidden = true;
      if (had && this._innerKey) this._uploadInnerLines();
    },

    _showTip(hit, clientX, clientY) {
      const tip = this._tip;
      if (!tip) return;
      if (window.SKW && SKW.Tip && SKW.Tip.enabled && !SKW.Tip.enabled()) { tip.hidden = true; return; }
      if (!hit) { tip.hidden = true; return; }
      const I = SKW.I18n;
      const en = !!(I && I.lang && I.lang() === 'en');
      let html = '';
      if (hit.kind === 'cluster') {
        const c = hit.cluster;
        const rows = en ? (c.count + (c.count === 1 ? ' node' : ' nodes')) : (c.count + ' 个节点');
        const subs = c.subCount ? (en ? (' · ' + c.subCount + ' sub-folders') : (' · ' + c.subCount + ' 个子圈')) : '';
        const hint = this._innerKey
          ? (en ? 'Click to dive into this nucleus' : '点击深入这个子球')
          : (en ? 'Click to dive into the inner layer' : '点击进入内层');
        html = '<div class="gt-title">' + esc(c.label || '—') + '</div>' +
          '<div class="gt-row"><i style="background:' + esc(c.hex) + '"></i>' + esc(rows + subs) + '</div>' +
          '<div class="gt-hint">' + esc(hint) + '</div>';
      } else {
        const nd = hit.node || {};
        const raw = nd.raw || {};
        const blocks = (raw.doc_blocks || raw.blocks || []).length;
        const cl = this._inner || nd._cluster || {};
        const row1 = esc(cl.label || '') + (en ? ' · inner layer' : ' · 内层');
        const row2 = en ? ('doc ' + blocks + ' blocks · links ' + (nd._deg || 0)) : ('文档 ' + blocks + ' 块 · 连线 ' + (nd._deg || 0) + ' 条');
        html = '<div class="gt-title">' + esc(nd.title || '未命名') + '</div>' +
          '<div class="gt-row"><i style="background:' + cssRgb(hit.item.color) + '"></i>' + row1 + '</div>' +
          '<div class="gt-row">' + row2 + '</div>' +
          '<div class="gt-hint">' + (en ? 'Click to open the document' : '点击打开右侧文档') + '</div>';
      }
      tip.innerHTML = html;
      tip.hidden = false;
      const area = this._area ? this._area.getBoundingClientRect() : this._glCanvas.getBoundingClientRect();
      const x = clamp(clientX - area.left + 14, 8, Math.max(8, area.width - 240));
      const y = clamp(clientY - area.top + 16, 8, Math.max(8, area.height - 110));
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
    },

    // ---------------- loop ----------------
    start() {
      if (this._running) return;
      if (!this.gl && !this._ctx2d) return;
      this._running = true;
      this._last = 0;
      this._fpsT = 0;
      this._fpsN = 0;
      this._raf = requestAnimationFrame(this._frame);
    },

    stop() {
      this._running = false;
      if (this._raf) cancelAnimationFrame(this._raf);
      this._raf = 0;
    },

    _applyTier(i) {
      i = clamp(i, 0, TIERS.length - 1);
      if (i === this._tierIdx) return;
      this._tierIdx = i;
      this.stats.tier = TIERS[i].name;
      this._buildMeshes();
      this._resize();
    },

    _frame(ts) {
      if (!this._running) return;
      this._raf = requestAnimationFrame(this._frame);
      if (!this._last) { this._last = ts; this._fpsT = ts; }
      let dtMs = ts - this._last;
      this._last = ts;
      if (!(dtMs > 0) || dtMs > 250) dtMs = 16.7;
      const dt = Math.min(0.05, dtMs / 1000);
      this._t += dt;
      this._fpsN++;
      const fw = ts - this._fpsT;
      if (fw >= 500) {
        this.stats.fps = Math.round(this._fpsN * 1000 / fw);
        this._fpsN = 0;
        this._fpsT = ts;
      }
      // adaptive quality guard: long frames → drop a tier; plenty of headroom → recover (up to the base tier)
      if (!this._emaFrame) this._emaFrame = dtMs;
      this._emaFrame = this._emaFrame * 0.93 + dtMs * 0.07;
      if (this._emaFrame > 34 && this._tierIdx < TIERS.length - 1) {
        if (++this._slowFrames > 40) { this._slowFrames = 0; this._applyTier(this._tierIdx + 1); }
      } else {
        this._slowFrames = 0;
      }
      if (this._emaFrame < 12.5 && this._tierIdx > this._baseTier) {
        if (++this._fastFrames > 300) { this._fastFrames = 0; this._applyTier(this._tierIdx - 1); }
      } else {
        this._fastFrames = 0;
      }

      const t0 = performance.now();
      this._dt = dt;
      if (this._wand) {
        this._wand.t += dt;
        if (this._wand.t >= this._wand.dur) this._wand = null;
      }
      this._updateSceneAnim(dt);
      this._updateFx(dt);
      this._updateCam(dt);
      this._updateMatrices();
      this._projectAll();
      if (this.gl) {
        if (this._sceneDirty) { this._uploadScene(); this._sceneDirty = false; if (this._innerKey) this._uploadInner(); }
        this._drawGL();
      } else if (this._ctx2d) {
        this._draw2D();
      }
      this._drawLabels();
      this.stats.frameMs = Math.round((performance.now() - t0) * 100) / 100;
      this._collectStats();
    },

    _collectStats() {
      const s = this.stats, sc = this._scene, t = TIERS[this._tierIdx];
      s.tier = t.name;
      s.layer = this._innerKey ? 'inner' : 'outer';
      s.clusters = sc ? sc.clusters.length : 0;
      let nodes = 0;
      if (sc) for (let i = 0; i < sc.clusters.length; i++) nodes += sc.clusters[i].nodes.length;
      s.nodes = nodes;
      s.stars = t.stars + t.dust;
      s.nucFaces = t.nucLat * t.nucLon * 2;
      s.childFaces = t.childLat * t.childLon * 2;
    },

    // ---------------- GL drawing ----------------
    _drawPoints(prog, buf, count, pxMode, alpha, bob, focalDev, focus, range, pw, first) {
      if (!buf || count <= 0) return;
      const gl = this.gl, u = prog.u, a = prog.a;
      gl.useProgram(prog.prog);
      gl.uniformMatrix4fv(u.uView, false, this.view);
      gl.uniformMatrix4fv(u.uProj, false, this.proj);
      gl.uniform1f(u.uTime, this._t);
      gl.uniform1f(u.uBob, bob);
      gl.uniform1f(u.uFocalPx, focalDev);
      gl.uniform1f(u.uPxMode, pxMode);
      gl.uniform1f(u.uAlpha, alpha);
      gl.uniform1f(u.uMaxPx, this._maxPx);
      gl.uniform1f(u.uFocus, focus);
      gl.uniform1f(u.uDepthRange, range);
      gl.uniform1f(u.uPow, pw || 2.2);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(a.aPos); gl.vertexAttribPointer(a.aPos, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(a.aColor); gl.vertexAttribPointer(a.aColor, 3, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(a.aSize); gl.vertexAttribPointer(a.aSize, 1, gl.FLOAT, false, 32, 24);
      gl.enableVertexAttribArray(a.aPhase); gl.vertexAttribPointer(a.aPhase, 1, gl.FLOAT, false, 32, 28);
      gl.drawArrays(gl.POINTS, first || 0, count);
      this.stats.draws++;
    },

    _drawLines(buf, count, bob, alphaScale) {
      if (!buf || count <= 0) return;
      const gl = this.gl, p = this._pLine, u = p.u, a = p.a;
      gl.useProgram(p.prog);
      gl.uniformMatrix4fv(u.uView, false, this.view);
      gl.uniformMatrix4fv(u.uProj, false, this.proj);
      gl.uniform1f(u.uTime, this._t);
      gl.uniform1f(u.uBob, bob);
      gl.uniform1f(u.uAlpha, alphaScale);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(a.aPos); gl.vertexAttribPointer(a.aPos, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(a.aColor); gl.vertexAttribPointer(a.aColor, 3, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(a.aAlpha); gl.vertexAttribPointer(a.aAlpha, 1, gl.FLOAT, false, 32, 24);
      gl.enableVertexAttribArray(a.aPhase); gl.vertexAttribPointer(a.aPhase, 1, gl.FLOAT, false, 32, 28);
      gl.drawArrays(gl.LINES, 0, count);
      this.stats.draws++;
    },

    _sphereDraw(x, y, z, R, col, alpha, phase, core, rimGain, count, glow) {
      const gl = this.gl, u = this._pSphere.u;
      gl.uniform3f(u.uCenter, x, y, z);
      gl.uniform1f(u.uRadius, R);
      gl.uniform3f(u.uColor, col[0], col[1], col[2]);
      gl.uniform1f(u.uPhase, phase);
      gl.uniform1f(u.uAlpha, alpha);
      gl.uniform1f(u.uCore, core);
      gl.uniform1f(u.uRimGain, rimGain);
      gl.uniform1f(u.uGlow, glow || 0);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      this.stats.draws++;
    },

    _drawGL() {
      const gl = this.gl, c = this._glCanvas;
      if (!gl || !c) return;
      gl.viewport(0, 0, c.width, c.height);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.stats.draws = 0;

      const t = TIERS[this._tierIdx];
      const focalDev = 0.5 * c.height * this._projY;
      const focus = this.cam.dist;
      const sc = this._scene;
      const range = Math.max(140, (sc ? sc.radius : 400) * 1.7);
      const bob = this._bobAmp();
      const mix = this._mix;
      const inner = this._inner, innerKey = this._innerKey;
      const hv = this._hover;
      const sel = (this._gv && this._gv.selectedNode) || null;
      const F = this._forces();
      const fa = clamp(F.sphereAlpha != null ? F.sphereAlpha : 1, 0, 1);
      const fl = clamp(F.link != null ? F.link : 1, 0, 2);
      const wg = this._wandGlobal();
      const prox = (it, hov) => {
        let g = hov ? 1 : 0;
        const m = this._mouse;
        if (m && it._vis) {
          const d = Math.hypot(m.x - it._px, m.y - it._py);
          const rr = Math.max(it._pr * 1.9, 54);
          const p = clamp(1 - d / rr, 0, 1);
          if (p > g) g = p;
        }
        return clamp(g, 0, 1);
      };

      // 1) starfield + dust (only 1–2 very faint specks on pure black)
      this._drawPoints(this._pPoint, this._bufStars, t.stars + t.dust, 1, 1.0, 0, focalDev, focus, range, 2.4);
      if (!sc) return;

      // LOD for spores / inner previews: fade out smoothly when zoomed far away
      const zr = this._fitDist / Math.max(1, this.cam.dist);
      const spTarget = clamp((zr - 0.5) / 0.34, 0, 1);
      this._sporeLod += (spTarget - this._sporeLod) * Math.min(1, this._dt * 5);
      if (this._sporeLod < 0.01) this._sporeLod = 0;

      // 2) soft halos: nucleus glows + spore previews + inner element glows
      const others = 1 - 0.78 * mix;
      this._drawPoints(this._pPoint, this._bufNucHalo, this._nucHaloCount, 0, 0.55 * others * fa * wg, bob, focalDev, focus, range, 2.2);
      if (!innerKey && this._sporeCount && this._sporeLod > 0.01) {
        this._drawPoints(this._pPoint, this._bufSpores, this._sporeCount, 0, 0.85 * this._sporeLod * fa * wg, bob, focalDev, focus, range, 1.8);
      }
      const kids = this._children;
      const nInner = (innerKey && kids) ? kids.length : 0;
      const nSp = Math.min(nInner, t.maxChild);
      if (nSp) {
        this._drawPoints(this._pPoint, this._bufChildHalo, nSp, 0, 0.62 * fa * wg, bob, focalDev, focus, range, 2.2);
        if (nInner > nSp) {
          this._drawPoints(this._pPoint, this._bufChildDots, nInner - nSp, 0, 0.9 * fa * wg, bob, focalDev, focus, range, 1.6, nSp);
        }
      }
      // node enter / exit orbs
      if (this._fxCount) {
        this._drawPoints(this._pPoint, this._bufFx, this._fxCount, 0, 1.0, bob, focalDev, focus, range, 1.5);
      }

      // 3) link lines
      if (innerKey) {
        if (this._innerLineCount) this._drawLines(this._bufInnerLines, this._innerLineCount, bob, fl * wg);
      } else if (this._outerLineCount) {
        this._drawLines(this._bufOuterLines, this._outerLineCount, bob, (0.85 * others + 0.15) * fl * wg);
      }

      // 4) translucent nucleus membranes (double-sided additive → glassy rim glow)
      const sp = this._pSphere, u = sp.u;
      gl.useProgram(sp.prog);
      gl.uniformMatrix4fv(u.uView, false, this.view);
      gl.uniformMatrix4fv(u.uProj, false, this.proj);
      gl.uniform1f(u.uTime, this._t);
      gl.uniform1f(u.uFocus, focus);
      gl.uniform1f(u.uDepthRange, range);
      gl.uniform1f(u.uRimPow, 2.3);
      gl.uniform3f(u.uRimTint, 0.06, 0.12, 0.24);
      gl.uniform1f(u.uBob, bob);
      gl.enableVertexAttribArray(sp.a.aPos);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._sphNuc.vbo);
      gl.vertexAttribPointer(sp.a.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._sphNuc.ibo);
      const nucCount = this._sphNuc.count;
      const cs = sc.clusters;
      this.stats.subSpheres = 0;
      if (!innerKey) {
        // outer layer: root nuclei + their nested child nuclei (bounded by tier.maxSub)
        let subDrawn = 0;
        for (let i = 0; i < cs.length; i++) {
          const cc = cs[i];
          const hov = hv && hv.kind === 'cluster' && hv.item === cc;
          const wnd = this._wandItem(cc);
          const wk = wnd ? wnd.k : 1, wa = wnd ? wnd.a : 1;
          if (wa <= 0.004 || wk <= 0.015) continue;
          const app = cc._appear == null ? 1 : cc._appear;
          const lod = cc._lodA == null ? 1 : cc._lodA;
          const bx = wnd ? wnd.x : cc.x + (cc._ox || 0);
          const by = wnd ? wnd.y : cc.y + (cc._oy || 0);
          const bz = wnd ? wnd.z : cc.z + (cc._oz || 0);
          if (cc.depth === 0) {
            const a = 0.5 * (hov ? 1.8 : 1) * fa * app * wa;
            if (a <= 0.004) continue;
            this._sphereDraw(bx, by, bz, cc.R * (hov ? 1.04 : 1) * wk, cc.color, a * (1 + 0.22 * prox(cc, hov)), cc.phase, 0.1, 1.1, nucCount, prox(cc, hov));
          } else if (cc.depth === 1 && !cc._empty) {
            if (subDrawn >= t.maxSub) continue;
            subDrawn++;
            const a = 0.3 * (hov ? 2.0 : 1) * fa * app * lod * wa;
            if (a <= 0.004) continue;
            this._sphereDraw(bx, by, bz, cc.R * wk, cc.color, a * (1 + 0.25 * prox(cc, hov)), cc.phase, 0.12, 1.2, nucCount, prox(cc, hov));
          }
        }
        this.stats.subSpheres = subDrawn;
        this.stats.childSpheres = 0;
        this.stats.childHidden = 0;
      } else if (inner) {
        // dim background roots for context
        for (let i = 0; i < cs.length; i++) {
          const cc = cs[i];
          if (cc.depth !== 0 || cc === inner || cc === this._rootOfCluster(inner)) continue;
          const wnd = this._wandItem(cc);
          if (wnd && (wnd.a <= 0.004 || wnd.k <= 0.015)) continue;
          const wk = wnd ? wnd.k : 1;
          const a = 0.5 * others * fa * (cc._appear == null ? 1 : cc._appear) * (wnd ? wnd.a : 1) * wg;
          if (a <= 0.004) continue;
          this._sphereDraw(wnd ? wnd.x : cc.x + (cc._ox || 0), wnd ? wnd.y : cc.y + (cc._oy || 0), wnd ? wnd.z : cc.z + (cc._oz || 0),
            cc.R * wk, cc.color, a, cc.phase, 0.1, 1.1, nucCount, 0);
        }
        // the focused nucleus becomes the translucent membrane around its children
        const wm = this._wandItem(inner);
        const wmk = wm ? wm.k : 1, wma = wm ? wm.a : 1;
        if (wma > 0.004 && wmk > 0.015) {
          const ma = (0.1 + 0.1 * mix) * fa * wma;
          this._sphereDraw(wm ? wm.x : inner.x + (inner._ox || 0), wm ? wm.y : inner.y + (inner._oy || 0), wm ? wm.z : inner.z + (inner._oz || 0),
            inner.R * 0.99 * wmk, inner.color, ma, inner.phase, 0.015, 1.45, nucCount, 0);
        }
        if (nSp) {
          gl.bindBuffer(gl.ARRAY_BUFFER, this._sphChild.vbo);
          gl.vertexAttribPointer(sp.a.aPos, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._sphChild.ibo);
          const childCount = this._sphChild.count;
          for (let i = 0; i < nSp; i++) {
            const k = kids[i];
            const hov = hv && hv.item === k && (hv.kind === 'node' || hv.kind === 'cluster');
            const on = k.kind === 'node' && sel && k.node && k.node.id === sel;
            const app = k._appear == null ? 1 : k._appear;
            const lod = k._lodA == null ? 1 : k._lodA;
            if (lod <= 0.01 || app <= 0.01) continue;
            const wnd = this._wandItem(k);
            const wk = wnd ? wnd.k : 1, wa = wnd ? wnd.a : 1;
            if (wa <= 0.004 || wk <= 0.015) continue;
            const base = hov ? 1.15 : (on ? 1.25 : (k.kind === 'cluster' ? 0.5 : 0.55));
            const g = prox(k, hov);
            const a = base * app * lod * fa * wa * (1 + 0.25 * g);
            if (a <= 0.004) continue;
            const rr = k.r * (hov ? 1.2 : (on ? 1.14 : 1)) * wk;
            this._sphereDraw(wnd ? wnd.x : k.x + (k._ox || 0), wnd ? wnd.y : k.y + (k._oy || 0), wnd ? wnd.z : k.z + (k._oz || 0),
              rr, k.color, a, k.phase, k.kind === 'cluster' ? 0.12 : 0.24, k.kind === 'cluster' ? 1.35 : 1.4, childCount, g);
          }
        }
        this.stats.childSpheres = nSp;
        this.stats.childHidden = Math.max(0, nInner - nSp);
      }
    },

    // ---------------- Canvas2D fallback ----------------
    _draw2D() {
      const ctx = this._ctx2d, c = this._glCanvas;
      if (!ctx || !c) return;
      const dpr = this._dpr, W = this._W, H = this._H;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      this.stats.draws = 0;
      const t = TIERS[this._tierIdx];
      const sd = this._starCpu, R = this._R, v = this.view;
      const pj = (x, y, z) => {
        const vx = R[0] * x + R[1] * y + R[2] * z + v[12];
        const vy = R[3] * x + R[4] * y + R[5] * z + v[13];
        const vz = R[6] * x + R[7] * y + R[8] * z + v[14];
        const w = -vz;
        if (w <= 1) return null;
        return [(vx * this._projX / w * 0.5 + 0.5) * W, (1 - (vy * this._projY / w * 0.5 + 0.5)) * H];
      };
      const nStars = t.stars + t.dust;
      for (let i = 0; i < nStars && i < STAR_MAX + DUST_MAX; i++) {
        const o = i * 8;
        const p = pj(sd[o], sd[o + 1], sd[o + 2]);
        if (!p) continue;
        const r = Math.round(sd[o + 3] * 255), g = Math.round(sd[o + 4] * 255), b = Math.round(sd[o + 5] * 255);
        if (i >= STAR_MAX) {
          const sz = sd[o + 6] * 0.5;
          const gr = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], sz);
          gr.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',0.14)');
          gr.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
          ctx.fillStyle = gr;
          ctx.fillRect(p[0] - sz, p[1] - sz, sz * 2, sz * 2);
        } else {
          const sz = Math.max(1, sd[o + 6] * 0.6);
          ctx.fillStyle = 'rgba(' + r + ',' + g + ',' + b + ',0.9)';
          ctx.fillRect(p[0], p[1], sz, sz);
        }
        this.stats.draws++;
      }
      const F = this._forces();
      const fa = clamp(F.sphereAlpha != null ? F.sphereAlpha : 1, 0, 1);
      const wg = this._wandGlobal();
      const hov = this._hover;
      const others = 1 - 0.78 * this._mix;
      const ball = (it, a) => {
        if (!it._vis) return;
        const app = it._appear == null ? 1 : it._appear;
        const lod = it._lodA == null ? 1 : it._lodA;
        if (app <= 0.01 || lod <= 0.01) return;
        a *= app * lod * fa * wg;
        if (a <= 0.004) return;
        const wnd = this._wandItem(it);
        if (wnd && (wnd.a <= 0.004 || wnd.k <= 0.02)) return;
        const px = it._px, py = it._py;
        const rr = Math.max(1.5, it._pr * (wnd ? wnd.k : 1));
        const col = it.color;
        const cr = Math.round(col[0] * 255), cg = Math.round(col[1] * 255), cb = Math.round(col[2] * 255);
        const gr = ctx.createRadialGradient(px, py, rr * 0.1, px, py, rr * 1.02);
        gr.addColorStop(0, 'rgba(' + cr + ',' + cg + ',' + cb + ',' + (0.16 * a).toFixed(3) + ')');
        gr.addColorStop(0.72, 'rgba(' + cr + ',' + cg + ',' + cb + ',' + (0.34 * a).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(' + cr + ',' + cg + ',' + cb + ',0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(px, py, rr * 1.02, 0, TAU);
        ctx.fill();
        this.stats.draws++;
      };
      // node enter / exit orbs
      for (let i = 0; i < this._fx.length && i < 96; i++) {
        const f = this._fx[i];
        const p = pj(f.x, f.y, f.z);
        if (!p) continue;
        const a = f.alpha == null ? 1 : f.alpha;
        const rr = Math.max(2, f.size * 0.5);
        const gr = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], rr * 3);
        const cr = Math.round(f.color[0] * 255), cg = Math.round(f.color[1] * 255), cb = Math.round(f.color[2] * 255);
        gr.addColorStop(0, 'rgba(' + cr + ',' + cg + ',' + cb + ',' + (0.5 * a).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(' + cr + ',' + cg + ',' + cb + ',0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(p[0], p[1], rr * 3, 0, TAU);
        ctx.fill();
      }
      const sc = this._scene;
      if (!sc) return;
      for (let i = 0; i < sc.clusters.length; i++) {
        const cc = sc.clusters[i];
        if (this._innerKey) {
          if (cc.depth !== 0 || cc === this._inner) continue;
          ball(cc, 0.5 * others);
        } else if (cc.depth <= 1 && !cc._empty) {
          ball(cc, (cc.depth === 0 ? 0.55 : 0.32) * (hov && hov.item === cc ? 1.8 : 1));
        }
      }
      if (this._inner && this._children) {
        for (let i = 0; i < this._children.length; i++) {
          const k = this._children[i];
          ball(k, (hov && hov.item === k) ? 1.6 : 0.95);
        }
      }
    },

    // ---------------- labels (2D overlay canvas) ----------------
    _drawLabels() {
      const cv = this._lblCanvas, ctx = this._lctx2d;
      if (!cv || !ctx) return;
      const dpr = this._dpr, W = this._W, H = this._H;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const sc = this._scene;
      const I = SKW.I18n;
      const en = !!(I && I.lang && I.lang() === 'en');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const F = this._forces();
      ctx.globalAlpha = clamp(F.labelAlpha != null ? F.labelAlpha : 1, 0, 1) * this._wandGlobal();
      const FONT = '"Segoe UI","Microsoft YaHei","PingFang SC",sans-serif';
      if (!sc || !sc.clusters.length) {
        ctx.fillStyle = 'rgba(160,185,230,.8)';
        ctx.font = '500 14px ' + FONT;
        ctx.fillText(en ? 'No nodes yet — create nodes on the canvas, then come back' : '还没有节点 · 回到画布新建节点后再进入 3D 宇宙', W / 2, H / 2);
        return;
      }
      const hv = this._hover;
      const halo = (txt, x, y) => {
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = 'rgba(0,0,0,.9)';
        ctx.strokeText(txt, x, y);
        ctx.fillText(txt, x, y);
      };
      const tint = (col, k) => { const c = mixWhite(col, k); return 'rgb(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ')'; };

      if (!this._innerKey) {
        const items = [];
        const cs = sc.clusters;
        for (let i = 0; i < cs.length; i++) {
          const c = cs[i];
          if (c.depth > 1 || c._empty) continue;
          if (!c._vis) continue;
          const hov = hv && hv.item === c;
          if (c.depth === 0 && c._pr < 9 && !hov) continue;
          if (c.depth === 1 && c._pr < 15 && !hov) continue;
          if ((c._appear == null ? 1 : c._appear) < 0.25) continue;
          if (c.depth > 0 && (c._lodA == null ? 1 : c._lodA) < 0.2 && !hov) continue;
          items.push(c);
        }
        items.sort((a, b) => a._pw - b._pw);
        const lim = Math.min(items.length, 48);
        for (let i = 0; i < lim; i++) {
          const c = items[i];
          const hov = hv && hv.item === c;
          const size = clamp(c._pr * 0.34, c.depth ? 10 : 11, 15);
          ctx.font = '600 ' + size.toFixed(1) + 'px ' + FONT;
          ctx.fillStyle = tint(c.color, hov ? 0.72 : (c.depth ? 0.42 : 0.5));
          halo(shortTitle(c.label, c.depth ? 18 : 22), c._px, c._py + c._pr + size * 0.9 + 6);
          if (!c.depth || c._pr >= 22) {
            ctx.font = '500 ' + (size * 0.76).toFixed(1) + 'px ' + FONT;
            ctx.fillStyle = 'rgba(150,176,224,.85)';
            halo(en ? (c.count + (c.count === 1 ? ' node' : ' nodes')) : (c.count + ' 个节点'), c._px, c._py + c._pr + size * 0.9 + 6 + size * 0.95);
          }
        }
      } else {
        const kids = this._children || [];
        const arr = [];
        for (let i = 0; i < kids.length; i++) if (kids[i]._vis) arr.push(kids[i]);
        arr.sort((a, b) => a._pw - b._pw);
        const sel = (this._gv && this._gv.selectedNode) || null;
        let drawn = 0;
        for (let i = 0; i < arr.length && drawn < 70; i++) {
          const k = arr[i];
          const hov = hv && hv.item === k;
          if ((k._appear == null ? 1 : k._appear) < 0.25) continue;
          if ((k._lodA == null ? 1 : k._lodA) < 0.2 && !hov) continue;
          if (k.kind === 'cluster') {
            if (k._pr < 12 && !hov) continue;
            const size = clamp(k._pr * 0.32, 10, 14);
            ctx.font = '600 ' + size.toFixed(1) + 'px ' + FONT;
            ctx.fillStyle = tint(k.color, hov ? 0.72 : 0.5);
            halo(shortTitle(k.item.label, 18), k._px, k._py + k._pr + size * 0.9 + 5);
            if (k._pr >= 20) {
              ctx.font = '500 ' + (size * 0.76).toFixed(1) + 'px ' + FONT;
              ctx.fillStyle = 'rgba(150,176,224,.85)';
              halo(en ? (k.item.count + (k.item.count === 1 ? ' node' : ' nodes')) : (k.item.count + ' 个节点'), k._px, k._py + k._pr + size * 0.9 + 5 + size * 0.95);
            }
            drawn++;
            continue;
          }
          const on = !!(sel && k.node && k.node.id === sel);
          if (!hov && !on && k._pr < 5) continue;
          if (k._pr >= 8) {
            ctx.font = '700 ' + clamp(k._pr * 0.95, 9, 16).toFixed(1) + 'px ' + FONT;
            ctx.fillStyle = 'rgba(240,247,255,.95)';
            ctx.fillText(glyphOf(k.node && k.node.title), k._px, k._py + 0.5);
          }
          if (hov || on || k._pr >= 7) {
            ctx.font = '500 ' + clamp(k._pr * 0.95, 10, 12).toFixed(1) + 'px ' + FONT;
            ctx.fillStyle = (hov || on) ? '#ffffff' : 'rgba(214,228,255,.98)';
            halo(shortTitle(k.node && k.node.title, 12), k._px, k._py + k._pr + 12);
          }
          drawn++;
        }
      }
    },

    // ---------------- UI text ----------------
    _syncBtn() {
      const btn = this._btn;
      if (!btn) return;
      const I = SKW.I18n;
      btn.classList.toggle('active', !!this.active);
      btn.setAttribute('aria-pressed', this.active ? 'true' : 'false');
      const zhLabel = this.active ? '切回 2D' : '3D 细胞核';
      const zhTitle = this.active ? '切回基础 2D 知识图谱' : '切换到 3D 细胞核宇宙模式（拖拽旋转 / 滚轮缩放 / 点击球体进入内层）';
      // 合并（顶栏图标化）：按钮现在只放小球 SVG，绝不写 textContent，否则图标被文字冲掉；文字只走 title / aria-label
      if (!btn.querySelector('svg')) { if (I && I.setText) I.setText(btn, zhLabel); else btn.textContent = zhLabel; }
      btn.title = (I && I.t) ? I.t(zhTitle) : zhTitle;
      btn.setAttribute('aria-label', (I && I.t) ? I.t(zhLabel) : zhLabel);
    },

    _hint() {
      const el = this._hintEl;
      if (!el) return;
      // 常驻提示条（「拖拽旋转 · 滚轮缩放…」/ 内层长句）已移除：空内容 + CSS :empty 隐藏
      el.textContent = '';
    }
  };
})();
