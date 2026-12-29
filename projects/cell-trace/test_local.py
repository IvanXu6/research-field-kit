"""Offline regression tests."""
import unittest,sys,json,subprocess,tempfile
from celltrace import *
from sample import sample
from locate import Box
P=HERE/'practice.pdf'
Q=dict(page=1,row='North',column='Noon',condition='East library',claim='50.00')
class Test(unittest.TestCase):
    def setUp(self):
        self.data=P.read_bytes()
        self.info=run(self.data,Q)[0]
        self.record=dict(schema=SCHEMA,source=self.info['source'],question=Q,mark=self.info['candidates'][1],reason='Table 2, east building',pdfium_binding=version('pypdfium2'))
    def test_pdf(self):self.assertEqual(self.data,sample())
    def test_two(self):self.assertEqual([q['value'] for q in self.info['candidates']],['50.00','46.50'])
    def test_same_value(self):
        self.assertTrue(run(self.data,{**Q,'column':'Evening'})[0]['multiple_locations'])
    def test_claim_independent(self):
        self.assertEqual(self.info['candidates'],run(self.data,{**Q,'claim':'46.50','condition':'west'})[0]['candidates'])
    def test_unknown(self):self.assertEqual(run(self.data,{**Q,'row':'Other'})[0]['candidates'],[])
    def test_replay(self):
        self.assertEqual(verify(self.data,self.record)['value'],'46.50')
        self.assertEqual(verify(self.data,{**self.record,'mark':None})['status'],'unresolved')
    def test_wrong(self):
        with self.assertRaises(ValueError):verify(self.data+b' ',self.record)
        with self.assertRaises(ValueError):verify(self.data,{**self.record,'mark':{**self.record['mark'],'value':'50.00'}})
        with self.assertRaises(ValueError):verify(self.data,{**self.record,'reason':''})
    def test_reject(self):
        for q in [{'page':-1},{'page':2},{'column':'x / y'},{'row':'a\n'},{'page':True},{'row':'a'*200}]:
            with self.assertRaises(ValueError):run(self.data,{**Q,**q})
        with self.assertRaises(ValueError):run(b'empty',Q)
    def test_surface(self):
        s='</script><h1>bad</h1>'
        doc=page_html(*run(self.data,{**Q,'condition':s},True))
        self.assertNotIn(s,doc);self.assertEqual(doc.count('</script>'),2)
        self.assertNotIn('@@IMAGE@@',doc)
    def test_neighbour(self):
        def word(s,x,y):return Box(s,x,y,x+12,y+6)
        ws=[word('Qty',90,30),word('Qty',290,30),word('One',10,60),word('1.0',90,60),
            word('Two',200,60),word('2.0',290,60)]
        self.assertEqual([r['value'] for r in candidates(ws,'One','Qty')],['1.0'])
        self.assertEqual([r['value'] for r in candidates(ws,'Two','Qty')],['2.0'])
    def test_no_overwrite(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'test.html'
            path.write_bytes(b'unchanged')
            res=subprocess.run([sys.executable,'-B',str(HERE/'celltrace.py'),'find',str(P),'--page','1','--row','North','--column','Noon','--out',str(path)],capture_output=True)
            self.assertEqual(res.returncode,2)
            self.assertEqual(path.read_bytes(),b'unchanged')
if __name__=='__main__':unittest.main()
