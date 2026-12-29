import { database, hash, hex, sameSite, tooMany } from './db.js';

const HOME = '/api/admin';
const HOURS = 12;
const WANTS = { myself: 'Themselves', others: 'Others', both: 'Both' };
const esc = value => String(value).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const css = `*{box-sizing:border-box}body{margin:0;color:#2b0a45;background:#fff;font:16px/1.5 system-ui,sans-serif}
main{max-width:1180px;margin:auto;padding:28px 18px 60px}h1{font-size:30px;line-height:1.15;margin:0}
header{display:flex;flex-wrap:wrap;gap:12px 20px;justify-content:space-between;align-items:center;margin-bottom:22px}
a{color:#5b1a8b}button,.btn{min-height:40px;padding:7px 15px;border:2px solid #2b0a45;border-radius:8px;background:#fff;color:#2b0a45;font:600 15px system-ui,sans-serif;text-decoration:none;cursor:pointer;display:inline-flex;align-items:center}
.main{background:#2b0a45;color:#fff}.danger{border-color:#c9134f;color:#ab0c40}
input{min-height:44px;padding:8px 12px;border:2px solid #2b0a45;border-radius:8px;font:16px system-ui,sans-serif;width:100%}
.nums{display:flex;flex-wrap:wrap;gap:14px 40px;background:#ffb71b;border-radius:12px;padding:18px 22px;margin-bottom:22px}.nums b{display:block;font-size:32px;line-height:1.1}
.row{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:18px}.row form{display:flex;gap:10px;flex:1 1 280px}
.wrap{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:11px 12px 11px 0;border-bottom:1px solid #2b0a4530;vertical-align:top}td.acts{white-space:nowrap}
.acts form{display:inline}.paid{color:#176b3a;font-weight:600}details{display:inline-block;margin-left:8px}summary{cursor:pointer;color:#ab0c40;padding:8px 0}
.login{max-width:380px;margin:12vh auto 0;display:grid;gap:16px}.bad{color:#ab0c40;font-weight:600}p{margin:0}`;

const page = (title, body, status = 200, headers = {}) =>
  new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>${css}</style></head><body><main>${body}</main></body></html>`, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'same-origin',
      ...headers,
    },
  });

const go = (to, headers = {}) => new Response(null, { status: 303, headers: { location: to, 'cache-control': 'no-store', ...headers } });

const same = (a, b) => {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
};

// The login cookie is an expiry time signed with the password, so changing the password logs everyone out.
async function sign(expires, password) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('admin|' + expires))));
}

async function signedIn(request, password) {
  const [, expires, signature] = (request.headers.get('cookie') || '').match(/(?:^|;\s*)admin=(\d+)\.([0-9a-f]{64})(?:;|$)/) || [];
  if (!expires || Number(expires) < Date.now()) return false;
  const bytes = text => new TextEncoder().encode(text);
  return same(bytes(signature), bytes(await sign(expires, password)));
}

const cookie = (request, value, age) =>
  `admin=${value}; Path=/api/admin; Max-Age=${age}; HttpOnly; SameSite=Strict${/^localhost(:|$)/.test(request.headers.get('host')) ? '' : '; Secure'}`;

const loginPage = (problem = '', status = 200) => page('Registrations', `<form class="login" method="post" action="/api/admin?do=login"><h1>Webinar registrations</h1>${problem && `<p class="bad" role="alert">${problem}</p>`}<label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required autofocus><button class="main">Log in</button></form>`, status);

const when = ms => new Date(ms).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
// Spaces also stop Excel from turning a phone number into 4.47E+11.
const spaced = phone => phone.replace(/(\d{5})(\d{5})$/, ' $1 $2');

function listPage(rows, all, query) {
  const count = test => all.filter(test).length;
  const back = `<input type="hidden" name="q" value="${esc(query)}">`;
  const act = (id, action, label, style = '') => `<form method="post" action="/api/admin?do=${action}"><input type="hidden" name="id" value="${id}">${back}<button class="${style}">${label}</button></form>`;
  const body = rows.map(r => `<tr><td>${esc(when(r.created_at))}</td><td>${esc(r.name)}</td><td><a href="https://wa.me/${esc(r.phone.slice(1))}" target="_blank" rel="noopener">${esc(spaced(r.phone))}</a></td><td>${esc(r.email)}</td><td>${WANTS[r.coach]}</td><td>${r.updates ? 'Yes' : 'No'}</td><td>${r.paid ? '<span class="paid">Paid</span>' : 'Not yet'}</td><td class="acts">${r.paid ? act(r.id, 'unpaid', 'Undo paid') : act(r.id, 'paid', 'Mark paid', 'main')}<details><summary>Delete</summary>${act(r.id, 'delete', 'Delete for good', 'danger')}</details></td></tr>`).join('');
  return page('Registrations', `<header><h1>Webinar registrations</h1><form method="post" action="/api/admin?do=logout"><button>Log out</button></form></header>
