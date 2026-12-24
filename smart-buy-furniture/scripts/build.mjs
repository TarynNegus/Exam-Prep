// Builds the whole website into dist/. No dependencies: `npm run build`.
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const read = (f) => readFile(path.join(ROOT, f), 'utf8');
const json = async (f) => JSON.parse(await read(f));

const site = await json('data/site.json');
const products = await json('data/products.json');
const collections = await json('data/collections.json');
const byHandle = new Map(products.map((p) => [p.handle, p]));
const version = Date.now().toString(36);

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const summary = (html) => { const t = plain(html); return t.length > 300 ? `${t.slice(0, 300).replace(/\s\S*$/, '')}…` : t; };
const nzd = (n) => `$${n.toLocaleString('en-NZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} NZD`;
const icon = (body, box = '0 0 20 20', cls = '') => `<svg class="icon ${cls}" viewBox="${box}" fill="none" stroke="currentColor" aria-hidden="true">${body}</svg>`;
const icons = {
  search: icon('<circle cx="8" cy="8" r="6.4"/><path d="M12.7 12.7 18.6 18.6"/>'),
  menu: icon('<path d="M1 3.5h18M1 10h18M1 16.5h18"/>'),
  close: icon('<path d="m3 3 14 14M17 3 3 17"/>'),
  caret: icon('<path d="m1 1 4 4 4-4"/>', '0 0 10 6', 'icon--caret'),
  arrow: icon('<path d="M0 5h13M9 1l4 4-4 4"/>', '0 0 14 10', 'icon--arrow'),
  share: icon('<path d="M2 7v5h9V7M6.5 9V1.200M3.8 3.700l2.7-2.5 2.7 2.5"/>', '0 0 13 13', 'icon--share'),
  filter: icon('<path d="M1 6h18M1 14h18"/><circle cx="7" cy="6" r="2.2" fill="#fff"/><circle cx="13" cy="14" r="2.2" fill="#fff"/>'),
  facebook: '<svg class="icon" viewBox="0 0 18 18" aria-hidden="true"><path fill="currentColor" d="M1 0h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-4.600v-7h2.300l.4-2.700h-2.700V6.600c0-.8.3-1.3 1.4-1.300h1.400V2.900c-.3 0-1.1-.1-2.1-.1-2.1 0-3.5 1.3-3.5 3.600v1.900H7.200V11h2.400v7H1a1 1 0 0 1-1-1V1a1 1 0 0 1 1-1z"/></svg>',
  instagram: icon('<rect x="1" y="1" width="16" height="16" rx="4.5" stroke-width="1.7"/><circle cx="9" cy="9" r="3.7" stroke-width="1.7"/><circle cx="13.7" cy="4.3" r="1" fill="currentColor" stroke="none"/>', '0 0 18 18'),
};

function img(image, { alt = '', sizes, lazy = true, cls = '' }) {
  const small = existsSync(path.join(ROOT, 'static/images/small', image.file));
  const width = image.width ? Math.min(image.width, 1200) : 1200;
  const srcset = small && width > 533 ? ` srcset="/images/small/${image.file} 533w, /images/large/${image.file} ${width}w" sizes="${sizes}"` : '';
  const dims = image.width ? ` width="${image.width}" height="${image.height}"` : '';
  return `<img src="/images/large/${image.file}"${srcset}${dims} alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ''}${cls ? ` class="${cls}"` : ''}>`;
}

function price(p, { badge = false } = {}) {
  if (!site.showPrices || !p.price) return '';
  const varies = p.variants && new Set(p.variants.map((v) => v.price)).size > 1;
  const sale = p.compareAt > p.price;
  return `<div class="price${sale ? ' price--sale' : ''}" data-price>${sale ? `<s><span class="sr-only">Regular price </span>${nzd(p.compareAt)}</s> <span class="price__now"><span class="sr-only">Sale price </span>${nzd(p.price)}</span>`
    : `<span class="price__now">${varies ? 'From ' : ''}${nzd(p.price)}</span>`}${badge ? badgeFor(p) : ''}</div>`;
}
const badgeFor = (p) => !p.available ? '<span class="badge badge--dark">Sold out</span>'
  : site.showPrices && p.compareAt > p.price ? '<span class="badge">Sale</span>' : '';

