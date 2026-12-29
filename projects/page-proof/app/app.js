'use strict';
const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>'"]/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[ch],
  );
const ICONS = {
  page: 'M6 3h8l5 5v13H6z M14 3v6h5 M9 13h7 M9 17h5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3 3 0 1 1 4.8 2.4c-1 .8-1.8 1-1.8 2.6M12 17h.01',
  plus: 'M5 12h14 M12 5v14',
  minus: 'M5 12h14',
  pen: 'm15 5 4 4 M5 15 16 4q1-1 2 0l2 2q1 1 0 2L9 19l-5 1z',
  copy: 'M8 8h12v13H8z M4 16V3h12',
  save: 'M4 15v5h16v-5 M12 3v12 M7 10l5 5 5-5',
  down: 'm6 9 6 6 6-6',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  back: 'm9 5-6 6 6 6 M4 11h11a5 5 0 0 1 0 10h-2',
  full: 'M3 9V3h6 M15 3h6v6 M3 15v6h6 M15 21h6v-6',
  exit: 'M9 3v6H3 M21 9h-6V3 M3 15h6v6 M15 21v-6h6',
  eye: 'M2 12Q6 5 12 5T22 12Q18 19 12 19T2 12 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  diff: 'M5 8h15l-4-4 M19 16H4l4 4 M14 4 10 20',
  x: 'm6 6 12 12 M6 18 18 6',
  match: 'm7 12 3 3 7-7 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  find: 'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0 M16 16l5 5',
  upload: 'M4 15v5h16v-5 M12 4v11 M7 9l5-5 5 5',
  warn: 'M12 7v6 M12 17h.01 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
};
const icon = (k) =>
  '<svg class="sym" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  ICONS[k] +
  '"/></svg>';
