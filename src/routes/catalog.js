/** Katalog rotaları (koleksiyon listesi, filtreleme, arama). */
import {
  getCollection,
  listProducts,
  countProducts,
  productFacets,
  SORT_OPTIONS,
} from '../models.js';
import { page } from '../views/layout.js';
import { catalogView } from '../views/catalog.js';
import { sendHtml, num, str } from '../lib/http.js';

const PER_PAGE = 12;
const VALID_SORTS = new Set(SORT_OPTIONS.map(([key]) => key));

/** `name=a,b` ve tekrar eden `name=a&name=b` biçimlerinin ikisini de kabul eder. */
function parseList(query, key) {
  const out = [];
  for (const raw of query.getAll(key)) {
    for (const part of String(raw).split(',')) {
      const trimmed = part.trim();
      if (trimmed) out.push(trimmed);
    }
  }
  return out;
}

/** İstek sorgu dizisinden filtre durumunu çıkarır. */
function parseFilters(ctx) {
  const query = ctx.query;
  const colors = [...new Set(parseList(query, 'color').map((c) => c.toLowerCase()))];
  const sizes = [...new Set(parseList(query, 'size').map((s) => s.toUpperCase()))];
  const minRaw = query.get('min');
  const maxRaw = query.get('max');
  const min = minRaw ? Math.max(0, num(minRaw, null)) : null;
  const max = maxRaw ? Math.max(0, num(maxRaw, null)) : null;
  const inStock = query.get('in_stock') === '1';
  const tag = str(query.get('tag') || '');
  const sortRaw = str(query.get('sort') || '');
  const sort = VALID_SORTS.has(sortRaw) ? sortRaw : 'position';
  const pageRaw = Number(query.get('page'));
  const pageNum = Number.isFinite(pageRaw) && pageRaw > 1 ? Math.floor(pageRaw) : 1;
  const q = str(query.get('q') || '');
  return { colors, sizes, min, max, inStock, tag, sort, page: pageNum, q };
}

/** Filtrelere göre liste/sayım/faset seçeneklerini hazırlar. */
function filterOpts(filters, { collectionId = null, search = '' } = {}) {
  return {
    onlyActive: true,
    collectionId,
    search,
    colors: filters.colors,
    sizes: filters.sizes,
    priceMin: filters.min,
    priceMax: filters.max,
    inStock: filters.inStock,
    tag: filters.tag,
    sort: filters.sort,
  };
}

/** Sayfalanmış ürünleri, toplam sayıyı ve fasetleri birlikte üretir. */
function loadCatalog(filters, opts) {
  const total = countProducts(opts);
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const activePage = Math.min(filters.page, totalPages);
  const products = listProducts({ ...opts, limit: PER_PAGE, offset: (activePage - 1) * PER_PAGE });
  const facets = productFacets(opts);
  return { total, totalPages, activeFilters: { ...filters, page: activePage }, products, facets };
}

/** Sonuç bulunamadığında gösterilecek öneri ürünleri. */
function suggestionsFor(excludeIds = []) {
  return listProducts({ onlyActive: true, sort: 'popular', limit: 8 }).filter((p) => !excludeIds.includes(p.id));
}

/** Listelenen ürünler için ItemList JSON-LD üretir. */
function itemListJsonLd(ctx, products, offset) {
  const base = ctx.settings.site_url?.replace(/\/$/, '') || '';
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: products.map((p, i) => ({
      '@type': 'ListItem',
      position: offset + i + 1,
      url: `${base}/products/${p.slug}`,
      name: p.title,
    })),
  });
}

export function registerCatalogRoutes(router) {
  /* ----------------------------- koleksiyonlar --------------------------- */

  router.get('/collections/:slug', (ctx) => {
    ctx.nav = 'shop';
    const slug = ctx.params.slug;
    const filters = parseFilters(ctx);

    let collection = null;
    let headTitle = 'Tüm Ürünler';
    let headDescription = ctx.settings.tagline || '';
    let bannerImage = '';
    let seoTitle = headTitle;
    let seoDescription = headDescription;
    let breadcrumbTrail = [{ label: 'Tüm Ürünler' }];

    if (slug !== 'all') {
      collection = getCollection(slug);
      if (!collection || !collection.is_active) return ctx.notFound();
      headTitle = collection.title;
      headDescription = collection.description || '';
      bannerImage = collection.banner_image || '';
      seoTitle = collection.seo_title || collection.title;
      seoDescription = collection.seo_description || collection.description || headDescription;
      breadcrumbTrail = [{ href: '/collections/all', label: 'Tüm Ürünler' }, { label: collection.title }];
    }

    const basePath = `/collections/${slug}`;
    const opts = filterOpts(filters, { collectionId: collection ? collection.id : null });
    const { total, totalPages, activeFilters, products, facets } = loadCatalog(filters, opts);
    const suggestions = total === 0 ? suggestionsFor() : [];

    const canonical = activeFilters.page > 1 ? `${basePath}?page=${activeFilters.page}` : basePath;

    sendHtml(
      ctx.res,
      page({
        ctx,
        title: seoTitle,
        description: seoDescription,
        canonical,
        ogImage: bannerImage || '',
        jsonLd: products.length ? itemListJsonLd(ctx, products, (activeFilters.page - 1) * PER_PAGE) : '',
        body: catalogView(ctx, {
          basePath,
          filters: activeFilters,
          products,
          total,
          totalPages,
          facets,
          isSearch: false,
          suggestions,
          bannerImage,
          headTitle,
          headDescription,
          breadcrumbTrail,
        }),
      })
    );
  });

  /* --------------------------------- arama -------------------------------- */

  router.get('/arama', (ctx) => {
    ctx.nav = 'shop';
    const filters = parseFilters(ctx);
    const basePath = '/arama';
    const opts = filterOpts(filters, { search: filters.q });

    let total = 0;
    let totalPages = 1;
    let activeFilters = filters;
    let products = [];
    let facets = { colors: [], sizes: [], price: { min: 0, max: 0 } };

    if (filters.q) {
      ({ total, totalPages, activeFilters, products, facets } = loadCatalog(filters, opts));
    } else {
      activeFilters = { ...filters, page: 1 };
    }

    const suggestions = filters.q && total === 0 ? suggestionsFor() : [];

    const canonical = filters.q
      ? `${basePath}?q=${encodeURIComponent(filters.q)}${activeFilters.page > 1 ? `&page=${activeFilters.page}` : ''}`
      : basePath;

    sendHtml(
      ctx.res,
      page({
        ctx,
        title: filters.q ? `“${filters.q}” için arama sonuçları` : 'Arama',
        description: filters.q ? `${filters.q} için ${total} sonuç bulundu.` : 'OLUR STUDIO ürünlerinde arayın.',
        canonical,
        jsonLd: products.length ? itemListJsonLd(ctx, products, (activeFilters.page - 1) * PER_PAGE) : '',
        body: catalogView(ctx, {
          basePath,
          filters: activeFilters,
          products,
          total,
          totalPages,
          facets,
          isSearch: true,
          suggestions,
          headTitle: 'Arama',
          breadcrumbTrail: [{ label: 'Arama' }],
        }),
      })
    );
  });
}
