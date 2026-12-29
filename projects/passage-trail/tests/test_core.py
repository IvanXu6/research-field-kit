from contextlib import redirect_stdout, redirect_stderr
from io import StringIO
import json
import os
from pathlib import Path
import tempfile
import unittest

from passage_trail import Library, TrailError
from passage_trail.cli import main


class Notes(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="本地 复查 ")
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.file = self.base / "图.md"
        self.s = "# 交付\n\n不同批次\n报告 p = .318。音乐盒\n请核实\n"
        self.file.write_text(self.s, encoding="utf-8")
        self.pin = Library(self.base).pin("图.md", 4)

    def verify(self, s):
        self.file.write_text(s, encoding="utf-8")
        return Library(self.base).verify(self.pin)

    def test_unchanged(self):
        self.file.write_bytes(b"\xef\xbb\xbf" + self.s.replace("\n", "\r\n").encode())
        self.assertFalse(Library(self.base).verify(self.pin)["review"])

    def test_edited_number(self):
        r = self.verify(self.s.replace(".318", ".0318"))
        self.assertEqual(r["status"], "possible_edit")
        self.assertEqual([r["old_numbers"], r["candidate_numbers"]], [[".318"], [".0318"]])
        self.assertTrue(r["review"])

    def test_unchanged_line_same_context_in_edited_file(self):
        self.assertEqual(self.verify(self.s + "\n额外批注")["status"], "file_changed")

    def test_heading_counterexample(self):
        change = self.s.replace("交付", "撤回")
        self.assertEqual(self.verify(change)["status"], "context_changed")

    def test_moved_and_duplicate(self):
        self.assertEqual(self.verify("\n" + self.s)["status"], "moved")
        self.assertEqual(self.verify(self.s * 2)["status"], "ambiguous")

    def test_deleted_and_renamed(self):
        self.assertEqual(self.verify("")["status"], "quote_missing")
        self.file.unlink()
        self.assertEqual(Library(self.base).verify(self.pin)["status"], "file_missing")
        (self.base / "新.txt").write_text(self.s, encoding="utf-8")
        self.assertEqual(Library(self.base).verify(self.pin)["status"], "other_file")

    def test_invalid_anchor(self):
        for name in ("../图.md", ".hide.md", "q\\图.md", "a:图.md"):
            with self.assertRaises(TrailError):
                Library(self.base).verify(dict(self.pin, file=name))
        with self.assertRaises(TrailError):
            Library(self.base).verify(None)
        self.assertEqual(Library(self.base).verify(dict(self.pin, line=3))["status"], "inconsistent_anchor")

    def test_query(self):
        self.assertEqual(Library(self.base).search("音乐盒")["hits"][0]["line"], 4)
        self.assertEqual(Library(self.base).search("missing")["count"], 0)
        with self.assertRaises(TrailError):
            Library(self.base).search("")

    def test_reference_precision(self):
        text = ("[paper](https://doi.org/10.9999/example.23)\nDOI:10.9999/example.234\n"
                "https://arxiv.org/abs/1234.56789v2\n")
        self.file.write_text(text, encoding="utf-8")
        lib = Library(self.base)
        self.assertEqual(lib.search("10.9999/example.23")["count"], 1)
        self.assertEqual(lib.search("arXiv:1234.56789")["count"], 0)
        self.assertEqual(lib.search("arXiv:1234.56789v2")["count"], 1)

    def test_limits_and_links(self):
        (self.base / ".hidden.md").write_bytes(b"x")
        sub = self.base / "folder"
        sub.mkdir()
        (sub / "private.md").write_text("private")
        os.link(sub / "private.md", self.base / "alias.md")
        self.assertEqual(list(Library(self.base).hashes), ["图.md"])
        (self.base / "broken.md").write_bytes(b"\xff")
        with self.assertRaises(TrailError):
            Library(self.base)

    def test_cli_no_clobber(self):
        pin = str(self.base / "结果.json")
        args = ["--root", str(self.base)]
        cmd = args + ["pin", self.file.name, "4", "--out", pin]
        with redirect_stdout(StringIO()), redirect_stderr(StringIO()):
            self.assertEqual(main(cmd), 0)
            self.assertEqual(main(cmd), 2)
            self.assertEqual(main(args + ["verify", pin, "--strict"]), 0)
            self.verify(self.s.replace(".318", ".0318"))
            self.assertEqual(main(args + ["verify", pin, "--strict"]), 3)
        self.assertEqual(json.loads(Path(pin).read_text("utf-8")), self.pin)
