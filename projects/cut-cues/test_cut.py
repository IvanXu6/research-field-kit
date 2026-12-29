import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import cut

ROOT=Path(__file__).resolve().parent
sample=ROOT/"examples/locker.srt"
second=ROOT/"examples/later.srt"


def camera(plan,ts):
    return next(shot["shot"] for shot in plan["clips"] if shot["start_ms"]<=ts<shot["end_ms"])


class Edit(unittest.TestCase):
    def test_both_models_would_change_the_second_reply(self):
        files=cut.decide(sample.read_bytes(),15000,teach=["2=L"])
        report=files["review.json"]
        self.assertEqual(report["also_changes"],{"simple":[5],"ensemble":[5]})
        self.assertEqual(camera(files["selected.cuts.json"],9300),"L")
        self.assertNotIn("寄存柜",json.dumps(files,ensure_ascii=False))

    def test_exception_does_not_become_a_lesson(self):
        files=cut.decide(sample.read_bytes(),15000,teach=["2=L"],hold=["5=R"],
                         switch=["4=1450:L:R"],engine="simple")
        self.assertEqual(files["review.json"]["also_changes"]["simple"],[])
        plan=files["selected.cuts.json"]
        self.assertEqual([camera(plan,k) for k in (7349,7350,9300,10100,14999)],list("LRRLR"))
        style=files["next.style.json"]
        self.assertEqual(len(style["examples"]),1)
        after=cut.decide(second.read_bytes(),style=style)
        self.assertEqual(after["review.json"]["diff_from_speaker"],[2])
        self.assertEqual(camera(after["selected.cuts.json"],2510),"R")
        self.assertEqual(after["review.json"]["engine"],"simple")

    def test_no_teaching_and_old_style(self):
        local=cut.decide(sample.read_bytes(),hold=["2=L"])
        self.assertNotIn("next.style.json",local)
        self.assertEqual(camera(local["selected.cuts.json"],9360),"R")
        old=cut.decide(sample.read_bytes(),style={"format":"bieqie.style.v1","examples":[[1031,"L"]]})
        self.assertEqual(old["review.json"]["engine"],"ensemble")

    def test_invalid_srt_and_manual_choices(self):
        raw=sample.read_bytes()
        for text in (raw.replace(b'02,450',b'02,100'), raw.replace("[右]".encode(),b''),
                     raw.replace(b'00:00:02,400',b'bad stamp')):
            with self.assertRaises((cut.studio.Invalid, ValueError)):
                cut.decide(text)
        for bad in (dict(switch=["2=850:L:R"]),dict(duration=10000),dict(teach=["1=W"],hold=["1=L"]),
                    dict(teach=["2=X"]),dict(teach=["1=L","1=L"]),dict(hold=["9=L"])):
            with self.assertRaises(ValueError):
                cut.decide(raw,**bad)

    def test_first_gap_and_one_switch(self):
        data=b"1\n00:00:01,000 --> 00:00:02,600\n[L] First"
        plan=cut.decide(data,3000,switch=["1=200:W:R"])["selected.cuts.json"]
        self.assertEqual([camera(plan,n) for n in [500,1000,1199,1200,2900]],list("LWWRR"))

    def test_cli_never_overwrites(self):
        with tempfile.TemporaryDirectory() as tmp:
            args=[sys.executable,"-B",ROOT/"cut.py",sample,"--out",Path(tmp)/"test"]
            r=subprocess.run(args,cwd=tmp,capture_output=True)
            self.assertEqual(r.returncode,0,r.stderr)
            second=subprocess.run(args,cwd=tmp,capture_output=True)
            self.assertEqual(second.returncode,2)

if __name__=="__main__":
    unittest.main()

