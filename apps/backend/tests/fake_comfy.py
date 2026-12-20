"""A scripted local HTTP server that speaks the small part of the ComfyUI API Content Studio uses
(/system_stats, /object_info, /prompt, /history, /view, /interrupt). It checks that we send a well-formed workflow and
handle every response shape; it does NOT generate images - it returns a fixed tiny PNG. Real generation needs real ComfyUI."""
import json
import struct
import threading
import time
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse


def tiny_png(w=8, h=8) -> bytes:
    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    raw = b"".join(b"\x00" + b"\x20\x80\xc0" * w for _ in range(h))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


class FakeComfy:
    def __init__(self, checkpoints=("sdxl_base.safetensors",), polls=2, mode="ok", job_seconds=0.0):
        self.checkpoints, self.polls, self.mode, self.job_seconds = list(checkpoints), polls, mode, job_seconds
        self.prompts: list[dict] = []
        self.interrupts = 0
        self.active = 0
        self.max_active = 0
        self._seen: dict[str, float] = {}
        self._polled: dict[str, int] = {}
        outer = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _send(self, code, body, ctype="application/json"):
                b = body if isinstance(body, bytes) else json.dumps(body).encode()
                self.send_response(code)
                self.send_header("content-type", ctype)
                self.send_header("content-length", str(len(b)))
                self.end_headers()
                self.wfile.write(b)

            def do_GET(self):
                u = urlparse(self.path)
                if u.path == "/system_stats":
                    return self._send(200, {"system": {"os": "fake"}})
                if u.path == "/object_info/CheckpointLoaderSimple":
                    return self._send(200, {"CheckpointLoaderSimple": {"input": {"required": {"ckpt_name": [outer.checkpoints]}}}})
                if u.path.startswith("/history/"):
                    pid = u.path.rsplit("/", 1)[1]
                    if outer.mode == "never":
                        return self._send(200, {})
                    outer._polled[pid] = outer._polled.get(pid, 0) + 1
                    if outer._polled[pid] <= outer.polls or time.time() - outer._seen[pid] < outer.job_seconds:
                        return self._send(200, {})
                    outer.active = max(0, outer.active - 1) if pid in outer._seen and outer._seen.pop(pid) else outer.active
                    if outer.mode == "error":
                        return self._send(200, {pid: {"status": {"status_str": "error", "messages": [["execution_error", {"exception_message": "CUDA out of memory"}]]}, "outputs": {}}})
                    return self._send(200, {pid: {"status": {"status_str": "success"}, "outputs": {"7": {"images": [{"filename": "agentspace_00001_.png", "subfolder": "", "type": "output"}]}}}})
                if u.path == "/view":
                    assert parse_qs(u.query)["filename"][0].endswith(".png")
                    return self._send(200, b"<html>not a png</html>" if outer.mode == "badbytes" else tiny_png(), "image/png")
                self._send(404, {"error": "no"})

            def do_POST(self):
                body = self.rfile.read(int(self.headers.get("content-length") or 0))
                if self.path == "/interrupt":
                    outer.interrupts += 1
                    return self._send(200, {})
                if self.path == "/prompt":
                    data = json.loads(body)
                    outer.prompts.append(data)
                    if outer.mode == "reject":
                        return self._send(400, {"error": {"type": "prompt_outputs_failed_validation", "message": "Value not in list: ckpt_name"}})
                    pid = f"p{len(outer.prompts)}"
                    outer._seen[pid] = time.time()
                    outer.active += 1
                    outer.max_active = max(outer.max_active, outer.active)
                    return self._send(200, {"prompt_id": pid})
                self._send(404, {"error": "no"})

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def stop(self):
        self.httpd.shutdown()
