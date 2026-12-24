#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Tiny local preview server for chat-ji-piti.

Python's stock ``http.server`` does not understand HTTP Range requests, so in
some browsers audio seeking (waveform drag, arrow keys, Home/End) restarts the
clip from the beginning instead of jumping. This server is the same stdlib-only
static server, plus single-range ``Range: bytes=...`` support for files.

Usage:
    python scripts/serve.py              # http://127.0.0.1:8000/
    python scripts/serve.py --port 8123
    python scripts/serve.py --bind 0.0.0.0 --port 8000   # expose on LAN (phone testing)

Only Python 3.9+ standard library is required. Nothing here is needed on GitHub
Pages: the uploaded static files are the whole site.
"""

from __future__ import annotations

import argparse
import os
import re
import sys
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")
CHUNK = 64 * 1024

# Windows consoles often default to GBK; never crash while printing the brand name.
for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        try:
            _stream.reconfigure(encoding="utf-8", errors="replace")
        except (OSError, ValueError):
            pass


class PreviewHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".mp3": "audio/mpeg",
        ".m4a": "audio/mp4",
        ".js": "text/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".webmanifest": "application/manifest+json; charset=utf-8",
        ".woff2": "font/woff2",
        ".svg": "image/svg+xml; charset=utf-8",
        ".md": "text/markdown; charset=utf-8",
    }

    def _parse_range(self, header: str, size: int) -> tuple[int, int] | None:
        """Return inclusive (start, end) or None when the range is invalid."""
        match = RANGE_RE.match(header.strip())
        if not match or size <= 0:
            return None
        first, last = match.group(1), match.group(2)
        if not first and not last:
            return None
        if not first:  # suffix range: last N bytes
            length = int(last)
            if length <= 0:
                return None
            return max(0, size - length), size - 1
        start = int(first)
        end = min(int(last), size - 1) if last else size - 1
        if start >= size or start > end:
            return None
        return start, end

    def _serve_file(self, head_only: bool):
        path = self.translate_path(self.path)
        if os.path.isdir(path):
            if head_only:
                super().do_HEAD()
            else:
                super().do_GET()
            return
        try:
            handle = open(path, "rb")
        except OSError:
            self.send_error(HTTPStatus.NOT_FOUND, "File not found")
            return

        with handle:
            stat = os.fstat(handle.fileno())
            size = stat.st_size
            range_header = self.headers.get("Range")
            partial = bool(range_header)
            if range_header:
                parsed = self._parse_range(range_header, size)
                if parsed is None:
                    self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    self.send_header("Content-Range", f"bytes */{size}")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                start, end = parsed
            else:
                start, end = 0, max(0, size - 1)
            length = end - start + 1 if size else 0

            self.send_response(HTTPStatus.PARTIAL_CONTENT if partial else HTTPStatus.OK)
            self.send_header("Content-Type", self.guess_type(path))
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(length))
            self.send_header("Last-Modified", self.date_time_string(stat.st_mtime))
            self.send_header("Cache-Control", "no-cache")
            if partial:
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.end_headers()
            if head_only:
                return

            handle.seek(start)
            remaining = length
            while remaining > 0:
                chunk = handle.read(min(CHUNK, remaining))
                if not chunk:
                    break
                try:
                    self.wfile.write(chunk)
                except (BrokenPipeError, ConnectionResetError):
                    break
                remaining -= len(chunk)

    def do_GET(self):  # noqa: N802 - stdlib naming
        self._serve_file(head_only=False)

    def do_HEAD(self):  # noqa: N802 - stdlib naming
        self._serve_file(head_only=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Preview chat-ji-piti locally with HTTP Range support.")
    parser.add_argument("--port", type=int, default=8000, help="port to listen on (default: 8000)")
    parser.add_argument("--bind", default="127.0.0.1", help="address to bind (default: 127.0.0.1; use 0.0.0.0 for LAN)")
    parser.add_argument("--directory", default=str(ROOT), help="folder to serve (default: project root)")
    args = parser.parse_args()

    handler = partial(PreviewHandler, directory=args.directory)
    try:
        server = ThreadingHTTPServer((args.bind, args.port), handler)
    except OSError as exc:
        print(f"无法监听 {args.bind}:{args.port}：{exc}", file=sys.stderr)
        print("端口可能已被占用，换一个试试：python scripts/serve.py --port 8124", file=sys.stderr)
        return 1

    host, port = server.server_address[:2]
    shown = "127.0.0.1" if host in ("0.0.0.0", "") else host
    print(f"chat鸡䴙䴘 本地预览： http://{shown}:{port}/", flush=True)
    print("按 Ctrl+C 停止。", flush=True)
    try:
        server.serve_forever(poll_interval=0.25)
    except KeyboardInterrupt:
        print("\n已停止本地预览。", flush=True)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
