"""Session state and editing commands. SQLite stores cues and choices, never transcripts."""
import json
import re
import sqlite3
from contextlib import closing
from pathlib import Path

from math import fsum

import director
import questions

LIMIT = 250
MAX_LINES = 600


class Invalid(Exception):
    pass


class Stale(Invalid):
    pass


def check(condition, message="这份数据读不出来，请重新打开。"):
    if not condition:
        raise Invalid(message)


def number(n, end):
    return type(n) is int and 0 <= n < end


def validate(payload, allow_srt=False):
    check(isinstance(payload, dict))
    film = payload.get('film')
    check(isinstance(film, str) and ((allow_srt and film=='srt') or
          re.fullmatch(r'(?:train|radio|kiosk|local-[a-f0-9]{32})', film)))
    lines = payload.get('lines')
    check(isinstance(lines, list) and 0 < len(lines) <= MAX_LINES, '请选 1 到 600 句带左右标记的字幕。')
    last = 0
    for row in lines:
        check(isinstance(row, dict) and row.get('side') in ('L', 'R'))
        start, end, text = row.get('start'), row.get('end'), row.get('text')
        check(number(start, 86400000) and number(end, 86400000) and last <= start < end,
              '字幕需要按时间排好，不能重叠。')
        check(isinstance(text, str) and 1 <= len(text.strip()) <= 300, '每行字幕限 1 到 300 字。')
        check(type(row.get('moment', False)) is bool)
        last = end
    return film, lines, director.features(lines)


def votes_and_pins(film, masks, lessons, exclude=()):
    obs, pinned, local = [], {}, {}
    for item in lessons:
        if item['uid'] in exclude:
            continue
        if item['teach']:
            obs.append((item['mask'], item['shot']))
        i = item['index']
        if item['film'] == film and i < len(masks) and item['mask'] == masks[i]:
            # Keep v1 locks in the solver to reproduce previously edited books.
            # A new one-line override is applied *after* the solver. It never
            # replaces a lesson, even if both describe the very same position.
            target = local if item.get('local') else pinned
            target[i] = item['shot']
    return obs, pinned, local


def make_plan(film, masks, lessons, exclude=(), engine='ensemble'):
    obs, anchors, local = votes_and_pins(film, masks, lessons, exclude)
    result = director.infer(masks, obs, anchors)
    pins = {**anchors, **local}
    for i, cam in local.items():
        result['shots'][i] = cam
    result['pins'] = pins
    result['ensemble'] = result['shots']
    result['simple'] = director.simpler(obs, masks, pins)
    result['engine'] = engine
    if engine == 'simple':
        result['shots'] = result['simple']['shots']
        # The simple editor never uses ensemble votes to suggest another edit.
        eligible = questions.options(masks, obs, pins)
        result['query'] = eligible['here']
        result['changes_pending'] = (result['query'] is not None and
            result['shots'][result['query']] != director.speaker(masks[result['query']]))
        result['disagreement'] = None
    elif local:
        # Do not ask about locally locked lines. The solver still never sees
        # these overrides. Use the same two pools and tie break as infer().
        seen = {m for m, _ in obs}
        candidates = {i:1-fsum(v*v for v in row.values()) for i,row in enumerate(result['votes'])
                      if i not in pins and masks[i] not in seen}
        changing = [i for i in candidates if result['shots'][i] != director.speaker(masks[i])]
        result['query'] = max(changing or candidates,key=candidates.get,default=None)
        result['disagreement'] = candidates.get(result['query'],0.)
        result['changes_pending'] = bool(changing)
    return result


def analyse(film, masks, lessons, engine='ensemble'):
    plan = make_plan(film, masks, lessons, engine=engine)
    plan['plain'] = make_plan(film, masks, [])['shots']
    plan['masks'] = masks
    plan['cues'] = [director.cues(m) for m in masks]
    plan['lessons'] = [dict(item, cues=director.cues(item['mask'])) for item in lessons]
    return plan


