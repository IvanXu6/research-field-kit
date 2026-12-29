/* Reader excerpts stay separate from the original result and page order. */
const clipCache = new WeakMap();
function currentClips() {
  if (!clipCache.has(app.result)) {
    const { manual_excerpts = [] } = app.result;
    clipCache.set(app.result, { items: [...manual_excerpts], deleted: null });
  }
  return clipCache.get(app.result);
}
function clipText() {
  return currentClips()
    .items.map((x) => '\n\nPDF 第 ' + x.page + ' 页 · 我选的原文\n' + x.quote)
    .join('');
}
function renderClips() {
  const { items, deleted } = currentClips(),
    box = $('clips');
  $('copy').disabled = !hit().quote && !items.length;
  box.hidden = !items.length && !deleted;
  box.innerHTML =
    (items.length
      ? '<div class="row clip-head"><h3>我选的原文</h3><small>随当前问题复制和保存</small></div>'
      : '') +
    items
      .map(
        (x, i) =>
          '<section><div class="row"><button class="link" data-show-clip="' +
          i +
          '">第 ' +
          x.page +
          ' 页 · 回看原文 ↗</button><button class="link" data-drop-clip="' +
          i +
          '" aria-label="移除第 ' +
          (i + 1) +
          ' 条补充摘录">移除</button></div><p>' +
          esc(x.quote) +
          '</p></section>',
      )
      .join('') +
    (deleted
      ? '<div class="row undone"><span>已移除第 ' +
        deleted.entry.page +
        ' 页的摘录</span><button class="link" id="restore-clip">撤销移除</button></div>'
      : '');
  if (deleted)
    clickOf('restore-clip', () => {
      const record = currentClips();
      record.items.splice(record.deleted.index, 0, record.deleted.entry);
      const i = record.deleted.index;
      record.deleted = null;
      renderClips();
      $('clips')
        .querySelector('[data-show-clip="' + i + '"]')
        .focus({ preventScroll: true });
      info('已恢复摘录');
    });
}
async function focusClip(entry, scroll = true) {
  const clip = { source: entry, cues: [], marks: entry.marks, kind: 'reader', page: entry.page };
  if (view.page !== entry.page || !view.ready) {
    await loadPage(entry.page, true, null, clip);
  } else {
    view.clip = clip;
    view.marks = true;
    view.word = null;
    view.heat = false;
    updatePageControls();
    paint();
    focusPage();
  }
  if (scroll && slow()) scrollToPart($('viewer'));
}
clickOf('clips', async (e) => {
  const show = queryButtonTarget(e, 'data-show-clip'),
    drop = queryButtonTarget(e, 'data-drop-clip');
  const record = currentClips();
  if (show) await focusClip(record.items[Number(show.dataset.showClip)]);
  if (drop) {
    const index = Number(drop.dataset.dropClip),
      entry = record.items.splice(index, 1)[0];
    record.deleted = { entry, index };
    if (view.clip?.source === entry) {
      view.clip = null;
      updatePageControls();
      paint();
      focusPage();
    }
    renderClips();
    $('restore-clip').focus({ preventScroll: true });
  }
});
async function pageWords(page) {
  return request('/api/words', { body: { doc: app.result.source.sha256, page } });
}
const literal = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u00ad]/gu, '');
function pageMatches(lines, phrase) {
  const needle = literal(phrase);
  if (!needle) return [];
  // Keep original source positions, including line breaks and printed hyphens.
  const matches = [];
  for (const bridge of [false, true]) {
    let raw = '',
      pos = [];
    lines.forEach((z, n) => {
      let value = literal(z.text);
      if (bridge && /[a-z]-$/i.test(value) && /^[a-z]/.test(lines[n + 1]?.text || ''))
        value = value.slice(0, -1);
      raw += value;
      for (let i = 0; i < value.length; i++) pos.push(n);
    });
    const seen = new Set();
    for (let i = raw.indexOf(needle); i >= 0; i = raw.indexOf(needle, i + needle.length)) {
      const x = pos[i],
        y = pos[i + needle.length - 1],
        id = x + '-' + y;
      if (!seen.has(id)) matches.push([x, y]);
      seen.add(id);
    }
    if (matches.length) break;
  }
  return matches;
}
function picker(lines, page) {
  if (!lines.length) {
    modal(
      '第 ' + page + ' 页 · 页内找原文',
      '<p>这页没有可提取的文字。请放大原图核对，或换一份含文字的 PDF。</p><div class="foot"><button id="no-words" class="primary">回到原页</button></div>',
    );
    clickOf('no-words', dismiss);
    return;
  }
  modal(
    '第 ' + page + ' 页 · 页内找原文',
    '<label for="phrase" class="offscreen">这一页的原词</label><div class="row clip-query"><input type="search" id="phrase" placeholder="输入这页上看到的原词" autocomplete="off" maxlength="220">' +
      '<button id="prev-hit" class="icon" aria-label="上一处" title="上一处">' +
      icon('left') +
      '</button><button id="next-hit" class="icon" aria-label="下一处" title="下一处">' +
      icon('right') +
      '</button></div>' +
      '<p id="clip-status" role="status"></p><div id="pick-range" hidden><div id="clip-quote" tabindex="0" aria-label="将加入的原文"></div>' +
      '<div class="range-tools"><button id="above">上加一行</button><button id="below">下加一行</button><button id="paragraph">选整段</button><button id="reset-lines">还原</button></div></div>' +
      '<p class="dialog-note">只在当前页查找。新摘录保留原页码，和已有证据一起复制、保存。</p>' +
      '<div class="foot"><button class="ghost" id="stop-pick">取消</button><button class="primary" id="add-clip">加入摘录</button></div>',
  );
  let hits = [],
    index = 0,
    a = 0,
    b = 0;
  const field = $('phrase');
  function repaint(reset = false) {
    const found = hits.length > 0;
    $('pick-range').hidden = !found;
    $('prev-hit').disabled = $('next-hit').disabled = hits.length < 2;
    $('add-clip').disabled = !found;
    if (!found) {
      $('clip-status').textContent = literal(field.value)
        ? '这页提取的文字里没有这个词。可以缩短到几个字再试。'
        : '支持跨行查找，英文不分大小写。';
      return;
    }
    const [x, y] = hits[index];
    if (reset) {
      a = x;
      b = y;
    }
    const before = lines
      .slice(a, x)
      .map((v) => v.text)
      .join('\n');
    const after = lines
      .slice(y + 1, b + 1)
      .map((v) => v.text)
      .join('\n');
    const target = lines
      .slice(x, y + 1)
      .map((v) => v.text)
      .join('\n');
    $('clip-status').textContent =
      '第 ' + (index + 1) + ' / ' + hits.length + ' 处　·　已选 ' + (b - a + 1) + ' 行';
    const pane = $('clip-quote');
    pane.innerHTML =
      (before ? esc(before) + '\n' : '') +
      '<mark>' +
      esc(target) +
      '</mark>' +
      (after ? '\n' + esc(after) : '');
    pane.scrollTop = reset ? 0 : pane.scrollHeight;
    $('above').disabled = a <= 0;
    $('below').disabled = b >= lines.length - 1;
    $('reset-lines').disabled = a === x && b === y;
    $('paragraph').disabled =
      lines[x].block !== lines[y].block ||
      (lines[a - 1]?.block !== lines[x].block && lines[b + 1]?.block !== lines[y].block);
    $('add-clip').disabled = currentClips().items.some(
      (z) => z.page === page && z.start === a + 1 && z.end === b + 1,
    );
    $('add-clip').textContent = $('add-clip').disabled ? '已加入' : '加入摘录';
  }
  const step = (n) => {
    if (hits.length) {
      index = (index + n + hits.length) % hits.length;
      repaint(true);
    }
  };
  field.addEventListener('input', () => {
    index = 0;
    hits = pageMatches(lines, field.value);
    repaint(true);
  });
  field.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) $('add-clip').click();
    else step(e.shiftKey ? -1 : 1);
  });
  clickOf('prev-hit', () => step(-1));
  clickOf('next-hit', () => step(1));
  clickOf('above', () => {
    a--;
    repaint();
    $('clip-quote').scrollTop = 0;
  });
  clickOf('below', () => {
    b++;
    repaint();
  });
  clickOf('paragraph', () => {
    [a, b] = hits[index];
    const block = lines[a].block;
    while (a > 0 && lines[a - 1].block === block) a--;
    while (b + 1 < lines.length && lines[b + 1].block === block) b++;
    repaint();
    $('clip-quote').scrollTop = 0;
  });
  clickOf('reset-lines', () => repaint(true));
  clickOf('stop-pick', dismiss);
  clickOf('add-clip', async () => {
    if (!hits.length) return;
    const part = lines.slice(a, b + 1);
    const entry = {
      page,
      start: a + 1,
      end: b + 1,
      quote: part.map((z) => z.text).join('\n'),
      marks: part.filter((z) => z.box).map((z) => ({ box: z.box, role: 'line' })),
      origin: 'reader',
    };
    currentClips().items.push(entry);
    dismiss();
    renderClips();
    await focusClip(entry, false);
    info('已加入第 ' + page + ' 页摘录，可在“我选的原文”里移除');
  });
  repaint();
  field.focus();
}
async function findOnPage() {
  if (!app.result || app.reading || dialog.open) return;
  const doc = app.result,
    page = view.page,
    seq = view.seq;
  if (!page) return;
  modal('页内找原文', '<p class="inline"><i class="spin"></i>正在读取第 ' + page + ' 页</p>');
  try {
    const data = await pageWords(page);
    if (app.result === doc && seq === view.seq && dialog.open) picker(data.lines, page);
  } catch (error) {
    if (dialog.open)
      failure(error.message, () => {
        dismiss();
        findOnPage();
      });
  }
}
clickOf('find-page', findOnPage);
$('view').addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    findOnPage();
  }
});
$('record-upload').addEventListener('change', async () => {
  const file = $('record-upload').files[0];
  $('record-upload').value = '';
  if (!file || !app.loaded || app.reading) return;
  const saved = $('ask')?.value || '',
    mode = document.querySelector('#options [aria-pressed="true"]')?.dataset.mode || 'text';
  try {
    if (file.size > 8 * 1024 * 1024) throw Error('请打开 8 MB 以内的查原页 JSON 记录。');
    const record = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
    app.reading = true;
    modal('正在核对记录', '<p>正在从这份 PDF 重读原文与坐标…</p>');
    const data = await request('/api/reopen', { body: { doc: app.loaded.sha256, record } });
    app.reading = false;
    app.result = data;
    app.job = null;
    dialog.close();
    layout(data.candidates.findIndex((x) => x.page === data.selected_page));
    const link = hit().links?.find((x) => x.page === data.visible_page);
    if (link || data.visible_page !== data.selected_page)
      await loadPage(data.visible_page, true, link || null);
    if (Number.isInteger(data.focus_excerpt))
      await focusClip(currentClips().items[data.focus_excerpt], false);
    questionTop();
    info('已从原 PDF 还原摘录，页序沿用保存的记录');
  } catch (e) {
    app.reading = false;
    editQuestion(saved, mode, e instanceof SyntaxError ? '请选择查原页导出的 JSON 记录。' : e.message);
  }
});
