"""Single-user localhost review session. No remote resources, no document history."""

from __future__ import annotations
import contextlib, http.server, json, threading, shutil, time, webbrowser, secrets, tempfile, re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from launch import ROOT as BASE, WORK as TMP
from footage import export, UserError, Stopped, LIMIT
from index_video import observe
from locate import Locator
from proof import answers
from deskdata import DEMO, presets, ui_data
from perception import ScreenOCR, Granite

IDLE = 30 * 60


def token():
    return secrets.token_hex(12)


def compact(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf8")


def error_text(e):
    if isinstance(e, UserError):
        return str(e)
    if isinstance(e, Stopped):
        return "已停止，仍可回到刚才的录像。"
    if isinstance(e, PermissionError):
        return "当前账户无法读写项目临时目录，请检查此文件夹能否打开。"
    if isinstance(e, OSError):
        return "本机读写失败，请检查文件和剩余空间。"
    return "未能完成处理。请换一段常用格式的短片重试。（" + type(e).__name__ + "）"


def cleanup(folder):
    if not folder:
        return
    try:
        shutil.rmtree(folder)
    except (PermissionError, OSError):
        pass  # Retry when the session closes, after all video readers stop.


class Desk:
    def __init__(self, root):
        self.root = root
        self.pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="video")
        self.gate = threading.RLock()
        self.edit = threading.RLock()
        self.quit = threading.Event()
        self.cancel = threading.Event()
        self.last = time.monotonic()
        self.busy = False
        self.job = {}
        self.revision = token()
        self.files = {}
        self.secret = token()
        self.model = Granite()
        self.ocr = None
        self.frames = root / "example"
        self.ocr = ScreenOCR()
        self.demo = Locator(observe(DEMO, self.frames, self.ocr), self.model)
        self.starters = presets(self.demo)
        self.index = self.demo
        self.media = self.path = DEMO
        self.temp = None

    def touch(self):
        self.last = time.monotonic()

    def progress(self, title, done, total):
        if self.cancel.is_set() or self.quit.is_set():
            raise Stopped()
        with self.gate:
            self.job.update(title=title, done=round(float(done), 2), total=round(float(total), 2))

    def status(self):
        with self.gate:
            return dict(
                busy=self.busy,
                revision=self.revision,
                example=self.index is self.demo,
                job=self.job.copy(),
            )

    def info(self):
        with self.gate:
            return dict(
                revision=self.revision,
                example=self.index is self.demo,
                overview=ui_data(self.index, self.temp or self.frames),
                presets=self.starters if self.index is self.demo else [],
            )

    def display_path(self, rev, clip=False):
        with self.gate:
            if clip:
                return self.files.get(rev)
            return self.media if rev == self.revision else None

    def swap(self, source, media, idx, temp):
        with self.gate:
            old = self.temp
            self.temp = temp
            self.path = source
            self.media = media
            self.index = idx
            self.revision = token()
            for v in self.files.values():
                with contextlib.suppress(OSError):
                    v.unlink()
            self.files = {}
        cleanup(old)

    def idle(self, rev=None):
        if self.busy:
            raise UserError("正在处理录像，请等进度结束或点停止。")
        if rev and rev != self.revision:
            raise UserError("录像已更换。请刷新页面。")

    def search(self, p):
        with self.edit:
            with self.gate:
                self.idle(p["revision"])
                idx = self.index
            if p.get("method", "hybrid") not in ("hybrid", "rules"):
                raise UserError("不支持这种检索方式。")
            return answers(idx, p["q"], p.get("mode", "auto"), p.get("method", "hybrid"))

    def start(self, task, handler=None, count=0, p=None):
        with self.gate:
            self.idle((p or {}).get("revision"))
            self.busy = True
            self.cancel.clear()
            self.job = dict(type=task, id=token(), title="准备录像", done=0, total=1)
            job = self.job["id"]
        folder = None
        try:
            if task == "upload":
                folder = Path(tempfile.mkdtemp(dir=self.root, prefix="import-"))
                with (folder / "source.bin").open("xb") as file:
                    used = 0
                    while used < count:
                        s = handler.rfile.read(min(1024 * 1024, count - used))
                        if not s:
                            raise UserError("读取中断，原来的录像还在。")
                        file.write(s)
                        used += len(s)
                        self.progress("读取本机文件", used, count)
            self.pool.submit(self.execute, task, folder, p)
        except Exception:
            cleanup(folder)
            with self.gate:
                self.busy = False
                self.job.update(error="读取中断，原来的录像还在。")
            raise
        return dict(id=job)

    def execute(self, task, folder, p):
        try:
            with self.edit:
                if task == "upload":
                    path = folder / "source.bin"
                    self.progress("打开录像", 0, 1)
                    if self.ocr is None:
                        self.ocr = ScreenOCR()
                    data = observe(path, folder, self.ocr, progress=self.progress)
                    idx = Locator(data, self.model, self.progress)
                    media = path
                    info = data["media"]
                    if not info["ready_mp4"]:
                        media = folder / "preview.mp4"
                        export(
                            path,
                            info,
                            0,
                            info["duration"],
                            media,
                            lambda s, a, b: self.progress("准备浏览器预览", a, b),
                            preview=True,
                        )
                    self.progress("整理回看时间", 1, 1)
                    self.swap(path, media, idx, folder)
                    folder = None
                elif task == "export":
                    name = token()
                    out = self.root / (name + ".mp4")
                    self.progress("导出无声片段", 0, 1)
                    try:
                        meta = export(
                            self.path,
                            self.index.data["media"],
                            float(p["start"]),
                            float(p["end"]),
                            out,
                            self.progress,
                        )
                        self.progress("检查片段", 1, 1)
                    except Exception:
                        with contextlib.suppress(OSError):
                            out.unlink()
                        raise
                    with self.gate:
                        while len(self.files) > 1:
                            old = self.files.pop(next(iter(self.files)))
                            with contextlib.suppress(OSError):
                                old.unlink()
                        self.files[name] = out
                        self.job.update(file=name, clip=meta)
                elif task == "reset":
                    self.swap(DEMO, DEMO, self.demo, None)
        except Exception as err:
            with self.gate:
                self.job.update(error=error_text(err))
        finally:
            cleanup(folder)
            with self.gate:
                self.touch()
                self.busy = False

    def close(self):
        self.cancel.set()
        self.quit.set()
        self.pool.shutdown(wait=True, cancel_futures=True)


