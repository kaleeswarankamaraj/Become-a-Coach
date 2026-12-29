// Runs the site and checks it from the outside. It needs an empty Postgres database:
//   TEST_DATABASE_URL=postgresql://localhost/coach_test npm test
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const PORT = 8799, SITE = `http://localhost:${PORT}`, PASSWORD = 'test-password-123';
let server;

before(async () => {
  assert.ok(process.env.TEST_DATABASE_URL, 'Set TEST_DATABASE_URL to an empty database.');
  server = spawn(process.execPath, ['dev/serve.js'], { stdio: 'inherit', env: { ...process.env, PORT, DATABASE_URL: process.env.TEST_DATABASE_URL, ADMIN_PASSWORD: PASSWORD } });
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(SITE)).ok) return; } catch { /* still starting */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('The site did not start.');
});
after(() => server?.kill());

const asha = { name: 'Asha R', phone: '+919876543210', email: 'Asha@Example.com', coach: 'both', updates: true, website: '' };
const send = (body, headers = {}) => fetch(SITE + '/api/register', { method: 'POST', headers: { origin: SITE, 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const form = (path, fields = {}, cookie = '', origin = SITE) => fetch(SITE + '/api/admin?do=' + path, { method: 'POST', redirect: 'manual', headers: { origin, cookie }, body: new URLSearchParams(fields) });
const login = async () => (await form('login', { password: PASSWORD })).headers.get('set-cookie').split(';')[0];
const list = async (cookie, path = '') => (await fetch(SITE + '/api/admin' + path, { headers: { cookie } })).text();

test('the page opens', async () => assert.match(await (await fetch(SITE)).text(), /Be your own coach first/));

test('many people can register at the same first moment', async () => {
  const phones = Array.from({ length: 12 }, (_, i) => `+9198000000${10 + i}`);
  const answers = await Promise.all(phones.map(phone => send({ ...asha, phone })));
  assert.deepEqual([...new Set(answers.map(a => a.status))], [200]);
  const cookie = await login(), html = await list(cookie);
  assert.match(html, /<b>12<\/b>registered/);
  for (const [, id] of html.matchAll(/do=delete"><input type="hidden" name="id" value="(\d+)"/g)) await form('delete', { id }, cookie);
  assert.match(await list(cookie), /No registrations yet/);
});

test('a registration is saved once per phone number', async () => {
  assert.equal((await send(asha)).status, 200);
  assert.equal((await send({ ...asha, name: 'Asha Raman' })).status, 200);
  const html = await list(await login());
  assert.match(html, /<b>1<\/b>registered/);
  assert.match(html, /Asha Raman/);
  assert.match(html, /asha@example\.com/);
});

test('bad details are refused and spam is dropped quietly', async () => {
  for (const change of [{ name: '' }, { phone: '12345' }, { phone: '+911234567890' }, { email: 'nope' }, { coach: 'everyone' }, { name: 'x'.repeat(81) }])
    assert.equal((await send({ ...asha, ...change })).status, 400, JSON.stringify(change));
  assert.equal((await send('not json')).status, 400);
  assert.equal((await send('null')).status, 400);
  assert.equal((await send('x'.repeat(5000))).status, 413);
  assert.equal((await send(asha, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await send({ ...asha, phone: '+919000000001', website: 'spam' })).status, 200);
  assert.match(await list(await login()), /<b>1<\/b>registered/);
});

test('the list needs the password', async () => {
  assert.doesNotMatch(await list(''), /Asha/);
  for (const cookie of ['', `admin=${Date.now() + 1e9}.${'0'.repeat(64)}`]) {
    const res = await fetch(SITE + '/api/admin?do=download', { headers: { cookie }, redirect: 'manual' });
    assert.equal(res.status, 303);
    assert.equal((await form('delete', { id: 1 }, cookie)).headers.get('location'), '/api/admin');
  }
  assert.equal((await form('login', { password: 'wrong' })).status, 401);
  assert.equal((await form('delete', { id: 1 }, await login(), 'https://evil.example')).status, 403);
  assert.match(await list(await login()), /Asha/);
});

test('names cannot run code in the list or in Excel', async () => {
  await send({ ...asha, name: '=1+1<script>', phone: '+447911123456', coach: 'myself', updates: false });
  const cookie = await login(), html = await list(cookie), sheet = await list(cookie, '?do=download');
  assert.doesNotMatch(html, /<script/);
  assert.match(sheet, /"'=1\+1<script>"/);
  assert.match(sheet, /"91 98765 43210"/);
  assert.match(sheet, /"44 79111 23456"/);
});

test('Kalee can search, mark paid and delete', async () => {
  const cookie = await login();
  assert.doesNotMatch(await list(cookie, '?q=asha%20raman'), /447911/);
  assert.match(await list(cookie, '?q=98765%2043210'), /Asha Raman/);
  const id = (await list(cookie, '?q=asha%20raman')).match(/name="id" value="(\d+)"/)[1];
  await form('paid', { id }, cookie);
  assert.match(await list(cookie), /<b>1<\/b>paid/);
  await send({ ...asha, name: 'Somebody Else' });
  assert.doesNotMatch(await list(cookie), /Somebody Else/, 'a paid entry must not change');
  await form('delete', { id }, cookie);
  assert.doesNotMatch(await list(cookie), /Asha Raman/);
});

test('guessing the password is stopped', async () => {
  let last;
  for (let i = 0; i < 11; i++) last = await form('login', { password: 'guess' + i });
  assert.equal(last.status, 429);
});
