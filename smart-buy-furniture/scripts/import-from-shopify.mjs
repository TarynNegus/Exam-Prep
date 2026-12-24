// Copies products, collections, pages and photos from the live Shopify store
// into data/, content/ and static/. Safe to re-run while the store is still up:
//   npm run import
// It OVERWRITES data/products.json, data/collections.json and content/pages/.
import { mkdir, writeFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const STORE = 'https://www.smartbuyfurniture.co.nz';
const LARGE = 1200;
const SMALL = 533;

const exists = (f) => access(f).then(() => true, () => false);

async function get(url, headers = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(40000) });
      if (res.ok) return res;
      if (res.status === 404) throw Object.assign(new Error(`404 ${url}`), { fatal: true });
      throw new Error(`${res.status} ${url}`);
    } catch (err) {
      if (err.fatal || attempt === 5) throw err;
      await new Promise((r) => setTimeout(r, attempt * 1500));
    }
  }
}
const getJson = async (url) => (await get(url)).json();

async function pool(items, size, fn) {
  const queue = [...items.entries()];
  const out = [];
  await Promise.all(Array.from({ length: size }, async () => {
    for (let next; (next = queue.shift()); ) out[next[0]] = await fn(next[1]);
  }));
  return out;
}

// ---- images: every remote file gets one local name, fetched at two widths ----
const images = new Map(); // remote url without query -> local file name
const taken = new Set();
function localImage(src) {
  const url = new URL(src, STORE);
  const key = url.pathname.replace(/_\d+x\d*(?=\.\w+$)/, '');
  if (!images.has(key)) {
    const base = decodeURIComponent(path.basename(key)).replace(/\.\w+$/, '').replace(/[^\w-]+/g, '-');
    let name = `${base}.webp`;
    if (taken.has(name.toLowerCase())) name = `${base}-${createHash('sha1').update(key).digest('hex').slice(0, 6)}.webp`;
    taken.add(name.toLowerCase());
    images.set(key, { name, url: `${url.origin}${key}${url.search}` });
  }
  return images.get(key).name;
}
async function downloadImages() {
  const jobs = [...images.values()].flatMap(({ name, url }) => [[LARGE, 'large'], [SMALL, 'small']]
    .map(([width, dir]) => ({ url, width, file: path.join(ROOT, 'static/images', dir, name) })));
  let done = 0;
  const failed = [];
  await pool(jobs, 12, async ({ url, width, file }) => {
    if (await exists(file)) return;
    const sized = new URL(url);
    sized.searchParams.set('width', width);
    try {
      const res = await get(sized, { accept: 'image/webp,image/*' });
      await writeFile(file, Buffer.from(await res.arrayBuffer()));
      done++;
    } catch (err) { failed.push(err.message); }
  });
  console.log(`images: ${images.size} photos, ${done} files downloaded, ${failed.length} failed`);
  failed.forEach((f) => console.log('  ', f));
  if (failed.length) process.exitCode = 1;
}

// ---- html clean-up shared by descriptions and pages ----
// Links that were already broken on the old site.
let handlesOnSale = new Set();
function repair(href) {
  const fixed = href.replace('/products/products/', '/products/').replace('/pges/', '/pages/');
  const product = fixed.match(/^(?:\/collections\/[^/]+)?\/products\/([\w-]+)/)?.[1];
  return product && !handlesOnSale.has(product) ? '/collections/all' : fixed;
}
function cleanHtml(html) {
  return (html || '')
    .replace(/<meta\b[^>]*>/g, '')
    .replace(/\s+data-[\w-]+="[^"]*"/g, '')
    // Several e-mail links on the old site pointed at broken addresses: link to the address shown.
    .replace(/<a\b[^>]*>((?:\s|<[^/a][^>]*>)*)([\w.+-]+@[\w-]+(?:\.[\w-]+)+)(?=\s*<)/g, '<a href="mailto:$2">$1$2')
    .replace(/(href=")https?:\/\/(?:www\.)?smartbuyfurniture\.co\.nz(\/[^"]*)?"/g, (_, a, p) => `${a}${p || '/'}"`)
    .replace(/href="([^"]*)"/g, (_, href) => `href="${repair(href)}"`)
    .replace(/(<img\b[^>]*?\bsrc=")((?:https?:)?\/\/[^"]*(?:cdn\.shopify\.com|\/cdn\/shop\/)[^"]*)"/g,
      (_, a, src) => `${a}/images/large/${localImage(src.replace(/&amp;/g, '&'))}"`)
    .trim();
}

