// FlowMap — Tau/Dim0-style flow chart + knowledge map upgrade.
// - Node shapes: round / capsule / circle / diamond / hex / parallelogram / document / note
// - Flow node types: start / process / decision / subprocess / io / end / note / concept
// - Edge routing: curve / straight / ortho, arrow (end/both/none), relation kinds, labels, edge toolbar
// - Flow mode dock (insert palette), auto layout, scheme comparison diagrams
(function () {
  const SKW = window.SKW = window.SKW || {};
  const U = SKW.U;
  const Store = SKW.Store;

  const FLOW_TYPES = {
    start:        { label: '开始(终端)', shape: 'capsule',        color: '#0F766E', bg: '#ECFDF5', glyph: '▶' },
    process:      { label: '过程',       shape: 'round',          color: '#1D4ED8', bg: '#EFF6FF', glyph: '▭' },
    decision:     { label: '判断',       shape: 'diamond',        color: '#B45309', bg: '#FFF7ED', glyph: '◆' },
    io:           { label: '输入/输出',   shape: 'parallelogram', color: '#0E7490', bg: '#ECFEFF', glyph: '▱' },
    subprocess:   { label: '子流程',     shape: 'subprocess',     color: '#6D28D9', bg: '#F5F3FF', glyph: '⧉' },
    end:          { label: '终点',       shape: 'capsule',        color: '#475569', bg: '#F1F5F9', glyph: '⏹' },
    document:     { label: '文档',       shape: 'document',       color: '#2563EB', bg: '#EFF6FF', glyph: '📄' },
    'manual-op':  { label: '手动操作',   shape: 'manual-op',      color: '#0F766E', bg: '#ECFDF5', glyph: '⬡' },
    'manual-in':  { label: '手动输入',   shape: 'manual-input',   color: '#7C3AED', bg: '#F5F3FF', glyph: '◸' },
    offpage:      { label: '离页连接',   shape: 'offpage',        color: '#BE185D', bg: '#FDF2F8', glyph: '⬠' },
    display:      { label: '显示',       shape: 'display',        color: '#0369A1', bg: '#F0F9FF', glyph: '▷' },
    database:     { label: '数据库',     shape: 'database',       color: '#4338CA', bg: '#EEF2FF', glyph: '🗄' },
    connector:    { label: '连接符',     shape: 'connector',      color: '#475569', bg: '#F1F5F9', glyph: '○' },
    delay:        { label: '延迟/等待',   shape: 'delay',          color: '#B45309', bg: '#FFF7ED', glyph: '◗' },
    prep:         { label: '准备(六边形)', shape: 'hex',            color: '#7C3AED', bg: '#F5F3FF', glyph: '⬡' },
    note:         { label: '注释',       shape: 'note',           color: '#A16207', bg: '#FEFCE8', glyph: '✎' },
    media:        { label: '媒体',       shape: 'round',          color: '#DB2777', bg: '#FDF2F8', glyph: '🖼' },
    concept:      { label: '概念',       shape: 'round',          color: '#64748B', bg: '#F8FAFC', glyph: '●' }
  };

  const SHAPES = {
    rect:          { w: 240, h: 132 },
    round:         { w: 240, h: 132 },
    capsule:       { w: 214, h: 68 },
    circle:        { w: 156, h: 156 },
    connector:     { w: 104, h: 104 },
    diamond:       { w: 228, h: 156 },
    hex:           { w: 232, h: 112 },
    parallelogram: { w: 240, h: 100 },
    subprocess:    { w: 240, h: 112 },
    document:      { w: 240, h: 128 },
    'manual-op':   { w: 240, h: 104 },
    'manual-input': { w: 240, h: 100 },
    offpage:       { w: 160, h: 128 },
    display:       { w: 232, h: 100 },
    database:      { w: 180, h: 132 },
    delay:         { w: 210, h: 104 },
    note:          { w: 240, h: 136 }
  };
  const SHAPE_LABELS = {
    rect: '矩形(过程)', round: '圆角矩形', capsule: '胶囊(终端)', circle: '圆形', connector: '小圆连接符', diamond: '菱形(判断)',
    hex: '六边形(准备)', parallelogram: '平行四边形(输入/输出)', subprocess: '子流程(双边条)', document: '文档(波浪底)',
    'manual-op': '手动操作(倒梯形)', 'manual-input': '手动输入(斜顶)', offpage: '离页连接符', display: '显示(尖头)',
    database: '数据库(圆柱)', delay: '延迟/等待(D形)', note: '注释框'
  };
  const SVG_SHAPES = {
    diamond: 1, hex: 1, parallelogram: 1, document: 1, note: 1,
    subprocess: 1, 'manual-op': 1, 'manual-input': 1, offpage: 1, display: 1, database: 1, delay: 1
  };

  const LINK_KINDS = {
    flow:     { label: '流程/先后', color: '#2563EB', dash: '' },
    precede:  { label: '前置条件', color: '#0D9488', dash: '' },
    cause:    { label: '因果',     color: '#D97706', dash: '' },
    contrast: { label: '对比',     color: '#DC2626', dash: '7 5' },
    assoc:    { label: '关联',     color: '#94A3B8', dash: '3 5' }
  };
  const ROUTES = { curve: '曲线', straight: '直线', ortho: '折线' };
  const ARROWS = { end: '单向', both: '双向', none: '无箭头' };
  const EDGE_MODES = { default: '默认蓝', source: '跟随源方块', target: '跟随目标方块', custom: '自定义固定色' };

  // 跟随方块颜色：边框色（主色/强调色）> 填充色 > 类型色
  function followColor(n) {
    if (!n) return '#2563EB';
    const s = n.map && n.map.style;
    if (s && s.border) return s.border;
    if (s && s.fill) return s.lightBg ? '#2563EB' : s.fill;
    const ft = n.map && n.map.flowType && FLOW_TYPES[n.map.flowType];
    return ft ? ft.color : '#64748B';
  }

  // 连线颜色规则：默认蓝（按关系类型）/ 跟随源方块 / 跟随目标方块 / 自定义固定色
  function edgeColor(link, a, b) {
    const mode = (link && link.edgeMode) || 'default';
    if (mode === 'source') return followColor(a);
    if (mode === 'target') return followColor(b);
    if (mode === 'custom') return (link.edgeStyle && link.edgeStyle.color) || '#2563EB';
    if (link && link.media) return '#DB2777';
    const kind = LINK_KINDS[link && link.kind] ? LINK_KINDS[link.kind] : LINK_KINDS.assoc;
    return kind.color;
  }

  const GROUPS = {
    frame: '分组框', lane: '泳道 / 分区', zone: '注释分区'
  };
  // 「添加流程」面板图标：与添加块一致的线性 SVG（上图下文）
  const SVG_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">';
  const FLOW_ICONS = {
    start: SVG_OPEN + '<rect x="2.5" y="7" width="19" height="10" rx="5"/><path d="M9.6 9.2l5 2.8-5 2.8z" fill="currentColor" stroke="none"/></svg>',
    process: SVG_OPEN + '<rect x="3" y="6.5" width="18" height="11" rx="2"/></svg>',
    decision: SVG_OPEN + '<path d="M12 3.5l8.5 8.5L12 20.5 3.5 12z"/></svg>',
    subprocess: SVG_OPEN + '<rect x="3" y="6" width="18" height="12" rx="1.5"/><path d="M7 6v12M17 6v12"/></svg>',
    io: SVG_OPEN + '<path d="M8 6h13l-5 12H3z"/></svg>',
    end: SVG_OPEN + '<rect x="2.5" y="7.5" width="19" height="9" rx="4.5"/><rect x="9.2" y="10.6" width="5.6" height="2.8" rx=".8" fill="currentColor" stroke="none"/></svg>',
    document: SVG_OPEN + '<path d="M5 4.5h14v11.5c-2.4-1.8-4.6 1.7-7 0s-4.6 1.7-7 0z"/><path d="M8.5 9.5h7M8.5 12.5h4.5"/></svg>',
    'manual-op': SVG_OPEN + '<path d="M3 6h18l-3.2 12H6.2z"/></svg>',
    'manual-in': SVG_OPEN + '<path d="M5.5 9.5L20 5.5V18H4z"/></svg>',
    offpage: SVG_OPEN + '<path d="M4 4.5h16v10.5L12 20l-8-5z"/></svg>',
    display: SVG_OPEN + '<path d="M7 6h13l-3.3 6 3.3 6H7a4.5 4.5 0 0 1 0-12z"/></svg>',
    database: SVG_OPEN + '<ellipse cx="12" cy="6.5" rx="7" ry="2.8"/><path d="M5 6.5v11c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-11"/><path d="M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/></svg>',
    connector: SVG_OPEN + '<circle cx="12" cy="12" r="6"/></svg>',
    delay: SVG_OPEN + '<path d="M3 6h9.5a6 6 0 0 1 0 12H3z"/></svg>',
    prep: SVG_OPEN + '<path d="M6.5 5.5h11l3.5 6.5-3.5 6.5h-11L3 12z"/></svg>',
    note: SVG_OPEN + '<path d="M5 4h14v10l-5 5H5z"/><path d="M15 19v-5h4"/><path d="M8 8.5h7M8 12h4"/></svg>',
    media: SVG_OPEN + '<rect x="3" y="5" width="18" height="14" rx="2.2"/><circle cx="8.3" cy="10" r="1.6"/><path d="M4 16.5l4.5-4 3.5 3 3-2 5 4"/></svg>',
    lane: SVG_OPEN + '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 12h18"/></svg>',
    zone: SVG_OPEN + '<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 2.6"/></svg>'
  };
  // 「笔记形状」分组图标（按形状 key 取名，与上面按流程类型 key 的 FLOW_ICONS 分开，避免 note 键互相顶掉）
  const SHAPE_ICONS = {
    round: SVG_OPEN + '<path d="M4 7h9.5M4 11.5h7.5M4 16h5"/><path d="M14.6 16.2l4.6-4.6 2.2 2.2-4.6 4.6-2.9.7z"/></svg>',
    rect: SVG_OPEN + '<rect x="3" y="6" width="18" height="12" rx="1.4"/></svg>',
    circle: SVG_OPEN + '<ellipse cx="12" cy="12" rx="8.6" ry="6.4"/></svg>',
    capsule: SVG_OPEN + '<rect x="2.5" y="7.5" width="19" height="9" rx="4.5"/></svg>',
    diamond: SVG_OPEN + '<path d="M12 3.5l8.5 8.5L12 20.5 3.5 12z"/></svg>',
    hex: SVG_OPEN + '<path d="M6.5 5.5h11l3.5 6.5-3.5 6.5h-11L3 12z"/></svg>',
    parallelogram: SVG_OPEN + '<path d="M8 6h13l-5 12H3z"/></svg>',
    note: SVG_OPEN + '<path d="M4 5.5h16v10.5H11.2L6.8 19.8V16H4z"/></svg>'
  };

  const DEFAULT_BLOCKS = {
    start: [{ type: 'paragraph', text: '触发条件 / 输入边界。' }],
    process: [{ type: 'paragraph', text: '' }],
    decision: [{ type: 'paragraph', text: '判断条件（在标签里写「是 / 否」分支）' }],
    subprocess: [{ type: 'paragraph', text: '' }],
    io: [{ type: 'paragraph', text: '' }],
    end: [{ type: 'paragraph', text: '' }],
    note: [{ type: 'paragraph', text: '' }],
    media: [{ type: 'paragraph', text: '' }],
    concept: [{ type: 'paragraph', text: '' }]
  };

  // ---------- geometry ----------
  function roundedRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    return `M ${x + r} ${y} H ${x + w - r} Q ${x + w} ${y} ${x + w} ${y + r} V ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} H ${x + r} Q ${x} ${y + h} ${x} ${y + h - r} V ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;
  }

  function shapePath(shape, w, h) {
    const p = 1.5;
    const f = n => n.toFixed(1);
    if (shape === 'diamond') return `M ${w / 2} ${p} L ${w - p} ${h / 2} L ${w / 2} ${h - p} L ${p} ${h / 2} Z`;
    if (shape === 'hex') {
      const ins = Math.min(w * 0.17, 38);
      return `M ${ins} ${p} H ${w - ins} L ${w - p} ${h / 2} L ${w - ins} ${h - p} H ${ins} L ${p} ${h / 2} Z`;
    }
    if (shape === 'parallelogram') {
      const sk = Math.min(w * 0.15, 34);
      return `M ${f(sk)} ${p} H ${w - p} L ${f(w - sk)} ${h - p} H ${p} Z`;
    }
    if (shape === 'subprocess') {
      const bar = Math.min(w * 0.12, 26);
      return roundedRect(p, p, w - 2 * p, h - 2 * p, 4) +
        ` M ${f(p + bar)} ${p + 8} V ${h - p - 8} M ${f(w - p - bar)} ${p + 8} V ${h - p - 8}`;
    }
    if (shape === 'document') {
      // 波浪底文档（标准 Document 符号）
      const r = 10, wy = h - p, amp = Math.min(h * 0.13, 14);
      return `M ${r} ${p} H ${w - r} Q ${w - p} ${p} ${w - p} ${p + r} V ${f(wy - amp * 0.9)} ` +
        `C ${f(w * 0.78)} ${f(wy - amp * 2.2)} ${f(w * 0.66)} ${f(wy + amp * 0.6)} ${f(w * 0.5)} ${f(wy - amp * 0.8)} ` +
        `S ${f(w * 0.22)} ${f(wy + amp * 0.2)} ${f(p + r)} ${f(wy - amp * 0.9)} ` +
        `V ${p + r} Q ${p} ${p} ${r} ${p} Z`;
    }
    if (shape === 'manual-op') {
      const sk = Math.min(w * 0.16, 32);
      return `M ${p} ${p} H ${w - p} L ${f(w - sk)} ${h - p} H ${f(sk)} Z`;
    }
    if (shape === 'manual-input') {
      const sk = Math.min(h * 0.24, 22);
      return `M ${p} ${f(p + sk)} L ${w - p} ${p} V ${h - p} H ${p} Z`;
    }
    if (shape === 'offpage') {
      const tip = Math.min(h * 0.3, 34);
      return `M ${p} ${p} H ${w - p} V ${f(h - p - tip)} L ${f(w / 2)} ${h - p} L ${p} ${f(h - p - tip)} Z`;
    }
    if (shape === 'display') {
      const x0 = Math.min(w * 0.18, 34), lp = Math.min(w * 0.16, 30);
      return `M ${f(x0)} ${p} H ${f(w - lp)} L ${w - p} ${f(h / 2)} L ${f(w - lp)} ${h - p} H ${f(x0)} ` +
        `Q ${p} ${f(h * 0.72)} ${p} ${f(h / 2)} Q ${p} ${f(h * 0.28)} ${f(x0)} ${p} Z`;
    }
    if (shape === 'database') {
      const ry = Math.min(h * 0.16, 20), cy = p + ry, by = h - p - ry, rx = w / 2 - p;
      const ky = ry * 1.33;
      return `M ${p} ${f(cy)} C ${p} ${f(cy - ky)} ${w - p} ${f(cy - ky)} ${w - p} ${f(cy)} ` +
        `V ${f(by)} C ${w - p} ${f(by + ky)} ${p} ${f(by + ky)} ${p} ${f(by)} Z ` +
        `M ${p} ${f(cy)} C ${p} ${f(cy + ky)} ${w - p} ${f(cy + ky)} ${w - p} ${f(cy)}`;
    }
    if (shape === 'delay') {
      const rr = Math.min((h - 2 * p) / 2, w * 0.4);
      const arcX = w - p - rr, cx = arcX, cy = h / 2;
      return `M ${p} ${f(cy)} Q ${p} ${p} ${p + Math.min(14, rr)} ${p} H ${f(arcX)} ` +
        `A ${f(rr)} ${f(rr)} 0 0 1 ${f(arcX)} ${h - p} H ${p + Math.min(14, rr)} Q ${p} ${h - p} ${p} ${f(cy)} Z`;
    }
    if (shape === 'note') {
      const f2 = Math.min(w * 0.13, 26), r = 12;
      return `M ${r + 10} ${p} H ${w - f2} L ${w - p} ${f2} V ${h - r} Q ${w - p} ${h - p} ${w - r} ${h - p} H ${r} Q ${p} ${h - p} ${p} ${h - r} V ${r + 8} Q ${p} ${r + 8} ${r + 10} ${p} Z M ${w - f2} ${p} V ${f2} H ${w - p}`;
    }
    if (shape === 'connector' || shape === 'circle') {
      const r = Math.min(w, h) / 2 - p;
      return `M ${f(w / 2)} ${f(h / 2 - r)} A ${f(r)} ${f(r)} 0 1 1 ${f(w / 2)} ${f(h / 2 + r)} A ${f(r)} ${f(r)} 0 1 1 ${f(w / 2)} ${f(h / 2 - r)} Z`;
    }
    return roundedRect(p, p, w - 2 * p, h - 2 * p, 12);
  }

  function geom(node) {
    const m = (node && node.map) || {};
    const ft = m.flowType && FLOW_TYPES[m.flowType] ? FLOW_TYPES[m.flowType] : null;
    let shape = m.shape;
    if (!shape) shape = ft ? ft.shape : 'round';
    if (!SHAPES[shape]) shape = 'round';
    const def = SHAPES[shape];
    const w = Number(m.w) > 20 ? Number(m.w) : def.w;
    const h = Number(m.h) > 20 ? Number(m.h) : def.h;
    return { x: m.x || 0, y: m.y || 0, w, h, shape, flowType: ft ? m.flowType : null };
  }

  function center(g) { return { x: g.x + g.w / 2, y: g.y + g.h / 2 }; }

  // ---------- edge routing ----------
  function routeEdge(route, a, b) {
    const ac = center(a), bc = center(b);
    const dx = bc.x - ac.x, dy = bc.y - ac.y;
    const horizontal = Math.abs(dx) >= Math.abs(dy) * 0.9;
    let sx, sy, tx, ty, dirX = 0, dirY = 0;
    if (horizontal) {
      // 平行四边形：中高处的真实轮廓向右/内偏移半个斜边
      const sk = g => (g.shape === 'parallelogram' ? Math.min(g.w * 0.15, 34) / 2 : 0);
      if (dx >= 0) { sx = a.x + a.w - sk(a); sy = ac.y; tx = b.x + sk(b); ty = bc.y; dirX = 1; }
      else { sx = a.x + sk(a); sy = ac.y; tx = b.x + b.w - sk(b); ty = bc.y; dirX = -1; }
    } else {
      if (dy >= 0) { sx = ac.x; sy = a.y + a.h; tx = bc.x; ty = b.y; dirY = 1; }
      else { sx = ac.x; sy = a.y; tx = bc.x; ty = b.y + b.h; dirY = -1; }
    }
    let d, mx, my;
    if (route === 'straight') {
      d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)}`;
      mx = (sx + tx) / 2; my = (sy + ty) / 2;
    } else if (route === 'ortho') {
      if (dirX !== 0) {
        const midX = (sx + tx) / 2;
        d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} H ${midX.toFixed(1)} V ${ty.toFixed(1)} H ${tx.toFixed(1)}`;
        mx = midX; my = (sy + ty) / 2;
      } else {
        const midY = (sy + ty) / 2;
        d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} V ${midY.toFixed(1)} H ${tx.toFixed(1)} V ${ty.toFixed(1)}`;
        mx = (sx + tx) / 2; my = midY;
      }
    } else {
      let c1x, c1y, c2x, c2y;
      if (dirX !== 0) {
        const off = Math.max(46, Math.abs(tx - sx) * 0.45);
        c1x = sx + dirX * off; c1y = sy; c2x = tx - dirX * off; c2y = ty;
      } else {
        const off = Math.max(42, Math.abs(ty - sy) * 0.45);
        c1x = sx; c1y = sy + dirY * off; c2x = tx; c2y = ty - dirY * off;
      }
      d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${tx.toFixed(1)} ${ty.toFixed(1)}`;
      mx = 0.125 * sx + 0.375 * c1x + 0.375 * c2x + 0.125 * tx;
      my = 0.125 * sy + 0.375 * c1y + 0.375 * c2y + 0.125 * ty;
    }
    return { d, mx, my, sx, sy, tx, ty };
  }

  function defsSVG(k, extraColors) {
    let out = '<defs>';
    Object.keys(LINK_KINDS).forEach(key => {
      const c = LINK_KINDS[key].color;
      out += `<marker id="mk-${key}-end" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="${c}"/></marker>`;
      out += `<marker id="mk-${key}-start" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 10 1 L 1 5 L 10 9 z" fill="${c}"/></marker>`;
    });
    // 动态颜色箭头（跟随源/目标方块颜色、自定义固定色）
    (extraColors || []).forEach((c, i) => {
      out += `<marker id="mk-c${i}-end" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="${c}"/></marker>`;
      out += `<marker id="mk-c${i}-start" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 10 1 L 1 5 L 10 9 z" fill="${c}"/></marker>`;
    });
    out += `<marker id="mk-sel-end" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="#2563EB"/></marker>`;
    out += `<marker id="mk-sel-start" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 10 1 L 1 5 L 10 9 z" fill="#2563EB"/></marker>`;
    out += `<marker id="mk-media-end" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="#DB2777"/></marker>`;
    out += `<marker id="mk-media-start" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 10 1 L 1 5 L 10 9 z" fill="#DB2777"/></marker>`;
    out += '</defs>';
    return out;
  }

  function edgeSVG(link, a, b, ctx) {
    ctx = ctx || {};
    const k = ctx.k || 1;
    const kindKey = LINK_KINDS[link.kind] ? link.kind : 'assoc';
    const kind = LINK_KINDS[kindKey];
    const route = ROUTES[link.route] ? link.route : 'curve';
    const arrow = ARROWS[link.arrow] ? link.arrow : 'end';
    const r = routeEdge(route, a, b);
    const isMediaLink = !!link.media;
    const es = (link.edgeStyle && typeof link.edgeStyle === 'object') ? link.edgeStyle : {};
    const sel = !!ctx.selected;
    const color = (isMediaLink && !ctx.color) ? '#DB2777' : (ctx.color || kind.color);
    const baseW = (Number(es.width) > 0 ? Number(es.width) : (isMediaLink ? 2.2 : 1.8));
    // 选中时不再强制改蓝色：保留自定义/跟随色，仅加粗 + 柔光（CSS .edge.selected），改色即时可见
    const sw = ((sel ? Math.max(2.4, baseW + 0.6) : baseW) / k).toFixed(3);
    const dashSpec = es.dash === 'dashed' ? '7 5' : (es.dash === 'dotted' ? '2 4' : null);
    const kindDash = (isMediaLink && !kind.dash) ? '' : kind.dash;
    const useDash = dashSpec || kindDash;
    const dash = useDash ? ' stroke-dasharray="' + useDash.split(' ').map(v => (v / k).toFixed(2)).join(' ') + '"' : '';
    const mk = ctx.mk || (isMediaLink ? 'media' : kindKey);
    const markerEnd = arrow === 'none' ? '' : ` marker-end="url(#mk-${mk}-end)"`;
    const markerStart = arrow === 'both' ? ` marker-start="url(#mk-${mk}-start)"` : '';
    let html = `<g class="edge${sel ? ' selected' : ''}" style="opacity:${ctx.dim ? 0.22 : 1}">`;
    html += `<path class="edge-line" d="${r.d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash}${markerEnd}${markerStart}/>`;
    html += `<path class="edge-hit" data-link-id="${U.esc(link.id)}" d="${r.d}" fill="none" stroke="transparent" stroke-width="${(16 / k).toFixed(2)}" pointer-events="stroke"/>`;
    const label = String(link.label || '').trim();
    if (label) {
      const fs = (12 / k).toFixed(2), halo = (5.5 / k).toFixed(2);
      html += `<text x="${r.mx.toFixed(1)}" y="${(r.my - 8 / k).toFixed(1)}" text-anchor="middle" class="link-label" font-size="${fs}" fill="${es.labelColor || color}" style="paint-order:stroke;stroke:#ffffff;stroke-width:${halo}px;stroke-linejoin:round;font-weight:${sel ? 650 : 500}">${U.esc(label)}</text>`;
    }
    html += '</g>';
    return html;
  }

  // ---------- mini previews & badges on cards ----------
  function firstImage(node) {
    const blocks = node.doc_blocks || [];
    for (const b of blocks) {
      if (b.type === 'media' && b.src) return b.src;
      if (b.type === 'compare' && b.left && b.left.src) return b.left.src;
    }
    return null;
  }

  function hasWidget(node) {
    return (node.doc_blocks || []).some(b => b.type === 'widget');
  }

  function sparkSVG(node) {
    // tiny deterministic preview curve derived from the first widget's params
    const b = (node.doc_blocks || []).find(x => x.type === 'widget');
    const p = (b && b.params) || {};
    const seedVals = Object.keys(p).filter(k => typeof p[k] === 'number');
    const base = seedVals.length ? (seedVals.reduce((s, k) => s + Math.abs(Number(p[k])), 0) % 7) + 2 : 3;
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const y = 1 - (Math.sin(t * Math.PI * 0.9) * 0.82 + (base % 3) * 0.05 * t);
      pts.push((3 + t * 44).toFixed(1) + ',' + (3 + y * 24).toFixed(1));
    }
    return `<svg class="np-spark" viewBox="0 0 50 32" aria-hidden="true"><polyline points="${pts.join(' ')}" fill="none" stroke="#2563EB" stroke-width="2" stroke-linecap="round"/><circle cx="47" cy="${(3 + (1 - 0.82) * 24).toFixed(1)}" r="2.4" fill="#2563EB"/></svg>`;
  }

  function firstViz(node) {
    return (node.doc_blocks || []).find(b => b.type === 'viz');
  }

  function firstMedia(node) {
    const blocks = node.doc_blocks || [];
    for (const b of blocks) {
      if (b.type === 'media' && b.src) return b;
    }
    return null;
  }

  // 方块预留给 viz 卡片 / 滑块迷你曲线；媒体（图片/GIF/视频）改由 SKW.NodeMedia 按节点媒体模式渲染
  function previewHTML(node) {
    const viz = firstViz(node);
    if (viz && window.SKW && SKW.Viz && typeof SKW.Viz.previewSVG === 'function') {
      try { return `<div class="node-preview node-preview-viz" data-viz-kind="${U.esc(viz.kind || '')}">${SKW.Viz.previewSVG(viz)}</div>`; } catch (e) { /* fall through */ }
    }
    if (hasWidget(node)) return `<div class="node-preview">${sparkSVG(node)}</div>`;
    return '';
  }

  // 正文纯文本（段落 > 标题 > 引用 > 媒体图注）
  function blockPlainText(b) {
    if (!b) return '';
    if (typeof b.text === 'string' && b.text.trim()) return b.text;
    if (typeof b.html === 'string' && b.html.trim()) {
      return b.html.replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"');
    }
    if (b.type === 'media' && b.caption) return b.caption;
    if (b.type === 'quote' && b.source && b.source.text) return b.source.text;
    return '';
  }

  // 摘要只读取「概括」块（summary）；没有概括块时留空，绝不回退正文/标题/公式/代码/引用
  function extractSummary(node, maxLen) {
    maxLen = maxLen || 64;
    if (!node) return '';
    const blocks = node.doc_blocks || [];
    let text = '';
    for (const b of blocks) {
      if (!b || b.type !== 'summary') continue;
      const t = String(b.text || '').replace(/\s+/g, ' ').trim();
      if (t) { text = t; break; }
    }
    if (!text) return '';
    if (text.length > maxLen) text = text.slice(0, maxLen - 1).replace(/[\s,，、；;：:]+$/, '') + '…';
    return text;
  }

  function summaryOf(node) {
    return extractSummary(node, 62);
  }

  function linkCount(nodeId) {
    return (Store.state.links || []).filter(l => l.from === nodeId || l.to === nodeId).length;
  }

  // ---------- layout (layered left -> right) ----------
  function computeLayers(ids, links) {
    const out = {};
    ids.forEach(id => { out[id] = []; });
    const set = new Set(ids);
    links.forEach(l => { if (out[l.from] && set.has(l.to) && l.from !== l.to) out[l.from].push(l.to); });
    const layer = {};
    const roots = ids.filter(id => !links.some(l => l.to === id && l.from !== l.to));
    const startList = roots.length ? roots : [ids[0]];
    const q = startList.map(id => ({ id, d: 0 }));
    const expanded = new Set();
    while (q.length) {
      const cur = q.shift();
      if (layer[cur.id] === undefined || cur.d > layer[cur.id]) layer[cur.id] = cur.d;
      if (expanded.has(cur.id)) continue; // stops cycle re-expansion
      expanded.add(cur.id);
      out[cur.id].forEach(nx => q.push({ id: nx, d: cur.d + 1 }));
    }
    let maxL = 0;
    Object.keys(layer).forEach(id => { if (layer[id] > maxL) maxL = layer[id]; });
    ids.forEach(id => { if (layer[id] === undefined) layer[id] = maxL + 1; });
    return layer;
  }

  function miniSize(flowType) {
    const s = (FLOW_TYPES[flowType] || FLOW_TYPES.concept).shape;
    const t = {
      capsule: [150, 44], round: [158, 60], rect: [158, 60], diamond: [146, 86], document: [160, 62], parallelogram: [162, 54],
      note: [158, 60], circle: [88, 88], connector: [64, 64], hex: [158, 54], subprocess: [160, 58], 'manual-op': [160, 56],
      'manual-input': [160, 56], offpage: [112, 68], display: [160, 54], database: [124, 72], delay: [146, 58]
    };
    const wh = t[s] || t.round;
    return { w: wh[0], h: wh[1], shape: s };
  }

  function virtualLayout(flow, opts) {
    opts = opts || {};
    const state = Store.state;
    const ids = (flow.nodeIds || []).filter(id => state.nodes.some(n => n.id === id));
    const set = new Set(ids);
    const links = (state.links || []).filter(l => set.has(l.from) && set.has(l.to));
    const layer = computeLayers(ids, links);
    const sizes = {};
    ids.forEach(id => {
      const n = state.nodes.find(x => x.id === id);
      sizes[id] = opts.mini ? miniSize(n.map.flowType) : geom(n);
    });
    const cols = {};
    ids.forEach(id => { const L = layer[id]; (cols[L] = cols[L] || []).push(id); });
    const colKeys = Object.keys(cols).map(Number).sort((a, b) => a - b);
    const colGap = opts.mini ? 44 : 110, rowGap = opts.mini ? 20 : 56;
    const pos = {};
    let x = 0;
    colKeys.forEach(ck => {
      const col = cols[ck];
      const colW = Math.max.apply(null, col.map(id => sizes[id].w));
      const totalH = col.reduce((s, id) => s + sizes[id].h, 0) + rowGap * (col.length - 1);
      let y = -totalH / 2;
      col.forEach(id => {
        const s = sizes[id];
        pos[id] = { x: x + (colW - s.w) / 2, y, w: s.w, h: s.h, shape: s.shape, node: state.nodes.find(n => n.id === id) };
        y += s.h + rowGap;
      });
      x += colW + colGap;
    });
    return { pos, links, layers: layer };
  }

  function shave(s, n) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function diagramSVG(flow) {
    const v = virtualLayout(flow, { mini: true });
    const ids = Object.keys(v.pos);
    if (!ids.length) return '<div class="cmp-empty">该方案暂无节点</div>';
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    ids.forEach(id => {
      const p = v.pos[id];
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x + p.w); maxY = Math.max(maxY, p.y + p.h);
    });
    const pad = 14;
    minX -= pad; minY -= pad; maxX += pad; maxY += pad;
    let out = `<svg class="cmp-svg" viewBox="${minX.toFixed(0)} ${minY.toFixed(0)} ${(maxX - minX).toFixed(0)} ${(maxY - minY).toFixed(0)}" preserveAspectRatio="xMidYMid meet" role="img">`;
    out += '<defs><marker id="cmp-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="#64748B"/></marker></defs>';
    v.links.forEach(l => {
      const a = v.pos[l.from], b = v.pos[l.to];
      if (!a || !b) return;
      const kind = LINK_KINDS[l.kind] || LINK_KINDS.assoc;
      const r = routeEdge(ROUTES[l.route] ? l.route : 'curve', a, b);
      out += `<path d="${r.d}" fill="none" stroke="${kind.color}" stroke-width="1.5"${kind.dash ? ` stroke-dasharray="${kind.dash}"` : ''} marker-end="url(#cmp-arrow)"/>`;
      if (l.label) out += `<text x="${r.mx.toFixed(1)}" y="${(r.my - 5).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="${kind.color}" style="paint-order:stroke;stroke:#fff;stroke-width:3px">${U.esc(shave(l.label, 8))}</text>`;
    });
    ids.forEach(id => {
      const p = v.pos[id];
      const ft = FLOW_TYPES[p.node.map.flowType] || FLOW_TYPES.concept;
      if (SVG_SHAPES[p.shape]) {
        out += `<path d="${shapePath(p.shape, p.w, p.h)}" transform="translate(${p.x} ${p.y})" fill="#fff" stroke="${ft.color}" stroke-width="1.5"/>`;
      } else {
        const rx = p.shape === 'capsule' ? p.h / 2 : ((p.shape === 'circle' || p.shape === 'connector') ? p.w / 2 : 11);
        out += `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${rx}" fill="#fff" stroke="${ft.color}" stroke-width="1.5"/>`;
      }
      const isD = p.shape === 'diamond';
      const raw = String(p.node.title || '').replace(/\s+/g, ' ').trim();
      const lines = isD ? [raw.slice(0, 5), raw.slice(5, 10) + (raw.length > 10 ? '…' : '')].filter(Boolean) : [shave(raw, 12)];
      const fs = isD ? 9.5 : 11;
      const startY = p.y + p.h / 2 + (lines.length > 1 ? -1 : 4);
      lines.forEach((ln, i) => {
        out += `<text x="${(p.x + p.w / 2).toFixed(1)}" y="${(startY + i * 11).toFixed(1)}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="#111827">${U.esc(ln)}</text>`;
      });
      if (ft.label && p.node.map.flowType) {
        out += `<text x="${(p.x + p.w / 2).toFixed(1)}" y="${(p.y + 13).toFixed(1)}" text-anchor="middle" font-size="8" fill="${ft.color}">${U.esc(ft.label)}</text>`;
      }
    });
    out += '</svg>';
    return out;
  }

  // ---------- dock groups / search / edge prefs (module state) ----------
  let dockGroups = null;      // {basic:true, std:false, ext:false, links:false}
  let dockSearch = '';
  const DOCK_GROUPS_KEY = 'skw_dock_groups_v1';
  const DOCK_GROUP_KEYS = ['basic', 'std', 'ext', 'links'];
  function loadDockGroups() {
    if (dockGroups) return dockGroups;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(DOCK_GROUPS_KEY) || 'null'); } catch (e) { saved = null; }
    dockGroups = Object.assign({ basic: true, std: false, ext: false, links: false }, saved && typeof saved === 'object' ? saved : {});
    return dockGroups;
  }
  function saveDockGroups() {
    try { localStorage.setItem(DOCK_GROUPS_KEY, JSON.stringify(dockGroups || {})); } catch (e) { /* ignore */ }
  }
  // 新节点落点：无 dropAt 时优先接在上一个节点右侧，碰撞则向下顺延，避免连续插入叠成一团
  function findFreeSpot(def, dropAt, prevId) {
    const state = Store.state;
    if (dropAt) return { x: Math.round(dropAt.x - def.w / 2), y: Math.round(dropAt.y - def.h / 2) };
    const nodes = state.nodes || [];
    let x, y;
    const prev = prevId && nodes.find(n => n.id === prevId);
    if (prev) {
      const pg = geom(prev);
      x = Math.round(pg.x + pg.w + 96);
      y = Math.round(pg.y + (pg.h - def.h) / 2);
    } else {
      const c = SKW.Canvas.centerWorld();
      x = Math.round(c.x - def.w / 2);
      y = Math.round(c.y - def.h / 2);
    }
    const hits = (px, py) => nodes.some(n => {
      if (prevId && n.id === prevId) return false;
      const g = geom(n);
      return px < g.x + g.w + 20 && px + def.w + 20 > g.x && py < g.y + g.h + 20 && py + def.h + 20 > g.y;
    });
    let guard = 0;
    while (hits(x, y) && guard < 60) { y += def.h + 44; guard++; }
    return { x, y };
  }

  // 虚拟笔记 / 形状节点列表（只在当前 Flow 画布，不进左侧文件树）
  const VNOTE_ITEMS = [
    { type: 'vnote', shape: 'round', label: '笔记', glyph: '✎', tip: '插入虚拟笔记（圆角矩形）：仅当前 Flow 画布，不进左侧文件树' },
    { type: 'vnote-rect', shape: 'rect', label: '矩形', glyph: '▭', tip: '虚拟形状 · 矩形' },
    { type: 'vnote-circle', shape: 'circle', label: '圆形/椭圆', glyph: '◯', tip: '虚拟形状 · 圆形/椭圆' },
    { type: 'vnote-capsule', shape: 'capsule', label: '胶囊', glyph: '⬭', tip: '虚拟形状 · 胶囊' },
    { type: 'vnote-diamond', shape: 'diamond', label: '菱形', glyph: '◇', tip: '虚拟形状 · 菱形' },
    { type: 'vnote-hex', shape: 'hex', label: '六边形', glyph: '⬡', tip: '虚拟形状 · 六边形' },
    { type: 'vnote-parallelogram', shape: 'parallelogram', label: '平行四边形', glyph: '▱', tip: '虚拟形状 · 平行四边形' },
    { type: 'vnote-note', shape: 'note', label: '注释框', glyph: '▤', tip: '虚拟形状 · 注释框' }
  ];
  const VNOTE_STYLE = { color: '#A16207', bg: '#FEFCE8' };

  // ---------- FlowMap object ----------
  const FlowMap = SKW.FlowMap = {
    FLOW_TYPES, SHAPES, SHAPE_LABELS, SVG_SHAPES, LINK_KINDS, ROUTES, ARROWS, GROUPS, EDGE_MODES,
    geom, shapePath, routeEdge, defsSVG, edgeSVG, edgeColor, followColor, previewHTML, summaryOf, extractSummary, linkCount,
    virtualLayout, diagramSVG, hasWidget, firstImage, firstMedia,
    lastNodeId: null, lastFlowId: null,
    _dockOpen: false,
    _replaceId: null,
    _edgePrefs: null,
    _noteEditor: null,
    _noteEditorOff: null,

    init() {
      // mode toggle
      const mMap = document.getElementById('btn-mode-map');
      if (mMap) mMap.addEventListener('click', () => this.setMode('map'));
      const mGraph = document.getElementById('btn-mode-graph');
      if (mGraph) mGraph.addEventListener('click', () => this.setMode('graph'));
      // Create「添加流程」入口（在添加块左边）：打开浮动面板并收起 Create 面板
      const addFlowBtn = document.getElementById('btn-add-flow');
      if (addFlowBtn) addFlowBtn.addEventListener('click', e => { e.stopPropagation(); this.onCreateEntry(); });
      // flowchart insert bar (kept hidden for compatibility)
      const flowBar = document.getElementById('flow-bar');
      if (flowBar) flowBar.addEventListener('click', () => this.toggleDock());
      this._initDrawerChrome();
      // dock（统一代理到 #flow-drawer-body，流程节点 / 笔记形状 / 连线操作三个分组都能点击/拖入）
      const dock = document.getElementById('dock-grid');
      if (dock) {
        const dockPanel = document.getElementById('flow-drawer-body') || dock;
        let suppressClick = false;
        // 分组折叠 / 搜索（添加流程面板）
        this._initDrawerUi(dockPanel);
        dockPanel.addEventListener('click', e => {
          const catTitle = e.target.closest('.add-cat-title');
          if (catTitle) {
            const cat = catTitle.closest('.add-cat');
            if (cat) {
              const key = cat.dataset.dockGroup || '';
              const open = !cat.classList.contains('open');
              cat.classList.toggle('open', open);
              cat.classList.toggle('collapsed', !open);
              catTitle.setAttribute('aria-expanded', String(open));
              const gs = loadDockGroups();
              if (key) { gs[key] = open; saveDockGroups(); }
              return;
            }
          }
          const b = e.target.closest('button[data-type]');
          if (!b) return;
          if (suppressClick) { suppressClick = false; return; }
          if (this._replaceId) this.applyReplace(b.dataset.type);
          else this.addFlowNode(b.dataset.type);
        });
        // 「连线与布局」区里的线型 / 箭头 / 标签（作用于选中连线；没选中则记为新连线默认）
        dockPanel.addEventListener('change', e => {
          const id = e.target && e.target.id;
          if (id !== 'dock-edge-route' && id !== 'dock-edge-arrow') return;
          const prefs = this.edgePrefs();
          if (id === 'dock-edge-route') prefs.route = e.target.value;
          else prefs.arrow = e.target.value;
          try { localStorage.setItem('skw_edge_prefs_v1', JSON.stringify(prefs)); } catch (err) { /* ignore */ }
          if (SKW.app.selectedLinkId) {
            this.updateSelectedLink(id === 'dock-edge-route' ? { route: prefs.route } : { arrow: prefs.arrow });
          } else {
            SKW.app.toast('已设为新连线默认' + (id === 'dock-edge-route' ? '线型：' + (ROUTES[prefs.route] || prefs.route) : '箭头：' + (ARROWS[prefs.arrow] || prefs.arrow)));
          }
        });
        dockPanel.addEventListener('input', e => {
          if (e.target && e.target.id === 'dock-edge-label' && SKW.app.selectedLinkId) {
            this.updateSelectedLink({ label: e.target.value });
          }
        });
        // drag a palette item straight onto the canvas → create it at the drop point
        dockPanel.addEventListener('pointerdown', e => {
          if (this._replaceId) return; // 替换面板只点选，不拖拽新建
          const b = e.target.closest && e.target.closest('button[data-type]');
          if (!b || e.button !== 0) return;
          const type = b.dataset.type;
          const sx = e.clientX, sy = e.clientY;
          let ghost = null;
          const onMove = ev => {
            if (!ghost && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 6) return;
            if (!ghost) {
              ghost = document.createElement('div');
              ghost.className = 'dock-ghost';
              ghost.textContent = '+' + (b.querySelector('.dock-lbl') ? b.querySelector('.dock-lbl').textContent : type);
              document.body.appendChild(ghost);
            }
            ghost.style.left = ev.clientX + 'px';
            ghost.style.top = ev.clientY + 'px';
            const vp = document.getElementById('canvas-viewport');
            const r = vp.getBoundingClientRect();
            const over = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
            ghost.classList.toggle('over', over);
          };
          const onUp = ev => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            if (!ghost) return; // plain click → handled by the click listener (centre insert)
            ghost.remove();
            suppressClick = true;
            setTimeout(() => { suppressClick = false; }, 60);
            const vp = document.getElementById('canvas-viewport');
            const r = vp.getBoundingClientRect();
            if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return;
            const cv = SKW.Canvas;
            const wx = (ev.clientX - r.left - cv.view.x) / (cv.view.k || 1);
            const wy = (ev.clientY - r.top - cv.view.y) / (cv.view.k || 1);
            this.addFlowNode(type, { x: wx, y: wy });
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
      }
      const dLayout = document.getElementById('dock-layout');
      if (dLayout) dLayout.addEventListener('click', () => this.layoutAction('layout'));
      const dFit = document.getElementById('dock-fit');
      if (dFit) dFit.addEventListener('click', () => this.layoutAction('fit'));
      const dExit = document.getElementById('dock-exit');
      if (dExit) dExit.addEventListener('click', () => this.exitFlow());
      // edge bar
      const bar = document.getElementById('edge-bar');
      if (bar) {
        document.getElementById('edge-close').addEventListener('click', () => this.selectLink(null));
        document.getElementById('edge-delete').addEventListener('click', () => this.deleteSelectedLink());
        document.getElementById('edge-reverse').addEventListener('click', () => this.reverseSelectedLink());
        document.getElementById('edge-label-input').addEventListener('input', e => this.updateSelectedLink({ label: e.target.value }));
        document.getElementById('edge-kind').addEventListener('change', e => this.updateSelectedLink({ kind: e.target.value }));
        document.getElementById('edge-route').addEventListener('change', e => this.updateSelectedLink({ route: e.target.value }));
        document.getElementById('edge-arrow').addEventListener('change', e => this.updateSelectedLink({ arrow: e.target.value }));
        const modeSel = document.getElementById('edge-mode');
        if (modeSel) {
          modeSel.innerHTML = Object.keys(EDGE_MODES).map(k => `<option value="${k}">${EDGE_MODES[k]}</option>`).join('');
          modeSel.addEventListener('change', e => this.updateSelectedLink({ edgeMode: e.target.value }));
        }
        const eColor = document.getElementById('edge-color');
        if (eColor) eColor.addEventListener('input', e => {
          const lk = this.selectedLink();
          if (lk && (lk.edgeMode || 'default') !== 'custom') {
            lk.edgeMode = 'custom';
            if (modeSel) modeSel.value = 'custom';
          }
          this.setEdgeStyle({ color: e.target.value });
        });
        const eWidth = document.getElementById('edge-width');
        if (eWidth) eWidth.addEventListener('input', e => { const v = Number(e.target.value); if (isFinite(v) && v > 0) this.setEdgeStyle({ width: Math.max(1, Math.min(6, v)) }); });
        const eDash = document.getElementById('edge-dash');
        if (eDash) eDash.addEventListener('change', e => this.setEdgeStyle({ dash: e.target.value }));
        const eLabel = document.getElementById('edge-label-color');
        if (eLabel) eLabel.addEventListener('input', e => this.setEdgeStyle({ labelColor: e.target.value }));
        bar.addEventListener('pointerdown', e => e.stopPropagation());
      }
      // scheme compare overlay
      const cmp = document.getElementById('compare-overlay');
      if (cmp) {
        cmp.addEventListener('click', e => {
          if (e.target === cmp) { this.closeCompare(); return; }
          const b = e.target.closest('[data-cmp]');
          if (!b) return;
          const act = b.dataset.cmp;
          if (act === 'close') this.closeCompare();
          else if (act === 'switch') { const id = b.dataset.id; this.closeCompare(); SKW.app.openFlow(id, true); }
        });
      }
      this.renderDock();
      this.syncModeButtons();
      // node card quick-action bar (delegated: cards are rebuilt on every render)
      const area = document.getElementById('canvas-area');
      if (area) {
        area.addEventListener('click', e => {
          const btn = e.target.closest('.node-actions button[data-act]');
          if (!btn) return;
          e.stopPropagation();
          const card = btn.closest('.node-card');
          const id = card && card.dataset.nodeId;
          if (id) this.onNodeAction(btn.dataset.act, id, btn);
        });
        area.addEventListener('pointerdown', e => {
          if (e.target.closest('.node-actions')) e.stopPropagation();
          if (!e.target.closest('.node-menu') && !e.target.closest('.node-actions')) this.closeNodeMenu();
          if (!e.target.closest('.node-gallery') && !e.target.closest('.node-actions')) this.closeGallery();
        });
        // 右键节点：弹出功能菜单（方块样式等按了才显示）
        area.addEventListener('contextmenu', e => {
          const card = e.target.closest('.node-card');
          if (!card) { if (!e.target.closest('.node-menu')) this.closeNodeMenu(); return; }
          e.preventDefault();
          e.stopPropagation();
          const cid = card.dataset.nodeId;
          if (cid) this.openContextMenu(cid, e.clientX, e.clientY);
        });
        const gal = document.getElementById('node-gallery');
        if (gal) gal.addEventListener('pointerdown', e => e.stopPropagation());
        const menu = document.getElementById('node-menu');
        if (menu) menu.addEventListener('pointerdown', e => e.stopPropagation());
      }
    },

    // ---------- node card quick actions ----------
    nodeActionsHTML(node) {
      const isVirtual = !!(node && node.map && (node.map.virtual || node.map.canvasOnly));
      return `<div class="node-actions">
        <button type="button" data-act="doc" title="打开右侧 Word 文档">文档</button>
        <button type="button" data-act="img" title="把文档里的图 / GIF 单独展开">图</button>
        <button type="button" data-act="media" title="节点媒体显示：封面缩略图 / 覆盖叠加 / 隐藏，可选封面并微调位置尺寸">媒体</button>
        <button type="button" data-act="link" title="进入连线模式：再点另一个节点">连线</button>
        <button type="button" data-act="replace" title="替换类型 / 形状：打开统一分类面板（基础控制 / 标准符号 / 容器与扩展 / 笔记形状）">替换</button>
        <button type="button" data-act="color" title="打开左侧样式面板：颜色 / 内框 / 边框 / 尺寸">颜色</button>
        ${isVirtual ? `<button type="button" data-act="tofile" title="转为正式文件：同步到左侧文件树（命名可双击节点编辑）">存为文件</button>` : ''}
        <button type="button" data-act="del" class="danger" title="删除节点">×</button>
      </div>`;
    },

    onNodeAction(act, nodeId, btn) {
      const node = Store.state.nodes.find(n => n.id === nodeId);
      if (!node) return;
      if (act === 'doc') { SKW.app.selectNode(nodeId); return; }
      if (act === 'tofile') {
        this.closeNodeMenu();
        this.closeGallery();
        const it = SKW.Tree && SKW.Tree.syncNodeAsFile ? SKW.Tree.syncNodeAsFile(node) : null;
        node.map.virtual = false;
        node.map.canvasOnly = false;
        SKW.app.persist();
        SKW.Canvas.renderAll();
        if (SKW.Doc) SKW.Doc.render();
        if (SKW.Tree) SKW.Tree.render();
        SKW.app.toast(it ? '已把「' + node.title + '」转为正式文件并加入左侧文件树' : '已同步到左侧文件树');
        return;
      }
      if (act === 'img') { this.toggleGallery(nodeId, btn); this.closeNodeMenu(); return; }
      if (act === 'media') { this.closeNodeMenu(); this.closeGallery(); if (SKW.NodeMedia) SKW.NodeMedia.openMenu(nodeId, btn); return; }
      if (act === 'link') { this.closeGallery(); SKW.Canvas.setConnectMode(true); SKW.Canvas.connectFrom = nodeId; SKW.Canvas.renderNodes(); SKW.app.toast('连线模式：起点「' + node.title + '」，再点另一个节点作为终点（Esc 取消）'); return; }
      if (act === 'replace') { this.closeNodeMenu(); this.closeGallery(); this.openReplacePanel(nodeId); return; }
      if (act === 'color') {
        this.closeNodeMenu(); this.closeGallery();
        SKW.app.selectNode(nodeId);
        if (SKW.NodeStyle) SKW.NodeStyle.open(nodeId);
        return;
      }
      if (act === 'del') {
        SKW.app.selectedNodeId = nodeId;
        SKW.app.selectedIds = [nodeId];
        SKW.app.deleteSelectedNode();
      }
    },

    // 统一「替换」面板：复用 #flow-drawer 的分类面板（基础控制 / 标准符号 / 容器与扩展 / 笔记形状），
    // 点任意项直接把节点替换为对应流程类型或形状（保留内容 / 位置 / 连线），面板保持打开可连续替换。
    openReplacePanel(nodeId) {
      const node = Store.state.nodes.find(n => n.id === nodeId);
      if (!node) return;
      const td = SKW.TopDock;
      if (td && td.isOpen && td.isOpen('flow')) td.close('flow', { hide: true });
      this.closeGallery();
      this._replaceId = nodeId;
      this._dockOpen = true;
      const drawer = document.getElementById('flow-drawer');
      if (drawer) {
        drawer.hidden = false;
        drawer.classList.add('is-liberated');
        if (!this._geomRestored) this._restoreGeom();
      }
      this.renderDock();
      this.syncModeButtons();
    },

    applyReplace(type) {
      const node = this._replaceId ? Store.state.nodes.find(n => n.id === this._replaceId) : null;
      if (!node) { this._replaceId = null; this.closeDrawer(); return; }
      let label = '';
      if (typeof type === 'string' && type.indexOf('vnote') === 0) {
        const shapeKey = type.indexOf('vnote-') === 0 ? type.slice(6) : 'round';
        const shape = SHAPES[shapeKey] ? shapeKey : 'round';
        if (this.geom(node).shape !== shape) {
          node.map.shape = shape;
          node.map.w = SHAPES[shape].w;
          node.map.h = SHAPES[shape].h;
        }
        label = SHAPE_LABELS[shape] || shape;
      } else {
        const ft = FLOW_TYPES[type];
        if (!ft) return;
        if (type === 'concept') {
          node.map.flowType = null;
        } else {
          node.map.flowType = type;
          if (this.geom(node).shape !== ft.shape && SHAPES[ft.shape]) {
            node.map.shape = ft.shape;
            node.map.w = SHAPES[ft.shape].w;
            node.map.h = SHAPES[ft.shape].h;
          } else if (!node.map.shape || !SHAPES[node.map.shape]) {
            node.map.shape = ft.shape;
          }
        }
        label = ft.label;
      }
      SKW.app.persist();
      SKW.Canvas.renderAll();
      if (SKW.Doc) SKW.Doc.render();
      const flow = this.activeFlow();
      if (SKW.FlowView && flow) SKW.FlowView.render(flow);
      SKW.app.toast('已替换为「' + label + '」（保留内容 / 位置 / 连线）');
      this.renderDock();
    },

    // 节点右键功能菜单
    openContextMenu(nodeId, clientX, clientY) {
      const menu = document.getElementById('node-menu');
      const node = Store.state.nodes.find(n => n.id === nodeId);
      const vp = document.getElementById('canvas-viewport');
      if (!menu || !node || !vp) return;
      this.closeGallery();
      const items = [
        ['doc', '文档', '打开右侧 Word 文档'],
        ['color', '方块样式', '打开左侧方块样式面板：颜色 / 内框 / 边框 / 尺寸'],
        ['media', '媒体', '节点媒体显示：封面缩略图 / 覆盖叠加 / 隐藏'],
        ['link', '连线', '进入连线模式：再点另一个节点'],
        ['replace', '替换', '替换类型 / 形状：打开统一分类面板（基础控制 / 标准符号 / 容器与扩展 / 笔记形状）'],
        ['del', '删除', '删除节点']
      ];
      if (node.map && (node.map.virtual || node.map.canvasOnly)) items.splice(1, 0, ['tofile', '存为文件（入树）', '转为正式文件：同步到左侧文件树']);
      menu.dataset.ctxNode = nodeId;
      menu.innerHTML = `<div class="node-menu-title">${U.esc(node.title || '未命名')}</div>` +
        items.map(([act, label, tip]) =>
          `<button type="button" class="node-menu-item${act === 'del' ? ' danger' : ''}" data-ctx="${act}" title="${U.esc(tip)}"><span class="node-menu-swatch">${act === 'color' ? '◧' : (act === 'del' ? '×' : (act === 'replace' ? '⇄' : '›'))}</span>${label}</button>`
        ).join('');
      menu.hidden = false;
      const rect = vp.getBoundingClientRect();
      const w = menu.offsetWidth || 196, h = menu.offsetHeight || 250;
      menu.style.left = Math.max(6, Math.min(clientX - rect.left, rect.width - w - 6)) + 'px';
      menu.style.top = Math.max(6, Math.min(clientY - rect.top, rect.height - h - 6)) + 'px';
      menu.querySelectorAll('button[data-ctx]').forEach(b => {
        b.addEventListener('click', ev => {
          ev.stopPropagation();
          const act = b.dataset.ctx;
          if (act === 'replace') { this.closeNodeMenu(); this.openReplacePanel(nodeId); return; }
          if (act === 'media') { this.onNodeAction('media', nodeId, b); return; }
          if (act === 'del') { this.closeNodeMenu(); this.onNodeAction('del', nodeId, b); return; }
          this.closeNodeMenu();
          this.onNodeAction(act, nodeId, b);
        });
      });
    },

    closeNodeMenu() {
      const menu = document.getElementById('node-menu');
      if (menu && !menu.hidden) {
        menu.hidden = true;
        // 等收回过渡播完再清空内容，否则会瞬间消失
        setTimeout(() => { if (menu.hidden) menu.innerHTML = ''; }, 230);
      }
    },

    galleryItems(node) {
      const out = [];
      (node.doc_blocks || []).forEach(b => {
        if (b.type === 'media' && b.src) out.push({ src: b.src, caption: b.caption || '', kind: b.mediaType || 'image' });
        else if (b.type === 'compare') {
          if (b.left && b.left.src) out.push({ src: b.left.src, caption: b.left.caption || '对比 · 左', kind: 'image' });
          if (b.right && b.right.src) out.push({ src: b.right.src, caption: b.right.caption || '对比 · 右', kind: 'image' });
        }
      });
      return out;
    },

    toggleGallery(nodeId, anchor) {
      const el = document.getElementById('node-gallery');
      if (!el) return;
      if (!el.hidden && el.dataset.nodeId === nodeId) { this.closeGallery(); return; }
      const node = Store.state.nodes.find(n => n.id === nodeId);
      if (!node) return;
      const items = this.galleryItems(node);
      if (!items.length) { SKW.app.toast('「' + node.title + '」文档里还没有图片 / GIF（可在右侧文档面板添加媒体块）'); return; }
      const resolve = src => (Store && Store.resolveSrc ? Store.resolveSrc(src) : src);
      el.dataset.nodeId = nodeId;
      const bodyHtml = items.map(it => {
        const src = U.esc(resolve(it.src));
        const media = it.kind === 'video'
          ? `<video src="${src}" controls preload="metadata" playsinline></video>`
          : `<img src="${src}" alt="" draggable="false">`;
        const badge = it.kind === 'video' ? ' ▶ 视频' : (it.kind === 'gif' ? ' GIF' : '');
        return `<figure class="gallery-item">${media}<figcaption>${U.esc(it.caption || '')}${badge}</figcaption></figure>`;
      }).join('');
      el.innerHTML = `<div class="gallery-head">
          <span class="gallery-title">文档媒体 · ${U.esc(node.title)}</span>
          <span class="gallery-count">${items.length} 项</span>
          <button type="button" class="gallery-close" title="关闭">×</button>
        </div>
        <div class="gallery-body">${bodyHtml}</div>`;
      el.hidden = false;
      const vp = SKW.Canvas.view;
      const rect = document.getElementById('canvas-viewport').getBoundingClientRect();
      const g = this.geom(node);
      const sx = vp.x + (g.x + g.w) * vp.k, sy = vp.y + g.y * vp.k;
      const w = el.offsetWidth || 360;
      el.style.left = Math.max(8, Math.min(sx + 14, rect.width - w - 8)) + 'px';
      el.style.top = Math.max(8, Math.min(sy, rect.height - 220)) + 'px';
      el.querySelector('.gallery-close').addEventListener('click', e => { e.stopPropagation(); this.closeGallery(); });
    },

    closeGallery() {
      const el = document.getElementById('node-gallery');
      if (el && !el.hidden) {
        el.hidden = true;
        el.dataset.nodeId = '';
        setTimeout(() => { if (el.hidden) el.innerHTML = ''; }, 230);
      }
    },

    state() { return Store.state; },

    syncModeButtons() {
      const mode = (Store.state.settings && Store.state.settings.canvasMode) || 'map';
      const mMap = document.getElementById('btn-mode-map');
      const mFlow = document.getElementById('btn-mode-flow');
      const mGraph = document.getElementById('btn-mode-graph');
      if (mMap) mMap.classList.toggle('active', mode === 'map');
      if (mFlow) mFlow.classList.toggle('active', mode === 'flow');
      if (mGraph) mGraph.classList.toggle('active', mode === 'graph');
      const area = document.getElementById('canvas-area');
      if (area) {
        area.classList.toggle('mode-flow', mode === 'flow');
        area.classList.toggle('mode-graph', mode === 'graph');
      }
      if (SKW.GraphView) SKW.GraphView.sync(mode);
    },

    mode() { return (Store.state.settings && Store.state.settings.canvasMode) || 'map'; },

    setMode(mode) {
      if (mode !== 'flow' && mode !== 'graph') mode = 'map';
      // project / note 文件各自专属：打开着某个文件时，切到「流程图」= 聚焦它自己的 flow；切回「知识地图」= 只显示该文件自己的范围
      if (mode === 'flow' && SKW.app && SKW.app.activeProjectId) {
        const p = Store.state.vault.items.find(i => i.id === SKW.app.activeProjectId && (i.kind === 'project' || i.kind === 'note'));
        if (p) {
          Store.state.settings = Store.state.settings || {};
          Store.state.settings.canvasMode = 'flow';
          SKW.app.openFlow(SKW.app.ensureProjectFlow(p).id, true);
          return;
        }
      }
      if (mode === 'map' && SKW.app && SKW.app.activeProjectId) {
        const p = Store.state.vault.items.find(i => i.id === SKW.app.activeProjectId && (i.kind === 'project' || i.kind === 'note'));
        const sf = SKW.app.selectedFlowId ? Store.state.vault.items.find(i => i.id === SKW.app.selectedFlowId) : null;
        if (p && sf && sf.ownerId) {
          SKW.app.closeFlow();
          const f = SKW.app.ensureProjectFlow(p);
          SKW.Canvas.flowIds = new Set(f.nodeIds);
          SKW.Canvas.renderAll();
          SKW.Canvas.fit(1.05, f.nodeIds);
        }
      }
      Store.state.settings = Store.state.settings || {};
      Store.state.settings.canvasMode = mode;
      this.renderDock();
      this.syncModeButtons();
      SKW.app.persist();
      SKW.app.toast(mode === 'flow' ? '流程图模式 · Create →「添加流程」插入：开始 / 过程 / 判断 / 子流程 / 输入输出 / 终点 / 注释 / 媒体 / 泳道 / 分区'
        : mode === 'graph' ? '知识图谱模式 · 彩色聚类圈 · 点节点看文档 / 点圈聚焦文件树' : '知识地图模式 · 自由拖放概念节点');
    },

    toggleDock(open) {
      const next = (typeof open === 'boolean') ? open : !this._dockOpen;
      if (!next) { this.closeDrawer(); return; }
      this._replaceId = null;
      if (this.mode() !== 'flow') this.setMode('flow');
      this._dockOpen = true;
      const drawer = document.getElementById('flow-drawer');
      if (drawer) {
        drawer.hidden = false;
        drawer.classList.add('is-liberated');
        if (!this._geomRestored) this._restoreGeom();
      }
      this.refreshTarget();
      this.renderDock();
      this.syncModeButtons();
    },

    // Create 里的「添加流程」：打开常驻浮动面板 + 收起 Create 面板（与添加块一致）
    onCreateEntry() {
      const td = SKW.TopDock;
      const drawer = document.getElementById('flow-drawer');
      if (td && td.isOpen && td.isOpen('flow')) {
        td.open('flow');
        if (SKW.Pockets && SKW.Pockets.showHome && SKW.Pockets.viewMode() === 'create') SKW.Pockets.showHome(true);
        return;
      }
      const willOpen = !drawer || drawer.hidden || !this._dockOpen;
      this.toggleDock(willOpen);
      if (willOpen) {
        if (drawer) drawer.classList.add('is-liberated');
        if (SKW.Pockets && SKW.Pockets.showHome && SKW.Pockets.viewMode() === 'create') SKW.Pockets.showHome(true);
      }
    },

    // 只关面板（不退出流程模式），供 × / 顶部停靠 / 外部调用
    closeDrawer() {
      this._dockOpen = false;
      this._replaceId = null;
      if (SKW.Canvas && SKW.Canvas.connectMode) SKW.Canvas.setConnectMode(false);
      const drawer = document.getElementById('flow-drawer');
      if (drawer) drawer.hidden = true;
      const btn = document.getElementById('btn-add-flow');
      if (btn) { btn.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
      // 等收回过渡结束再清理 liberated / replace-mode / 标题，避免提前 display:none 打断动画
      setTimeout(() => {
        if (!drawer || !drawer.hidden) return;
        drawer.classList.remove('is-liberated');
        drawer.classList.remove('replace-mode');
        const dTitle = drawer.querySelector('.add-drawer-title');
        if (dTitle) dTitle.textContent = '添加流程';
      }, 230);
    },

    exitFlow() {
      const td = SKW.TopDock;
      if (td && td.isOpen && td.isOpen('flow')) td.close('flow', { hide: true });
      this.closeDrawer();
      this.setMode('map');
    },

    // 当前打开/激活的 Flow（没有打开任何 Flow 时返回 null，禁止乱插）
    targetFlow() {
      const flow = this.activeFlow();
      if (flow) return flow;
      // 兜底：当前激活工作区如果本身是 flow 也视为已打开
      const s = Store.state;
      const ws = (s.workspaces || []).find(w => w.id === s.activeWorkspaceId);
      if (ws && ws.id && (s.vault.items || []).some(i => i.id === ws.id && i.kind === 'flow')) return ws;
      return null;
    },

    refreshTarget() {
      const el = document.getElementById('flow-drawer-target');
      if (!el) return;
      const rn = this._replaceId ? Store.state.nodes.find(n => n.id === this._replaceId) : null;
      if (rn) {
        el.textContent = '替换节点「' + (rn.title || '未命名') + '」· 点任意类型 / 形状直接替换（内容 / 位置 / 连线保留）';
        el.classList.remove('no-target');
        return;
      }
      const flow = this.targetFlow();
      if (flow) {
        el.textContent = '当前 Flow：' + (flow.name || '未命名流程') + ' · 连续添加不关闭';
        el.classList.remove('no-target');
      } else {
        el.textContent = '请先在右侧打开一个 Flow（流程 / 文件）再添加';
        el.classList.add('no-target');
      }
    },

    // ---------- 浮动面板外壳：拖动 / 缩放 / 停靠 / 关闭（与添加块一致） ----------
    _initDrawerChrome() {
      const drawer = document.getElementById('flow-drawer');
      const head = document.getElementById('flow-drawer-head');
      const resize = document.getElementById('flow-resize');
      const closeBtn = document.getElementById('flow-drawer-close');
      const dockBtn = document.getElementById('flow-drawer-dock');
      if (!drawer) return;
      if (closeBtn) closeBtn.addEventListener('click', () => this.closeDrawer());
      if (dockBtn) dockBtn.addEventListener('click', () => this.dockDrawer());
      if (head) {
        head.addEventListener('pointerdown', e => {
          if (e.button !== 0 || drawer.hidden) return;
          if (e.target.closest('input,button,select,textarea')) return;
          e.preventDefault();
          const r = drawer.getBoundingClientRect();
          const offX = e.clientX - r.left, offY = e.clientY - r.top;
          drawer.classList.add('dragging');
          const td = SKW.TopDock;
          const onMove = ev => {
            const minTop = this._drawerMinTop();
            const maxLeft = Math.max(4, window.innerWidth - Math.min(r.width, window.innerWidth - 8) - 4);
            const maxTop = Math.max(minTop, window.innerHeight - Math.min(r.height, window.innerHeight - minTop - 8) - 4);
            drawer.style.left = U.clamp(ev.clientX - offX, 4, maxLeft) + 'px';
            drawer.style.top = U.clamp(ev.clientY - offY, minTop, maxTop) + 'px';
            drawer.style.right = 'auto';
            drawer.style.bottom = 'auto';
            if (td && td.updateDragPreview) td.updateDragPreview('flow', ev.clientX, ev.clientY);
          };
          const onUp = ev => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            drawer.classList.remove('dragging');
            const docked = td && td.endDrag ? td.endDrag('flow', ev.clientX, ev.clientY) : false;
            if (!docked) { this._clampDrawer(); this._saveGeom(); }
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
      }
      if (resize) {
        resize.addEventListener('pointerdown', e => {
          if (e.button !== 0 || drawer.hidden) return;
          e.preventDefault();
          e.stopPropagation();
          const r = drawer.getBoundingClientRect();
          const sx = e.clientX, sy = e.clientY, sw = r.width, sh = r.height;
          drawer.classList.add('dragging');
          const onMove = ev => {
            const maxW = Math.max(236, window.innerWidth - r.left - 8);
            const maxH = Math.max(190, window.innerHeight - r.top - 8);
            drawer.style.width = Math.round(U.clamp(sw + (ev.clientX - sx), 236, maxW)) + 'px';
            drawer.style.height = Math.round(U.clamp(sh + (ev.clientY - sy), 190, maxH)) + 'px';
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            drawer.classList.remove('dragging');
            this._clampDrawer();
            this._saveGeom();
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
      }
      window.addEventListener('resize', () => { if (!drawer.hidden) this._clampDrawer(); });
    },

    _drawerMinTop() {
      const tb = document.getElementById('topbar');
      const bottom = tb ? tb.getBoundingClientRect().bottom : 58;
      return Math.round(bottom) + 4;
    },

    _clampDrawer() {
      const drawer = document.getElementById('flow-drawer');
      if (!drawer || drawer.hidden) return;
      const minTop = this._drawerMinTop();
      const vw = window.innerWidth, vh = window.innerHeight;
      const r = drawer.getBoundingClientRect();
      const w = U.clamp(Math.round(r.width) || 340, 236, Math.max(236, vw - 8));
      const h = U.clamp(Math.round(r.height) || 380, 190, Math.max(190, vh - minTop - 8));
      drawer.style.width = w + 'px';
      drawer.style.height = h + 'px';
      drawer.style.left = U.clamp(Math.round(r.left), 4, Math.max(4, vw - w - 4)) + 'px';
      drawer.style.top = U.clamp(Math.round(r.top), minTop, Math.max(minTop, vh - h - 8)) + 'px';
      drawer.style.right = 'auto';
      drawer.style.bottom = 'auto';
    },

    dockDrawer() {
      const drawer = document.getElementById('flow-drawer');
      if (!drawer) return;
      const ribbon = document.querySelector('#create-view .create-ribbon');
      const rr = ribbon ? ribbon.getBoundingClientRect() : null;
      const ok = rr && rr.width > 0;
      const minTop = this._drawerMinTop();
      const vw = window.innerWidth, vh = window.innerHeight;
      const w = U.clamp(Math.round(drawer.offsetWidth) || 340, 236, Math.max(236, vw - 8));
      const h = U.clamp(Math.round(drawer.offsetHeight) || 380, 190, Math.max(190, vh - minTop - 8));
      const left = ok ? U.clamp(Math.round(rr.left), 4, Math.max(4, vw - w - 4)) : 24;
      const top = ok ? U.clamp(Math.round(rr.bottom) + 12, minTop, Math.max(minTop, vh - h - 8)) : minTop + 58;
      drawer.style.width = w + 'px';
      drawer.style.height = h + 'px';
      drawer.style.left = left + 'px';
      drawer.style.top = top + 'px';
      drawer.style.right = 'auto';
      drawer.style.bottom = 'auto';
      this._geomRestored = true;
      this._saveGeom();
    },

    _saveGeom() {
      const drawer = document.getElementById('flow-drawer');
      if (!drawer || drawer.hidden) return;
      try {
        const r = drawer.getBoundingClientRect();
        if (r.width < 10 || r.height < 10) return;
        localStorage.setItem('skw_flow_drawer_geom', JSON.stringify({
          left: Math.round(r.left), top: Math.round(r.top),
          width: Math.round(r.width), height: Math.round(r.height)
        }));
      } catch (e) { /* ignore */ }
    },

    _restoreGeom() {
      const drawer = document.getElementById('flow-drawer');
      if (!drawer) return;
      this._geomRestored = true;
      let g = null;
      try { g = JSON.parse(localStorage.getItem('skw_flow_drawer_geom') || 'null'); } catch (e) { /* ignore */ }
      if (!g || !Number.isFinite(g.left) || !Number.isFinite(g.top) || g.width < 10 || g.height < 10) { this.dockDrawer(); return; }
      const minTop = this._drawerMinTop();
      const vw = window.innerWidth, vh = window.innerHeight;
      const w = U.clamp(g.width || 340, 236, Math.max(236, vw - 8));
      const h = U.clamp(g.height || 380, 190, Math.max(190, vh - minTop - 8));
      drawer.style.width = w + 'px';
      drawer.style.height = h + 'px';
      drawer.style.left = U.clamp(g.left, 4, Math.max(4, vw - w - 4)) + 'px';
      drawer.style.top = U.clamp(g.top, minTop, Math.max(minTop, vh - h - 8)) + 'px';
      drawer.style.right = 'auto';
      drawer.style.bottom = 'auto';
    },

    edgePrefs() {
      if (!this._edgePrefs) {
        let p = null;
        try { p = JSON.parse(localStorage.getItem('skw_edge_prefs_v1') || 'null'); } catch (e) { p = null; }
        this._edgePrefs = Object.assign({ route: '', arrow: '' }, p && typeof p === 'object' ? p : {});
      }
      return this._edgePrefs;
    },

    // 添加流程面板：顶部分组折叠 + 搜索 / 收起
    _initDrawerUi(panel) {
      if (!panel || panel.dataset.uiBound === '1') return;
      panel.dataset.uiBound = '1';
      const row = document.createElement('div');
      row.className = 'flow-drawer-search';
      row.innerHTML = `<input id="dock-search" class="dock-search" type="search" placeholder="搜索节点 / 形状 / 连线…" autocomplete="off" aria-label="搜索添加流程项">` +
        `<button type="button" id="dock-collapse" class="dock-collapse" title="收起添加流程面板" aria-label="收起添加流程面板">收起</button>`;
      panel.insertBefore(row, panel.firstChild);
      const input = row.querySelector('#dock-search');
      input.value = dockSearch || '';
      input.addEventListener('input', () => { dockSearch = input.value || ''; this._applyDrawerSearch(panel); });
      row.querySelector('#dock-collapse').addEventListener('click', e => { e.stopPropagation(); this.closeDrawer(); });
    },

    _decorateDrawerCats() {
      const panel = document.getElementById('flow-drawer-body');
      if (!panel) return;
      const gs = loadDockGroups();
      const keys = DOCK_GROUP_KEYS;
      Array.from(panel.querySelectorAll(':scope > .add-cat')).forEach((cat, i) => {
        const key = keys[i] || ('cat' + i);
        cat.dataset.dockGroup = key;
        const title = cat.querySelector('.add-cat-title');
        if (title) {
          if (!title.dataset.bound) {
            title.dataset.bound = '1';
            title.setAttribute('role', 'button');
            title.setAttribute('tabindex', '0');
            title.title = '点击展开 / 收起分组';
          }
          const open = !!gs[key];
          title.setAttribute('aria-expanded', String(open));
        }
        cat.classList.toggle('open', !!gs[key]);
        cat.classList.toggle('collapsed', !gs[key]);
      });
    },

    _applyDrawerSearch(panel) {
      panel = panel || document.getElementById('flow-drawer-body');
      if (!panel) return;
      const gs = loadDockGroups();
      const q = String(dockSearch || '').trim().toLowerCase();
      panel.querySelectorAll('.add-cat').forEach(cat => {
        const key = cat.dataset.dockGroup || '';
        const btns = Array.from(cat.querySelectorAll('button[data-type], button[data-flow-act]'));
        const title = cat.querySelector('.add-cat-title');
        if (!q) {
          cat.classList.remove('no-hits');
          btns.forEach(b => { b.hidden = false; });
          cat.classList.toggle('open', !!gs[key]);
          cat.classList.toggle('collapsed', !gs[key]);
          if (title) title.setAttribute('aria-expanded', String(!!gs[key]));
          return;
        }
        let hits = 0;
        btns.forEach(b => {
          const txt = ((b.textContent || '') + ' ' + (b.title || '')).toLowerCase();
          const show = txt.indexOf(q) >= 0;
          b.hidden = !show;
          if (show) hits++;
        });
        if (!btns.length) {
          const lab = (title || cat).textContent.toLowerCase();
          hits = lab.indexOf(q) >= 0 ? 1 : 0;
        }
        cat.classList.toggle('open', hits > 0);
        cat.classList.toggle('collapsed', hits === 0);
        cat.classList.toggle('no-hits', hits === 0);
        if (title) title.setAttribute('aria-expanded', String(hits > 0));
      });
    },

    renderDock() {
      const drawer = document.getElementById('flow-drawer');
      const on = !!this._dockOpen;
      const btn = document.getElementById('btn-add-flow');
      if (btn) {
        btn.classList.toggle('open', on);
        btn.setAttribute('aria-expanded', String(on));
      }
      if (drawer && !on) drawer.hidden = true;
      if (!on) return;
      const rnode = this._replaceId ? Store.state.nodes.find(n => n.id === this._replaceId) : null;
      if (this._replaceId && !rnode) this._replaceId = null;
      const replaceMode = !!rnode;
      if (drawer) {
        drawer.classList.toggle('replace-mode', replaceMode);
        const dTitle = drawer.querySelector('.add-drawer-title');
        if (dTitle) dTitle.textContent = replaceMode ? '替换类型 / 形状' : '添加流程';
      }
      this.refreshTarget();
      const grid = document.getElementById('dock-grid');
      if (grid) {
        const order = ['start', 'process', 'decision', 'io', 'subprocess', 'end'];
        grid.innerHTML = order.map(t => {
          const ft = FLOW_TYPES[t];
          const tip = ft.label + ' · ' + (SHAPE_LABELS[ft.shape] || ft.shape);
          return `<button type="button" class="dock-item" data-type="${t}" title="${U.esc(tip)}">
          <span class="ab-ico" aria-hidden="true">${FLOW_ICONS[t] || FLOW_ICONS.process}</span><span class="ab-lbl dock-lbl">${U.esc(ft.label.replace(/\(.*\)$/, ''))}</span></button>`;
        }).join('');
      }
      const sgrid = document.getElementById('dock-std-grid');
      if (sgrid) {
        const order2 = ['document', 'manual-op', 'manual-in', 'offpage', 'display', 'database', 'connector', 'delay', 'prep'];
        sgrid.innerHTML = order2.map(t => {
          const ft = FLOW_TYPES[t];
          if (!ft) return '';
          const tip = ft.label + ' · ' + (SHAPE_LABELS[ft.shape] || ft.shape);
          return `<button type="button" class="dock-item" data-type="${t}" title="${U.esc(tip)}">
          <span class="ab-ico" aria-hidden="true">${FLOW_ICONS[t] || FLOW_ICONS.process}</span><span class="ab-lbl dock-lbl">${U.esc(ft.label.replace(/\(.*\)$/, ''))}</span></button>`;
        }).join('');
      }
      const egrid = document.getElementById('dock-ext-grid');
      if (egrid) {
        const items = [
          { type: 'lane', label: '泳道', tip: '插入泳道 / 分区容器', nor: true },
          { type: 'zone', label: '分区', tip: '插入注释分区容器', nor: true },
          { type: 'note', label: '注释', tip: '注释节点（标准注释框）' },
          { type: 'media', label: '媒体', tip: '插入媒体节点（图片 / GIF / 视频，本地保存）' }
        ];
        egrid.innerHTML = items.map(it =>
          `<button type="button" class="dock-item" data-type="${it.type}"${it.nor ? ' data-replace="no"' : ''} title="${U.esc(it.tip)}">
          <span class="ab-ico" aria-hidden="true">${FLOW_ICONS[it.type] || FLOW_ICONS.process}</span><span class="ab-lbl dock-lbl">${U.esc(it.label)}</span></button>`).join('');
      }
      const ngrid = document.getElementById('dock-note-grid');
      if (ngrid) {
        ngrid.innerHTML = VNOTE_ITEMS.map(it =>
          `<button type="button" class="dock-item" data-type="${it.type}" data-shape="${it.shape}" title="${U.esc(it.tip)}">
          <span class="ab-ico" aria-hidden="true">${SHAPE_ICONS[it.shape] || FLOW_ICONS.note}</span><span class="ab-lbl dock-lbl">${U.esc(it.label)}</span></button>`).join('');
      }
      // 线型 / 箭头偏好下拉（作用于选中连线，未选中则记为新连线默认）
      const prefs = this.edgePrefs();
      const rSel = document.getElementById('dock-edge-route');
      if (rSel) {
        if (!rSel.options.length) rSel.innerHTML = Object.keys(ROUTES).map(k => `<option value="${k}">${ROUTES[k]}</option>`).join('');
        rSel.value = prefs.route || 'ortho';
      }
      const aSel = document.getElementById('dock-edge-arrow');
      if (aSel) {
        if (!aSel.options.length) aSel.innerHTML = Object.keys(ARROWS).map(k => `<option value="${k}">${ARROWS[k]}</option>`).join('');
        aSel.value = prefs.arrow || 'end';
      }
      const cbtn = document.getElementById('btn-connect');
      if (cbtn && SKW.Canvas) cbtn.classList.toggle('active', !!SKW.Canvas.connectMode);
      this._decorateDrawerCats();
      this._applyDrawerSearch();
      if (replaceMode) {
        // 替换模式：展开所有分类（隐藏的「连线与布局」除外），并高亮当前类型 / 形状
        const body = document.getElementById('flow-drawer-body');
        if (body) {
          body.querySelectorAll(':scope > .add-cat').forEach(cat => {
            if (cat.dataset.dockGroup === 'links') return;
            cat.classList.add('open'); cat.classList.remove('collapsed', 'no-hits');
            const t = cat.querySelector('.add-cat-title');
            if (t) t.setAttribute('aria-expanded', 'true');
          });
          const curType = rnode.map.flowType || null;
          const curShape = this.geom(rnode).shape;
          body.querySelectorAll('button[data-type]').forEach(b => {
            const isShapeItem = (b.dataset.type || '').indexOf('vnote') === 0;
            const on = isShapeItem ? (b.dataset.shape === curShape) : (b.dataset.type === curType);
            b.classList.toggle('active', !!on);
            b.setAttribute('aria-pressed', String(!!on));
          });
        }
      }
      if (SKW.NodeStyle && SKW.NodeStyle.renderPresetBars) SKW.NodeStyle.renderPresetBars();
    },

    addFlowNode(type, dropAt) {
      const state = Store.state;
      if (!this.targetFlow()) {
        this.refreshTarget();
        SKW.app.toast('请先在右侧打开一个 Flow（流程 / 文件），再添加流程节点');
        return;
      }
      if (type === 'lane' || type === 'zone') { this.addZone(type, dropAt); return; }
      if (type === 'media') { this.pickMediaFlowNode(dropAt); return; }
      if (type === 'vnote' || (typeof type === 'string' && type.indexOf('vnote-') === 0)) { this.addVirtualNote(type, dropAt); return; }
      const ft = FLOW_TYPES[type] || FLOW_TYPES.process;
      const shape = ft.shape;
      const def = SHAPES[shape];
      const flow = this.activeFlow(); // capture before createNode (createNode selects the node and clears flow focus)
      if (flow && this.lastFlowId !== flow.id) { this.lastNodeId = null; this.lastFlowId = flow.id; }
      const spot = findFreeSpot(def, dropAt, this.lastNodeId);
      const node = SKW.app.createNode({
        title: type === 'start' ? '开始' : type === 'end' ? '终点' : ft.label + '节点',
        flowType: type === 'concept' ? null : type,
        shape,
        map: { x: spot.x, y: spot.y },
        blocks: U.deepClone(DEFAULT_BLOCKS[type] || DEFAULT_BLOCKS.process)
      });
      if (flow) {
        // 流程节点只属于当前 Flow 画布：不写左侧文件树（node.map.canvasOnly），用户点「存为文件」才入树
        node.map.canvasOnly = true;
        // keep the flow selected in the right panel and on the canvas
        SKW.app.selectedFlowId = Store.state.activeWorkspaceId;
        SKW.app.selectedNodeId = null;
        SKW.app.selectedIds = [];
        SKW.Canvas.flowIds = null;
        if (flow.nodeIds.indexOf(node.id) < 0) flow.nodeIds.push(node.id);
        if (this.lastNodeId && this.lastNodeId !== node.id && state.nodes.some(n => n.id === this.lastNodeId) && !state.links.some(l => l.from === this.lastNodeId && l.to === node.id)) {
          const ep = this.edgePrefs();
          const link = { id: U.uid('l'), from: this.lastNodeId, to: node.id, label: '', kind: 'flow', route: ep.route || 'ortho', arrow: ep.arrow || 'end' };
          state.links.push(link);
          flow.linkIds = (flow.linkIds || []).concat(link.id);
          SKW.app.toast('已插入「' + ft.label + '」并自动连接上一步 → 新节点（点连线可改标签/关系）');
        } else {
          SKW.app.toast('已插入「' + ft.label + '」节点并加入当前流程');
        }
        if (SKW.FlowView) SKW.FlowView.syncLinks(flow);
        SKW.app.persist();
        if (SKW.Doc) SKW.Doc.render();
        if (SKW.Tree) SKW.Tree.render();
      } else {
        SKW.app.toast('已插入「' + ft.label + '」节点（未选中流程：节点只放在画布上）');
      }
      this.lastNodeId = node.id;
      SKW.Canvas.renderAll();
      if (SKW.FlowView && flow) SKW.FlowView.render(flow);
    },

    // ---------- 虚拟笔记 / 形状节点（只在当前 Flow 画布，不进左侧文件树） ----------
    addVirtualNote(type, dropAt) {
      const state = Store.state;
      if (!this.targetFlow()) {
        this.refreshTarget();
        SKW.app.toast('请先在右侧打开一个 Flow（流程 / 文件），再添加虚拟笔记');
        return;
      }
      const shapeKey = (typeof type === 'string' && type.indexOf('vnote-') === 0) ? type.slice(6) : 'round';
      const shape = SHAPES[shapeKey] ? shapeKey : 'round';
      const def = SHAPES[shape];
      const flow = this.activeFlow();
      const spot = findFreeSpot(def, dropAt, null);
      const node = SKW.app.createNode({
        title: '虚拟笔记',
        flowType: 'note',
        shape,
        map: { x: spot.x, y: spot.y },
        blocks: [{ type: 'paragraph', text: '' }]
      });
      node.map.virtual = true;
      node.map.shape = shape;
      if (flow) {
        SKW.app.selectedFlowId = Store.state.activeWorkspaceId;
        SKW.app.selectedNodeId = null;
        SKW.app.selectedIds = [];
        SKW.Canvas.flowIds = null;
        if (flow.nodeIds.indexOf(node.id) < 0) flow.nodeIds.push(node.id);
        if (SKW.FlowView) SKW.FlowView.syncLinks(flow);
      }
      SKW.app.persist();
      if (SKW.Doc) SKW.Doc.render();
      if (SKW.Tree) SKW.Tree.render();
      SKW.Canvas.renderAll();
      if (SKW.FlowView && flow) SKW.FlowView.render(flow);
      SKW.app.toast('已插入虚拟' + (SHAPE_LABELS[shape] || '笔记') + '（仅当前 Flow 画布，不进左侧文件树；双击编辑 · 「存为文件」入树）', 3200);
      return node;
    },

    openNoteEditor(nodeId) {
      const node = Store.state.nodes.find(n => n.id === nodeId);
      if (!node) return;
      this.closeNoteEditor();
      const blocks = node.doc_blocks || (node.doc_blocks = []);
      const sumBlock = blocks.find(b => b && b.type === 'summary');
      const parBlock = blocks.find(b => b && b.type === 'paragraph');
      const summaryVal = sumBlock ? (sumBlock.text || '') : '';
      const contentVal = parBlock ? (parBlock.text || (parBlock.html ? String(parBlock.html).replace(/<[^>]*>/g, ' ') : '')) : '';
      const card = document.querySelector('.node-card[data-node-id="' + nodeId + '"]');
      const rect = card ? card.getBoundingClientRect() : null;
      const el = document.createElement('div');
      el.className = 'vnote-editor';
      el.id = 'vnote-editor';
      el.innerHTML = `<div class="vnote-editor-head"><span class="vnote-editor-title">编辑笔记 · ${U.esc(node.title || '')}</span><button type="button" class="vnote-close" title="取消">×</button></div>
        <label class="vnote-row"><span>名称</span><input class="vnote-name" value="${U.esc(node.title || '')}" placeholder="笔记名…"></label>
        <label class="vnote-row"><span>概括</span><textarea class="vnote-summary" rows="2" placeholder="一句概括（显示在卡片上）">${U.esc(summaryVal)}</textarea></label>
        <label class="vnote-row"><span>内容</span><textarea class="vnote-content" rows="5" placeholder="正文内容…">${U.esc(contentVal)}</textarea></label>
        <div class="vnote-editor-foot"><span class="vnote-hint">Ctrl+Enter 保存 · Esc 取消</span><button type="button" class="vnote-cancel">取消</button><button type="button" class="vnote-save">保存</button></div>`;
      document.body.appendChild(el);
      const bw = 320, bh = el.offsetHeight || 280;
      const left = rect ? Math.min(window.innerWidth - bw - 12, Math.max(12, rect.right + 14)) : (window.innerWidth - bw) / 2;
      const top = rect ? Math.min(window.innerHeight - bh - 12, Math.max(12, rect.top)) : 90;
      el.style.left = Math.round(left) + 'px';
      el.style.top = Math.round(top) + 'px';
      const nameEl = el.querySelector('.vnote-name');
      nameEl.focus();
      nameEl.select();
      const close = () => this.closeNoteEditor();
      const save = () => {
        const title = nameEl.value.trim() || node.title || '虚拟笔记';
        node.title = title;
        const sumTxt = el.querySelector('.vnote-summary').value;
        const conTxt = el.querySelector('.vnote-content').value;
        let sb = blocks.find(b => b && b.type === 'summary');
        if (!sb && sumTxt.trim()) { sb = { id: U.uid('b'), type: 'summary', text: '' }; blocks.push(sb); }
        if (sb) sb.text = sumTxt;
        let pb = blocks.find(b => b && b.type === 'paragraph');
        if (!pb && conTxt.trim()) { pb = { id: U.uid('b'), type: 'paragraph', text: '' }; blocks.push(pb); }
        if (pb) { pb.text = conTxt; delete pb.html; }
        if (SKW.Tree && SKW.Tree.onNodeRenamed) SKW.Tree.onNodeRenamed(node);
        SKW.app.persist();
        SKW.Canvas.renderAll();
        if (SKW.Doc) SKW.Doc.render();
        close();
        SKW.app.toast('已保存笔记「' + node.title + '」');
      };
      el.querySelector('.vnote-save').addEventListener('click', save);
      el.querySelector('.vnote-cancel').addEventListener('click', close);
      el.querySelector('.vnote-close').addEventListener('click', close);
      el.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.stopPropagation(); close(); }
        else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); save(); }
        else if (e.key === 'Enter' && e.target === nameEl) { e.preventDefault(); save(); }
      });
      this._noteEditor = el;
      const off = e => { if (!el.contains(e.target)) close(); };
      this._noteEditorOff = off;
      setTimeout(() => { if (this._noteEditor === el) document.addEventListener('pointerdown', off, true); }, 0);
    },

    closeNoteEditor() {
      if (this._noteEditorOff) {
        document.removeEventListener('pointerdown', this._noteEditorOff, true);
        this._noteEditorOff = null;
      }
      if (this._noteEditor && this._noteEditor.parentNode) this._noteEditor.parentNode.removeChild(this._noteEditor);
      this._noteEditor = null;
    },

    // ---------- 媒体节点：在流程图里创建并挂载图片 / GIF / 视频 ----------
    pickMediaFlowNode(dropAt) {
      const state = Store.state;
      const flow = this.activeFlow();
      const ft = FLOW_TYPES.media;
      const def = SHAPES[ft.shape];
      const c = dropAt || SKW.Canvas.centerWorld();
      const jitter = dropAt ? 0 : (state.nodes.length % 4) * 26;
      const node = SKW.app.createNode({
        title: '媒体节点',
        flowType: 'media',
        shape: ft.shape,
        map: { x: Math.round(c.x - def.w / 2 + jitter), y: Math.round(c.y - def.h / 2 + jitter) },
        blocks: []
      });
      if (flow) {
        SKW.app.selectedFlowId = Store.state.activeWorkspaceId;
        SKW.Canvas.flowIds = null;
        if (flow.nodeIds.indexOf(node.id) < 0) flow.nodeIds.push(node.id);
      }
      // 立即让用户选择本地图片 / GIF / 视频（选完即挂到该媒体节点）
      if (SKW.Doc && SKW.Doc.pickMedia) {
        SKW.Doc.pickMedia('image', {
          accept: 'image/*,video/*',
          onFiles: async files => {
            const added = await SKW.Doc.addMediaToNode(node, files);
            if (added.length) {
              const first = added[0];
              const cap = String(first.caption || '').trim();
              if (cap) node.title = cap.slice(0, 24);
              SKW.app.persist();
              SKW.Canvas.renderAll();
              if (SKW.Doc) SKW.Doc.render();
              SKW.app.toast('已挂载 ' + added.length + ' 个媒体到媒体节点（本地保存，点击节点可打开右侧媒体+说明文档）', 3600);
            }
          }
        });
      }
      this.lastNodeId = node.id;
      SKW.Canvas.renderAll();
      if (SKW.Doc) SKW.Doc.render();
      if (flow && SKW.FlowView) SKW.FlowView.render(flow);
      SKW.app.toast('已创建媒体节点：选择图片 / GIF / 视频文件挂载到该节点（也可直接把文件拖到右侧文档面板）', 3600);
      return node;
    },

    activeFlow() {
      const id = SKW.app.selectedFlowId;
      if (!id) return null;
      return Store.state.vault.items.find(i => i.id === id && i.kind === 'flow') || null;
    },

    addZone(kind, dropAt) {
      const state = Store.state;
      const c = dropAt || SKW.Canvas.centerWorld();
      const flow = this.activeFlow();
      if (!state.groups) state.groups = [];
      const n = state.groups.filter(g => g.kind === 'lane' || g.kind === 'zone').length + 1;
      const w = kind === 'lane' ? 880 : 320, h = kind === 'lane' ? 260 : 210;
      const g = {
        id: U.uid('g'), kind: kind, shape: kind,
        name: (kind === 'lane' ? '泳道 ' : '注释分区 ') + n,
        x: Math.round(c.x - w / 2), y: Math.round(c.y - h / 2), w, h
      };
      state.groups.push(g);
      SKW.app.persist();
      SKW.Canvas.renderAll();
      SKW.app.toast('已插入' + (kind === 'lane' ? '泳道（拖动标签移动，右下角手柄改尺寸）' : '注释分区（可拖入节点，几何包含即在分区内）'));
    },

    layoutAction(which) {
      const flow = this.activeFlow();
      if (!flow) { SKW.app.toast('先选中一个流程再排版'); return; }
      if (which === 'layout') {
        const n = this.autoLayout(flow);
        SKW.app.persist();
        SKW.Canvas.renderAll();
        this.lastNodeId = null;
        SKW.app.toast('已按流程方向自动排版 ' + n + ' 个节点（左 → 右分层）');
      } else if (which === 'fit') {
        SKW.Canvas.focusFlow(flow);
        SKW.app.toast('已适应窗口');
      }
    },

    autoLayout(flow) {
      if (!flow) return 0;
      const state = Store.state;
      const v = virtualLayout(flow, { mini: false });
      const ids = Object.keys(v.pos);
      if (!ids.length) return 0;
      let minX = Infinity, minY = Infinity;
      ids.forEach(id => {
        const n = state.nodes.find(x => x.id === id);
        if (n.map.x < minX) minX = n.map.x;
        if (n.map.y < minY) minY = n.map.y;
      });
      const baseX = Math.round(minX / 10) * 10, baseY = Math.round(minY / 10) * 10;
      ids.forEach(id => {
        const n = state.nodes.find(x => x.id === id);
        n.map.x = Math.round(baseX + v.pos[id].x);
        n.map.y = Math.round(baseY + v.pos[id].y);
      });
      return ids.length;
    },

    // ---------- edge selection & toolbar ----------
    selectLink(id) {
      if (id && SKW.app.selectedLinkId === id) id = null;
      SKW.app.selectedLinkId = id || null;
      if (id) {
        SKW.app.selectedNodeId = null;
        SKW.app.selectedIds = [];
        if (SKW.NodeStyle) SKW.NodeStyle.onSelect(null);
        SKW.Doc.render();
      }
      SKW.Canvas.renderNodes();
      SKW.Canvas.renderLinks();
    },

    selectedLink() {
      const id = SKW.app.selectedLinkId;
      if (!id) return null;
      return (Store.state.links || []).find(l => l.id === id) || null;
    },

    renderEdgeBar() {
      const bar = document.getElementById('edge-bar');
      if (!bar) return;
      const link = this.selectedLink();
      if (!link) { bar.hidden = true; return; }
      const state = Store.state;
      const a = state.nodes.find(n => n.id === link.from), b = state.nodes.find(n => n.id === link.to);
      if (!a || !b) { bar.hidden = true; return; }
      const kindSel = document.getElementById('edge-kind');
      const routeSel = document.getElementById('edge-route');
      const arrowSel = document.getElementById('edge-arrow');
      const labelInput = document.getElementById('edge-label-input');
      if (kindSel && !kindSel.options.length) {
        kindSel.innerHTML = Object.keys(LINK_KINDS).map(k => `<option value="${k}">${LINK_KINDS[k].label}</option>`).join('');
        routeSel.innerHTML = Object.keys(ROUTES).map(k => `<option value="${k}">${ROUTES[k]}</option>`).join('');
        arrowSel.innerHTML = Object.keys(ARROWS).map(k => `<option value="${k}">${ARROWS[k]}</option>`).join('');
      }
      if (document.activeElement !== labelInput) labelInput.value = link.label || '';
      kindSel.value = LINK_KINDS[link.kind] ? link.kind : 'assoc';
      routeSel.value = ROUTES[link.route] ? link.route : 'curve';
      arrowSel.value = ARROWS[link.arrow] ? link.arrow : 'end';
      const modeSel = document.getElementById('edge-mode');
      const es = (link.edgeStyle && typeof link.edgeStyle === 'object') ? link.edgeStyle : {};
      const effC = edgeColor(link, a, b);
      const validHex = v => /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v) : '';
      if (modeSel) modeSel.value = link.edgeMode || 'default';
      const eColor = document.getElementById('edge-color');
      if (eColor) eColor.value = validHex(es.color) || validHex(effC) || '#2563EB';
      const eWidth = document.getElementById('edge-width');
      if (eWidth && document.activeElement !== eWidth) eWidth.value = Number(es.width) > 0 ? es.width : 1.8;
      const eDash = document.getElementById('edge-dash');
      if (eDash) eDash.value = es.dash || 'solid';
      const eLabel = document.getElementById('edge-label-color');
      if (eLabel) eLabel.value = validHex(es.labelColor) || validHex(effC) || '#2563EB';
      const r = routeEdge(ROUTES[link.route] ? link.route : 'curve', geom(a), geom(b));
      const vp = SKW.Canvas.view;
      const rect = document.getElementById('canvas-viewport').getBoundingClientRect();
      const sx = vp.x + r.mx * vp.k, sy = vp.y + r.my * vp.k;
      bar.hidden = false;
      const bw = bar.offsetWidth || 460;
      const px = Math.max(8, Math.min(sx - bw / 2, rect.width - bw - 8));
      const py = Math.max(8, Math.min(sy + 18, rect.height - (bar.offsetHeight || 44) - 8));
      bar.style.left = px + 'px';
      bar.style.top = py + 'px';
    },

    updateSelectedLink(patch) {
      const link = this.selectedLink();
      if (!link) return;
      Object.assign(link, patch);
      SKW.app.persist();
      SKW.Canvas.renderLinks();
    },

    setEdgeStyle(patch) {
      const link = this.selectedLink();
      if (!link) return;
      link.edgeStyle = Object.assign({}, link.edgeStyle || {}, patch);
      SKW.app.persist();
      SKW.Canvas.renderLinks();
    },

    deleteSelectedLink() {
      const id = SKW.app.selectedLinkId;
      if (!id) return;
      const state = Store.state;
      for (let i = state.links.length - 1; i >= 0; i--) if (state.links[i].id === id) state.links.splice(i, 1);
      // 若删的是媒体关联箭头，同步清掉媒体块上的 linkedNodeId
      if (SKW.Doc && SKW.Doc.clearLinkedByLinkId) SKW.Doc.clearLinkedByLinkId(id);
      state.vault.items.forEach(it => {
        if (it.kind === 'flow' && Array.isArray(it.linkIds)) it.linkIds = it.linkIds.filter(x => x !== id);
      });
      SKW.app.selectedLinkId = null;
      SKW.app.persist();
      SKW.Canvas.renderAll();
      if (SKW.FlowView && this.activeFlow()) SKW.FlowView.render(this.activeFlow());
      SKW.app.toast('已删除连线');
    },

    reverseSelectedLink() {
      const link = this.selectedLink();
      if (!link) return;
      const t = link.from; link.from = link.to; link.to = t;
      SKW.app.persist();
      SKW.Canvas.renderLinks();
      SKW.app.toast('已反转连线方向');
    },

    // ---------- scheme comparison ----------
    openCompare(topicId) {
      const state = Store.state;
      const flows = state.vault.items.filter(i => i.kind === 'flow' && i.topicId === topicId);
      if (flows.length < 2) { SKW.app.toast('对比需要同一主题下至少 2 个方案（在流程面板点「＋新方案」）'); return; }
      const el = document.getElementById('compare-overlay');
      if (!el) return;
      const topicName = flows[0].topicName || '方案对比';
      const metrics = [
        ['节点数', f => f.nodeIds.length],
        ['判断节点', f => f.nodeIds.filter(id => { const n = state.nodes.find(x => x.id === id); return n && n.map.flowType === 'decision'; }).length],
        ['连线数', f => (state.links || []).filter(l => f.nodeIds.indexOf(l.from) >= 0 && f.nodeIds.indexOf(l.to) >= 0).length],
        ['交互滑块', f => f.nodeIds.reduce((s, id) => { const n = state.nodes.find(x => x.id === id); return s + (n ? (n.doc_blocks || []).filter(b => b.type === 'widget').length : 0); }, 0)],
        ['公式块', f => f.nodeIds.reduce((s, id) => { const n = state.nodes.find(x => x.id === id); return s + (n ? (n.doc_blocks || []).filter(b => b.type === 'formula').length : 0); }, 0)],
        ['代码块', f => f.nodeIds.reduce((s, id) => { const n = state.nodes.find(x => x.id === id); return s + (n ? (n.doc_blocks || []).filter(b => b.type === 'code').length : 0); }, 0)],
        ['图片/GIF', f => f.nodeIds.reduce((s, id) => { const n = state.nodes.find(x => x.id === id); return s + (n ? (n.doc_blocks || []).filter(b => b.type === 'media' || b.type === 'compare').length : 0); }, 0)],
        ['文档块合计', f => f.nodeIds.reduce((s, id) => { const n = state.nodes.find(x => x.id === id); return s + (n ? (n.doc_blocks || []).length : 0); }, 0)]
      ];
      const values = metrics.map(m => flows.map(f => m[1](f)));
      const colsHtml = flows.map((f, fi) => {
        const label = f.schemeLabel || String.fromCharCode(65 + fi);
        const rows = metrics.map((m, mi) => {
          const diff = new Set(values[mi]).size > 1;
          return `<div class="cmp-metric${diff ? ' diff' : ''}"><span>${m[0]}</span><b>${values[mi][fi]}</b></div>`;
        }).join('');
        return `<div class="cmp-col">
          <div class="cmp-col-head">
            <span class="scheme-tag">方案 ${U.esc(label)}</span>
            <span class="cmp-col-name" title="${U.esc(f.name)}">${U.esc(f.name)}</span>
          </div>
          <div class="cmp-diagram">${diagramSVG(f)}</div>
          <div class="cmp-metrics">${rows}</div>
          <div class="cmp-col-foot">
            <button type="button" class="btn tiny primary" data-cmp="switch" data-id="${U.esc(f.id)}">切换到此方案</button>
            <span class="cmp-col-note">${f.mode === 'flow' ? '流程图模式' : '知识地图模式'}</span>
          </div>
        </div>`;
      }).join('');
      el.innerHTML = `<div class="cmp-card">
        <div class="cmp-head">
          <div>
            <div class="eyebrow">方案对比 · SCHEMES · ${flows.length} 个并列方案</div>
            <div class="cmp-title">${U.esc(topicName)}</div>
          </div>
          <button type="button" class="btn tiny subtle" data-cmp="close" title="关闭对比">×</button>
        </div>
        <div class="cmp-cols">${colsHtml}</div>
        <div class="cmp-foot">同一主题的多个方案流并列对比 · 高亮项为方案间有差异的指标 · 图中节点按流程方向自动排布（mini 预览）</div>
      </div>`;
      el.hidden = false;
    },

    closeCompare() {
      const el = document.getElementById('compare-overlay');
      if (el) { el.hidden = true; el.innerHTML = ''; }
    }
  };
})();