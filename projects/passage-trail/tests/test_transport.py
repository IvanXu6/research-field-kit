"""Use a real subprocess and stdio, not a mocked decorator."""
from pathlib import Path
import sys
import tempfile
import unittest

try:
    from mcp import Client, StdioServerParameters
except ImportError:
    Client = None


@unittest.skipUnless(Client, "Install .[mcp] to run the stdio test")
class Transport(unittest.IsolatedAsyncioTestCase):
    async def test_real_stdio(self):
        with tempfile.TemporaryDirectory(prefix="文献 ") as td:
            f = Path(td) / "周报.txt"
            f.write_text("库存 318 件。\n", encoding="utf-8")
            config = StdioServerParameters(
                command=sys.executable, args=["-B", "-m", "passage_trail", "--root", td, "serve"])
            async with Client(config, read_timeout_seconds=25) as client:
                t = (await client.list_tools()).tools
                self.assertEqual({o.name for o in t}, {"find_passages", "pin_passage", "verify_passage"})
                self.assertTrue(all(o.annotations.read_only_hint for o in t))

                async def call(name, **data):
                    response = await client.call_tool(name, data)
                    self.assertFalse(response.is_error, response.content)
                    self.assertIsInstance(response.structured_content, dict, response.content)
                    return response.structured_content

                self.assertEqual((await call("find_passages", query="库存"))["count"], 1)
                self.assertIn("error", await call("pin_passage", file="../other.md", line=1))
                a = await call("pin_passage", file=f.name, line=1)
                self.assertEqual((await call("verify_passage", anchor=a))["status"], "unchanged")
                f.write_text("库存 38 件。\n", encoding="utf-8")
                r = await call("verify_passage", anchor=a)
                self.assertEqual(r["status"], "possible_edit")
                self.assertEqual(r["candidate_numbers"], ["38"])
                self.assertEqual(list(Path(td).iterdir()), [f])
                print("stdio", client.protocol_version, "3 tools, 5 calls, edit detected")


if __name__ == "__main__":
    unittest.main()
