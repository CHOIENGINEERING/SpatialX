/* SpatialX · formula-library.js
 * SKW.FormulaLib — Word / WPS 风格公式库（直接移植自 WordCraft 的 math_gallery.rs）：
 *   · STRUCTURES：11 个结构图库（Fraction / Script / Radical / Integral / Large Operator / Bracket /
 *     Function / Accent / Limit and Log / Operator / Matrix），每个图库含分组与模板（WordCraft 线性格式）；
 *   · SYMBOL_SETS：WordCraft 符号集（希腊 / 运算 / 关系 / 箭头 / 集合 / 点 / 函数）；
 *   · BUILT_INS：WordCraft 内置公式（勾股定理、圆面积、二次求根、欧拉、正态分布、贝叶斯…）+ 物理/工程公式。
 * WordCraft 线性格式（⬚ = 空槽，▒ = 运算符与操作数分隔，@ = 换行，& = 分列）→ 转成 LaTeX（KaTeX 可渲染）。
 * 纯本地，无网络。
 */
(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};
  const SLOT = '\u0001'; // 空槽占位符（插入时变 {}，预览时变彩色方框）

  // ── 字符 → LaTeX ──
  const U2T = {
    '−': '-', '±': '\\pm', '∓': '\\mp', '×': '\\times', '÷': '\\div', '·': '\\cdot', '∙': '\\bullet',
    '∝': '\\propto', '∗': '\\ast', '∘': '\\circ', '∕': '/', '∖': '\\setminus', '∔': '\\dotplus', '∸': '-',
    '∞': '\\infty', '≤': '\\le', '≥': '\\ge', '≠': '\\ne', '≈': '\\approx', '≡': '\\equiv', '≅': '\\cong',
    '∼': '\\sim', '≃': '\\simeq', '≪': '\\ll', '≫': '\\gg', '≢': '\\not\\equiv', '≄': '\\not\\simeq', '≉': '\\not\\approx',
    '≇': '\\not\\cong', '≁': '\\not\\sim', '≭': '\\not\\asymp', '≨': '\\lneqq', '≩': '\\gneqq', '⊀': '\\nprec', '⊁': '\\nsucc',
    '⋠': '\\npreceq', '⋡': '\\nsucceq', '∌': '\\not\\ni', '⊄': '\\not\\subset', '⊅': '\\not\\supset', '⊈': '\\nsubseteq',
    '⊉': '\\nsupseteq', '⊊': '\\subsetneq', '⊋': '\\supsetneq', '∤': '\\nmid', '∦': '\\nparallel', '⊬': '\\nvdash',
    '⊭': '\\nvDash', '⊮': '\\nVdash', '⊯': '\\nVDash', '⋢': '\\nsqsubseteq', '⋣': '\\nsqsupseteq', '⋦': '\\lnsim',
    '⋧': '\\gnsim', '⋨': '\\precnsim', '⋩': '\\succnsim', '⋪': '\\ntriangleleft', '⋫': '\\ntriangleright',
    '⋬': '\\ntrianglelefteq', '⋭': '\\ntrianglerighteq', '⋂': '\\bigcap', '⋃': '\\bigcup',
    '∈': '\\in', '∋': '\\ni', '∉': '\\notin', '⊂': '\\subset', '⊃': '\\supset', '⊆': '\\subseteq', '⊇': '\\supseteq',
    '∪': '\\cup', '∩': '\\cap', '∅': '\\emptyset', '∀': '\\forall', '∃': '\\exists', '∄': '\\nexists', '∁': '\\complement',
    '∂': '\\partial', '∇': '\\nabla', '∆': '\\Delta', '⊎': '\\uplus', '⊓': '\\sqcap', '⊔': '\\sqcup',
    '←': '\\leftarrow', '→': '\\to', '↑': '\\uparrow', '↓': '\\downarrow', '↔': '\\leftrightarrow', '↕': '\\updownarrow',
    '⇐': '\\Leftarrow', '⇒': '\\Rightarrow', '⇑': '\\Uparrow', '⇓': '\\Downarrow', '⇔': '\\Leftrightarrow', '⇕': '\\Updownarrow',
    '⟵': '\\longleftarrow', '⟶': '\\longrightarrow', '⟷': '\\longleftrightarrow',
    '⟸': '\\Longleftarrow', '⟹': '\\Longrightarrow', '⟺': '\\Longleftrightarrow',
    '↦': '\\mapsto', '⟼': '\\longmapsto', '↩': '\\hookleftarrow', '↪': '\\hookrightarrow', '↼': '\\leftharpoonup',
    '↽': '\\leftharpoondown', '⇀': '\\rightharpoonup', '⇁': '\\rightharpoondown', '⇌': '\\rightleftharpoons',
    '⇄': '\\rightleftarrows', '⇆': '\\leftrightarrows', '⇉': '\\rightrightarrows', '⇇': '\\leftleftarrows',
    '⇋': '\\leftrightharpoons', '⊸': '\\multimap', '↗': '\\nearrow', '↘': '\\searrow', '↙': '\\swarrow', '↖': '\\nwarrow',
    '∑': '\\sum', '∏': '\\prod', '∐': '\\coprod', '∫': '\\int', '∬': '\\iint', '∭': '\\iiint',
    '∮': '\\oint', '∯': '\\oint\\!\\!\\!\\oint', '∰': '\\int\\!\\!\\!\\int\\!\\!\\!\\int',
    '⋁': '\\bigvee', '⋀': '\\bigwedge', '⨁': '\\bigoplus', '⨂': '\\bigotimes', '⨀': '\\bigodot', '⨄': '\\biguplus', '⨆': '\\bigsqcup',
    '≔': '\\coloneqq', '≝': '\\triangleq', '≜': '\\triangleq', '≞': '\\overset{?}{=}', '≐': '\\doteq', '≑': '\\doteqdot',
    '≒': '\\fallingdotseq', '≓': '\\risingdotseq', '≖': '\\eqcirc', '≗': '\\circeq', '≍': '\\asymp', '~': '\\sim',
    '∠': '\\angle', '⊥': '\\perp', '∥': '\\parallel', '□': '\\square', '■': '\\blacksquare', '△': '\\triangle',
    '○': '\\bigcirc', '◇': '\\lozenge', '◊': '\\lozenge', '▭': '\\square', '∟': '\\angle',
    '⋯': '\\cdots', '…': '\\ldots', '⋮': '\\vdots', '⋱': '\\ddots', '⋰': '\\ddots',
    '∴': '\\therefore', '∵': '\\because', '∎': '\\blacksquare', '∶': ':',
    '¬': '\\neg', '∧': '\\wedge', '∨': '\\vee', '⊕': '\\oplus', '⊖': '\\ominus', '⊗': '\\otimes', '⊘': '\\oslash',
    '⊙': '\\odot', '⊚': '\\circledcirc', '⊛': '\\circledast', '⊞': '\\boxplus', '⊟': '\\boxminus', '⊠': '\\boxtimes', '⊡': '\\boxdot',
    '⊤': '\\top', '⊣': '\\dashv', '⊢': '\\vdash', '⋈': '\\bowtie', '⋄': '\\diamond', '⋆': '\\star', '⋉': '\\ltimes', '⋊': '\\rtimes',
    '≺': '\\prec', '≻': '\\succ', '≼': '\\preceq', '≽': '\\succeq', '⊏': '\\sqsubset', '⊐': '\\sqsupset', '⊑': '\\sqsubseteq', '⊒': '\\sqsupseteq',
    '∷': '::', '≀': '\\wr', '∅': '\\emptyset',
    'α': '\\alpha', 'β': '\\beta', 'γ': '\\gamma', 'δ': '\\delta', 'ε': '\\varepsilon', 'ϵ': '\\epsilon', 'ζ': '\\zeta', 'η': '\\eta',
    'θ': '\\theta', 'ϑ': '\\vartheta', 'ι': '\\iota', 'κ': '\\kappa', 'λ': '\\lambda', 'μ': '\\mu', 'ν': '\\nu', 'ξ': '\\xi',
    'ο': 'o', 'π': '\\pi', 'ϖ': '\\varpi', 'ρ': '\\rho', 'ϱ': '\\varrho', 'σ': '\\sigma', 'ς': '\\varsigma', 'τ': '\\tau',
    'υ': '\\upsilon', 'φ': '\\varphi', 'ϕ': '\\phi', 'χ': '\\chi', 'ψ': '\\psi', 'ω': '\\omega',
    'Α': 'A', 'Β': 'B', 'Γ': '\\Gamma', 'Δ': '\\Delta', 'Ε': 'E', 'Ζ': 'Z', 'Η': 'H', 'Θ': '\\Theta', 'Ι': 'I', 'Κ': 'K',
    'Λ': '\\Lambda', 'Μ': 'M', 'Ν': 'N', 'Ξ': '\\Xi', 'Ο': 'O', 'Π': '\\Pi', 'Ρ': 'P', 'Σ': '\\Sigma', 'Τ': 'T', 'Υ': '\\Upsilon',
    'Φ': '\\Phi', 'Χ': 'X', 'Ψ': '\\Psi', 'Ω': '\\Omega',
    'ı': '\\imath', 'ȷ': '\\jmath', 'ℏ': '\\hbar', 'ℓ': '\\ell', '℘': '\\wp', 'ℜ': '\\Re', 'ℑ': '\\Im', 'ℵ': '\\aleph',
    'ℝ': '\\mathbb{R}', 'ℕ': '\\mathbb{N}', 'ℤ': '\\mathbb{Z}', 'ℚ': '\\mathbb{Q}', 'ℂ': '\\mathbb{C}', 'ℙ': '\\mathbb{P}',
    '%': '\\%', '&': '\\&', '#': '\\#', '_': '\\_'
  };
  const GREEK = new Set(['\\alpha', '\\beta', '\\gamma', '\\delta', '\\varepsilon', '\\epsilon', '\\zeta', '\\eta', '\\theta', '\\vartheta',
    '\\iota', '\\kappa', '\\lambda', '\\mu', '\\nu', '\\xi', '\\pi', '\\varpi', '\\rho', '\\varrho', '\\sigma', '\\varsigma',
    '\\tau', '\\upsilon', '\\varphi', '\\phi', '\\chi', '\\psi', '\\omega', '\\Gamma', '\\Delta', '\\Theta', '\\Lambda',
    '\\Xi', '\\Pi', '\\Sigma', '\\Upsilon', '\\Phi', '\\Psi', '\\Omega']);

  const FN = { sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh', csch: '\\operatorname{csch}', sech: '\\operatorname{sech}',
    coth: '\\coth', sin: '\\sin', cos: '\\cos', tan: '\\tan', csc: '\\csc', sec: '\\sec', cot: '\\cot',
    log: '\\log', ln: '\\ln', lim: '\\lim', min: '\\min', max: '\\max', exp: '\\exp', det: '\\det', gcd: '\\gcd' };
  const FN_ORDER = Object.keys(FN).sort((a, b) => b.length - a.length);

  const COMB = {
    '\u0307': '\\dot', '\u0308': '\\ddot', '\u20DB': '\\dddot', '\u0302': '\\hat', '\u030C': '\\check',
    '\u0301': '\\acute', '\u0300': '\\grave', '\u0306': '\\breve', '\u0303': '\\tilde', '\u0305': '\\bar',
    '\u033F': '\\overline', '\u20D6': '\\overleftarrow', '\u20D7': '\\vec', '\u20E1': '\\overleftrightarrow',
    '\u20D0': '\\overleftarrow', '\u20D1': '\\overrightarrow'
  };
  const DELIM = {
    '(': '(', ')': ')', '[': '[', ']': ']', '{': '\\{', '}': '\\}', '⟨': '\\langle', '⟩': '\\rangle',
    '⌊': '\\lfloor', '⌋': '\\rfloor', '⌈': '\\lceil', '⌉': '\\rceil', '|': '|', '‖': '\\|',
    '⟦': '[\\![', '⟧': ']\\!]', '┤': '.'
  };
  const CLOSE = { '(': ')', '[': ']', '{': '}', '⟨': '⟩', '⌊': '⌋', '⌈': '⌉', '⟦': '⟧', '|': '|', '‖': '‖' };

  function isLetter(c) { return !!c && (/[A-Za-z]/.test(c) || /[\u0370-\u03FF]/.test(c)); }
  function isDigit(c) { return !!c && c >= '0' && c <= '9'; }
  // 命令后紧跟字母会黏成未知命令（\pir / \midB）：给纯字母命令补一个空格
  function cmd(t) { return /^\\[A-Za-z]+$/.test(t) ? t + ' ' : t; }

  function splitTop(str, sep) {
    const out = [];
    let cur = '', depth = 0;
    for (const c of str) {
      if (c === '(' || c === '[' || c === '{' || c === '⟨' || c === '⌊' || c === '⌈' || c === '⟦' || c === '〖') depth++;
      else if (c === ')' || c === ']' || c === '}' || c === '⟩' || c === '⌋' || c === '⌉' || c === '⟧' || c === '〗') depth--;
      if (c === sep && depth <= 0) { out.push(cur); cur = ''; continue; }
      cur += c;
    }
    out.push(cur);
    return out;
  }

  // WordCraft 线性格式 → LaTeX（含空槽占位符 SLOT）
  function toLatex(src) {
    const s = String(src == null ? '' : src);
    let i = 0;
    const eof = () => i >= s.length;

    function matchFn() {
      for (const name of FN_ORDER) {
        if (s.startsWith(name, i)) {
          const after = s[i + name.length];
          if (after && isLetter(after)) continue;
          i += name.length;
          return { tex: cmd(FN[name]), kind: 'plain', ch: name[name.length - 1], word: true };
        }
      }
      return null;
    }

    function charAtom(c) {
      const t = U2T[c];
      if (t) {
        if (GREEK.has(t) || t.length === 1) return { tex: cmd(t), kind: 'plain', ch: c, word: true };
        return { tex: cmd(t), kind: 'op' };
      }
      if (isLetter(c)) return { tex: c, kind: 'plain', ch: c, word: true };
      return { tex: c, kind: 'op' };
    }

    function readRowsAfterOpen() {
      i++; // ■ / █
      if (s[i] !== '(') return '';
      i++;
      const start = i;
      let depth = 1;
      while (!eof()) {
        const c = s[i];
        if (c === '(') depth++;
        else if (c === ')') { depth--; if (depth === 0) break; }
        i++;
      }
      const raw = s.slice(start, i);
      if (s[i] === ')') i++;
      return splitTop(raw, '@').map(row => splitTop(row, '&').map(cell => toLatex(cell)).join(' & ')).join(' \\\\ ');
    }

    function parseMatrix() {
      const rows = readRowsAfterOpen();
      return { tex: '\\begin{matrix}' + rows + '\\end{matrix}', kind: 'grp' };
    }

    function parsePrefix() {
      const p = s[i++];
      if (p === '〖') {
        const inner = parseSeq('〗');
        if (s[i] === '〗') i++;
        return { tex: '{' + inner + '}', kind: 'grp' };
      }
      const a = parseOperand();
      const inner = a.paren ? a.inner : a.tex;
      if (p === '¯') return { tex: '\\overline{' + inner + '}', kind: 'grp' };
      if (p === '▁') return { tex: '\\underline{' + inner + '}', kind: 'grp' };
      if (p === '▭') return { tex: '\\boxed{' + inner + '}', kind: 'grp' };
      if (p === '⏞') return { tex: '\\overbrace{' + inner + '}', kind: 'grp' };
      if (p === '⏟') return { tex: '\\underbrace{' + inner + '}', kind: 'grp' };
      return { tex: inner, kind: 'grp' };
    }

    function parseRadical() {
      i++; // √
      if (s[i] === '(') {
        let j = i + 1, depth = 1;
        while (j < s.length && depth > 0) {
          if (s[j] === '(') depth++;
          else if (s[j] === ')') { depth--; if (depth === 0) break; }
          j++;
        }
        const raw = s.slice(i + 1, j);
        const parts = splitTop(raw, '&');
        if (parts.length >= 2 && s[j] === ')') {
          i = j + 1;
          const deg = parts[0].trim();
          if (/^\d+$/.test(deg)) return { tex: '\\sqrt[' + deg + ']{' + toLatex(parts[1]) + '}', kind: 'grp' };
          return { tex: '\\sqrt[' + toLatex(deg) + ']{' + toLatex(parts[1]) + '}', kind: 'grp' };
        }
      }
      const a = parseOperand();
      return { tex: '\\sqrt{' + (a.paren ? a.inner : a.tex) + '}', kind: 'grp' };
    }

    function findBarAhead(stops) {
      // 当前 `|` 在同一层里后面是否还有配对的 `|`（否则当条件竖线 \mid）
      let d = 0;
      for (let j = i + 1; j < s.length; j++) {
        const c = s[j];
        if (d === 0 && stops && stops.indexOf(c) >= 0) return false;
        if (c === '(' || c === '[' || c === '{' || c === '⟨' || c === '⌊' || c === '⌈') d++;
        else if (c === ')' || c === ']' || c === '}' || c === '⟩' || c === '⌋' || c === '⌉') d--;
        if (d === 0 && c === '|') return true;
        if (d < 0) return false;
      }
      return false;
    }

    function parseBracket(stops) {
      const open = s[i];
      // 单边括号：├[⬚[┤（双左）/ ├]⬚[┤（外翻）/ ├|⬚┤（左竖）/ ├⬚)（单右）
      // d1 = 左分隔符（可选），content，d2 = 右分隔符（可选），┤ 收尾；同一字形重复即双括号
      if (open === '├') {
        i++;
        const DELIMS = '()[]{}⟨⟩|‖⌊⌋⌈⌉⟦⟧';
        let d1 = '', d2 = '';
        if (s[i] && DELIMS.indexOf(s[i]) >= 0) { d1 = s[i]; i++; }
        const inner = parseSeq(DELIMS + '┤');
        if (s[i] && DELIMS.indexOf(s[i]) >= 0) { d2 = s[i]; i++; }
        if (s[i] === '┤') i++;
        const LSIDE = '([{⟨⌊⌈⟦|‖';
        const RSIDE = ')]}⟩⌋⌉⟧';
        if (d1 && d2 && d1 === d2) {
          if (LSIDE.indexOf(d1) >= 0) return { tex: '\\left' + DELIM[d1] + '\\left' + DELIM[d2] + inner + '\\right.\\right.', kind: 'grp' };
          if (RSIDE.indexOf(d1) >= 0) return { tex: '\\left.\\left.' + inner + '\\right' + DELIM[d1] + '\\right' + DELIM[d2], kind: 'grp' };
        }
        const L = d1 ? '\\left' + DELIM[d1] : '\\left.';
        const R = d2 ? '\\right' + DELIM[d2] : '\\right.';
        return { tex: L + inner + R, kind: 'grp' };
      }
      // 括号包矩阵：(■(a&b@c&d)) → pmatrix
      if ((open === '(' || open === '[' || open === '|' || open === '‖') && s[i + 1] === '■') {
        i++;
        const rows = readRowsAfterOpen();
        if (s[i] === ')' || s[i] === ']' || s[i] === '|' || s[i] === '‖') i++;
        const env = open === '(' ? 'pmatrix' : open === '[' ? 'bmatrix' : open === '|' ? 'vmatrix' : 'Vmatrix';
        return { tex: '\\begin{' + env + '}' + rows + '\\end{' + env + '}', kind: 'grp' };
      }
      // {█(a@b)┤ → cases
      if (open === '{' && s[i + 1] === '█') {
        i++;
        const rows = readRowsAfterOpen();
        if (s[i] === '┤') i++;
        return { tex: '\\begin{cases}' + rows + '\\end{cases}', kind: 'grp' };
      }
      const close = CLOSE[open];
      if (!close) { i++; return { tex: '', kind: 'grp' }; }
      i++;
      const segs = [];
      let sep = '', ended = false, sawBar = false, sawPipe = false;
      while (true) {
        const seg = parseSeq(close + '│¦┤');
        segs.push(seg);
        if (eof()) break;
        const c = s[i];
        if (c === '│' || c === '¦') { sep = c; if (c === '¦') sawBar = true; else sawPipe = true; i++; continue; }
        if (c === '┤') { sep = '┤'; i++; ended = true; break; }
        if (c === close) { sep = 'close'; i++; ended = true; break; }
        break;
      }
      if (sawBar && segs.length === 2 && (open === '(' || open === '⟨')) {
        return { tex: '\\binom{' + segs[0] + '}{' + segs[1] + '}', kind: 'grp' };
      }
      const joined = segs.join('\\middle|');
      const right = (sep === '┤' || !ended) ? '\\right.' : '\\right' + DELIM[close];
      return {
        tex: '\\left' + DELIM[open] + joined + right, kind: 'grp',
        paren: open === '(' && sep === 'close', inner: joined
      };
    }

    function parseOperand() {
      while (!eof() && (s[i] === '⁡' || s[i] === '\u2061')) i++;
      if (eof()) return { tex: '', kind: 'grp' };
      const c = s[i];
      if (c === '⬚') { i++; return { tex: SLOT, kind: 'slot' }; }
      if (c === '(' || c === '[' || c === '{' || c === '⟨' || c === '⌊' || c === '⌈' || c === '‖' || c === '⟦' || c === '├') return parseBracket('');
      if (c === '|') { if (findBarAhead('')) return parseBracket(''); i++; return { tex: '\\mid ', kind: 'op' }; }
      if (c === '√') return parseRadical();
      if (c === '■' || c === '█') return parseMatrix();
      if (c === '▭' || c === '¯' || c === '▁' || c === '⏞' || c === '⏟' || c === '〖') return parsePrefix();
      if (isLetter(c)) {
        const f = matchFn();
        if (f) return f;
        i++; return charAtom(c);
      }
      if (isDigit(c)) {
        let run = '';
        while (!eof() && isDigit(s[i])) { run += s[i]; i++; }
        return { tex: run, kind: 'plain', ch: run[run.length - 1], word: true };
      }
      i++;
      return charAtom(c);
    }

    function gatherForward() {
      const a0 = parseOperand();
      if (!a0) return '';
      if (a0.paren) return a0.inner;
      let tex = a0.tex;
      if (a0.kind !== 'plain') return tex;
      let lastCh = a0.ch || '';
      while (!eof()) {
        const c = s[i];
        if (c === '⁡' || c === '\u2061') { i++; continue; }
        if (c === ' ') break;
        if (isLetter(c)) { const n = parseOperand(); if (!n) break; tex += n.tex; lastCh = n.ch || ''; continue; }
        if (isDigit(c)) { const n = parseOperand(); if (!n) break; tex += n.tex; lastCh = n.ch || ''; continue; }
        if (c === '(' && isLetter(lastCh)) { const n = parseBracket(''); tex += n.tex; lastCh = ''; continue; }
        break;
      }
      return tex;
    }

    function gatherBack(out) {
      if (!out.length) return '';
      let cur = out.pop();
      if (cur.paren) return cur.inner;
      if (cur.kind !== 'plain') return cur.tex;
      let tex = cur.tex;
      while (out.length) {
        const p = out[out.length - 1];
        if (p.kind === 'plain' && p.word) { tex = p.tex + tex; out.pop(); }
        else break;
      }
      return tex;
    }

    function wrapArg(arg) {
      const atex = arg.paren ? arg.inner : arg.tex;
      return atex;
    }

    function parseAtom(stops) {
      const c = s[i];
      if (c === '⬚') { i++; return { tex: SLOT, kind: 'slot' }; }
      if (isLetter(c)) { const f = matchFn(); if (f) return f; i++; return charAtom(c); }
      if (isDigit(c)) {
        let run = '';
        while (!eof() && isDigit(s[i])) { run += s[i]; i++; }
        return { tex: run, kind: 'plain', ch: run[run.length - 1], word: true };
      }
      if (c === '√') return parseRadical();
      if (c === '■' || c === '█') return parseMatrix();
      if (c === '(' || c === '[' || c === '{' || c === '⟨' || c === '⌊' || c === '⌈' || c === '‖' || c === '⟦' || c === '├') return parseBracket(stops);
      if (c === '|') {
        if (findBarAhead(stops)) return parseBracket(stops);
        i++; return { tex: '\\mid ', kind: 'op' };
      }
      if (c === '▭' || c === '¯' || c === '▁' || c === '⏞' || c === '⏟' || c === '〖') return parsePrefix();
      i++;
      return charAtom(c);
    }

    function parseSeq(stops) {
      const out = [];
      while (!eof()) {
        const c = s[i];
        if (stops && stops.indexOf(c) >= 0) break;
        if (c === ' ' || c === '⁡' || c === '\u2061' || c === '▒' || c === '\u200b') { i++; continue; }
        if (c === '^' || c === '_' || c === '┬' || c === '┴') {
          i++;
          const arg = parseOperand();
          const atex = arg.paren ? arg.inner : arg.tex;
          const prev = out.pop() || { tex: '', kind: 'grp' };
          if (c === '^') out.push({ tex: prev.tex + '^{' + atex + '}', kind: 'grp' });
          else if (c === '_') out.push({ tex: prev.tex + '_{' + atex + '}', kind: 'grp' });
          else if (c === '┬') {
            if (/^\\underbrace\{/.test(prev.tex)) out.push({ tex: prev.tex + '_{' + atex + '}', kind: 'grp' });
            else out.push({ tex: '\\underset{' + atex + '}{' + prev.tex + '}', kind: 'grp' });
          } else {
            let up = atex;
            if (arg.paren && /^[A-Za-z][A-Za-z ]*$/.test(atex)) up = '\\text{' + atex + '}';
            if (/^\\overbrace\{/.test(prev.tex)) out.push({ tex: prev.tex + '^{' + atex + '}', kind: 'grp' });
            else out.push({ tex: '\\overset{' + up + '}{' + prev.tex + '}', kind: 'grp' });
          }
          continue;
        }
        if (c === '/' || c === '⁄' || c === '∕') {
          i++;
          const num = gatherBack(out);
          const den = gatherForward();
          out.push({ tex: c === '∕' ? num + '/' + den : '\\frac{' + num + '}{' + den + '}', kind: 'grp' });
          continue;
        }
        if (c === '¦') {
          i++;
          const num = gatherBack(out);
          const den = gatherForward();
          out.push({ tex: '\\genfrac{}{}{0pt}{}{' + num + '}{' + den + '}', kind: 'grp' });
          continue;
        }
        if (COMB[c]) {
          i++;
          const prev = out.pop() || { tex: '', kind: 'grp' };
          out.push({ tex: COMB[c] + '{' + prev.tex + '}', kind: 'grp' });
          continue;
        }
        const r = parseAtom(stops);
        if (r) out.push(r);
      }
      return out.map(x => x.tex).join('');
    }

    return parseSeq('');
  }

  // 插入用 LaTeX（空槽 → {}）
  function toInsertTex(src) { return toLatex(src).replace(/\u0001/g, '{}'); }
  // 预览用 LaTeX（空槽 → 主题色小方框）
  function previewTex(tex, color) {
    const c = color || '#3b82f6';
    // 只替换空槽占位符 SLOT；结构自带的 {}（如 \genfrac{}{}）必须原样保留
    return String(tex == null ? '' : tex).replace(/\u0001/g, '{\\color{' + c + '}\\square}');
  }
  // 光标回退量：落到第一个空槽内
  function backOf(src) {
    const raw = toLatex(src);
    const idx = raw.indexOf('\u0001');
    if (idx < 0) return 0;
    const ins = raw.replace(/\u0001/g, '{}');
    return Math.max(0, ins.length - (idx + 1));
  }

  // ── WordCraft math_gallery.rs：结构图库（11 个） ──
  // 模板：[id, en, zh, linear]
  const STRUCTURES = [
    { id: 'fraction', en: 'Fraction', zh: '分式', sections: [
      ['Fraction', '分式', [
        ['frac.stacked', 'Stacked Fraction', '堆叠分式', '⬚/⬚'],
        ['frac.skewed', 'Skewed Fraction', '斜分式', '⬚⁄⬚'],
        ['frac.linear', 'Linear Fraction', '线性分式', '⬚∕⬚'],
        ['frac.nobar', 'Stacked, no bar', '无横线堆叠', '⬚¦⬚']
      ]],
      ['Common Fractions', '常用分式', [
        ['frac.dydx', 'Differential', '微分 dy/dx', 'dy/dx'],
        ['frac.DyDx', 'Change in y over change in x', '增量比 Δy/Δx', 'Δy/Δx'],
        ['frac.partial', 'Partial Differential', '偏导 ∂y/∂x', '∂y/∂x'],
        ['frac.delta', 'Small change', '变化率 δy/δx', 'δy/δx'],
        ['frac.pi2', 'Pi Over 2', 'π/2', 'π/2'],
        ['frac.half', 'One half', '二分之一', '1/2']
      ]]
    ] },
    { id: 'script', en: 'Script', zh: '上下标', sections: [
      ['Subscripts and Superscripts', '上下标', [
        ['script.sup', 'Superscript', '上标', '⬚^⬚'],
        ['script.sub', 'Subscript', '下标', '⬚_⬚'],
        ['script.subsup', 'Subscript-Superscript', '下标-上标', '⬚_⬚^⬚'],
        ['script.pre', 'Left Subscript-Superscript', '左侧上下标', '_⬚^⬚▒⬚']
      ]],
      ['Common Subscripts and Superscripts', '常用上下标', [
        ['script.xy2', 'Subscript-Superscript', 'x 下标 y 上标 2', 'x_y^2'],
        ['script.eiwt', 'Exponential', '指数 e^(−iωt)', 'e^(−iωt)'],
        ['script.x2', 'Square', '平方 x²', 'x^2'],
        ['script.pre1n', 'Left Subscript-Superscript', '左侧上下标 Y', '_1^n▒Y']
      ]]
    ] },
    { id: 'radical', en: 'Radical', zh: '根式', sections: [
      ['Radicals', '根式', [
        ['rad.sqrt', 'Square Root', '平方根', '√⬚'],
        ['rad.nth', 'Radical with Degree', 'n 次根式', '√(⬚&⬚)'],
        ['rad.sqrt2', 'Square Root with Degree', '指定次数平方根', '√(2&⬚)'],
        ['rad.cbrt', 'Cube Root', '立方根', '√(3&⬚)']
      ]],
      ['Common Radicals', '常用根式', [
        ['rad.quadratic', 'Quadratic Root', '二次求根', '(−b±√(b^2−4ac))/2a'],
        ['rad.hyp', 'Hypotenuse', '斜边', '√(a^2+b^2)']
      ]]
    ] },
    { id: 'integral', en: 'Integral', zh: '积分', sections: [
      ['Integrals', '积分', [
        ['int.plain', 'Integral', '积分', '∫▒⬚'],
        ['int.limits', 'Integral with Limits', '带上下限积分', '∫_⬚^⬚▒⬚'],
        ['int.stacked', 'Integral with Stacked Limits', '带堆叠上下限积分', '∫_⬚^⬚▒⬚'],
        ['int.double', 'Double Integral', '二重积分', '∬▒⬚'],
        ['int.doubleLimits', 'Double Integral with Limits', '带上下限二重积分', '∬_⬚^⬚▒⬚'],
        ['int.doubleStacked', 'Double Integral with Stacked Limits', '带堆叠上下限二重积分', '∬_⬚^⬚▒⬚'],
        ['int.triple', 'Triple Integral', '三重积分', '∭▒⬚'],
        ['int.tripleLimits', 'Triple Integral with Limits', '带上下限三重积分', '∭_⬚^⬚▒⬚'],
        ['int.tripleStacked', 'Triple Integral with Stacked Limits', '带堆叠上下限三重积分', '∭_⬚^⬚▒⬚']
      ]],
      ['Contour Integrals', '曲线/曲面积分', [
        ['int.contour', 'Contour Integral', '环路积分', '∮▒⬚'],
        ['int.contourLimits', 'Contour Integral with Limits', '带上下限环路积分', '∮_⬚^⬚▒⬚'],
        ['int.contourStacked', 'Contour Integral with Stacked Limits', '带堆叠上下限环路积分', '∮_⬚^⬚▒⬚'],
        ['int.surface', 'Surface Integral', '曲面积分', '∯▒⬚'],
        ['int.surfaceLimits', 'Surface Integral with Limits', '带上下限曲面积分', '∯_⬚^⬚▒⬚'],
        ['int.surfaceStacked', 'Surface Integral with Stacked Limits', '带堆叠上下限曲面积分', '∯_⬚^⬚▒⬚'],
        ['int.volume', 'Volume Integral', '体积积分', '∰▒⬚'],
        ['int.volumeLimits', 'Volume Integral with Limits', '带上下限体积积分', '∰_⬚^⬚▒⬚'],
        ['int.volumeStacked', 'Volume Integral with Stacked Limits', '带堆叠上下限体积积分', '∰_⬚^⬚▒⬚']
      ]],
      ['Differentials', '微分', [
        ['int.dx', 'Differential x', '微分 dx', 'dx'],
        ['int.dy', 'Differential y', '微分 dy', 'dy'],
        ['int.dtheta', 'Differential theta', '微分 dθ', 'dθ']
      ]]
    ] },
    { id: 'largeOperator', en: 'Large Operator', zh: '大型运算符', sections: [
      ['Summations', '求和', [
        ['nary.sum', 'Summation', '求和', '∑▒⬚'],
        ['nary.sumLimits', 'Summation with Limits', '带上下限求和', '∑_⬚^⬚▒⬚'],
        ['nary.sumScripts', 'Summation with Subscript-Superscript Limits', '带侧标求和', '∑_⬚^⬚▒⬚'],
        ['nary.sumLower', 'Summation with Lower Limit', '带下限求和', '∑_⬚▒⬚'],
        ['nary.sumSub', 'Summation with Subscript Limit', '带下标求和', '∑_⬚▒⬚']
      ]],
      ['Products and Coproducts', '连乘与余积', [
        ['nary.prod', 'Product', '连乘', '∏▒⬚'],
        ['nary.prodLimits', 'Product with Limits', '带上下限连乘', '∏_⬚^⬚▒⬚'],
        ['nary.prodScripts', 'Product with Subscript-Superscript Limits', '带侧标连乘', '∏_⬚^⬚▒⬚'],
        ['nary.prodLower', 'Product with Lower Limit', '带下限连乘', '∏_⬚▒⬚'],
        ['nary.coprod', 'Coproduct', '余积', '∐▒⬚'],
        ['nary.coprodLimits', 'Coproduct with Limits', '带上下限余积', '∐_⬚^⬚▒⬚'],
        ['nary.coprodScripts', 'Coproduct with Subscript-Superscript Limits', '带侧标余积', '∐_⬚^⬚▒⬚'],
        ['nary.coprodLower', 'Coproduct with Lower Limit', '带下限余积', '∐_⬚▒⬚']
      ]],
      ['Unions and Intersections', '并集与交集', [
        ['nary.union', 'Union', '并集', '⋃▒⬚'],
        ['nary.unionLimits', 'Union with Limits', '带上下限并集', '⋃_⬚^⬚▒⬚'],
        ['nary.unionScripts', 'Union with Subscript-Superscript Limits', '带侧标并集', '⋃_⬚^⬚▒⬚'],
        ['nary.unionLower', 'Union with Lower Limit', '带下限并集', '⋃_⬚▒⬚'],
        ['nary.intersection', 'Intersection', '交集', '⋂▒⬚'],
        ['nary.intersectionLimits', 'Intersection with Limits', '带上下限交集', '⋂_⬚^⬚▒⬚'],
        ['nary.intersectionScripts', 'Intersection with Subscript-Superscript Limits', '带侧标交集', '⋂_⬚^⬚▒⬚'],
        ['nary.intersectionLower', 'Intersection with Lower Limit', '带下限交集', '⋂_⬚▒⬚']
      ]],
      ['Other Large Operators', '其他大型运算符', [
        ['nary.or', 'Logical OR', '逻辑或', '⋁▒⬚'],
        ['nary.orLimits', 'Logical OR with Limits', '带上下限逻辑或', '⋁_⬚^⬚▒⬚'],
        ['nary.and', 'Logical AND', '逻辑与', '⋀▒⬚'],
        ['nary.andLimits', 'Logical AND with Limits', '带上下限逻辑与', '⋀_⬚^⬚▒⬚'],
        ['nary.oplus', 'Circled Plus', '圈加', '⨁▒⬚'],
        ['nary.otimes', 'Circled Times', '圈乘', '⨂▒⬚'],
        ['nary.odot', 'Circled Dot', '圈点', '⨀▒⬚'],
        ['nary.uplus', 'Union with Plus', '并加', '⨄▒⬚'],
        ['nary.sqcup', 'Square Union', '方并', '⨆▒⬚']
      ]],
      ['Common Large Operators', '常用大型运算符', [
        ['nary.binomial', 'Summation over binomials', '二项式求和', '∑_k▒〖(n¦k)〗'],
        ['nary.sum0n', 'Summation from 0 to n', '0 到 n 求和', '∑_(i=0)^n▒⬚'],
        ['nary.double', 'Double summation', '双重求和', '∑_(0≤i≤m,0<j<n)▒P(i,j)'],
        ['nary.prodA', 'Product of A', '连乘 A', '∏_(k=1)^n▒A_k'],
        ['nary.unionXY', 'Union of intersections', '交的并', '⋃_(n=1)^m▒〖(X_n∩Y_n)〗']
      ]]
    ] },
    { id: 'bracket', en: 'Bracket', zh: '括号', sections: [
      ['Brackets', '括号', [
        ['brk.paren', 'Parentheses', '圆括号', '(⬚)'],
        ['brk.square', 'Brackets', '方括号', '[⬚]'],
        ['brk.brace', 'Braces', '花括号', '{⬚}'],
        ['brk.angle', 'Angle Brackets', '尖括号', '⟨⬚⟩'],
        ['brk.floor', 'Floor', '下取整', '⌊⬚⌋'],
        ['brk.ceil', 'Ceiling', '上取整', '⌈⬚⌉'],
        ['brk.abs', 'Vertical Bars', '绝对值', '|⬚|'],
        ['brk.norm', 'Double Vertical Bars', '范数', '‖⬚‖'],
        ['brk.dbl', 'Double Square Brackets', '双方括号', '⟦⬚⟧'],
        ['brk.leftSquare', 'Left Bracket Twice', '双重左方括号', '├[⬚[┤'],
        ['brk.rightSquare', 'Right Bracket Twice', '双重右方括号', '├]⬚]┤'],
        ['brk.outward', 'Outward Brackets', '外翻括号', '├]⬚[┤']
      ]],
      ['Brackets with Separators', '带分隔符的括号', [
        ['brk.parenSep', 'Parentheses with Separator', '圆括号 + 分隔符', '(⬚│⬚)'],
        ['brk.braceSep', 'Braces with Separator', '花括号 + 分隔符', '{⬚│⬚}'],
        ['brk.angleSep', 'Angle Brackets with Separator', '尖括号 + 分隔符', '⟨⬚│⬚⟩'],
        ['brk.angleSep2', 'Angle Brackets with Two Separators', '尖括号 + 两个分隔符', '⟨⬚│⬚│⬚⟩']
      ]],
      ['Single Brackets', '单边括号', [
        ['brk.leftParen', 'Single Left Parenthesis', '单左圆括号', '(⬚┤'],
        ['brk.rightParen', 'Single Right Parenthesis', '单右圆括号', '├⬚)'],
        ['brk.leftSquareOnly', 'Single Left Bracket', '单左方括号', '[⬚┤'],
        ['brk.rightSquareOnly', 'Single Right Bracket', '单右方括号', '├⬚]'],
        ['brk.leftBrace', 'Single Left Brace', '单左花括号', '{⬚┤'],
        ['brk.rightBrace', 'Single Right Brace', '单右花括号', '├⬚}'],
        ['brk.leftBar', 'Single Left Bar', '单竖线', '├|⬚┤'],
        ['brk.leftAngle', 'Single Left Angle', '单左尖括号', '⟨⬚┤']
      ]],
      ['Cases and Stacks', '分段与堆叠', [
        ['brk.cases2', 'Cases (Two Conditions)', '分段函数（两行）', '{█(⬚@⬚)┤'],
        ['brk.cases3', 'Cases (Three Conditions)', '分段函数（三行）', '{█(⬚@⬚@⬚)┤'],
        ['brk.stack2', 'Stack Object', '堆叠（两行）', '█(⬚@⬚)'],
        ['brk.stack3', 'Stack Object (Three)', '堆叠（三行）', '█(⬚@⬚@⬚)'],
        ['brk.binom', 'Binomial Coefficient', '二项式系数', '(⬚¦⬚)'],
        ['brk.binomAngle', 'Binomial Coefficient with Angle Brackets', '二项式系数（尖括号）', '⟨⬚¦⬚⟩']
      ]],
      ['Common Brackets', '常用括号', [
        ['brk.casesAbs', 'Absolute value cases', '绝对值分段', 'f(x)={█(−x,&x<0@x,&x≥0)┤'],
        ['brk.nk', 'Binomial Coefficient', '组合数 (n k)', '(n¦k)'],
        ['brk.nk2', 'Binomial Coefficient (angle)', '组合数（尖括号）', '⟨n¦k⟩']
      ]]
    ] },
    { id: 'function', en: 'Function', zh: '函数', sections: [
      ['Trigonometric Functions', '三角函数', [
        ['fn.sin', 'Sine Function', '正弦', 'sin⁡⬚'], ['fn.cos', 'Cosine Function', '余弦', 'cos⁡⬚'],
        ['fn.tan', 'Tangent Function', '正切', 'tan⁡⬚'], ['fn.csc', 'Cosecant Function', '余割', 'csc⁡⬚'],
        ['fn.sec', 'Secant Function', '正割', 'sec⁡⬚'], ['fn.cot', 'Cotangent Function', '余切', 'cot⁡⬚']
      ]],
      ['Inverse Functions', '反函数', [
        ['fn.asin', 'Inverse Sine Function', '反正弦', 'sin^(−1)⁡⬚'], ['fn.acos', 'Inverse Cosine Function', '反余弦', 'cos^(−1)⁡⬚'],
        ['fn.atan', 'Inverse Tangent Function', '反正切', 'tan^(−1)⁡⬚'], ['fn.acsc', 'Inverse Cosecant Function', '反余割', 'csc^(−1)⁡⬚'],
        ['fn.asec', 'Inverse Secant Function', '反正割', 'sec^(−1)⁡⬚'], ['fn.acot', 'Inverse Cotangent Function', '反余切', 'cot^(−1)⁡⬚']
      ]],
      ['Hyperbolic Functions', '双曲函数', [
        ['fn.sinh', 'Hyperbolic Sine Function', '双曲正弦', 'sinh⁡⬚'], ['fn.cosh', 'Hyperbolic Cosine Function', '双曲余弦', 'cosh⁡⬚'],
        ['fn.tanh', 'Hyperbolic Tangent Function', '双曲正切', 'tanh⁡⬚'], ['fn.csch', 'Hyperbolic Cosecant Function', '双曲余割', 'csch⁡⬚'],
        ['fn.sech', 'Hyperbolic Secant Function', '双曲正割', 'sech⁡⬚'], ['fn.coth', 'Hyperbolic Cotangent Function', '双曲余切', 'coth⁡⬚']
      ]],
      ['Inverse Hyperbolic Functions', '反双曲函数', [
        ['fn.asinh', 'Inverse Hyperbolic Sine Function', '反双曲正弦', 'sinh^(−1)⁡⬚'], ['fn.acosh', 'Inverse Hyperbolic Cosine Function', '反双曲余弦', 'cosh^(−1)⁡⬚'],
        ['fn.atanh', 'Inverse Hyperbolic Tangent Function', '反双曲正切', 'tanh^(−1)⁡⬚'], ['fn.acsch', 'Inverse Hyperbolic Cosecant Function', '反双曲余割', 'csch^(−1)⁡⬚'],
        ['fn.asech', 'Inverse Hyperbolic Secant Function', '反双曲正割', 'sech^(−1)⁡⬚'], ['fn.acoth', 'Inverse Hyperbolic Cotangent Function', '反双曲余切', 'coth^(−1)⁡⬚']
      ]],
      ['Common Functions', '常用函数', [
        ['fn.sintheta', 'Sine theta', 'sin θ', 'sin⁡θ'],
        ['fn.cos2x', 'Cosine 2x', 'cos 2x', 'cos⁡2x'],
        ['fn.tanIdentity', 'Tangent formula', 'tan 恒等式', 'tan⁡θ=sin⁡θ/cos⁡θ']
      ]]
    ] },
    { id: 'accent', en: 'Accent', zh: '重音与修饰', sections: [
      ['Accents', '重音符号', [
        ['acc.dot', 'Dot', '点', '⬚\u0307'], ['acc.ddot', 'Double Dot', '双点', '⬚\u0308'], ['acc.dddot', 'Triple Dot', '三点', '⬚\u20DB'],
        ['acc.hat', 'Hat', '尖帽', '⬚\u0302'], ['acc.check', 'Check', '倒帽', '⬚\u030C'], ['acc.acute', 'Acute', '锐音', '⬚\u0301'],
        ['acc.grave', 'Grave', '钝音', '⬚\u0300'], ['acc.breve', 'Breve', '短音', '⬚\u0306'], ['acc.tilde', 'Tilde', '波浪', '⬚\u0303'],
        ['acc.bar', 'Bar', '横线', '⬚\u0305'], ['acc.dbar', 'Double Bar', '双横线', '⬚\u033F'],
        ['acc.overbrace', 'Overbrace', '上花括号', '⏞⬚'], ['acc.underbrace', 'Underbrace', '下花括号', '⏟⬚'],
        ['acc.braceAbove', 'Grouping Character Above', '上标注', '⏞(⬚)┴⬚'], ['acc.braceBelow', 'Grouping Character Below', '下标注', '⏟(⬚)┬⬚'],
        ['acc.leftArrow', 'Leftwards Arrow Above', '上左箭头', '⬚\u20D6'], ['acc.rightArrow', 'Rightwards Arrow Above', '上右箭头', '⬚\u20D7'],
        ['acc.bothArrow', 'Left Right Arrow Above', '上双向箭头', '⬚\u20E1'], ['acc.leftHarpoon', 'Leftwards Harpoon Above', '上左鱼叉', '⬚\u20D0'],
        ['acc.rightHarpoon', 'Rightwards Harpoon Above', '上右鱼叉', '⬚\u20D1']
      ]],
      ['Boxed Formulas', '方框公式', [
        ['acc.boxed', 'Boxed Formula', '方框', '▭(⬚)'],
        ['acc.boxedPythagoras', 'Boxed Formula (example)', '方框示例', '▭(a^2=b^2+c^2)']
      ]],
      ['Overbars and Underbars', '上划线与下划线', [
        ['acc.overbar', 'Overbar', '上划线', '¯(⬚)'],
        ['acc.underbar', 'Underbar', '下划线', '▁(⬚)']
      ]],
      ['Common Accent Objects', '常用修饰对象', [
        ['acc.vecA', 'Vector A', '向量 A', 'A\u20D7'],
        ['acc.vecAB', 'Vector AB', '向量 AB', '(AB)\u20E1'],
        ['acc.xbar', 'x bar', '均值 x̄', 'x\u0305'],
        ['acc.notAxorB', 'A xor B', '异或取反', '¯(A⊕B)']
      ]]
    ] },
    { id: 'limitLog', en: 'Limit and Log', zh: '极限与对数', sections: [
      ['Functions', '函数', [
        ['lim.logBase', 'Logarithm with Base', '带底对数', 'log_⬚⁡⬚'],
        ['lim.log', 'Logarithm', '对数', 'log⁡⬚'],
        ['lim.lim', 'Limit', '极限', 'lim┬⬚⁡⬚'],
        ['lim.min', 'Minimum', '最小值', 'min┬⬚⁡⬚'],
        ['lim.max', 'Maximum', '最大值', 'max┬⬚⁡⬚'],
        ['lim.ln', 'Natural Logarithm', '自然对数', 'ln⁡⬚']
      ]],
      ['Common Functions', '常用', [
        ['lim.e', 'Limit Example', '极限示例 (1+1/n)^n', 'lim┬(n→∞)⁡〖(1+1/n)^n〗'],
        ['lim.maxExample', 'Maximum Example', '最大值示例', 'max┬(0≤x≤1)⁡〖xe^(−x^2)〗']
      ]]
    ] },
    { id: 'operator', en: 'Operator', zh: '运算符结构', sections: [
      ['Common Operators', '常用运算符', [
        ['op.colonEq', 'Colon Equal', '定义等于 ≔', '≔'], ['op.eqeq', 'Equal Equal', '双等号 ==', '=='],
        ['op.plusEq', 'Plus Equal', '加等于 +=', '+='], ['op.minusEq', 'Minus Equal', '减等于 −=', '−='],
        ['op.defEq', 'Equal by Definition', '按定义相等 ≝', '≝'], ['op.measured', 'Measured By', '约等于测得 ≞', '≞'],
        ['op.delta', 'Delta Equal To', '定义等于 ≜', '≜']
      ]],
      ['Operator Structures', '运算符结构', [
        ['op.leftArrowBelow', 'Left Arrow with Text Below', '左箭头（下方文字）', '⟵┬⬚'],
        ['op.rightArrowBelow', 'Right Arrow with Text Below', '右箭头（下方文字）', '⟶┬⬚'],
        ['op.leftArrowAbove', 'Left Arrow with Text Above', '左箭头（上方文字）', '⟵┴⬚'],
        ['op.rightArrowAbove', 'Right Arrow with Text Above', '右箭头（上方文字）', '⟶┴⬚'],
        ['op.LeftArrowBelow', 'Double Left Arrow with Text Below', '双线左箭头（下方文字）', '⟸┬⬚'],
        ['op.RightArrowBelow', 'Double Right Arrow with Text Below', '双线右箭头（下方文字）', '⟹┬⬚'],
        ['op.LeftArrowAbove', 'Double Left Arrow with Text Above', '双线左箭头（上方文字）', '⟸┴⬚'],
        ['op.RightArrowAbove', 'Double Right Arrow with Text Above', '双线右箭头（上方文字）', '⟹┴⬚'],
        ['op.bothArrowBelow', 'Left Right Arrow with Text Below', '双向箭头（下方文字）', '⟷┬⬚'],
        ['op.bothArrowAbove', 'Left Right Arrow with Text Above', '双向箭头（上方文字）', '⟷┴⬚'],
        ['op.BothArrowBelow', 'Double Left Right Arrow with Text Below', '双线双向箭头（下方文字）', '⟺┬⬚'],
        ['op.BothArrowAbove', 'Double Left Right Arrow with Text Above', '双线双向箭头（上方文字）', '⟺┴⬚'],
        ['op.colonEqAbove', 'Text over Colon Equal', '≔ 上方文字', '≔┴⬚'],
        ['op.eqAbove', 'Text over Equal', '= 上方文字', '=┴⬚']
      ]],
      ['Common Operator Structures', '常用运算符结构', [
        ['op.yields', 'Yields', '推导 ⟶', '⟶┴(yields)'],
        ['op.deltaArrow', 'Delta over arrow', '箭头上的 Δ', '⟶┴∆']
      ]]
    ] },
    { id: 'matrix', en: 'Matrix', zh: '矩阵', sections: [
      ['Empty Matrices', '空矩阵', [
        ['mat.1x2', '1×2 Empty Matrix', '1×2 空矩阵', '■(⬚&⬚)'],
        ['mat.2x1', '2×1 Empty Matrix', '2×1 空矩阵', '■(⬚@⬚)'],
        ['mat.1x3', '1×3 Empty Matrix', '1×3 空矩阵', '■(⬚&⬚&⬚)'],
        ['mat.3x1', '3×1 Empty Matrix', '3×1 空矩阵', '■(⬚@⬚@⬚)'],
        ['mat.2x2', '2×2 Empty Matrix', '2×2 空矩阵', '■(⬚&⬚@⬚&⬚)'],
        ['mat.2x3', '2×3 Empty Matrix', '2×3 空矩阵', '■(⬚&⬚&⬚@⬚&⬚&⬚)'],
        ['mat.3x2', '3×2 Empty Matrix', '3×2 空矩阵', '■(⬚&⬚@⬚&⬚@⬚&⬚)'],
        ['mat.3x3', '3×3 Empty Matrix', '3×3 空矩阵', '■(⬚&⬚&⬚@⬚&⬚&⬚@⬚&⬚&⬚)']
      ]],
      ['Dots', '点阵', [
        ['mat.cdots', 'Midline Dots', '行省略号', '⋯'],
        ['mat.ldots', 'Baseline Dots', '底省略号', '…'],
        ['mat.vdots', 'Vertical Dots', '列省略号', '⋮'],
        ['mat.ddots', 'Diagonal Dots', '斜省略号', '⋱'],
        ['mat.adots', 'Up Diagonal Dots', '上斜省略号', '⋰']
      ]],
      ['Identity Matrices', '单位矩阵', [
        ['mat.id2', '2×2 Identity Matrix', '2×2 单位矩阵', '■(1&0@0&1)'],
        ['mat.id2zeros', '2×2 Identity Matrix (sparse)', '2×2 单位矩阵（稀疏）', '■(1&⬚@⬚&1)'],
        ['mat.id3', '3×3 Identity Matrix', '3×3 单位矩阵', '■(1&0&0@0&1&0@0&0&1)'],
        ['mat.id3zeros', '3×3 Identity Matrix (sparse)', '3×3 单位矩阵（稀疏）', '■(1&⬚&⬚@⬚&1&⬚@⬚&⬚&1)']
      ]],
      ['Matrices with Brackets', '带括号矩阵', [
        ['mat.paren', '2×2 Matrix in Parentheses', '2×2 圆括号矩阵', '(■(⬚&⬚@⬚&⬚))'],
        ['mat.square', '2×2 Matrix in Brackets', '2×2 方括号矩阵', '[■(⬚&⬚@⬚&⬚)]'],
        ['mat.det', '2×2 Determinant', '2×2 行列式', '|■(⬚&⬚@⬚&⬚)|'],
        ['mat.norm', '2×2 Matrix in Double Bars', '2×2 范数矩阵', '‖■(⬚&⬚@⬚&⬚)‖']
      ]],
      ['Sparse Matrices', '稀疏矩阵', [
        ['mat.sparse', 'n×n Matrix', 'n×n 矩阵', '(■(a_11&⋯&a_(1n)@⋮&⋱&⋮@a_(m1)&⋯&a_(mn)))'],
        ['mat.identityN', 'n×n Identity Matrix', 'n×n 单位矩阵', '[■(1&0&⋯&0@0&1&⋯&0@⋮&⋮&⋱&⋮&0&0&⋯&1)]']
      ]]
    ] }
  ];

  // ── WordCraft SYMBOL_SETS → 中文分组 ──
  const S = {
    basic: '±∞=≠~×÷!∝<≪>≫≤≥∓≅≈≡∀∁∂√∛∜∪∩∅%°℉℃∆∇∃∄∈∋←↑→↓↔∴+−¬αβγδεϵθϑμπρστφωω∗∙⋮⋯⋰⋱ℵℶ∎',
    greek: 'αβγδεϵζηθϑικλμνξοπϖρϱσςτυφϕχψωΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ',
    operators: '+−÷×±∓∝∕∗∘∙√∛∜∩∪⊎⊓⊔∧∨⊕⊖⊗⊘⊙⊚⊛⊞⊟⊠⊡⋄⋅⋆⋉⋊∔∸∖≀=≠<>≤≥≮≰≯≱≡∼≃≈≅≢≄≉≇∝≪≫∈∋∉⊂⊃⊆⊇≺≻≼≽⊏⊐⊑⊒∥⊥⊢⊣⋈≍∴∵∷≐≑≒≓≔≕≖≗≜≝≞≟∑∫∬∭∮∯∰∏∐⋂⋃⋀⋁⨀⨁⨂⨄⨆',
    arrows: '←→↑↓↔↕⇐⇒⇑⇓⇔⇕⟵⟶⟷⟸⟹⟺↦⟼↩↪↼↽⇀⇁↿↾⇃⇂⇋⇌⇄⇆⇇⇉⇈⇊↖↗↘↙↶↷↺↻⊸↜↝↞↠↢↣↫↬↭⇚⇛↰↱⇝',
    negrel: '≠≮≯≰≱≢≁≄≉≇≭≨≩⊀⊁⋠⋡∉∌⊄⊅⊈⊉⊊⊋⋢⋣⋦⋧⋨⋩⋪⋫⋬⋭∤∦⊬⊭⊮⊯∄',
    geometry: '∟∠∡∢⊾⊿⋕⊥∤∥∦∶∷∴∵∎△▭▱○◊□◇⊡⊙'
  };
  const SYM_GROUPS = [
    { id: 'greek', zh: '希腊字母', en: 'Greek', chars: S.greek },
    { id: 'ops', zh: '运算', en: 'Operators', chars: '±∓×÷∗∘∙√∛∜∪∩∧∨⊕⊖⊗⊘⊙⊚⊛⊞⊟⊠⊡⋄⋅⋆∔∸∖' },
    { id: 'rel', zh: '关系', en: 'Relations', chars: '=≠<>≤≥≮≰≯≱≡∼≃≈≅≢≄≉≇≪≫∈∋∉⊂⊃⊆⊇≺≻≼≽⊏⊐⊑⊒∥⊥⊢⊣⋈≍≐≑≒≓≔≕≜≝≞≟∴∵∷∈∋∉' },
    { id: 'arrow', zh: '箭头', en: 'Arrows', chars: S.arrows },
    { id: 'set', zh: '集合', en: 'Sets', chars: '∈∋∉⊂⊃⊆⊇⊊⊋⊄⊅⊈⊉⊎⊓⊔∪∩∅∀∁∃∄∌⋃⋂ℝℕℤℚℂ' },
    { id: 'dots', zh: '点', en: 'Dots', chars: '⋯⋮⋱⋰…·∙∗°' },
    { id: 'geo', zh: '几何', en: 'Geometry', chars: S.geometry }
  ];
  const FN_CHIPS = [
    { t: 'sin', tex: '\\sin()', plain: 'sin()', back: 1 }, { t: 'cos', tex: '\\cos()', plain: 'cos()', back: 1 },
    { t: 'tan', tex: '\\tan()', plain: 'tan()', back: 1 }, { t: 'cot', tex: '\\cot()', plain: 'cot()', back: 1 },
    { t: 'sec', tex: '\\sec()', plain: 'sec()', back: 1 }, { t: 'csc', tex: '\\csc()', plain: 'csc()', back: 1 },
    { t: 'arcsin', tex: '\\arcsin()', plain: 'asin()', back: 1 }, { t: 'arccos', tex: '\\arccos()', plain: 'acos()', back: 1 },
    { t: 'arctan', tex: '\\arctan()', plain: 'atan()', back: 1 },
    { t: 'sinh', tex: '\\sinh()', plain: 'sinh()', back: 1 }, { t: 'cosh', tex: '\\cosh()', plain: 'cosh()', back: 1 },
    { t: 'tanh', tex: '\\tanh()', plain: 'tanh()', back: 1 },
    { t: 'ln', tex: '\\ln()', plain: 'ln()', back: 1 }, { t: 'log', tex: '\\log()', plain: 'log()', back: 1 },
    { t: 'exp', tex: '\\exp()', plain: 'exp()', back: 1 }, { t: '√', tex: '\\sqrt{}', plain: 'sqrt()', back: 1 },
    { t: 'lim', tex: '\\lim_{x \\to 0}', plain: 'lim', back: 0 },
    { t: 'max', tex: '\\max()', plain: 'max()', back: 1 }, { t: 'min', tex: '\\min()', plain: 'min()', back: 1 },
    { t: '|x|', tex: '\\left|x\\right|', plain: 'abs()', back: 1 }
  ];

  // ── WordCraft BUILT_INS（公式库）+ 物理 / 工程力学 ──
  const BG = [
    { id: 'geo', zh: '几何', en: 'Geometry' },
    { id: 'alg', zh: '代数', en: 'Algebra' },
    { id: 'calc', zh: '微积分', en: 'Calculus' },
    { id: 'trig', zh: '三角', en: 'Trigonometry' },
    { id: 'prob', zh: '概率统计', en: 'Probability & Statistics' },
    { id: 'phys', zh: '物理', en: 'Physics' },
  ];
  const BUILT_INS = [
    { id: 'pythagoras', group: 'geo', zh: '勾股定理', en: 'Pythagorean theorem', linear: 'a^2+b^2=c^2' },
    { id: 'area', group: 'geo', zh: '圆面积', en: 'Circle area', linear: 'A=πr^2' },
    { id: 'heron', group: 'geo', zh: '海伦公式', en: "Heron's formula", tex: 'S=\\sqrt{p(p-a)(p-b)(p-c)}' },
    { id: 'quadratic', group: 'alg', zh: '一元二次方程求根', en: 'Quadratic formula', linear: 'x=(−b±√(b^2−4ac))/2a' },
    { id: 'binomial', group: 'alg', zh: '二项式定理', en: 'Binomial theorem', linear: '(x+a)^n=∑_(k=0)^n▒〖(n¦k) x^k a^(n−k)〗' },
    { id: 'expansion', group: 'alg', zh: '幂级数展开 (1+x)ⁿ', en: 'Power series of (1+x)ⁿ', linear: '(1+x)^n=1+nx/1!+(n(n−1)x^2)/2!+⋯' },
    { id: 'euler', group: 'alg', zh: '欧拉公式 e^(iπ)+1=0', en: "Euler's identity", linear: 'e^(iπ)+1=0' },
    { id: 'derivative', group: 'calc', zh: '导数定义（极限）', en: 'Derivative as a limit', linear: "f'(x)=lim┬(h→0)⁡〖(f(x+h)−f(x))/h〗" },
    { id: 'taylor', group: 'calc', zh: '指数函数级数', en: 'Exponential series', linear: 'e^x=1+x/1!+x^2/2!+x^3/3!+⋯,  −∞<x<∞' },
    { id: 'gaussian', group: 'calc', zh: '高斯积分 ∫e^(−x²)dx=√π', en: 'Integral of e^(−x²)', linear: '∫_(−∞)^∞▒e^(−x^2) dx=√π' },
    { id: 'fourier', group: 'calc', zh: '傅里叶级数', en: 'Fourier series', linear: 'f(x)=a_0+∑_(n=1)^∞▒〖(a_n cos⁡〖nπx/L〗+b_n sin⁡〖nπx/L〗)〗' },
    { id: 'trig1', group: 'trig', zh: '和差化积（正弦）', en: 'Sum or difference of sines', linear: 'sin⁡α±sin⁡β=2 sin⁡〖1/2(α±β)〗 cos⁡〖1/2(α∓β)〗' },
    { id: 'trig2', group: 'trig', zh: '和差化积（余弦）', en: 'Sum of cosines', linear: 'cos⁡α+cos⁡β=2 cos⁡〖1/2(α+β)〗 cos⁡〖1/2(α−β)〗' },
    { id: 'sin2cos2', group: 'trig', zh: '同角三角恒等式', en: 'Pythagorean identity', tex: '\\sin^{2}\\theta+\\cos^{2}\\theta=1' },
    { id: 'cosineLaw', group: 'trig', zh: '余弦定理', en: 'Law of cosines', tex: 'c^{2}=a^{2}+b^{2}-2ab\\cos C' },
    { id: 'sineLaw', group: 'trig', zh: '正弦定理', en: 'Law of sines', tex: '\\frac{a}{\\sin A}=\\frac{b}{\\sin B}=\\frac{c}{\\sin C}' },
    { id: 'normal', group: 'prob', zh: '正态分布密度', en: 'Normal probability density', linear: 'f(x)=1/(σ√(2π)) e^(−(x−μ)^2/(2σ^2))' },
    { id: 'bayes', group: 'prob', zh: '贝叶斯公式', en: "Bayes' rule", linear: 'P(A|B)=(P(B|A)P(A))/P(B)' },
    { id: 'expectation', group: 'prob', zh: '数学期望', en: 'Expected value', tex: 'E[X]=\\sum_{i} x_{i}p_{i}' },
    { id: 'newton2', group: 'phys', zh: '牛顿第二定律', en: "Newton's second law", tex: 'F=ma' },
    { id: 'ke', group: 'phys', zh: '动能', en: 'Kinetic energy', tex: 'E_{k}=\\frac{1}{2}mv^{2}' },
    { id: 'emc2', group: 'phys', zh: '质能方程', en: 'Mass-energy equivalence', tex: 'E=mc^{2}' },
    { id: 'grav', group: 'phys', zh: '万有引力定律', en: 'Newton\'s law of gravitation', tex: 'F=G\\frac{m_{1}m_{2}}{r^{2}}' },
    { id: 'ohm', group: 'phys', zh: '欧姆定律', en: "Ohm's law", tex: 'U=IR' },
  ];

  // 供 informula.js 使用：把数据项转成插入用条目（lang 决定显示名，zh/en 两语都保留给最近使用与搜索）
  function tplItem(tpl, lang) {
    const zh = tpl[2] || tpl[1] || '';
    const en = tpl[1] || tpl[2] || '';
    const isEn = lang === 'en';
    const linear = tpl[3];
    const raw = toLatex(linear);
    return {
      t: isEn ? en : zh, label: isEn ? zh : en, zh: zh, en: en, id: tpl[0],
      tex: toInsertTex(linear), plain: toInsertTex(linear), back: backOf(linear),
      preview: previewTex(raw), linear: linear
    };
  }
  function builtinItem(b, lang) {
    const zh = b.zh || b.en || '';
    const en = b.en || b.zh || '';
    const isEn = lang === 'en';
    const t = isEn ? en : zh;
    const label = isEn ? zh : en;
    if (b.tex) return { t: t, label: label, zh: zh, en: en, id: b.id, tex: b.tex, plain: b.tex, back: 0, preview: b.tex, builtin: true };
    const raw = toLatex(b.linear);
    return { t: t, label: label, zh: zh, en: en, id: b.id, tex: toInsertTex(b.linear), plain: toInsertTex(b.linear), back: backOf(b.linear), preview: previewTex(raw), builtin: true };
  }
  function symItem(ch) {
    const tex = U2T[ch] || ch;
    return { t: ch, tex: tex, plain: GREEK.has(tex) ? tex.replace('\\', '') : (tex.length > 1 && tex[0] === '\\' ? ch : tex), back: 0, char: ch, search: ch + ' ' + tex };
  }

  SKW.FormulaLib = {
    SLOT: SLOT,
    U2T: U2T,
    STRUCTURES: STRUCTURES,
    SYMBOL_SETS: S,
    SYM_GROUPS: SYM_GROUPS,
    FN_CHIPS: FN_CHIPS,
    BUILTIN_GROUPS: BG,
    BUILT_INS: BUILT_INS,
    toLatex: toLatex,
    toInsertTex: toInsertTex,
    previewTex: previewTex,
    backOf: backOf,
    tplItem: tplItem,
    builtinItem: builtinItem,
    symItem: symItem
  };
})();