document.querySelectorAll('[data-i]').forEach((el) => (el.innerHTML = icon(el.dataset.i)));
const KEY = document.querySelector('meta[name=reader-session]').content;
const LOCAL = KEY.length > 20 && location.protocol === 'http:';
const preferred = document.querySelector('meta[name=reader-default]').content;
const app = {
  result: null,
  index: 0,
  demo: true,
  example: 0,
  loaded: null,
  job: null,
  options: { mode: preferred, translate: true },
  reading: false,
};
const press = (el, x) => el.setAttribute('aria-pressed', String(Boolean(x)));
const hit = () => app.result.candidates[app.index];
const METHODS = { B: '关键词', E: '跨语言语义', H: '合并页序' };
function info(s) {
  clearTimeout(info.id);
  $('toast').textContent = s;
  $('toast').hidden = false;
  info.id = setTimeout(() => ($('toast').hidden = true), 3500);
}
function clickOf(id, fn) {
  $(id).addEventListener('click', fn);
}
function scrollToPart(el) {
  el.scrollIntoView({
    block: 'start',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
}
function questionTop() {
  if (window.scrollY > 75) scrollToPart($('work'));
}
function queryButtonTarget(el, attr) {
  return el.target.closest('button[' + attr + ']');
}
const examples = [
  ['核对冷缓存', '表 1 里，Ferry 的 Cold 是 88.4% 吗？'],
  ['换成热缓存', '表 1 里，Ferry 的 Warm 是 88.4% 吗？'],
  ['缺失的值', '表 1 里，Quay 的 Warm 是 0% 吗？'],
  ['多加一个条件', 'Table 1 Ferry Warm 88.4% for mobile visitors?'],
];
async function showDemo(index) {
  if (app.reading) return;
  app.example = index;
  $('why').open = false;
  if (!app.demo || !app.loaded) {
    app.loaded = await request('/api/example', { body: {} });
    app.demo = true;
  }
  app.options.mode = 'fast';
  await askNow(examples[index][1]);
}
function layout(position = 0) {
  const r = app.result;
  $('work').hidden = false;
  $('examples').hidden = !app.demo;
  $('examples-list').innerHTML = examples
    .map(
      ([title, q], i) =>
        '<button data-example="' +
        i +
        '" aria-pressed="' +
        (q.normalize('NFKC') === r.question.normalize('NFKC')) +
        '">' +
        title +
        '</button>',
    )
    .join('');
  $('file').textContent = app.demo ? 'Harbor' : r.source.name;
  $('file').title = r.source.name;
  $('file').parentElement.classList.toggle('user', !app.demo);
  $('file-info').textContent = r.source.pages + ' 页';
  $('privacy').innerHTML = '<i></i>仅本机处理';
  $('question').textContent = /[\u3400-\u9fff]/.test(r.question)
    ? r.question.replace(/\?$/, '？').replace(/,/g, '，')
    : r.question;
  $('open-label').textContent = app.demo ? '查自己的 PDF' : '更换 PDF';
  $('edit').hidden = !LOCAL;
  $('presets').innerHTML = app.demo
    ? ''
    : '<div class="row"><button class="link" id="reask">换个问题</button><span>·</span><button id="other-mode" class="link">更换检索方法</button><div class="end"></div><button class="link" id="return-sample">回到示例</button></div>';
  if ($('reask')) clickOf('reask', () => editQuestion('', r.mode));
  if ($('other-mode')) clickOf('other-mode', () => editQuestion(r.question, r.mode));
  if ($('return-sample')) clickOf('return-sample', resetToDemo);
  $('attribution').textContent = app.demo
    ? 'Harbor 是一份虚构的四页报告。每次切换问题都会重新查找。'
    : '下载的记录含文件名、问题和摘录。分享前请检查内容。';
  $('total').textContent = r.source.pages;
  $('num').maxLength = String(r.source.pages).length + 1;
  select(position);
  document.title = (app.demo ? 'Harbor' : r.source.name) + ' · 查原页';
}
function highlightTitle(s) {
  return esc(s).replace(/([0-9]+(?:[,.][0-9]+)?%?)(\s*)$/, '<strong>$1</strong>$2');
}
function select(n) {
  if (!app.result.candidates[n]) return;
  const hadFocus = $('candidates').contains(document.activeElement);
  app.index = n;
  const r = app.result,
    c = hit();
  $('candidates').innerHTML = r.candidates
    .map(
      (h, i) =>
        '<button data-n="' +
        i +
        '" aria-label="候选 ' +
        (i + 1) +
        '，第 ' +
        h.page +
        ' 页，' +
        esc(h.tag) +
        '" aria-pressed="' +
        (i === n) +
        '"><span class="rank-num">0' +
        (i + 1) +
        '</span>第 ' +
        h.page +
        ' 页<span class="ctype">' +
        esc(h.tag) +
        '</span></button>',
    )
    .join('');
  if (hadFocus) $('candidates').children[n].focus({ preventScroll: true });
  const outside = r.document_gaps.length > 0 && c.kind !== 'image' && !c.table;
  const kind = outside ? 'incomplete' : c.state;
  const name = outside ? '还缺依据' : c.label;
  const title = outside ? '提取的文字里还没找到对应条件' : c.title;
  const sub = outside ? '下面仍会列出最接近的页面，引用前请核对原图。' : c.note;
  const gaps = [...new Set([...r.document_gaps, ...c.gaps, ...r.notes])];
  $('answer').innerHTML =
    '<div class="assessment ' +
    esc(kind) +
    '"><div class="assess-header"><span class="status">' +
    icon({ match: 'match', different: 'diff', incomplete: 'warn' }[kind] || 'find') +
    esc(name) +
    '</span><span class="scopetag">PDF 第 ' +
    c.page +
    ' 页 · ' +
    esc(c.tag) +
    '</span></div><h2>' +
    highlightTitle(title) +
    '</h2><p>' +
    esc(sub) +
    '</p>' +
    (gaps.length
      ? '<ul class="gaps">' + gaps.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>'
      : '') +
    '</div>';
  if (c.condition) {
    const section = document.createElement('div');
    section.className = 'condition';
    section.innerHTML =
      '<button id="condition-open" aria-controls="condition-text" aria-expanded="false">这几列的条件是什么？' +
      icon('down') +
      '</button><div id="condition-text" hidden><div class="light">同页提到这张表和列名的段落</div><div class="quote">' +
      esc(c.condition.quote) +
      '</div></div>';
    $('answer').firstElementChild.appendChild(section);
    clickOf('condition-open', async () => {
      const show = $('condition-text').hidden;
      if (view.page !== c.page || view.clip) await loadPage(c.page, true);
      if (hit() !== c) return;
      $('condition-text').hidden = !show;
      $('condition-open').setAttribute('aria-expanded', String(show));
      view.heat = false;
      view.marks = true;
      view.word = null;
      view.cell = null;
      view.condition = show;
      paint();
      focusPage();
    });
  }
  if (c.links?.length) {
    const more = document.createElement('div');
    more.className = 'further';
    more.innerHTML =
      '<div class="light">表头与行名还指向这些位置</div>' +
      c.links
        .map(
          (x, i) =>
            '<button class="hint" aria-pressed="false" data-cross="' +
            x.page +
            '" data-order="' +
            i +
            '">' +
            esc(x.tag) +
            ' · 第 ' +
            x.page +
            ' 页' +
            (x.linked_table ? ' · ' + esc(x.linked_table.tag) : '') +
            ' ↗</button>',
        )
        .join('') +
      '<div class="quote" id="cross-quote" hidden></div>';
    $('answer').firstElementChild.appendChild(more);
    more.addEventListener('click', async (e) => {
      const b = queryButtonTarget(e, 'data-cross');
      if (!b) return;
      const to = c.links[Number(b.dataset.order)];
      if (view.link === to) await loadPage(c.page, true);
      else await loadPage(to.page, true, to);
      if (slow()) scrollToPart($('viewer'));
    });
  }
  const t = c.table;
  if (t) {
    const header = t.columns
      .map(
        (x, j) =>
          '<th scope="col" class="' + (j === t.col ? 'asked' : '') + '">' + esc(x || '') + '</th>',
      )
      .join('');
    const body = t.rows
      .map((z, i) => {
        const cells = z
          .slice(1)
          .map((x, k) => {
            const j = k + 1;
            const cls =
              i === t.row && j === t.col
                ? 'picked'
                : t.hits.some(([a, b]) => a === i && b === j)
                  ? 'other'
                  : '';
            const name = [z[0], t.columns[j], x].join(' · ');
            return (
              '<td><button type="button" class="' +
              cls +
              '" data-at="' +
              i +
              ',' +
              j +
              '" aria-label="' +
              esc(name) +
              '" title="' +
              esc(name) +
              '">' +
              esc(x) +
              '</button></td>'
            );
          })
          .join('');
        return (
          '<tr class="' +
          (i === t.row || t.mentioned?.includes(i) ? 'focus-row' : '') +
          '"><th scope="row">' +
          esc(z[0]) +
          '</th>' +
          cells +
          '</tr>'
        );
      })
      .join('');
    $('extract').innerHTML =
      '<div class="subhead"><h3>' +
      esc(c.tag) +
      ' · 原表读数</h3><small>点数字，在原页定位</small></div><div class="tablebox"><table class="data" aria-label="' +
      esc(c.tag) +
      ' 原表读数"><thead><tr>' +
      header +
      '</tr></thead><tbody>' +
      body +
      '</tbody></table></div><p class="caption">' +
      esc(c.caption) +
      '</p>';
  } else {
    $('extract').innerHTML =
      '<div class="subhead"><h3>' +
      esc(c.tag) +
      (c.quote ? ' · 原文摘录' : '') +
      '</h3>' +
      (c.quote.includes('[…]') ? '<small>[…] 表示省略</small>' : '') +
      '</div>' +
      (c.quote
        ? '<div class="quote" lang="en">' +
          esc(c.quote).replaceAll('\n[…]\n', '<span class="cut">[…]</span>') +
          '</div>'
        : '<p>这页只有图像。可切到整页浏览，再放大需要的区域。</p>');
  }
  if (c.adjacent) {
    const near = c.adjacent;
    const trace = document.createElement('div');
    trace.className = 'other-table';
    trace.innerHTML =
      '<b>' +
      esc(near.tag) +
      ' · ' +
      esc(near.row[0]) +
      ' / ' +
      esc(near.columns[near.column]) +
      '　' +
      esc(near.row[near.column]) +
      '</b><p>' +
      esc(near.caption) +
      '</p>';
    $('extract').appendChild(trace);
  }
  renderClips();
  const words = '<p><b>实际检索用语</b><br>' + esc(r.search) + '</p>';
  const rank = Object.entries(r.rankings)
    .map(
      ([k, nums]) =>
        '<span>' +
        (k === r.method ? '● ' : '') +
        METHODS[k] +
        '</span><span>' +
        nums.join(' · ') +
        '</span>',
    )
    .join('');
  $('methods').innerHTML =
    '<p>本次用时 ' +
    r.seconds +
    ' 秒。按 PDF 文件中的顺序计页，最多显示三页。' +
    (r.mode === 'text' ? '使用 Granite 97M R2 与关键词。' : '只按关键词查找。') +
    '</p>' +
    words +
    '<p><b>从最相关的页开始</b></p><div class="ranklist">' +
    rank +
    '</div>';
  if (r.reopened)
    $('methods').firstElementChild.textContent = '已从原文件重读摘录和坐标。页序沿用保存时的结果。';
  loadPage(c.page, true);
}
clickOf('examples-list', async (e) => {
  const b = queryButtonTarget(e, 'data-example');
  if (!b) return;
  const i = +b.dataset.example;
  await showDemo(i);
  $('examples-list').children[i]?.focus({ preventScroll: true });
});
clickOf('candidates', (e) => {
  const b = queryButtonTarget(e, 'data-n');
  if (b) select(+b.dataset.n);
});
clickOf('extract', async (e) => {
  const b = queryButtonTarget(e, 'data-at');
  if (!b) return;
  const c = hit(),
    t = c.table;
  if (!t) return;
  const [i, j] = b.dataset.at.split(',').map(Number);
  if (view.page !== c.page || view.clip) await loadPage(c.page, true);
  if (hit() !== c) return;
  view.heat = false;
  view.marks = true;
  view.word = null;
  view.condition = false;
  if ($('condition-text')) {
    $('condition-text').hidden = true;
    $('condition-open').setAttribute('aria-expanded', 'false');
  }
  view.cell = t.origin[i + 1][j];
  document.querySelectorAll('[data-at]').forEach((z) => z.classList.toggle('cellactive', z === b));
  paint();
  focusPage();
  info(t.rows[i][0] + ' · ' + t.columns[j] + '   ' + t.rows[i][j]);
  if (matchMedia('(max-width:940px)').matches) scrollToPart($('viewer'));
});
clickOf('copy', async () => {
  const text =
    hit().citation +
    (view.condition && hit().condition ? '\n[…]\n' + hit().condition.quote : '') +
    (view.link
      ? '\n\nPDF 第 ' + view.link.page + ' 页 · ' + view.link.tag + '\n' + view.link.quote
      : '') +
    clipText();
  try {
    await navigator.clipboard.writeText(text);
    info('已复制原文和 PDF 页码');
  } catch {
    modal(
      '复制原文',
      '<label class="field" for="selection">选中文字后复制</label><textarea id="selection" rows="8" readonly>' +
        esc(text) +
        '</textarea>',
    );
    $('selection').select();
  }
});
clickOf('save', () => {
  const data = {
    ...app.result,
    selected_page: hit().page,
    visible_page: view.page,
    manual_excerpts: currentClips().items,
  };
  delete data.focus_excerpt;
  if (view.clip) data.focus_excerpt = currentClips().items.indexOf(view.clip.source);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob),
    link = document.createElement('a');
  link.href = url;
  link.download = '查原页-' + app.result.source.sha256.slice(0, 8) + '-p' + hit().page + '.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 7500);
  info('已请求下载核对记录。文件含问题和原文摘录。');
});
clickOf('jump', () => scrollToPart($('viewer')));
clickOf('jump-back', () => scrollToPart($('request')));
