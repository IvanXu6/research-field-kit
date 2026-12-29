const dialog = $('dialog');
const waitFor = (ms) => new Promise((done) => setTimeout(done, ms));
async function request(path, { body, headers = {}, binary = false } = {}) {
  if (!LOCAL) throw Error('这是项目源码。请运行 python run.py serve。');
  const opt = {
    method: body === undefined ? 'GET' : 'POST',
    cache: 'no-store',
    headers: { 'X-Yuanye': KEY, ...headers },
  };
  if (body !== undefined) opt.body = body instanceof Blob ? body : JSON.stringify(body);
  let res;
  try {
    res = await fetch(path, opt);
  } catch {
    throw Error('本机会话已经退出。请重新打开「start.cmd」。');
  }
  if (!res.ok) {
    let msg;
    try {
      msg = (await res.json()).error;
    } catch {}
    throw Error(msg || '本次请求失败，请重试。');
  }
  return binary ? await res.blob() : await res.json();
}
function modal(title, html) {
  $('dialog-title').textContent = title;
  $('dialog-content').innerHTML = html;
  $('close').disabled = app.reading;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function dismiss() {
  if (!app.reading) dialog.close();
}
function explain() {
  modal(
    '如何查一句结论',
    String.raw`<h3>先看页码，再看条件</h3>
  <p>点击候选页，核对原图、表头和行名。页码从 PDF 封面算起，可能和印刷页码不同。点表里的数字可以在原页上定位。</p>
  <h3>追查一句话</h3>
  <p>同一个 88.4% 在表里出现了两次。看看 Ferry 的 Cold 列，再核对 Warm 列。数值与单元格相符时，仍要读一读表外的适用条件。</p>
  <h3>在原页上移动</h3>
  <p>切到整页查看图注，用加减按钮或双击放大。拖动可平移。聚焦原页后用 ← → 翻页，按 0 恢复整页，Esc 返回。</p>
  <h3>漏了重要的一句</h3>
  <p>在原页下方点「页内找原文」，输入这页的原词，选好范围后点「加入摘录」。复制和保存会同时带上你选的原文与页码。重新打开同一 PDF 后，可在提问框旁打开已保存的记录。</p>
  <h3>文件和隐私</h3>
  <p>练习报告和自己的 PDF 通过相同的程序查找。保存记录会带上文件名、问题和摘录，分享前请检查。</p>
  <div class="foot"><button class="ghost" id="okay">明白了</button><button class="primary" id="start">查自己的 PDF</button></div>`,
  );
  clickOf('okay', dismiss);
  clickOf('start', pick);
}
function standalone() {
  info('请运行 python run.py serve');
}
function pick() {
  if (!LOCAL) return standalone();
  modal(
    '打开一份 PDF',
    String.raw`<button class="dropzone" id="choose">` +
      icon('upload') +
      String.raw`<strong>选择 PDF，或拖进这里</strong><small>文件留在本机 · 最多 400 页 / 96 MB</small></button>
  <p class="dialog-note">文字搜索需要 PDF 自带文字层。文件在切换或退出后从会话中移除。</p>
  <div class="foot"><button class="link" id="use-sample">用练习报告提问</button><div class="end"></div><button class="ghost" id="close-pick">返回</button></div>`,
  );
  clickOf('choose', () => $('upload').click());
  clickOf('use-sample', () => loadFile(null));
  clickOf('close-pick', dismiss);
}
function failure(msg, retry) {
  app.reading = false;
  modal(
    '这次没有完成',
    '<p role="alert" class="err">' +
      esc(msg) +
      '</p><div class="foot"><button class="ghost" id="ret">返回</button><button class="primary" id="retry">再试一次</button></div>',
  );
  clickOf('retry', retry);
  clickOf('ret', dismiss);
}
async function loadFile(file, seed = '') {
  if (app.reading) return;
  if (file && file.size > 96 * 1024 * 1024)
    return failure('文件超过 96 MB。请先另存要查的章节。', pick);
  app.reading = true;
  modal('正在读取文件', '<p class="inline"><i class="spin"></i>正在本机打开 PDF…</p>');
  try {
    const m = file
      ? await request('/api/pdf', { body: file, headers: { 'X-Name': encodeURIComponent(file.name) } })
      : await request('/api/example', { body: {} });
    app.demo = !file;
    app.loaded = m;
    app.reading = false;
    if (app.result?.source.sha256 !== m.sha256) {
      $('work').hidden = true;
      app.result = null;
      $('file').textContent = m.name;
      $('file-info').textContent = m.pages + ' 页';
    }
    editQuestion(seed, preferred);
  } catch (e) {
    failure(e.message, pick);
  }
}
const options = {
  fast: ['关键词', '按数字、术语或表号查找，适合快速核对原词。'],
  ...(preferred === 'text'
    ? { text: ['关键词和语义', '用多语言模型找相近段落，再结合原词排列。首次需加载模型。'] }
    : {}),
};
function editQuestion(q, mode = 'text', message = '') {
  if (!LOCAL) return standalone();
  if (!app.loaded) return loadFile(null, q);
  if (!(mode in options)) mode = preferred;
  const doc = app.loaded;
  modal(
    '核对一句话',
    '<div class="filename">' +
      icon('page') +
      '<span>' +
      esc(doc.name) +
      '</span>' +
      doc.pages +
      ' 页<button id="change">更换</button></div>' +
      '<div class="row ask-title"><label for="ask" class="field">问题或待核对的结论</label><button class="link" id="read-record">打开核对记录</button></div><textarea id="ask" maxlength="600" rows="3" placeholder="例如，哪个模型在测试集上的召回率更高？">' +
      esc(q) +
      '</textarea>' +
      '<div class="field">怎么查</div><div class="choices" id="options" role="group" aria-label="检索方法">' +
      Object.entries(options)
        .map(
          ([k, v]) =>
            '<button data-mode="' + k + '" aria-pressed="' + (mode === k) + '">' + v[0] + '</button>',
        )
        .join('') +
      '</div><p id="mode-info">' +
      options[mode][1] +
      '</p>' +
      '<label class="tick"><input type="checkbox" id="translation" ' +
      (app.options.translate ? 'checked' : '') +
      '>为中文问题补充词表中的英文术语</label>' +
      '<p class="err" id="issue" role="alert" ' +
      (message ? '' : 'hidden') +
      '>' +
      esc(message) +
      '</p><div class="foot"><span class="light">Ctrl + Enter 提交</span><div class="end"></div><button class="ghost" id="cancel">返回</button><button class="primary" id="submit">' +
      icon('find') +
      '查原页</button></div>',
  );
  clickOf('change', pick);
  clickOf('cancel', dismiss);
  clickOf('read-record', () => $('record-upload').click());
  clickOf('options', (e) => {
    const b = queryButtonTarget(e, 'data-mode');
    if (!b) return;
    mode = b.dataset.mode;
    [...$('options').children].forEach((el) => press(el, b === el));
    $('mode-info').textContent = options[mode][1];
  });
  $('ask').addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      $('submit').click();
    }
  });
  clickOf('submit', () => {
    const text = $('ask').value.trim();
    if (!text) {
      $('issue').textContent = '先写一句要核对的话。';
      $('issue').hidden = false;
      $('ask').focus();
      return;
    }
    app.options = { mode, translate: $('translation').checked };
    askNow(text);
  });
  $('ask').focus();
  $('ask').setSelectionRange(q.length, q.length);
}
async function askNow(q) {
  if (app.reading) return;
  app.reading = true;
  modal(
    '正在查原页',
    '<div class="row"><i class="spin"></i><b id="stage" role="status">正在准备本机检索</b></div><div class="track" id="meter" hidden><i id="progress"></i></div><p class="dialog-note">文件留在这台电脑。</p><div class="foot"><button id="stop" class="ghost">取消查找</button></div>',
  );
  let stopping = false;
  clickOf('stop', async () => {
    stopping = true;
    $('stop').disabled = true;
    $('stop').textContent = '正在结束当前步骤…';
    try {
      await request('/api/cancel', { body: {} });
    } catch {}
  });
  try {
    const started = await request('/api/ask', {
      body: { doc: app.loaded.sha256, question: q, ...app.options },
    });
    app.job = started.job;
    if (stopping) await request('/api/cancel', { body: {} });
    for (;;) {
      const status = await request('/api/status?job=' + encodeURIComponent(app.job));
      if (status.state === 'ready' && !stopping) {
        app.result = status.result;
        app.reading = false;
        app.job = null;
        dialog.close();
        layout();
        questionTop();
        if (!app.demo)
          info('已查完 ' + app.result.source.pages + ' 页 · ' + app.result.seconds + ' 秒');
        return;
      }
      if (status.state === 'error') throw Error(status.message);
      if (status.state === 'stopped' || (stopping && status.state === 'ready')) {
        app.reading = false;
        app.job = null;
        editQuestion(q, app.options.mode, '本次查找已取消，问题仍然保留。');
        return;
      }
      if (!stopping)
        $('stage').textContent =
          status.stage + (status.total ? ' · ' + status.at + ' / ' + status.total + ' 页' : '');
      $('meter').hidden = !status.total;
      if (status.total) $('progress').style.width = pc(status.at / status.total);
      await waitFor(360);
    }
  } catch (e) {
    app.reading = false;
    app.job = null;
    editQuestion(q, app.options.mode, e.message);
  }
}
async function resetToDemo() {
  if (app.reading) return;
  $('upload').value = '';
  try {
    await showDemo(0);
  } catch (e) {
    failure(e.message, pick);
  }
}
clickOf('home', resetToDemo);
clickOf('open', pick);
clickOf('guide', explain);
clickOf('close', dismiss);
clickOf('edit', () => editQuestion(app.result.question, app.result.mode));
dialog.addEventListener('close', () => {
  if (!app.closing && !dialog.open && !app.result && !app.reading) resetToDemo();
});
dialog.addEventListener('cancel', (e) => {
  if (app.reading) e.preventDefault();
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog && !app.reading) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.x || e.clientX > r.right || e.clientY < r.y || e.clientY > r.bottom) dismiss();
  }
});
$('upload').addEventListener('change', () => {
  const file = $('upload').files[0];
  $('upload').value = '';
  if (file) loadFile(file);
});
window.addEventListener('dragover', (e) => {
  if (!e.dataTransfer.types.includes('Files')) return;
  e.preventDefault();
  if (!dialog.open && !app.reading) $('drag').hidden = false;
  clearTimeout(app.dt);
  app.dt = setTimeout(() => ($('drag').hidden = true), 700);
});
window.addEventListener('drop', (e) => {
  e.preventDefault();
  $('drag').hidden = true;
  if (app.reading) return;
  const files = e.dataTransfer.files;
  if (!LOCAL) return standalone();
  if (!files.length) return;
  if (files.length > 1) return failure('一次只能查一份文件，请选一份 PDF。', pick);
  if ($('viewer').classList.contains('wideview')) wide(false);
  loadFile(files[0]);
});
async function boot() {
  try {
    await showDemo(0);
    if (LOCAL) {
      const end = document.createElement('button');
      end.className = 'flat';
      end.id = 'exit-session';
      end.textContent = '退出';
      end.setAttribute('aria-label', '结束本机会话');
      end.title = '结束本机会话';
      $('open').after(end);
      end.onclick = () => {
        modal(
          '结束本机会话',
          '<p>结束后，本机进程会退出，已打开的 PDF 和计算结果会从会话里清除。下载的记录会留在电脑上。</p><div class="foot"><button id="keep" class="ghost">继续查看</button><button id="logout" class="primary">结束会话</button></div>',
        );
        clickOf('keep', dismiss);
        clickOf('logout', async () => {
          try {
            await request('/api/end', { body: {} });
          } catch {}
          if (view.url?.startsWith('blob:')) URL.revokeObjectURL(view.url);
          app.closing = true;
          app.result = null;
          app.loaded = null;
          app.job = null;
          dialog.close();
          document.title = '查原页 · 已结束';
          document.body.innerHTML =
            '<main class="shell" style="padding-block:16vh;text-align:center"><h1>本机会话已结束</h1><p>现在可以关闭这一页。再次使用时，请运行「start.cmd」。</p></main>';
        });
      };
    }
  } catch (e) {
    $('question').textContent = '无法打开练习报告，请检查 examples 文件夹。';
    console.error(e);
  }
}
boot();
