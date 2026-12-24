# Smart Buy Furniture website

A display-only version of www.smartbuyfurniture.co.nz: the same look, products and
page addresses, with no cart, checkout, accounts or Shopify.

It is a plain static site. Node 22 or newer builds it and there is nothing to install.

```bash
npm run preview
```

builds the site and shows it at http://localhost:4000.

## Changing things

| To change | Edit |
| --- | --- |
| Products, prices, descriptions | `data/products.json` |
| Which products are in a collection | `data/collections.json` |
| Menu, email address, social links | `data/site.json` |
| Written pages (Stores, Contact, sofas...) | `content/pages/` |
| Home page text blocks | `content/home.html` |
| Colours, spacing | `src/styles.css` |

- **Photos** go in `static/images/large` (about 1200px wide) and, optionally, a 533px wide
  copy with the same file name in `static/images/small`.
- **Hide all prices**: set `"showPrices": false` in `data/site.json`.
- **Contact form**: by default "Send" opens the visitor's own email app with the message filled
  in. To have messages sent directly, sign up with a form service (Formspree, for example) and
  put its address in `"formEndpoint"` in `data/site.json`. The newsletter box works the same way.

`npm run check` rebuilds the site and reports broken links, missing photos and shop leftovers.

## Going live

1. While the Shopify store is still open, run `npm run import` to pick up its latest products,
   pages and photos. This **overwrites** `data/products.json`, `data/collections.json` and
   `content/pages/`, so do it before making edits here.
2. Host it on Netlify or Cloudflare Pages: base folder `smart-buy-furniture`, build command
   `npm run build`, output folder `dist`. `dist/_redirects` forwards old Shopify addresses there.
3. Point the domain at the new host, check it, and only then close the Shopify store.

The styles and scripts were written for this site, because Shopify's theme code may only be used
on Shopify. The font is Assistant (SIL Open Font License, `static/fonts/OFL.txt`).
