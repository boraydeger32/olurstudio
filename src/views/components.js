import { html, price } from '../lib/html.js';
import { icons, stars } from './layout.js';

/**
 * Paylaşılan görsel bileşenler.
 * Bu dosyanın sahibi çekirdektir; modüller yalnızca içe aktarır.
 */

/* ------------------------------ ürün kartı ------------------------------ */

export function productCard(product, ctx, { quickAdd = true, showWish = true, eager = false } = {}) {
  const settings = ctx.settings;
  const soldOut = Number(product.total_stock) <= 0;
  const onSale = product.compare_price > product.price;
  const lowStock = !soldOut && Number(product.total_stock) <= Number(settings.low_stock_threshold || 3);
  const wished = ctx.wishlistIds?.includes(product.id);
  const image = product.image || '/img/placeholder.svg';
  const off = onSale ? Math.round((1 - product.price / product.compare_price) * 100) : 0;

  return html`
    <article class="card">
      ${showWish && settings.wishlist_enabled === '1'
        ? html`<button class="card-wish ${wished ? 'is-active' : ''}" type="button"
            data-wish="${product.id}" aria-pressed="${wished ? 'true' : 'false'}"
            aria-label="Favorilere ekle">${icons.heart}</button>`
        : ''}
      <a class="card-media" href="/products/${product.slug}" aria-label="${product.title}">
        <div class="card-flags">
          ${soldOut ? html`<span class="flag soldout">TÜKENDİ</span>` : ''}
          ${onSale && !soldOut ? html`<span class="flag sale">%${off} İNDİRİM</span>` : ''}
          ${product.is_new && !soldOut && !onSale ? html`<span class="flag">YENİ</span>` : ''}
          ${lowStock ? html`<span class="flag low">SON ${product.total_stock}</span>` : ''}
        </div>
        <img src="${image}" alt="${product.title} – ${product.color}"
          ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} width="600" height="800" />
        ${product.image_hover ? html`<img class="hover" src="${product.image_hover}" alt="" loading="lazy" />` : ''}
      </a>
      ${quickAdd && !soldOut
        ? html`<button class="card-quick" type="button" data-quickview="${product.slug}">Hızlı bak</button>`
        : ''}
      <div class="card-body">
        <a class="card-title" href="/products/${product.slug}">${product.title}</a>
        ${product.color ? html`<div class="card-color">${product.color}</div>` : ''}
        <div class="card-price">
          ${onSale ? html`<s>${price(product.compare_price, settings.currency_suffix)}</s>` : ''}
          ${price(product.price, settings.currency_suffix)}
        </div>
        ${product.rating_count > 0 ? stars(product.rating_avg, product.rating_count) : ''}
      </div>
    </article>
  `;
}

/* -------------------------------- şerit --------------------------------- */

export function shelf(products, ctx, { title = '', link = '', linkText = 'Tümünü gör', id = 'shelf' } = {}) {
  if (!products.length) return html``;
  return html`
    <section class="shelf-section">
      ${title
        ? html`<div class="section-head">
            <h2>${title}</h2>
            ${link ? html`<a href="${link}">${linkText}</a>` : ''}
          </div>`
        : ''}
      <div class="shelf" id="${id}" data-shelf>${products.map((p) => productCard(p, ctx))}</div>
      <div class="shelf-controls">
        <div class="dots" data-dots></div>
        <div class="arrows">
          <button type="button" data-prev aria-label="Önceki">${icons.arrowLeft}</button>
          <button type="button" data-next aria-label="Sonraki">${icons.arrowRight}</button>
        </div>
      </div>
    </section>
  `;
}

/* ------------------------------- ızgara --------------------------------- */

export function productGrid(products, ctx, { columns = 4 } = {}) {
  return html`<div class="product-grid cols-${columns}">${products.map((p) => productCard(p, ctx))}</div>`;
}

/* --------------------------- koleksiyon kutuları ------------------------ */

export function collectionTiles(collections) {
  if (!collections.length) return html``;
  return html`
    <section class="tiles">
      ${collections.map(
        (c) => html`
          <a class="tile" href="/collections/${c.slug}">
            <img src="${c.image || '/img/placeholder.svg'}" alt="${c.title}" loading="lazy" />
            <span class="tile-label"><strong>${c.title}</strong><span>Keşfet</span></span>
          </a>
        `
      )}
    </section>
  `;
}

/* ------------------------------ kayan yazı ------------------------------ */

export function marquee(text) {
  if (!text) return html``;
  return html`
    <section class="marquee" aria-label="Slogan">
      <div class="marquee-track">${Array.from({ length: 6 }, () => html`<span>${text}</span>`)}</div>
    </section>
  `;
}

/* ------------------------------ sayfalama ------------------------------- */

export function pagination(current, totalPages, buildUrl) {
  if (totalPages <= 1) return html``;
  const pages = [];
  const push = (n) => pages.push(n);
  push(1);
  for (let n = current - 1; n <= current + 1; n++) if (n > 1 && n < totalPages) push(n);
  if (totalPages > 1) push(totalPages);
  const unique = [...new Set(pages)].sort((a, b) => a - b);

  const out = [];
  let previous = 0;
  for (const n of unique) {
    if (previous && n - previous > 1) out.push(null);
    out.push(n);
    previous = n;
  }

  return html`
    <nav class="pagination" aria-label="Sayfalar">
      ${current > 1 ? html`<a href="${buildUrl(current - 1)}" rel="prev" aria-label="Önceki sayfa">‹</a>` : ''}
      ${out.map((n) =>
        n === null
          ? html`<span aria-hidden="true" style="border:0;background:none">…</span>`
          : n === current
            ? html`<span aria-current="page">${n}</span>`
            : html`<a href="${buildUrl(n)}">${n}</a>`
      )}
      ${current < totalPages ? html`<a href="${buildUrl(current + 1)}" rel="next" aria-label="Sonraki sayfa">›</a>` : ''}
    </nav>
  `;
}

/* --------------------------------- USP ---------------------------------- */

export function uspBar(settings) {
  const threshold = Number(settings.free_shipping_threshold) || 0;
  const items = [
    [icons.truck, 'Ücretsiz Kargo', threshold ? `${threshold.toLocaleString('tr-TR')} TL üzeri siparişlerde` : 'Tüm siparişlerde'],
    [icons.back, '14 Gün İade', 'Koşulsuz iade hakkı'],
    [icons.shield, 'Güvenli Ödeme', '3D Secure altyapısı'],
    [icons.support, 'Destek', 'Hafta içi 09:00 – 18:00'],
  ];
  return html`
    <section class="usp" aria-label="Mağaza avantajları">
      ${items.map(
        ([icon, title, text]) => html`<div class="usp-item">${icon}<div><strong>${title}</strong><span>${text}</span></div></div>`
      )}
    </section>
  `;
}

/* -------------------------------- boş hal ------------------------------- */

export function emptyState(title, text, link = '/collections/all', linkText = 'Alışverişe başla') {
  return html`
    <div class="empty">
      <h2>${title}</h2>
      <p>${text}</p>
      <a class="btn inline" href="${link}">${linkText}</a>
    </div>
  `;
}
