import csv, json, os, re
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

DATA = "data"; os.makedirs(DATA, exist_ok=True)
JSONL, CSV = f"{DATA}/logins.jsonl", f"{DATA}/logins.csv"
if not os.path.exists(CSV):
    open(CSV, "w", newline="").write("savedAt,username,password,remember\n")

class Handler(SimpleHTTPRequestHandler):
    def do_POST(self):
        if self.path != "/api/login":
            return self.send_error(404)
        raw = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode()
        rec = json.loads(raw or "{}")
        rec["savedAt"] = __import__("datetime").datetime.utcnow().isoformat() + "Z"
        rec["remember"] = bool(rec.get("remember"))
        with open(JSONL, "a") as f: f.write(json.dumps(rec) + "\n")
        with open(CSV, "a", newline="") as f:
            csv.writer(f).writerow(
                [rec["savedAt"], rec["username"], rec["password"], rec["remember"]])
        body = json.dumps({"ok": True, "file": JSONL}).encode()
        self.send_response(201); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body))); self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store"); super().end_headers()

ThreadingHTTPServer(("", 3000), Handler).serve_forever()