const CARD_SIZES = '(min-width: 1600px) 367px, (min-width: 990px) 24vw, (min-width: 750px) 32vw, 48vw';
function card(p, { natural = false, eager = false } = {}) {
  const [first, second] = p.images;
  return `<li class="grid__item" data-title="${esc(p.title)}" data-price="${p.price ?? 0}" data-date="${p.created}" data-search="${esc(`${p.title} ${p.tags.join(' ')}`.toLowerCase())}">
<a class="card" href="/products/${p.handle}"><div class="card__media${natural ? ' card__media--natural' : ''}">${first ? img(first, { sizes: CARD_SIZES, lazy: !eager }) : ''}${second ? img(second, { sizes: CARD_SIZES, cls: 'card__alt' }) : ''}${badgeFor(p)}</div>
<h3 class="card__title">${esc(p.title)}</h3></a>${price(p)}</li>`;
}

function collectionTile(c) {
  const image = c.image ?? c.products.map((h) => byHandle.get(h)?.images[0]).find(Boolean);
  return `<li class="tile"><a href="/collections/${c.handle}"><div class="tile__media">${image ? img(image, { sizes: '(min-width: 1600px) 500px, (min-width: 750px) 33vw, 92vw' }) : ''}</div><h3 class="tile__title">${esc(c.title)} ${icons.arrow}</h3></a></li>`;
}

// ---------- layout ----------
function menuDesktop(current) {
  return site.menu.map((m) => {
    if (!m.items) return `<li><a class="nav__link${m.link === current ? ' is-active' : ''}" href="${m.link}"${m.link === current ? ' aria-current="page"' : ''}><span>${esc(m.title)}</span></a></li>`;
    const active = m.items.some((i) => i.link === current);
    return `<li><details class="nav__drop"><summary class="nav__link${active ? ' is-active' : ''}"><span>${esc(m.title)}</span>${icons.caret}</summary><ul class="nav__sub">${m.items.map((i) => `<li><a href="${i.link}"${i.link === current ? ' aria-current="page"' : ''}>${esc(i.title)}</a></li>`).join('')}</ul></details></li>`;
  }).join('');
}
function menuMobile(current) {
  return site.menu.map((m) => !m.items
    ? `<li><a href="${m.link}"${m.link === current ? ' aria-current="page"' : ''}>${esc(m.title)}</a></li>`
    : `<li><details><summary>${esc(m.title)}${icons.caret}</summary><ul>${m.items.map((i) => `<li><a href="${i.link}"${i.link === current ? ' aria-current="page"' : ''}>${esc(i.title)}</a></li>`).join('')}</ul></details></li>`).join('');
}
const social = `<ul class="social"><li><a href="${site.facebook}">${icons.facebook}<span class="sr-only">Facebook</span></a></li><li><a href="${site.instagram}">${icons.instagram}<span class="sr-only">Instagram</span></a></li></ul>`;
const formAttrs = `data-form data-email="${site.email}"${site.formEndpoint ? ` action="${esc(site.formEndpoint)}" method="post"` : ''}`;

