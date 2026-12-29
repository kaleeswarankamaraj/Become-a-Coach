import { database, sameSite, tooMany } from './db.js';

const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// The page checks these too. The server checks again, because a request can skip the page.
export function clean(input) {
  if (!input || typeof input !== 'object') return null;
  const text = (value, max) => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max + 1) : '');
  const person = {
    name: text(input.name, 80),
    phone: text(input.phone, 16),
    email: text(input.email, 120).toLowerCase(),
    coach: input.coach,
    updates: input.updates === true,
  };
  const ok =
    person.name.length > 1 && person.name.length <= 80 &&
    /^\+(91[6-9]\d{9}|(?!91)[1-9]\d{7,14})$/.test(person.phone) &&
    person.email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(person.email) &&
    ['myself', 'others', 'both'].includes(person.coach);
  return ok ? person : null;
}

export async function register(request) {
  if (request.method !== 'POST') return reply(405, { error: 'Use POST.' });
  if (!sameSite(request)) return reply(403, { error: 'Please use the form on our page.' });

  const body = await request.text();
  if (body.length > 4000) return reply(413, { error: 'Too long.' });
  let input;
  try { input = JSON.parse(body); } catch { return reply(400, { error: 'Not readable.' }); }

  // People never see this field, so only spam bots fill it. Let them think it worked.
  if (input?.website) return reply(200, { ok: true });

  const person = clean(input);
  if (!person) return reply(400, { error: 'Please check your details.' });

  const db = await database();
  // Generous, because many phones on one mobile network can share an address.
  if (await tooMany(db, request, 'register', 60, 60)) return reply(429, { error: 'Too many tries. Please try again later.' });

  // The same phone number updates its earlier entry, so nobody appears twice.
  // Once someone is marked paid, only Kalee's list can change them.
  await db.query(
    `INSERT INTO registrations (name, phone, email, coach, updates) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (phone) DO UPDATE SET name = excluded.name, email = excluded.email, coach = excluded.coach, updates = excluded.updates
     WHERE NOT registrations.paid`,
    [person.name, person.phone, person.email, person.coach, person.updates]
  );
  return reply(200, { ok: true });
}
