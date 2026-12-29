import pg from 'pg';

let pool, ready;

// Creates the tables the first time the site runs, so there is no separate set-up step.
// The lock stops two first visitors from creating them at the same moment.
const TABLES = `
  SELECT pg_advisory_xact_lock(918273);
  CREATE TABLE IF NOT EXISTS registrations (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    coach TEXT NOT NULL,
    updates BOOLEAN NOT NULL DEFAULT false,
    paid BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS attempts (key TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now());
  CREATE INDEX IF NOT EXISTS attempts_key ON attempts (key, at);
`;

export async function database() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!connectionString) throw new Error('No database is connected (DATABASE_URL is missing).');
    pool = new pg.Pool({ connectionString, max: 3, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000 });
    pool.on('error', error => console.error('Database connection closed', error.message));
  }
  ready ||= pool.query(TABLES).catch(error => { ready = null; throw error; });
  await ready;
  return pool;
}

export const hash = async text =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

export const hex = bytes => Buffer.from(bytes).toString('hex');

// Counts this visitor's tries at something, and says whether they are over the limit.
// The visitor's address is stored only as a scrambled key, and is cleared after a day.
export async function tooMany(db, request, what, limit, minutes) {
  const address = request.headers.get('x-real-ip') || 'local';
  const key = `${what}:${hex(await hash(`${process.env.ADMIN_PASSWORD || ''}|${address}`)).slice(0, 24)}`;
  await db.query("DELETE FROM attempts WHERE at < now() - interval '1 day'");
  await db.query('INSERT INTO attempts (key) VALUES ($1)', [key]);
  const { rows } = await db.query('SELECT COUNT(*)::int AS n FROM attempts WHERE key = $1 AND at > now() - make_interval(mins => $2)', [key, minutes]);
  return rows[0].n > limit;
}

// True only when a form was sent from our own pages.
export function sameSite(request) {
  try {
    const from = new URL(request.headers.get('origin')).host;
    return [request.headers.get('host'), new URL(request.url).host].includes(from);
  } catch { return false; }
}
