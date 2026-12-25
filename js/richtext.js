/* SKW.RichText — 文本块（paragraph）富文本编辑器 + 浮动格式工具栏
 * 只作用于 type:'paragraph' 文本块；数据存 block.html（净化后的 HTML），block.text 继续同步为纯文本（向后兼容）。
 * 本地离线，不调 API。搭配 css/richtext.css。
 */
(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};
  if (SKW.RichText) return;

  const FONT_CSS = {
    mono: '"Cascadia Code","JetBrains Mono",Consolas,"Courier New",monospace',
    sans: '"Segoe UI","PingFang SC","Microsoft YaHei",system-ui,sans-serif',
    serif: 'Georgia,"Times New Roman","Songti SC","SimSun",serif'
  };
  const SIZES = [12, 13, 14, 15, 16, 18, 20, 24, 28, 32, 40, 48];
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
  const LH_OPTS = [['', '行距'], ['1', '1.0 单倍'], ['1.15', '1.15'], ['1.5', '1.5 倍'], ['1.75', '1.75'], ['2', '2.0 双倍'], ['2.5', '2.5 倍'], ['3', '3.0 三倍']];
  const OL_STYLES = [['decimal', '1. 2. 3.'], ['lower-alpha', 'a. b. c.'], ['upper-alpha', 'A. B. C.'], ['lower-roman', 'i. ii. iii.'], ['upper-roman', 'I. II. III.']];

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
    divider: '<path d="M2 8h12" stroke-width="1.7"/><path d="M4 5.2v1.2M8 5.2v1.2M12 5.2v1.2" opacity=".55"/>'
  };
  const svg = body => '<svg viewBox="0 0 16 16" aria-hidden="true">' + body + '</svg>';

  // ---------------- state ----------------
  const state = {
    inited: false, bar: null, rows: null, btns: {}, fxRow: null, fxInput: null,
    editor: null, block: null, onChange: null, savedRange: null,
    active: false, collapsed: false, painter: null, selectGuard: false,
    fixed: false, dockedBody: null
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
    'list-style-type', 'list-style', 'white-space', 'height'];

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
    return c.innerHTML;
  }

  function plainText(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll('.math-inline').forEach(m => {
      m.replaceWith(c.ownerDocument.createTextNode('$' + (m.getAttribute('data-latex') || '') + '$'));
    });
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
        if (val === 'vertical') {
          l.style.writingMode = 'vertical-rl';
          l.style.textOrientation = 'upright';
          l.style.height = '220px';
        } else {
          l.style.removeProperty('writing-mode');
          l.style.removeProperty('text-orientation');
          l.style.removeProperty('height');
        }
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
    }
    const r3 = getEditorRange();
    affectedLeaves(el, r3).forEach(l => {
      if (l === el) { l.removeAttribute('style'); return; }
      l.removeAttribute('style');
    });
    commit(el, 'cmd');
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

  function popRow(label, control) {
    const row = document.createElement('div');
    row.className = 'rt-pop-row';
    const lab = document.createElement('span');
    lab.textContent = label;
    row.append(lab, control);
    return row;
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
    grip.title = '拖动到顶部停靠区（Home / Create 下方）固定工具栏';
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

    // row 1: undo/redo · font family / size · B I U S · color / highlight · code / fx · painter / clear · collapse
    B.undo = btn(svg(ICON.undo), '撤销 (Ctrl+Z)', null);
    B.undo.addEventListener('click', () => cmdUndo());
    B.redo = btn(svg(ICON.redo), '重做 (Ctrl+Shift+Z / Ctrl+Y)', () => cmdRedo());
    row1.append(B.undo, B.redo, sep());

    B.font = selectEl([['', '字体'], ['mono', '等宽'], ['sans', '无衬线'], ['serif', '衬线']], '字体族（等宽 / 无衬线 / 衬线）', v => cmdFontFamily(v));
    B.size = selectEl([['', '字号']].concat(SIZES.map(n => [String(n), n + ' px'])).concat([['custom', '自定义…']]), '字号（含自定义）', (v, s) => {
      if (v === 'custom') {
        if (state.sizeCustom) {
          state.sizeCustom.hidden = false;
          state.sizeCustom.value = '';
          state.sizeCustom.focus();
        }
        return;
      }
      if (v) cmdFontSize(Number(v));
    });
    const sizeCustom = document.createElement('input');
    sizeCustom.type = 'number';
    sizeCustom.className = 'rt-size-custom';
    sizeCustom.min = '8';
    sizeCustom.max = '96';
    sizeCustom.placeholder = 'px';
    sizeCustom.title = '自定义字号（px），回车应用';
    sizeCustom.hidden = true;
    sizeCustom.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const n = Number(sizeCustom.value);
        if (n >= 8 && n <= 96) cmdFontSize(n);
        sizeCustom.hidden = true;
        state.selectGuard = false;
      } else if (e.key === 'Escape') {
        e.preventDefault();
        sizeCustom.hidden = true;
        state.selectGuard = false;
      }
    });
    sizeCustom.addEventListener('blur', () => { sizeCustom.hidden = true; });
    state.sizeCustom = sizeCustom;
    row1.append(B.font, B.size, sizeCustom, sep());

    B.bold = btn('<span class="rt-glyph b">B</span>', '加粗 (Ctrl+B)', () => cmdSimple('bold'));
    B.italic = btn('<span class="rt-glyph i">I</span>', '斜体 (Ctrl+I)', () => cmdSimple('italic'));
    B.underline = btn('<span class="rt-glyph u">U</span>', '下划线 (Ctrl+U)', () => cmdSimple('underline'));
    B.strike = btn('<span class="rt-glyph s">S</span>', '删除线', () => cmdSimple('strikeThrough'));
    row1.append(B.bold, B.italic, B.underline, B.strike, sep());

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

    // row 2: lists · indent · align · line-height · spacing · border · shading · more
    B.ul = btn(svg(ICON.ul), '无序列表', () => cmdList('UL'));
    B.ol = btn(svg(ICON.ol), '有序列表', () => cmdList('OL'));
    row2.append(B.ul, B.ol, sep());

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
    B.olStyle = selectEl(OL_STYLES, '有序列表编号样式', v => cmdListStyle(v));
    morePop.appendChild(popRow('有序样式', B.olStyle));
    B.columns = selectEl([['1', '单栏'], ['2', '双栏']], '分栏', v => cmdColumn(v));
    morePop.appendChild(popRow('分栏', B.columns));
    B.dir = selectEl([['', '横排'], ['vertical', '竖排']], '文字方向', v => cmdDirection(v));
    morePop.appendChild(popRow('文字方向', B.dir));
    B.letter = selectEl([['', '默认'], ['0.5px', '0.5 px'], ['1px', '1 px'], ['2px', '2 px'], ['4px', '4 px']], '字符间距 / 缩放', v => cmdLetterSpacing(v));
    morePop.appendChild(popRow('字符间距', B.letter));
    morePop.appendChild(popBtn('插入分隔线', () => insertDivider()));
    morePop.appendChild(popBtn('分栏 / 竖排 / 间距复位', () => {
      cmdColumn('1'); cmdDirection(''); cmdLetterSpacing('');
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

  // ---------------- 固定 / 停靠到顶部 ----------------
  function updatePinMenu() {
    if (state.pinFixed) state.pinFixed.hidden = !!state.fixed;
    if (state.pinFloat) state.pinFloat.hidden = !state.fixed;
    if (state.bar) state.bar.classList.toggle('rt-fixed', !!state.fixed);
  }

  function setFixed(on) {
    on = !!on;
    if (!state.bar) return;
    if (on) {
      state.fixed = true;
      state.collapsed = false;
      if (state.bar) state.bar.classList.remove('collapsed');
      if (SKW.TopDock && SKW.TopDock.open) SKW.TopDock.open('rt');
      updatePinMenu();
      return;
    }
    if (!state.fixed && !state.dockedBody) { updatePinMenu(); return; }
    state.fixed = false;
    if (SKW.TopDock && SKW.TopDock.isOpen && SKW.TopDock.isOpen('rt')) {
      SKW.TopDock.close('rt');
    } else {
      onUndock(false);
    }
    if (state.active) { state.bar.hidden = false; positionBar(); }
    updatePinMenu();
  }

  // TopDock 创建好顶部面板后调用：把工具栏搬进顶部停靠区
  function onDock(bodyEl) {
    if (!state.bar) return;
    state.fixed = true;
    state.dockedBody = bodyEl;
    closePops();
    if (state.fxRow) state.fxRow.hidden = true;
    if (state.bar.parentNode !== bodyEl) bodyEl.appendChild(state.bar);
    state.bar.hidden = false;
    state.bar.classList.add('rt-docked');
    state.bar.classList.remove('collapsed');
    updatePinMenu();
    if (state.active) updateStates();
  }

  // TopDock 移除面板时调用：把工具栏搬回 body（hide=true 时一并收起）
  function onUndock(hide) {
    state.fixed = false;
    state.dockedBody = null;
    if (!state.bar) return;
    if (state.bar.parentNode !== document.body) document.body.appendChild(state.bar);
    state.bar.classList.remove('rt-docked');
    state.bar.classList.toggle('collapsed', !!state.collapsed);
    closePops();
    if (hide) {
      deactivate();
    } else if (state.active) {
      state.bar.hidden = false;
      positionBar();
    } else {
      state.bar.hidden = true;
    }
    updatePinMenu();
  }

  function closeBar() {
    state.fixed = false;
    if (SKW.TopDock && SKW.TopDock.isOpen && SKW.TopDock.isOpen('rt')) {
      SKW.TopDock.close('rt', { hide: true });
    } else {
      onUndock(true);
    }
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
  function activate(el) {
    if (!el || !el._rt) return;
    if (el.getAttribute && el.getAttribute('contenteditable') === 'false') return;
    if (state.editor === el && state.active) { positionBar(); return; }
    state.editor = el;
    state.block = el._rt.block;
    state.onChange = el._rt.onChange;
    state.active = true;
    state.painter = null;
    updatePainterBtn();
    closePops();
    if (state.fxRow) state.fxRow.hidden = true;
    const sel = window.getSelection();
    if (sel && sel.rangeCount) {
      const r = sel.getRangeAt(0);
      if (el.contains(r.commonAncestorContainer)) state.savedRange = r.cloneRange();
    }
    state.bar.hidden = false;
    updateHistoryButtons();
    updateStates();
    positionBar();
    requestAnimationFrame(positionBar);
  }

  function deactivate() {
    if (!state.bar) return;
    if (!state.fixed) state.bar.hidden = true;
    state.active = false;
    state.editor = null;
    state.block = null;
    state.onChange = null;
    state.savedRange = null;
    state.painter = null;
    closePops();
    if (state.fxRow) state.fxRow.hidden = true;
  }

  function positionBar() {
    const bar = state.bar;
    const el = state.editor;
    if (!bar || !state.active) return;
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

  function setSizeSelect(px) {
    const s = state.btns.size;
    if (!s) return;
    state.selectGuard = true;
    s.querySelectorAll('option[data-tmp]').forEach(o => o.remove());
    if (Array.from(s.options).some(o => o.value === String(px))) {
      s.value = String(px);
    } else {
      const o = document.createElement('option');
      o.value = '__cur';
      o.dataset.tmp = '1';
      o.textContent = px + ' px';
      s.appendChild(o);
      s.value = '__cur';
    }
    state.selectGuard = false;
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
      const fam = String(cs.fontFamily || '').toLowerCase();
      let key = 'sans';
      if (/consol|cascadia|jetbrains|courier|monospace/.test(fam)) key = 'mono';
      else if (/georgia|times new roman|songti|simsun|\bserif\b/.test(fam) && !/sans-serif|segoe|yahei|pingfang|system-ui/.test(fam)) key = 'serif';
      state.selectGuard = true;
      b.font.value = key;
      state.selectGuard = false;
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
      setSelVal(b.dir, /vertical/.test(wm) ? 'vertical' : '');
    }
    if (b.letter) {
      const ls = leaf && leaf !== el ? (leaf.style.letterSpacing || '') : '';
      setSelVal(b.letter, ls);
    }
    updateHistoryButtons();
  }

  // ---------------- editor events ----------------
  function onInput(e) {
    const el = e.currentTarget;
    const rt = el._rt;
    if (!rt) return;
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

  function onPaste(e) {
    const el = e.currentTarget;
    e.preventDefault();
    e.stopPropagation();
    const dt = e.clipboardData;
    if (!dt) return;
    let html = dt.getData('text/html') || '';
    const text = dt.getData('text/plain') || '';
    let internal = false;
    try { internal = !!dt.getData('application/x-skw-rt'); } catch (e0) { internal = false; }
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
    if (t && t.closest && (t.closest('#rt-bar') || t.closest('#top-dock'))) return;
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
    buildBar();
    document.addEventListener('selectionchange', onSelectionChange);
    document.addEventListener('copy', onCopy);
    document.addEventListener('pointerdown', onDocPointerDown, true);
    document.addEventListener('mouseup', onDocMouseUp);
    window.addEventListener('resize', () => { if (state.active) positionBar(); });
    document.addEventListener('scroll', () => {
      if (state.active) { positionBar(); closePops(); }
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
    closeBar: closeBar,
    onDock: onDock,
    onUndock: onUndock,
    state: state
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
