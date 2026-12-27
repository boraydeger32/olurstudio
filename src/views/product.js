import { html, price, formatDate } from '../lib/html.js';
import { breadcrumb, stars, icons } from './layout.js';
import { productGrid, marquee, shelf, emptyState } from './components.js';

/**
 * Ürün detay sayfası, favoriler sayfası ve hızlı bakış görünümleri.
 * Sahibi: ürün modülü.
 */

/* ======================================================================== */
/* yardımcılar                                                              */
/* ======================================================================== */

/** Yorum havuzundan ortalama + yıldız dağılımını hesaplar. */
function ratingStats(reviews) {
  const dist = [0, 0, 0, 0, 0]; // dizin 0 → 1 yıldız … dizin 4 → 5 yıldız
  let sum = 0;
  for (const r of reviews) {
    const n = Math.max(1, Math.min(5, Number(r.rating) || 0));
    dist[n - 1]++;
    sum += n;
  }
  const count = reviews.length;
  const avg = count ? Math.round((sum / count) * 10) / 10 : 0;
  return { avg, count, dist };
}

/** "XS — Göğüs 80-84 cm · Bel 60-64 cm" biçimindeki satırları tabloya çevirir. */
function parseSizeTable(text) {
  return String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/^(.+?)\s*[—-]\s*(.+)$/);
      return match ? { label: match[1].trim(), detail: match[2].trim() } : { label: '—', detail: line };
    });
}

function sizeTableView(text) {
  const rows = parseSizeTable(text);
  if (!rows.length) return html`<p class="muted">Ölçü bilgisi henüz eklenmedi.</p>`;
  return html`
    <table class="table size-table">
      <thead><tr><th>Beden</th><th>Ölçüler</th></tr></thead>
      <tbody>
        ${rows.map((r) => html`<tr><td>${r.label}</td><td>${r.detail}</td></tr>`)}
      </tbody>
    </table>
  `;
}

/* ======================================================================== */
/* galeri                                                                   */
/* ======================================================================== */

function galleryView(product) {
  const images = product.images?.length ? product.images : [{ url: '/img/placeholder.svg', alt: product.title }];

  return html`
    <div class="pdp-gallery" data-gallery>
      ${images.length > 1
        ? html`<div class="pdp-rail" data-gallery-rail>
            ${images.map(
              (img, i) => html`
                <button class="pdp-thumb ${i === 0 ? 'is-active' : ''}" type="button" data-thumb="${i}"
                  aria-label="${i + 1}. görsel">
                  <img src="${img.url}" alt="" loading="lazy" />
                </button>
              `
            )}
          </div>`
        : ''}

      <div class="pdp-main" data-gallery-track>
        ${images.map(
          (img, i) => html`
            <div class="pdp-slide ${i === 0 ? 'is-active' : ''}" data-slide="${i}">
              <button class="pdp-zoom" type="button" data-gallery-open="${i}" aria-label="Görseli büyüt">
                <img src="${img.url_lg || img.url}" data-zoomable alt="${img.alt || product.title}"
                  ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} />
                ${icons.zoom}
              </button>
            </div>
          `
        )}
      </div>

      ${images.length > 1
        ? html`<div class="pdp-dots" data-gallery-dots>
            ${images.map((_, i) => html`<button type="button" aria-label="${i + 1}. görsel" aria-current="${i === 0 ? 'true' : 'false'}"></button>`)}
          </div>`
        : ''}
    </div>

    <div class="modal lightbox" id="lightbox" hidden data-lightbox>
      <div class="modal-backdrop" data-close></div>
      <div class="lightbox-stage">
        <button class="lightbox-close" type="button" data-close aria-label="Kapat">${icons.close}</button>
        ${images.length > 1 ? html`<button class="lightbox-arrow prev" type="button" data-lightbox-prev aria-label="Önceki görsel">${icons.arrowLeft}</button>` : ''}
        <img class="lightbox-img" data-lightbox-image src="" alt="" />
        ${images.length > 1 ? html`<button class="lightbox-arrow next" type="button" data-lightbox-next aria-label="Sonraki görsel">${icons.arrowRight}</button>` : ''}
        ${images.length > 1
          ? html`<div class="lightbox-count"><span data-lightbox-current>1</span> / <span>${images.length}</span></div>`
          : ''}
      </div>
    </div>
  `;
}

/* ======================================================================== */
/* satın alma paneli                                                        */
/* ======================================================================== */

