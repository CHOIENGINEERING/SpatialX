/* tableblock.js — 表格块（SKW.TableBlock） + 表格粘贴解析/导出（SKW.TableParse）
 * 只服务文档面板里的 type:'table' 块，不改其它块类型。
 * 数据兼容旧结构 { type:'table', headers:[], rows:[[]] }，
 * 新增可选字段：
 *   options: { headerRow, headerCol, zebra, wrap, density:'comfortable'|'compact', borders:'grid'|'rows'|'none' }
 *   colAlign: ['left'|'center'|'right'|'']   colWidths: [px|null]
 *   spans:   { "r,c": { rs, cs } }            (r,c 为网格坐标，r=0 始终是 headers 那一行)
 *   cellBg:  { "r,c": 'rgba(...)' }           cellAlign: { "r,c": 'left'|'center'|'right' }
 */
(function () {
  const SKW = window.SKW = window.SKW || {};
  const U = SKW.U;

  function toast(msg) {
    if (SKW.app && SKW.app.toast) SKW.app.toast(msg);
  }

  const HIGHLIGHTS = [
    ['yellow', 'rgba(250, 204, 21, .30)'],
    ['green', 'rgba(34, 197, 94, .26)'],
    ['blue', 'rgba(59, 130, 246, .26)'],
    ['red', 'rgba(239, 68, 68, .24)'],
    ['purple', 'rgba(168, 85, 247, .26)'],
    ['gray', 'rgba(148, 163, 184, .30)']
  ];

  // ---------------- inline rich text (mini markdown subset) ----------------
  // 零宽字符 / KaTeX 不可见函数应用符（从网页公式复制时残留的脏字符）
  function stripInvisible(s) {
    return String(s == null ? '' : s)
      .replace(/[\u200b\u200c\u200d\u2060\ufeff]/g, '')
      .replace(/[\u2061\u2062\u2063\u2064]/g, '');
  }

  function normalizeMath(s) {
    return stripInvisible(s)
      .replace(/\\\((.+?)\\\)/g, (_, x) => '$' + x.trim() + '$')
      .replace(/\\\[(.+?)\\\]/g, (_, x) => '$' + x.trim() + '$')
      // 单元格里不保留块级 $$..$$，统一成行内 $..$
      .replace(/\$\$([^$\n]+)\$\$/g, (_, x) => '$' + x.trim() + '$')
      // 解析链路重复拼接的同一公式（$u[k]$$u[k]$ → $u[k]$）只保留一份
      .replace(/(\$[^$\n]+\$)(?:\s*\1)+/g, '$1');
  }

  // KaTeX 只输出可见 HTML（不要隐藏的 MathML/annotation），
  // 否则单元格文本里会有「MathML 文本 + annotation 源码 + 可见 HTML」三份重复内容。
  function renderKatexHtml(latex, span, displayMode) {
    if (!window.katex) { span.textContent = '$' + latex + '$'; return; }
    try {
      window.katex.render(latex, span, {
        throwOnError: false, strict: 'ignore', trust: false,
        output: 'html', displayMode: !!displayMode
      });
      const mml = span.querySelector('.katex-mathml');
      if (mml) mml.remove();
    } catch (e) { span.textContent = '$' + latex + '$'; }
  }

  function appendInline(host, text) {
    const re = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\$[^$\n]+\$|\*[^*\s][^*\n]*\*)/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) host.appendChild(document.createTextNode(text.slice(last, m.index)));
      const tok = m[0];
      if (tok.startsWith('**')) {
        const el = document.createElement('strong');
        el.textContent = tok.slice(2, -2);
        host.appendChild(el);
      } else if (tok.startsWith('`')) {
        const el = document.createElement('code');
        el.textContent = tok.slice(1, -1);
        host.appendChild(el);
      } else if (tok.startsWith('$')) {
        const span = document.createElement('span');
        span.className = 'math-inline';
        span.contentEditable = 'false';
        const latex = tok.slice(1, -1);
        span.dataset.latex = latex;
        renderKatexHtml(latex, span);
        host.appendChild(span);
      } else {
        const el = document.createElement('em');
        el.textContent = tok.slice(1, -1);
        host.appendChild(el);
      }
      last = m.index + tok.length;
    }
    if (last < text.length) host.appendChild(document.createTextNode(text.slice(last)));
  }

  // 中英双语含义同处一行（无 <br>/换行）时拆成两行：'控制输出 Control output' → ['控制输出','Control output']
  function splitBilingualLine(line) {
    if (!/[\u4e00-\u9fff]/.test(line) || !/[A-Za-z]{2,}/.test(line)) return [line];
    if (/[$`]/.test(line)) return [line];
    const m = /^(\s*[\u4e00-\u9fff][\u4e00-\u9fff\u3000-\u303f\uff00-\uffef\s]*?)\s+([A-Za-z][A-Za-z0-9 .,;:'"()\/&%+\-]*?)\s*$/.exec(line);
    if (!m) return [line];
    return [m[1].trim(), m[2].trim()];
  }

  function renderCellRich(cell, raw) {
    cell.innerHTML = '';
    const s = normalizeMath(String(raw == null ? '' : raw)).replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
    const lines = [];
    s.split('\n').forEach(l => { splitBilingualLine(l).forEach(x => lines.push(x)); });
    lines.forEach((line, i) => {
      if (i) cell.appendChild(document.createElement('br'));
      let text = line, quote = false;
      if (/^>\s?/.test(text)) { quote = true; text = text.replace(/^>\s?/, ''); }
      let host = cell;
      if (quote) {
        host = document.createElement('span');
        host.className = 'tbl-quote';
        cell.appendChild(host);
      }
      appendInline(host, text);
    });
    cell.dataset.raw = s;
  }

  function serializeCell(el) {
    let out = '';
    const kids = n => { n.childNodes.forEach(walk); };
    const walk = n => {
      if (n.nodeType === 3) { out += n.nodeValue; return; }
      if (n.nodeType !== 1) return;
      if (n.classList && n.classList.contains('math-inline')) {
        out += '$' + (n.dataset.latex || '') + '$';
        return;
      }
      const tag = n.tagName;
      if (tag === 'BR') { out += '\n'; return; }
      if (tag === 'STRONG' || tag === 'B') {
        const a = out; out = ''; kids(n); const inner = out; out = a;
        out += inner.trim() ? '**' + inner + '**' : inner;
        return;
      }
      if (tag === 'EM' || tag === 'I') {
        const a = out; out = ''; kids(n); const inner = out; out = a;
        out += inner.trim() ? '*' + inner + '*' : inner;
        return;
      }
      if (tag === 'CODE') {
        const a = out; out = ''; kids(n); const inner = out; out = a;
        out += '`' + inner + '`';
        return;
      }
      if (n.classList && n.classList.contains('tbl-quote')) {
        const a = out; out = ''; kids(n); const inner = out; out = a;
        out += inner.split('\n').map(l => '> ' + l).join('\n');
        return;
      }
      if (tag === 'DIV' || tag === 'P') {
        if (out && !out.endsWith('\n')) out += '\n';
        kids(n);
        return;
      }
      kids(n);
    };
    Array.from(el.childNodes).forEach(walk);
    return out.replace(/\u00a0/g, ' ').replace(/\n+$/, '');
  }

  // ---------------- block model helpers ----------------
  function defaultOptions() {
    return { headerRow: true, headerCol: false, zebra: true, wrap: true, density: 'comfortable', borders: 'grid' };
  }

  function opts(block) {
    if (!block.options || typeof block.options !== 'object') block.options = {};
    const o = block.options;
    if (o.headerRow === undefined) o.headerRow = Array.isArray(block.headers) ? block.headers.length > 0 : true;
    if (o.headerRow && !Array.isArray(block.headers)) block.headers = [];
    if (o.headerCol === undefined) o.headerCol = false;
    if (o.zebra === undefined) o.zebra = true;
    if (o.wrap === undefined) o.wrap = true;
    if (!o.density) o.density = 'comfortable';
    if (!o.borders) o.borders = 'grid';
    if (!block.spans || typeof block.spans !== 'object') block.spans = {};
    if (!block.cellBg || typeof block.cellBg !== 'object') block.cellBg = {};
    if (!block.cellAlign || typeof block.cellAlign !== 'object') block.cellAlign = {};
    if (!Array.isArray(block.colAlign)) block.colAlign = [];
    if (!Array.isArray(block.colWidths)) block.colWidths = [];
    return o;
  }

  function cellKey(r, c) { return r + ',' + c; }
  function parseKey(k) {
    const i = String(k).indexOf(',');
    return [Number(String(k).slice(0, i)), Number(String(k).slice(i + 1))];
  }

  function readGrid(block) {
    const o = opts(block);
    if (!Array.isArray(block.rows)) block.rows = [];
    const g = [];
    if (o.headerRow) g.push((block.headers || []).slice());
    block.rows.forEach(r => g.push(Array.isArray(r) ? r.slice() : []));
    if (!g.length) g.push([]);
    const cols = Math.max(1, ...g.map(r => r.length));
    g.forEach(r => { while (r.length < cols) r.push(''); });
    // drop extra cells beyond cols? keep uniform cols = max
    return g;
  }

  function cleanMeta(block, rows, cols) {
    const ok = (r, c) => r >= 0 && r < rows && c >= 0 && c < cols;
    const bg = {}, al = {}, sp = {};
    Object.keys(block.cellBg || {}).forEach(k => {
      const [r, c] = parseKey(k);
      if (ok(r, c)) bg[cellKey(r, c)] = block.cellBg[k];
    });
    Object.keys(block.cellAlign || {}).forEach(k => {
      const [r, c] = parseKey(k);
      if (ok(r, c)) al[cellKey(r, c)] = block.cellAlign[k];
    });
    Object.keys(block.spans || {}).forEach(k => {
      const [r, c] = parseKey(k);
      const s = block.spans[k];
      if (!s || !ok(r, c)) return;
      let rs = Math.max(1, Math.min(Number(s.rs) || 1, rows - r));
      let cs = Math.max(1, Math.min(Number(s.cs) || 1, cols - c));
      if (rs > 1 || cs > 1) sp[cellKey(r, c)] = { rs, cs };
    });
    block.cellBg = bg;
    block.cellAlign = al;
    block.spans = sp;
    const ca = [];
    for (let c = 0; c < cols; c++) ca.push(block.colAlign[c] || '');
    block.colAlign = ca;
    const cw = [];
    for (let c = 0; c < cols; c++) cw.push(Number(block.colWidths[c]) > 0 ? Number(block.colWidths[c]) : null);
    block.colWidths = cw;
  }

  function writeGrid(block, g, forceCols) {
    const o = opts(block);
    const cols = Math.max(1, forceCols || Math.max(1, ...g.map(r => r.length)));
    const norm = g.map(r => {
      const a = (r || []).slice();
      while (a.length < cols) a.push('');
      return a.slice(0, cols);
    });
    if (o.headerRow) {
      if (!norm.length) norm.push(new Array(cols).fill(''));
      block.headers = norm[0];
      block.rows = norm.slice(1);
    } else {
      block.headers = [];
      block.rows = norm;
    }
    cleanMeta(block, norm.length, cols);
  }

  function setCell(block, r, c, val) {
    const o = opts(block);
    if (o.headerRow) {
      if (r === 0) { if (!Array.isArray(block.headers)) block.headers = []; block.headers[c] = val; }
      else {
        const ri = r - 1;
        if (!Array.isArray(block.rows[ri])) block.rows[ri] = [];
        block.rows[ri][c] = val;
      }
    } else {
      if (!Array.isArray(block.rows[r])) block.rows[r] = [];
      block.rows[r][c] = val;
    }
  }

  function getCell(block, r, c) {
    const o = opts(block);
    if (o.headerRow) {
      if (r === 0) return (block.headers || [])[c] || '';
      return ((block.rows[r - 1] || [])[c]) || '';
    }
    return ((block.rows[r] || [])[c]) || '';
  }

  function findSpanAt(block, r, c) {
    const spans = block.spans || {};
    for (const k in spans) {
      const [ar, ac] = parseKey(k);
      const s = spans[k];
      if (r >= ar && r < ar + s.rs && c >= ac && c < ac + s.cs) {
        return { key: k, ar, ac, rs: s.rs, cs: s.cs, anchor: r === ar && c === ac };
      }
    }
    return null;
  }

  function mapKeys(map, fn) {
    const out = {};
    Object.keys(map || {}).forEach(k => {
      const nk = fn(k);
      if (nk != null) out[nk] = map[k];
    });
    return out;
  }

  // ---------------- structural operations ----------------
  function insertRow(block, at) {
    const g = readGrid(block);
    const cols = g[0].length;
    at = Math.max(0, Math.min(at, g.length));
    g.splice(at, 0, new Array(cols).fill(''));
    block.cellBg = mapKeys(block.cellBg, k => { const [r, c] = parseKey(k); return r >= at ? cellKey(r + 1, c) : k; });
    block.cellAlign = mapKeys(block.cellAlign, k => { const [r, c] = parseKey(k); return r >= at ? cellKey(r + 1, c) : k; });
    const ns = {};
    Object.keys(block.spans || {}).forEach(k => {
      const [r, c] = parseKey(k);
      const s = block.spans[k];
      let nr = r, nrs = s.rs;
      if (r >= at) nr = r + 1;
      else if (r + s.rs > at) nrs = s.rs + 1;
      ns[cellKey(nr, c)] = { rs: nrs, cs: s.cs };
    });
    block.spans = ns;
    writeGrid(block, g, cols);
  }

  function deleteRow(block, at) {
    const g = readGrid(block);
    const cols = g[0].length;
    if (g.length <= 1) {
      for (let c = 0; c < cols; c++) g[0][c] = '';
      block.cellBg = {}; block.cellAlign = {}; block.spans = {};
      writeGrid(block, g, cols);
      return;
    }
    g.splice(at, 1);
    block.cellBg = mapKeys(block.cellBg, k => { const [r, c] = parseKey(k); if (r === at) return null; return r > at ? cellKey(r - 1, c) : k; });
    block.cellAlign = mapKeys(block.cellAlign, k => { const [r, c] = parseKey(k); if (r === at) return null; return r > at ? cellKey(r - 1, c) : k; });
    const ns = {};
    Object.keys(block.spans || {}).forEach(k => {
      const [r, c] = parseKey(k);
      const s = block.spans[k];
      if (r === at) return;
      if (r < at && r + s.rs > at) { if (s.rs - 1 >= 1) ns[cellKey(r, c)] = { rs: s.rs - 1, cs: s.cs }; return; }
      ns[cellKey(r > at ? r - 1 : r, c)] = { rs: s.rs, cs: s.cs };
    });
    block.spans = ns;
    writeGrid(block, g, cols);
  }

  function moveRow(block, from, dir) {
    const g = readGrid(block);
    const to = from + dir;
    if (to < 0 || to >= g.length) return false;
    const tmp = g[from]; g[from] = g[to]; g[to] = tmp;
    const swap = k => {
      const [r, c] = parseKey(k);
      if (r === from) return cellKey(to, c);
      if (r === to) return cellKey(from, c);
      return k;
    };
    block.cellBg = mapKeys(block.cellBg, swap);
    block.cellAlign = mapKeys(block.cellAlign, swap);
    const ns = {};
    Object.keys(block.spans || {}).forEach(k => { ns[swap(k)] = block.spans[k]; });
    block.spans = ns;
    writeGrid(block, g, g[0].length);
    return true;
  }

  function insertCol(block, at) {
    const g = readGrid(block);
    const cols = g[0].length;
    at = Math.max(0, Math.min(at, cols));
    g.forEach(r => r.splice(at, 0, ''));
    block.cellBg = mapKeys(block.cellBg, k => { const [r, c] = parseKey(k); return c >= at ? cellKey(r, c + 1) : k; });
    block.cellAlign = mapKeys(block.cellAlign, k => { const [r, c] = parseKey(k); return c >= at ? cellKey(r, c + 1) : k; });
    const ns = {};
    Object.keys(block.spans || {}).forEach(k => {
      const [r, c] = parseKey(k);
      const s = block.spans[k];
      let nc = c, ncs = s.cs;
      if (c >= at) nc = c + 1;
      else if (c + s.cs > at) ncs = s.cs + 1;
      ns[cellKey(r, nc)] = { rs: s.rs, cs: ncs };
    });
    block.spans = ns;
    block.colAlign.splice(at, 0, '');
    block.colWidths.splice(at, 0, null);
    writeGrid(block, g, cols + 1);
  }

  function deleteCol(block, at) {
    const g = readGrid(block);
    const cols = g[0].length;
    if (cols <= 1) return false;
    g.forEach(r => r.splice(at, 1));
    block.cellBg = mapKeys(block.cellBg, k => { const [r, c] = parseKey(k); if (c === at) return null; return c > at ? cellKey(r, c - 1) : k; });
    block.cellAlign = mapKeys(block.cellAlign, k => { const [r, c] = parseKey(k); if (c === at) return null; return c > at ? cellKey(r, c - 1) : k; });
    const ns = {};
    Object.keys(block.spans || {}).forEach(k => {
      const [r, c] = parseKey(k);
      const s = block.spans[k];
      if (c === at) return;
      if (c < at && c + s.cs > at) { if (s.cs - 1 >= 1) ns[cellKey(r, c)] = { rs: s.rs, cs: s.cs - 1 }; return; }
      ns[cellKey(r, c > at ? c - 1 : c)] = { rs: s.rs, cs: s.cs };
    });
    block.spans = ns;
    block.colAlign.splice(at, 1);
    block.colWidths.splice(at, 1);
    writeGrid(block, g, cols - 1);
    return true;
  }

  function moveCol(block, from, dir) {
    const g = readGrid(block);
    const cols = g[0].length;
    const to = from + dir;
    if (to < 0 || to >= cols) return false;
    g.forEach(r => { const t = r[from]; r[from] = r[to]; r[to] = t; });
    const swap = k => {
      const [r, c] = parseKey(k);
      if (c === from) return cellKey(r, to);
      if (c === to) return cellKey(r, from);
      return k;
    };
    block.cellBg = mapKeys(block.cellBg, swap);
    block.cellAlign = mapKeys(block.cellAlign, swap);
    const ns = {};
    Object.keys(block.spans || {}).forEach(k => { ns[swap(k)] = block.spans[k]; });
    block.spans = ns;
    const ca = block.colAlign[from]; block.colAlign[from] = block.colAlign[to]; block.colAlign[to] = ca;
    const cw = block.colWidths[from]; block.colWidths[from] = block.colWidths[to]; block.colWidths[to] = cw;
    writeGrid(block, g, cols);
    return true;
  }

  function mergeSelection(block, sel) {
    if (!sel) return { ok: false, msg: '请先选中单元格' };
    const r1 = Math.min(sel.r1, sel.r2), r2 = Math.max(sel.r1, sel.r2);
    const c1 = Math.min(sel.c1, sel.c2), c2 = Math.max(sel.c1, sel.c2);
    if (r1 === r2 && c1 === c2) return { ok: false, msg: '请拖拽或 Shift+点击选中多个单元格后再合并' };
    const g = readGrid(block);
    const rows = g.length, cols = g[0].length;
    if (r1 < 0 || c1 < 0 || r2 >= rows || c2 >= cols) return { ok: false, msg: '选区超出表格范围' };
    const spans = block.spans || {};
    for (const k in spans) {
      const [ar, ac] = parseKey(k);
      const s = spans[k];
      const inter = !(ar + s.rs <= r1 || ar > r2 || ac + s.cs <= c1 || ac > c2);
      if (inter) {
        const inside = ar >= r1 && ar + s.rs <= r2 + 1 && ac >= c1 && ac + s.cs <= c2 + 1;
        if (!inside) return { ok: false, msg: '选区与已有合并单元格交叉' };
      }
    }
    for (const k in spans) {
      const [ar, ac] = parseKey(k);
      const s = spans[k];
      if (ar >= r1 && ar + s.rs <= r2 + 1 && ac >= c1 && ac + s.cs <= c2 + 1) delete spans[k];
    }
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        if (r === r1 && c === c1) continue;
        g[r][c] = '';
        delete block.cellBg[cellKey(r, c)];
        delete block.cellAlign[cellKey(r, c)];
      }
    }
    spans[cellKey(r1, c1)] = { rs: r2 - r1 + 1, cs: c2 - c1 + 1 };
    block.spans = spans;
    writeGrid(block, g, cols);
    return { ok: true, active: { r: r1, c: c1 } };
  }

  function splitCellAt(block, r, c) {
    const sp = findSpanAt(block, r, c);
    if (!sp || (sp.rs <= 1 && sp.cs <= 1)) return { ok: false, msg: '当前单元格未合并' };
    delete block.spans[sp.key];
    return { ok: true, active: { r: sp.ar, c: sp.ac } };
  }

  // ---------------- export ----------------
  function toMarkdown(block) {
    const g = readGrid(block);
    const cols = g[0].length;
    const esc = v => String(v == null ? '' : v).replace(/\|/g, '\\|').replace(/\r\n?/g, '\n').replace(/\n/g, '<br>');
    const lines = [];
    lines.push('| ' + g[0].map(esc).join(' | ') + ' |');
    const aligns = [];
    for (let c = 0; c < cols; c++) {
      const a = (block.colAlign || [])[c];
      aligns.push(a === 'center' ? ':---:' : a === 'right' ? '---:' : a === 'left' ? ':---' : '---');
    }
    lines.push('| ' + aligns.join(' | ') + ' |');
    for (let r = 1; r < g.length; r++) lines.push('| ' + g[r].map(esc).join(' | ') + ' |');
    return lines.join('\n');
  }

  function toTSV(block) {
    const g = readGrid(block);
    const esc = v => {
      let s = String(v == null ? '' : v).replace(/\r\n?/g, '\n');
      if (/[\t\n"]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
      return s;
    };
    return g.map(row => row.map(esc).join('\t')).join('\n');
  }

  // ---------------- paste parsing (SKW.TableParse) ----------------
  function cleanCellMarkdown(s) {
    let t = String(s == null ? '' : s).trim();
    t = t.replace(/<br\s*\/?>/gi, '\n');
    t = t.replace(/\\\|/g, '|');
    t = normalizeMath(t);
    return t;
  }

  function splitMdRow(line) {
    let s = String(line || '').trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
    const cells = [];
    let cur = '', inCode = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '\\' && s[i + 1] === '|') { cur += '|'; i++; continue; }
      if (ch === '`') { inCode = !inCode; cur += ch; continue; }
      if (ch === '|' && !inCode) { cells.push(cur); cur = ''; continue; }
      cur += ch;
    }
    cells.push(cur);
    return cells.map(cleanCellMarkdown);
  }

  function isDelimiterRow(line) {
    if (!line || line.indexOf('-') < 0) return false;
    const t = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    const cells = t.split('|').map(c => c.trim());
    if (!cells.length) return false;
    return cells.every(c => /^:?-+:?$/.test(c));
  }

  function parseMdTableAt(lines, i) {
    if (!lines || !lines[i] || lines[i].indexOf('|') < 0) return null;
    if (!lines[i + 1] || !isDelimiterRow(lines[i + 1])) return null;
    const headers = splitMdRow(lines[i]);
    const delimCells = lines[i + 1].trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
    let colAlign = delimCells.map(c => {
      const l = c.startsWith(':'), r = c.endsWith(':');
      return l && r ? 'center' : l ? 'left' : r ? 'right' : '';
    });
    const rows = [];
    let j = i + 2;
    while (j < lines.length) {
      const l = lines[j];
      if (!l.trim()) break;
      if (l.indexOf('|') < 0) break;
      if (/^\s*```/.test(l)) break;
      rows.push(splitMdRow(l));
      j++;
    }
    const cols = Math.max(1, headers.length, ...rows.map(r => r.length));
    while (headers.length < cols) headers.push('');
    rows.forEach(r => { while (r.length < cols) r.push(''); });
    while (colAlign.length < cols) colAlign.push('');
    const block = { type: 'table', headers, rows, options: { headerRow: true } };
    if (colAlign.some(Boolean)) block.colAlign = colAlign;
    return { block, next: j };
  }

  function parseDelimited(text, delim) {
    const s = String(text || '').replace(/\r\n?/g, '\n');
    const rows = [];
    let row = [], field = '', inQ = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (inQ) {
        if (ch === '"') {
          if (s[i + 1] === '"') { field += '"'; i++; }
          else inQ = false;
        } else field += ch;
      } else if (ch === '"' && field === '') {
        inQ = true;
      } else if (ch === delim) {
        row.push(field); field = '';
      } else if (ch === '\n') {
        row.push(field); rows.push(row); row = []; field = '';
      } else field += ch;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    while (rows.length && rows[rows.length - 1].every(v => !String(v).trim())) rows.pop();
    return rows.map(r => r.map(v => cleanCellMarkdown(v)));
  }

  function detectDelimiter(text) {
    const s = String(text || '').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
    if (!s.trim()) return null;
    const lines = s.split('\n').filter(l => l.trim());
    if (!lines.length) return null;
    // TSV: tabs are a strong signal; single line with tabs still counts
    const tabs = lines.map(l => (l.match(/\t/g) || []).length);
    if (tabs.every(n => n >= 1) && tabs.every(n => n === tabs[0])) return '\t';
    // CSV: require >=2 lines, consistent comma count >=1, no markdown pipes
    if (lines.length >= 2 && lines.every(l => l.indexOf('|') < 0)) {
      const commas = lines.map(l => {
        // count commas outside quotes
        let n = 0, q = false;
        for (const ch of l) {
          if (ch === '"') q = !q;
          else if (ch === ',' && !q) n++;
        }
        return n;
      });
      if (commas[0] >= 1 && commas.every(n => n === commas[0])) return ',';
    }
    return null;
  }

  function parseStandalone(text) {
    const t = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!t) return null;
    const lines = t.split('\n');
    const md = parseMdTableAt(lines, 0);
    if (md && lines.slice(md.next).every(l => !l.trim())) return md.block;
    const delim = detectDelimiter(t);
    if (delim) {
      const rows = parseDelimited(t, delim);
      if (rows.length >= 1 && rows[0].length >= 2) {
        const headers = rows[0];
        const body = rows.slice(1);
        if (!body.length) body.push(new Array(headers.length).fill(''));
        return { type: 'table', headers, rows: body, options: { headerRow: true } };
      }
    }
    return null;
  }

  function looksLikeTable(text, html) {
    if (html && /<table[\s>]/i.test(html)) {
      if (parseHtmlTable(html)) return true;
    }
    const t = String(text || '').replace(/\r\n?/g, '\n');
    if (!t.trim()) return false;
    const lines = t.split('\n');
    for (let i = 0; i < lines.length - 1; i++) {
      if (parseMdTableAt(lines, i)) return true;
    }
    const delim = detectDelimiter(t);
    if (delim) {
      const rows = parseDelimited(t, delim);
      if (rows.length >= 1 && rows[0].length >= 2) return true;
    }
    return false;
  }

  function mdNode(n) {
    if (n.nodeType === 3) return n.nodeValue.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ');
    if (n.nodeType !== 1) return '';
    const tag = n.tagName;
    if (tag === 'BR') return '\n';
    if (tag === 'SCRIPT' || tag === 'STYLE') return '';
    const kids = n => { let s = ''; n.childNodes.forEach(c => { s += mdNode(c); }); return s; };
    if (n.classList && n.classList.contains('math-inline')) {
      const dl = n.getAttribute('data-latex');
      if (dl) return '$' + dl.trim() + '$';
      const ann0 = n.querySelector('annotation');
      if (ann0 && ann0.textContent.trim()) return '$' + ann0.textContent.trim() + '$';
      return kids(n);
    }
    if (n.classList && (n.classList.contains('katex') || n.classList.contains('katex-display'))) {
      const ann = n.querySelector('annotation');
      if (ann && ann.textContent.trim()) return '$' + ann.textContent.trim() + '$';
      const dl = n.getAttribute('data-latex');
      if (dl) return '$' + dl.trim() + '$';
      const kh = n.querySelector('.katex-html') || n;
      const t = kids(kh).trim();
      return t ? '$' + t + '$' : '';
    }
    // 没有 .katex 外壳的剪贴板片段：mathml 给出 LaTeX，katex-html 是同一公式的渲染副本，跳过
    if (n.classList && n.classList.contains('katex-mathml')) {
      const ann = n.querySelector('annotation');
      if (ann && ann.textContent.trim()) return '$' + ann.textContent.trim() + '$';
      return '';
    }
    if (n.classList && n.classList.contains('katex-html')) {
      const p = n.parentElement;
      if (p && p.querySelector(':scope > .katex-mathml')) return '';
      const t = kids(n).trim();
      return t ? '$' + t + '$' : '';
    }
    if (n.classList && (n.classList.contains('mjx-assistive-mml') || n.classList.contains('mjx-math'))) {
      const p = n.parentElement;
      if (n.classList.contains('mjx-math') && p && p.querySelector(':scope > mjx-assistive-mml')) return '';
      if (n.classList.contains('mjx-assistive-mml')) {
        const ann = n.querySelector('annotation');
        if (ann && ann.textContent.trim()) return '$' + ann.textContent.trim() + '$';
        return '';
      }
      const t = kids(n).trim();
      return t ? '$' + t + '$' : '';
    }
    if (tag === 'STRONG' || tag === 'B') { const t = kids(n); return t.trim() ? '**' + t + '**' : t; }
    if (tag === 'EM' || tag === 'I') { const t = kids(n); return t.trim() ? '*' + t + '*' : t; }
    if (tag === 'CODE') { const t = kids(n); return t ? '`' + t + '`' : ''; }
    if (tag === 'P' || tag === 'DIV' || tag === 'LI' || tag === 'BLOCKQUOTE') {
      const t = kids(n);
      return t && !/\n$/.test(t) ? t + '\n' : t;
    }
    if (n.style && n.style.fontWeight) {
      const fw = n.style.fontWeight;
      if (fw === 'bold' || Number(fw) >= 600) {
        const t = kids(n);
        return t.trim() ? '**' + t + '**' : t;
      }
    }
    return kids(n);
  }

  function htmlCellToMd(el) {
    let out = mdNode(el);
    out = out.replace(/\u00a0/g, ' ')
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map(l => l.replace(/[ \t]{2,}/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    out = normalizeMath(out);
    return out;
  }

  function tableElToGrid(el) {
    const allTr = Array.from(el.querySelectorAll('tr')).filter(tr => tr.closest('table') === el);
    if (!allTr.length) return null;
    const occ = [];
    const placed = [];
    let maxC = 0;
    allTr.forEach((tr, ri) => {
      occ[ri] = occ[ri] || [];
      let ci = 0;
      const cells = Array.from(tr.children).filter(td => td.tagName === 'TD' || td.tagName === 'TH');
      cells.forEach(td => {
        while (occ[ri][ci]) ci++;
        let cs = parseInt(td.getAttribute('colspan') || '1', 10);
        let rs = parseInt(td.getAttribute('rowspan') || '1', 10);
        if (!cs || cs < 1 || cs > 50) cs = 1;
        if (!rs || rs < 1 || rs > 200) rs = 1;
        placed.push({ r: ri, c: ci, rs, cs, tag: td.tagName, el: td });
        for (let r = ri; r < ri + rs; r++) {
          occ[r] = occ[r] || [];
          for (let c = ci; c < ci + cs; c++) occ[r][c] = true;
        }
        ci += cs;
        maxC = Math.max(maxC, ci);
      });
    });
    if (!maxC) return null;
    const nRows = allTr.length;
    const grid = [];
    for (let r = 0; r < nRows; r++) grid.push(new Array(maxC).fill(''));
    const spans = {};
    let headerCol = false;
    placed.forEach(p => {
      grid[p.r][p.c] = htmlCellToMd(p.el);
      const rs = Math.min(p.rs, nRows - p.r), cs = Math.min(p.cs, maxC - p.c);
      if (rs > 1 || cs > 1) spans[cellKey(p.r, p.c)] = { rs, cs };
      if (p.c === 0 && p.r > 0 && p.tag === 'TH') headerCol = true;
    });
    return { grid, spans, headerRow: true, headerCol };
  }

  function parseHtmlTable(html) {
    if (!html || typeof DOMParser === 'undefined') return null;
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const tables = Array.from(doc.querySelectorAll('table'));
      for (const t of tables) {
        const res = tableElToGrid(t);
        if (res && res.grid.length && res.grid[0].length) return res;
      }
    } catch (e) { /* ignore */ }
    return null;
  }

  function blockFromTableEl(el) {
    const res = tableElToGrid(el);
    if (!res) return null;
    const grid = res.grid;
    const cols = grid[0].length;
    const headers = grid[0].slice();
    const rows = grid.slice(1);
    if (!rows.length) rows.push(new Array(cols).fill(''));
    const block = { type: 'table', headers, rows, options: { headerRow: true, headerCol: !!res.headerCol } };
    if (Object.keys(res.spans).length) block.spans = res.spans;
    // headerCol cells (c===0, r>0) should keep text; th styling handled via options.headerCol
    return block;
  }

  function parseAnyRows(text, html) {
    if (html && /<table[\s>]/i.test(html)) {
      const res = parseHtmlTable(html);
      if (res) return { rows: res.grid, spans: res.spans };
    }
    const t = String(text || '').replace(/\r\n?/g, '\n');
    if (!t.trim()) return null;
    const lines = t.split('\n');
    for (let i = 0; i < lines.length - 1; i++) {
      const md = parseMdTableAt(lines, i);
      if (md) {
        const b = md.block;
        return { rows: [b.headers].concat(b.rows), colAlign: b.colAlign };
      }
    }
    const delim = detectDelimiter(t);
    if (delim) {
      const rows = parseDelimited(t, delim);
      if (rows.length && rows[0].length >= 2) return { rows };
    }
    return null;
  }

  const TableParse = {
    splitMdRow,
    parseMdTableAt,
    parseDelimited,
    detectDelimiter,
    parseStandalone,
    looksLikeTable,
    parseHtmlTable,
    blockFromTableEl,
    parseAnyRows,
    htmlCellToMd
  };

  // ---------------- table block renderer ----------------
  function buildMenuHtml() {
    const sw = HIGHLIGHTS.map(([id, color]) =>
      '<button type="button" class="tbl-swatch" data-act="bg-' + id + '" title="' + id + '" style="background-color:' + color + '"></button>'
    ).join('');
    return '' +
      '<div class="tbl-menu-sec"><div class="tbl-menu-t">行 / 列（作用于当前单元格）</div><div class="tbl-btn-grid">' +
      '<button type="button" data-act="row-above">↑ 插入行</button>' +
      '<button type="button" data-act="row-below">↓ 插入行</button>' +
      '<button type="button" data-act="row-del" class="danger">删除行</button>' +
      '<button type="button" data-act="row-up">行上移</button>' +
      '<button type="button" data-act="row-down">行下移</button>' +
      '<button type="button" data-act="col-left">← 插入列</button>' +
      '<button type="button" data-act="col-right">→ 插入列</button>' +
      '<button type="button" data-act="col-del" class="danger">删除列</button>' +
      '<button type="button" data-act="col-up">列左移</button>' +
      '<button type="button" data-act="col-down">列右移</button>' +
      '</div></div>' +
      '<div class="tbl-menu-sec"><div class="tbl-menu-t">合并 / 拆分</div><div class="tbl-btn-grid">' +
      '<button type="button" data-act="merge">合并选中</button>' +
      '<button type="button" data-act="split-cell">拆分单元格</button>' +
      '<button type="button" data-act="split-row">按行拆表</button>' +
      '<button type="button" data-act="split-col">按列拆表</button>' +
      '</div></div>' +
      '<div class="tbl-menu-sec"><div class="tbl-menu-t">表头 / 对齐</div><div class="tbl-btn-grid">' +
      '<button type="button" data-act="toggle-header-row">首行表头</button>' +
      '<button type="button" data-act="toggle-header-col">首列表头</button>' +
      '<button type="button" data-act="align-left">左对齐</button>' +
      '<button type="button" data-act="align-center">居中</button>' +
      '<button type="button" data-act="align-right">右对齐</button>' +
      '</div></div>' +
      '<div class="tbl-menu-sec"><div class="tbl-menu-t">单元格高亮</div><div class="tbl-swatches">' + sw +
      '<button type="button" data-act="bg-clear" class="tbl-swatch-clear">清除</button>' +
      '</div></div>' +
      '<div class="tbl-menu-sec"><div class="tbl-menu-t">样式</div><div class="tbl-btn-grid">' +
      '<button type="button" data-act="borders-grid">网格边框</button>' +
      '<button type="button" data-act="borders-rows">横线边框</button>' +
      '<button type="button" data-act="borders-none">无边框</button>' +
      '<button type="button" data-act="toggle-zebra">斑马纹</button>' +
      '<button type="button" data-act="toggle-wrap">自动换行</button>' +
      '<button type="button" data-act="density-compact">紧凑</button>' +
      '<button type="button" data-act="density-comfortable">舒适</button>' +
      '<button type="button" data-act="reset-widths">重置列宽</button>' +
      '</div></div>' +
      '<div class="tbl-menu-sec"><div class="tbl-menu-t">复制 / 导出</div><div class="tbl-btn-grid">' +
      '<button type="button" data-act="copy-md">复制 Markdown</button>' +
      '<button type="button" data-act="copy-tsv">复制 TSV</button>' +
      '</div></div>' +
      '<div class="tbl-menu-hint">单元格内：Tab / Enter 移动 · Shift+Enter 换行 · 拖拽或 Shift+点击选格 · 富文本支持 **粗体** `代码` $公式$ 与 &gt; 引用</div>';
  }

  function TableBlockRender(block, ctx) {
    opts(block);
    if (!Array.isArray(block.headers)) block.headers = [];
    if (!Array.isArray(block.rows)) block.rows = [];

    const state = { active: null, sel: null };
    let rebuilding = false;
    let tableEl = null;

    const wrapper = document.createElement('div');
    wrapper.className = 'tbl-wrap';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'tbl-menu-btn';
    trigger.title = '表格操作';
    trigger.setAttribute('aria-expanded', 'false');
    trigger.textContent = '▦ 表格 ▾';

    const menu = document.createElement('div');
    menu.className = 'tbl-menu';
    menu.hidden = true;
    menu.innerHTML = buildMenuHtml();

    const scroll = document.createElement('div');
    scroll.className = 'tbl-scroll';

    wrapper.append(trigger, menu, scroll);

    function schedule() { if (ctx && ctx.schedule) ctx.schedule(); else if (SKW.app && SKW.app.persist) SKW.app.persist(); }

    function activeCell() {
      if (state.active) return state.active;
      const g = readGrid(block);
      return { r: 0, c: 0 };
    }

    function findCellEl(r, c) {
      if (!tableEl) return null;
      return tableEl.querySelector('.tbl-cell[data-r="' + r + '"][data-c="' + c + '"]');
    }

    function cellFromEvent(e) {
      const t = e.target;
      if (!t || !t.closest) return null;
      return t.closest('.tbl-cell');
    }

    function paintSelection() {
      if (!tableEl) return;
      tableEl.querySelectorAll('.tbl-cell.tbl-sel').forEach(el => el.classList.remove('tbl-sel'));
      const sel = state.sel;
      if (!sel) return;
      const r1 = Math.min(sel.r1, sel.r2), r2 = Math.max(sel.r1, sel.r2);
      const c1 = Math.min(sel.c1, sel.c2), c2 = Math.max(sel.c1, sel.c2);
      if (r1 === r2 && c1 === c2) return;
      tableEl.querySelectorAll('.tbl-cell').forEach(el => {
        const r = Number(el.dataset.r), c = Number(el.dataset.c);
        if (r >= r1 && r <= r2 && c >= c1 && c <= c2) el.classList.add('tbl-sel');
      });
    }

    function buildTable() {
      const o = opts(block);
      const grid = readGrid(block);
      const rows = grid.length, cols = grid[0].length;
      const spans = block.spans || {};
      const covered = new Set();
      const anchorSpan = {};
      Object.keys(spans).forEach(k => {
        const [ar, ac] = parseKey(k);
        const s = spans[k];
        if (ar < 0 || ac < 0 || ar >= rows || ac >= cols || !s) return;
        const rs = Math.max(1, Math.min(s.rs || 1, rows - ar));
        const cs = Math.max(1, Math.min(s.cs || 1, cols - ac));
        anchorSpan[cellKey(ar, ac)] = { rs, cs };
        for (let r = ar; r < ar + rs; r++) for (let c = ac; c < ac + cs; c++) {
          if (!(r === ar && c === ac)) covered.add(cellKey(r, c));
        }
      });

      const table = document.createElement('table');
      table.className = 'tbl-table tb-' + o.borders + ' density-' + o.density +
        (o.zebra ? ' zebra' : '') + (o.wrap ? ' wrap-on' : ' wrap-off');

      const cg = document.createElement('colgroup');
      let specified = 0, sumSpecified = 0;
      for (let c = 0; c < cols; c++) {
        const col = document.createElement('col');
        const w = Number(block.colWidths && block.colWidths[c]);
        if (w > 0) { col.style.width = w + 'px'; specified++; sumSpecified += w; }
        cg.appendChild(col);
      }
      table.appendChild(cg);
      if (specified > 0) {
        table.style.tableLayout = 'fixed';
        const minW = sumSpecified + (cols - specified) * 120;
        table.style.width = 'max(100%, ' + minW + 'px)';
        table.dataset.hasWidths = '1';
      }

      const makeRow = r => {
        const tr = document.createElement('tr');
        if (o.headerRow && r === 0) tr.className = 'tbl-head-row';
        for (let c = 0; c < cols; c++) {
          const key = cellKey(r, c);
          if (covered.has(key)) continue;
          const isHeadRow = o.headerRow && r === 0;
          const isHeadCol = o.headerCol && c === 0;
          const cell = document.createElement((isHeadRow || isHeadCol) ? 'th' : 'td');
          cell.className = 'tbl-cell' + ((isHeadRow || isHeadCol) ? ' tbl-head' : '') + (isHeadCol ? ' tbl-firstcol' : '');
          cell.dataset.r = String(r);
          cell.dataset.c = String(c);
          cell.contentEditable = 'true';
          cell.spellcheck = false;
          const sp = anchorSpan[key];
          if (sp) {
            if (sp.rs > 1) cell.rowSpan = sp.rs;
            if (sp.cs > 1) cell.colSpan = sp.cs;
          }
          const align = (block.cellAlign && block.cellAlign[key]) || (block.colAlign && block.colAlign[c]) || '';
          if (align) cell.style.textAlign = align;
          const bg = block.cellBg && block.cellBg[key];
          if (bg) { cell.style.backgroundColor = bg; cell.classList.add('has-bg'); }
          renderCellRich(cell, grid[r][c]);
          if (r === 0) {
            const h = document.createElement('span');
            h.className = 'tbl-col-resize';
            h.dataset.c = String(c);
            h.title = '拖拽调整列宽';
            cell.appendChild(h);
          }
          tr.appendChild(cell);
        }
        return tr;
      };

      if (o.headerRow) {
        const thead = document.createElement('thead');
        thead.appendChild(makeRow(0));
        table.appendChild(thead);
        const tbody = document.createElement('tbody');
        for (let r = 1; r < rows; r++) tbody.appendChild(makeRow(r));
        table.appendChild(tbody);
      } else {
        const tbody = document.createElement('tbody');
        for (let r = 0; r < rows; r++) tbody.appendChild(makeRow(r));
        table.appendChild(tbody);
      }
      return table;
    }

    function focusCell(r, c, atEnd) {
      if (!tableEl) return;
      const g = readGrid(block);
      const rows = g.length, cols = g[0].length;
      r = U.clamp(r, 0, rows - 1);
      c = U.clamp(c, 0, cols - 1);
      // covered by a span → move to its anchor
      const sp = findSpanAt(block, r, c);
      if (sp && !sp.anchor) { r = sp.ar; c = sp.ac; }
      let el = findCellEl(r, c);
      if (!el) {
        // scan for nearest rendered anchor cell
        el = tableEl.querySelector('.tbl-cell');
        if (!el) return;
      }
      el.focus();
      if (atEnd !== false) {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        const sel = window.getSelection();
        if (sel) { sel.removeAllRanges(); sel.addRange(range); }
      }
    }

    function updateMenu() {
      const o = opts(block);
      const a = activeCell();
      const align = (block.cellAlign && block.cellAlign[cellKey(a.r, a.c)]) || (block.colAlign && block.colAlign[a.c]) || '';
      const setOn = (act, on) => {
        const b = menu.querySelector('[data-act="' + act + '"]');
        if (b) b.classList.toggle('on', !!on);
      };
      setOn('toggle-header-row', o.headerRow);
      setOn('toggle-header-col', o.headerCol);
      setOn('toggle-zebra', o.zebra);
      setOn('toggle-wrap', o.wrap);
      setOn('density-compact', o.density === 'compact');
      setOn('density-comfortable', o.density !== 'compact');
      setOn('borders-grid', o.borders === 'grid');
      setOn('borders-rows', o.borders === 'rows');
      setOn('borders-none', o.borders === 'none');
      setOn('align-left', align === 'left');
      setOn('align-center', align === 'center');
      setOn('align-right', align === 'right');
    }

    function positionMenu() {
      if (menu.hidden) return;
      menu.style.top = ''; menu.style.bottom = ''; menu.style.maxHeight = '';
      const container = wrapper.closest('.doc-blocks');
      if (!container) return;
      const cr = container.getBoundingClientRect();
      const wr = wrapper.getBoundingClientRect();
      const spaceBelow = cr.bottom - wr.top - 34;
      const spaceAbove = wr.bottom - cr.top - 34;
      if (spaceBelow >= 260 || spaceBelow >= spaceAbove) {
        menu.style.top = '30px';
        menu.style.maxHeight = Math.max(160, Math.min(470, spaceBelow)) + 'px';
      } else {
        menu.style.top = 'auto';
        menu.style.bottom = '30px';
        menu.style.maxHeight = Math.max(160, Math.min(470, spaceAbove)) + 'px';
      }
    }

    function toggleMenu(open) {
      const next = typeof open === 'boolean' ? open : menu.hidden;
      menu.hidden = !next;
      trigger.setAttribute('aria-expanded', next ? 'true' : 'false');
      wrapper.classList.toggle('menu-open', next);
      if (next) { updateMenu(); positionMenu(); }
    }

    function rebuild(opt) {
      rebuilding = true;
      const active = state.active;
      const g = readGrid(block);
      const rows = g.length, cols = g[0].length;
      if (state.active) {
        state.active = { r: U.clamp(state.active.r, 0, rows - 1), c: U.clamp(state.active.c, 0, cols - 1) };
      }
      if (state.sel) {
        state.sel = {
          r1: U.clamp(state.sel.r1, 0, rows - 1), c1: U.clamp(state.sel.c1, 0, cols - 1),
          r2: U.clamp(state.sel.r2, 0, rows - 1), c2: U.clamp(state.sel.c2, 0, cols - 1)
        };
      }
      tableEl = buildTable();
      scroll.replaceChildren(tableEl);
      rebuilding = false;
      paintSelection();
      if (opt && opt.focus) focusCell(state.active ? state.active.r : 0, state.active ? state.active.c : 0, true);
      else if (active && document.activeElement && wrapper.contains(document.activeElement)) {
        focusCell(state.active ? state.active.r : 0, state.active ? state.active.c : 0, true);
      }
    }

    // ---- column resize ----
    let resize = null;
    function measureColWidths() {
      const g = readGrid(block);
      const cols = g[0].length;
      const out = new Array(cols).fill(0);
      if (!tableEl) return out;
      tableEl.querySelectorAll('.tbl-cell').forEach(el => {
        const c = Number(el.dataset.c);
        if (out[c]) return;
        const w = el.getBoundingClientRect().width;
        if (w > 0) out[c] = w;
      });
      for (let c = 0; c < cols; c++) if (!out[c]) out[c] = 120;
      return out;
    }

    function startResize(e, handle) {
      e.preventDefault();
      e.stopPropagation();
      const c = Number(handle.dataset.c);
      const widths = measureColWidths().map(w => Math.round(w));
      const startX = e.clientX;
      const startW = widths[c] || 120;
      block.colWidths = widths.map((w, i) => i === c ? startW : w);
      wrapper.classList.add('resizing');
      resize = { c, startX, startW };
      // apply fixed layout immediately for smooth drag
      if (tableEl) {
        tableEl.style.tableLayout = 'fixed';
        const sum = block.colWidths.reduce((a, b) => a + b, 0);
        tableEl.style.width = 'max(100%, ' + sum + 'px)';
        tableEl.querySelectorAll('colgroup col').forEach((col, i) => { col.style.width = block.colWidths[i] + 'px'; });
      }
    }

    function onWindowMove(e) {
      if (!resize) return;
      e.preventDefault();
      const w = U.clamp(Math.round(resize.startW + (e.clientX - resize.startX)), 36, 900);
      block.colWidths[resize.c] = w;
      if (tableEl) {
        const col = tableEl.querySelectorAll('colgroup col')[resize.c];
        if (col) col.style.width = w + 'px';
        const sum = block.colWidths.reduce((a, b) => a + (b || 0), 0);
        tableEl.style.width = 'max(100%, ' + sum + 'px)';
      }
    }

    function onWindowUp() {
      if (!resize) return;
      resize = null;
      wrapper.classList.remove('resizing');
      schedule();
    }

    // ---- range selection drag ----
    let drag = null;
    let suppressClick = false;

    function setSel(anchor, focus) {
      state.sel = { r1: anchor.r, c1: anchor.c, r2: focus.r, c2: focus.c };
      paintSelection();
    }

    function onPointerMove(e) {
      if (!drag) return;
      const t = document.elementFromPoint(e.clientX, e.clientY);
      const cell = t && t.closest ? t.closest('.tbl-cell') : null;
      if (!cell || !tableEl || !tableEl.contains(cell)) return;
      const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
      if (r !== drag.r || c !== drag.c) {
        if (!drag.moved) { drag.moved = true; wrapper.classList.add('tbl-dragging'); }
        e.preventDefault();
        setSel({ r: drag.r, c: drag.c }, { r, c });
      }
    }

    function onPointerUp(e) {
      if (resize) { onWindowUp(); return; }
      if (!drag) return;
      const d = drag;
      drag = null;
      wrapper.classList.remove('tbl-dragging');
      if (d.moved) {
        suppressClick = true;
        const sel = window.getSelection();
        if (sel) sel.removeAllRanges();
        setTimeout(() => { suppressClick = false; }, 0);
      }
    }

    // ---- paste into cells ----
    function insertPlainTextInCell(text) {
      const s = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
      if (!s) return;
      let ok = false;
      try { ok = document.execCommand('insertText', false, s); } catch (e) { ok = false; }
      if (!ok) {
        const sel = window.getSelection();
        if (sel && sel.rangeCount) {
          const range = sel.getRangeAt(0);
          range.deleteContents();
          const node = document.createTextNode(s);
          range.insertNode(node);
          range.setStartAfter(node);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
    }

    function fillCellsFromRows(pastedRows, spansRel, startR, startC) {
      if (!pastedRows || !pastedRows.length) return;
      const o = opts(block);
      const g = readGrid(block);
      const needRows = startR + pastedRows.length;
      const maxColsInPaste = Math.max(...pastedRows.map(r => r.length));
      const needCols = startC + maxColsInPaste;
      while (g.length < needRows) g.push(new Array(g[0].length).fill(''));
      if (needCols > g[0].length) {
        const extra = needCols - g[0].length;
        g.forEach(r => { for (let i = 0; i < extra; i++) r.push(''); });
        for (let i = 0; i < extra; i++) { block.colAlign.push(''); block.colWidths.push(null); }
      }
      const rowsNow = g.length, colsNow = g[0].length;
      // drop spans intersecting paste target
      const ns = {};
      Object.keys(block.spans || {}).forEach(k => {
        const [ar, ac] = parseKey(k);
        const s = block.spans[k];
        const inter = !(ar + s.rs <= startR || ar >= needRows || ac + s.cs <= startC || ac >= needCols);
        if (!inter) ns[k] = s;
      });
      // apply spans from clipboard grid (relative)
      if (spansRel) {
        Object.keys(spansRel).forEach(k => {
          const [r, c] = parseKey(k);
          const s = spansRel[k];
          if (r < pastedRows.length && c < maxColsInPaste) {
            ns[cellKey(startR + r, startC + c)] = { rs: s.rs, cs: s.cs };
          }
        });
      }
      block.spans = ns;
      pastedRows.forEach((row, ri) => {
        const r = startR + ri;
        for (let ci = 0; ci < row.length; ci++) {
          const c = startC + ci;
          if (r < rowsNow && c < colsNow) g[r][c] = row[ci] == null ? '' : String(row[ci]);
        }
      });
      writeGrid(block, g, Math.max(colsNow, needCols));
      state.sel = { r1: startR, c1: startC, r2: startR + pastedRows.length - 1, c2: startC + maxColsInPaste - 1 };
      state.active = { r: startR, c: startC };
      rebuild();
      schedule();
      focusCell(startR, startC, false);
    }

    // ---- split table into two blocks ----
    function splitTable(mode) {
      const node = ctx && ctx.getNode ? ctx.getNode() : (SKW.Doc && SKW.Doc.getNode ? SKW.Doc.getNode() : null);
      if (!node) return { ok: false, msg: '当前没有打开的文档' };
      const idx = node.doc_blocks.indexOf(block);
      if (idx < 0) return { ok: false, msg: '找不到表格块' };
      const o = opts(block);
      const g = readGrid(block);
      const rows = g.length, cols = g[0].length;
      const a = activeCell();
      const baseOpts = JSON.parse(JSON.stringify(o));
      const mk = (field) => Object.assign({ type: 'table', headers: [], rows: [], options: JSON.parse(JSON.stringify(baseOpts)) }, field);

      if (mode === 'row') {
        const rSplit = a.r;
        const minStart = o.headerRow ? 2 : 1;
        if (rSplit < minStart || rSplit > rows - 1) {
          return { ok: false, msg: o.headerRow ? '请在表体第 2 行及以后选中一行再按行拆表' : '请在表体第 2 行及以后选中一行再按行拆表' };
        }
        const aGrid = g.slice(0, rSplit);
        const bGrid = o.headerRow ? [g[0].slice()].concat(g.slice(rSplit)) : g.slice(rSplit);
        const mapRowA = r => r;
        const mapRowB = r => o.headerRow ? (r === 0 ? 0 : r - rSplit + 1) : r - rSplit;
        const subset = (mapFn, maxRows, keepRow) => {
          const mBg = {}, mAl = {}, mSp = {};
          Object.keys(block.cellBg).forEach(k => {
            const [r, c] = parseKey(k);
            if (!keepRow(r)) return;
            const nr = mapFn(r);
            if (nr >= 0 && nr < maxRows) mBg[cellKey(nr, c)] = block.cellBg[k];
          });
          Object.keys(block.cellAlign).forEach(k => {
            const [r, c] = parseKey(k);
            if (!keepRow(r)) return;
            const nr = mapFn(r);
            if (nr >= 0 && nr < maxRows) mAl[cellKey(nr, c)] = block.cellAlign[k];
          });
          Object.keys(block.spans).forEach(k => {
            const [r, c] = parseKey(k);
            const s = block.spans[k];
            if (!keepRow(r) || !keepRow(r + s.rs - 1)) return;
            const nr = mapFn(r);
            if (nr >= 0 && nr + s.rs <= maxRows) mSp[cellKey(nr, c)] = { rs: s.rs, cs: s.cs };
          });
          return { cellBg: mBg, cellAlign: mAl, spans: mSp };
        };
        const aMeta = subset(mapRowA, aGrid.length, r => r < rSplit);
        const bMeta = subset(mapRowB, bGrid.length, r => o.headerRow ? (r === 0 || r >= rSplit) : r >= rSplit);
        const aField = { headers: aGrid[0].slice(), rows: aGrid.slice(1), colAlign: (block.colAlign || []).slice(), colWidths: (block.colWidths || []).slice() };
        const bField = {
          headers: o.headerRow ? bGrid[0].slice() : [],
          rows: o.headerRow ? bGrid.slice(1) : bGrid,
          colAlign: (block.colAlign || []).slice(),
          colWidths: (block.colWidths || []).slice()
        };
        const blockB = mk(Object.assign({}, bField, bMeta));
        blockB.id = U.uid('b');
        writeGrid(block, aGrid, cols);
        Object.assign(block, aField, aMeta);
        writeGrid(block, aGrid, cols);
        node.doc_blocks.splice(idx + 1, 0, blockB);
        if (SKW.Doc && SKW.Doc.render) SKW.Doc.render();
        if (SKW.app && SKW.app.persist) SKW.app.persist();
        if (SKW.Canvas && SKW.Canvas.renderAll) SKW.Canvas.renderAll();
        return { ok: true, msg: '已按行拆分为两个表格块' };
      }

      if (mode === 'col') {
        const cSplit = a.c;
        if (cSplit < 1 || cSplit > cols - 1) return { ok: false, msg: '请在中间列选中一个单元格再按列拆表（首列/末列无法拆）' };
        const aGrid = g.map(row => row.slice(0, cSplit));
        const bGrid = g.map(row => row.slice(cSplit));
        const subsetCols = (mapFn, maxCols, keep) => {
          const mBg = {}, mAl = {}, mSp = {};
          Object.keys(block.cellBg).forEach(k => {
            const [r, c] = parseKey(k);
            if (!keep(c)) return;
            const nc = mapFn(c);
            if (nc >= 0 && nc < maxCols) mBg[cellKey(r, nc)] = block.cellBg[k];
          });
          Object.keys(block.cellAlign).forEach(k => {
            const [r, c] = parseKey(k);
            if (!keep(c)) return;
            const nc = mapFn(c);
            if (nc >= 0 && nc < maxCols) mAl[cellKey(r, nc)] = block.cellAlign[k];
          });
          Object.keys(block.spans).forEach(k => {
            const [r, c] = parseKey(k);
            const s = block.spans[k];
            if (!keep(c) || !keep(c + s.cs - 1)) return;
            const nc = mapFn(c);
            if (nc >= 0 && nc + s.cs <= maxCols) mSp[cellKey(r, nc)] = { rs: s.rs, cs: s.cs };
          });
          return { cellBg: mBg, cellAlign: mAl, spans: mSp };
        };
        const aMeta = subsetCols(c => c, cSplit, c => c < cSplit);
        const bMeta = subsetCols(c => c - cSplit, cols - cSplit, c => c >= cSplit);
        const aField = {
          headers: aGrid[0].slice(), rows: aGrid.slice(1),
          colAlign: (block.colAlign || []).slice(0, cSplit),
          colWidths: (block.colWidths || []).slice(0, cSplit)
        };
        const bField = {
          headers: bGrid[0].slice(), rows: bGrid.slice(1),
          colAlign: (block.colAlign || []).slice(cSplit),
          colWidths: (block.colWidths || []).slice(cSplit)
        };
        const blockB = mk(Object.assign({}, bField, bMeta));
        blockB.id = U.uid('b');
        writeGrid(block, aGrid, cSplit);
        Object.assign(block, aField, aMeta);
        writeGrid(block, aGrid, cSplit);
        node.doc_blocks.splice(idx + 1, 0, blockB);
        if (SKW.Doc && SKW.Doc.render) SKW.Doc.render();
        if (SKW.app && SKW.app.persist) SKW.app.persist();
        if (SKW.Canvas && SKW.Canvas.renderAll) SKW.Canvas.renderAll();
        return { ok: true, msg: '已按列拆分为两个表格块' };
      }
      return { ok: false, msg: '未知拆分方式' };
    }

    // ---- menu actions ----
    function runAction(act) {
      const a = activeCell();
      const o = opts(block);
      const sel = state.sel;
      if (act === 'row-above') { insertRow(block, a.r); rebuild({ focus: true }); schedule(); }
      else if (act === 'row-below') { insertRow(block, a.r + 1); state.active = { r: a.r + 1, c: a.c }; rebuild({ focus: true }); schedule(); }
      else if (act === 'row-del') {
        const g = readGrid(block);
        if (g.length <= 1) { toast('至少保留一行（已清空内容）'); }
        deleteRow(block, a.r);
        state.active = { r: Math.min(a.r, readGrid(block).length - 1), c: a.c };
        rebuild({ focus: true }); schedule();
      }
      else if (act === 'row-up') { if (!moveRow(block, a.r, -1)) { toast('已在最上方'); return; } state.active = { r: a.r - 1, c: a.c }; rebuild({ focus: true }); schedule(); }
      else if (act === 'row-down') { if (!moveRow(block, a.r, 1)) { toast('已在最下方'); return; } state.active = { r: a.r + 1, c: a.c }; rebuild({ focus: true }); schedule(); }
      else if (act === 'col-left') { insertCol(block, a.c); rebuild({ focus: true }); schedule(); }
      else if (act === 'col-right') { insertCol(block, a.c + 1); state.active = { r: a.r, c: a.c + 1 }; rebuild({ focus: true }); schedule(); }
      else if (act === 'col-del') { if (!deleteCol(block, a.c)) { toast('至少保留一列'); return; } state.active = { r: a.r, c: Math.min(a.c, readGrid(block)[0].length - 1) }; rebuild({ focus: true }); schedule(); }
      else if (act === 'col-up') { if (!moveCol(block, a.c, -1)) { toast('已在最左侧'); return; } state.active = { r: a.r, c: a.c - 1 }; rebuild({ focus: true }); schedule(); }
      else if (act === 'col-down') { if (!moveCol(block, a.c, 1)) { toast('已在最右侧'); return; } state.active = { r: a.r, c: a.c + 1 }; rebuild({ focus: true }); schedule(); }
      else if (act === 'merge') {
        const res = mergeSelection(block, sel || { r1: a.r, c1: a.c, r2: a.r, c2: a.c });
        if (!res.ok) { toast(res.msg); return; }
        state.active = res.active; state.sel = { r1: res.active.r, c1: res.active.c, r2: res.active.r, c2: res.active.c };
        rebuild({ focus: true }); schedule();
      }
      else if (act === 'split-cell') {
        const res = splitCellAt(block, a.r, a.c);
        if (!res.ok) { toast(res.msg); return; }
        state.active = res.active; rebuild({ focus: true }); schedule();
      }
      else if (act === 'split-row' || act === 'split-col') {
        const res = splitTable(act === 'split-row' ? 'row' : 'col');
        if (!res.ok) { toast(res.msg); return; }
        toast(res.msg);
        return;
      }
      else if (act === 'toggle-header-row') {
        const g = readGrid(block);
        const cols = g[0].length;
        if (o.headerRow) {
          // 首行变为普通行：headers 并入 rows[0]
          o.headerRow = false;
          block.rows = g.map(r => r.slice());
          block.headers = [];
          cleanMeta(block, g.length, cols);
        } else {
          o.headerRow = true;
          block.headers = (g[0] || new Array(cols).fill('')).slice();
          block.rows = g.slice(1).map(r => r.slice());
          cleanMeta(block, g.length, cols);
        }
        rebuild(); schedule();
      }
      else if (act === 'toggle-header-col') {
        o.headerCol = !o.headerCol;
        rebuild(); schedule();
      }
      else if (act === 'align-left' || act === 'align-center' || act === 'align-right') {
        const val = act.slice(6);
        const selB = sel || { r1: a.r, c1: a.c, r2: a.r, c2: a.c };
        const r1 = Math.min(selB.r1, selB.r2), r2 = Math.max(selB.r1, selB.r2);
        const c1 = Math.min(selB.c1, selB.c2), c2 = Math.max(selB.c1, selB.c2);
        for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) block.cellAlign[cellKey(r, c)] = val;
        rebuild(); schedule();
      }
      else if (act.startsWith('bg-')) {
        const id = act.slice(3);
        const selB = sel || { r1: a.r, c1: a.c, r2: a.r, c2: a.c };
        const r1 = Math.min(selB.r1, selB.r2), r2 = Math.max(selB.r1, selB.r2);
        const c1 = Math.min(selB.c1, selB.c2), c2 = Math.max(selB.c1, selB.c2);
        if (id === 'clear') {
          for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) delete block.cellBg[cellKey(r, c)];
        } else {
          const found = HIGHLIGHTS.find(h => h[0] === id);
          if (!found) return;
          for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) block.cellBg[cellKey(r, c)] = found[1];
        }
        rebuild(); schedule();
      }
      else if (act === 'borders-grid') { o.borders = 'grid'; rebuild(); schedule(); }
      else if (act === 'borders-rows') { o.borders = 'rows'; rebuild(); schedule(); }
      else if (act === 'borders-none') { o.borders = 'none'; rebuild(); schedule(); }
      else if (act === 'toggle-zebra') { o.zebra = !o.zebra; rebuild(); schedule(); }
      else if (act === 'toggle-wrap') { o.wrap = !o.wrap; rebuild(); schedule(); }
      else if (act === 'density-compact') { o.density = 'compact'; rebuild(); schedule(); }
      else if (act === 'density-comfortable') { o.density = 'comfortable'; rebuild(); schedule(); }
      else if (act === 'reset-widths') {
        block.colWidths = new Array(readGrid(block)[0].length).fill(null);
        rebuild(); schedule();
      }
      else if (act === 'copy-md' || act === 'copy-tsv') {
        const text = act === 'copy-md' ? toMarkdown(block) : toTSV(block);
        if (SKW.app && SKW.app.writeClipboard) {
          SKW.app.writeClipboard(text).then(ok => toast(ok ? (act === 'copy-md' ? '已复制为 Markdown 表格' : '已复制为 TSV（可直接粘贴进 Excel）') : '复制失败：浏览器未允许剪贴板'));
        }
        toggleMenu(false);
        return;
      }
      else return;
      updateMenu();
    }

    // ---- event listeners (delegated on wrapper) ----
    wrapper.addEventListener('click', e => {
      const btn = e.target.closest && e.target.closest('.tbl-col-resize');
      if (btn) return;
      const cell = cellFromEvent(e);
      if (cell && suppressClick) { e.preventDefault(); return; }
    });

    wrapper.addEventListener('pointerdown', e => {
      if (e.button && e.button !== 0) return;
      const handle = e.target.closest && e.target.closest('.tbl-col-resize');
      if (handle) { startResize(e, handle); return; }
      if (e.target.closest && e.target.closest('.tbl-menu-btn')) return;
      if (e.target.closest && e.target.closest('.tbl-menu')) return;
      const cell = cellFromEvent(e);
      if (!cell) return;
      const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
      if (e.shiftKey) {
        e.preventDefault();
        const anchor = state.sel ? { r: state.sel.r1, c: state.sel.c1 } : { r: state.active ? state.active.r : r, c: state.active ? state.active.c : c };
        setSel(anchor, { r, c });
        return;
      }
      state.active = { r, c };
      state.sel = { r1: r, c1: c, r2: r, c2: c };
      if (!rebuilding) paintSelection();
      drag = { r, c, moved: false };
    });

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', onPointerUp);
    wrapper.addEventListener('pointerover', e => {
      if (!drag) return;
      const cell = e.target.closest && e.target.closest('.tbl-cell');
      if (!cell) return;
      const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
      if (r !== drag.r || c !== drag.c) {
        if (!drag.moved) { drag.moved = true; wrapper.classList.add('tbl-dragging'); }
        setSel({ r: drag.r, c: drag.c }, { r, c });
      }
    });

    wrapper.addEventListener('focusin', e => {
      const cell = cellFromEvent(e);
      if (!cell || rebuilding) return;
      const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
      state.active = { r, c };
      if (!state.sel || state.sel.r1 === undefined) state.sel = { r1: r, c1: c, r2: r, c2: c };
    });

    wrapper.addEventListener('focusout', e => {
      const cell = cellFromEvent(e);
      if (!cell || rebuilding) return;
      if (!wrapper.contains(cell)) return;
      const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
      let raw = serializeCell(cell);
      setCell(block, r, c, raw);
      // 输入了 markdown 语法（**粗体** / `代码` / $公式$ / > 引用）时，失焦后转成富文本显示
      if (raw !== (cell.dataset.raw || '')) {
        renderCellRich(cell, raw);
      }
      schedule();
    });

    wrapper.addEventListener('input', e => {
      const cell = cellFromEvent(e);
      if (!cell || rebuilding) return;
      const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
      setCell(block, r, c, serializeCell(cell));
      schedule();
    });

    wrapper.addEventListener('keydown', e => {
      if (e.isComposing) return;
      const cell = cellFromEvent(e);
      if (!cell) return;
      const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
      if (e.key === 'Tab') {
        e.preventDefault();
        const g = readGrid(block);
        const cols = g[0].length, rows = g.length;
        let nr = r, nc = c + (e.shiftKey ? -1 : 1);
        if (nc >= cols) { nc = 0; nr += 1; }
        if (nc < 0) { nc = cols - 1; nr -= 1; }
        if (nr >= rows) { nr = rows - 1; nc = cols - 1; }
        if (nr < 0) { nr = 0; nc = 0; }
        state.active = { r: nr, c: nc };
        state.sel = { r1: nr, c1: nc, r2: nr, c2: nc };
        focusCell(nr, nc, true);
        paintSelection();
      } else if (e.key === 'Enter' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        const g = readGrid(block);
        const nr = Math.min(g.length - 1, r + 1);
        state.active = { r: nr, c };
        state.sel = { r1: nr, c1: c, r2: nr, c2: c };
        focusCell(nr, c, true);
        paintSelection();
      } else if (e.key === 'Enter' && (e.shiftKey || e.altKey)) {
        e.preventDefault();
        e.stopPropagation();
        try { document.execCommand('insertLineBreak'); } catch (err) { insertPlainTextInCell('\n'); }
        setCell(block, r, c, serializeCell(cell));
        schedule();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cell.blur();
      }
    });

    wrapper.addEventListener('paste', e => {
      const cell = cellFromEvent(e);
      if (!cell) return;
      e.preventDefault();
      e.stopPropagation();
      const dt = e.clipboardData;
      if (!dt) return;
      let text = dt.getData('text/plain') || '';
      let html = dt.getData('text/html') || '';
      // 网页复制的 KaTeX/MathJax 公式：先把渲染 DOM 还原成 $tex$，再走表格解析（避免 mathml/annotation 重复）
      if (SKW.MathClip && SKW.MathClip.hasMath && SKW.MathClip.hasMath(html)) {
        html = SKW.MathClip.enrichHtml(html);
        const mt = SKW.MathClip.textFromHtml(html);
        if (mt) text = mt;
      }
      const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
      const parsed = parseAnyRows(text, html);
      if (parsed && parsed.rows && parsed.rows.length) {
        // 单格单行单列：普通文本粘贴进单元格（富文本语法在失焦后渲染）
        if (parsed.rows.length === 1 && parsed.rows[0].length === 1 && !/\n/.test(text) && !parsed.spans) {
          insertPlainTextInCell(parsed.rows[0][0]);
          setCell(block, r, c, serializeCell(cell));
          schedule();
          return;
        }
        fillCellsFromRows(parsed.rows, parsed.spans, r, c);
        return;
      }
      if (text) {
        insertPlainTextInCell(text.replace(/\r\n?/g, '\n'));
        setCell(block, r, c, serializeCell(cell));
        schedule();
      }
    });

    trigger.addEventListener('click', e => {
      e.stopPropagation();
      toggleMenu();
    });

    menu.addEventListener('click', e => {
      const btn = e.target.closest && e.target.closest('button[data-act]');
      if (!btn) return;
      e.stopPropagation();
      runAction(btn.dataset.act);
    });
    menu.addEventListener('pointerdown', e => {
      e.stopPropagation();
    });

    const onDocDown = e => {
      if (menu.hidden) return;
      if (wrapper.contains(e.target)) return;
      toggleMenu(false);
    };
    document.addEventListener('pointerdown', onDocDown);

    const onDocKey = e => {
      if (e.key === 'Escape' && !menu.hidden) toggleMenu(false);
    };
    document.addEventListener('keydown', onDocKey);

    if (ctx && Array.isArray(ctx.cleanups)) {
      ctx.cleanups.push(() => {
        document.removeEventListener('pointerdown', onDocDown);
        document.removeEventListener('keydown', onDocKey);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointermove', onWindowMove);
        window.removeEventListener('pointerup', onPointerUp);
      });
    }

    rebuild();
    return wrapper;
  }

  SKW.TableBlock = {
    render: function (block, ctx) {
      try {
        return TableBlockRender(block, ctx || {});
      } catch (err) {
        console.error('[tableblock] render error', err);
        const fallback = document.createElement('div');
        fallback.className = 'tbl-wrap';
        fallback.textContent = '表格渲染出错：' + (err && err.message || err);
        return fallback;
      }
    },
    toMarkdown,
    toTSV,
    HIGHLIGHTS,
    _ops: {
      readGrid, writeGrid, insertRow, deleteRow, moveRow, insertCol, deleteCol, moveCol,
      mergeSelection, splitCellAt, findSpanAt
    }
  };
  SKW.TableParse = TableParse;
})();