class Local(http.server.ThreadingHTTPServer):
    daemon_threads = False
    allow_reuse_address = False
    block_on_close = True

    def handle_error(self, request, client_address):
        pass


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "Review"

    def setup(self):
        super().setup()
        self.connection.settimeout(25)

    def log_message(self, *_):
        pass

    def heads(self, status, mime, size, extra=None):
        self.send_response(status)
        for k, v in {
            "Content-Type": mime,
            "Content-Length": str(size),
            "Cache-Control": "no-store, private",
            "Referrer-Policy": "no-referrer",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            "Cross-Origin-Resource-Policy": "same-origin",
            "Connection": "close",
            "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
            **(extra or {}),
        }.items():
            self.send_header(k, v)
        self.end_headers()

    def send(self, status, raw, mime="application/json; charset=utf-8"):
        if not isinstance(raw, bytes):
            raw = compact(raw)
        self.heads(status, mime, len(raw))
        if self.command != "HEAD":
            self.wfile.write(raw)

    def valid(self):
        if self.headers.get("Host") != self.server.host:
            return False
        if self.headers.get("Origin") not in (None, self.server.origin):
            return False
        if self.headers.get("Sec-Fetch-Site", "none") not in ("none", "same-origin"):
            return False
        return True

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        d = self.server.desk
        if not self.valid():
            return self.send(403, {})
        try:
            if self.path in ("/", "/index.html"):
                body = (
                    (BASE / "app/index.html")
                    .read_text(encoding="utf8")
                    .replace("SERVER_KEY", d.secret)
                )
                d.touch()
                return self.send(200, body.encode("utf8"), "text/html; charset=utf-8")
            for fn, mime in {
                "main.js": "text/javascript",
                "review.js": "text/javascript",
                "export.js": "text/javascript",
                "init.js": "text/javascript",
                "ui.css": "text/css",
                "icon.svg": "image/svg+xml",
            }.items():
                if self.path == "/" + fn:
                    return self.send(
                        200, (BASE / "app" / fn).read_bytes(), mime + "; charset=utf-8"
                    )
            m = re.fullmatch(r"/(media|clip)/([0-9a-f]{24})/([0-9a-f]{24})\.mp4", self.path)
            if m and secrets.compare_digest(m[2], d.secret):
                source = d.display_path(m[3], m[1] == "clip")
                if source:
                    d.touch()
                    with source.open("rb") as f:
                        return self.movie(f, m[1] == "clip")
            self.send(404, {})
        except (BrokenPipeError, ConnectionError, TimeoutError):
            return
        except OSError:
            self.send(404, {})

    def movie(self, f, download):
        f.seek(0, 2)
        size = f.tell()
        a, b = 0, size - 1
        code = 200
        extra = {"Accept-Ranges": "bytes"}
        if download:
            extra["Content-Disposition"] = 'attachment; filename="moment.mp4"'
        value = self.headers.get("Range")
        if value:
            m = re.fullmatch(r"bytes=(\d{0,14})-(\d{0,14})", value)
            if not m or not (m[1] or m[2]):
                return self.heads(416, "video/mp4", 0, {"Content-Range": "bytes */" + str(size)})
            if not m[1]:
                a = max(0, size - int(m[2]))
            else:
                a = int(m[1])
                b = min(b, int(m[2])) if m[2] else b
            if a > b or a >= size:
                return self.heads(416, "video/mp4", 0, {"Content-Range": "bytes */" + str(size)})
            code = 206
            extra.update({"Content-Range": f"bytes {a}-{b}/{size}"})
        self.heads(code, "video/mp4", b - a + 1, extra)
        if self.command == "HEAD":
            return
        f.seek(a)
        while a <= b and not self.server.desk.quit.is_set():
            chunk = f.read(min(256 * 1024, b - a + 1))
            if not chunk:
                break
            self.wfile.write(chunk)
            a += len(chunk)

    def do_POST(self):
        d = self.server.desk
        if not self.valid() or self.headers.get("X-Local-Key") != d.secret:
            return self.send(403, {})
        try:
            d.touch()
            n = int(self.headers.get("Content-Length", "0"))
            if self.headers.get("Transfer-Encoding"):
                return self.send(400, {})
            if self.path == "/upload":
                if not 0 < n <= LIMIT:
                    raise UserError("请选择不超过 850 MB 的非空录像。")
                return self.send(202, d.start("upload", self, n))
            if n < 0 or n > 8192:
                return self.send(413, {})
            p = json.loads(self.rfile.read(n)) if n else {}
            if not isinstance(p, dict):
                return self.send(400, {})
            if self.path == "/info":
                data = d.info()
            elif self.path == "/status":
                data = d.status()
            elif self.path == "/search":
                data = d.search(p)
            elif self.path in ("/export", "/reset"):
                data = d.start(self.path[1:], p=p)
            elif self.path == "/cancel":
                d.cancel.set()
                data = {}
            elif self.path == "/quit":
                d.quit.set()
                data = {}
            else:
                return self.send(404, {})
            self.send(200, data)
        except (BrokenPipeError, ConnectionError, TimeoutError):
            pass
        except Exception as e:
            self.send(400, {"error": error_text(e)})


def serve(auto=False):
    with tempfile.TemporaryDirectory(
        dir=TMP, prefix="session-", ignore_cleanup_errors=True
    ) as name:
        desk = Desk(Path(name))
        with Local(("127.0.0.1", 0), Handler) as server:
            server.desk = desk
            server.timeout = 0.35
            server.host = "127.0.0.1:" + str(server.server_port)
            server.origin = "http://" + server.host
            print("哪一秒  " + server.origin + "/", flush=True)
            print("退出请点页面右上角，或在这里按 Ctrl+C。空闲 30 分钟自动关闭。", flush=True)
            try:
                if auto:
                    webbrowser.open(server.origin + "/")
                while not desk.quit.is_set():
                    server.handle_request()
                    if not desk.busy and time.monotonic() - desk.last > IDLE:
                        break
            except KeyboardInterrupt:
                pass
            finally:
                desk.close()
    print("本次会话已结束。", flush=True)
