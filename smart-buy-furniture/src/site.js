const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const params = new URLSearchParams(location.search);

// ---- header: hides on the way down, returns on the way up ----
const header = $('[data-header]');
const drawer = $('[data-drawer]');
let lastY = scrollY;
addEventListener('scroll', () => {
  const open = drawer.open || $('.nav details[open]');
  header.classList.toggle('is-hidden', scrollY > lastY && scrollY > 200 && !open);
  lastY = scrollY;
}, { passive: true });
drawer.addEventListener('toggle', () => { document.body.style.overflow = drawer.open ? 'hidden' : ''; });

// Only one dropdown open at a time; close on outside click or Escape.
const drops = $$('.nav details, .facet');
const closeDrops = (except) => drops.forEach((d) => { if (d !== except) d.open = false; });
addEventListener('click', (e) => closeDrops(e.target.closest('.nav details, .facet')));
addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeDrops(); drawer.open = false; } });

// ---- search ----
const words = (q) => q.toLowerCase().split(/\s+/).filter(Boolean);
const search = $('[data-search]');
const results = $('[data-search-results]');
let index;
$('[data-search-open]').addEventListener('click', () => { search.showModal(); $('input', search).focus(); });
$('[data-search-close]').addEventListener('click', () => search.close());
search.addEventListener('click', (e) => { if (e.target === search) search.close(); });
$('input', search).addEventListener('input', async (e) => {
  index ??= fetch('/search-index.json').then((r) => r.json());
  const all = await index;
  const terms = words(e.target.value);
  const hits = terms.length ? all.filter((p) => terms.every((w) => `${p.t} ${p.k}`.toLowerCase().includes(w))).slice(0, 6) : [];
  results.replaceChildren(...hits.map((p) => {
    const li = document.createElement('li');
    const a = Object.assign(document.createElement('a'), { href: p.u });
    if (p.i) a.append(Object.assign(new Image(), { src: `/images/small/${p.i}`, alt: '' }));
    a.append(p.t);
    li.append(a);
    return li;
  }));
});

// ---- product lists: sort, price filter, 24 per page ----
const list = $('[data-products]');
if (list) {
  const PER_PAGE = 24;
  const grid = $('.grid', list);
  const form = $('.tools', list);
  const pager = $('[data-pages]', list);
  let cards = $$('.grid__item', grid);
  if ('searchPage' in list.dataset) {
    const q = params.get('q')?.trim() ?? '';
    $('#q').value = q;
    const terms = words(q);
    const hits = cards.filter((c) => terms.length && terms.every((w) => c.dataset.search.includes(w)));
    cards.filter((c) => !hits.includes(c)).forEach((c) => c.remove());
    cards = hits;
    list.hidden = !hits.length;
    if (q) $('[data-search-summary]').textContent = `${hits.length || 'No'} result${hits.length === 1 ? '' : 's'} found for “${q}”`;
  }
  const compare = {
    title: (a, b) => a.dataset.title.localeCompare(b.dataset.title),
    price: (a, b) => a.dataset.price - b.dataset.price,
    date: (a, b) => a.dataset.date.localeCompare(b.dataset.date),
  };
  if (params.has('sort_by') && $(`option[value="${CSS.escape(params.get('sort_by'))}"]`, form)) form.sort.value = params.get('sort_by');
  let page = Math.max(1, Number(params.get('page')) || 1);

  const link = (n, content, attrs = {}) => {
    const url = new URL(location.href);
    url.searchParams.set('page', n);
    const a = document.createElement('a');
    a.href = url;
    a.dataset.page = n;
    Object.entries(attrs).forEach(([k, v]) => a.setAttribute(k, v));
    a.append(content);
    return a;
  };
  const caret = () => $('.icon--caret', form).cloneNode(true);
  const render = () => {
    const [key, dir] = form.sort.value.split('-');
    const min = Number(form.min?.value) || 0;
    const max = Number(form.max?.value) || Infinity;
    const shown = cards.filter((c) => c.dataset.price >= min && c.dataset.price <= max).sort(compare[key]);
    if (dir === 'descending') shown.reverse();
    const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
    page = Math.min(page, pages);
    grid.replaceChildren(...shown.slice((page - 1) * PER_PAGE, page * PER_PAGE));
    const total = shown.length === cards.length ? '' : ` of ${cards.length}`;
    $('[data-count]', list).textContent = `${shown.length}${total} product${cards.length === 1 ? '' : 's'}`;
    pager.replaceChildren(...(pages === 1 ? [] : [
      ...(page > 1 ? [link(page - 1, caret(), { rel: 'prev', 'aria-label': 'Previous page' })] : []),
      ...Array.from({ length: pages }, (_, i) => link(i + 1, String(i + 1), i + 1 === page ? { 'aria-current': 'page' } : {})),
      ...(page < pages ? [link(page + 1, caret(), { rel: 'next', 'aria-label': 'Next page' })] : []),
    ]));
  };
  const remember = () => {
    const url = new URL(location.href);
    page > 1 ? url.searchParams.set('page', page) : url.searchParams.delete('page');
    form.sort.value === $('option[selected]', form).value ? url.searchParams.delete('sort_by') : url.searchParams.set('sort_by', form.sort.value);
    history.replaceState(null, '', url);
  };
  const update = () => { page = 1; remember(); render(); };
  form.addEventListener('input', update);
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('reset', () => setTimeout(update));
  pager.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    page = Number(a.dataset.page);
    remember();
    render();
    list.scrollIntoView();
  });
  render();
}

