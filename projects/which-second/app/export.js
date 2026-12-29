'use strict';
let lastClip = null;
const basename = () => ['回看', fmt(from).replace(':', '-'), fmt(to).replace(':', '-')].join('_');
function download(blob, name) {
  const a = el('a');
  a.href = typeof blob === 'string' ? blob : URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  if (typeof blob !== 'string') setTimeout(() => URL.revokeObjectURL(a.href), 45000);
}
function saveRecord() {
  const trace = merged();
  const body = {
    schema: 'which-second/record/1',
    source: media,
    question: result?.question || null,
    method: result?.method || null,
    suggestion: row || null,
    interval: { start: from, end: to },
    manual,
    selection: redirected ? 'position' : 'supplement',
    displayed: trace.filter((t) => inside(t.at)),
    contains_all_steps: trace.length ? trace.every((t) => inside(t.at)) : null,
    review: '候选位置和 OCR 读数只供核对。手选画面见 manual。可见提示不能证明后台已经保存。',
  };
  if (
    lastClip &&
    lastClip.source === media.sha256 &&
    lastClip.meta.start === from &&
    lastClip.meta.end === to
  )
    body.clip = lastClip.meta;
  download(
    new Blob([JSON.stringify(body, null, 2)], { type: 'application/json;charset=utf-8' }),
    basename() + '.json',
  );
  closeModal();
  notify('已生成记录。分享前请检查提问与画面中的文字。');
}
async function saveClip() {
  closeModal();
  let clip, body;
  try {
    {
      const output = await job('export', { start: from, end: to, revision: doc.revision });
      clip = output.clip;
      body = '/clip/' + secret + '/' + output.file + '.mp4';
    }
    lastClip = { source: media.sha256, meta: clip };
    download(body, basename() + '.mp4');
    notify('已生成 ' + clip.seconds.toFixed(1) + ' 秒无声片段，可在浏览器下载中查看。', 3900);
  } catch (e) {
    report(e);
  }
}
function frameReady(v, t) {
  return new Promise((ok, no) => {
    let timer;
    const done = () => {
      clearTimeout(timer);
      v.onseeked = v.onerror = null;
    };
    v.onerror = () => {
      done();
      no(Error('浏览器无法打开预览。'));
    };
    v.onseeked = () => {
      done();
      ok();
    };
    timer = setTimeout(() => {
      done();
      no(Error('定位画面超时，请稍后再试。'));
    }, 12000);
    if (v.readyState >= 2 && Math.abs(v.currentTime - t) < 0.001) {
      done();
      ok();
    } else v.currentTime = t;
  });
}
function fitText(ctx, value, w) {
  const text = String(value).replace(/\s+/g, ' ');
  if (ctx.measureText(text).width <= w) return text;
  let t = text;
  while (t.length > 0 && ctx.measureText(t + '…').width > w) t = t.slice(0, -1);
  return t + '…';
}
async function sheet() {
  closeModal();
  stop();
  busy('截取核对画面', false);
  let trace = merged().filter((x) => inside(x.at));
  if (!trace.length) {
    const t = inside(player.currentTime) ? player.currentTime : from;
    trace = [{ role: '选段内画面', at: t, texts: [], boxes: [], user: true }];
  }
  const v = el('video');
  v.muted = true;
  v.preload = 'auto';
  v.playsInline = true;
  try {
    await new Promise((ok, no) => {
      const timer = setTimeout(() => no(Error('读取本机预览超时。')), 10000);
      v.onloadedmetadata = () => {
        clearTimeout(timer);
        ok();
      };
      v.onerror = () => {
        clearTimeout(timer);
        no(Error('浏览器未能读取画面。'));
      };
      v.src = player.currentSrc || player.src;
    });
    const cols = trace.length <= 3 ? 1 : 2;
    const W = cols === 1 ? 1320 : 1880,
      outer = 42,
      gap = 26,
      bw = (W - outer * 2 - gap * (cols - 1)) / cols;
    const vh = Math.round(Math.min(bw * 0.72, Math.max(bw * 0.4, (bw * media.height) / media.width)));
    const hh = vh + 116,
      top = 174,
      nrows = Math.ceil(trace.length / cols);
    const canvas = el('canvas');
    canvas.width = W;
    canvas.height = top + nrows * hh + 98;
    const ctx = canvas.getContext('2d', { alpha: false });
    const font = ' "Microsoft YaHei UI","Microsoft YaHei","Segoe UI",sans-serif';
    const line = (t, x, y, size, color, w, bold = false) => {
      ctx.font = (bold ? '600 ' : '') + size + 'px' + font;
      ctx.fillStyle = color;
      ctx.fillText(fitText(ctx, t, w), x, y);
    };
    ctx.fillStyle = '#131619';
    ctx.fillRect(0, 0, W, canvas.height);
    line('哪一秒   /   录屏对照', outer, 54, 26, '#ffca62', W - outer * 2, true);
    line(result?.question || '手动选段', outer, 103, 32, '#f8fafb', W - outer * 2, true);
    line(
      '原片 ' +
        editable(from) +
        ' – ' +
        editable(to) +
        '    ·    ' +
        trace.length +
        ' 幅画面    ·    标记为画面读数，需对照原片',
      outer,
      145,
      21,
      '#c0c8d0',
      W - outer * 2,
    );
    for (const [i, x] of trace.entries()) {
      $('percent').textContent = '第 ' + (i + 1) + ' / ' + trace.length + ' 幅';
      await frameReady(v, Math.min(x.at + 0.0005, media.duration - 0.001));
      const left = outer + (i % cols) * (bw + gap),
        up = top + Math.floor(i / cols) * hh;
      const ratio = Math.min(bw / media.width, vh / media.height),
        w = media.width * ratio,
        h = media.height * ratio;
      const dx = left + (bw - w) / 2,
        dy = up + 48 + (vh - h) / 2;
      const color = x.user ? '#71dfc1' : '#ffca62';
      line(fmt(x.at, 2) + '    ' + x.role, left, up + 31, 24, color, bw, true);
      ctx.fillStyle = '#090b0d';
      ctx.fillRect(left, up + 48, bw, vh);
      ctx.drawImage(v, dx, dy, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(dx, dy, w, h);
      ctx.clip();
      for (const [l, t, r, b] of x.boxes) {
        const shape = [dx + w * l - 4, dy + h * t - 4, w * (r - l) + 8, h * (b - t) + 8];
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#111b';
        ctx.strokeRect(...shape);
        ctx.lineWidth = 3;
        ctx.strokeStyle = x.user ? '#00c3a0' : '#ffb322';
        ctx.strokeRect(...shape);
      }
      ctx.restore();
      line(x.texts.join('   ·   ') || x.hint || '请看原始画面', left, up + vh + 82, 20, '#e2e7eb', bw);
    }
    line(
      '仅记录可见内容。文字识别可能出错，重开后数值相同仍需另查后台记录。',
      outer,
      canvas.height - 65,
      20,
      '#b2bbc4',
      W - outer * 2,
    );
    line('SHA-256    ' + media.sha256, outer, canvas.height - 30, 19, '#88939e', W - outer * 2);
    const png = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
    if (!png) throw Error('图片过大，试试减少手选画面。');
    download(png, basename() + '_对照.png');
    notify('已生成对照图，保留选段内的画面和原片时间。');
  } catch (e) {
    report(e);
  } finally {
    v.pause();
    v.removeAttribute('src');
    v.load();
    $('busy').close();
  }
}
function exportDialog() {
  if (!media) return;
  stop();
  const trace = merged(),
    insideCount = trace.filter((s) => inside(s.at)).length;
  const content = [
    el('strong', '', editable(from) + ' – ' + editable(to) + '　·　' + (to - from).toFixed(2) + ' 秒'),
  ];
  if (row && !row.qualified) content.push(el('p', 'warn', '线索不足。' + row.reason));
  if (insideCount < trace.length)
    content.push(
      el(
        'p',
        'warn',
        '有 ' +
          (trace.length - insideCount) +
          ' 个核对画面在范围外。返回后点时间线右侧的恢复按钮，可重选完整片段。',
      ),
    );
  content.push(
    'MP4 只保留画面。对照图标出原片时间和所选位置。JSON 包含原始建议、手选内容与原片校验值。',
  );
  content.push('分享前请检查画面和提问中的个人信息。');
  modal('导出选段', content, [
    button('下载无声 MP4', saveClip, 'primary big', 'download'),
    button('保存对照图', sheet, 'secondary', 'camera'),
    button('记录 JSON', saveRecord, 'secondary', 'file'),
  ]);
}
