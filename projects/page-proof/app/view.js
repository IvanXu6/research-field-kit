const view = {
  page: 0,
  url: null,
  seq: 0,
  w: 1,
  h: 1,
  s: 1,
  x: 0,
  y: 0,
  fit: 1,
  marks: true,
  heat: false,
  word: null,
  cell: null,
  condition: false,
  mode: 'fit',
  ready: false,
};
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const visibleHit = () =>
  view.clip || view.link || (app.result && hit().page === view.page ? hit() : null);
const viewport = () => $('view').getBoundingClientRect();
const pc = (n) => (100 * n).toFixed(5) + '%';
const slow = () => matchMedia('(max-width:940px)').matches;
function updatePageControls() {
  const c = visibleHit();
  $('num').value = view.page;
  $('prev').disabled = view.page <= 1;
  $('next').disabled = view.page >= app.result.source.pages;
  $('back').hidden = !!c && !view.link && !view.clip;
  $('focus').disabled = !c || (!c.marks.length && !c.cues.length);
  $('heat').hidden = !c || !c.cues.length;
  $('toggle').disabled = !c;
}
async function loadPage(num, focus = false, link = null, clip = null) {
  if (!app.result || !Number.isInteger(num) || num < 1 || num > app.result.source.pages) {
    $('num').value = view.page;
    info('请填写文档范围内的页码');
    return;
  }
  const seq = ++view.seq,
    prev = view.url;
  view.page = num;
  view.ready = false;
  view.cell = null;
  view.word = null;
  view.heat = false;
  view.marks = true;
  view.condition = false;
  view.link = link;
  view.clip = clip;
  if ($('cross-quote')) {
    $('cross-quote').hidden = !link;
    $('cross-quote').textContent = link ? link.quote : '';
    for (const b of document.querySelectorAll('[data-cross]'))
      press(b, !!link && Number(b.dataset.cross) === link.page);
  }
  if ($('condition-text')) {
    $('condition-text').hidden = true;
    $('condition-open').setAttribute('aria-expanded', 'false');
  }
  document.querySelectorAll('.cellactive').forEach((z) => z.classList.remove('cellactive'));
  updatePageControls();
  $('waiting').hidden = false;
  $('paper').style.visibility = 'hidden';
  $('map').hidden = true;
  $('cues').hidden = true;
  $('legend').textContent = '';
  let src;
  try {
    {
      const payload = await request(
        '/api/page?doc=' + app.result.source.sha256 + '&p=' + num + '&size=2400',
        { binary: true },
      );
      src = URL.createObjectURL(payload);
    }
    const im = new Image();
    im.src = src;
    await im.decode();
    if (seq !== view.seq) {
      if (src.startsWith('blob:')) URL.revokeObjectURL(src);
      return;
    }
    view.url = src;
    view.w = im.naturalWidth;
    view.h = im.naturalHeight;
    $('page').src = src;
    $('map-image').src = src;
    $('page').alt = app.result.source.name + '，PDF 第 ' + num + ' 页';
    if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
    $('waiting').hidden = true;
    $('paper').style.visibility = 'visible';
    view.ready = true;
    if (visibleHit() && !visibleHit().marks.length && visibleHit().cues.length) view.heat = true;
    paint();
    if (focus && visibleHit() && visibleHit().marks.length) focusPage();
    else fitPage();
  } catch (e) {
    if (seq === view.seq) {
      $('waiting').hidden = true;
      info(e.message || '打不开这一页，请重试。');
    }
    if (src?.startsWith('blob:')) URL.revokeObjectURL(src);
  }
}
function draw() {
  if (!view.ready) return;
  const rr = viewport(),
    ww = rr.width,
    hh = rr.height;
  view.fit = Math.min((ww - 26) / view.w, (hh - 34) / view.h);
  view.s = clamp(view.s, view.fit, view.fit * 9);
  const w = view.w * view.s,
    h = view.h * view.s;
  const { style: p } = $('paper');
  view.x = w < ww ? (ww - w) / 2 : clamp(view.x, ww - w - 10, 10);
  view.y = h < hh ? (hh - h) / 2 : clamp(view.y, hh - h - 10, 10);
  p.width = w + 'px';
  p.height = h + 'px';
  p.transform = 'translate3d(' + view.x + 'px,' + view.y + 'px,0)';
  $('scale').textContent = Math.round((view.s / view.fit) * 100) + '%';
  $('smaller').disabled = view.s < view.fit * 1.005;
  $('bigger').disabled = view.s >= view.fit * 8.995;
  $('viewer').classList.toggle('zoomed', view.s > view.fit * 1.015);
  $('map').hidden = view.s <= view.fit * 1.1;
  if (!$('map').hidden) {
    const mw = $('map-image').clientWidth,
      mh = (mw * view.h) / view.w;
    const r = $('window').style;
    r.left = 3 + Math.max(0, (-view.x / w) * mw) + 'px';
    r.top = 3 + Math.max(0, (-view.y / h) * mh) + 'px';
    r.width = mw * Math.min(1, ww / w) + 'px';
    r.height = mh * Math.min(1, hh / h) + 'px';
  }
  press($('fit'), view.mode === 'fit');
  press($('focus'), view.mode === 'focus');
}
function centerTo(rect, margin, kind, maxZoom = 5) {
  if (!view.ready) return;
  const rr = viewport();
  const [left, top, right, bottom] = rect;
  const fit = Math.min((rr.width - 26) / view.w, (rr.height - 34) / view.h);
  const targetW = Math.min(1, right - left + 2 * margin);
  const targetH = Math.min(1, bottom - top + 1.7 * margin);
  view.s = Math.max(
    fit,
    Math.min(
      fit * maxZoom,
      (rr.width - 20) / (view.w * targetW),
      (rr.height - 40) / (view.h * targetH),
    ),
  );
  view.x = rr.width / 2 - (view.w * view.s * (left + right)) / 2;
  view.y = rr.height * 0.465 - (view.h * view.s * (top + bottom)) / 2;
  view.mode = kind;
  draw();
}
function fitPage() {
  if (!view.ready) return;
  const r = viewport();
  view.s = Math.min((r.width - 26) / view.w, (r.height - 34) / view.h);
  view.mode = 'fit';
  draw();
}
function bounds(boxes) {
  return [0, 1, 2, 3].map((_, i) => (i < 2 ? Math.min : Math.max)(...boxes.map((v) => v[i])));
}
function focusPage() {
  const h = visibleHit();
  if (!h || !view.ready) return fitPage();
  if (view.heat) {
    const spots = view.word === null ? h.cues : h.cues.filter((x) => x.term === view.word);
    if (spots.length) return centerTo(bounds(spots.map((x) => x.box)), 0.075, 'focus', 3.6);
  }
  if (view.condition && h.condition)
    return centerTo(bounds(h.condition.marks.map((x) => x.box)), 0.035, 'focus', 3.7);
  if (view.cell && h.table) {
    const r = bounds(h.table.origin.flat().filter(Boolean));
    return centerTo(
      [r[0], Math.min(r[1], view.cell[1]), r[2], Math.max(r[3], view.cell[3])],
      0.025,
      'focus',
      4.1,
    );
  }
  if (h.table) {
    const boxes = h.table.origin.flat().filter(Boolean);
    if (h.adjacent) {
      boxes.push(...h.adjacent.boxes.map((m) => m.box), ...h.adjacent.marks.map((m) => m.box));
      return centerTo(bounds(boxes), 0.035, 'focus', 4.1);
    }
    if (boxes.length) return centerTo(bounds(boxes), 0.048, 'focus', 4.4);
  }
  if (h.kind === 'figure') {
    const a = h.marks.filter((x) => x.role === 'head');
    if (a.length) {
      const b = bounds(a.map((x) => x.box));
      b[1] = Math.max(0, b[1] - Math.min(0.34, (b[2] - b[0]) * 0.84));
      return centerTo(b, 0.024, 'focus', 3.6);
    }
  }
  if (h.marks.length) return centerTo(bounds(h.marks.map((x) => x.box)), 0.055, 'focus', 3.1);
  fitPage();
}
function paint() {
  const h = visibleHit();
  let marks = [];
  let legend = '';
  if (h) {
    if (view.clip) {
      marks = h.marks;
      legend = '<span class="key alt">我选的原文</span>';
    } else if (view.heat) {
      marks = h.cues;
      legend = '<span class="key v">图像匹配区域</span>';
    } else if (view.link) {
      marks = h.marks;
      legend = '<span class="key">延伸核对 · ' + esc(h.tag) + '</span>';
    } else if (view.condition && h.condition) {
      marks = h.condition.marks;
      legend = '<span class="key alt">文中的实验条件</span>';
    } else {
      marks = h.marks.slice();
      if (view.cell) marks.push({ box: view.cell, role: 'selected' });
      if (h.table) {
        if (marks.some((x) => x.role === 'value')) legend = '<span class="key">要查的值</span>';
        if (!legend && marks.some((x) => x.role === 'head'))
          legend = '<span class="key">相关表头</span>';
        if (marks.some((x) => x.role === 'other')) legend += '<span class="key alt">数字在别处</span>';
      } else {
        if (marks.some((x) => x.role === 'head')) legend = '<span class="key">表头与行名</span>';
        if (marks.some((x) => x.role === 'line')) legend += '<span class="key alt">原文摘录</span>';
      }
    }
  }
  $('legend').innerHTML = !view.marks ? '已隐藏标记' : legend || 'PDF 物理页码';
  $('marks').hidden = !view.marks;
  $('marks').innerHTML = marks
    .map((item) => {
      const [x, y, a, b] = item.box;
      return (
        '<span class="mark ' +
        item.role +
        (view.word && view.word !== item.term ? ' muted' : '') +
        '" style="left:' +
        pc(x - 0.0017) +
        ';top:' +
        pc(y - 0.0008) +
        ';width:' +
        pc(a - x + 0.0034) +
        ';height:' +
        pc(b - y + 0.0016) +
        '"></span>'
      );
    })
    .join('');
  press($('toggle'), view.marks);
  press($('heat'), view.heat);
  $('cues').hidden = !view.heat || !h || !h.cues.length;
  if (!$('cues').hidden)
    $('cues').innerHTML =
      '<p>点击检索词查看模型匹配最强的局部。范围是估计值，请按原图核实。</p>' +
      h.cues
        .map(
          (z, i) =>
            '<button data-word="' +
            i +
            '" aria-pressed="' +
            (z.term === view.word) +
            '">' +
            esc(z.term) +
            '</button>',
        )
        .join('');
}
function zoomBy(factor, cx, cy) {
  if (!view.ready) return;
  const r = viewport();
  cx = cx ?? r.width / 2;
  cy = cy ?? r.height / 2;
  const s = clamp(view.s * factor, view.fit, view.fit * 9),
    k = s / view.s;
  view.x = cx - (cx - view.x) * k;
  view.y = cy - (cy - view.y) * k;
  view.s = s;
  view.mode = s <= view.fit * 1.005 ? 'fit' : 'free';
  draw();
}
function move(step) {
  const n = view.page + step;
  if (n <= app.result.source.pages && n >= 1) loadPage(n);
}
function wide(on) {
  $('viewer').classList.toggle('wideview', on);
  document.body.classList.toggle('locked', on);
  $('full').innerHTML = icon(on ? 'exit' : 'full');
  $('full').setAttribute('aria-label', on ? '退出放大' : '放大窗口');
  $('full').title = on ? '退出放大' : '放大窗口';
  $('work').firstElementChild.inert = on;
  document.querySelector('.head').inert = on;
  resize();
  $('full').focus({ preventScroll: true });
}
function resize() {
  if (!$('view')) return;
  if (view.mode === 'fit') fitPage();
  else if (view.mode === 'focus') focusPage();
  else draw();
}
new ResizeObserver(resize).observe($('view'));
clickOf('focus', () => {
  view.cell = null;
  view.word = null;
  view.marks = true;
  document.querySelectorAll('.cellactive').forEach((el) => el.classList.remove('cellactive'));
  paint();
  focusPage();
});
clickOf('full', () => wide(!$('viewer').classList.contains('wideview')));
['fit', 'scale', 'map'].forEach((id) => clickOf(id, fitPage));
clickOf('smaller', () => zoomBy(1 / 1.34));
clickOf('bigger', () => zoomBy(1.34));
clickOf('prev', () => move(-1));
clickOf('next', () => move(1));
clickOf('back', () => loadPage(hit().page, true));
clickOf('toggle', () => {
  view.marks = !view.marks;
  paint();
});
clickOf('heat', () => {
  view.heat = !view.heat;
  view.word = null;
  view.marks = true;
  view.cell = null;
  paint();
  if (view.heat) fitPage();
  else focusPage();
});
clickOf('cues', (e) => {
  const b = queryButtonTarget(e, 'data-word');
  if (!b) return;
  const word = hit().cues[Number(b.dataset.word)].term;
  view.word = word === view.word ? null : word;
  view.marks = true;
  paint();
  focusPage();
  $('cues')
    .querySelector('[data-word="' + b.dataset.word + '"]')
    ?.focus({ preventScroll: true });
});
$('num').addEventListener('focus', () => $('num').select());
$('num').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('num').blur();
});
$('num').addEventListener('change', () => loadPage(Number($('num').value)));
window.addEventListener('keydown', (e) => {
  if (
    $('dialog').open ||
    e.target.closest('textarea,input,select') ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey
  )
    return;
  if (e.key === 'Escape' && $('viewer').classList.contains('wideview')) return wide(false);
  if (!$('viewer').contains(e.target)) return;
  if (e.key === 'ArrowRight') move(1);
  else if (e.key === 'ArrowLeft') move(-1);
  else if (e.key === '+' || e.key === '=') zoomBy(1.3);
  else if (e.key === '-') zoomBy(0.77);
  else if (e.key === '0') fitPage();
  else return;
  e.preventDefault();
});
const surface = $('view'),
  points = new Map();
