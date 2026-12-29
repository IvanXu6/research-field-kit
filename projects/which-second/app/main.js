'use strict';
const $ = (id) => document.getElementById(id),
  player = $('video'),
  secret = document.querySelector('meta[name="local-key"]').content,
  sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
let doc,
  view,
  media,
  states,
  result,
  row,
  selected,
  from = 0,
  to = 1,
  playingSelection = false,
  currentStep = -1,
  ghost = null,
  redirected = false;
let tracing = false,
  focusBox = null,
  lineage = [],
  manual = [],
  undo = [],
  markOn = true,
  inFlight = false,
  activeUpload = null;
let localName = '',
  statusTimer = 0,
  origTitle = document.title,
  requestedTime = null;
const paths = {
  plus: 'M12 5v14M5 12h14',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  film: 'M3 4h18v16H3zM7 4v16M17 4v16M3 9h4m10 0h4M3 15h4m10 0h4',
  power: 'M12 2v9m5-6a9 9 0 1 1-10 0',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4 2.8Q12 12.4 12 14m0 3h.01',
  target: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  box: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5M9 12h6',
  undo: 'M4 10a8 8 0 1 1 .7 6M4 4v6h6',
  back: 'M20 12H4m7-7-7 7 7 7',
  play: 'M7 4l12 8-12 8z',
  pause: 'M7 5h3v14H7zm7 0h3v14h-3z',
  prev: 'M5 5v14m14 0L8 12l11-7z',
  next: 'M19 5v14M5 5l11 7-11 7z',
  full: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  sliders:
    'M4 7h6m4 0h6M4 17h3m4 0h9M14 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  close: 'M6 6l12 12M6 18 18 6',
  preview: 'M5 4H3v16h2m14-16h2v16h-2M9 7l7 5-7 5z',
  alert: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6m0 4h.01',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  file: 'M5 3h10l4 4v14H5zM9 11h6m-6 4h6',
};
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg',
    s = document.createElementNS(ns, 'svg'),
    p = document.createElementNS(ns, 'path');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24',
    'stroke-width': '1.8',
    stroke: 'currentColor',
    fill: ['play', 'pause'].includes(name) ? 'currentColor' : 'none',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  }))
    s.setAttribute(k, v);
  p.setAttribute('d', paths[name]);
  s.append(p);
  return s;
}
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function button(label, callback, cls = '', glyph = '') {
  const b = el('button', cls, label);
  b.type = 'button';
  b.onclick = callback;
  if (glyph) b.prepend(icon(glyph));
  return b;
}
const clamp = (s, a, b) => Math.min(b, Math.max(a, s)),
  cut = (s, n = 30) => (s.length > n ? s.slice(0, n - 1) + '…' : s),
  round = (v) => Math.round(v * 10000) / 10000,
  pct = (a) => (100 * a) / media.duration + '%';
