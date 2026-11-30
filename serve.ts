// serve.ts — a tiny static server for local play-testing only (Node 22, no deps).
// Serves this repository's game/ at http://localhost:8080/ so the game can be
// played and screenshotted in a real browser. Run: node serve.ts
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const PORT = 8080;
const root = new URL('.', import.meta.url).pathname;

const MIME: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.css': 'text/css',
};

createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = urlPath === '/' ? 'game/index.html' : urlPath.replace(/^\/+/, '');
  const file = join(root, rel);
  if (!existsSync(file) || !file.startsWith(root)) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  try {
    const body = readFileSync(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(500);
    res.end('read error');
  }
}).listen(PORT, () => {
  console.log('MERAPI CROSSING test server: http://localhost:' + PORT + '/');
});
