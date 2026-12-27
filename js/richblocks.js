/* SKW.RichBlocks — 标题块（heading）/ 引用块（quote）的干净展示态 + 双击富文本编辑
 * 展示态只显示内容；双击（或标题角标）进入编辑，复用 SKW.RichText 的浮动工具栏 + 各行块专属控件行。
 * 数据：block.html（净化 HTML）+ block.text（纯文本兼容）；heading: level/numbering；
 *       quote: variant/quoteStyle/source{author,source,link,date}/quoteFold/quoteFolded。本地离线，无 API。
 */
(function () {
  'use strict';
  const SKW = window.SKW = window.SKW || {};
  if (SKW.RichBlocks) return;

  const SRC_FIELDS = [['author', '作者'], ['source', '来源'], ['link', '链接'], ['date', '日期']];
  const NUM_OPTS = [['off', '无编号'], ['simple', '1. 2. 3.'], ['outline', '1 / 1.1 / 1.2']];
  const QUOTE_VARIANTS = [['normal', '普通引用'], ['info', '信息 info'], ['warning', '警告 warning'], ['success', '成功 success'], ['error', '错误 error']];
  const QUOTE_STYLES = [['bar', '左侧竖线'], ['double', '双引号'], ['big', '大引号']];
  const HEADING_LEVELS = [[1, 'H1'], [2, 'H2'], [3, 'H3'], [4, 'H4']];

  const state = { inited: false, editing: null };

  function clampLevel(lv) { lv = Number(lv) || 3; return Math.max(1, Math.min(4, lv)); }

  function hydrate(el) {
    el.querySelectorAll('.math-inline').forEach(span => {
      span.contentEditable = 'false';
      const latex = span.getAttribute('data-latex') || '';
      span.innerHTML = '';
      if (window.katex) {
        try { window.katex.render(latex, span, { throwOnError: false, strict: 'ignore', trust: false }); }
        catch (e) { span.textContent = '$' + latex + '$'; }
      } else span.textContent = '$' + latex + '$';
    });
    // [[标题]] 折叠为黄色链接（展示态与编辑态一致）
    try { if (SKW.RichText && SKW.RichText.wikiFold) SKW.RichText.wikiFold(el); } catch (e) { /* ignore */ }
  }

  function ensureHTML(block) {
    const rt = SKW.RichText;
    if (!rt) return escapeText(block.text || '');
    if (typeof block.html === 'string' && block.html.trim()) return rt.sanitize(block.html);
    return rt.plainToHTML(block.text || '');
  }

  function escapeText(t) {
    const d = document.createElement('div');
    d.textContent = String(t == null ? '' : t);
    return d.innerHTML;
  }

  function applyNumber(el, label) {
    el.querySelectorAll('[data-hd-num]').forEach(n => n.removeAttribute('data-hd-num'));
    if (!label) return;
    const leaf = el.querySelector('p, li') || el;
    leaf.setAttribute('data-hd-num', label);
  }

  function noFocus(b) { b.addEventListener('pointerdown', e => e.preventDefault()); return b; }

  function mkBtn(html, title, fn, cls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rt-btn rb-text-btn' + (cls ? ' ' + cls : '');
    b.title = title || '';
    b.setAttribute('aria-label', title || '');
    b.innerHTML = html;
    noFocus(b);
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); fn(b, e); });
    return b;
  }

  function mkSel(options, title, val, onChange) {
    const s = document.createElement('select');
    s.className = 'rt-sel rb-sel';
    s.title = title;
    s.setAttribute('aria-label', title);
    options.forEach(([v, label]) => {
      const o = document.createElement('option');
      o.value = v; o.textContent = label;
      s.appendChild(o);
    });
    if (val != null && Array.from(s.options).some(o => o.value === val)) s.value = val;
    s.addEventListener('pointerdown', e => e.stopPropagation());
    s.addEventListener('change', () => { const v = s.value; s.blur(); onChange(v, s); });
    return s;
  }

  function mkSep() {
    const s = document.createElement('span');
    s.className = 'rt-sep';
    return s;
  }

  function ensureRange(ctx) {
    const el = ctx.el;
    const sel = window.getSelection();
    if (!sel) return;
    if (sel.rangeCount) {
      const r = sel.getRangeAt(0);
      if (el.contains(r.commonAncestorContainer)) return;
    }
    try {
      const leaf = el.querySelector('p, li') || el;
      const r = document.createRange();
      r.selectNodeContents(leaf);
      sel.removeAllRanges();
      sel.addRange(r);
    } catch (e) { /* ignore */ }
  }

  // 当前工具栏里挂的专属控件行（退出时移除）
  function insertRow(ctx, row) {
    ctx.row = row;
    const bar = SKW.RichText && SKW.RichText.state && SKW.RichText.state.bar;
    if (!bar) return;
    const rows = bar.querySelector('.rt-rows');
    if (rows) rows.insertBefore(row, rows.firstChild);
    // 行高变了，重新定位工具栏
    SKW.RichText.activate(ctx.el);
  }

  function removeRow(ctx) {
    if (ctx.row && ctx.row.parentNode) ctx.row.parentNode.removeChild(ctx.row);
    ctx.row = null;
  }

  function onEditorKey(e, ctx) {
    const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); exitEdit(ctx); return; }
    if (mod && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); exitEdit(ctx); return; }
    if (ctx.kind === 'heading' && e.key === 'Enter' && !e.shiftKey && !mod) {
      e.preventDefault(); e.stopPropagation(); exitEdit(ctx); return;
    }
  }

  function enterEdit(ctx) {
    if (state.editing === ctx) return;
    if (state.editing) exitEdit(state.editing);
    const el = ctx.el;
    const block = ctx.block;
    const rt = SKW.RichText;
    if (!rt) return;
    el.contentEditable = 'true';
    el.classList.add('is-editing', 'rt-editor');
    if (!el._rbMounted) {
      rt.mount(el, block, {
        onChange: () => {
          block.html = rt.sanitize(rt.serializeHTML(el));
          block.text = rt.plainText(el);
          if (ctx.opts.onChange) ctx.opts.onChange();
        }
      });
      el._rbMounted = true;
      el.addEventListener('keydown', e => onEditorKey(e, ctx));
    } else {
      el.innerHTML = ensureHTML(block);
      hydrate(el);
      rt.resetHistory(el);
    }
    state.editing = ctx;
    if (ctx.kind === 'heading') applyNumber(el, ctx.opts.getNumber ? ctx.opts.getNumber(block.id) : '');
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    // 标题 / 引用编辑要用工具栏里的专属控件行：编辑期间临时展开写作条，退出后恢复关闭
    if (rt.state && rt.state.off && rt.setOff) { rt.setOff(false, { persist: false }); ctx._rtTempOn = true; }
    rt.activate(el);
    const row = ctx.kind === 'heading' ? buildHeadingRow(ctx) : buildQuoteRow(ctx);
    insertRow(ctx, row);
  }

  function exitEdit(ctx) {
    if (!ctx) return;
    if (state.editing !== ctx) return;
    state.editing = null;
    const el = ctx.el;
    const block = ctx.block;
    const rt = SKW.RichText;
    if (rt) {
      try {
        block.html = rt.sanitize(rt.serializeHTML(el));
        block.text = rt.plainText(el);
      } catch (e) { /* ignore */ }
      rt.deactivate();
      if (ctx._rtTempOn && rt.setOff) { ctx._rtTempOn = false; rt.setOff(true, { persist: false }); }
    }
    removeRow(ctx);
    el.contentEditable = 'false';
    el.classList.remove('is-editing', 'rt-editor', 'is-empty');
    el.innerHTML = ensureHTML(block);
    hydrate(el);
    if (ctx.kind === 'heading') {
      applyNumber(el, ctx.opts.getNumber ? ctx.opts.getNumber(block.id) : '');
    } else {
      refreshQuoteChrome(ctx);
    }
    if (ctx.opts.onChange) ctx.opts.onChange();
  }

  // ---------------- heading ----------------
  function renderHeading(block, opts) {
    opts = opts || {};
    block.level = clampLevel(block.level || 3);
    if (!block.numbering) block.numbering = 'off';
    const host = document.createElement('div');
    host.className = 'rb-host rb-heading-host';
    const el = document.createElement('div');
    el.className = 'hd-wrap heading heading-' + block.level;
    el.contentEditable = 'false';
    el.spellcheck = false;
    el.dataset.placeholder = '小标题…';
    el.innerHTML = ensureHTML(block);
    hydrate(el);
    applyNumber(el, opts.getNumber ? opts.getNumber(block.id) : '');
    const ctx = { kind: 'heading', el, host, block, opts, row: null };
    el._rbCtx = ctx;
    el.addEventListener('dblclick', e => { e.preventDefault(); enterEdit(ctx); });
    const hint = document.createElement('button');
    hint.type = 'button';
    hint.className = 'rb-edit-hint';
    hint.title = '编辑标题';
    hint.setAttribute('aria-label', '编辑标题');
    hint.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.6 2.6l2.8 2.8-7 7-3.4.6.6-3.4z"/></svg>';
    hint.addEventListener('pointerdown', e => e.stopPropagation());
    hint.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); enterEdit(ctx); });
    host.append(el, hint);
    return host;
  }

  // 标题块：上/下框线独立开关（不清掉另一侧），直接改叶子段落样式并触发 RichText 保存
  function toggleHeadingBorder(ctx, which) {
    const el = ctx.el;
    ensureRange(ctx);
    const leaves = Array.from(el.querySelectorAll(':scope > p, :scope > li'));
    if (!leaves.length) leaves.push(el);
    const bprop = which === 'top' ? 'borderTop' : 'borderBottom';
    const cprop = which === 'top' ? 'border-top' : 'border-bottom';
    const pprop = which === 'top' ? 'paddingTop' : 'paddingBottom';
    const anyOff = leaves.some(l => !l.style[bprop]);
    leaves.forEach(l => {
      if (anyOff) {
        l.style[bprop] = '1.5px solid var(--border-strong)';
        if (!l.style[pprop]) l.style[pprop] = '6px';
      } else {
        l.style.removeProperty(cprop);
        l.style.removeProperty(pprop);
      }
    });
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function buildHeadingRow(ctx) {
    const block = ctx.block;
    const rt = SKW.RichText;
    const row = document.createElement('div');
    row.className = 'rt-row rb-row rb-row-heading';
    const tag = document.createElement('span');
    tag.className = 'rb-row-label';
    tag.textContent = '标题';
    row.appendChild(tag);

    const levelSel = mkSel(HEADING_LEVELS, '标题级别 H1–H4', String(clampLevel(block.level)), v => {
      block.level = clampLevel(v);
      ctx.el.className = 'hd-wrap heading heading-' + block.level + ' rt-editor is-editing';
      if (ctx.opts.onChange) ctx.opts.onChange();
      if (ctx.opts.onStructure) ctx.opts.onStructure();
      SKW.RichText.activate(ctx.el);
    });
    row.appendChild(levelSel);

    const numSel = mkSel(NUM_OPTS, '自动编号', block.numbering || 'off', v => {
      block.numbering = v;
      if (ctx.opts.onChange) ctx.opts.onChange();
      if (ctx.opts.onStructure) ctx.opts.onStructure();
    });
    row.appendChild(numSel);
    row.appendChild(mkSep());

    row.appendChild(mkBtn('上框', '上框线（独立开关）', () => toggleHeadingBorder(ctx, 'top')));
    row.appendChild(mkBtn('下框', '下框线（独立开关）', () => toggleHeadingBorder(ctx, 'bottom')));
    row.appendChild(mkBtn('<span class="rb-u">U</span>', '下划线', () => { ensureRange(ctx); rt.command('underline'); }));
    row.appendChild(mkSep());
    row.appendChild(mkBtn('Tx', '清除格式（回到级别默认样式）', () => { ensureRange(ctx); rt.command('clear'); }));
    row.appendChild(mkBtn('✓ 完成', '保存并退出编辑', () => exitEdit(ctx), 'rb-done-btn'));
    return row;
  }

  // ---------------- quote ----------------
  function quoteText(ctx) {
    try { return SKW.RichText ? SKW.RichText.plainText(ctx.el) : (ctx.block.text || ''); }
    catch (e) { return ctx.block.text || ''; }
  }

  function isLongQuote(text) {
    const t = String(text || '');
    return t.length > 100 || t.split('\n').length > 3;
  }

  function quoteHasSource(block) {
    const s = block.source || {};
    return SRC_FIELDS.some(([k]) => String(s[k] || '').trim());
  }

  function buildSource(block) {
    if (!quoteHasSource(block)) return null;
    const s = block.source || {};
    const el = document.createElement('div');
    el.className = 'quote-source';
    const author = String(s.author || '').trim();
    const work = String(s.source || '').trim();
    const date = String(s.date || '').trim();
    const link = String(s.link || '').trim();
    if (author) { const sp = document.createElement('span'); sp.className = 'qs-author'; sp.textContent = '— ' + author; el.appendChild(sp); }
    if (work) { const sp = document.createElement('span'); sp.className = 'qs-work'; sp.textContent = '《' + work + '》'; el.appendChild(sp); }
    if (date) { const sp = document.createElement('span'); sp.className = 'qs-date'; sp.textContent = date; el.appendChild(sp); }
    if (link) {
      const sp = document.createElement('span'); sp.className = 'qs-link';
      if (/^https?:\/\//i.test(link)) {
        const a = document.createElement('a'); a.href = link; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = link;
        a.addEventListener('click', e => e.stopPropagation());
        sp.appendChild(a);
      } else sp.textContent = link;
      el.appendChild(sp);
    }
    return el;
  }

  function refreshQuoteChrome(ctx) {
    const host = ctx.host;
    const block = ctx.block;
    block.variant = block.variant || 'normal';
    block.quoteStyle = block.quoteStyle || 'bar';
    host.classList.remove('q-normal', 'q-info', 'q-warning', 'q-success', 'q-error', 'qs-bar', 'qs-double', 'qs-big', 'is-folded');
    host.classList.add('q-' + block.variant, 'qs-' + block.quoteStyle);
    host.querySelectorAll('.quote-source, .quote-fold-btn').forEach(n => n.remove());
    const srcEl = buildSource(block);
    if (srcEl) host.appendChild(srcEl);
    const text = ctx.kind === 'quote' ? quoteText(ctx) : (block.text || '');
    if (block.quoteFold && isLongQuote(text)) {
      const folded = block.quoteFolded !== false;
      host.classList.toggle('is-folded', folded);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quote-fold-btn';
      btn.textContent = folded ? '展开全文 ▾' : '收起 ▴';
      btn.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        block.quoteFolded = !(block.quoteFolded !== false);
        refreshQuoteChrome(ctx);
        if (ctx.opts.onChange) ctx.opts.onChange();
      });
      host.appendChild(btn);
    }
  }

  function renderQuote(block, opts) {
    opts = opts || {};
    block.variant = block.variant || 'normal';
    block.quoteStyle = block.quoteStyle || 'bar';
    const host = document.createElement('div');
    host.className = 'rb-host rb-quote-host';
    const el = document.createElement('blockquote');
    el.className = 'q-display quote';
    el.contentEditable = 'false';
    el.spellcheck = false;
    el.dataset.placeholder = '引用 / 工程经验…';
    el.innerHTML = ensureHTML(block);
    hydrate(el);
    host.appendChild(el);
    const ctx = { kind: 'quote', el, host, block, opts, row: null };
    el._rbCtx = ctx;
    refreshQuoteChrome(ctx);
    el.addEventListener('dblclick', e => { e.preventDefault(); enterEdit(ctx); });
    return host;
  }

  function buildQuoteRow(ctx) {
    const block = ctx.block;
    block.variant = block.variant || 'normal';
    block.quoteStyle = block.quoteStyle || 'bar';
    const row = document.createElement('div');
    row.className = 'rt-row rb-row rb-row-quote';
    const tag = document.createElement('span');
    tag.className = 'rb-row-label';
    tag.textContent = '引用';
    row.appendChild(tag);

    row.appendChild(mkSel(QUOTE_VARIANTS, '引用类型 / 提示配色', block.variant, v => {
      block.variant = v;
      refreshQuoteChrome(ctx);
      if (ctx.opts.onChange) ctx.opts.onChange();
    }));
    row.appendChild(mkSel(QUOTE_STYLES, '引用样式', block.quoteStyle, v => {
      block.quoteStyle = v;
      refreshQuoteChrome(ctx);
      if (ctx.opts.onChange) ctx.opts.onChange();
    }));
    row.appendChild(mkSep());

    // 来源 / 作者 / 链接 / 日期 浮层
    const srcBtn = mkBtn('来源', '来源 / 作者 / 链接 / 日期', () => { /* handled by popWrap */ }, 'rb-text-wide');
    const wrap = document.createElement('div');
    wrap.className = 'rt-pop-wrap rb-pop-wrap';
    const pop = document.createElement('div');
    pop.className = 'rt-pop rb-pop';
    pop.hidden = true;
    const title = document.createElement('div');
    title.className = 'rt-pop-title';
    title.textContent = '来源信息（收起不占位）';
    pop.appendChild(title);
    block.source = block.source || {};
    SRC_FIELDS.forEach(([key, label]) => {
      const r = document.createElement('div');
      r.className = 'rt-pop-row rb-src-row';
      const lab = document.createElement('span');
      lab.textContent = label;
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'rb-input';
      inp.value = block.source[key] || '';
      inp.placeholder = label;
      if (key === 'link') inp.placeholder = 'https://…';
      inp.addEventListener('pointerdown', e => e.stopPropagation());
      inp.addEventListener('input', () => {
        block.source[key] = inp.value;
        refreshQuoteChrome(ctx);
        if (ctx.opts.onChange) ctx.opts.onChange();
      });
      r.append(lab, inp);
      pop.appendChild(r);
    });
    srcBtn.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      pop.hidden = !pop.hidden;
    });
    wrap.append(srcBtn, pop);
    row.appendChild(wrap);
    row.appendChild(mkSep());

    const foldBtn = mkBtn('折叠长引用', '折叠 / 展开长引用', b => {
      block.quoteFold = !block.quoteFold;
      if (block.quoteFold) block.quoteFolded = true;
      b.classList.toggle('on', !!block.quoteFold);
      refreshQuoteChrome(ctx);
      if (ctx.opts.onChange) ctx.opts.onChange();
    });
    foldBtn.classList.toggle('on', !!block.quoteFold);
    row.appendChild(foldBtn);
    row.appendChild(mkBtn('复制 MD', '复制为 Markdown 引用块（&gt; 开头）', () => copyMarkdown(block, ctx)));
    row.appendChild(mkSep());
    row.appendChild(mkBtn('✓ 完成', '保存并退出编辑 (Ctrl+Enter)', () => exitEdit(ctx), 'rb-done-btn'));
    return row;
  }

  // ---------------- markdown copy ----------------
  function quoteMarkdown(block, ctx) {
    let plain = '';
    if (ctx && ctx.el) {
      try { plain = SKW.RichText ? SKW.RichText.plainText(ctx.el) : ''; } catch (e) { plain = ''; }
    } else if (block.html && SKW.RichText) {
      const tmp = document.createElement('div');
      tmp.innerHTML = SKW.RichText.sanitize(block.html);
      plain = SKW.RichText.plainText(tmp);
    }
    if (!plain) plain = block.text || '';
    const lines = String(plain).replace(/\r/g, '').split('\n');
    const out = lines.map(l => (l.trim() ? '> ' + l : '>'));
    if (quoteHasSource(block)) {
      const s = block.source || {};
      const parts = [];
      if (String(s.author || '').trim()) parts.push('— ' + String(s.author).trim());
      if (String(s.source || '').trim()) parts.push('《' + String(s.source).trim() + '》');
      if (String(s.date || '').trim()) parts.push(String(s.date).trim());
      let tail = parts.join(' ');
      if (String(s.link || '').trim()) tail = (tail ? tail + ' ' : '') + String(s.link).trim();
      if (tail) out.push('> ' + tail);
    }
    return out.join('\n');
  }

  function copyMarkdown(block, ctx) {
    const md = quoteMarkdown(block, ctx);
    const done = ok => { if (SKW.app && SKW.app.toast) SKW.app.toast(ok ? '已复制为 Markdown 引用块' : '复制失败'); };
    if (SKW.Doc && SKW.Doc.copyText) SKW.Doc.copyText(md).then(done);
    else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(md).then(() => done(true)).catch(() => done(false));
    else done(false);
    return md;
  }

  // ---------------- document level ----------------
  function onDocPointerDown(e) {
    const ctx = state.editing;
    if (!ctx) return;
    const t = e.target;
    if (!t || !t.closest) return;
    if (ctx.host && ctx.host.contains(t)) return;
    if (t.closest('#rt-bar')) return;
    exitEdit(ctx);
  }

  function onDocRender() {
    if (state.editing) exitEdit(state.editing);
  }

  function init() {
    if (state.inited) return;
    state.inited = true;
    document.addEventListener('pointerdown', onDocPointerDown, true);
    window.addEventListener('resize', () => {
      if (state.editing && SKW.RichText && SKW.RichText.activate) SKW.RichText.activate(state.editing.el);
    });
  }

  SKW.RichBlocks = {
    init: init,
    renderHeading: renderHeading,
    renderQuote: renderQuote,
    exitEdit: exitEdit,
    onDocRender: onDocRender,
    setNumber: applyNumber,
    quoteMarkdown: quoteMarkdown,
    copyMarkdown: copyMarkdown,
    state: state
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
