"""Run with python -B test_studio.py. All databases used here are temporary."""
import itertools
import json
import re
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from urllib import request
from urllib.error import HTTPError

import conform
import director as d
from studio import Studio, Stale, Invalid

ROOT=Path(__file__).resolve().parent


def episode(mirror=False):
    marks=[('L',2300,'冰淇淋车要开来了。'),('R',830,'好的。' if not mirror else '是啊。'),
           ('L',2500,'草莓味的已经卖光。'),('R',830,'怎么会？' if not mirror else '嗯？'),
           ('L',2300,'因为整条街都在等它。'),('R',1800,'想喝杯茶吗？')]
    lines=[]
    offset=0
    for i,(side,length,text) in enumerate(marks):
        lines.append(dict(start=offset,end=offset+length,side=d.OTHER[side] if mirror else side,
                          text=text,moment=i==4))
        offset+=length
    return lines


def payload(mirror=False):
    return {'film':'local-'+('a' if mirror else 'b')*32,'lines':episode(mirror)}


def change(state,**fields):
    return {'book':state['book'],'rev':state['rev'],**fields}


class Learner(unittest.TestCase):
    def test_new_dialogue_and_unlearning(self):
        a,b=d.features(episode()),d.features(episode(True))
        self.assertEqual(''.join(d.infer(b)['shots']),'RLRLRL')
        one=[(a[1],'L')]
        first=d.infer(a,one,{1:'L'})
        self.assertEqual(first['query'],3)
        self.assertEqual(first['shots'][3],'L')
        self.assertEqual(d.infer(b,one)['shots'][3],'R')
        self.assertEqual(''.join(d.infer(b,one+[(a[3],'R')])['shots']),'RRRLRL')
        self.assertEqual(''.join(d.infer(b,[(a[1],'W'),(a[3],'R')])['shots']),'RWRLRL')
        self.assertEqual(''.join(d.infer(b,[(a[3],'R')])['shots']),'RLRLRL')

    def test_distinct_indistinguishable_and_contradictory(self):
        lines=episode()
        mask=d.features(lines)[1]
        lines[1]['text']='对。'
        self.assertEqual(d.features(lines)[1],mask)
        lines[1]['text']='对？'
        self.assertNotEqual(d.features(lines)[1],mask)
        a,b=d.posterior([(mask,'R'),(mask,'L')])
        self.assertEqual(b,{mask})
        self.assertEqual(a,d.posterior([])[0])
        self.assertEqual(d.posterior([(mask,'R')]),d.posterior([(mask,'R')]*14))

    def test_grid_and_query(self):
        self.assertEqual(len(d.PROGRAMS),451)
        self.assertAlmostEqual(sum(p.prior for p in d.PROGRAMS),1)
        m=d.features(episode())
        for j,label in itertools.product(range(len(m)),d.SHOTS):
            r=d.infer(m,[(m[j],label)],{j:label})
            self.assertEqual(r['shots'][j],label)
            free=[i for i,n in enumerate(m) if n!=m[j]]
            pool=[i for i in free if r['shots'][i]!=d.speaker(m[i])] or free
            uncertainty=lambda i:1-sum(v*v for v in r['votes'][i].values())
            self.assertIn(r['query'],pool)
            self.assertAlmostEqual(uncertainty(r['query']),max(map(uncertainty,pool)))
            for row in r['votes']:
                self.assertAlmostEqual(sum(row.values()),1)

    def test_sequence_against_exhaustive_solver(self):
        m=d.features(episode())
        votes=[dict(zip('LRW',w)) for w in [(.82,.08,.1),(.46,.5,.04),(.72,.1,.18),
                                             (.3,.48,.22),(.2,.4,.4),(.4,.3,.3)]]
        pins={4:'W'}
        def utility(s):
            support=sum(v[x] for v,x in zip(votes,s))
            cuts=sum(a!=b for a,b in zip(s,s[1:]))
            flashes=sum(s[i-1]==s[i+1]!=s[i] and bool(m[i]&d.BITS['short']) for i in range(1,len(s)-1))
            return support-.045*cuts-.045*flashes
        gold=max(utility(s) for s in itertools.product('LRW',repeat=len(m)) if s[4]=='W')
        got=d.schedule(m,votes,pins)
        self.assertEqual(got[4],'W')
        self.assertAlmostEqual(utility(got),gold)