function buyPanelView(ctx, { product, siblings, reviewsEnabled, pooledAvg, pooledCount, shipping }) {
  const settings = ctx.settings;
  const variants = product.variants || [];
  const totalStock = Number(product.total_stock) || variants.reduce((sum, v) => sum + v.stock, 0);
  const soldOut = totalStock <= 0;
  const onSale = product.compare_price > product.price;
  const off = onSale ? Math.round((1 - product.price / product.compare_price) * 100) : 0;
  const threshold = Number(settings.low_stock_threshold) || 3;
  const defaultVariant = variants.find((v) => v.stock > 0) || variants[0] || null;
  const lowStockNow = !!defaultVariant && defaultVariant.stock > 0 && defaultVariant.stock <= threshold;
  const wished = ctx.wishlistIds?.includes(product.id);
  const wishEnabled = settings.wishlist_enabled === '1';

  return html`
    <div class="pdp-panel" data-pdp-panel>
      <h1 class="pdp-title">${product.title}</h1>
      ${product.color ? html`<p class="pdp-color-label">${product.color}</p>` : ''}

      ${reviewsEnabled && pooledCount > 0
        ? html`<a class="pdp-rating" href="#yorumlar">${stars(pooledAvg, pooledCount)}</a>`
        : ''}

      <div class="pdp-price">
        ${onSale ? html`<s>${price(product.compare_price, settings.currency_suffix)}</s>` : ''}
        <strong>${price(product.price, settings.currency_suffix)}</strong>
        ${onSale ? html`<span class="pdp-off">%${off} indirim</span>` : ''}
      </div>
      <p class="pdp-tax-note">Vergiler dahildir.</p>

      ${siblings.length > 1
        ? html`
            <div class="pdp-option">
              <span class="pdp-option-label">Renk <em>${product.color}</em></span>
              <div class="pdp-swatches">
                ${siblings.map(
                  (s) => html`
                    <a class="pdp-swatch ${s.id === product.id ? 'is-active' : ''}" href="/products/${s.slug}"
                      style="--sw:${s.color_hex || '#999'}" title="${s.color}"
                      aria-current="${s.id === product.id ? 'true' : 'false'}"></a>
                  `
                )}
              </div>
            </div>
          `
        : ''}

      <form class="pdp-buy-form" method="post" action="/sepet/ekle" data-cart-form
        data-low-stock-threshold="${threshold}">
        <input type="hidden" name="_csrf" value="${ctx.csrf}" />

        ${variants.length
          ? html`
              <div class="pdp-option">
                <span class="pdp-option-label">
                  Beden
                  ${product.size_table ? html`<button class="pdp-size-link" type="button" data-open="size-modal">Beden tablosu</button>` : ''}
                </span>
                <div class="pdp-sizes">
                  ${variants.map(
                    (v) => html`
                      <label class="pdp-size ${v.stock <= 0 ? 'is-soldout' : ''}">
                        <input type="radio" name="variant_id" value="${v.id}" data-size-radio data-stock="${v.stock}"
                          ${v.id === defaultVariant?.id ? 'checked' : ''} ${v.stock <= 0 ? 'disabled' : ''} />
                        <span>${v.size}</span>
                      </label>
                    `
                  )}
                </div>
              </div>
            `
          : ''}

        <p class="pdp-stock-msg" data-stock-msg ${lowStockNow ? '' : 'hidden'}>Son ${defaultVariant?.stock || 0} adet</p>
        ${soldOut ? html`<p class="pdp-soldout-note">Bu ürün şu anda tükendi.</p>` : ''}

        <div class="pdp-buy-row">
          <div class="qty" data-qty>
            <button type="button" data-step="-1" aria-label="Azalt">−</button>
            <input type="number" name="qty" value="1" min="1" max="${defaultVariant?.stock || 1}" inputmode="numeric" />
            <button type="button" data-step="1" aria-label="Artır">+</button>
          </div>
          <button class="btn solid" type="submit" data-add-cart ${soldOut ? 'disabled' : ''}>Sepete Ekle</button>
        </div>
        <button class="btn pdp-buy-now" type="submit" name="action" value="buy" data-buy-now ${soldOut ? 'disabled' : ''}>
          Hemen Satın Alın
        </button>
      </form>

      <div class="pdp-aux-actions">
        ${wishEnabled
          ? html`
              <button class="pdp-aux-btn ${wished ? 'is-active' : ''}" type="button" data-wish="${product.id}"
                aria-pressed="${wished ? 'true' : 'false'}">
                ${icons.heart}<span>${wished ? 'Favorilerde' : 'Favorilere Ekle'}</span>
              </button>
            `
          : ''}
        <button class="pdp-aux-btn" type="button" data-share>${icons.share}<span>Paylaş</span></button>
      </div>

      <div class="pdp-delivery">
        <div class="pdp-delivery-row">
          ${icons.truck}<span>${shipping.method ? `${shipping.method.name} – ${shipping.method.eta}` : 'Standart kargo ile gönderim'}</span>
        </div>
        <div class="pdp-delivery-row">
          ${icons.gift}<span>${shipping.threshold > 0
            ? `${shipping.threshold.toLocaleString('tr-TR')} TL üzeri siparişlerde ücretsiz kargo`
            : 'Tüm siparişlerde ücretsiz kargo'}</span>
        </div>
        <div class="pdp-delivery-row">${icons.back}<a href="/pages/iade-politikasi">14 gün içinde ücretsiz iade hakkı</a></div>
      </div>

      ${accordionsView(ctx, product)}
    </div>

    ${product.size_table
      ? html`
          <div class="modal" id="size-modal" hidden>
            <div class="modal-backdrop" data-close></div>
            <div class="modal-panel">
              <button class="modal-close" type="button" data-close aria-label="Kapat">&times;</button>
              <h2>Beden Tablosu</h2>
              ${sizeTableView(product.size_table)}
            </div>
          </div>
        `
      : ''}
  `;
}