function layout({ url, title, description = '', body, image, jsonLd, noindex }) {
  const fullTitle = title ? `${title} – ${site.name}` : site.name;
  const logoTag = url === '/' ? 'h1' : 'div';
  return `<!doctype html>
<html lang="en-NZ">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(fullTitle)}</title>
${description ? `<meta name="description" content="${esc(description)}">\n` : ''}${noindex ? '<meta name="robots" content="noindex">\n' : `<link rel="canonical" href="${site.url}${url}">\n`}<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(title || site.name)}">
<meta property="og:url" content="${site.url}${url}">
<meta property="og:image" content="${site.url}${image ? `/images/large/${image}` : '/brand/logo-500.png'}">
<link rel="icon" href="/brand/favicon.png">
<link rel="preload" href="/fonts/assistant-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css?v=${version}">
<script src="/site.js?v=${version}" defer></script>
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>\n` : ''}</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="header" data-header><div class="header__inner wrap">
<details class="drawer" data-drawer><summary class="header__icon" aria-label="Menu"><span class="when-closed">${icons.menu}</span><span class="when-open">${icons.close}</span></summary><nav class="drawer__panel" aria-label="Mobile"><ul>${menuMobile(url)}</ul>${social}</nav></details>
<${logoTag} class="header__logo"><a href="/"><img src="/brand/logo-250.png" srcset="/brand/logo-250.png 1x, /brand/logo-500.png 2x" width="250" height="39" alt="${esc(site.name)}"></a></${logoTag}>
<nav class="nav" aria-label="Main"><ul>${menuDesktop(url)}</ul></nav>
<button class="header__icon header__search" type="button" aria-label="Search" data-search-open>${icons.search}</button>
</div>
<dialog class="search" data-search aria-label="Search"><form class="search__form" action="/search" role="search"><div class="field"><input id="q-top" name="q" type="search" placeholder=" " autocomplete="off"><label for="q-top">Search</label><button aria-label="Search">${icons.search}</button></div><ul class="search__results" data-search-results></ul></form><button class="header__icon" type="button" aria-label="Close" data-search-close>${icons.close}</button></dialog>
</header>
<main id="main">
${body}
</main>
<footer class="footer">
<div class="footer__top wrap"><div class="footer__links"><h2>Quick links</h2><ul>${site.footerLinks.map((l) => `<li><a href="${l.link}">${esc(l.title)}</a></li>`).join('')}</ul></div>
<div class="footer__row"><form class="newsletter" ${formAttrs} data-subject="Please add me to your email list"><h2>Subscribe to our emails</h2><div class="field"><input id="newsletter" name="email" type="email" placeholder=" " autocomplete="email" required><label for="newsletter">Email</label><button aria-label="Subscribe">${icons.arrow}</button></div><p class="form-note" role="status" hidden></p></form>${social}</div></div>
<div class="footer__bottom"><small>© ${new Date().getFullYear()}, <a href="/">${esc(site.name)}</a></small></div>
</footer>
</body>
</html>
`;
}

// ---------- output ----------
const written = [];
async function page(url, opts) {
  const file = path.join(DIST, url === '/' ? 'index.html' : `${url}.html`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, layout({ url, ...opts }));
  if (!opts.noindex) written.push(url);
}

await rm(DIST, { recursive: true, force: true });
await mkdir(DIST, { recursive: true });
await cp(path.join(ROOT, 'static'), DIST, { recursive: true });
for (const f of ['styles.css', 'site.js']) await cp(path.join(ROOT, 'src', f), path.join(DIST, f));

// Home
const home = site.homeCollections.map((h) => collections.find((c) => c.handle === h));
await page('/', {
  description: 'Local furniture business covering Katikati, Waihi, Whangamata, Paeroa and Pauanui. Free local delivery and in-home setup.',
  body: `<section class="wrap section"><ul class="tiles">${home.map(collectionTile).join('')}</ul></section>\n<div class="wrap">${await read('content/home.html')}</div>`,
});

// Collections
const SORTS = [['title-ascending', 'Alphabetically, A-Z'], ['title-descending', 'Alphabetically, Z-A'],
  ...(site.showPrices ? [['price-ascending', 'Price, low to high'], ['price-descending', 'Price, high to low']] : []),
  ['date-ascending', 'Date, old to new'], ['date-descending', 'Date, new to old']];
const defaultSort = site.showPrices ? 'price-ascending' : 'title-ascending';
const plural = (n) => `${n} product${n === 1 ? '' : 's'}`;

function productGrid(items, { search = false } = {}) {
  if (!items.length) return '<div class="wrap empty"><h2>No products to show right now</h2><p>Please <a href="/pages/contact">get in touch</a> and we will help you find what you need.</p></div>';
  const max = Math.max(...items.map((p) => p.price ?? 0));
  const tools = `<form class="tools">${site.showPrices && !search ? `<div class="tools__filter"><span class="tools__label">Filter:</span><details class="facet"><summary>Price${icons.caret}</summary><div class="facet__panel"><p><span>The highest price is ${nzd(max).replace(' NZD', '')}</span><button type="reset">Reset</button></p><div class="facet__range"><span>$</span><div class="field"><input id="min" name="min" type="number" min="0" placeholder=" "><label for="min">From</label></div><span>$</span><div class="field"><input id="max" name="max" type="number" min="0" placeholder=" "><label for="max">To</label></div></div></div></details></div>` : ''}
