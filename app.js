const form   = document.getElementById('signin');
const alert_ = document.getElementById('alert');
const list   = document.getElementById('saved-list');
const $ = (s) => form.querySelector(s);

document.getElementById('year').textContent = new Date().getFullYear();

/* ---- show / hide password ---- */
const toggle = document.getElementById('toggle');
toggle.addEventListener('click', () => {
  const pw = $('#password');
  const shown = pw.type === 'text';
  pw.type = shown ? 'password' : 'text';
  toggle.textContent = shown ? 'Show' : 'Hide';
  toggle.setAttribute('aria-pressed', String(!shown));
});

/* ---- restore remembered username ---- */
const remembered = localStorage.getItem('co.username');
if (remembered) { $('#username').value = remembered; $('#remember').checked = true; }

/* ---- helpers ---- */
function say(msg, kind = 'ok') {
  alert_.textContent = msg;
  alert_.className = `alert ${kind}`;
  alert_.hidden = false;
}
function setError(name, msg) {
  form.querySelector(`.err[data-for="${name}"]`).textContent = msg || '';
  $('#' + name).closest('.field').classList.toggle('invalid', !!msg);
}
function paint(rows) {
  if (!rows.length) return;
  list.innerHTML = '';
  rows.slice(-8).reverse().forEach((r) => {
    const li = document.createElement('li');
    li.innerHTML = `<strong>${escapeHtml(r.username)}</strong> · ` +
                   `${escapeHtml(r.password)} · ` +
                   `<span class="hint">${new Date(r.savedAt).toLocaleString()}` +
                   `${r.remember ? ' · remembered' : ''}</span>`;
    list.appendChild(li);
  });
}
const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) =>
  ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));

async function loadHistory() {
  try {
    const res = await fetch('/logins.jsonl', { cache: 'no-store' });
    if (!res.ok) throw 0;
    const rows = (await res.text()).trim().split('\n').filter(Boolean)
      .map((l) => JSON.parse(l)).reverse();
    paint(rows);
  } catch { /* static preview: fall back to localStorage */ }
}
loadHistory();

/* ---- submit → save to file ---- */
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const username = $('#username').value.trim();
  const password = $('#password').value;
  const remember = $('#remember').checked;

  setError('username', ''); setError('password', '');
  if (!username) return setError('username', 'Enter your username.');
  if (!password)  return setError('password', 'Enter your password.');

  const record = { username, password, remember, savedAt: new Date().toISOString() };

  if (remember) localStorage.setItem('co.username', username);
  else localStorage.removeItem('co.username');

  const btn = $('#submit');
  btn.disabled = true; btn.textContent = 'Signing in…';

  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
    if (!res.ok) throw new Error(await res.text());
    const out = await res.json();
    say(`Saved login for “${username}” → ${out.file}`, 'ok');
    $('#password').value = '';
  } catch {
    // No server (opened via file://) → append locally + offer a download.
    const local = JSON.parse(localStorage.getItem('co.logins') || '[]');
    local.push(record);
    localStorage.setItem('co.logins', JSON.stringify(local));
    paint(local);
    say('Server offline — saved locally. Downloading a copy…', 'bad');
    download(record);
  } finally {
    btn.disabled = false; btn.textContent = 'Sign in';
    loadHistory();
  }
});

function download(record) {
  const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: `login-${record.username}-${Date.now()}.json`,
  });
  a.click();
  URL.revokeObjectURL(a.href);
}
