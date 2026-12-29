// A small stand-in for Vercel, so the site can run on your own computer and in the tests.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import register from '../api/register.js';
import admin from '../api/admin.js';

const PORT = Number(process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const functions = { '/api/register': register, '/api/admin': admin };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const run = functions[url.pathname];
  if (run) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const answer = await run.fetch(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }));
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    return res.end(Buffer.from(await answer.arrayBuffer()));
  }
  if (url.pathname === '/admin') return res.writeHead(307, { location: '/api/admin' }).end();
  try {
    const file = join('public', normalize(url.pathname === '/' ? '/index.html' : url.pathname));
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(PORT, 'localhost', () => console.log(`Open http://localhost:${PORT}`));
