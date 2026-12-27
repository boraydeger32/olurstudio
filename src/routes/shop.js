import { db } from '../db.js';
import { listProducts, listCollections, listHomeSections, getPage, getCollection } from '../models.js';
import { page } from '../views/layout.js';
import { homeView, staticPageView, lookbookView } from '../views/shop.js';
import { sendHtml, redirect, str } from '../lib/http.js';
import { readPhotoManifest } from '../seed.js';

/**
 * Çekirdek mağaza rotaları: ana sayfa, içerik sayfaları, lookbook, bülten.
 * Sahibi: çekirdek.
 */

/** Ana sayfa bölümlerini veriyle doldurur. */
function hydrateSections(sections) {
  for (const section of sections) {
    const data = section.data || {};
    if (section.type === 'shelf' || section.type === 'grid') {
      const limit = Number(data.limit) || 12;
      if (data.source === 'new') {
        section.products = listProducts({ onlyNew: true, limit, sort: 'newest' });
      } else if (data.source === 'popular') {
        section.products = listProducts({ limit, sort: 'popular' });
      } else if (data.source === 'collection' && data.collection) {
        const collection = getCollection(data.collection);
        section.products = collection ? listProducts({ collectionId: collection.id, limit }) : [];
      } else {
        section.products = listProducts({ onlyFeatured: true, limit });
        if (!section.products.length) section.products = listProducts({ limit });
      }
    }
    if (section.type === 'tiles') {
      const slugs = Array.isArray(data.collections) ? data.collections : [];
      const all = listCollections({ featuredOnly: !slugs.length });
      section.collections = slugs.length ? slugs.map((s) => all.find((c) => c.slug === s)).filter(Boolean) : all;
      if (!section.collections.length) section.collections = listCollections({ featuredOnly: false }).slice(0, 3);
    }
  }
  return sections;
}

export function registerShopRoutes(router) {
  /* --------------------------------- ana sayfa -------------------------- */

  router.get('/', (ctx) => {
    ctx.nav = 'home';
    const sections = hydrateSections(listHomeSections());
    sendHtml(
      ctx.res,
      page({
        ctx,
        title: '',
        description: ctx.settings.tagline,
        canonical: '/',
        // İlk bölüm hero ise başlık şeffaf olarak görselin üzerine biner
        heroHeader: sections[0]?.type === 'hero',
        body: homeView(ctx, { sections }),
        jsonLd: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: ctx.settings.site_name,
          url: ctx.settings.site_url,
          description: ctx.settings.tagline,
          sameAs: [ctx.settings.instagram, ctx.settings.tiktok].filter(Boolean),
        }),
      })
    );
  });

  /* ------------------------------- içerik ------------------------------- */

  router.get('/pages/:slug', (ctx) => {
    const row = getPage(ctx.params.slug);
    if (!row) return ctx.notFound();
    if (row.slug === 'hakkimizda') ctx.nav = 'about';
    sendHtml(
      ctx.res,
      page({
        ctx,
        title: row.seo_title || row.title,
        description: row.seo_description || row.body.slice(0, 160),
        canonical: `/pages/${row.slug}`,
        body: staticPageView(ctx, row),
      })
    );
  });

  router.get('/lookbook', (ctx) => {
    ctx.nav = 'lookbook';
    const custom = String(ctx.settings.lookbook_images || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const fromManifest = readPhotoManifest()?.lookbook ?? [];
    const images = custom.length
      ? custom
      : fromManifest.length
        ? fromManifest
        : ['/img/look-1.svg', '/img/look-2.svg', '/img/look-3.svg', '/img/look-4.svg'];
    const products = listProducts({ limit: 8, sort: 'position' });
    sendHtml(
      ctx.res,
      page({
        ctx,
        title: 'Lookbook',
        canonical: '/lookbook',
        body: lookbookView(ctx, { images, products }),
      })
    );
  });

  /* -------------------------------- bülten ------------------------------ */

  router.post('/abone', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const email = str(ctx.body.email).toLowerCase();
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      db.prepare('INSERT OR IGNORE INTO subscribers (email, source) VALUES (?, ?)').run(email, 'footer');
      ctx.session.flash('Bültene abone oldunuz. Hoş geldiniz!');
    } else {
      ctx.session.flash('Geçerli bir e-posta adresi girin.', 'error');
    }
    redirect(ctx.res, ctx.req.headers.referer || '/');
  });
}