/* ------------------------------- akordeonlar ----------------------------- */

function accordionsView(ctx, product) {
  const settings = ctx.settings;
  const fabricCare = [product.fabric, product.care || settings.care_info].filter(Boolean).join('\n\n');

  const items = [
    ['Ürün Detayı', product.description],
    ['Kumaş ve Bakım', fabricCare],
    ['Kargo ve Teslimat', settings.shipping_info],
    ['İade Koşulları', settings.return_info],
  ].filter(([, text]) => text && String(text).trim());

  return html`
    <div class="pdp-accordions">
      ${items.map(
        ([title, text]) => html`
          <details class="accordion">
            <summary>${title}${icons.chevronDown}</summary>
            <div class="accordion-body">${text}</div>
          </details>
        `
      )}
      ${product.size_table
        ? html`
            <details class="accordion">
              <summary>Ölçü Tablosu${icons.chevronDown}</summary>
              <div class="accordion-body">${sizeTableView(product.size_table)}</div>
            </details>
          `
        : ''}
    </div>
  `;
}

/* ======================================================================== */
/* yorumlar                                                                  */
/* ======================================================================== */

function reviewsView(ctx, product, reviews) {
  const { avg, count, dist } = ratingStats(reviews);

  return html`
    <section class="pdp-reviews" id="yorumlar">
      <div class="wrap">
        <h2 class="section-title">Değerlendirmeler</h2>

        <div class="reviews-top">
          <div class="reviews-summary">
            <div class="reviews-avg">${count ? avg : '—'}</div>
            ${stars(avg, count)}
            <p class="muted">${count} değerlendirme</p>
          </div>
          <div class="reviews-bars">
            ${[5, 4, 3, 2, 1].map((n) => {
              const c = dist[n - 1];
              const pct = count ? Math.round((c / count) * 100) : 0;
              return html`
                <div class="reviews-bar-row">
                  <span>${n} yıldız</span>
                  <div class="reviews-bar"><span style="width:${pct}%"></span></div>
                  <span class="muted">${c}</span>
                </div>
              `;
            })}
          </div>
        </div>

        <div class="reviews-layout">
          <div class="reviews-list">
            ${reviews.length
              ? reviews.map(
                  (r) => html`
                    <article class="review">
                      <div class="review-head">
                        ${stars(r.rating)}
                        <strong>${r.name || 'Müşteri'}</strong>
                        <span class="muted">${formatDate(r.created_at)}</span>
                      </div>
                      ${r.title ? html`<h3>${r.title}</h3>` : ''}
                      <p>${r.body}</p>
                    </article>
                  `
                )
              : html`<p class="muted">Henüz değerlendirme yok. İlk yorumu siz yazın.</p>`}
          </div>

          <form class="review-form" method="post" action="/products/${product.slug}/yorum">
            <input type="hidden" name="_csrf" value="${ctx.csrf}" />
            <h3>Değerlendirme Yaz</h3>

            <div class="rating-input">
              ${[5, 4, 3, 2, 1].map(
                (n) => html`
                  <input type="radio" name="rating" id="rate-${n}" value="${n}" ${n === 5 ? 'checked' : ''} />
                  <label for="rate-${n}" aria-label="${n} yıldız">${icons.star}</label>
                `
              )}
            </div>

            <div class="form-grid two">
              <label class="field"><span>Ad Soyad</span><input type="text" name="name" required maxlength="80" /></label>
              <label class="field"><span>E-posta (opsiyonel)</span><input type="email" name="email" maxlength="160" /></label>
            </div>
            <label class="field"><span>Başlık (opsiyonel)</span><input type="text" name="title" maxlength="120" /></label>
            <label class="field"><span>Yorumunuz</span><textarea name="body" required maxlength="2000"></textarea></label>
            <button class="btn solid inline" type="submit">Gönder</button>
          </form>
        </div>
      </div>
    </section>
  `;
}