<div class="nums"><div><b>${all.length}</b>registered</div><div><b>${count(r => r.paid)}</b>paid</div><div><b>${count(r => r.coach !== 'myself')}</b>want to coach others</div><div><b>${count(r => r.updates)}</b>want course news</div></div>
<div class="row"><form method="get" action="/api/admin"><input name="q" aria-label="Search" placeholder="Search name, phone or email" value="${esc(query)}"><button>Search</button></form><a class="btn" href="/api/admin?do=download">Download for Excel</a></div>
${rows.length ? `<div class="wrap"><table><thead><tr><th>Registered</th><th>Name</th><th>WhatsApp</th><th>Email</th><th>Coach</th><th>Course news</th><th>₹99</th><th></th></tr></thead><tbody>${body}</tbody></table></div>` : `<p>${query ? 'Nobody matches that search.' : 'No registrations yet. They will appear here as people book.'}</p>`}`);
}

// A cell starting with =, +, - or @ can run as a formula in Excel, so those get a leading quote mark.
const cell = value => `"${String(value).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;

function csv(all) {
  const lines = [['Registered (IST)', 'Name', 'WhatsApp', 'Email', 'Wants to coach', 'Course news', 'Paid']];
  for (const r of all) lines.push([
    new Date(r.created_at.getTime() + 19800000).toISOString().slice(0, 16).replace('T', ' '),
    r.name, spaced(r.phone).slice(1), r.email, WANTS[r.coach], r.updates ? 'Yes' : 'No', r.paid ? 'Yes' : 'No',
  ]);
  return new Response('\ufeff' + lines.map(l => l.map(cell).join(',')).join('\r\n'), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="registrations.csv"', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}

export async function admin(request) {
  const url = new URL(request.url), action = url.searchParams.get('do') || '', post = request.method === 'POST';
  const password = process.env.ADMIN_PASSWORD || '';
  if (password.length < 12) return page('Set-up needed', '<div class="login"><h1>One step left</h1><p>In Vercel, open Settings, then Environment Variables, and add ADMIN_PASSWORD with at least 12 characters. Then redeploy.</p></div>', 503);
  if (!post && request.method !== 'GET') return new Response('Not allowed', { status: 405 });
  if (post && !sameSite(request)) return new Response('Please use the buttons on the page.', { status: 403 });

  if (post && action === 'login') {
    const db = await database();
    if (await tooMany(db, request, 'login', 10, 15)) return loginPage('Too many tries. Please wait 15 minutes.', 429);
    const given = String((await request.formData()).get('password') || '');
    if (!same(await hash(given), await hash(password))) return loginPage('That password is not right.', 401);
    const expires = Date.now() + HOURS * 36e5;
    return go(HOME, { 'set-cookie': cookie(request, `${expires}.${await sign(expires, password)}`, HOURS * 3600) });
  }

  if (!(await signedIn(request, password))) return !action && !post ? loginPage() : go(HOME);
  if (post && action === 'logout') return go(HOME, { 'set-cookie': cookie(request, '', 0) });

  const db = await database();
  if (post) {
    const form = await request.formData(), id = Number(form.get('id')), q = String(form.get('q') || '');
    const sql = {
      paid: 'UPDATE registrations SET paid = true WHERE id = $1',
      unpaid: 'UPDATE registrations SET paid = false WHERE id = $1',
      delete: 'DELETE FROM registrations WHERE id = $1',
    }[action];
    if (!sql || !Number.isInteger(id) || id > 2147483647 || id < 1) return new Response('Not found', { status: 404 });
    await db.query(sql, [id]);
    return go(HOME + (q ? '?q=' + encodeURIComponent(q) : ''));
  }

  const { rows: all } = await db.query('SELECT * FROM registrations ORDER BY created_at DESC, id DESC');
  if (action === 'download') return csv(all);
  if (action) return new Response('Not found', { status: 404 });
  const query = (url.searchParams.get('q') || '').trim().slice(0, 100), find = query.toLowerCase(), digits = query.replace(/[\s+-]/g, '');
  const rows = query ? all.filter(r => r.name.toLowerCase().includes(find) || r.email.includes(find) || (/^\d+$/.test(digits) && r.phone.includes(digits))) : all;
  return listPage(rows, all, query);
}
