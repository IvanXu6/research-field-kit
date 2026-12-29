'use strict';
function help() {
  modal(
    '三步找到那一秒',
    [
      '导入一段短录屏，写出你记得的操作。也可以直接拖入文件。支持 MP4、MOV、MKV、WebM 和 AVI，最长 20 分钟，最大 850 MB。',
      '点候选时间或小图逐步查看。若圈错了字段，点“核对同一位置”，选中画面里的文字，再用加号补入。重开后看见相同内容，仍需另查后台记录。',
      '拖动时间线上黄色两端，先播放选段，再导出。空格播放或暂停，左右键逐帧微调，I 和 O 标记起止时间。',
      '内容只在此电脑处理。退出时清理本次临时录像。关标签页后，服务仍会等候 30 分钟。下载的文件由你保留。',
    ],
    [button('继续回看', closeModal, 'primary')],
  );
}
function exitDesk() {
  stop();
  modal(
    '结束本次回看？',
    ['将关闭本机服务并清理本次临时录像。原片和已下载的文件都会保留。'],
    [
      button('继续回看', closeModal, 'secondary'),
      button(
        '退出并清理',
        async () => {
          try {
            player.removeAttribute('src');
            player.load();
            await api('quit');
            closeModal();
            $('file').value = '';
            document.body.replaceChildren();
            const msg = el('div', '');
            msg.style.cssText = 'margin:24vh auto;max-width:500px;text-align:center;padding:24px';
            msg.append(
              el('h1', '', '本次回看已结束'),
              el('p', 'muted', '可以关闭标签页了。下次运行 python run.py serve 即可重新进入。'),
            );
            document.body.append(msg);
            doc = view = media = states = result = row = focusBox = null;
            lineage = [];
            manual = [];
            undo = [];
          } catch (e) {
            report(e);
          }
        },
        'primary',
      ),
    ],
  );
}
async function ready(name = '') {
  const next = await api('info');
  if (tracing) exitInspect();
  stop();
  doc = next;
  view = doc.overview;
  media = view.media;
  states = view.states;
  row = null;
  result = null;
  selected = null;
  lastClip = null;
  localName = doc.example ? '春季工作坊 · 报价演示' : name || '本机录屏';
  $('filename').textContent = localName;
  $('filename').title = localName;
  $('exampleTag').hidden = !doc.example;
  $('demo').hidden = doc.example;
  $('length').textContent = fmt(media.duration);
  $('boot').hidden = false;
  $('boot').textContent = '正在打开录像…';
  $('stats').textContent =
    media.width +
    ' × ' +
    media.height +
    '　·　' +
    view.events.length +
    ' 处变化' +
    (view.proposals > view.events.length ? '（已筛选）' : '');
  $('q').value = '';
  $('mode').value = 'auto';
  $('method').value = 'hybrid';
  $('config').hidden = true;
  $('options').setAttribute('aria-pressed', 'false');
  from = 0;
  to = Math.min(12, media.duration);
  markOn = true;
  $('outline').setAttribute('aria-pressed', 'true');
  $('outline').title = '隐藏标记';
  setChips();
  timeline();
  fit();
  await new Promise((ok, no) => {
    let timer = setTimeout(() => no(Error('打开视频超时。请使用 Chrome 或 Edge 查看。')), 13000);
    player.onloadedmetadata = () => {
      clearTimeout(timer);
      fit();
      ok();
    };
    player.onerror = () => {
      clearTimeout(timer);
      no(Error('浏览器无法打开这段画面。请试用 Chrome 或 Edge。'));
    };
    player.src = '/media/' + secret + '/' + doc.revision + '.mp4';
    player.load();
  });
  $('boot').hidden = true;
  $('speed').textContent = '1×';
  player.playbackRate = 1;
  if (doc.example) {
    showAnswer(doc.presets[0].answer);
  } else {
    $('steps').replaceChildren();
    $('result').hidden = true;
    $('blank').hidden = false;
    $('blankTitle').textContent = view.events.length
      ? '已找到 ' + view.events.length + ' 处画面变化'
      : '没有看到明显变化';
    $('blankText').textContent = view.events.length
      ? '输入你记得的操作，或点上面的示例。也可以直接点画面里的文字，沿时间核对。'
      : '你仍可以播放原片、拖动选段、导出短片。';
    resetWindow();
    if (innerWidth > 740) $('q').focus();
  }
}
async function upload(file) {
  if (!file) return;
  if (!file.size || file.size > 850 * 1024 * 1024) {
    notify('请选择不超过 850 MB 的非空录像。');
    return;
  }
  try {
    await job('upload', {}, file);
    await ready(file.name);
    notify('已打开录屏，可以提问了。');
  } catch (e) {
    report(e);
  } finally {
    $('file').value = '';
  }
}
function bind() {
  for (const n of document.querySelectorAll('[data-icon]')) n.prepend(icon(n.dataset.icon));
  bindTrack();
  bindCheck();
  $('load').onclick = () => $('file').click();
  $('file').onchange = () => upload($('file').files[0]);
  $('info').onclick = help;
  $('save').onclick = exportDialog;
  $('leave').onclick = exitDesk;
  $('dismiss').onclick = closeModal;
  $('busy').oncancel = (e) => {
    e.preventDefault();
    if (!$('cancel').hidden) $('cancel').click();
  };
  $('cancel').onclick = async () => {
    if (activeUpload) activeUpload.abort();
    try {
      await api('cancel');
    } catch {}
  };
  $('demo').onclick = async () => {
    try {
      await job('reset', { revision: doc.revision });
      await ready();
      notify('已清理导入的录像，回到示例。');
    } catch (e) {
      report(e);
    }
  };
  $('outline').onclick = () => {
    markOn = !markOn;
    $('outline').setAttribute('aria-pressed', markOn);
    $('outline').title = markOn ? '隐藏标记' : '显示标记';
    ghost = null;
    renderTime(player.currentTime);
  };
  $('prev').onclick = () => step(-1);
  $('next').onclick = () => step(1);
  $('play').onclick = () => play(false);
  $('preview').onclick = () => play(true);
  player.onplay = () => {
    showPlay();
    requestAnimationFrame(loop);
  };
  player.onpause = () => {
    showPlay();
    renderTime(player.currentTime);
  };
  player.onended = () => {
    stop();
    renderTime(player.currentTime);
  };
  player.onseeked = () => {
    requestedTime = null;
    renderTime(player.currentTime);
  };
  player.onclick = () => play();
  player.onloadeddata = () => {
    $('boot').hidden = true;
  };
  $('speed').onclick = () => {
    const rates = [1, 1.5, 2, 0.5, 0.75],
      r = rates[(rates.indexOf(player.playbackRate) + 1) % rates.length];
    player.playbackRate = r;
    $('speed').textContent = r + '×';
  };
  $('full').onclick = async () => {
    try {
      if (player.requestFullscreen) {
        player.controls = true;
        await player.requestFullscreen();
      } else player.webkitEnterFullscreen();
    } catch {
      player.controls = false;
      notify('当前浏览器无法进入全屏。');
    }
  };
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) player.controls = false;
  });
  document.addEventListener('keydown', (e) => {
    if (
      !media ||
      $('modal').open ||
      $('busy').open ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.isComposing ||
      document.fullscreenElement ||
      ['TEXTAREA', 'SELECT', 'INPUT'].includes(e.target.tagName)
    )
      return;
    if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      play();
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (e.shiftKey) seek(player.currentTime + (e.key === 'ArrowLeft' ? -1 : 1));
      else step(e.key === 'ArrowLeft' ? -1 : 1);
    }
    if (e.code === 'KeyI') moveEdge(true, player.currentTime, false);
    if (e.code === 'KeyO') moveEdge(false, player.currentTime, false);
    if (e.key === 'Home' && e.target === $('strip')) {
      e.preventDefault();
      seek(0);
    }
    if (e.key === 'End' && e.target === $('strip')) {
      e.preventDefault();
      seek(media.duration - 0.01);
    }
    if (e.key === 'Escape' && tracing) exitInspect();
  });
  let drag = 0;
  document.addEventListener('dragenter', (e) => {
    if (e.dataTransfer?.types.includes('Files') && !$('busy').open && !$('modal').open) {
      e.preventDefault();
      drag++;
      $('drop').hidden = false;
    }
  });
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('dragleave', () => {
    if (--drag <= 0) {
      drag = 0;
      $('drop').hidden = true;
    }
  });
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    drag = 0;
    $('drop').hidden = true;
    if (!$('busy').open && !$('modal').open) upload(e.dataTransfer?.files[0]);
  });
  new ResizeObserver(() => {
    if (media) fit();
  }).observe($('picture'));
  new ResizeObserver(() => {
    if (media) timeline();
  }).observe($('strip'));
}
bind();
ready().catch(report);
