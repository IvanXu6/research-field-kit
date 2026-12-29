"""Run with python -B -m unittest -v test_pairdesk."""
import csv,json,sqlite3,tempfile,unittest
from pathlib import Path
from pairdesk import build,rows,render,save,swaps,handoffs
D=Path(__file__).resolve().parent
def testrows():
    return [(1,dict(case_id='A',order="AB",left='x',right='y',pick='left')),
            (2,dict(case_id='A',order="BA",left='y',right='x',pick='right'))]
class Test(unittest.TestCase):
    def test_all_states(self):
        for p in ['left','right','tie']:
            for q in ['left','right','tie']:
                v=testrows()
                v[0][1]['pick']=p;v[1][1]['pick']=q
                result=swaps(v)['items'][0]['result']
                exp='both_tie' if p==q=='tie' else 'one_tie' if 'tie'in (p,q)else 'flip' if p==q else 'steady'
                self.assertEqual(result,exp)
    def test_reverse_only(self):
        s=swaps(testrows()[1:])['items'][0]
        self.assertEqual((s['result'],s['a'],s['views'][0]['order']),('missing','x','BA'))
    def test_malformed(self):
        for field,val in [('pick','maybe'),('left','x'),('right','Z'),('order','AB'),('prompt','new'),('text_left','changed'),('evidence_right','different'),('group','elsewhere'),('match','bad')]:
            v=testrows();v[1][1][field]=val
            with self.assertRaises(ValueError):swaps(v)
    def test_unknown_direction(self):
        with self.assertRaises(ValueError):build(testrows(),'unknown')
    def test_handled(self):
        v=build(rows(D/'examples/handoff.csv'),'handoff')
        self.assertEqual(v['counts'],{'loss':2,'keep':1,'gain':1,'miss':1,'unscored':1})
        self.assertEqual(v['items'][0]['changed'],'miss')
    def test_sample(self):
        t=swaps(rows(D/'examples/swaps.jsonl'))
        self.assertEqual(t['counts'],{'flip':2,'one_tie':1,'steady':2,'both_tie':1,'missing':1})
        self.assertEqual(t['items'][1]['match'],'01')
    def test_unsafe_text_is_data(self):
        records=testrows()
        for _,r in records:r['question']='</script><script>alert(1)</script>'
        page=render(swaps(records),'a & b <title>')
        self.assertNotIn('<script>alert(1)',page)
        self.assertIn(r'\u003c/script\u003e',page)
    def test_fingerprint(self):
        t=testrows()
        self.assertEqual(swaps(t)['dataset_sha256'],swaps(t[::-1])['dataset_sha256'])
        old=swaps(t)['dataset_sha256'];t[0][1]['pick']='right'
        self.assertNotEqual(old,swaps(t)['dataset_sha256'])
    def test_invalid_records(self):
        with tempfile.TemporaryDirectory()as d:
            for name,src in [('e.csv','key,key\n1,2\n'),('e.csv','a,b,c\n1,2\n'),('q.jsonl','{"k":1,"k":2}'),('test.csv','a,b\n1,2,3'),('e.jsonl','[]')]:
                p=Path(d)/name;p.write_text(src,encoding='utf8')
                with self.assertRaises(ValueError):list(rows(p))
    def test_duplicate(self):
        pair=[(1,dict(case_id="x",before="a",after="b"))]
        with self.assertRaises(ValueError):handoffs(pair*2)
        with self.assertRaises(ValueError):swaps([])
    def test_optional_index_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as d:
            t=swaps(testrows());dest=Path(d)/"Fresh 试验"
            save(t,dest,db=True)
            db=sqlite3.connect(dest/'cases.db')
            try:
                self.assertEqual(db.execute("select outcome from cases").fetchall(),[("steady",)])
                self.assertNotIn('question',[x[1]for x in db.execute("pragma table_info(cases)")])
            finally:db.close()
            with self.assertRaises(ValueError):save(t,dest)
            self.assertEqual(t['dataset_sha256'],json.loads((dest/"summary.json").read_text())['dataset_sha256'])
if __name__=="__main__":unittest.main()
