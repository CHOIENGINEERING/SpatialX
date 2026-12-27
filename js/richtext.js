/* SKW.RichText — 文本块（paragraph）富文本编辑器 + 浮动格式工具栏
 * 只作用于 type:'paragraph' 文本块；数据存 block.html（净化后的 HTML），block.text 继续同步为纯文本（向后兼容）。
 * 本地离线，不调 API。搭配 css/richtext.css。
 */
(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};
  if (SKW.RichText) return;

  const FONT_CSS = {
    inter: 'Inter,"Segoe UI","PingFang SC","Microsoft YaHei",system-ui,sans-serif',
    mono: '"Cascadia Code","JetBrains Mono",Consolas,"Courier New",monospace',
    sans: '"Segoe UI","PingFang SC","Microsoft YaHei",system-ui,sans-serif',
    serif: 'Georgia,"Times New Roman","Songti SC","SimSun",serif',
    arial: 'Arial,Helvetica,"Microsoft YaHei",sans-serif',
    verdana: 'Verdana,Geneva,"Microsoft YaHei",sans-serif',
    tahoma: 'Tahoma,Geneva,"Microsoft YaHei",sans-serif',
    trebuchet: '"Trebuchet MS",Helvetica,"Microsoft YaHei",sans-serif',
    yahei: '"Microsoft YaHei","PingFang SC","Segoe UI",sans-serif',
    simhei: 'SimHei,"Microsoft YaHei",sans-serif',
    simsun: 'SimSun,"Songti SC",serif',
    kaiti: 'KaiTi,"Kaiti SC",STKaiti,serif',
    fangsong: 'FangSong,STFangsong,serif',
    georgia: 'Georgia,"Times New Roman",serif',
    times: '"Times New Roman",Times,serif',
    cambria: 'Cambria,Georgia,serif',
    palatino: '"Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif',
    consolas: 'Consolas,"Cascadia Code","Courier New",monospace',
    courier: '"Courier New",Courier,monospace'
  };
  // 字体下拉条目（WordCraft / Word 风格）：[key, 按钮上显示的字体名]，key 对应 FONT_CSS
  const FONTS = [
    ['inter', 'Inter'], ['sans', 'Segoe UI'], ['arial', 'Arial'], ['verdana', 'Verdana'],
    ['tahoma', 'Tahoma'], ['trebuchet', 'Trebuchet MS'], ['yahei', '微软雅黑'], ['simhei', '黑体'],
    ['simsun', '宋体'], ['kaiti', '楷体'], ['fangsong', '仿宋'], ['georgia', 'Georgia'],
    ['times', 'Times New Roman'], ['cambria', 'Cambria'], ['palatino', 'Palatino Linotype'],
    ['consolas', 'Consolas'], ['courier', 'Courier New'], ['mono', '等宽 Monospace'],
    ['serif', '衬线 Serif']
  ];
  const firstFamily = fam => String(fam || '').split(',')[0].replace(/['"]/g, '').trim().toLowerCase();
  const FONT_BY_FIRST = {};
  FONTS.forEach(([k, label]) => { if (k === 'serif') return; FONT_BY_FIRST[firstFamily(FONT_CSS[k])] = { key: k, label: label }; });
  function fontInfoFromFamily(fam) {
    const f = firstFamily(fam);
    if (FONT_BY_FIRST[f]) return FONT_BY_FIRST[f];
    // 模糊回退：计算族名包含的已知首族（如 "Segoe UI Emoji"）
    const keys = Object.keys(FONT_BY_FIRST);
    for (let i = 0; i < keys.length; i++) {
      if (keys[i] && (f.indexOf(keys[i]) === 0 || keys[i].indexOf(f) === 0)) return FONT_BY_FIRST[keys[i]];
    }
    return { key: '', label: String(fam || '').split(',')[0].replace(/['"]/g, '').trim() || '字体' };
  }
  // 字号档位（WordCraft / Word 常用：8 9 10 11 12 14 16 18 20 24 28 32 36 48 64）+ 自定义
  const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64];
  const TEXT_COLORS = [
    ['#111827', '黑色'], ['#374151', '深灰'], ['#6B7280', '灰色'],
    ['#DC2626', '红色'], ['#EA580C', '橙色'], ['#D97706', '琥珀'],
    ['#16A34A', '绿色'], ['#0D9488', '青色'], ['#2563EB', '蓝色'],
    ['#7C3AED', '紫色'], ['#DB2777', '玫红'], ['#FFFFFF', '白色']
  ];
  const HILITE_COLORS = [
    ['#FEF08A', '亮黄'], ['#FDE68A', '暖黄'], ['#FECACA', '浅红'],
    ['#BBF7D0', '浅绿'], ['#BFDBFE', '浅蓝'], ['#DDD6FE', '浅紫'],
    ['#FBCFE8', '浅粉'], ['#E5E7EB', '浅灰']
  ];
  const SHADE_COLORS = [
    ['rgba(148,163,184,.18)', '灰底'], ['rgba(250,204,21,.22)', '黄底'],
    ['rgba(96,165,250,.20)', '蓝底'], ['rgba(52,211,153,.20)', '绿底'],
    ['rgba(244,114,182,.18)', '粉底'], ['rgba(167,139,250,.20)', '紫底'],
    ['rgba(248,113,113,.18)', '红底']
  ];
  const SPACE_OPTS = [0, 4, 8, 12, 16, 24, 32];
  // 行距：只显示干净数值（1.0 / 1.15 / 1.25 / 1.5 / 2.0 / 2.5 / 3.0），不写长中文
  const LH_OPTS = [['', '行距'], ['1', '1.0'], ['1.15', '1.15'], ['1.25', '1.25'], ['1.5', '1.5'], ['2', '2.0'], ['2.5', '2.5'], ['3', '3.0']];
  const OL_STYLES = [['decimal', '1. 2. 3.'], ['lower-alpha', 'a. b. c.'], ['upper-alpha', 'A. B. C.'], ['lower-roman', 'i. ii. iii.'], ['upper-roman', 'I. II. III.']];
  // 项目符号库（对应 Word / WPS「项目符号」下拉）：前三个走原生 list-style-type，其余走 css @counter-style
  const UL_LIB = [
    ['disc', '•', '实心圆点'],
    ['circle', '○', '空心圆'],
    ['square', '▪', '方块'],
    ['rt-b-diamond', '◆', '菱形'],
    ['rt-b-arrow', '➤', '箭头'],
    ['rt-b-check', '✓', '对勾'],
    ['rt-b-dash', '—', '破折线']
  ];
  // 编号列表库（对应 Word / WPS「编号」下拉）
  // mark = 首个样本，label = 后续样本（拼接后读作「1. 2. 3.」「a) b) c)」，不重复首个标记）
  const OL_LIB = [
    ['decimal', '1.', '2. 3.'],
    ['rt-ol-paren', '1)', '2) 3)'],
    ['upper-roman', 'I.', 'II. III.'],
    ['upper-alpha', 'A.', 'B. C.'],
    ['rt-ol-alpha-paren', 'a)', 'b) c)'],
    ['lower-alpha', 'a.', 'b. c.'],
    ['lower-roman', 'i.', 'ii. iii.']
  ];
  // 大小写 / 小型大写
  const CASE_LIB = [
    ['uppercase', 'AA', '全部大写'],
    ['lowercase', 'aa', '全部小写'],
    ['capitalize', 'Aa', '句首大写'],
    ['small-caps', 'Aᴀ', '小型大写']
  ];
  const SCALE_OPTS = [['', '100%'], ['90', '90%'], ['110', '110%'], ['125', '125%']];
  const DIR_OPTS = [['', '横排'], ['vertical', '竖排'], ['rtl', '从右到左（RTL）'], ['ltr', '从左到右（LTR）']];
  const PRESET_LS = 'skw_rt_presets_v1';
  const ACTIVE_PRESET_LS = 'skw_rt_active_preset_v1';

  const ICON = {
    undo: '<path d="M5.5 4 2.5 7l3 3"/><path d="M2.5 7H9a3.5 3.5 0 0 1 0 7H7"/>',
    redo: '<path d="M10.5 4l3 3-3 3"/><path d="M13.5 7H7a3.5 3.5 0 0 0 0 7h2"/>',
    chevDown: '<path d="M4 6l4 4 4-4"/>',
    chevUp: '<path d="M4 10l4-4 4 4"/>',
    outdent: '<path d="M7 4h7M7 8h7M7 12h7"/><path d="M5.6 5.4 2.4 8l3.2 2.6z" fill="currentColor" stroke="none"/>',
    indent: '<path d="M7 4h7M7 8h7M7 12h7"/><path d="M2.4 5.4 5.6 8l-3.2 2.6z" fill="currentColor" stroke="none"/>',
    alignLeft: '<path d="M2 4h12M2 8h8M2 12h10"/>',
    alignCenter: '<path d="M2 4h12M4 8h8M3 12h10"/>',
    alignRight: '<path d="M2 4h12M6 8h8M4 12h10"/>',
    alignJustify: '<path d="M2 4h12M2 8h12M2 12h12"/>',
    ul: '<path d="M6 4h8M6 8h8M6 12h8"/><circle cx="3" cy="4" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="8" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="12" r="1" fill="currentColor" stroke="none"/>',
    ol: '<path d="M7 4h7M7 8h7M7 12h7"/><text x="1.4" y="5.6" font-size="4.2" fill="currentColor" stroke="none" font-family="Segoe UI,sans-serif">1</text><text x="1.4" y="9.6" font-size="4.2" fill="currentColor" stroke="none" font-family="Segoe UI,sans-serif">2</text><text x="1.4" y="13.6" font-size="4.2" fill="currentColor" stroke="none" font-family="Segoe UI,sans-serif">3</text>',
    painter: '<path d="M3 2.4h6.8l2.2 2-1 3.3H4.2L3 4.6z"/><path d="M5.4 7.7V10h3.2V7.7"/><path d="M7 10v3"/>',
    border: '<rect x="2.5" y="2.5" width="11" height="11" rx="1.6" stroke-dasharray="2.2 1.6"/>',
    shade: '<rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="currentColor" opacity=".22" stroke="none"/><rect x="2.5" y="2.5" width="11" height="11" rx="2"/>',
    more: '<circle cx="3.4" cy="8" r="1.1" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="1.1" fill="currentColor" stroke="none"/><circle cx="12.6" cy="8" r="1.1" fill="currentColor" stroke="none"/>',
    divider: '<path d="M2 8h12" stroke-width="1.7"/><path d="M4 5.2v1.2M8 5.2v1.2M12 5.2v1.2" opacity=".55"/>',
    // 剪贴板 + 字号增减（WordCraft Home → Clipboard / Font 组同款）
    cut: '<circle cx="4.2" cy="11.6" r="2.2"/><circle cx="11.8" cy="11.6" r="2.2"/><path d="M5.6 10 11.4 2.4M10.4 10 4.6 2.4"/>',
    copy: '<rect x="5.4" y="5.4" width="8" height="8.4" rx="1.4"/><path d="M10.6 5.4V3.6a1.4 1.4 0 0 0-1.4-1.4H3.8a1.4 1.4 0 0 0-1.4 1.4v5.4a1.4 1.4 0 0 0 1.4 1.4h1.6"/>',
    paste: '<rect x="3.4" y="3.6" width="9.2" height="10.6" rx="1.4"/><rect x="5.8" y="1.8" width="4.6" height="3" rx="1"/><path d="M5.8 8h5M5.8 11h5"/>',
    growFont: '<path d="M1.4 13 5 3.6 8.6 13M2.6 10.2h4.8"/><path d="M11.4 5.6v6M8.6 8.6l2.8-3 2.8 3"/>',
    shrinkFont: '<path d="M1.4 13 5 3.6 8.6 13M2.6 10.2h4.8"/><path d="M8.6 8.6l2.8 3 2.8-3"/>'
  };
  const svg = body => '<svg viewBox="0 0 16 16" aria-hidden="true">' + body + '</svg>';

  // ---------------- state ----------------
  const state = {
    inited: false, bar: null, rows: null, btns: {}, fxRow: null, fxInput: null,
    editor: null, block: null, onChange: null, savedRange: null,
    active: false, collapsed: false, painter: null, selectGuard: false,
    fixed: false, dockedBody: null,
    // 输入文面板的富文本条宿主与归属（dockOwner: 'input' | null）；Aa 浮动条只跟随当前编辑的文档文本块
    inputHost: null, dockOwner: null, lastDocEditor: null, rbDockReturn: null,
    // 写作条（富文本格式工具栏）默认关闭：Aa 小方块是「文本跟随格式条」开关，开启后点选文本才显示
    off: true,
    // armed：点过 Aa 但当时没有聚焦编辑器 → 等下一个 .rt-editor 聚焦时自动展开（展开后保持开启，用完不自动关）
    armed: false,
    // 格式预设（localStorage PRESET_LS）：[{id, name, fmt}]
    presets: [], presetPop: null, presetPop2: null, presetInput: null,
    // 当前写作格式预设 id（默认第一个保存的预设）+ 右上角编号条容器
    activePresetId: '', presetChipsWrap: null, presetChipsEl: null, defFmtBusy: false
  };

  // ---------------- sanitize / serialize ----------------
  const ALLOWED = new Set(['P', 'BR', 'SPAN', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'FONT', 'CODE', 'MARK', 'UL', 'OL', 'LI', 'HR', 'A', 'SUB', 'SUP']);
  const BAD_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'TEMPLATE', 'SVG', 'IMG', 'VIDEO', 'AUDIO', 'NOSCRIPT']);
  const STYLE_PROPS = ['color', 'background-color', 'font-size', 'font-family', 'font-weight', 'font-style',
    'text-decoration', 'text-decoration-line', 'text-align', 'line-height',
    'margin-left', 'margin-right', 'margin-top', 'margin-bottom',
    'padding', 'padding-left', 'padding-right', 'padding-top', 'padding-bottom',
    'border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius',
    'letter-spacing', 'writing-mode', 'text-orientation', 'column-count', 'column-gap',
    'list-style-type', 'list-style', 'white-space', 'height',
    'text-transform', 'font-variant', 'font-variant-caps', 'zoom', 'direction', 'text-indent', 'vertical-align'];

  let scratchEl = null;
  // 外部网页（DeepSeek 等）粘贴进来的样式白名单：只保留强调类，丢掉颜色/背景/字号/字体/边距等主题样式
  // （否则会把 DeepSeek 暗色主题的 黑底白字 一起粘进来）
  const FOREIGN_STYLE_PROPS = ['font-weight', 'font-style', 'text-decoration', 'text-decoration-line',
    'text-align', 'letter-spacing', 'list-style-type', 'list-style', 'column-count', 'column-gap',
    'text-orientation', 'writing-mode'];
  function cleanStyle(styleAttr, opts) {
    if (!scratchEl) scratchEl = document.createElement('span');
    scratchEl.setAttribute('style', '');
    scratchEl.style.cssText = styleAttr || '';
    let out = '';
    const list = opts && opts.foreign ? FOREIGN_STYLE_PROPS : STYLE_PROPS;
    list.forEach(p => {
      const v = scratchEl.style.getPropertyValue(p);
      if (v && !/url\s*\(|expression|javascript:/i.test(v)) out += p + ':' + v + ';';
    });
    return out;
  }

  function cleanInto(src, dest, opts) {
    Array.from(src.childNodes).forEach(n => {
      if (n.nodeType === 3) { dest.appendChild(dest.ownerDocument.createTextNode(n.nodeValue)); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (BAD_TAGS.has(tag)) return;
      if (tag === 'SPAN' && n.classList && n.classList.contains('math-inline')) {
        const s = dest.ownerDocument.createElement('span');
        s.className = 'math-inline';
        s.setAttribute('data-latex', n.getAttribute('data-latex') || '');
        s.setAttribute('contenteditable', 'false');
        dest.appendChild(s);
        return;
      }
      if (!ALLOWED.has(tag)) { cleanInto(n, dest, opts); return; }
      const e = dest.ownerDocument.createElement(tag === 'DIV' ? 'P' : tag);
      const cls = Array.from(n.classList || []).filter(c => c === 'rt-code' || c === 'rt-hr');
      if (cls.length) e.className = cls.join(' ');
      const st = cleanStyle(n.getAttribute('style') || '', opts);
      if (st) e.setAttribute('style', st);
      if (tag === 'A') {
        const href = n.getAttribute('href') || '';
        if (/^https?:\/\//i.test(href)) {
          e.setAttribute('href', href); e.setAttribute('target', '_blank'); e.setAttribute('rel', 'noopener noreferrer');
        }
      }
      if (tag === 'OL') {
        const start = n.getAttribute('start');
        if (start && /^\d+$/.test(start)) e.setAttribute('start', start);
      }
      cleanInto(n, e, opts);
      dest.appendChild(e);
    });
  }

  function sanitize(html, opts) {
    const raw = String(html == null ? '' : html);
    if (!raw.trim()) return '<p><br></p>';
    let doc, root;
    try {
      doc = new DOMParser().parseFromString('<div id="rt-root">' + raw + '</div>', 'text/html');
      root = doc.getElementById('rt-root');
    } catch (e) { return '<p><br></p>'; }
    if (!root) return '<p><br></p>';
    const flat = doc.createElement('div');
    cleanInto(root, flat, opts);
    const final = doc.createElement('div');
    let run = null;
    const BLOCKS = /^(P|UL|OL|HR)$/;
    Array.from(flat.childNodes).forEach(n => {
      const isBlock = n.nodeType === 1 && BLOCKS.test(n.tagName);
      if (isBlock) {
        if (run && run.childNodes.length) final.appendChild(run);
        run = null;
        final.appendChild(n);
      } else {
        if (!run) run = doc.createElement('p');
        run.appendChild(n);
      }
    });
    if (run && run.childNodes.length) final.appendChild(run);
    if (!final.childNodes.length) final.innerHTML = '<p><br></p>';
    return final.innerHTML;
  }

  function serializeHTML(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll('.math-inline').forEach(m => {
      m.innerHTML = '';
      m.setAttribute('contenteditable', 'false');
    });
    c.querySelectorAll('[contenteditable]').forEach(n => {
      if (!(n.classList && n.classList.contains('math-inline'))) n.removeAttribute('contenteditable');
    });
    c.querySelectorAll('[data-rt-tmp]').forEach(n => n.remove());
    unwrapWikiInClone(c);
    return c.innerHTML;
  }

  function plainText(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll('.math-inline').forEach(m => {
      m.replaceWith(c.ownerDocument.createTextNode('$' + (m.getAttribute('data-latex') || '') + '$'));
    });
    unwrapWikiInClone(c);
    const walk = n => {
      if (n.nodeType === 3) return n.nodeValue;
      if (n.nodeType !== 1) return '';
      if (n.tagName === 'BR' || n.tagName === 'HR') return '';
      const inner = Array.from(n.childNodes).map(walk).join('');
      if (n.tagName === 'P' || n.tagName === 'LI') return inner + '\n';
      return inner;
    };
    let out = Array.from(c.childNodes).map(walk).join('');
    out = out.replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n+$/g, '').replace(/\n{3,}/g, '\n\n');
    return out;
  }

  function isEditorEmpty(el) {
    if (el.querySelector('.math-inline, hr, img')) return false;
    return !String(el.textContent || '').replace(/\u200b/g, '').trim();
  }

  function escHtml(t) {
    return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function plainToHTML(text) {
    const s = String(text == null ? '' : text);
    if (!s) return '<p><br></p>';
    return s.split(/\r?\n/).map(line => {
      const parts = line.split(/(\$[^$\n]+\$)/g);
      const inner = parts.map(p => {
        if (/^\$[^$]+\$$/.test(p)) {
          return '<span class="math-inline" contenteditable="false" data-latex="' + escHtml(p.slice(1, -1)) + '"></span>';
        }
        return escHtml(p);
      }).join('');
      return '<p>' + (inner || '<br>') + '</p>';
    }).join('');
  }

  function hydrateMath(el) {
    el.querySelectorAll('.math-inline').forEach(span => {
      span.contentEditable = 'false';
      const latex = span.getAttribute('data-latex') || '';
      span.innerHTML = '';
      if (window.katex) {
        try {
          window.katex.render(latex, span, { throwOnError: false, strict: 'ignore', trust: false });
        } catch (e) { span.textContent = '$' + latex + '$'; }
      } else {
        span.textContent = '$' + latex + '$';
      }
    });
  }

  // ---------------- wiki links [[目标]]（折叠为黄色可点击文字，数据仍存 [[..]] 文本） ----------------
  const WIKI_RE = /\[\[([^\[\]\n]{1,200})\]\]/g;
  function wikiLabel(raw) {
    const m = /^(note|node|block)\s*[:：]\s*(.+)$/i.exec(String(raw || '').trim());
    return m ? m[2].trim() : String(raw || '').trim();
  }
  function wikiFold(el) {
    if (!el) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    const targets = [];
    let n;
    while ((n = walker.nextNode())) {
      const v = n.nodeValue;
      if (!v || v.indexOf('[[') < 0) continue;
      const p = n.parentElement;
      if (!p) continue;
      if (p.closest && (p.closest('.math-inline') || p.closest('.skw-wlink') || p.closest('code') || p.closest('#rt-bar'))) continue;
      WIKI_RE.lastIndex = 0;
      if (WIKI_RE.test(v)) targets.push(n);
    }
    targets.forEach(tn => {
      const v = tn.nodeValue;
      const frag = document.createDocumentFragment();
      let last = 0, m;
      WIKI_RE.lastIndex = 0;
      while ((m = WIKI_RE.exec(v))) {
        if (m.index > last) frag.appendChild(document.createTextNode(v.slice(last, m.index)));
        const span = document.createElement('span');
        span.className = 'skw-wlink';
        span.setAttribute('data-wlink', m[1]);
        span.setAttribute('contenteditable', 'false');
        span.textContent = wikiLabel(m[1]);
        frag.appendChild(span);
        last = m.index + m[0].length;
      }
      if (last < v.length) frag.appendChild(document.createTextNode(v.slice(last)));
      tn.replaceWith(frag);
    });
  }
  // 输入 ]] 后立刻折叠光标前刚写好的 [[标题]]（光标留在链接后）
  function foldWikiNearCaret(el) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    if (!r.collapsed) return;
    const node = r.startContainer;
    if (!node || node.nodeType !== 3 || !el.contains(node)) return;
    const p = node.parentElement;
    if (p && p.closest && p.closest('.math-inline, .skw-wlink, code, #rt-bar')) return;
    const txt = node.nodeValue || '';
    const upto = r.startOffset;
    if (upto < 4 || txt.slice(0, upto).indexOf(']]') < 0) return;
    WIKI_RE.lastIndex = 0;
    let m, hit = null;
    while ((m = WIKI_RE.exec(txt))) {
      const end = m.index + m[0].length;
      if (end === upto) { hit = m; break; }
      if (m.index >= upto) break;
    }
    if (!hit) return;
    const raw = hit[1].trim();
    if (!raw) return;
    const doc = node.ownerDocument;
    const before = txt.slice(0, hit.index);
    const after = txt.slice(hit.index + hit[0].length);
    const frag = doc.createDocumentFragment();
    if (before) frag.appendChild(doc.createTextNode(before));
    const span = doc.createElement('span');
    span.className = 'skw-wlink';
    span.setAttribute('data-wlink', raw);
    span.setAttribute('contenteditable', 'false');
    span.textContent = wikiLabel(raw);
    frag.appendChild(span);
    let afterNode = null;
    if (after) { afterNode = doc.createTextNode(after); frag.appendChild(afterNode); }
    node.replaceWith(frag);
    try {
      const nr = doc.createRange();
      if (afterNode) nr.setStart(afterNode, 0); else nr.setStartAfter(span);
      nr.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nr);
      state.savedRange = nr.cloneRange();
    } catch (e) { /* ignore */ }
  }
  // 双击黄色链接：还原成 [[源码]] 并选中标题，改完失焦/输入 ]] 再折叠
  function revealWikiSource(span, editor) {
    if (!span || !span.parentNode) return;
    const raw = span.getAttribute('data-wlink') || span.textContent || '';
    const doc = span.ownerDocument;
    const text = doc.createTextNode('[[' + raw + ']]');
    span.replaceWith(text);
    try {
      if (editor && editor.focus) editor.focus({ preventScroll: true });
      const sel = window.getSelection();
      const r = doc.createRange();
      r.setStart(text, 2);
      r.setEnd(text, 2 + raw.length);
      sel.removeAllRanges();
      sel.addRange(r);
      state.savedRange = r.cloneRange();
    } catch (e) { /* ignore */ }
  }
  function unwrapWikiInClone(c) {
    c.querySelectorAll('.skw-wlink').forEach(s => {
      const raw = s.getAttribute('data-wlink') || s.textContent || '';
      s.replaceWith(c.ownerDocument.createTextNode('[[' + raw + ']]'));
    });
  }
  function makeWikiLink(range, raw) {
    if (!range || range.collapsed) return false;
    const sc = range.startContainer;
    const host = sc.nodeType === 1 ? sc : sc.parentElement;
    const ed = host && host.closest ? host.closest('.rt-editor') : null;
    if (!ed || !ed._rt) return false;
    const span = document.createElement('span');
    span.className = 'skw-wlink';
    span.setAttribute('data-wlink', raw);
    span.setAttribute('contenteditable', 'false');
    span.textContent = wikiLabel(raw);
    try { range.deleteContents(); range.insertNode(span); } catch (e) { return false; }
    try {
      const r2 = document.createRange();
      r2.setStartAfter(span); r2.collapse(true);
      const sel = window.getSelection();
      sel.removeAllRanges(); sel.addRange(r2);
    } catch (e) { /* ignore */ }
    const rt = ed._rt;
    rt.block.html = serializeHTML(ed);
    rt.block.text = plainText(ed);
    ed.classList.toggle('is-empty', isEditorEmpty(ed));
    if (rt.onChange) rt.onChange();
    historyPush(ed, 'cmd');
    try { updateStates(); } catch (e) { /* ignore */ }
    return true;
  }
  function openWikiLink(raw) {
    const q = String(raw == null ? '' : raw).trim();
    if (!q) return false;
    // 统一解析 / 自动创建目标：SKW.Backlinks.openTarget（backlinks.js）是唯一跳转入口
    if (SKW.Backlinks && typeof SKW.Backlinks.openTarget === 'function') {
      try { return SKW.Backlinks.openTarget(q); } catch (e) { /* fall through to legacy */ }
    }
    let kind = null, query = q;
    const m = /^(note|node|block)\s*[:：]\s*(.+)$/i.exec(q);
    if (m) { kind = m[1].toLowerCase(); query = m[2].trim(); }
    const st = (SKW.Store && SKW.Store.state) || {};
    const activePocketId = st.activePocketId || null;
    const pockets = Array.isArray(st.pockets) ? st.pockets.filter(p => p && p.id) : [];
    const datas = [];
    pockets.forEach(p => {
      if (p.id === activePocketId) datas.push({ id: p.id, vault: st.vault || { items: [] }, workspaces: st.workspaces || [] });
      else if (p.snap) datas.push({ id: p.id, vault: p.snap.vault || { items: [] }, workspaces: p.snap.workspaces || [] });
    });
    if (!datas.length) datas.push({ id: null, vault: st.vault || { items: [] }, workspaces: st.workspaces || [] });
    const low = query.toLowerCase();
    let hit = null;
    for (const pk of datas) {
      if (!hit && (!kind || kind === 'node')) {
        for (const ws of (pk.workspaces || [])) {
          for (const n of (ws.nodes || [])) {
            if (!n || !n.id) continue;
            if (n.id === query || String(n.title || '').trim().toLowerCase() === low) {
              hit = { kind: 'node', pocketId: pk.id, wsId: ws.id, nodeId: n.id }; break;
            }
          }
          if (hit) break;
        }
      }
      if (!hit && (!kind || kind === 'note')) {
        for (const it of (pk.vault.items || [])) {
          if (!it || !(it.kind === 'note' || it.kind === 'project')) continue;
          if (it.id === query || String(it.name || '').trim().toLowerCase() === low) {
            hit = { kind: 'note', pocketId: pk.id, itemId: it.id, nodeId: it.nodeId || null };
            break;
          }
        }
      }
      if (!hit && (!kind || kind === 'block')) {
        for (const ws of (pk.workspaces || [])) {
          for (const n of (ws.nodes || [])) {
            if (!n || !Array.isArray(n.doc_blocks)) continue;
            if (n.doc_blocks.some(b => b && b.id === query)) {
              hit = { kind: 'block', pocketId: pk.id, wsId: ws.id, nodeId: n.id, blockId: query, itemId: null, docWsId: null }; break;
            }
          }
          if (hit) break;
          const doc = ws.doc || {};
          if ((doc.doc_blocks || []).some(b => b && b.id === query)) {
            hit = { kind: 'block', pocketId: pk.id, wsId: ws.id, nodeId: null, blockId: query, docWsId: ws.id, itemId: null }; break;
          }
        }
      }
      if (hit) break;
    }
    if (!hit) {
      if (SKW.app && SKW.app.toast) { try { SKW.app.toast('未找到链接目标：' + query); } catch (e) { /* ignore */ } }
      return false;
    }
    if (SKW.GlobalSearch && SKW.GlobalSearch.navigate) {
      try { SKW.GlobalSearch.navigate(hit); return true; } catch (e) { /* ignore */ }
    }
    return false;
  }

  function normalizeInitial(el) {
    const BLOCK = /^(P|DIV|UL|OL|HR)$/;
    let hasBlock = false;
    Array.from(el.children).forEach(c => { if (BLOCK.test(c.tagName)) hasBlock = true; });
    if (hasBlock) {
      Array.from(el.children).forEach(c => { if (c.tagName === 'DIV') renameToP(c); });
      return;
    }
    const html = (el.innerHTML || '').trim();
    el.innerHTML = html ? '<p>' + html + '</p>' : '<p><br></p>';
  }

  function renameToP(div) {
    const p = document.createElement('p');
    Array.from(div.attributes).forEach(a => p.setAttribute(a.name, a.value));
    while (div.firstChild) p.appendChild(div.firstChild);
    div.replaceWith(p);
    return p;
  }

  // ---------------- selection helpers ----------------
  function leafOf(el, node) {
    if (!node || node === el) return null;
    let n = node.nodeType === 1 ? node : node.parentNode;
    while (n && n !== el) {
      if (n.nodeType === 1) {
        if (n.tagName === 'LI') return n;
        if ((n.tagName === 'P' || n.tagName === 'DIV') && n.parentNode === el) return n;
      }
      n = n.parentNode;
    }
    return null;
  }

  function leafAt(el, node, offset) {
    if (!el) return null;
    if (node === el) {
      const kids = Array.from(el.children).filter(k => /^(P|DIV|UL|OL|HR)$/.test(k.tagName));
      if (!kids.length) return null;
      let idx = Math.max(0, Math.min(Number(offset) || 0, kids.length));
      let k = kids[Math.min(idx, kids.length - 1)];
      if (!k) return null;
      if (k.tagName === 'UL' || k.tagName === 'OL') return k.querySelector('li') || k;
      return k;
    }
    if (node.nodeType === 1 && (node.tagName === 'UL' || node.tagName === 'OL') && node.parentNode === el) {
      const lis = Array.from(node.children).filter(c => c.tagName === 'LI');
      if (!lis.length) return node;
      const i = Math.max(0, Math.min(Number(offset) || 0, lis.length - 1));
      return lis[i];
    }
    return leafOf(el, node) || (function () {
      const host = node.nodeType === 1 ? node : node.parentElement;
      const li = host && host.closest ? host.closest('li') : null;
      if (li && el.contains(li)) return li;
      const p = host && host.closest ? host.closest('p,div') : null;
      if (p && p.parentNode === el) return p;
      return null;
    })();
  }

  function affectedLeaves(el, range) {
    let leaves = Array.from(el.querySelectorAll(':scope > p, :scope > div, :scope > ul > li, :scope > ol > li'));
    if (!leaves.length) return [el];
    leaves.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1);
    if (!range) return leaves;
    let sLeaf = null, eLeaf = null;
    try {
      sLeaf = leafAt(el, range.startContainer, range.startOffset);
      eLeaf = leafAt(el, range.endContainer, range.endOffset);
    } catch (e) { return leaves; }
    if (!sLeaf && !eLeaf) return range.collapsed ? [leaves[0]] : leaves;
    const a = sLeaf || eLeaf, b = eLeaf || sLeaf;
    if (a === b) return [a];
    const ia = leaves.indexOf(a), ib = leaves.indexOf(b);
    if (ia < 0 || ib < 0) return leaves;
    return leaves.slice(Math.min(ia, ib), Math.max(ia, ib) + 1);
  }

  function getEditorRange() {
    const el = state.editor;
    if (!el) return null;
    const sel = window.getSelection();
    if (sel && sel.rangeCount) {
      const r = sel.getRangeAt(0);
      if (el.contains(r.commonAncestorContainer)) return r;
    }
    if (state.savedRange && el.contains(state.savedRange.commonAncestorContainer)) return state.savedRange;
    return null;
  }

  function focusEditor() {
    const el = state.editor;
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    if (state.savedRange && el.contains(state.savedRange.commonAncestorContainer)) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(state.savedRange);
    }
  }

  function syncSavedRange() {
    const el = state.editor;
    if (!el) return;
    const sel = window.getSelection();
    if (sel && sel.rangeCount) {
      const r = sel.getRangeAt(0);
      if (el.contains(r.commonAncestorContainer)) state.savedRange = r.cloneRange();
    }
  }

  function withEditorRange(fn) {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    const r = getEditorRange();
    if (!r) return;
    fn(el, r);
  }

  function inlineNodesInRange(el, r) {
    const out = [];
    el.querySelectorAll('span,font,code,mark,a,b,strong,i,em,u,s,strike').forEach(n => {
      if (!el.contains(n)) return;
      if (r.collapsed) {
        if (n.contains(r.startContainer)) out.push(n);
      } else {
        try { if (r.intersectsNode(n)) out.push(n); } catch (e) { /* ignore */ }
      }
    });
    return out;
  }

  function unwrapNode(n) {
    if (!n || !n.parentNode) return;
    const p = n.parentNode;
    while (n.firstChild) p.insertBefore(n.firstChild, n);
    p.removeChild(n);
  }

  function closestByStyle(node, prop, root) {
    let n = node && node.nodeType === 1 ? node : (node && node.parentElement);
    while (n && n !== root) {
      if (/^(SPAN|FONT|CODE|MARK)$/.test(n.tagName) && n.style && n.style[prop]) return n;
      n = n.parentElement;
    }
    return null;
  }

  function closestTag(node, tag, root) {
    let n = node && node.nodeType === 1 ? node : (node && node.parentElement);
    while (n && n !== root) {
      if (n.tagName === tag) return n;
      n = n.parentElement;
    }
    return null;
  }

  // ---------------- history ----------------
  function historyReset(el) {
    const rt = el._rt;
    rt.stack = [serializeHTML(el)];
    rt.idx = 0;
    rt.lastType = '';
    rt.lastTime = 0;
    updateHistoryButtons();
  }

  function historyPush(el, type) {
    const rt = el._rt;
    if (!rt) return;
    const html = serializeHTML(el);
    const now = Date.now();
    if (rt.idx >= 0 && rt.stack[rt.idx] === html) return;
    if (type === 'type' && rt.idx > 0 && rt.lastType === 'type' && now - rt.lastTime < 650) {
      rt.stack[rt.idx] = html;
      rt.lastTime = now;
      return;
    }
    rt.stack = rt.stack.slice(0, rt.idx + 1);
    rt.stack.push(html);
    if (rt.stack.length > 120) rt.stack.shift();
    rt.idx = rt.stack.length - 1;
    rt.lastType = type || 'cmd';
    rt.lastTime = now;
    updateHistoryButtons();
  }

  function updateHistoryButtons() {
    const rt = state.editor && state.editor._rt;
    if (state.btns.undo) state.btns.undo.disabled = !rt || rt.idx <= 0;
    if (state.btns.redo) state.btns.redo.disabled = !rt || rt.idx >= rt.stack.length - 1;
  }

  function applyState(el, html) {
    const rt = el._rt;
    if (!rt) return;
    el.innerHTML = sanitize(html);
    hydrateMath(el);
    el.classList.toggle('is-empty', isEditorEmpty(el));
    rt.block.html = html;
    rt.block.text = plainText(el);
    if (rt.onChange) rt.onChange();
    const sel = window.getSelection();
    try {
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
      state.savedRange = r.cloneRange();
    } catch (e) { /* ignore */ }
    updateStates();
    updateHistoryButtons();
    positionBar();
  }

  function cmdUndo() {
    const el = state.editor;
    const rt = el && el._rt;
    if (!rt || rt.idx <= 0) return;
    rt.idx--;
    rt.lastType = '';
    applyState(el, rt.stack[rt.idx]);
  }

  function cmdRedo() {
    const el = state.editor;
    const rt = el && el._rt;
    if (!rt || rt.idx >= rt.stack.length - 1) return;
    rt.idx++;
    rt.lastType = '';
    applyState(el, rt.stack[rt.idx]);
  }

  // ---------------- commit ----------------
  function commit(el, type) {
    const rt = el && el._rt;
    if (!rt) return;
    syncSavedRange();
    rt.block.html = serializeHTML(el);
    rt.block.text = plainText(el);
    el.classList.toggle('is-empty', isEditorEmpty(el));
    if (rt.onChange) rt.onChange();
    historyPush(el, type || 'cmd');
    updateStates();
    if (type !== 'type') positionBar();
  }

  // ---------------- commands ----------------
  function cmdSimple(cmd) {
    withEditorRange(el => {
      try {
        document.execCommand('styleWithCSS', false, true);
        document.execCommand(cmd, false, null);
      } catch (e) { /* ignore */ }
      commit(el, 'cmd');
    });
  }

  function cmdAlign(val) {
    withEditorRange((el, r) => {
      affectedLeaves(el, r).forEach(l => {
        if (val === 'left') l.style.removeProperty('text-align');
        else l.style.textAlign = val;
      });
      commit(el, 'cmd');
    });
  }

  function cmdIndent(delta) {
    withEditorRange((el, r) => {
      affectedLeaves(el, r).forEach(l => {
        const cur = parseFloat(l.style.marginLeft) || 0;
        const next = Math.max(0, Math.min(240, cur + delta));
        if (next === 0) l.style.removeProperty('margin-left');
        else l.style.marginLeft = next + 'px';
      });
      commit(el, 'cmd');
    });
  }

  function cmdLineHeight(val) {
    withEditorRange((el, r) => {
      affectedLeaves(el, r).forEach(l => {
        if (val) l.style.lineHeight = val;
        else l.style.removeProperty('line-height');
      });
      commit(el, 'cmd');
    });
  }

  function cmdSpacing(side, px) {
    withEditorRange((el, r) => {
      const prop = side === 'before' ? 'marginTop' : 'marginBottom';
      const n = Number(px) || 0;
      affectedLeaves(el, r).forEach(l => {
        if (n > 0) l.style[prop] = n + 'px';
        else l.style.removeProperty(side === 'before' ? 'margin-top' : 'margin-bottom');
      });
      commit(el, 'cmd');
    });
  }

  function cmdBorder(kind) {
    withEditorRange((el, r) => {
      affectedLeaves(el, r).forEach(l => {
        ['border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius', 'padding', 'padding-top', 'padding-bottom', 'padding-left']
          .forEach(p => l.style.removeProperty(p));
        if (kind === 'box') {
          l.style.border = '1px solid var(--border-strong)';
          l.style.borderRadius = '6px';
          l.style.padding = '6px 10px';
        } else if (kind === 'top') {
          l.style.borderTop = '1.5px solid var(--border-strong)';
          l.style.paddingTop = '6px';
        } else if (kind === 'bottom') {
          l.style.borderBottom = '1.5px solid var(--border-strong)';
          l.style.paddingBottom = '6px';
        } else if (kind === 'left') {
          l.style.borderLeft = '3px solid var(--accent)';
          l.style.paddingLeft = '10px';
        }
        if (l.style.backgroundColor && !l.style.padding) l.style.padding = '4px 8px';
        if (!l.getAttribute('style')) l.removeAttribute('style');
      });
      commit(el, 'cmd');
    });
  }

  function cmdCharBorder() {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    const r = getEditorRange();
    if (!r) return;
    if (r.collapsed) {
      if (SKW.app && SKW.app.toast) SKW.app.toast('请先选中要加字符边框的文字');
      return;
    }
    const host = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement;
    const exist = closestByStyle(host, 'border', el);
    if (exist) {
      exist.style.removeProperty('border');
      exist.style.removeProperty('border-radius');
      exist.style.removeProperty('padding');
      if (!exist.getAttribute('style')) unwrapNode(exist);
      commit(el, 'cmd');
      return;
    }
    const span = document.createElement('span');
    const frag = r.extractContents();
    span.appendChild(frag);
    span.style.border = '1px solid currentColor';
    span.style.borderRadius = '3px';
    span.style.padding = '0 2px';
    r.insertNode(span);
    try {
      const nr = document.createRange();
      nr.selectNodeContents(span);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(nr);
    } catch (e) { /* ignore */ }
    commit(el, 'cmd');
  }

  function cmdShade(color) {
    withEditorRange((el, r) => {
      affectedLeaves(el, r).forEach(l => {
        if (color) {
          l.style.backgroundColor = color;
          if (!l.style.padding) l.style.padding = '4px 8px';
          if (!l.style.borderRadius) l.style.borderRadius = '6px';
        } else {
          l.style.removeProperty('background-color');
          if (!l.style.border && !l.style.borderTop && !l.style.borderBottom && !l.style.borderLeft) {
            l.style.removeProperty('padding');
            l.style.removeProperty('border-radius');
          }
        }
        if (!l.getAttribute('style')) l.removeAttribute('style');
      });
      commit(el, 'cmd');
    });
  }

  function cmdColumn(val) {
    withEditorRange((el, r) => {
      affectedLeaves(el, r).forEach(l => {
        if (val === '2') { l.style.columnCount = '2'; l.style.columnGap = '24px'; }
        else { l.style.removeProperty('column-count'); l.style.removeProperty('column-gap'); }
      });
      commit(el, 'cmd');
    });
  }

  function cmdDirection(val) {
    withEditorRange((el, r) => {
      affectedLeaves(el, r).forEach(l => {
        l.style.removeProperty('writing-mode');
        l.style.removeProperty('text-orientation');
        l.style.removeProperty('height');
        l.style.removeProperty('direction');
        if (val === 'vertical') {
          l.style.writingMode = 'vertical-rl';
          l.style.textOrientation = 'upright';
          l.style.height = '220px';
        } else if (val === 'rtl') {
          l.style.direction = 'rtl';
        } else if (val === 'ltr') {
          l.style.direction = 'ltr';
        }
        if (!l.getAttribute('style')) l.removeAttribute('style');
      });
      commit(el, 'cmd');
    });
  }

  function cmdLetterSpacing(val) {
    withEditorRange((el, r) => {
      affectedLeaves(el, r).forEach(l => {
        if (val) l.style.letterSpacing = val;
        else l.style.removeProperty('letter-spacing');
      });
      commit(el, 'cmd');
    });
  }

  function cmdList(tag) {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    const r = getEditorRange();
    if (!r) return;
    const blocks = topBlocksOf(el, r).filter(b => b.tagName !== 'HR');
    if (!blocks.length) return;
    const tagName = tag.toUpperCase();
    const leaves = affectedLeaves(el, r);
    const inListLeaves = leaves.filter(l => l.tagName === 'LI' && l.parentNode && l.parentNode.tagName === tagName);
    const allLists = blocks.every(b => b.tagName === 'UL' || b.tagName === 'OL');
    if (inListLeaves.length === leaves.length && allLists) {
      let firstP = null, lastP = null;
      blocks.forEach(list => {
        const lis = Array.from(list.children).filter(c => c.tagName === 'LI');
        lis.forEach(li => {
          const p = document.createElement('p');
          if (li.getAttribute('style')) p.style.cssText = li.style.cssText;
          while (li.firstChild) p.appendChild(li.firstChild);
          list.parentNode.insertBefore(p, list);
          if (!firstP) firstP = p;
          lastP = p;
        });
        list.remove();
      });
      if (firstP) selectRangeAcross(firstP, lastP);
      commit(el, 'cmd');
      return;
    }
    const list = document.createElement(tagName.toLowerCase());
    blocks.forEach(b => {
      if (b.tagName === 'P' || b.tagName === 'DIV') {
        const li = document.createElement('li');
        if (b.getAttribute('style')) li.style.cssText = b.style.cssText;
        while (b.firstChild) li.appendChild(b.firstChild);
        if (!li.firstChild) li.appendChild(document.createElement('br'));
        list.appendChild(li);
      } else if (b.tagName === 'UL' || b.tagName === 'OL') {
        Array.from(b.children).forEach(li => {
          if (li.tagName !== 'LI') return;
          const nli = document.createElement('li');
          if (li.getAttribute('style')) nli.style.cssText = li.style.cssText;
          while (li.firstChild) nli.appendChild(li.firstChild);
          list.appendChild(nli);
        });
      }
    });
    blocks[0].parentNode.insertBefore(list, blocks[0]);
    blocks.forEach(b => b.remove());
    try {
      const nr = document.createRange();
      nr.selectNodeContents(list);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(nr);
      state.savedRange = nr.cloneRange();
    } catch (e) { /* ignore */ }
    commit(el, 'cmd');
  }

  function topBlocksOf(el, r) {
    const kids = Array.from(el.children).filter(k => /^(P|DIV|UL|OL|HR)$/.test(k.tagName));
    if (!kids.length) return [];
    if (!r) return kids;
    const topOf = leaf => {
      if (!leaf || leaf === el) return null;
      let n = leaf;
      while (n && n.parentNode !== el) n = n.parentNode;
      return n;
    };
    let a = topOf(leafAt(el, r.startContainer, r.startOffset));
    let b = topOf(leafAt(el, r.endContainer, r.endOffset));
    if (!a && !b) return r.collapsed ? [kids[0]] : kids;
    a = a || b; b = b || a;
    const ia = kids.indexOf(a), ib = kids.indexOf(b);
    if (ia < 0 || ib < 0) return kids;
    return kids.slice(Math.min(ia, ib), Math.max(ia, ib) + 1);
  }

  function selectRangeAcross(firstEl, lastEl) {
    try {
      const nr = document.createRange();
      nr.setStart(firstEl, 0);
      nr.setEnd(lastEl, lastEl.childNodes.length);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(nr);
      state.savedRange = nr.cloneRange();
    } catch (e) { /* ignore */ }
  }

  function cmdListStyle(val) {
    withEditorRange((el, r) => {
      affectedLeaves(el, r).forEach(l => {
        const ol = l.closest ? l.closest('ol') : null;
        if (ol && el.contains(ol)) {
          if (!val || val === 'decimal') ol.style.removeProperty('list-style-type');
          else ol.style.listStyleType = val;
        }
      });
      commit(el, 'cmd');
    });
  }

  // ---------------- 项目符号库 / 编号库 / 列表级别 ----------------
  function listsOfLeaves(el, r) {
    const out = [];
    affectedLeaves(el, r).forEach(l => {
      if (l && l.tagName === 'LI' && l.parentNode && (l.parentNode.tagName === 'UL' || l.parentNode.tagName === 'OL') && el.contains(l.parentNode)) {
        if (out.indexOf(l.parentNode) < 0) out.push(l.parentNode);
      }
    });
    return out;
  }

  function applyListStyle(list, style) {
    if (!style) list.style.removeProperty('list-style-type');
    else list.style.listStyleType = style;
    if (!list.getAttribute('style')) list.removeAttribute('style');
  }

  function unwrapListToP(list) {
    let first = null, last = null;
    Array.from(list.children).filter(c => c.tagName === 'LI').forEach(li => {
      const p = document.createElement('p');
      if (li.getAttribute('style')) p.style.cssText = li.style.cssText;
      while (li.firstChild) p.appendChild(li.firstChild);
      if (!p.firstChild) p.appendChild(document.createElement('br'));
      list.parentNode.insertBefore(p, list);
      if (!first) first = p;
      last = p;
    });
    list.remove();
    return [first, last];
  }

  // tag: 'UL' | 'OL'；style: 具体 list-style-type 值 或 'none'（解除列表，回到普通段落）
  function cmdListFormat(tag, style) {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    let r = getEditorRange();
    if (!r) return;
    const tagName = String(tag || 'UL').toUpperCase();
    if (style === 'none') {
      const lists = listsOfLeaves(el, r);
      if (!lists.length) return;
      let f = null, l = null;
      lists.forEach(list => {
        const res = unwrapListToP(list);
        if (res[0] && !f) f = res[0];
        if (res[1]) l = res[1];
      });
      if (f && l) selectRangeAcross(f, l);
      commit(el, 'cmd');
      return;
    }
    const inType = listsOfLeaves(el, r).some(l => l.tagName === tagName);
    if (!inType) {
      cmdList(tagName);
      r = getEditorRange();
      if (!r) return;
    }
    const lists = listsOfLeaves(el, r);
    if (!lists.length) return;
    lists.forEach(list => applyListStyle(list, style || ''));
    commit(el, 'cmd');
  }

  // 重新从 1 开始：光标所在项成为新列表的第一项（首项则直接 start=1）
  function cmdListRestart() {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    const r = getEditorRange();
    if (!r) return;
    const leaf = leafAt(el, r.startContainer, r.startOffset);
    if (!leaf || leaf.tagName !== 'LI' || !leaf.parentNode || leaf.parentNode.tagName !== 'OL') {
      if (SKW.app && SKW.app.toast) SKW.app.toast(i18nT('请先把光标放进有序列表项'));
      return;
    }
    const ol = leaf.parentNode;
    const items = Array.from(ol.children).filter(c => c.tagName === 'LI');
    const idx = items.indexOf(leaf);
    if (idx <= 0) {
      ol.setAttribute('start', '1');
    } else {
      const nol = document.createElement('ol');
      if (ol.getAttribute('style')) nol.style.cssText = ol.style.cssText;
      nol.setAttribute('start', '1');
      items.slice(idx).forEach(it => nol.appendChild(it));
      ol.after(nol);
    }
    commit(el, 'cmd');
  }

  // 列表级别：delta>0 降级（缩进成上一项的子列表），delta<0 升级（回到上一级）
  function cmdListLevel(delta) {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    const r = getEditorRange();
    if (!r) return;
    const leaf = leafAt(el, r.startContainer, r.startOffset);
    if (!leaf || leaf.tagName !== 'LI') {
      if (SKW.app && SKW.app.toast) SKW.app.toast(i18nT('请先把光标放进列表项'));
      return;
    }
    let li = leaf;
    if (delta > 0) {
      const list = li.parentNode;
      const prev = li.previousElementSibling;
      if (!prev || prev.tagName !== 'LI') {
        if (SKW.app && SKW.app.toast) SKW.app.toast(i18nT('已是第一项，无法再降级'));
        return;
      }
      let sub = prev.lastElementChild;
      if (!sub || !/^(UL|OL)$/.test(sub.tagName)) {
        sub = document.createElement(list.tagName.toLowerCase());
        const lst = list.style.listStyleType;
        if (lst) sub.style.listStyleType = lst;
        prev.appendChild(sub);
      }
      li.style.removeProperty('margin-left');
      sub.appendChild(li);
    } else {
      const list = li.parentNode;
      const parentLi = list.parentNode;
      if (!parentLi || parentLi.tagName !== 'LI') {
        if (SKW.app && SKW.app.toast) SKW.app.toast(i18nT('已在第一级，无法再升级'));
        return;
      }
      const parentList = parentLi.parentNode;
      li.style.removeProperty('margin-left');
      parentList.insertBefore(li, parentLi.nextSibling);
      if (!list.children.length) list.remove();
    }
    try {
      const nr = document.createRange();
      nr.selectNodeContents(li);
      nr.collapse(false);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(nr);
      state.savedRange = nr.cloneRange();
    } catch (e) { /* ignore */ }
    commit(el, 'cmd');
  }

  // 多级列表：按嵌套深度套 1. → a. → i.（没有列表则先转有序列表）
  function cmdMultiLevel() {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    let r = getEditorRange();
    if (!r) return;
    if (!listsOfLeaves(el, r).length) {
      cmdList('OL');
      r = getEditorRange();
      if (!r) return;
    }
    const modes = ['decimal', 'lower-alpha', 'lower-roman'];
    const visit = (list, depth) => {
      if (list.tagName === 'OL') applyListStyle(list, modes[Math.min(depth, modes.length - 1)]);
      Array.from(list.children).filter(c => c.tagName === 'LI').forEach(li => {
        Array.from(li.children).filter(c => c.tagName === 'UL' || c.tagName === 'OL').forEach(sub => visit(sub, depth + 1));
      });
    };
    listsOfLeaves(el, r).forEach(list => {
      let top = list;
      while (top.parentNode && top.parentNode.tagName === 'LI') top = top.parentNode.parentNode;
      if (top && top.tagName === 'OL') visit(top, 0);
    });
    commit(el, 'cmd');
  }

  // ---------------- 大小写 / 小型大写 / 字符缩放 ----------------
  function findCaseSpan(node, root) {
    let n = node && node.nodeType === 1 ? node : (node && node.parentElement);
    while (n && n !== root) {
      if (n.tagName === 'SPAN' && n.style) {
        const tt = n.style.textTransform;
        const fv = n.style.getPropertyValue('font-variant-caps') || n.style.fontVariantCaps || n.style.getPropertyValue('font-variant');
        if (tt || fv) return n;
      }
      n = n.parentElement;
    }
    return null;
  }

  function clearCaseStyle(span) {
    if (!span || !span.style) return;
    span.style.removeProperty('text-transform');
    span.style.removeProperty('font-variant-caps');
    span.style.removeProperty('font-variant');
    if (!span.getAttribute('style') && (span.tagName === 'SPAN')) unwrapNode(span);
  }

  function cmdTextCase(val) {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    const r = getEditorRange();
    if (!r) return;
    const host = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement;
    const exist = findCaseSpan(host, el);
    const cur = exist ? (exist.style.textTransform || 'small-caps') : '';
    if (val && exist && cur === val) { clearCaseStyle(exist); commit(el, 'cmd'); return; }
    if (exist) clearCaseStyle(exist);
    if (!val) { commit(el, 'cmd'); return; }
    let span;
    if (r.collapsed) {
      span = document.createElement('span');
      span.appendChild(document.createTextNode('\u200b'));
      r.insertNode(span);
      try {
        const nr = document.createRange();
        nr.setStart(span.firstChild, 1);
        nr.collapse(true);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(nr);
        state.savedRange = nr.cloneRange();
      } catch (e) { /* ignore */ }
    } else {
      span = document.createElement('span');
      const frag = r.extractContents();
      span.appendChild(frag);
      r.insertNode(span);
      try {
        const nr = document.createRange();
        nr.selectNodeContents(span);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(nr);
        state.savedRange = nr.cloneRange();
      } catch (e) { /* ignore */ }
    }
    if (val === 'small-caps') {
      span.style.fontVariantCaps = 'small-caps';
      span.style.setProperty('font-variant', 'small-caps');
    } else {
      span.style.textTransform = val;
    }
    commit(el, 'cmd');
  }

  function cmdTextScale(val) {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    const r = getEditorRange();
    if (!r) return;
    inlineNodesInRange(el, r).forEach(n => {
      if (!n.parentNode) return;
      if (/^(SPAN|FONT)$/.test(n.tagName) && n.style && n.style.zoom) {
        n.style.removeProperty('zoom');
        if (!n.getAttribute('style') && !n.getAttribute('size') && !n.getAttribute('face') && !n.getAttribute('color')) unwrapNode(n);
      }
    });
    const pct = Number(val);
    if (!pct || pct === 100) { commit(el, 'cmd'); return; }
    if (r.collapsed) {
      if (SKW.app && SKW.app.toast) SKW.app.toast(i18nT('请先选中要缩放的文字'));
      commit(el, 'cmd');
      return;
    }
    const span = document.createElement('span');
    span.style.zoom = String(pct / 100);
    const frag = r.extractContents();
    span.appendChild(frag);
    r.insertNode(span);
    try {
      const nr = document.createRange();
      nr.selectNodeContents(span);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(nr);
      state.savedRange = nr.cloneRange();
    } catch (e) { /* ignore */ }
    commit(el, 'cmd');
  }

  function cmdFontFamily(key) {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    const r = getEditorRange();
    if (!r) return;
    if (key && FONT_CSS[key]) {
      try {
        document.execCommand('styleWithCSS', false, true);
        document.execCommand('fontName', false, FONT_CSS[key]);
      } catch (e) { /* ignore */ }
      commit(el, 'cmd');
      return;
    }
    inlineNodesInRange(el, r).forEach(n => {
      if (!n.parentNode) return;
      if (n.tagName === 'FONT') n.removeAttribute('face');
      if (n.style && n.style.fontFamily) n.style.removeProperty('font-family');
      if (!n.getAttribute('style') && !n.getAttribute('size') && !n.getAttribute('face')) {
        if (n.tagName === 'SPAN' || n.tagName === 'FONT') unwrapNode(n);
      }
    });
    commit(el, 'cmd');
  }

  function applyFontSizePx(el, px) {
    px = Math.max(8, Math.min(96, Number(px) || 14));
    try {
      document.execCommand('styleWithCSS', false, false);
      document.execCommand('fontSize', false, '7');
      document.execCommand('styleWithCSS', false, true);
    } catch (e) { /* ignore */ }
    let found = el.querySelectorAll('font[size="7"]');
    found.forEach(f => {
      f.removeAttribute('size');
      f.style.fontSize = px + 'px';
    });
    if (!found.length) {
      // 兜底：有些内核用 span 代替 font，直接把刚生成的 span 改字号
      const spans = el.querySelectorAll('span[style*="font-size"]');
      if (spans.length) spans[spans.length - 1].style.fontSize = px + 'px';
    }
  }

  function cmdFontSize(px) {
    withEditorRange(el => {
      applyFontSizePx(el, px);
      commit(el, 'cmd');
    });
  }

  function cmdColor(hex) {
    withEditorRange((el, r) => {
      if (hex) {
        try {
          document.execCommand('styleWithCSS', false, true);
          document.execCommand('foreColor', false, hex);
        } catch (e) { /* ignore */ }
      } else {
        inlineNodesInRange(el, r).forEach(n => {
          if (!n.parentNode) return;
          if (n.tagName === 'FONT') n.removeAttribute('color');
          if (n.style && n.style.color) n.style.removeProperty('color');
          if (!n.getAttribute('style') && !n.getAttribute('size') && !n.getAttribute('face') && !n.getAttribute('color')) {
            if (n.tagName === 'SPAN' || n.tagName === 'FONT') unwrapNode(n);
          }
        });
      }
      commit(el, 'cmd');
    });
  }

  function cmdHighlight(hex) {
    withEditorRange((el, r) => {
      if (hex) {
        try {
          document.execCommand('styleWithCSS', false, true);
          let ok = false;
          try { ok = document.execCommand('hiliteColor', false, hex); } catch (e) { ok = false; }
          if (!ok) document.execCommand('backColor', false, hex);
        } catch (e) { /* ignore */ }
      } else {
        inlineNodesInRange(el, r).forEach(n => {
          if (!n.parentNode) return;
          if (n.tagName === 'FONT') n.removeAttribute('bgcolor');
          if (n.style && n.style.backgroundColor) n.style.removeProperty('background-color');
          if (!n.getAttribute('style') && !n.getAttribute('size') && !n.getAttribute('face') && !n.getAttribute('color')) {
            if (n.tagName === 'SPAN' || n.tagName === 'FONT') unwrapNode(n);
          }
        });
      }
      commit(el, 'cmd');
    });
  }

  // ---------------- 格式预设（保存当前格式 → 一键套用 / 删除，localStorage 持久化） ----------------
  function fontKeyOf(fam) {
    const s = String(fam || '').toLowerCase();
    if (/consol|cascadia|jetbrains|courier|monospace/.test(s)) return 'mono';
    if (/^\s*inter\b/.test(s)) return 'inter';
    if (/georgia|times new roman|songti|simsun|\bserif\b/.test(s) && !/sans-serif|segoe|yahei|pingfang|system-ui/.test(s)) return 'serif';
    return 'sans';
  }
  function rgbToHex(c) {
    const s = String(c || '').trim();
    const m = s.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if (!m) return /^#[0-9a-f]{3,8}$/i.test(s) ? s.toUpperCase() : '';
    const h = n => ('0' + Math.min(255, parseInt(n, 10)).toString(16)).slice(-2);
    return ('#' + h(m[1]) + h(m[2]) + h(m[3])).toUpperCase();
  }
  function loadPresets() {
    try {
      const raw = localStorage.getItem(PRESET_LS);
      const arr = raw ? JSON.parse(raw) : [];
      state.presets = Array.isArray(arr) ? arr.filter(p => p && p.id && p.name && p.fmt && typeof p.fmt === 'object') : [];
    } catch (e) { state.presets = []; }
    try { state.activePresetId = localStorage.getItem(ACTIVE_PRESET_LS) || ''; } catch (e) { state.activePresetId = ''; }
    if (!activePresetObj()) state.activePresetId = (state.presets[0] && state.presets[0].id) || '';
  }
  // 当前生效的写作格式预设：记住的 id 失效时回退到第一个保存的预设
  function activePresetObj() {
    const list = state.presets || [];
    if (!list.length) return null;
    return list.find(x => x.id === state.activePresetId) || list[0];
  }
  function setActivePresetId(id) {
    state.activePresetId = id || '';
    try { localStorage.setItem(ACTIVE_PRESET_LS, state.activePresetId); } catch (e) { /* ignore */ }
    renderPresetChips();
  }
  function persistPresets() {
    try { localStorage.setItem(PRESET_LS, JSON.stringify(state.presets)); } catch (e) { /* ignore */ }
  }
  function nextPresetName() {
    const names = {};
    (state.presets || []).forEach(p => { names[p.name] = 1; });
    let n = 1;
    while (names['格式' + n]) n++;
    return '格式' + n;
  }
  function clearInlineProp(el, r, prop) {
    inlineNodesInRange(el, r).forEach(n => {
      if (!n.parentNode) return;
      if (prop === 'color') {
        if (n.tagName === 'FONT') n.removeAttribute('color');
        if (n.style && n.style.color) n.style.removeProperty('color');
      } else {
        if (n.tagName === 'FONT') n.removeAttribute('bgcolor');
        if (n.style && n.style.backgroundColor) n.style.removeProperty('background-color');
      }
      if (!n.getAttribute('style') && !n.getAttribute('size') && !n.getAttribute('face') && !n.getAttribute('color') && !n.getAttribute('bgcolor')) {
        if (n.tagName === 'SPAN' || n.tagName === 'FONT') unwrapNode(n);
      }
    });
  }
  // 从当前选区起点抓取真实生效的格式（字符 + 段落）
  function captureFormat(el, r) {
    const node = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
    const leaf = leafAt(el, r.startContainer, r.startOffset);
    let cs = null;
    try { cs = getComputedStyle(node || el); } catch (e) { cs = null; }
    const leafEl = (leaf && leaf !== el) ? leaf : null;
    let csLeaf = cs;
    if (leafEl) { try { csLeaf = getComputedStyle(leafEl); } catch (e) { /* ignore */ } }
    let color = '', hl = '';
    for (let n = node; n && n !== el; n = n.parentElement) {
      if (!n.style) continue;
      if (!color && n.style.color) color = rgbToHex(n.style.color);
      if (!hl) {
        const bg = n.style.backgroundColor || '';
        if (bg && /rgb|#/i.test(bg)) hl = rgbToHex(bg);
      }
    }
    if (!color && cs) color = rgbToHex(cs.color);
    let u = false, st = false;
    for (let n = node; n && n !== el; n = n.parentElement) {
      if (n.tagName === 'U' || n.tagName === 'INS') u = true;
      if (n.tagName === 'S' || n.tagName === 'STRIKE' || n.tagName === 'DEL') st = true;
      const td = (n.style && (n.style.textDecorationLine || n.style.textDecoration)) || '';
      if (/underline/.test(td)) u = true;
      if (/line-through/.test(td)) st = true;
    }
    let lh = '';
    if (leafEl) {
      lh = leafEl.style.lineHeight || '';
      if (!lh && csLeaf) {
        const fsPx = parseFloat(csLeaf.fontSize) || 0;
        const lhPx = parseFloat(csLeaf.lineHeight) || 0;
        if (fsPx && lhPx) {
          const ratio = Math.round((lhPx / fsPx) * 100) / 100;
          if (ratio && ratio !== 1) lh = String(ratio);
        }
      }
    }
    let align = '';
    if (leafEl && csLeaf) align = leafEl.style.textAlign || csLeaf.textAlign || '';
    else if (cs) align = cs.textAlign || '';
    if (align === 'start') align = 'left';
    if (align === 'end') align = 'right';
    if (!/^(left|center|right|justify)$/.test(align)) align = '';
    return {
      font: cs ? fontKeyOf(cs.fontFamily) : 'sans',
      size: cs ? Math.max(8, Math.min(96, Math.round(parseFloat(cs.fontSize) || 14))) : 14,
      bold: cs ? (parseInt(cs.fontWeight, 10) || 400) >= 600 : false,
      italic: cs ? /italic|oblique/.test(cs.fontStyle || '') : false,
      underline: u,
      strike: st,
      color: color,
      highlight: hl,
      align: align,
      lh: lh,
      indent: leafEl ? Math.round(parseFloat(leafEl.style.marginLeft) || 0) : 0
    };
  }
  function setExecState(cmd, want) {
    let cur = false;
    try { cur = document.queryCommandState(cmd); } catch (e) { cur = false; }
    if (!!cur !== !!want) {
      try { document.execCommand(cmd, false, null); } catch (e) { /* ignore */ }
    }
  }
  // 把预设格式套到当前选区（整段对齐/行距/缩进走叶子；字体字号颜色高亮粗斜等下划线删除线走 execCommand）
  function applyPresetToSelection(fmt) {
    const el = state.editor;
    if (!el || !fmt) return false;
    focusEditor();
    const r = getEditorRange();
    if (!r) return false;
    affectedLeaves(el, r).forEach(l => {
      if (!l || l === el || !l.style) return;
      const al = fmt.align || '';
      if (/^(center|right|justify)$/.test(al)) l.style.textAlign = al;
      else l.style.removeProperty('text-align');
      if (fmt.lh) l.style.lineHeight = String(fmt.lh);
      else l.style.removeProperty('line-height');
      const ind = Math.max(0, Math.min(240, Number(fmt.indent) || 0));
      if (ind > 0) l.style.marginLeft = ind + 'px';
      else l.style.removeProperty('margin-left');
      if (!l.getAttribute('style')) l.removeAttribute('style');
    });
    try { document.execCommand('styleWithCSS', false, true); } catch (e) { /* ignore */ }
    if (fmt.size) applyFontSizePx(el, fmt.size);
    if (fmt.font && FONT_CSS[fmt.font]) {
      try { document.execCommand('fontName', false, FONT_CSS[fmt.font]); } catch (e) { /* ignore */ }
    }
    setExecState('bold', !!fmt.bold);
    setExecState('italic', !!fmt.italic);
    setExecState('underline', !!fmt.underline);
    setExecState('strikeThrough', !!fmt.strike);
    if (fmt.color) {
      try { document.execCommand('foreColor', false, fmt.color); } catch (e) { /* ignore */ }
    } else clearInlineProp(el, r, 'color');
    if (fmt.highlight) {
      let ok = false;
      try { ok = document.execCommand('hiliteColor', false, fmt.highlight); } catch (e) { ok = false; }
      if (!ok) { try { document.execCommand('backColor', false, fmt.highlight); } catch (e) { /* ignore */ } }
    } else clearInlineProp(el, r, 'background-color');
    commit(el, 'cmd');
    return true;
  }
  function applyPresetById(id) {
    const p = (state.presets || []).find(x => x.id === id);
    if (!p) return;
    if (!state.editor) { toastMsg(i18nT('请先选中文本或把光标放进文本块')); return; }
    if (applyPresetToSelection(p.fmt)) toastMsg(i18nT('已套用预设') + '「' + p.name + '」');
  }
  function deletePreset(id) {
    const idx = (state.presets || []).findIndex(x => x.id === id);
    if (idx < 0) return;
    const nm = state.presets[idx].name;
    state.presets.splice(idx, 1);
    persistPresets();
    if (!state.presets.some(x => x.id === state.activePresetId)) setActivePresetId((state.presets[0] && state.presets[0].id) || '');
    renderPresetPop();
    if (state.presetPop && !state.presetPop.hidden) placePop(state.presetPop);
    if (SKW.app && SKW.app.toast) SKW.app.toast(i18nT('已删除预设') + '「' + nm + '」');
  }
  function doSavePreset(rawName) {
    const el = state.editor;
    if (!el || !state.active) { toastMsg(i18nT('请先选中文本或把光标放进文本块')); return; }
    focusEditor();
    const r = getEditorRange();
    if (!r) { toastMsg(i18nT('请先选中文本或把光标放进文本块')); return; }
    const fmt = captureFormat(el, r);
    let name = String(rawName == null ? '' : rawName).trim();
    if (!name) name = nextPresetName();
    if (name.length > 24) name = name.slice(0, 24);
    let finalName = name, k = 2;
    const used = {};
    state.presets.forEach(p => { used[p.name] = 1; });
    while (used[finalName]) { finalName = name + ' (' + k + ')'; k++; }
    state.presets.push({ id: 'fp_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: finalName, fmt: fmt });
    persistPresets();
    if (!state.activePresetId) setActivePresetId(state.presets[0].id);
    renderPresetPop();
    if (SKW.app && SKW.app.toast) SKW.app.toast(i18nT('已保存预设') + '「' + finalName + '」');
    return finalName;
  }
  function renderPresetPop() {
    [state.presetPop, state.presetPop2].forEach(pop => { if (pop) fillPresetPop(pop); });
    renderPresetChips();
  }
  function fillPresetPop(pop) {
    pop.innerHTML = '';
    pop.appendChild(popTitle(i18nT('格式预设')));
    const list = state.presets || [];
    const act = activePresetObj();
    if (!list.length) {
      const note = document.createElement('div');
      note.className = 'rt-pop-note';
      note.textContent = i18nT('还没有保存的预设：选中文字设好格式后点右侧「保存格式」');
      pop.appendChild(note);
      return;
    }
    list.forEach((p, i) => {
      const row = document.createElement('div');
      row.className = 'rt-preset-row';
      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = 'rt-pop-btn rt-preset-item' + (act && act.id === p.id ? ' on' : '');
      applyBtn.textContent = (i + 1) + '. ' + p.name;
      applyBtn.title = i18nT('套用预设') + '：' + p.name;
      applyBtn.dataset.presetId = p.id;
      applyBtn.addEventListener('contextmenu', e => {
        e.preventDefault(); e.stopPropagation();
        openPresetMenu(e.clientX, e.clientY, p);
      });
      noFocus(applyBtn);
      applyBtn.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        closePops();
        pickPreset(p.id);
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'rt-pop-btn rt-preset-del';
      delBtn.textContent = '×';
      delBtn.title = i18nT('删除预设');
      delBtn.setAttribute('aria-label', i18nT('删除预设') + ' ' + p.name);
      delBtn.dataset.presetDel = p.id;
      noFocus(delBtn);
      delBtn.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        deletePreset(p.id);
      });
      row.append(applyBtn, delBtn);
      pop.appendChild(row);
    });
  }
  // 右键菜单：删除预设（编号条 / 预设列表共用）
  let presetMenuEl = null;
  function closePresetMenu() {
    if (presetMenuEl && presetMenuEl.parentNode) presetMenuEl.parentNode.removeChild(presetMenuEl);
    presetMenuEl = null;
  }
  function openPresetMenu(x, y, p) {
    closePresetMenu();
    if (!p) return;
    const menu = document.createElement('div');
    menu.className = 'rt-ctx-menu';
    const title = document.createElement('div');
    title.className = 'rt-ctx-title';
    title.textContent = (state.presets.indexOf(p) + 1) + '. ' + p.name;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'rt-ctx-item is-danger';
    del.textContent = i18nT('删除预设');
    del.dataset.presetDel = p.id;
    del.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      closePresetMenu();
      deletePreset(p.id);
    });
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'rt-ctx-item';
    cancel.textContent = i18nT('取消');
    cancel.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); closePresetMenu(); });
    menu.append(title, del, cancel);
    document.body.appendChild(menu);
    const r = menu.getBoundingClientRect();
    const left = Math.max(6, Math.min(x, window.innerWidth - r.width - 6));
    const top = Math.max(6, Math.min(y, window.innerHeight - r.height - 6));
    menu.style.left = Math.round(left) + 'px';
    menu.style.top = Math.round(top) + 'px';
    presetMenuEl = menu;
  }
  if (typeof document !== 'undefined' && !window.__rtPresetCtxBound) {
    window.__rtPresetCtxBound = true;
    document.addEventListener('pointerdown', e => {
      const t = e.target;
      if (presetMenuEl && !(t && t.closest && t.closest('.rt-ctx-menu'))) closePresetMenu();
    }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closePresetMenu(); }, true);
  }

  // 右上角编号条：1 2 3 …（点击切换当前写作格式；右键删除；active 高亮）
  function renderPresetChips() {
    const el = state.presetChipsEl, wrap = state.presetChipsWrap;
    if (!el || !wrap) return;
    const list = state.presets || [];
    const act = activePresetObj();
    wrap.hidden = !list.length;
    el.innerHTML = '';
    list.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rt-btn rt-preset-chip' + (act && act.id === p.id ? ' on' : '');
      b.textContent = String(i + 1);
      b.title = (i + 1) + '. ' + p.name + '（' + i18nT('点击切换当前写作格式') + '）';
      b.dataset.presetNum = String(i + 1);
      b.dataset.presetId = p.id;
      noFocus(b);
      b.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        pickPreset(p.id);
      });
      b.addEventListener('contextmenu', e => {
        e.preventDefault(); e.stopPropagation();
        openPresetMenu(e.clientX, e.clientY, p);
      });
      el.appendChild(b);
    });
  }
  // 把预设格式直接写到空的段落叶子上（不 commit，用户输入时随 input 一起提交）
  function styleLeafForTyping(leaf, fmt) {
    if (!leaf || !leaf.style || !fmt) return;
    const al = fmt.align || '';
    if (/^(center|right|justify)$/.test(al)) leaf.style.textAlign = al; else leaf.style.removeProperty('text-align');
    if (fmt.lh) leaf.style.lineHeight = String(fmt.lh); else leaf.style.removeProperty('line-height');
    const ind = Math.max(0, Math.min(240, Number(fmt.indent) || 0));
    if (ind > 0) leaf.style.marginLeft = ind + 'px'; else leaf.style.removeProperty('margin-left');
    const px = Math.max(8, Math.min(96, Math.round(Number(fmt.size) || 0)));
    if (px) leaf.style.fontSize = px + 'px';
    if (fmt.font && FONT_CSS[fmt.font]) leaf.style.fontFamily = FONT_CSS[fmt.font];
    if (fmt.color) leaf.style.color = fmt.color;
    if (fmt.highlight) leaf.style.backgroundColor = fmt.highlight;
    leaf.style.fontWeight = fmt.bold ? '700' : '';
    leaf.style.fontStyle = fmt.italic ? 'italic' : '';
    const deco = [];
    if (fmt.underline) deco.push('underline');
    if (fmt.strike) deco.push('line-through');
    leaf.style.textDecoration = deco.length ? deco.join(' ') : '';
    leaf.dataset.rtDefFmt = '1';
  }
  function isEmptyLeaf(leaf) {
    // 空段落里常带一个 <br>（浏览器占位），不能把 BR 当成内容
    if (!leaf) return false;
    const kids = Array.from(leaf.children || []).filter(c => c.tagName !== 'BR');
    return kids.length === 0 && !String(leaf.textContent || '').replace(/\u200b/g, '').trim();
  }
  // 选好写作格式：有选区→套用到选区；光标在空段→给该段预设格式；否则只记成当前写作格式
  function pickPreset(id) {
    const p = (state.presets || []).find(x => x.id === id);
    if (!p) return false;
    setActivePresetId(p.id);
    const el = state.editor;
    const sel = window.getSelection();
    const r = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    if (el && r && el.contains(r.commonAncestorContainer)) {
      if (!r.collapsed) {
        if (applyPresetToSelection(p.fmt)) { toastMsg(i18nT('已套用预设') + '「' + p.name + '」'); return true; }
      } else {
        const leaf = leafAt(el, r.startContainer, r.startOffset);
        if (leaf && leaf !== el && isEmptyLeaf(leaf)) {
          styleLeafForTyping(leaf, p.fmt);
          toastMsg(i18nT('当前写作格式') + '：' + p.name);
          return true;
        }
      }
    }
    if (SKW.app && SKW.app.toast) SKW.app.toast(i18nT('当前写作格式') + '：' + p.name);
    return true;
  }
  // 光标进入空段落时自动套用当前选中的写作格式（默认第一个保存的预设）
  function maybeApplyDefaultFormat(el, r) {
    if (!el || !r || !r.collapsed || !state.active || !state.editor) return;
    if (state.defFmtBusy) return;
    const p = activePresetObj();
    if (!p || !p.fmt) return;
    const leaf = leafAt(el, r.startContainer, r.startOffset);
    if (!leaf || leaf === el) return;
    if (leaf.dataset && leaf.dataset.rtDefFmt === '1') return;
    if (!isEmptyLeaf(leaf)) return;
    state.defFmtBusy = true;
    try { styleLeafForTyping(leaf, p.fmt); } finally { state.defFmtBusy = false; }
  }

  function toggleInlineCode() {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    const r = getEditorRange();
    if (!r) return;
    const existing = closestTag(r.commonAncestorContainer, 'CODE', el);
    if (existing) {
      const parent = existing.parentNode;
      unwrapNode(existing);
      try {
        const nr = document.createRange();
        nr.selectNodeContents(parent);
        nr.collapse(false);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(nr);
      } catch (e) { /* ignore */ }
      commit(el, 'cmd');
      return;
    }
    if (r.collapsed) {
      const code = document.createElement('code');
      code.className = 'rt-code';
      code.appendChild(document.createTextNode('\u200b'));
      r.insertNode(code);
      try {
        const nr = document.createRange();
        nr.setStart(code.firstChild, 1);
        nr.collapse(true);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(nr);
      } catch (e) { /* ignore */ }
      commit(el, 'cmd');
      return;
    }
    const code = document.createElement('code');
    code.className = 'rt-code';
    const frag = r.extractContents();
    code.appendChild(frag);
    r.insertNode(code);
    try {
      const nr = document.createRange();
      nr.setStartAfter(code);
      nr.collapse(true);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(nr);
    } catch (e) { /* ignore */ }
    commit(el, 'cmd');
  }

  function insertInlineFormula(latex) {
    const el = state.editor;
    if (!el) return;
    const tex = String(latex == null ? '' : latex).trim();
    if (!tex) return;
    focusEditor();
    const r = getEditorRange();
    if (!r) return;
    try { r.deleteContents(); } catch (e) { /* ignore */ }
    const span = document.createElement('span');
    span.className = 'math-inline';
    span.setAttribute('data-latex', tex);
    span.contentEditable = 'false';
    if (window.katex) {
      try { window.katex.render(tex, span, { throwOnError: false, strict: 'ignore', trust: false }); } catch (e) { span.textContent = '$' + tex + '$'; }
    } else span.textContent = '$' + tex + '$';
    const space = document.createTextNode('\u00a0');
    const frag = document.createDocumentFragment();
    frag.append(span, space);
    r.insertNode(frag);
    try {
      const nr = document.createRange();
      nr.setStartAfter(space);
      nr.collapse(true);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(nr);
      state.savedRange = nr.cloneRange();
    } catch (e) { /* ignore */ }
    if (state.fxRow) state.fxRow.hidden = true;
    commit(el, 'cmd');
  }

  function insertDivider() {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    const r = getEditorRange();
    if (!r) return;
    const leaf = leafAt(el, r.startContainer, r.startOffset);
    const hr = document.createElement('hr');
    hr.className = 'rt-hr';
    const p = document.createElement('p');
    p.appendChild(document.createElement('br'));
    let top = leaf;
    if (leaf && leaf.tagName === 'LI') top = leaf.parentNode;
    if (top && top.parentNode === el) top.after(hr);
    else el.appendChild(hr);
    hr.after(p);
    try {
      const nr = document.createRange();
      nr.setStart(p, 0);
      nr.collapse(true);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(nr);
      state.savedRange = nr.cloneRange();
    } catch (e) { /* ignore */ }
    commit(el, 'cmd');
  }

  function clearFormat() {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    const r = getEditorRange();
    if (!r) return;
    try {
      document.execCommand('styleWithCSS', false, true);
      document.execCommand('removeFormat', false, null);
    } catch (e) { /* ignore */ }
    const r2 = getEditorRange();
    if (r2) {
      inlineNodesInRange(el, r2).forEach(n => {
        if (!n.parentNode || n.classList && n.classList.contains('math-inline')) return;
        if (n.tagName === 'FONT' || n.tagName === 'SPAN' || n.tagName === 'CODE' || n.tagName === 'MARK' || n.tagName === 'B' || n.tagName === 'STRONG' || n.tagName === 'I' || n.tagName === 'EM' || n.tagName === 'U' || n.tagName === 'S' || n.tagName === 'STRIKE') {
          unwrapNode(n);
        }
      });
      el.querySelectorAll('sup,sub').forEach(n => {
        if (!n.parentNode) return;
        try { if (r2.intersectsNode(n)) unwrapNode(n); } catch (e) { /* ignore */ }
      });
    }
    const r3 = getEditorRange();
    affectedLeaves(el, r3).forEach(l => {
      if (l === el) { l.removeAttribute('style'); return; }
      l.removeAttribute('style');
    });
    commit(el, 'cmd');
  }

  // ---------------- 剪贴板（WordCraft Clipboard 组：剪切 / 复制 / 粘贴） ----------------
  function toastMsg(s) {
    if (!s) return;
    if (SKW.app && SKW.app.toast) { try { SKW.app.toast(i18nT(s)); } catch (e) { /* ignore */ } }
  }

  function rangeHtmlOf(el, r) {
    const box = document.createElement('div');
    try { box.appendChild(r.cloneContents()); } catch (e) { return ''; }
    return sanitize(box.innerHTML);
  }

  function writeClipboard(html, text) {
    try {
      if (navigator.clipboard && window.ClipboardItem && navigator.clipboard.write) {
        const item = new ClipboardItem({
          'text/html': new Blob([html || ''], { type: 'text/html' }),
          'text/plain': new Blob([text || ''], { type: 'text/plain' })
        });
        return navigator.clipboard.write([item]).then(() => true).catch(() => false);
      }
    } catch (e) { /* ignore */ }
    return Promise.resolve(false);
  }

  // op: 'cut' | 'copy' —— 作用于当前聚焦的文本块 / 写作线条选区
  function cmdClip(op) {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    const r = getEditorRange();
    if (!r || r.collapsed) {
      toastMsg(op === 'cut' ? '先选中要剪切的文字' : '先选中要复制的文字');
      return;
    }
    const text = r.toString();
    const html = rangeHtmlOf(el, r);
    // 首选 execCommand：保留用户手势、触发 copy 事件（内部标记 application/x-skw-rt 让粘回时保留颜色/高亮）
    let ok = false;
    try { ok = document.execCommand(op); } catch (e) { ok = false; }
    if (!ok) {
      writeClipboard(html, text);
      if (op === 'cut') { try { document.execCommand('delete'); } catch (e2) { /* ignore */ } }
    }
    if (op === 'cut') commit(el, 'cmd');
    else { focusEditor(); updateStates(); toastMsg('已复制'); }
  }

  let pasteCatcher = null;
  function closePasteCatcher() {
    if (pasteCatcher && pasteCatcher.parentNode) pasteCatcher.parentNode.removeChild(pasteCatcher);
    pasteCatcher = null;
  }

  // 浏览器拒绝读剪贴板时的兜底：弹出小框，用户在里面按 Ctrl+V，直接取 clipboardData 插入到原选区
  function openPasteCatcher(el) {
    closePasteCatcher();
    const pop = document.createElement('div');
    pop.className = 'rt-paste-catcher';
    pop.setAttribute('role', 'dialog');
    pop.innerHTML =
      '<div class="rt-pc-hint"></div>' +
      '<textarea class="rt-pc-input" rows="3" spellcheck="false"></textarea>' +
      '<div class="rt-pc-row">' +
        '<button type="button" class="rt-pop-btn rt-pc-ins"></button>' +
        '<button type="button" class="rt-pop-btn rt-pc-close"></button>' +
      '</div>';
    pop.querySelector('.rt-pc-hint').textContent = i18nT('在下面按 Ctrl+V 粘贴（内容会插入到光标处）');
    const ta = pop.querySelector('.rt-pc-input');
    ta.placeholder = i18nT('Ctrl+V 粘贴到这里…');
    pop.querySelector('.rt-pc-ins').textContent = i18nT('插入');
    pop.querySelector('.rt-pc-close').textContent = i18nT('取消');
    const bar = state.bar;
    const br = bar ? bar.getBoundingClientRect() : null;
    pop.style.left = Math.max(8, Math.round(br ? br.left : 80)) + 'px';
    pop.style.top = Math.max(8, Math.round(br ? br.bottom + 6 : 90)) + 'px';
    ta.addEventListener('paste', e => {
      const dt = e.clipboardData;
      if (!dt) return;
      e.preventDefault();
      e.stopPropagation();
      let internal = false;
      try { internal = !!dt.getData('application/x-skw-rt'); } catch (e0) { internal = false; }
      const html = dt.getData('text/html') || '';
      const text = dt.getData('text/plain') || '';
      closePasteCatcher();
      focusEditor();
      pastePayload(el, html, text, internal);
    });
    ta.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); closePasteCatcher(); focusEditor(); }
    });
    pop.querySelector('.rt-pc-ins').addEventListener('click', e => {
      e.preventDefault();
      const txt = ta.value || '';
      closePasteCatcher();
      focusEditor();
      if (!txt) return;
      pastePayload(el, '', txt, false);
    });
    pop.querySelector('.rt-pc-close').addEventListener('click', e => {
      e.preventDefault();
      closePasteCatcher();
      focusEditor();
    });
    document.body.appendChild(pop);
    pasteCatcher = pop;
    try { ta.focus(); } catch (e) { /* ignore */ }
  }

  function cmdPaste() {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    const r = getEditorRange();
    if (!r) return;
    const fromApi = () => {
      if (!(navigator.clipboard && navigator.clipboard.read)) return Promise.resolve(false);
      return navigator.clipboard.read().then(async items => {
        let html = '', text = '';
        for (const it of items) {
          try { if (it.types.indexOf('text/html') >= 0) html = await (await it.getType('text/html')).text(); } catch (e1) { /* ignore */ }
          try { if (it.types.indexOf('text/plain') >= 0) text = await (await it.getType('text/plain')).text(); } catch (e2) { /* ignore */ }
        }
        if (!html && !text) return false;
        if (!document.body.contains(el)) return false;
        focusEditor();
        pastePayload(el, html, text, false);
        return true;
      }).catch(() => false);
    };
    Promise.resolve().then(fromApi).then(ok => {
      if (ok) return;
      let ok2 = false;
      try { ok2 = document.execCommand('paste'); } catch (e) { ok2 = false; }
      if (ok2) { commit(el, 'cmd'); return; }
      openPasteCatcher(el);
    });
  }

  // 工具栏「粘贴」下拉：只粘贴文本 / 合并格式（保格式粘贴 = 主按钮）
  function cmdPasteText() {
    const el = state.editor;
    if (!el) return;
    focusEditor();
    if (!(navigator.clipboard && navigator.clipboard.readText)) { openPasteCatcher(el); return; }
    navigator.clipboard.readText().then(txt => {
      if (!document.body.contains(el) || !txt) return;
      focusEditor();
      pastePayload(el, '', txt, false);
    }).catch(() => { openPasteCatcher(el); });
  }

  function cmdSelectAll() {
    const el = state.editor;
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    try {
      const r = document.createRange();
      r.selectNodeContents(el);
      const sel = window.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(r); state.savedRange = r.cloneRange(); }
    } catch (e) { /* ignore */ }
    updateStates();
  }

  function cmdGrowFont(delta) {
    const el = state.editor;
    if (!el) return;
    const r = getEditorRange();
    let node = r ? (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement) : el;
    if (!node || !el.contains(node)) node = el;
    let cur = 14;
    try { cur = Math.round(parseFloat(getComputedStyle(node).fontSize) || 14); } catch (e) { cur = 14; }
    const next = Math.max(8, Math.min(96, cur + delta));
    if (next === cur) return;
    cmdFontSize(next);
  }

  // ---------------- format painter ----------------
  function armPainter() {
    if (state.painter) {
      state.painter = null;
      updatePainterBtn();
      return;
    }
    const el = state.editor;
    if (!el) return;
    const r = getEditorRange();
    if (!r || r.collapsed) {
      if (SKW.app && SKW.app.toast) SKW.app.toast('先选中带格式的文字，再点格式刷');
      return;
    }
    const node = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
    if (!node) return;
    const cs = getComputedStyle(node);
    const leaf = leafAt(el, r.startContainer, r.startOffset);
    state.painter = {
      color: cs.color,
      bg: cs.backgroundColor,
      fontFamily: cs.fontFamily,
      fontSize: cs.fontSize,
      bold: (parseInt(cs.fontWeight, 10) || 400) >= 600 || cs.fontWeight === 'bold',
      italic: cs.fontStyle === 'italic',
      underline: /underline/.test(cs.textDecorationLine || cs.textDecoration || ''),
      strike: /line-through/.test(cs.textDecorationLine || cs.textDecoration || ''),
      blockStyle: leaf && leaf !== el ? leaf.style.cssText : ''
    };
    updatePainterBtn();
    if (SKW.app && SKW.app.toast) SKW.app.toast('格式刷已就绪：选中目标文字即可套用');
  }

  function updatePainterBtn() {
    if (state.btns.painter) state.btns.painter.classList.toggle('on', !!state.painter);
  }

  function applyPainter() {
    const el = state.editor;
    const pf = state.painter;
    if (!el || !pf) return;
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    if (!el.contains(r.commonAncestorContainer) || r.collapsed) return;
    try {
      document.execCommand('styleWithCSS', false, true);
      if (pf.color) document.execCommand('foreColor', false, pf.color);
      if (pf.bg && pf.bg !== 'rgba(0, 0, 0, 0)' && pf.bg !== 'transparent') {
        try { document.execCommand('hiliteColor', false, pf.bg); } catch (e) { /* ignore */ }
      }
      if (pf.fontFamily) document.execCommand('fontName', false, pf.fontFamily);
      const px = Math.round(parseFloat(pf.fontSize));
      if (px) applyFontSizePx(el, px);
      const q = c => { try { return document.queryCommandState(c); } catch (e) { return false; } };
      if (pf.bold !== q('bold')) document.execCommand('bold', false, null);
      if (pf.italic !== q('italic')) document.execCommand('italic', false, null);
      if (pf.underline !== q('underline')) document.execCommand('underline', false, null);
      if (pf.strike !== q('strikeThrough')) document.execCommand('strikeThrough', false, null);
      if (pf.blockStyle) affectedLeaves(el, r).forEach(l => { if (l !== el) l.style.cssText = pf.blockStyle; });
    } catch (e) { /* ignore */ }
    state.painter = null;
    updatePainterBtn();
    commit(el, 'cmd');
    if (SKW.app && SKW.app.toast) SKW.app.toast('已套用格式');
  }

  // ---------------- toolbar UI ----------------
  function noFocus(b) {
    b.addEventListener('pointerdown', e => e.preventDefault());
    return b;
  }

  function btn(html, title, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rt-btn';
    b.title = title || '';
    b.setAttribute('aria-label', title || '');
    b.innerHTML = html;
    noFocus(b);
    b.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      if (onClick) onClick(b, e);
    });
    return b;
  }

  function selectEl(options, title, onChange) {
    const s = document.createElement('select');
    s.className = 'rt-sel';
    s.title = title;
    s.setAttribute('aria-label', title);
    options.forEach(([v, label]) => {
      const o = document.createElement('option');
      o.value = v; o.textContent = label;
      s.appendChild(o);
    });
    s.addEventListener('pointerdown', e => e.stopPropagation());
    s.addEventListener('change', () => {
      const v = s.value;
      if (state.selectGuard) return;
      focusEditor();
      onChange(v, s);
    });
    return s;
  }

  function sep() {
    const s = document.createElement('span');
    s.className = 'rt-sep';
    return s;
  }

  function popTitle(text) {
    const d = document.createElement('div');
    d.className = 'rt-pop-title';
    d.textContent = text;
    return d;
  }

  function popBtn(label, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rt-pop-btn';
    b.textContent = label;
    noFocus(b);
    b.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      closePops();
      onClick(b, e);
    });
    return b;
  }

  function libBtn(mark, label, onClick, extraClass) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rt-pop-btn rt-lib-btn' + (extraClass ? ' ' + extraClass : '');
    const m = document.createElement('span');
    m.className = 'rt-lib-mark';
    m.textContent = mark;
    const l = document.createElement('span');
    l.className = 'rt-lib-lab';
    l.textContent = i18nT(label);
    b.append(m, l);
    noFocus(b);
    b.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      closePops();
      onClick(b, e);
    });
    return b;
  }

  function popRow(label, control) {
    const row = document.createElement('div');
    row.className = 'rt-pop-row';
    const lab = document.createElement('span');
    lab.textContent = label;
    row.append(lab, control);
    return row;
  }

  function placePop(popEl) {
    popEl.classList.remove('up');
    popEl.style.maxHeight = '';
    popEl.style.overflowY = '';
    const vw = window.innerWidth, vh = window.innerHeight;
    let r = popEl.getBoundingClientRect();
    if (r.right > vw - 8) { popEl.classList.add('right'); r = popEl.getBoundingClientRect(); }
    if (r.left < 8) { popEl.classList.remove('right'); r = popEl.getBoundingClientRect(); }
    if (r.bottom > vh - 8) {
      popEl.classList.add('up');
      r = popEl.getBoundingClientRect();
      if (r.top < 8) {
        popEl.classList.remove('up');
        popEl.style.maxHeight = Math.max(160, vh - 80) + 'px';
        popEl.style.overflowY = 'auto';
      }
    }
  }

  function palette(colors, onPick, noneLabel) {
    const wrap = document.createElement('div');
    wrap.className = 'rt-swatches';
    colors.forEach(([c, name]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rt-sw';
      b.style.background = c;
      b.title = name;
      noFocus(b);
      b.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        closePops();
        onPick(c);
      });
      wrap.appendChild(b);
    });
    if (noneLabel) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rt-sw rt-sw-none';
      b.title = noneLabel;
      b.textContent = '∅';
      noFocus(b);
      b.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        closePops();
        onPick('');
      });
      wrap.appendChild(b);
    }
    return wrap;
  }

  function popWrap(btnEl, popEl, right) {
    const w = document.createElement('div');
    w.className = 'rt-pop-wrap';
    popEl.classList.add('rt-pop');
    if (right) popEl.classList.add('right');
    popEl.hidden = true;
    btnEl.addEventListener('click', () => {
      const wasHidden = popEl.hidden;
      closePops();
      popEl.hidden = !wasHidden;
      if (!popEl.hidden) placePop(popEl);
    });
    w.append(btnEl, popEl);
    return w;
  }

  function closePops() {
    if (!state.bar) return;
    state.bar.querySelectorAll('.rt-pop').forEach(p => { p.hidden = true; });
  }

  function setCollapsed(v) {
    state.collapsed = !!v;
    state.bar.classList.toggle('collapsed', state.collapsed);
    try { localStorage.setItem('skw_rt_collapsed', state.collapsed ? '1' : '0'); } catch (e) { /* ignore */ }
    if (state.active) positionBar();
  }

  function buildBar() {
    const bar = document.createElement('div');
    bar.id = 'rt-bar';
    bar.className = 'rt-bar' + (state.collapsed ? ' collapsed' : '');
    bar.hidden = true;
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', '文本格式工具栏');

    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'rt-chip';
    chip.title = '展开格式工具栏';
    chip.innerHTML = '<span class="rt-glyph">Aa</span><span>格式</span>' + svg(ICON.chevDown);
    noFocus(chip);
    chip.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); setCollapsed(false); });
    bar.appendChild(chip);

    const rows = document.createElement('div');
    rows.className = 'rt-rows';
    const row1 = document.createElement('div');
    row1.className = 'rt-row';
    const row2 = document.createElement('div');
    row2.className = 'rt-row';

    const B = state.btns;

    // 拖拽手柄：把工具栏拖到顶部停靠区（Home / Create 下方）即可固定
    const grip = document.createElement('span');
    grip.className = 'rt-grip';
    grip.innerHTML = svg('<circle cx="5" cy="3" r="1.1" fill="currentColor" stroke="none"/><circle cx="11" cy="3" r="1.1" fill="currentColor" stroke="none"/><circle cx="5" cy="8" r="1.1" fill="currentColor" stroke="none"/><circle cx="11" cy="8" r="1.1" fill="currentColor" stroke="none"/><circle cx="5" cy="13" r="1.1" fill="currentColor" stroke="none"/><circle cx="11" cy="13" r="1.1" fill="currentColor" stroke="none"/>');
    noFocus(grip);
    grip.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      const sx = e.clientX, sy = e.clientY;
      let dragging = false;
      const onMove = ev => {
        if (!dragging) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 7) return;
          dragging = true;
          document.body.classList.add('td-dragging');
        }
        if (SKW.TopDock) SKW.TopDock.updateDragPreview('rt', ev.clientX, ev.clientY);
      };
      const onUp = ev => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (!dragging) return;
        document.body.classList.remove('td-dragging');
        if (SKW.TopDock) SKW.TopDock.endDrag('rt', ev.clientX, ev.clientY);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
    row1.appendChild(grip);

    // 左上角：格式预设下拉（点击套用到选中文本；× 删除；保存记录来自 localStorage）
    const presetBtn = btn('<span class="rt-glyph rt-preset-ico" aria-hidden="true">☆</span>' + svg(ICON.chevDown), i18nT('格式预设：点击套用已保存的格式'), null);
    presetBtn.classList.add('rt-preset-btn');
    const presetPop = document.createElement('div');
    presetPop.classList.add('rt-lib', 'rt-preset-pop');
    state.presetPop = presetPop;
    renderPresetPop();
    const presetWrap = popWrap(presetBtn, presetPop);
    presetBtn.addEventListener('click', () => {
      if (!presetPop.hidden) { renderPresetPop(); placePop(presetPop); }
    });
    row1.append(presetWrap, sep());

    // row 1: undo/redo · font family / size · B I U S · color / highlight · code / fx · painter / clear · collapse
    B.undo = btn(svg(ICON.undo), '撤销 (Ctrl+Z)', null);
    B.undo.addEventListener('click', () => cmdUndo());
    B.redo = btn(svg(ICON.redo), '重做 (Ctrl+Shift+Z / Ctrl+Y)', () => cmdRedo());
    // 剪贴板组（对齐 WordCraft Home → Clipboard：剪切 / 复制 / 粘贴 + 粘贴选项）
    B.cut = btn(svg(ICON.cut), '剪切 (Ctrl+X)', () => cmdClip('cut'));
    B.copy = btn(svg(ICON.copy), '复制 (Ctrl+C)', () => cmdClip('copy'));
    B.paste = btn(svg(ICON.paste), '粘贴 (Ctrl+V)', () => cmdPaste());
    const pasteMore = btn(svg(ICON.chevDown), '粘贴选项：保留格式 / 只粘贴文本', null);
    pasteMore.classList.add('rt-caret-btn');
    const pastePop = document.createElement('div');
    pastePop.appendChild(popTitle(i18nT('粘贴选项')));
    pastePop.appendChild(popBtn(i18nT('粘贴（保留格式）'), () => cmdPaste()));
    pastePop.appendChild(popBtn(i18nT('只粘贴文本（清除格式）'), () => cmdPasteText()));
    row1.append(B.undo, B.redo, B.cut, B.copy, B.paste, popWrap(pasteMore, pastePop), sep());

    // ── 字体下拉（WordCraft / Word 风格）：按钮显示当前字体名；点开带顶部搜索 + 每行左侧字体名 / 右侧该字体预览 ──
    B.font = btn('<span class="rt-pick-lbl rt-font-lbl">Inter</span>' + svg(ICON.chevDown), '字体族（点击选择，可搜索 / 方向键 / Enter）', null);
    B.font.classList.add('rt-pick-btn', 'rt-font-btn');
    const fontPop = document.createElement('div');
    fontPop.classList.add('rt-lib', 'rt-font-pop');
    const fontSearch = document.createElement('input');
    fontSearch.type = 'search';
    fontSearch.className = 'rt-pick-search rt-font-search';
    fontSearch.placeholder = i18nT('搜索字体（Inter / 宋体 / Serif…）');
    fontSearch.setAttribute('aria-label', i18nT('搜索字体'));
    fontSearch.autocomplete = 'off';
    fontSearch.spellcheck = false;
    const fontList = document.createElement('div');
    fontList.className = 'rt-font-list';
    fontList.setAttribute('role', 'listbox');
    const fontRows = [];
    FONTS.forEach(([key, label]) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'rt-font-row';
      row.dataset.fontKey = key;
      row.setAttribute('role', 'option');
      row.title = label;
      const nm = document.createElement('span');
      nm.className = 'rt-font-name';
      nm.textContent = label;
      const sp = document.createElement('span');
      sp.className = 'rt-font-sample';
      sp.style.fontFamily = FONT_CSS[key];
      sp.textContent = 'Aa 永远 123';
      row.append(nm, sp);
      noFocus(row);
      row.addEventListener('pointerdown', e => e.preventDefault());
      row.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        applyFontPick(key);
      });
      fontRows.push(row);
      fontList.appendChild(row);
    });
    fontPop.append(fontSearch, fontList);
    state.fontRows = fontRows;
    state.fontSearch = fontSearch;
    let fontActive = -1;
    const fontVisRows = () => fontRows.filter(r => !r.hidden);
    const setFontActive = i => {
      const vis = fontVisRows();
      if (!vis.length) { fontActive = -1; return; }
      fontActive = Math.max(0, Math.min(vis.length - 1, i));
      vis.forEach((r, k) => r.classList.toggle('is-active', k === fontActive));
      const a = vis[fontActive];
      if (a && a.scrollIntoView) { try { a.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } }
    };
    const filterFonts = () => {
      const q = String(fontSearch.value || '').trim().toLowerCase();
      fontRows.forEach(r => {
        const key = r.dataset.fontKey;
        const hay = (r.title + ' ' + key + ' ' + (FONT_CSS[key] || '')).toLowerCase();
        r.hidden = !!q && hay.indexOf(q) < 0;
      });
      setFontActive(0);
    };
    fontSearch.addEventListener('input', filterFonts);
    fontSearch.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setFontActive(fontActive + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setFontActive(fontActive - 1); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        const vis = fontVisRows();
        const r = vis[fontActive] || vis[0];
        if (r) applyFontPick(r.dataset.fontKey);
      } else if (e.key === 'Escape') { e.preventDefault(); closePops(); focusEditor(); }
      e.stopPropagation();
    });
    const fontWrap = popWrap(B.font, fontPop);
    B.font.addEventListener('click', () => {
      if (fontPop.hidden) return;
      fontSearch.value = '';
      filterFonts();
      try { setTimeout(() => fontSearch.focus(), 0); } catch (e) { /* ignore */ }
    });

    // ── 字号下拉（WordCraft / Word 风格）：按钮显示当前数值；点开 8…64 档位 + 自定义 px ──
    B.size = btn('<span class="rt-pick-lbl rt-size-lbl">14</span>' + svg(ICON.chevDown), '字号（点击选择 / 自定义 px）', null);
    B.size.classList.add('rt-pick-btn', 'rt-size-btn');
    const sizePop = document.createElement('div');
    sizePop.classList.add('rt-lib', 'rt-size-pop');
    const sizeGrid = document.createElement('div');
    sizeGrid.className = 'rt-size-grid';
    const sizeRows = [];
    SIZES.forEach(n => {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'rt-size-row';
      sb.dataset.px = String(n);
      sb.textContent = String(n);
      noFocus(sb);
      sb.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        closePops();
        cmdFontSize(n);
        updateStates();
      });
      sizeRows.push(sb);
      sizeGrid.appendChild(sb);
    });
    const sizeCustom = document.createElement('input');
    sizeCustom.type = 'number';
    sizeCustom.className = 'rt-size-custom';
    sizeCustom.min = '8';
    sizeCustom.max = '96';
    sizeCustom.placeholder = i18nT('自定义 px，回车应用');
    sizeCustom.title = '自定义字号（8–96 px），回车应用';
    sizeCustom.addEventListener('pointerdown', e => e.stopPropagation());
    sizeCustom.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        const n = Number(sizeCustom.value);
        if (n >= 8 && n <= 96) { closePops(); cmdFontSize(n); updateStates(); }
      } else if (e.key === 'Escape') { e.preventDefault(); closePops(); focusEditor(); }
    });
    sizePop.append(sizeGrid, sizeCustom);
    state.sizeRows = sizeRows;
    state.sizeCustom = sizeCustom;
    const sizeWrap = popWrap(B.size, sizePop);
    B.size.addEventListener('click', () => {
      if (sizePop.hidden) return;
      sizeCustom.value = '';
      markSizeRows();
      try { setTimeout(() => sizeCustom.focus(), 0); } catch (e) { /* ignore */ }
    });
    // 增大 / 减小字号（WordCraft Font 组：Grow Font / Shrink Font）
    B.growFont = btn(svg(ICON.growFont), '增大字号（+2 px）', () => cmdGrowFont(2));
    B.shrinkFont = btn(svg(ICON.shrinkFont), '减小字号（-2 px）', () => cmdGrowFont(-2));
    row1.append(fontWrap, sizeWrap, B.growFont, B.shrinkFont, sep());

    B.bold = btn('<span class="rt-glyph b">B</span>', '加粗 (Ctrl+B)', () => cmdSimple('bold'));
    B.italic = btn('<span class="rt-glyph i">I</span>', '斜体 (Ctrl+I)', () => cmdSimple('italic'));
    B.underline = btn('<span class="rt-glyph u">U</span>', '下划线 (Ctrl+U)', () => cmdSimple('underline'));
    B.strike = btn('<span class="rt-glyph s">S</span>', '删除线', () => cmdSimple('strikeThrough'));
    B.sup = btn('<span class="rt-glyph rt-sup">x<sup>2</sup></span>', '上标 x²', () => cmdSimple('superscript'));
    B.sub = btn('<span class="rt-glyph rt-sub">x<sub>2</sub></span>', '下标 x₂', () => cmdSimple('subscript'));
    row1.append(B.bold, B.italic, B.underline, B.strike, B.sup, B.sub, sep());

    // 大小写 / 小型大写（Word 的 Aa 下拉）
    state.caseBtns = [];
    const caseBtn = btn('<span class="rt-glyph rt-case-ico">Aa</span>', '大小写 / 小型大写', null);
    const casePop = document.createElement('div');
    casePop.classList.add('rt-lib');
    casePop.appendChild(popTitle(i18nT('大小写 / 小型大写')));
    CASE_LIB.forEach(([val, mark, label]) => {
      const lb = libBtn(mark, label, () => cmdTextCase(val));
      lb.dataset.case = val;
      state.caseBtns.push({ el: lb, val: val });
      casePop.appendChild(lb);
    });
    casePop.appendChild(popBtn(i18nT('清除大小写格式'), () => cmdTextCase('')));
    row1.append(popWrap(caseBtn, casePop), sep());

    // text color
    const colorBtn = btn('<span class="rt-glyph rt-color-ico">A<span class="rt-color-bar"></span></span>', '文字颜色', null);
    const colorPop = document.createElement('div');
    colorPop.appendChild(popTitle('文字颜色'));
    colorPop.appendChild(palette(TEXT_COLORS, c => cmdColor(c), '自动（无颜色）'));
    row1.append(popWrap(colorBtn, colorPop));

    // highlight
    const hlBtn = btn('<span class="rt-glyph rt-hl-ico">A</span>', '高亮 / 字符底纹', null);
    const hlPop = document.createElement('div');
    hlPop.appendChild(popTitle('高亮 / 字符底纹'));
    hlPop.appendChild(palette(HILITE_COLORS, c => cmdHighlight(c), '无高亮'));
    row1.append(popWrap(hlBtn, hlPop));
    row1.appendChild(sep());

    B.code = btn('<span class="rt-glyph mono">&lt;/&gt;</span>', '行内代码', () => toggleInlineCode());
    B.fx = btn('<span class="rt-glyph fx">fx</span>', '行内公式（KaTeX）', () => toggleFxRow());
    row1.append(B.code, B.fx, sep());

    B.painter = btn(svg(ICON.painter), '格式刷：选中带格式的文字 → 点此 → 选中目标文字', () => armPainter());
    B.clear = btn('<span class="rt-glyph rt-clear">T<span class="rt-x">x</span></span>', '清除格式', () => clearFormat());
    row1.append(B.painter, B.clear, sep());

    // 右侧：已保存格式预设编号条（1 2 3 …），点数字切换当前写作格式，▾ 展开全部预设（含名称 + 删除）
    const chipsWrap = document.createElement('div');
    chipsWrap.className = 'rt-preset-bar';
    chipsWrap.hidden = true;
    state.presetChipsWrap = chipsWrap;
    const chipsList = document.createElement('div');
    chipsList.className = 'rt-preset-chips';
    state.presetChipsEl = chipsList;
    const presetMoreBtn = document.createElement('button');
    presetMoreBtn.type = 'button';
    presetMoreBtn.className = 'rt-preset-more';
    presetMoreBtn.title = i18nT('展开全部格式预设');
    presetMoreBtn.innerHTML = svg(ICON.chevDown);
    noFocus(presetMoreBtn);
    const presetPop2 = document.createElement('div');
    presetPop2.classList.add('rt-preset-pop');
    state.presetPop2 = presetPop2;
    const presetMoreWrap = popWrap(presetMoreBtn, presetPop2, true);
    presetMoreWrap.classList.add('rt-preset-more-wrap');
    presetMoreBtn.addEventListener('click', () => {
      if (!presetPop2.hidden) { renderPresetPop(); placePop(presetPop2); }
    });
    chipsWrap.append(chipsList, presetMoreWrap);
    row1.append(chipsWrap);
    renderPresetChips();

    // 右侧：保存当前格式为预设（字体 / 字号 / 粗斜下划线删除线 / 颜色 / 高亮 / 对齐 / 行距 / 缩进）
    // 放在第一行右侧：停靠写作条只显示第一行时也保留「保存格式」入口
    const savePresetBtn = btn('<span class="rt-glyph rt-preset-ico" aria-hidden="true">＋</span>', i18nT('保存当前格式为预设'), null);
    savePresetBtn.classList.add('rt-preset-save');
    const savePresetPop = document.createElement('div');
    savePresetPop.classList.add('rt-preset-save-pop');
    savePresetPop.appendChild(popTitle(i18nT('保存格式为预设')));
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'rt-preset-name';
    nameInput.placeholder = i18nT('预设名称');
    nameInput.maxLength = 24;
    nameInput.spellcheck = false;
    state.presetInput = nameInput;
    nameInput.addEventListener('pointerdown', e => e.stopPropagation());
    nameInput.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); closePops(); doSavePreset(nameInput.value); }
      else if (e.key === 'Escape') { e.preventDefault(); closePops(); focusEditor(); }
    });
    const spActions = document.createElement('div');
    spActions.className = 'rt-preset-actions';
    spActions.append(
      popBtn(i18nT('保存'), () => doSavePreset(nameInput.value)),
      popBtn(i18nT('取消'), () => { focusEditor(); })
    );
    savePresetPop.append(nameInput, spActions);
    const spWrap = popWrap(savePresetBtn, savePresetPop, true);
    spWrap.classList.add('rt-preset-save-wrap');
    row1.append(spWrap);
    savePresetBtn.addEventListener('click', () => {
      if (!savePresetPop.hidden) {
        nameInput.value = nextPresetName();
        try { nameInput.focus(); nameInput.select(); } catch (e) { /* ignore */ }
        placePop(savePresetPop);
      }
    });

    // 三点「…」菜单：固定到顶部 / 取消固定 / 关闭
    const pinBtn = btn('<span class="rt-glyph rt-dots">⋯</span>', '更多：固定到顶部 / 取消固定 / 关闭工具栏', null);
    const pinPop = document.createElement('div');
    pinPop.appendChild(popTitle('文本格式工具栏'));
    state.pinFixed = popBtn('固定到顶部', () => setFixed(true));
    state.pinFloat = popBtn('取消固定（跟随选中）', () => setFixed(false));
    state.pinClose = popBtn('关闭工具栏', () => closeBar());
    pinPop.append(state.pinFixed, state.pinFloat, state.pinClose);
    state.pinPop = pinPop;
    row1.appendChild(popWrap(pinBtn, pinPop, true));

    // × 关闭（停靠 / 固定时显示）
    const closeBarBtn = btn('<span class="rt-glyph rt-x-ico">×</span>', '关闭工具栏', () => closeBar());
    closeBarBtn.classList.add('rt-close-btn');
    row1.appendChild(closeBarBtn);

    const collapseBtn = btn(svg(ICON.chevUp), '收起工具栏', () => setCollapsed(true));
    collapseBtn.classList.add('rt-collapse-btn');
    row1.appendChild(collapseBtn);

    // row 2: 项目符号库 · 编号列表库 · indent · align · line-height · spacing · border · shading · more
    state.libBtns = [];
    const listLevelRow = () => {
      const row = document.createElement('div');
      row.className = 'rt-lib-sub';
      row.appendChild(popBtn(i18nT('升级（上一级）'), () => cmdListLevel(-1)));
      row.appendChild(popBtn(i18nT('降级（下一级）'), () => cmdListLevel(1)));
      row.appendChild(popBtn(i18nT('多级列表（1. → a. → i.）'), () => cmdMultiLevel()));
      return row;
    };

    // 项目符号库（对应 Word / WPS 项目符号下拉）
    B.ul = btn(svg(ICON.ul), '项目符号库', null);
    const ulPop = document.createElement('div');
    ulPop.classList.add('rt-lib');
    ulPop.appendChild(popTitle(i18nT('项目符号库')));
    UL_LIB.forEach(([val, mark, label]) => {
      const lb = libBtn(mark, label, () => cmdListFormat('UL', val));
      state.libBtns.push({ el: lb, tag: 'UL', style: val });
      ulPop.appendChild(lb);
    });
    ulPop.appendChild(popBtn(i18nT('无项目符号（None）'), () => cmdListFormat('UL', 'none')));
    ulPop.appendChild(listLevelRow());

    // 编号列表库（对应 Word / WPS 编号下拉）
    B.ol = btn(svg(ICON.ol), '编号列表库', null);
    const olPop = document.createElement('div');
    olPop.classList.add('rt-lib');
    olPop.appendChild(popTitle(i18nT('编号列表库')));
    OL_LIB.forEach(([val, mark, label]) => {
      const lb = libBtn(mark, label, () => cmdListFormat('OL', val), 'rt-ol-item');
      state.libBtns.push({ el: lb, tag: 'OL', style: val });
      olPop.appendChild(lb);
    });
    olPop.appendChild(popBtn(i18nT('重新从 1 开始（Restart at 1）'), () => cmdListRestart()));
    olPop.appendChild(popBtn(i18nT('无编号（None）'), () => cmdListFormat('OL', 'none')));
    olPop.appendChild(listLevelRow());
    row2.append(popWrap(B.ul, ulPop), popWrap(B.ol, olPop), sep());

    B.outdent = btn(svg(ICON.outdent), '减少缩进', () => cmdIndent(-24));
    B.indent = btn(svg(ICON.indent), '增加缩进', () => cmdIndent(24));
    row2.append(B.outdent, B.indent, sep());

    B.alignLeft = btn(svg(ICON.alignLeft), '左对齐', () => cmdAlign('left'));
    B.alignCenter = btn(svg(ICON.alignCenter), '居中对齐', () => cmdAlign('center'));
    B.alignRight = btn(svg(ICON.alignRight), '右对齐', () => cmdAlign('right'));
    B.alignJustify = btn(svg(ICON.alignJustify), '两端对齐', () => cmdAlign('justify'));
    row2.append(B.alignLeft, B.alignCenter, B.alignRight, B.alignJustify, sep());

    B.lh = selectEl(LH_OPTS, '行距', v => cmdLineHeight(v));
    row2.append(B.lh, sep());

    // spacing popover
    const spaceBtn = btn('<span class="rt-glyph rt-space-ico">↕</span>', '段前 / 段后间距', null);
    const spacePop = document.createElement('div');
    spacePop.appendChild(popTitle('段前 / 段后间距'));
    const spOpts = SPACE_OPTS.map(n => [String(n), n === 0 ? '0（无）' : n + ' px']);
    B.spaceBefore = selectEl(spOpts, '段前间距', v => cmdSpacing('before', v));
    B.spaceAfter = selectEl(spOpts, '段后间距', v => cmdSpacing('after', v));
    spacePop.append(popRow('段前', B.spaceBefore), popRow('段后', B.spaceAfter));
    row2.append(popWrap(spaceBtn, spacePop));

    // border popover
    const borderBtn = btn(svg(ICON.border), '边框（段落 / 字符）', null);
    const borderPop = document.createElement('div');
    borderPop.appendChild(popTitle('边框'));
    [['none', '无段落边框'], ['box', '段落外框'], ['top', '仅上框线'], ['bottom', '仅下框线'], ['left', '左侧强调线']].forEach(([k, label]) => {
      borderPop.appendChild(popBtn(label, () => cmdBorder(k)));
    });
    borderPop.appendChild(popBtn('字符边框（选中文字）', () => cmdCharBorder()));
    row2.append(popWrap(borderBtn, borderPop));

    // shading popover
    const shadeBtn = btn(svg(ICON.shade), '段落底纹', null);
    const shadePop = document.createElement('div');
    shadePop.appendChild(popTitle('段落底纹'));
    shadePop.appendChild(palette(SHADE_COLORS, c => cmdShade(c), '无底纹'));
    row2.append(popWrap(shadeBtn, shadePop));

    // more popover
    const moreBtn = btn(svg(ICON.more), '更多：列表样式 / 分栏 / 文字方向 / 字符间距 / 分隔线', null);
    const morePop = document.createElement('div');
    morePop.appendChild(popTitle('版式与效果'));
    morePop.appendChild(popBtn('全选当前文本块 (Ctrl+A)', () => cmdSelectAll()));
    morePop.appendChild(popTitle(i18nT('列表级别')));
    const moreListRow = document.createElement('div');
    moreListRow.className = 'rt-lib-sub';
    moreListRow.appendChild(popBtn(i18nT('升级（上一级）'), () => cmdListLevel(-1)));
    moreListRow.appendChild(popBtn(i18nT('降级（下一级）'), () => cmdListLevel(1)));
    moreListRow.appendChild(popBtn(i18nT('多级列表（1. → a. → i.）'), () => cmdMultiLevel()));
    morePop.appendChild(moreListRow);
    B.columns = selectEl([['1', '单栏'], ['2', '双栏']], '分栏', v => cmdColumn(v));
    morePop.appendChild(popRow('分栏', B.columns));
    B.dir = selectEl(DIR_OPTS, '文字方向', v => cmdDirection(v));
    morePop.appendChild(popRow('文字方向', B.dir));
    B.letter = selectEl([['', '默认'], ['0.5px', '0.5 px'], ['1px', '1 px'], ['2px', '2 px'], ['4px', '4 px']], '字符间距', v => cmdLetterSpacing(v));
    morePop.appendChild(popRow('字符间距', B.letter));
    B.scale = selectEl(SCALE_OPTS, '字符缩放', v => cmdTextScale(v));
    morePop.appendChild(popRow('字符缩放', B.scale));
    morePop.appendChild(popBtn('插入分隔线', () => insertDivider()));
    morePop.appendChild(popBtn('分栏 / 竖排 / 间距复位', () => {
      cmdColumn('1'); cmdDirection(''); cmdLetterSpacing(''); cmdTextScale('');
    }));
    row2.append(popWrap(moreBtn, morePop, true));

    rows.append(row1, row2);
    bar.appendChild(rows);

    // inline formula row
    const fxRow = document.createElement('div');
    fxRow.className = 'rt-fx-row';
    fxRow.hidden = true;
    const fxInput = document.createElement('input');
    fxInput.type = 'text';
    fxInput.className = 'rt-fx-input';
    fxInput.placeholder = '输入 LaTeX（如 E=mc^2），回车插入行内公式';
    fxInput.spellcheck = false;
    const fxGo = document.createElement('button');
    fxGo.type = 'button';
    fxGo.className = 'rt-fx-go';
    fxGo.textContent = '插入';
    noFocus(fxGo);
    const fxCancel = document.createElement('button');
    fxCancel.type = 'button';
    fxCancel.className = 'rt-fx-cancel';
    fxCancel.textContent = '取消';
    noFocus(fxCancel);
    const doInsert = () => insertInlineFormula(fxInput.value);
    fxGo.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); doInsert(); });
    fxCancel.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); fxRow.hidden = true; focusEditor(); });
    fxInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); doInsert(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fxRow.hidden = true; focusEditor(); }
      e.stopPropagation();
    });
    fxRow.append(fxInput, fxGo, fxCancel);
    bar.appendChild(fxRow);
    state.fxRow = fxRow;
    state.fxInput = fxInput;

    bar.addEventListener('pointerdown', e => {
      // 点空白不让编辑器失焦；输入框/下拉保持原生行为
      if (e.target.closest('input, textarea')) return;
      if (!e.target.closest('select')) e.preventDefault();
    });

    document.body.appendChild(bar);
    state.bar = bar;
    state.rows = rows;
    updatePinMenu();
  }

  // ---------------- 输入文面板停靠 / Aa 跟随条 ----------------
  function updatePinMenu() {
    // 顶部停靠区不再放写作条（瘦身后只留画布/面板类停靠）：菜单只保留「关闭工具栏」
    if (state.pinFixed) state.pinFixed.hidden = true;
    if (state.pinFloat) state.pinFloat.hidden = true;
    if (state.bar) state.bar.classList.toggle('rt-fixed', false);
  }

  // 兼容旧调用：不再停靠到顶部；setFixed(true) 等价于开启 Aa 跟随条
  function setFixed(on) {
    if (on) toggleBarOpen(true);
  }

  function isInputEditor(el) {
    return !!(el && el.classList && el.classList.contains('rt-editor') &&
      (el.classList.contains('inp-write') || (el.closest && el.closest('.if-input-content, #inp-panel, .td-if-body'))));
  }
  function isDocEditor(el) {
    return !!(el && el.classList && el.classList.contains('rt-editor') && !isInputEditor(el));
  }
  function inputHostLive() {
    const h = state.inputHost;
    return !!(h && document.body.contains(h) && h.getClientRects().length);
  }
  function stripEditor() {
    // 写作条 .inp-write 已移除：面板内工具条操作「当前正在编辑的文档文本块」（右侧文档直接输入）
    const h = state.inputHost;
    const panel = (h && h.closest && h.closest('.if-content, #inp-panel, .td-if-body')) || (h && h.parentNode);
    const ed = (panel && panel.querySelector && panel.querySelector('.inp-write')) || document.querySelector('.inp-write');
    if (ed && ed._rt) return ed;
    return currentDocEditor() || lastDocCandidate();
  }
  function isRichBlockEditor(el) {
    if (!el || !el.classList) return false;
    if (el.classList.contains('hd-wrap') || el.classList.contains('q-display')) return true;
    return !!(el.closest && el.closest('.rb-host'));
  }
  function inputDockAlive() {
    return state.dockOwner === 'input' && inputHostLive();
  }
  function moveBarToHost(host) {
    if (!state.bar || !host) return;
    closePops();
    if (state.fxRow) state.fxRow.hidden = true;
    if (state.bar.parentNode !== host) host.appendChild(state.bar);
    state.bar.hidden = false;
    state.bar.classList.add('rt-docked');
    state.bar.classList.remove('collapsed');
    state.dockedBody = host;
    state.dockOwner = 'input';
    state.rbDockReturn = null;
    state.fixed = false;
    updatePinMenu();
  }
  function undockBarToBody() {
    if (!state.bar) return;
    if (state.bar.parentNode !== document.body) document.body.appendChild(state.bar);
    state.bar.classList.remove('rt-docked');
    state.bar.classList.toggle('collapsed', !!state.collapsed);
    state.dockedBody = null;
    state.dockOwner = null;
    state.fixed = false;
    updatePinMenu();
  }

  // 输入文面板（浮动 / 停靠顶部 / 停靠左侧都走这里）调用：记录面板内工具栏宿主并停靠
  // 若当前正在编辑文档文本块（Aa 开启），条留在文本块上，不抢走
  function onDock(bodyEl) {
    if (!state.bar || !bodyEl) return;
    state.inputHost = bodyEl;
    // 面板工具条一律收进面板（不再留在文档块上浮动）；目标 = stripEditor() 回退的当前文档文本块
    const ed = stripEditor();
    if (ed) {
      state.editor = ed;
      state.block = ed._rt.block;
      state.onChange = ed._rt.onChange;
      state.active = true;
    } else {
      // 没有任何文本块可操作就绝不保留旧绑定，避免面板里的按钮改错目标
      state.editor = null; state.block = null; state.onChange = null;
      state.savedRange = null; state.active = false;
    }
    moveBarToHost(bodyEl);
    updateStates();
    syncFab();
  }

  // 输入文面板关闭 / 拖出停靠区时调用：把条搬回 body 并收起
  function onUndock(hide) {
    if (state.dockOwner === 'input') undockBarToBody();
    state.inputHost = null;
    state.rbDockReturn = null;
    if (state.editor && isInputEditor(state.editor)) {
      state.editor = null; state.block = null; state.onChange = null; state.savedRange = null;
    }
    if (!state.bar) return;
    if (!hide && state.active && state.editor && isDocEditor(state.editor) && !state.off) {
      state.bar.hidden = false;
      positionBar();
    } else {
      state.bar.hidden = true;
      state.active = false;
    }
    syncFab();
  }

  function closeBar() {
    state.rbDockReturn = null;
    if (state.dockOwner === 'input') {
      undockBarToBody();
      if (state.editor && isInputEditor(state.editor)) {
        state.editor = null; state.block = null; state.onChange = null; state.savedRange = null;
      }
      state.active = false;
    }
    setOff(true);
    deactivate();
    updatePinMenu();
  }

  function toggleFxRow() {
    const row = state.fxRow;
    if (!row) return;
    syncSavedRange();
    row.hidden = !row.hidden;
    if (!row.hidden) {
      state.fxInput.value = '';
      state.fxInput.focus();
    }
    positionBar();
  }

  // ---------------- activation / positioning ----------------
  function rememberEditor(el) {
    state.editor = el;
    state.block = el._rt.block;
    state.onChange = el._rt.onChange;
    if (isDocEditor(el)) state.lastDocEditor = el;
    const sel = window.getSelection();
    if (sel && sel.rangeCount) {
      const r = sel.getRangeAt(0);
      if (el.contains(r.commonAncestorContainer)) state.savedRange = r.cloneRange();
    }
  }

  // 最近一次聚焦过的文档文本块（仍挂载且可见）；用于点 Aa 时焦点被小方块按钮带走（固定小方块不 preventDefault）的兜底
  function lastDocCandidate() {
    const cands = [state.editor, state.lastDocEditor];
    for (let i = 0; i < cands.length; i++) {
      const el = cands[i];
      if (el && el._rt && document.body.contains(el) && isDocEditor(el) && el.getClientRects().length) return el;
    }
    return null;
  }

  // 当前真正在编辑的文档文本块（不含输入文面板的写作条）
  function currentDocEditor() {
    const cand = [];
    if (state.lastDocEditor && document.body.contains(state.lastDocEditor)) cand.push(state.lastDocEditor);
    if (state.editor && document.body.contains(state.editor)) cand.push(state.editor);
    const ae = document.activeElement;
    if (ae && ae.closest) { const ed = ae.closest('.rt-editor'); if (ed) cand.push(ed); }
    for (let i = 0; i < cand.length; i++) {
      const el = cand[i];
      if (!el || !el._rt || !isDocEditor(el)) continue;
      if (document.activeElement === el || (document.activeElement && el.contains(document.activeElement))) return el;
    }
    return null;
  }

  function activate(el) {
    if (!el || !el._rt) return;
    if (el.getAttribute && el.getAttribute('contenteditable') === 'false') return;
    // 输入文面板的写作条：工具栏停靠在面板里，与 Aa 跟随条互不抢焦点（不受 Aa 开关影响）
    if (isInputEditor(el)) {
      rememberEditor(el);
      if (inputHostLive()) {
        state.active = true;
        state.painter = null;
        updatePainterBtn();
        closePops();
        if (state.fxRow) state.fxRow.hidden = true;
        moveBarToHost(state.inputHost);
        updateHistoryButtons();
        updateStates();
        syncFab();
        return;
      }
      if (state.dockOwner === 'input') undockBarToBody();
    }
    // 输入文面板的条正停靠（宿主可见）→ 普通文档文本块只记最近焦点，绝不抢走面板里的条（Aa 开也一样）
    if (state.dockOwner === 'input' && !inputHostLive()) undockBarToBody();
    if (inputDockAlive()) {
      if (!isRichBlockEditor(el)) {
        // 面板里的工具条改为操作当前聚焦的文档文本块（写作条已删）
        state.lastDocEditor = el;
        state.editor = el;
        state.block = el._rt.block;
        state.onChange = el._rt.onChange;
        state.active = true;
        closePops();
        updateHistoryButtons();
        updateStates();
        syncFab();
        return;
      }
      // 标题 / 引用编辑需要 rb-row：临时借出条跟随该块，退出时 deactivate 会停靠回输入文面板
      state.rbDockReturn = state.inputHost;
    }
    // Aa 关闭时点文档文本块：不显示跟随条；若条正停在输入文面板里就留在面板里（仍绑写作条）
    if (state.off) {
      state.rbDockReturn = null;
      rememberEditor(el);
      state.active = false;
      state.painter = null;
      closePops();
      if (state.fxRow) state.fxRow.hidden = true;
      if (state.bar && !inputDockAlive()) state.bar.hidden = true;
      syncFab();
      return;
    }
    rememberEditor(el);
    if (inputDockAlive()) {
      // 仅标题/引用编辑会走到这里：先把输入面板借走的条收回 body
      undockBarToBody();
      if (state.bar) state.bar.hidden = true;
    }
    if (state.armed) state.armed = false;
    if (state.active && state.editor === el && state.bar && !state.bar.hidden) { positionBar(); updateStates(); return; }
    state.active = true;
    state.painter = null;
    updatePainterBtn();
    closePops();
    if (state.fxRow) state.fxRow.hidden = true;
    state.bar.hidden = false;
    updateHistoryButtons();
    updateStates();
    positionBar();
    requestAnimationFrame(positionBar);
    syncFab();
  }

  // ---------------- Aa 小方块（FabBox 'rt'）真实状态联动 ----------------
  // Aa 是「文本跟随格式条」开关：亮 = 已开启（选中 / 编辑文本块才显示浮动条）；停靠在输入文面板里的条不算开关状态
  function barShowing() {
    return !state.off;
  }
  function i18nT(s) {
    try { return (SKW.I18n && SKW.I18n.t) ? SKW.I18n.t(s) : s; } catch (e) { return s; }
  }
  function regDict() {
    if (!SKW.I18n || !SKW.I18n.addDict) return;
    SKW.I18n.addDict({
      '写作条：点击展开 / 收起（可拖动）': 'Writing strip: click to open / close (draggable)',
      '写作条：点击收起（可拖动）': 'Writing strip: click to collapse (draggable)',
      '写作条（Aa）：已就绪，点选段落自动展开': 'Writing strip (Aa): ready, click a paragraph to open',
      '字体族（Inter / 无衬线 / 衬线 / 等宽）': 'Font family (Inter / sans-serif / serif / monospace)',
      '上标 x²': 'Superscript x²',
      '下标 x₂': 'Subscript x₂',
      '大小写 / 小型大写': 'Text case / Small caps',
      '全部大写': 'UPPERCASE',
      '全部小写': 'lowercase',
      '句首大写': 'Capitalize Each Word',
      '小型大写': 'Small Caps',
      '清除大小写格式': 'Clear case formatting',
      '项目符号库': 'Bullet library',
      '编号列表库': 'Numbering library',
      '实心圆点': 'Solid disc',
      '空心圆': 'Hollow circle',
      '方块': 'Square',
      '菱形': 'Diamond',
      '箭头': 'Arrow',
      '对勾': 'Check mark',
      '破折线': 'Dash',
      '无项目符号（None）': 'None (no bullet)',
      '无编号（None）': 'None (no numbering)',
      '重新从 1 开始（Restart at 1）': 'Restart at 1',
      '列表级别': 'List level',
      '升级（上一级）': 'Promote (level up)',
      '降级（下一级）': 'Demote (level down)',
      '多级列表（1. → a. → i.）': 'Multilevel list (1. → a. → i.)',
      '从右到左（RTL）': 'Right to left (RTL)',
      '从左到右（LTR）': 'Left to right (LTR)',
      '字符缩放': 'Character scale',
      '更多：列表样式 / 分栏 / 文字方向 / 字符间距 / 分隔线': 'More: list style / columns / text direction / letter spacing / divider',
      '请先选中要缩放的文字': 'Select the text you want to scale first',
      '请先把光标放进列表项': 'Put the caret inside a list item first',
      '请先把光标放进有序列表项': 'Put the caret inside a numbered list item first',
      '已是第一项，无法再降级': 'Already the first item, cannot demote',
      '已在第一级，无法再升级': 'Already at the top level, cannot promote',
      '剪切 (Ctrl+X)': 'Cut (Ctrl+X)',
      '复制 (Ctrl+C)': 'Copy (Ctrl+C)',
      '粘贴 (Ctrl+V)': 'Paste (Ctrl+V)',
      '粘贴选项：保留格式 / 只粘贴文本': 'Paste options: keep formatting / paste text only',
      '粘贴选项': 'Paste options',
      '粘贴（保留格式）': 'Paste (keep formatting)',
      '只粘贴文本（清除格式）': 'Paste text only (clear formatting)',
      '已复制': 'Copied',
      '先选中要复制的文字': 'Select the text to copy first',
      '先选中要剪切的文字': 'Select the text to cut first',
      '在下面按 Ctrl+V 粘贴（内容会插入到光标处）': 'Press Ctrl+V below to paste (inserted at the caret)',
      'Ctrl+V 粘贴到这里…': 'Press Ctrl+V here…',
      '插入': 'Insert',
      '取消': 'Cancel',
      '全选当前文本块 (Ctrl+A)': 'Select all in this text block (Ctrl+A)',
      '增大字号（+2 px）': 'Grow font size (+2 px)',
      '减小字号（-2 px）': 'Shrink font size (-2 px)',
      '预设': 'Presets',
      '格式预设': 'Format presets',
      '格式预设：点击套用已保存的格式': 'Format presets: click to apply a saved format',
      '保存格式': 'Save format',
      '保存当前格式为预设': 'Save current format as a preset',
      '保存格式为预设': 'Save format as preset',
      '预设名称': 'Preset name',
      '保存': 'Save',
      '删除预设': 'Delete preset',
      '套用预设': 'Apply preset',
      '还没有保存的预设：选中文字设好格式后点右侧「保存格式」': 'No saved presets yet: select text or apply formatting, then click "Save format" on the right',
      '已保存预设': 'Preset saved ',
      '已套用预设': 'Preset applied ',
      '已删除预设': 'Preset deleted ',
      '请先选中文本或把光标放进文本块': 'Select text or put the caret in a text block first',
      '点击切换当前写作格式': 'click to switch current writing format',
      '当前写作格式': 'Current writing format',
      '展开全部格式预设': 'Show all format presets'
    });
  }
  // 小方块的亮 / 灭、title、aria 一律按「#rt-bar 真实显隐」刷新，避免与 off / fixed / docked 脱结
  function applyFabEl(open) {
    const FB = SKW.FabBox;
    const el = (FB && FB.el ? FB.el('rt') : null) || document.getElementById('fab-rt');
    if (!el) return;
    open = !!open;
    el.classList.toggle('on', open);
    el.setAttribute('aria-expanded', open ? 'true' : 'false');
    el.setAttribute('aria-pressed', open ? 'true' : 'false');
    const ttl = i18nT(open ? '写作条：点击收起（可拖动）'
      : (state.armed ? '写作条（Aa）：已就绪，点选段落自动展开' : '写作条：点击展开 / 收起（可拖动）'));
    if (el.title !== ttl) el.title = ttl;
    if (el.getAttribute('aria-label') !== ttl) el.setAttribute('aria-label', ttl);
  }
  // FabBox 读 isOpen 时顺手刷新小方块外观（这样任何 FabBox.sync 路径都不会与真实显隐脱结）
  function fabOpenState() {
    const open = barShowing();
    applyFabEl(open);
    return open;
  }
  function syncFab() {
    const open = barShowing();
    if (SKW.FabBox) { try { SKW.FabBox.sync('rt'); } catch (e) { /* ignore */ } }
    applyFabEl(open);
  }

  // 写作条开关（Aa 小方块）：off=true 不跟随文本块（点文本也不再弹）；false 选中 / 编辑文本块才显示
  function setOff(v, opts) {
    opts = opts || {};
    state.off = !!v;
    if (opts.persist !== false) {
      try { localStorage.setItem('skw_rt_off', state.off ? '1' : '0'); } catch (e) { /* ignore */ }
    }
    if (state.off) {
      // 正式关闭（需要持久化）时清掉 armed；richblocks 的临时开关（persist:false）不动 armed
      if (opts.persist !== false) state.armed = false;
      state.painter = null;
      closePops();
      if (state.fxRow) state.fxRow.hidden = true;
      if (state.dockOwner === 'input' && !inputHostLive()) undockBarToBody();
      // 停在输入文面板里的条属于面板自己，不在这里隐藏
      if (inputDockAlive()) {
        const ed = stripEditor();
        if (ed && (!state.editor || !isInputEditor(state.editor))) {
          state.editor = ed;
          state.block = ed._rt.block;
          state.onChange = ed._rt.onChange;
        }
        state.active = !!ed;
        if (state.bar) state.bar.hidden = false;
      } else {
        if (state.bar) state.bar.hidden = true;
        state.active = false;
      }
    } else {
      state.armed = false;
      if (state.dockOwner === 'input' && !inputHostLive()) undockBarToBody();
      if (inputDockAlive()) {
        // 面板停靠中：Aa 开启只记开关，条仍归写作条
        const ed = stripEditor();
        if (ed) {
          state.editor = ed;
          state.block = ed._rt.block;
          state.onChange = ed._rt.onChange;
          state.active = true;
        }
        if (state.bar) state.bar.hidden = false;
      } else if (state.bar) {
        const ed = currentDocEditor() || lastDocCandidate();
        if (ed && (!state.active || state.editor !== ed)) activate(ed);
        else if (ed) { state.bar.hidden = false; positionBar(); }
        else state.bar.hidden = true;
      }
    }
    syncFab();
  }

  // 小方块点一下：开启 / 关闭「文本跟随格式条」；开启后选中 / 编辑文本块才显示
  function toggleBarOpen(next) {
    if (!state.bar) return;
    if (!next) {
      state.armed = false;
      setOff(true);
      // 停在输入文面板里的条属于面板自己，关 Aa 只关文档文本块的跟随
      if (!inputDockAlive()) deactivate();
      syncFab();
      return;
    }
    setOff(false);
    state.collapsed = false;
    state.bar.classList.remove('collapsed');
    if (inputDockAlive()) {
      // 输入文面板停靠中：点 Aa 不抢走面板里的条（仍绑写作条）
      const ed = stripEditor();
      if (ed) {
        state.editor = ed;
        state.block = ed._rt.block;
        state.onChange = ed._rt.onChange;
        state.active = true;
        state.bar.hidden = false;
        updateStates();
      }
      syncFab();
      return;
    }
    const ed = currentDocEditor() || lastDocCandidate();
    if (ed) {
      state.active = false;
      activate(ed);
    } else if (state.dockOwner !== 'input') {
      state.bar.hidden = true;
    }
    syncFab();
  }

  function positionNearFab() {
    const bar = state.bar;
    if (!bar) return;
    const fr = SKW.FabBox ? SKW.FabBox.rect('rt') : null;
    const bw = bar.offsetWidth || 420;
    const bh = bar.offsetHeight || 64;
    const vw = window.innerWidth, vh = window.innerHeight;
    let left = fr ? fr.left : 16;
    let top = fr ? fr.top - bh - 8 : 80;
    if (left + bw > vw - 8) left = Math.max(8, vw - bw - 8);
    if (top < 64) top = fr ? fr.bottom + 8 : 80;
    bar.style.left = Math.round(Math.max(8, left)) + 'px';
    bar.style.top = Math.round(Math.min(top, vh - bh - 8)) + 'px';
  }

  function deactivate() {
    if (!state.bar) return;
    state.active = false;
    state.editor = null;
    state.block = null;
    state.onChange = null;
    state.savedRange = null;
    state.painter = null;
    closePops();
    if (state.fxRow) state.fxRow.hidden = true;
    // 标题/引用编辑临时借走的条：退出后停靠回输入文面板并重新绑定写作条
    const backHost = state.rbDockReturn;
    state.rbDockReturn = null;
    if (backHost && document.body.contains(backHost) && backHost.getClientRects().length) {
      state.inputHost = backHost;
      const ed = stripEditor();
      if (ed) {
        state.editor = ed;
        state.block = ed._rt.block;
        state.onChange = ed._rt.onChange;
        state.active = true;
        moveBarToHost(backHost);
        state.bar.hidden = false;
        updateStates();
        syncFab();
        return;
      }
    }
    if (inputDockAlive()) {
      // 输入文面板自己的富文本条留在面板里，并继续绑定写作条（与文档区浮动条互不抢焦点）
      const ed = stripEditor();
      if (ed) {
        state.editor = ed;
        state.block = ed._rt.block;
        state.onChange = ed._rt.onChange;
        state.active = true;
        state.bar.hidden = false;
        updateStates();
      } else {
        state.bar.hidden = true;
      }
    } else {
      state.bar.hidden = true;
    }
    syncFab();
  }

  function positionBar() {
    const bar = state.bar;
    const el = state.editor;
    if (!bar || !state.active) return;
    if (state.dockOwner === 'input') return;
    if (state.fixed) return;
    if (!el || !document.body.contains(el)) { deactivate(); return; }
    const anchor = (el.dataset && el.dataset.rtAnchor === 'self') ? el : (el.closest('.block') || el);
    const rect = anchor.getBoundingClientRect();
    const bw = bar.offsetWidth || 560;
    const bh = bar.offsetHeight || 60;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(8, Math.min(rect.left, Math.max(8, vw - bw - 8)));
    let top = rect.top - bh - 6;
    if (top < 8) {
      top = rect.bottom + 6;
      if (top + bh > vh - 8) top = Math.max(8, Math.min(vh - bh - 8, rect.top - bh - 6));
    }
    if (top < 0) top = 8;
    bar.style.left = Math.round(left) + 'px';
    bar.style.top = Math.round(top) + 'px';
  }

  function setCls(b, on) { if (b) b.classList.toggle('on', !!on); }
  function setSelVal(s, v) {
    if (!s) return;
    state.selectGuard = true;
    if (Array.from(s.options).some(o => o.value === v)) s.value = v;
    state.selectGuard = false;
  }

  function applyFontPick(key) {
    closePops();
    if (!key || !FONT_CSS[key]) return;
    cmdFontFamily(key);
    updateStates();
  }

  function markSizeRows() {
    const px = state.curPx || 0;
    if (state.sizeRows) state.sizeRows.forEach(r => r.classList.toggle('on', Number(r.dataset.px) === px));
  }

  function setSizeSelect(px) {
    const s = state.btns.size;
    if (!s) return;
    state.curPx = px;
    const lbl = s.querySelector('.rt-size-lbl');
    if (lbl) lbl.textContent = String(px);
    markSizeRows();
  }

  function updateStates() {
    if (!state.active || !state.bar) return;
    const el = state.editor;
    const b = state.btns;
    if (!el) return;
    const focused = document.activeElement === el;
    const sel = window.getSelection();
    let range = null;
    if (sel && sel.rangeCount) {
      const rr = sel.getRangeAt(0);
      if (el.contains(rr.commonAncestorContainer)) range = rr;
    }
    if (!range) range = state.savedRange;
    if (!range) return;
    const q = c => { try { return focused ? document.queryCommandState(c) : false; } catch (e) { return false; } };
    if (focused) {
      setCls(b.bold, q('bold'));
      setCls(b.italic, q('italic'));
      setCls(b.underline, q('underline'));
      setCls(b.strike, q('strikeThrough'));
      setCls(b.sup, q('superscript'));
      setCls(b.sub, q('subscript'));
    }
    const leaf = leafAt(el, range.startContainer, range.startOffset);
    const inUl = !!(leaf && leaf.tagName === 'LI' && leaf.parentNode && leaf.parentNode.tagName === 'UL');
    const inOl = !!(leaf && leaf.tagName === 'LI' && leaf.parentNode && leaf.parentNode.tagName === 'OL');
    setCls(b.ul, inUl);
    setCls(b.ol, inOl);
    const node = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    let cs = null;
    try { cs = node ? getComputedStyle(node) : null; } catch (e) { cs = null; }
    let align = '';
    if (leaf && leaf !== el) align = leaf.style.textAlign || getComputedStyle(leaf).textAlign || 'left';
    else if (cs) align = cs.textAlign || 'left';
    setCls(b.alignLeft, align === 'left' || align === 'start' || align === '');
    setCls(b.alignCenter, align === 'center');
    setCls(b.alignRight, align === 'right' || align === 'end');
    setCls(b.alignJustify, align === 'justify');
    if (cs && cs.fontSize) setSizeSelect(Math.round(parseFloat(cs.fontSize)));
    if (cs && b.font) {
      const info = fontInfoFromFamily(cs.fontFamily);
      state.curFontKey = info.key;
      const lbl = b.font.querySelector('.rt-font-lbl');
      if (lbl) lbl.textContent = info.label;
      if (state.fontRows) state.fontRows.forEach(r => r.classList.toggle('on', r.dataset.fontKey === info.key));
    }
    const lh = leaf && leaf !== el ? (leaf.style.lineHeight || '') : '';
    if (b.lh) {
      state.selectGuard = true;
      b.lh.value = Array.from(b.lh.options).some(o => o.value === lh) ? lh : '';
      state.selectGuard = false;
    }
    if (b.spaceBefore) {
      const mt = leaf && leaf !== el ? Math.round(parseFloat(leaf.style.marginTop) || 0) : 0;
      setSelVal(b.spaceBefore, String(mt));
    }
    if (b.spaceAfter) {
      const mb = leaf && leaf !== el ? Math.round(parseFloat(leaf.style.marginBottom) || 0) : 0;
      setSelVal(b.spaceAfter, String(mb));
    }
    if (b.columns) {
      const cc = leaf && leaf !== el ? (leaf.style.columnCount || '') : '';
      setSelVal(b.columns, cc === '2' ? '2' : '1');
    }
    if (b.dir) {
      const wm = leaf && leaf !== el ? (leaf.style.writingMode || '') : '';
      const dm = leaf && leaf !== el ? (leaf.style.direction || '') : '';
      setSelVal(b.dir, /vertical/.test(wm) ? 'vertical' : (dm === 'rtl' ? 'rtl' : (dm === 'ltr' ? 'ltr' : '')));
    }
    if (b.letter) {
      const ls = leaf && leaf !== el ? (leaf.style.letterSpacing || '') : '';
      setSelVal(b.letter, ls);
    }
    // 列表库当前生效项高亮
    if (state.libBtns && state.libBtns.length) {
      let n = leaf, ulEl = null, olEl = null;
      while (n && n !== el) {
        if (n.nodeType === 1 && n.tagName === 'UL' && !ulEl) ulEl = n;
        if (n.nodeType === 1 && n.tagName === 'OL' && !olEl) olEl = n;
        n = n.parentNode;
      }
      const eff = le => le ? (le.style.listStyleType || (le.tagName === 'UL' ? 'disc' : 'decimal')) : '';
      const ulS = eff(ulEl), olS = eff(olEl);
      state.libBtns.forEach(it => {
        const on = it.tag === 'UL' ? (!!ulEl && ulS === it.style) : (!!olEl && olS === it.style);
        it.el.classList.toggle('on', on);
      });
    }
    // 大小写 / 小型大写 当前生效项
    if (state.caseBtns && state.caseBtns.length) {
      let cur = '';
      try {
        const ccs = cs || (node ? getComputedStyle(node) : null);
        if (ccs) {
          const tt = ccs.textTransform || '';
          if (tt && tt !== 'none') cur = tt;
          else if (/small-caps/.test(ccs.fontVariantCaps || ccs.fontVariant || '')) cur = 'small-caps';
        }
      } catch (e) { cur = ''; }
      state.caseBtns.forEach(it => it.el.classList.toggle('on', it.val === cur));
    }
    updateHistoryButtons();
  }

  // ---------------- editor events ----------------
  function onInput(e) {
    const el = e.currentTarget;
    const rt = el._rt;
    if (!rt) return;
    try { foldWikiNearCaret(el); } catch (err) { /* ignore */ }
    rt.block.html = serializeHTML(el);
    rt.block.text = plainText(el);
    el.classList.toggle('is-empty', isEditorEmpty(el));
    if (rt.onChange) rt.onChange();
    historyPush(el, 'type');
    if (document.activeElement === el) updateStates();
  }

  function onKeydown(e) {
    const el = e.currentTarget;
    const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
    if (mod) {
      const k = String(e.key || '').toLowerCase();
      if (k === 'z') { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) cmdRedo(); else cmdUndo(); return; }
      if (k === 'y') { e.preventDefault(); e.stopPropagation(); cmdRedo(); return; }
      if (k === 'b') { e.preventDefault(); e.stopPropagation(); cmdSimple('bold'); return; }
      if (k === 'i') { e.preventDefault(); e.stopPropagation(); cmdSimple('italic'); return; }
      if (k === 'u') { e.preventDefault(); e.stopPropagation(); cmdSimple('underline'); return; }
    }
    if (e.key === 'Escape') {
      closePops();
      if (state.fxRow && !state.fxRow.hidden) { state.fxRow.hidden = true; return; }
      return;
    }
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'Backspace') {
      if (el._rt) el._rt.lastType = '';
    }
  }

  // 去掉网页复制带进来的首尾空段落（DeepSeek 的 html 常带 <p><br></p> 空壳）
  function trimOuterEmptyP(html) {
    if (!/<p[\s>]/i.test(html)) return html;
    let doc;
    try { doc = new DOMParser().parseFromString('<div id="t">' + html + '</div>', 'text/html'); } catch (e) { return html; }
    const root = doc.getElementById('t');
    if (!root) return html;
    const isEmptyP = n => n.nodeType === 1 && n.tagName === 'P' &&
      !(n.textContent || '').replace(/\u200b/g, '').trim() && !n.querySelector('.math-inline, hr, img');
    while (root.children.length > 1 && isEmptyP(root.firstElementChild)) root.removeChild(root.firstElementChild);
    while (root.children.length > 1 && isEmptyP(root.lastElementChild)) root.removeChild(root.lastElementChild);
    return root.innerHTML || html;
  }

  // 内部复制打标记：粘贴时区分「本编辑器内部复制」(保留颜色/高亮) 与「外部网页复制」(剥掉主题样式)
  function onCopy(e) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    const host = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement;
    if (!host || !host.closest || !host.closest('.rt-editor')) return;
    try { if (e.clipboardData) e.clipboardData.setData('application/x-skw-rt', '1'); } catch (err) { /* ignore */ }
  }

  // 提取 html 里的 <table> → 表格块（用于在段落里粘贴网页表格时生成表格块）
  function extractTablesFromHtml(html) {
    const out = { blocks: [], rest: html };
    if (!SKW.TableParse || !SKW.TableParse.blockFromTableEl) return out;
    let doc;
    try { doc = new DOMParser().parseFromString('<div id="rt-t">' + html + '</div>', 'text/html'); } catch (e) { return out; }
    const root = doc.getElementById('rt-t');
    if (!root) return out;
    const blocks = [];
    Array.from(root.querySelectorAll('table')).forEach(t => {
      try { if (t.closest('table') !== t) return; } catch (e2) { /* ignore */ }
      let b = null;
      try { b = SKW.TableParse.blockFromTableEl(t); } catch (e3) { b = null; }
      if (!b || !Array.isArray(b.headers) || !b.headers.length) return;
      blocks.push({ type: 'table', headers: b.headers, rows: b.rows || [], options: b.options || { headerRow: true }, spans: b.spans || {} });
      t.remove();
    });
    if (!blocks.length) return out;
    Array.from(root.querySelectorAll('p, div')).forEach(n => {
      if (!(n.textContent || '').replace(/\u200b/g, '').trim() && !n.querySelector('table, .math-inline, hr, img')) n.remove();
    });
    return { blocks, rest: root.innerHTML };
  }

  // 纯文本表格（Markdown 管道表 / TSV）→ 表格块；至少 2 行 2 列才认
  function textTableBlock(text) {
    if (!SKW.TableParse || !SKW.TableParse.parseStandalone) return null;
    const t = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!t) return null;
    const lines = t.split('\n').filter(l => l.trim());
    if (lines.length < 2) return null;
    if (!/\t/.test(t) && !/\|/.test(t)) return null;
    let b = null;
    try { b = SKW.TableParse.parseStandalone(t); } catch (e) { b = null; }
    if (!b || !Array.isArray(b.headers) || b.headers.length < 2) return null;
    return b;
  }

  // 粘贴核心：普通 Ctrl+V（onPaste）与工具栏「粘贴」按钮 / 粘贴捕获框共用同一套清洗、公式还原、表格成块逻辑
  function pastePayload(el, html, text, internal) {
    html = html || '';
    text = text || '';
    internal = !!internal;
    // 表格粘贴（网页 <table> / Markdown 管道表 / TSV）：生成表格块插在当前块之后，不压成一段文字
    let tableBlocks = [];
    if (!internal) {
      if (html && /<table[\s>]/i.test(html)) {
        const ex = extractTablesFromHtml(html);
        if (ex.blocks.length) { tableBlocks = ex.blocks; html = ex.rest; }
      }
      if (!tableBlocks.length && !html.trim()) {
        const tb = textTableBlock(text);
        if (tb) tableBlocks = [tb];
      }
    }
    const insertTables = () => {
      const block = el._rt && el._rt.block;
      if (!block || !SKW.Doc || !SKW.Doc.insertBlocksAfter) return false;
      const ok = SKW.Doc.insertBlocksAfter(block.id, tableBlocks);
      if (ok && SKW.app && SKW.app.toast) {
        SKW.app.toast('已把剪贴板表格粘成表格块（' + tableBlocks.map(b => (b.headers || []).length + ' 列 × ' + ((b.rows || []).length + 1) + ' 行').join('、') + '）');
      }
      return ok;
    };
    let insert = '';
    if (html && html.trim()) {
      // 网页复制的渲染公式（KaTeX/MathJax）→ 还原成 data-latex 的行内公式节点，别当文字粘进来
      if (SKW.MathClip && SKW.MathClip.hasMath(html)) html = SKW.MathClip.toInlineSpans(html);
      // 外部来源：剥掉网页主题样式（DeepSeek 暗色主题的黑底白字/字号/字体/边距）
      insert = sanitize(html, { foreign: !internal });
    } else if (!tableBlocks.length) insert = plainToHTML(text);
    insert = trimOuterEmptyP(insert);
    let inline = insert;
    const m = /^<p>([\s\S]*)<\/p>$/.exec(insert);
    if (m && !/<p[ >]/i.test(m[1]) && !/<(ul|ol|hr)[ >]/i.test(m[1])) inline = m[1];
    const onlyEmpty = !inline || inline === '<p><br></p>' ||
      (!inline.replace(/<[^>]+>/g, '').replace(/\u200b/g, '').trim() && !/math-inline|<hr|<img/i.test(inline));
    if (onlyEmpty) {
      if (tableBlocks.length) insertTables();
      return;
    }
    try { document.execCommand('insertHTML', false, inline); } catch (err) { /* ignore */ }
    Array.from(el.children).forEach(c => { if (c.tagName === 'DIV') renameToP(c); });
    hydrateMath(el);
    commit(el, 'cmd');
    if (tableBlocks.length) insertTables();
  }

  function onPaste(e) {
    const el = e.currentTarget;
    e.preventDefault();
    e.stopPropagation();
    const dt = e.clipboardData;
    if (!dt) return;
    let internal = false;
    try { internal = !!dt.getData('application/x-skw-rt'); } catch (e0) { internal = false; }
    pastePayload(el, dt.getData('text/html') || '', dt.getData('text/plain') || '', internal);
  }

  // ---------------- document level listeners ----------------
  function onSelectionChange() {
    if (!state.inited) return;
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    const host = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement;
    if (!host) return;
    if (state.editor && state.editor.contains(r.commonAncestorContainer)) {
      if (!state.active) activate(state.editor);
      state.savedRange = r.cloneRange();
      maybeApplyDefaultFormat(state.editor, r);
      updateStates();
      return;
    }
    if (!state.active) {
      const ed = host.closest ? host.closest('.rt-editor') : null;
      if (ed && ed._rt) {
        activate(ed);
        state.savedRange = r.cloneRange();
      }
    }
  }

  function onDocPointerDown(e) {
    if (!state.active) return;
    const t = e.target;
    if (t && t.closest && (t.closest('#rt-bar') || t.closest('#fab-rt') || t.closest('.fab-box') || t.closest('#top-dock') || t.closest('#inp-panel') || t.closest('#fml-panel'))) return;
    if (t && t.closest && t.closest('.rt-editor')) { closePops(); if (state.fxRow) state.fxRow.hidden = true; return; }
    deactivate();
  }

  function onDocMouseUp(e) {
    if (!state.painter || !state.editor) return;
    const t = e.target;
    if (t && t.closest && (t.closest('#rt-bar') || t.closest('.rt-editor'))) {
      if (t.closest('#rt-bar')) return;
    }
    setTimeout(() => {
      if (!state.painter || !state.editor) return;
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      const r = sel.getRangeAt(0);
      if (r.collapsed) return;
      if (!state.editor.contains(r.commonAncestorContainer)) return;
      applyPainter();
    }, 0);
  }

  // ---------------- mount ----------------
  function mount(el, block, opts) {
    opts = opts || {};
    if (!state.inited) init();
    const rt = { block: block, onChange: opts.onChange || function () {}, stack: [], idx: -1, lastType: '', lastTime: 0 };
    el._rt = rt;
    el.classList.add('rt-editor');
    if (typeof block.html === 'string' && block.html.trim()) {
      // 老数据里被网页粘贴带进来的暗色主题样式（DeepSeek 的 rgb(21,21,23) 底 / quote-cjk-patch 字体）→ 载入时清掉
      const foreignSig = /quote-cjk-patch|rgb\(21,\s*21,\s*23\)|rgb\(249,\s*250,\s*251\)/i.test(block.html);
      el.innerHTML = sanitize(block.html, { foreign: foreignSig });
    }
    else el.innerHTML = plainToHTML(block.text || '');
    normalizeInitial(el);
    hydrateMath(el);
    try { wikiFold(el); } catch (e) { /* ignore */ }
    el.classList.toggle('is-empty', isEditorEmpty(el));
    historyReset(el);
    el.addEventListener('focus', () => activate(el));
    el.addEventListener('pointerdown', () => activate(el));
    el.addEventListener('input', onInput);
    el.addEventListener('keydown', onKeydown);
    el.addEventListener('paste', onPaste);
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) { /* ignore */ }
    return el;
  }

  function onDocRender() {
    deactivate();
  }

  function init() {
    if (state.inited) return;
    state.inited = true;
    try { state.collapsed = localStorage.getItem('skw_rt_collapsed') === '1'; } catch (e) { state.collapsed = false; }
    // 默认关闭写作条（只有显式点开小方块才显示）
    try { state.off = localStorage.getItem('skw_rt_off') !== '0'; } catch (e) { state.off = true; }
    regDict();
    loadPresets();
    buildBar();
    if (SKW.FabBox) {
      SKW.FabBox.attach('rt', {
        icon: '<span class="fab-aa">Aa</span>',
        slot: 1,
        title: i18nT('写作条：点击展开 / 收起（可拖动）'),
        isOpen: () => fabOpenState(),
        onToggle: next => toggleBarOpen(next)
      });
    }
    if (state.off) state.bar.hidden = true;
    state.armed = false;
    syncFab();
    window.addEventListener('skw-lang-change', () => { syncFab(); });
    document.addEventListener('selectionchange', onSelectionChange);
    document.addEventListener('copy', onCopy);
    document.addEventListener('pointerdown', onDocPointerDown, true);
    document.addEventListener('mouseup', onDocMouseUp);
    // 黄色 wiki 链接：单击跳转（延迟 230ms 让双击可还原源码；拖选文字时不跳）；离开编辑区时折叠
    let wikiClickTimer = null;
    document.addEventListener('click', function (e) {
      const t = e.target;
      const a = t && t.closest ? t.closest('.skw-wlink, .wikilink[data-wikilink]') : null;
      if (!a) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.rangeCount) return;
      e.preventDefault();
      e.stopPropagation();
      const raw = a.getAttribute('data-wlink') || a.getAttribute('data-wikilink') || a.textContent;
      if (wikiClickTimer) clearTimeout(wikiClickTimer);
      wikiClickTimer = setTimeout(() => { wikiClickTimer = null; openWikiLink(raw); }, 230);
    }, true);
    document.addEventListener('dblclick', function (e) {
      const t = e.target;
      const a = t && t.closest ? t.closest('.skw-wlink, .wikilink[data-wikilink]') : null;
      if (!a) return;
      if (wikiClickTimer) { clearTimeout(wikiClickTimer); wikiClickTimer = null; }
      const ed = a.closest('.rt-editor');
      if (!ed || ed.getAttribute('contenteditable') === 'false') return;
      e.preventDefault();
      e.stopPropagation();
      revealWikiSource(a, ed);
    }, true);
    document.addEventListener('focusout', function (e) {
      const t = e.target;
      const ed = t && t.closest ? t.closest('.rt-editor') : null;
      if (ed && ed._rt) { try { wikiFold(ed); } catch (err) { /* ignore */ } }
    }, true);
    window.addEventListener('resize', () => { if (state.active) positionBar(); });
    document.addEventListener('scroll', e => {
      if (!state.active) return;
      // 下拉弹层内部滚动（字体列表等）不关弹层，否则一滚就消失
      const t = e.target;
      if (t && t.closest && t.closest('.rt-pop')) return;
      positionBar(); closePops();
    }, true);
  }

  // 供 RichBlocks（标题/引用块）调用的命令分发 + 生命周期
  function command(name, arg) {
    switch (name) {
      case 'bold': return cmdSimple('bold');
      case 'italic': return cmdSimple('italic');
      case 'underline': return cmdSimple('underline');
      case 'strike': return cmdSimple('strikeThrough');
      case 'align': return cmdAlign(arg);
      case 'indent': return cmdIndent(Number(arg) || 0);
      case 'lineHeight': return cmdLineHeight(arg);
      case 'spacing': return cmdSpacing(arg && arg.side, arg && arg.px);
      case 'border': return cmdBorder(arg);
      case 'shade': return cmdShade(arg);
      case 'list': return cmdList(arg);
      case 'listFormat': return cmdListFormat(arg && arg.tag, arg && arg.style);
      case 'listRestart': return cmdListRestart();
      case 'listLevel': return cmdListLevel(Number(arg) || 0);
      case 'multilevel': return cmdMultiLevel();
      case 'sup': return cmdSimple('superscript');
      case 'sub': return cmdSimple('subscript');
      case 'case': return cmdTextCase(arg);
      case 'scale': return cmdTextScale(arg);
      case 'direction': return cmdDirection(arg);
      case 'fontFamily': return cmdFontFamily(arg);
      case 'fontSize': return cmdFontSize(arg);
      case 'color': return cmdColor(arg);
      case 'highlight': return cmdHighlight(arg);
      case 'clear': return clearFormat();
      default: return null;
    }
  }

  function resetHistory(el) { if (el) historyReset(el); }
  function activateEditor(el) { activate(el); }

  SKW.RichText = {
    init: init,
    mount: mount,
    onDocRender: onDocRender,
    sanitize: sanitize,
    serializeHTML: serializeHTML,
    plainText: plainText,
    plainToHTML: plainToHTML,
    hydrateMath: hydrateMath,
    isEditorEmpty: isEditorEmpty,
    command: command,
    resetHistory: resetHistory,
    activate: activateEditor,
    deactivate: deactivate,
    setFixed: setFixed,
    setOff: setOff,
    toggleBar: toggleBarOpen,
    insertInlineFormula: insertInlineFormula,
    makeWikiLink: makeWikiLink,
    wikiFold: wikiFold,
    openWikiLink: openWikiLink,
    closeBar: closeBar,
    onDock: onDock,
    onUndock: onUndock,
    state: state
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
