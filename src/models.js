import { db, getSetting } from './db.js';

/* ======================================================================== */
/* koleksiyonlar                                                            */
/* ======================================================================== */

export function listCollections({ onlyActive = true, featuredOnly = false, withCounts = false } = {}) {
  const where = [];
  if (onlyActive) where.push('c.is_active = 1');
  if (featuredOnly) where.push('c.featured = 1');
  const counts = withCounts
    ? ', (SELECT COUNT(*) FROM products p WHERE p.collection_id = c.id AND p.is_active = 1) AS product_count'
    : '';
  return db
    .prepare(
      `SELECT c.*${counts} FROM collections c
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY c.position, c.id`
    )
    .all();
}

export function getCollection(slug) {
  return db.prepare('SELECT * FROM collections WHERE slug = ?').get(slug) || null;
}

export function getCollectionById(id) {
  return db.prepare('SELECT * FROM collections WHERE id = ?').get(id) || null;
}

/* ======================================================================== */
/* ürünler                                                                  */
/* ======================================================================== */

const PRODUCT_COLUMNS = `
  p.*,
  c.slug  AS collection_slug,
  c.title AS collection_title,
  (SELECT url FROM product_images WHERE product_id = p.id ORDER BY position, id LIMIT 1)          AS image,
  (SELECT url FROM product_images WHERE product_id = p.id ORDER BY position, id LIMIT 1 OFFSET 1) AS image_hover,
  (SELECT COALESCE(SUM(stock), 0) FROM variants WHERE product_id = p.id)                          AS total_stock
`;

const SORTS = {
  position: 'p.position, p.id DESC',
  newest: 'p.created_at DESC, p.id DESC',
  price_asc: 'p.price ASC, p.id DESC',
  price_desc: 'p.price DESC, p.id DESC',
  title: 'p.title ASC, p.color ASC',
  popular: 'p.view_count DESC, p.id DESC',
  rating: 'p.rating_avg DESC, p.rating_count DESC',
};

export const SORT_OPTIONS = [
  ['position', 'Önerilen'],
  ['newest', 'En Yeniler'],
  ['price_asc', 'Fiyat: Artan'],
  ['price_desc', 'Fiyat: Azalan'],
  ['popular', 'En Çok Görüntülenen'],
  ['rating', 'En Beğenilenler'],
  ['title', 'İsme Göre'],
];

/**
 * Ürün filtreleme çekirdeği. Hem liste hem sayım hem faset sorgularında kullanılır.
 * @returns {{ where: string, params: any[] }}
 */
