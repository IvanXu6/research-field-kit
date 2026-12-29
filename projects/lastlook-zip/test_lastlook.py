from __future__ import annotations
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from archive import SUMS, Problem, Snapshot, compare, digest, previews
from fixtures import build, cases, make_demo, pack
from lastlook import check, load_json, page, reference

ROOT = Path(__file__).resolve().parent


def snap(raw):
    return Snapshot.from_bytes("same-name.zip", raw)


class ReadOnly(unittest.TestCase):
    def setUp(self):
        self.files = cases()
        self.original, self.changed, self.repacked = (snap(self.files[k]) for k in
                                                      ("reviewed", "swapped", "repacked"))
        self.record = reference(self.original, True)

    def test_checksum_agreement_is_not_version_identity(self):
        self.assertEqual(self.original.manifest()["status"], "valid")
        self.assertEqual(self.changed.manifest()["status"], "valid")
        self.assertEqual(self.original.size, self.changed.size)
        failure = check(self.changed, self.record)
        self.assertEqual(failure["state"], "blocked")
        self.assertEqual(failure["diff"]["changed"], [SUMS, "policy.json"])
        self.assertEqual(check(self.original, self.record)["state"], "match")
        self.assertFalse(check(self.original, self.record)["identity_verified"])

    def test_same_files_new_container(self):
        self.assertEqual(check(self.repacked, self.record)["reason"], "same_files_different_zip")
        self.assertIsNone(check(self.repacked, reference(self.original))["diff"])

    def test_names_survive_without_source(self):
        first = snap(pack({"稿/开头.txt": b"A", "outro.txt": b"B"}))
        last = snap(pack({"稿/开头.txt": b"C", "aside.txt": b"D"}))
        result = check(last, reference(first, True))
        self.assertEqual(result["diff"], {"added": ["aside.txt"], "removed": ["outro.txt"],
                                          "changed": ["稿/开头.txt"]})
        self.assertEqual(last.manifest()["status"], "absent")

    def test_exact_change_scope_is_not_approval(self):
        allowed = {"changed": [SUMS, "policy.json"]}
        self.assertEqual(compare(self.original, self.changed, allowed)["state"], "awaiting_review")
        self.assertEqual(compare(self.original, self.changed, {"changed": [SUMS]})["state"], "blocked")

    def test_manifest_invalid(self):
        broken = snap(pack({"doc.txt": b"ok", SUMS: b"not checksums"}))
        with self.assertRaises(Problem):
            reference(broken)
        record = dict(self.record, bytes=broken.size, sha256=broken.sha)
        record.pop("members")
        self.assertEqual(check(broken, record)["reason"], "manifest_error")

    def test_reference_schema(self):
        for update in ({"bytes": True}, {"mode": "simulation"}, {"members": {"x": digest(b"x")}},
                       {"format": "lastlook-check/1"}, {"sha256": "a" * 12}):
            with self.assertRaises(Problem):
                check(self.original, dict(self.record, **update))
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)/"ref.json"
            p.write_text('{"bytes":10,"bytes":12}', encoding="utf-8")
            with self.assertRaises(Problem):
                load_json(p)

    def test_invalid_and_ambiguous_inputs(self):
        for raw in (b"oops", pack({"a": b"1", "A": b"2"}), pack({"../f": b"3"}),
                    pack({"a": b"", "a/b": b""}), pack({"CON.txt": b""})):
            with self.assertRaises(Problem):
                snap(raw)

    def test_escaped_preview(self):
        source = b"</script><b>no</b>"
        target = snap(pack({"notes.txt": source}))
        report = compare(None, target)
        html = page(report, previews(report, None, target))
        self.assertNotIn(source.decode(), html)
        self.assertIn(r"\u003c/script\u003e", html)

    def test_rebuild_authored_demo(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)/"generated"
            build(out)
            self.assertEqual((out/"index.html").read_bytes(), (ROOT/"index.html").read_bytes())
            self.assertEqual((ROOT/"index.html").read_bytes(), make_demo().encode("utf-8"))
            for k, data in self.files.items():
                self.assertEqual((out/"sample"/k/"handoff.zip").read_bytes(), data)

    def test_cli_exit_codes_and_never_replace(self):
        with tempfile.TemporaryDirectory() as d:
            def run(code, *args):
                r = subprocess.run([sys.executable, "-B", ROOT/"lastlook.py", *args],
                                   capture_output=True, cwd=d, encoding="utf-8")
                self.assertEqual(r.returncode, code, r.stderr)
                return json.loads(r.stderr if code == 2 else r.stdout)
            orig = Path(d)/"reviewed.zip"
            other = Path(d)/"swapped.zip"
            orig.write_bytes(self.files["reviewed"])
            other.write_bytes(self.files["swapped"])
            run(0, "record", orig, "--out", "keep.json", "--inventory")
            raw = (Path(d)/"keep.json").read_bytes()
            run(2, "record", other, "--out", "keep.json")
            self.assertEqual(raw, (Path(d)/"keep.json").read_bytes())
            run(0, "check", orig, "--ref", "keep.json")
            run(1, "check", other, "--ref", "keep.json", "--out", "diff.json")
            run(0, "compare", other, "--base", orig, "--html", "review.html")
            self.assertEqual(sorted(p.name for p in Path(d).iterdir()),
                             ["diff.json", "keep.json", "review.html", "reviewed.zip", "swapped.zip"])


if __name__ == "__main__":
    unittest.main()