def draft(film, masks, notes, serial, request, teaching, engine):
    """Pure edit shared by preview and commit. A second answer is optional."""
    if request.get('modeOnly') is True:
        check(teaching and request['op'] in ('preview','commit') and
              not any(k in request for k in ('index','shot','extra','protect')))
        return notes, serial
    check(request.get('modeOnly',False) is False)
    edits = [(film, masks, request, teaching)]
    # Keeping one of the affected shots is a local exception, never a vote.
    # Reconstruct the old camera from the same, revision-checked book.
    protect = request.get('protect',[])
    check(isinstance(protect,list) and len(protect)<=LIMIT)
    if protect:
        check(teaching and request['op'] in ('commit','preview'))
        saved = make_plan(film,masks,notes,engine=engine)
        for j in protect:
            check(number(j,len(masks)) and j!=request.get('index') and j not in saved['pins']
                  and protect.count(j)==1, '这处镜头不能再单独保留。')
    if 'extra' in request:
        item = request['extra']
        check(teaching and isinstance(item, dict))
        if item.get('next') is True:
            target, _, cues = validate(request.get('future'))
            check(target!=film)
        else:
            check(item.get('next',False) is False and item.get('index') != request.get('index'))
            target, cues = film, masks
        check(not any(n['film']==target and n['index']==item.get('index') for n in notes),
              '这一句已经指定了机位，请换一句。')
        check(target!=film or item.get('index') not in protect)
        edits.append((target,cues,item,True))
    for j in protect:
        edits.append((film,masks,dict(index=j,shot=saved['shots'][j]),False))
    for film, masks, item, train in edits:
        i, cam = item.get('index'), item.get('shot')
        check(number(i,len(masks)) and cam in director.SHOTS)
        notes = [n for n in notes if not (n['film']==film and n['index']==i and
                                         (train or n.get('local')))]
        check(len(notes)<LIMIT, '这本剪法已记下 250 次选择。可以另开一本。')
        serial += 1
        note = dict(uid=serial, film=film, index=i, mask=masks[i], shot=cam, teach=train)
        if not train:
            note['local'] = True
        notes.append(note)
    return notes, serial


def rehearse(film, masks, old, proposed, engine, future):
    # Show differences in the actual *scheduled* frames. The hypotheses used
    # to choose a question are separate from these two concrete edit plans.
    scenes, available = [(film, masks)], []
    if future is not None:
        next_id, _, next_masks = validate(future, allow_srt=True)
        check(next_id != film)
        scenes.append((next_id, next_masks))
    results = []
    for key, ms in scenes:
        saved = make_plan(key, ms, old, engine=engine)
        planned = make_plan(key, ms, proposed)
        pinned = planned['pins']
        versions = dict(simple=planned['simple']['shots'], ensemble=planned['ensemble'])
        changes = {name:[j for j,shot in enumerate(shots)
                         if j not in pinned and shot!=saved['shots'][j]]
                   for name, shots in versions.items()}
        differs = [j for j in range(len(ms)) if j not in pinned and
                   versions['simple'][j]!=versions['ensemble'][j]]
        results.append(dict(film=key, before=saved['shots'], **versions, changes=changes,
                            differs=differs, locked=sorted(pinned)))
        available.append(pinned)
    obs = [(n['mask'],n['shot']) for n in proposed if n['teach']]
    options = questions.options(masks, obs, available[0],
                                scenes[1][1] if len(scenes)>1 else (),
                                available[1] if len(scenes)>1 else ())
    return dict(engine=engine, scenes=results, options=options, rule=planned['simple']['rule'],
                conflict=bool(planned['conflicts']))


def check_style(data):
    check(isinstance(data, dict) and data.get("format") in ("bieqie.style.v1","bieqie.style.v2"),
          "请选用「别切」导出的剪法。")
    if data['format']=='bieqie.style.v2':
        check(data.get('engine')=='simple', '这份剪法指定了不支持的模式。')
    rules = data.get("examples")
    check(isinstance(rules, list) and 0 < len(rules) <= LIMIT, '剪法里需要有 1 至 250 次示范。')
    result = []
    for i, pair in enumerate(rules):
        check(isinstance(pair, list) and len(pair) == 2)
        mask, cam = pair
        check(number(mask, director.MASK+1) and cam in director.SHOTS)
        check(bool(mask & director.BITS['L']) != bool(mask & director.BITS['R']))
        check(not any(mask & p == p for p in director.IMPOSSIBLE))
        result.append(dict(uid=i+1, film='style', index=i, mask=mask, shot=cam, teach=True))
    return result