function fmt(s, d = 1) {
  const t = Math.round(Math.max(0, s || 0) * 10 ** d),
    r = 60 * 10 ** d;
  return (
    String(Math.floor(t / r)).padStart(2, '0') +
    ':' +
    ((t % r) / 10 ** d).toFixed(d).padStart(d ? 3 + d : 2, '0')
  );
}
function editable(x) {
  return fmt(
    x,
    Math.abs(round(x * 10) - Math.round(x * 10)) < 0.0001
      ? 1
      : Math.abs(x * 100 - Math.round(x * 100)) < 0.0001
        ? 2
        : 4,
  );
}
function parseTime(s) {
  const p = s.trim().replace('：', ':').split(':');
  if (p.length > 2 || p.some((x) => !/^\d+(?:\.\d{1,5})?$/.test(x))) return NaN;
  return p.length === 1 ? +p[0] : +p[1] >= 60 ? NaN : +p[0] * 60 + +p[1];
}
function notify(text, ms = 2900) {
  clearTimeout(statusTimer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  statusTimer = setTimeout(() => ($('toast').hidden = true), ms);
}
function modal(title, paragraphs, actions = [], fixed = false) {
  $('modalTitle').textContent = title;
  $('modalBody').replaceChildren(
    ...paragraphs.map((p) => (typeof p === 'string' ? el('p', '', p) : p)),
  );
  $('buttons').replaceChildren(...actions);
  $('dismiss').hidden = fixed;
  if (!$('modal').open) $('modal').showModal();
}
function closeModal() {
  $('modal').close();
}
function report(e) {
  if ($('busy').open) $('busy').close();
  modal('这一步还没完成', [e.message || String(e)], [button('返回', closeModal, 'secondary')]);
}
async function api(path, p = {}, file = null) {
  let res;
  try {
    const init = {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'X-Local-Key': secret,
        'Content-Type': file ? 'application/octet-stream' : 'application/json',
      },
      body: file || JSON.stringify(p),
    };
    if (file) {
      activeUpload = new AbortController();
      init.signal = activeUpload.signal;
    }
    res = await fetch('/' + path, init);
  } catch (err) {
    if (err.name === 'AbortError') throw Error('已停止读取。');
    throw Error('没有连上本机页面。请在项目目录重新运行 python run.py serve。');
  } finally {
    if (file) activeUpload = null;
  }
  const value = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(value.error || '请刷新或重新打开本机页面。');
  return value;
}
function busy(label, allow = true) {
  $('action').textContent = label;
  $('percent').textContent = '本机处理中';
  $('cancel').hidden = !allow;
  $('busy').querySelector('progress').removeAttribute('value');
  if (!$('busy').open) $('busy').showModal();
}
async function job(task, param, file) {
  let res;
  try {
    stop();
    busy(task === 'export' ? '准备导出' : task === 'reset' ? '清理录像' : '读取本机文件');
    const launch = await api(task, param, file);
    for (;;) {
      await sleep(225);
      const s = await api('status'),
        j = s.job;
      if (j.id !== launch.id) throw Error('本机的另一个标签页切换了录像，请刷新。');
      if (!s.busy) {
        if (j.error) throw Error(j.error);
        res = j;
        break;
      }
      $('action').textContent = j.title;
      if (j.total > 0) {
        const percent = Math.min(100, Math.floor((j.done / j.total) * 100));
        $('busy').querySelector('progress').value = percent;
        $('percent').textContent = percent + '%';
      } else {
        $('busy').querySelector('progress').removeAttribute('value');
        $('percent').textContent = '读取中';
      }
    }
  } finally {
    $('busy').close();
  }
  return res;
}
function stop() {
  player.pause();
  playingSelection = false;
  showPlay();
}
function showPlay() {
  const run = !player.paused;
  $('play').replaceChildren(icon(run ? 'pause' : 'play'));
  $('play').setAttribute('aria-label', run ? '暂停' : '播放原片');
  $('preview').replaceChildren(
    icon(playingSelection && run ? 'pause' : 'preview'),
    playingSelection && run ? '暂停选段' : '播放选段',
  );
  $('preview').classList.toggle('active', playingSelection && run);
}
function seek(t, highlight = true) {
  stop();
  if (!media) return;
  const when = clamp(t, 0, Math.max(0, media.duration - 0.0005));
  requestedTime = when;
  player.currentTime = when;
  renderTime(when, highlight);
}
function play(clip = false) {
  if (!player.paused && (!clip || playingSelection)) {
    stop();
    return;
  }
  player.pause();
  if (clip) {
    if (!playingSelection || player.currentTime < from || player.currentTime >= to - 0.02)
      player.currentTime = from;
  } else if (player.ended || player.currentTime > media.duration - 0.01) player.currentTime = 0;
  if (tracing) exitInspect();
  playingSelection = clip;
  requestedTime = null;
  player.play().catch((e) => {
    if (e.name !== 'AbortError') notify('无法播放这段视频，试试 H.264 MP4。');
  });
}
function loop() {
  if (player.paused) return;
  if (playingSelection && player.currentTime >= to - 0.014) {
    stop();
    seek(Math.max(from, to - 1 / media.fps));
    return;
  }
  renderTime(player.currentTime, false);
  requestAnimationFrame(loop);
}
function step(by) {
  if (!media) return;
  const target = (requestedTime ?? player.currentTime) + by / Math.max(1, media.fps);
  seek(clamp(target, 0, media.duration - 0.001));
}
function fit() {
  if (!media) return;
  const rect = $('picture').getBoundingClientRect(),
    ratio = media.width / media.height,
    w = Math.min(rect.width, rect.height * ratio),
    h = w / ratio;
  Object.assign($('surface').style, {
    width: w + 'px',
    height: h + 'px',
    left: (rect.width - w) / 2 + 'px',
    top: (rect.height - h) / 2 + 'px',
  });
}
function stateAt(t) {
  if (!states) return 0;
  let i = 0;
  while (i < view.events.length && view.events[i] <= t + 0.002) i++;
  return i;
}
function rect(n, b, pad = 2) {
  const [x, y, r, s] = b;
  n.style.left = 'calc(' + 100 * x + '% - ' + pad + 'px)';
  n.style.top = 'calc(' + 100 * y + '% - ' + pad + 'px)';
  n.style.width = 'calc(' + 100 * (r - x) + '% + ' + 2 * pad + 'px)';
  n.style.height = 'calc(' + 100 * (s - y) + '% + ' + 2 * pad + 'px)';
}
function renderTime(t, highlight = true) {
  if (!media) return;
  $('now').textContent = fmt(t);
  $('needle').style.left = pct(clamp(t, 0, media.duration));
  $('strip').setAttribute('aria-valuenow', round(t));
  const moment = stateAt(t),
    list = redirected ? merged() : row?.trace || [],
    id = list.findIndex((item) => item.state === moment);
  if (id !== currentStep) {
    currentStep = id;
    [...$('steps').children].forEach((b, j) => b.classList.toggle('active', j === id));
  }
  const at = states[moment].at;
  const fresh = player.paused && highlight && markOn && t >= at - 0.04 && t - at < 0.85;
  const key = [moment, tracing, fresh, currentStep, manual.length, focusBox?.[0]].join('/');
  if (key === ghost) return;
  ghost = key;
  $('overlay').replaceChildren();
  if (tracing) showTargets(moment);
  if (!fresh) return;
  const ours = manual.filter((x) => x.state === moment).flatMap((x) => x.boxes);
  const painted = tracing
    ? lineage.find((s) => s.state === moment)?.boxes || []
    : ours.length
      ? ours
      : list[id]?.boxes || [];
  for (const box of painted) {
    const n = el('span', 'ring' + (tracing || ours.length ? ' manual' : ''));
    rect(n, box, 3);
    $('overlay').append(n);
  }
}
