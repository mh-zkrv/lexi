import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { build, root } from './build.mjs';
await build();
const allowed = new Set(['index.html', 'styles.css', 'app.js', 'srs.js', 'storage.js', 'supabase.js', 'config.js', 'favicon.svg']);
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
http.createServer(async (req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (!allowed.has(name)) { res.writeHead(404); res.end('Not found'); return; }
  try {
    const body = await readFile(path.join(root, 'dist', name));
    res.writeHead(200, { 'Content-Type': mime[path.extname(name)], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(body);
  } catch { res.writeHead(500); res.end('Server error'); }
}).listen(Number(process.env.PORT || 3000), '127.0.0.1', () => console.log(`Local: http://localhost:${process.env.PORT || 3000}`));
