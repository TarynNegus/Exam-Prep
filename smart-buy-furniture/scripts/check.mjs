// Checks the built site: every internal link and image exists, and nothing still depends on Shopify.
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const files = (await readdir(DIST, { recursive: true })).filter((f) => f.endsWith('.html'));
const problems = new Map();
const seen = new Map();
const ok = (u) => { if (!seen.has(u)) seen.set(u, u === '/' || [u, `${u}.html`].some((x) => path.extname(x) && existsSync(path.join(DIST, x)))); return seen.get(u); };
const report = (msg, f) => problems.set(msg, [...(problems.get(msg) ?? []), f]);
for (const f of files) {
  const html = await readFile(path.join(DIST, f), 'utf8');
  for (const [, u] of html.matchAll(/\b(?:href|src)="(\/[^"?#]*)/g)) if (!ok(decodeURIComponent(u))) report(`missing ${u}`, f);
  for (const [, set] of html.matchAll(/srcset="([^"]*)"/g)) for (const part of set.split(', ')) if (!ok(decodeURIComponent(part.split(' ')[0]))) report(`missing ${part}`, f);
  for (const m of html.match(/cdn\.shopify|\/cdn\/shop|shopify|add to cart|buy it now/gi) ?? []) report(`shop leftover "${m}"`, f);
}
for (const [msg, where] of problems) console.log(`${msg}  (${where.length} pages, e.g. ${where[0]})`);
console.log(`${files.length} pages checked, ${seen.size} links and images, ${problems.size} problems`);
process.exitCode = problems.size ? 1 : 0;
