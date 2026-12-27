/* SpatialX · tool-formula-analyze.js
 * 公式块右键「公式解析」→ 独立解析窗口（步骤 + 可选函数图）。
 *  - 不调任何 API、不改块数据；只读公式块 latex。
 *  - 符号计算全部由本地 Nerdamer CAS（vendor/nerdamer）实算：化简 / 求解 / 求导 / 积分 / 极限 / 偏导。
 *  - 未算出的步骤如实标注限制，不写假步骤。
 * 对外：SKW.FormulaAnalyze.openMenu(x,y,block,tex) / open(block,tex) / analyzeTex(tex)
 */
(function () {
  'use strict';
  var SKW = window.SKW = window.SKW || {};
  if (SKW.FormulaAnalyze) return;

  /* ================= 0. 小工具 ================= */
  function isEn() { return !!(SKW.I18n && SKW.I18n.lang && SKW.I18n.lang() === 'en'); }
  function T(zh, en) { return isEn() ? en : zh; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function toast(msg) { if (SKW.app && SKW.app.toast) SKW.app.toast(msg); }
  function copyText(t) {
    t = String(t == null ? '' : t);
    if (SKW.Doc && typeof SKW.Doc.copyText === 'function') return SKW.Doc.copyText(t);
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t); } catch (e) { /* ignore */ }
    return Promise.resolve(false);
  }
  function fmt(v, d) {
    if (v == null || !isFinite(v)) return '—';
    var p = Math.pow(10, d == null ? 4 : d);
    var r = Math.round(v * p) / p;
    if (Object.is(r, -0)) r = 0;
    var s = String(r);
    if (s.indexOf('e') >= 0) return r.toExponential(3);
    return s;
  }

  /* ================= 1. LaTeX 词法 / 语法（轻量） ================= */
  var CMD_SYM = {
    cdot: '*', times: '*', div: '/', pm: '±', mp: '∓', approx: '≈', neq: '≠', ne: '≠',
    leq: '≤', le: '≤', geq: '≥', ge: '≥', to: '→', rightarrow: '→', Rightarrow: '⇒'
  };
  var CMD_GREEK = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η',
    theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π',
    rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ',
    Omega: 'Ω', partial: '∂', infty: '∞', nabla: '∇'
  };
  var CMD_FUNC = {
    sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', csc: 'csc',
    arcsin: 'asin', arccos: 'acos', arctan: 'atan', sinh: 'sinh', cosh: 'cosh', tanh: 'tanh',
    ln: 'ln', log: 'log', exp: 'exp', abs: 'abs', max: 'max', min: 'min'
  };
  var CMD_IGNORE = {
    left: 1, right: 1, big: 1, Big: 1, bigg: 1, Bigg: 1, displaystyle: 1, textstyle: 1, limits: 1, nolimits: 1, mathstrut: 1,
    quad: 1, qquad: 1, enspace: 1, thinspace: 1, medspace: 1, thickspace: 1, negthinspace: 1, negmedspace: 1, negthickspace: 1,
    ',': 1, ';': 1, ':': 1, '!': 1, ' ': 1
  };
  var GREEK_REV = {};
  Object.keys(CMD_GREEK).forEach(function (k) { if (!GREEK_REV[CMD_GREEK[k]]) GREEK_REV[CMD_GREEK[k]] = k; });
  var FN_TEX = { asin: 'arcsin', acos: 'arccos', atan: 'arctan' };

  function tokenize(src) {
    var s = String(src || '');
    var out = [], i = 0, n = s.length;
    while (i < n) {
      var c = s[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
      if (c === '%') { while (i < n && s[i] !== '\n') i++; continue; }
      if (c === '\\') {
        var m = /^\\([A-Za-z]+|,|;|!|:|\s)/.exec(s.slice(i));
        if (m) { out.push({ t: 'cmd', v: m[1] === ' ' ? ' ' : m[1], src: m[0] }); i += m[0].length; }
        else { out.push({ t: 'cmd', v: s[i + 1] || '', src: s.slice(i, i + 2) }); i += 2; }
        continue;
      }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] || ''))) {
        var mm = /^(?:\d+\.?\d*|\.\d+)/.exec(s.slice(i));
        out.push({ t: 'num', v: parseFloat(mm[0]), raw: mm[0], src: mm[0] });
        i += mm[0].length;
        continue;
      }
      if (/[A-Za-z]/.test(c)) {
        // 识别常见多字母写法：pi / sin / cos / sqrt / ln …；其余按单字母变量（保留 xsinx 这类隐式乘法）
        var mw = /^[A-Za-z]+/.exec(s.slice(i));
        var word = mw ? mw[0] : c;
        if (word === 'pi') { out.push({ t: 'id', v: 'π', src: 'pi' }); i += 2; continue; }
        if (word === 'sqrt') { out.push({ t: 'cmd', v: 'sqrt', src: 'sqrt' }); i += 4; continue; }
        if (CMD_FUNC[word]) { out.push({ t: 'cmd', v: word, src: word }); i += word.length; continue; }
        out.push({ t: 'id', v: c, src: c }); i++; continue;
      }
      if (c === '{') { out.push({ t: 'lb', src: '{' }); i++; continue; }
      if (c === '}') { out.push({ t: 'rb', src: '}' }); i++; continue; }
      if (c === '(' || c === '[') { out.push({ t: 'open', v: c, src: c }); i++; continue; }
      if (c === ')' || c === ']') { out.push({ t: 'close', v: c, src: c }); i++; continue; }
      if (c === '^') { out.push({ t: 'sup', src: '^' }); i++; continue; }
      if (c === '_') { out.push({ t: 'sub', src: '_' }); i++; continue; }
      if (c === ',') { out.push({ t: 'comma', src: ',' }); i++; continue; }
      if ('+-*/=<>'.indexOf(c) >= 0) { out.push({ t: 'op', v: c, src: c }); i++; continue; }
      if (c === '·' || c === '×') { out.push({ t: 'op', v: '*', src: c }); i++; continue; }
      if (c === '÷') { out.push({ t: 'op', v: '/', src: c }); i++; continue; }
      if (c === '−') { out.push({ t: 'op', v: '-', src: c }); i++; continue; }
      if (c === '!') { i++; continue; }
      // 不认识的字符：跳过（保留原公式渲染）
      i++;
    }
    return out;
  }

  var nodeSeq = 0;

  function parseLatex(src) {
    var toks = tokenize(src);
    if (!toks.length) throw new Error('空表达式');
    var pos = 0;
    function peek(k) { return toks[pos + (k || 0)]; }
    function next() { return toks[pos++]; }
    function isOp(v) { var t = peek(); return !!(t && t.t === 'op' && t.v === v); }
    function isCmd(v) { var t = peek(); return !!(t && t.t === 'cmd' && t.v === v); }
    function fail(msg) { throw new Error(msg); }

    function pTop() {
      var l = pAdd();
      if (isOp('=')) { next(); var r = pAdd(); return { k: 'eq', l: l, r: r }; }
      return l;
    }
    function pAdd() {
      var n = pMul();
      for (;;) {
        if (isOp('+') || isOp('-')) { var op = next().v; n = { k: 'bin', op: op, a: n, b: pMul() }; }
        else break;
      }
      return n;
    }
    function pMul() {
      var n = pUnary();
      for (;;) {
        var t = peek();
        if (!t) break;
        if (t.t === 'cmd' && CMD_IGNORE[t.v]) { next(); continue; }
        if (t.t === 'op' && (t.v === '*' || t.v === '/')) {
          next();
          var r = pUnary();
          n = t.v === '/' ? { k: 'frac', num: n, den: r } : { k: 'bin', op: '*', a: n, b: r };
          continue;
        }
        if (t.t === 'cmd' && CMD_SYM[t.v] === '*') { next(); n = { k: 'bin', op: '*', a: n, b: pUnary() }; continue; }
        if (t.t === 'cmd' && CMD_SYM[t.v] === '/') { next(); n = { k: 'frac', num: n, den: pUnary() }; continue; }
        if (t.t === 'cmd' && CMD_SYM[t.v] === '→') { next(); n = { k: 'bin', op: '→', a: n, b: pUnary() }; continue; }
        if (t.t === 'cmd' && CMD_SYM[t.v]) { next(); continue; }
        // \frac{d}{dx} 后紧跟的被求导式并入导数节点
        if (n.k === 'deriv' && !n.expr) {
          if (t.t === 'num' || t.t === 'id' || t.t === 'open' || t.t === 'lb' ||
              (t.t === 'cmd' && !CMD_SYM[t.v] && !CMD_IGNORE[t.v])) {
            n = { k: 'deriv', v: n.v, expr: pUnary(), op: 'd' };
            continue;
          }
        }
        if (t.t === 'num' || t.t === 'id' || t.t === 'open' || t.t === 'lb' ||
            (t.t === 'cmd' && !CMD_FUNC[t.v])) {
          // 隐式乘法：2x / 3(x+1) / x\sin x
          n = { k: 'bin', op: '*', a: n, b: pUnary() };
          continue;
        }
        break;
      }
      return n;
    }
    function pUnary() {
      var t = peek();
      if (t && t.t === 'op' && (t.v === '-' || t.v === '+')) {
        next();
        var a = pUnary();
        return t.v === '-' ? { k: 'neg', a: a } : a;
      }
      return pPow();
    }
    function pPow() {
      var base = pAtom();
      for (;;) {
        var t = peek();
        // f(x)：标识符后紧跟圆括号 → 函数应用节点（而不是隐式乘法 f·(x)）
        if (t && t.t === 'open' && base.k === 'id' && !base.greekCmd && !base.sym) {
          next();
          var carg = pTop();
          if (peek() && peek().t === 'close') next(); else fail('括号不匹配');
          base = { k: 'call', name: base.name, arg: carg };
          continue;
        }
        if (t && t.t === 'sup') { next(); base = { k: 'pow', base: base, exp: pArg() }; }
        else if (t && t.t === 'sub') { next(); base = { k: 'sub', base: base, sub: pArg() }; }
        else break;
      }
      return base;
    }
    function pArg() {
      var t = peek();
      if (!t) fail('缺少参数');
      if (t.t === 'lb') { next(); var e = pTop(); if (peek() && peek().t === 'rb') next(); else fail('括号不匹配'); return e; }
      if (t.t === 'num') { next(); return { k: 'num', v: t.v, raw: t.raw }; }
      if (t.t === 'id') { next(); return { k: 'id', name: t.v }; }
      if (t.t === 'open') return pAtom();
      if (t.t === 'cmd') return pAtom();
      if (t.t === 'op' && (t.v === '-' || t.v === '+')) return pUnary();
      fail('参数无法识别');
    }
    function asD(n) { return !!(n && n.k === 'id' && (n.name === 'd' || n.name === '∂')); }
    function derivParts(num, den) {
      if (asD(num)) {
        if (den && den.k === 'bin' && den.op === '*' && asD(den.a)) return { k: 'deriv', v: den.b, expr: null, op: 'd' };
        if (den && den.k === 'id' && den.name === 'x') return { k: 'deriv', v: den, expr: null, op: 'd' };
      }
      if (num && num.k === 'bin' && num.op === '*' && asD(num.a) && den && den.k === 'bin' && den.op === '*' && asD(den.a)) {
        return { k: 'deriv', v: den.b, expr: num.b, op: 'd' };
      }
      return null;
    }
    function collectRest(stopEq) {
      var depth = 0, parts = [];
      while (pos < toks.length) {
        var tk = toks[pos];
        if (tk.t === 'rb' || tk.t === 'close') { if (depth === 0) break; depth--; parts.push(tk.src || ''); pos++; continue; }
        if (stopEq && depth === 0 && tk.t === 'op' && tk.v === '=') break;
        if (tk.t === 'lb' || tk.t === 'open') depth++;
        parts.push(tk.src || '');
        pos++;
      }
      return parts.join('');
    }
    function readBraceText() {
      // 读 { ... } 里的纯文本（\text{}/\mathrm{}）
      if (!peek() || peek().t !== 'lb') return '';
      next();
      var depth = 1, buf = '';
      while (peek() && depth > 0) {
        var tk = next();
        if (tk.t === 'lb') { depth++; continue; }
        if (tk.t === 'rb') { depth--; if (!depth) break; continue; }
        if (tk.t === 'id') buf += tk.v;
        else if (tk.t === 'num') buf += tk.raw;
        else if (tk.t === 'op') buf += tk.v;
        else if (tk.t === 'cmd') buf += (CMD_GREEK[tk.v] || CMD_FUNC[tk.v] || CMD_SYM[tk.v] || '');
      }
      return buf;
    }
    function pFuncTail(name) {
      var pw = null, sb = null;
      if (peek() && peek().t === 'sup') { next(); pw = pArg(); }
      if (peek() && peek().t === 'sub') { next(); sb = pArg(); }
      var tp = peek();
      var arg = null;
      if (tp && (tp.t === 'open' || tp.t === 'lb' || tp.t === 'num' || tp.t === 'id' || (tp.t === 'cmd' && !CMD_SYM[tp.v] && !CMD_IGNORE[tp.v]))) {
        arg = pAtom();
      }
      return { k: 'fn', name: name, arg: arg, pw: pw, sb: sb };
    }
    function pBig(v) {
      var lo = null, hi = null;
      for (var k = 0; k < 2; k++) {
        if (peek() && peek().t === 'sub') { next(); lo = pArg(); }
        else if (peek() && peek().t === 'sup') { next(); hi = pArg(); }
      }
      if (v === 'lim') {
        var lv = null, lto = null;
        if (lo) {
          if (lo.k === 'bin' && lo.op === '→') { lv = lo.a; lto = lo.b; }
          else lv = lo;
        }
        var body = pAdd();
        return { k: 'lim', v: lv, to: lto, body: body };
      }
      if (v === 'int') return { k: 'int', lo: lo, hi: hi, bodyTex: collectRest(true) };
      return { k: 'bigop', op: v, lo: lo, hi: hi, bodyTex: collectRest() };
    }
    function pAtom() {
      var t = peek();
      while (t && t.t === 'cmd' && CMD_IGNORE[t.v]) { next(); t = peek(); }
      if (!t) fail('表达式不完整');
      if (t.t === 'num') { next(); return { k: 'num', v: t.v, raw: t.raw }; }
      if (t.t === 'id') {
        next();
        if (t.v === 'd' && peek() && peek().t === 'id') {
          // d y / d x 残片保持为 d*y
        }
        return { k: 'id', name: t.v };
      }
      if (t.t === 'open') {
        next();
        var e = pTop();
        if (peek() && peek().t === 'close') next(); else fail('括号不匹配');
        return { k: 'group', a: e, open: t.v };
      }
      if (t.t === 'lb') { next(); var g = pTop(); if (peek() && peek().t === 'rb') next(); else fail('花括号不匹配'); return g; }
      if (t.t === 'cmd') {
        next();
        var v = t.v;
        if (v === 'frac' || v === 'dfrac' || v === 'tfrac') {
          var num = pArg(), den = pArg();
          var dv = derivParts(num, den);
          if (dv) return dv;
          return { k: 'frac', num: num, den: den };
        }
        if (v === 'sqrt') {
          var idx = null;
          if (peek() && peek().t === 'open' && peek().v === '[') { next(); idx = pTop(); if (peek() && peek().t === 'close') next(); }
          return { k: 'sqrt', n: idx, rad: pArg() };
        }
        if (v === 'int' || v === 'lim' || v === 'sum' || v === 'prod') return pBig(v);
        if (v === 'text' || v === 'mathrm' || v === 'mathbf' || v === 'operatorname' || v === 'mathit' || v === 'mathsf') {
          var buf = readBraceText();
          var low = buf.toLowerCase();
          if (CMD_FUNC[low]) return pFuncTail(CMD_FUNC[low]);
          return { k: 'id', name: buf || v, tex: '\\text{' + buf + '}', plain: true };
        }
        if (CMD_FUNC[v]) return pFuncTail(CMD_FUNC[v]);
        if (CMD_GREEK[v]) return { k: 'id', name: CMD_GREEK[v], tex: '\\' + v, greekCmd: v };
        if (CMD_SYM[v]) return { k: 'id', name: CMD_SYM[v], tex: '\\' + v, sym: true };
        if (CMD_IGNORE[v]) { return pAtom(); }
        return { k: 'id', name: v, tex: '\\' + v };
      }
      fail('意外的符号');
    }
    var ast = pTop();
    if (pos < toks.length) {
      // 剩余 token 无法并入主式：给个可读错误（保留原公式展示）
      throw new Error('存在无法识别的内容：' + toks.slice(pos, pos + 3).map(function (x) { return x.src || ''; }).join(''));
    }
    return ast;
  }

  /* ---------- AST 工具 ---------- */
  function childrenOf(n) {
    if (!n) return [];
    switch (n.k) {
      case 'bin': return [n.a, n.b];
      case 'neg': return [n.a];
      case 'frac': return [n.num, n.den];
      case 'sqrt': return [n.rad];
      case 'pow': return [n.base, n.exp];
      case 'sub': return [n.base, n.sub];
      case 'group': return [n.a];
      case 'eq': return [n.l, n.r];
      case 'fn': return [n.arg];
      case 'call': return [n.arg];
      case 'lim': return [n.body];
      case 'deriv': return n.expr ? [n.expr] : [];
      case 'int': case 'bigop': return [n.lo, n.hi].filter(Boolean);
      default: return [];
    }
  }
  function assignIds(n) {
    if (!n || typeof n !== 'object') return;
    if (!n._id) n._id = ++nodeSeq;
    childrenOf(n).forEach(assignIds);
  }
  function idTex(name) {
    if (/^[A-Za-z]$/.test(name)) return name;
    if (/^[A-Za-z][A-Za-z0-9]*$/.test(name)) return '\\text{' + name + '}';
    if (GREEK_REV[name]) return '\\' + GREEK_REV[name];
    return '\\text{' + String(name).replace(/[{}]/g, '') + '}';
  }
  function precOf(n) {
    if (!n) return 9;
    if (n.k === 'eq') return 1;
    if (n.k === 'bin') return n.op === '→' ? 1 : (n.op === '+' || n.op === '-' ? 2 : (n.op === '*' ? 3 : 4));
    if (n.k === 'neg') return 2;
    if (n.k === 'deriv') return 4;
    if (n.k === 'frac') return 4;
    return 5;
  }
  function ntex(n, paren) {
    if (!n) return '';
    var s = '';
    switch (n.k) {
      case 'num': s = (n.raw != null ? n.raw : String(n.v)); break;
      case 'id': s = n.tex || idTex(n.name); break;
      case 'group': s = '\\left(' + ntex(n.a) + '\\right)'; break;
      case 'neg': s = '-' + ntex(n.a, precOf(n.a) < 3); break;
      case 'bin': {
        var p = precOf(n);
        var op = n.op === '*' ? '\\cdot ' : (n.op === '→' ? '\\to ' : n.op);
        var L = ntex(n.a, precOf(n.a) < p);
        var R = ntex(n.b, precOf(n.b) < p || (n.op === '-' && precOf(n.b) <= p));
        s = L + ' ' + op + ' ' + R;
        break;
      }
      case 'frac': s = '\\frac{' + ntex(n.num) + '}{' + ntex(n.den) + '}'; break;
      case 'sqrt': s = (n.n ? '\\sqrt[' + ntex(n.n) + ']{' : '\\sqrt{') + ntex(n.rad) + '}'; break;
      case 'pow': s = ntex(n.base, precOf(n.base) < 4) + '^{' + ntex(n.exp) + '}'; break;
      case 'sub': s = ntex(n.base, precOf(n.base) < 4) + '_{' + ntex(n.sub) + '}'; break;
      case 'fn': s = '\\' + (FN_TEX[n.name] || n.name) + (n.pw ? '^{' + ntex(n.pw) + '}' : '') + (n.arg ? '\\left(' + ntex(n.arg) + '\\right)' : ''); break;
      case 'call': s = idTex(n.name) + '\\left(' + ntex(n.arg) + '\\right)'; break;
      case 'int': s = '\\int' + (n.lo ? '_{' + ntex(n.lo) + '}' : '') + (n.hi ? '^{' + ntex(n.hi) + '}' : '') + ' ' + (n.bodyTex || ''); break;
      case 'bigop': s = '\\' + n.op + (n.lo ? '_{' + ntex(n.lo) + '}' : '') + (n.hi ? '^{' + ntex(n.hi) + '}' : '') + ' ' + (n.bodyTex || ''); break;
      case 'lim': s = '\\lim_{' + ntex(n.v) + (n.to ? ' \\to ' + ntex(n.to) : '') + '} ' + ntex(n.body, precOf(n.body) < 3); break;
      case 'deriv': s = n.expr ? '\\frac{d\\left(' + ntex(n.expr) + '\\right)}{d' + ntex(n.v) + '}' : '\\frac{d}{d' + ntex(n.v) + '}'; break;
      default: s = '';
    }
    return paren ? '\\left(' + s + '\\right)' : s;
  }
  function toPlain(n) {
    if (!n) return null;
    switch (n.k) {
      case 'num': return String(n.v);
      case 'id':
        if (n.name === 'π') return 'pi';
        if (n.name === '∞' || n.name === 'circ' || n.name === 'degree') return null;
        if (n.name === 'e') return 'e';
        if (/^[A-Za-z]$/.test(n.name) || /^[\u0370-\u03FF]$/.test(n.name)) return n.name;
        if (/^[A-Za-z][A-Za-z0-9]*$/.test(n.name)) return n.name;
        return null;
      case 'group': { var a = toPlain(n.a); return a == null ? null : '(' + a + ')'; }
      case 'neg': { var b = toPlain(n.a); return b == null ? null : '(-' + b + ')'; }
      case 'bin': {
        if (n.op === '→' || n.op === '±') return null;
        var x = toPlain(n.a), y = toPlain(n.b);
        if (x == null || y == null) return null;
        return '((' + x + ')' + n.op + '(' + y + '))';
      }
      case 'frac': { var p = toPlain(n.num), q = toPlain(n.den); return (p == null || q == null) ? null : '((' + p + ')/(' + q + '))'; }
      case 'pow': { var ba = toPlain(n.base), ex = toPlain(n.exp); return (ba == null || ex == null) ? null : '((' + ba + ')^(' + ex + '))'; }
      case 'sqrt': { var rd = toPlain(n.rad); return rd == null ? null : 'sqrt(' + rd + ')'; }
      case 'call': { var cl = toPlain(n.arg); return cl == null ? null : n.name + '(' + cl + ')'; }
      case 'fn': { var ag = toPlain(n.arg); if (ag == null) return null; var fnName = n.name === 'ln' ? 'log' : n.name; if (n.pw) { var pwP = toPlain(n.pw); if (pwP == null) return null; return '((' + fnName + '(' + ag + '))^(' + pwP + '))'; } return fnName + '(' + ag + ')'; }
      case 'sub': {
        if (n.base && n.base.k === 'id' && n.sub) {
          var bP = toPlain(n.base);
          var sP2 = null;
          if (n.sub.k === 'id') sP2 = toPlain(n.sub);
          else if (n.sub.k === 'num') sP2 = String(n.sub.raw != null ? n.sub.raw : n.sub.v);
          else if (n.sub.k === 'fn' && !n.sub.arg && !n.sub.pw) sP2 = n.sub.name;
          if (bP == null || sP2 == null) return null;
          return bP + '_' + sP2;
        }
        return null;
      }
      case 'eq': return null;
      default: return null;
    }
  }

  /* 可读纯文本（复制 / 导出用，不输出 LaTeX 源码） */
  function plainPrec(n) {
    if (!n) return 9;
    if (n.k === 'eq') return 1;
    if (n.k === 'bin') return n.op === '→' ? 1 : (n.op === '+' || n.op === '-' ? 2 : (n.op === '*' ? 3 : 4));
    if (n.k === 'neg') return 2;
    if (n.k === 'frac' || n.k === 'deriv') return 4;
    return 5;
  }
  function plainOf(n) {
    if (!n) return '';
    function wrap(x, pr) { var t = plainOf(x); return plainPrec(x) < pr ? '(' + t + ')' : t; }
    switch (n.k) {
      case 'num': return n.raw != null ? String(n.raw) : String(n.v);
      case 'id': return n.name === 'π' ? 'π' : n.name;
      case 'group': return '(' + plainOf(n.a) + ')';
      case 'neg': return '-' + wrap(n.a, 3);
      case 'bin': {
        var p = plainPrec(n);
        var op = n.op === '*' ? '·' : (' ' + n.op + ' ');
        return wrap(n.a, p) + op + wrap(n.b, p + (n.op === '-' ? 1 : 0));
      }
      case 'frac': return wrap(n.num, 4) + '/' + wrap(n.den, 4);
      case 'sqrt': return (n.n ? 'root[' + plainOf(n.n) + ']' : 'sqrt') + '(' + plainOf(n.rad) + ')';
      case 'pow': return wrap(n.base, 4) + '^' + wrap(n.exp, 5);
      case 'sub': return (n.base && n.base.k === 'id' ? n.base.name : plainOf(n.base)) + '_' + (n.sub && n.sub.k === 'id' ? n.sub.name : plainOf(n.sub));
      case 'fn': return n.name + (n.pw ? '^' + plainOf(n.pw) : '') + '(' + plainOf(n.arg) + ')';
      case 'call': return n.name + '(' + plainOf(n.arg) + ')';
      case 'eq': return plainOf(n.l) + ' = ' + plainOf(n.r);
      case 'deriv': return 'd/d' + (n.v ? plainOf(n.v) : '') + (n.expr ? ' (' + plainOf(n.expr) + ')' : '');
      case 'int': return '∫ ' + (n.bodyTex || '');
      case 'lim': return 'lim(' + plainOf(n.v) + '→' + (n.to ? plainOf(n.to) : '') + ') ' + plainOf(n.body);
      case 'bigop': return n.op + ' ' + (n.bodyTex || '');
      default: return '';
    }
  }

  /* ---------- 多项式识别 ---------- */
  function polyMul(A, B) {
    var o = new Array(A.length + B.length - 1);
    for (var i = 0; i < o.length; i++) o[i] = 0;
    for (var a = 0; a < A.length; a++) for (var b = 0; b < B.length; b++) o[a + b] += A[a] * B[b];
    return o;
  }
  function polyOf(n, v) {
    if (!n) return null;
    switch (n.k) {
      case 'num': return [n.v];
      case 'id':
        if (n.name === v) return [0, 1];
        if (n.name === 'π') return [Math.PI];
        if (n.name === 'e') return [Math.E];
        return null;
      case 'neg': { var p = polyOf(n.a, v); return p ? p.map(function (c) { return -c; }) : null; }
      case 'group': return polyOf(n.a, v);
      case 'bin': {
        if (n.op === '+' || n.op === '-') {
          var A = polyOf(n.a, v), B = polyOf(n.b, v);
          if (!A || !B) return null;
          var L = Math.max(A.length, B.length), out = new Array(L);
          for (var i = 0; i < L; i++) out[i] = (A[i] || 0) + (n.op === '-' ? -1 : 1) * (B[i] || 0);
          return out;
        }
        if (n.op === '*') {
          var A2 = polyOf(n.a, v), B2 = polyOf(n.b, v);
          if (!A2 || !B2 || A2.length > 7 || B2.length > 7) return null;
          return polyMul(A2, B2);
        }
        if (n.op === '/') {
          var B3 = polyOf(n.b, v);
          if (B3 && B3.length === 1 && B3[0] !== 0) { var A3 = polyOf(n.a, v); return A3 ? A3.map(function (c) { return c / B3[0]; }) : null; }
          return null;
        }
        return null;
      }
      case 'frac': {
        var D = polyOf(n.den, v);
        if (D && D.length === 1 && D[0] !== 0) { var N = polyOf(n.num, v); return N ? N.map(function (c) { return c / D[0]; }) : null; }
        return null;
      }
      case 'pow': {
        var E = polyOf(n.exp, v);
        if (!E || E.length !== 1) return null;
        var k = E[0];
        if (!Number.isInteger(k) || k < 0 || k > 6) return null;
        var bs = polyOf(n.base, v);
        if (!bs) return null;
        if (k === 0) return [1];
        if (bs.length !== 2 || bs[0] !== 0) return null;
        var r = [1];
        for (var t = 0; t < k; t++) r = polyMul(r, bs);
        return r;
      }
      default: return null;
    }
  }
  function polyEval(c, x) {
    var s = 0;
    for (var i = c.length - 1; i >= 0; i--) s = s * x + c[i];
    return s;
  }
  function derivPoly(c) {
    var o = [];
    for (var i = 1; i < c.length; i++) o.push(c[i] * i);
    return o.length ? o : [0];
  }
  function integPoly(c) {
    var o = [0];
    for (var i = 0; i < c.length; i++) o.push(c[i] / (i + 1));
    return o;
  }
  function polyTex(coeffs, v) {
    var parts = [];
    for (var i = coeffs.length - 1; i >= 0; i--) {
      var c = coeffs[i];
      if (Math.abs(c) < 1e-12) continue;
      var mag = fmt(Math.abs(c));
      var vp = i === 0 ? '' : (i === 1 ? v : v + '^{' + i + '}');
      var body;
      if (i === 0) body = mag;
      else if (Math.abs(Math.abs(c) - 1) < 1e-12) body = vp;
      else body = mag + ' ' + vp;
      if (!parts.length) parts.push((c < 0 ? '-' : '') + body);
      else parts.push((c < 0 ? ' - ' : ' + ') + body);
    }
    return parts.length ? parts.join('') : '0';
  }
  function constVal(n) {
    var p = polyOf(n, '\u0000');
    return (p && p.length === 1) ? p[0] : null;
  }
  function varsIn(n) {
    var out = [];
    (function w(x) {
      if (!x) return;
      if (x.k === 'id' && x.name !== 'π' && x.name !== '∞' && x.name !== 'e') {
        if (out.indexOf(x.name) < 0) out.push(x.name);
      }
      childrenOf(x).forEach(w);
    })(n);
    return out;
  }

  /* ================= 2. 数值 / 绘图（复用 FunctionGraph.parseSource） ================= */
  function evalAt(fn, varName, val) {
    var env = { x: 0, p: {} };
    if (!varName || varName === 'x') env.x = val; else env.p[varName] = val;
    try { var y = fn(env); return (typeof y === 'number' && isFinite(y)) ? y : NaN; } catch (e) { return NaN; }
  }
  function bisect(fn, v, a, b) {
    var fa = evalAt(fn, v, a), fb = evalAt(fn, v, b);
    if (!isFinite(fa) || !isFinite(fb)) return null;
    if (fa === 0) return a;
    if (fb === 0) return b;
    if (fa * fb > 0) return null;
    for (var i = 0; i < 70; i++) {
      var m = (a + b) / 2, fm = evalAt(fn, v, m);
      if (!isFinite(fm)) return null;
      if (fa * fm <= 0) { b = m; fb = fm; } else { a = m; fa = fm; }
    }
    return (a + b) / 2;
  }
  function goldenExtr(fn, v, a, b, isMax) {
    for (var i = 0; i < 80; i++) {
      var m1 = a + (b - a) / 3, m2 = b - (b - a) / 3;
      var f1 = evalAt(fn, v, m1), f2 = evalAt(fn, v, m2);
      if (!isFinite(f1) || !isFinite(f2)) break;
      if (isMax ? f1 < f2 : f1 > f2) a = m1; else b = m2;
    }
    var x = (a + b) / 2, y = evalAt(fn, v, x);
    if (!isFinite(y)) return null;
    return { x: x, y: y, kind: isMax ? 'max' : 'min' };
  }
  function makePlotModel(fn, varName) {
    var ranges = [[-6, 6], [0, 6], [-2, 2]];
    var model = null;
    for (var ri = 0; ri < ranges.length; ri++) {
      var x0 = ranges[ri][0], x1 = ranges[ri][1];
      var N = 480, samples = [], valid = [];
      for (var i = 0; i <= N; i++) {
        var x = x0 + (x1 - x0) * i / N;
        var y = evalAt(fn, varName, x);
        var s = { x: x, y: y, ok: isFinite(y) };
        samples.push(s);
        if (s.ok) valid.push(s);
      }
      if (valid.length < 24) continue;
      var ys = valid.map(function (s) { return s.y; }).sort(function (a, b) { return a - b; });
      var lo = ys[Math.floor(ys.length * 0.04)], hi = ys[Math.floor(ys.length * 0.96)];
      if (!isFinite(lo) || !isFinite(hi)) continue;
      if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
      var pad = (hi - lo) * 0.18;
      lo -= pad; hi += pad;
      if (lo > 0) lo = 0;
      if (hi < 0) hi = 0;
      model = {
        fn: fn, varName: varName, xmin: x0, xmax: x1, ymin: lo, ymax: hi,
        samples: samples, roots: [], exts: [],
        domain: [valid[0].x, valid[valid.length - 1].x]
      };
      break;
    }
    if (!model) return null;
    var lastRoot = null;
    for (var i2 = 0; i2 < model.samples.length - 1; i2++) {
      var a = model.samples[i2], b = model.samples[i2 + 1];
      if (!a.ok || !b.ok) continue;
      var r = null;
      if (a.y === 0) r = a.x;
      else if ((a.y < 0 && b.y > 0) || (a.y > 0 && b.y < 0)) {
        if (Math.abs(b.y - a.y) > (model.ymax - model.ymin) * 5) continue;
        r = bisect(model.fn, varName, a.x, b.x);
      }
      if (r != null && (lastRoot == null || Math.abs(r - lastRoot) > 1e-4)) {
        lastRoot = r;
        model.roots.push({ x: r, y: evalAt(model.fn, varName, r) });
      }
    }
    for (var i3 = 1; i3 < model.samples.length - 1; i3++) {
      var p0 = model.samples[i3 - 1], p1 = model.samples[i3], p2 = model.samples[i3 + 1];
      if (!p0.ok || !p1.ok || !p2.ok) continue;
      var isMax = p1.y > p0.y && p1.y >= p2.y;
      var isMin = p1.y < p0.y && p1.y <= p2.y;
      if (!isMax && !isMin) continue;
      var ext = goldenExtr(model.fn, varName, p0.x, p2.x, isMax);
      if (ext && !model.exts.some(function (e) { return Math.abs(e.x - ext.x) < 1e-3; })) model.exts.push(ext);
    }
    model.exts.sort(function (a, b) { return a.x - b.x; });
    return model;
  }
  function niceStep(raw) {
    if (!(raw > 0)) return 1;
    var mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var n = raw / mag;
    var step = n <= 1 ? 1 : (n <= 2 ? 2 : (n <= 5 ? 5 : 10));
    return step * mag;
  }
  function fmtTick(v) {
    var r = Math.round(v * 1e6) / 1e6;
    if (Object.is(r, -0)) r = 0;
    var s = String(r);
    return s.length > 8 ? r.toExponential(1) : s;
  }
  function drawPlot(canvas, model, hl) {
    if (!canvas || !canvas.isConnected || !model) return;
    var rect = canvas.getBoundingClientRect();
    var W = Math.max(240, Math.round(rect.width || 420));
    var H = Math.max(180, Math.round(rect.height || 360));
    var dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    var g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var dark = (document.documentElement.getAttribute('data-theme') || 'light') !== 'light';
    var C = (SKW.Theme && SKW.Theme.colors) ? SKW.Theme.colors() : null;
    var bg = C ? C.bg : (dark ? '#15171c' : '#ffffff');
    var gridC = dark ? 'rgba(148,163,184,.16)' : 'rgba(148,163,184,.22)';
    var axisC = dark ? 'rgba(203,213,225,.55)' : 'rgba(100,116,139,.55)';
    var textC = dark ? '#c3c9d4' : '#475569';
    var curveC = C && C.accent ? C.accent : '#2563eb';
    g.clearRect(0, 0, W, H);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    var padL = 42, padR = 16, padT = 14, padB = 26;
    var xmin = model.xmin, xmax = model.xmax, ymin = model.ymin, ymax = model.ymax;
    function X(x) { return padL + (x - xmin) / (xmax - xmin) * (W - padL - padR); }
    function Y(y) { return padT + (ymax - y) / (ymax - ymin) * (H - padT - padB); }
    g.font = '11px ui-sans-serif, system-ui, sans-serif';
    g.lineWidth = 1;
    var xstep = niceStep((xmax - xmin) / 6), ystep = niceStep((ymax - ymin) / 5);
    var xv, px, yv, py;
    for (xv = Math.ceil(xmin / xstep) * xstep; xv <= xmax + 1e-9; xv += xstep) {
      px = X(xv);
      g.strokeStyle = gridC; g.beginPath(); g.moveTo(px, padT); g.lineTo(px, H - padB); g.stroke();
      g.fillStyle = textC; g.textAlign = 'center'; g.textBaseline = 'top';
      g.fillText(fmtTick(xv), px, H - padB + 6);
    }
    for (yv = Math.ceil(ymin / ystep) * ystep; yv <= ymax + 1e-9; yv += ystep) {
      py = Y(yv);
      g.strokeStyle = gridC; g.beginPath(); g.moveTo(padL, py); g.lineTo(W - padR, py); g.stroke();
      g.fillStyle = textC; g.textAlign = 'right'; g.textBaseline = 'middle';
      g.fillText(fmtTick(yv), padL - 6, py);
    }
    g.strokeStyle = axisC; g.lineWidth = 1.2;
    if (ymin <= 0 && ymax >= 0) { g.beginPath(); g.moveTo(padL, Y(0)); g.lineTo(W - padR, Y(0)); g.stroke(); }
    if (xmin <= 0 && xmax >= 0) { g.beginPath(); g.moveTo(X(0), padT); g.lineTo(X(0), H - padB); g.stroke(); }
    // 曲线
    var spanY = ymax - ymin;
    g.strokeStyle = curveC; g.lineWidth = 2; g.lineJoin = 'round';
    g.beginPath();
    var moved = false, N = 760;
    for (var i = 0; i <= N; i++) {
      var x = xmin + (i / N) * (xmax - xmin);
      var y = evalAt(model.fn, model.varName, x);
      var ok = isFinite(y) && y > ymin - spanY * 2 && y < ymax + spanY * 2;
      if (!ok) { moved = false; continue; }
      var sx = X(x), sy = Y(y);
      if (!moved) { g.moveTo(sx, sy); moved = true; } else g.lineTo(sx, sy);
    }
    g.stroke();
    function dot(cx, cy, r, col) { g.fillStyle = col; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); }
    model.roots.forEach(function (r) { if (isFinite(r.y)) dot(X(r.x), Y(r.y), 3.4, '#16a34a'); });
    model.exts.forEach(function (e) { if (isFinite(e.y)) dot(X(e.x), Y(e.y), 3.4, '#f59e0b'); });
    if (hl && isFinite(hl.x)) {
      var hy = hl.y != null ? hl.y : evalAt(model.fn, model.varName, hl.x);
      if (isFinite(hy) && hl.x >= xmin && hl.x <= xmax) {
        var hx = X(hl.x), hyy = Y(hy);
        g.strokeStyle = curveC; g.lineWidth = 1.3; g.setLineDash([4, 4]);
        g.beginPath(); g.moveTo(hx, padT); g.lineTo(hx, H - padB); g.stroke();
        g.setLineDash([]);
        g.beginPath(); g.arc(hx, hyy, 8, 0, Math.PI * 2); g.stroke();
        dot(hx, hyy, 4, curveC);
        if (hl.label) {
          g.fillStyle = textC; g.font = '12px ui-sans-serif, system-ui, sans-serif';
          g.textAlign = hx > W / 2 ? 'right' : 'left'; g.textBaseline = 'bottom';
          g.fillText(hl.label, hx + (hx > W / 2 ? -12 : 12), hyy - 12);
        }
      }
    }
  }

  /* ================= 3. 分析引擎（本地 Nerdamer CAS · 离线） ================= */
  var CAS_NAME = 'Nerdamer 2.1';
  function casLib() { return window.nerdamer || null; }
  function casSilence() { try { var nr = casLib(); if (nr && nr.setConsoleWarnings) nr.setConsoleWarnings(false); } catch (e) { /* ignore */ } }
  function prettyPlain(s) {
    return String(s == null ? '' : s).replace(/\*/g, '·').replace(/\bpi\b/g, 'π').replace(/\s+/g, ' ').trim();
  }
  function mkRow(o) {
    o = o || {};
    return {
      k: o.k || 'res', tex: o.tex || '', plain: o.plain || '',
      labelZh: o.labelZh || '', labelEn: o.labelEn || o.labelZh || '',
      zh: o.zh || '', en: o.en || o.zh || ''
    };
  }
  function mkStep(o) {
    o = o || {};
    return {
      tZh: o.tZh || '', tEn: o.tEn || o.tZh || '',
      dZh: o.dZh || '', dEn: o.dEn || o.dZh || '',
      tex: o.tex || '', plain: o.plain || '', rows: o.rows || []
    };
  }

  /* ---------- 3.2 内置公式 / 恒等式库（命中时必须由 CAS 化简验证） ---------- */
  var KNOWN = [
    { kind: 'identity', lhs: 'sin(#)^2+cos(#)^2', rhs: '1',
      tex: '\\sin^{2}\\theta+\\cos^{2}\\theta=1',
      zh: '三角勾股恒等式', en: 'Pythagorean trigonometric identity',
      noteZh: '同一角的正弦平方与余弦平方之和恒等于 1，对任意实数角成立。',
      noteEn: 'sin² + cos² = 1 holds for every real angle.' },
    { kind: 'identity', lhs: '1+tan(#)^2', rhs: 'sec(#)^2',
      tex: '1+\\tan^{2}\\theta=\\sec^{2}\\theta',
      zh: '正切-正割恒等式', en: 'Tangent–secant identity',
      noteZh: '1 + tan² = sec²，在 cos ≠ 0 时成立。', noteEn: '1 + tan² = sec², valid where cos ≠ 0.' },
    { kind: 'identity', lhs: '1+cot(#)^2', rhs: 'csc(#)^2',
      tex: '1+\\cot^{2}\\theta=\\csc^{2}\\theta',
      zh: '余切-余割恒等式', en: 'Cotangent–cosecant identity',
      noteZh: '1 + cot² = csc²，在 sin ≠ 0 时成立。', noteEn: '1 + cot² = csc², valid where sin ≠ 0.' },
    { kind: 'formula', lhs: 'A', rhs: 'pi*r^2', vars: ['r'],
      tex: 'A=\\pi r^{2}',
      zh: '圆面积公式', en: 'Area of a circle',
      noteZh: '半径 r 的圆的面积。', noteEn: 'Area of a circle of radius r.' },
    { kind: 'formula', lhs: 'V', rhs: '(4/3)*pi*r^3', vars: ['r'],
      tex: 'V=\\frac{4}{3}\\pi r^{3}',
      zh: '球体积公式', en: 'Volume of a sphere',
      noteZh: '半径 r 的球的体积。', noteEn: 'Volume of a sphere of radius r.' }
  ];

  function subPartOf(n) {
    if (!n) return null;
    if (n.k === 'id') return { name: n.name, tex: n.tex || idTex(n.name) };
    if (n.k === 'num') { var t = String(n.raw != null ? n.raw : n.v); return { name: t, tex: t }; }
    if (n.k === 'fn' && !n.arg && !n.pw) return { name: n.name, tex: '\\' + (FN_TEX[n.name] || n.name) };
    return null;
  }
  function casOfNode(n) {
    if (!n) return null;
    if (n.k === 'deriv') {
      if (!n.expr || !n.v) return null;
      var pe = toPlain(n.expr), vp = toPlain(n.v);
      if (pe == null || vp == null) return null;
      return { kind: 'deriv', plain: 'diff(' + pe + ',' + vp + ')' };
    }
    if (n.k === 'int') {
      var bodyRaw = String(n.bodyTex || '').replace(/\\(mathrm|text)\s*\{?\s*d\s*\}?/g, 'd');
      var im = /^(.*?)(?:\\,|\\;|\\:|\\!|\\ )?\s*d\s*(\\?[A-Za-z]+|[θφ])\s*$/.exec(bodyRaw);
      if (!im) return null;
      try {
        var integrand = toPlain(parseLatex(im[1]));
        var ivar = toPlain(parseLatex(im[2]));
        if (integrand == null || ivar == null) return null;
        var loP = n.lo ? toPlain(n.lo) : null, hiP = n.hi ? toPlain(n.hi) : null;
        if (loP != null && hiP != null) return { kind: 'defint', plain: 'defint(' + integrand + ',' + ivar + ',' + loP + ',' + hiP + ')' };
        return { kind: 'int', plain: 'integrate(' + integrand + ',' + ivar + ')' };
      } catch (eI) { return null; }
    }
    if (n.k === 'lim') {
      if (!n.v || !n.to || !n.body) return null;
      var lb = toPlain(n.body), lv = toPlain(n.v), lt = toPlain(n.to);
      if (lb == null || lv == null || lt == null) return null;
      return { kind: 'lim', plain: 'limit(' + lb + ',' + lv + ',' + lt + ')' };
    }
    var p0 = toPlain(n);
    return p0 == null ? null : { kind: 'expr', plain: p0 };
  }
  function opLabelOf(kind) {
    if (kind === 'deriv') return ['求导', 'Derivative'];
    if (kind === 'int') return ['不定积分', 'Indefinite integral'];
    if (kind === 'defint') return ['定积分（数值）', 'Definite integral (numeric)'];
    if (kind === 'lim') return ['极限', 'Limit'];
    return null;
  }

  function countNodes(ast) {
    var C = { frac: 0, pow: 0, sqrt: 0, fn: 0, deriv: 0, int: 0, lim: 0, fnames: [] };
    (function walk(n) {
      if (!n || typeof n !== 'object') return;
      if (n.k === 'frac') C.frac++;
      else if (n.k === 'pow') C.pow++;
      else if (n.k === 'sqrt') C.sqrt++;
      else if (n.k === 'fn') { if (n.arg || n.pw) { C.fn++; if (C.fnames.indexOf(n.name) < 0) C.fnames.push(n.name); } }
      else if (n.k === 'deriv') C.deriv++;
      else if (n.k === 'int') C.int++;
      else if (n.k === 'lim') C.lim++;
      childrenOf(n).forEach(walk);
    })(ast);
    return C;
  }

  function singleSymbolName(n) {
    if (!n) return null;
    if (n.k === 'id') {
      if (n.name === 'π' || n.name === '∞') return null;
      if (/^[A-Za-z]$/.test(n.name) || /^[\u0370-\u03FF]$/.test(n.name) || /^[A-Za-z][A-Za-z0-9]*$/.test(n.name)) return n.name;
      return null;
    }
    if (n.k === 'sub' && n.base && n.base.k === 'id') {
      var sp = subPartOf(n.sub);
      if (sp) return n.base.name + '_' + sp.name;
    }
    return null;
  }

  /* 把 Nerdamer 的表达式字符串直接转成 KaTeX（不依赖 expr.toTeX()：2.1 在该分式上要 8 秒） */
  function casTex(str) {
    var s = String(str == null ? '' : str);
    var i = 0, n = s.length;
    function peek() { return i < n ? s[i] : ''; }
    function ws() { while (i < n && /\s/.test(s[i])) i++; }
    function idTexCas(name) {
      if (name === 'pi') return '\\pi';
      var m = /^([A-Za-z\u0370-\u03FF]+)_([A-Za-z0-9]+)$/.exec(name);
      if (m) return idTexCas(m[1]) + '_{\\text{' + m[2] + '}}';
      if (/^[A-Za-z\u0370-\u03FF]$/.test(name)) return name;
      if (/^(sin|cos|tan|cot|sec|csc|asin|acos|atan|sinh|cosh|tanh|ln|log|exp|abs)$/.test(name)) return '\\' + name;
      return '\\text{' + name.replace(/[{}]/g, '') + '}';
    }
    function pExpr() {
      var t = pTerm(); ws();
      while (peek() === '+' || peek() === '-') { var op = s[i++]; t = t + ' ' + op + ' ' + pTerm(); ws(); }
      return t;
    }
    function pTerm() {
      var t = pUnary(); ws();
      while (peek() === '*' || peek() === '/') {
        var op = s[i++]; var r = pUnary();
        t = op === '/' ? '\\frac{' + t + '}{' + r + '}' : t + ' \\cdot ' + r;
        ws();
      }
      return t;
    }
    function pUnary() {
      ws();
      if (peek() === '-') { i++; return '-' + pUnary(); }
      if (peek() === '+') { i++; return pUnary(); }
      return pPow();
    }
    function pPow() {
      var b = pAtom(); ws();
      if (peek() === '^') {
        i++; ws();
        var negE = false;
        if (peek() === '-') { negE = true; i++; ws(); }
        var e = pAtom();
        if (negE && e === '1') return '\\frac{1}{' + b + '}';
        return b + '^{' + (negE ? '-' : '') + e + '}';
      }
      return b;
    }
    function pAtom() {
      ws();
      var c = peek();
      if (c === '(' || c === '[') {
        i++; var inner = pExpr(); ws();
        if (peek() === ')' || peek() === ']') i++;
        return '\\left(' + inner + '\\right)';
      }
      if (/[0-9.]/.test(c)) { var st = i; while (i < n && /[0-9.]/.test(s[i])) i++; return s.slice(st, i); }
      var m = /^[A-Za-z\u0370-\u03FF][A-Za-z0-9_\u0370-\u03FF]*/.exec(s.slice(i));
      if (m) {
        i += m[0].length; ws();
        var nm = idTexCas(m[0]);
        if (peek() === '(') {
          i++; var args = [pExpr()]; ws();
          while (peek() === ',') { i++; args.push(pExpr()); ws(); }
          if (peek() === ')') i++;
          return nm + '\\left(' + args.join(',\\,') + '\\right)';
        }
        return nm;
      }
      if (c) { i++; return c; }
      return '';
    }
    try { ws(); var out = pExpr(); ws(); return out || s; } catch (e) { return s; }
  }
  function toTexOut(nr, expr) {
    try {
      if (!expr) return '';
      return casTex(expr.toString());
    } catch (e) { return ''; }
  }
  function casVars(expr) {
    try {
      var v = expr.variables();
      if (!v) return [];
      return String(v).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    } catch (e) { return []; }
  }
  function solTexOf(nr, sol) {
    try {
      if (sol && sol._elements && sol._elements.length) {
        return sol._elements.map(function (e) { return toTexOut(nr, e); }).filter(Boolean).join(',\\quad ');
      }
      var s = String(sol);
      if (!s) return '';
      if (s.charAt(0) === '{' && s.charAt(s.length - 1) === '}') {
        return s.slice(1, -1).split(',').map(function (x) {
          try { return toTexOut(nr, nr(x.trim())); } catch (e) { return x.trim(); }
        }).join(',\\quad ');
      }
      return toTexOut(nr, sol);
    } catch (e) { return ''; }
  }
  function solPlainOf(sol) {
    try {
      var s = String(sol).replace(/^\{/, '').replace(/\}$/, '');
      return prettyPlain(s.split(',').map(function (x) { return x.trim(); }).join(', '));
    } catch (e) { return ''; }
  }
  function varSetEqual(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (b.indexOf(a[i]) < 0) return false;
    return true;
  }
  function matchKnownIdentity(nr, pl, pr, vars) {
    if (!vars || vars.length !== 1) return null;
    var v = vars[0];
    for (var i = 0; i < KNOWN.length; i++) {
      var k = KNOWN[i];
      if (k.kind !== 'identity') continue;
      try {
        var catL = k.lhs.split('#').join(v), catR = k.rhs.split('#').join(v);
        if (nr('(' + pl + ')/(' + catL + ')').simplify().toString() !== '1') continue;
        if (nr('(' + pr + ')/(' + catR + ')').simplify().toString() !== '1') continue;
        return k;
      } catch (e) { /* next */ }
    }
    return null;
  }
  function matchKnownFormula(nr, lhsSym, rhsPlain, rhsVars) {
    for (var i = 0; i < KNOWN.length; i++) {
      var k = KNOWN[i];
      if (k.kind !== 'formula' || k.lhs !== lhsSym) continue;
      if (!varSetEqual(rhsVars, k.vars)) continue;
      try {
        if (nr('(' + rhsPlain + ')/(' + k.rhs + ')').simplify().toString() === '1') return k;
      } catch (e) { /* next */ }
    }
    return null;
  }

  /* ---------- 3.2b 单变量函数：由解析结果（AST 多项式规约 + 本地 CAS）生成步骤 ---------- */
  function unwrapG(n) { while (n && n.k === 'group') n = n.a; return n; }
  function fnDefOf(ast) {
    if (!ast || ast.k !== 'eq') return null;
    var l = unwrapG(ast.l);
    if (l && l.k === 'call') {
      var a = unwrapG(l.arg);
      if (a && a.k === 'id') return { name: l.name, v: a.name, body: ast.r };
    }
    return null;
  }
  function trimPoly(c) {
    var out = c.map(function (x) { return Math.abs(x) < 1e-12 ? 0 : x; });
    while (out.length > 1 && Math.abs(out[out.length - 1]) < 1e-12) out.pop();
    return out;
  }
  function numTex(v) { return fmt(v, 4); }
  function monoTex(k, i, v) {
    var mag = numTex(Math.abs(k));
    var vp = i === 0 ? '' : (i === 1 ? v : v + '^{' + i + '}');
    var body = i === 0 ? mag : (Math.abs(Math.abs(k) - 1) < 1e-12 ? vp : mag + vp);
    return (k < 0 ? '-' : '') + body;
  }
  function polyTexT(c, v) {
    var out = '';
    for (var i = c.length - 1; i >= 0; i--) {
      var k = c[i];
      if (Math.abs(k) < 1e-12) continue;
      if (!out) out = monoTex(k, i, v);
      else out += (k < 0 ? ' - ' : ' + ') + monoTex(Math.abs(k), i, v);
    }
    return out || '0';
  }
  function polyDivLinear(c, r) {
    var n = c.length - 1, q = new Array(n);
    q[n - 1] = c[n];
    for (var k = n - 1; k >= 1; k--) q[k - 1] = c[k] + r * q[k];
    return q;
  }
  function dedupeSorted(a) {
    var o = [];
    a.slice().sort(function (x, y) { return x - y; }).forEach(function (x) {
      if (!o.length || Math.abs(o[o.length - 1] - x) > 1e-7) o.push(x);
    });
    return o;
  }
  function intDivisors(n) {
    n = Math.round(Math.abs(n));
    if (!n || n > 1e6) return [1];
    var out = [];
    for (var d = 1; d * d <= n; d++) if (n % d === 0) { out.push(d); if (d * d !== n) out.push(n / d); }
    return out;
  }
  /* 多项式实根：一次 / 二次用求根公式，高次用有理根定理 + 降阶；无法精确求解返回 null */
  function polyRoots(c) {
    c = trimPoly(c);
    var n = c.length - 1;
    if (n <= 0) return [];
    if (n === 1) return [-c[0] / c[1]];
    if (n === 2) {
      var a = c[2], b = c[1], d = c[0];
      var disc = b * b - 4 * a * d;
      if (disc < -1e-9) return [];
      if (Math.abs(disc) <= 1e-9) return dedupeSorted([-b / (2 * a)]);
      var sq = Math.sqrt(disc);
      return dedupeSorted([(-b - sq) / (2 * a), (-b + sq) / (2 * a)]);
    }
    var ic = c.map(function (x) { return Math.round(x); });
    if (c.every(function (x, i) { return Math.abs(x - ic[i]) < 1e-9; })) {
      var pd = intDivisors(ic[0]), qd = intDivisors(ic[n]);
      var found = null;
      for (var i = 0; i < pd.length && found === null; i++) {
        for (var j = 0; j < qd.length && found === null; j++) {
          for (var s2 = 0; s2 < 2 && found === null; s2++) {
            var r = (s2 ? -1 : 1) * pd[i] / qd[j];
            if (Math.abs(polyEval(c, r)) < 1e-9) found = r;
          }
        }
      }
      if (found !== null) {
        var rest = polyRoots(polyDivLinear(c, found));
        if (rest === null) return null;
        return dedupeSorted([found].concat(rest));
      }
    }
    return null;
  }
  /* 本地 CAS 实算：对 plain 做 order 阶求导（order=0 即展开），返回紧密排版的 KaTeX */
  function casPolyTex(nr, plain, v, order) {
    try {
      if (!nr || plain == null) return '';
      var ex = plain;
      for (var k = 0; k < order; k++) ex = 'diff(' + ex + ',' + v + ')';
      var s = nr(ex).expand().toString();
      var t = casTex(s);
      return t ? t.replace(/ \\cdot /g, '') : '';
    } catch (e) { return ''; }
  }
  function fnNameTex(name) { return /^[A-Za-z]$/.test(name) ? name : idTex(name); }
  /* 多项式 → CAS 字符串（显式乘号），用于验证 CAS 实算结果与 AST 多项式一致 */
  function polyCas(c, v) {
    var out = '';
    for (var i = c.length - 1; i >= 0; i--) {
      var k = c[i];
      if (Math.abs(k) < 1e-12) continue;
      var mag = String(Math.abs(k));
      var body = i === 0 ? mag : (Math.abs(Math.abs(k) - 1) < 1e-12 ? (i === 1 ? v : v + '^' + i) : mag + '*' + (i === 1 ? v : v + '^' + i));
      if (!out) out = (k < 0 ? '-' : '') + body;
      else out += (k < 0 ? '-' : '+') + body;
    }
    return out || '0';
  }
  /* 用 CAS 校验：expr 与 AST 多项式化简差是否为 0；校验通过时优先展示降幂排版的 polyTexT */
  function casMatchesPoly(nr, expr, c, v) {
    try {
      if (!nr || !expr) return false;
      return nr('(' + expr + ')-(' + polyCas(c, v) + ')').simplify().toString() === '0';
    } catch (e) { return false; }
  }

  function analyzeFnDef(fd, out) {
    var fname = fd.name, v = fd.v;
    var fnT = fnNameTex(fname);
    var fCall = fnT + '\\left(' + v + '\\right)';
    var bodyPlain = toPlain(fd.body);
    var nr = casLib();
    if (!nr) {
      out.steps.push(mkStep({
        tZh: 'CAS 未加载', tEn: 'CAS not loaded',
        dZh: '本地 Nerdamer CAS 未加载（vendor/nerdamer/nerdamer.min.js），无法进行符号计算。请检查脚本路径 / 加载顺序后刷新页面。',
        dEn: 'Local Nerdamer CAS is not loaded (vendor/nerdamer/nerdamer.min.js), so symbolic computation is unavailable. Check the script path / load order and reload.'
      }));
      return out;
    }
    var c = polyOf(fd.body, v);
    var degZh = ['常数函数', '一次多项式', '二次多项式', '三次多项式', '四次多项式', '五次多项式', '六次多项式'];
    var degEn = ['constant function', 'linear polynomial', 'quadratic polynomial', 'cubic polynomial', 'quartic polynomial', 'quintic polynomial', 'degree-6 polynomial'];

    if (!c) {
      /* 非多项式：不拼凑，明确写限制；有 CAS 时给出导数与驻点候选 */
      var rowsL = [];
      var limZh = '该函数不是关于 ' + v + ' 的多项式，不生成多项式整理 / 驻点 / 拐点 / 单调性步骤。';
      var limEn = 'This function is not a polynomial in ' + v + '; polynomial form / stationary point / inflection / monotonicity steps were not generated.';
      if (nr && bodyPlain != null) {
        try {
          var d1e = nr('diff(' + bodyPlain + ',' + v + ')').simplify();
          rowsL.push(mkRow({
            k: 'res', labelZh: '一阶导数', labelEn: 'First derivative',
            tex: fnT + "'\\left(" + v + '\\right) = ' + casPolyTex(nr, bodyPlain, v, 1),
            plain: fname + "'(" + v + ') = ' + prettyPlain(d1e.toString())
          }));
          /* 非多项式不调用 solveFor：三角 / 指数方程的通用解带 _n 占位符，属不可读结果，直接写限制 */
          limZh += ' f\'(x)=0 的解未列出（非多项式方程，本工具不输出通解占位符）。';
          limEn += ' Roots of f\'(x)=0 are not listed (non-polynomial equation; no general-solution placeholder is shown).';
        } catch (eD) {
          limZh += ' 本地 CAS 无法对该式求导。';
          limEn += ' The local CAS could not differentiate it.';
        }
      } else {
        limZh += ' 本地 CAS 不可用或表达式超出其可表示范围。';
        limEn += ' Local CAS unavailable or expression out of its representable range.';
      }
      out.steps.push(mkStep({ tZh: '函数分析受限', tEn: 'Function analysis limited', rows: rowsL, dZh: limZh, dEn: limEn }));
      return out;
    }

    c = trimPoly(c);
    var deg = c.length - 1;
    var d1 = trimPoly(derivPoly(c));
    var d2 = trimPoly(derivPoly(d1));
    var nz = c.filter(function (x) { return Math.abs(x) > 1e-12; }).length;
    var fp = fnT + "'";
    var fpp = fnT + "''";

    /* ② 多项式整理 */
    var rows2 = [];
    rows2.push(mkRow({
      k: 'txt',
      zh: (degZh[deg] || (deg + ' 次多项式')) + '（按降幂整理，非零项 ' + nz + ' 个）',
      en: (degEn[deg] || ('degree-' + deg + ' polynomial')) + ' (descending powers, ' + nz + ' non-zero term' + (nz > 1 ? 's' : '') + ')'
    }));
    for (var i = deg; i >= 0; i--) {
      if (Math.abs(c[i]) < 1e-12) continue;
      if (i === 0) {
        rows2.push(mkRow({
          k: 'res', labelZh: '常数项', labelEn: 'Constant term', tex: numTex(c[0]),
          zh: '常数 ' + numTex(c[0]) + '（系数 ' + numTex(c[0]) + '）',
          en: 'constant ' + numTex(c[0]) + ' (coefficient ' + numTex(c[0]) + ')'
        }));
      } else {
        var vt = i === 1 ? v : v + '^' + i;
        rows2.push(mkRow({
          k: 'res', labelZh: vt + (isEn() ? ' term' : ' 项'), labelEn: vt + ' term',
          tex: monoTex(c[i], i, v),
          zh: '系数 ' + numTex(c[i]), en: 'coefficient ' + numTex(c[i])
        }));
      }
    }
    var expTex = casPolyTex(nr, bodyPlain, v, 0);
    var expPlain = '';
    try { if (nr && bodyPlain != null) expPlain = nr(bodyPlain).expand().toString(); } catch (e0) { expPlain = ''; }
    var expTexShown = (expTex && casMatchesPoly(nr, expPlain, c, v)) ? polyTexT(c, v) : (expTex || polyTexT(c, v));
    out.steps.push(mkStep({
      tZh: '多项式整理', tEn: 'Polynomial form',
      tex: fCall + ' = ' + expTexShown,
      plain: fname + '(' + v + ') = ' + polyTexT(c, v).replace(/[{}]/g, ''),
      rows: rows2,
      dZh: '项与系数取自 LaTeX 解析得到的多项式 AST（无正则扫描）；指数与系数分开列出，互不混入。',
      dEn: 'Terms and coefficients come from the polynomial AST produced by the LaTeX parser (no regex scanning); exponents and coefficients are listed separately.'
    }));

    /* ③ 一阶导数 */
    var d1Exp = casPolyTex(nr, bodyPlain, v, 1);
    var d1Raw = '';
    try { if (nr && bodyPlain != null) d1Raw = nr('diff(' + bodyPlain + ',' + v + ')').expand().toString(); } catch (e1) { d1Raw = ''; }
    var d1Shown = (d1Exp && casMatchesPoly(nr, d1Raw, d1, v)) ? polyTexT(d1, v) : (d1Exp || polyTexT(d1, v));
    out.steps.push(mkStep({
      tZh: '一阶导数', tEn: 'First derivative',
      tex: fp + '\\left(' + v + '\\right) = ' + d1Shown,
      plain: fname + "'(" + v + ') = ' + polyTexT(d1, v).replace(/[{}]/g, ''),
      dZh: '由本地 CAS diff() 实算并展开（无 CAS 时用多项式求导系数）。',
      dEn: 'Computed with the local CAS diff() and expanded (polynomial derivative coefficients if CAS is absent).'
    }));

    /* ④ 驻点 */
    var crit = polyRoots(d1);
    var rows4 = [];
    var critTex = '';
    if (crit === null) {
      rows4.push(mkRow({ k: 'txt', zh: 'f\'(x)=0 的次数高于 2 且无有理根，无法给出精确根；不输出近似占位。', en: 'f\'(x)=0 has degree > 2 with no rational root; exact roots are unavailable and no numeric placeholder is shown.' }));
    } else if (!crit.length) {
      rows4.push(mkRow({ k: 'txt', zh: 'f\'(x)=0 无实根：函数没有驻点。', en: 'f\'(x)=0 has no real root: the function has no stationary point.' }));
    } else {
      critTex = v + ' = ' + crit.map(function (r) { return numTex(r); }).join(',\\; ');
      rows4.push(mkRow({ k: 'res', labelZh: '驻点方程', labelEn: 'Stationary equation', tex: fp + '\\left(' + v + '\\right) = 0', plain: fname + "'(" + v + ') = 0' }));
      crit.forEach(function (r) {
        rows4.push(mkRow({ k: 'res', labelZh: '驻点', labelEn: 'Stationary point', tex: v + ' = ' + numTex(r), zh: 'f\'(x)=0 的解，此处 f\'(x) = 0', en: 'root of f\'(x)=0, where f\'(x) = 0' }));
      });
    }
    out.steps.push(mkStep({
      tZh: '驻点', tEn: 'Stationary points',
      tex: critTex ? fp + '\\left(' + v + '\\right) = 0 \\;\\Rightarrow\\; ' + critTex : '',
      rows: rows4,
      dZh: critTex ? '解一阶导数为零的方程得到驻点（一次 / 二次用求根公式，高次用有理根定理）。' : '',
      dEn: critTex ? 'Stationary points from f\'(x)=0 (quadratic formula for degree ≤ 2, rational-root theorem for higher degrees).' : ''
    }));

    /* ⑤ 二阶导数与拐点 */
    var d2Exp = casPolyTex(nr, bodyPlain, v, 2);
    var d2Raw = '';
    try { if (nr && bodyPlain != null) d2Raw = nr('diff(diff(' + bodyPlain + ',' + v + '),' + v + ')').expand().toString(); } catch (e2) { d2Raw = ''; }
    var d2Shown = (d2Exp && casMatchesPoly(nr, d2Raw, d2, v)) ? polyTexT(d2, v) : (d2Exp || polyTexT(d2, v));
    var rows5 = [];
    rows5.push(mkRow({
      k: 'res', labelZh: '二阶导数', labelEn: 'Second derivative',
      tex: fpp + '\\left(' + v + '\\right) = ' + d2Shown,
      plain: fname + "''(" + v + ') = ' + polyTexT(d2, v).replace(/[{}]/g, '')
    }));
    var infAll = polyRoots(d2);
    var inf = infAll === null ? null : infAll.filter(function (r) {
      var delta = 1e-4 * Math.max(1, Math.abs(r));
      return polyEval(d2, r - delta) * polyEval(d2, r + delta) < 0;
    });
    if (inf === null) {
      rows5.push(mkRow({ k: 'txt', zh: 'f\'\'(x)=0 无法精确求解，未给出拐点。', en: 'f\'\'(x)=0 could not be solved exactly; no inflection point is shown.' }));
    } else if (!inf.length) {
      rows5.push(mkRow({ k: 'txt', zh: 'f\'\'(x)=0 无变号实根：曲线无拐点。', en: 'f\'\'(x)=0 has no sign-changing real root: no inflection point.' }));
    } else {
      inf.forEach(function (r) {
        var xr = numTex(r), yr = numTex(polyEval(c, r));
        rows5.push(mkRow({
          k: 'res', labelZh: '拐点', labelEn: 'Inflection point',
          tex: v + ' = ' + xr + ',\\; ' + fnT + '\\left(' + xr + '\\right) = ' + yr,
          zh: 'f\'\'(x) 在此变号，拐点 (' + xr + ', ' + yr + ')',
          en: 'f\'\'(x) changes sign here; inflection point (' + xr + ', ' + yr + ')'
        }));
      });
    }
    out.steps.push(mkStep({
      tZh: '二阶导数与拐点', tEn: 'Second derivative and inflection',
      rows: rows5,
      dZh: '二阶导数由本地 CAS 实算；拐点取 f\'\'(x) 的变号零点。',
      dEn: 'Second derivative computed by the local CAS; inflection points are sign-changing zeros of f\'\'(x).'
    }));

    /* ⑥ 极值与单调性 */
    var rows6 = [];
    if (crit && crit.length) {
      crit.forEach(function (r) {
        var m2 = polyEval(d2, r);
        var delta = 1e-4 * Math.max(1, Math.abs(r));
        var kind;
        if (m2 > 1e-9) kind = 'min';
        else if (m2 < -1e-9) kind = 'max';
        else {
          var lft = polyEval(d1, r - delta), rgt = polyEval(d1, r + delta);
          if (lft > 0 && rgt < 0) kind = 'max';
          else if (lft < 0 && rgt > 0) kind = 'min';
          else kind = 'flat';
        }
        var xr = numTex(r), yr = numTex(polyEval(c, r));
        if (kind === 'max') {
          rows6.push(mkRow({
            k: 'res', labelZh: '极大值', labelEn: 'Local maximum',
            tex: v + ' = ' + xr + ',\\; ' + fnT + '\\left(' + xr + '\\right) = ' + yr,
            zh: 'x = ' + xr + ' 处取极大值 ' + yr + '（f\'\'(x) < 0）',
            en: 'local maximum ' + yr + ' at x = ' + xr + ' (f\'\'(x) < 0)'
          }));
        } else if (kind === 'min') {
          rows6.push(mkRow({
            k: 'res', labelZh: '极小值', labelEn: 'Local minimum',
            tex: v + ' = ' + xr + ',\\; ' + fnT + '\\left(' + xr + '\\right) = ' + yr,
            zh: 'x = ' + xr + ' 处取极小值 ' + yr + '（f\'\'(x) > 0）',
            en: 'local minimum ' + yr + ' at x = ' + xr + ' (f\'\'(x) > 0)'
          }));
        } else {
          rows6.push(mkRow({ k: 'txt', zh: 'x = ' + xr + ' 处 f\'(x) = f\'\'(x) = 0，不是极值点。', en: 'At x = ' + xr + ', f\'(x) = f\'\'(x) = 0: not an extremum.' }));
        }
      });
    } else if (crit && !crit.length) {
      rows6.push(mkRow({ k: 'txt', zh: 'f\'(x) 无零点：无局部极值。', en: 'f\'(x) has no zero: no local extrema.' }));
    } else {
      rows6.push(mkRow({ k: 'txt', zh: '驻点无法精确求出，未判定极值。', en: 'Stationary points were not solved exactly; extrema not determined.' }));
    }
    if (crit !== null) {
      var bounds = [];
      if (!crit.length) bounds.push([null, null]);
      else {
        bounds.push([null, crit[0]]);
        for (var bi = 0; bi < crit.length - 1; bi++) bounds.push([crit[bi], crit[bi + 1]]);
        bounds.push([crit[crit.length - 1], null]);
      }
      var segs = [];
      bounds.forEach(function (b) {
        var a = b[0], z = b[1], t;
        if (a === null && z === null) t = 0;
        else if (a === null) t = z - 1;
        else if (z === null) t = a + 1;
        else t = (a + z) / 2;
        var sgn = polyEval(d1, t) > 0 ? '+' : (polyEval(d1, t) < 0 ? '-' : '0');
        if (sgn === '0') return;
        if (segs.length && segs[segs.length - 1].sgn === sgn) segs[segs.length - 1].b = z;
        else segs.push({ a: a, b: z, sgn: sgn });
      });
      var incT = [], decT = [], incP = [], decP = [];
      segs.forEach(function (s) {
        var it = '\\left(' + (s.a === null ? '-\\infty' : numTex(s.a)) + ',\\;' + (s.b === null ? '+\\infty' : numTex(s.b)) + '\\right)';
        var ip = '(' + (s.a === null ? '-∞' : numTex(s.a)) + ', ' + (s.b === null ? '+∞' : numTex(s.b)) + ')';
        if (s.sgn === '+') { incT.push(it); incP.push(ip); } else { decT.push(it); decP.push(ip); }
      });
      if (incT.length) rows6.push(mkRow({ k: 'res', labelZh: '单调递增', labelEn: 'Increasing', tex: incT.join('\\cup '), plain: incP.join(' ∪ ') }));
      if (decT.length) rows6.push(mkRow({ k: 'res', labelZh: '单调递减', labelEn: 'Decreasing', tex: decT.join('\\cup '), plain: decP.join(' ∪ ') }));
      if (!incT.length && !decT.length) rows6.push(mkRow({ k: 'txt', zh: 'f\'(x) 恒为 0：函数为常数。', en: 'f\'(x) is identically 0: the function is constant.' }));
    }
    out.steps.push(mkStep({
      tZh: '极值与单调性', tEn: 'Extrema and monotonicity',
      rows: rows6,
      dZh: '极值由二阶导数符号判定（f\'\'(x) > 0 极小、f\'\'(x) < 0 极大）；单调区间由 f\'(x) 在驻点分割区间上的符号判定。',
      dEn: 'Extrema from the sign of f\'\'(x) (positive = minimum, negative = maximum); monotonic intervals from the sign of f\'(x) between stationary points.'
    }));

    /* 函数图 */
    try {
      if (v === 'x' && bodyPlain != null && SKW.FunctionGraph && SKW.FunctionGraph.parseSource) {
        var fg = SKW.FunctionGraph.parseSource(bodyPlain);
        if (fg && fg.ok && (!fg.vars || fg.vars.length === 0)) {
          var model = makePlotModel(fg.fn, 'x');
          if (model) out.plot = model;
        }
      }
    } catch (ePg) { /* ignore */ }
    return out;
  }

  /* ---------- 3.3 分析主流程 ---------- */
  /* 顶层运算名称（结构拆解用） */
  function rootOpInfo(ast) {
    var a = ast;
    while (a && a.k === 'group') a = a.a;
    if (!a) return ['表达式', 'expression'];
    if (a.k === 'bin') {
      if (a.op === '+') return ['加法', 'addition'];
      if (a.op === '-') return ['减法', 'subtraction'];
      if (a.op === '*') return ['乘法', 'multiplication'];
      if (a.op === '/') return ['除法', 'division'];
    }
    if (a.k === 'neg') return ['取负', 'negation'];
    if (a.k === 'frac') return ['分式', 'fraction'];
    if (a.k === 'pow') return ['幂运算', 'power'];
    if (a.k === 'sqrt') return ['根式', 'square root'];
    if (a.k === 'fn' || a.k === 'call') return ['函数调用 ' + (a.name || ''), 'function call ' + (a.name || '')];
    return ['表达式', 'expression'];
  }

  /* ---------- 纯数值算式：本地兜底求值（1+1-3 → -1 / 5/6 / sin(pi/2)=1） ---------- */
  function hasFreeVar(n) {
    if (!n || typeof n !== 'object') return false;
    if (n.k === 'id') {
      if (n.name === 'π' || n.name === 'e') return false;
      return true;
    }
    return childrenOf(n).some(hasFreeVar);
  }
  function simpleValue(rawTex) {
    try {
      var tex = String(rawTex == null ? '' : rawTex).trim();
      if (!tex) return null;
      if (/\\begin|\\\\/.test(tex)) return null;
      if (/[=<>≤≥≠≈→]/.test(tex)) return null;
      var ast = parseLatex(tex);
      if (!ast || ast.k === 'eq' || ast.k === 'deriv' || ast.k === 'int' || ast.k === 'lim') return null;
      if (hasFreeVar(ast)) return null;
      var plain = toPlain(ast);
      if (plain == null) return null;
      var nr = casLib();
      if (!nr) return null;
      var E = nr(plain);
      if (casVars(E).length) return null;
      var sim = E.simplify();
      var exact = String(sim.toString());
      if (!exact) return null;
      var num = NaN;
      try { num = Number(sim.valueOf()); } catch (e1) { num = NaN; }
      if (!isFinite(num)) { try { num = parseFloat(E.evaluate().toString()); } catch (e2) { num = NaN; } }
      var disp = exact;
      if (/[\\/√^]/.test(exact) && isFinite(num)) {
        var ap = fmt(num, 4);
        if (ap !== exact) disp = exact + ' ≈ ' + ap;
      }
      return { tex: tex, plain: prettyPlain(plain), exact: exact, numeric: num, display: disp, texOut: casTex(exact) || exact };
    } catch (e) { return null; }
  }
  function analyzeSimple(sv, out) {
    var rows = [];
    rows.push(mkRow({ k: 'txt', zh: '纯数值算式（不含未知量），可直接求值。', en: 'Pure numeric expression (no unknowns) — can be evaluated directly.' }));
    rows.push(mkRow({ k: 'sym', labelZh: '可计算表达式', labelEn: 'Computable expression', tex: sv.tex, plain: sv.tex }));
    rows.push(mkRow({ k: 'res', labelZh: '化简结果', labelEn: 'Simplified', tex: sv.texOut, plain: prettyPlain(sv.exact) }));
    if (sv.display !== sv.exact) {
      rows.push(mkRow({ k: 'res', labelZh: '数值近似', labelEn: 'Numeric approximation', tex: fmt(sv.numeric, 6), plain: fmt(sv.numeric, 6) }));
    }
    out.steps.push(mkStep({
      tZh: '运算过程', tEn: 'Calculation', rows: rows,
      dZh: '把 LaTeX 转成普通表达式后由本地 ' + CAS_NAME + ' 求值 / 化简。',
      dEn: 'The LaTeX is converted to a plain expression and evaluated / simplified by local ' + CAS_NAME + '.'
    }));
    out.steps.push(mkStep({
      tZh: '最终结果', tEn: 'Final result',
      tex: '= ' + sv.texOut,
      plain: '= ' + sv.display,
      dZh: '最终结果 = ' + sv.display, dEn: 'Final result = ' + sv.display
    }));
    out.ok = true;
    out.simple = true;
    out.value = sv.display;
    return out;
  }

  function analyzeTex(rawTex) {
    var tex = String(rawTex == null ? '' : rawTex).trim();
    var out = { tex: tex, ok: false, err: null, steps: [], plot: null, engine: CAS_NAME };
    casSilence();
    if (!tex) {
      out.steps.push(mkStep({ tZh: '原式', tEn: 'Original', dZh: '空公式，没有可分析的内容。', dEn: 'Empty formula — nothing to analyze.' }));
      return out;
    }
    var ast = null;
    try { ast = parseLatex(tex); } catch (eP) { out.err = (eP && eP.message) || 'parse error'; }
    /* ① 原式 */
    out.steps.push(mkStep({
      tZh: '原式', tEn: 'Original formula',
      tex: tex, plain: ast ? plainOf(ast) : tex,
      dZh: '公式块中的原始 LaTeX，按原样渲染。', dEn: 'The original LaTeX from the formula block, rendered as-is.'
    }));
    if (!ast) {
      out.steps.push(mkStep({
        tZh: '解析受限', tEn: 'Parsing limited',
        dZh: 'LaTeX 结构解析失败（' + out.err + '）：本地引擎无法把它转换成可计算的表达式，因此未做任何符号推导。',
        dEn: 'LaTeX structure parsing failed (' + out.err + '): the local engine cannot turn this into a computable expression, so no symbolic derivation is shown.'
      }));
      return out;
    }
    out.ok = true;
    assignIds(ast);
    var fdef = fnDefOf(ast);
    if (fdef) return analyzeFnDef(fdef, out);
    /* 纯数值算式快速通道：原式 → 运算过程 → 最终结果（不依赖后续复杂分支） */
    var sv0 = simpleValue(tex);
    if (sv0) return analyzeSimple(sv0, out);
    var C = countNodes(ast);

    /* ③ 结构拆解 */
    var rows3 = [];
    if (ast.k === 'eq') {
      rows3.push(mkRow({ k: 'sym', labelZh: '左式', labelEn: 'LHS', tex: ntex(ast.l), plain: plainOf(ast.l) }));
      rows3.push(mkRow({ k: 'sym', labelZh: '右式', labelEn: 'RHS', tex: ntex(ast.r), plain: plainOf(ast.r) }));
      rows3.push(mkRow({ k: 'txt', zh: '结构关系：等式（左式 = 右式）', en: 'Structure: equation (LHS = RHS)' }));
    } else if (ast.k === 'deriv') {
      rows3.push(mkRow({ k: 'txt', zh: '顶层运算：求导（d/d' + (ast.v ? plainOf(ast.v) : 'x') + '）', en: 'Top-level operation: derivative (d/d' + (ast.v ? plainOf(ast.v) : 'x') + ')' }));
      if (ast.expr) rows3.push(mkRow({ k: 'sym', labelZh: '被求导式', labelEn: 'Operand', tex: ntex(ast.expr), plain: plainOf(ast.expr) }));
    } else if (ast.k === 'int') {
      rows3.push(mkRow({ k: 'txt', zh: '顶层运算：积分' + (ast.lo || ast.hi ? '（带上下限）' : '（不定积分）'), en: 'Top-level operation: integral' + (ast.lo || ast.hi ? ' (with limits)' : ' (indefinite)') }));
    } else if (ast.k === 'lim') {
      rows3.push(mkRow({ k: 'txt', zh: '顶层运算：极限（' + (ast.v ? plainOf(ast.v) : 'x') + ' → ' + (ast.to ? plainOf(ast.to) : '?') + '）', en: 'Top-level operation: limit (' + (ast.v ? plainOf(ast.v) : 'x') + ' → ' + (ast.to ? plainOf(ast.to) : '?') + ')' }));
    } else {
      var ri = rootOpInfo(ast);
      rows3.push(mkRow({ k: 'txt', zh: '顶层运算：' + ri[0] + '（无等式）', en: 'Top-level operation: ' + ri[1] + ' (expression, no equation)' }));
    }
    var compZh = [], compEn = [];
    if (C.frac) { compZh.push('分式 ' + C.frac + ' 处'); compEn.push('fractions: ' + C.frac); }
    if (C.pow) { compZh.push('幂运算 ' + C.pow + ' 处'); compEn.push('powers: ' + C.pow); }
    if (C.sqrt) { compZh.push('根式 ' + C.sqrt + ' 处'); compEn.push('roots: ' + C.sqrt); }
    if (C.fn) { compZh.push('函数项 ' + C.fn + ' 处（' + C.fnames.join('、') + '）'); compEn.push('functions: ' + C.fn + ' (' + C.fnames.join(', ') + ')'); }
    if (C.deriv) { compZh.push('求导 ' + C.deriv + ' 处'); compEn.push('derivatives: ' + C.deriv); }
    if (C.int) { compZh.push('积分 ' + C.int + ' 处'); compEn.push('integrals: ' + C.int); }
    if (C.lim) { compZh.push('极限 ' + C.lim + ' 处'); compEn.push('limits: ' + C.lim); }
    if (!compZh.length) { compZh.push('无分式 / 幂 / 根式 / 函数项，为基础运算式'); compEn.push('no fractions / powers / roots / functions — plain arithmetic'); }
    rows3.push(mkRow({ k: 'txt', zh: '组成：' + compZh.join('、'), en: 'Composition: ' + compEn.join(', ') }));
    out.steps.push(mkStep({ tZh: '结构拆解', tEn: 'Structure', rows: rows3 }));

    /* ④⑤ CAS 计算 */
    var rows4 = [];
    var opsZh = [], opsEn = [];
    var notesZh = [], notesEn = [];
    var did = 0, isIdentity = false, verifiedEq = false, knownHit = null;
    var nr = casLib();
    if (!nr) {
      notesZh.push('本地 Nerdamer 引擎未加载（vendor/nerdamer/nerdamer.min.js），未做符号计算。');
      notesEn.push('Local Nerdamer engine is not loaded (vendor/nerdamer/nerdamer.min.js); no symbolic computation was performed.');
    } else {
      var calc = function (labelZh, labelEn, texOut, plain) {
        rows4.push(mkRow({ k: 'res', labelZh: labelZh, labelEn: labelEn, tex: texOut, plain: plain || '' }));
        opsZh.push(labelZh); opsEn.push(labelEn); did++;
      };
      var tryCalc = function (labelZh, labelEn, fn) {
        try {
          var r = fn();
          if (r && r.tex) calc(labelZh, labelEn, r.tex, r.plain);
          return r;
        } catch (e) { return null; }
      };
      if (ast.k === 'eq') {
        var cl = casOfNode(ast.l), cr = casOfNode(ast.r);
        if (!cl || !cr) {
          notesZh.push('等式含本地 CAS 无法直接表示的记号（积分号、极限、下标记号或未知命令），只做结构解析。');
          notesEn.push('The equation contains notation the local CAS cannot represent directly (integrals, limits, subscript notation or unknown commands); only structure was analyzed.');
        } else {
          try {
            var ELv = nr(cl.plain), ERv = nr(cr.plain);
            // 某一侧本身是求导 / 积分 / 极限时，先展示该侧的 CAS 计算值
            [[cl, ELv, '左侧', 'LHS'], [cr, ERv, '右侧', 'RHS']].forEach(function (it) {
              var lab = opLabelOf(it[0].kind);
              if (lab) calc(lab[0] + '（' + it[2] + '）', lab[1] + ' (' + it[3] + ')', toTexOut(nr, it[1]), prettyPlain(it[1].toString()));
            });
            var lhsSym0 = singleSymbolName(ast.l);
            var rv0 = cr.kind === 'expr' ? casVars(ERv) : [];
            // 定义式 / 工程公式（左式为单个量、右式含其他变量）：跳出差值 simplify（Nerdamer 在该形态上要约 7 秒）
            var isDef = !!(lhsSym0 && cl.kind === 'expr' && cr.kind === 'expr' && rv0.length >= 1 && !(rv0.length === 1 && rv0[0] === lhsSym0));
            if (isDef) {
              try {
                var Rsim = nr(cr.plain).simplify();
                var rsStr = Rsim.toString();
                var r0 = nr(cr.plain).toString();
                var sameR = rsStr.replace(/\s+/g, '') === r0.replace(/\s+/g, '');
                if (!sameR) {
                  try { sameR = nr('(' + rsStr + ')/(' + r0 + ')').simplify().toString() === '1'; } catch (eRR) { sameR = false; }
                }
                if (!sameR) calc('右式化简', 'RHS simplified', toTexOut(nr, Rsim), prettyPlain(rsStr));
              } catch (eR) { /* ignore */ }
              knownHit = matchKnownFormula(nr, lhsSym0, cr.plain, rv0);
              rv0.filter(function (x) { return x !== lhsSym0; }).slice(0, 4).forEach(function (vv) {
                try {
                  var dP = nr('diff(' + cr.plain + ',' + vv + ')').simplify();
                  calc('偏导 ∂/∂' + vv, '∂/∂' + vv, toTexOut(nr, dP), prettyPlain(dP.toString()));
                } catch (ePD) { /* skip */ }
              });
            } else {
              var diffExpr = nr('(' + ELv.toString() + ')-(' + ERv.toString() + ')');
              var diffSimp = diffExpr.simplify();
              var dStr = diffSimp.toString();
              var dTex = toTexOut(nr, diffSimp);
              if (dStr === '0') {
                if (cl.kind === 'expr' && cr.kind === 'expr') isIdentity = true;
                else verifiedEq = true;
                calc('左式 − 右式 化简', 'LHS − RHS simplified', dTex || '0', '0');
              } else {
                calc('左式 − 右式 化简', 'LHS − RHS simplified', dTex, prettyPlain(dStr));
                try {
                  var dExp = diffExpr.expand();
                  var deStr = dExp.toString();
                  if (deStr !== dStr && deStr.length < 240) calc('左式 − 右式 展开', 'LHS − RHS expanded', toTexOut(nr, dExp), prettyPlain(deStr));
                } catch (eE) { /* ignore expand failure */ }
              }
              var dv = casVars(diffSimp);
              if (dv.length === 0 && cl.kind === 'expr') dv = casVars(ELv);
              if (!isIdentity && !verifiedEq && dv.length === 1) {
                try {
                  var sol = nr(dStr).solveFor(dv[0]);
                  var solTex = solTexOf(nr, sol);
                  if (solTex) calc('求解 ' + dv[0], 'Solve for ' + dv[0], solTex, solPlainOf(sol));
                } catch (eS1) {
                  notesZh.push('求解 ' + dv[0] + ' 未得到闭式解。');
                  notesEn.push('Solving for ' + dv[0] + ' returned no closed-form solution.');
                }
              } else if (!isIdentity && !verifiedEq && dv.length >= 2 && dv.length <= 3) {
                dv.forEach(function (vv) {
                  try {
                    var s2 = nr(dStr).solveFor(vv);
                    var st2 = solTexOf(nr, s2);
                    if (st2) calc('解出 ' + vv, 'Solve for ' + vv, st2, solPlainOf(s2));
                  } catch (eS2) { /* skip */ }
                });
              }
              if (isIdentity) {
                var iv = casVars(ELv);
                knownHit = matchKnownIdentity(nr, cl.plain, cr.plain, iv);
              }
            }
          } catch (eEq) {
            notesZh.push('CAS 解析或化简失败：' + ((eEq && eEq.message) || '未知错误') + '。');
            notesEn.push('CAS parse/simplify failed: ' + ((eEq && eEq.message) || 'unknown error') + '.');
          }
        }
      } else {
        var basePlain = null, opKind = null;
        try {
          var cn = casOfNode(ast);
          if (cn) { basePlain = cn.plain; opKind = cn.kind === 'expr' ? null : cn.kind; }
        } catch (eB) { basePlain = null; }

        if (basePlain == null) {
          notesZh.push('该式的写法超出本地 CAS 可表示范围（如积分号 / 极限 / 离散步进记号），只做结构解析。');
          notesEn.push('This notation is outside what the local CAS can represent (integrals / limits / discrete notations); only structure was analyzed.');
        } else {
          try {
            var E = nr(basePlain);
            var e0 = E.toString();
            if (opKind === 'deriv') calc('求导结果', 'Derivative', toTexOut(nr, E), prettyPlain(e0));
            else if (opKind === 'int') calc('不定积分', 'Indefinite integral', toTexOut(nr, E), prettyPlain(e0));
            else if (opKind === 'defint') {
              var dvNum = parseFloat(e0);
              if (isFinite(dvNum)) calc('定积分（数值）', 'Definite integral (numeric)', fmt(dvNum, 8), fmt(dvNum, 8));
              else calc('定积分（数值）', 'Definite integral (numeric)', toTexOut(nr, E), prettyPlain(e0));
            }
            else if (opKind === 'lim') calc('极限值', 'Limit', toTexOut(nr, E), prettyPlain(e0));
            try {
              var Esim = E.simplify();
              var esStr = Esim.toString();
              if (esStr !== e0 && !(opKind && esStr === e0)) calc('化简', 'Simplified', toTexOut(nr, Esim), prettyPlain(esStr));
            } catch (eSim) { /* ignore */ }
            if (!opKind) {
              try {
                var Eexp = E.expand();
                var eeStr = Eexp.toString();
                if (eeStr !== e0 && eeStr.length < 240) calc('展开', 'Expanded', toTexOut(nr, Eexp), prettyPlain(eeStr));
              } catch (eEx) { /* ignore */ }
              try {
                var Efac = E.factor();
                var efStr = Efac.toString();
                if (efStr !== e0 && efStr.length < 200) calc('因式分解', 'Factored', toTexOut(nr, Efac), prettyPlain(efStr));
              } catch (eFa) { /* ignore */ }
            }
            var ev = casVars(E);
            if (!opKind && ev.length === 1) {
              var v1 = ev[0];
              try {
                var s3 = E.solveFor(v1);
                var st3 = solTexOf(nr, s3);
                if (st3) calc('求解 ' + v1 + ' = 0', 'Solve ' + v1 + ' = 0', st3, solPlainOf(s3));
              } catch (eS3) { /* ignore */ }
              try {
                var dE = nr('diff(' + basePlain + ',' + v1 + ')').simplify();
                calc('求导 d/d' + v1, 'Derivative d/d' + v1, toTexOut(nr, dE), prettyPlain(dE.toString()));
              } catch (eD3) { /* ignore */ }
              try {
                var iE = nr('integrate(' + basePlain + ',' + v1 + ')');
                calc('积分 ∫ d' + v1, 'Integral ∫ d' + v1, toTexOut(nr, iE), prettyPlain(iE.toString()));
              } catch (eI3) { /* ignore */ }
            }
          } catch (eX) {
            notesZh.push('Nerdamer 无法计算该式：' + ((eX && eX.message) || '解析失败') + '。');
            notesEn.push('Nerdamer could not compute this expression: ' + ((eX && eX.message) || 'parse error') + '.');
          }
        }

        /* 函数图（单变量 x，数值采样） */
        try {
          var plotPlain = null;
          if (ast.k === 'eq') {
            var ls = singleSymbolName(ast.l);
            var rv2 = toPlain(ast.r) != null ? casVars(nr(toPlain(ast.r))) : [];
            if (ls && rv2.length === 1 && rv2[0] === 'x') plotPlain = toPlain(ast.r);
          } else if (!opKind) {
            var pv0 = toPlain(ast);
            if (pv0 != null && casVars(nr(pv0)).length === 1 && casVars(nr(pv0))[0] === 'x') plotPlain = pv0;
          }
          if (plotPlain && SKW.FunctionGraph && SKW.FunctionGraph.parseSource) {
            var fg = SKW.FunctionGraph.parseSource(plotPlain);
            if (fg && fg.ok && (!fg.vars || fg.vars.length === 0)) {
              var model = makePlotModel(fg.fn, 'x');
              if (model) {
                out.plot = model;
                var pRows = [];
                pRows.push(mkRow({ k: 'txt', zh: '采样区间 x ∈ [' + fmt(model.xmin) + ', ' + fmt(model.xmax) + ']，有效定义域 [' + fmt(model.domain[0]) + ', ' + fmt(model.domain[1]) + ']', en: 'Sampled x ∈ [' + fmt(model.xmin) + ', ' + fmt(model.xmax) + '], effective domain [' + fmt(model.domain[0]) + ', ' + fmt(model.domain[1]) + ']' }));
                if (model.roots.length) {
                  pRows.push(mkRow({ k: 'res', labelZh: '数值零点', labelEn: 'Numeric zeros', tex: model.roots.slice(0, 4).map(function (r, i) { return 'x_{' + (i + 1) + '} \\approx ' + fmt(r.x); }).join(',\\quad '), plain: model.roots.slice(0, 4).map(function (r) { return 'x ≈ ' + fmt(r.x); }).join(', ') }));
                }
                if (model.exts.length) {
                  pRows.push(mkRow({ k: 'res', labelZh: '数值极值', labelEn: 'Numeric extrema', tex: model.exts.slice(0, 4).map(function (ex) { return 'x \\approx ' + fmt(ex.x) + ',\\ y \\approx ' + fmt(ex.y) + '\\ (' + (ex.kind === 'max' ? '\\max' : '\\min') + ')'; }).join(';\\quad '), plain: model.exts.slice(0, 4).map(function (ex) { return (ex.kind === 'max' ? 'max ' : 'min ') + fmt(ex.y) + ' @ x ≈ ' + fmt(ex.x); }).join('; ') }));
                }
                out.steps.push(mkStep({ tZh: '函数图像与数值特征', tEn: 'Graph and numeric features', rows: pRows, dZh: '由函数图解析器数值采样 + 二分 / 三分搜索得到，属近似值。', dEn: 'Numeric sampling plus bisection / ternary search; approximations.' }));
              }
            }
          }
        } catch (ePlot) { /* ignore */ }
      }
    }

    /* ④ 识别到的规则 / 含义 */
    var rowsK = [];
    if (knownHit) {
      rowsK.push(mkRow({ k: 'txt', zh: '命中内置库：' + knownHit.zh, en: 'Matched built-in entry: ' + knownHit.en }));
      rowsK.push(mkRow({ k: 'res', tex: knownHit.tex, plain: '', labelZh: '', labelEn: '' }));
      rowsK.push(mkRow({ k: 'txt', zh: knownHit.noteZh, en: knownHit.noteEn }));
      rowsK.push(mkRow({
        k: 'txt',
        zh: knownHit.kind === 'identity' ? '验证方式：左式 − 右式 经 Nerdamer 化简为 0。' : '验证方式：右式与标准公式之比经 Nerdamer 化简为 1。',
        en: knownHit.kind === 'identity' ? 'Verified by Nerdamer: LHS − RHS simplifies to 0.' : 'Verified by Nerdamer: ratio of the RHS to the standard formula simplifies to 1.'
      }));
    } else {
      rowsK.push(mkRow({ k: 'txt', zh: '未匹配到内置公式 / 恒等式库。', en: 'No match in the built-in formula / identity library.' }));
      rowsK.push(mkRow({ k: 'txt', zh: '下面的计算全部由本地 CAS 实际执行，不做规则拼凑。', en: 'All calculations below are actually performed by the local CAS — nothing stitched together from hand-written rules.' }));
    }
    out.steps.push(mkStep({ tZh: '识别到的规则 / 含义', tEn: 'Recognized rule / meaning', rows: rowsK }));

    /* ⑤ 引擎计算 */
    if (rows4.length) {
      out.steps.push(mkStep({
        tZh: '符号计算（' + CAS_NAME + ' 实算）', tEn: 'Symbolic computation (actual ' + CAS_NAME + ' results)', rows: rows4,
        dZh: '每一条都是 Nerdamer 引擎实算输出，按化简后的 LaTeX 渲染。', dEn: 'Each line is an actual Nerdamer output, rendered from its LaTeX.'
      }));
    }

    /* ⑥ 结论 / 限制 */
    var cz = notesZh.slice(), ce = notesEn.slice();
    if (knownHit) {
      cz.push('识别为「' + knownHit.zh + '」。' + knownHit.noteZh);
      ce.push('Recognized as "' + knownHit.en + '". ' + knownHit.noteEn);
    }
    if (isIdentity) {
      cz.push('左式 − 右式 经 Nerdamer 化简为 0：该等式是恒等式。');
      ce.push('LHS − RHS simplifies to 0 under Nerdamer: the equation is an identity.');
    }
    if (verifiedEq) {
      cz.push('含运算的一侧经 Nerdamer 实算后与另一侧相等（两侧之差化简为 0）。');
      ce.push('The operator side was evaluated by Nerdamer and equals the other side (their difference simplifies to 0).');
    }
    if (did > 0) {
      cz.push('以上结果全部由本地 ' + CAS_NAME + ' 实际计算得到（共 ' + did + ' 项：' + opsZh.join('、') + '）。');
      ce.push('All results above were actually computed by local ' + CAS_NAME + ' (' + did + ' item' + (did > 1 ? 's' : '') + ': ' + opsEn.join(', ') + ').');
      cz.push('只展示引擎真正算出的内容，未做的推导与变形不列出。');
      ce.push('Only what the engine actually computed is shown; derivations it did not perform are omitted.');
    } else {
      cz.push('仅结构解析，未做符号推导：本地 CAS 未能对该式算出化简 / 求解 / 求导 / 积分结果。');
      ce.push('Structural analysis only — no symbolic derivation: the local CAS could not compute a simplification / solution / derivative / integral for this expression.');
    }
    out.steps.push(mkStep({ tZh: '结论与限制', tEn: 'Conclusion and limits', dZh: cz.join(' '), dEn: ce.join(' ') }));
    return out;
  }

  /* ================= 4. 窗口 UI ================= */
  var overlay = null, state = null, playTimer = null, menuEl = null;

  function btn(label, cls, title) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fa-btn' + (cls ? ' ' + cls : '');
    b.textContent = label;
    if (title) b.title = title;
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); });
    return b;
  }
  function renderKx(el, texStr) {
    el.innerHTML = '';
    if (!texStr) return;
    if (window.katex) {
      try { window.katex.render(String(texStr), el, { displayMode: false, throwOnError: false, strict: 'ignore' }); return; } catch (e) { /* fall through */ }
    }
    el.textContent = texStr;
  }
  function closeWin() {
    stopPlay();
    if (state && state.ro) { try { state.ro.disconnect(); } catch (e) { /* ignore */ } }
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
    state = null;
    document.removeEventListener('keydown', onWinKey, true);
  }
  function onWinKey(e) {
    if (!overlay) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeWin(); }
  }
  function stopPlay() {
    if (playTimer) { clearInterval(playTimer); playTimer = null; }
    if (overlay) {
      var pb = overlay.querySelector('[data-fa="play"]');
      if (pb) pb.textContent = '▶ ' + T('播放', 'Play');
    }
  }

  function plainStepText(st) {
    var lines = [];
    lines.push(isEn() ? st.tEn : st.tZh);
    if (st.plain) lines.push('  ' + st.plain);
    (st.rows || []).forEach(function (r) {
      if (r.k === 'cap' || r.k === 'txt') { lines.push('  · ' + (isEn() ? (r.en || r.zh) : r.zh)); return; }
      var parts = [];
      if (r.labelZh) parts.push((isEn() ? (r.labelEn || r.labelZh) : r.labelZh) + ':');
      if (r.plain) parts.push(r.plain); else if (r.tex) parts.push(r.tex);
      if (r.zh || r.en) parts.push(isEn() ? (r.en || r.zh) : r.zh);
      if (parts.length) lines.push('  · ' + parts.join(' '));
    });
    var d = isEn() ? st.dEn : st.dZh;
    if (d) lines.push('  ' + d);
    return lines.join('\n');
  }

  function stepEl(st, idx) {
    var d = document.createElement('div');
    d.className = 'fa-step off';
    d.dataset.idx = idx;
    var hd = document.createElement('div');
    hd.className = 'fa-step-h';
    var num = document.createElement('span');
    num.className = 'fa-idx';
    num.textContent = String(idx + 1);
    var tt = document.createElement('span');
    tt.className = 'fa-st';
    tt.textContent = isEn() ? st.tEn : st.tZh;
    hd.appendChild(num);
    hd.appendChild(tt);
    var cp = btn('⧉', 'fa-cp', T('复制该步（可读文本）', 'Copy this step (readable text)'));
    cp.addEventListener('click', function (e) {
      e.stopPropagation();
      copyText(plainStepText(st));
      toast(T('已复制该步', 'Step copied'));
    });
    hd.appendChild(cp);
    d.appendChild(hd);
    if (st.tex) {
      var kx = document.createElement('div');
      kx.className = 'fa-kx fa-step-kx';
      renderKx(kx, st.tex);
      d.appendChild(kx);
    }
    if (st.rows && st.rows.length) {
      var rowsWrap = document.createElement('div');
      rowsWrap.className = 'fa-rows';
      st.rows.forEach(function (r) {
        var row = document.createElement('div');
        row.className = 'fa-row fa-row-' + (r.k || 'res');
        if (r.k === 'cap' || r.k === 'txt') {
          row.textContent = isEn() ? (r.en || r.zh) : r.zh;
        } else {
          if (r.labelZh) {
            var lb = document.createElement('span');
            lb.className = 'fa-row-lbl';
            lb.textContent = isEn() ? (r.labelEn || r.labelZh) : r.labelZh;
            row.appendChild(lb);
          }
          if (r.tex) {
            var k2 = document.createElement('span');
            k2.className = 'fa-kx fa-row-kx';
            renderKx(k2, r.tex);
            row.appendChild(k2);
          }
          if (r.zh || r.en) {
            var tx = document.createElement('span');
            tx.className = 'fa-row-tx';
            tx.textContent = isEn() ? (r.en || r.zh) : r.zh;
            row.appendChild(tx);
          }
        }
        rowsWrap.appendChild(row);
      });
      d.appendChild(rowsWrap);
    }
    var dd = document.createElement('div');
    dd.className = 'fa-step-d';
    dd.textContent = isEn() ? st.dEn : st.dZh;
    if (dd.textContent) d.appendChild(dd);
    return d;
  }

  function buildLeft(host, an) {
    if (!an.plot) return;
    var wrap = document.createElement('div');
    wrap.className = 'fa-plot-wrap';
    var cv = document.createElement('canvas');
    cv.className = 'fa-plot-cv';
    wrap.appendChild(cv);
    host.appendChild(wrap);
    state.plotCanvas = cv;
    var meta = document.createElement('div');
    meta.className = 'fa-plot-meta';
    var m = an.plot;
    var lines = [];
    lines.push(T('定义域（有效采样）：', 'Domain (sampled): ') + '[' + fmt(m.domain[0]) + ', ' + fmt(m.domain[1]) + ']');
    lines.push(T('零点：', 'Zeros: ') + (m.roots.length ? m.roots.slice(0, 4).map(function (r) { return 'x≈' + fmt(r.x); }).join('，') : T('采样区间内无', 'none in range')));
    lines.push(T('极值点：', 'Extrema: ') + (m.exts.length ? m.exts.slice(0, 4).map(function (e) { return (e.kind === 'max' ? T('极大', 'max') : T('极小', 'min')) + ' ' + fmt(e.y) + ' @ x≈' + fmt(e.x); }).join('，') : T('无', 'none')));
    m.roots.forEach(function (r) {
      var line = document.createElement('div'); line.className = 'fa-plot-line fa-pl-root';
      line.textContent = '● ' + T('零点', 'Zero') + ' (' + fmt(r.x) + ', 0)';
      meta.appendChild(line);
    });
    m.exts.forEach(function (e) {
      var line = document.createElement('div'); line.className = 'fa-plot-line fa-pl-ext';
      line.textContent = '● ' + (e.kind === 'max' ? T('极大值', 'Local max') : T('极小值', 'Local min')) + ' (' + fmt(e.x) + ', ' + fmt(e.y) + ')';
      meta.appendChild(line);
    });
    var info = document.createElement('div');
    info.className = 'fa-plot-info';
    info.textContent = lines.join(' · ');
    meta.appendChild(info);
    host.appendChild(meta);
    var draw = function () { drawPlot(cv, an.plot, state ? state.plotHighlight : null); };
    state.redrawPlot = draw;
    if (window.ResizeObserver) {
      try { state.ro = new ResizeObserver(function () { draw(); }); state.ro.observe(wrap); } catch (e) { /* ignore */ }
    }
    requestAnimationFrame(draw);
    setTimeout(draw, 80);
  }

  function buildWin() {
    var an = state.an;
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    if (state.ro) { try { state.ro.disconnect(); } catch (e) { /* ignore */ } state.ro = null; }
    state.plotCanvas = null;
    state.redrawPlot = null;

    overlay = document.createElement('div');
    overlay.className = 'fa-overlay';
    overlay.id = 'fa-overlay';
    var wsEl = document.getElementById('workspace');
    var topPx = wsEl ? Math.max(0, Math.round(wsEl.getBoundingClientRect().top)) : 58;
    overlay.style.top = topPx + 'px';
    overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) closeWin(); });

    var win = document.createElement('div');
    win.className = 'fa-win';
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-modal', 'true');

    // 头部
    var head = document.createElement('div');
    head.className = 'fa-head';
    var title = document.createElement('div');
    title.className = 'fa-title';
    title.innerHTML = '<span class="fa-logo">∫</span><span class="fa-tname">' + esc(T('公式解析', 'Formula Analysis')) + '</span>' +
      '<span class="fa-badge">' + esc(T('本地 Nerdamer CAS · 离线', 'Nerdamer CAS · local, offline')) + '</span>';
    head.appendChild(title);
    var hacts = document.createElement('div');
    hacts.className = 'fa-hacts';
    var bCopyAll = btn(T('复制全部步骤', 'Copy all steps'), 'fa-b');
    var bExport = btn(T('导出 .txt', 'Export .txt'), 'fa-b');
    var bClose = btn('×', 'fa-x', T('关闭 (Esc)', 'Close (Esc)'));
    bCopyAll.addEventListener('click', function () { copyText(stepsText()); toast(T('已复制全部步骤', 'All steps copied')); });
    bExport.addEventListener('click', exportTxt);
    bClose.addEventListener('click', closeWin);
    hacts.appendChild(bCopyAll);
    hacts.appendChild(bExport);
    hacts.appendChild(bClose);
    head.appendChild(hacts);
    win.appendChild(head);

    // 主体
    var bodyEl = document.createElement('div');
    bodyEl.className = 'fa-body';

    var hasPlot = !!an.plot;
    var lbody = null;
    if (hasPlot) {
      var left = document.createElement('section');
      left.className = 'fa-left';
      var lh = document.createElement('div');
      lh.className = 'fa-pane-h';
      lh.innerHTML = '<span>' + esc(T('函数图 · 数值采样', 'Function graph · numeric sampling')) + '</span>';
      left.appendChild(lh);
      lbody = document.createElement('div');
      lbody.className = 'fa-left-body';
      left.appendChild(lbody);
      bodyEl.appendChild(left);
    } else {
      bodyEl.className = 'fa-body fa-no-left';
    }

    var right = document.createElement('section');
    right.className = 'fa-right';
    var orig = document.createElement('div');
    orig.className = 'fa-orig';
    var ol = document.createElement('div');
    ol.className = 'fa-orig-lbl';
    ol.textContent = T('原公式', 'Original formula');
    var okx = document.createElement('div');
    okx.className = 'fa-kx fa-kx-big';
    renderKx(okx, an.tex);
    orig.appendChild(ol);
    orig.appendChild(okx);
    right.appendChild(orig);

    var ctrl = document.createElement('div');
    ctrl.className = 'fa-ctrl';
    var bPlay = btn('▶ ' + T('播放', 'Play'), 'fa-b fa-primary', T('逐步播放', 'Play step by step'));
    bPlay.dataset.fa = 'play';
    var bNext = btn('▸ ' + T('下一步', 'Next'), 'fa-b');
    var bAll = btn(T('全部显示', 'Show all'), 'fa-b');
    var bReset = btn('↺ ' + T('重置', 'Reset'), 'fa-b');
    var prog = document.createElement('span');
    prog.className = 'fa-prog';
    ctrl.appendChild(bPlay);
    ctrl.appendChild(bNext);
    ctrl.appendChild(bAll);
    ctrl.appendChild(bReset);
    ctrl.appendChild(prog);
    state.progEl = prog;
    right.appendChild(ctrl);

    var list = document.createElement('div');
    list.className = 'fa-steps';
    an.steps.forEach(function (st, i) { list.appendChild(stepEl(st, i)); });
    right.appendChild(list);
    bodyEl.appendChild(right);
    win.appendChild(bodyEl);

    overlay.appendChild(win);
    document.body.appendChild(overlay);

    bPlay.addEventListener('click', play);
    bNext.addEventListener('click', function () { stopPlay(); if (state) applyReveal(state.revealed + 1); });
    bAll.addEventListener('click', function () { stopPlay(); if (state) applyReveal(state.an.steps.length); });
    bReset.addEventListener('click', function () { stopPlay(); if (state) applyReveal(0); });

    if (lbody) buildLeft(lbody, an);
    applyReveal(state.revealed || 0);
  }

  function stepsText() {
    if (!state) return '';
    var an = state.an;
    var lines = [];
    lines.push(T('公式解析（本地 ' + CAS_NAME + ' · 离线）', 'Formula Analysis (local ' + CAS_NAME + ', offline)'));
    lines.push((isEn() ? 'Formula: ' : '原式：') + (an.steps[0] && an.steps[0].plain ? an.steps[0].plain : an.tex));
    lines.push('');
    an.steps.forEach(function (st, i) {
      lines.push('[' + (i + 1) + '] ' + plainStepText(st));
      lines.push('');
    });
    return lines.join('\n');
  }
  function exportTxt() {
    if (!state) return;
    var txt = stepsText();
    try {
      var blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'formula-analysis.txt';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); if (a.parentNode) a.parentNode.removeChild(a); }, 500);
      toast(T('已导出 formula-analysis.txt', 'Exported formula-analysis.txt'));
    } catch (e) {
      copyText(txt);
      toast(T('导出失败，已复制文本', 'Export failed; copied text instead'));
    }
  }

  function highlightStep(st) {
    if (!overlay) return;
    state.plotHighlight = null;
    if (state.redrawPlot) state.redrawPlot();
  }

  function applyReveal(n) {
    if (!state || !overlay) return;
    var steps = state.an.steps;
    n = Math.max(0, Math.min(steps.length, n | 0));
    state.revealed = n;
    var els = overlay.querySelectorAll('.fa-step');
    for (var i = 0; i < els.length; i++) els[i].classList.toggle('off', i >= n);
    if (state.progEl) state.progEl.textContent = n + ' / ' + steps.length;
    var cur = n > 0 ? steps[n - 1] : null;
    highlightStep(cur);
    if (n > 0 && els[n - 1] && els[n - 1].scrollIntoView) {
      try { els[n - 1].scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
    }
  }

  function play() {
    if (!state) return;
    if (playTimer) { stopPlay(); return; }
    if (state.revealed >= state.an.steps.length) applyReveal(0);
    var pb = overlay ? overlay.querySelector('[data-fa="play"]') : null;
    if (pb) pb.textContent = '⏸ ' + T('暂停', 'Pause');
    playTimer = setInterval(function () {
      if (!state) { stopPlay(); return; }
      if (state.revealed >= state.an.steps.length) { stopPlay(); return; }
      applyReveal(state.revealed + 1);
    }, 1050);
  }

  function safeAnalyze(raw) {
    try {
      return analyzeTex(raw);
    } catch (e) {
      var msg = (e && e.message) || String(e);
      var out = { tex: String(raw == null ? '' : raw), ok: false, err: msg, steps: [], plot: null, engine: CAS_NAME };
      out.steps.push(mkStep({ tZh: '原式', tEn: 'Original formula', tex: out.tex, plain: out.tex,
        dZh: '公式块中的原始 LaTeX，按原样渲染。', dEn: 'The original LaTeX from the formula block, rendered as-is.' }));
      out.steps.push(mkStep({ tZh: '解析失败', tEn: 'Analysis failed',
        dZh: '本地引擎解析该公式时出错（' + msg + '），已保留原式。可尝试改写为更简单的表达式。',
        dEn: 'The local engine failed to analyze this formula (' + msg + '); the original formula is kept. Try a simpler form.' }));
      return out;
    }
  }

  function open(block, tex) {
    var raw = tex != null ? tex : ((block && block.latex) || '');
    if (block && SKW.Doc && typeof SKW.Doc.formulaLatex === 'function') raw = SKW.Doc.formulaLatex(block);
    closeWin();
    var an = safeAnalyze(raw);
    state = { block: block, raw: raw, an: an, revealed: 0, plotHighlight: null, progEl: null, redrawPlot: null, ro: null, plotCanvas: null };
    buildWin();
    document.addEventListener('keydown', onWinKey, true);
  }

  /* ---------- 右键菜单 ---------- */
  function closeMenu() {
    document.removeEventListener('pointerdown', onDocDownMenu, true);
    document.removeEventListener('keydown', onKeyMenu, true);
    if (menuEl && menuEl.parentNode) menuEl.parentNode.removeChild(menuEl);
    menuEl = null;
  }
  function onDocDownMenu(e) { if (menuEl && !menuEl.contains(e.target)) closeMenu(); }
  function onKeyMenu(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); } }

  function menuAct(k, block, tex) {
    closeMenu();
    if (k === 'copy') { copyText(tex || (block && block.latex) || ''); toast(T('已复制 LaTeX', 'LaTeX copied')); return; }
    if (k === 'edit') {
      var el = null;
      if (block && block.id) el = document.querySelector('.block[data-block-id="' + block.id + '"] .formula-render');
      if (el) el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    }
  }

  function openMenu(x, y, block, tex) {
    closeMenu();
    menuEl = document.createElement('div');
    menuEl.className = 'fa-menu';
    menuEl.id = 'fa-menu';
    menuEl.setAttribute('role', 'menu');
    var items = [
      { k: 'edit', ico: '✎', zh: '编辑公式', en: 'Edit formula' },
      { k: 'copy', ico: '⧉', zh: '复制 LaTeX', en: 'Copy LaTeX' }
    ];
    items.forEach(function (it, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fa-mi';
      b.dataset.act = it.k;
      b.innerHTML = '<span class="fa-mi-ico">' + it.ico + '</span><span class="fa-mi-lbl">' + esc(T(it.zh, it.en)) + '</span>';
      var fired = false;
      b.addEventListener('click', function (e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        if (fired) return;
        fired = true;
        try { menuAct(it.k, block, tex); }
        catch (err) { closeMenu(); toast(T('操作失败：', 'Failed: ') + ((err && err.message) || err)); }
      });
      menuEl.appendChild(b);
    });
    // 菜单自身吞掉指针 / 右键事件，避免被外层 click-outside / 文档重渲染打断
    menuEl.addEventListener('pointerdown', function (e) { e.stopPropagation(); }, true);
    menuEl.addEventListener('mousedown', function (e) { e.stopPropagation(); }, true);
    menuEl.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); }, true);
    document.body.appendChild(menuEl);
    var r = menuEl.getBoundingClientRect();
    var vw = window.innerWidth, vh = window.innerHeight;
    var px = Math.max(8, Math.min(x, vw - r.width - 8));
    var py = Math.max(8, Math.min(y, vh - r.height - 8));
    menuEl.style.left = px + 'px';
    menuEl.style.top = py + 'px';
    setTimeout(function () {
      if (!menuEl) return;
      document.addEventListener('pointerdown', onDocDownMenu, true);
      document.addEventListener('keydown', onKeyMenu, true);
    }, 0);
  }

  /* ---------- 主题 / 语言变化 ---------- */
  window.addEventListener('skw-theme-change', function () {
    if (state && state.redrawPlot) state.redrawPlot();
  });
  window.addEventListener('skw-lang-change', function () {
    if (!overlay || !state) return;
    var rev = state.revealed | 0;
    var blk = state.block, raw = state.raw;
    state.an = safeAnalyze(raw);
    state.plotHighlight = null;
    buildWin();
    applyReveal(Math.min(rev, state.an.steps.length));
  });

  SKW.FormulaAnalyze = {
    open: open,
    openMenu: openMenu,
    closeMenu: closeMenu,
    analyzeTex: analyzeTex,
    simpleValue: simpleValue,
    isOpen: function () { return !!overlay; }
  };
})();