// ---- product photos ----
const gallery = $('[data-gallery]');
if (gallery) {
  const track = $('[data-track]', gallery);
  const slides = $$('[data-zoom]', gallery);
  const thumbs = $$('[data-thumb]', gallery);
  let current = 0;
  const fit = () => {
    const im = $('img', slides[current]);
    const [w, h] = [im.getAttribute('width'), im.getAttribute('height')];
    if (w) track.style.height = `${track.clientWidth * h / w}px`;
  };
  const setCurrent = (i) => {
    current = i;
    thumbs.forEach((t, n) => (n === i ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current')));
    const strip = $('.gallery__thumbs', gallery);
    const t = thumbs[i]?.parentElement;
    if (t) strip.scrollTo({ left: t.offsetLeft - strip.offsetLeft - (strip.clientWidth - t.clientWidth) / 2, behavior: 'smooth' });
    fit();
  };
  track.addEventListener('scroll', () => {
    const i = Math.round(track.scrollLeft / track.clientWidth);
    if (i !== current && slides[i]) setCurrent(i);
  }, { passive: true });
  thumbs.forEach((t, i) => t.addEventListener('click', () => track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' })));
  addEventListener('resize', fit);
  fit();

  const zoom = $('[data-zoom-dialog]');
  slides.forEach((s, i) => s.addEventListener('click', () => {
    const photos = $('.zoom__photos', zoom);
    if (!photos.children.length) photos.append(...slides.map((x) => { const c = $('img', x).cloneNode(); c.loading = 'eager'; c.sizes = '100vw'; return c; }));
    zoom.showModal();
    document.body.style.overflow = 'hidden';
    photos.children[i].scrollIntoView({ behavior: 'instant' });
  }));
  $('[data-zoom-close]').addEventListener('click', () => zoom.close());
  zoom.addEventListener('close', () => { document.body.style.overflow = ''; });
}

// ---- colour / size choice: updates the price and the enquiry ----
const options = $('[data-options]');
const enquire = $('[data-enquire]');
if (options) {
  const choose = () => {
    const picked = $('input:checked', options);
    enquire.href = `/pages/contact?product=${encodeURIComponent(`${enquire.dataset.enquire} (${picked.value})`)}`;
    const price = $('.product__info [data-price]');
    if (price && picked.dataset.now) {
      $('.price__now', price).textContent = picked.dataset.now;
      const was = $('s', price);
      if (was) { was.hidden = !picked.dataset.was; was.textContent = picked.dataset.was ?? ''; }
    }
  };
  options.addEventListener('change', choose);
  choose();
}

$('[data-share]')?.addEventListener('click', async (e) => {
  const label = $('span', e.currentTarget);
  try {
    if (navigator.share) return await navigator.share({ title: document.title, url: location.href });
    await navigator.clipboard.writeText(location.href);
    label.textContent = 'Link copied';
  } catch (err) {
    if (err.name !== 'AbortError') label.textContent = location.href;
  }
});

// ---- forms ----
const comment = $('#c-comment');
if (comment && params.get('product')) comment.value = `I'd like to know more about: ${params.get('product')}\n`;
$$('[data-form]').forEach((form) => form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const note = $('.form-note', form);
  const say = (text) => { note.hidden = false; note.textContent = text; };
  const { subject, email } = form.dataset;
  const data = new FormData(form);
  if (form.hasAttribute('action')) {
    data.append('subject', subject);
    try {
      const res = await fetch(form.action, { method: 'POST', body: data, headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error(res.status);
      form.reset();
      say('Thanks for contacting us. We’ll get back to you as soon as possible.');
    } catch { say(`Sorry, that did not send. Please email ${email} instead.`); }
    return;
  }
  // No form service set up: open the visitor's own email app with everything filled in.
  const body = [...data].filter(([, v]) => v).map(([k, v]) => `${k[0].toUpperCase()}${k.slice(1)}: ${v}`).join('\n');
  location.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  say(`Your email app should now be open with your message ready to send. If not, please email ${email}.`);
}));
