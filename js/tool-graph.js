/* SpatialX · tool-graph.js
 * SKW.FunctionGraph — Tool → 函数图：独立工作区（左侧 Canvas 绘图区 / 右侧公式输入区）。
 * 覆盖在 #canvas-area 之上（不遮挡顶栏、不动原画布数据），关闭即回原画布。
 * 纯本地：表达式 AST 解析（不用 eval）→ 采样 → Canvas 2D 绘制；
 * 参数滑块 / 曲线追踪动画 / 交点提示 / PNG·SVG·HTML 导出，全部离线生成。
 */
(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};

  let root = null;
  let plotEl = null;

  function t(s) {
    return (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s;
  }

  function regDict() {
    if (!SKW.I18n || !SKW.I18n.addDict) return;
    SKW.I18n.addDict({
      '函数图': 'Function Graph',
      '函数图 / Function Graph': 'Function Graph',
      '函数图：打开独立函数绘图工作区（左图右公式）': 'Function graph: open a standalone plotting workspace (plot on the left, formula on the right)',
      '← 返回画布': '← Back to canvas',
      '图区域': 'Plot area',
      '公式': 'Formula',
      '公式输入（占位）': 'Formula input (placeholder)',
      '公式输入': 'Formulas',
      '网格占位': 'Grid placeholder',
      '输入公式，例如 y = sin(x)': 'Enter a formula, e.g. y = sin(x)',
      '＋ 添加行': '+ Add row',
      '清空': 'Clear',
      '重置视图': 'Reset view',
      '显示': 'Show',
      '隐藏': 'Hide',
      '点击换色': 'Click to change color',
      '显示 / 隐藏': 'Show / Hide',
      '删除行': 'Delete row',
      '参数': 'Parameters',
      '滑块': 'sliders',
      '追踪': 'Trace',
      '追踪 / 动画': 'Trace / Animation',
      '▶ 播放': '▶ Play',
      '⏸ 暂停': '⏸ Pause',
      '⏭ 步进': '⏭ Step',
      '追踪: 开': 'Trace: on',
      '追踪: 关': 'Trace: off',
      '交点: 开': 'Intersections: on',
      '交点: 关': 'Intersections: off',
      '交点': 'Intersections',
      '适应曲线': 'Fit curves',
      '导出': 'Export',
      '导出 PNG': 'Export PNG',
      '导出 SVG': 'Export SVG',
      '导出 HTML': 'Export HTML',
      '导出当前图为 PNG 图片': 'Export current plot as a PNG image',
      '导出当前图为 SVG 矢量图': 'Export current plot as an SVG vector image',
      '导出当前图为独立 HTML 文件': 'Export current plot as a standalone HTML file',
      '最小': 'Min',
      '最大': 'Max',
      '步长': 'Step',
      '表达式有误，请检查': 'Invalid expression, please check',
      '已重置视图': 'View reset',
      '已适应曲线范围': 'Fitted curves',
      '已导出 PNG': 'Exported PNG',
      '已导出 SVG': 'Exported SVG',
      '已导出 HTML': 'Exported HTML',
      '导出失败': 'Export failed',
      '拖动平移 · 滚轮缩放 · 双击重置': 'Drag to pan · Scroll to zoom · Double-click to reset',
      '放大': 'Zoom in',
      '缩小': 'Zoom out',
      '适应视图': 'Fit view',
      '视图缩放': 'Zoom controls',
      '字母': 'Letters',
      '运算': 'Operators',
      '三角': 'Trig',
      '反三角': 'Inverse trig',
      '双曲': 'Hyperbolic',
      '指数·对数': 'Exp & log',
      '取整·其它': 'Rounding & more',
      '常量': 'Constants',
      '模板': 'Templates',
      '公式分类': 'Formula categories',
      '点击插入到光标处': 'Click to insert at caret',
      '关闭': 'Close',
      '最近': 'Recent',
      '函数': 'Functions',
      '最近使用': 'Recently used',
      '清空最近': 'Clear recent',
      '清空历史': 'Clear history',
      '常用模板': 'Templates',
      '历史公式': 'Formula history',
      '暂无最近使用': 'Nothing used yet',
      '暂无历史公式': 'No history yet — valid formulas are saved here automatically',
      '公式键盘': 'Formula keypad',
      '收起': 'Collapse',
      '展开': 'Expand',
      '删除': 'Delete',
      '重置视图': 'Reset view',
      '收起输入面板': 'Collapse input panel',
      '展开输入面板': 'Expand input panel',
      '拖动调整宽度，双击复位': 'Drag to resize · double-click to reset',
      '已套用：': 'Applied: ',
      '动画 / 追踪': 'Animation / Trace',
      '播放': 'Play',
      '暂停': 'Pause',
      '步进': 'Step',
      '重置动画': 'Reset animation',
      '速度': 'Speed',
      '追踪点': 'Trace point',
      '中心生长': 'Grow from center',
      '切线/斜率': 'Tangent / slope',
      '画面跟随': 'Follow view',
      '特征点分析': 'Feature analysis',
      '极值': 'Extrema',
      '中点': 'Midpoints',
      '零点': 'Zeros',
      '拐点': 'Inflection',
      '面积': 'Area',
      '网格': 'Grid',
      '坐标轴': 'Axes',
      '线型': 'Line style',
      '线宽': 'Line width',
      '实线': 'Solid',
      '虚线': 'Dashed',
      '点线': 'Dotted',
      '定义域': 'Domain',
      '线条样式': 'Line style',
      '复制坐标': 'Copy coordinates',
      '复制表达式': 'Copy expressions',
      '已复制坐标': 'Coordinates copied',
      '已复制表达式': 'Expressions copied',
      '复制失败': 'Copy failed',
      '最高': 'Max',
      '最低': 'Min',
      '局部极值': 'Local extremum',
      '区间中点': 'Interval midpoint',
      '曲线中点': 'Curve midpoint',
      '切线斜率': 'Tangent slope',
      '积分面积': 'Integral area',
      '已重置动画': 'Animation reset',
      '重置参数': 'Reset parameters',
      '已重置参数': 'Parameters reset',
      '特征点': 'Features',
      '最高点': 'Max',
      '最低点': 'Min',
      '当前无特征点': 'No feature points',
      '收起点': 'Collapse',
      '保存': 'Save',
      '快照': 'Snapshots',
      '保存快照': 'Save snapshot',
      '保存当前配置为快照': 'Save current setup as a snapshot',
      '快照名称，如 保存1': 'Snapshot name, e.g. Save 1',
      '快照名称': 'Snapshot name',
      '确定': 'OK',
      '取消': 'Cancel',
      '重命名': 'Rename',
      '暂无快照 · 点右上角「保存」': 'No snapshots yet — click "Save" at the top right',
      '点击加载此快照': 'Click to load this snapshot',
      '已保存快照': 'Snapshot saved: ',
      '已加载快照': 'Snapshot loaded: ',
      '已删除快照': 'Snapshot deleted: ',
      '套': 'saved'
    });
  }

  function shellHTML() {
    return '' +
      '<div class="tg-workspace" id="tg-workspace" role="region" aria-label="函数图 / Function Graph" hidden>' +
        '<div class="tg-bar">' +
          '<div class="tg-title"><span class="tg-title-ico" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
              '<path d="M4 4v16h16"/><path d="M7 16c2.2-8 4.2-10.4 6.4-6.2s4.2 4.4 6.8-1.8"/>' +
            '</svg></span><span class="tg-title-txt" data-i18n="函数图 / Function Graph">函数图 / Function Graph</span></div>' +
          '<div class="tg-bar-actions">' +
            '<button type="button" class="tg-btn-line tg-snap-btn" id="tg-snap-save" title="保存当前配置为快照" data-i18n-title="保存当前配置为快照">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4"/><path d="M8 20v-6h8v6"/></svg>' +
              '<span data-i18n="保存">保存</span>' +
            '</button>' +
            '<button type="button" class="tg-icon-btn" id="tg-side-toggle" aria-pressed="false" title="收起输入面板" data-i18n-title="收起输入面板">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M15 4v16"/><path d="M11 10l-2 2 2 2"/></svg>' +
            '</button>' +
            '<button type="button" class="tg-back" id="tg-back" title="← 返回画布" data-i18n-title="← 返回画布" data-i18n="← 返回画布">← 返回画布</button>' +
          '</div>' +
        '</div>' +
        '<div class="tg-snap-pop" id="tg-snap-pop" hidden>' +
          '<div class="tg-snap-pop-t" data-i18n="保存快照">保存快照</div>' +
          '<input type="text" class="tg-snap-input" id="tg-snap-name" maxlength="40" placeholder="快照名称，如 保存1" spellcheck="false" autocomplete="off" aria-label="快照名称">' +
          '<div class="tg-snap-pop-acts">' +
            '<button type="button" class="tg-snap-ok" id="tg-snap-ok" data-i18n="确定">确定</button>' +
            '<button type="button" class="tg-snap-cancel" id="tg-snap-cancel" data-i18n="取消">取消</button>' +
          '</div>' +
        '</div>' +
        '<div class="tg-body">' +
          '<section class="tg-plot" id="tg-plot" aria-label="图区域" data-i18n-aria="图区域">' +
            '<div class="tg-plot-grid" aria-hidden="true"></div>' +
            '<canvas class="tg-canvas" id="tg-canvas"></canvas>' +
            '<div class="tg-plot-empty">' +
              '<div class="tg-plot-empty-t" data-i18n="输入公式，例如 y = sin(x)">输入公式，例如 y = sin(x)</div>' +
            '</div>' +
            '<div class="tg-hud" id="tg-hud" hidden><span class="tg-hud-dot" id="tg-hud-dot"></span><span class="tg-hud-txt" id="tg-hud-txt"></span></div>' +
            '<div class="tg-plot-hint" data-i18n="拖动平移 · 滚轮缩放 · 双击重置">拖动平移 · 滚轮缩放 · 双击重置</div>' +
          '</section>' +
          '<div class="tg-split" id="tg-split" role="separator" aria-orientation="vertical" title="拖动调整宽度，双击复位" data-i18n-title="拖动调整宽度，双击复位"><span class="tg-split-grip" aria-hidden="true"></span></div>' +
          '<aside class="tg-side" id="tg-side" aria-label="公式输入" data-i18n-aria="公式输入">' +
            '<div class="tg-side-head"><span class="tg-side-title" data-i18n="公式">公式</span><span class="tg-count" id="tg-count">2 条</span></div>' +
            '<div class="tg-rows" id="tg-rows"></div>' +
            '<div class="tg-add-wrap"><button type="button" class="tg-add-row" id="tg-add-row" data-i18n="＋ 添加行">＋ 添加行</button></div>' +
            '<div class="tg-msg" id="tg-msg" hidden></div>' +
            '<div class="tg-sec" id="tg-snap-sec">' +
              '<div class="tg-sec-head"><span data-i18n="快照">快照</span><span class="tg-sec-sub" id="tg-snap-count"></span></div>' +
              '<div class="tg-snap-list" id="tg-snap-list"></div>' +
            '</div>' +
            '<div class="tg-sec" id="tg-params-wrap" hidden>' +
              '<div class="tg-sec-head"><span class="tg-sec-title"><span data-i18n="参数">参数</span><span class="tg-sec-sub" id="tg-params-sub"></span></span>' +
                '<span class="tg-sec-tools">' +
                  '<button type="button" class="tg-ico" id="tg-params-reset" title="重置参数" data-i18n-title="重置参数" aria-label="重置参数">' +
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.2h4.2"/></svg></button>' +
                  '<button type="button" class="tg-ico" id="tg-params-fold" title="收起" data-i18n-title="收起" aria-label="收起" aria-expanded="true">' +
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg></button>' +
                '</span></div>' +
              '<div class="tg-params" id="tg-params"></div>' +
            '</div>' +
            '<div class="tg-sec">' +
              '<div class="tg-sec-head"><span data-i18n="动画 / 追踪">动画 / 追踪</span>' +
                '<span class="tg-sec-tools">' +
                  '<button type="button" class="tg-ico" id="tg-play" title="播放" data-i18n-title="播放" aria-label="播放">' +
                    '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M8 5v14l11-7z"/></svg></button>' +
                  '<button type="button" class="tg-ico" id="tg-step" title="步进" data-i18n-title="步进" aria-label="步进">' +
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5l9 7-9 7z" fill="currentColor" stroke="none"/><path d="M18 5v14"/></svg></button>' +
                  '<button type="button" class="tg-ico" id="tg-anim-reset" title="重置动画" data-i18n-title="重置动画" aria-label="重置动画">' +
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.2h4.2"/></svg></button>' +
                  '<select class="tg-mini-sel" id="tg-speed" title="速度" data-i18n-title="速度" aria-label="速度">' +
                    '<option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option>' +
                  '</select>' +
                '</span></div>' +
              '<div class="tg-togs">' +
                '<label class="tg-sw"><input type="checkbox" id="tg-trace" checked><i></i><span data-i18n="追踪点">追踪点</span></label>' +
                '<label class="tg-sw"><input type="checkbox" id="tg-grow" checked><i></i><span data-i18n="中心生长">中心生长</span></label>' +
                '<label class="tg-sw"><input type="checkbox" id="tg-tan"><i></i><span data-i18n="切线/斜率">切线/斜率</span></label>' +
                '<label class="tg-sw"><input type="checkbox" id="tg-follow"><i></i><span data-i18n="画面跟随">画面跟随</span></label>' +
              '</div>' +
            '</div>' +
            '<div class="tg-sec">' +
              '<div class="tg-sec-head"><span data-i18n="特征点分析">特征点分析</span><span class="tg-sec-sub" id="tg-feat-sub"></span></div>' +
              '<div class="tg-togs">' +
                '<label class="tg-sw"><input type="checkbox" id="tg-f-ext" checked><i></i><span data-i18n="极值">极值</span></label>' +
                '<label class="tg-sw"><input type="checkbox" id="tg-f-mid" checked><i></i><span data-i18n="中点">中点</span></label>' +
                '<label class="tg-sw"><input type="checkbox" id="tg-f-zero" checked><i></i><span data-i18n="零点">零点</span></label>' +
                '<label class="tg-sw"><input type="checkbox" id="tg-f-inter" checked><i></i><span data-i18n="交点">交点</span></label>' +
                '<label class="tg-sw"><input type="checkbox" id="tg-f-infl"><i></i><span data-i18n="拐点">拐点</span></label>' +
                '<label class="tg-sw"><input type="checkbox" id="tg-f-area"><i></i><span data-i18n="面积">面积</span></label>' +
              '</div>' +
              '<div class="tg-togs tg-togs-sub">' +
                '<label class="tg-sw"><input type="checkbox" id="tg-grid-chk" checked><i></i><span data-i18n="网格">网格</span></label>' +
                '<label class="tg-sw"><input type="checkbox" id="tg-axes-chk" checked><i></i><span data-i18n="坐标轴">坐标轴</span></label>' +
              '</div>' +
            '</div>' +
            '<div class="tg-sec">' +
              '<div class="tg-sec-head"><span data-i18n="特征点">特征点</span><span class="tg-sec-sub" id="tg-feat-sub"></span></div>' +
              '<div class="tg-feat-list" id="tg-feat-list"></div>' +
            '</div>' +
            '<div class="tg-sec">' +
              '<div class="tg-sec-head"><span data-i18n="导出">导出</span></div>' +
              '<div class="tg-menu-wrap" id="tg-menu-wrap">' +
                '<button type="button" class="tg-btn-line" id="tg-export-btn" aria-haspopup="menu" aria-expanded="false">' +
                  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>' +
                  '<span data-i18n="导出">导出</span>' +
                  '<svg class="tg-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>' +
                '</button>' +
                '<div class="tg-menu" id="tg-export-menu" role="menu" hidden>' +
                  '<button type="button" role="menuitem" data-export="png"><span data-i18n="PNG">PNG</span></button>' +
                  '<button type="button" role="menuitem" data-export="svg"><span data-i18n="SVG">SVG</span></button>' +
                  '<button type="button" role="menuitem" data-export="html"><span data-i18n="HTML">HTML</span></button>' +
                  '<div class="tg-menu-sep"></div>' +
                  '<button type="button" role="menuitem" data-export="copy-coords"><span data-i18n="复制坐标">复制坐标</span></button>' +
                  '<button type="button" role="menuitem" data-export="copy-expr"><span data-i18n="复制表达式">复制表达式</span></button>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="tg-actions">' +
              '<button type="button" class="tg-act" id="tg-clear" data-i18n="清空">清空</button>' +
              '<button type="button" class="tg-act" id="tg-fit" data-i18n="适应曲线">适应曲线</button>' +
              '<button type="button" class="tg-act" id="tg-reset" data-i18n="重置视图">重置视图</button>' +
            '</div>' +
          '</aside>' +
        '</div>' +
        '<div class="tg-quick" id="tg-quick" hidden></div>' +
      '</div>';
  }

  // ── 右侧输入区：多行表达式列表 + 快捷符号栏 + 粘贴清洗 ──
  const PALETTE = ['#2563EB', '#DC2626', '#16A34A', '#D97706', '#7C3AED', '#0891B2', '#DB2777', '#475569'];
  const PALETTE_DEEP = ['#60a5fa', '#f87171', '#4ade80', '#fbbf24', '#a78bfa', '#22d3ee', '#f472b6', '#94a3b8'];
  // 浮动公式键盘（点输入框弹出）：最近 / 字母 / 运算 / 函数 / 常量 / 模板
  // 每项：t = 按钮显示文字；ins = 插入文本；back = 插入后光标向左偏移（函数默认落进括号内）
  const LS_RECENT = 'skw_tg_recent_v1';
  const LS_TPL = 'skw_tg_tpl_v1';
  const LS_SIDE_W = 'skw_tg_side_w_v1';
  const LS_SIDE_MIN = 'skw_tg_side_min_v1';
  const LS_QUICK_MIN = 'skw_tg_quick_min_v1';

  const FX_CATS = [
    { id: 'recent', name: '最近' },
    { id: 'var', name: '字母', items: [
      { t: 'x', ins: 'x' }, { t: 'y', ins: 'y' }, { t: 'z', ins: 'z' },
      { t: 'a', ins: 'a' }, { t: 'b', ins: 'b' }, { t: 'c', ins: 'c' }, { t: 'k', ins: 'k' },
      { t: 'm', ins: 'm' }, { t: 'n', ins: 'n' }
    ] },
    { id: 'op', name: '运算', items: [
      { t: '=', ins: '=' }, { t: '+', ins: '+' }, { t: '−', ins: '-' }, { t: '×', ins: '*' },
      { t: '÷', ins: '/' }, { t: '^', ins: '^' }, { t: '(', ins: '(' }, { t: ')', ins: ')' }, { t: ',', ins: ',' }
    ] },
    { id: 'fn', name: '函数', items: [
      { t: 'sin', ins: 'sin()', back: 1 }, { t: 'cos', ins: 'cos()', back: 1 }, { t: 'tan', ins: 'tan()', back: 1 },
      { t: 'asin', ins: 'asin()', back: 1 }, { t: 'acos', ins: 'acos()', back: 1 }, { t: 'atan', ins: 'atan()', back: 1 },
      { t: 'ln', ins: 'ln()', back: 1 }, { t: 'log', ins: 'log()', back: 1 }, { t: '√', ins: 'sqrt()', back: 1 },
      { t: 'abs', ins: 'abs()', back: 1 }, { t: 'exp', ins: 'exp()', back: 1 }, { t: 'floor', ins: 'floor()', back: 1 },
      { t: 'ceil', ins: 'ceil()', back: 1 }, { t: 'round', ins: 'round()', back: 1 }, { t: 'min', ins: 'min(,)', back: 2 },
      { t: 'max', ins: 'max(,)', back: 2 }
    ] },
    { id: 'const', name: '常量', items: [
      { t: 'π', ins: 'π' }, { t: 'e', ins: 'e' }, { t: 'τ', ins: 'tau' }, { t: 'φ', ins: 'phi' }
    ] },
    { id: 'tpl', name: '模板' }
  ];
  const TEMPLATES = [
    { t: 'y = ax² + bx + c', expr: 'y = a*x^2 + b*x + c' },
    { t: 'y = A·sin(ωx + φ)', expr: 'y = A*sin(w*x + p)' },
    { t: 'y = kx + b', expr: 'y = k*x + b' },
    { t: 'y = k / x', expr: 'y = k/x' },
    { t: 'y = a(x − h)² + k', expr: 'y = a*(x - h)^2 + k' },
    { t: 'y = a·e^(kx)', expr: 'y = a*exp(k*x)' },
    { t: 'y = a·ln(x) + b', expr: 'y = a*ln(x) + b' },
    { t: 'y = √(r² − x²)', expr: 'y = sqrt(r^2 - x^2)' },
    { t: 'y = (x² − 1) / (x² + 1)', expr: 'y = (x^2 - 1)/(x^2 + 1)' },
    { t: 'y = |x − h| + k', expr: 'y = abs(x - h) + k' },
    { t: 'y = sin(x)', expr: 'y = sin(x)' },
    { t: 'y = a·exp(−(x−m)² / 2s²)', expr: 'y = a*exp(-(x - m)^2/(2*s^2))' }
  ];

  let fxCat = 'var';          // 当前分类
  let quickAnchor = null;     // 当前定位锚点（正在输入的 .tg-expr）
  let quickMin = false;       // 键盘收起态（只留「Σ 公式键盘」小胶囊）
  let recentList = null;      // 最近使用（本地持久化）
  let tplList = null;         // 历史公式 / 模板（本地持久化）
  let sideEl = null;
  let splitEl = null;
  let sideToggleBtn = null;
  let sideWidth = 0;
  let sidePref = 0;
  let sideCustom = false;
  let sideMin = false;
  let archiveTimer = null;

  function lsGetJson(k, fb) {
    try { const raw = localStorage.getItem(k); return raw == null ? fb : JSON.parse(raw); } catch (e) { return fb; }
  }
  function lsSetJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }

  function loadRecent() {
    if (recentList) return recentList;
    const arr = lsGetJson(LS_RECENT, []);
    recentList = Array.isArray(arr) ? arr.filter(it => it && typeof it.ins === 'string' && it.ins).slice(0, 24) : [];
    return recentList;
  }
  function saveRecent() { if (recentList) lsSetJson(LS_RECENT, recentList); }
  function pushRecent(ins, back, label) {
    ins = String(ins == null ? '' : ins);
    if (!ins) return;
    const list = loadRecent();
    const bk = +back || 0;
    const txt = (label == null ? ins : String(label));
    const i = list.findIndex(it => it.ins === ins && (+it.back || 0) === bk);
    if (i >= 0) list.splice(i, 1);
    list.unshift({ ins: ins, back: bk, t: txt === ins ? txt : txt });
    if (list.length > 24) list.length = 24;
    saveRecent();
  }
  function clearRecent() { recentList = []; saveRecent(); }

  function loadTplList() {
    if (tplList) return tplList;
    const arr = lsGetJson(LS_TPL, []);
    tplList = Array.isArray(arr) ? arr.filter(x => typeof x === 'string' && x.trim()).slice(0, 40) : [];
    return tplList;
  }
  function saveTplList() { if (tplList) lsSetJson(LS_TPL, tplList); }
  function pushTpl(expr) {
    const s = String(expr == null ? '' : expr).trim();
    if (!s) return false;
    const list = loadTplList();
    const key = s.replace(/\s+/g, '');
    const i = list.findIndex(x => x.replace(/\s+/g, '') === key);
    if (i === 0) return false;
    if (i > 0) list.splice(i, 1);
    list.unshift(s);
    if (list.length > 40) list.length = 40;
    saveTplList();
    return true;
  }
  function delTpl(idx) {
    const list = loadTplList();
    if (!(idx >= 0 && idx < list.length)) return false;
    list.splice(idx, 1);
    saveTplList();
    return true;
  }
  function clearTpl() { tplList = []; saveTplList(); }

  let rowsEl = null;
  let quickEl = null;
  let msgEl = null;
  let countEl = null;
  let paramsWrapEl = null;
  let paramsEl = null;
  let paramsSubEl = null;
  let hudEl = null;
  let hudDot = null;
  let hudTxt = null;
  let playBtn = null;
  let stepBtn = null;
  let traceBtn = null;
  let interBtn = null;
  let activeRowId = null;
  let nextRowId = 1;
  let msgTimer = null;
  const openStyleIds = {};
  const state = { rows: [] };
  const changeHandlers = [];

  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escAttr(s) {
    return escHtml(s).replace(/"/g, '&quot;');
  }

  function makeRow(expr) {
    return {
      id: 'tg_r' + (nextRowId++),
      expr: expr == null ? '' : String(expr),
      visible: true,
      color: PALETTE[state.rows.length % PALETTE.length],
      dash: 'solid',
      lw: 2.2,
      xmin: '',
      xmax: ''
    };
  }

  function resetRows(n) {
    state.rows = [];
    for (let i = 0; i < n; i++) state.rows.push(makeRow(''));
  }

  function rowHTML(r, idx) {
    const open = !!openStyleIds[r.id];
    return '<div class="tg-row-wrap" data-wid="' + r.id + '">' +
      '<div class="tg-row' + (r.visible ? '' : ' is-hidden') + '" data-id="' + r.id + '">' +
      '<button type="button" class="tg-dot" title="点击换色" aria-label="点击换色" style="background:' + r.color + '"></button>' +
      '<input class="tg-expr" type="text" spellcheck="false" autocomplete="off" placeholder="例如 y = sin(x)" aria-label="表达式 ' + (idx + 1) + '" value="' + escAttr(r.expr) + '">' +
      '<label class="tg-vis" title="显示 / 隐藏"><input type="checkbox" class="tg-vis-chk"' + (r.visible ? ' checked' : '') + '><span class="tg-vis-lbl">' + t(r.visible ? '显示' : '隐藏') + '</span></label>' +
      '<button type="button" class="tg-rowcfg" title="' + escAttr(t('线条样式')) + '" aria-label="' + escAttr(t('线条样式')) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 7h10"/><path d="M18 7h2"/><circle cx="16" cy="7" r="2"/><path d="M4 17h4"/><path d="M12 17h8"/><circle cx="10" cy="17" r="2"/></svg>' +
      '</button>' +
      '<button type="button" class="tg-del" title="删除行" aria-label="删除行">×</button>' +
      '</div>' +
      '<div class="tg-rstyle" data-id="' + r.id + '"' + (open ? '' : ' hidden') + '>' +
        '<select class="tg-mini-sel tg-r-dash" title="' + escAttr(t('线型')) + '" aria-label="' + escAttr(t('线型')) + '">' +
          '<option value="solid"' + (r.dash === 'solid' ? ' selected' : '') + ' data-i18n="实线">实线</option>' +
          '<option value="dashed"' + (r.dash === 'dashed' ? ' selected' : '') + ' data-i18n="虚线">虚线</option>' +
          '<option value="dotted"' + (r.dash === 'dotted' ? ' selected' : '') + ' data-i18n="点线">点线</option>' +
        '</select>' +
        '<input type="range" class="tg-r-lw" min="1" max="5" step="0.5" value="' + (Number(r.lw) || 2.2) + '" title="' + escAttr(t('线宽')) + '" aria-label="' + escAttr(t('线宽')) + '">' +
        '<span class="tg-r-dom"><span data-i18n="定义域">定义域</span> x∈' +
          '<input class="tg-r-xmin" type="number" step="any" placeholder="−∞" value="' + escAttr(r.xmin == null ? '' : r.xmin) + '">' +
          '<span class="tg-r-sep">…</span>' +
          '<input class="tg-r-xmax" type="number" step="any" placeholder="+∞" value="' + escAttr(r.xmax == null ? '' : r.xmax) + '">' +
        '</span>' +
      '</div>' +
    '</div>';
  }

  function countText(n) {
    const en = (SKW.I18n && SKW.I18n.lang && SKW.I18n.lang() === 'en');
    return en ? (n + (n === 1 ? ' row' : ' rows')) : (n + ' 条');
  }

  function renderRows() {
    if (!rowsEl) return;
    rowsEl.innerHTML = state.rows.map(rowHTML).join('');
    if (countEl) countEl.textContent = countText(state.rows.length);
  }

  function chipKeyHTML(it) {
    return '<button type="button" class="tg-q-key" data-ins="' + escAttr(it.ins) + '" data-back="' + (+it.back || 0) +
      '" data-label="' + escAttr(it.t || it.ins) + '" title="' + escAttr(it.ins) + '">' + escHtml(it.t || it.ins) + '</button>';
  }

  function renderQuick() {
    if (!quickEl) return;
    const cat = FX_CATS.find(c => c.id === fxCat) || FX_CATS[1];
    fxCat = cat.id;
    quickEl.classList.toggle('is-min', !!quickMin);
    const tabs = FX_CATS.map(c =>
      '<button type="button" role="tab" class="tg-q-tab' + (c.id === cat.id ? ' is-on' : '') + '" data-cat="' + c.id +
      '" aria-selected="' + (c.id === cat.id ? 'true' : 'false') + '">' + escHtml(t(c.name)) + '</button>').join('');
    let body = '';
    if (cat.id === 'recent') {
      const list = loadRecent();
      body = '<div class="tg-q-sub"><span>' + escHtml(t('最近使用')) + '</span>' +
        (list.length ? '<button type="button" class="tg-q-link" data-act="clear-recent">' + escHtml(t('清空最近')) + '</button>' : '') + '</div>' +
        '<div class="tg-q-chips">' + (list.length
          ? list.map(it => '<button type="button" class="tg-q-tpl" data-ins="' + escAttr(it.ins) + '" data-back="' + (+it.back || 0) +
              '" data-label="' + escAttr(it.t || it.ins) + '" title="' + escAttr(t('点击插入到光标处') + ' · ' + it.ins) + '">' + escHtml(it.t || it.ins) + '</button>').join('')
          : '<span class="tg-q-empty">' + escHtml(t('暂无最近使用')) + '</span>') + '</div>';
    } else if (cat.id === 'tpl') {
      const hist = loadTplList();
      body = '<div class="tg-q-sub"><span>' + escHtml(t('常用模板')) + '</span></div>' +
        '<div class="tg-q-chips">' + TEMPLATES.map((tp, i) =>
          '<button type="button" class="tg-q-tpl" data-tpl="' + i + '" title="' + escAttr(tp.expr) + '">' + escHtml(tp.t) + '</button>').join('') + '</div>' +
        '<div class="tg-q-sub"><span>' + escHtml(t('历史公式')) + '</span>' +
        (hist.length ? '<button type="button" class="tg-q-link" data-act="clear-tpl">' + escHtml(t('清空历史')) + '</button>' : '') + '</div>' +
        '<div class="tg-q-chips">' + (hist.length
          ? hist.map((ex, i) => '<span class="tg-q-hist"><button type="button" class="tg-q-tpl tg-q-hist-apply" data-hist="' + i +
              '" title="' + escAttr(ex) + '">' + escHtml(ex) + '</button><button type="button" class="tg-q-hist-del" data-hist-del="' + i +
              '" title="' + escAttr(t('删除')) + '" aria-label="' + escAttr(t('删除')) + '">×</button></span>').join('')
          : '<span class="tg-q-empty">' + escHtml(t('暂无历史公式')) + '</span>') + '</div>';
    } else {
      body = '<div class="tg-q-chips">' + (cat.items || []).map(chipKeyHTML).join('') + '</div>';
    }
    quickEl.innerHTML =
      '<div class="tg-q-head">' +
        '<div class="tg-q-tabs" role="tablist" aria-label="' + escAttr(t('公式分类')) + '">' + tabs + '</div>' +
        '<button type="button" class="tg-q-mini" data-act="toggle-min" title="' + escAttr(t('展开')) + '"><span class="tg-q-sigma">Σ</span>' + escHtml(t('公式键盘')) + '</button>' +
        '<button type="button" class="tg-q-ico" data-act="toggle-min" title="' + escAttr(t('收起')) + '" aria-label="' + escAttr(t('收起')) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg></button>' +
        '<button type="button" class="tg-q-ico tg-q-close" data-act="close" title="' + escAttr(t('关闭')) + '" aria-label="' + escAttr(t('关闭')) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '</div>' +
      '<div class="tg-q-body">' + body + '</div>';
  }

  // 浮动定位：优先贴在当前输入框上方；上方越出工作区顶栏就翻到下方，水平夹在视口内
  function positionQuick() {
    if (!quickEl || quickEl.hidden) return;
    const a = quickAnchor || (rowsEl ? rowsEl.querySelector('.tg-expr') : null);
    if (!a) return;
    const r = a.getBoundingClientRect();
    if (!r.width && !r.height) { hideQuick(); return; }
    const w = quickEl.offsetWidth || 432;
    const h = quickEl.offsetHeight || 120;
    const pad = 8;
    const rootTop = root ? root.getBoundingClientRect().top + 50 : pad;
    const minTop = Math.max(pad, rootTop);
    let left = (r.left + r.width / 2 > window.innerWidth / 2) ? (r.right - w) : r.left;
    if (left < pad) left = pad;
    if (left + w > window.innerWidth - pad) left = window.innerWidth - w - pad;
    let top = r.top - h - 8;
    if (top < minTop) {
      const down = r.bottom + 8;
      if (down + h <= window.innerHeight - pad) top = down;
      else top = Math.max(pad, window.innerHeight - h - pad);
    }
    quickEl.style.left = Math.round(left) + 'px';
    quickEl.style.top = Math.round(top) + 'px';
  }

  function showQuick(anchor) {
    if (!quickEl) return;
    if (anchor) quickAnchor = anchor;
    quickEl.hidden = false;
    renderQuick();
    positionQuick();
  }
  function hideQuick() { if (quickEl) quickEl.hidden = true; }

  function showMsg(text, warn) {
    if (!msgEl) return;
    msgEl.textContent = text;
    msgEl.classList.toggle('is-warn', !!warn);
    msgEl.hidden = false;
    if (msgTimer) clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { msgEl.hidden = true; }, 4500);
  }

  function getRows() {
    return state.rows.map(r => ({ id: r.id, expr: r.expr, visible: r.visible, color: r.color }));
  }

  function emitChange(reason) {
    if (countEl) countEl.textContent = countText(state.rows.length);
    const detail = { reason: reason || 'edit', rows: getRows() };
    changeHandlers.slice().forEach(fn => {
      try { fn(detail.rows, detail.reason); } catch (err) { /* 绘图器回调异常不影响输入区 */ }
    });
    if (root) root.dispatchEvent(new CustomEvent('tg:change', { detail: detail, bubbles: true }));
    scheduleArchive();
    requestDraw();
  }

  // 有效公式自动归档：输入停顿后把解析成功的整条表达式写入历史（本地持久化）
  function scheduleArchive() {
    if (archiveTimer) clearTimeout(archiveTimer);
    archiveTimer = setTimeout(function () {
      archiveTimer = null;
      let changed = false;
      state.rows.forEach(function (r) {
        const s = String(r.expr || '').trim();
        if (!s) return;
        let p = null;
        try { p = parseSource(s); } catch (e) { p = null; }
        if (p && p.ok) {
          if (pushTpl(s)) changed = true;
          pushRecent(s, 0, s);
        }
      });
      if (changed && quickEl && !quickEl.hidden) renderQuick();
    }, 650);
  }

  function insertAtCaret(input, text, back) {
    if (!input) return;
    const start = input.selectionStart == null ? input.value.length : input.selectionStart;
    const end = input.selectionEnd == null ? start : input.selectionEnd;
    input.value = input.value.slice(0, start) + text + input.value.slice(end);
    const pos = start + text.length - (back || 0);
    try { input.focus(); input.setSelectionRange(pos, pos); } catch (err) { /* ignore */ }
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // 当前正在编辑的输入框（没有聚焦行时回退到第一行）
  function currentRowInput() {
    if (!rowsEl) return null;
    if (activeRowId) {
      const inp = rowsEl.querySelector('.tg-row[data-id="' + activeRowId + '"] .tg-expr');
      if (inp) return inp;
    }
    return rowsEl.querySelector('.tg-expr:focus') || rowsEl.querySelector('.tg-expr');
  }

  // 模板 / 历史公式套用：填入当前行；没有当前行时新建一行
  function applyFormulaToRow(expr) {
    const text = String(expr == null ? '' : expr);
    let inp = currentRowInput();
    let row = null;
    if (inp) {
      const rowEl = inp.closest ? inp.closest('.tg-row') : null;
      row = state.rows.find(r => r.id === (rowEl && rowEl.dataset.id));
    }
    if (!inp || !row) {
      row = makeRow('');
      state.rows.push(row);
      renderRows();
      inp = rowsEl ? rowsEl.querySelector('.tg-row[data-id="' + row.id + '"] .tg-expr') : null;
      activeRowId = row.id;
      if (!inp) return;
    }
    row.expr = text;
    row.visible = true;
    inp.value = text;
    try { inp.focus(); inp.setSelectionRange(text.length, text.length); } catch (e) { /* ignore */ }
    if (rowsEl) {
      const rowEl2 = inp.closest ? inp.closest('.tg-row') : null;
      if (rowEl2) rowEl2.classList.remove('is-hidden');
      const chk = rowEl2 ? rowEl2.querySelector('.tg-vis-chk') : null;
      if (chk) chk.checked = true;
      const lbl = rowEl2 ? rowEl2.querySelector('.tg-vis-lbl') : null;
      if (lbl) lbl.textContent = t('显示');
    }
    emitChange('template');
    pushTpl(text);
    pushRecent(text, 0, text);
    if (quickEl && !quickEl.hidden) { renderQuick(); positionQuick(); }
  }

  // ── 粘贴清洗：LaTeX / Markdown / 纯文本 → 规范表达式 ──
  function cleanOneLine(raw) {
    let s = String(raw == null ? '' : raw);
    s = s.replace(/[\u200b\u200c\u200d\ufeff]/g, '');
    s = s.replace(/```[a-zA-Z0-9_-]*/g, ' ').replace(/`/g, ' ');
    s = s.replace(/^\s*(?:[-*+•]\s+|\d+[.)]\s+)/, '');
    s = s.replace(/\$\$?/g, ' ');
    s = s.replace(/\\\[|\\\]|\\\(|\\\)/g, ' ');
    s = s.replace(/\\(?:left|right|displaystyle|textstyle|quad|qquad|big|Big|bigg|Bigg)\b/g, ' ');
    s = s.replace(/\\[,;:!\s]/g, ' ');
    for (let k = 0; k < 5; k++) s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))');
    s = s.replace(/\\[dt]?frac\s*(\w)\s*(\w)/g, '($1/$2)');
    s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, 'sqrt($1)');
    s = s.replace(/\\sqrt\s*(\w)/g, 'sqrt($1)');
    s = s.replace(/\\(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|cot|sec|csc|log|ln|exp|abs|sqrt|floor|ceil|round)\b/g, '$1');
    s = s.replace(/\\pi\b/g, 'π').replace(/\\cdot\b|\\times\b/g, '*').replace(/\\div\b/g, '/');
    s = s.replace(/\\operatorname\s*\{([^{}]*)\}/g, '$1');
    s = s.replace(/\\(?:mathrm|mathbf|text|mathit)\s*\{([^{}]*)\}/g, '$1');
    s = s.replace(/\^\s*\{([^{}]*)\}/g, '^($1)');
    s = s.replace(/_\s*\{([^{}]*)\}/g, '_$1');
    s = s.replace(/\{/g, '(').replace(/\}/g, ')');
    s = s.replace(/\\[a-zA-Z]+/g, ' ');
    s = s.replace(/[−–—]/g, '-').replace(/[×·⋅]/g, '*').replace(/÷/g, '/')
         .replace(/（/g, '(').replace(/）/g, ')').replace(/＝/g, '=').replace(/，/g, ',').replace(/／/g, '/');
    s = s.replace(/^\s*(?:[yfg]\s*\(\s*x\s*\)|[yfg])\s*=/i, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    s = s.replace(/^[;.,\s]+|[;.,\s]+$/g, '').trim();
    s = s.replace(/(\d)\s*([a-zA-Zπ(])/g, '$1*$2');
    s = s.replace(/([)π])\s*([a-zA-Z0-9(])/g, '$1*$2');
    return s;
  }

  function balanced(s) {
    let d = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '(') d++;
      else if (ch === ')') { d--; if (d < 0) return false; }
    }
    return d === 0;
  }

  function parsePasted(text) {
    const out = [];
    String(text || '').split(/\r?\n/).forEach(line => {
      let raw = line.trim();
      if (!raw) return;
      if (/^(?:\$\$|\$|\\\[|\\\]|```)/.test(raw) && raw.replace(/\$\$?/g, '').trim() === '') return;
      if (/^\\(?:begin|end)\s*\{/.test(raw)) return;
      raw = raw.replace(/^\\\[|\\\]$/g, '').trim();
      if (!raw) return;
      const cleaned = cleanOneLine(raw);
      if (!cleaned) return;
      const ok = balanced(cleaned) && !/[\\$`{}]/.test(cleaned) && /[0-9a-zA-Zπ]/.test(cleaned);
      out.push({ ok: ok, expr: ok ? cleaned : raw });
    });
    return out;
  }

  function onExprPaste(e) {
    const dt = e.clipboardData || window.clipboardData;
    const text = dt ? (dt.getData('text/plain') || dt.getData('text')) : '';
    if (!text || !text.trim()) return;
    const rowEl = e.target.closest ? e.target.closest('.tg-row') : null;
    if (!rowEl) return;
    e.preventDefault();
    const items = parsePasted(text);
    if (!items.length) { showMsg('粘贴内容未识别到表达式，已保留原文', true); return; }
    const idx = state.rows.findIndex(r => r.id === rowEl.dataset.id);
    if (idx < 0) return;
    let failed = 0;
    items.forEach((it, k) => {
      if (!it.ok) failed++;
      if (k === 0) state.rows[idx].expr = it.expr;
      else state.rows.splice(idx + k, 0, makeRow(it.expr));
    });
    renderRows();
    emitChange('paste');
    const target = rowsEl.querySelector('.tg-row[data-id="' + state.rows[idx].id + '"] .tg-expr');
    if (target) target.focus();
    if (failed) showMsg('已清洗 ' + (items.length - failed) + ' 行；' + failed + ' 行解析失败，已保留原文', true);
    else if (items.length > 1) showMsg('已从粘贴内容清洗出 ' + items.length + ' 条表达式', false);
    else showMsg('已清洗为：' + items[0].expr, false);
  }

  function clearAll() {
    resetRows(1);
    renderRows();
    hideQuick();
    hover = null;
    pointerWorld = null;
    trace.x = (view.xmin + view.xmax) / 2 || 0;
    emitChange('clear');
    showMsg('已清空公式', false);
  }

  function bindSideEvents() {
    const addBtn = root.querySelector('#tg-add-row');
    if (addBtn) addBtn.addEventListener('click', () => {
      const row = makeRow('');
      state.rows.push(row);
      renderRows();
      emitChange('add');
      const inp = rowsEl.querySelector('.tg-row[data-id="' + row.id + '"] .tg-expr');
      if (inp) inp.focus();
    });

    rowsEl.addEventListener('input', e => {
      const inp = e.target.closest ? e.target.closest('.tg-expr') : null;
      if (!inp) return;
      const rowEl = inp.closest('.tg-row');
      const row = state.rows.find(r => r.id === rowEl.dataset.id);
      if (!row) return;
      row.expr = inp.value;
      emitChange('edit');
    });
    rowsEl.addEventListener('change', e => {
      const chk = e.target.closest ? e.target.closest('.tg-vis-chk') : null;
      if (!chk) return;
      const rowEl = chk.closest('.tg-row');
      const row = state.rows.find(r => r.id === rowEl.dataset.id);
      if (!row) return;
      row.visible = !!chk.checked;
      const lbl = chk.parentElement ? chk.parentElement.querySelector('.tg-vis-lbl') : null;
      if (lbl) lbl.textContent = t(row.visible ? '显示' : '隐藏');
      rowEl.classList.toggle('is-hidden', !row.visible);
      emitChange('visible');
    });
    function applyRowStyle(e) {
      const tgt = e.target;
      if (!tgt || !tgt.closest) return false;
      const box = tgt.closest('.tg-rstyle');
      if (!box) return false;
      const row = state.rows.find(r => r.id === box.dataset.id);
      if (!row) return false;
      if (tgt.classList.contains('tg-r-dash')) row.dash = tgt.value;
      else if (tgt.classList.contains('tg-r-lw')) row.lw = Math.max(1, Math.min(5, parseFloat(tgt.value) || 2.2));
      else if (tgt.classList.contains('tg-r-xmin')) row.xmin = tgt.value;
      else if (tgt.classList.contains('tg-r-xmax')) row.xmax = tgt.value;
      else return false;
      emitChange('style');
      return true;
    }
    rowsEl.addEventListener('input', e => { applyRowStyle(e); });
    rowsEl.addEventListener('change', e => { applyRowStyle(e); });
    rowsEl.addEventListener('click', e => {
      const cfg = e.target.closest ? e.target.closest('.tg-rowcfg') : null;
      if (cfg) {
        const wrap = cfg.closest('.tg-row-wrap');
        const id = wrap ? wrap.dataset.wid : '';
        const box = wrap ? wrap.querySelector('.tg-rstyle') : null;
        if (!box) return;
        const next = box.hidden;
        box.hidden = !next;
        openStyleIds[id] = next;
        cfg.setAttribute('aria-expanded', next ? 'true' : 'false');
        return;
      }
      const del = e.target.closest ? e.target.closest('.tg-del') : null;
      if (del) {
        const rowEl = del.closest('.tg-row');
        const idx = state.rows.findIndex(r => r.id === (rowEl && rowEl.dataset.id));
        if (idx < 0) return;
        if (state.rows.length <= 1) { state.rows[0].expr = ''; state.rows[0].visible = true; }
        else state.rows.splice(idx, 1);
        renderRows();
        emitChange('delete');
        return;
      }
      const dot = e.target.closest ? e.target.closest('.tg-dot') : null;
      if (dot) {
        const rowEl = dot.closest('.tg-row');
        const row = state.rows.find(r => r.id === rowEl.dataset.id);
        if (!row) return;
        const i = PALETTE.indexOf(row.color);
        row.color = PALETTE[(i + 1) % PALETTE.length];
        dot.style.background = row.color;
        emitChange('color');
      }
    });
    rowsEl.addEventListener('focusin', e => {
      const inp = e.target.closest ? e.target.closest('.tg-expr') : null;
      if (!inp) return;
      const rowEl = inp.closest('.tg-row');
      activeRowId = rowEl ? rowEl.dataset.id : null;
      showQuick(inp);
    });
    rowsEl.addEventListener('focusout', e => {
      if (!(e.target.classList && e.target.classList.contains('tg-expr'))) return;
      setTimeout(() => {
        const ae = document.activeElement;
        if (ae && ae.classList && (ae.classList.contains('tg-expr') || ae.closest('#tg-quick'))) return;
        hideQuick();
      }, 0);
    });
    rowsEl.addEventListener('paste', e => {
      const inp = e.target.closest ? e.target.closest('.tg-expr') : null;
      if (inp) onExprPaste(e);
    });
    quickEl.addEventListener('pointerdown', e => {
      // 保持输入框焦点（否则 click 前 focusout 就把面板收了）
      if (e.target.closest && e.target.closest('button')) e.preventDefault();
    });
    quickEl.addEventListener('click', e => {
      const btn = e.target.closest ? e.target.closest('button') : null;
      if (!btn || !quickEl.contains(btn)) return;
      const act = btn.dataset.act;
      if (act === 'close') { hideQuick(); return; }
      if (act === 'toggle-min') {
        quickMin = !quickMin;
        lsSetJson(LS_QUICK_MIN, quickMin);
        renderQuick();
        positionQuick();
        return;
      }
      if (act === 'clear-recent') { clearRecent(); renderQuick(); positionQuick(); return; }
      if (act === 'clear-tpl') { clearTpl(); renderQuick(); positionQuick(); return; }
      if (btn.dataset.cat) {
        fxCat = btn.dataset.cat || 'var';
        renderQuick();
        positionQuick();
        return;
      }
      if (btn.dataset.histDel != null && btn.dataset.histDel !== '') {
        if (delTpl(+btn.dataset.histDel)) { renderQuick(); positionQuick(); }
        return;
      }
      if (btn.dataset.tpl != null && btn.dataset.tpl !== '') {
        const tp = TEMPLATES[+btn.dataset.tpl];
        if (tp) applyFormulaToRow(tp.expr);
        return;
      }
      if (btn.dataset.hist != null && btn.dataset.hist !== '') {
        const ex = loadTplList()[+btn.dataset.hist];
        if (ex) applyFormulaToRow(ex);
        return;
      }
      if (btn.dataset.ins != null) {
        const inp = currentRowInput();
        if (!inp) return;
        const bk = +btn.dataset.back || 0;
        insertAtCaret(inp, btn.dataset.ins, bk);
        pushRecent(btn.dataset.ins, bk, btn.dataset.label || btn.dataset.ins);
        if (fxCat === 'recent') { renderQuick(); positionQuick(); }
      }
    });

    // 模板 / 历史公式点击套用时让输入框保持焦点
    quickEl.addEventListener('focusout', e => {
      setTimeout(() => {
        if (!quickEl || quickEl.hidden) return;
        const ae = document.activeElement;
        if (ae && ae.classList && (ae.classList.contains('tg-expr') || ae.closest('#tg-quick'))) return;
        hideQuick();
      }, 0);
    });
  }

  // ══════════════════════════════════════════════════════════════════════
  // 绘图引擎：表达式解析 → 采样 → Canvas 2D 绘制（全部本地，无 API / 无 eval）
  // ══════════════════════════════════════════════════════════════════════

  const CONSTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, phi: (1 + Math.sqrt(5)) / 2 };
  const FUNCS = (function () {
    const lg10 = (typeof Math.log10 === 'function') ? Math.log10 : function (v) { return Math.log(v) / Math.LN10; };
    const lg2 = (typeof Math.log2 === 'function') ? Math.log2 : function (v) { return Math.log(v) / Math.LN2; };
    return {
      sin: Math.sin, cos: Math.cos, tan: Math.tan,
      asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
      arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
      sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
      sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp,
      ln: Math.log, log: Math.log, log10: lg10, log2: lg2, lg: lg10,
      floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign,
      min: Math.min, max: Math.max, pow: Math.pow,
      cot: function (v) { return 1 / Math.tan(v); },
      sec: function (v) { return 1 / Math.cos(v); },
      csc: function (v) { return 1 / Math.sin(v); }
    };
  })();

  function parseSource(src) {
    try {
      let s = String(src == null ? '' : src).trim();
      if (!s) return { ok: false, empty: true, error: '', vars: [] };
      s = s.replace(/[−–—]/g, '-').replace(/[×·⋅]/g, '*').replace(/÷/g, '/')
        .replace(/（/g, '(').replace(/）/g, ')').replace(/＝/g, '=').replace(/／/g, '/')
        .replace(/π/g, ' pi ').replace(/\s+/g, ' ').trim();
      s = s.replace(/^(?:[yfg]\s*(?:\(\s*x\s*\))?)\s*=\s*/i, '').trim();
      if (s.indexOf('=') >= 0) throw new Error('只支持 y = f(x) 形式');

      // tokenize
      const toks = [];
      for (let i = 0; i < s.length;) {
        const c = s[i];
        if (c === ' ') { i++; continue; }
        if ((c >= '0' && c <= '9') || (c === '.' && s[i + 1] >= '0' && s[i + 1] <= '9')) {
          const mm = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i));
          if (!mm) throw new Error('数字格式错误');
          toks.push({ t: 'n', v: parseFloat(mm[0]) });
          i += mm[0].length;
          continue;
        }
        if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || c === '_') {
          const mm = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
          toks.push({ t: 'i', v: mm[0] });
          i += mm[0].length;
          continue;
        }
        if ('+-*/^(),'.indexOf(c) >= 0) { toks.push({ t: 'o', v: c }); i++; continue; }
        throw new Error('无法识别字符 "' + c + '"');
      }
      if (!toks.length) return { ok: false, empty: true, error: '', vars: [] };

      let pos = 0;
      const peek = () => toks[pos];
      const isOp = (tk, v) => !!(tk && tk.t === 'o' && tk.v === v);
      const expectOp = v => { if (!isOp(toks[pos], v)) throw new Error('缺少 "' + v + '"'); pos++; };

      function parseExpr() {
        let node = parseTerm();
        while (peek() && (isOp(peek(), '+') || isOp(peek(), '-'))) {
          const op = toks[pos++].v;
          node = { k: 'bin', op: op, a: node, b: parseTerm() };
        }
        return node;
      }
      function parseTerm() {
        let node = parseUnary();
        for (;;) {
          const tk = peek();
          if (!tk) break;
          if (isOp(tk, '*') || isOp(tk, '/')) {
            const op = toks[pos++].v;
            node = { k: 'bin', op: op, a: node, b: parseUnary() };
          } else if (tk.t === 'n' || tk.t === 'i' || isOp(tk, '(')) {
            // 隐式乘法：2x / 3(x+1) / (x+1)(x-1) / x sin(x)
            node = { k: 'bin', op: '*', a: node, b: parseUnary() };
          } else break;
        }
        return node;
      }
      function parseUnary() {
        const tk = peek();
        if (isOp(tk, '-')) { pos++; return { k: 'neg', a: parseUnary() }; }
        if (isOp(tk, '+')) { pos++; return parseUnary(); }
        return parsePower();
      }
      function parsePower() {
        const base = parsePrimary();
        if (isOp(peek(), '^')) { pos++; return { k: 'bin', op: '^', a: base, b: parseUnary() }; }
        return base;
      }
      function parsePrimary() {
        const tk = peek();
        if (!tk) throw new Error('表达式不完整');
        if (tk.t === 'n') { pos++; return { k: 'num', v: tk.v }; }
        if (tk.t === 'i') {
          pos++;
          const name = tk.v;
          if (Object.prototype.hasOwnProperty.call(FUNCS, name)) {
            if (!isOp(peek(), '(')) throw new Error('函数 ' + name + ' 后需要括号');
            pos++;
            const args = [];
            if (!isOp(peek(), ')')) {
              args.push(parseExpr());
              while (isOp(peek(), ',')) { pos++; args.push(parseExpr()); }
            }
            expectOp(')');
            return { k: 'call', name: name, args: args };
          }
          if (Object.prototype.hasOwnProperty.call(CONSTS, name)) return { k: 'num', v: CONSTS[name] };
          if (name === 'x' || name === 'X') return { k: 'var', name: 'x' };
          if (/^[A-Za-z]$/.test(name)) return { k: 'var', name: name };
          throw new Error('未知名称 "' + name + '"');
        }
        if (isOp(tk, '(')) { pos++; const e = parseExpr(); expectOp(')'); return e; }
        throw new Error('意外的符号 "' + tk.v + '"');
      }

      const ast = parseExpr();
      if (pos < toks.length) throw new Error('多余的符号 "' + toks[pos].v + '"');

      const vars = [];
      function compile(node) {
        switch (node.k) {
          case 'num': { const v = node.v; return function () { return v; }; }
          case 'var': {
            if (node.name === 'x') return function (env) { return env.x; };
            if (vars.indexOf(node.name) < 0) vars.push(node.name);
            const nm = node.name;
            return function (env) { return env.p[nm]; };
          }
          case 'neg': { const a = compile(node.a); return function (env) { return -a(env); }; }
          case 'bin': {
            const a = compile(node.a), b = compile(node.b);
            switch (node.op) {
              case '+': return function (env) { return a(env) + b(env); };
              case '-': return function (env) { return a(env) - b(env); };
              case '*': return function (env) { return a(env) * b(env); };
              case '/': return function (env) { return a(env) / b(env); };
              default: return function (env) { return Math.pow(a(env), b(env)); };
            }
          }
          case 'call': {
            const fs = node.args.map(compile);
            const fn = FUNCS[node.name];
            if ((node.name === 'min' || node.name === 'max' || node.name === 'atan2') && fs.length >= 2) {
              if (node.name === 'atan2') return function (env) { return Math.atan2(fs[0](env), fs[1](env)); };
              const multi = node.name === 'min' ? Math.min : Math.max;
              if (fs.length > 2) return function (env) { return multi.apply(Math, fs.map(function (f) { return f(env); })); };
              return function (env) { return multi(fs[0](env), fs[1](env)); };
            }
            if (node.name === 'pow' && fs.length >= 2) return function (env) { return Math.pow(fs[0](env), fs[1](env)); };
            if (fs.length === 1) { const f0 = fs[0]; return function (env) { return fn(f0(env)); }; }
            if (!fs.length) return function () { return fn(); };
            return function () { return NaN; };
          }
        }
        return function () { return NaN; };
      }
      const fn = compile(ast);
      return { ok: true, fn: fn, vars: vars, error: '' };
    } catch (err) {
      return { ok: false, error: (err && err.message) ? err.message : '解析失败', vars: [] };
    }
  }

  function evalFn(fn, env, x) {
    env.x = x;
    try {
      const y = fn(env);
      if (typeof y !== 'number' || !isFinite(y)) return NaN;
      return y;
    } catch (e) { return NaN; }
  }

  const parseCache = new Map();
  function getParsed(src) {
    const key = String(src == null ? '' : src).trim();
    if (!key) return { ok: false, empty: true, error: '', vars: [] };
    if (parseCache.has(key)) return parseCache.get(key);
    const res = parseSource(key);
    if (parseCache.size > 300) parseCache.clear();
    parseCache.set(key, res);
    return res;
  }

  // ── 参数滑块状态 ──
  const params = {};      // name -> { value, min, max, step }
  const paramPool = {};   // 丢失后再出现时恢复原设置
  let paramKey = '';

  function fmtParamVal(p) {
    const st = Math.abs(Number(p.step) || 0.1);
    let dec = 0;
    const s = String(st);
    if (s.indexOf('e-') >= 0) dec = Math.min(6, parseInt(s.split('e-')[1], 10) || 2);
    else if (s.indexOf('.') >= 0) dec = Math.min(6, s.split('.')[1].length);
    else if (st < 1) dec = 2;
    return Number(p.value).toFixed(dec);
  }

  let headlessDraw = false;   // 文档内快照块离屏复用渲染时置 true：不重建工具面板的滑块 DOM、不动参数池
  function syncParams(names) {
    if (headlessDraw) {
      names.forEach(k => { if (!params[k]) params[k] = { value: 1, min: -5, max: 5, step: 0.1 }; });
      return;
    }
    Object.keys(params).forEach(k => {
      if (names.indexOf(k) < 0) { paramPool[k] = params[k]; delete params[k]; }
    });
    names.forEach(k => {
      if (!params[k]) {
        const old = paramPool[k];
        params[k] = old ? old : { value: 1, min: -5, max: 5, step: 0.1 };
        if (params[k].value < params[k].min) params[k].value = params[k].min;
        if (params[k].value > params[k].max) params[k].value = params[k].max;
      }
      if (!params[k].def) {
        params[k].def = { value: params[k].value, min: params[k].min, max: params[k].max, step: params[k].step };
      }
    });
    const key = names.join('\u0001');
    if (key !== paramKey) {
      paramKey = key;
      renderParams(names);
    }
  }

  let paramsFoldBtn = null;
  let paramsFolded = false;
  function applyParamsFold() {
    if (paramsWrapEl) paramsWrapEl.classList.toggle('is-folded', !!paramsFolded);
    if (paramsEl) paramsEl.hidden = !!paramsFolded;
    if (paramsFoldBtn) {
      paramsFoldBtn.setAttribute('aria-expanded', paramsFolded ? 'false' : 'true');
      const zh = paramsFolded ? '展开' : '收起';
      paramsFoldBtn.title = t(zh);
      paramsFoldBtn.setAttribute('aria-label', t(zh));
      paramsFoldBtn.setAttribute('data-i18n-title', zh);
    }
  }
  function resetParams() {
    Object.keys(params).forEach(function (k) {
      const p = params[k];
      const d = p.def;
      if (!d) return;
      p.min = d.min; p.max = d.max; p.step = d.step; p.value = d.value;
    });
    const names = Object.keys(params);
    renderParams(names);
    applyParamsFold();
    requestDraw();
    showMsg(t('已重置参数'), false);
  }

  function renderParams(names) {
    if (!paramsWrapEl || !paramsEl) return;
    if (!names.length) {
      paramsWrapEl.hidden = true;
      paramsEl.innerHTML = '';
      if (paramsSubEl) paramsSubEl.textContent = '';
      return;
    }
    paramsWrapEl.hidden = false;
    if (paramsSubEl) paramsSubEl.textContent = names.length + ' ' + t('滑块');
    paramsEl.innerHTML = names.map(function (name) {
      const p = params[name];
      return '<div class="tg-param" data-name="' + escAttr(name) + '">' +
        '<div class="tg-param-top"><span class="tg-param-name">' + escHtml(name) + '</span><span class="tg-param-val">' + escHtml(fmtParamVal(p)) + '</span></div>' +
        '<input type="range" class="tg-param-range" min="' + escAttr(p.min) + '" max="' + escAttr(p.max) + '" step="' + escAttr(p.step) + '" value="' + escAttr(p.value) + '" aria-label="' + escAttr(name) + '">' +
        '<div class="tg-param-limits">' +
          '<label title="' + escAttr(t('最小')) + '"><span>min</span><input type="number" class="tg-p-min" step="any" value="' + escAttr(p.min) + '" aria-label="' + escAttr(name + ' min') + '"></label>' +
          '<label title="' + escAttr(t('最大')) + '"><span>max</span><input type="number" class="tg-p-max" step="any" value="' + escAttr(p.max) + '" aria-label="' + escAttr(name + ' max') + '"></label>' +
          '<label title="' + escAttr(t('步长')) + '"><span>step</span><input type="number" class="tg-p-step" step="any" min="0" value="' + escAttr(p.step) + '" aria-label="' + escAttr(name + ' step') + '"></label>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function applyLimitInput(num) {
    const card = num.closest ? num.closest('.tg-param') : null;
    if (!card) return;
    const p = params[card.dataset.name];
    if (!p) return;
    const cls = num.classList;
    const raw = parseFloat(num.value);
    if (!isFinite(raw)) {
      num.value = cls.contains('tg-p-min') ? p.min : cls.contains('tg-p-max') ? p.max : p.step;
      return;
    }
    if (cls.contains('tg-p-min')) {
      if (raw >= p.max) {
        p.max = raw + (Math.abs(raw) < 1e9 ? 1 : Math.abs(raw) * 0.5);
        const mx = card.querySelector('.tg-p-max');
        if (mx) mx.value = p.max;
      }
      p.min = raw;
    } else if (cls.contains('tg-p-max')) {
      if (raw <= p.min) {
        p.min = raw - (Math.abs(raw) < 1e9 ? 1 : Math.abs(raw) * 0.5);
        const mn = card.querySelector('.tg-p-min');
        if (mn) mn.value = p.min;
      }
      p.max = raw;
    } else {
      p.step = raw > 0 ? raw : 0.1;
      num.value = p.step;
    }
    if (p.value < p.min) p.value = p.min;
    if (p.value > p.max) p.value = p.max;
    const range = card.querySelector('.tg-param-range');
    if (range) {
      range.min = String(p.min); range.max = String(p.max);
      range.step = String(p.step); range.value = String(p.value);
    }
    const val = card.querySelector('.tg-param-val');
    if (val) val.textContent = fmtParamVal(p);
    requestDraw();
  }

  // ── 视图 / 画布 / 追踪状态 ──
  let canvas = null;
  let ctx = null;
  let cssW = 0, cssH = 0, dpr = 1;
  let view = { xmin: -10, xmax: 10, ymin: -6, ymax: 6 };
  let lastScene = null;
  let lastSig = '';
  let lastSamples = [];
  let intersections = [];
  let hover = null;
  let pointerWorld = null;
  let panning = null;
  let rafDraw = 0;
  let frameLabels = [];
  let pendingBubbles = [];
  function queueBubble(scene, px, py, text, color) {
    pendingBubbles.push([px, py, text, color]);
  }
  function flushPendingBubbles(scene) {
    for (let i = 0; i < pendingBubbles.length; i++) {
      if (frameLabels.length >= 14) break;
      const b = pendingBubbles[i];
      drawBubble(scene, b[0], b[1], b[2], b[3], true);
    }
  }

  const trace = { on: true, playing: false, x: 0, raf: 0, last: 0, grow: true, speed: 1, progress: 1, follow: false, animA: null, animB: null };
  const inters = { on: true };
  const feats = { ext: true, mid: true, zero: true, inter: true, infl: false, tan: false, area: false };
  const viewOpts = { grid: true, axes: true };

  function requestDraw() {
    if (rafDraw) return;
    rafDraw = requestAnimationFrame(function () { rafDraw = 0; draw(); });
  }

  function syncSize() {
    if (!canvas || !plotEl) return;
    const r = plotEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    const nd = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    if (w === cssW && h === cssH && nd === dpr && canvas.width) return;
    cssW = w; cssH = h; dpr = nd;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
  }

  function themePalette() {
    if (SKW.Theme && typeof SKW.Theme.colors === 'function') {
      try {
        const c = SKW.Theme.colors();
        if (c && c.bg) return c;
      } catch (e) { /* ignore */ }
    }
    return {
      bg: '#ffffff', panel: '#F6F7F9', grid: '#DFE4EA', axis: '#CBD5E1',
      text: '#111827', text2: '#374151', muted: '#6B7280', faint: '#9CA3AF',
      accent: '#2563EB', accentSoft: '#EFF4FF'
    };
  }
  function isDarkTheme() {
    const th = document.documentElement.getAttribute('data-theme');
    return th === 'dark' || th === 'black';
  }
  function curveColor(c) {
    if (!isDarkTheme()) return c;
    const i = PALETTE.indexOf(c);
    return i >= 0 ? PALETTE_DEEP[i] : c;
  }
  const FEAT_COLORS = { max: '#16A34A', min: '#DC2626', lmax: '#F59E0B', lmin: '#F59E0B', mid: '#7C3AED', zero: '#0891B2', infl: '#DB2777', inter: '#F97316' };
  const FEAT_COLORS_DEEP = { max: '#4ade80', min: '#f87171', lmax: '#fbbf24', lmin: '#fbbf24', mid: '#a78bfa', zero: '#22d3ee', infl: '#f472b6', inter: '#fb923c' };
  function featColor(kind) {
    const m = isDarkTheme() ? FEAT_COLORS_DEEP : FEAT_COLORS;
    return m[kind] || '#2563EB';
  }

  function niceTicks(min, max, target) {
    const span = max - min;
    if (!(span > 0) || !isFinite(span)) return { step: 1, ticks: [] };
    const raw = span / Math.max(2, target);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / mag;
    const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
    const ticks = [];
    const start = Math.ceil(min / step - 1e-9) * step;
    for (let v = start; v <= max + step * 1e-9; v += step) {
      const val = Math.abs(v) < step * 1e-9 ? 0 : v;
      ticks.push(val);
      if (ticks.length > 400) break;
    }
    return { step: step, ticks: ticks };
  }

  function fmtTick(v, step) {
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e5 || a < 1e-4) return v.toExponential(0).replace('e+', 'e');
    let dec = 0;
    if (step > 0 && step < 1) dec = Math.min(6, Math.ceil(-Math.log10(step) - 1e-9));
    let s = v.toFixed(dec);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    if (s === '-0') s = '0';
    return s;
  }

  function fmtCoord(v) {
    if (!isFinite(v)) return '–';
    const a = Math.abs(v);
    if (a < 1e-9) return '0';
    if (a >= 1e4 || a < 1e-3) return v.toExponential(2);
    let s = v.toFixed(3);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    if (s === '-0') s = '0';
    return s;
  }

  function worldToPx(x, y, W, H) {
    const px = (x - view.xmin) / (view.xmax - view.xmin) * W;
    const py = (view.ymax - y) / (view.ymax - view.ymin) * H;
    return { px: px, py: py };
  }

  function analyze() {
    const items = state.rows.map(function (row) {
      const src = String(row.expr == null ? '' : row.expr).trim();
      if (!src) return { row: row, ok: false, empty: true, vars: [] };
      const p = getParsed(src);
      if (!p.ok) return { row: row, ok: false, error: p.error || '解析失败', vars: [] };
      return { row: row, ok: true, fn: p.fn, vars: p.vars };
    });
    const vars = [];
    let errors = 0;
    items.forEach(function (it) {
      if (it.error) errors++;
      if (it.ok) it.vars.forEach(function (v) { if (vars.indexOf(v) < 0) vars.push(v); });
    });
    vars.sort();
    return { items: items, vars: vars, errors: errors };
  }

  function rowDomain(row) {
    const a = row && row.xmin != null ? String(row.xmin).trim() : '';
    const b = row && row.xmax != null ? String(row.xmax).trim() : '';
    const na = a === '' ? NaN : Number(a);
    const nb = b === '' ? NaN : Number(b);
    return {
      xmin: isFinite(na) ? na : -Infinity,
      xmax: isFinite(nb) ? nb : Infinity
    };
  }
  function dashPattern(row) {
    const d = row && row.dash;
    if (d === 'dashed') return [8, 5];
    if (d === 'dotted') return [1.5, 4.5];
    return [];
  }
  function rowLineWidth(row) {
    const w = row ? Number(row.lw) : 2.2;
    return isFinite(w) && w > 0 ? w : 2.2;
  }
  function animEdge() {
    // 动画期间以「开始播放时的定义域」为绝对基准（画面跟随平移时曲线揭示范围不跟着漂）
    let a = view.xmin, b = view.xmax;
    if (isFinite(trace.animA) && isFinite(trace.animB) && trace.animB > trace.animA) { a = trace.animA; b = trace.animB; }
    const span = b - a;
    const p = Math.max(0, Math.min(1, Number(trace.progress)));
    if (!(span > 0)) return { min: view.xmin, max: view.xmax, front: 0, center: 0 };
    const center = (a + b) / 2;
    if (trace.grow) {
      const half = span / 2 * p;
      return { min: center - half, max: center + half, front: center + half, center: center };
    }
    return { min: a, max: a + span * p, front: a + span * p, center: center };
  }

  // 画面跟随：追踪小球播放时，视图横向平移让小球停在画面 anchor 处，网格/坐标轴随球滚动
  function followView(dt) {
    if (!trace.follow) return;
    const span = view.xmax - view.xmin;
    if (!(span > 0)) return;
    const tx = animEdge().front;
    if (!isFinite(tx)) return;
    const anchor = 0.4;
    const want = tx - span * anchor;
    const k = Math.min(1, Math.max(0.06, dt * 9));
    const nx = view.xmin + (want - view.xmin) * k;
    if (!isFinite(nx)) return;
    view.xmin = nx;
    view.xmax = nx + span;
    trace.x = tx;
  }

  function sampleCurve(it, W, H, env) {
    const N = Math.max(240, Math.min(1600, Math.round(W * 1.5)));
    const pts = new Array(N + 1);
    const dx = (view.xmax - view.xmin) / N;
    const yLim = H * 6;
    const dom = rowDomain(it.row);
    for (let i = 0; i <= N; i++) {
      const x = view.xmin + i * dx;
      const y = evalFn(it.fn, env, x);
      const ok = isFinite(y) && x >= dom.xmin - 1e-12 && x <= dom.xmax + 1e-12;
      const px = (x - view.xmin) / (view.xmax - view.xmin) * W;
      let py = ok ? (view.ymax - y) / (view.ymax - view.ymin) * H : NaN;
      if (ok) {
        if (!isFinite(py)) py = y > 0 ? -yLim : yLim;
        if (py > yLim) py = yLim;
        if (py < -yLim) py = -yLim;
      }
      pts[i] = { x: x, y: y, px: px, py: py, ok: ok };
    }
    return { row: it.row, fn: it.fn, color: curveColor(it.row.color), rawColor: it.row.color, pts: pts };
  }

  function buildScene(W, H) {
    const cols = themePalette();
    const analyzed = analyze();
    if (!analyzed.errors) syncParams(analyzed.vars);
    const env = { x: 0, p: {} };
    Object.keys(params).forEach(function (k) { env.p[k] = params[k].value; });
    const samples = [];
    analyzed.items.forEach(function (it) {
      if (it.ok && it.row.visible) samples.push(sampleCurve(it, W, H, env));
    });
    const tx = niceTicks(view.xmin, view.xmax, Math.max(2, Math.round(W / 90)));
    const ty = niceTicks(view.ymin, view.ymax, Math.max(2, Math.round(H / 64)));
    const scene = { W: W, H: H, cols: cols, analyzed: analyzed, env: env, samples: samples, tx: tx, ty: ty };
    scene.features = (feats.ext || feats.mid || feats.zero || feats.infl || feats.area) ? computeFeatures(scene) : null;
    return scene;
  }

  function sceneSignature(W, H) {
    const th = document.documentElement.getAttribute('data-theme') || 'light';
    const ff = (feats.ext ? 1 : 0) + '' + (feats.mid ? 1 : 0) + (feats.zero ? 1 : 0) + (feats.infl ? 1 : 0) + (feats.area ? 1 : 0) + (feats.inter ? 1 : 0);
    return W + '|' + H + '|' + th + '|' +
      view.xmin + ',' + view.xmax + ',' + view.ymin + ',' + view.ymax + '|' +
      (inters.on ? 1 : 0) + '|' + ff + '|' +
      (viewOpts.grid ? 1 : 0) + (viewOpts.axes ? 1 : 0) + '|' +
      state.rows.map(function (r) {
        return (r.visible ? 1 : 0) + ':' + r.color + ':' + (r.dash || '') + ':' + (r.lw || '') + ':' + (r.xmin || '') + ':' + (r.xmax || '') + ':' + r.expr;
      }).join('\u0002') + '|' +
      Object.keys(params).sort().map(function (k) { return k + '=' + params[k].value; }).join(',');
  }

  function curveSegments(s) {
    const segs = [];
    let cur = null;
    const spanY = Math.abs(view.ymax - view.ymin) || 1;
    const outY = 2.5 * spanY;
    for (let i = 0; i < s.pts.length; i++) {
      const p = s.pts[i];
      if (!p.ok) { cur = null; continue; }
      if (cur && cur.length) {
        const q = cur[cur.length - 1];
        const dy = Math.abs(p.y - q.y);
        if (dy > 4 * spanY && Math.abs(p.y) > outY && Math.abs(q.y) > outY && p.y * q.y < 0) cur = null;
      }
      if (!cur) { cur = []; segs.push(cur); }
      cur.push(p);
    }
    return segs;
  }

  function computeIntersections(scene) {
    const out = [];
    const list = scene.samples;
    if (!inters.on || list.length < 2) return out;
    const N = 400;
    const dx = (view.xmax - view.xmin) / N;
    for (let a = 0; a < list.length && out.length < 200; a++) {
      for (let b = a + 1; b < list.length && out.length < 200; b++) {
        let prevX = 0, prevG = NaN;
        for (let i = 0; i <= N; i++) {
          const x = view.xmin + i * dx;
          const ya = evalFn(list[a].fn, scene.env, x);
          const yb = evalFn(list[b].fn, scene.env, x);
          const g = (isFinite(ya) && isFinite(yb)) ? (ya - yb) : NaN;
          if (i > 0 && isFinite(g) && isFinite(prevG) && prevG !== 0 && g !== 0 && (prevG > 0) !== (g > 0)) {
            let lo = prevX, hi = x, glo = prevG;
            for (let k = 0; k < 40; k++) {
              const mid = (lo + hi) / 2;
              const y1 = evalFn(list[a].fn, scene.env, mid);
              const y2 = evalFn(list[b].fn, scene.env, mid);
              const gm = (isFinite(y1) && isFinite(y2)) ? (y1 - y2) : NaN;
              if (!isFinite(gm)) break;
              if ((gm > 0) === (glo > 0)) { lo = mid; glo = gm; } else hi = mid;
            }
            const rx = (lo + hi) / 2;
            const ry = evalFn(list[a].fn, scene.env, rx);
            if (isFinite(ry)) out.push({ x: rx, y: ry, color: featColor('inter') });
          }
          prevX = x; prevG = g;
        }
      }
    }
    return out;
  }

  // ── 特征点自动分析（极值 / 中点 / 零点 / 拐点 / 面积，全部本地数值计算） ──
  function refineExtreme(f, a, b, isMax) {
    if (!(b > a)) return NaN;
    const gr = 0.6180339887498949;
    let lo = a, hi = b;
    let c = hi - gr * (hi - lo), d = lo + gr * (hi - lo);
    let fc = f(c), fd = f(d);
    if (!isFinite(fc) || !isFinite(fd)) return NaN;
    for (let k = 0; k < 30; k++) {
      const better = isMax ? (fc > fd) : (fc < fd);
      if (better) { hi = d; d = c; fd = fc; c = hi - gr * (hi - lo); fc = f(c); }
      else { lo = c; c = d; fc = fd; d = lo + gr * (hi - lo); fd = f(d); }
      if (!isFinite(fc) || !isFinite(fd)) return NaN;
    }
    return (lo + hi) / 2;
  }

  function computeFeatures(scene) {
    const out = { ext: [], mid: [], zero: [], infl: [], area: [] };
    const x0 = view.xmin, x1 = view.xmax;
    const span = x1 - x0;
    if (!(span > 0)) return out;
    const ylo = view.ymin, yhi = view.ymax;
    const yspan = Math.abs(yhi - ylo) || 1;
    const guard = yspan * 60;
    const N = 600;
    const xTol = span * 0.012;
    let extCount = 0;
    const inGuard = function (v) { return isFinite(v) && Math.abs(v) <= guard; };

    scene.samples.forEach(function (s, si) {
      const f = function (x) {
        const v = evalFn(s.fn, scene.env, x);
        return isFinite(v) ? v : NaN;
      };
      const xs = new Array(N + 1), vs = new Array(N + 1);
      for (let i = 0; i <= N; i++) { xs[i] = x0 + span * i / N; vs[i] = f(xs[i]); }

      if (feats.ext) {
        let hiI = -1, loI = -1;
        for (let i = 0; i <= N; i++) {
          const v = vs[i];
          if (!inGuard(v)) continue;
          if (v < ylo - yspan * 0.2 || v > yhi + yspan * 0.2) continue;
          if (hiI < 0 || v > vs[hiI]) hiI = i;
          if (loI < 0 || v < vs[loI]) loI = i;
        }
        const addExt = function (x, y, kind) {
          if (!isFinite(x) || !inGuard(y)) return;
          if (y < ylo - yspan * 0.08 || y > yhi + yspan * 0.08) return;
          for (let j = 0; j < out.ext.length; j++) {
            if (Math.abs(out.ext[j].x - x) < xTol && Math.abs(out.ext[j].y - y) < yspan * 0.02) return;
          }
          if (extCount >= 24) return;
          extCount++;
          out.ext.push({ x: x, y: y, kind: kind, color: featColor(kind), idx: si });
        };
        if (hiI >= 0) {
          const rx = refineExtreme(f, xs[Math.max(0, hiI - 1)], xs[Math.min(N, hiI + 1)], true);
          if (isFinite(rx)) addExt(rx, f(rx), 'max'); else addExt(xs[hiI], vs[hiI], 'max');
        }
        if (loI >= 0) {
          const rx = refineExtreme(f, xs[Math.max(0, loI - 1)], xs[Math.min(N, loI + 1)], false);
          if (isFinite(rx)) addExt(rx, f(rx), 'min'); else addExt(xs[loI], vs[loI], 'min');
        }
        for (let i = 1; i < N; i++) {
          const a = vs[i - 1], b = vs[i], c = vs[i + 1];
          if (!inGuard(a) || !inGuard(b) || !inGuard(c)) continue;
          if (Math.abs(b - a) > yspan * 1.5 || Math.abs(c - b) > yspan * 1.5) continue;
          const d1 = b - a, d2 = c - b;
          if (d1 === 0 || d2 === 0) continue;
          if ((d1 > 0) !== (d2 > 0)) {
            const isMax = d1 > 0 && d2 < 0;
            const rx = refineExtreme(f, xs[i - 1], xs[i + 1], isMax);
            const ry = isFinite(rx) ? f(rx) : NaN;
            if (!isFinite(rx) || !isFinite(ry)) continue;
            let nearGlobal = false;
            for (let j = 0; j < out.ext.length; j++) {
              if ((out.ext[j].kind === 'max' || out.ext[j].kind === 'min') && Math.abs(out.ext[j].x - rx) < xTol * 1.6) { nearGlobal = true; break; }
            }
            if (!nearGlobal) addExt(rx, ry, isMax ? 'lmax' : 'lmin');
          }
        }
      }

      if (feats.mid) {
        const xm = (x0 + x1) / 2;
        const ym = f(xm);
        if (inGuard(ym)) out.mid.push({ x: xm, y: ym, kind: 'interval', color: featColor('mid'), idx: si });
        let total = 0;
        const lens = new Array(N + 1); lens[0] = 0;
        for (let i = 1; i <= N; i++) {
          let seg = 0;
          if (inGuard(vs[i - 1]) && inGuard(vs[i]) && Math.abs(vs[i] - vs[i - 1]) < yspan * 3) {
            const dx = xs[i] - xs[i - 1], dy = vs[i] - vs[i - 1];
            seg = Math.sqrt(dx * dx + dy * dy);
          }
          total += seg; lens[i] = total;
        }
        if (total > 0) {
          const half = total / 2;
          let k = 1;
          while (k < N && lens[k] < half) k++;
          const l0 = lens[k - 1], l1 = lens[k];
          const u = l1 > l0 ? (half - l0) / (l1 - l0) : 0;
          const ax = xs[k - 1] + (xs[k] - xs[k - 1]) * u;
          const ay = f(ax);
          if (inGuard(ay) && Math.abs(ax - xm) > span * 0.02) out.mid.push({ x: ax, y: ay, kind: 'arc', color: featColor('mid'), idx: si });
        }
      }

      if (feats.zero) {
        let zc = 0;
        for (let i = 1; i <= N && zc < 12; i++) {
          const a = vs[i - 1], b = vs[i];
          if (!inGuard(a) || !inGuard(b)) continue;
          if (Math.abs(a) < 1e-9) { out.zero.push({ x: xs[i - 1], y: 0, color: featColor('zero'), idx: si }); zc++; continue; }
          if ((a > 0) === (b > 0)) continue;
          if (Math.abs(b - a) > yspan * 5) continue;
          let lo = xs[i - 1], hi = xs[i], flo = a;
          for (let k = 0; k < 45; k++) {
            const m = (lo + hi) / 2, fm = f(m);
            if (!isFinite(fm)) break;
            if ((fm > 0) === (flo > 0)) { lo = m; flo = fm; } else hi = m;
          }
          out.zero.push({ x: (lo + hi) / 2, y: 0, color: featColor('zero'), idx: si }); zc++;
        }
      }

      if (feats.infl) {
        let ic = 0;
        const h = span * 1e-4;
        const d2 = function (x) {
          const a = f(x - h), b = f(x), c = f(x + h);
          if (!isFinite(a) || !isFinite(b) || !isFinite(c)) return NaN;
          return c - 2 * b + a;
        };
        const eps = yspan * 1e-9;
        let prevX = NaN, prevD = NaN;
        for (let i = 1; i < N && ic < 8; i++) {
          if (!inGuard(vs[i - 1]) || !inGuard(vs[i]) || !inGuard(vs[i + 1])) { prevD = NaN; continue; }
          if (Math.abs(vs[i] - vs[i - 1]) > yspan * 0.5 || Math.abs(vs[i + 1] - vs[i]) > yspan * 0.5) { prevD = NaN; continue; }
          const x = xs[i];
          const g = d2(x);
          if (!isFinite(g) || Math.abs(g) < eps) { prevD = NaN; continue; }
          if (isFinite(prevD) && (prevD > 0) !== (g > 0)) {
            let lo = prevX, hi = x, glo = prevD;
            for (let k = 0; k < 40; k++) {
              const m = (lo + hi) / 2, gm = d2(m);
              if (!isFinite(gm)) break;
              if ((gm > 0) === (glo > 0)) { lo = m; glo = gm; } else hi = m;
            }
            const rx = (lo + hi) / 2, ry = f(rx);
            if (inGuard(ry) && ry > ylo - yspan * 0.15 && ry < yhi + yspan * 0.15) {
              out.infl.push({ x: rx, y: ry, color: featColor('infl'), idx: si }); ic++;
            }
            prevX = x; prevD = g;
          } else {
            prevX = x; prevD = g;
          }
          // 只保留最新点，避免已交点重复触发
          if (ic && out.infl.length && Math.abs(out.infl[out.infl.length - 1].x - x) < xTol) prevD = NaN;
        }
      }

      if (feats.area) {
        let sum = 0;
        for (let i = 1; i <= N; i++) {
          const a = vs[i - 1], b = vs[i];
          if (!inGuard(a) || !inGuard(b)) continue;
          if (Math.abs(b - a) > yspan * 3) continue;
          sum += 0.5 * (a + b) * (xs[i] - xs[i - 1]);
        }
        if (isFinite(sum)) out.area.push({ value: sum, color: s.color, key: s.row.id, idx: si });
      }
    });
    return out;
  }

  // ── Canvas 绘制 ──
  function drawGridAndAxes(scene) {
    const W = scene.W, H = scene.H, cols = scene.cols;
    ctx.font = '11px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    if (!viewOpts.grid && !viewOpts.axes) return;

    if (viewOpts.grid) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = cols.grid;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      scene.tx.ticks.forEach(function (v) {
        const px = Math.round(worldToPx(v, 0, W, H).px) + 0.5;
        if (px < -1 || px > W + 1) return;
        ctx.moveTo(px, 0); ctx.lineTo(px, H);
      });
      scene.ty.ticks.forEach(function (v) {
        const py = Math.round(worldToPx(0, v, W, H).py) + 0.5;
        if (py < -1 || py > H + 1) return;
        ctx.moveTo(0, py); ctx.lineTo(W, py);
      });
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    const zero = worldToPx(0, 0, W, H);
    const hasXAxis = zero.py >= 0 && zero.py <= H;
    const hasYAxis = zero.px >= 0 && zero.px <= W;
    if (viewOpts.axes) {
      ctx.strokeStyle = cols.axis;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (hasXAxis) { const yy = Math.round(zero.py) + 0.5; ctx.moveTo(0, yy); ctx.lineTo(W, yy); }
      if (hasYAxis) { const xx = Math.round(zero.px) + 0.5; ctx.moveTo(xx, 0); ctx.lineTo(xx, H); }
      ctx.stroke();
    }

    ctx.fillStyle = cols.muted;
    ctx.textAlign = 'center';
    const labelY = hasXAxis ? Math.min(H - 12, Math.max(12, zero.py + 13)) : H - 12;
    scene.tx.ticks.forEach(function (v) {
      const px = worldToPx(v, 0, W, H).px;
      if (px < 20 || px > W - 20) return;
      ctx.fillText(fmtTick(v, scene.tx.step), px, labelY);
    });
    ctx.textAlign = 'right';
    const labelX = hasYAxis ? Math.max(28, zero.px - 6) : 28;
    scene.ty.ticks.forEach(function (v) {
      if (v === 0) return;
      const py = worldToPx(0, v, W, H).py;
      if (py < 10 || py > H - 10) return;
      ctx.fillText(fmtTick(v, scene.ty.step), labelX, py);
    });
    ctx.fillStyle = cols.faint;
    ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText('x', W - 8, hasXAxis ? Math.min(H - 4, zero.py - 4) : H - 6);
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('y', hasYAxis ? Math.min(W - 14, zero.px + 7) : 8, 6);
    ctx.textBaseline = 'middle';
  }

  function roundRectPath(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawBubble(scene, px, py, text, color, soft) {
    const W = scene.W, H = scene.H, cols = scene.cols;
    ctx.font = '600 11.5px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
    const tw = ctx.measureText(text).width;
    const bw = tw + 14, bh = 21;
    const cands = [
      [px + 13, py - 31], [px + 13, py + 12],
      [px - 13 - bw, py - 31], [px - 13 - bw, py + 12],
      [px - bw / 2, py - 36], [px - bw / 2, py + 16]
    ];
    let pick = null;
    for (let i = 0; i < cands.length; i++) {
      let bx = cands[i][0], by = cands[i][1];
      if (bx + bw > W - 4) bx = W - 4 - bw;
      if (bx < 4) bx = 4;
      if (by < 4) by = 4;
      if (by + bh > H - 4) by = H - 4 - bh;
      const r = [bx, by, bx + bw, by + bh];
      let hit = false;
      for (let j = 0; j < frameLabels.length; j++) {
        const o = frameLabels[j];
        if (r[0] < o[2] + 2 && r[2] > o[0] - 2 && r[1] < o[3] + 2 && r[3] > o[1] - 2) { hit = true; break; }
      }
      if (!hit) { pick = r; break; }
      if (!pick) pick = r;
    }
    if (soft && frameLabels.length) {
      let anyHit = false;
      for (let j = 0; j < frameLabels.length; j++) {
        const o = frameLabels[j];
        if (pick[0] < o[2] + 2 && pick[2] > o[0] - 2 && pick[1] < o[3] + 2 && pick[3] > o[1] - 2) { anyHit = true; break; }
      }
      if (anyHit) return false;
    }
    const bx = pick[0], by = pick[1];
    frameLabels.push(pick);
    roundRectPath(bx, by, bw, bh, 6);
    ctx.fillStyle = cols.bg; ctx.globalAlpha = 0.95; ctx.fill(); ctx.globalAlpha = 1;
    ctx.lineWidth = 1; ctx.strokeStyle = color; ctx.stroke();
    ctx.fillStyle = cols.text;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + 7, by + bh / 2 + 0.5);
  }

  function pulseAdd() {
    if (!trace.playing) return 0;
    const t = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000;
    return 1.2 + 1.2 * Math.sin(t * 5);
  }

  function drawIntersections(scene) {
    const W = scene.W, H = scene.H, cols = scene.cols;
    const add = pulseAdd();
    intersections.forEach(function (p) {
      const q = worldToPx(p.x, p.y, W, H);
      if (!isFinite(q.px) || !isFinite(q.py)) return;
      if (q.px < -8 || q.px > W + 8 || q.py < -8 || q.py > H + 8) return;
      ctx.beginPath(); ctx.arc(q.px, q.py, 4.5 + add, 0, Math.PI * 2);
      ctx.lineWidth = 1; ctx.strokeStyle = p.color; ctx.globalAlpha = 0.45; ctx.stroke(); ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(q.px, q.py, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = cols.bg; ctx.fill();
      ctx.lineWidth = 1.6; ctx.strokeStyle = p.color; ctx.stroke();
      ctx.beginPath(); ctx.arc(q.px, q.py, 1.3, 0, Math.PI * 2);
      ctx.fillStyle = p.color; ctx.fill();
    });
  }

  function drawTag(scene, bx, by, text, color) {
    const cols = scene.cols;
    ctx.font = '600 11px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
    const tw = ctx.measureText(text).width;
    const bw = tw + 12, bh = 19;
    roundRectPath(bx, by, bw, bh, 5);
    ctx.fillStyle = cols.bg; ctx.globalAlpha = 0.94; ctx.fill(); ctx.globalAlpha = 1;
    ctx.lineWidth = 1; ctx.strokeStyle = color; ctx.stroke();
    ctx.fillStyle = cols.text;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + 6, by + bh / 2 + 0.5);
  }

  function drawAreaShade(scene) {
    if (!feats.area) return;
    const W = scene.W, H = scene.H;
    const y0 = worldToPx(0, 0, W, H).py;
    const yspan = Math.abs(view.ymax - view.ymin) || 1;
    scene.samples.forEach(function (s) {
      ctx.save();
      ctx.fillStyle = s.color; ctx.globalAlpha = 0.10;
      let seg = [];
      const flush = function () {
        if (seg.length < 2) { seg = []; return; }
        const first = seg[0], last = seg[seg.length - 1];
        ctx.beginPath();
        ctx.moveTo(first.px, y0);
        seg.forEach(function (p) { ctx.lineTo(p.px, p.py); });
        ctx.lineTo(last.px, y0);
        ctx.closePath(); ctx.fill();
        seg = [];
      };
      for (let i = 0; i < s.pts.length; i++) {
        const p = s.pts[i];
        const okp = p.ok && isFinite(p.y) && Math.abs(p.y) < yspan * 50;
        if (!okp) { flush(); continue; }
        if (seg.length && Math.abs(p.y - seg[seg.length - 1].y) > yspan * 3) flush();
        seg.push(p);
      }
      flush();
      ctx.restore();
    });
  }

  function drawFeatures(scene) {
    const F = scene.features;
    if (!F) return;
    const W = scene.W, H = scene.H, cols = scene.cols;
    const add = pulseAdd();
    const inView = function (q) { return isFinite(q.px) && isFinite(q.py) && q.px > -6 && q.px < W + 6 && q.py > -6 && q.py < H + 6; };

    // 极值
    if (feats.ext && F.ext && F.ext.length) {
      F.ext.forEach(function (e) {
        const q = worldToPx(e.x, e.y, W, H);
        if (!inView(q)) return;
        const global = e.kind === 'max' || e.kind === 'min';
        ctx.beginPath(); ctx.arc(q.px, q.py, (global ? 6 : 4.6) + add, 0, Math.PI * 2);
        ctx.lineWidth = 1.1; ctx.strokeStyle = e.color; ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(q.px, q.py, global ? 5.4 : 4.2, 0, Math.PI * 2);
        ctx.fillStyle = global ? e.color : cols.bg; ctx.fill();
        ctx.lineWidth = 1.7; ctx.strokeStyle = e.color; ctx.stroke();
        if (global) {
          ctx.beginPath(); ctx.arc(q.px, q.py, 1.6, 0, Math.PI * 2);
          ctx.fillStyle = cols.bg; ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(q.px, q.py, 1.4, 0, Math.PI * 2);
          ctx.fillStyle = e.color; ctx.fill();
        }
      });
    }

    // 中点（区间中点 + 曲线弧长中点）
    if (feats.mid && F.mid && F.mid.length) {
      F.mid.forEach(function (m) {
        const q = worldToPx(m.x, m.y, W, H);
        if (!inView(q)) return;
        ctx.beginPath(); ctx.arc(q.px, q.py, 6, 0, Math.PI * 2);
        ctx.setLineDash([3, 3]); ctx.lineWidth = 1.4; ctx.strokeStyle = m.color; ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(q.px - 8, q.py); ctx.lineTo(q.px + 8, q.py);
        ctx.moveTo(q.px, q.py - 8); ctx.lineTo(q.px, q.py + 8);
        ctx.lineWidth = 1; ctx.strokeStyle = m.color; ctx.globalAlpha = 0.7; ctx.stroke(); ctx.globalAlpha = 1;
      });
    }

    // 零点（与 x 轴交点）
    if (feats.zero && F.zero && F.zero.length) {
      F.zero.forEach(function (z) {
        const q = worldToPx(z.x, 0, W, H);
        if (!inView(q)) return;
        ctx.beginPath(); ctx.arc(q.px, q.py, 4 + add * 0.6, 0, Math.PI * 2);
        ctx.lineWidth = 1; ctx.strokeStyle = z.color; ctx.globalAlpha = 0.45; ctx.stroke(); ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(q.px, q.py, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = cols.bg; ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = z.color; ctx.stroke();
      });
    }

    // 拐点
    if (feats.infl && F.infl && F.infl.length) {
      F.infl.forEach(function (p) {
        const q = worldToPx(p.x, p.y, W, H);
        if (!inView(q)) return;
        ctx.save();
        ctx.translate(q.px, q.py); ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = p.color; ctx.lineWidth = 1.6;
        ctx.strokeRect(-4.2, -4.2, 8.4, 8.4);
        ctx.restore();
      });
    }
  }

  let featListSig = '';
  function curveTag(i) {
    const subs = ['\u2081', '\u2082', '\u2083', '\u2084', '\u2085', '\u2086', '\u2087', '\u2088'];
    return 'y' + (subs[i] || String(i + 1));
  }
  function updateFeatList(scene) {
    const listEl = root ? root.querySelector('#tg-feat-list') : null;
    if (!listEl) return;
    const F = scene.features;
    const groups = scene.samples.map(function (s, i) {
      let eq = String(s.row.expr == null ? '' : s.row.expr).trim();
      if (eq.length > 14) eq = eq.slice(0, 13) + '…';
      return { idx: i, color: s.color, tag: curveTag(i), eq: eq || 'f(x)', items: [] };
    });
    const pushItem = function (idx, color, name, val, cls) {
      const g = groups[idx] || groups[0];
      const box = g ? g.items : null;
      if (!box) return;
      box.push({ color: color, name: name, val: val, cls: cls || '' });
    };
    if (trace.on && scene.samples.length) {
      const s0 = scene.samples[0];
      const edge = animEdge();
      const tx = trace.progress < 1 ? edge.front : Number(trace.x);
      const ty = evalFn(s0.fn, scene.env, tx);
      if (isFinite(tx) && isFinite(ty)) {
        let val = '(' + fmtCoord(tx) + ', ' + fmtCoord(ty) + ')';
        if (feats.tan) {
          const k = slopeAt(scene, s0, tx);
          if (isFinite(k)) val += '  k=' + fmtCoord(k);
        }
        pushItem(0, s0.color, t('追踪点'), val, ' is-trace');
      }
    }
    if (F) {
      if (feats.ext && F.ext) {
        F.ext.forEach(function (e) {
          const nm = e.kind === 'max' ? t('最高点') : e.kind === 'min' ? t('最低点') : t('局部极值');
          pushItem(e.idx || 0, e.color, nm, '(' + fmtCoord(e.x) + ', ' + fmtCoord(e.y) + ')');
        });
      }
      if (feats.mid && F.mid) {
        F.mid.forEach(function (m) {
          pushItem(m.idx || 0, m.color, m.kind === 'arc' ? t('曲线中点') : t('区间中点'), '(' + fmtCoord(m.x) + ', ' + fmtCoord(m.y) + ')');
        });
      }
      if (feats.zero && F.zero) {
        F.zero.forEach(function (z) {
          pushItem(z.idx || 0, z.color, t('零点'), '(' + fmtCoord(z.x) + ', 0)');
        });
      }
      if (feats.infl && F.infl) {
        F.infl.forEach(function (p) {
          pushItem(p.idx || 0, p.color, t('拐点'), '(' + fmtCoord(p.x) + ', ' + fmtCoord(p.y) + ')');
        });
      }
      if (feats.area && F.area) {
        F.area.forEach(function (a) {
          pushItem(a.idx || 0, a.color, t('积分面积'), fmtCoord(a.value));
        });
      }
    }
    const interItems = [];
    if (feats.inter && intersections && intersections.length) {
      intersections.forEach(function (p) {
        interItems.push({ color: p.color, name: t('交点'), val: '(' + fmtCoord(p.x) + ', ' + fmtCoord(p.y) + ')', cls: '' });
      });
    }
    const activeGroups = groups.filter(function (g) { return g.items.length; });
    const sig = activeGroups.map(function (g) { return g.idx + ':' + g.eq + '|' + g.items.map(function (it) { return it.name + it.val; }).join(','); }).join('\n') + '#' + interItems.length + '#' + interItems.map(function (it) { return it.val; }).join(',');
    if (sig === featListSig && listEl.childNodes.length) return;
    featListSig = sig;
    const itemHtml = function (it) {
      return '<div class="tg-feat-item' + it.cls + '">' +
        '<span class="tg-feat-dot" style="background:' + escAttr(it.color) + '"></span>' +
        '<span class="tg-feat-name">' + escHtml(it.name) + '</span>' +
        '<span class="tg-feat-val">' + escHtml(it.val) + '</span></div>';
    };
    let html = '';
    activeGroups.forEach(function (g) {
      html += '<div class="tg-feat-curve"><span class="tg-feat-dot" style="background:' + escAttr(g.color) + '"></span>' +
        '<span class="tg-feat-eq" style="color:' + escAttr(g.color) + '">' + escHtml(g.tag + ' = ' + g.eq) + '</span></div>';
      html += g.items.map(itemHtml).join('');
    });
    if (interItems.length) {
      html += '<div class="tg-feat-curve"><span class="tg-feat-dot" style="background:' + escAttr(interItems[0].color) + '"></span>' +
        '<span class="tg-feat-eq">' + escHtml(t('交点')) + ' (' + interItems.length + ')</span></div>';
      html += interItems.map(itemHtml).join('');
    }
    if (!html) html = '<div class="tg-feat-empty">' + escHtml(t('当前无特征点')) + '</div>';
    listEl.innerHTML = html;
  }

  function slopeAt(scene, s, x) {
    const span = view.xmax - view.xmin;
    const h = Math.max(1e-6, Math.abs(span) * 1e-4);
    const y1 = evalFn(s.fn, scene.env, x - h);
    const y2 = evalFn(s.fn, scene.env, x + h);
    if (!isFinite(y1) || !isFinite(y2)) return NaN;
    return (y2 - y1) / (2 * h);
  }

  function drawTangentLine(scene, s, tx, ty, color) {
    const span = view.xmax - view.xmin;
    const k = slopeAt(scene, s, tx);
    if (!isFinite(k)) return;
    const half = Math.abs(span) * 0.13;
    const xa = tx - half, xb = tx + half;
    const qa = worldToPx(xa, ty + k * (xa - tx), scene.W, scene.H);
    const qb = worldToPx(xb, ty + k * (xb - tx), scene.W, scene.H);
    if (!isFinite(qa.px) || !isFinite(qa.py) || !isFinite(qb.px) || !isFinite(qb.py)) return;
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.moveTo(qa.px, qa.py); ctx.lineTo(qb.px, qb.py); ctx.stroke();
    ctx.restore();
  }

  function drawTrace(scene) {
    if (!trace.on) return;
    const s = scene.samples[0];
    if (!s) return;
    const W = scene.W, H = scene.H, cols = scene.cols;
    const edge = animEdge();
    let tx = (trace.progress < 1) ? edge.front : Number(trace.x);
    if (!isFinite(tx)) tx = 0;
    if (tx < view.xmin) tx = view.xmin;
    if (tx > view.xmax) tx = view.xmax;
    const ty = evalFn(s.fn, scene.env, tx);
    if (!isFinite(ty)) return;
    const q = worldToPx(tx, ty, W, H);
    if (!isFinite(q.px) || !isFinite(q.py)) return;

    // 高亮轨迹（xmin → tx 的加粗光带）
    const segs = curveSegments(s);
    ctx.save();
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    segs.forEach(function (seg) {
      const pts = [];
      for (let i = 0; i < seg.length; i++) {
        const p = seg[i];
        if (p.x > tx) {
          if (i > 0 && seg[i - 1].x <= tx) pts.push(q);
          break;
        }
        pts.push(p);
      }
      if (pts.length < 2) return;
      ctx.beginPath();
      pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.px, p.py); else ctx.lineTo(p.px, p.py); });
      ctx.stroke();
    });
    ctx.restore();

    if (feats.tan) drawTangentLine(scene, s, tx, ty, s.color);

    const px = Math.max(0, Math.min(W, q.px));
    const py = Math.max(-6, Math.min(H + 6, q.py));
    const add = pulseAdd();
    ctx.beginPath(); ctx.arc(px, py, 6.5 + add, 0, Math.PI * 2);
    ctx.lineWidth = 1; ctx.strokeStyle = s.color; ctx.globalAlpha = 0.4; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(px, py, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = cols.bg; ctx.globalAlpha = 0.92; ctx.fill(); ctx.globalAlpha = 1;
    ctx.lineWidth = 2.4; ctx.strokeStyle = s.color; ctx.stroke();
    ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2);
    ctx.fillStyle = s.color; ctx.fill();
  }

  function drawHover(scene) {
    if (!hover) return;
    const W = scene.W, H = scene.H, cols = scene.cols;
    if (hover.py < -20 || hover.py > H + 20) return;
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = cols.faint;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const hx = Math.round(hover.px) + 0.5, hy = Math.round(hover.py) + 0.5;
    ctx.moveTo(hx, 0); ctx.lineTo(hx, H);
    ctx.moveTo(0, hy); ctx.lineTo(W, hy);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.arc(hover.px, hover.py, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = hover.color; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = cols.bg; ctx.stroke();
  }

  // 每行错误提示（可见文字，悬停 title 之外的第二重提示）
  let lastErrSig = '';
  function renderRowErrors(items) {
    if (!rowsEl) return;
    const sig = (items || []).map(function (it) { return (it.error && it.row ? it.row.id + ':' + it.error : ''); }).join('|');
    const hasDom = !!rowsEl.querySelector('.tg-row-err');
    if (sig === lastErrSig && ((sig === '') === !hasDom)) return;   // 行被重渲染清掉提示时也要重建
    lastErrSig = sig;
    const olds = rowsEl.querySelectorAll('.tg-row-err');
    for (let i = 0; i < olds.length; i++) olds[i].remove();
    (items || []).forEach(function (it) {
      if (!it.error || !it.row || !it.row.id) return;
      const el = rowsEl.querySelector('.tg-row[data-id="' + it.row.id + '"]');
      if (!el) return;
      const d = document.createElement('div');
      d.className = 'tg-row-err';
      d.setAttribute('data-for', it.row.id);
      d.setAttribute('role', 'alert');
      d.textContent = '⚠ ' + it.error;
      el.insertAdjacentElement('afterend', d);
    });
  }

  function applyRowStates(scene) {
    if (!rowsEl) return;
    scene.analyzed.items.forEach(function (it) {
      const el = rowsEl.querySelector('.tg-row[data-id="' + it.row.id + '"]');
      if (!el) return;
      const isErr = !!it.error;
      el.classList.toggle('is-err', isErr);
      if (isErr) el.title = '⚠ ' + it.error;
      else if (el.hasAttribute('title')) el.removeAttribute('title');
    });
    renderRowErrors(scene.analyzed.items);
    const empty = root.querySelector('.tg-plot-empty');
    const emptyT = root.querySelector('.tg-plot-empty-t');
    const hasCurve = scene.samples.length > 0;
    if (empty) empty.hidden = hasCurve;
    if (emptyT && !hasCurve) {
      const key = scene.analyzed.errors > 0 ? '表达式有误，请检查' : '输入公式，例如 y = sin(x)';
      if (emptyT.getAttribute('data-key') !== key) {
        emptyT.setAttribute('data-key', key);
        emptyT.textContent = t(key);
      }
    }
  }

  function updateHud(scene) {
    if (!hudEl) return;
    let txt = '', color = '';
    if (hover) {
      txt = 'x = ' + fmtCoord(hover.x) + '   y = ' + fmtCoord(hover.y);
      color = hover.color;
    } else if (pointerWorld && !panning) {
      txt = 'x = ' + fmtCoord(pointerWorld.x) + '   y = ' + fmtCoord(pointerWorld.y);
      color = scene.cols.muted;
    } else if (trace.on && scene.samples.length) {
      const s = scene.samples[0];
      const edge = animEdge();
      let tx = (trace.progress < 1) ? edge.front : Number(trace.x);
      if (!isFinite(tx)) tx = 0;
      tx = Math.max(view.xmin, Math.min(view.xmax, tx));
      const ty = evalFn(s.fn, scene.env, tx);
      if (isFinite(ty)) {
        txt = 'x = ' + fmtCoord(tx) + '   y = ' + fmtCoord(ty);
        if (feats.tan) {
          const k = slopeAt(scene, s, tx);
          if (isFinite(k)) txt += '   k = ' + fmtCoord(k);
        }
        color = s.color;
      }
    }
    if (!txt) { hudEl.hidden = true; return; }
    hudEl.hidden = false;
    if (hudDot) hudDot.style.background = color || 'transparent';
    let extra = '';
    if (feats.inter && intersections.length) extra += '   ' + t('交点') + ' × ' + intersections.length;
    const F = scene.features;
    const sub = root ? root.querySelector('#tg-feat-sub') : null;
    if (sub) {
      const parts = [];
      if (F) {
        if (feats.ext && F.ext && F.ext.length) parts.push(t('极值') + ' ' + F.ext.length);
        if (feats.zero && F.zero && F.zero.length) parts.push(t('零点') + ' ' + F.zero.length);
        if (feats.mid && F.mid && F.mid.length) parts.push(t('中点') + ' ' + F.mid.length);
        if (feats.infl && F.infl && F.infl.length) parts.push(t('拐点') + ' ' + F.infl.length);
      }
      sub.textContent = parts.join(' · ');
    }
    if (hudTxt) hudTxt.textContent = txt + extra;
  }

  function draw() {
    if (!canvas || !ctx) return;
    syncSize();
    const W = cssW, H = cssH;
    const sig = sceneSignature(W, H);
    let scene;
    if (lastScene && lastSig === sig && lastScene.W === W && lastScene.H === H) {
      scene = lastScene;
    } else {
      scene = buildScene(W, H);
      scene.intersections = inters.on ? computeIntersections(scene) : [];
      lastScene = scene;
      lastSig = sig;
    }
    lastSamples = scene.samples;
    intersections = scene.intersections || [];
    applyRowStates(scene);

    const cols = scene.cols;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = cols.bg;
    ctx.fillRect(0, 0, W, H);

    frameLabels = [];
    pendingBubbles = [];
    drawGridAndAxes(scene);
    drawAreaShade(scene);

    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const edge = animEdge();
    const growing = trace.progress < 1;
    scene.samples.forEach(function (s) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = rowLineWidth(s.row);
      ctx.setLineDash(dashPattern(s.row));
      curveSegments(s).forEach(function (seg) {
        let pts = seg;
        if (growing) pts = seg.filter(function (p) { return p.x >= edge.min - 1e-9 && p.x <= edge.max + 1e-9; });
        if (pts.length < 2) return;
        ctx.beginPath();
        pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.px, p.py); else ctx.lineTo(p.px, p.py); });
        ctx.stroke();
      });
    });
    ctx.setLineDash([]);

    drawFeatures(scene);
    drawIntersections(scene);
    drawTrace(scene);
    drawHover(scene);
    updateFeatList(scene);
    updateHud(scene);
  }

  // ── 交互：悬停 / 拖动平移 / 滚轮缩放 / 双击重置 ──
  function updateHoverAt(sx, sy) {
    hover = null;
    if (!lastSamples.length) return;
    let best = 40 * 40;
    for (let c = 0; c < lastSamples.length; c++) {
      const s = lastSamples[c];
      const pts = s.pts;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (!p.ok || !isFinite(p.py)) continue;
        const dx = p.px - sx, dy = p.py - sy;
        const d = dx * dx + dy * dy;
        if (d < best) {
          best = d;
          hover = { rowId: s.row.id, x: p.x, y: p.y, px: p.px, py: p.py, color: s.color };
        }
      }
    }
    if (hover && lastScene) {
      const s = lastSamples.find(function (it) { return it.row.id === hover.rowId; });
      if (s) {
        const y = evalFn(s.fn, lastScene.env, hover.x);
        if (isFinite(y)) {
          const q = worldToPx(hover.x, y, cssW, cssH);
          hover.y = y;
          hover.px = q.px;
          hover.py = Math.max(-cssH * 6, Math.min(cssH * 6, q.py));
        }
      }
    }
  }

  function zoomAt(wx, wy, sx, sy, factor) {
    const xs = view.xmax - view.xmin, ys = view.ymax - view.ymin;
    const nxs = Math.max(1e-6, Math.min(1e9, xs * factor));
    const nys = Math.max(1e-6, Math.min(1e9, ys * factor));
    const rx = Math.max(0, Math.min(1, sx / Math.max(1, cssW)));
    const ry = Math.max(0, Math.min(1, sy / Math.max(1, cssH)));
    view.xmin = wx - rx * nxs;
    view.xmax = view.xmin + nxs;
    view.ymax = wy + ry * nys;
    view.ymin = view.ymax - nys;
  }

  // 绘图区悬浮缩放按钮（＋ / － / 适应 / 重置）
  const SVG_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
  const SVG_MINUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg>';
  const SVG_FIT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  const SVG_RESET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.2h4.2"/></svg>';

  function zoomByCenter(factor) {
    const xs = view.xmin + (view.xmax - view.xmin) / 2;
    const ys = view.ymin + (view.ymax - view.ymin) / 2;
    zoomAt(xs, ys, (cssW || 800) / 2, (cssH || 500) / 2, factor);
    requestDraw();
  }

  function mountPlotTools() {
    if (!plotEl || plotEl.querySelector('.tg-zoom')) return;
    const bar = document.createElement('div');
    bar.className = 'tg-zoom';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', t('视图缩放'));
    bar.innerHTML =
      '<button type="button" class="tg-zbtn" data-z="in" title="' + t('放大') + '" aria-label="' + t('放大') + '">' + SVG_PLUS + '</button>' +
      '<button type="button" class="tg-zbtn" data-z="out" title="' + t('缩小') + '" aria-label="' + t('缩小') + '">' + SVG_MINUS + '</button>' +
      '<button type="button" class="tg-zbtn" data-z="fit" title="' + t('适应视图') + '" aria-label="' + t('适应视图') + '">' + SVG_FIT + '</button>' +
      '<button type="button" class="tg-zbtn" data-z="reset" title="' + t('重置视图') + '" aria-label="' + t('重置视图') + '">' + SVG_RESET + '</button>';
    bar.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    bar.addEventListener('click', function (e) {
      const b = e.target.closest ? e.target.closest('.tg-zbtn') : null;
      if (!b) return;
      e.stopPropagation();
      const z = b.getAttribute('data-z');
      if (z === 'in') zoomByCenter(0.8);
      else if (z === 'out') zoomByCenter(1.25);
      else if (z === 'fit') fitCurves();
      else if (z === 'reset') resetView();
    });
    plotEl.appendChild(bar);
  }

  function bindPlotEvents() {
    if (!canvas) return;

    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const sx = e.clientX - r.left, sy = e.clientY - r.top;
      const wx = view.xmin + (sx / Math.max(1, cssW)) * (view.xmax - view.xmin);
      const wy = view.ymax - (sy / Math.max(1, cssH)) * (view.ymax - view.ymin);
      const k = Math.exp((e.deltaY || 0) * 0.0012);
      const factor = Math.max(0.2, Math.min(5, k));
      zoomAt(wx, wy, sx, sy, factor);
      if (trace.x < view.xmin) trace.x = view.xmin;
      if (trace.x > view.xmax) trace.x = view.xmax;
      requestDraw();
    }, { passive: false });

    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      panning = {
        sx: e.clientX, sy: e.clientY, id: e.pointerId, moved: 0,
        view: { xmin: view.xmin, xmax: view.xmax, ymin: view.ymin, ymax: view.ymax }
      };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      canvas.classList.add('is-panning');
    });

    canvas.addEventListener('pointermove', function (e) {
      const r = canvas.getBoundingClientRect();
      if (panning) {
        const dx = e.clientX - panning.sx, dy = e.clientY - panning.sy;
        panning.moved = Math.max(panning.moved, Math.abs(dx) + Math.abs(dy));
        const ux = (panning.view.xmax - panning.view.xmin) / Math.max(1, cssW);
        const uy = (panning.view.ymax - panning.view.ymin) / Math.max(1, cssH);
        view.xmin = panning.view.xmin - dx * ux;
        view.xmax = panning.view.xmax - dx * ux;
        view.ymin = panning.view.ymin + dy * uy;
        view.ymax = panning.view.ymax + dy * uy;
        hover = null;
        requestDraw();
        return;
      }
      pointerWorld = {
        x: view.xmin + ((e.clientX - r.left) / Math.max(1, cssW)) * (view.xmax - view.xmin),
        y: view.ymax - ((e.clientY - r.top) / Math.max(1, cssH)) * (view.ymax - view.ymin)
      };
      updateHoverAt(e.clientX - r.left, e.clientY - r.top);
      requestDraw();
    });

    const endPan = function (e) {
      if (!panning) return;
      try { canvas.releasePointerCapture(panning.id); } catch (err) { /* ignore */ }
      panning = null;
      canvas.classList.remove('is-panning');
      requestDraw();
    };
    canvas.addEventListener('pointerup', endPan);
    canvas.addEventListener('pointercancel', endPan);
    canvas.addEventListener('pointerleave', function () {
      hover = null;
      pointerWorld = null;
      requestDraw();
    });
    canvas.addEventListener('dblclick', function () { resetView(); });
  }

  // ── 播放 / 步进 / 开关 ──
  const ICO_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M8 5v14l11-7z"/></svg>';
  const ICO_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
  function updateTraceButton() {
    if (!playBtn) return;
    playBtn.innerHTML = trace.playing ? ICO_PAUSE : ICO_PLAY;
    const zh = trace.playing ? '暂停' : '播放';
    playBtn.title = t(zh);
    playBtn.setAttribute('aria-label', t(zh));
    playBtn.setAttribute('data-i18n-title', zh);
    playBtn.classList.toggle('is-on', trace.playing);
  }
  function updateToggleButtons() {
    if (!root) return;
    const sync = function (sel, val) {
      const el = root.querySelector(sel);
      if (el && el.checked !== !!val) el.checked = !!val;
    };
    sync('#tg-trace', trace.on);
    sync('#tg-grow', trace.grow);
    sync('#tg-tan', feats.tan);
    sync('#tg-follow', trace.follow);
    sync('#tg-f-ext', feats.ext);
    sync('#tg-f-mid', feats.mid);
    sync('#tg-f-zero', feats.zero);
    sync('#tg-f-inter', feats.inter);
    sync('#tg-f-infl', feats.infl);
    sync('#tg-f-area', feats.area);
    sync('#tg-grid-chk', viewOpts.grid);
    sync('#tg-axes-chk', viewOpts.axes);
  }

  // ── 快照：保存 / 加载 / 重命名 / 删除多套函数图配置（localStorage 持久化） ──
  const LS_SNAPS = 'skw_tg_snaps_v1';
  let snapItems = [];
  let snapActiveId = null;
  let snapListEl = null;
  let snapCountEl = null;
  let snapPopEl = null;
  let snapNameEl = null;
  let snapSaveBtn = null;
  let snapRenameId = null;

  function loadSnaps() {
    const raw = lsGetJson(LS_SNAPS, null);
    snapItems = [];
    snapActiveId = null;
    if (!raw || !Array.isArray(raw.items)) return;
    raw.items.forEach(function (it) {
      if (!it || typeof it !== 'object' || !it.data) return;
      snapItems.push({
        id: String(it.id || ('tg_snap_' + Math.random().toString(36).slice(2, 9))),
        name: String(it.name || t('保存快照')),
        ts: Number(it.ts) || Date.now(),
        data: it.data
      });
    });
    snapActiveId = raw.activeId ? String(raw.activeId) : null;
  }
  function saveSnaps() { lsSetJson(LS_SNAPS, { items: snapItems, activeId: snapActiveId }); }
  function snapTime(ts) {
    const d = new Date(ts || Date.now());
    const p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function captureSnapshot() {
    const pv = {};
    Object.keys(params).forEach(function (k) {
      const p = params[k];
      pv[k] = { value: p.value, min: p.min, max: p.max, step: p.step };
    });
    return {
      rows: state.rows.map(function (r) {
        return {
          expr: r.expr, color: r.color, visible: !!r.visible,
          dash: r.dash || 'solid', lw: Number(r.lw) || 2.2,
          xmin: r.xmin == null ? '' : String(r.xmin), xmax: r.xmax == null ? '' : String(r.xmax)
        };
      }),
      toggles: {
        trace: !!trace.on, grow: !!trace.grow, tan: !!feats.tan, follow: !!trace.follow,
        ext: !!feats.ext, mid: !!feats.mid, zero: !!feats.zero, inter: !!feats.inter,
        infl: !!feats.infl, area: !!feats.area, grid: !!viewOpts.grid, axes: !!viewOpts.axes
      },
      anim: {
        playing: !!trace.playing, speed: Number(trace.speed) || 1,
        progress: Number(trace.progress), x: Number(trace.x),
        animA: (typeof trace.animA === 'number' && isFinite(trace.animA)) ? trace.animA : null,
        animB: (typeof trace.animB === 'number' && isFinite(trace.animB)) ? trace.animB : null
      },
      view: { xmin: view.xmin, xmax: view.xmax, ymin: view.ymin, ymax: view.ymax },
      display: { grid: !!viewOpts.grid, axes: !!viewOpts.axes },
      params: pv
    };
  }
  function applySnapshot(item) {
    const d = item && item.data;
    if (!d) return false;
    const tg = d.toggles || {};
    const dm = d.display || {};
    if (trace.playing) stopPlay();

    trace.on = tg.trace !== undefined ? !!tg.trace : true;
    trace.grow = tg.grow !== undefined ? !!tg.grow : true;
    trace.follow = !!tg.follow;
    feats.tan = !!tg.tan;
    feats.ext = tg.ext !== undefined ? !!tg.ext : true;
    feats.mid = tg.mid !== undefined ? !!tg.mid : true;
    feats.zero = tg.zero !== undefined ? !!tg.zero : true;
    feats.inter = tg.inter !== undefined ? !!tg.inter : true;
    inters.on = feats.inter;
    feats.infl = !!tg.infl;
    feats.area = !!tg.area;
    viewOpts.grid = tg.grid !== undefined ? !!tg.grid : (dm.grid !== undefined ? !!dm.grid : true);
    viewOpts.axes = tg.axes !== undefined ? !!tg.axes : (dm.axes !== undefined ? !!dm.axes : true);

    state.rows = [];
    (Array.isArray(d.rows) ? d.rows : []).forEach(function (it) {
      const r = makeRow(it && it.expr != null ? it.expr : '');
      if (it && typeof it === 'object') {
        if (it.color) r.color = String(it.color);
        r.visible = it.visible !== false;
        if (it.dash) r.dash = String(it.dash);
        if (it.lw != null && isFinite(Number(it.lw))) r.lw = Math.max(1, Math.min(5, Number(it.lw)));
        if (it.xmin != null) r.xmin = String(it.xmin);
        if (it.xmax != null) r.xmax = String(it.xmax);
      }
      state.rows.push(r);
    });
    if (!state.rows.length) resetRows(1);
    renderRows();

    try {
      const analyzed = analyze();
      if (!analyzed.errors) syncParams(analyzed.vars);
    } catch (e) { /* ignore */ }
    if (d.params && typeof d.params === 'object') {
      Object.keys(d.params).forEach(function (k) {
        const src = d.params[k];
        const p = params[k];
        if (!p || !src) return;
        if (src.min != null && isFinite(Number(src.min))) p.min = Number(src.min);
        if (src.max != null && isFinite(Number(src.max))) p.max = Number(src.max);
        if (src.step != null && isFinite(Number(src.step)) && Number(src.step) > 0) p.step = Number(src.step);
        if (p.max <= p.min) p.max = p.min + 1;
        if (src.value != null && isFinite(Number(src.value))) p.value = Math.max(p.min, Math.min(p.max, Number(src.value)));
      });
      if (Object.keys(params).length) { renderParams(Object.keys(params)); applyParamsFold(); }
    }

    if (d.view && isFinite(d.view.xmin) && isFinite(d.view.xmax) && d.view.xmax > d.view.xmin
      && isFinite(d.view.ymin) && isFinite(d.view.ymax) && d.view.ymax > d.view.ymin) {
      view = { xmin: Number(d.view.xmin), xmax: Number(d.view.xmax), ymin: Number(d.view.ymin), ymax: Number(d.view.ymax) };
    }

    const an = d.anim || {};
    trace.speed = Math.max(0.2, Number(an.speed) || 1);
    const speedSel = root ? root.querySelector('#tg-speed') : null;
    if (speedSel) {
      let matched = false;
      for (let i = 0; i < speedSel.options.length; i++) if (Number(speedSel.options[i].value) === trace.speed) matched = true;
      if (matched) speedSel.value = String(trace.speed);
    }
    trace.progress = isFinite(Number(an.progress)) ? Math.max(0, Math.min(1, Number(an.progress))) : 1;
    trace.x = isFinite(Number(an.x)) ? Number(an.x) : (view.xmin + view.xmax) / 2;
    trace.animA = (an.animA != null && isFinite(Number(an.animA))) ? Number(an.animA) : null;
    trace.animB = (an.animB != null && isFinite(Number(an.animB))) ? Number(an.animB) : null;
    hover = null;
    pointerWorld = null;

    updateToggleButtons();
    updateTraceButton();
    emitChange('snapshot');
    draw();
    if (an.playing) {
      trace.playing = true;
      trace.last = 0;
      updateTraceButton();
      if (isOpen() && !trace.raf) trace.raf = requestAnimationFrame(stepAnim);
    }
    return true;
  }

  function snapItemHTML(it) {
    const rowsN = (it.data && Array.isArray(it.data.rows)) ? it.data.rows.length : 0;
    const meta = countText(rowsN) + ' · ' + snapTime(it.ts);
    if (snapRenameId === it.id) {
      return '<div class="tg-snap-item is-active" data-id="' + escAttr(it.id) + '">' +
        '<input type="text" class="tg-snap-ren" data-id="' + escAttr(it.id) + '" value="' + escAttr(it.name) + '" maxlength="40" spellcheck="false" autocomplete="off" aria-label="' + escAttr(t('重命名')) + '">' +
        '</div>';
    }
    return '<div class="tg-snap-item' + (it.id === snapActiveId ? ' is-active' : '') + '" data-id="' + escAttr(it.id) + '">' +
      '<button type="button" class="tg-snap-load" data-snap-act="load" data-id="' + escAttr(it.id) + '" title="' + escAttr(t('点击加载此快照')) + '">' +
        '<span class="tg-snap-nm">' + escHtml(it.name) + '</span>' +
        '<span class="tg-snap-meta">' + escHtml(meta) + '</span>' +
      '</button>' +
      '<button type="button" class="tg-snap-ico" data-snap-act="rename" data-id="' + escAttr(it.id) + '" title="' + escAttr(t('重命名')) + '" aria-label="' + escAttr(t('重命名')) + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10.5-10.5-4-4L4 16v4z"/><path d="M13.5 5.5l4 4"/></svg>' +
      '</button>' +
      '<button type="button" class="tg-snap-ico tg-snap-del" data-snap-act="delete" data-id="' + escAttr(it.id) + '" title="' + escAttr(t('删除')) + '" aria-label="' + escAttr(t('删除')) + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
      '</button>' +
    '</div>';
  }
  function renderSnapList() {
    if (!snapListEl) return;
    snapListEl.innerHTML = snapItems.length
      ? snapItems.map(snapItemHTML).join('')
      : '<div class="tg-snap-empty">' + escHtml(t('暂无快照 · 点右上角「保存」')) + '</div>';
    if (snapCountEl) snapCountEl.textContent = snapItems.length ? (snapItems.length + ' ' + t('套')) : '';
    const ren = snapListEl.querySelector('.tg-snap-ren');
    if (ren) { try { ren.focus(); ren.select(); } catch (e) { /* ignore */ } }
  }
  function openSnapPop() {
    if (!snapPopEl || !snapNameEl) return;
    snapNameEl.value = t('保存') + (snapItems.length + 1);
    snapPopEl.hidden = false;
    try { snapNameEl.focus(); snapNameEl.select(); } catch (e) { /* ignore */ }
  }
  function closeSnapPop() { if (snapPopEl) snapPopEl.hidden = true; }
  function addSnapshot(name) {
    const nm = String(name == null ? '' : name).trim() || (t('保存') + (snapItems.length + 1));
    const item = {
      id: 'tg_snap_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      name: nm, ts: Date.now(), data: captureSnapshot()
    };
    snapItems.push(item);
    snapActiveId = item.id;
    saveSnaps();
    return item;
  }
  function commitSnapSave() {
    const nm = snapNameEl && snapNameEl.value != null ? snapNameEl.value : '';
    const item = addSnapshot(nm);
    closeSnapPop();
    renderSnapList();
    showMsg(t('已保存快照') + '「' + item.name + '」', false);
  }
  function commitSnapRename(id, value) {
    const it = snapItems.find(function (x) { return x.id === id; });
    const nm = String(value == null ? '' : value).trim();
    snapRenameId = null;
    if (it && nm) it.name = nm;
    saveSnaps();
    renderSnapList();
  }
  function removeSnapshot(id) {
    const idx = snapItems.findIndex(function (x) { return x.id === id; });
    if (idx < 0) return null;
    const it = snapItems[idx];
    snapItems.splice(idx, 1);
    if (snapActiveId === id) snapActiveId = null;
    saveSnaps();
    return it;
  }
  function bindSnapEvents() {
    if (!root) return;
    snapListEl = root.querySelector('#tg-snap-list');
    snapCountEl = root.querySelector('#tg-snap-count');
    snapPopEl = root.querySelector('#tg-snap-pop');
    snapNameEl = root.querySelector('#tg-snap-name');
    snapSaveBtn = root.querySelector('#tg-snap-save');
    const okBtn = root.querySelector('#tg-snap-ok');
    const cancelBtn = root.querySelector('#tg-snap-cancel');
    if (snapSaveBtn) snapSaveBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (snapPopEl && !snapPopEl.hidden) closeSnapPop(); else openSnapPop();
    });
    if (okBtn) okBtn.addEventListener('click', commitSnapSave);
    if (cancelBtn) cancelBtn.addEventListener('click', closeSnapPop);
    if (snapNameEl) snapNameEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); commitSnapSave(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSnapPop(); }
    });
    root.addEventListener('pointerdown', function (e) {
      if (!snapPopEl || snapPopEl.hidden) return;
      const tgt = e.target;
      if (snapPopEl.contains(tgt) || (snapSaveBtn && snapSaveBtn.contains(tgt))) return;
      closeSnapPop();
    });
    if (!snapListEl) return;
    snapListEl.addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('[data-snap-act]') : null;
      if (!btn) return;
      const act = btn.getAttribute('data-snap-act');
      const id = btn.getAttribute('data-id');
      if (act === 'load') {
        const it = snapItems.find(function (x) { return x.id === id; });
        if (!it) return;
        applySnapshot(it);
        snapActiveId = id;
        saveSnaps();
        renderSnapList();
        showMsg(t('已加载快照') + '「' + it.name + '」', false);
      } else if (act === 'rename') {
        snapRenameId = id;
        renderSnapList();
      } else if (act === 'delete') {
        const it = removeSnapshot(id);
        if (!it) return;
        renderSnapList();
        showMsg(t('已删除快照') + '「' + it.name + '」', false);
      }
    });
    snapListEl.addEventListener('keydown', function (e) {
      const inp = e.target && e.target.classList && e.target.classList.contains('tg-snap-ren') ? e.target : null;
      if (!inp) return;
      if (e.key === 'Enter') { e.preventDefault(); commitSnapRename(inp.getAttribute('data-id'), inp.value); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); snapRenameId = null; renderSnapList(); }
    });
    snapListEl.addEventListener('focusout', function (e) {
      const inp = e.target && e.target.classList && e.target.classList.contains('tg-snap-ren') ? e.target : null;
      if (!inp) return;
      if (snapRenameId !== inp.getAttribute('data-id')) return;
      commitSnapRename(inp.getAttribute('data-id'), inp.value);
    });
  }

  function stepAnim(ts) {
    if (!trace.playing) { trace.raf = 0; return; }
    if (!root || root.hidden) { trace.raf = 0; return; }
    if (!trace.last) trace.last = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - trace.last) / 1000));
    trace.last = ts;
    const dur = 5 / Math.max(0.2, trace.speed || 1);
    trace.progress = Math.min(1, trace.progress + dt / dur);
    if (trace.progress >= 1) {
      // 循环播放：到末尾自动从头再来，一直跑到暂停 / 关闭工作区
      trace.progress = 0;
      trace.animA = view.xmin;
      trace.animB = view.xmax;
      trace.x = (view.xmin + view.xmax) / 2;
    }
    followView(dt);
    draw();
    trace.raf = requestAnimationFrame(stepAnim);
  }

  function startPlay() {
    if (trace.playing) return;
    if (trace.progress >= 1) trace.progress = 0;
    trace.animA = view.xmin;
    trace.animB = view.xmax;
    trace.x = (view.xmin + view.xmax) / 2;
    trace.playing = true;
    trace.last = 0;
    updateTraceButton();
    draw();
    if (!trace.raf) trace.raf = requestAnimationFrame(stepAnim);
  }

  function stopPlay() {
    trace.playing = false;
    if (trace.raf) cancelAnimationFrame(trace.raf);
    trace.raf = 0;
    trace.last = 0;
    updateTraceButton();
    requestDraw();
  }

  function stepTrace() {
    if (trace.playing) stopPlay();
    if (trace.progress >= 1) {
      trace.progress = 0.08;
      trace.animA = view.xmin;
      trace.animB = view.xmax;
    } else {
      if (!(isFinite(trace.animA) && isFinite(trace.animB))) { trace.animA = view.xmin; trace.animB = view.xmax; }
      trace.progress = Math.min(1, trace.progress + 0.08);
    }
    followView(0.12);
    draw();
  }

  function resetAnim() {
    if (trace.playing) stopPlay();
    if (isFinite(trace.animA) && isFinite(trace.animB) && trace.animB > trace.animA) {
      view.xmin = trace.animA;
      view.xmax = trace.animB;
    }
    trace.animA = null;
    trace.animB = null;
    trace.progress = 1;
    trace.x = (view.xmin + view.xmax) / 2;
    updateTraceButton();
    draw();
    showMsg(t('已重置动画'), false);
  }

  // ── 视图操作 ──
  function defaultView() {
    const W = (cssW && cssW > 10) ? cssW : 800;
    const H = (cssH && cssH > 10) ? cssH : 500;
    const xmin = -10, xmax = 10;
    const ys = (xmax - xmin) * (H / W);
    return { xmin: xmin, xmax: xmax, ymin: -ys / 2, ymax: ys / 2 };
  }

  function resetView() {
    view = defaultView();
    trace.animA = null;
    trace.animB = null;
    trace.progress = 1;
    trace.x = (view.xmin + view.xmax) / 2;
    hover = null;
    pointerWorld = null;
    draw();
    showMsg(t('已重置视图'), false);
  }

  function fitCurves() {
    const W = (cssW && cssW > 10) ? cssW : 800;
    const H = (cssH && cssH > 10) ? cssH : 500;
    const analyzed = analyze();
    if (!analyzed.errors) syncParams(analyzed.vars);
    const env = { x: 0, p: {} };
    Object.keys(params).forEach(function (k) { env.p[k] = params[k].value; });
    const rows = analyzed.items.filter(function (it) { return it.ok && it.row.visible; });
    if (!rows.length) { resetView(); return; }
    let xmin = view.xmin, xmax = view.xmax;
    if (!(xmax > xmin)) { xmin = -10; xmax = 10; }
    const N = 600;
    const vals = [];
    rows.forEach(function (it) {
      for (let i = 0; i <= N; i++) {
        const x = xmin + (xmax - xmin) * i / N;
        const y = evalFn(it.fn, env, x);
        if (isFinite(y)) vals.push(y);
      }
    });
    if (!vals.length) { resetView(); return; }
    vals.sort(function (a, b) { return a - b; });
    // 2%–98% 分位，避免 tan / 1/x 之类渐近线的极端值撑爆视图
    let lo = vals[Math.floor(vals.length * 0.02)];
    let hi = vals[Math.floor(vals.length * 0.98)];
    if (!(isFinite(lo) && isFinite(hi))) { lo = vals[0]; hi = vals[vals.length - 1]; }
    if (!(hi > lo)) { const pad0 = Math.max(1, Math.abs(lo) * 0.25); lo -= pad0; hi += pad0; }
    const pad = (hi - lo) * 0.12;
    view.ymin = lo - pad;
    view.ymax = hi + pad;
    trace.x = Math.max(view.xmin, Math.min(view.xmax, trace.x));
    draw();
    showMsg(t('已适应曲线范围'), false);
  }

  // ── 导出：PNG / SVG / HTML（纯本地生成） ──
  function r2(v) { return Math.round(v * 100) / 100; }
  function stamp() {
    const d = new Date();
    const p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { if (a.parentNode) a.parentNode.removeChild(a); } catch (e) { /* ignore */ }
      try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
    }, 2000);
  }

  function buildSVG() {
    const W = Math.max(200, Math.round(cssW || 800));
    const H = Math.max(150, Math.round(cssH || 500));
    const scene = buildScene(W, H);
    const cols = scene.cols;
    const out = [];
    out.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif" font-size="11">');
    out.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="' + cols.bg + '"/>');

    if (viewOpts.grid) {
      out.push('<g stroke="' + cols.grid + '" stroke-width="1" opacity="0.9">');
      scene.tx.ticks.forEach(function (v) {
        const px = worldToPx(v, 0, W, H).px;
        if (px < -1 || px > W + 1) return;
        out.push('<line x1="' + r2(px) + '" y1="0" x2="' + r2(px) + '" y2="' + H + '"/>');
      });
      scene.ty.ticks.forEach(function (v) {
        const py = worldToPx(0, v, W, H).py;
        if (py < -1 || py > H + 1) return;
        out.push('<line x1="0" y1="' + r2(py) + '" x2="' + W + '" y2="' + r2(py) + '"/>');
      });
      out.push('</g>');
    }

    const zero = worldToPx(0, 0, W, H);
    const hasXAxis = zero.py >= 0 && zero.py <= H;
    const hasYAxis = zero.px >= 0 && zero.px <= W;
    if (viewOpts.axes) {
      out.push('<g stroke="' + cols.axis + '" stroke-width="1.4">');
      if (hasXAxis) out.push('<line x1="0" y1="' + r2(zero.py) + '" x2="' + W + '" y2="' + r2(zero.py) + '"/>');
      if (hasYAxis) out.push('<line x1="' + r2(zero.px) + '" y1="0" x2="' + r2(zero.px) + '" y2="' + H + '"/>');
      out.push('</g>');
    }

    out.push('<g fill="' + cols.muted + '" font-size="11">');
    const labelY = hasXAxis ? Math.min(H - 12, Math.max(12, zero.py + 13)) : H - 12;
    scene.tx.ticks.forEach(function (v) {
      const px = worldToPx(v, 0, W, H).px;
      if (px < 20 || px > W - 20) return;
      out.push('<text x="' + r2(px) + '" y="' + r2(labelY) + '" text-anchor="middle" dominant-baseline="middle">' + escHtml(fmtTick(v, scene.tx.step)) + '</text>');
    });
    const labelX = hasYAxis ? Math.max(28, zero.px - 6) : 28;
    scene.ty.ticks.forEach(function (v) {
      if (v === 0) return;
      const py = worldToPx(0, v, W, H).py;
      if (py < 10 || py > H - 10) return;
      out.push('<text x="' + r2(labelX) + '" y="' + r2(py) + '" text-anchor="end" dominant-baseline="middle">' + escHtml(fmtTick(v, scene.ty.step)) + '</text>');
    });
    out.push('</g>');
    out.push('<g fill="' + cols.faint + '" font-size="11">');
    out.push('<text x="' + (W - 8) + '" y="' + r2(hasXAxis ? Math.min(H - 6, zero.py - 6) : H - 8) + '" text-anchor="end">x</text>');
    out.push('<text x="' + (hasYAxis ? r2(Math.min(W - 14, zero.px + 7)) : 8) + '" y="14">y</text>');
    out.push('</g>');

    // 曲线
    const sEdge = animEdge();
    const sGrowing = trace.progress < 1;
    scene.samples.forEach(function (s) {
      const dash = dashPattern(s.row);
      const dashAttr = dash.length ? ' stroke-dasharray="' + dash.join(' ') + '"' : '';
      curveSegments(s).forEach(function (seg) {
        let ptsArr = seg;
        if (sGrowing) ptsArr = seg.filter(function (p) { return p.x >= sEdge.min - 1e-9 && p.x <= sEdge.max + 1e-9; });
        if (ptsArr.length < 2) return;
        const pts = ptsArr.map(function (p) { return r2(p.px) + ',' + r2(p.py); }).join(' ');
        out.push('<polyline points="' + pts + '" fill="none" stroke="' + s.color + '" stroke-width="' + r2(rowLineWidth(s.row)) + '"' + dashAttr + ' stroke-linejoin="round" stroke-linecap="round"/>');
      });
    });

    // 特征点
    const F = scene.features;
    if (F) {
      const bubble = function (px, py, label, color) {
        return;
        const bw = label.length * 6.6 + 14, bh = 20;
        let bx = px + 12, by = py - 30;
        if (bx + bw > W - 4) bx = px - 12 - bw;
        if (by < 4) by = py + 12;
        if (bx < 4) bx = 4;
        if (by + bh > H - 4) by = H - 4 - bh;
        out.push('<rect x="' + r2(bx) + '" y="' + r2(by) + '" width="' + r2(bw) + '" height="' + bh + '" rx="5" fill="' + cols.bg + '" fill-opacity="0.94" stroke="' + color + '" stroke-width="1"/>');
        out.push('<text x="' + r2(bx + 7) + '" y="' + r2(by + bh / 2 + 0.5) + '" fill="' + cols.text + '" font-size="11" font-weight="600" dominant-baseline="middle">' + escHtml(label) + '</text>');
      };
      if (feats.area && F.area && F.area.length) {
        F.area.forEach(function (a, i) {
          bubble(W - 170, 10 + i * 24, t('积分面积') + ' = ' + fmtCoord(a.value), a.color);
        });
      }
      if (feats.ext && F.ext) {
        let shown = 0;
        F.ext.forEach(function (e) {
          const q = worldToPx(e.x, e.y, W, H);
          if (!isFinite(q.px) || !isFinite(q.py) || q.px < -6 || q.px > W + 6 || q.py < -6 || q.py > H + 6) return;
          out.push('<circle cx="' + r2(q.px) + '" cy="' + r2(q.py) + '" r="5" fill="' + cols.bg + '" stroke="' + e.color + '" stroke-width="1.7"/>');
          out.push('<circle cx="' + r2(q.px) + '" cy="' + r2(q.py) + '" r="1.6" fill="' + e.color + '"/>');
          if (shown < 10) {
            shown++;
            bubble(q.px, q.py, (e.kind === 'max' ? t('最高') : e.kind === 'min' ? t('最低') : t('局部极值')) + ' (' + fmtCoord(e.x) + ', ' + fmtCoord(e.y) + ')', e.color);
          }
        });
      }
      if (feats.mid && F.mid) {
        F.mid.forEach(function (m) {
          const q = worldToPx(m.x, m.y, W, H);
          if (!isFinite(q.px) || !isFinite(q.py) || q.px < -6 || q.px > W + 6 || q.py < -6 || q.py > H + 6) return;
          out.push('<circle cx="' + r2(q.px) + '" cy="' + r2(q.py) + '" r="6" fill="none" stroke="' + m.color + '" stroke-width="1.4" stroke-dasharray="3 3"/>');
          bubble(q.px, q.py, (m.kind === 'arc' ? t('曲线中点') : t('区间中点')) + ' (' + fmtCoord(m.x) + ', ' + fmtCoord(m.y) + ')', m.color);
        });
      }
      if (feats.zero && F.zero) {
        let zs = 0;
        F.zero.forEach(function (z) {
          const q = worldToPx(z.x, 0, W, H);
          if (!isFinite(q.px) || !isFinite(q.py) || q.px < -6 || q.px > W + 6 || q.py < -6 || q.py > H + 6) return;
          out.push('<circle cx="' + r2(q.px) + '" cy="' + r2(q.py) + '" r="3.6" fill="' + cols.bg + '" stroke="' + z.color + '" stroke-width="1.5"/>');
          if (zs < 8) { zs++; bubble(q.px, q.py, t('零点') + ' (' + fmtCoord(z.x) + ', 0)', z.color); }
        });
      }
      if (feats.infl && F.infl) {
        let is = 0;
        F.infl.forEach(function (p) {
          const q = worldToPx(p.x, p.y, W, H);
          if (!isFinite(q.px) || !isFinite(q.py) || q.px < -6 || q.px > W + 6 || q.py < -6 || q.py > H + 6) return;
          out.push('<rect x="' + r2(q.px - 4) + '" y="' + r2(q.py - 4) + '" width="8" height="8" fill="none" stroke="' + p.color + '" stroke-width="1.6" transform="rotate(45 ' + r2(q.px) + ' ' + r2(q.py) + ')"/>');
          if (is < 6) { is++; bubble(q.px, q.py, t('拐点') + ' (' + fmtCoord(p.x) + ', ' + fmtCoord(p.y) + ')', p.color); }
        });
      }
    }

    // 交点
    if (feats.inter) {
      computeIntersections(scene).forEach(function (p) {
        const q = worldToPx(p.x, p.y, W, H);
        if (!isFinite(q.px) || !isFinite(q.py)) return;
        if (q.px < -8 || q.px > W + 8 || q.py < -8 || q.py > H + 8) return;
        out.push('<circle cx="' + r2(q.px) + '" cy="' + r2(q.py) + '" r="4.5" fill="' + cols.bg + '" stroke="' + p.color + '" stroke-width="1.8"/>');
      });
    }

    // 追踪点 + 高亮轨迹 + 坐标气泡
    if (trace.on) {
      const s0 = scene.samples[0];
      if (s0) {
        let tx = (trace.progress < 1) ? sEdge.front : Number(trace.x);
        if (!isFinite(tx)) tx = 0;
        tx = Math.max(view.xmin, Math.min(view.xmax, tx));
        const ty = evalFn(s0.fn, scene.env, tx);
        if (isFinite(ty)) {
          const q = worldToPx(tx, ty, W, H);
          if (isFinite(q.px) && isFinite(q.py)) {
            curveSegments(s0).forEach(function (seg) {
              const pts = [];
              for (let i = 0; i < seg.length; i++) {
                const p = seg[i];
                if (p.x > tx) {
                  if (i > 0 && seg[i - 1].x <= tx) pts.push(q);
                  break;
                }
                pts.push(p);
              }
              if (pts.length < 2) return;
              out.push('<polyline points="' + pts.map(function (p) { return r2(p.px) + ',' + r2(p.py); }).join(' ') + '" fill="none" stroke="' + s0.color + '" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity="0.26"/>');
            });
            const px = Math.max(0, Math.min(W, q.px));
            const py = Math.max(-6, Math.min(H + 6, q.py));
            out.push('<circle cx="' + r2(px) + '" cy="' + r2(py) + '" r="6.5" fill="' + cols.bg + '" fill-opacity="0.92" stroke="' + s0.color + '" stroke-width="2.4"/>');
            out.push('<circle cx="' + r2(px) + '" cy="' + r2(py) + '" r="3" fill="' + s0.color + '"/>');
            const label = '(' + fmtCoord(tx) + ', ' + fmtCoord(ty) + ')';
            const bw = label.length * 6.6 + 14, bh = 21;
            let bx = px + 13, by = py - 31;
            if (bx + bw > W - 4) bx = px - 13 - bw;
            if (by < 4) by = py + 13;
            if (bx < 4) bx = 4;
            if (by + bh > H - 4) by = H - 4 - bh;
            out.push('<rect x="' + r2(bx) + '" y="' + r2(by) + '" width="' + r2(bw) + '" height="' + bh + '" rx="6" fill="' + cols.bg + '" fill-opacity="0.95" stroke="' + s0.color + '" stroke-width="1"/>');
            out.push('<text x="' + r2(bx + 7) + '" y="' + r2(by + bh / 2 + 0.5) + '" fill="' + cols.text + '" font-size="11.5" font-weight="600" dominant-baseline="middle">' + escHtml(label) + '</text>');
          }
        }
      }
    }

    out.push('</svg>');
    return out.join('\n');
  }

  function buildHTML() {
    const svg = buildSVG();
    const pal = themePalette();
    const exprs = state.rows.filter(function (r) { return String(r.expr == null ? '' : r.expr).trim(); }).map(function (r) {
      const src = String(r.expr).trim();
      const p = getParsed(src);
      return { src: src, ok: p.ok, error: p.error || '' };
    });
    const pv = Object.keys(params).sort().map(function (k) { return k + ' = ' + fmtParamVal(params[k]); }).join(', ');
    const title = t('函数图') + ' · SpatialX';
    const lang = (SKW.I18n && SKW.I18n.lang && SKW.I18n.lang() === 'en') ? 'en' : 'zh-CN';
    const lines = exprs.map(function (e) {
      const shown = /^\s*(?:y|f\s*\(\s*x\s*\))\s*=/.test(e.src) ? e.src : 'y = ' + e.src;
      return '<li><code>' + escHtml(shown) + '</code>' + (e.ok ? '' : ' <span class="bad">⚠ ' + escHtml(e.error) + '</span>') + '</li>';
    }).join('\n      ');
    return '<!doctype html>\n<html lang="' + lang + '">\n<head>\n<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<title>' + escHtml(title) + '</title>\n<style>\n' +
      'body{margin:0;padding:18px;background:' + pal.bg + ';color:' + pal.text + ';font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;}\n' +
      'h1{font-size:15px;font-weight:600;margin:0 0 10px;}\n' +
      '.fig{max-width:' + Math.max(320, Math.round(cssW || 800)) + 'px;border:1px solid rgba(127,127,127,.28);border-radius:10px;overflow:hidden;}\n' +
      '.fig svg{display:block;width:100%;height:auto;}\n' +
      'ul{margin:10px 0 0;padding-left:18px;line-height:1.7;font-size:13px;}\n' +
      'code{font-family:Consolas,Menlo,monospace;}\n' +
      '.meta{margin-top:8px;font-size:12px;opacity:.72;font-family:Consolas,Menlo,monospace;}\n' +
      '.bad{color:#f87171;}\n' +
      '</style>\n</head>\n<body>\n' +
      '  <h1>' + escHtml(title) + '</h1>\n' +
      '  <div class="fig">\n' + svg + '\n  </div>\n' +
      '  <ul>\n      ' + lines + '\n  </ul>\n' +
      (pv ? '  <div class="meta">' + escHtml(pv) + '</div>\n' : '') +
      '</body>\n</html>\n';
  }

  function exportPNG() {
    try {
      const keepP = trace.progress;
      if (trace.playing) stopPlay();
      if (trace.progress < 1) trace.progress = 1;
      draw();
      if (keepP < 1) { trace.progress = keepP; requestDraw(); }
      const name = 'spatialx-graph-' + stamp() + '.png';
      if (canvas && canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (blob) downloadBlob(blob, name);
          else showMsg(t('导出失败'), true);
        }, 'image/png');
      } else if (canvas) {
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = name;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { try { a.parentNode.removeChild(a); } catch (e) { /* ignore */ } }, 1000);
      }
      showMsg(t('已导出 PNG'), false);
    } catch (err) {
      showMsg(t('导出失败') + '：' + ((err && err.message) || err), true);
    }
  }

  function exportSVG() {
    try {
      const svg = buildSVG();
      downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'spatialx-graph-' + stamp() + '.svg');
      showMsg(t('已导出 SVG'), false);
    } catch (err) {
      showMsg(t('导出失败') + '：' + ((err && err.message) || err), true);
    }
  }

  function exportHTML() {
    try {
      const html = buildHTML();
      downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), 'spatialx-graph-' + stamp() + '.html');
      showMsg(t('已导出 HTML'), false);
    } catch (err) {
      showMsg(t('导出失败') + '：' + ((err && err.message) || err), true);
    }
  }

  function copyText(text, okKey) {
    const ok = function () { showMsg(t(okKey), false); };
    const bad = function () { showMsg(t('复制失败'), true); };
    const fallback = function () {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
        document.body.appendChild(ta);
        ta.select();
        const good = document.execCommand('copy');
        ta.remove();
        if (good) ok(); else bad();
      } catch (e) { bad(); }
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback);
      else fallback();
    } catch (e) { fallback(); }
  }

  function coordsText() {
    const lines = [];
    const sc = lastScene;
    if (sc) {
      const F = sc.features;
      if (F) {
        (F.ext || []).forEach(function (e) {
          const lb = e.kind === 'max' ? 'max' : e.kind === 'min' ? 'min' : (e.kind === 'lmax' ? 'local max' : 'local min');
          lines.push(lb + ': (' + fmtCoord(e.x) + ', ' + fmtCoord(e.y) + ')');
        });
        (F.zero || []).forEach(function (z) { lines.push('zero: (' + fmtCoord(z.x) + ', 0)'); });
        (F.mid || []).forEach(function (m) { lines.push((m.kind === 'arc' ? 'curve mid' : 'interval mid') + ': (' + fmtCoord(m.x) + ', ' + fmtCoord(m.y) + ')'); });
        (F.infl || []).forEach(function (p) { lines.push('inflection: (' + fmtCoord(p.x) + ', ' + fmtCoord(p.y) + ')'); });
        (F.area || []).forEach(function (a) { lines.push('area: ' + fmtCoord(a.value)); });
      }
      (intersections || []).forEach(function (p) { lines.push('intersection: (' + fmtCoord(p.x) + ', ' + fmtCoord(p.y) + ')'); });
      if (trace.on && sc.samples[0]) {
        const edge = animEdge();
        const tx = trace.progress < 1 ? edge.front : Number(trace.x);
        const ty = evalFn(sc.samples[0].fn, sc.env, tx);
        if (isFinite(ty)) lines.push('trace: (' + fmtCoord(tx) + ', ' + fmtCoord(ty) + ')');
      }
    }
    return lines.join('\n');
  }

  function exprText() {
    return state.rows.map(function (r) { return String(r.expr == null ? '' : r.expr).trim(); })
      .filter(function (s) { return !!s; }).join('\n');
  }

  function bindGraphEvents() {
    playBtn = root.querySelector('#tg-play');
    stepBtn = root.querySelector('#tg-step');
    traceBtn = root.querySelector('#tg-trace');
    interBtn = root.querySelector('#tg-inter');

    if (playBtn) playBtn.addEventListener('click', function () { if (trace.playing) stopPlay(); else startPlay(); });
    if (stepBtn) stepBtn.addEventListener('click', stepTrace);
    const animResetBtn = root.querySelector('#tg-anim-reset');
    if (animResetBtn) animResetBtn.addEventListener('click', resetAnim);
    const speedSel = root.querySelector('#tg-speed');
    if (speedSel) speedSel.addEventListener('change', function () {
      trace.speed = Math.max(0.2, parseFloat(speedSel.value) || 1);
      trace.last = 0;
    });

    const bindChk = function (sel, fn) {
      const el = root.querySelector(sel);
      if (el) el.addEventListener('change', function () { fn(!!el.checked); updateToggleButtons(); requestDraw(); });
    };
    bindChk('#tg-trace', function (v) { trace.on = v; });
    bindChk('#tg-grow', function (v) { trace.grow = v; });
    bindChk('#tg-tan', function (v) { feats.tan = v; });
    bindChk('#tg-follow', function (v) { trace.follow = v; });
    bindChk('#tg-f-ext', function (v) { feats.ext = v; });
    bindChk('#tg-f-mid', function (v) { feats.mid = v; });
    bindChk('#tg-f-zero', function (v) { feats.zero = v; });
    bindChk('#tg-f-inter', function (v) { feats.inter = v; inters.on = v; });
    bindChk('#tg-f-infl', function (v) { feats.infl = v; });
    bindChk('#tg-f-area', function (v) { feats.area = v; });
    bindChk('#tg-grid-chk', function (v) { viewOpts.grid = v; });
    bindChk('#tg-axes-chk', function (v) { viewOpts.axes = v; });

    const clearBtn = root.querySelector('#tg-clear');
    if (clearBtn) clearBtn.addEventListener('click', clearAll);
    const resetBtn = root.querySelector('#tg-reset');
    if (resetBtn) resetBtn.addEventListener('click', resetView);
    const fitBtn = root.querySelector('#tg-fit');
    if (fitBtn) fitBtn.addEventListener('click', fitCurves);
    paramsFoldBtn = root.querySelector('#tg-params-fold');
    if (paramsFoldBtn) paramsFoldBtn.addEventListener('click', function () {
      paramsFolded = !paramsFolded;
      applyParamsFold();
    });
    const pReset = root.querySelector('#tg-params-reset');
    if (pReset) pReset.addEventListener('click', resetParams);
    applyParamsFold();

    const expBtn = root.querySelector('#tg-export-btn');
    const expMenu = root.querySelector('#tg-export-menu');
    const menuWrap = root.querySelector('#tg-menu-wrap');
    const setMenu = function (open) {
      if (!expMenu || !expBtn) return;
      expMenu.hidden = !open;
      expBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (menuWrap) menuWrap.classList.toggle('is-open', open);
    };
    if (expBtn) expBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      setMenu(expMenu.hidden);
    });
    if (expMenu) expMenu.addEventListener('click', function (e) {
      const item = e.target.closest ? e.target.closest('[data-export]') : null;
      if (!item) return;
      const k = item.getAttribute('data-export');
      setMenu(false);
      if (k === 'png') exportPNG();
      else if (k === 'svg') exportSVG();
      else if (k === 'html') exportHTML();
      else if (k === 'copy-coords') copyText(coordsText() || '—', '已复制坐标');
      else if (k === 'copy-expr') copyText(exprText() || '—', '已复制表达式');
    });
    document.addEventListener('click', function (e) {
      if (!expMenu || expMenu.hidden) return;
      if (menuWrap && e.target && menuWrap.contains(e.target)) return;
      setMenu(false);
    });

    if (paramsEl) {
      paramsEl.addEventListener('input', function (e) {
        const range = e.target.closest ? e.target.closest('.tg-param-range') : null;
        if (range) {
          const card = range.closest('.tg-param');
          const p = card ? params[card.dataset.name] : null;
          if (!p) return;
          const v = parseFloat(range.value);
          if (!isFinite(v)) return;
          p.value = v;
          const val = card.querySelector('.tg-param-val');
          if (val) val.textContent = fmtParamVal(p);
          requestDraw();
          return;
        }
        const num = e.target.closest ? e.target.closest('.tg-p-min, .tg-p-max, .tg-p-step') : null;
        if (num) applyLimitInput(num);
      });
      paramsEl.addEventListener('change', function (e) {
        const num = e.target.closest ? e.target.closest('.tg-p-min, .tg-p-max, .tg-p-step') : null;
        if (num) applyLimitInput(num);
      });
    }

    updateTraceButton();
    updateToggleButtons();
  }

  // ── 工作区布局：占满视口（顶栏之下）、可拖拽分隔条、面板折叠 ──
  function rootWidth() {
    if (root && !root.hidden && root.clientWidth) return root.clientWidth;
    return window.innerWidth || 1280;
  }
  function sideBounds() {
    const w = rootWidth();
    const minW = 260;
    const maxW = Math.max(minW, Math.min(620, Math.round(w * 0.38)));
    return { min: minW, max: maxW };
  }
  function defaultSideWidth() {
    const b = sideBounds();
    return Math.max(b.min, Math.min(b.max, Math.round(rootWidth() * 0.36)));
  }
  function applySideWidth(px) {
    if (!sideEl) return;
    const b = sideBounds();
    sideWidth = Math.max(b.min, Math.min(b.max, Math.round(px || defaultSideWidth())));
    sideEl.style.flex = '0 0 ' + sideWidth + 'px';
  }
  function applySideCollapsed() {
    if (!root) return;
    root.classList.toggle('tg-side-collapsed', !!sideMin);
    if (sideToggleBtn) {
      const zh = sideMin ? '展开输入面板' : '收起输入面板';
      sideToggleBtn.classList.toggle('is-on', !!sideMin);
      sideToggleBtn.setAttribute('aria-pressed', sideMin ? 'true' : 'false');
      sideToggleBtn.title = t(zh);
      sideToggleBtn.setAttribute('data-i18n-title', zh);
    }
  }
  function toggleSide() {
    sideMin = !sideMin;
    lsSetJson(LS_SIDE_MIN, sideMin);
    if (sideMin) hideQuick();
    applySideCollapsed();
    requestDraw();
  }
  function syncTop() {
    if (!root) return;
    const tb = document.getElementById('topbar');
    const top = tb ? Math.max(0, Math.round(tb.getBoundingClientRect().bottom)) : 52;
    root.style.top = top + 'px';
  }
  function initSplitLayout() {
    sideEl = root.querySelector('#tg-side');
    splitEl = root.querySelector('#tg-split');
    sideToggleBtn = root.querySelector('#tg-side-toggle');
    if (!sideEl) return;
    sideMin = lsGetJson(LS_SIDE_MIN, false) === true;
    const savedW = Number(lsGetJson(LS_SIDE_W, 0));
    sideCustom = savedW > 0;
    sidePref = savedW > 0 ? savedW : 0;
    applySideCollapsed();
    applySideWidth(sideCustom ? sidePref : defaultSideWidth());
    if (sideToggleBtn) sideToggleBtn.addEventListener('click', toggleSide);
    if (!splitEl) return;
    let drag = null;
    splitEl.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      drag = { x: e.clientX, w: sideWidth || defaultSideWidth() };
      try { splitEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      root.classList.add('is-resizing');
    });
    splitEl.addEventListener('pointermove', function (e) {
      if (!drag) return;
      applySideWidth(drag.w + (drag.x - e.clientX));
    });
    const endDrag = function (e) {
      if (!drag) return;
      drag = null;
      root.classList.remove('is-resizing');
      try { splitEl.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      sideCustom = true;
      sidePref = sideWidth;
      lsSetJson(LS_SIDE_W, sideWidth);
      requestDraw();
    };
    splitEl.addEventListener('pointerup', endDrag);
    splitEl.addEventListener('pointercancel', endDrag);
    splitEl.addEventListener('dblclick', function () {
      sideCustom = false;
      sidePref = 0;
      try { localStorage.removeItem(LS_SIDE_W); } catch (e) { /* ignore */ }
      applySideWidth(defaultSideWidth());
      requestDraw();
    });
  }
  function applyLang() {
    if (!root) return;
    const each = function (sel, fn) {
      const list = root.querySelectorAll(sel);
      for (let i = 0; i < list.length; i++) fn(list[i]);
    };
    each('[data-i18n]', el => { el.textContent = t(el.getAttribute('data-i18n')); });
    each('[data-i18n-title]', el => { el.title = t(el.getAttribute('data-i18n-title')); });
    each('[data-i18n-aria]', el => { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'))); });
    if (sideToggleBtn) {
      const zh = sideMin ? '展开输入面板' : '收起输入面板';
      sideToggleBtn.title = t(zh);
      sideToggleBtn.setAttribute('data-i18n-title', zh);
    }
  }

  function init() {
    if (root) return root;
    if (!document.body) return null;
    regDict();
    const host = document.createElement('div');
    host.innerHTML = shellHTML();
    root = host.firstElementChild;
    document.body.appendChild(root);
    plotEl = root.querySelector('#tg-plot');
    rowsEl = root.querySelector('#tg-rows');
    quickEl = root.querySelector('#tg-quick');
    msgEl = root.querySelector('#tg-msg');
    countEl = root.querySelector('#tg-count');
    paramsWrapEl = root.querySelector('#tg-params-wrap');
    paramsEl = root.querySelector('#tg-params');
    paramsSubEl = root.querySelector('#tg-params-sub');
    hudEl = root.querySelector('#tg-hud');
    hudDot = root.querySelector('#tg-hud-dot');
    hudTxt = root.querySelector('#tg-hud-txt');
    canvas = root.querySelector('#tg-canvas');
    ctx = canvas ? canvas.getContext('2d') : null;
    mountPlotTools();
    initSplitLayout();
    quickMin = lsGetJson(LS_QUICK_MIN, false) === true;
    fxCat = loadRecent().length ? 'recent' : 'var';

    resetRows(2);
    renderRows();
    renderQuick();
    applyLang();
    loadSnaps();
    bindSideEvents();
    bindPlotEvents();
    bindGraphEvents();
    bindSnapEvents();
    renderSnapList();

    const back = root.querySelector('#tg-back');
    if (back) back.addEventListener('click', close);
    root.addEventListener('pointerdown', e => e.stopPropagation());
    root.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !isOpen()) return;
      const tg = e.target;
      // 公式面板开着时，Esc 先收面板（不关整个函数图工作区）
      if (quickEl && !quickEl.hidden) { e.preventDefault(); hideQuick(); return; }
      if (snapPopEl && !snapPopEl.hidden) { e.preventDefault(); closeSnapPop(); return; }
      if (tg && (tg.tagName === 'TEXTAREA' || tg.tagName === 'INPUT') && root.contains(tg)) return;
      e.preventDefault();
      close();
    });
    window.addEventListener('resize', function () {
      if (isOpen()) {
        syncTop();
        applySideWidth(sideCustom ? sidePref : defaultSideWidth());
      }
      if (quickEl && !quickEl.hidden) positionQuick();
    });

    window.addEventListener('skw-theme-change', function () { requestDraw(); });
    window.addEventListener('skw-lang-change', function () {
      applyLang();
      updateTraceButton();
      updateToggleButtons();
      renderSnapList();
      if (countEl) countEl.textContent = countText(state.rows.length);
      const lbl = rowsEl ? rowsEl.querySelectorAll('.tg-vis-lbl') : [];
      for (let i = 0; i < lbl.length && i < state.rows.length; i++) {
        lbl[i].textContent = t(state.rows[i].visible ? '显示' : '隐藏');
      }
      paramKey = '';          // 强制重建参数区文案（min/max/step 提示）
      syncParams(Object.keys(params));
      if (quickEl && !quickEl.hidden) { renderQuick(); positionQuick(); }
      if (paramsSubEl && paramsWrapEl && !paramsWrapEl.hidden) paramsSubEl.textContent = Object.keys(params).length + ' ' + t('滑块');
      requestDraw();
    });
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(function () { requestDraw(); });
      ro.observe(plotEl);
    } else {
      window.addEventListener('resize', requestDraw);
    }
    return root;
  }

  function isOpen() { return !!(root && !root.hidden); }

  function open() {
    if (!init()) return;
    syncTop();
    root.hidden = false;
    root.classList.add('open');
    applySideWidth(sideCustom ? sidePref : defaultSideWidth());
    syncSize();
    requestAnimationFrame(function () {
      syncSize();
      draw();
      if (trace.playing && !trace.raf) {
        trace.last = 0;
        trace.raf = requestAnimationFrame(stepAnim);
      }
    });
  }

  function close() {
    if (!root) return;
    hideQuick();
    if (trace.raf) { cancelAnimationFrame(trace.raf); trace.raf = 0; }
    trace.last = 0;
    root.hidden = true;
    root.classList.remove('open');
  }

  function toggle() { if (isOpen()) close(); else open(); }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // ══════════════════════════════════════════════════════════════════
  // 文档内「函数图」可视化块复用：读快照 + 用同一套引擎持续动画渲染
  //   不另起第二套绘图器：每帧临时把模块状态换成该快照的状态，
  //   调用既有 buildScene / drawGridAndAxes / drawFeatures / drawTrace… ，
  //   画完立刻还原（同步执行，不打断工具工作区自己的 draw()）。
  // ══════════════════════════════════════════════════════════════════
  function fgReadSnapshots() {
    const raw = lsGetJson('skw_tg_snaps_v1', null);
    const out = [];
    if (raw && Array.isArray(raw.items)) {
      raw.items.forEach(function (it) {
        if (!it || typeof it !== 'object' || !it.data || typeof it.data !== 'object') return;
        out.push({ id: String(it.id || ''), name: String(it.name || ''), ts: Number(it.ts) || 0, data: it.data });
      });
    }
    out.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    return out;
  }
  function fgGetSnapshot(id) {
    const all = fgReadSnapshots();
    for (let i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }
  function fgBool(v, fb) { return v === undefined || v === null ? fb : !!v; }
  function fgNormSnap(data) {
    const d = (data && data.data && typeof data.data === 'object') ? data.data : (data || {});
    const tg = d.toggles || {};
    const dm = d.display || {};
    const an = d.anim || {};
    const rows = [];
    (Array.isArray(d.rows) ? d.rows : []).forEach(function (it) {
      if (it == null) return;
      const src = typeof it === 'string' ? { expr: it } : it;
      const r = makeRow(src.expr == null ? '' : String(src.expr));
      if (src.color) r.color = String(src.color);
      if (src.visible === false) r.visible = false;
      if (src.dash) r.dash = String(src.dash);
      if (src.lw != null && isFinite(Number(src.lw))) r.lw = Math.max(1, Math.min(5, Number(src.lw)));
      if (src.xmin != null) r.xmin = String(src.xmin);
      if (src.xmax != null) r.xmax = String(src.xmax);
      rows.push(r);
    });
    if (!rows.length) rows.push(makeRow(''));
    const v = d.view || {};
    const okView = isFinite(v.xmin) && isFinite(v.xmax) && v.xmax > v.xmin && isFinite(v.ymin) && isFinite(v.ymax) && v.ymax > v.ymin;
    const view0 = okView
      ? { xmin: Number(v.xmin), xmax: Number(v.xmax), ymin: Number(v.ymin), ymax: Number(v.ymax) }
      : { xmin: -10, xmax: 10, ymin: -6, ymax: 6 };
    const params0 = {};
    if (d.params && typeof d.params === 'object') {
      Object.keys(d.params).forEach(function (k) {
        const p = d.params[k] || {};
        const val = Number(p.value), mn = Number(p.min), mx = Number(p.max), stp = Number(p.step);
        params0[k] = {
          value: isFinite(val) ? val : 1,
          min: isFinite(mn) ? mn : -5,
          max: isFinite(mx) ? mx : 5,
          step: (isFinite(stp) && stp > 0) ? stp : 0.1
        };
        if (params0[k].max <= params0[k].min) params0[k].max = params0[k].min + 1;
        if (params0[k].value < params0[k].min) params0[k].value = params0[k].min;
        if (params0[k].value > params0[k].max) params0[k].value = params0[k].max;
      });
    }
    return {
      rows: rows,
      feats: {
        ext: fgBool(tg.ext, true), mid: fgBool(tg.mid, true), zero: fgBool(tg.zero, true),
        inter: fgBool(tg.inter, true), infl: fgBool(tg.infl, false), tan: fgBool(tg.tan, false), area: fgBool(tg.area, false)
      },
      viewOpts: { grid: fgBool(tg.grid, fgBool(dm.grid, true)), axes: fgBool(tg.axes, fgBool(dm.axes, true)) },
      trace: {
        on: fgBool(tg.trace, true), grow: fgBool(tg.grow, true), follow: fgBool(tg.follow, false),
        speed: Math.max(0.2, Math.min(10, Number(an.speed) || 1))
      },
      params: params0,
      view: view0,
      progress: isFinite(Number(an.progress)) ? Math.max(0, Math.min(1, Number(an.progress))) : 1,
      x: isFinite(Number(an.x)) ? Number(an.x) : (view0.xmin + view0.xmax) / 2
    };
  }

  function mountSnapView(canvasEl, snapRaw, opts) {
    if (!canvasEl || !canvasEl.getContext) return null;
    opts = opts || {};
    const ctx2 = canvasEl.getContext('2d');
    if (!ctx2) return null;
    const S = fgNormSnap(snapRaw);
    let W = 0, H = 0, dpr2 = 1;
    let raf = 0, lastTs = 0, destroyed = false;
    let cachedScene = null, cachedSig = '';
    let summary = null, summarySig = '';
    const cur = { view: Object.assign({}, S.view), progress: S.progress, x: S.x, animA: null, animB: null, playing: false };

    // 把模块状态临时切到该快照，执行 fn()，再原样还原
    function swap(fn) {
      const sv = {
        canvas: canvas, ctx: ctx, cssW: cssW, cssH: cssH, dpr: dpr, view: view,
        rows: state.rows,
        feats: { ext: feats.ext, mid: feats.mid, zero: feats.zero, inter: feats.inter, infl: feats.infl, tan: feats.tan, area: feats.area },
        viewOpts: { grid: viewOpts.grid, axes: viewOpts.axes },
        trace: { on: trace.on, playing: trace.playing, grow: trace.grow, follow: trace.follow, speed: trace.speed, progress: trace.progress, x: trace.x, animA: trace.animA, animB: trace.animB },
        inters: inters.on,
        frameLabels: frameLabels, pendingBubbles: pendingBubbles,
        intersections: intersections, hover: hover, pointerWorld: pointerWorld, panning: panning,
        headless: headlessDraw,
        pcopy: {}
      };
      Object.keys(params).forEach(function (k) { sv.pcopy[k] = params[k]; delete params[k]; });
      Object.keys(S.params).forEach(function (k) { params[k] = { value: S.params[k].value, min: S.params[k].min, max: S.params[k].max, step: S.params[k].step }; });

      canvas = canvasEl; ctx = ctx2; cssW = W; cssH = H; dpr = dpr2;
      view = { xmin: cur.view.xmin, xmax: cur.view.xmax, ymin: cur.view.ymin, ymax: cur.view.ymax };
      state.rows = S.rows;
      feats.ext = S.feats.ext; feats.mid = S.feats.mid; feats.zero = S.feats.zero; feats.inter = S.feats.inter;
      feats.infl = S.feats.infl; feats.tan = S.feats.tan; feats.area = S.feats.area;
      viewOpts.grid = S.viewOpts.grid; viewOpts.axes = S.viewOpts.axes;
      inters.on = S.feats.inter;
      trace.on = S.trace.on; trace.grow = S.trace.grow; trace.follow = S.trace.follow; trace.speed = S.trace.speed;
      trace.playing = cur.playing; trace.progress = cur.progress; trace.x = cur.x; trace.animA = cur.animA; trace.animB = cur.animB;
      hover = null; pointerWorld = null; panning = null;
      headlessDraw = true;
      let out;
      try {
        out = fn();
      } finally {
        Object.keys(params).forEach(function (k) { delete params[k]; });
        Object.keys(sv.pcopy).forEach(function (k) { params[k] = sv.pcopy[k]; });
        canvas = sv.canvas; ctx = sv.ctx; cssW = sv.cssW; cssH = sv.cssH; dpr = sv.dpr;
        view = sv.view; state.rows = sv.rows;
        feats.ext = sv.feats.ext; feats.mid = sv.feats.mid; feats.zero = sv.feats.zero; feats.inter = sv.feats.inter;
        feats.infl = sv.feats.infl; feats.tan = sv.feats.tan; feats.area = sv.feats.area;
        viewOpts.grid = sv.viewOpts.grid; viewOpts.axes = sv.viewOpts.axes;
        inters.on = sv.inters;
        trace.on = sv.trace.on; trace.playing = sv.trace.playing; trace.grow = sv.trace.grow; trace.follow = sv.trace.follow;
        trace.speed = sv.trace.speed; trace.progress = sv.trace.progress; trace.x = sv.trace.x; trace.animA = sv.trace.animA; trace.animB = sv.trace.animB;
        frameLabels = sv.frameLabels; pendingBubbles = sv.pendingBubbles;
        intersections = sv.intersections; hover = sv.hover; pointerWorld = sv.pointerWorld; panning = sv.panning;
        headlessDraw = sv.headless;
      }
      return out;
    }

    function syncBox() {
      const r = canvasEl.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width || 0));
      const h = Math.max(1, Math.round(r.height || 0));
      const nd = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      if (w === W && h === H && nd === dpr2 && canvasEl.width) return false;
      W = w; H = h; dpr2 = nd;
      canvasEl.width = Math.round(w * nd);
      canvasEl.height = Math.round(h * nd);
      cachedSig = '';
      return true;
    }

    function updateSummary(scene) {
      const F = scene.features;
      const s = {
        rows: scene.samples.map(function (smp) { return { expr: smp.row.expr, color: smp.rawColor || smp.row.color }; }),
        hiddenRows: S.rows.filter(function (r) { return r.visible === false && String(r.expr || '').trim(); }).map(function (r) { return { expr: r.expr, color: r.color }; }),
        toggles: {
          trace: S.trace.on, grow: S.trace.grow, follow: S.trace.follow, tan: S.feats.tan,
          ext: S.feats.ext, mid: S.feats.mid, zero: S.feats.zero, inter: S.feats.inter,
          infl: S.feats.infl, area: S.feats.area, grid: S.viewOpts.grid, axes: S.viewOpts.axes
        },
        feats: {
          ext: (S.feats.ext && F && F.ext) ? F.ext.map(function (e) { return { x: e.x, y: e.y, kind: e.kind }; }) : [],
          mid: (S.feats.mid && F && F.mid) ? F.mid.map(function (m) { return { x: m.x, y: m.y, kind: m.kind }; }) : [],
          zero: (S.feats.zero && F && F.zero) ? F.zero.map(function (z) { return { x: z.x }; }) : [],
          infl: (S.feats.infl && F && F.infl) ? F.infl.map(function (p) { return { x: p.x, y: p.y }; }) : [],
          area: (S.feats.area && F && F.area) ? F.area.map(function (a) { return { value: a.value }; }) : [],
          inter: (S.feats.inter && scene.intersections) ? scene.intersections.map(function (p) { return { x: p.x, y: p.y }; }) : []
        },
        playing: cur.playing
      };
      const sig = JSON.stringify(s);
      if (sig === summarySig) return;
      summarySig = sig; summary = s;
      if (typeof opts.onSummary === 'function') { try { opts.onSummary(s); } catch (e) { /* ignore */ } }
    }

    function paintFrame() {
      if (destroyed) return null;
      if (!W || !H) syncBox();
      if (W < 2 || H < 2) return null;
      const out = swap(function () {
        let sc;
        const sig = sceneSignature(W, H);
        if (cachedScene && cachedSig === sig && cachedScene.W === W && cachedScene.H === H) {
          sc = cachedScene;
        } else {
          sc = buildScene(W, H);
          sc.intersections = feats.inter ? computeIntersections(sc) : [];
          cachedScene = sc; cachedSig = sig;
        }
        intersections = sc.intersections || [];
        frameLabels = []; pendingBubbles = [];
        const cols = sc.cols;
        ctx.setTransform(dpr2, 0, 0, dpr2, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = cols.bg;
        ctx.fillRect(0, 0, W, H);
        drawGridAndAxes(sc);
        drawAreaShade(sc);
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        const edge = animEdge();
        const growing = trace.progress < 1;
        sc.samples.forEach(function (s) {
          ctx.strokeStyle = s.color;
          ctx.lineWidth = rowLineWidth(s.row);
          ctx.setLineDash(dashPattern(s.row));
          curveSegments(s).forEach(function (seg) {
            let pts = seg;
            if (growing) pts = seg.filter(function (p) { return p.x >= edge.min - 1e-9 && p.x <= edge.max + 1e-9; });
            if (pts.length < 2) return;
            ctx.beginPath();
            pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.px, p.py); else ctx.lineTo(p.px, p.py); });
            ctx.stroke();
          });
        });
        ctx.setLineDash([]);
        drawFeatures(sc);
        drawIntersections(sc);
        drawTrace(sc);
        return { scene: sc, viewAfter: { xmin: view.xmin, xmax: view.xmax, ymin: view.ymin, ymax: view.ymax } };
      });
      if (out) {
        cur.view = out.viewAfter;
        updateSummary(out.scene);
      }
      return out;
    }

    // 画面跟随：与工具里 followView 同一套口径（小球停在 40% 处，横向平移视图）
    function stepFollow(dt) {
      const v = swap(function () {
        const span = view.xmax - view.xmin;
        if (!(span > 0)) return null;
        const a = (cur.animA != null) ? cur.animA : view.xmin;
        const b = (cur.animB != null) ? cur.animB : view.xmax;
        const p = Math.max(0, Math.min(1, cur.progress));
        const center = (a + b) / 2;
        const front = S.trace.grow ? center + (b - a) / 2 * p : a + (b - a) * p;
        if (!isFinite(front)) return null;
        const want = front - span * 0.4;
        const k = Math.min(1, Math.max(0.06, dt * 9));
        const nx = view.xmin + (want - view.xmin) * k;
        if (!isFinite(nx)) return null;
        view.xmin = nx; view.xmax = nx + span;
        trace.x = front;
        return { xmin: view.xmin, xmax: view.xmax, ymin: view.ymin, ymax: view.ymax };
      });
      if (v) cur.view = v;
      if (isFinite(cur.progress) && cur.progress < 1) {
        // 与 animEdge 的 reveal front 保持同步
        const a = (cur.animA != null) ? cur.animA : cur.view.xmin;
        const b = (cur.animB != null) ? cur.animB : cur.view.xmax;
        const center = (a + b) / 2;
        cur.x = S.trace.grow ? center + (b - a) / 2 * cur.progress : a + (b - a) * cur.progress;
      }
    }

    function step(ts) {
      raf = 0;
      if (destroyed || !cur.playing) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      const dur = 5 / Math.max(0.2, S.trace.speed || 1);
      cur.progress = Math.min(1, cur.progress + dt / dur);
      if (cur.progress >= 1) {
        // 循环播放：与工具 stepAnim 一致，到末尾从头再来
        cur.progress = 0;
        cur.animA = cur.view.xmin;
        cur.animB = cur.view.xmax;
        cur.x = (cur.view.xmin + cur.view.xmax) / 2;
      }
      if (S.trace.follow) stepFollow(dt);
      paintFrame();
      if (!destroyed && cur.playing) raf = requestAnimationFrame(step);
    }

    function startPlay() {
      if (destroyed || cur.playing) return;
      if (cur.progress >= 1) cur.progress = 0;
      cur.animA = cur.view.xmin; cur.animB = cur.view.xmax;
      cur.x = (cur.view.xmin + cur.view.xmax) / 2;
      cur.playing = true;
      lastTs = 0;
      paintFrame();
      if (!raf) raf = requestAnimationFrame(step);
    }
    function stopPlay() {
      if (destroyed) return;
      cur.playing = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0; lastTs = 0;
      paintFrame();
    }

    function onTheme() { cachedSig = ''; paintFrame(); }
    window.addEventListener('skw-theme-change', onTheme);
    let ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () {
        if (destroyed) return;
        const before = W + 'x' + H + '@' + dpr2;
        syncBox();
        if (before !== (W + 'x' + H + '@' + dpr2)) paintFrame();
      });
      ro.observe(canvasEl.parentElement || canvasEl);
    }

    // 首帧 + 自动播放：开着追踪点或中心生长就持续循环（用户 paused 时由块控制按钮继续）
    syncBox();
    const autoRun = (S.trace.on || S.trace.grow) && opts.autoplay !== false;
    if (autoRun) {
      cur.progress = 0;
      cur.animA = cur.view.xmin; cur.animB = cur.view.xmax;
      cur.x = (cur.view.xmin + cur.view.xmax) / 2;
      cur.playing = true;
      paintFrame();
      raf = requestAnimationFrame(step);
    } else {
      cur.progress = 1;
      paintFrame();
    }

    return {
      play: startPlay,
      pause: stopPlay,
      isPlaying: function () { return cur.playing; },
      redraw: function () { cachedSig = ''; paintFrame(); },
      getSummary: function () { return summary; },
      getView: function () { return Object.assign({}, cur.view); },
      destroy: function () {
        destroyed = true;
        cur.playing = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        window.removeEventListener('skw-theme-change', onTheme);
        if (ro) { try { ro.disconnect(); } catch (e) { /* ignore */ } }
      }
    };
  }

  SKW.FunctionGraph = {
    init, open, close, toggle, isOpen,
    getRows,
    mountView: mountSnapView,
    getSnapshots: fgReadSnapshots,
    getSnapshot: fgGetSnapshot,
    setRows(list) {
      state.rows = [];
      (Array.isArray(list) ? list : []).forEach(it => {
        const r = makeRow(typeof it === 'string' ? it : (it && it.expr) || '');
        if (it && typeof it === 'object') {
          if (it.visible === false) r.visible = false;
          if (it.color) r.color = String(it.color);
        }
        state.rows.push(r);
      });
      if (!state.rows.length) resetRows(1);
      renderRows();
      emitChange('set');
    },
    onChange(fn) {
      if (typeof fn !== 'function') return () => {};
      changeHandlers.push(fn);
      return () => { const i = changeHandlers.indexOf(fn); if (i >= 0) changeHandlers.splice(i, 1); };
    },
    cleanExpression: cleanOneLine,
    parsePastedText: parsePasted,
    clearAll,
    resetView,
    fitCurves,
    exportPNG, exportSVG, exportHTML,
    buildSVG, buildHTML,
    parseSource,
    getParams() {
      const out = {};
      Object.keys(params).forEach(k => { out[k] = Object.assign({}, params[k]); });
      return out;
    },
    setParam(name, value) {
      const p = params[name];
      if (!p) return false;
      const v = Number(value);
      if (!isFinite(v)) return false;
      p.value = Math.max(p.min, Math.min(p.max, v));
      const card = paramsEl ? paramsEl.querySelector('.tg-param[data-name="' + name + '"]') : null;
      if (card) {
        const range = card.querySelector('.tg-param-range');
        if (range) range.value = String(p.value);
        const val = card.querySelector('.tg-param-val');
        if (val) val.textContent = fmtParamVal(p);
      }
      requestDraw();
      return true;
    },
    play: startPlay,
    pause: stopPlay,
    stepTrace,
    getTrace() { return { on: trace.on, playing: trace.playing, x: trace.x }; },
    setTrace(on) { trace.on = !!on; updateToggleButtons(); draw(); },
    setIntersections(on) { inters.on = !!on; feats.inter = !!on; updateToggleButtons(); requestDraw(); },
    getFeatures() {
      if (!lastScene || !lastScene.features) return null;
      const F = lastScene.features;
      return {
        ext: (F.ext || []).map(function (e) { return { x: e.x, y: e.y, kind: e.kind, idx: e.idx || 0 }; }),
        mid: (F.mid || []).map(function (m) { return { x: m.x, y: m.y, kind: m.kind, idx: m.idx || 0 }; }),
        zero: (F.zero || []).map(function (z) { return { x: z.x, idx: z.idx || 0 }; }),
        infl: (F.infl || []).map(function (p) { return { x: p.x, y: p.y }; }),
        area: (F.area || []).map(function (a) { return a.value; })
      };
    },
    getView() { return Object.assign({}, view); },
    listSnapshots() {
      return snapItems.map(function (it) {
        return { id: it.id, name: it.name, ts: it.ts, rows: (it.data && it.data.rows) ? it.data.rows.length : 0, active: it.id === snapActiveId };
      });
    },
    saveSnapshot(name) {
      const it = addSnapshot(name);
      renderSnapList();
      showMsg(t('已保存快照') + '「' + it.name + '」', false);
      return { id: it.id, name: it.name, ts: it.ts };
    },
    loadSnapshot(id) {
      const it = snapItems.find(function (x) { return x.id === id; });
      if (!it) return false;
      const ok = applySnapshot(it);
      if (ok) {
        snapActiveId = id;
        saveSnaps();
        renderSnapList();
        showMsg(t('已加载快照') + '「' + it.name + '」', false);
      }
      return ok;
    },
    renameSnapshot(id, name) {
      const it = snapItems.find(function (x) { return x.id === id; });
      const nm = String(name == null ? '' : name).trim();
      if (!it || !nm) return false;
      it.name = nm;
      saveSnaps();
      renderSnapList();
      return true;
    },
    deleteSnapshot(id) {
      const it = removeSnapshot(id);
      if (it) renderSnapList();
      return !!it;
    }
  };
})();
