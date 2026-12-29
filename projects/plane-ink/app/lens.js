'use strict';
const $ = (id) => document.getElementById(id);
const payload = JSON.parse($('bundle').textContent);
const panels = ['A', 'B'],
  canvases = [$('left'), $('right')],
  images = [$('a'), $('b')];
let source = null,
  record = null,
  picking = false,
  pending = [],
  cursor = null,
  drag = null,
  showMatches = false,
  removed = null;
const dims = [null, null],
  hashes = [null, null],
  urls = [null, null],
  loading = [0, 0];
const fit = (x, min, max) => Math.min(max, Math.max(min, x));
const sizeAt = (i) => dims[i];
const both = () => Boolean(dims[0] && dims[1]);
const ready = () => Boolean(record?.matrix) && !picking;
const notice = (message = '', warn = false) => {
  $('message').textContent = message;
  $('message').classList.toggle('warn', warn);
};
const inside = (p, i) => !!p && p[0] >= 0 && p[1] >= 0 && p[0] < dims[i][0] && p[1] < dims[i][1];
const format = (p) => p.map((n) => n.toFixed(1)).join(', ');
const base = () => ({
  schema: 'plane-ink/1',
  sha256: hashes.slice(),
  sizes: dims.map((d) => d.slice()),
  method: 'manual',
  matrix: null,
  tracks: [],
  matches: [],
  boundary: [],
  anchors: [],
});
function project([x, y], m = record.matrix) {
  const z = m[2][0] * x + m[2][1] * y + m[2][2];
  if (Math.abs(z) < 1e-9) return null;
  const p = m.slice(0, 2).map((r) => (r[0] * x + r[1] * y + r[2]) / z);
  return p.every(Number.isFinite) ? p : null;
}
function convex(p, size) {
  const area = p.map(([x, y], i) => {
    const a = p[(i + 1) % p.length],
      b = p[(i + 2) % p.length];
    return (a[0] - x) * (b[1] - y) - (a[1] - y) * (b[0] - x);
  });
  const min = 0.0015 * size[0] * size[1];
  return area.every((x) => x > min) || area.every((x) => x < -min);
}
function supported([x, y]) {
  const boundary = record.boundary;
  let low = false,
    high = false;
  for (let i = 0; i < boundary.length; i++) {
    const [ax, ay] = boundary[i],
      [bx, by] = boundary[(i + 1) % boundary.length];
    const cross = (x - ax) * (by - ay) - (y - ay) * (bx - ax);
    low ||= cross < -0.01;
    high ||= cross > 0.01;
  }
  return !(low && high);
}
function calibrate() {
  // Four pairs determine a projective map. Normalize by image width and height.
  const a = [],
    b = [],
    rows = [];
  const [[w, h], [W, H]] = dims;
  for (let k = 0; k < 8; k += 2) {
    const p = pending[k],
      q = pending[k + 1];
    a.push(p);
    b.push(q);
    const x = p[0] / w,
      y = p[1] / h,
      u = q[0] / W,
      v = q[1] / H;
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  if (!convex(a, dims[0]) || !convex(b, dims[1]))
    throw Error('四点太近、交叉或近乎共线。请沿同一个方向选四角。');
  for (let i = 0; i < 8; i++) {
    let pivot = i;
    for (let j = i + 1; j < 8; j++) if (Math.abs(rows[j][i]) > Math.abs(rows[pivot][i])) pivot = j;
    if (Math.abs(rows[pivot][i]) < 1e-8)
      throw Error('这四对位置不能确定照片角度。请换一组分得更开的点。');
    [rows[i], rows[pivot]] = [rows[pivot], rows[i]];
    const div = rows[i][i];
    rows[i] = rows[i].map((x) => x / div);
    for (let j = 0; j < 8; j++)
      if (j !== i) {
        const mul = rows[j][i];
        rows[j] = rows[j].map((x, k) => x - mul * rows[i][k]);
      }
  }
  const z = rows.map((r) => r[8]);
  const m = [
    [(z[0] * W) / w, (z[1] * W) / h, z[2] * W],
    [(z[3] * H) / w, (z[4] * H) / h, z[5] * H],
    [z[6] / w, z[7] / h, 1],
  ];
  if (Math.min(1, 1 + z[6], 1 + z[7], 1 + z[6] + z[7]) <= 0.001)
    throw Error('这组点会让照片的一部分翻转。请重新核对。');
  record = {
    ...base(),
    boundary: a,
    anchors: a.map((p, i) => p.concat(b[i])),
    matrix: m,
    tracks: record?.tracks ?? [],
  };
  cursor = null;
  pending = [];
  picking = false;
  showMatches = true;
  notice('已按四对位置重新对齐。请用第五处可辨认的细节核对。');
}
function begin() {
  if (!both()) return;
  picking = true;
  cursor = null;
  drag = null;
  pending = [];
  removed = null;
  notice();
  update();
}
function resize() {
  for (let i = 0; i < 2; i++)
    if (dims[i]) {
      const [w, h] = dims[i],
        box = $('stage' + panels[i]),
        area = $('surface' + panels[i]);
      const factor = Math.min(box.clientWidth / w, box.clientHeight / h);
      area.style.width = factor * w + 'px';
      area.style.height = factor * h + 'px';
    }
  paint();
}
function renderInk(c, i, tracks, unit) {
  let count = 0,
    miss = 0,
    outer = 0;
  for (const track of tracks) {
    let painted = [];
    const flush = () => {
      if (painted.length === 0) return;
      for (const [color, k] of [
        ['#fffdf7', 6],
        ['#ee462a', 3],
      ]) {
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.strokeStyle = c.fillStyle = color;
        c.lineWidth = k * unit;
        c.beginPath();
        if (painted.length === 1) {
          c.arc(...painted[0], 13 * unit, 0, Math.PI * 2);
          c.stroke();
        } else {
          c.moveTo(...painted[0]);
          for (const p of painted.slice(1)) c.lineTo(...p);
          c.stroke();
        }
      }
      painted = [];
    };
    for (const origin of track) {
      const p = i ? project(origin) : origin;
      if (!inside(p, i)) {
        miss++;
        flush();
        continue;
      }
      if (i && !supported(origin)) outer++;
      count++;
      painted.push(p);
    }
    flush();
  }
  return { count, miss, outer };
}
function dot(c, p, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(...p, r, 0, 2 * Math.PI);
  c.fill();
}
function badge(c, p, num, s) {
  dot(c, p, 12 * s, 'white');
  dot(c, p, 10 * s, '#00645b');
  c.fillStyle = 'white';
  c.font = 'bold ' + 12 * s + 'px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(String(num), p[0], p[1] + 0.25 * s);
}
function paint() {
  let total = 0,
    miss = 0,
    outer = 0;
  for (let i = 0; i < 2; i++) {
    $('pos' + panels[i]).textContent = '';
    if (!dims[i]) continue;
    const canvas = canvases[i],
      ctx = canvas.getContext('2d'),
      [w, h] = dims[i];
    const scale = w / Math.max(1, canvas.clientWidth);
    ctx.clearRect(0, 0, w, h);
    if (ready()) {
      if (showMatches) {
        for (const row of record.matches)
          dot(ctx, row.slice(2 * i, 2 * i + 2), 1.75 * scale, '#117fc7bc');
        const outline = record.boundary.map((p) => (i ? project(p) : p));
        if (outline.length > 2 && outline.every(Boolean)) {
          ctx.strokeStyle = '#117fc7';
          ctx.lineWidth = 1.6 * scale;
          ctx.setLineDash([6 * scale, 4 * scale]);
          ctx.beginPath();
          ctx.moveTo(...outline[0]);
          outline.slice(1).forEach((p) => ctx.lineTo(...p));
          ctx.closePath();
          ctx.stroke();
          ctx.setLineDash([]);
        }
        record.anchors.forEach((pair, k) => badge(ctx, pair.slice(i * 2, i * 2 + 2), k + 1, scale));
      }
      const stats = renderInk(ctx, i, record.tracks, scale);
      if (i) {
        total = stats.count;
        miss = stats.miss;
        outer = stats.outer;
      }
    }
    if (picking)
      for (let k = i; k < pending.length; k += 2) badge(ctx, pending[k], Math.floor(k / 2) + 1, scale);
    const active =
      cursor &&
      (picking
        ? cursor.i === i
          ? cursor.p
          : null
        : ready()
          ? i
            ? project(cursor.p)
            : cursor.p
          : null);
    if (active) {
      const [x, y] = active;
      $('pos' + panels[i]).textContent = inside(active, i) ? format(active) : '超出画面';
      ctx.strokeStyle = '#ff6332';
      ctx.lineWidth = 2 * scale;
      ctx.beginPath();
      ctx.moveTo(x - 12 * scale, y);
      ctx.lineTo(x + 12 * scale, y);
      ctx.moveTo(x, y - 12 * scale);
      ctx.lineTo(x, y + 12 * scale);
      ctx.stroke();
    }
  }
  const count = record?.tracks?.length ?? 0;
  $('png').disabled = !ready() || !total;
  $('save').disabled = !ready() || !count;
  $('count').textContent = picking
    ? '已选 ' + Math.floor(pending.length / 2) + ' / 4 对'
    : count
      ? count + ' 笔'
      : '';
  $('undo').disabled = picking ? !pending.length : !count && !removed;
  $('undo').textContent = removed ? '恢复清空' : '撤销';
  $('reset').disabled = picking ? !pending.length : !count;
  $('labelB').textContent = !ready()
    ? '在这里核对'
    : miss
      ? '部分标记超出画面'
      : outer
        ? '有标记在对应点之外'
        : '在这里核对';
}
function update() {
  const a = !!dims[0],
    b = !!dims[1];
  const name = { sift: 'SIFT', xfeat: 'XFeat', manual: '手动' }[record?.method] || '手动';
  $('mode').textContent = picking ? '手选位置' : !ready() ? '手动对齐' : name + ' 对齐';
  $('adjust').disabled = !both() || (picking && !record?.matrix);
  $('adjust').hidden = !both() || (picking && !record?.matrix);
  $('adjust').textContent = picking ? '取消校正' : '手选四点';
  $('restore').hidden = !source?.matrix || record?.method !== 'manual' || picking;
  $('show').disabled = !ready();
  $('show').hidden = !ready();
  $('show').textContent = showMatches && ready() ? '隐藏对应点' : '显示对应点';
  $('show').setAttribute('aria-pressed', String(showMatches && ready()));
  if (ready()) {
    $('title').textContent = '在 A 上标一处，到 B 上看结果';
    $('hint').textContent = '点一下做标记，按住拖动可以画线。请对照两边的文字和图案。';
  } else if (picking) {
    const k = pending.length;
    $('title').textContent =
      '第 ' + (Math.floor(k / 2) + 1) + ' 对位置 · 请点 ' + panels[k % 2] + ' 图';
    $('hint').textContent =
      k % 2
        ? '在 B 上选中 A 里刚才点过的同一处。'
        : k === 0 && record?.reason
          ? '自动定位失败。请先检查或更换照片，再手选同一平面的四角。'
          : '从左上角开始，沿边缘顺时针选择四处清晰的细节。';
  } else if (!a || !b) {
    $('title').textContent = a || b ? '再选一张，换个角度' : '让同一个标记出现在两张照片上';
    $('hint').textContent = '选两张拍到同一平面的照片。试用时先选 examples 里的 a.png，再选 b.png。';
  }
  for (let i = 0; i < 2; i++) {
    const letter = panels[i],
      has = Boolean(dims[i]);
    $('stage' + letter).classList.toggle('active', picking && pending.length % 2 === i);
    $('load' + letter).textContent = has ? '换图' : i ? '选择另一张' : '选择原图';
    $('empty' + letter).hidden = has;
    $('surface' + letter).hidden = !has;
    $('size' + letter).textContent = has
      ? dims[i].join(' × ') + ' px'
      : i
        ? '仅保留在本机'
        : '正面的图更容易选点';
    const enabled = (picking && pending.length % 2 === i) || (ready() && i === 0);
    canvases[i].classList.toggle('draw', enabled);
    canvases[i].tabIndex = enabled ? 0 : -1;
  }
  if (ready() && record.method !== 'manual') {
    $('summary').textContent = '有 ' + record.support + ' 对细节支持这次定位 · 查看依据';
    $('diagnostic').textContent =
      name +
      ' 共找到 ' +
      record.pairs +
      ' 对候选。保留的点在第二张图上的拟合偏差中位数为 ' +
      record.median_residual_px.toFixed(2) +
      ' 像素。它只描述这些点，其他位置的误差仍需核实。';
  } else {
    $('summary').textContent = ready() ? '依据手选的 4 对位置 · 查看局限' : '怎样选四对点？';
    $('diagnostic').textContent =
      '按同一顺序选角，尽量包住要标记的区域。四对点决定角度，本身不能用来检验精度。';
  }
  resize();
}

function addPoint(i, p) {
  notice();
  removed = null;
  if (picking) {
    if (pending.length % 2 !== i) return;
    pending.push(p);
    cursor = null;
    if (pending.length === 8)
      try {
        calibrate();
      } catch (e) {
        pending.pop();
        notice(e.message + ' 可以撤销上一步。', true);
      }
    update();
    const next = canvases[picking ? pending.length % 2 : 0];
    next.focus({ preventScroll: true });
    if (
      innerWidth < 721 &&
      !ready() &&
      (next.getBoundingClientRect().bottom > innerHeight || next.getBoundingClientRect().top < 0)
    )
      next.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }
  if (ready() && !i) {
    if (record.tracks.length >= 160) {
      notice('已标满 160 笔，请先导出记录。', true);
      return;
    }
    record.tracks.push([p]);
    cursor = { i, p };
    paint();
    return true;
  }
}
function point(event, i) {
  const r = canvases[i].getBoundingClientRect(),
    [w, h] = dims[i];
  return [
    fit(((event.clientX - r.left) * w) / r.width, 0, w - 0.001),
    fit(((event.clientY - r.top) * h) / r.height, 0, h - 0.001),
  ];
}
function undo() {
  if (picking) pending.pop();
  else if (removed) {
    record.tracks = removed;
    removed = null;
  } else if (ready()) record.tracks.pop();
  cursor = null;
  drag = null;
  notice();
  update();
}
function beginDrag(e, i) {
  if (!e.isPrimary || e.button !== 0 || !canvases[i].classList.contains('draw')) return;
  e.preventDefault();
  canvases[i].focus({ preventScroll: true });
  if (addPoint(i, point(e, i))) {
    drag = e.pointerId;
    canvases[i].setPointerCapture(e.pointerId);
  }
}
function move(e, i) {
  if (!e.isPrimary || !canvases[i].classList.contains('draw')) return;
  const p = point(e, i);
  cursor = { p, i };
  if (ready() && !i && drag === e.pointerId) {
    const row = record.tracks.at(-1),
      last = row.at(-1);
    if (row.length < 1800 && Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.7) row.push(p);
  }
  paint();
}
function end(e, i) {
  if (e.pointerId === drag) {
    drag = null;
    if (canvases[i].hasPointerCapture(e.pointerId)) canvases[i].releasePointerCapture(e.pointerId);
    cursor = null;
    paint();
  }
}
function moveKeys(e, i) {
  if (!canvases[i].classList.contains('draw')) return;
  if (!cursor || cursor.i !== i) cursor = { i, p: dims[i].map((x) => x / 2) };
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    addPoint(i, cursor.p.slice());
    return;
  }
  const delta = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
  if (!delta) return;
  e.preventDefault();
  cursor.p = cursor.p.map((x, k) => fit(x + delta[k] * (e.shiftKey ? 12 : 1), 0, dims[i][k] - 1));
  paint();
}
async function showImage(i, src, hash) {
  const probe = new Image();
  probe.src = src;
  await probe.decode();
  const w = probe.naturalWidth,
    h = probe.naturalHeight;
  if (w * h > 24000000 || Math.max(w, h) > 10000 || Math.min(w, h) < 32)
    throw Error('图片尺寸超出限制，请按 README 裁出需要的部分。');
  if (urls[i]?.startsWith('blob:')) URL.revokeObjectURL(urls[i]);
  urls[i] = src;
  hashes[i] = hash;
  images[i].src = src;
  await images[i].decode();
  dims[i] = [w, h];
  canvases[i].width = w;
  canvases[i].height = h;
}
async function pick(file, i) {
  if (!file) return;
  if (file.size > 28 * 1024 * 1024 || !['image/webp', 'image/png', 'image/jpeg'].includes(file.type)) {
    notice('请选择 28 MiB 内的静态 JPEG、WebP 或 PNG。', true);
    return;
  }
  if (record?.tracks.length && !confirm('更换照片会清除当前标记。已经导出需要的内容了吗？')) return;
  const id = ++loading[i];
  const src = URL.createObjectURL(file);
  try {
    notice('正在打开照片…');
    const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    if (id !== loading[i]) {
      URL.revokeObjectURL(src);
      return;
    }
    const hash = Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, '0')).join('');
    await showImage(i, src, hash);
    record = null;
    source = null;
    removed = null;
    cursor = null;
    drag = null;
    pending = [];
    notice();
    showMatches = false;
    if (both()) {
      record = base();
      begin();
    } else update();
  } catch (e) {
    URL.revokeObjectURL(src);
    notice(e.message || '无法读取图片。', true);
  }
}
function save(blob, filename) {
  if (!blob) {
    notice('图片导出失败，请缩小原图后重试。', true);
    return;
  }
  const a = document.createElement('a');
  a.download = filename;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 6000);
}
for (let i = 0; i < 2; i++) {
  const key = panels[i],
    canvas = canvases[i],
    field = $('file' + key);
  $('load' + key).onclick = $('empty' + key).onclick = () => field.click();
  field.onchange = () => {
    const f = field.files[0];
    field.value = '';
    pick(f, i);
  };
  canvas.addEventListener('pointerdown', (e) => beginDrag(e, i));
  canvas.addEventListener('pointermove', (e) => move(e, i));
  canvas.addEventListener('pointerup', (e) => end(e, i));
  canvas.addEventListener('pointercancel', (e) => end(e, i));
  canvas.addEventListener('pointerleave', () => {
    if (drag === null) {
      cursor = null;
      paint();
    }
  });
  canvas.addEventListener('keydown', (e) => moveKeys(e, i));
  canvas.addEventListener('blur', () => {
    cursor = null;
    paint();
  });
}
$('guide').onclick = () => $('help').showModal();
$('show').onclick = () => {
  showMatches = !showMatches;
  update();
};
$('undo').onclick = undo;
$('reset').onclick = () => {
  if (picking) pending = [];
  else if (ready()) {
    removed = record.tracks;
    record.tracks = [];
  }
  cursor = null;
  drag = null;
  notice();
  update();
};
$('adjust').onclick = () => {
  if (!picking) {
    begin();
    return;
  }
  if (record?.matrix) {
    picking = false;
    pending = [];
    cursor = null;
    notice();
    update();
  }
};
$('restore').onclick = () => {
  if (source?.matrix) {
    record = { ...source, tracks: record.tracks };
    showMatches = false;
    picking = false;
    notice('已恢复自动对齐，保留当前标注。');
    update();
  }
};
$('save').onclick = () => {
  if (!ready() || !record.tracks.length) return;
  save(new Blob([JSON.stringify(record)], { type: 'application/json' }), 'marks.json');
  notice('已请求下载坐标记录。重画时请保留这两张原图及其顺序。');
};
$('png').onclick = () => {
  if (!ready()) return;
  const dst = document.createElement('canvas');
  [dst.width, dst.height] = dims[1];
  const ctx = dst.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, dst.width, dst.height);
  ctx.drawImage(images[1], 0, 0);
  const result = renderInk(ctx, 1, record.tracks, Math.max(0.7, dst.width / 900));
  if (!result.count) {
    notice('所有标记都在图外。请先核对对应点。', true);
    return;
  }
  dst.toBlob((blob) => {
    if (!blob) {
      notice('浏览器无法导出此图。请保存坐标，用 render 命令重画。', true);
      return;
    }
    save(blob, 'marked.png');
    notice(
      result.miss
        ? '只导出画面内的标记，超出图外的部分已略去。'
        : '已请求下载标注图。原图不会被改动。',
      !!result.miss,
    );
  }, 'image/png');
};
window.addEventListener('resize', resize);
window.addEventListener('keydown', (e) => {
  if ($('help').open) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !$('undo').disabled) {
    e.preventDefault();
    undo();
  }
});
async function init() {
  if (!payload) {
    update();
    return;
  }
  await Promise.all(payload.images.map((url, i) => showImage(i, url, payload.record.sha256[i])));
  source = payload.record;
  if (JSON.stringify(dims) !== JSON.stringify(source.sizes))
    throw Error('嵌入的照片尺寸与记录不一致。');
  record = { ...source, tracks: source.tracks.slice() };
  if (!record.matrix) {
    begin();
    notice(source.reason + ' 可以手动指定四对位置。', true);
  } else update();
}
init().catch((e) => notice('打开照片失败。' + e.message, true));
