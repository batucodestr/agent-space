"""A scripted local HTTP server speaking the OpenAI-compatible and Anthropic wire formats.
It checks that our adapters build correct requests (auth headers, tool schemas, tool-result messages). It is NOT a real model."""
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class FakeLLM:
    def __init__(self, key="sk-test", script=None, delay=0.0, status=200, fail_first=None, error="boom"):
        """status: every call answers with it. fail_first: HTTP codes for the first calls, then the script runs. error: body of a failure."""
        self.key, self.script, self.delay, self.status = key, list(script or []), delay, status
        self.fail_first, self.error, self.get_status = list(fail_first or []), error, 200
        self.requests: list[dict] = []
        outer = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _send(self, code, obj):
                b = json.dumps(obj).encode()
                self.send_response(code)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(b)))
                self.end_headers()
                self.wfile.write(b)

            def _authed(self):
                return self.headers.get("authorization") == f"Bearer {outer.key}" or self.headers.get("x-api-key") == outer.key

            def do_GET(self):
                if not self._authed():
                    return self._send(401, {"error": "bad key"})
                if outer.get_status != 200:
                    return self._send(outer.get_status, {"error": outer.error})
                self._send(200, {"data": [{"id": "m"}]})

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["content-length"])))
                outer.requests.append(dict(path=self.path, headers=dict(self.headers), body=body))
                if not self._authed():
                    return self._send(401, {"error": "bad key"})
                if outer.delay:
                    time.sleep(outer.delay)
                code = outer.fail_first.pop(0) if outer.fail_first else outer.status
                if code != 200:
                    return self._send(code, {"error": outer.error})
                self._send(200, outer.script.pop(0)(body) if callable(outer.script[0]) else outer.script.pop(0))

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def stop(self):
        self.httpd.shutdown()


def oa_tool(name, args, cid="c1"):
    return {"choices": [{"message": {"role": "assistant", "content": None, "tool_calls": [{"id": cid, "type": "function", "function": {"name": name, "arguments": json.dumps(args)}}]}}]}


def oa_text(t):
    return {"choices": [{"message": {"role": "assistant", "content": t}}]}


def an_tool(name, args, tid="tu1"):
    return {"content": [{"type": "text", "text": "working"}, {"type": "tool_use", "id": tid, "name": name, "input": args}], "stop_reason": "tool_use"}


def an_text(t):
    return {"content": [{"type": "text", "text": t}], "stop_reason": "end_turn"}
