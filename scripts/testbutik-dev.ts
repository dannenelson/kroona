/// <reference types="node" />
// Testbutiken lokalt (brief 104): bygger och serverar testbutik/dist/ på
// http://localhost:5174. /p/<id> visar product.html, som .htaccess gör på Loopia.
//
// Kör: npm run testbutik:dev
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

const PORT = 5174;
const root = path.join(__dirname, '..');
const dist = path.join(root, 'testbutik', 'dist');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

execFileSync(process.execPath, [require.resolve('tsx/cli'), path.join(__dirname, 'testbutik-build.ts')], { stdio: 'inherit' });

createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  let file = decodeURIComponent(url.pathname);
  if (/^\/p\/[A-Za-z0-9._-]+\/?$/.test(file)) file = '/product.html';
  if (file === '/') file = '/index.html';
  const full = path.normalize(path.join(dist, file));
  if (!full.startsWith(dist + path.sep) || !existsSync(full) || !statSync(full).isFile() || path.basename(full).startsWith('.')) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Finns inte');
    return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(readFileSync(full));
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Testbutiken: http://localhost:${PORT}`);
});
