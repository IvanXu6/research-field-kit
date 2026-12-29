"""Launch a single local editing room. Python 3.11+; standard library only."""
import argparse
import json
import secrets
import sqlite3
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from studio import Studio, Invalid, Stale

ROOT = Path(__file__).resolve().parent
WEB = ROOT / 'web'
ASSETS = {
    '/': ('index.html', 'text/html'),
    '/app.css': ('app.css', 'text/css'),
    '/app.js': ('app.js', 'text/javascript'),
    '/rehearsal.js': ('rehearsal.js', 'text/javascript'),
    '/within.js': ('within.js', 'text/javascript'),
    '/camera.js': ('camera.js', 'text/javascript'),
    '/within.css': ('within.css', 'text/css'),
    '/rehearsal.css': ('rehearsal.css', 'text/css'),
    '/art.js': ('art.js', 'text/javascript'),
    '/cast.js': ('cast.js', 'text/javascript'),
    '/mp4.js': ('mp4.js', 'text/javascript'),
    '/source.js': ('source.js', 'text/javascript'),
    '/stories.js': ('stories.js', 'text/javascript'),
    '/media.js': ('media.js', 'text/javascript'),
    '/icons.svg': ('icons.svg', 'image/svg+xml'),
}


class Room(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def host_ok(self):
        return self.headers.get('Host') == self.server.addr

    def reply(self, status, obj, mime='application/json'):
        data = obj if isinstance(obj, bytes) else json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Type', mime+'; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',
                         "default-src 'self'; base-uri 'none'; connect-src 'self'; frame-ancestors 'none'; "
                         "form-action 'none'; object-src 'none'; img-src 'self' data: blob:; "
                         "media-src 'self' blob:; style-src 'self' 'unsafe-inline'")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not self.host_ok():
            return self.reply(403, {})
        if self.path == '/favicon.ico':
            return self.reply(204, b'')
        if self.path not in ASSETS:
            return self.reply(404, {})
        file, mime = ASSETS[self.path]
        try:
            data = (WEB/file).read_bytes()
        except OSError:
            return self.reply(404, {})
        if file == 'index.html':
            data = data.replace(b'__ROOM_KEY__', self.server.key.encode())
        self.reply(200, data, mime)

    def do_POST(self):
        if not (self.host_ok() and self.headers.get('Origin') == self.server.origin
                and secrets.compare_digest(self.headers.get('X-Room-Key','').encode(),self.server.key.encode())
                and self.headers.get_content_type() == 'application/json'):
            return self.reply(403, {'error':'连接已切换，请重新打开页面。'})
        if self.path not in ('/api/room', '/api/stop'):
            return self.reply(404,{})
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 2600000:
                raise Invalid('字幕太大，请截一段试试。')
            self.connection.settimeout(8)
            payload = json.loads(self.rfile.read(length).decode('utf-8'))
            if self.path == '/api/stop':
                self.reply(200, {"closed": True})
                threading.Thread(target=self.server.shutdown,daemon=True).start()
                return
            result = self.server.studio.run(payload)
            self.reply(200, result)
        except Stale as e:
            self.reply(409, {'error':str(e)})
        except Invalid as e:
            self.reply(400, {'error':str(e)})
        except (ValueError, RecursionError, TimeoutError, OverflowError):
            self.reply(400, {'error':'这次请求没有读完，请重新打开。'})
        except sqlite3.Error:
            self.reply(503, {'error':'本机保存暂时不可用。请检查文件夹权限后重试。'})


def serve(db, port=0, launch=False):
    studio = Studio(db)
    with ThreadingHTTPServer(('127.0.0.1',port), Room) as s:
        s.addr = f'127.0.0.1:{s.server_port}'
        s.origin = 'http://' + s.addr
        s.key = secrets.token_urlsafe(24)
        s.studio = studio
        print(s.origin+'/', flush=True)
        if launch:
            webbrowser.open(s.origin+'/')
        try:
            s.serve_forever(poll_interval=.14)
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--db', type=Path, default=ROOT/'data'/'room.sqlite')
    parser.add_argument('--port', type=int, default=0)
    parser.add_argument('--no-open', action='store_true')
    opts = parser.parse_args()
    serve(opts.db,opts.port,not opts.no_open)

