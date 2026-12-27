import { html } from '../lib/html.js';
import { shelf, productGrid, collectionTiles, marquee, uspBar } from './components.js';
import { breadcrumb } from './layout.js';

/**
 * Çekirdek mağaza görünümleri: ana sayfa bölümleri, içerik sayfaları,
 * lookbook, hata/mesaj ekranları.
 * Sahibi: çekirdek.
 */

/* ------------------------------- ana sayfa ------------------------------ */

export function homeView(ctx, { sections }) {
  return html`${sections.map((section) => renderSection(ctx, section))}`;
}

function renderSection(ctx, section) {
  const data = section.data || {};
  switch (section.type) {
    case 'hero':
      return heroSection(ctx, section, data);
    case 'usp':
      return uspBar(ctx.settings);
    case 'shelf':
      return shelf(section.products || [], ctx, {
        title: section.title,
        link: data.link || '',
        linkText: data.link_text || 'Tümünü gör',
        id: `shelf-${section.id}`,
      });
    case 'tiles':
      return collectionTiles(section.collections || []);
    case 'marquee':
      return marquee(section.title || ctx.settings.quote_text);
    case 'editorial':
      return editorialSection(section, data);
    case 'banner':
      return bannerSection(section, data);
    case 'grid':
      return html`${section.title ? html`<h2 class="section-title">${section.title}</h2>` : ''}
        ${productGrid(section.products || [], ctx)}`;
    case 'instagram':
      return instagramSection(section, data);
    default:
      return html``;
  }
}

function heroSection(ctx, section, data) {
  const slides = Array.isArray(data.slides) && data.slides.length ? data.slides : [{ image: data.image || '' }];
  const first = slides[0] || {};
  return html`
    <section class="hero" data-hero aria-label="Öne çıkan">
      ${slides.map(
        (slide, i) => html`
          <div class="hero-slide ${i === 0 ? 'is-active' : ''}">
            <img src="${slide.image || '/img/hero.svg'}" alt="${slide.alt || ctx.settings.site_name}"
              ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} />
          </div>
        `
      )}
      ${section.title || first.title || section.subtitle
        ? html`<div class="hero-overlay">
            ${data.eyebrow ? html`<div class="eyebrow">${data.eyebrow}</div>` : ''}
            ${section.title ? html`<h1>${section.title}</h1>` : ''}
            ${section.subtitle ? html`<p>${section.subtitle}</p>` : ''}
            ${data.cta_text
              ? html`<a class="hero-cta" href="${data.cta_link || '/collections/all'}">${data.cta_text}</a>`
              : ''}
            ${data.cta2_text ? html`<a class="hero-cta" href="${data.cta2_link || '/lookbook'}">${data.cta2_text}</a>` : ''}
          </div>`
        : ''}
      ${slides.length > 1 ? html`<div class="hero-dots" data-hero-dots></div>` : ''}
    </section>
  `;
}

function editorialSection(section, data) {
  return html`
    <section class="editorial ${data.reverse ? 'reverse' : ''}">
      <div class="editorial-media"><img src="${data.image || '/img/placeholder.svg'}" alt="" loading="lazy" /></div>
      <div class="editorial-body">
        ${data.eyebrow ? html`<div class="eyebrow">${data.eyebrow}</div>` : ''}
        ${section.title ? html`<h2>${section.title}</h2>` : ''}
        ${section.subtitle ? html`<p>${section.subtitle}</p>` : ''}
        ${data.cta_text ? html`<a class="btn" href="${data.cta_link || '/collections/all'}">${data.cta_text}</a>` : ''}
      </div>
    </section>
  `;
}

function bannerSection(section, data) {
  return html`
    <section class="promo-banner">
      <img src="${data.image || '/img/placeholder.svg'}" alt="" loading="lazy" />
      <div class="promo-inner">
        ${data.eyebrow ? html`<div class="eyebrow" style="color:rgba(255,255,255,.8)">${data.eyebrow}</div>` : ''}
        ${section.title ? html`<h2>${section.title}</h2>` : ''}
        ${section.subtitle ? html`<p>${section.subtitle}</p>` : ''}
        ${data.cta_text ? html`<a class="hero-cta" href="${data.cta_link || '/collections/all'}">${data.cta_text}</a>` : ''}
      </div>
    </section>
  `;
}

function instagramSection(section, data) {
  const images = Array.isArray(data.images) ? data.images : [];
  if (!images.length) return html``;
  return html`
    <section aria-label="Instagram">
      <div class="section-head">
        <h2>${section.title || 'Instagram'}</h2>
        ${data.handle ? html`<a href="${data.link || '#'}" target="_blank" rel="noopener">${data.handle}</a>` : ''}
      </div>
      <div class="ig-grid">
        ${images.map(
          (src) => html`<a href="${data.link || '#'}" target="_blank" rel="noopener">
            <img src="${src}" alt="Instagram görseli" loading="lazy" />
          </a>`
        )}
      </div>
    </section>
  `;
}

/* ------------------------------ içerik sayfası -------------------------- */

export function staticPageView(ctx, pageRow) {
  return html`
    ${breadcrumb([{ label: pageRow.title }])}
    <div class="page-head"><h1>${pageRow.title}</h1></div>
    <div class="wrap-narrow"><div class="prose">${pageRow.body}</div></div>
  `;
}

/* --------------------------------- lookbook ----------------------------- */

export function lookbookView(ctx, { images, products }) {
  const { settings } = ctx;
  return html`
    ${breadcrumb([{ label: 'Lookbook' }])}
    <div class="page-head">
      <h1>Lookbook</h1>
      <p>${settings.tagline}</p>
    </div>
    <section class="tiles" style="grid-template-columns:repeat(2,1fr)">
      ${images.map(
        (src, i) => html`<div class="tile" style="aspect-ratio:4/5">
          <img src="${src}" alt="Lookbook görseli ${i + 1}" loading="lazy" />
        </div>`
      )}
    </section>
    ${marquee(settings.quote_text)}
    ${products.length
      ? html`<h2 class="section-title">Görünümdeki parçalar</h2>${productGrid(products, ctx)}`
      : ''}
  `;
}

/* ------------------------------ hata ekranları -------------------------- */

export function messageView(title, text, link = '/', linkText = 'Ana sayfaya dön') {
  return html`
    <div class="empty">
      <h2>${title}</h2>
      <p>${text}</p>
      <a class="btn inline" href="${link}">${linkText}</a>
    </div>
  `;
}

export function notFoundView() {
  return html`
    <div class="empty">
      <h2>Sayfa bulunamadı</h2>
      <p>Aradığınız sayfa taşınmış ya da hiç var olmamış olabilir.</p>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
        <a class="btn inline" href="/">Ana sayfaya dön</a>
        <a class="btn inline light" href="/collections/all">Tüm ürünler</a>
      </div>
    </div>
  `;
}
