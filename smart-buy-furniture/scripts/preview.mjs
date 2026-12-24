// Serves dist/ at http://localhost:4000 the way a static host does (/products/x -> /products/x.html).
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };
const isFile = (f) => statSync(f, { throwIfNoEntry: false })?.isFile();
const port = Number(process.env.PORT) || 4000;

createServer((req, res) => {
  let name = path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (name === '/') name = '/index.html';
  const file = [path.join(DIST, name), path.join(DIST, `${name}.html`)].find(isFile);
  res.writeHead(file ? 200 : 404, { 'content-type': TYPES[path.extname(file ?? '404.html')] ?? 'application/octet-stream' });
  createReadStream(file ?? path.join(DIST, '404.html')).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`Preview: http://localhost:${port}`));
