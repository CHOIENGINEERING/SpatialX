/* SpatialX · informula.js
 * SKW.InFormula — Tool → 输入文 / 公式区：两个独立可拖动 / 可停靠面板。
 *  · 输入文：复用 RichText 富文本工具栏（#rt-bar 停靠进来）+ 写作条（RichText 挂载的干净输入区），
 *           工具栏直接作用于当前聚焦的文本块；写作条 Ctrl+Enter = 在当前文档新增文本块（无按钮底栏）。
 *  · 公式区：符号 / 函数 / 模板 / 最近使用 面板；点击插入到当前聚焦的公式输入（.formula-src / .tg-expr /
 *           .rt-fx-input）、.rt-editor 行内公式、普通 contenteditable / 文本框光标处，不再局限在公式块里。
 *  · 两个面板都可浮动（拖动 / 缩放 / 收起 / ×）或停靠到顶部 #top-dock（由 TopDock 纵向叠放）。
 * 纯本地：无 API、无网络。
 */
(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};

  function t(s) { return (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s; }
  function esc(s) { return SKW.U && SKW.U.esc ? SKW.U.esc(s) : String(s == null ? '' : s); }
  function clamp(v, a, b) { return SKW.U && SKW.U.clamp ? SKW.U.clamp(v, a, b) : Math.max(a, Math.min(b, v)); }
  function toast(msg) { if (SKW.app && SKW.app.toast) SKW.app.toast(msg); }

  const LS_RECENT = 'skw_if_fml_recent_v1';
  const LS_CATS = 'skw_if_fml_cats_v1';
  const LS_GEOM = 'skw_if_geom_v1';

  function regDict() {
    if (!SKW.I18n || !SKW.I18n.addDict) return;
    SKW.I18n.addDict({
      '输入文': 'Input',
      '公式区': 'Formula',
      '输入文：富文本工具栏 + 写作条；可拖动 / 可停靠到顶部': 'Input: rich-text toolbar + writing strip; draggable / dockable at top',
      '公式区：符号 / 函数 / 模板 / 最近使用；可插入公式框、行内公式与文本光标处': 'Formula: symbols / functions / templates / recent; inserts into formula editors, inline formulas and the text caret',
      '按住拖动面板；拖到顶部停靠区可停靠': 'Drag this panel; drop on the top dock area to dock it',
      '收起 / 展开': 'Collapse / expand',
      '停靠到顶部（Home / Create 下方）': 'Dock to the top (below Home / Create)',
      '停靠到顶部': 'Dock to top',
      '拖动缩放': 'Drag to resize',
      '写作条': 'Writing strip',
      '输入文字并格式化；写入时成为当前文档的新文本块': 'Type and format text; writing it adds a new text block to the current document',
      '在此输入文字…（支持富文本 / 行内公式）': 'Type text here… (rich text / inline formulas)',
      '清空': 'Clear',
      '写入文档': 'Write to document',
      '搜索符号 / 函数 / 模板…': 'Search symbols / functions / templates…',
      '搜索符号 / 结构 / 公式…': 'Search symbols / structures / formulas…',
      '搜索符号': 'Search symbols',
      '符号': 'Symbols',
      '结构': 'Structures',
      '公式库': 'Formulas',
      '结构模板': 'Structure templates',
      '常用公式': 'Common formulas',
      '运算': 'Operators',
      '关系': 'Relations',
      '箭头': 'Arrows',
      '集合': 'Sets',
      '点': 'Dots',
      '几何': 'Geometry',
      '分式': 'Fraction',
      '上下标': 'Script',
      '根式': 'Radical',
      '积分': 'Integral',
      '大型运算符': 'Large Operator',
      '括号': 'Bracket',
      '重音与修饰': 'Accent',
      '极限与对数': 'Limit and Log',
      '运算符结构': 'Operator',
      '矩阵': 'Matrix',
      '物理': 'Physics',
      '工程力学': 'Engineering Mechanics',
      '概率统计': 'Probability & Statistics',
      '微积分': 'Calculus',
      '三角': 'Trigonometry',
      '代数': 'Algebra',
      '当前插入目标': 'Current insertion target',
      '未聚焦': 'Not focused',
      '最近': 'Recent',
      '希腊字母': 'Greek letters',
      '运算与关系': 'Operators & relations',
      '函数': 'Functions',
      '模板': 'Templates',
      '清空最近': 'Clear recent',
      '暂无匹配': 'No matches',
      '展开写作条': 'Expand writing strip',
      '收起写作条': 'Collapse writing strip',
      '写作条：点击展开': 'Writing strip: click to expand',
      '写作条：点击收起': 'Writing strip: click to collapse',
      '点击展开写作条': 'Click to expand writing strip',
      '点击收起写作条': 'Click to collapse writing strip',
      '最近使用': 'Recently used',
      '暂无最近使用': 'No recent items',
      '删除': 'Delete',
      '点击插入到光标处': 'Click to insert at the caret',
      '未聚焦：点击符号会给出提示': 'Not focused: clicking a symbol shows a hint',
      '函数图 · 公式输入': 'Function graph · formula input',
      '公式块编辑框': 'Formula block editor',
      '行内公式输入': 'Inline formula input',
      '文本行内公式（光标处）': 'Inline formula in text (at caret)',
      '文本框 · 光标处': 'Text field · at caret',
      '当前文档：': 'Document: ',
      '当前文本块': 'Focused text block',
      '未打开文档': 'No document open',
      '写作条（正在编辑）': 'Writing strip (editing)',
      '文本块': 'text block',
      '未命名': 'Untitled',
      '请先点击公式输入框 / 文本块 / 行内公式输入，再把符号插入到光标处': 'Click a formula input / text block / inline formula first, then insert at the caret',
      '写作条是空的：先输入文字或插入公式': 'Writing strip is empty: type text or insert a formula first',
      '请先在右侧打开一个文档，再写入文本块': 'Open a document on the right first, then write',
      '已写入文档：新增文本块': 'Written to document: new text block added',
      '已写入文档：在当前文本块后新增文本块': 'Written to document: new text block added after the focused block',
      '已停靠到顶部（Home / Create 下方）': 'Docked at top (below Home / Create)',
      '已停靠到顶部': 'Docked at top',
      '已取消停靠，变为浮动面板': 'Undocked: now floating'
    });
  }

  // ── 公式区数据：t = 按钮文字；tex = LaTeX；plain = 函数图/纯表达式里的写法；back = 插入后光标回退 ──
  const CATS = [
    { id: 'recent', name: '最近' },
    { id: 'greek', name: '希腊字母', items: [
      { t: 'α', tex: '\\alpha', plain: 'alpha' }, { t: 'β', tex: '\\beta', plain: 'beta' },
      { t: 'γ', tex: '\\gamma', plain: 'gamma' }, { t: 'δ', tex: '\\delta', plain: 'delta' },
      { t: 'ε', tex: '\\varepsilon', plain: 'epsilon' }, { t: 'θ', tex: '\\theta', plain: 'theta' },
      { t: 'λ', tex: '\\lambda', plain: 'lambda' }, { t: 'μ', tex: '\\mu', plain: 'mu' },
      { t: 'π', tex: '\\pi', plain: 'pi' }, { t: 'ρ', tex: '\\rho', plain: 'rho' },
      { t: 'σ', tex: '\\sigma', plain: 'sigma' }, { t: 'τ', tex: '\\tau', plain: 'tau' },
      { t: 'φ', tex: '\\varphi', plain: 'phi' }, { t: 'ω', tex: '\\omega', plain: 'omega' },
      { t: 'Δ', tex: '\\Delta', plain: 'Delta' }, { t: 'Σ', tex: '\\Sigma', plain: 'Sigma' },
      { t: 'Ω', tex: '\\Omega', plain: 'Omega' }, { t: '∇', tex: '\\nabla', plain: 'nabla' },
      { t: '∂', tex: '\\partial', plain: 'partial' }, { t: '∞', tex: '\\infty', plain: 'inf' }
    ] },
    { id: 'op', name: '运算与关系', items: [
      { t: '±', tex: '\\pm', plain: '+' }, { t: '×', tex: '\\times', plain: '*' },
      { t: '÷', tex: '\\div', plain: '/' }, { t: '·', tex: '\\cdot', plain: '*' },
      { t: '≤', tex: '\\le', plain: '<=' }, { t: '≥', tex: '\\ge', plain: '>=' },
      { t: '≠', tex: '\\ne', plain: '!=' }, { t: '≈', tex: '\\approx', plain: '=' },
      { t: '≡', tex: '\\equiv', plain: '=' }, { t: '→', tex: '\\to', plain: '->' },
      { t: '⇒', tex: '\\Rightarrow', plain: '=>' }, { t: '∈', tex: '\\in', plain: 'in' },
      { t: '⊂', tex: '\\subset', plain: 'subset' }, { t: '∪', tex: '\\cup', plain: 'union' },
      { t: '∩', tex: '\\cap', plain: 'intersect' }, { t: '°', tex: '^{\\circ}', plain: 'deg' },
      { t: '…', tex: '\\dots', plain: '...' }, { t: '|x|', tex: '\\left|x\\right|', plain: 'abs()', back: 1 }
    ] },
    { id: 'fn', name: '函数', items: [
      { t: 'sin', tex: '\\sin()', plain: 'sin()', back: 1 }, { t: 'cos', tex: '\\cos()', plain: 'cos()', back: 1 },
      { t: 'tan', tex: '\\tan()', plain: 'tan()', back: 1 }, { t: 'asin', tex: '\\arcsin()', plain: 'asin()', back: 1 },
      { t: 'acos', tex: '\\arccos()', plain: 'acos()', back: 1 }, { t: 'atan', tex: '\\arctan()', plain: 'atan()', back: 1 },
      { t: 'sinh', tex: '\\sinh()', plain: 'sinh()', back: 1 }, { t: 'cosh', tex: '\\cosh()', plain: 'cosh()', back: 1 },
      { t: 'ln', tex: '\\ln()', plain: 'ln()', back: 1 }, { t: 'log', tex: '\\log()', plain: 'log()', back: 1 },
      { t: 'exp', tex: '\\exp()', plain: 'exp()', back: 1 }, { t: '√', tex: '\\sqrt{}', plain: 'sqrt()', back: 1 },
      { t: 'ⁿ√', tex: '\\sqrt[n]{}', plain: 'pow(,)', back: 1 }, { t: '分式', tex: '\\frac{}{}', plain: '/', back: 0 },
      { t: 'x²', tex: 'x^{2}', plain: '^2' }, { t: 'xₙ', tex: 'x_{n}', plain: '_n' },
      { t: 'max', tex: '\\max()', plain: 'max()', back: 1 }, { t: 'min', tex: '\\min()', plain: 'min()', back: 1 },
      { t: 'lim', tex: '\\lim_{x \\to 0}', plain: 'lim' }, { t: 'd/dx', tex: '\\frac{d}{dx}', plain: 'd/dx' },
      { t: 'vec', tex: '\\vec{}', back: 1 }, { t: 'hat', tex: '\\hat{}', back: 1 }, { t: 'bar', tex: '\\bar{}', back: 1 }
    ] },
    { id: 'tpl', name: '模板', tpl: true, items: [
      { t: '分式 a/b', tex: '\\frac{a}{b}' },
      { t: '根式 √x', tex: '\\sqrt{x}' },
      { t: '二次公式', tex: 'x = \\frac{-b \\pm \\sqrt{b^{2} - 4ac}}{2a}' },
      { t: '积分', tex: '\\int_{a}^{b} f(x)\\,dx' },
      { t: '求和', tex: '\\sum_{i=1}^{n} a_{i}' },
      { t: '极限', tex: '\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1' },
      { t: '导数', tex: '\\frac{dy}{dx}' },
      { t: '偏导', tex: '\\frac{\\partial f}{\\partial x}' },
      { t: '矩阵', tex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
      { t: '分段函数', tex: '\\begin{cases} a & x > 0 \\\\ b & x \\le 0 \\end{cases}' },
      { t: '欧拉公式', tex: 'e^{i\\pi} + 1 = 0' },
      { t: '泰勒展开', tex: 'f(x) = \\sum_{n=0}^{\\infty} \\frac{f^{(n)}(a)}{n!}(x-a)^{n}' }
    ] }
  ];

  // ── 状态 ──
  const ui = { input: null, formula: null };  // 每种面板：{ panel, body, content, mode, ... }
  let inited = false;
  let search = '';
  let catOpen = null;        // {greek:true,...}
  let recent = null;         // [{t, tex, plain, back}]
  let lastTarget = null;     // 最近的真实聚焦元素（本面板控件之外）
  let stripModel = null;     // 写作条 RichText 模型

  function lsGet(k, fb) {
    try { const raw = localStorage.getItem(k); return raw == null ? fb : JSON.parse(raw); } catch (e) { return fb; }
  }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }

  function loadRecent() {
    if (recent) return recent;
    const arr = lsGet(LS_RECENT, []);
    recent = Array.isArray(arr) ? arr.filter(it => it && typeof it.tex === 'string' && it.tex).slice(0, 24) : [];
    return recent;
  }
  function saveRecent() { if (recent) lsSet(LS_RECENT, recent); }
  function pushRecent(it) {
    if (!it || !it.tex) return;
    const list = loadRecent();
    const i = list.findIndex(x => x.tex === it.tex);
    if (i >= 0) list.splice(i, 1);
    const rec = { t: it.t || it.tex, tex: it.tex, plain: it.plain || it.tex, back: +it.back || 0 };
    if (it.zh) rec.zh = it.zh;
    if (it.en) rec.en = it.en;
    list.unshift(rec);
    if (list.length > 24) list.length = 24;
    saveRecent();
  }
  function loadCatOpen() {
    if (catOpen) return catOpen;
    const saved = lsGet(LS_CATS, null);
    catOpen = {};
    CATS.forEach(c => { catOpen[c.id] = (saved && typeof saved[c.id] === 'boolean') ? saved[c.id] : true; });
    return catOpen;
  }

  // ── 焦点目标追踪 ──
  function isOwnControl(el) {
    return !!(el && el.closest && el.closest('.if-pal-head, .if-cats, .if-tabs, .if-head, .td-pane-head, .if-write-bar'));
  }
  function onFocusIn(e) {
    const tg = e.target;
    if (!tg || tg.nodeType !== 1) return;
    if (isOwnControl(tg)) return;
    if (tg.classList && tg.classList.contains('if-search')) return;
    lastTarget = tg;
    updateTargetLabel();
  }
  function isField(el) {
    return !!(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && !el.classList.contains('if-search') && !el.closest('.if-pal-head'));
  }
  function currentTarget() {
    const ae = document.activeElement;
    if (ae && ae !== document.body && !isOwnControl(ae)) {
      if (isField(ae) || ae.isContentEditable) return ae;
    }
    if (lastTarget && document.contains(lastTarget) && !isOwnControl(lastTarget)) {
      if (isField(lastTarget) || lastTarget.isContentEditable) return lastTarget;
    }
    const st = SKW.RichText && SKW.RichText.state;
    if (st && st.active && st.editor) return st.editor;
    return null;
  }

  function targetKind(el) {
    if (!el) return '';
    if (el.classList && el.classList.contains('tg-expr')) return '函数图 · 公式输入';
    if (el.classList && el.classList.contains('formula-src')) return '公式块编辑框';
    if (el.classList && el.classList.contains('rt-fx-input')) return '行内公式输入';
    if (el.isContentEditable) return '文本行内公式（光标处）';
    return '文本框 · 光标处';
  }

  // ── 插入 ──
  function insertPlainEditable(el, text) {
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { /* ignore */ } }
    const sel = window.getSelection();
    let range = null;
    if (sel && sel.rangeCount) {
      const r = sel.getRangeAt(0);
      if (el.contains(r.commonAncestorContainer)) range = r;
    }
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
    }
    range.deleteContents();
    const node = document.createTextNode(text + '\u00a0');
    range.insertNode(node);
    try {
      const nr = document.createRange();
      nr.setStartAfter(node);
      nr.collapse(true);
      if (sel) { sel.removeAllRanges(); sel.addRange(nr); }
    } catch (e) { /* ignore */ }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  function insertItem(item) {
    if (!item || !item.tex) return false;
    const el = currentTarget();
    if (!el) {
      toast(t('请先点击公式输入框 / 文本块 / 行内公式输入，再把符号插入到光标处'));
      return false;
    }
    const tex = String(item.tex);
    const back = +item.back || 0;
    if (el.isContentEditable) {
      if (el.classList && el.classList.contains('rt-editor') && el._rt && SKW.RichText && SKW.RichText.insertInlineFormula) {
        const st = SKW.RichText.state;
        if (!(st && st.editor === el && st.active)) {
          try { if (SKW.RichText.activate) SKW.RichText.activate(el); } catch (e) { /* ignore */ }
        }
        SKW.RichText.insertInlineFormula(tex);
        return true;
      }
      return insertPlainEditable(el, '$' + tex + '$');
    }
    if (isField(el)) {
      const plainMode = !!(el.classList && el.classList.contains('tg-expr'));
      const text = plainMode ? String(item.plain == null ? tex : item.plain) : tex;
      const start = el.selectionStart == null ? el.value.length : el.selectionStart;
      const end = el.selectionEnd == null ? start : el.selectionEnd;
      el.value = el.value.slice(0, start) + text + el.value.slice(end);
      const b = Math.min(back, text.length);
      const pos = plainMode ? start + text.length - b : start + text.length - b;
      try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { /* ignore */ } }
      try { el.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    toast(t('请先点击公式输入框 / 文本块 / 行内公式输入，再把符号插入到光标处'));
    return false;
  }

  // 停靠态输入条：RichText 工具栏始终留在停靠区（不被 Doc.render / 切主题 / 点画布收走）
  function ensureDockedRtBar() {
    const u = ui.input;
    if (!u || u.mode !== 'dock' || !u.content.classList.contains('is-docked')) return;
    const st = SKW.RichText && SKW.RichText.state;
    if (!st || !st.bar || !u.rtHost) return;
    if (st.bar.hidden) {
      try { SKW.RichText.onDock(u.rtHost); } catch (e) { /* ignore */ }
      st.bar.hidden = false;
    }
  }

  // ── 目标标签 ──
  function updateTargetLabel() {
    ensureDockedRtBar();
    const doc = SKW.Doc;
    let node = null;
    try { node = doc && doc._currentOpenDoc ? doc._currentOpenDoc() : null; } catch (e) { node = null; }
    const title = node ? (node.title || (node.doc && node.doc.title) || '') : '';
    const el = currentTarget();
    const fmlTxt = el ? t(targetKind(el)) : t('未聚焦：点击符号会给出提示');
    document.querySelectorAll('#fml-panel .if-pal-target, .top-dock-pane .if-pal-target').forEach(e => { e.textContent = fmlTxt; e.title = t('当前插入目标'); });
    syncStripToggle();
  }

  // ── 公式区：Word 风格公式库（符号 / 结构 / 公式库 / 最近）——数据见 js/formula-library.js ──
  const LS_TAB = 'skw_if_fl_tab_v1';
  let flTab = 'symbols';
  try { const tv = localStorage.getItem(LS_TAB); if (tv === 'symbols' || tv === 'structures' || tv === 'builtins') flTab = tv; } catch (e) { /* ignore */ }
  const libCache = {};
  let libSeq = 0;
  const sectionCache = {};   // 标签|语言 -> 已渲染卡片 HTML（懒渲染 KaTeX，切换标签不重算）

  function themeAccent() {
    const th = (document.documentElement.dataset && document.documentElement.dataset.theme) || 'light';
    return th === 'black' ? '#7dd3fc' : th === 'dark' ? '#60a5fa' : '#3b82f6';
  }
  function langOf() { return (SKW.I18n && SKW.I18n.lang && SKW.I18n.lang() === 'en') ? 'en' : 'zh'; }
  function libName(o, lang) { return lang === 'en' ? (o.en || o.zh || o.label || '') : (o.zh || o.en || o.label || ''); }
  function libAttrs(it) {
    return (it.zh ? ' data-zh="' + esc(it.zh) + '"' : '') + (it.en ? ' data-en="' + esc(it.en) + '"' : '');
  }
  // 最近使用里的旧条目可能只存了 t（旧语言），按 tex 回查公式库补全 zh/en
  const libNameIndex = {};
  let libNameIndexed = false;
  function libNameByTex(tex) {
    if (!libNameIndexed && SKW.FormulaLib) {
      libNameIndexed = true;
      SKW.FormulaLib.STRUCTURES.forEach(g => g.sections.forEach(sec => sec[2].forEach(tpl => {
        const it = SKW.FormulaLib.tplItem(tpl, 'zh');
        if (it.tex && !libNameIndex[it.tex]) libNameIndex[it.tex] = { zh: it.zh, en: it.en };
      })));
      SKW.FormulaLib.BUILT_INS.forEach(b => {
        const it = SKW.FormulaLib.builtinItem(b, 'zh');
        if (it.tex && !libNameIndex[it.tex]) libNameIndex[it.tex] = { zh: it.zh, en: it.en };
      });
    }
    return libNameIndex[tex] || null;
  }
  function recentDisplay(it, lang) {
    let zh = it.zh, en = it.en;
    if (!zh && !en && it.tex) {
      const m = libNameByTex(it.tex);
      if (m) { zh = m.zh; en = m.en; }
    }
    const name = lang === 'en' ? (en || zh || it.t) : (zh || en || it.t);
    return { t: name, zh: zh || '', en: en || '', tex: it.tex, plain: it.plain, back: it.back };
  }

  function chipHTML(it, cls) {
    return '<button type="button" class="if-key ' + (cls || '') + '" data-tex="' + esc(it.tex) + '" data-plain="' + esc(it.plain == null ? it.tex : it.plain) +
      '" data-back="' + (+it.back || 0) + '" data-label="' + esc(it.t || it.tex) + '"' + libAttrs(it) +
      ' title="' + esc(t('点击插入到光标处') + ' · ' + it.tex) + '">' +
      esc(it.t || it.tex) + '</button>';
  }

  // ── KaTeX 渲染缓存 + 懒渲染：切换标签/搜索时不再一次同步渲染几百张卡片 ──
  const katexHtmlCache = {};   // accent|preview -> katex HTML 字符串（kaTeX 结果按主题色缓存复用）
  let katexCacheN = 0;
  let hydrateIO = null;
  const hydrateQueue = [];
  let hydrateRaf = 0;

  function katexHTML(it, accent) {
    if (!it || !it.preview || !window.katex || !SKW.FormulaLib) return '';
    const key = accent + '|' + it.preview;
    const hit = katexHtmlCache[key];
    if (hit != null) return hit;
    let html = '';
    try {
      html = window.katex.renderToString(SKW.FormulaLib.previewTex(it.preview, accent), { displayMode: false, throwOnError: false, strict: 'ignore' });
    } catch (e) { html = ''; }
    if (++katexCacheN > 6000) { for (const k in katexHtmlCache) delete katexHtmlCache[k]; katexCacheN = 1; }
    katexHtmlCache[key] = html;
    return html;
  }

  function fitKatexEl(el, it) {
    const btn = el.closest('.fl-tile');
    const cs = window.getComputedStyle ? parseFloat(window.getComputedStyle(el).fontSize) : NaN;
    const base = (cs && isFinite(cs)) ? cs : (it && it.builtin ? 13.5 : 13);
    let fs = base;
    for (let k = 0; k < 2; k++) {
      const sw = el.scrollWidth;
      const cw = btn ? btn.clientWidth - 14 : el.clientWidth;
      if (!(sw > cw + 1 && cw > 0)) break;
      fs = Math.max(8.5, fs * cw / sw * 0.95);
      el.style.fontSize = fs.toFixed(1) + 'px';
      if (Math.abs(fs - base) < 0.05) break;
    }
    if (fs === base) el.style.fontSize = '';
  }

  function hydrateOne(el, accent) {
    if (!el || el.dataset.libDone) return;
    const it = libCache[el.getAttribute('data-lib')];
    el.dataset.libDone = '1';
    if (!it || !it.preview) return;
    const html = katexHTML(it, accent);
    if (!html) { el.textContent = it.t || ''; return; }
    el.innerHTML = html;
    try { fitKatexEl(el, it); } catch (e) { /* ignore */ }
  }

  function scheduleHydrateFlush() {
    if (hydrateRaf) return;
    hydrateRaf = requestAnimationFrame(() => {
      hydrateRaf = 0;
      const accent = themeAccent();
      let n = 0;
      while (hydrateQueue.length && n < 18) {
        const el = hydrateQueue.shift();
        if (el && el.isConnected) { hydrateOne(el, accent); n++; }
      }
      if (hydrateQueue.length) scheduleHydrateFlush();
    });
  }

  function hydrateKatex(host) {
    if (!window.katex || !SKW.FormulaLib) return;
    if (hydrateIO) { try { hydrateIO.disconnect(); } catch (e) { /* ignore */ } hydrateIO = null; }
    hydrateQueue.length = 0;
    const els = Array.prototype.slice.call(host.querySelectorAll('[data-lib]'));
    if (!els.length) return;
    if (typeof IntersectionObserver === 'function') {
      hydrateIO = new IntersectionObserver(entries => {
        for (let i = 0; i < entries.length; i++) {
          const en = entries[i];
          if (!en.isIntersecting) continue;
          try { hydrateIO && hydrateIO.unobserve(en.target); } catch (e) { /* ignore */ }
          hydrateQueue.push(en.target);
        }
        if (hydrateQueue.length) scheduleHydrateFlush();
      }, { root: host, rootMargin: '180px 0px 220px 0px' });
      els.forEach(el => hydrateIO.observe(el));
    } else {
      els.forEach(el => hydrateQueue.push(el));
      scheduleHydrateFlush();
    }
  }

  function tileHTML(it, wide) {
    const id = 'fl' + (++libSeq);
    libCache[id] = it;
    return '<button type="button" class="fl-tile' + (wide ? ' fl-tile-wide' : '') + '" data-lib-key="' + id + '" data-tex="' + esc(it.tex) +
      '" data-plain="' + esc(it.plain == null ? it.tex : it.plain) + '" data-back="' + (+it.back || 0) + '" data-label="' + esc(it.t || it.tex) + '"' + libAttrs(it) +
      '" title="' + esc((it.t || '') + ' — ' + t('点击插入到光标处')) + '">' +
      '<span class="fl-tile-katex" data-lib="' + id + '"></span>' +
      '<span class="fl-tile-name">' + esc(it.t || it.label || '') + '</span></button>';
  }

  function renderRecentHTML(q) {
    const lang = langOf();
    const list = loadRecent();
    const shown = [];
    list.forEach((it, idx) => {
      const d = recentDisplay(it, lang);
      const s = (d.t + ' ' + d.tex + ' ' + (d.plain || '') + ' ' + (d.zh || '') + ' ' + (d.en || '')).toLowerCase();
      if (q && s.indexOf(q) < 0) return;
      shown.push({ it: d, idx: idx });
    });
    if (q && !shown.length) return '';
    let h = '<div class="fl-recent"><span class="fl-recent-label">' + esc(t('最近使用')) + '</span>';
    if (!shown.length) {
      h += '<span class="if-empty">' + esc(t('暂无最近使用')) + '</span>';
    } else {
      h += shown.slice(0, 14).map(o => '<span class="if-recent-wrap">' + chipHTML(o.it, 'fl-recent-chip') +
        '<button type="button" class="if-recent-del" data-recent-idx="' + o.idx + '" title="' + esc(t('删除')) + '" aria-label="' + esc(t('删除')) + '">×</button></span>').join('');
      if (!q) h += '<button type="button" class="if-mini fl-recent-clear" data-act="clear-recent">' + esc(t('清空最近')) + '</button>';
    }
    h += '</div>';
    return h;
  }

  function renderSymbolsHTML(q, lang) {
    const lib = SKW.FormulaLib;
    let html = '';
    lib.SYM_GROUPS.forEach(g => {
      let items = Array.from(g.chars || '').map(ch => lib.symItem(ch));
      if (q) items = items.filter(it => (it.search + ' ' + it.t).toLowerCase().indexOf(q) >= 0);
      const seen = {};
      items = items.filter(it => { if (seen[it.char]) return false; seen[it.char] = 1; return true; });
      if (!items.length) return;
      html += '<section class="fl-sec" data-fl-group="' + g.id + '">' +
        '<div class="fl-sec-head"><span>' + esc(libName(g, lang)) + '</span><span class="fl-sec-count">' + items.length + '</span></div>' +
        '<div class="if-chips fl-chips">' + items.map(it => chipHTML(it, 'fl-sym')).join('') + '</div></section>';
    });
    const fns = lib.FN_CHIPS.filter(it => !q || (it.t + ' ' + (it.plain || '') + ' ' + it.tex).toLowerCase().indexOf(q) >= 0);
    if (fns.length) {
      html += '<section class="fl-sec" data-fl-group="fns">' +
        '<div class="fl-sec-head"><span>' + esc(t('函数')) + '</span><span class="fl-sec-count">' + fns.length + '</span></div>' +
        '<div class="if-chips fl-chips">' + fns.map(it => chipHTML(it, 'fl-sym fl-fn')).join('') + '</div></section>';
    }
    return html;
  }

  function renderStructuresHTML(q, lang) {
    const lib = SKW.FormulaLib;
    let html = '';
    lib.STRUCTURES.forEach(g => {
      const sections = [];
      g.sections.forEach(sec => {
        let items = sec[2].map(tpl => lib.tplItem(tpl, lang));
        if (q) items = items.filter(it => (it.t + ' ' + it.label + ' ' + it.zh + ' ' + it.en + ' ' + it.id + ' ' + it.tex + ' ' + it.linear).toLowerCase().indexOf(q) >= 0);
        if (!items.length) return;
        sections.push({ name: lang === 'en' ? sec[0] : sec[1], items: items });
      });
      if (!sections.length) return;
      html += '<section class="fl-sec fl-gallery" data-fl-gallery="' + g.id + '">' +
        '<div class="fl-sec-head fl-gallery-head"><span>' + esc(libName(g, lang)) + '</span><span class="fl-sec-count">' +
          sections.reduce((n, s) => n + s.items.length, 0) + '</span></div>' +
        sections.map(sec => '<div class="fl-subsec"><div class="fl-subsec-name">' + esc(sec.name) + '</div><div class="fl-grid">' +
          sec.items.map(it => tileHTML(it, false)).join('') + '</div></div>').join('') + '</section>';
    });
    return html;
  }

  function renderBuiltinsHTML(q, lang) {
    const lib = SKW.FormulaLib;
    let html = '';
    lib.BUILTIN_GROUPS.forEach(grp => {
      let items = lib.BUILT_INS.filter(b => b.group === grp.id).map(b => lib.builtinItem(b, lang));
      if (q) items = items.filter(it => (it.t + ' ' + it.label + ' ' + it.zh + ' ' + it.en + ' ' + it.tex + ' ' + it.id).toLowerCase().indexOf(q) >= 0);
      if (!items.length) return;
      html += '<section class="fl-sec fl-builtin-group" data-fl-bgroup="' + grp.id + '">' +
        '<div class="fl-sec-head"><span>' + esc(libName(grp, lang)) + '</span><span class="fl-sec-count">' + items.length + '</span></div>' +
        '<div class="fl-grid fl-grid-wide">' + items.map(it => tileHTML(it, true)).join('') + '</div></section>';
    });
    return html;
  }

  function renderCats(kind) {
    const u = ui[kind];
    if (!u) return;
    const host = u.content.querySelector('.if-cats');
    if (!host) return;
    const lib = SKW.FormulaLib;
    if (!lib) { host.innerHTML = ''; return; }
    const lang = langOf();
    const q = search.trim().toLowerCase();
    u.content.querySelectorAll('.if-tab').forEach(b => {
      const on = b.dataset.flTab === flTab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    let html;
    if (q) {
      const res = renderSymbolsHTML(q, lang) + renderStructuresHTML(q, lang) + renderBuiltinsHTML(q, lang);
      html = renderRecentHTML(q) + (res || '<div class="if-empty if-empty-search">' + esc(t('暂无匹配')) + '</div>');
    } else {
      // 非搜索态：按 标签|语言 缓存已生成的卡片 HTML，切换标签只重插 DOM + 懒渲染可见公式
      const ck = flTab + '|' + lang;
      let sec = sectionCache[ck];
      if (sec == null) {
        sec = flTab === 'structures' ? renderStructuresHTML('', lang)
          : flTab === 'builtins' ? renderBuiltinsHTML('', lang)
          : renderSymbolsHTML('', lang);
        sectionCache[ck] = sec;
      }
      html = renderRecentHTML('') + sec;
    }
    const keepTop = host.scrollTop, keepLeft = host.scrollLeft;
    host.innerHTML = html;
    hydrateKatex(host);
    // 插入后重渲染保留滚动位置：面板常驻，连续点选不跳回顶部
    if (keepTop) host.scrollTop = keepTop;
    if (keepLeft) host.scrollLeft = keepLeft;
  }

  function bindFormulaEvents(kind) {
    const u = ui[kind];
    const root = u.content;
    const setDockOpen = open => {
      const c = ui[kind] && ui[kind].content;
      if (!c || !c.classList.contains('is-docked')) return;
      c.classList.toggle('dock-open', !!open);
    };
    const srch = root.querySelector('.if-search');
    if (srch) {
      let searchTimer = 0;
      srch.addEventListener('input', () => {
        search = srch.value || '';
        if (search.trim()) setDockOpen(true);
        clearTimeout(searchTimer);
        if (!search.trim()) { renderCats(kind); return; }
        searchTimer = setTimeout(() => { renderCats(kind); }, 150);
      });
      srch.addEventListener('focus', () => { if (root.classList.contains('is-docked')) setDockOpen(true); });
    }
    root.addEventListener('pointerdown', e => {
      // 保持目标输入框焦点（不抢焦点），只有搜索框和滚动条允许默认行为
      if (e.target.closest && e.target.closest('button')) e.preventDefault();
    });
    root.addEventListener('keydown', e => {
      if (e.target && e.target.classList && e.target.classList.contains('if-cat-head') && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        e.target.click();
      }
    });
    root.addEventListener('click', e => {
      const tab = e.target.closest ? e.target.closest('.if-tab') : null;
      if (tab && root.contains(tab)) {
        const id = tab.dataset.flTab;
        const docked = root.classList.contains('is-docked');
        if (docked && flTab === id && root.classList.contains('dock-open')) {
          setDockOpen(false);
        } else {
          if (flTab !== id) {
            flTab = id;
            try { localStorage.setItem(LS_TAB, flTab); } catch (err) { /* ignore */ }
            renderCats(kind);
          }
          if (docked) setDockOpen(true);
        }
        return;
      }
      const b = e.target.closest ? e.target.closest('button, .if-cat-head') : null;
      if (!b || !root.contains(b)) return;
      if (b.dataset.act === 'clear-recent') { recent = []; saveRecent(); renderCats(kind); return; }
      if (b.dataset.recentIdx != null && b.dataset.recentIdx !== '') {
        const list = loadRecent();
        const i = +b.dataset.recentIdx;
        if (i >= 0 && i < list.length) { list.splice(i, 1); saveRecent(); renderCats(kind); }
        return;
      }
      if (b.classList.contains('if-key') || b.classList.contains('fl-tile')) {
        const item = { t: b.dataset.label || b.dataset.tex, zh: b.dataset.zh || '', en: b.dataset.en || '', tex: b.dataset.tex, plain: b.dataset.plain, back: +b.dataset.back || 0 };
        const ok = insertItem(item);
        if (ok) {
          pushRecent(item);
          // 公式面板常驻：插入后不自动关闭/隐藏，保持原位打开，方便连续点选插入（仅 × / 主动收起才关闭）
          renderCats(kind);
        }
        updateTargetLabel();
      }
    });
  }

  // ── 输入面板：写作条 ──
  function mountStrip(content) {
    const strip = content.querySelector('.inp-write');
    if (!strip || strip._rt) return;
    // 写作条不显示常驻占位提示文字（原「在此输入文字…」已删）
    strip.removeAttribute('data-placeholder');
    stripModel = { html: '', text: '' };
    if (SKW.RichText && SKW.RichText.mount) {
      SKW.RichText.mount(strip, stripModel, { onChange: () => { /* 实时回写到 stripModel */ } });
    }
    strip.addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); writeToDoc(); }
    });
  }

  function clearStrip() {
    const st = SKW.RichText && SKW.RichText.state;
    const strip = document.querySelector('.inp-write');
    if (!strip) return;
    strip.innerHTML = '';
    if (stripModel) { stripModel.html = ''; stripModel.text = ''; }
    strip.classList.add('is-empty');
    if (SKW.RichText && SKW.RichText.resetHistory) SKW.RichText.resetHistory(strip);
    if (st && st.editor === strip) updateTargetLabel();
  }

  function writeToDoc() {
    const doc = SKW.Doc;
    let node = doc && doc._currentOpenDoc ? doc._currentOpenDoc() : null;
    if (!node && doc && doc.ensureOpenDoc) node = doc.ensureOpenDoc();
    const strip = document.querySelector('.inp-write');
    if (!strip || !stripModel) return;
    const htmlRaw = stripModel.html || '';
    const plain = (SKW.RichText && SKW.RichText.plainText) ? String(SKW.RichText.plainText(strip) || '') : String(stripModel.text || '');
    const hasRich = /math-inline|<img|rt-hr|<table/i.test(htmlRaw);
    if (!plain.replace(/[\s\u200b\u00a0]/g, '') && !hasRich) {
      toast(t('写作条是空的：先输入文字或插入公式'));
      return;
    }
    if (!node) {
      toast(t('请先在右侧打开一个文档，再写入文本块'));
      return;
    }
    if (!SKW.U || !SKW.U.uid || !SKW.app || !SKW.app.persist) return;
    const clean = (SKW.RichText && SKW.RichText.sanitize) ? SKW.RichText.sanitize(htmlRaw) : htmlRaw;
    const block = { id: SKW.U.uid('b'), type: 'paragraph', html: clean, text: plain };
    let afterId = null;
    const st = SKW.RichText && SKW.RichText.state;
    if (st && st.editor && st.editor.classList && !st.editor.classList.contains('inp-write') && st.editor.closest) {
      const blk = st.editor.closest('.block[data-block-id]');
      if (blk) afterId = blk.getAttribute('data-block-id');
    }
    if (!afterId && doc.selectedBlockId) afterId = doc.selectedBlockId;
    const arr = node.doc_blocks || (node.doc_blocks = []);
    if (afterId && arr.some(b => b.id === afterId) && doc.insertBlocksAfter) {
      doc.insertBlocksAfter(afterId, [block]);
      toast(t('已写入文档：在当前文本块后新增文本块'));
    } else {
      arr.push(block);
      if (doc.render) doc.render();
      SKW.app.persist();
      if (SKW.Canvas && SKW.Canvas.renderAll) SKW.Canvas.renderAll();
      toast(t('已写入文档：新增文本块'));
    }
    clearStrip();
    updateTargetLabel();
  }

  // ── 面板外壳 / 内容 ──
  // 写作条默认保持紧凑（收起）；点写作图标或顶部停靠条「输入文」才展开
  let stripOpen = true;
  function dockPaneOf(u) {
    return (u && u.content && u.content.closest) ? u.content.closest('.top-dock-pane') : null;
  }
  function stripShown() {
    const u = ui.input;
    if (!u) return false;
    if (u.content.classList.contains('is-docked')) return u.content.classList.contains('is-strip-open');
    return stripOpen && !u.panel.hidden;
  }
  // 写作区展开/收起：只同步无障碍状态（不再挂铅笔按钮 / hover 气泡提示文字）
  function syncStripToggle() {
    const u = ui.input;
    if (!u) return;
    const open = stripShown();
    const pane = dockPaneOf(u);
    if (pane) {
      pane.classList.toggle('is-strip-open', open);
      const title = pane.querySelector('.td-pane-title');
      if (title) {
        title.setAttribute('aria-expanded', open ? 'true' : 'false');
        title.setAttribute('aria-label', t('写作区'));
      }
    }
  }
  // hover 气泡提示已整体移除（老板口径：不要铅笔/提示文字），保留空函数供旧调用点调用
  function hideTip() { /* no-op */ }

  function applyStripState() {
    const u = ui.input;
    if (!u) return;
    u.panel.classList.toggle('is-strip-collapsed', !stripOpen);
    syncStripToggle();
  }
  function focusStrip() {
    const u = ui.input;
    if (!u) return;
    const strip = u.content.querySelector('.inp-write');
    if (!strip) return;
    try { strip.focus(); } catch (e) { /* ignore */ }
    try {
      const r = document.createRange(); r.selectNodeContents(strip); r.collapse(false);
      const sel = window.getSelection(); if (sel) { sel.removeAllRanges(); sel.addRange(r); }
    } catch (e) { /* ignore */ }
  }
  // 顶部停靠态输入文：默认仅紧凑标题行；点「输入文」标题展开写作条输入框（+ 富文本工具栏），再点收起
  function setDockStripOpen(open) {
    const u = ui.input;
    if (!u) return;
    const pane = dockPaneOf(u);
    const on = !!open;
    u.content.classList.toggle('is-strip-open', on);
    if (pane) {
      pane.classList.toggle('is-strip-open', on);
      if (on) {
        pane.classList.remove('is-folded');
        const fb = pane.querySelector('.td-pane-fold');
        if (fb) fb.textContent = '⌃';
      }
    }
    if (on) {
      attachRich(u.rtHost);
      focusStrip();
      setTimeout(() => { if (ui.input && ui.input.content.classList.contains('is-strip-open')) focusStrip(); }, 0);
    } else {
      const strip = u.content.querySelector('.inp-write');
      if (strip && (document.activeElement === strip || strip.contains(document.activeElement))) {
        try { strip.blur(); } catch (e) { /* ignore */ }
      }
      detachRich(true);
    }
    syncStripToggle();
    updateTargetLabel();
  }
  function bindDockInputHead(pane) {
    if (!pane || pane.dataset.ifHeadBound === '1') return;
    pane.dataset.ifHeadBound = '1';
    const head = pane.querySelector('.td-pane-head');
    if (!head) return;
    const title = pane.querySelector('.td-pane-title');
    const ico = pane.querySelector('.td-pane-ico');
    [title, ico].forEach(el => {
      if (!el) return;
      el.classList.add('td-if-toggle');
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
    });
    const toggle = () => {
      const u = ui.input;
      if (!u) return;
      setDockStripOpen(!u.content.classList.contains('is-strip-open'));
    };
    head.addEventListener('click', e => {
      if (e.target.closest && e.target.closest('button, .td-grip')) return;
      toggle();
    });
    head.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest && e.target.closest('button, .td-grip')) return;
      e.preventDefault();
      toggle();
    });
  }
  function toggleStrip() {
    const u = ui.input;
    if (!u) return;
    if (u.content.classList.contains('is-docked')) {
      setDockStripOpen(!u.content.classList.contains('is-strip-open'));
      return;
    }
    // 浮动面板：无写作区可展开/收起，标题点击只保证工具条挂在位
    attachRich(u.rtHost);
    if (!u.panel.hidden) clampGeom('input');
  }

  function buildInputContent() {
    const root = document.createElement('div');
    root.className = 'if-content if-input-content';
    // 写作区 / 大输入框 / 空文本框已彻底移除：输入文面板只保留顶部富文本单行工具条（右侧文档直接输入）
    root.innerHTML = '<div class="inp-rt-host"></div>';
    return root;
  }

  function buildFormulaContent() {
    const root = document.createElement('div');
    root.className = 'if-content if-formula-content if-palette';
    root.innerHTML =
      '<div class="if-pal-head">' +
        '<input type="search" class="if-search" autocomplete="off" spellcheck="false" placeholder="' + esc(t('搜索符号 / 结构 / 公式…')) + '" aria-label="' + esc(t('搜索符号')) + '">' +
        '<span class="if-pal-target" title="' + esc(t('当前插入目标')) + '">' + esc(t('未聚焦')) + '</span>' +
      '</div>' +
      '<div class="if-tabs" role="tablist">' +
        '<button type="button" class="if-tab active" role="tab" aria-selected="true" data-fl-tab="symbols">' + esc(t('符号')) + '</button>' +
        '<button type="button" class="if-tab" role="tab" aria-selected="false" data-fl-tab="structures">' + esc(t('结构')) + '</button>' +
        '<button type="button" class="if-tab" role="tab" aria-selected="false" data-fl-tab="builtins">' + esc(t('公式库')) + '</button>' +
      '</div>' +
      '<div class="if-cats fl-body" data-ssb-skip></div>';
    return root;
  }

  function makeShell(kind) {
    const isInput = kind === 'input';
    const panel = document.createElement('div');
    panel.id = isInput ? 'inp-panel' : 'fml-panel';
    panel.className = 'add-drawer if-panel ' + (isInput ? 'if-panel-input' : 'if-panel-formula');
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', isInput ? t('输入') : t('公式'));
    panel.dataset.ifPanel = kind;
    panel.innerHTML =
      '<div class="add-drawer-head if-head">' +
        '<span class="add-grip" aria-hidden="true">⋮⋮</span>' +
        '<span class="add-drawer-title">' + esc(isInput ? t('输入') : t('公式')) + '</span>' +
        '<span class="if-head-tag">' + esc(isInput ? t('输入文') : t('公式区')) + '</span>' +
        '<button type="button" class="add-head-btn if-fold" title="' + esc(t('收起 / 展开')) + '" aria-label="' + esc(t('收起 / 展开')) + '">⌃</button>' +
        '<button type="button" class="add-head-btn if-dock" title="' + esc(t('停靠到顶部（Home / Create 下方）')) + '" aria-label="' + esc(t('停靠到顶部')) + '">⇤</button>' +
        '<button type="button" class="add-close if-close" title="' + esc(t('关闭')) + '" aria-label="' + esc(t('关闭')) + '">×</button>' +
      '</div>' +
      '<div class="if-body"></div>' +
      '<div class="add-resize if-resize" title="' + esc(t('拖动缩放')) + '"></div>';
    document.body.appendChild(panel);
    return panel;
  }

  function minTop() {
    const tb = document.getElementById('topbar');
    return (tb ? Math.round(tb.getBoundingClientRect().bottom) : 58) + 4;
  }

  function clampGeom(kind) {
    const u = ui[kind];
    if (!u || u.panel.hidden) return;
    const p = u.panel;
    const isInput = kind === 'input';
    const vw = window.innerWidth, vh = window.innerHeight;
    const mt = minTop();
    const r = p.getBoundingClientRect();
    const minW = isInput ? 320 : 300;
    const minH = isInput ? 110 : 170;
    // 公式面板保持小巧：宽不超 440px、高不超 320px（不铺满全屏）
    const maxW = isInput ? Math.max(minW, vw - 8) : Math.max(minW, Math.min(440, vw - 8));
    const maxH = isInput ? Math.max(minH, vh - mt - 8) : Math.max(minH, Math.min(320, vh - mt - 8));
    const w = clamp(Math.round(r.width) || (isInput ? 520 : 356), minW, maxW);
    const h = clamp(Math.round(r.height) || (isInput ? 230 : 300), minH, maxH);
    const left = clamp(Math.round(r.left), 4, Math.max(4, vw - w - 4));
    const top = clamp(Math.round(r.top), mt, Math.max(mt, vh - h - 8));
    p.style.width = w + 'px';
    const autoH = p.classList.contains('is-folded') || (isInput && p.classList.contains('is-strip-collapsed'));
    p.style.height = autoH ? '' : h + 'px';
    p.style.left = left + 'px';
    p.style.top = top + 'px';
    p.style.right = 'auto';
    p.style.bottom = 'auto';
  }

  function saveGeom(kind) {
    const u = ui[kind];
    if (!u || u.panel.hidden) return;
    const r = u.panel.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    const all = lsGet(LS_GEOM, {}) || {};
    all[kind] = { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
    lsSet(LS_GEOM, all);
  }

  function restoreGeom(kind) {
    const u = ui[kind];
    if (!u) return;
    const all = lsGet(LS_GEOM, {}) || {};
    const g = all[kind];
    const p = u.panel;
    if (!g || !Number.isFinite(g.left) || !Number.isFinite(g.top) || g.width < 10 || g.height < 10) {
      const vw = window.innerWidth, vh = window.innerHeight;
      const dens = (document.documentElement && document.documentElement.getAttribute('data-density-toolbar')) || '';
      const w = kind === 'input' ? 520 : (dens === 'mini' ? 300 : dens === 'compact' ? 320 : 356);
      const h = kind === 'input' ? 230 : (dens === 'mini' ? 250 : dens === 'compact' ? 270 : 300);
      p.style.width = w + 'px';
      p.style.height = h + 'px';
      p.style.left = Math.max(16, Math.round(vw * 0.5 - w / 2)) + 'px';
      p.style.top = Math.max(minTop() + 12, Math.round(vh * 0.16)) + 'px';
    } else {
      let gw = g.width, gh = g.height;
      // 公式面板（Word 式公式库）：旧版小窗几何记录自动放大到可读尺寸
      if (kind === 'formula') { gw = clamp(gw, 300, 440); gh = clamp(gh, 170, 320); }
      else { gw = Math.max(320, gw); gh = Math.max(110, gh); }
      p.style.width = gw + 'px';
      p.style.height = gh + 'px';
      p.style.left = g.left + 'px';
      p.style.top = g.top + 'px';
    }
    p.style.right = 'auto';
    p.style.bottom = 'auto';
  }

  // 把浮窗摆到对应小方块（FAB）旁边：右侧放不下就放左侧、上方放不下就贴顶
  function placeNearFab(kind) {
    const u = ui[kind];
    if (!u || u.panel.hidden || !SKW.FabBox) return;
    const fabId = kind === 'formula' ? 'formula' : 'input';
    const fr = SKW.FabBox.rect(fabId);
    if (!fr) return;
    const p = u.panel;
    const w = p.offsetWidth || (kind === 'formula' ? 340 : 520);
    const h = p.offsetHeight || (kind === 'formula' ? 400 : 230);
    const vw = window.innerWidth, vh = window.innerHeight, mt = minTop();
    let left = fr.right + 8;
    if (left + w > vw - 6) left = fr.left - w - 8;
    let top = fr.bottom - h;
    if (top < mt) top = mt;
    p.style.left = clamp(Math.round(left), 4, Math.max(4, vw - w - 4)) + 'px';
    p.style.top = clamp(Math.round(top), mt, Math.max(mt, vh - h - 8)) + 'px';
    p.style.right = 'auto';
    p.style.bottom = 'auto';
  }

  function bindFloatChrome(kind) {
    const u = ui[kind];
    const panel = u.panel;
    const head = panel.querySelector('.if-head');
    const resize = panel.querySelector('.if-resize');
    const foldBtn = panel.querySelector('.if-fold');
    const dockBtn = panel.querySelector('.if-dock');
    const closeBtn = panel.querySelector('.if-close');
    if (foldBtn) foldBtn.addEventListener('click', () => {
      const folded = panel.classList.toggle('is-folded');
      foldBtn.textContent = folded ? '⌄' : '⌃';
      if (!folded) clampGeom(kind);
      saveGeom(kind);
    });
    if (dockBtn) dockBtn.addEventListener('click', () => { dock(kind); });
    if (closeBtn) closeBtn.addEventListener('click', () => { close(kind); });
    if (head) {
      head.addEventListener('pointerdown', e => {
        if (e.button !== 0 || panel.hidden) return;
        if (e.target.closest('input,button,select,textarea,.if-search')) return;
        e.preventDefault();
        const r = panel.getBoundingClientRect();
        const offX = e.clientX - r.left, offY = e.clientY - r.top;
        let moved = false;
        panel.classList.add('dragging');
        const td = SKW.TopDock;
        const onMove = ev => {
          if (Math.abs(ev.clientX - e.clientX) > 3 || Math.abs(ev.clientY - e.clientY) > 3) moved = true;
          const mt = minTop();
          const maxLeft = Math.max(4, window.innerWidth - Math.min(r.width, window.innerWidth - 8) - 4);
          const maxTop = Math.max(mt, window.innerHeight - Math.min(r.height, window.innerHeight - mt - 8) - 4);
          panel.style.left = clamp(ev.clientX - offX, 4, maxLeft) + 'px';
          panel.style.top = clamp(ev.clientY - offY, mt, maxTop) + 'px';
          panel.style.right = 'auto';
          panel.style.bottom = 'auto';
          if (td && td.updateDragPreview) td.updateDragPreview(kind, ev.clientX, ev.clientY);
        };
        const onUp = ev => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          panel.classList.remove('dragging');
          const docked = (moved && td && td.endDrag) ? td.endDrag(kind, ev.clientX, ev.clientY) : false;
          if (!docked) { clampGeom(kind); saveGeom(kind); }
          // 输入文面板：写作区已移除，点标题不再展开/收起
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }
    if (resize) {
      resize.addEventListener('pointerdown', e => {
        if (e.button !== 0 || panel.hidden) return;
        e.preventDefault();
        e.stopPropagation();
        const r = panel.getBoundingClientRect();
        const sx = e.clientX, sy = e.clientY, sw = r.width, sh = r.height;
        panel.classList.add('dragging');
        const onMove = ev => {
          const maxW = Math.max(320, window.innerWidth - r.left - 8);
          const maxH = Math.max(150, window.innerHeight - r.top - 8);
          panel.style.width = Math.round(clamp(sw + (ev.clientX - sx), 300, maxW)) + 'px';
          panel.style.height = Math.round(clamp(sh + (ev.clientY - sy), 150, maxH)) + 'px';
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          panel.classList.remove('dragging');
          clampGeom(kind);
          saveGeom(kind);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }
    window.addEventListener('resize', () => { if (!panel.hidden) clampGeom(kind); });
  }

  function ensure(kind) {
    if (ui[kind]) return ui[kind];
    const panel = makeShell(kind);
    const body = panel.querySelector('.if-body');
    const content = kind === 'input' ? buildInputContent() : buildFormulaContent();
    body.appendChild(content);
    ui[kind] = {
      panel: panel, body: body, content: content, mode: 'closed',
      rtHost: content.querySelector('.inp-rt-host')
    };
    bindFloatChrome(kind);
    if (kind === 'input') { mountStrip(content); }
    else { bindFormulaEvents(kind); renderCats(kind); }
    // 小方块悬浮盒：公式符号小窗 / 输入文面板都能收纳成小方块（按需首次创建）
    if (SKW.FabBox && !SKW.FabBox.el(kind)) {
      SKW.FabBox.attach(kind, {
        icon: kind === 'formula' ? 'π' : '✎',
        slot: kind === 'formula' ? 2 : 3,
        title: kind === 'formula' ? '公式符号：点击弹出 / 收起小窗（可拖动）' : '输入文：点击展开 / 收起面板（可拖动）',
        isOpen: () => isOpen(kind),
        onToggle: next => { if (next) openFloating(kind); else close(kind); }
      });
    }
    return ui[kind];
  }

  function attachRich(host) {
    if (!SKW.RichText || !SKW.RichText.onDock) return;
    const h = host || (ui.input && ui.input.rtHost);
    if (!h) return;
    const st = SKW.RichText.state;
    if (st && st.dockedBody === h) return;
    // 若 #rt-bar 正停靠在顶部「文本格式」面板，先取下再搬进输入面板
    if (SKW.TopDock && SKW.TopDock.isOpen && SKW.TopDock.isOpen('rt') && SKW.TopDock.close) {
      SKW.TopDock.close('rt', { hide: false });
    }
    SKW.RichText.onDock(h);
  }

  function detachRich(hide) {
    const u = ui.input;
    if (!u) return;
    const st = SKW.RichText && SKW.RichText.state;
    if (st && st.dockedBody === u.rtHost && SKW.RichText.onUndock) SKW.RichText.onUndock(!!hide);
  }

  // ── 对外 API ──
  function openFloating(kind) {
    init();
    const u = ensure(kind);
    if (SKW.TopDock && SKW.TopDock.isOpen && SKW.TopDock.isOpen(kind)) {
      SKW.TopDock.close(kind, { hide: false });
    }
    u.mode = 'float';
    u.content.classList.remove('is-docked', 'dock-open', 'is-strip-open');
    const oldPane = u.content.closest ? u.content.closest('.top-dock-pane') : null;
    if (oldPane) oldPane.classList.remove('is-strip-open');
    if (u.content.parentNode !== u.body) u.body.appendChild(u.content);
    u.panel.hidden = false;
    u.panel.classList.remove('is-folded');
    const fb = u.panel.querySelector('.if-fold');
    if (fb) fb.textContent = '⌃';
    if (kind === 'input') applyStripState();
    restoreGeom(kind);
    clampGeom(kind);
    if (kind === 'input') {
      attachRich(u.rtHost);
    } else {
      renderCats(kind);
      placeNearFab('formula');
    }
    updateTargetLabel();
    if (SKW.FabBox) SKW.FabBox.sync(kind);
  }

  function closeFloating(kind) {
    const u = ui[kind];
    if (u) { u.panel.hidden = true; u.content.classList.remove('is-docked', 'dock-open', 'is-strip-open'); if (u.mode === 'float') u.mode = 'closed'; }
    if (SKW.FabBox) SKW.FabBox.sync(kind);
  }

  function close(kind) {
    if (SKW.TopDock && SKW.TopDock.isOpen && SKW.TopDock.isOpen(kind)) {
      SKW.TopDock.close(kind, { hide: true });
      return;
    }
    const u = ui[kind];
    if (u) {
      u.panel.hidden = true;
      u.mode = 'closed';
      if (kind === 'input') detachRich(true);
    }
    if (SKW.FabBox) SKW.FabBox.sync(kind);
    updateTargetLabel();
  }

  function closeAll(fromDoc) {
    ['input', 'formula'].forEach(k => close(k));
    if (fromDoc) updateTargetLabel();
  }

  function toggle(kind) {
    if (isOpen(kind)) close(kind);
    else openFloating(kind);
  }

  function isOpen(kind) {
    const u = ui[kind];
    if (u && !u.panel.hidden) return true;
    return !!(SKW.TopDock && SKW.TopDock.isOpen && SKW.TopDock.isOpen(kind));
  }

  function dock(kind) {
    init();
    const u = ensure(kind);
    if (!SKW.TopDock || !SKW.TopDock.open) return;
    u.panel.hidden = true;
    if (u.mode === 'float' || u.mode === 'closed') u.mode = 'dock';
    SKW.TopDock.open(kind);
  }

  // TopDock 建好停靠面板后调用：把内容根搬进停靠面板主体（顶部停靠态一律加 is-docked：写作条/大输入框隐藏，
  // 公式面板变紧凑单行条，点分类/搜索/模板才弹出结果栏）
  function mountIntoDock(kind, bodyEl) {
    const u = ensure(kind);
    u.panel.hidden = true;
    u.mode = 'dock';
    u.content.classList.add('is-docked');
    u.content.classList.remove('dock-open', 'is-strip-open');
    if (u.content.parentNode !== bodyEl) bodyEl.appendChild(u.content);
    if (kind === 'input') {
      attachRich(u.rtHost);
      const pane = bodyEl.closest ? bodyEl.closest('.top-dock-pane') : null;
      if (pane) {
        pane.classList.remove('is-strip-open', 'is-folded');
        bindDockInputHead(pane);
      }
    } else renderCats(kind);
    updateTargetLabel();
  }

  // TopDock 关闭该停靠面板（× / 关文档 / 取消停靠）时调用
  function onDockPaneClosed(kind, hide) {
    const u = ui[kind];
    if (!u) return;
    const pane = dockPaneOf(u);
    if (pane) {
      pane.classList.remove('is-strip-open');
      const fb = pane.querySelector('.td-pane-fold');
      if (fb) fb.textContent = '⌃';
    }
    u.mode = 'closed';
    u.panel.hidden = true;
    u.content.classList.remove('is-docked', 'dock-open', 'is-strip-open');
    if (u.content.parentNode !== u.body) u.body.appendChild(u.content);
    if (kind === 'input') detachRich(!!hide);
    updateTargetLabel();
  }

  // 停靠面板被拖出停靠区 → 变回浮动面板，落在指针处
  function undockToFloat(kind, x, y) {
    const u = ensure(kind);
    u.mode = 'float';
    const oldPane = u.content.closest ? u.content.closest('.top-dock-pane') : null;
    if (oldPane) oldPane.classList.remove('is-strip-open');
    u.content.classList.remove('is-docked', 'dock-open', 'is-strip-open');
    if (u.content.parentNode !== u.body) u.body.appendChild(u.content);
    u.panel.hidden = false;
    const r = u.panel.getBoundingClientRect();
    const w = r.width || (kind === 'input' ? 540 : 340);
    const mt = minTop();
    u.panel.style.left = clamp(Math.round((x || 60) - 48), 4, Math.max(4, window.innerWidth - w - 4)) + 'px';
    u.panel.style.top = clamp(Math.round((y || mt + 20) - 12), mt, Math.max(mt, window.innerHeight - 160)) + 'px';
    u.panel.style.right = 'auto';
    u.panel.style.bottom = 'auto';
    clampGeom(kind);
    saveGeom(kind);
    if (kind === 'input') attachRich(u.rtHost); else renderCats(kind);
    updateTargetLabel();
  }

  function refreshLabels() {
    hideTip();
    ['input', 'formula'].forEach(k => {
      if (!ui[k]) return;
      if (k === 'input') refreshInputChrome(ui[k]);
      else renderCats(k);
    });
    document.querySelectorAll('.if-panel').forEach(p => {
      const isInput = p.dataset.ifPanel === 'input';
      p.setAttribute('aria-label', t(isInput ? '输入' : '公式'));
      const ttl = p.querySelector('.add-drawer-title'); if (ttl) ttl.textContent = t(isInput ? '输入' : '公式');
      const tag = p.querySelector('.if-head-tag'); if (tag) tag.textContent = t(isInput ? '输入文' : '公式区');
      const fold = p.querySelector('.if-fold'); if (fold) { fold.title = t('收起 / 展开'); fold.setAttribute('aria-label', t('收起 / 展开')); }
      const dk = p.querySelector('.if-dock'); if (dk) { dk.title = t('停靠到顶部（Home / Create 下方）'); dk.setAttribute('aria-label', t('停靠到顶部')); }
      const cl = p.querySelector('.if-close'); if (cl) { cl.title = t('关闭'); cl.setAttribute('aria-label', t('关闭')); }
      const rz = p.querySelector('.if-resize'); if (rz) rz.title = t('拖动缩放');
    });
    document.querySelectorAll('.if-tab').forEach(b => {
      const id = b.dataset.flTab;
      b.textContent = t(id === 'symbols' ? '符号' : id === 'structures' ? '结构' : '公式库');
    });
    document.querySelectorAll('.if-search').forEach(inp => {
      inp.placeholder = t('搜索符号 / 结构 / 公式…');
      inp.setAttribute('aria-label', t('搜索符号'));
    });
    updateTargetLabel();
  }

  function refreshInputChrome(u) {
    const c = u && u.content;
    if (!c) return;
    const strip = c.querySelector('.inp-write');
    if (strip) {
      strip.setAttribute('aria-label', t('写作条'));
      strip.removeAttribute('data-placeholder');
    }
    syncStripToggle();
  }

  function init() {
    if (inited) return;
    if (!document.body) return;
    inited = true;
    regDict();
    loadRecent();
    loadCatOpen();
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('pointerdown', e => {
      setTimeout(updateTargetLabel, 0);
      // 停靠态公式面板结果栏常驻：点击文本块/公式框不自动收起，仅 × / 主动收起 / Esc 关闭
    }, true);
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      ['input', 'formula'].forEach(k => {
        const c = ui[k] && ui[k].content;
        if (c && c.classList.contains('is-docked')) c.classList.remove('dock-open');
      });
    });
    window.addEventListener('skw-lang-change', () => { refreshLabels(); });
    window.addEventListener('skw-theme-change', () => { setTimeout(ensureDockedRtBar, 0); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  SKW.InFormula = {
    init: init,
    toggle: toggle,
    openFloating: openFloating,
    closeFloating: closeFloating,
    close: close,
    closeAll: closeAll,
    isOpen: isOpen,
    dock: dock,
    mountIntoDock: mountIntoDock,
    onDockPaneClosed: onDockPaneClosed,
    undockToFloat: undockToFloat,
    insertItem: insertItem,
    writeToDoc: writeToDoc,
    updateTargetLabel: updateTargetLabel,
    refreshLabels: refreshLabels,
    _ui: ui
  };
})();
