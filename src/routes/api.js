import { db } from '../db.js';
import { listProducts, listCollections, SORT_OPTIONS } from '../models.js';
import { sendJson, str, num } from '../lib/http.js';

/**
 * Genel JSON API uçları: canlı arama önerisi, basit ürün/koleksiyon listeleri, bülten.
 * Sahibi: SEO modülü.
 */

const SORT_KEYS = new Set(SORT_OPTIONS.map(([key]) => key));

export function registerApiRoutes(router) {
  /* ------------------------------ canlı arama ----------------------------- */

  router.get('/api/arama', (ctx) => {
    const q = str(ctx.query.get('q'));
    if (!q || q.length < 2) {
      return sendJson(ctx.res, { ok: true, products: [], collections: [] });
    }

    const products = listProducts({ search: q, onlyActive: true, limit: 6, sort: 'popular' }).map((p) => ({
      slug: p.slug,
      title: p.title,
      color: p.color,
      price: p.price,
      image: p.image || '',
    }));

    const needle = q.toLowerCase();
    const collections = listCollections({ onlyActive: true })
      .filter((c) => c.title.toLowerCase().includes(needle) || c.slug.toLowerCase().includes(needle))
      .slice(0, 4)
      .map((c) => ({ slug: c.slug, title: c.title }));

    sendJson(ctx.res, { ok: true, products, collections });
  });

  /* ------------------------------ ürün listesi ----------------------------- */

  router.get('/api/urunler', (ctx) => {
    const limitRaw = ctx.query.get('limit');
    const limit = Math.max(1, Math.min(limitRaw ? num(limitRaw, 20) || 20 : 20, 50));
    const collectionSlug = str(ctx.query.get('collection')) || undefined;
    const sortParam = str(ctx.query.get('sort'));
    const sort = SORT_KEYS.has(sortParam) ? sortParam : 'position';

    const products = listProducts({
      onlyActive: true,
      collectionSlug,
      sort,
      limit,
    }).map((p) => ({
      slug: p.slug,
      title: p.title,
      color: p.color,
      price: p.price,
      compare_price: p.compare_price,
      image: p.image || '',
      image_hover: p.image_hover || '',
      collection_slug: p.collection_slug || '',
      is_new: !!p.is_new,
      is_featured: !!p.is_featured,
      rating_avg: p.rating_avg,
      rating_count: p.rating_count,
      in_stock: Number(p.total_stock || 0) > 0,
    }));

    sendJson(ctx.res, { ok: true, count: products.length, products });
  });

  /* --------------------------- koleksiyon listesi --------------------------- */

  router.get('/api/koleksiyonlar', (ctx) => {
    const collections = listCollections({ onlyActive: true, withCounts: true }).map((c) => ({
      slug: c.slug,
      title: c.title,
      description: c.description,
      image: c.image,
      product_count: c.product_count,
    }));
    sendJson(ctx.res, { ok: true, collections });
  });

  /* --------------------------------- bülten --------------------------------- */

  router.post('/api/bulten', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const email = str(ctx.body.email).toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return sendJson(ctx.res, { ok: false, message: 'Geçerli bir e-posta adresi girin.' });
    }
    db.prepare('INSERT OR IGNORE INTO subscribers (email, source) VALUES (?, ?)').run(email, 'api');
    sendJson(ctx.res, { ok: true, message: 'Bültene abone oldunuz. Hoş geldiniz!' });
  });
}