class Books(unittest.TestCase):
    def setUp(self):
        self.dir=tempfile.TemporaryDirectory(prefix='verify-',dir=ROOT)
        self.addCleanup(self.dir.cleanup)
        self.db=Path(self.dir.name)/'test.sqlite'
        self.studio=Studio(self.db)

    def step(self,state=None,mirror=False,**kw):
        cmd=change(state,**kw) if state else kw
        return self.studio.run(dict(**payload(mirror),**cmd))

    def teach(self):
        a=self.step()
        b=self.step(a,op='set',index=1,teach=True,shot='L')
        return self.step(b,op='set',index=3,teach=True,shot='R')

    def test_reopen_counterfactual_and_no_script(self):
        a=self.teach()
        self.studio=Studio(self.db)
        b=self.step(mirror=True)
        self.assertEqual(b['book'],a['book'])
        self.assertEqual(b['rev'],a['rev'])
        self.assertEqual(b['shots'][1],'R')
        self.assertFalse(b['pins'])
        self.assertEqual(self.step(b,True,op='compare',uid=1)['shots'][1],'L')
        self.assertEqual(self.step(b,True,op='compare',uid=2)['shots'][3],'R')
        trial=self.step(b,True,op='probe',index=1,text='嗯？')
        self.assertEqual((trial['before'],trial['after']),('R','L'))
        self.assertEqual(b,self.step(mirror=True))
        raw=self.db.read_bytes()
        self.assertNotIn('冰淇淋'.encode(),raw)
        self.assertNotIn(b'\\u51b0\\u6dc7\\u6dcb',raw)
        with sqlite3.connect(self.db) as db:
            for lesson in json.loads(db.execute('select notes from books').fetchone()[0]):
                self.assertEqual(set(lesson),{'uid','film','index','mask','shot','teach'})
        db.close()

    def test_local_only_undo_and_concurrency(self):
        a=self.teach()
        local=self.step(a,True,op='set',index=1,shot='W',teach=False)
        self.assertEqual(local['shots'][1],'W')
        self.assertEqual(a['shots'],self.step()['shots'])
        with self.assertRaises(Stale):
            self.step(a,op='remove',uid=1)
        u=self.step(local,True,op='undo')
        self.assertEqual(u['shots'][1],'R')
        self.assertEqual(u['rev'],local['rev']+1)
        self.assertEqual(len(u['lessons']),2)

    def test_portability_and_profile_isolation(self):
        a=self.teach()
        style={'format':'bieqie.style.v1','examples':[[n['mask'],n['shot']] for n in a['lessons'] if n['teach']]}
        new=self.step(a,True,op='create',title='另一种剪法')
        self.assertEqual(new['shots'][1],'L')
        imported=self.step(new,True,op='create',title='朋友的剪法',style=style)
        self.assertFalse(imported['pins'])
        self.assertEqual(imported['shots'][1],'R')
        self.assertEqual(imported['shots'][3],'L')
        old=self.step(imported,op='select',target=a['book'])
        self.assertEqual(a['lessons'],old['lessons'])
        self.assertEqual(a['shots'],old['shots'])

    def test_invalid_edit_is_atomic(self):
        a=self.teach()
        for kw in [dict(op='set',index=99,shot='L',teach=True),dict(op='remove',uid=-1),
                   dict(op='create',title='bad',style={'format':'bieqie.style.v1','examples':[[0,'R']]}),
                   dict(op='set',index=1,shot='S',teach=True),dict(op='set',index=1,shot='L',teach=1)]:
            with self.assertRaises(Invalid):
                self.step(a,**kw)
            self.assertEqual(a,self.step())
        data=payload()
        data['lines'][1]['start']=0
        with self.assertRaises(Invalid):
            self.studio.run(data)

    def test_conform_rejects_a_gap(self):
        data=dict(format='bieqie.cuts.v1',duration_ms=3800,
                  clips=[dict(shot='L',start_ms=0,end_ms=908),dict(shot='W',start_ms=908,end_ms=3800)],
                  frame={c:dict(w=.5,x=0,y=.4) for c in ('L','R')})
        self.assertIn('lt(t,0.908)',conform.graph(data))
        data['clips'][1]['start_ms']=909
        with self.assertRaises(ValueError):
            conform.graph(data)

class Restart(unittest.TestCase):
    def test_actual_http_restart(self):
        opener=request.build_opener(request.ProxyHandler({}))
        with tempfile.TemporaryDirectory(prefix='verify-http-',dir=ROOT) as tmp:
            for run in range(2):
                with subprocess.Popen([sys.executable,'-B',str(ROOT/'start.py'),'--db',
                                       str(Path(tmp)/'http.sqlite'),'--no-open'],
                                      cwd=ROOT,stdout=subprocess.PIPE,text=True) as p:
                    try:
                        url=p.stdout.readline().strip()
                        self.assertRegex(url,r'^http://127\.0\.0\.1:\d+/$')
                        with opener.open(url,timeout=5) as page:
                            text=page.read().decode('utf-8')
                            key=re.search('name="room-key" content="([^"]+)"',text)[1]
                        def api(data,path='api/room',origin=url[:-1]):
                            req=request.Request(url+path,headers={'Origin':origin,'X-Room-Key':key,
                                'Content-Type':'application/json'},data=json.dumps(data).encode())
                            with opener.open(req,timeout=5) as f:
                                return json.load(f)
                        state=api(payload(run==1))
                        if not run:
                            self.assertEqual(state['lessons'],[])
                            state=api(dict(**payload(),**change(state,op='set',index=1,shot='L',teach=True)))
                            api(dict(**payload(),**change(state,op='set',index=3,shot='R',teach=True)))
                        else:
                            self.assertEqual(''.join(state['shots']),'RRRLRL')
                        with self.assertRaises(HTTPError) as err:
                            api({},'api/stop','http://127.0.0.1:1')
                        self.assertEqual(err.exception.code,403)
                        self.assertTrue(api({},'api/stop')['closed'])
                        self.assertEqual(p.wait(5),0)
                    finally:
                        if p.poll() is None:
                            p.terminate()
                            p.wait(5)


if __name__=='__main__':
    unittest.main(verbosity=2)

