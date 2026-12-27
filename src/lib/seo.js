/**
 * SEO yardımcıları — schema.org JSON-LD üreticileri ve küçük metin araçları.
 * Tüm fonksiyonlar saf: düz nesne döndürürler, JSON.stringify çağıran tarafta yapılır.
 */

/** settings.site_url ile mutlak adres üretir. `path` '/' ile başlamalı. */
export function absoluteUrl(settings, path = '') {
  const base = String(settings?.site_url || '').replace(/\/+$/, '');
  const clean = String(path || '').startsWith('/') ? path : `/${path}`;
  return `${base}${clean}`;
}

/** Metni verilen uzunlukta, kelime sınırında keserek kırpar. */
export function metaDescription(text, max = 158) {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

/** Ürün görsellerini mutlak adres dizisine çevirir. */
function productImages(product, settings) {
  const urls = Array.isArray(product.images) && product.images.length
    ? product.images.map((img) => img.url)
    : [product.image, product.image_hover].filter(Boolean);
  return urls.filter(Boolean).map((url) => absoluteUrl(settings, url));
}

/** schema.org/Product — ürün detay sayfası için. */
export function productJsonLd(product, settings) {
  const stock = Number(product.total_stock ?? 0);
  const node = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    description: metaDescription(product.description || product.subtitle || '', 500),
    sku: product.variants?.[0]?.sku || String(product.id),
    color: product.color || undefined,
    image: productImages(product, settings),
    brand: { '@type': 'Brand', name: settings.site_name },
    offers: {
      '@type': 'Offer',
      url: absoluteUrl(settings, `/products/${product.slug}`),
      priceCurrency: settings.currency_code || 'TRY',
      price: Number(product.price || 0),
      availability: stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
  };
  if (Number(product.rating_count) > 0) {
    node.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(product.rating_avg || 0),
      reviewCount: Number(product.rating_count),
    };
  }
  return node;
}

/** schema.org/ItemList — koleksiyon/liste sayfaları için. */
export function collectionJsonLd(collection, products, settings) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: collection.title,
    description: metaDescription(collection.description || '', 300) || undefined,
    url: absoluteUrl(settings, `/collections/${collection.slug}`),
    numberOfItems: products.length,
    itemListElement: products.map((product, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: absoluteUrl(settings, `/products/${product.slug}`),
      name: product.title,
    })),
  };
}

/** schema.org/BreadcrumbList — `trail`: [{ label, href }] (Ana Sayfa hariç). */
export function breadcrumbJsonLd(trail, settings) {
  const items = [{ label: 'Ana Sayfa', href: '/' }, ...(Array.isArray(trail) ? trail : [])];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.label,
      item: item.href ? absoluteUrl(settings, item.href) : undefined,
    })),
  };
}

/** schema.org/Organization + ContactPoint — ana sayfa / genel kullanım. */
export function organizationJsonLd(settings) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: settings.site_name,
    legalName: settings.company_legal_name || undefined,
    url: absoluteUrl(settings, '/'),
    logo: absoluteUrl(settings, '/img/favicon.svg'),
    sameAs: [settings.instagram, settings.tiktok, settings.pinterest, settings.whatsapp].filter(Boolean),
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer service',
      email: settings.contact_email || undefined,
      telephone: settings.contact_phone || undefined,
      areaServed: 'TR',
      availableLanguage: ['Turkish'],
    },
  };
}

/** schema.org/WebSite + SearchAction — ana sayfa için site arama entegrasyonu. */
export function websiteJsonLd(settings) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: settings.site_name,
    url: absoluteUrl(settings, '/'),
    potentialAction: {
      '@type': 'SearchAction',
      target: `${absoluteUrl(settings, '/arama')}?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

/** schema.org/FAQPage — `items`: [{ question, answer }]. */
export function faqJsonLd(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: (Array.isArray(items) ? items : []).map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
}
