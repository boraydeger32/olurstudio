import { html, price } from '../lib/html.js';
import { breadcrumb, icons } from './layout.js';
import { productGrid, pagination, emptyState } from './components.js';
import { SORT_OPTIONS } from '../models.js';

/**
 * Katalog (koleksiyon listeleme) ve arama sonuçları için paylaşılan görünüm.
 * Sahibi: bu modül.
 */

/* ------------------------------ URL yardımcıları ------------------------- */

/**
 * Mevcut filtre durumunu, verilen değişikliklerle birleştirip yeni bir yol döndürür.
 * `overrides` içindeki `null`/`false`/boş dizi değerleri ilgili parametreyi kaldırır.
 */
export function buildFilterUrl(basePath, filters, overrides = {}) {
  const merged = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (merged.q) params.set('q', merged.q);
  if (Array.isArray(merged.colors) && merged.colors.length) params.set('color', merged.colors.join(','));
  if (Array.isArray(merged.sizes) && merged.sizes.length) params.set('size', merged.sizes.join(','));
  if (merged.min !== null && merged.min !== undefined && merged.min !== '') params.set('min', String(merged.min));
  if (merged.max !== null && merged.max !== undefined && merged.max !== '') params.set('max', String(merged.max));
  if (merged.inStock) params.set('in_stock', '1');
  if (merged.tag) params.set('tag', merged.tag);
  if (merged.sort && merged.sort !== 'position') params.set('sort', merged.sort);
  if (merged.page && merged.page > 1) params.set('page', String(merged.page));
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

function colorLabel(facets, value) {
  const match = facets.colors.find((c) => String(c.name).toLowerCase() === value);
  if (match) return match.name;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function buildChips(ctx, basePath, filters, facets) {
  const chips = [];
  for (const value of filters.colors) {
    chips.push({
      label: colorLabel(facets, value),
      href: buildFilterUrl(basePath, filters, { colors: filters.colors.filter((c) => c !== value), page: 1 }),
    });
  }
  for (const value of filters.sizes) {
    chips.push({
      label: value,
      href: buildFilterUrl(basePath, filters, { sizes: filters.sizes.filter((s) => s !== value), page: 1 }),
    });
  }
  if (filters.min !== null || filters.max !== null) {
    const suffix = ctx.settings.currency_suffix;
    let label;
    if (filters.min !== null && filters.max !== null) label = `${price(filters.min, suffix)} – ${price(filters.max, suffix)}`;
    else if (filters.min !== null) label = `${price(filters.min, suffix)}+`;
    else label = `${price(filters.max, suffix)}’e kadar`;
    chips.push({ label, href: buildFilterUrl(basePath, filters, { min: null, max: null, page: 1 }) });
  }
  if (filters.inStock) {
    chips.push({ label: 'Sadece stokta olanlar', href: buildFilterUrl(basePath, filters, { inStock: false, page: 1 }) });
  }
  if (filters.tag) {
    chips.push({ label: `Etiket: ${filters.tag}`, href: buildFilterUrl(basePath, filters, { tag: '', page: 1 }) });
  }
  return chips;
}

/* -------------------------------- başlık --------------------------------- */

function catalogHead({ bannerImage, headTitle, headDescription, breadcrumbTrail }) {
  return html`
    ${breadcrumb(breadcrumbTrail)}
    ${bannerImage
      ? html`
          <section class="cat-banner">
            <img src="${bannerImage}" alt="" loading="eager" fetchpriority="high" />
            <div class="cat-banner-overlay">
              <h1>${headTitle}</h1>
              ${headDescription ? html`<p>${headDescription}</p>` : ''}
            </div>
          </section>
        `
      : html`
          <div class="page-head">
            <h1>${headTitle}</h1>
            ${headDescription ? html`<p>${headDescription}</p>` : ''}
          </div>
        `}
  `;
}

function searchHead(q) {
  return html`
    ${breadcrumb([{ label: 'Arama' }])}
    <div class="page-head cat-search-head">
      <h1>Arama</h1>
      <form class="cat-search-form" method="get" action="/arama" role="search">
        <input
          type="search"
          name="q"
          value="${q}"
          placeholder="Ürün, koleksiyon veya renk ara…"
          aria-label="Arama"
        />
        <button type="submit" aria-label="Ara">${icons.search}</button>
      </form>
    </div>
  `;
}

/* --------------------------------- filtre --------------------------------- */

function filterFieldsets(ctx, filters, facets) {
  const suffix = ctx.settings.currency_suffix;
  return html`
    ${facets.colors.length
      ? html`
          <fieldset class="cat-group">
            <legend>Renk</legend>
            <div class="cat-swatches">
              ${facets.colors.map((c) => {
                const value = String(c.name).toLowerCase();
                const checked = filters.colors.includes(value);
                const id = `f-color-${value.replace(/[^a-z0-9]+/g, '-')}`;
                return html`
                  <label class="cat-swatch-opt ${checked ? 'is-checked' : ''}" for="${id}">
                    <input type="checkbox" id="${id}" name="color" value="${value}" ${checked ? 'checked' : ''} />
                    <span class="cat-swatch-dot" style="background:${c.hex || '#d6cdc9'}"></span>
                    <span class="cat-opt-label">${c.name}<em>(${c.n})</em></span>
                  </label>
                `;
              })}
            </div>
          </fieldset>
        `
      : ''}
    ${facets.sizes.length
      ? html`
          <fieldset class="cat-group">
            <legend>Beden</legend>
            <div class="cat-sizes">
              ${facets.sizes.map((s) => {
                const checked = filters.sizes.includes(s.name);
                const id = `f-size-${s.name}`;
                return html`
                  <label class="cat-size-opt ${checked ? 'is-checked' : ''}" for="${id}">
                    <input type="checkbox" id="${id}" name="size" value="${s.name}" ${checked ? 'checked' : ''} />
                    <span>${s.name}</span>
                    <em>(${s.n})</em>
                  </label>
                `;
              })}
            </div>
          </fieldset>
        `
      : ''}
    <fieldset class="cat-group">
      <legend>Fiyat Aralığı</legend>
      <div class="cat-price-row">
        <label class="field">
          <span class="sr-only">En düşük fiyat</span>
          <input
            type="number"
            inputmode="numeric"
            name="min"
            min="0"
            step="1"
            placeholder="${Math.floor(facets.price.min)}"
            value="${filters.min ?? ''}"
          />
        </label>
        <span class="cat-price-sep" aria-hidden="true">—</span>
        <label class="field">
          <span class="sr-only">En yüksek fiyat</span>
          <input
            type="number"
            inputmode="numeric"
            name="max"
            min="0"
            step="1"
            placeholder="${Math.ceil(facets.price.max)}"
            value="${filters.max ?? ''}"
          />
        </label>
      </div>
      <p class="cat-price-hint muted">
        ${price(facets.price.min, suffix)} – ${price(facets.price.max, suffix)} arası ürünler
      </p>
    </fieldset>
    <fieldset class="cat-group">
      <legend class="sr-only">Stok durumu</legend>
      <label class="check">
        <input type="checkbox" name="in_stock" value="1" ${filters.inStock ? 'checked' : ''} />
        Sadece stokta olanlar
      </label>
    </fieldset>
  `;
}

/* -------------------------------- gövde --------------------------------- */

/**
 * @param {object} opts
 * @param {string}   opts.basePath          /collections/all, /collections/x veya /arama
 * @param {object}   opts.filters           ayrıştırılmış ve sayfası kırpılmış filtreler
 * @param {object[]} opts.products
 * @param {number}   opts.total
 * @param {number}   opts.totalPages
 * @param {object}   opts.facets            productFacets() çıktısı
 * @param {boolean}  opts.isSearch
 * @param {object[]} opts.suggestions       sonuç yoksa gösterilecek popüler ürünler
 * @param {string}   opts.bannerImage
 * @param {string}   opts.headTitle
 * @param {string}   opts.headDescription
 * @param {object[]} opts.breadcrumbTrail
 */
export function catalogView(ctx, opts) {
  const {
    basePath,
    filters,
    products,
    total,
    totalPages,
    facets,
    isSearch = false,
    suggestions = [],
    bannerImage = '',
    headTitle = '',
    headDescription = '',
    breadcrumbTrail = [],
  } = opts;

  const chips = buildChips(ctx, basePath, filters, facets);
  const clearUrl = buildFilterUrl(basePath, { q: filters.q }, {});
  const hasResults = products.length > 0;

  return html`
    ${isSearch ? searchHead(filters.q) : catalogHead({ bannerImage, headTitle, headDescription, breadcrumbTrail })}

    <form class="cat-form" method="get" action="${basePath}">
      ${filters.q || isSearch ? html`<input type="hidden" name="q" value="${filters.q}" />` : ''}
      ${filters.tag ? html`<input type="hidden" name="tag" value="${filters.tag}" />` : ''}

      <div class="cat-toolbar">
        <div class="cat-toolbar-left">
          <button
            class="cat-filter-toggle"
            type="button"
            data-open="catalog-filters"
            aria-expanded="false"
            aria-controls="catalog-filters"
          >
            ${icons.filter}<span>Filtrele</span>
          </button>
          <p class="cat-count">
            ${isSearch
              ? html`${filters.q ? html`<strong>${total}</strong> sonuç bulundu` : 'Bir arama terimi girin'}`
              : html`<strong>${total}</strong> ürün`}
          </p>
        </div>
        <div class="cat-toolbar-right">
          <div class="cat-density" data-density role="group" aria-label="Izgara görünümü">
            <button type="button" data-density-btn="2" aria-pressed="false" aria-label="2'li ızgara görünümü">
              <span class="cat-density-icon cols-2"><i></i><i></i></span>
            </button>
            <button type="button" data-density-btn="4" aria-pressed="true" aria-label="4'lü ızgara görünümü">
              <span class="cat-density-icon cols-4"><i></i><i></i><i></i><i></i></span>
            </button>
          </div>
          <label class="cat-sort">
            <span class="sr-only">Sırala</span>
            <select name="sort" data-auto-submit>
              ${SORT_OPTIONS.map(
                ([key, label]) => html`<option value="${key}" ${key === filters.sort ? 'selected' : ''}>${label}</option>`
              )}
            </select>
          </label>
          <button class="btn sm light cat-sort-submit" type="submit">Uygula</button>
        </div>
      </div>

      ${chips.length
        ? html`
            <div class="cat-chips">
              ${chips.map((c) => html`<a class="cat-chip" href="${c.href}">${c.label}${icons.close}</a>`)}
              <a class="cat-chip clear" href="${clearUrl}">Tümünü temizle</a>
            </div>
          `
        : ''}

      <div class="cat-layout">
        <aside class="drawer cat-filters" id="catalog-filters" hidden aria-label="Filtreler">
          <div class="drawer-backdrop" data-close></div>
          <div class="drawer-panel cat-filters-panel">
            <div class="drawer-head">
              <h2>Filtrele</h2>
              <button class="drawer-close" type="button" data-close aria-label="Kapat">${icons.close}</button>
            </div>
            <div class="cat-filters-body">
              ${filterFieldsets(ctx, filters, facets)}
              <div class="cat-filters-actions">
                <button class="btn solid sm" type="submit">Filtrele</button>
                <a class="link-sm" href="${clearUrl}">Tümünü temizle</a>
              </div>
            </div>
          </div>
        </aside>

        <section class="cat-results" aria-live="polite">
          ${hasResults
            ? productGrid(products, ctx, { columns: 4 })
            : html`
                ${emptyState(
                  isSearch ? 'Sonuç bulunamadı' : 'Bu kriterlere uygun ürün yok',
                  isSearch
                    ? 'Aramanızla eşleşen bir ürün bulamadık. Farklı bir kelime deneyin ya da filtreleri temizleyin.'
                    : 'Seçtiğiniz filtrelerle eşleşen ürün bulunamadı. Filtreleri değiştirmeyi deneyin.',
                  clearUrl,
                  'Filtreleri temizle'
                )}
                ${suggestions.length
                  ? html`
                      <h2 class="section-title">Popüler Ürünler</h2>
                      ${productGrid(suggestions, ctx, { columns: 4 })}
                    `
                  : ''}
              `}
        </section>
      </div>
    </form>

    ${hasResults ? pagination(filters.page, totalPages, (n) => buildFilterUrl(basePath, filters, { page: n })) : ''}
  `;
}
