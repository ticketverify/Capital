import http from 'node:http';
import { mkdir, readFile, appendFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT  = fileURLToPath(new URL('.', import.meta.url));
const DATA  = join(ROOT, 'data');
const JSONL = join(DATA, 'logins.jsonl');
const CSV   = join(DATA, 'logins.csv');
const SPLIT = process.env.SPLIT === '1';          // one file per login

const TYPES = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.json':'application/json',
  '.jsonl':'application/jsonl', '.csv':'text/csv', '.svg':'image/svg+xml',
  '.ico':'image/x-icon', '.png':'image/png', '.woff2':'font/woff2',
};

await mkdir(DATA, { recursive: true });
try { await readFile(CSV); }
catch { await appendFile(CSV, 'savedAt,username,password,remember\n'); }

const send = (res, code, body, type = 'text/plain; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
};

const csvCell = (v) => /[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v;

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  /* ---------- POST /api/login : save input to file ---------- */
  if (req.method === 'POST' && url.pathname === '/api/login') {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 1e6) return send(res, 413, 'Payload too large\n');
    }
    let rec;
    try { rec = JSON.parse(raw || '{}'); } catch { return send(res, 400, 'Invalid JSON\n'); }

    const username = String(rec.username ?? '').trim();
    const password = String(rec.password ?? '');
    if (!username || !password) return send(res, 422, 'username and password required\n');

    const entry = {
      username, password,
      remember: Boolean(rec.remember),
      savedAt: new Date().toISOString(),
      ip: req.socket.remoteAddress,
      ua: req.headers['user-agent'] ?? null,
    };

    await appendFile(JSONL, JSON.stringify(entry) + '\n');
    await appendFile(CSV, [
      entry.savedAt, csvCell(username), csvCell(password), entry.remember,
    ].join(',') + '\n');

    if (SPLIT) {
      const dir = join(DATA, 'logins');
      await mkdir(dir, { recursive: true });
      const stamp = entry.savedAt.replace(/[:.]/g, '-');
      const file = join(dir, `${stamp}__${username.replace(/[^\w.-]/g, '_')}.json`);
      await appendFile(file, JSON.stringify(entry, null, 2) + '\n');
      return send(res, 201, JSON.stringify({ ok: true, file: file.slice(ROOT.length) }) + '\n',
                  TYPES['.json']);
    }
    return send(res, 201, JSON.stringify({ ok: true, file: 'data/logins.jsonl' }) + '\n',
                TYPES['.json']);
  }

  /* ---------- GET /logins.jsonl ---------- */
  if (req.method === 'GET' && url.pathname === '/logins.jsonl') {
    const body = await readFile(JSONL, 'utf8').catch(() => '');
    return send(res, 200, body, TYPES['.jsonl']);
  }

  /* ---------- static files ---------- */
  const rel = normalize(url.pathname === '/' ? '/index.html' : url.pathname)
              .replace(/^(\.\.[/\\])+/, '');
  const file = join(ROOT, rel);
  try {
    const body = await readFile(file);
    send(res, 200, body, TYPES[extname(file)] ?? 'application/octet-stream');
  } catch {
    send(res, 404, 'Not found\n');
  }
}).listen(process.env.PORT || 3000, () => {
  console.log(`capitalone-clone → http://localhost:${process.env.PORT || 3000}`);
});