/* ======================================================================== */
/* sayfa görünümü                                                           */
/* ======================================================================== */

export function productView(ctx, data) {
  const { product, siblings, related, recentProducts, reviews, reviewsEnabled, shipping } = data;

  const trail = [];
  if (product.collection_slug) trail.push({ label: product.collection_title, href: `/collections/${product.collection_slug}` });
  trail.push({ label: product.title });

  const { avg: pooledAvg, count: pooledCount } = ratingStats(reviews);

  return html`
    ${breadcrumb(trail)}
    <div class="wrap pdp-wrap">
      <div class="pdp-grid">
        <div class="pdp-gallery-col">${galleryView(product)}</div>
        <div class="pdp-panel-col">
          ${buyPanelView(ctx, { product, siblings, reviewsEnabled, pooledAvg, pooledCount, shipping })}
        </div>
      </div>
    </div>

    ${reviewsEnabled ? reviewsView(ctx, product, reviews) : ''}

    ${marquee(ctx.settings.quote_text)}

    ${related.length
      ? html`<h2 class="section-title">İlginizi Çekebilir</h2>${productGrid(related, ctx, { columns: 4 })}`
      : ''}

    ${recentProducts.length ? shelf(recentProducts, ctx, { title: 'Son Görüntülenenler', id: 'recent-shelf' }) : ''}
  `;
}

/* ======================================================================== */
/* favoriler sayfası                                                        */
/* ======================================================================== */

export function favoritesView(ctx, products) {
  return html`
    ${breadcrumb([{ label: 'Favorilerim' }])}
    <div class="page-head">
      <h1>Favorilerim</h1>
      <p>Beğendiğiniz ürünleri burada saklayın, dilediğiniz zaman sepete ekleyin.</p>
    </div>
    ${products.length
      ? productGrid(products, ctx, { columns: 4 })
      : emptyState('Favori listeniz boş', 'Beğendiğiniz ürünleri kalp simgesine dokunarak buraya ekleyebilirsiniz.')}
  `;
}

/* ======================================================================== */
/* hızlı bakış                                                              */
/* ======================================================================== */

export function quickviewView(ctx, product) {
  const settings = ctx.settings;
  const variants = product.variants || [];
  const defaultVariant = variants.find((v) => v.stock > 0) || variants[0] || null;
  const totalStock = Number(product.total_stock) || 0;
  const soldOut = totalStock <= 0;
  const onSale = product.compare_price > product.price;
  const image = product.image || '/img/placeholder.svg';
  const threshold = Number(settings.low_stock_threshold) || 3;

  return html`
    <button class="modal-close" type="button" data-close aria-label="Kapat">&times;</button>
    <div class="qv-body">
      <div class="qv-media"><img src="${image}" alt="${product.title}" /></div>
      <div class="qv-info">
        <a class="qv-title" href="/products/${product.slug}">${product.title}</a>
        ${product.color ? html`<p class="pdp-color-label">${product.color}</p>` : ''}
        ${product.rating_count > 0 ? stars(product.rating_avg, product.rating_count) : ''}
        <div class="pdp-price">
          ${onSale ? html`<s>${price(product.compare_price, settings.currency_suffix)}</s>` : ''}
          <strong>${price(product.price, settings.currency_suffix)}</strong>
        </div>

        <form class="pdp-buy-form qv-form" method="post" action="/sepet/ekle" data-cart-form
          data-low-stock-threshold="${threshold}">
          <input type="hidden" name="_csrf" value="${ctx.csrf}" />
          ${variants.length
            ? html`
                <div class="pdp-sizes">
                  ${variants.map(
                    (v) => html`
                      <label class="pdp-size ${v.stock <= 0 ? 'is-soldout' : ''}">
                        <input type="radio" name="variant_id" value="${v.id}" data-size-radio data-stock="${v.stock}"
                          ${v.id === defaultVariant?.id ? 'checked' : ''} ${v.stock <= 0 ? 'disabled' : ''} />
                        <span>${v.size}</span>
                      </label>
                    `
                  )}
                </div>
              `
            : ''}
          <p class="pdp-stock-msg" data-stock-msg hidden></p>
          <div class="pdp-buy-row">
            <div class="qty" data-qty>
              <button type="button" data-step="-1" aria-label="Azalt">−</button>
              <input type="number" name="qty" value="1" min="1" max="${defaultVariant?.stock || 1}" inputmode="numeric" />
              <button type="button" data-step="1" aria-label="Artır">+</button>
            </div>
            <button class="btn solid" type="submit" data-add-cart ${soldOut ? 'disabled' : ''}>Sepete Ekle</button>
          </div>
        </form>
        <a class="link-sm" href="/products/${product.slug}">Tüm ürün detayları →</a>
      </div>
    </div>
  `;
}
