import { db } from '../db.js';
import { listCollections, listProducts, listPages, countProducts, countOrders } from '../models.js';
import { page } from '../views/layout.js';
import { notFoundView } from '../views/shop.js';
import { sendHtml, sendJson } from '../lib/http.js';
import { absoluteUrl } from '../lib/seo.js';

/**
 * Sistem rotaları: sitemap, robots, RSS/ürün akışları, sağlık kontrolü, PWA manifesti.
 * Sahibi: SEO modülü.
 */

const SITEMAP_LIMIT = 50000;

function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/** `datetime('now')` biçimli bir SQLite zaman damgasını 'YYYY-MM-DD' şekline indirger. */
function toLastmod(value) {
  const str = String(value || '');
  return str.length >= 10 ? str.slice(0, 10) : '';
}

export function registerSystemRoutes(router) {
  /* -------------------------------- sitemap ------------------------------ */

  router.get('/sitemap.xml', (ctx) => {
    const { settings } = ctx;
    const entries = [];

    entries.push({ loc: '/', priority: '1.0', changefreq: 'daily' });
    entries.push({ loc: '/collections/all', priority: '0.9', changefreq: 'daily' });
    entries.push({ loc: '/lookbook', priority: '0.6', changefreq: 'weekly' });
    entries.push({ loc: '/arama', priority: '0.3', changefreq: 'monthly' });

    for (const collection of listCollections({ onlyActive: true })) {
      entries.push({ loc: `/collections/${collection.slug}`, priority: '0.8', changefreq: 'weekly' });
    }

    for (const row of listPages()) {
      entries.push({
        loc: `/pages/${row.slug}`,
        priority: '0.5',
        changefreq: 'monthly',
      });
    }

    const remaining = Math.max(0, SITEMAP_LIMIT - entries.length);
    const products = listProducts({ onlyActive: true, sort: 'newest', limit: remaining });
    for (const product of products) {
      entries.push({
        loc: `/products/${product.slug}`,
        lastmod: toLastmod(product.created_at),
        priority: '0.7',
        changefreq: 'weekly',
      });
    }

    const capped = entries.slice(0, SITEMAP_LIMIT);

    const body = capped
      .map((entry) => {
        const lastmod = entry.lastmod ? `<lastmod>${escapeXml(entry.lastmod)}</lastmod>` : '';
        return `  <url>
    <loc>${escapeXml(absoluteUrl(settings, entry.loc))}</loc>
    ${lastmod}
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`;
      })
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>`;

    ctx.res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
    ctx.res.end(xml);
  });

  /* -------------------------------- robots -------------------------------- */

  router.get('/robots.txt', (ctx) => {
    const { settings } = ctx;
    const body = `User-agent: *
Disallow: /admin
Disallow: /sepet
Disallow: /odeme
Disallow: /hesap
Disallow: /api

Sitemap: ${absoluteUrl(settings, '/sitemap.xml')}
`;
    ctx.res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    ctx.res.end(body);
  });

  /* --------------------------------- rss ----------------------------------- */

  router.get('/feed.xml', (ctx) => {
    const { settings } = ctx;
    const products = listProducts({ onlyActive: true, sort: 'newest', limit: 20 });

    const items = products
      .map((product) => {
        const link = absoluteUrl(settings, `/products/${product.slug}`);
        const image = product.image ? absoluteUrl(settings, product.image) : '';
        return `  <item>
    <title>${escapeXml(product.title)}${product.color ? ` – ${escapeXml(product.color)}` : ''}</title>
    <link>${escapeXml(link)}</link>
    <guid isPermaLink="true">${escapeXml(link)}</guid>
    <description>${escapeXml((product.description || '').slice(0, 300))}</description>
    ${image ? `<enclosure url="${escapeXml(image)}" type="image/jpeg" />` : ''}
    <pubDate>${new Date(`${toLastmod(product.created_at) || new Date().toISOString().slice(0, 10)}T00:00:00Z`).toUTCString()}</pubDate>
  </item>`;
      })
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>${escapeXml(settings.site_name)} — Yeni Ürünler</title>
  <link>${escapeXml(absoluteUrl(settings, '/'))}</link>
  <description>${escapeXml(settings.tagline || '')}</description>
  <language>tr-tr</language>
${items}
</channel>
</rss>`;

    ctx.res.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8' });
    ctx.res.end(xml);
  });

  /* --------------------------- ürün akışı (merchant) ------------------------ */

  router.get('/urun-feed.xml', (ctx) => {
    const { settings } = ctx;
    const products = listProducts({ onlyActive: true, sort: 'position', limit: 5000 });

    const items = products
      .map((product) => {
        const link = absoluteUrl(settings, `/products/${product.slug}`);
        const image = product.image ? absoluteUrl(settings, product.image) : '';
        const stock = Number(product.total_stock || 0);
        return `  <item>
    <g:id>${escapeXml(product.id)}</g:id>
    <title>${escapeXml(product.title)}${product.color ? ` – ${escapeXml(product.color)}` : ''}</title>
    <description>${escapeXml((product.description || settings.tagline || '').slice(0, 5000))}</description>
    <link>${escapeXml(link)}</link>
    <g:image_link>${escapeXml(image)}</g:image_link>
    <g:availability>${stock > 0 ? 'in_stock' : 'out_of_stock'}</g:availability>
    <g:price>${Number(product.price || 0).toFixed(2)} ${escapeXml(settings.currency_code || 'TRY')}</g:price>
    <g:brand>${escapeXml(settings.site_name)}</g:brand>
    <g:condition>new</g:condition>
    <g:google_product_category>Apparel &amp; Accessories &gt; Clothing</g:google_product_category>
  </item>`;
      })
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
  <title>${escapeXml(settings.site_name)} — Ürün Akışı</title>
  <link>${escapeXml(absoluteUrl(settings, '/'))}</link>
  <description>Google Merchant Center ürün akışı</description>
${items}
</channel>
</rss>`;

    ctx.res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
    ctx.res.end(xml);
  });

  /* -------------------------------- sağlık --------------------------------- */

  router.get('/saglik', (ctx) => {
    let dbOk = true;
    try {
      db.prepare('SELECT 1').get();
    } catch {
      dbOk = false;
    }
    sendJson(ctx.res, {
      ok: dbOk,
      uptime: Math.round(process.uptime()),
      products: countProducts({ onlyActive: false }),
      orders: countOrders(),
      db: dbOk ? 'ok' : 'hata',
    }, dbOk ? 200 : 500);
  });

  /* ------------------------------- manifest --------------------------------- */

  router.get('/manifest.webmanifest', (ctx) => {
    const { settings } = ctx;
    const manifest = {
      name: `${settings.site_name} — ${settings.logo_suffix || ''}`.trim(),
      short_name: settings.logo_text || settings.site_name,
      description: settings.tagline || '',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait',
      background_color: '#fffafa',
      theme_color: '#3e2b27',
      lang: 'tr',
      icons: [
        { src: '/img/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        { src: '/img/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
      ],
    };
    const out = JSON.stringify(manifest);
    ctx.res.writeHead(200, {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Content-Length': Buffer.byteLength(out),
    });
    ctx.res.end(out);
  });

  /* ---------------------------- 404 önizleme (geliştirme) -------------------- */

  router.get('/404-onizleme', (ctx) => {
    sendHtml(
      ctx.res,
      page({ ctx, title: 'Sayfa bulunamadı', body: notFoundView(), showNewsletter: false }),
      200
    );
  });
}
