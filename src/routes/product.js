import {
  getProduct,
  getProductById,
  colorSiblings,
  relatedProducts,
  bumpProductView,
  listReviewsByTitle,
  addReview,
  wishlistKey,
  toggleWishlist,
  wishlistIds,
  wishlistProducts,
  listProducts,
  listShippingMethods,
} from '../models.js';
import { page } from '../views/layout.js';
import { productView, favoritesView, quickviewView } from '../views/product.js';
import { sendHtml, sendJson, redirect, str, num } from '../lib/http.js';
import { toString } from '../lib/html.js';

/** Ürün detay rotaları (galeri, yorum, favori). */

const RECENT_KEY = 'recent_products';
const RECENT_LIMIT = 8;

/** Oturumdaki son görüntülenen ürün listesini günceller, diğer ürünleri döndürür. */
function trackRecentlyViewed(ctx, product) {
  let ids = ctx.session.get(RECENT_KEY, []);
  if (!Array.isArray(ids)) ids = [];
  ids = ids.filter((id) => id !== product.id);
  ids.unshift(product.id);
  ids = ids.slice(0, RECENT_LIMIT);
  ctx.session.set(RECENT_KEY, ids);

  const otherIds = ids.filter((id) => id !== product.id);
  if (!otherIds.length) return [];
  const rows = listProducts({ ids: otherIds, onlyActive: true });
  const order = new Map(otherIds.map((id, i) => [id, i]));
  return rows.filter((p) => order.has(p.id)).sort((a, b) => order.get(a.id) - order.get(b.id));
}

/** schema.org/Product JSON-LD verisini oluşturur. */
function productJsonLd(ctx, product) {
  const settings = ctx.settings;
  const base = String(settings.site_url || '').replace(/\/$/, '');
  const images = product.images?.length
    ? product.images.map((img) => `${base}${img.url}`)
    : [`${base}${product.image || '/img/placeholder.svg'}`];

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    image: images,
    description: product.description || settings.tagline,
    sku: product.variants?.[0]?.sku || product.slug,
    brand: { '@type': 'Brand', name: settings.site_name },
    offers: {
      '@type': 'Offer',
      url: `${base}/products/${product.slug}`,
      priceCurrency: settings.currency_code || 'TRY',
      price: product.price,
      availability: Number(product.total_stock) > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    },
  };
  if (product.rating_count > 0) {
    ld.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: product.rating_avg,
      reviewCount: product.rating_count,
    };
  }
  return ld;
}

export function registerProductRoutes(router) {
  /* ------------------------------ ürün detayı ---------------------------- */

  router.get('/products/:slug', (ctx) => {
    const product = getProduct(ctx.params.slug);
    if (!product || !product.is_active) return ctx.notFound();

    bumpProductView(product.id);

    const siblings = colorSiblings(product);
    const related = relatedProducts(product, 4);
    const reviewsEnabled = ctx.settings.reviews_enabled === '1';
    const reviews = reviewsEnabled ? listReviewsByTitle(product.title) : [];
    const recentProducts = trackRecentlyViewed(ctx, product);

    const methods = listShippingMethods({ onlyActive: true });
    const shipping = {
      method: methods[0] || null,
      threshold: Number(ctx.settings.free_shipping_threshold) || 0,
    };

    sendHtml(
      ctx.res,
      page({
        ctx,
        title: product.seo_title || product.title,
        description: product.seo_description || product.description,
        canonical: `/products/${product.slug}`,
        ogImage: product.images?.[0]?.url || product.image,
        jsonLd: JSON.stringify(productJsonLd(ctx, product)),
        body: productView(ctx, { product, siblings, related, recentProducts, reviews, reviewsEnabled, shipping }),
      })
    );
  });

  /* -------------------------------- yorumlar ------------------------------ */

  router.post('/products/:slug/yorum', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const product = getProduct(ctx.params.slug);
    if (!product) return ctx.notFound();

    const backTo = `/products/${product.slug}#yorumlar`;
    if (ctx.settings.reviews_enabled !== '1') return redirect(ctx.res, backTo);

    const name = str(ctx.body.name);
    const email = str(ctx.body.email);
    const title = str(ctx.body.title);
    const body = str(ctx.body.body);
    const rating = num(ctx.body.rating, 5);

    if (!name || !body) {
      ctx.session.flash('Ad soyad ve yorum metni zorunludur.', 'error');
      return redirect(ctx.res, backTo);
    }

    const result = addReview({ productId: product.id, name, email, rating, title, body });
    ctx.session.flash(
      result.approved
        ? 'Değerlendirmeniz için teşekkürler!'
        : 'Değerlendirmeniz alındı; onaylandıktan sonra yayınlanacak.',
      'success'
    );
    redirect(ctx.res, backTo);
  });

  /* -------------------------------- favoriler ------------------------------ */

  router.get('/favorilerim', (ctx) => {
    const products = wishlistProducts(wishlistKey(ctx));
    sendHtml(
      ctx.res,
      page({
        ctx,
        title: 'Favorilerim',
        description: 'Beğendiğiniz ürünleri favorilerinize ekleyin.',
        canonical: '/favorilerim',
        body: favoritesView(ctx, products),
      })
    );
  });

  router.post('/api/favori', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const productId = num(ctx.body.product_id, 0);
    const product = productId ? getProductById(productId) : null;
    if (!product) return sendJson(ctx.res, { ok: false, error: 'Ürün bulunamadı.' }, 404);

    const key = wishlistKey(ctx);
    const active = toggleWishlist(key, product.id);
    const count = wishlistIds(key).length;
    sendJson(ctx.res, { ok: true, active, count });
  });

  /* -------------------------------- hızlı bakış ---------------------------- */

  router.get('/api/quickview/:slug', (ctx) => {
    const product = getProduct(ctx.params.slug);
    if (!product || !product.is_active) return sendJson(ctx.res, { ok: false, error: 'Ürün bulunamadı.' }, 404);
    sendJson(ctx.res, { ok: true, html: toString(quickviewView(ctx, product)) });
  });
}
