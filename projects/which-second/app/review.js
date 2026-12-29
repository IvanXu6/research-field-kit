'use strict';
function merged() {
  const xs = [];
  for (const x of [...(redirected ? [] : row?.trace || []), ...manual].sort((a, b) => a.at - b.at)) {
    const j = xs.findIndex((y) => y.state === x.state);
    if (j < 0) xs.push(x);
    else if (x.user) xs[j] = x;
  }
  return xs;
}
function inside(t) {
  return t >= from - 1e-5 && t < to - 1e-5;
}
function updateRange() {
  if (!media) return;
  $('selection').style.left = pct(from);
  $('selection').style.width = pct(to - from);
  $('duration').textContent = '已选 ' + (to - from).toFixed(2).replace(/0$/, '') + ' 秒';
  $('start').value = editable(from);
  $('end').value = editable(to);
  for (const [id, t] of [
    ['in', from],
    ['out', to],
  ]) {
    $(id).setAttribute('aria-valuemax', media.duration);
    $(id).setAttribute('aria-valuenow', round(t));
  }
  const outside = merged().filter((x) => !inside(x.at));
  $('kept').classList.toggle('warn', outside.length > 0);
  $('kept').textContent = outside.length
    ? outside.length + ' 个核对画面在选段外'
    : manual.length
      ? '已补入 ' + manual.length + ' 个手选画面'
      : row
        ? '已包含全部推荐画面'
        : '拖动黄色边缘调整选段';
  $('restore').disabled = !row && from === 0 && to === Math.min(media.duration, 12) && !manual.length;
}
function moveEdge(left, t, playhead = true) {
  if (!Number.isFinite(t)) {
    notify('请输入分钟和秒数，例如 00:12.5');
    updateRange();
    return;
  }
  if (left) from = round(clamp(t, Math.max(0, to - 180), to - 0.25));
  else to = round(clamp(t, from + 0.25, Math.min(media.duration, from + 180)));
  updateRange();
  if (playhead) seek(left ? from : Math.max(from, to - 0.002));
}
function timeline() {
  const bar = $('strip'),
    w = bar.clientWidth,
    h = bar.clientHeight;
  const count = clamp(Math.round(w / (h * 1.68)), 4, 22);
  const tiles = Array.from({ length: count }, (_, j) => {
    const img = el('img');
    img.alt = '';
    img.draggable = false;
    img.src = states[stateAt((media.duration * (j + 0.5)) / count)].img;
    return img;
  });
  $('tiles').replaceChildren(...tiles);
  const labels = clamp(Math.round(w / 145), 3, 10);
  $('ruler').replaceChildren(
    ...Array.from({ length: labels + 1 }, (_, i) =>
      el('time', '', fmt((media.duration * i) / labels, media.duration <= 12 ? 1 : 0)),
    ),
  );
  $('dashes').replaceChildren(
    ...view.events.map((t) => {
      const d = el('b');
      d.style.left = pct(t);
      return d;
    }),
  );
  bar.setAttribute('aria-valuemax', media.duration);
  updateRange();
}
function bindTrack() {
  const bar = $('strip');
  let drag = '',
    offset = 0;
  const position = (e) => {
    const r = bar.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width, 0, 1) * media.duration;
  };
  const move = (e) => {
    const t = position(e);
    if (drag === 'in' || drag === 'out') moveEdge(drag === 'in', t + offset);
    else if (drag) seek(t);
    $('tip').hidden = false;
    $('tip').textContent = fmt(t + offset);
    $('tip').style.left = 'clamp(0px, calc(' + pct(t) + ' - 34px), calc(100% - 69px))';
  };
  bar.addEventListener('pointerdown', (e) => {
    if (!media || e.button > 0 || !e.isPrimary) return;
    e.preventDefault();
    stop();
    drag = e.target.closest('.handle')?.id || 'seek';
    bar.setPointerCapture(e.pointerId);
    offset = drag === 'in' ? from - position(e) : drag === 'out' ? to - position(e) : 0;
    move(e);
  });
  bar.addEventListener('pointermove', (e) => {
    if (media && e.isPrimary && (!e.pointerType || e.pointerType === 'mouse' || drag)) move(e);
  });
  const end = () => {
    drag = '';
    offset = 0;
    $('tip').hidden = true;
  };
  bar.addEventListener('pointerup', end);
  bar.addEventListener('lostpointercapture', end);
  bar.addEventListener('pointercancel', end);
  bar.addEventListener('pointerleave', () => {
    if (!drag) end();
  });
  for (const [id, left] of [
    ['in', true],
    ['out', false],
  ]) {
    $(id).addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.stopPropagation();
      e.preventDefault();
      moveEdge(
        left,
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? media.duration
            : (left ? from : to) +
              (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / Math.max(1, media.fps)),
      );
    });
  }
  for (const [id, left] of [
    ['start', true],
    ['end', false],
  ]) {
    $(id).onchange = () => moveEdge(left, parseTime($(id).value));
    $(id).onkeydown = (e) => {
      if (e.key === 'Enter') $(id).blur();
      if (e.key === 'Escape') {
        updateRange();
        $(id).blur();
      }
    };
  }
  $('setStart').onclick = () => moveEdge(true, player.currentTime, false);
  $('setEnd').onclick = () => moveEdge(false, player.currentTime, false);
  $('restore').onclick = () => {
    resetWindow();
    notify('已恢复起止时间和核对画面。');
  };
}
function resetWindow() {
  const was = redirected;
  redirected = false;
  manual = [];
  undo = [];
  ghost = null;
  from = row?.start ?? 0;
  to = row?.end ?? Math.min(12, media.duration);
  if (was && row) paintSuggestion();
  updateRange();
  updateManual();
  seek(row?.at ?? 0);
}
function paintSteps(steps) {
  $('steps').replaceChildren();
  currentStep = -1;
  for (const s of steps) {
    const b = button('', () => seek(s.at), s.user ? 'fromuser' : '');
    const img = el('img');
    img.src = states[s.state].img;
    img.alt = '';
    b.append(img, el('b', '', s.role), el('time', '', fmt(s.at)));
    b.title = s.texts.join(' · ') || s.hint || s.role;
    $('steps').append(b);
  }
}
function choose(i) {
  redirected = false;
  selected = i;
  row = result.candidates[i] || null;
  const found = Boolean(row);
  $('result').hidden = !found;
  $('blank').hidden = found;
  $('matches').replaceChildren(
    ...result.candidates.map((r, j) => {
      const btn = button(fmt(r.t), () =>
        j === selected ? seek(redirected ? merged().at(-1).at : r.at) : choose(j),
      );
      btn.title = '变化约在 ' + fmt(r.t) + '，停在 ' + fmt(r.at) + ' 核对';
      btn.setAttribute('aria-pressed', j === i);
      return btn;
    }),
  );
  $('steps').replaceChildren();
  $('extra').replaceChildren();
  if (!found) {
    $('blankTitle').textContent = '没有找到清楚的变化';
    $('blankText').textContent = '可以拖动时间线手选片段，或点选一处文字，查看它在其他画面中的读数。';
    resetWindow();
    return;
  }
  paintSuggestion();
  resetWindow();
}
function paintSuggestion() {
  $('extra').replaceChildren();
  $('title').textContent = row.qualified ? row.title : '还不能确认这一步';
  $('reason').textContent = row.qualified
    ? row.reason
    : row.reason + ' 相近画面显示「' + cut(row.title, 30) + '」。';
  $('flag').replaceChildren(
    icon(row.qualified ? 'target' : 'alert'),
    row.qualified ? row.action + ' · 请对照画面' : '线索不足 · ' + row.action,
  );
  $('flag').classList.toggle('weak', !row.qualified);
  $('reason').classList.toggle('weak', !row.qualified);
  paintSteps(row.trace);
  const seen = new Set();
  for (const c of row.changes) {
    if (c.type !== 'change' || !c.old || !c.new || seen.size >= 3) continue;
    const p = c.old + ' → ' + c.new;
    if (seen.has(p) || row.title.includes(p) || p.length > 25) continue;
    const hit = row.trace.find((s) => s.texts.includes(c.new));
    if (!hit) continue;
    const j = hit.texts.indexOf(c.new),
      box = hit.boxes[j];
    const b = button(p, () => inspectAt(hit.state, box));
    b.title = '核对同一位置 · ' + c.new;
    $('extra').append(b);
    seen.add(p);
  }
  if (!seen.size && row.matched)
    $('extra').append(el('span', '', '匹配线索　' + cut(row.matched, 40)));
}
function showAnswer(a, n = 0) {
  if (tracing) exitInspect();
  result = a;
  $('q').value = a.question;
  for (const [i, b] of [...$('samples').children].entries())
    b.setAttribute(
      'aria-pressed',
      doc.example ? a.question === doc.presets[i]?.answer.question : false,
    );
  choose(n);
}
async function search() {
  if (!media || inFlight) return;
  const q = $('q').value.trim();
  if (!q) {
    $('q').focus();
    notify('先描述一下想找的操作。');
    return;
  }
  inFlight = true;
  $('ask').disabled = true;
  try {
    const rev = doc.revision;
    const a = await api('search', {
      q,
      revision: rev,
      mode: $('mode').value,
      method: $('method').value,
    });
    if (doc.revision === rev) {
      showAnswer(a);
      $('config').hidden = true;
      $('options').setAttribute('aria-pressed', 'false');
    }
  } catch (e) {
    report(e);
  } finally {
    inFlight = false;
    $('ask').disabled = false;
  }
}
function setChips() {
  const chips = $('samples');
  chips.replaceChildren();
  if (doc.example)
    for (const x of doc.presets)
      chips.append(
        button(x.label, () => {
          $('mode').value = 'auto';
          $('method').value = 'hybrid';
          $('q').value = x.answer.question;
          search();
        }),
      );
  else
    for (const [title, q] of [
      ['多处联动', '改动后，哪些地方一起变化了？'],
      ['保存后重开', '保存后重开还在吗？'],
      ['变回原值', '重开后哪一项又变回了原来的值？'],
      ['报错', '哪里出现了错误提示？'],
    ]) {
      chips.append(
        button(title, () => {
          $('mode').value = 'auto';
          $('q').value = q;
          search();
        }),
      );
    }
}
function showTargets(s) {
  const holder = $('targets');
  holder.hidden = false;
  holder.replaceChildren();
  $('lens').hidden = true;
  for (const item of states[s].items) {
    const b = button(
      '',
      (e) => {
        e.stopPropagation();
        inspectAt(s, item.slice(1, 5));
      },
      'target',
    );
    b.setAttribute('aria-label', '核对 ' + item[0]);
    rect(b, item.slice(1, 5), 2);
    const lens = () => {
      const tip = $('lens');
      tip.textContent = cut(item[0]);
      tip.hidden = false;
      tip.style.left = Math.max(1, Math.min(65, item[1] * 100)) + '%';
      tip.style.top = item[2] > 0.15 ? 'calc(' + item[2] * 100 + '% - 35px)' : item[4] * 100 + 1 + '%';
    };
    b.onmouseenter = lens;
    b.onfocus = lens;
    b.onblur = b.onmouseleave = () => ($('lens').hidden = true);
    holder.append(b);
  }
}
function inspectAt(s, box = null) {
  stop();
  tracing = true;
  $('checking').hidden = false;
  $('find').hidden = true;
  $('inspect').setAttribute('aria-pressed', 'true');
  focusBox = box;
  ghost = null;
  $('tracking').replaceChildren();
  lineage = [];
  $('align').hidden = true;
  if (box) {
    const [l, t, r, b] = box;
    const score = (v) => {
      const x = Math.min(Math.abs(l - v[1]), Math.abs(r - v[3]), Math.abs(l + r - v[1] - v[3]) / 2);
      const y = Math.abs(t + b - v[2] - v[4]) / 2;
      return x < 0.044 && y < 0.024 ? x + 2 * y : Infinity;
    };
    for (const [id, state] of states.entries()) {
      const items = state.items
        .map((item) => [score(item), item])
        .filter((a) => a[0] < Infinity)
        .sort((a, b) => a[0] - b[0]);
      const cell = items[0]?.[1];
      lineage.push({
        state: id,
        at: state.at,
        role: '手选位置',
        texts: cell ? [cell[0]] : [],
        boxes: cell ? [cell.slice(1, 5)] : [],
        user: true,
      });
    }
    $('instruction').textContent =
      '已选「' +
      cut(lineage[s].texts[0] || '文字', 26) +
      '」。点时间回看，点加号把该画面补入选段。同一位置也可能换了字段。';
    populateTrack(s);
    const refocus = focusedSteps(s);
    if (refocus.length >= 2 && refocus.at(-1).at - refocus[0].at < 176) {
      $('align').hidden = false;
      $('align').textContent = '按这个位置重新对照 · ' + refocus.length + ' 幅';
      $('align').prepend(icon('target'));
      $('align').onclick = () => pinSteps(refocus);
    }
  } else
    $('instruction').textContent =
      '点一下画面里的文字或数字，查看同一位置在其他时刻的读数。也可以用 Tab 移动，按回车选择。';
  updateManual();
  seek(states[s].at);
}
function populateTrack(s) {
  $('tracking').replaceChildren();
  for (const [i, obs] of lineage.entries()) {
    if (i > 0 && obs.texts[0] === lineage[i - 1].texts[0] && i !== s) continue;
    const item = el(
      'div',
      'trackrow' + (!obs.texts.length ? ' miss' : '') + (i === s ? ' selected' : ''),
    );
    const b = button(obs.texts[0] || '未读到文字', () => {
      seek(obs.at);
      [...$('tracking').children].forEach((v) => v.classList.toggle('selected', v === item));
    });
    b.prepend(el('time', '', fmt(obs.at)));
    const add = button('', () => includeObs(obs), 'icon', 'plus');
    add.setAttribute('aria-label', '补入 ' + fmt(obs.at) + ' ' + (obs.texts[0] || '空白画面'));
    add.title = '补入选段及对照图';
    item.append(b, add);
    $('tracking').append(item);
  }
}
function includeObs(obs) {
  const a = Math.min(from, Math.max(0, round(obs.at - 1.5))),
    z = Math.max(to, Math.min(media.duration, round(obs.at + 1)));
  if (z - a > 180) {
    notify('跨度超过 3 分钟，请先缩短选段。');
    return;
  }
  if (manual.length >= 10 && !manual.some((x) => x.state === obs.state)) {
    notify('最多可补入 10 个手选画面。');
    return;
  }
  undo.push({ manual, from, to, redirected });
  manual = [...manual.filter((x) => x.state !== obs.state), obs];
  from = a;
  to = z;
  ghost = null;
  updateManual();
  updateRange();
  seek(obs.at);
  notify('已补入 ' + fmt(obs.at) + '，原始建议仍保留在记录里。');
}
function focusedSteps(s) {
  const val = (i) => lineage[i]?.texts?.[0]?.replace(/\s/g, '') || '';
  if (!val(s) || !row) return [];
  const gap = row.trace.find((t) => t.role === '切走'),
    receipt = row.trace.find((t) => t.role.includes('保存提示'));
  const hasGap = gap && gap.state < s && !val(gap.state);
  let pivot = hasGap ? gap.state - 1 : s;
  if (hasGap) while (pivot > 0 && !val(pivot)) pivot--;
  if (!val(pivot)) return [];
  let first = pivot;
  while (first > 0 && val(first - 1) === val(pivot)) first--;
  if (!first || !val(first - 1)) return [];
  const frame = (id, role) => ({ ...lineage[id], role });
  const a = [frame(first - 1, '前一读数'), frame(first, '新读数')];
  if (receipt && receipt.state > first && receipt.state < s)
    a.push({ ...receipt, role: '保存提示', user: false });
  if (hasGap && gap.state > first) a.push({ ...gap, user: false });
  if (s > first) a.push(frame(s, hasGap ? '回来后' : '选中位置'));
  return a.sort((x, y) => x.at - y.at);
}
function pinSteps(xs) {
  undo.push({ manual, from, to, redirected });
  redirected = true;
  manual = xs;
  from = Math.max(0, round(xs[0].at - 0.08));
  to = Math.min(media.duration, round(xs.at(-1).at + 1.75));
  ghost = null;
  exitInspect();
  updateManual();
  updateRange();
  seek(xs.at(-1).at);
  notify('已按你选的位置重新组织。原始建议保留在 JSON 里。');
}
function undoEdit() {
  const last = undo.pop();
  if (!last) return;
  const reset = redirected && !last.redirected;
  manual = last.manual;
  from = last.from;
  to = last.to;
  redirected = last.redirected;
  if (reset && row) paintSuggestion();
  ghost = null;
  updateManual();
  updateRange();
  renderTime(player.currentTime);
}
function updateManual() {
  $('picked').hidden = !undo.length;
  $('pickedCount').textContent = '已补入 ' + manual.length + ' 个画面';
  if (!redirected) return;
  const xs = merged();
  paintSteps(xs);
  $('flag').replaceChildren(icon('target'), '按手选位置对照');
  $('flag').classList.remove('weak');
  $('title').textContent = cut(
    xs
      .filter((x) => x.user && x.texts[0])
      .map((x) => x.texts[0])
      .join(' → '),
    65,
  );
  $('reason').classList.remove('weak');
  $('reason').textContent = '请核对标记的是同一个字段。原建议另存于记录中。';
  $('extra').replaceChildren(button('撤销手选', undoEdit, 'back-guide', 'undo'));
}
function exitInspect() {
  tracing = false;
  focusBox = null;
  lineage = [];
  $('checking').hidden = true;
  $('targets').hidden = true;
  $('targets').replaceChildren();
  $('lens').hidden = true;
  $('find').hidden = false;
  $('inspect').setAttribute('aria-pressed', 'false');
  ghost = null;
  renderTime(player.currentTime);
}
function bindCheck() {
  $('unpick').onclick = undoEdit;
  $('inspect').onclick = $('browse').onclick = () => {
    if (tracing) exitInspect();
    else inspectAt(stateAt(player.currentTime));
  };
  $('back').onclick = exitInspect;
  $('form').onsubmit = (e) => {
    e.preventDefault();
    search();
  };
  $('q').onkeydown = (e) => {
    if (!e.isComposing && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      search();
    }
  };
  $('options').onclick = () => {
    $('config').hidden = !$('config').hidden;
    $('options').setAttribute('aria-pressed', !$('config').hidden);
  };
}
