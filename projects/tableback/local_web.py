"""One in-memory document per process. No file browser, corpus cache or remote endpoint."""

import hmac
import json
import secrets
import sys
import webbrowser
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import grid
import trace

HERE = Path(__file__).resolve().parent


class Local(ThreadingHTTPServer):
    def server_bind(self):
        # Avoid reverse DNS. All sockets bind to the IPv4 loopback address.
        self.socket.bind(self.server_address)
        self.server_address = self.socket.getsockname()
        self.server_port = self.server_address[1]
        self.host = "127.0.0.1:" + str(self.server_port)
        self.server_name = "127.0.0.1"
        self.origin = "http://" + self.host
        self.token = secrets.token_urlsafe(27)
        self.current = None
        self.stop = False
        self.lock = threading.Lock()
        self.timeout = 0.35

    def get_request(self):
        client, address = super().get_request()
        client.settimeout(25)
        return client, address

    def handle_error(self, *a):
        pass


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def answer(self, data, status=200, content_type="application/json; charset=utf-8"):
        if not isinstance(data, bytes):
            data = json.dumps(
                data, ensure_ascii=False, separators=(",", ":"), allow_nan=False
            ).encode("utf8")
        self.send_response(status)
        for k, v in {
            "Content-Type": content_type,
            "Content-Length": str(len(data)),
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
        }.items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if (
            self.headers.get("Host") != self.server.host
            or urlsplit(self.path).path != "/"
        ):
            return self.answer({}, 404)
        self.answer(
            trace.html({"engines": self.server.engines}).encode("utf8"),
            200,
            "text/html; charset=utf-8",
        )

    def do_POST(self):
        with self.server.lock:
            self.process()

    def process(self):
        s = self.server
        if s.stop:
            return self.answer({}, 410)
        if (
            self.headers.get("Host") != s.host
            or self.headers.get("Origin") != s.origin
            or not hmac.compare_digest(
                self.headers.get("X-Session", "").encode(), s.token.encode()
            )
        ):
            return self.answer(
                {"error": "会话已经失效，请重新打开启动窗口给出的地址。"}, 403
            )
        try:
            n = int(self.headers.get("Content-Length", "-1"))
            if not 0 <= n <= (grid.LIMIT if self.path == "/load" else 4096):
                raise ValueError("请选不超过 120 MiB 的本机 PDF。")
            raw = self.rfile.read(n)
            if len(raw) != n:
                raise ValueError("读取中断，请重试。")
            if self.path == "/stop":
                s.current = None
                self.answer({"stopped": True})
                s.stop = True
                return
            if self.path == "/clear":
                s.current = None
                return self.answer({"cleared": True})
            if self.path == "/example":
                raw = (HERE / "examples/two-values.pdf").read_bytes()
            if self.path in ("/load", "/example"):
                p = 2 if self.path == "/example" else 1
                data, im = grid.preview(raw, p)
                s.current = raw
                return self.answer(dict(meta=data, picture=trace.png_uri(im)))
            req = json.loads(raw)
            if (
                not isinstance(req, dict)
                or not s.current
                or grid.digest(s.current) != req.get("sha256")
            ):
                raise ValueError("当前 PDF 已改变，请重新打开文件。")
            page = req["page"]
            if self.path == "/page":
                data, im = grid.preview(s.current, page)
                return self.answer(dict(meta=data, picture=trace.png_uri(im)))
            if self.path == "/extract":
                if req["engine"] not in s.engines:
                    raise ValueError("尚未安装这个方法。")
                rec, pic = trace.extract(s.current, page, req["box"], req["engine"])
                return self.answer(dict(record=rec, picture=trace.png_uri(pic)))
            return self.answer({}, 404)
        except ValueError as e:
            return self.answer({"error": str(e)[:180]}, 400)
        except Exception as e:
            return self.answer(
                {
                    "error": f"解析未完成（{type(e).__name__}）。请检查文件，或换一种方法。"
                },
                400,
            )


def serve(engines, open_browser):
    with Local(("127.0.0.1", 0), Handler) as s:
        s.engines = engines
        url = s.origin + "/#" + s.token
        print(url, flush=True, file=sys.stderr)
        print(
            "只处理本机文件。点「结束」或按 Ctrl+C 关闭服务。",
            file=sys.stderr,
            flush=True,
        )
        if open_browser:
            webbrowser.open(url)

        def offline(event, args):
            if event in {"socket.connect", "socket.getaddrinfo", "socket.sendto"}:
                raise RuntimeError("offline")

        sys.addaudithook(offline)
        try:
            while not s.stop:
                s.handle_request()
        except KeyboardInterrupt:
            pass
        finally:
            s.current = None
    return {"stopped": True}