<div class="tools__sort"><label for="sort">Sort by:</label><span class="select"><select id="sort" name="sort">${SORTS.map(([v, t]) => `<option value="${v}"${v === defaultSort ? ' selected' : ''}>${t}</option>`).join('')}</select>${icons.caret}</span></div><p class="tools__count" role="status" data-count>${plural(items.length)}</p></form>`;
  return `<div class="wrap" data-products${search ? ' data-search-page' : ''}>${tools}<ul class="grid">${items.map((p, i) => card(p, { eager: !search && i < 4 })).join('\n')}</ul><nav class="pages" aria-label="Pagination" data-pages></nav></div>`;
}
const sorted = (items) => [...items].sort((a, b) => site.showPrices ? a.price - b.price || a.title.localeCompare(b.title) : a.title.localeCompare(b.title));

for (const c of [{ handle: 'all', title: 'Products', description: '', products: products.map((p) => p.handle) }, ...collections]) {
  const items = sorted(c.products.map((h) => byHandle.get(h)).filter(Boolean));
  await page(`/collections/${c.handle}`, {
    title: c.title,
    description: summary(c.description),
    image: c.image?.file,
    noindex: !items.length,
    body: `<div class="wrap hero"><h1>${esc(c.title)}</h1>${c.description ? `<div class="hero__text rte">${c.description}</div>` : ''}</div>\n${productGrid(items)}`,
  });
}
const listed = collections.filter((c) => c.products.length).sort((a, b) => a.title.localeCompare(b.title));
await page('/collections', { title: 'Collections', body: `<div class="wrap section"><h1 class="list-title">Collections</h1><ul class="tiles">${listed.map(collectionTile).join('')}</ul></div>` });

// Products
const collectionsOf = new Map(products.map((p) => [p.handle, collections.filter((c) => c.products.includes(p.handle))]));
function related(p) {
  const score = new Map();
  const range = (x) => x.title.split(' ')[0];
  // Sharing a small, specific collection counts for more than sharing a big one.
  for (const c of collectionsOf.get(p.handle)) for (const h of c.products) if (h !== p.handle) score.set(h, (score.get(h) ?? 0) + 1 / c.products.length);
  for (const x of products) if (x !== p && range(x) === range(p) && score.has(x.handle)) score.set(x.handle, score.get(x.handle) + 1);
  return [...score].sort((a, b) => b[1] - a[1]).map(([h]) => byHandle.get(h)).filter((x) => x?.available).slice(0, 4);
}
for (const p of products) {
  const gallery = p.images.length ? `<div class="gallery" data-gallery><div class="gallery__main" data-track>${p.images.map((im, i) => `<button type="button" class="gallery__slide" data-zoom="${i}" aria-label="Enlarge photo ${i + 1}">${img(im, { alt: i ? `${p.title}, photo ${i + 1}` : p.title, sizes: '(min-width: 1600px) 960px, (min-width: 750px) 60vw, 95vw', lazy: i > 0 })}</button>`).join('')}</div>
${p.images.length > 1 ? `<ul class="gallery__thumbs">${p.images.map((im, i) => `<li><button type="button" data-thumb="${i}" aria-label="Show photo ${i + 1}"${i ? '' : ' aria-current="true"'}>${img(im, { sizes: '160px' })}</button></li>`).join('')}</ul>` : ''}</div>` : '';
  const options = p.variants ? `<fieldset class="options" data-options><legend>${esc(p.optionName)}</legend>${p.variants.map((v, i) => `<input type="radio" name="option" id="opt-${i}" value="${esc(v.title)}"${site.showPrices ? ` data-now="${nzd(v.price)}"${v.compareAt > v.price ? ` data-was="${nzd(v.compareAt)}"` : ''}` : ''}${i ? '' : ' checked'}><label for="opt-${i}">${esc(v.title)}</label>`).join('')}</fieldset>` : '';
  const url = `/products/${p.handle}`;
  const more = related(p);
  await page(url, {
    title: p.title,
    description: summary(p.description),
    image: p.images[0]?.file,
    jsonLd: { '@context': 'https://schema.org', '@type': 'Product', name: p.title, url: site.url + url, image: p.images.map((i) => `${site.url}/images/large/${i.file}`), description: summary(p.description) },
    body: `<article class="wrap product"><div class="product__media">${gallery}</div>
