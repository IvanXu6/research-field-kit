"""What can a third demonstration distinguish? A deliberately small rule class.

The old 451-program director is untouched. These are exactly the 25 policies
considered by its one-condition baseline, including the original tie order.
No transcript, book ID, original scenes or hidden annotations enter the scorer.
"""
from collections import Counter
from functools import lru_cache

import director as d


CONDITIONS = (
    ('ack', '遇到附和'), ('question', '遇到问句'), ('moment', '听者有反应标记'),
    ('short aside', '短句插在同一人两句之间'), ('short', '台词不超过 1.2 秒'),
    ('aside', '台词夹在同一人两句之间'), ('slow', '台词至少 3 秒'),
    ('open', '开场时'), ('strong', '遇到叹号'), ('continues', '接着自己上一句'),
    ('L', '左边开口时'), ('R', '右边开口时'),
)
RULES = ((0, 0, '跟着说话的人'),) + tuple(
    (sum(d.BITS[k] for k in names.split()), role, label+suffix)
    for names, label in CONDITIONS
    for role, suffix in [(1, '就拍听者'),(2, '就拍双人')]
)


@lru_cache(maxsize=1024)
def answers(mask):
    return tuple(d.choose(mask, role if (mask & gate) == gate else 0) for gate, role, _ in RULES)


def compatible(observations):
    signatures=[(answers(mask),label) for mask,label in set(observations)]
    return tuple(i for i in range(len(RULES)) if all(pred[i]==label for pred,label in signatures))


def table(masks, choices, excluded=()):
    """Pairwise Hamming loss over unlocked lines, including repeats."""
    counts=Counter(m for i,m in enumerate(masks) if i not in excluded)
    rows=[(answers(m),count) for m,count in counts.items()]
    return {a:{b:sum(n for labels,n in rows if labels[a]!=labels[b])
               for b in choices} for a in choices}


def benefit(costs, choices, groups):
    # Before seeing a third answer, the first matching rule wins. After
    # hearing it, the first rule in the corresponding group wins. The
    # denominator is the same (# fully consistent rules) for all questions.
    before=sum(costs[choices[0]].values())
    after=sum(costs[g[0]][h] for g in groups.values() for h in g)
    return before-after


def options(masks, observations, locked=(), future=(), future_locked=()):
    """Rank observable questions without seeing any as-yet-unlabelled answers.

    Index comparisons use (gain, -index). A non-positive estimate never
    requires an answer. 'future' is the known structure of one new scene.
    """
    choices=compatible(observations)
    result=dict(n=len(choices), first=None, split=None, here=None, next=None,
                unseen=None, same_here=False, candidates=[])
    if not choices:
        return result
    local=table(masks,choices,locked)
    distant=table(future,choices,future_locked)
    pool=[]
    known=set()
    for i,m in enumerate(masks):
        if i in locked or m in known:
            continue
        known.add(m)
        responses=answers(m)
        groups={}
        for h in choices:
            groups.setdefault(responses[h],[]).append(h)
        if len(groups)<2:
            continue
        pool.append(dict(index=i,here=benefit(local,choices,groups),next=benefit(distant,choices,groups),
                         split=len(choices)**2-sum(len(g)**2 for g in groups.values()),
                         # The first compatible explanation per response, not a
                         # claim that any of them uniquely describes the user.
                         reasons={s:RULES[g[0]][2] for s,g in groups.items()}))
    result['same_here']=not pool
    result['candidates']=pool
    if pool:
        result['first']=pool[0]['index']
        result['split']=max(pool,key=lambda row:row['split'])['index']
        now=max(pool,key=lambda row:row['here'])
        later=max(pool,key=lambda row:(row['next'],row['here']))
        if now['here']>0:
            result['here']=now['index']
        if later['next']>0:
            result['next']=later['index']
    # An editor can check this concrete consequence. Show the first scene
    # where different feasible answers yield different *fitted single-rule*
    # cuts. This is not a claim about the two full planners' current output.
    result['example']=None
    i=result['next'] if future else result['here']
    if i is not None:
        row=next(t for t in pool if t['index']==i)
        target=future or masks
        fixed=set(future_locked) if future else set(locked)|{i}
        alternatives={cam:d.simpler(list(observations)+[(masks[i],cam)],target,{})['shots']
                      for cam in row['reasons']}
        diffs=[j for j in range(len(target)) if j not in fixed and
               len({cuts[j] for cuts in alternatives.values()})>1]
        if diffs:
            j=diffs[0]
            result['example']=dict(index=j, count=len(diffs),
                  shots={cam:cuts[j] for cam,cuts in alternatives.items()})
    # A concrete pair that could never be separated on the current unlocked
    # material, but would produce different cuts on the next one.
    for pos,a in enumerate(choices):
        for b in choices[pos+1:]:
            if local[a][b] or not distant[a][b]:
                continue
            j=next(i for i,m in enumerate(future) if i not in future_locked and answers(m)[a]!=answers(m)[b])
            y=answers(future[j])
            result['unseen']={'index':j,'a':RULES[a][2],'b':RULES[b][2],'shots':[y[a],y[b]]}
            return result
    return result

