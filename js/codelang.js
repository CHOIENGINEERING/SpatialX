/* codelang.js — 本地离线代码语言识别 / 高亮（不联网，不执行代码）
 * 识别：Python / C++ / C / Rust / JavaScript / TypeScript / HTML / CSS / Bash / JSON / SQL / MATLAB
 * 识别不出来按纯文本显示。渲染只做展示，不改写用户内容。
 */
(function () {
  const SKW = window.SKW || (window.SKW = {});
  const hljs = window.hljs;

  // 离线补一份 MATLAB 语法（highlight.js 常用包默认不带 matlab）
  if (hljs && !hljs.getLanguage('matlab')) {
    try {
      hljs.registerLanguage('matlab', function () {
        return {
          name: 'MATLAB',
          aliases: ['m'],
          keywords: {
            keyword: 'break case catch classdef continue else elseif end for function global if otherwise parfor persistent return spmd switch try while arguments properties methods events',
            built_in: 'abs acos asin atan ceil clc clear close cos det diag diff disp eig exp eye figure find floor fprintf grid hold inv isempty length legend linspace log log10 max mean meshgrid min mod norm numel ones plot rand randn rem round size sqrt std subplot sum surf tan title xlabel ylabel zeros',
            literal: 'true false pi inf Inf NaN eps'
          },
          contains: [
            { className: 'comment', begin: /%\{/, end: /%\}/ },
            { className: 'comment', begin: /%/, end: /$/ },
            { className: 'string', begin: /'[^'\n]*'/ },
            { className: 'string', begin: /"[^"\n]*"/ },
            { className: 'number', begin: /\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/ },
            { className: 'operator', begin: /\.\*|\.\/|\.\^|==|~=|<=|>=|&&|\|\|/ }
          ]
        };
      });
    } catch (e) { /* ignore */ }
  }

  const LIST = [
    ['auto', '自动识别'],
    ['plaintext', '纯文本'],
    ['python', 'Python'],
    ['cpp', 'C++'],
    ['c', 'C'],
    ['rust', 'Rust'],
    ['javascript', 'JavaScript'],
    ['typescript', 'TypeScript'],
    ['html', 'HTML'],
    ['css', 'CSS'],
    ['bash', 'Bash'],
    ['json', 'JSON'],
    ['sql', 'SQL'],
    ['matlab', 'MATLAB']
  ];
  const LABELS = {};
  LIST.forEach(p => { LABELS[p[0]] = p[1]; });

  const HLJS_NAME = {
    html: 'xml', cpp: 'cpp', c: 'c', rust: 'rust', javascript: 'javascript', typescript: 'typescript',
    python: 'python', css: 'css', bash: 'bash', json: 'json', sql: 'sql', matlab: 'matlab',
    plaintext: null
  };
  const ALIASES = {
    py: 'python', python3: 'python', cxx: 'cpp', 'c++': 'cpp', cc: 'cpp', hpp: 'cpp', h: 'cpp',
    rs: 'rust', js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript', node: 'javascript',
    ts: 'typescript', tsx: 'typescript', sh: 'bash', shell: 'bash', zsh: 'bash', htm: 'html', xml: 'html', svg: 'html',
    text: 'plaintext', txt: 'plaintext', plain: 'plaintext', plaintext: 'plaintext', m: 'matlab', auto: 'auto'
  };

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // 'auto' = 自动；'plaintext' = 纯文本；已知语言 id 或 highlight.js 支持的语言名原样返回；其它 → 'auto'
  function normalize(lang) {
    if (lang == null) return 'auto';
    const l = String(lang).trim().toLowerCase();
    if (!l || l === 'auto') return 'auto';
    if (ALIASES[l]) return ALIASES[l];
    if (LABELS[l]) return l;
    if (hljs && hljs.getLanguage(l)) return l;
    return 'auto';
  }

  function score(text, rules) {
    let s = 0;
    for (let i = 0; i < rules.length; i++) {
      const re = rules[i][0], w = rules[i][1], cap = rules[i][2] || 4;
      const flags = re.flags.indexOf('g') >= 0 ? re.flags : re.flags + 'g';
      const m = text.match(new RegExp(re.source, flags));
      const c = m ? m.length : 0;
      if (c) s += w * Math.min(c, cap);
    }
    return s;
  }

  function detect(text) {
    const src = String(text == null ? '' : text);
    const t = src.trim();
    if (!t) return 'plaintext';

    // JSON：严格可解析就算（最确定）
    if ((t[0] === '{' || t[0] === '[') && t.length < 2000000) {
      try {
        const v = JSON.parse(t);
        if (v && typeof v === 'object') return 'json';
      } catch (e) { /* not json */ }
    }

    const s = {};
    s.json = score(t, [
      [/\b"[^"\n]{1,48}"\s*:/g, 2, 6],
      [/^\s*"[^"\n]+"\s*:\s*(?:"|-?\d|true|false|null|\[|\{)/gm, 3, 4]
    ]);

    s.html = score(t, [
      [/<!DOCTYPE\s+html/gi, 8, 1],
      [/<\/?(?:html|head|body|div|span|section|article|header|footer|main|nav|p|a|ul|ol|li|table|thead|tbody|tr|td|th|form|input|button|textarea|select|script|link|meta|style|canvas|svg|h[1-6]|img|video)\b[^>]*>/gi, 2, 8],
      [/<\w+[^>]*\s(?:class|id|href|src|style|type|data-[\w-]+)\s*=/gi, 2, 4],
      [/<\/[a-zA-Z][\w-]*>/g, 1, 4]
    ]);

    s.css = score(t, [
      [/(?:^|[};]\s*)(?:[.#]?[A-Za-z][\w-]*)(?:\s*[>+~,]\s*[.#]?[\w-]+)*\s*\{[^{}]*:[^{}]*;\s*\}/gm, 5, 3],
      [/@media\b|@import\b|@keyframes\b|@font-face\b/g, 3, 2],
      [/--[\w-]+\s*:\s*[^;]+;/g, 3, 3],
      [/^\s*(?:color|background(?:-color)?|display|margin|padding|font-family|font-size|border|width|height|flex|position|grid|gap|align-items|justify-content|z-index|opacity)\s*:\s*[^;]+;/gm, 3, 4],
      [/\b\d+(?:px|rem|em|vh|vw|%)\b/g, 0.5, 6]
    ]);

    s.python = score(t, [
      [/^\s*def\s+\w+\s*\([^)]*\)\s*(?:->\s*[\w\[\], ]+)?\s*:/gm, 6, 3],
      [/^\s*(?:from\s+[\w.]+\s+)?import\s+[\w., ]+\s*$/gm, 4, 3],
      [/^\s*(?:elif|else|try|except|finally|with|class|async\s+def)\b[^\n]*:\s*$/gm, 3, 4],
      [/^\s*(?:if|for|while)\b[^\n]*:\s*$/gm, 3, 4],
      [/\bprint\s*\(/g, 3, 3],
      [/if\s+__name__\s*==\s*['"]__main__['"]/g, 8, 1],
      [/\bself\./g, 2, 4],
      [/\b(?:True|False|None)\b/g, 2, 4],
      [/\blambda\b|\byield\b/g, 2, 2],
      [/\bf["'][^"'\n]*\{[^}\n]+\}/g, 3, 3]
    ]);

    const cBase = score(t, [
      [/#include\s*[<"][^>"]+[>"]/g, 5, 4],
      [/\b(?:int|void|float|double|char|long|unsigned|short|bool|struct|enum|union)\s+\**\w+\s*[;=(,\[]/g, 1.5, 6],
      [/\bprintf\s*\(|\bscanf\s*\(/g, 3, 3],
      [/\b(?:malloc|calloc|realloc|free)\s*\(/g, 3, 3],
      [/\btypedef\s+struct\b|\bstruct\s+\w+\s*\{/g, 3, 2],
      [/\bint\s+main\s*\(/g, 4, 1],
      [/->\w+/g, 0.5, 4],
      [/;\s*$/gm, 0.5, 8]
    ]);
    const cppMarkers = score(t, [
      [/std::/g, 6, 4],
      [/#include\s*<(?:iostream|vector|string|algorithm|memory|map|set|unordered_map|cmath|cstdio|nullptr|functional)>/g, 6, 3],
      [/\b(?:cout|cin|cerr)\s*(?:<<|>>)/g, 5, 3],
      [/\btemplate\s*</g, 6, 2],
      [/\bnamespace\s+\w+/g, 4, 2],
      [/\bclass\s+\w+\s*(?::\s*(?:public|private|protected)\s+\w+\s*)?\{/g, 3, 3],
      [/\b(?:public|private|protected)\s*:/g, 4, 3],
      [/\b(?:nullptr|std::string|std::vector|std::size_t)\b/g, 4, 3],
      [/\busing\s+namespace\b/g, 4, 1],
      [/\b(?:constexpr|noexcept|override|virtual)\b/g, 2, 3],
      [/\bauto\s+\w+\s*=/g, 1.5, 2]
    ]);
    s.cpp = cBase * 0.9 + cppMarkers;
    s.c = cBase;

    s.rust = score(t, [
      [/\bfn\s+\w+\s*(?:<[^>]*>)?\s*\(/g, 5, 4],
      [/\blet\s+(?:mut\s+)?\w+/g, 3, 5],
      [/^\s*use\s+[\w:{}, *]+;/gm, 4, 3],
      [/\bimpl\b/g, 4, 3],
      [/\bpub\s+(?:fn|struct|enum|mod|use|trait|const)/g, 5, 3],
      [/println!|format!|vec!|assert!|macro_rules!/g, 6, 3],
      [/&str\b|String::|\.unwrap\s*\(\)|\.expect\s*\(/g, 4, 3],
      [/\bmatch\s+[^\n{]+\{/g, 3, 2],
      [/->\s*(?:Result|Option|Self|Vec)<|->\s*\w+\s*\{/g, 2, 2],
      [/&\[?\w+\]?|&mut\b/g, 1, 3],
      [/\b(?:mut|ref|trait|derive|where)\b/g, 2, 3]
    ]);

    s.javascript = score(t, [
      [/\b(?:const|let|var)\s+\w+\s*=/g, 3, 5],
      [/=>\s*[{(]?/g, 2.5, 4],
      [/\bfunction\s*\w*\s*\(/g, 4, 3],
      [/\bconsole\.\w+\s*\(/g, 5, 3],
      [/\brequire\s*\(|\bmodule\.exports\b/g, 4, 2],
      [/^\s*import\s+.*\s+from\s+['"]/gm, 4, 3],
      [/\bexport\s+(?:default|const|function|class)\b/g, 4, 3],
      [/\b(?:document|window|process|localStorage)\b/g, 1.5, 4],
      [/===|!==/g, 2, 4],
      [/`[^`]*\$\{[^}]+\}[^`]*`/g, 4, 3],
      [/\b(?:async|await|Promise)\b/g, 2, 3],
      [/\b(?:true|false|null|undefined)\b/g, 1, 4]
    ]);
    const tsMarkers = score(t, [
      [/:\s*(?:string|number|boolean|void|any|unknown|never|object|bigint)\b/g, 4, 4],
      [/\binterface\s+\w+(?:<[^>]*>)?\s*\{/g, 5, 3],
      [/\btype\s+\w+(?:<[^>]*>)?\s*=/g, 5, 3],
      [/\b(?:public|private|protected|readonly)\s+\w+\s*:/g, 4, 3],
      [/\benum\s+\w+/g, 3, 2],
      [/\)\s*:\s*[\w<>\[\]| ]+\s*(?:\{|=>)/g, 3, 3],
      [/\bas\s+(?:const|string|number|unknown|\w+)/g, 2, 2],
      [/\bimplements\b|\bdeclare\b/g, 3, 2]
    ]);
    s.typescript = s.javascript * 0.9 + tsMarkers;

    s.bash = score(t, [
      [/^#!\/.*\b(?:ba|z|da)?sh\b/gm, 8, 1],
      [/^\s*(?:fi|done|esac)\s*(?:#.*)?$/gm, 5, 3],
      [/^\s*(?:then|do|else)\s*$/gm, 4, 4],
      [/^\s*(?:if|elif)\s+\[\[?\s/gm, 5, 3],
      [/^\s*for\s+\w+\s+in\s+[^\n]*;\s*do\b/gm, 5, 2],
      [/^\s*(?:while|until)\s+\[\[?\s/gm, 4, 2],
      [/^\s*[A-Z_][A-Z0-9_]*=(?:"[^"\n]*"|'[^'\n]*'|[^\s;]+)\s*$/gm, 2, 4],
      [/\b(?:echo|printf)\s+["'$]/g, 2, 4],
      [/\$\{\w+\}|\$\(\w[^)]*\)|\$\d|\$[@#?]/g, 2, 5],
      [/^\s*(?:sudo|apt-get|apt|yum|brew|npm|npx|pip3?|cd|ls|mkdir|rm|cp|mv|cat|chmod|export|source|curl|wget|grep|sed|awk|tar|git)\b/gm, 2, 6],
      [/\|\s*(?:grep|awk|sed|xargs|sort|uniq|head|tail|wc)\b/g, 4, 3],
      [/2>&1|>>|\|\|/g, 2, 3],
      [/\b(?:fi|done|then)\b/g, 1, 3]
    ]);

    s.sql = score(t, [
      [/\bSELECT\b[\s\S]{0,400}?\bFROM\b/gi, 7, 2],
      [/\bINSERT\s+INTO\b/gi, 5, 2],
      [/\bUPDATE\s+[\w."`]+\s+SET\b/gi, 5, 2],
      [/\bDELETE\s+FROM\b/gi, 5, 2],
      [/\bCREATE\s+(?:TABLE|INDEX|VIEW|DATABASE|SCHEMA)\b/gi, 6, 2],
      [/\b(?:INNER|LEFT|RIGHT|FULL|CROSS)?\s*JOIN\b/gi, 3, 3],
      [/\bWHERE\b/gi, 2, 3],
      [/\bGROUP\s+BY\b|\bORDER\s+BY\b|\bHAVING\b|\bLIMIT\b/gi, 3, 3],
      [/\bVALUES\s*\(/gi, 3, 2],
      [/\b(?:INT|INTEGER|VARCHAR|TEXT|TIMESTAMP|PRIMARY\s+KEY|NOT\s+NULL|SERIAL|BOOLEAN)\b/gi, 1.5, 5],
      [/^\s*--/gm, 1, 3]
    ]);

    s.matlab = score(t, [
      [/^\s*function\s+(?:\[[^\]]*\]\s*=\s*)?\w+/gm, 7, 2],
      [/^\s*end\s*(?:%.*)?$/gm, 2, 4],
      [/^\s*%\{?[^\n]*$/gm, 1.5, 4],
      [/\b(?:zeros|ones|size|length|disp|plot|figure|subplot|linspace|meshgrid|surf|hold\s+on|hold\s+off|clc|clear\s+all|fprintf|reshape|squeeze|norm|eig|det)\s*\(/g, 3, 4],
      [/^\s*for\s+\w+\s*=\s*[^:\n]+:[^:\n]+/gm, 4, 2],
      [/\.\*|\.\/|\.\^|\.'/g, 4, 3],
      [/\b(?:elseif|endfunction|function\s+\[)\b/g, 4, 2],
      [/^\s*(?:close\s+all|clear\s+all|clc)\s*;?\s*$/gm, 3, 2]
    ]);

    const order = ['json', 'html', 'css', 'sql', 'matlab', 'python', 'rust', 'typescript', 'javascript', 'cpp', 'c', 'bash'];
    let best = 'plaintext', bestScore = 0, second = 0;
    for (let i = 0; i < order.length; i++) {
      const id = order[i], v = s[id] || 0;
      if (v > bestScore) { second = bestScore; bestScore = v; best = id; }
      else if (v > second) { second = v; }
    }
    if (bestScore < 3) return 'plaintext';
    // 分差太小（短片段、歧义）且分数不高 → 纯文本
    if (bestScore < 6 && second > 0 && bestScore - second < 1.5) return 'plaintext';
    return best;
  }

  function resolve(code, lang) {
    const l = normalize(lang);
    if (l === 'auto') {
      const d = detect(code);
      return { lang: d, auto: true };
    }
    return { lang: l, auto: false };
  }

  function highlightHtml(code, langId) {
    const text = String(code == null ? '' : code);
    if (!text) return '';
    const id = normalize(langId);
    if (!hljs || id === 'plaintext') return escapeHtml(text);
    const hn = HLJS_NAME[id] || (hljs.getLanguage(id) ? id : null);
    if (!hn || !hljs.getLanguage(hn)) return escapeHtml(text);
    try {
      return hljs.highlight(text, { language: hn, ignoreIllegals: true }).value;
    } catch (e) {
      return escapeHtml(text);
    }
  }

  function label(id) {
    const l = normalize(id);
    return LABELS[l] || l.charAt(0).toUpperCase() + l.slice(1);
  }

  SKW.CodeLang = {
    LIST: LIST,
    LABELS: LABELS,
    normalize: normalize,
    detect: detect,
    resolve: resolve,
    highlightHtml: highlightHtml,
    label: label,
    escapeHtml: escapeHtml
  };
})();