// ---- products ----
const rawProducts = [];
for (let page = 1; ; page++) {
  const { products } = await getJson(`${STORE}/products.json?limit=250&page=${page}`);
  rawProducts.push(...products);
  if (products.length < 250) break;
}
handlesOnSale = new Set(rawProducts.map((p) => p.handle));
const money = (v) => (v ? Number(v) : null);
const products = rawProducts.map((p) => {
  const variants = p.variants.map((v) => ({
    title: v.title, price: money(v.price), compareAt: money(v.compare_at_price), available: v.available,
  }));
  return {
    handle: p.handle,
    title: p.title.trim(),
    tags: p.tags,
    available: variants.some((v) => v.available),
    price: Math.min(...variants.map((v) => v.price)),
    compareAt: variants[0].compareAt > variants[0].price ? variants[0].compareAt : null,
    created: p.created_at.slice(0, 10),
    ...(variants.length > 1 ? { optionName: p.options.map((o) => o.name).join(' / '), variants } : {}),
    images: p.images.map((i) => ({ file: localImage(i.src), width: i.width, height: i.height })),
    description: cleanHtml(p.body_html),
  };
});

// ---- collections (membership as the public store shows it) ----
const rawCollections = [];
for (let page = 1; ; page++) {
  const { collections } = await getJson(`${STORE}/collections.json?limit=250&page=${page}`);
  rawCollections.push(...collections);
  if (collections.length < 250) break;
}
const members = async (handle) => {
  const out = [];
  for (let page = 1; ; page++) {
    const { products: batch } = await getJson(`${STORE}/collections/${handle}/products.json?limit=250&page=${page}`);
    out.push(...batch.map((p) => p.handle));
    if (batch.length < 250) return out;
  }
};
const collections = await pool(rawCollections, 6, async (c) => ({
  handle: c.handle,
  title: c.title.trim(),
  description: cleanHtml(c.description),
  image: c.image ? { file: localImage(c.image.src), width: c.image.width, height: c.image.height } : null,
  products: await members(c.handle),
}));

// ---- pages ----
const index = await (await get(`${STORE}/sitemap.xml`)).text();
const pageMap = index.match(/<loc>([^<]*sitemap_pages[^<]*)<\/loc>/)[1].replace(/&amp;/g, '&');
const handles = [...(await (await get(pageMap)).text()).matchAll(/\/pages\/([\w-]+)<\/loc>/g)].map((m) => m[1]);
await mkdir(path.join(ROOT, 'content/pages'), { recursive: true });
await pool(handles, 6, async (h) => {
  const { page } = await getJson(`${STORE}/pages/${h}.json`);
  await writeFile(path.join(ROOT, 'content/pages', `${h}.html`), `<!-- title: ${page.title.trim()} -->\n${cleanHtml(page.body_html)}\n`);
});

// ---- home page pictures ----
for (const src of ['Stockist_Logos.png?v=1674950210', 'Capture.png?v=1683932312']) localImage(`${STORE}/cdn/shop/files/${src}`);

await mkdir(path.join(ROOT, 'data'), { recursive: true });
await writeFile(path.join(ROOT, 'data/products.json'), JSON.stringify(products, null, 2) + '\n');
await writeFile(path.join(ROOT, 'data/collections.json'), JSON.stringify(collections, null, 2) + '\n');
console.log(`${products.length} products, ${collections.length} collections, ${handles.length} pages`);
await downloadImages();
