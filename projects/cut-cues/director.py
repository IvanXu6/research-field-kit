"""A small teachable director. Pure functions, no dialogue or camera IDs from a script."""
from collections import defaultdict
from dataclasses import dataclass
from functools import lru_cache
from itertools import combinations, product
from math import exp, fsum, log

# A shot is an absolute position; rules use a relative action instead.
SHOTS = ("L", "R", "W")
OTHER = {"L": "R", "R": "L"}
CUES = (
    # predicate, natural-language label, relative prior weight
    ("ack", "简短的附和", 1.40),
    ("short", "不超过 1.2 秒", 1.15),
    ("aside", "插在同一人两句之间", 1.15),
    ("question", "带问号", 1.35),
    ("strong", "带叹号", .90),
    ("moment", "标了听者的反应", 1.50),
    ("slow", "至少 3 秒", .64),
    ("open", "开场", .70),
    ("continues", "接着自己上一句", .60),
    ("L", "左边开口", .36),
    ("R", "右边开口", .36),
)
BITS = {name: 1 << n for n, (name, _, _) in enumerate(CUES)}
MASK = sum(BITS.values())
ACK = frozenset("嗯 嗯嗯 噢 哦 对 对对 对啊 是 是啊 没错 好 好的 好啊 啊 唔 诶 行 哈哈 嗯哼 嗯哪 yep yeah uh-huh mm-hm mhm ok yes".split())
CORRECT, WRONG = .98, .01
PENALTY = .045
FLASH = .045


def features(lines):
    """Extract observable cues from already segmented, speaker-labelled subtitles, in ms."""
    rows = []
    for i, row in enumerate(lines):
        text = row["text"].strip()
        length = row["end"] - row["start"]
        side = row["side"]
        prev = lines[i-1]["side"] if i else None
        nxt = lines[i+1]["side"] if i+1 < len(lines) else None
        ask = "?" in text or "？" in text
        emphatic = "!" in text or "！" in text
        clean = text.lower().strip("。.,，…~～ \t")
        on = {
            "ack": clean in ACK, "short": length <= 1200,
            "aside": prev == nxt == OTHER[side],
            "question": ask, "strong": emphatic, "moment": bool(row.get("moment")),
            "slow": length >= 3000, "open": not i, "continues": prev == side,
            side: True,
        }
        rows.append(sum(BITS[name] for name, value in on.items() if value))
    return rows


def cues(mask):
    return [label for key, label, _ in CUES if mask & BITS[key]]


def speaker(mask):
    return "L" if mask & BITS["L"] else "R"


def choose(mask, role):
    return (speaker(mask), OTHER[speaker(mask)], "W")[role]


@dataclass(frozen=True)
class Program:
    clauses: tuple
    prior: float

    def role(self, mask):
        for predicate, shot in self.clauses:
            if mask & predicate == predicate:
                return shot
        return 0

    def describe(self):
        if not self.clauses:
            return "跟着说话的人"
        parts = []
        for p, r in self.clauses:
            cond = "且".join(cues(p)) if p else "每一句"
            parts.append(cond + ("时拍听的人" if r == 1 else "时拍双人"))
        return "，".join(parts)


def hypotheses():
    # Instead of maintaining a single guessed rule, keep all these possible styles.
    atoms = [(BITS[name], weight) for name, _, weight in CUES]
    def options(parts, mass):
        total = sum(w for _, w in parts)
        return [Program(rs, mass * w / total) for rs, w in parts]

    one, conjunctions, pairs = [], [], []
    for a, wa in atoms:
        one.extend([(((a, r),), wa) for r in (1, 2)])
        for b, wb in atoms:
            if a == b:
                continue
            # Two different preferences may coexist. Order matters for overlap.
            for r, s in product((1, 2), repeat=2):
                if r == s and a > b:
                    continue
                pairs.append((((a, r), (b, s)), wa * wb))
    for (a, wa), (b, wb) in combinations(atoms, 2):
        if a | b in IMPOSSIBLE:
            continue
        conjunctions.extend([((((a | b), r),), wa * wb) for r in (1, 2)])
    return tuple([Program((), .26), Program(((0, 1),), .02), Program(((0, 2),), .02)] +
                 options(one, .40) + options(conjunctions, .16) + options(pairs, .14))


IMPOSSIBLE = {BITS[a] | BITS[b] for a, b in [
    ("L", "R"), ("short", "slow"), ("open", "aside"), ("open", "continues"),
    ("aside", "continues"), ("ack", "question"), ("ack", "strong")]}
PROGRAMS = hypotheses()
PRIORS = tuple(log(p.prior) for p in PROGRAMS)


@lru_cache(maxsize=1024)
def outputs(mask):
    return tuple(p.role(mask) for p in PROGRAMS)


@lru_cache(maxsize=1024)
def buckets(mask):
    by_role = ([], [], [])
    for n, role in enumerate(outputs(mask)):
        by_role[role].append(n)
    return by_role


