"""Private single-call Camelot worker. Input PDF on stdin, cells on stdout."""

import json
import sys
import tempfile
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parent))


def deny(event, args):
    if event in {"socket.connect", "socket.sendto", "socket.getaddrinfo"}:
        raise RuntimeError("Offline operation only")


if __name__ == "__main__":
    sys.addaudithook(deny)
    tempfile.tempdir = str(Path.cwd())
    import grid
    from trace import stream_in_process

    source = sys.stdin.buffer.read(grid.LIMIT + 1)
    area = SimpleNamespace(size=json.loads(sys.argv[2]), roi=json.loads(sys.argv[3]))
    cells = stream_in_process(source, int(sys.argv[1]), area)
    print(json.dumps(cells, allow_nan=False))