class Studio:
    def __init__(self, db):
        self.path = Path(db)
        self.path.parent.mkdir(exist_ok=True, parents=True)
        with closing(self.open()) as c, c:
            c.execute('BEGIN IMMEDIATE')
            c.execute('''CREATE TABLE IF NOT EXISTS books(
                id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
                rev INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT '[]',
                history TEXT NOT NULL DEFAULT '[]', serial INTEGER NOT NULL DEFAULT 0
            )''')
            if not any(r['name']=='engine' for r in c.execute('PRAGMA table_info(books)')):
                c.execute("ALTER TABLE books ADD COLUMN engine TEXT NOT NULL DEFAULT 'ensemble'")
            c.execute("INSERT INTO books(title) SELECT '我的剪法' WHERE NOT EXISTS (SELECT 1 FROM books)")
            c.execute("CREATE TABLE IF NOT EXISTS selected (id INTEGER PRIMARY KEY CHECK (id = 1), book INTEGER)")
            c.execute("INSERT OR IGNORE INTO selected VALUES(1,(SELECT MIN(id) FROM books))")

    def open(self):
        c = sqlite3.connect(self.path, timeout=4)
        c.row_factory = sqlite3.Row
        return c

    def run(self, request):
        film, lines, masks = validate(request)
        command = request.get('op', 'plan')
        write = command not in ('plan', 'compare', 'probe', 'preview')
        with closing(self.open()) as c, c:
            c.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            book = request.get('book')
            if book is None:
                book = c.execute("SELECT book FROM selected WHERE id=1").fetchone()['book']
            check(number(book, 2**40))
            row = c.execute("SELECT * FROM books WHERE id=?", (book,)).fetchone()
            if row is None:
                raise Stale('这个剪法已经移除了，已重新打开可用的剪法。')
            if command != "plan" and request.get('rev') != row['rev']:
                raise Stale('另一个窗口先做了修改。已取回新版本，请再选一次。')
            notes = json.loads(row['notes'])
            hist = json.loads(row['history'])
            serial = row['serial']
            engine = row['engine']
            if command == 'preview':
                proposed, _ = draft(film,masks,notes,serial,request,True,engine)
                return dict(rev=row['rev'], **rehearse(film,masks,notes,proposed,engine,request.get('future')))
            if command == 'compare':
                uid = request.get('uid')
                check(any(uid == n['uid'] for n in notes))
                other = make_plan(film, masks, notes, (uid,), engine)
                return dict(shots=other['shots'], votes=other['votes'], rev=row['rev'])
            if command == 'probe':
                idx = request.get('index')
                check(number(idx, len(masks)))
                text = request.get('text')
                check(isinstance(text, str) and 0 < len(text.strip()) <= 300, '先写一句台词。')
                changed = [dict(x) for x in lines]
                changed[idx]['text'] = text
                cm = director.features(changed)
                # Only the target is unlocked, in both trials, so the new input
                # never competes with a forced edit. Retain learnt experience.
                free = [dict(n, film='probe') if n['film']==film and n['index']==idx else n for n in notes]
                base = make_plan(film, masks, free, engine=engine)
                altered = make_plan(film, cm, free, engine=engine)
                return dict(before=base['shots'][idx], after=altered['shots'][idx],
                            cues=director.cues(cm[idx]), same=cm[idx] == masks[idx], rev=row['rev'])
            if command in ('set', 'commit', 'remove', 'undo'):
                if command == 'undo':
                    check(hist, '这里还没有能撤销的剪辑。')
                    snap = hist.pop()
                    if isinstance(snap, list):  # v1 history
                        notes, engine = snap, 'ensemble'
                    else:
                        notes, engine = snap['notes'], snap['engine']
                else:
                    hist = hist[-14:] + [dict(notes=notes, engine=engine)]
                    if command in ('set','commit'):
                        if command == 'commit':
                            engine = request.get('engine')
                            check(engine in ('ensemble', 'simple'))
                            teach = True
                        else:
                            teach = request.get('teach')
                            check(type(teach) is bool and 'extra' not in request)
                        notes, serial = draft(film,masks,notes,serial,request,teach,engine)
                    else:
                        uid = request.get('uid')
                        check(any(n['uid']==uid for n in notes))
                        notes = [n for n in notes if n['uid'] != uid]
                c.execute('UPDATE books SET notes=?,history=?,serial=?,engine=?,rev=rev+1 WHERE id=?',
                          (json.dumps(notes),json.dumps(hist),serial,engine,book))
            elif command == 'create':
                name = request.get('title')
                check(isinstance(name, str) and 0<len(name.strip())<=18, '给这个剪法起个 18 字以内的名字。')
                check(c.execute('SELECT COUNT(*) FROM books').fetchone()[0]<40,'已有 40 本剪法。请先删除不用的剪法。')
                samples = check_style(request['style']) if 'style' in request else []
                mode = 'simple' if samples and request['style']['format']=='bieqie.style.v2' else 'ensemble'
                book = c.execute('INSERT INTO books(title,notes,serial,engine) VALUES(?,?,?,?)',
                                 (name.strip(),json.dumps(samples),len(samples),mode)).lastrowid
            elif command == 'delete':
                alt = c.execute('SELECT MIN(id) FROM books WHERE id<>?', (book,)).fetchone()[0]
                check(alt is not None,'请先新建另一本剪法，再删除这本。')
                c.execute('DELETE FROM books WHERE id=?', (book,))
                book = alt
            elif command == 'select':
                new = request.get('target')
                check(number(new, 2**40) and c.execute('SELECT 1 FROM books WHERE id=?',(new,)).fetchone(),
                      '这本剪法已不存在。')
                book = new
            else:
                check(command == 'plan')
            if write:
                c.execute('UPDATE selected SET book=? WHERE id=1',(book,))
            row = c.execute("SELECT * FROM books WHERE id=?", (book,)).fetchone()
            books = [dict(rec) for rec in c.execute("SELECT id,title FROM books ORDER BY id")]
            notes = json.loads(row['notes'])
        return dict(book=book, books=books, title=row['title'], rev=row['rev'],
                    undo=bool(json.loads(row['history'])), **analyse(film, masks, notes, row['engine']))