const dist = () => {
  const [a, b] = [...points.values()];
  return Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
};
surface.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !view.ready) return;
  surface.setPointerCapture(e.pointerId);
  points.set(e.pointerId, { x: e.clientX, y: e.clientY });
  surface.classList.add('dragging');
});
surface.addEventListener('pointermove', (e) => {
  if (!points.has(e.pointerId)) return;
  const old = points.get(e.pointerId),
    d = points.size === 2 ? dist() : 1;
  points.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (points.size === 2) {
    const r = viewport(),
      [a, b] = [...points.values()];
    zoomBy(dist() / d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
  } else if (points.size === 1 && view.s > view.fit * 1.005) {
    view.x += e.clientX - old.x;
    view.y += e.clientY - old.y;
    view.mode = 'free';
    draw();
  }
});
for (const evt of ['pointercancel', 'pointerup', 'lostpointercapture'])
  surface.addEventListener(evt, (e) => {
    points.delete(e.pointerId);
    if (!points.size) surface.classList.remove('dragging');
  });
surface.addEventListener('dblclick', (e) => {
  const r = viewport();
  if (view.s > view.fit * 1.4) fitPage();
  else zoomBy(2.6, e.clientX - r.left, e.clientY - r.top);
});
surface.addEventListener(
  'wheel',
  (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const r = viewport();
    zoomBy(e.deltaY < 0 ? 1.13 : 1 / 1.13, e.clientX - r.left, e.clientY - r.top);
  },
  { passive: false },
);
