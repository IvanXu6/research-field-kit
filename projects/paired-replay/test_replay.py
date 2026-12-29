import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
import json
from itertools import permutations

from replay import predictions, outcomes, freeze, evaluate, score, seal, paired

ROOT = Path(__file__).resolve().parent
PRED = ROOT/"examples/predictions.csv"
FEEDBACK = ROOT/"examples/feedback.csv"


class Paired(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.pred = self.root/"独立预测.csv"
        self.pred.write_bytes(PRED.read_bytes())
        self.pin = freeze(self.pred, 4, self.root/"kept")["pin"]
        self.plan = self.root/"kept/plan.json"

    def test_full_example_and_derived_view(self):
        result = evaluate(self.pred, self.plan, FEEDBACK, self.root/"报告", pin=self.pin)
        self.assertEqual(result["hits"], [2, 2])
        self.assertEqual(result["quiet_alerts"], [0, 2])
        self.assertEqual(result["unclear_alerts"], [1, 0])
        self.assertTrue(result["checked_external_pin"])
        data = json.loads((self.root/"报告/report.json").read_bytes())
        self.assertEqual(data["methods"]["a"]["other"], 1)
        self.assertEqual(data["hit_pairs"]["a_only"], 1)
        self.assertEqual(data["hit_pairs"]["b_only"], 1)
        self.assertEqual(data["hit_pairs"]["both"], 1)
        self.assertEqual(data["hit_pairs"]["neither"], 1)
        self.assertNotIn("a_issue", (self.root/"kept/feedback.csv").read_text("utf8"))
        self.assertNotIn("路线", (self.root/"kept/feedback.csv").read_text("utf8"))
        text = (self.root/"报告/report.html").read_text("utf8")
        self.assertIn("核对了指定", text)
        evaluate(self.pred, self.plan, FEEDBACK, self.root/"公开")
        self.assertEqual((self.root/"公开/report.html").read_bytes(), (ROOT/"examples/report.html").read_bytes())

    def test_after_lock_edits_rejected(self):
        with self.assertRaisesRegex(ValueError, "摘要"):
            evaluate(self.pred, self.plan, FEEDBACK, self.root/"bad", pin="0"*64)
        self.pred.write_bytes(self.pred.read_bytes().replace(b",2,", b",3,", 1))
        with self.assertRaisesRegex(ValueError, "改动"):
            evaluate(self.pred, self.plan, FEEDBACK, self.root/"bad")
        self.assertFalse((self.root/"bad").exists())

    def test_budget_and_duplicate_cases(self):
        with self.assertRaisesRegex(ValueError, "名额"):
            seal(PRED.read_bytes(), 8)
        with self.assertRaisesRegex(ValueError, "重复"):
            predictions(b"id,a_score,a_issue,b_score,b_issue\nr,1,x,0,\nr,1,x,0,\n")
        with self.assertRaisesRegex(ValueError, "格式"):
            predictions(b"id,a_score,a_issue,b_score,b_issue\n=1+2,1,x,0,\n")
        with self.assertRaisesRegex(ValueError, "标签"):
            predictions(b"id,a_score,a_issue,b_score,b_issue\nr,0,x,0,\n")

    def test_unclear_keeps_slot_and_no_replacement(self):
        data = b"id,a_score,a_issue,b_score,b_issue\nu,3,x,2,y\nf,2,x,2,x\n"
        keys = seal(data,1)["selected"]
        labels = outcomes(b"id,outcome,actual\nf,corrected,x|z\nu,unclear,\n")
        result, per = score(predictions(data), keys, labels)
        self.assertEqual(result["methods"]["b"]["unclear"], 1)
        self.assertEqual(per[1]["a_status"], "outside")
        self.assertEqual(result["methods"]["b"]["hit"], 0)
        del labels["u"]
        with self.assertRaisesRegex(ValueError, "集合"):
            score(predictions(data), keys, labels)

    def test_tie_bounds_match_all_orders_small_example(self):
        original = ["i1,2,z,2,y","i2,2,y,2,y","i3,2,y,2,z","i4,3,y,3,y"]
        labels = outcomes(b"id,outcome,actual\ni1,corrected,z\ni2,quiet,\ni3,quiet,\ni4,corrected,y\n")
        totals=[]
        for order in permutations(original):
            data = ("id,a_score,a_issue,b_score,b_issue\n"+"\n".join(order)).encode()
            stats, _ = score(predictions(data),seal(data,2)["selected"],labels)
            totals.append(stats["methods"]["a"]["hit"])
        interval = stats["methods"]["a"]["tie"]
        self.assertEqual((min(totals),max(totals)),(interval["min_hits"],interval["max_hits"]))
        self.assertAlmostEqual(sum(totals)/len(totals),interval["uniform_expected_hits"])

    def test_reject_invalid_labels_or_output_reuse(self):
        for line in ("r,corrected,", "r,quiet,reason", "r,unclear,x", "r,corrected,a|a", "r,foo,y"):
            with self.assertRaises(ValueError):
                outcomes(("id,outcome,actual\n"+line).encode())
        with self.assertRaisesRegex(ValueError, "已存在"):
            freeze(self.pred,4,self.root/"kept")

    def test_paired_counts(self):
        self.assertEqual(paired(set(range(6)),set(),set(range(7)))["exact_two_sided"],.03125)
        self.assertEqual(paired(set(),set(),set())["exact_two_sided"],1.0)


if __name__ == "__main__":
    unittest.main()