<div class="product__info"><h1>${esc(p.title)}</h1>${price(p, { badge: true })}${site.showPrices && p.price ? '<p class="product__tax">Tax included.</p>' : badgeFor(p)}${options}
<a class="button button--outline button--full" href="/pages/contact?product=${encodeURIComponent(p.title)}" data-enquire="${esc(p.title)}">Enquire about this product</a>
<div class="product__description rte">${p.description}</div>
<button class="share" type="button" data-share>${icons.share}<span>Share</span></button></div></article>
${more.length ? `<section class="wrap related"><h2>You may also like</h2><ul class="grid grid--related">${more.map((x) => card(x, { natural: true })).join('\n')}</ul></section>` : ''}
<dialog class="zoom" data-zoom-dialog aria-label="Photos"><button class="zoom__close" type="button" aria-label="Close" data-zoom-close>${icons.close}</button><div class="zoom__photos"></div></dialog>`,
  });
}

// Pages
const contactForm = `<form class="contact" ${formAttrs} data-subject="Website enquiry"><div class="contact__row"><div class="field"><input id="c-name" name="name" autocomplete="name" placeholder=" "><label for="c-name">Name</label></div><div class="field"><input id="c-email" name="email" type="email" autocomplete="email" placeholder=" " required><label for="c-email">Email *</label></div></div><div class="field"><input id="c-phone" name="phone" type="tel" autocomplete="tel" placeholder=" "><label for="c-phone">Phone number</label></div><div class="field"><textarea id="c-comment" name="comment" rows="4" placeholder=" "></textarea><label for="c-comment">Comment</label></div><button class="button">Send</button><p class="form-note" role="status" hidden></p></form>`;
for (const file of (await readdir(path.join(ROOT, 'content/pages'))).filter((f) => f.endsWith('.html'))) {
  const source = await read(`content/pages/${file}`);
  const title = source.match(/<!-- title: (.*?) -->/)?.[1] ?? file;
  const html = source.replace(/<!-- title: .*? -->\s*/, '');
  const handle = file.replace('.html', '');
  await page(`/pages/${handle}`, { title, description: summary(html), body: `<div class="wrap section page"><h1>${esc(title)}</h1><div class="rte">${html}</div></div>${handle === 'contact' ? `<div class="wrap">${contactForm}</div>` : ''}` });
}

// Search and "not found"
const searchForm = '<form class="search-page" action="/search" role="search"><div class="field"><input id="q" name="q" type="search" placeholder=" "><label for="q">Search</label><button aria-label="Search">' + icons.search + '</button></div></form>';
await page('/search', { title: 'Search', noindex: true, body: `<div class="wrap section search-head"><h1>Search results</h1>${searchForm}<p data-search-summary role="status"></p></div>${productGrid(sorted(products), { search: true })}` });
await page('/404', { title: 'Page not found', noindex: true, body: '<div class="wrap empty"><h1>Page not found</h1><p>The page you were looking for does not exist.</p><p><a class="button" href="/collections/all">See all products</a></p></div>' });
await writeFile(path.join(DIST, 'search-index.json'), JSON.stringify(products.map((p) => ({ t: p.title, u: `/products/${p.handle}`, i: p.images[0]?.file, k: p.tags.join(' ').toLowerCase() }))));

// Old Shopify addresses, plus the files search engines look for
await writeFile(path.join(DIST, '_redirects'), ['/collections/armchairs/* /collections/armchairs 301', '/collections/:c/products/:p /products/:p 301', '/products /collections/all 301',
  '/blogs/* / 301', '/cart / 302', '/cart/* / 302', '/account / 302', '/account/* / 302', '/checkout / 302', '/checkouts/* / 302', '/policies/refund-policy /pages/refund-policy 301'].join('\n') + '\n');
await writeFile(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${site.url}/sitemap.xml\n`);
await writeFile(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${written.map((u) => `<url><loc>${site.url}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`Built ${written.length} pages (${products.length} products, ${collections.length} collections) into dist/`);
