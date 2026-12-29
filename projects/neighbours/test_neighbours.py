import json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import neighbours as n
S=json.loads(Path(__file__).with_name("sample.json").read_text(encoding="utf8"))
class Tests(unittest.TestCase):
    def test_two_lists(self):
        t=n.title_rank(S,10)
        self.assertEqual([x['id'] for x in t['search']],['W001','W002','W003'])
        self.assertEqual(len(t['links']),4)
        self.assertIn('W004',[x["id"]for x in t['links']])
    def test_identifier(self):
        self.assertEqual(n.norm("https://doi.org/10.1038%2FAbC.5"),"10.1038/abc.5")
        with self.assertRaises(ValueError):n.norm("a b")
    def test_bad_received_record(self):
        bad=n.thin({**S['seed'],'doi':'unknown id'})
        self.assertFalse(bad['doi'])
        self.assertEqual(bad['doi_check'],'unknown id')
        self.assertEqual(bad['id'],'W000')
    def test_alert(self):
        self.assertEqual(n.near_titles(n.flat(S)),[["W001","W005"]])
        self.assertEqual(len(n.dedup(n.flat(S))),5)
    def test_doi_is_stronger(self):
        y=[n.thin({**v,'doi':'https://doi.org/10.1038/abc.5'}) for v in n.flat(S)]
        self.assertEqual(len(n.dedup(y)),1)
    def test_offline(self):
        with tempfile.TemporaryDirectory()as d,patch('socket.socket.connect',side_effect=AssertionError('Offline')):
            result=n.make(S,d)
            self.assertEqual((result['records'],result['unique']),(7,5))
            self.assertNotIn("openalex.org",(Path(d)/"reading.csv").read_text(encoding="utf-8-sig"))
            with self.assertRaises(FileExistsError):n.make(S,d)
    def test_csv(self):
        altered=json.loads(json.dumps(S))
        altered['lists']['search'][0]['title']=" =SUM(1)"
        with tempfile.TemporaryDirectory()as d:
            n.make(altered,d)
            self.assertIn("'=SUM(1)",(Path(d)/'reading.csv').read_text(encoding='utf-8-sig'))
    def test_seed_exclusion(self):
        pick=n.choose(S['seed'],dict(search=[S['seed']],references=[S['seed']],citations=[]),'')
        self.assertEqual(pick,{'links':[],'search':[]})
    def test_dangerous_year(self):
        copy=json.loads(json.dumps(S))
        copy['lists']['search'][0]['publication_year']='+99'
        with tempfile.TemporaryDirectory()as d:
            n.make(copy,d)
            self.assertIn("'+99",(Path(d)/'reading.csv').read_text(encoding='utf8'))
    def test_reading_cap_and_metadata(self):
        sample={**S,"fictional":False}
        with tempfile.TemporaryDirectory()as d:
            v=n.make(sample,d,1)
            self.assertEqual(len(v['picks']['links']),1)
            self.assertIn('openalex.org/W',(Path(d)/'reading.csv').read_text(encoding='utf-8-sig'))
if __name__=='__main__':unittest.main()