function buildProductFilter(opts = {}) {
  const {
    collectionId = null,
    collectionSlug = null,
    onlyActive = true,
    onlyNew = false,
    onlyFeatured = false,
    search = '',
    excludeId = null,
    sizes = [],
    colors = [],
    priceMin = null,
    priceMax = null,
    inStock = false,
    tag = '',
    ids = null,
  } = opts;

  const where = [];
  const params = [];

  if (onlyActive) where.push('p.is_active = 1');
  if (onlyNew) where.push('p.is_new = 1');
  if (onlyFeatured) where.push('p.is_featured = 1');
  if (collectionId) {
    where.push('p.collection_id = ?');
    params.push(Number(collectionId));
  }
  if (collectionSlug) {
    where.push('c.slug = ?');
    params.push(collectionSlug);
  }
  if (excludeId) {
    where.push('p.id <> ?');
    params.push(Number(excludeId));
  }
  if (Array.isArray(ids)) {
    if (!ids.length) return { where: 'WHERE 1 = 0', params: [] };
    where.push(`p.id IN (${ids.map(() => '?').join(',')})`);
    params.push(...ids.map(Number));
  }
  if (search) {
    where.push('(p.title LIKE ? OR p.description LIKE ? OR p.color LIKE ? OR p.tags LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (tag) {
    where.push('p.tags LIKE ?');
    params.push(`%${tag}%`);
  }
  if (colors.length) {
    where.push(`LOWER(p.color) IN (${colors.map(() => '?').join(',')})`);
    params.push(...colors.map((c) => String(c).toLowerCase()));
  }
  if (sizes.length) {
    where.push(
      `EXISTS (SELECT 1 FROM variants v WHERE v.product_id = p.id AND v.stock > 0
        AND UPPER(v.size) IN (${sizes.map(() => '?').join(',')}))`
    );
    params.push(...sizes.map((s) => String(s).toUpperCase()));
  }
  if (priceMin !== null && priceMin !== '') {
    where.push('p.price >= ?');
    params.push(Number(priceMin));
  }
  if (priceMax !== null && priceMax !== '') {
    where.push('p.price <= ?');
    params.push(Number(priceMax));
  }
  if (inStock) {
    where.push('EXISTS (SELECT 1 FROM variants v WHERE v.product_id = p.id AND v.stock > 0)');
  }

  return { where: where.length ? 'WHERE ' + where.join(' AND ') : '', params };
}

export function listProducts(opts = {}) {
  const { limit = null, offset = 0, sort = 'position' } = opts;
  const { where, params } = buildProductFilter(opts);
  let sql = `SELECT ${PRODUCT_COLUMNS} FROM products p
    LEFT JOIN collections c ON c.id = p.collection_id
    ${where}
    ORDER BY ${SORTS[sort] || SORTS.position}`;
  const values = [...params];
  if (limit) {
    sql += ' LIMIT ? OFFSET ?';
    values.push(Number(limit), Number(offset));
  }
  return db.prepare(sql).all(...values);
}

export function countProducts(opts = {}) {
  const { where, params } = buildProductFilter(opts);
  return db
    .prepare(
      `SELECT COUNT(*) AS n FROM products p LEFT JOIN collections c ON c.id = p.collection_id ${where}`
    )
    .get(...params).n;
}

/**
 * Filtre paneli için mevcut seçenekleri döndürür.
 * Renk ve beden listeleri, mevcut filtrenin *dışındaki* kısıtlara göre hesaplanır.
 */
export function productFacets(baseOpts = {}) {
  const colorOpts = { ...baseOpts, colors: [] };
  const sizeOpts = { ...baseOpts, sizes: [] };
  const priceOpts = { ...baseOpts, priceMin: null, priceMax: null };

  const colorFilter = buildProductFilter(colorOpts);
  const colors = db
    .prepare(
      `SELECT p.color AS name, MAX(p.color_hex) AS hex, COUNT(*) AS n
       FROM products p LEFT JOIN collections c ON c.id = p.collection_id
       ${colorFilter.where}${colorFilter.where ? ' AND' : 'WHERE'} p.color <> ''
       GROUP BY LOWER(p.color) ORDER BY n DESC, name`
    )
    .all(...colorFilter.params);

  const sizeFilter = buildProductFilter(sizeOpts);
  const sizes = db
    .prepare(
      `SELECT UPPER(v.size) AS name, COUNT(DISTINCT p.id) AS n
       FROM variants v JOIN products p ON p.id = v.product_id
       LEFT JOIN collections c ON c.id = p.collection_id
       ${sizeFilter.where}${sizeFilter.where ? ' AND' : 'WHERE'} v.stock > 0
       GROUP BY UPPER(v.size)
       ORDER BY CASE UPPER(v.size)
         WHEN 'XXS' THEN 1 WHEN 'XS' THEN 2 WHEN 'S' THEN 3 WHEN 'M' THEN 4
         WHEN 'L' THEN 5 WHEN 'XL' THEN 6 WHEN 'XXL' THEN 7 ELSE 8 END, name`
    )
    .all(...sizeFilter.params);

  const priceFilter = buildProductFilter(priceOpts);
  const price = db
    .prepare(
      `SELECT COALESCE(MIN(p.price), 0) AS min, COALESCE(MAX(p.price), 0) AS max
       FROM products p LEFT JOIN collections c ON c.id = p.collection_id ${priceFilter.where}`
    )
    .get(...priceFilter.params);

  return { colors, sizes, price };
}

function hydrateProduct(product) {
  if (!product) return null;
  product.images = db
    .prepare('SELECT * FROM product_images WHERE product_id = ? ORDER BY position, id')
    .all(product.id);
  product.variants = db
    .prepare('SELECT * FROM variants WHERE product_id = ? ORDER BY position, id')
    .all(product.id);
  product.tagList = String(product.tags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  return product;
}

export function getProduct(slug) {
  return hydrateProduct(
    db
      .prepare(
        `SELECT ${PRODUCT_COLUMNS} FROM products p
         LEFT JOIN collections c ON c.id = p.collection_id WHERE p.slug = ?`
      )
      .get(slug)
  );
}

export function getProductById(id) {
  return hydrateProduct(
    db
      .prepare(
        `SELECT ${PRODUCT_COLUMNS} FROM products p
         LEFT JOIN collections c ON c.id = p.collection_id WHERE p.id = ?`
      )
      .get(Number(id))
  );
}

/** Aynı başlıktaki diğer renk seçenekleri */
export function colorSiblings(product) {
  return db
    .prepare(
      `SELECT ${PRODUCT_COLUMNS} FROM products p
       LEFT JOIN collections c ON c.id = p.collection_id
       WHERE p.title = ? AND p.is_active = 1 ORDER BY p.position, p.id`
    )
    .all(product.title);
}

/** Aynı koleksiyondan, aynı başlık olmayan ürünler */
export function relatedProducts(product, limit = 4) {
  const rows = db
    .prepare(
      `SELECT ${PRODUCT_COLUMNS} FROM products p
       LEFT JOIN collections c ON c.id = p.collection_id
       WHERE p.is_active = 1 AND p.title <> ? AND p.collection_id IS ?
       GROUP BY p.title ORDER BY p.is_featured DESC, p.position LIMIT ?`
    )
    .all(product.title, product.collection_id, limit);
  if (rows.length >= limit) return rows;
  const extra = db
    .prepare(
      `SELECT ${PRODUCT_COLUMNS} FROM products p
       LEFT JOIN collections c ON c.id = p.collection_id
       WHERE p.is_active = 1 AND p.title <> ?
       GROUP BY p.title ORDER BY p.is_featured DESC, p.position LIMIT ?`
    )
    .all(product.title, limit);
  const seen = new Set(rows.map((r) => r.id));
  for (const row of extra) {
    if (rows.length >= limit) break;
    if (!seen.has(row.id)) rows.push(row);
  }
  return rows;
}

export function bumpProductView(id) {
  db.prepare('UPDATE products SET view_count = view_count + 1 WHERE id = ?').run(Number(id));
}

export function getVariant(id) {
  return db.prepare('SELECT * FROM variants WHERE id = ?').get(Number(id)) || null;
}

/* ======================================================================== */
/* yorumlar                                                                 */
/* ======================================================================== */

export function listReviews(productId, { status = 'approved', limit = 50 } = {}) {
  return db
    .prepare(
      `SELECT * FROM reviews WHERE product_id = ? ${status ? 'AND status = ?' : ''}
       ORDER BY id DESC LIMIT ?`
    )
    .all(...(status ? [Number(productId), status, limit] : [Number(productId), limit]));
}

/** Aynı başlığı paylaşan tüm renklerin yorumları (renk varyantı ayrımı yapmadan) */
export function listReviewsByTitle(title, { limit = 50 } = {}) {
  return db
    .prepare(
      `SELECT r.* FROM reviews r JOIN products p ON p.id = r.product_id
       WHERE p.title = ? AND r.status = 'approved' ORDER BY r.id DESC LIMIT ?`
    )
    .all(title, limit);
}

export function addReview({ productId, customerId = null, name, email = '', rating, title = '', body }) {
  const autoApprove = getSetting('reviews_auto_approve') === '1';
  const result = db
    .prepare(
      `INSERT INTO reviews (product_id, customer_id, name, email, rating, title, body, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      Number(productId),
      customerId,
      name,
      email,
      Math.max(1, Math.min(5, Number(rating) || 5)),
      title,
      body,
      autoApprove ? 'approved' : 'pending'
    );
  if (autoApprove) recalcRating(productId);
  return { id: Number(result.lastInsertRowid), approved: autoApprove };
}

export function recalcRating(productId) {
  const row = db
    .prepare("SELECT AVG(rating) AS avg, COUNT(*) AS n FROM reviews WHERE product_id = ? AND status = 'approved'")
    .get(Number(productId));
  db.prepare('UPDATE products SET rating_avg = ?, rating_count = ? WHERE id = ?').run(
    Math.round((row.avg || 0) * 10) / 10,
    row.n || 0,
    Number(productId)
  );
}

export function setReviewStatus(id, status) {
  const review = db.prepare('SELECT product_id FROM reviews WHERE id = ?').get(Number(id));
  if (!review) return false;
  db.prepare('UPDATE reviews SET status = ? WHERE id = ?').run(status, Number(id));
  recalcRating(review.product_id);
  return true;
}

/* ======================================================================== */
/* favoriler                                                                */
/* ======================================================================== */

export function wishlistKey(ctx) {
  return ctx.customer ? `c:${ctx.customer.id}` : `s:${ctx.session.id}`;
}

export function toggleWishlist(ownerKey, productId) {
  const existing = db
    .prepare('SELECT id FROM wishlists WHERE owner_key = ? AND product_id = ?')
    .get(ownerKey, Number(productId));
  if (existing) {
    db.prepare('DELETE FROM wishlists WHERE id = ?').run(existing.id);
    return false;
  }
  db.prepare('INSERT OR IGNORE INTO wishlists (owner_key, product_id) VALUES (?, ?)').run(ownerKey, Number(productId));
  return true;
}

export function wishlistIds(ownerKey) {
  return db.prepare('SELECT product_id FROM wishlists WHERE owner_key = ?').all(ownerKey).map((r) => r.product_id);
}

export function wishlistProducts(ownerKey) {
  const ids = wishlistIds(ownerKey);
  if (!ids.length) return [];
  return listProducts({ ids, onlyActive: true });
}

/** Oturumdaki favorileri giriş yapan müşteriye taşır. */
export function mergeWishlist(sessionKey, customerKey) {
  if (sessionKey === customerKey) return;
  for (const id of wishlistIds(sessionKey)) {
    db.prepare('INSERT OR IGNORE INTO wishlists (owner_key, product_id) VALUES (?, ?)').run(customerKey, id);
  }
  db.prepare('DELETE FROM wishlists WHERE owner_key = ?').run(sessionKey);
}

/* ======================================================================== */
/* kargo yöntemleri                                                         */
/* ======================================================================== */

export function listShippingMethods({ onlyActive = true } = {}) {
  return db
    .prepare(`SELECT * FROM shipping_methods ${onlyActive ? 'WHERE is_active = 1' : ''} ORDER BY position, id`)
    .all();
}

export function getShippingMethod(id) {
  return db.prepare('SELECT * FROM shipping_methods WHERE id = ?').get(Number(id)) || null;
}

/** Seçilen yönteme ve sepet tutarına göre kargo bedelini hesaplar. */
export function shippingCostFor(method, subtotal) {
  if (!method) return 0;
  if (method.free_threshold > 0 && subtotal >= method.free_threshold) return 0;
  return method.price;
}

/* ======================================================================== */
/* kuponlar                                                                 */
/* ======================================================================== */

export function getCoupon(code) {
  return db.prepare('SELECT * FROM coupons WHERE UPPER(code) = UPPER(?)').get(String(code || '').trim()) || null;
}

/**
 * Kupon geçerliliğini ve indirim tutarını hesaplar.
 * @returns {{ok:boolean, error?:string, coupon?:object, discount?:number, freeShipping?:boolean}}
 */
export function validateCoupon(code, { subtotal = 0, email = '' } = {}) {
  const coupon = getCoupon(code);
  if (!coupon) return { ok: false, error: 'Kupon kodu bulunamadı.' };
  if (!coupon.is_active) return { ok: false, error: 'Bu kupon artık geçerli değil.' };

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  if (coupon.starts_at && coupon.starts_at > now) return { ok: false, error: 'Bu kupon henüz başlamadı.' };
  if (coupon.ends_at && coupon.ends_at < now) return { ok: false, error: 'Bu kuponun süresi dolmuş.' };
  if (coupon.usage_limit > 0 && coupon.used_count >= coupon.usage_limit) {
    return { ok: false, error: 'Bu kuponun kullanım hakkı dolmuş.' };
  }
  if (coupon.min_subtotal > 0 && subtotal < coupon.min_subtotal) {
    return {
      ok: false,
      error: `Bu kupon en az ${coupon.min_subtotal.toLocaleString('tr-TR')} TL tutarındaki sepetlerde geçerli.`,
    };
  }
  if (coupon.per_customer_limit > 0 && email) {
    const used = db
      .prepare('SELECT COUNT(*) AS n FROM coupon_uses WHERE coupon_id = ? AND LOWER(email) = LOWER(?)')
      .get(coupon.id, email).n;
    if (used >= coupon.per_customer_limit) {
      return { ok: false, error: 'Bu kuponu daha önce kullandınız.' };
    }
  }

  let discount = 0;
  let freeShipping = false;
  if (coupon.type === 'percent') discount = Math.round(subtotal * (coupon.value / 100) * 100) / 100;
  else if (coupon.type === 'fixed') discount = Math.min(coupon.value, subtotal);
  else if (coupon.type === 'free_shipping') freeShipping = true;

  return { ok: true, coupon, discount, freeShipping };
}

export function redeemCoupon(couponId, { orderId = null, email = '', amount = 0 }) {
  db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?').run(Number(couponId));
  db.prepare('INSERT INTO coupon_uses (coupon_id, order_id, email, amount) VALUES (?, ?, ?, ?)').run(
    Number(couponId),
    orderId,
    email,
    amount
  );
}

/* ======================================================================== */
/* sepet                                                                    */
/* ======================================================================== */

/**
 * Oturumdaki sepeti canlı ürün verisiyle birleştirir; kupon ve kargo dahil
 * tüm tutarları hesaplar.
 *
 * Oturum anahtarları:
 *   cart            → [{ variant_id, qty }]
 *   coupon          → "KOD"
 *   shipping_method → kargo yöntemi id
 */
export function buildCart(session) {
  const raw = session.get('cart', []);
  const items = [];
  let changed = false;

  for (const line of Array.isArray(raw) ? raw : []) {
    const variant = getVariant(line.variant_id);
    if (!variant) {
      changed = true;
      continue;
    }
    const product = getProductById(variant.product_id);
    if (!product || !product.is_active) {
      changed = true;
      continue;
    }
    let qty = Math.max(1, Math.min(Number(line.qty) || 1, 99));
    if (qty > variant.stock) {
      qty = variant.stock;
      changed = true;
    }
    if (qty < 1) {
      changed = true;
      continue;
    }
    items.push({
      variant_id: variant.id,
      product_id: product.id,
      slug: product.slug,
      title: product.title,
      color: product.color,
      size: variant.size,
      sku: variant.sku,
      price: product.price,
      compare_price: product.compare_price,
      qty,
      stock: variant.stock,
      image: product.image || '',
      lineTotal: Math.round(product.price * qty * 100) / 100,
    });
  }

  if (changed) {
    session.set(
      'cart',
      items.map((i) => ({ variant_id: i.variant_id, qty: i.qty }))
    );
  }

  const subtotal = Math.round(items.reduce((sum, i) => sum + i.lineTotal, 0) * 100) / 100;
  const count = items.reduce((sum, i) => sum + i.qty, 0);

  /* kupon */
  let coupon = null;
  let discount = 0;
  let couponFreeShipping = false;
  const couponCode = session.get('coupon', '');
  if (couponCode && items.length) {
    const check = validateCoupon(couponCode, { subtotal });
    if (check.ok) {
      coupon = check.coupon;
      discount = check.discount;
      couponFreeShipping = check.freeShipping;
    } else {
      session.unset('coupon');
    }
  }

  /* kargo */
  const methods = listShippingMethods();
  let method = methods.find((m) => m.id === Number(session.get('shipping_method', 0))) || methods[0] || null;
  const afterDiscount = Math.max(0, subtotal - discount);
  let shipping = items.length ? shippingCostFor(method, afterDiscount) : 0;
  if (couponFreeShipping) shipping = 0;

  const threshold = Number(method?.free_threshold || getSetting('free_shipping_threshold')) || 0;

  return {
    items,
    count,
    subtotal,
    coupon,
    couponCode: coupon ? coupon.code : '',
    discount,
    shipping,
    shippingMethod: method,
    shippingMethods: methods,
    total: Math.round((afterDiscount + shipping) * 100) / 100,
    freeShippingThreshold: threshold,
    remainingForFreeShipping: Math.max(0, threshold - afterDiscount),
  };
}

export function addToCart(session, variantId, qty = 1) {
  const variant = getVariant(variantId);
  if (!variant) return { ok: false, error: 'Ürün bulunamadı.' };
  if (variant.stock <= 0) return { ok: false, error: 'Bu beden tükendi.' };

  const cart = [...(session.get('cart', []) || [])];
  const existing = cart.find((l) => Number(l.variant_id) === variant.id);
  const want = (existing?.qty || 0) + Math.max(1, Number(qty) || 1);

  if (want > variant.stock) {
    if (existing) existing.qty = variant.stock;
    else cart.push({ variant_id: variant.id, qty: variant.stock });
    session.set('cart', cart);
    return { ok: true, capped: true, stock: variant.stock };
  }
  if (existing) existing.qty = want;
  else cart.push({ variant_id: variant.id, qty: want });
  session.set('cart', cart);
  return { ok: true };
}

export function updateCartLine(session, variantId, qty) {
  let cart = [...(session.get('cart', []) || [])];
  const n = Number(qty) || 0;
  if (n <= 0) {
    cart = cart.filter((l) => Number(l.variant_id) !== Number(variantId));
  } else {
    const line = cart.find((l) => Number(l.variant_id) === Number(variantId));
    if (line) line.qty = Math.min(n, 99);
  }
  session.set('cart', cart);
}

export function clearCart(session) {
  session.set('cart', []);
  session.unset('coupon');
}

/* ======================================================================== */
/* stok                                                                     */
/* ======================================================================== */

export function adjustStock(variantId, delta, { reason = 'manual', orderId = null, adminId = null, note = '' } = {}) {
  db.prepare('UPDATE variants SET stock = MAX(0, stock + ?) WHERE id = ?').run(Number(delta), Number(variantId));
  db.prepare(
    'INSERT INTO stock_movements (variant_id, delta, reason, order_id, admin_id, note) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(Number(variantId), Number(delta), reason, orderId, adminId, note);
}

export function stockMovements(variantId, limit = 30) {
  return db
    .prepare('SELECT * FROM stock_movements WHERE variant_id = ? ORDER BY id DESC LIMIT ?')
    .all(Number(variantId), limit);
}

export function lowStockVariants(limit = 12) {
  const threshold = Number(getSetting('low_stock_threshold')) || 3;
  return db
    .prepare(
      `SELECT v.*, p.title, p.color, p.slug FROM variants v
       JOIN products p ON p.id = v.product_id
       WHERE v.stock <= ? AND p.is_active = 1
       ORDER BY v.stock ASC, p.title LIMIT ?`
    )
    .all(threshold, limit);
}

/* ======================================================================== */
/* siparişler                                                               */
/* ======================================================================== */

export const ORDER_STATUSES = {
  pending: 'Ödeme Bekliyor',
  paid: 'Ödendi',
  preparing: 'Hazırlanıyor',
  shipped: 'Kargoda',
  delivered: 'Teslim Edildi',
  cancelled: 'İptal Edildi',
  refunded: 'İade Edildi',
};

export const PAYMENT_STATUSES = {
  unpaid: 'Ödenmedi',
  paid: 'Ödendi',
  failed: 'Başarısız',
  refunded: 'İade Edildi',
};

/**
 * Sıradaki sipariş numarasını üretir.
 *
 * Sayım (COUNT) değil, mevcut en büyük sıra numarası (MAX) temel alınır:
 * aradan bir sipariş silinirse sayım geri gider ve daha önce kullanılmış bir
 * numara yeniden üretilmeye çalışılarak UNIQUE kısıtı sürekli hata verirdi.
 */
export function generateOrderNumber() {
  const year = new Date().getFullYear();
  const row = db
    .prepare(
      `SELECT COALESCE(MAX(CAST(substr(number, ?) AS INTEGER)), 1000) AS last
       FROM orders WHERE number LIKE ?`
    )
    .get(`OS-${year}-`.length + 1, `OS-${year}-%`);
  return `OS-${year}-${Number(row.last) + 1}`;
}

export function addOrderEvent(orderId, { type = 'note', message = '', actor = 'sistem' }) {
  db.prepare('INSERT INTO order_events (order_id, type, message, actor) VALUES (?, ?, ?, ?)').run(
    Number(orderId),
    type,
    message,
    actor
  );
}

/**
 * Sepetten sipariş oluşturur: kalemleri yazar, stoğu düşer, kuponu işler.
 */
export function createOrder({ cart, customer = null, buyer, ip = '' }) {
  const number = generateOrderNumber();

  const insOrder = db.prepare(`
    INSERT INTO orders (
      number, customer_id, email, name, phone,
      ship_address, ship_district, ship_city, ship_zip,
      bill_same, bill_name, bill_address, bill_district, bill_city, bill_zip,
      invoice_type, tc_no, company, tax_office, tax_no,
      note, subtotal, discount, coupon_code, shipping, shipping_method, total,
      status, payment_status, payment_method, kvkk_accepted, terms_accepted, ip
    ) VALUES (?, ?, ?, ?, ?,  ?, ?, ?, ?,  ?, ?, ?, ?, ?, ?,  ?, ?, ?, ?, ?,
              ?, ?, ?, ?, ?, ?, ?,  ?, ?, ?, ?, ?, ?)
  `);

  const insItem = db.prepare(`
    INSERT INTO order_items (order_id, product_id, variant_id, slug, title, color, size, sku, image, price, qty)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN IMMEDIATE');
  try {
    const result = insOrder.run(
      number,
      customer?.id ?? null,
      buyer.email,
      buyer.name,
      buyer.phone,

      buyer.ship_address,
      buyer.ship_district,
      buyer.ship_city,
      buyer.ship_zip,

      buyer.bill_same ? 1 : 0,
      buyer.bill_name || '',
      buyer.bill_address || '',
      buyer.bill_district || '',
      buyer.bill_city || '',
      buyer.bill_zip || '',

      buyer.invoice_type || 'bireysel',
      buyer.tc_no || '',
      buyer.company || '',
      buyer.tax_office || '',
      buyer.tax_no || '',

      buyer.note || '',
      cart.subtotal,
      cart.discount,
      cart.couponCode || '',
      cart.shipping,
      cart.shippingMethod?.name || '',
      cart.total,

      'pending',
      'unpaid',
      buyer.payment_method || 'havale',
      buyer.kvkk_accepted ? 1 : 0,
      buyer.terms_accepted ? 1 : 0,
      ip
    );

    const orderId = Number(result.lastInsertRowid);

    for (const item of cart.items) {
      insItem.run(
        orderId,
        item.product_id,
        item.variant_id,
        item.slug,
        item.title,
        item.color,
        item.size,
        item.sku,
        item.image,
        item.price,
        item.qty
      );
      db.prepare('UPDATE variants SET stock = MAX(0, stock - ?) WHERE id = ?').run(item.qty, item.variant_id);
      db.prepare(
        'INSERT INTO stock_movements (variant_id, delta, reason, order_id, note) VALUES (?, ?, ?, ?, ?)'
      ).run(item.variant_id, -item.qty, 'order', orderId, number);
    }

    if (cart.coupon) {
      db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?').run(cart.coupon.id);
      db.prepare('INSERT INTO coupon_uses (coupon_id, order_id, email, amount) VALUES (?, ?, ?, ?)').run(
        cart.coupon.id,
        orderId,
        buyer.email,
        cart.discount
      );
    }

    db.prepare('INSERT INTO order_events (order_id, type, message, actor) VALUES (?, ?, ?, ?)').run(
      orderId,
      'status',
      'Sipariş oluşturuldu.',
      'müşteri'
    );

    db.exec('COMMIT');
    return { id: orderId, number };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function hydrateOrder(order) {
  if (!order) return null;
  order.items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  order.events = db.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY id').all(order.id);
  order.payments = db.prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY id').all(order.id);
  return order;
}

export function getOrderByNumber(number) {
  return hydrateOrder(db.prepare('SELECT * FROM orders WHERE number = ?').get(String(number || '').toUpperCase()));
}

export function getOrderById(id) {
  return hydrateOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(id)));
}

/** Durum değiştirir; iptal/iade durumunda stoğu geri yükler. */
export function setOrderStatus(orderId, status, { actor = 'yönetici', note = '' } = {}) {
  const order = getOrderById(orderId);
  if (!order) return false;
  const restoring = ['cancelled', 'refunded'].includes(status) && !['cancelled', 'refunded'].includes(order.status);

  db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, Number(orderId));

  if (restoring) {
    for (const item of order.items) {
      if (!item.variant_id) continue;
      db.prepare('UPDATE variants SET stock = stock + ? WHERE id = ?').run(item.qty, item.variant_id);
      db.prepare(
        'INSERT INTO stock_movements (variant_id, delta, reason, order_id, note) VALUES (?, ?, ?, ?, ?)'
      ).run(item.variant_id, item.qty, status === 'refunded' ? 'refund' : 'cancel', order.id, order.number);
    }
  }
  if (status === 'paid') {
    db.prepare("UPDATE orders SET payment_status = 'paid' WHERE id = ?").run(Number(orderId));
  }
  if (status === 'refunded') {
    db.prepare("UPDATE orders SET payment_status = 'refunded' WHERE id = ?").run(Number(orderId));
  }

  addOrderEvent(orderId, {
    type: 'status',
    message: note || `Durum "${ORDER_STATUSES[status] || status}" olarak güncellendi.`,
    actor,
  });
  return true;
}

export function listOrders({ status = '', paymentStatus = '', search = '', limit = 200, offset = 0 } = {}) {
  const where = [];
  const params = [];
  if (status) {
    where.push('status = ?');
    params.push(status);
  }
  if (paymentStatus) {
    where.push('payment_status = ?');
    params.push(paymentStatus);
  }
  if (search) {
    where.push('(number LIKE ? OR name LIKE ? OR email LIKE ? OR phone LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  return db
    .prepare(
      `SELECT * FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY id DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);
}

export function countOrders(opts = {}) {
  const { status = '', paymentStatus = '', search = '' } = opts;
  const where = [];
  const params = [];
  if (status) {
    where.push('status = ?');
    params.push(status);
  }
  if (paymentStatus) {
    where.push('payment_status = ?');
    params.push(paymentStatus);
  }
  if (search) {
    where.push('(number LIKE ? OR name LIKE ? OR email LIKE ? OR phone LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  return db.prepare(`SELECT COUNT(*) AS n FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`).get(...params).n;
}

/* ======================================================================== */
/* içerik                                                                   */
/* ======================================================================== */

export function listPages({ footerOnly = false } = {}) {
  return db.prepare(`SELECT * FROM pages ${footerOnly ? 'WHERE in_footer = 1' : ''} ORDER BY position, id`).all();
}

export function getPage(slug) {
  return db.prepare('SELECT * FROM pages WHERE slug = ?').get(slug) || null;
}

export function listHomeSections({ onlyActive = true } = {}) {
  const rows = db
    .prepare(`SELECT * FROM home_sections ${onlyActive ? 'WHERE is_active = 1' : ''} ORDER BY position, id`)
    .all();
  for (const row of rows) {
    try {
      row.data = JSON.parse(row.config || '{}');
    } catch {
      row.data = {};
    }
  }
  return rows;
}

export function listMedia({ limit = 200 } = {}) {
  return db.prepare('SELECT * FROM media ORDER BY id DESC LIMIT ?').all(limit);
}

export function addMedia({ url, filename = '', alt = '', size = 0 }) {
  db.prepare('INSERT OR IGNORE INTO media (url, filename, alt, size) VALUES (?, ?, ?, ?)').run(
    url,
    filename,
    alt,
    size
  );
}

/* ======================================================================== */
/* raporlama                                                                */
/* ======================================================================== */

export function dashboardKpis() {
  const paidFilter = "status NOT IN ('cancelled','refunded')";
  return {
    revenue: db.prepare(`SELECT COALESCE(SUM(total), 0) AS v FROM orders WHERE ${paidFilter}`).get().v,
    revenue30: db
      .prepare(`SELECT COALESCE(SUM(total), 0) AS v FROM orders WHERE ${paidFilter} AND created_at >= datetime('now','-30 day')`)
      .get().v,
    orders: db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,
    orders30: db.prepare("SELECT COUNT(*) AS n FROM orders WHERE created_at >= datetime('now','-30 day')").get().n,
    pendingOrders: db.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'pending'").get().n,
    avgOrder: db.prepare(`SELECT COALESCE(AVG(total), 0) AS v FROM orders WHERE ${paidFilter}`).get().v,
    products: db.prepare('SELECT COUNT(*) AS n FROM products').get().n,
    activeProducts: db.prepare('SELECT COUNT(*) AS n FROM products WHERE is_active = 1').get().n,
    customers: db.prepare('SELECT COUNT(*) AS n FROM customers').get().n,
    subscribers: db.prepare('SELECT COUNT(*) AS n FROM subscribers').get().n,
    pendingReviews: db.prepare("SELECT COUNT(*) AS n FROM reviews WHERE status = 'pending'").get().n,
    outOfStock: db
      .prepare('SELECT COUNT(*) AS n FROM variants v JOIN products p ON p.id = v.product_id WHERE v.stock = 0 AND p.is_active = 1')
      .get().n,
  };
}

/** Son N gün için günlük ciro/sipariş serisi (boş günler 0 ile doldurulur). */
export function salesSeries(days = 30) {
  const rows = db
    .prepare(
      `SELECT date(created_at) AS day, COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
       FROM orders WHERE status NOT IN ('cancelled','refunded')
         AND created_at >= datetime('now', ?)
       GROUP BY date(created_at)`
    )
    .all(`-${days} day`);

  const map = new Map(rows.map((r) => [r.day, r]));
  const series = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    const row = map.get(date);
    series.push({ day: date, orders: row?.orders ?? 0, revenue: row?.revenue ?? 0 });
  }
  return series;
}

export function topProducts(limit = 8, days = 90) {
  return db
    .prepare(
      `SELECT oi.title, oi.color, oi.slug, SUM(oi.qty) AS qty, SUM(oi.qty * oi.price) AS revenue
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE o.status NOT IN ('cancelled','refunded') AND o.created_at >= datetime('now', ?)
       GROUP BY oi.title, oi.color ORDER BY qty DESC LIMIT ?`
    )
    .all(`-${days} day`, limit);
}

export function statusBreakdown() {
  return db.prepare('SELECT status, COUNT(*) AS n, COALESCE(SUM(total),0) AS total FROM orders GROUP BY status').all();
}
