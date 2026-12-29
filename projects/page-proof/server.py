"""One temporary session on a random loopback port. Uploaded PDF bytes stay in memory."""

from __future__ import annotations
import json, secrets, time, threading, webbrowser
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit, unquote, parse_qs
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from desk import ROOT, MAX_BYTES, InputError, Reader, Engines, from_path, DEFAULT, verify_question
from page_notes import words, reopen

ASSETS = ROOT / "app"
DEMO = ROOT / "examples" / "report.pdf"
IDLE = 25 * 60


class Stopped(Exception):
    pass


class Workspace:
    def __init__(self):
        self.secret = secrets.token_urlsafe(28)
        self.models = Engines()
        self.reader = None
        self.last = time.monotonic()
        self.pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="local-pdf")
        self.mu = threading.Lock()
        self.stop = threading.Event()
        self.cancel = threading.Event()
        self.task = {}

    def busy(self):
        return self.task.get("state") == "running"

    def check_doc(self, doc_id):
        if self.reader is None or not secrets.compare_digest(self.reader.fingerprint, str(doc_id)):
            raise InputError("当前文件已更换，请重新选择 PDF。")

    def load(self, raw, name):
        if self.busy():
            raise InputError("请先取消当前查询。")

        def do():
            new = Reader(self.models, raw, name)
            if self.reader:
                self.reader.close()
            self.reader = new
            self.task = {}
            return new.meta()

        return self.pool.submit(do).result()

    def reset(self):
        if self.busy():
            raise InputError("请先取消当前查询。")

        def do():
            if self.reader:
                self.reader.close()
            self.reader = None
            self.task = {}

        return self.pool.submit(do).result()

    def start(self, obj):
        with self.mu:
            if self.busy():
                raise InputError("正在查询，请等这一轮完成。")
            self.check_doc(obj.get("doc", ""))
            q = verify_question(obj.get("question"))
            job = secrets.token_hex(9)
            self.cancel.clear()
            self.task = dict(state="running", job=job, stage="正在准备本机检索", at=0, total=0)

        def progress(msg, a, b):
            if self.cancel.is_set() or self.stop.is_set():
                raise Stopped()
            with self.mu:
                self.task.update(stage=msg, at=a, total=b)

        def do():
            try:
                result = self.reader.ask(
                    q, obj.get("mode", DEFAULT), obj.get("translate", True) is not False, progress
                )
                final = dict(state="ready", job=job, result=result)
            except Stopped:
                final = dict(state="stopped", job=job)
            except (InputError, ValueError) as e:
                final = dict(state="error", job=job, message=str(e))
            except MemoryError:
                final = dict(
                    state="error",
                    job=job,
                    message="可用内存不足，请先用关键词模式，或只打开要查的章节。",
                )
            except (ImportError, OSError):
                final = dict(
                    state="error",
                    job=job,
                    message="本机缺少模型文件或依赖。先用关键词模式，或查看目录里的安装说明。",
                )
            except Exception as e:
                # No question, path, or document text in the error response or logs.
                line = (
                    "显存不足，请先改用关键词模式。"
                    if "out of memory" in str(e).lower()
                    else "这次计算没有完成。可以改用关键词模式，或换一份有文字层的 PDF。"
                )
                final = dict(state="error", job=job, message=line, reason=type(e).__name__)
            with self.mu:
                self.task = final

        self.pool.submit(do)
        return {"job": job}

    def status(self, j):
        with self.mu:
            if j != self.task.get("job"):
                raise InputError("查询记录已清除，请重新检索。")
            return self.task.copy()

    def on_source(self, id_, fn, value):
        if self.busy():
            raise InputError("请等当前查询结束后再打开摘录。")

        def do():
            self.check_doc(id_)
            return fn(self.reader, value)

        return self.pool.submit(do).result()

    def page(self, id_, n, size):
        def do():
            self.check_doc(id_)
            return self.reader.page_png(n, size)

        return self.pool.submit(do).result()

    def close(self):
        self.stop.set()
        self.cancel.set()
        self.pool.shutdown(wait=True)
        if self.reader:
            self.reader.close()
        self.reader = None
        self.task = {}