def posterior(observations):
    """An observation is a feature mask and the absolute camera the user wants."""
    # Repeating virtually identical feedback is common on a long cut. Cap each
    # feature vector at one illustration per choice; contradictory labels tie.
    labels = defaultdict(set)
    for mask, shot in observations:
        labels[mask].add(shot)
    values = list(PRIORS)
    for mask, shots in sorted(labels.items()):
        if len(shots) > 1:
            # No determinate rule can fit this pair. Keep local pins, don't
            # transfer inconsistent choices. Never let recency break the tie.
            continue
        shot = next(iter(shots))
        role = (speaker(mask), OTHER[speaker(mask)], "W").index(shot)
        for j in buckets(mask)[role]:
            values[j] += log(CORRECT / WRONG)
    peak = max(values)
    weights = [exp(v-peak) for v in values]
    total = fsum(weights)
    return [v/total for v in weights], {m for m, s in labels.items() if len(s) > 1}


def beliefs(weights, mask):
    return {choose(mask, role): fsum(weights[j] for j in ids)
            for role, ids in enumerate(buckets(mask))}


def schedule(masks, votes, pins):
    """Maximize total vote support minus cut and single-line flash penalties."""
    if not masks:
        return []
    # State remembers the last two shots. A flash is A-B-A over a short line.
    costs = {(None, None): 0.}
    back = []
    for i, (mask, row) in enumerate(zip(masks, votes)):
        best, prev = {}, {}
        for (a, b), cost in costs.items():
            for cam in ([pins[i]] if i in pins else (speaker(mask), OTHER[speaker(mask)], "W")):
                change = b is not None and cam != b
                blip = change and cam == a and masks[i-1] & BITS["short"]
                score = cost + row[cam] - (PENALTY if change else 0.) - (FLASH if blip else 0.)
                if score > best.get((b, cam), -1e100):
                    best[b, cam] = score
                    prev[b, cam] = a
        costs = best
        back.append(prev)
    b, cam = max(costs, key=costs.get)
    answer = []
    for prev in reversed(back):
        answer.append(cam)
        b, cam = prev[b, cam], b
    return answer[::-1]


def infer(masks, observations=(), pins=None):
    """Plan shots and choose a high-disagreement, unpinned next teaching moment."""
    pins = pins or {}
    weights, conflict = posterior(observations)
    table = {m: beliefs(weights, m) for m in set(masks)}
    votes = [table[m] for m in masks]
    shots = schedule(masks, votes, pins)
    asked = {m for m, _ in observations}
    candidates = {}
    for i, (mask, row) in enumerate(zip(masks, votes)):
        if i in pins or mask in asked:
            continue
        # Gini disagreement = probability two independent hypotheses disagree.
        candidates[i] = 1 - fsum(p*p for p in row.values())
    # Intervene on edits the learner is about to make. This avoids asking
    # about shots it would have left alone. An optional second pool remains
    # available for a teacher who wants to continue after those run out.
    proposed = [i for i in candidates if shots[i] != speaker(masks[i])]
    query = max(proposed or candidates, key=candidates.get, default=None)
    best = max(range(len(weights)), key=weights.__getitem__)
    return dict(shots=shots, votes=votes, query=query, disagreement=candidates.get(query, 0.),
                changes_pending=bool(proposed), conflicts=sorted(conflict), hypothesis=PROGRAMS[best].describe(),
                support=weights[best])


# A one-rule alternative, added after the original comparison. It does not
# change the ensemble, question order or observations. The UI can surface a
# concrete shot the teacher may prefer. compare.py fits its own copy.
def simpler(observations, masks, pins):
    choices=[('ack','附和'),('question','问句'),('moment','标了反应的台词'),
             ('short aside','短插话'),('short','短句'),('aside','插在同一人两句之间的台词'),
             ('slow','长句'),('open','开场'),('strong','带叹号的台词'),
             ('continues','接着自己上一句的台词'),('L','左边的台词'),('R','右边的台词')]
    options=[(0,0,'跟着说话的人')]
    for s, desc in choices:
        gate = sum(BITS[n] for n in s.split())
        options.extend([(gate,1,'遇到'+desc+'就拍听的人'),(gate,2,'遇到'+desc+'就拍双人')])

    def cam(rule, m):
        gate, role, _ = rule
        return choose(m,role if gate & m == gate else 0)

    # Ties favour follow, then the order in choices. Exclude internally
    # inconsistent keys, just like the ensemble, when using real edits.
    unique=defaultdict(set)
    for key, label in observations:
        unique[key].add(label)
    samples=[(k,next(iter(v))) for k,v in unique.items() if len(v)==1]
    best=min(options,key=lambda r:sum(cam(r,m)!=s for m,s in samples))
    return {'rule':best[2], 'shots':[pins.get(i,cam(best,m)) for i,m in enumerate(masks)]}

