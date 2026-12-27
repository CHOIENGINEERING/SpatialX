// SKW.MathClip —— 从网页（DeepSeek / 任意 KaTeX·MathJax 页面）复制公式后，
// 把渲染产物还原成 LaTeX 源码。
// 网页复制的 text/plain 是 KaTeX 渲染后的「扁平文字」（分式/上下标/求和限全丢），
// 真正的 LaTeX 藏在 text/html 里 <annotation encoding="application/x-tex"> 中。
// 但如果选区只框住公式本身，Chrome 的 CF_HTML 片段里只有 katex-html 的
// <span class="base">/<span class="mord">/vlist 布局（没有 .katex 外壳、没有 annotation），
// 这里再从 katex-html 结构反推回 LaTeX（katexHtmlToTex）。
(function () {
  const SKW = window.SKW = window.SKW || {};

  // 零宽字符 + 数学不可见运算符（U+2061 函数应用、U+2062×、U+2063、U+2064）
  const ZW = /[\u200b\u200c\u200d\u2060\ufeff\u2061\u2062\u2063\u2064]/g;
  const GREEK = {
    α: '\\alpha', β: '\\beta', γ: '\\gamma', δ: '\\delta', ε: '\\epsilon', ζ: '\\zeta',
    η: '\\eta', θ: '\\theta', ι: '\\iota', κ: '\\kappa', λ: '\\lambda', μ: '\\mu',
    ν: '\\nu', ξ: '\\xi', π: '\\pi', ρ: '\\rho', σ: '\\sigma', τ: '\\tau',
    υ: '\\upsilon', φ: '\\phi', χ: '\\chi', ψ: '\\psi', ω: '\\omega',
    Γ: '\\Gamma', Δ: '\\Delta', Θ: '\\Theta', Λ: '\\Lambda', Ξ: '\\Xi', Π: '\\Pi',
    Σ: '\\Sigma', Φ: '\\Phi', Ψ: '\\Psi', Ω: '\\Omega',
    ϵ: '\\epsilon', ϑ: '\\vartheta', ϱ: '\\varrho', ϕ: '\\varphi', ς: '\\varsigma'
  };
  const MO = {
    '−': '-', '–': '-', '·': '\\cdot ', '⋅': '\\cdot ', '×': '\\times ', '÷': '\\div ',
    '∑': '\\sum ', '∏': '\\prod ', '∫': '\\int ', '∮': '\\oint ',
    '≤': '\\le ', '≥': '\\ge ', '≠': '\\ne ', '≈': '\\approx ', '≡': '\\equiv ',
    '→': '\\to ', '←': '\\leftarrow ', '⇒': '\\Rightarrow ', '∞': '\\infty ',
    '∂': '\\partial ', '±': '\\pm ', '∓': '\\mp ', '∈': '\\in ', '…': '\\ldots ',
    '⋯': '\\cdots ', '∘': '\\circ ', '°': '^\\circ ', '′': "'", '″': "''",
    '∼': '\\sim ', '∝': '\\propto ', '√': '\\sqrt ', '∇': '\\nabla ', '⊗': '\\otimes ',
    '∐': '\\coprod ', '≃': '\\simeq ', '≅': '\\cong ', '≪': '\\ll ', '≫': '\\gg ',
    '⇐': '\\Leftarrow ', '⇔': '\\Leftrightarrow ', '↔': '\\leftrightarrow ', '↦': '\\mapsto ',
    '↑': '\\uparrow ', '↓': '\\downarrow ', '∉': '\\notin ', '⊂': '\\subset ', '⊆': '\\subseteq ',
    '⊃': '\\supset ', '⊇': '\\supseteq ', '∪': '\\cup ', '∩': '\\cap ', '∅': '\\emptyset ',
    '∀': '\\forall ', '∃': '\\exists ', '∧': '\\wedge ', '∨': '\\vee ', '¬': '\\neg ',
    '⊕': '\\oplus ', '⋮': '\\vdots ', '⋱': '\\ddots ', '∙': '\\bullet ', '‴': "'''",
    '∠': '\\angle ', '△': '\\triangle ', '⟨': '\\langle ', '⟩': '\\rangle ', '‖': '\\|',
    '⌊': '\\lfloor ', '⌋': '\\rfloor ', '⌈': '\\lceil ', '⌉': '\\rceil ',
    'ℓ': '\\ell ', 'ℏ': '\\hbar ', 'ℜ': '\\Re ', 'ℑ': '\\Im ', 'ℵ': '\\aleph ',
    '≲': '\\lesssim ', '≳': '\\gtrsim ', '≺': '\\prec ', '≻': '\\succ ',
    '⊥': '\\perp ', '∥': '\\parallel ', '∗': '\\ast ', '⋆': '\\star ', '†': '\\dagger ', '‡': '\\ddagger ',
    '‐': '-', '—': '-', '⁄': '/', '∣': '|', '∶': ':', '∕': '/', '⟂': '\\perp '
  };
  const BIG_OPS = /^\\(sum|prod|int|oint|bigcup|bigcap)\s*$/;

  const hasMath = html => /class="[^"]*\bkatex\b|katex-mathml|katex-display|mjx-container|data-latex=|<math[\s>]/i.test(String(html || '')) || looksKatexHtml(html);

  // ---------- KaTeX HTML 片段识别 ----------
  // 选区只框住渲染公式时，Chrome 剪贴板 HTML 只剩 katex-html 内部的 base/mord/vlist 片段
  const KATEX_HTML_HINT = /KaTeX_(?:Main|Math|AMS|Size|Caligraphic|Fraktur|Typewriter|SansSerif|Sans-Serif)|class="[^"]*\b(?:vlist-t|msupsub|katex-html|frac-line|op-limits|delimsizing|mtable|cjk_fallback|op-symbol|mord|mrel|mbin|mspace|strut)\b/;
  const KATEX_TOP_CLASSES = ['base', 'katex-html', 'katex', 'katex-display'];

  function looksKatexHtml(html) {
    return KATEX_HTML_HINT.test(String(html || ''));
  }

  function elHas(el, k) {
    return !!(el && el.classList && el.classList.contains(k));
  }

  // 解析出来的 html 是不是「只有 katex-html 片段」的纯公式
  function isKatexOnlyDoc(doc) {
    const body = doc && doc.body;
    if (!body) return false;
    const els = Array.from(body.children);
    if (!els.length) return false;
    const allKatex = els.every(el => KATEX_TOP_CLASSES.some(k => elHas(el, k)) || elHas(el, 'strut'));
    if (!allKatex) return false;
    const stray = Array.from(body.childNodes).filter(n => n.nodeType === 3).map(n => n.nodeValue || '').join('').replace(/\s+/g, '');
    return !stray;
  }

  // 按文档顺序收集所有顶层数学元素（.katex / .katex-display / 裸 .katex-html / 裸 .base 片段 / MathJax）
  // 裸片段指选区只框住渲染公式时 Chrome 剪贴板里只剩 .katex-html 或 .base 的情况；
  // 多段行内公式之间还夹着 ", " 文本节点，旧的 isKatexOnlyDoc 会因此整段漏掉。
  function collectMathRoots(root) {
    const out = [];
    const rec = el => {
      const kids = el.children || [];
      for (let i = 0; i < kids.length; i++) {
        const ch = kids[i];
        if (elHas(ch, 'katex') || elHas(ch, 'katex-display')) { out.push(ch); continue; }
        if (ch.tagName && /^(mjx-container|math)$/i.test(ch.tagName)) { out.push(ch); continue; }
        if (elHas(ch, 'katex-html') || elHas(ch, 'base')) { out.push(ch); continue; }
        rec(ch);
      }
    };
    if (root) rec(root);
    return out;
  }

  // ---------- Unicode 度数/希腊字母/运算符 规范化（LaTeX 源码里残留 ° ∘ ○ π 等） ----------
  // 不碰 \text{...} 里的文字（中文/单位里的 ° 留给 KaTeX 文本字体渲染）
  function normalizeTex(tex) {
    let s = String(tex == null ? '' : tex);
    if (!s) return '';
    s = s.replace(/[\u200b\u200c\u200d\u2060\ufeff\u2061\u2062\u2063\u2064]/g, '');
    const parts = s.split(/(\\text\{[^{}]*\})/g);
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 1) continue; // \text{...} 原样保留
      let seg = parts[i];
      // 度数符号 / 圆圈 → 上标 \circ（° 和 ∘ 都还原为 ^{\circ}，绝不留裸字符变 tofu）
      seg = seg.replace(/[°∘○º˚]/g, '^{\\circ}');
      // 数学 Unicode（希腊字母、运算符）
      seg = seg.replace(/([\u0391-\u03c9\u03d0-\u03f6\u2212-\u2216\u00b1\u00b7\u00d7\u00f7\u2264\u2265\u2260\u2248\u2192\u2190\u21d2\u221e\u2202\u2234\u22ef\u2211\u220f\u222b\u221a\u2218])/g, ch => {
        if (GREEK[ch]) return GREEK[ch] + ' ';
        if (MO[ch] != null) return MO[ch];
        return ch;
      });
      parts[i] = seg;
    }
    return parts.join('');
  }

  // 网页渲染后的「扁平公式文字」→ LaTeX（DeepSeek 复制没带 HTML 或 HTML 缺 annotation 时的兜底修复）
  // 特征：∘/° 是基线上的小圈、KaTeX 分式 DOM 顺序是「分母 分子」（\frac{\pi}{6} → "6 π"）、
  //      π rad 没有间距、逗号后的多段公式黏在一起。
  function flatToTex(text) {
    let s = String(text == null ? '' : text);
    if (!s.trim()) return '';
    s = s.replace(/[\u200b\u200c\u200d\u2060\ufeff\u2061\u2062\u2063\u2064]/g, '')
      .replace(/\u00a0/g, ' ')
      .replace(/\s*\n\s*/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    // ① 度数/圆圈符号
    s = s.replace(/\s*[°∘○º˚]\s*/g, '^{\\circ} ');
    // ② Unicode 数学字符 → LaTeX 命令
    let out = '';
    for (const ch of s) {
      if (GREEK[ch]) { out += ' ' + GREEK[ch] + ' '; continue; }
      if (MO[ch] != null) { out += ' ' + MO[ch] + ' '; continue; }
      out += ch;
    }
    s = out.replace(/\s+/g, ' ').trim();
    // ③ 函数名 / 单位词
    s = s.replace(/(?<!\\)\b(sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|coth|log|ln|lg|exp|max|min|lim)\b/g, '\\$1 ');
    s = s.replace(/(?<!\\)\brad\b/g, '\\,\\mathrm{rad}');
    s = s.replace(/(?<!\\)\bdeg\b/g, '\\,\\mathrm{deg}');
    // ④ 扁平分式还原：KaTeX vlist DOM 顺序是「分母 分子」，例如 "6 \pi" 其实是 \frac{\pi}{6}
    if (/\\circ/.test(s)) {
      s = s.replace(/(=\s*)(\d+(?:\.\d+)?)\s+(\\pi\b|[A-Za-z])(?=\s*(?:[,;，；]|$))/g, '$1\\frac{$3}{$2}');
    }
    // ⑤ 多段公式之间的逗号/分号 → ,\quad（至少两个等式才展开，避免动单等式里的普通逗号）
    if ((s.match(/=/g) || []).length >= 2) {
      s = s.replace(/\s*[,;，；]\s*(?=\S)/g, ',\\quad ');
    }
    // ⑥ 收尾空格
    s = s.replace(/\s+\\,/g, '\\,').replace(/\s+\\quad/g, '\\quad').replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').trim();
    return s;
  }

  // 公式源码统一入口：修 Unicode 坏字符；若是扁平文字则按 flatToTex 还原
  function repairTex(tex) {
    const raw = String(tex == null ? '' : tex);
    if (!raw) return '';
    if (looksFlattened(raw) && !/\\[a-zA-Z]+/.test(raw)) {
      const fx = flatToTex(raw);
      if (fx) return fx;
    }
    return normalizeTex(raw);
  }

  // ---------- KaTeX HTML 片段 → LaTeX（annotation 缺失、只剩 katex-html 时的还原） ----------
  function katexHtmlToTex(root) {
    if (!root) return '';
    const FONT_CMDS = {
      mathrm: 'mathrm', mathbf: 'mathbf', mathit: 'mathit', mathbb: 'mathbb',
      mathcal: 'mathcal', mathfrak: 'mathfrak', mathsf: 'mathsf', mathtt: 'mathtt',
      boldsymbol: 'boldsymbol'
    };
    const FUNC_RE = /^(?:sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|coth|log|ln|lg|exp|lim|max|min|sup|inf|det|dim|ker|deg|gcd|hom|arg|Pr)$/;
    const ACCENTS = {
      '^': 'hat', 'ˆ': 'hat', '~': 'tilde', '˜': 'tilde', 'ˉ': 'bar', '¯': 'bar',
      '˙': 'dot', '¨': 'ddot', 'ˇ': 'check', '´': 'acute', '`': 'grave',
      '→': 'vec', '⟶': 'vec', '̂': 'hat', '̃': 'tilde', '̄': 'bar', '̇': 'dot'
    };

    function topEm(el) {
      const st = (el && el.getAttribute && el.getAttribute('style')) || '';
      const m = /(?:^|;)\s*top:\s*(-?[\d.]+)em/.exec(st);
      return m ? parseFloat(m[1]) : 0;
    }

    // vlist 条目的基线支撑高度（<span class="pstrut" style="height:2.7em">）
    function pstrutEm(el) {
      const p = el && el.querySelector ? el.querySelector('.pstrut') : null;
      if (!p) return null;
      const m = /(?:^|;)\s*height:\s*(-?[\d.]+)em/.exec(p.getAttribute('style') || '');
      return m ? parseFloat(m[1]) : null;
    }

    function symText(s) {
      let out = '';
      const str = String(s || '').replace(ZW, '');
      for (const ch of str) {
        if (ch === ' ' || ch === '\n' || ch === '\t' || ch === '\u00a0') continue;
        if (GREEK[ch]) { out += GREEK[ch] + ' '; continue; }
        if (MO[ch] != null) { out += MO[ch]; continue; }
        if (ch >= '\ue000' && ch <= '\uf8ff') continue; // KaTeX 叠加字形（\not 的斜线等）
        if ('{}%#&_$'.includes(ch)) { out += '\\' + ch; continue; }
        out += ch;
      }
      return out;
    }

    function rawText(el) {
      return String((el && el.textContent) || '').replace(ZW, '').trim();
    }

    function itemSpans(vlistEl) {
      if (!vlistEl) return [];
      return Array.from(vlistEl.children).filter(ch => ch.tagName === 'SPAN');
    }

    function firstRowVlist(el) {
      if (!el) return null;
      let t = null;
      for (const ch of Array.from(el.children)) if (elHas(ch, 'vlist-t')) { t = ch; break; }
      if (!t) t = el.querySelector('.vlist-t');
      if (!t) return null;
      let r = null;
      for (const ch of Array.from(t.children)) if (elHas(ch, 'vlist-r')) { r = ch; break; }
      if (!r) return null;
      for (const ch of Array.from(r.children)) if (elHas(ch, 'vlist')) return ch;
      return null;
    }

    function itemTex(item) {
      if (!item) return '';
      let out = '';
      for (const n of Array.from(item.childNodes)) {
        if (n.nodeType === 3) { out += symText(n.nodeValue); continue; }
        if (n.nodeType !== 1) continue;
        if (elHas(n, 'pstrut')) continue;
        if (elHas(n, 'msupsub')) { const sc = scriptOf(n); out = attachScripts(out, sc.sub, sc.sup); continue; }
        out += walk(n);
      }
      return out;
    }

    function attachScripts(base, sub, sup) {
      // base 已带上下标（例如 \left(...\right)^{2} 的嵌套），避免重复叠 {}；保持原顺序 sub 后 sup
      let b = base;
      if (!b) b = '{}';
      else if (!/^(?:[A-Za-z0-9]|\\[A-Za-z]+ ?|\\operatorname\{[^{}]*\}|\([^()]*\))$/.test(b) && !/^\\left[\s\S]*\\right[^\s]*\s*$/.test(b)) {
        b = '{' + b + '}';
      }
      if (sup && /^'+$/.test(sup) && !sub) return b + sup;
      return b + (sub ? '_{' + sub + '}' : '') + (sup ? '^{' + sup + '}' : '');
    }

    function scriptOf(el) {
      const t = el.querySelector('.vlist-t') || el;
      const rows = Array.from(t.children || []).filter(x => elHas(x, 'vlist-r'));
      if (!rows.length) return { sub: '', sup: '' };
      let row1 = null;
      for (const ch of Array.from(rows[0].children)) if (elHas(ch, 'vlist')) { row1 = ch; break; }
      if (!row1) return { sub: '', sup: '' };
      const recs = itemSpans(row1).map(it => ({ top: topEm(it), pstrut: pstrutEm(it), tex: itemTex(it) })).filter(r => r.tex);
      let sub = '', sup = '';
      if (recs.length >= 2) {
        const hi = recs.reduce((a, b) => (b.top < a.top ? b : a));
        const lo = recs.reduce((a, b) => (b.top > a.top ? b : a));
        sup = hi.tex; sub = lo.tex;
      } else if (recs.length === 1) {
        // 单个上下标：按它相对基线的垂直位置判别（抬高=上标，下沉=下标）。
        // 不能看 vlist-r 行数：KaTeX 0.16 下标会多一行 vlist-s，旧版上标也是两行，
        // 用行数判会把 ^2 误判成 _{2}（DeepSeek 复制来的公式正是这样变成下标的）。
        const r = recs[0];
        let above = null;
        if (r.pstrut != null && r.top !== 0) above = (-r.top - r.pstrut) > 0;
        else if (r.top !== 0) above = r.top <= -2.8;
        if (above == null) above = rows.length < 2;
        if (above) sup = r.tex; else sub = r.tex;
      }
      return { sub, sup };
    }

    function fracLineItem(el) {
      const vl = firstRowVlist(el);
      if (!vl) return null;
      return itemSpans(vl).find(s => Array.from(s.children).some(ch => elHas(ch, 'frac-line'))) || null;
    }

    function fracParts(el) {
      const vl = firstRowVlist(el);
      if (!vl) return null;
      const items = itemSpans(vl)
        .filter(s => !elHas(s, 'vlist-s'))
        .filter(s => !Array.from(s.children).some(ch => elHas(ch, 'frac-line')))
        .filter(s => itemTex(s).trim()); // 空条目（占位/负间距）不能参与分子分母比较，否则分母会被空 span 顶掉
      let numer = null, denom = null;
      items.forEach(s => {
        const t = topEm(s);
        if (numer == null || t < topEm(numer)) numer = s;
        if (denom == null || t > topEm(denom)) denom = s;
      });
      if (!numer || !denom || numer === denom) return null;
      return { num: itemTex(numer), den: itemTex(denom) };
    }

    function fracTex(el) {
      const p = fracParts(el);
      if (!p) return kids(el);
      return '\\frac{' + p.num + '}{' + p.den + '}';
    }

    function sqrtTex(el) {
      let index = '';
      let rootEl = null;
      for (const ch of Array.from(el.children)) if (elHas(ch, 'root')) { rootEl = ch; break; }
      if (rootEl) {
        const rv = firstRowVlist(rootEl);
        const it = itemSpans(rv)[0];
        if (it) index = itemTex(it);
      }
      const vl = firstRowVlist(el);
      let body = '';
      if (vl) {
        const items = itemSpans(vl);
        for (const it of items) {
          if (it.querySelector('.hide-tail') || it.querySelector('svg')) continue;
          body += itemTex(it);
        }
      }
      if (!body) body = kids(el);
      return '\\sqrt' + (index ? '[' + index + ']' : '') + '{' + body + '}';
    }

    function opLimitsTex(el) {
      const vl = firstRowVlist(el);
      if (!vl) return kids(el);
      const items = itemSpans(vl);
      const opItem = items.find(s => s.querySelector('.op-symbol, .mop')) || items[0];
      const opT = topEm(opItem);
      const op = itemTex(opItem);
      let under = '', over = '';
      items.forEach(s => {
        if (s === opItem) return;
        const t = topEm(s);
        if (t > opT) under = itemTex(s); else over = itemTex(s);
      });
      return op.replace(/\s+$/, '') + (under ? '_{' + under + '}' : '') + (over ? '^{' + over + '}' : '');
    }

    function lineBase(el, lineCls) {
      const vl = firstRowVlist(el);
      if (!vl) return kids(el);
      const it = itemSpans(vl).find(s => !s.querySelector('.' + lineCls));
      return it ? itemTex(it) : kids(el);
    }

    function accentTex(el) {
      const vl = firstRowVlist(el);
      if (!vl) return kids(el);
      const items = itemSpans(vl);
      const bodyEl = items.find(s => s.querySelector('.accent-body'));
      const baseEl = items.find(s => s !== bodyEl);
      const base = baseEl ? itemTex(baseEl) : '';
      let cmd = 'hat';
      if (bodyEl) {
        if (bodyEl.querySelector('.overlay, svg')) cmd = 'vec';
        else {
          const ab = bodyEl.querySelector('.accent-body') || bodyEl;
          const ch = rawText(ab);
          cmd = ACCENTS[ch] || 'hat';
        }
      }
      return '\\' + cmd + '{' + base + '}';
    }

    function delimMap(t) {
      const s = String(t || '').trim();
      if (s === '{' || s === '｛') return '\\{';
      if (s === '}' || s === '｝') return '\\}';
      if (s === '‖') return '\\|';
      if (s === '⟨' || s === '〈') return '\\langle';
      if (s === '⟩' || s === '〉') return '\\rangle';
      if (s === '⌊') return '\\lfloor';
      if (s === '⌋') return '\\rfloor';
      if (s === '⌈') return '\\lceil';
      if (s === '⌉') return '\\rceil';
      if (s === '∣') return '|';
      if (s === '∥' || s === '‖') return '\\|';
      if (!s) return '.';
      return s;
    }

    function delimTex(el) {
      // 高的定界符用 svg 画（class="delimsizing mult"），没有文字，按 svg 宽度认字符
      const ds = elHas(el, 'mult') ? el : (el.querySelector ? el.querySelector('.delimsizing.mult') : null);
      if (ds) {
        const svg = ds.querySelector('svg');
        let w = 0;
        if (svg) {
          const m = /([\d.]+)/.exec(svg.getAttribute('width') || '');
          if (m) w = parseFloat(m[1]);
        }
        const isOpen = elHas(el, 'mopen') || !!(ds.parentElement && elHas(ds.parentElement, 'mopen')) ||
          !!(el.parentElement && elHas(el.parentElement, 'mopen'));
        if (w >= 0.28 && w <= 0.45) return '|';
        if (w > 0.5 && w <= 0.6) return '\\|';
        if (w > 0.8) return isOpen ? '\\{' : '\\}';
        if (w > 0.6) return isOpen ? '[' : ']';
        return '|';
      }
      return delimMap(rawText(el));
    }

    function mopTex(el) {
      const selfSym = elHas(el, 'op-symbol') || elHas(el, 'large-op');
      const sym = selfSym ? el : el.querySelector('.op-symbol, .large-op');
      if (sym) {
        let out = symText(sym.textContent);
        for (const n of Array.from(el.children)) {
          if (n === sym) continue;
          if (elHas(n, 'msupsub')) { const sc = scriptOf(n); out = attachScripts(out, sc.sub, sc.sup); continue; }
          out += walk(n);
        }
        return out;
      }
      // 函数名：优先自身文字（\sin 等），否则取内层 .mop / .mathrm / .mathnormal 的文字（\log、\operatorname、\max）
      let name = '';
      let nested = false;
      for (const n of Array.from(el.childNodes)) {
        if (n.nodeType === 3) name += String(n.nodeValue).replace(ZW, '').trim();
      }
      if (!name) {
        const inner = el.querySelector('.mop, .mathrm, .mathnormal');
        name = rawText(inner || el);
        nested = true;
      }
      if (!name) return '';
      let out = FUNC_RE.test(name) ? '\\' + name + ' ' : '\\operatorname{' + name + '}';
      for (const n of Array.from(el.children)) {
        if (elHas(n, 'msupsub')) { const sc = scriptOf(n); out = attachScripts(out, sc.sub, sc.sup); continue; }
        if (nested || elHas(n, 'mspace') || elHas(n, 'strut')) continue;
        out += walk(n);
      }
      return out;
    }

    function tableTex(el, openDelim, closeDelim) {
      const colEls = Array.from(el.children).filter(x => /\bcol-align-[lcr]\b/.test(x.className || ''));
      const cols = colEls.map(colEl => {
        const vl = firstRowVlist(colEl);
        if (!vl) return [itemTex(colEl)];
        return itemSpans(vl).map(it => itemTex(it));
      });
      let nrows = 0;
      cols.forEach(c => { if (c.length > nrows) nrows = c.length; });
      const rows = [];
      for (let r = 0; r < nrows; r++) {
        rows.push(cols.map(c => String(c[r] || '').trim()).join(' & '));
      }
      const alignCls = colEls.map(x => (/\bcol-align-([lcr])\b/.exec(x.className || '') || [])[1] || 'c');
      const allC = alignCls.every(a => a === 'c');
      const od = openDelim == null ? '' : openDelim;
      let env = 'matrix';
      if ((od === '\\{' || od === '{') && (closeDelim === '.' || closeDelim === '' || closeDelim == null) && !allC) env = 'cases';
      else if (allC) {
        if (od === '(') env = 'pmatrix';
        else if (od === '[') env = 'bmatrix';
        else if (od === '|') env = 'vmatrix';
        else if (od === '\\|') env = 'Vmatrix';
        else if (od === '\\{') env = 'Bmatrix';
        else env = 'matrix';
      } else env = 'aligned';
      return '\\begin{' + env + '}' + rows.join(' \\\\ ') + '\\end{' + env + '} ';
    }

    function arrayEnv(el) {
      const direct = Array.from(el.children);
      const isDelim = (x, side) => (elHas(x, 'delimcenter') && elHas(x, side)) ||
        (elHas(x, side) && !!(x.querySelector && x.querySelector('.delimsizing.mult')));
      const openEl = direct.find(x => isDelim(x, 'mopen'));
      if (!openEl) return null;
      const closeEl = direct.find(x => isDelim(x, 'mclose'));
      const o = delimTex(openEl);
      const c = closeEl ? delimTex(closeEl) : '.';
      if (closeEl) {
        const fr = direct.find(x => elHas(x, 'mfrac')) ||
          direct.map(x => (x.querySelector ? x.querySelector('.mfrac') : null)).find(Boolean);
        if (fr && !fracLineItem(fr) && o === '(' && c === ')') {
          const p = fracParts(fr);
          if (p) return '\\binom{' + p.num + '}{' + p.den + '}';
        }
      }
      const tbl = direct.find(x => elHas(x, 'mtable')) ||
        direct.map(x => (x.querySelector ? x.querySelector('.mtable') : null)).find(Boolean);
      if (!tbl) return null;
      return tableTex(tbl, o, c);
    }

    function isOpEl(x) {
      return !!(x && (elHas(x, 'mbin') || elHas(x, 'mrel') || elHas(x, 'mop') || elHas(x, 'mopen') || elHas(x, 'mclose') || elHas(x, 'mpunct') || elHas(x, 'minner')));
    }

    function spaceTex(el, prev, next) {
      const st = el.getAttribute('style') || '';
      const m = /margin-right:\s*(-?[\d.]+)em/.exec(st);
      const w = m ? parseFloat(m[1]) : 0;
      if (w <= -0.1) return '\\!';
      if (w >= 1.99) return '\\qquad ';
      if (w >= 0.99) return '\\quad ';
      if (isOpEl(prev)) return '';
      if (next && (isOpEl(next) || elHas(next, 'large-op'))) return '';
      if (w >= 0.27) return '\\; ';
      if (w >= 0.2) return '\\: ';
      if (w >= 0.1) return '\\, ';
      return '';
    }

    function kids(el) {
      let out = '';
      const nodes = Array.from(el.childNodes);
      const sigEl = (idx, dir) => {
        for (let i = idx + dir; i >= 0 && i < nodes.length; i += dir) {
          const n = nodes[i];
          if (n.nodeType === 1) {
            if (elHas(n, 'mspace') || elHas(n, 'strut') || elHas(n, 'pstrut')) continue;
            return n;
          }
          if (n.nodeType === 3 && String(n.nodeValue).replace(ZW, '').trim()) return null;
        }
        return null;
      };
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.nodeType === 3) { out += symText(n.nodeValue); continue; }
        if (n.nodeType !== 1) continue;
        if (elHas(n, 'msupsub')) {
          const sc = scriptOf(n);
          out = attachScripts(out, sc.sub, sc.sup);
          continue;
        }
        if (elHas(n, 'mspace')) { out += spaceTex(n, sigEl(i, -1), sigEl(i, 1)); continue; }
        if (elHas(n, 'rlap')) { out += '\\not'; continue; }
        out += walk(n);
      }
      return out;
    }

    function walk(el) {
      if (!el || el.nodeType !== 1) return '';
      const tag = el.tagName.toLowerCase();
      if (tag === 'svg' || tag === 'path') return '';
      if (elHas(el, 'vlist-t') || elHas(el, 'vlist-r') || elHas(el, 'vlist')) return kids(el);
      if (elHas(el, 'strut') || elHas(el, 'pstrut') || elHas(el, 'vlist-s') || elHas(el, 'nulldelimiter') ||
          elHas(el, 'mspace') || elHas(el, 'frac-line') || elHas(el, 'hide-tail') || elHas(el, 'arraycolsep') ||
          elHas(el, 'msupsub')) return '';
      if (KATEX_TOP_CLASSES.some(k => elHas(el, k))) return kids(el);
      if (elHas(el, 'mfrac')) return fracTex(el);
      if (elHas(el, 'sqrt')) return sqrtTex(el);
      if (elHas(el, 'op-limits')) return opLimitsTex(el);
      if (elHas(el, 'mtable')) return tableTex(el, '', '');
      if (elHas(el, 'accent')) return accentTex(el);
      if (elHas(el, 'overline')) return '\\overline{' + lineBase(el, 'overline-line') + '}';
      if (elHas(el, 'underline')) return '\\underline{' + lineBase(el, 'underline-line') + '}';
      if (elHas(el, 'delimsizing')) return delimTex(el);
      if (elHas(el, 'delimcenter')) {
        const d = delimTex(el);
        return (elHas(el, 'mopen') ? '\\left' : '\\right') + d + ' ';
      }
      if (elHas(el, 'rlap')) return '\\not';
      if (elHas(el, 'mop')) return mopTex(el);
      if (elHas(el, 'text')) return '\\text{' + rawText(el) + '}';
      for (const k in FONT_CMDS) {
        if (elHas(el, k)) return '\\' + FONT_CMDS[k] + '{' + kids(el) + '}';
      }
      if (elHas(el, 'minner') || elHas(el, 'mord')) {
        const arr = arrayEnv(el);
        if (arr) return arr;
      }
      return kids(el);
    }

    return kids(root).replace(/[ \t]+/g, ' ').replace(/\s+$/, '').trim();
  }

  // ---------- MathML → LaTeX（annotation 缺失时的回退） ----------
  function mmlToTex(node) {
    if (!node) return '';
    if (node.nodeType === 3) return String(node.nodeValue || '').replace(ZW, '');
    if (node.nodeType !== 1) return '';
    const tag = (node.localName || node.tagName || '').toLowerCase();
    const kids = () => Array.from(node.childNodes).map(mmlToTex).join('');
    switch (tag) {
      case 'annotation': case 'annotation-xml': case 'mphantom': return '';
      case 'mi': {
        const t = (node.textContent || '').replace(ZW, '').trim();
        if (GREEK[t]) return GREEK[t] + ' ';
        if (/^[A-Za-z]$/.test(t)) return t;
        if (!t) return '';
        return '\\mathrm{' + t + '}';
      }
      case 'mn': case 'ms': return (node.textContent || '').replace(ZW, '').trim();
      case 'mtext': return '\\text{' + (node.textContent || '').replace(ZW, '').trim() + '}';
      case 'mo': {
        const t = (node.textContent || '').replace(ZW, '').trim();
        if (!t) return '';
        if (MO[t] != null) return MO[t];
        if (/^[A-Za-z]+$/.test(t)) return '\\' + t + ' ';
        if (/[{}]/.test(t)) return '\\' + t + ' ';
        return t;
      }
      case 'mfrac': {
        const [a, b] = Array.from(node.children);
        return '\\frac{' + mmlToTex(a) + '}{' + mmlToTex(b) + '}';
      }
      case 'msqrt': return '\\sqrt{' + kids() + '}';
      case 'mroot': {
        const [a, b] = Array.from(node.children);
        return '\\sqrt[' + mmlToTex(b) + ']{' + mmlToTex(a) + '}';
      }
      case 'msub': case 'msup': case 'msubsup': case 'munder': case 'mover': case 'munderover': {
        const ch = Array.from(node.children);
        const base = mmlToTex(ch[0]);
        // msub/munder→下标；msup/mover→上标；msubsup/munderover→先下后上（原来把 msup 的 ch[1] 当成了下标）
        let lo = '', hi = '';
        if (tag === 'msub' || tag === 'munder') lo = ch[1] ? mmlToTex(ch[1]) : '';
        else if (tag === 'msup' || tag === 'mover') hi = ch[1] ? mmlToTex(ch[1]) : '';
        else { lo = ch[1] ? mmlToTex(ch[1]) : ''; hi = ch[2] ? mmlToTex(ch[2]) : ''; }
        if ((tag === 'munder' || tag === 'mover' || tag === 'munderover') && BIG_OPS.test(base.trim())) {
          return base.trim() + (lo ? '_{' + lo + '}' : '') + (hi ? '^{' + hi + '}' : '');
        }
        return base + (lo ? '_{' + lo + '}' : '') + (hi ? '^{' + hi + '}' : '');
      }
      case 'mtable': {
        const rows = Array.from(node.children).map(tr => Array.from(tr.children).map(mmlToTex).join(' & '));
        return '\\begin{matrix}' + rows.join(' \\\\ ') + '\\end{matrix}';
      }
      case 'mspace': return '\\,';
      case 'mfenced': {
        const o = node.getAttribute('open'), c = node.getAttribute('close');
        return (o == null ? '\\left(' : '\\left' + o) + kids() + (c == null ? '\\right)' : '\\right' + c);
      }
      default:
        if (tag === 'semantics') {
          const first = Array.from(node.children).find(c => !/^annotation/.test((c.localName || '').toLowerCase()));
          return first ? mmlToTex(first) : '';
        }
        return kids();
    }
  }

  function texFromAnnotation(root) {
    const anns = root.querySelectorAll ? root.querySelectorAll('annotation') : [];
    for (const a of anns) {
      const enc = (a.getAttribute('encoding') || '').toLowerCase();
      if (enc && !/tex|latex/.test(enc)) continue;
      const t = String(a.textContent || '').replace(ZW, '').trim();
      if (t) return t;
    }
    return '';
  }

  // 顶层数学元素（跳过已被祖先包含的）
  function topMathNodes(root) {
    const all = root.querySelectorAll('.katex-display, .katex, mjx-container, math');
    const out = [];
    all.forEach(el => {
      for (let p = el.parentElement; p && p !== root.parentElement; p = p.parentElement) {
        if (p.matches && p.matches('.katex-display, .katex, mjx-container, math')) return;
      }
      out.push(el);
    });
    return out;
  }

  function isDisplay(el) {
    return !!(el.matches && (el.matches('.katex-display') || el.getAttribute('display') === 'block' ||
      (el.closest && el.closest('.katex-display'))));
  }

  // 单个数学元素 → { tex, display }
  function readMathEl(el) {
    const display = isDisplay(el);
    let tex = texFromAnnotation(el);
    if (!tex && el.dataset && el.dataset.latex) tex = el.dataset.latex;
    if (!tex) {
      const m = el.querySelector && el.querySelector('math, mjx-assistive-mml math');
      if (m) tex = mmlToTex(m.querySelector('semantics') || m).trim();
    }
    if (!tex) {
      // katex-html 片段（无 annotation / mathml）：从布局结构反推
      const kh = (el.matches && el.matches('.katex-html')) ? el : (el.querySelector && el.querySelector('.katex-html')) || el;
      tex = katexHtmlToTex(kh);
    }
    if (!tex) {
      // 最后回退：katex-html 扁平文本 → 尽量按扁平特征还原（分式/度数/间距）；
      // 仍无法还原时保留清洗后的文字，绝不原样塞进 KaTeX。
      const h = el.querySelector && el.querySelector('.katex-html');
      const flat = String((h || el).textContent || '').replace(ZW, '');
      const fx = flatToTex(flat);
      tex = fx || flat.replace(/\s*\n\s*/g, ' ').trim();
    }
    return { tex: String(tex || '').trim(), display };
  }

  // html 里的所有渲染公式 → 重新拼成一行 LaTeX（多段行内公式用 ,\quad 连接，给公式源码 textarea 粘贴用）
  function lineTexFromHtml(html) {
    if (!hasMath(html)) return '';
    let doc;
    try { doc = new DOMParser().parseFromString(String(html || ''), 'text/html'); } catch (e) { return ''; }
    wrapMathFragments(doc);
    const els = collectMathRoots(doc.body);
    if (!els.length) {
      if (isKatexOnlyDoc(doc)) return katexHtmlToTex(doc.body);
      return '';
    }
    if (els.length === 1) return String(readMathEl(els[0]).tex || '').trim();
    // 多段：按文档顺序走，公式 → 源码，公式间只隔着逗号/分号/空白 → ,\quad；有文字则转 \text{...}
    const mathSet = new Set(els);
    const parts = [];
    const rec = node => {
      if (node.nodeType === 3) {
        const t = String(node.nodeValue || '').replace(ZW, '').replace(/\s+/g, ' ');
        if (t.trim()) parts.push({ text: t });
        return;
      }
      if (node.nodeType !== 1) return;
      if (mathSet.has(node)) {
        const t = String(readMathEl(node).tex || '').trim();
        if (t) parts.push({ math: t });
        return;
      }
      const tag = (node.tagName || '').toLowerCase();
      for (const c of Array.from(node.childNodes)) rec(c);
      if (/^(p|div|li|tr|h[1-6]|blockquote)$/.test(tag)) parts.push({ br: true });
    };
    rec(doc.body);
    let out = '';
    let prevMath = false;
    let pendingSep = '';
    for (const p of parts) {
      if (p.br) { prevMath = false; pendingSep = ''; continue; }
      if (p.math) {
        if (out) out += pendingSep || '\\quad ';
        out += p.math;
        prevMath = true;
        pendingSep = '';
        continue;
      }
      const t = String(p.text || '').trim();
      if (!t) continue;
      if (prevMath && /^[,;，；、]+$/.test(t)) { pendingSep = ',\\quad '; continue; }
      if (/^[.,;，；、]+$/.test(t)) { pendingSep = /[,;，；、]/.test(t) ? ',\\quad ' : ' '; continue; }
      if (prevMath) { out += ' '; prevMath = false; }
      out += /^[A-Za-z0-9+\-=()\s]+$/.test(t) ? t : '\\text{' + t + '}';
      pendingSep = ' ';
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  // 剪贴板里的 KaTeX 片段可能没有外层 .katex 包裹，只剩同级的 .katex-mathml + .katex-html
  // （MathJax 则是 mjx-assistive-mml + mjx-math）。collectMathRoots 会把两者当成两个独立公式
  // 各还原一次 → 同一单元格变 $tex$$tex$。这里先把成对片段合包进一个数学容器。
  function wrapMathFragments(doc) {
    if (!doc || !doc.body) return;
    const isMml = el => (el.classList && el.classList.contains('katex-mathml')) ||
      (el.tagName && el.tagName.toLowerCase() === 'mjx-assistive-mml');
    const isHtml = el => (el.classList && el.classList.contains('katex-html')) ||
      (el.tagName && el.tagName.toLowerCase() === 'mjx-math');
    const seen = [];
    doc.body.querySelectorAll('.katex-mathml, mjx-assistive-mml').forEach(el => {
      if (!el.parentNode || el.parentNode.nodeType !== 1) return;
      if (el.closest && el.closest('.katex, .katex-display, mjx-container')) return;
      const p = el.parentNode;
      if (seen.indexOf(p) >= 0) return;
      const kids = Array.from(p.children || []);
      const mml = kids.find(isMml);
      const htm = kids.find(isHtml);
      if (!mml || !htm) return;
      seen.push(p);
      const isMjx = mml.tagName && /^mjx-/i.test(mml.tagName);
      const wrap = doc.createElement(isMjx ? 'mjx-container' : 'span');
      if (!isMjx) wrap.className = 'katex';
      p.insertBefore(wrap, mml);
      wrap.appendChild(mml);
      wrap.appendChild(htm);
    });
  }

  // 把 html 里所有渲染公式替换成 $tex$ / $$tex$$ 文本（给 SmartParse 用）
  function enrichHtml(html) {
    if (!hasMath(html)) return String(html || '');
    let doc;
    try { doc = new DOMParser().parseFromString(String(html || ''), 'text/html'); } catch (e) { return String(html || ''); }
    wrapMathFragments(doc);
    const els = collectMathRoots(doc.body);
    if (!els.length && isKatexOnlyDoc(doc)) {
      const tex = katexHtmlToTex(doc.body);
      if (tex) return '$$' + tex + '$$';
    }
    els.forEach(el => {
      const { tex, display } = readMathEl(el);
      if (!tex) return;
      const wrapped = display ? '$$' + tex + '$$' : '$' + tex + '$';
      el.parentNode.replaceChild(doc.createTextNode(wrapped), el);
    });
    return doc.body.innerHTML;
  }

  // 给富文本（contenteditable）用：公式变成 <span class="math-inline" data-latex="...">，sanitize 能保留
  function toInlineSpans(html) {
    if (!hasMath(html)) return String(html || '');
    let doc;
    try { doc = new DOMParser().parseFromString(String(html || ''), 'text/html'); } catch (e) { return String(html || ''); }
    wrapMathFragments(doc);
    const els = collectMathRoots(doc.body);
    if (!els.length && isKatexOnlyDoc(doc)) {
      const tex = katexHtmlToTex(doc.body);
      if (tex) {
        const span = doc.createElement('span');
        span.className = 'math-inline';
        span.setAttribute('contenteditable', 'false');
        span.setAttribute('data-latex', tex);
        doc.body.innerHTML = '';
        doc.body.appendChild(span);
        return doc.body.innerHTML;
      }
    }
    els.forEach(el => {
      const { tex } = readMathEl(el);
      if (!tex) return;
      const span = doc.createElement('span');
      span.className = 'math-inline';
      span.setAttribute('contenteditable', 'false');
      span.setAttribute('data-latex', tex);
      el.parentNode.replaceChild(span, el);
    });
    return doc.body.innerHTML;
  }

  // 从（已 enrich 或原始）html 抽纯文本：块级元素换行，公式保留 $..$ 标记
  function textFromHtml(html) {
    let doc;
    try { doc = new DOMParser().parseFromString(String(html || ''), 'text/html'); } catch (e) { return String(html || ''); }
    const body = doc.body;
    body.querySelectorAll('br').forEach(br => br.replaceWith(doc.createTextNode('\n')));
    body.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,li,tr,pre,blockquote').forEach(el => {
      if (el.tagName === 'LI') el.insertBefore(doc.createTextNode('• '), el.firstChild);
      el.appendChild(doc.createTextNode('\n'));
    });
    return String(body.textContent || '').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // 剪贴板 html 里的公式 LaTeX —— 给「公式源码 textarea 粘贴」用
  // 多段行内公式（30°=..., 45°=... 各自一个 .katex）会被拼成一行带 ,\quad 的 LaTeX
  function texFromClipboard(html) {
    if (!hasMath(html)) return '';
    try {
      return repairTex(lineTexFromHtml(html));
    } catch (e) { return ''; }
  }

  // 网页复制来的「扁平文字」特征：零宽空格、每行只有一个 token、或 Unicode 度数/希腊符号被空格拆开
  function looksFlattened(text) {
    const s = String(text || '');
    if (!s.trim()) return false;
    if (/[\u200b\u2060\ufeff]/.test(s)) return true;
    if (/[Kk]\s*\n\s*[pid]\s*\n/.test(s)) return true;
    // 度数/圆圈符号（∘ ° ○ º ˚）：LaTeX 里正常应写 ^\circ 或 \circ，裸字符 + 空格即扁平渲染产物
    if (/\d\s*[°∘○º˚]/.test(s)) return true;
    // "30 ∘ = 6 π" 这类：数字/等号与 π、字母串之间被空格拆开，且没有反斜杠命令
    if (!/\\[a-zA-Z]+/.test(s) && /\d\s+(?:π|θ|α|β|λ|μ|ω)\b/.test(s)) return true;
    // 扁平度数换算式：π 与数字空格分开、π 后跟 rad 单位
    if (!/\\[a-zA-Z]+/.test(s) && /(?:\d\s+)?\brad\b/.test(s) && /π\s+rad|=\s*\d+\s+π/.test(s)) return true;
    const lines = s.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length >= 4) {
      const short = lines.filter(l => l.length <= 3).length;
      if (short / lines.length > 0.6 && /[∑∫√Δπ]/.test(s)) return true;
    }
    return false;
  }

  // 清洗扁平文字（仅用于无可修复 LaTeX 时的兜底展示；优先用 flatToTex）
  function cleanFlat(text) {
    return String(text || '').replace(ZW, '').replace(/[ \t]*\n[ \t]*/g, ' ').replace(/\s{2,}/g, ' ').trim();
  }

  // 给 textarea（公式源码输入框）挂 paste：DeepSeek 公式粘贴进来直接取回 LaTeX 源码
  function bindTexPaste(ta) {
    if (!ta || ta._mathPasteBound) return;
    ta._mathPasteBound = true;
    ta.addEventListener('paste', e => {
      const dt = e.clipboardData;
      if (!dt) return;
      const html = dt.getData('text/html') || '';
      const plain = dt.getData('text/plain') || '';
      let tex = '';
      let warn = '';
      if (hasMath(html)) {
        tex = texFromClipboard(html);
        if (!tex) tex = lineTexFromHtml(html);
      }
      if (!tex && looksFlattened(plain)) {
        const fixed = flatToTex(plain);
        if (fixed && !/[\u4e00-\u9fff]/.test(plain)) {
          tex = fixed;
          warn = '已从网页渲染文字还原公式（分式 / 度数 / 逗号间距已修复），请核对';
        } else {
          tex = cleanFlat(plain);
          warn = '粘贴的是网页渲染后的公式文字（LaTeX 分式/上下标丢失）；已清洗，建议回到 DeepSeek 重新复制（带格式）';
        }
      }
      if (!tex && looksFlattened(plain)) { tex = cleanFlat(plain); warn = '粘贴的是网页渲染后的公式文字（LaTeX 分式/上下标丢失）；已清洗，建议回到 DeepSeek 重新复制（带格式）'; }
      if (!tex) return;
      tex = repairTex(tex);
      e.preventDefault();
      e.stopPropagation();
      const s = ta.selectionStart != null ? ta.selectionStart : ta.value.length;
      const en = ta.selectionEnd != null ? ta.selectionEnd : s;
      if (ta.setRangeText) ta.setRangeText(tex, s, en, 'end');
      else ta.value = tex;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      if (warn && SKW.app && SKW.app.toast) SKW.app.toast(warn);
    });
  }

  SKW.MathClip = {
    hasMath, enrichHtml, toInlineSpans, textFromHtml, texFromClipboard, lineTexFromHtml,
    looksFlattened, cleanFlat, flatToTex, normalizeTex, repairTex, bindTexPaste, mmlToTex, readMathEl, texFromAnnotation,
    looksKatexHtml, katexHtmlToTex, collectMathRoots
  };
})();
