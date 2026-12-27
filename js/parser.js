(function () {
  const SKW = window.SKW = window.SKW || {};
  const U = SKW.U;

  function mediaBlockFromUrl(url, caption, forcedType) {
    const clean = String(url || '').trim().replace(/^<|>$/g, '');
    const isVideo = forcedType === 'video' || /\.(mp4|webm|mov|ogv|m4v)(\?|#|$)/i.test(clean);
    return {
      id: U.uid('b'), type: 'media',
      mediaType: isVideo ? 'video' : 'image',
      src: clean, caption: caption || '', width: isVideo ? 470 : 440
    };
  }
  function ensureIds(blocks) {
    blocks.forEach(b => { if (!b.id) b.id = U.uid('b'); });
    return blocks;
  }
  function stripMarkdownInline(text) {
    return String(text || '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1');
  }
  // 整行都是一段或多段 $...$ 行内公式（逗号/分号/空白分隔，常见于 DeepSeek 复制的 "$a$, $b$, $c$"）
  // → 合成一条展示公式，段落间逗号换成 ,\quad；混有普通文字的行返回 null 仍走段落
  function formulaLineTex(s) {
    const t = String(s || '').trim();
    if (!t || /^\$\$/.test(t)) return null;
    const re = /\$([^$\n]+)\$/g;
    let m, last = 0;
    const parts = [];
    while ((m = re.exec(t))) {
      const between = t.slice(last, m.index);
      if (between.trim() && !/^[\s,;，；、]+$/.test(between)) return null;
      parts.push({ tex: m[1].trim(), comma: last > 0 && /[,;，；、]/.test(between) });
      last = re.lastIndex;
    }
    if (!parts.length) return null;
    const tail = t.slice(last);
    if (tail.trim() && !/^[\s,;，；、.。]+$/.test(tail)) return null;
    if (parts.length === 1) return parts[0].tex;
    return parts.map((p, i) => (i ? (p.comma ? ',\\quad ' : '\\quad ') : '') + p.tex).join('');
  }
  // 富文本 HTML 的上下标：<sup>→ ^{..}（上标）、<sub>→ _{..}（下标），转成行内公式片段，语义不反
  function markScripts(root) {
    if (!root || !root.querySelectorAll) return root;
    Array.from(root.querySelectorAll('sup, sub')).forEach(n => {
      const inner = String(n.textContent || '').replace(/\s+/g, ' ').trim();
      if (!inner) { n.remove(); return; }
      const tex = (n.tagName.toLowerCase() === 'sup' ? '^{' : '_{') + inner.replace(/\$/g, '\\$') + '}';
      n.replaceWith(root.ownerDocument.createTextNode('$' + tex + '$'));
    });
    return root;
  }
  function textWithScripts(el) {
    const c = el.cloneNode(true);
    markScripts(c);
    return c.textContent;
  }
  function isTableStart(lines, i) {
    return !!(lines[i] && lines[i].includes('|') && lines[i + 1] && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1]));
  }
  function isBlockStart(lines, i) {
    const l = lines[i];
    if (!l || !l.trim()) return true;
    if (/^\s*```/.test(l)) return true;
    if (/^\s*\$\$/.test(l)) return true;
    if (/^#{1,6}\s+/.test(l)) return true;
    if (/^\s*>\s?/.test(l)) return true;
    if (isTableStart(lines, i)) return true;
    if (/^\s*!\[[^\]]*\]\([^)]+\)\s*$/.test(l)) return true;
    if (/^\s*\[[^\]]*\]\([^)]+\.(?:mp4|webm|mov)(?:\?[^)]*)?\)\s*$/i.test(l)) return true;
    if (/^\s*\S+\.(?:mp4|webm|mov)\s*$/i.test(l)) return true;
    if (/^\s*\$\$?[^$]+\$\$?\s*$/.test(l)) return true;
    if (/^\s*\|.*\|\s*$/.test(l) && isTableStart(lines, i)) return true;
    return false;
  }

  function parseMarkdown(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    // 纯 TSV / CSV / 独立 Markdown 表格：整段交给 TableParse（保留列对齐、行内格式）
    if (SKW.TableParse && SKW.TableParse.parseStandalone) {
      const tb = SKW.TableParse.parseStandalone(text);
      if (tb) { tb.id = U.uid('b'); return { title: '粘贴的表格', blocks: ensureIds([tb]) }; }
    }
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }

      // fenced code
      let m = line.match(/^\s*```(\S*)\s*$/);
      if (m) {
        const lang = (m[1] || 'text').toLowerCase();
        const buf = [];
        i++;
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) { buf.push(lines[i]); i++; }
        if (i < lines.length) i++;
        blocks.push({ id: U.uid('b'), type: 'code', language: lang, code: buf.join('\n'), collapsed: buf.length > 14 });
        continue;
      }

      // display math $$ ... $$
      if (/^\s*\$\$/.test(line)) {
        let rest = line.replace(/^\s*\$\$/, '');
        let math = '';
        if (rest.includes('$$')) {
          math = rest.slice(0, rest.indexOf('$$'));
          i++;
        } else {
          const buf = rest.trim() ? [rest] : [];
          i++;
          while (i < lines.length && !lines[i].includes('$$')) { buf.push(lines[i]); i++; }
          if (i < lines.length) {
            const tail = lines[i].slice(0, lines[i].indexOf('$$'));
            if (tail.trim()) buf.push(tail);
            i++;
          }
          math = buf.join('\n');
        }
        blocks.push({ id: U.uid('b'), type: 'formula', latex: math.trim() });
        continue;
      }

      // heading
      m = line.match(/^(#{1,6})\s+(.*)$/);
      if (m) { blocks.push({ id: U.uid('b'), type: 'heading', level: m[1].length, text: m[2].trim() }); i++; continue; }

      // quote
      if (/^\s*>\s?/.test(line)) {
        const buf = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
        blocks.push({ id: U.uid('b'), type: 'quote', text: buf.join('\n').trim() });
        continue;
      }

      // table
      if (isTableStart(lines, i)) {
        if (SKW.TableParse && SKW.TableParse.parseMdTableAt) {
          const tb = SKW.TableParse.parseMdTableAt(lines, i);
          if (tb) {
            tb.block.id = U.uid('b');
            blocks.push(tb.block);
            i = tb.next;
            continue;
          }
        }
        const parseRow = r => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
        const headers = parseRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) { rows.push(parseRow(lines[i])); i++; }
        blocks.push({ id: U.uid('b'), type: 'table', headers, rows });
        continue;
      }

      // standalone image
      m = line.match(/^\s*!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)\s*$/);
      if (m) { blocks.push(mediaBlockFromUrl(m[2], m[1])); i++; continue; }

      // standalone markdown link to a media file or bare media/video URL
      m = line.match(/^\s*\[([^\]]*)\]\(([^)]+)\)\s*$/);
      if (m && /\.(png|jpe?g|gif|webp|svg|mp4|webm|mov)(\?|#|$)/i.test(m[2])) {
        blocks.push(mediaBlockFromUrl(m[2], m[1])); i++; continue;
      }
      m = line.match(/^\s*(\S+\.(?:mp4|webm|mov|gif|png|jpe?g|webp|svg))\s*$/i);
      if (m) { blocks.push(mediaBlockFromUrl(m[1], '')); i++; continue; }

      // standalone single-line formula $...$
      m = line.match(/^\s*\$\$?([^$]+)\$\$?\s*$/);
      if (m) { blocks.push({ id: U.uid('b'), type: 'formula', latex: m[1].trim() }); i++; continue; }

      // paragraph (accumulate until next block start / blank line)
      const buf = [];
      while (i < lines.length && lines[i].trim() && !isBlockStart(lines, i)) { buf.push(lines[i].trim()); i++; }
      if (!buf.length) { i++; continue; }
      let paraText;
      if (buf.every(l => /^\s*([-*+]|\d+\.)\s+/.test(l))) {
        paraText = buf.map(l => '• ' + l.replace(/^\s*([-*+]|\d+\.)\s+/, '')).join('\n');
      } else {
        paraText = buf.join('\n');
      }
      // 整行只有逗号分隔的行内公式：$a$, $b$, $c$ → 一条展示公式（,\quad 分隔）
      if (buf.length === 1) {
        const fl = formulaLineTex(buf[0]);
        if (fl) { blocks.push({ id: U.uid('b'), type: 'formula', latex: fl, align: 'center' }); continue; }
        // 网页渲染后的扁平公式文字（如 "30 ∘ = 6 π ,45 ∘ = 4 π"）：按 MathClip 还原成公式块
        if (SKW.MathClip && !/[\u4e00-\u9fff]/.test(buf[0]) && SKW.MathClip.looksFlattened(buf[0])) {
          const fx = SKW.MathClip.repairTex(buf[0]);
          if (fx && !SKW.MathClip.looksFlattened(fx)) {
            blocks.push({ id: U.uid('b'), type: 'formula', latex: fx, align: 'center' });
            continue;
          }
        }
      }
      paraText = stripMarkdownInline(paraText);
      blocks.push({ id: U.uid('b'), type: 'paragraph', text: paraText });
    }

    let title = '粘贴的知识点';
    if (blocks.length && blocks[0].type === 'heading') {
      const h = blocks.shift();
      title = h.text || title;
    }
    return { title: title.slice(0, 60), blocks: ensureIds(blocks) };
  }

  function parseHtml(html) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const blocks = [];
    const pushText = t => {
      t = String(t || '').replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').trim();
      if (!t) return;
      // 行间公式 $$...$$（来自网页复制公式的 LaTeX 还原）→ 独立公式块；行内 $...$ 留给段落
      const re = /\$\$([\s\S]+?)\$\$/g;
      let last = 0, m;
      const pushPara = s => {
        const q = s.replace(/[ \t]+/g, ' ').trim();
        if (!q) return;
        const fl = formulaLineTex(q);
        if (fl) { blocks.push({ id: U.uid('b'), type: 'formula', latex: fl, align: 'center' }); return; }
        blocks.push({ id: U.uid('b'), type: 'paragraph', text: q });
      };
      while ((m = re.exec(t))) {
        pushPara(t.slice(last, m.index));
        const latex = m[1].trim();
        if (latex) blocks.push({ id: U.uid('b'), type: 'formula', latex, align: 'center' });
        last = re.lastIndex;
      }
      pushPara(t.slice(last));
    };
    function handleEl(el) {
      if (!el || !el.tagName) return;
      const tag = el.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) {
        const t = el.textContent.replace(/\s+/g, ' ').trim();
        if (t) blocks.push({ id: U.uid('b'), type: 'heading', level: parseInt(tag[1], 10), text: t });
        return;
      }
      if (tag === 'p') {
        const imgs = Array.from(el.querySelectorAll('img'));
        const clone = el.cloneNode(true);
        clone.querySelectorAll('img,video').forEach(n => n.remove());
        const t = textWithScripts(clone).replace(/\u00a0/g, ' ').trim();
        if (t) pushText(t);
        imgs.forEach(img => blocks.push(mediaBlockFromUrl(img.getAttribute('src'), img.getAttribute('alt') || '')));
        el.querySelectorAll('video').forEach(v => {
          const s = v.getAttribute('src') || (v.querySelector('source') && v.querySelector('source').getAttribute('src')) || '';
          if (s) blocks.push(mediaBlockFromUrl(s, v.getAttribute('title') || '', 'video'));
        });
        return;
      }
      if (tag === 'pre') {
        const code = el.querySelector('code') || el;
        const cls = ((code.className || '') + ' ' + (el.className || ''));
        const mm = cls.match(/language-([\w#+.-]+)/);
        blocks.push({ id: U.uid('b'), type: 'code', language: mm ? mm[1] : 'text', code: code.textContent.replace(/\n$/, ''), collapsed: false });
        return;
      }
      if (tag === 'blockquote') {
        const t = textWithScripts(el).replace(/\u00a0/g, ' ').trim();
        if (t) blocks.push({ id: U.uid('b'), type: 'quote', text: t });
        return;
      }
      if (tag === 'table') {
        if (SKW.TableParse && SKW.TableParse.blockFromTableEl) {
          const tb = SKW.TableParse.blockFromTableEl(el);
          if (tb) {
            tb.id = U.uid('b');
            blocks.push(tb);
            return;
          }
        }
        const rows = Array.from(el.querySelectorAll('tr'))
          .map(tr => Array.from(tr.querySelectorAll('th,td')).map(td => td.textContent.trim()))
          .filter(r => r.length);
        if (rows.length) {
          const headers = rows.shift();
          blocks.push({ id: U.uid('b'), type: 'table', headers, rows });
        }
        return;
      }
      if (tag === 'img') {
        const src = el.getAttribute('src');
        if (src) blocks.push(mediaBlockFromUrl(src, el.getAttribute('alt') || ''));
        return;
      }
      if (tag === 'video') {
        const s = el.getAttribute('src') || (el.querySelector('source') && el.querySelector('source').getAttribute('src')) || '';
        if (s) blocks.push(mediaBlockFromUrl(s, el.getAttribute('title') || '', 'video'));
        return;
      }
      if (tag === 'figure') {
        const img = el.querySelector('img');
        const vid = el.querySelector('video');
        const cap = el.querySelector('figcaption');
        const caption = cap ? cap.textContent.trim() : '';
        if (img) blocks.push(mediaBlockFromUrl(img.getAttribute('src'), caption || img.getAttribute('alt') || ''));
        else if (vid) {
          const s = vid.getAttribute('src') || (vid.querySelector('source') && vid.querySelector('source').getAttribute('src')) || '';
          if (s) blocks.push(mediaBlockFromUrl(s, caption, 'video'));
        }
        return;
      }
      if (tag === 'ul' || tag === 'ol') {
        const items = Array.from(el.querySelectorAll('li')).map(li => '• ' + textWithScripts(li).trim().replace(/\s+/g, ' ')).filter(s => s.length > 2);
        if (items.length) blocks.push({ id: U.uid('b'), type: 'paragraph', text: items.join('\n') });
        return;
      }
      if (tag === 'a') {
        const href = el.getAttribute('href') || '';
        if (/\.(png|jpe?g|gif|webp|svg|mp4|webm|mov)$/i.test(href)) {
          blocks.push(mediaBlockFromUrl(href, el.textContent.trim()));
          return;
        }
      }
      if (el.children && el.children.length) {
        Array.from(el.children).forEach(handleEl);
        return;
      }
      const t = textWithScripts(el).replace(/\u00a0/g, ' ').trim();
      if (t) pushText(t);
    }
    Array.from(doc.body.childNodes).forEach(n => {
      if (n.nodeType === 3) { const t = String(n.nodeValue || '').replace(/\u00a0/g, ' ').trim(); if (t) pushText(t); return; }
      if (n.nodeType === 1) handleEl(n);
    });
    let title = '粘贴的知识点';
    if (blocks.length && blocks[0].type === 'heading') {
      const h = blocks.shift();
      title = h.text || title;
    }
    return { title: title.slice(0, 60), blocks: ensureIds(blocks) };
  }

  SKW.SmartParse = {
    parse(text, opts) {
      opts = opts || {};
      let html = opts.html || '';
      if (html && /<[a-z][\s\S]*>/i.test(html)) {
        // 网页复制的渲染公式（KaTeX/MathJax）：html 先还原成 $..$ / $$..$$，text 同步换成还原后的文本
        if (SKW.MathClip && SKW.MathClip.hasMath(html)) {
          html = SKW.MathClip.enrichHtml(html);
          const mt = SKW.MathClip.textFromHtml(html);
          if (mt) text = mt;
        }
        try {
          const fromHtml = parseHtml(html);
          if (fromHtml.blocks.length) return fromHtml;
        } catch (e) { /* fall through to text */ }
      }
      return parseMarkdown(text);
    },
    parseMarkdown,
    parseHtml,
    formulaLineTex,
    mediaBlockFromUrl
  };
})();