class Handler(BaseHTTPRequestHandler):
    server_version = "YuanYe"
    sys_version = ""

    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(30)

    def send(self, data, typ="application/json; charset=utf-8", code=200):
        if not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=False, allow_nan=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", typ)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
        )
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        self.wfile.write(data)

    def dispatch(self, post):
        ws = self.server.ws
        link = urlsplit(self.path)
        path = link.path
        host = "127.0.0.1:" + str(self.server.server_port)
        if (
            self.headers.get("Host") != host
            or self.headers.get("Origin") not in (None, "http://" + host)
            or self.headers.get("Sec-Fetch-Site") == "cross-site"
        ):
            return self.send({"error": "限本机同一页面使用。"}, code=403)
        if path.startswith("/api/") or post:
            if not secrets.compare_digest(self.headers.get("X-Yuanye", ""), ws.secret):
                return self.send({"error": "会话已过期。请重新打开入口。"}, code=403)
        ws.last = time.monotonic()
        if not post:
            if path == "/":
                html = (
                    (ASSETS / "index.html")
                    .read_text(encoding="utf8")
                    .replace("__LOCAL_KEY__", ws.secret)
                    .replace("__LOCAL_DEFAULT__", DEFAULT)
                )
                return self.send(html.encode(), "text/html; charset=utf-8")
            if path in (
                "/app.js",
                "/view.js",
                "/actions.js",
                "/notes.js",
                "/notes.css",
                "/style.css",
                "/small.css",
                "/icon.svg",
            ):
                f = ASSETS / path[1:]
                return self.send(
                    f.read_bytes(),
                    {
                        ".js": "application/javascript; charset=utf-8",
                        ".css": "text/css; charset=utf-8",
                        ".jpg": "image/jpeg",
                        ".json": "application/json; charset=utf-8",
                        ".svg": "image/svg+xml",
                    }[f.suffix],
                )
            query = {k: v[0] for k, v in parse_qs(link.query).items()}
            if path == "/api/page":
                data = ws.page(
                    query.get("doc", ""), int(query.get("p", 0)), int(query.get("size", 1580))
                )
                return self.send(data, "image/png")
            if path == "/api/status":
                return self.send(ws.status(query.get("job", "")))
        else:
            size = int(self.headers.get("Content-Length", "-1"))
            limit = (
                MAX_BYTES
                if path == "/api/pdf"
                else 8 * 1024 * 1024 + 512
                if path == "/api/reopen"
                else 12000
            )
            if size < 0 or size > limit:
                return self.send({"error": "请上传 96 MB 以内的 PDF。"}, code=413)
            if self.headers.get("Transfer-Encoding"):
                return self.send({"error": "请一次选一份文件。"}, code=400)
            raw = self.rfile.read(size)
            if len(raw) != size:
                raise InputError("文件传输中断，请重试。")
            if path == "/api/pdf":
                name = unquote(self.headers.get("X-Name", "document.pdf"))[:480]
                return self.send(ws.load(raw, name))
            if path == "/api/example":
                return self.send(ws.load(from_path(DEMO), "report.pdf"))
            if path in ("/api/words", "/api/reopen"):
                obj = json.loads(raw)
                if not isinstance(obj, dict):
                    raise InputError("请使用查原页导出的 JSON。")
                if path == "/api/words":
                    return self.send(ws.on_source(obj.get("doc"), words, obj.get("page")))
                return self.send(ws.on_source(obj.get("doc"), reopen, obj.get("record")))
            if path == "/api/ask":
                obj = json.loads(raw)
                if not isinstance(obj, dict):
                    raise InputError("问题格式不正确。")
                return self.send(ws.start(obj), code=202)
            if path == "/api/cancel":
                ws.cancel.set()
                return self.send({"ok": True})
            if path == "/api/reset":
                ws.reset()
                return self.send({"ok": True})
            if path == "/api/end":
                ws.stop.set()
                ws.cancel.set()
                return self.send({"ok": True})
        return self.send({"error": "无法找到这个页面。"}, code=404)

    def handle_call(self, post):
        try:
            self.dispatch(post)
        except (TimeoutError, BrokenPipeError, ConnectionError):
            pass
        except InputError as e:
            self.send({"error": str(e)}, code=400)
        except (ValueError, TypeError, KeyError):
            self.send({"error": "参数无效，请重试。"}, code=400)
        except Exception:
            self.send({"error": "本机读取失败。请检查 PDF 并重试。"}, code=500)

    def do_GET(self):
        self.handle_call(False)

    def do_POST(self):
        self.handle_call(True)


def serve(open_tab=True):
    ws = Workspace()
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        server.ws = ws
        server.timeout = 0.5
        url = f"http://127.0.0.1:{server.server_port}/"
        print("查原页 · 当前地址 " + url, flush=True)
        print("按 Ctrl+C 结束。空闲 25 分钟后自动退出。", flush=True)
        if open_tab:
            webbrowser.open(url, new=2)
        try:
            while not ws.stop.is_set():
                if not ws.busy() and time.monotonic() - ws.last > IDLE:
                    break
                server.handle_request()
        except KeyboardInterrupt:
            pass
        finally:
            ws.close()
