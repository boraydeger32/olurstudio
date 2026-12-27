import { db } from '../../db.js';
import { listCollections, getCollectionById, getProductById, listMedia, addMedia } from '../../models.js';
import { saveUpload, deleteUpload } from '../../lib/uploads.js';
import { sendHtml, sendJson, redirect, str, num, bool } from '../../lib/http.js';
import { adminPage } from '../../views/admin/shell.js';
import { uniqueSlug, adminBadges } from './settings.js';
import {
  productListView,
  productFormView,
  collectionListView,
  collectionFormView,
  mediaView,
} from '../../views/admin/catalog.js';

/** Yönetim paneli ürün/koleksiyon/medya yönetimi. */

const PER_PAGE = 25;

const PRODUCT_ADMIN_COLUMNS = `
  p.*, c.slug AS collection_slug, c.title AS collection_title,
  (SELECT url FROM product_images WHERE product_id = p.id ORDER BY position, id LIMIT 1) AS image,
  (SELECT COALESCE(SUM(stock), 0) FROM variants WHERE product_id = p.id)                 AS total_stock
`;

const ADMIN_SORTS = {
  position: 'position, id DESC',
  newest: 'created_at DESC, id DESC',
  price_asc: 'price ASC, id DESC',
  price_desc: 'price DESC, id DESC',
  title: 'title ASC, color ASC',
  popular: 'view_count DESC, id DESC',
  rating: 'rating_avg DESC, rating_count DESC',
  stock_asc: 'total_stock ASC, id DESC',
  stock_desc: 'total_stock DESC, id DESC',
};

function adminProductFilter({ search = '', collectionId = 0, status = '' } = {}) {
  const where = [];
  const params = [];
  if (search) {
    where.push('(p.title LIKE ? OR p.color LIKE ? OR p.tags LIKE ? OR p.slug LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (collectionId) {
    where.push('p.collection_id = ?');
    params.push(collectionId);
  }
  if (status === 'active') where.push('p.is_active = 1');
  if (status === 'draft') where.push('p.is_active = 0');
  return { where: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

function stockClause(stock) {
  if (stock === 'in') return 'WHERE total_stock > 0';
  if (stock === 'out') return 'WHERE total_stock = 0';
  return '';
}

function listAdminProducts(opts) {
  const { where, params } = adminProductFilter(opts);
  const sql = `
    SELECT * FROM (
      SELECT ${PRODUCT_ADMIN_COLUMNS} FROM products p LEFT JOIN collections c ON c.id = p.collection_id ${where}
    ) t
    ${stockClause(opts.stock)}
    ORDER BY ${ADMIN_SORTS[opts.sort] || ADMIN_SORTS.position}
    LIMIT ? OFFSET ?
  `;
  return db.prepare(sql).all(...params, opts.limit, opts.offset);
}

function countAdminProducts(opts) {
  const { where, params } = adminProductFilter(opts);
  const sql = `
    SELECT COUNT(*) AS n FROM (
      SELECT ${PRODUCT_ADMIN_COLUMNS} FROM products p LEFT JOIN collections c ON c.id = p.collection_id ${where}
    ) t
    ${stockClause(opts.stock)}
  `;
  return db.prepare(sql).get(...params).n;
}

/** Form alanlarından varyant satırlarını toplar. */
function collectVariants(fields) {
  const indexes = new Set();
  for (const key of Object.keys(fields)) {
    const match = key.match(/^variant_size_(.+)$/);
    if (match) indexes.add(match[1]);
  }
  const rows = [];
  for (const index of indexes) {
    const size = str(fields[`variant_size_${index}`]);
    if (!size) continue;
    rows.push({
      id: num(fields[`variant_id_${index}`], 0) || null,
      size,
      stock: Math.max(0, Math.round(num(fields[`variant_stock_${index}`], 0))),
      sku: str(fields[`variant_sku_${index}`]),
      barcode: str(fields[`variant_barcode_${index}`]),
      position: Math.round(num(fields[`variant_position_${index}`], 0)),
    });
  }
  return rows.sort((a, b) => a.position - b.position);
}

function syncVariants(productId, rows) {
  const existing = db.prepare('SELECT id FROM variants WHERE product_id = ?').all(productId).map((r) => r.id);
  const keep = new Set();

  const insert = db.prepare(
    'INSERT INTO variants (product_id, size, stock, sku, barcode, position) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const update = db.prepare(
    'UPDATE variants SET size = ?, stock = ?, sku = ?, barcode = ?, position = ? WHERE id = ? AND product_id = ?'
  );

  rows.forEach((row, i) => {
    const position = row.position || i;
    if (row.id && existing.includes(row.id)) {
      update.run(row.size, row.stock, row.sku, row.barcode, position, row.id, productId);
      keep.add(row.id);
    } else {
      const result = insert.run(productId, row.size, row.stock, row.sku, row.barcode, position);
      keep.add(Number(result.lastInsertRowid));
    }
  });

  for (const id of existing) {
    if (!keep.has(id)) db.prepare('DELETE FROM variants WHERE id = ?').run(id);
  }
}

/** Yüklenen/URL ile eklenen her görseli medya kütüphanesine de kaydeder. */
function registerMedia(url, { filename = '', size = 0 } = {}) {
  if (!url) return;
  addMedia({ url, filename: filename || url.split('/').pop(), size });
}

function syncImages(productId, ctx) {
  const { body, files } = ctx;

  for (const key of Object.keys(body)) {
    const posMatch = key.match(/^image_pos_(\d+)$/);
    if (posMatch) {
      db.prepare('UPDATE product_images SET position = ? WHERE id = ? AND product_id = ?').run(
        Math.round(num(body[key], 0)),
        Number(posMatch[1]),
        productId
      );
    }
    const altMatch = key.match(/^image_alt_(\d+)$/);
    if (altMatch) {
      db.prepare('UPDATE product_images SET alt = ? WHERE id = ? AND product_id = ?').run(
        str(body[key]),
        Number(altMatch[1]),
        productId
      );
    }
  }

  for (const id of [].concat(body.image_delete ?? []).filter(Boolean)) {
    const row = db.prepare('SELECT url FROM product_images WHERE id = ? AND product_id = ?').get(Number(id), productId);
    if (row) {
      deleteUpload(row.url);
      db.prepare('DELETE FROM product_images WHERE id = ?').run(Number(id));
    }
  }

  const maxRow = db
    .prepare('SELECT COALESCE(MAX(position), -1) AS p FROM product_images WHERE product_id = ?')
    .get(productId);
  let position = maxRow.p + 1;
  const insert = db.prepare('INSERT INTO product_images (product_id, url, alt, position) VALUES (?, ?, ?, ?)');

  for (const file of [].concat(files.images ?? [])) {
    const url = saveUpload(file);
    if (!url) continue;
    registerMedia(url, { filename: file.filename, size: file.data?.length || 0 });
    insert.run(productId, url, '', position++);
  }

  for (const line of str(body.image_urls).split('\n')) {
    const url = line.trim();
    if (url && /^(https?:\/\/|\/)/i.test(url)) {
      registerMedia(url);
      insert.run(productId, url, '', position++);
    }
  }
}

export function registerAdminCatalogRoutes(router) {
  /* -------------------------------- ürünler ------------------------------ */

  router.get('/admin/urunler', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const search = str(ctx.query.get('q'));
    const collectionId = num(ctx.query.get('collection'), 0) || 0;
    const status = str(ctx.query.get('status'));
    const stock = str(ctx.query.get('stock'));
    const sort = str(ctx.query.get('sort')) || 'position';
    const page = Math.max(1, Math.round(num(ctx.query.get('page'), 1)));

    const total = countAdminProducts({ search, collectionId, status, stock });
    const products = listAdminProducts({
      search,
      collectionId,
      status,
      stock,
      sort,
      limit: PER_PAGE,
      offset: (page - 1) * PER_PAGE,
    });

    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Ürünler',
        active: 'products',
        badges: adminBadges(),
        body: productListView(ctx, {
          products,
          total,
          page,
          totalPages: Math.max(1, Math.ceil(total / PER_PAGE)),
          search,
          collectionId,
          status,
          stock,
          sort,
          collections: listCollections({ onlyActive: false }),
        }),
      })
    );
  });

  router.post('/admin/urunler/toplu', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;

    const ids = [].concat(ctx.body.ids ?? []).map((v) => Number(v)).filter(Boolean);
    const action = str(ctx.body.action);
    const referer = ctx.req.headers.referer || '';
    const back = referer.includes('/admin/urunler') ? referer : '/admin/urunler';

    if (!ids.length) {
      ctx.session.flash('Önce en az bir ürün seçin.', 'error');
      return redirect(ctx.res, back);
    }

    const placeholders = ids.map(() => '?').join(',');

    if (action === 'publish') {
      db.prepare(`UPDATE products SET is_active = 1 WHERE id IN (${placeholders})`).run(...ids);
      ctx.session.flash(`${ids.length} ürün yayınlandı.`);
    } else if (action === 'draft') {
      db.prepare(`UPDATE products SET is_active = 0 WHERE id IN (${placeholders})`).run(...ids);
      ctx.session.flash(`${ids.length} ürün taslağa alındı.`);
    } else if (action === 'collection') {
      const collectionId = num(ctx.body.collection_id, 0) || null;
      db.prepare(`UPDATE products SET collection_id = ? WHERE id IN (${placeholders})`).run(collectionId, ...ids);
      ctx.session.flash(`${ids.length} ürünün koleksiyonu güncellendi.`);
    } else if (action === 'delete') {
      for (const id of ids) {
        for (const row of db.prepare('SELECT url FROM product_images WHERE product_id = ?').all(id)) {
          deleteUpload(row.url);
        }
        db.prepare('DELETE FROM products WHERE id = ?').run(id);
      }
      ctx.session.flash(`${ids.length} ürün silindi.`);
    } else {
      ctx.session.flash('Geçersiz toplu işlem.', 'error');
    }
    redirect(ctx.res, back);
  });

  router.get('/admin/urunler/yeni', (ctx) => {
    if (!ctx.requireAdmin()) return;
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Yeni Ürün',
        active: 'products',
        badges: adminBadges(),
        body: productFormView(ctx, {
          collections: listCollections({ onlyActive: false }),
          variants: ['XS', 'S', 'M', 'L'].map((size, i) => ({ id: '', size, stock: 0, sku: '', barcode: '', position: i })),
        }),
      })
    );
  });

  router.post('/admin/urunler/yeni', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const title = str(ctx.body.title);
    if (!title) {
      ctx.session.flash('Ürün adı zorunlu.', 'error');
      return redirect(ctx.res, '/admin/urunler/yeni');
    }
    const slug = uniqueSlug('products', str(ctx.body.slug) || `${title} ${str(ctx.body.color)}`);
    const result = db
      .prepare(
        `INSERT INTO products (
           slug, title, subtitle, description, price, compare_price, cost, collection_id,
           color, color_hex, fabric, care, size_table, tags, seo_title, seo_description,
           is_active, is_new, is_featured, position
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        slug,
        title,
        str(ctx.body.subtitle),
        str(ctx.body.description),
        num(ctx.body.price, 0),
        num(ctx.body.compare_price, 0),
        num(ctx.body.cost, 0),
        num(ctx.body.collection_id, 0) || null,
        str(ctx.body.color),
        str(ctx.body.color_hex),
        str(ctx.body.fabric),
        str(ctx.body.care),
        str(ctx.body.size_table),
        str(ctx.body.tags),
        str(ctx.body.seo_title),
        str(ctx.body.seo_description),
        bool(ctx.body.is_active) ? 1 : 0,
        bool(ctx.body.is_new) ? 1 : 0,
        bool(ctx.body.is_featured) ? 1 : 0,
        Math.round(num(ctx.body.position, 0))
      );
    const productId = Number(result.lastInsertRowid);
    syncVariants(productId, collectVariants(ctx.body));
    syncImages(productId, ctx);
    ctx.session.flash('Ürün oluşturuldu.');
    redirect(ctx.res, `/admin/urunler/${productId}`);
  });

  router.get('/admin/urunler/:id', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const product = getProductById(Number(ctx.params.id));
    if (!product) return ctx.notFound();
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: product.title,
        active: 'products',
        badges: adminBadges(),
        body: productFormView(ctx, {
          product,
          collections: listCollections({ onlyActive: false }),
          images: product.images,
          variants: product.variants,
        }),
      })
    );
  });

  router.post('/admin/urunler/:id', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const id = Number(ctx.params.id);
    const product = getProductById(id);
    if (!product) return ctx.notFound();

    const title = str(ctx.body.title) || product.title;
    const slug = uniqueSlug('products', str(ctx.body.slug) || title, id);
    db.prepare(
      `UPDATE products SET
         slug = ?, title = ?, subtitle = ?, description = ?, price = ?, compare_price = ?, cost = ?,
         collection_id = ?, color = ?, color_hex = ?, fabric = ?, care = ?, size_table = ?, tags = ?,
         seo_title = ?, seo_description = ?, is_active = ?, is_new = ?, is_featured = ?, position = ?
       WHERE id = ?`
    ).run(
      slug,
      title,
      str(ctx.body.subtitle),
      str(ctx.body.description),
      num(ctx.body.price, 0),
      num(ctx.body.compare_price, 0),
      num(ctx.body.cost, 0),
      num(ctx.body.collection_id, 0) || null,
      str(ctx.body.color),
      str(ctx.body.color_hex),
      str(ctx.body.fabric),
      str(ctx.body.care),
      str(ctx.body.size_table),
      str(ctx.body.tags),
      str(ctx.body.seo_title),
      str(ctx.body.seo_description),
      bool(ctx.body.is_active) ? 1 : 0,
      bool(ctx.body.is_new) ? 1 : 0,
      bool(ctx.body.is_featured) ? 1 : 0,
      Math.round(num(ctx.body.position, 0)),
      id
    );
    syncVariants(id, collectVariants(ctx.body));
    syncImages(id, ctx);
    ctx.session.flash('Ürün güncellendi.');
    redirect(ctx.res, `/admin/urunler/${id}`);
  });

  router.post('/admin/urunler/:id/sil', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const id = Number(ctx.params.id);
    for (const row of db.prepare('SELECT url FROM product_images WHERE product_id = ?').all(id)) {
      deleteUpload(row.url);
    }
    db.prepare('DELETE FROM products WHERE id = ?').run(id);
    ctx.session.flash('Ürün silindi.');
    redirect(ctx.res, '/admin/urunler');
  });

  router.post('/admin/urunler/:id/kopyala', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const source = getProductById(Number(ctx.params.id));
    if (!source) return ctx.notFound();

    const slug = uniqueSlug('products', `${source.title} kopya`);
    const result = db
      .prepare(
        `INSERT INTO products (
           slug, title, subtitle, description, price, compare_price, cost, collection_id,
           color, color_hex, fabric, care, size_table, tags, seo_title, seo_description,
           is_active, is_new, is_featured, position
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
      )
      .run(
        slug,
        `${source.title} (kopya)`,
        source.subtitle,
        source.description,
        source.price,
        source.compare_price,
        source.cost,
        source.collection_id,
        source.color,
        source.color_hex,
        source.fabric,
        source.care,
        source.size_table,
        source.tags,
        source.seo_title,
        source.seo_description,
        source.is_new,
        source.is_featured,
        source.position
      );
    const newId = Number(result.lastInsertRowid);

    const insertImage = db.prepare('INSERT INTO product_images (product_id, url, alt, position) VALUES (?, ?, ?, ?)');
    for (const img of source.images) insertImage.run(newId, img.url, img.alt, img.position);

    const insertVariant = db.prepare(
      'INSERT INTO variants (product_id, size, stock, sku, barcode, position) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const variant of source.variants) {
      insertVariant.run(newId, variant.size, variant.stock, variant.sku, variant.barcode, variant.position);
    }

    ctx.session.flash('Ürün kopyalandı. Kopya taslak olarak oluşturuldu.');
    redirect(ctx.res, `/admin/urunler/${newId}`);
  });

  /* ----------------------------- koleksiyonlar ---------------------------- */

  router.get('/admin/koleksiyonlar', (ctx) => {
    if (!ctx.requireAdmin()) return;
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Koleksiyonlar',
        active: 'collections',
        badges: adminBadges(),
        body: collectionListView(ctx, { collections: listCollections({ onlyActive: false, withCounts: true }) }),
      })
    );
  });

  router.get('/admin/koleksiyonlar/yeni', (ctx) => {
    if (!ctx.requireAdmin()) return;
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Yeni Koleksiyon',
        active: 'collections',
        badges: adminBadges(),
        body: collectionFormView(ctx, {}),
      })
    );
  });

  const saveCollection = (ctx, existing) => {
    const title = str(ctx.body.title);
    if (!title) {
      ctx.session.flash('Başlık zorunlu.', 'error');
      redirect(ctx.res, existing ? `/admin/koleksiyonlar/${existing.id}` : '/admin/koleksiyonlar/yeni');
      return;
    }
    const slug = uniqueSlug('collections', str(ctx.body.slug) || title, existing?.id ?? null);

    const uploadedImage = saveUpload([].concat(ctx.files.image ?? [])[0]);
    if (uploadedImage) registerMedia(uploadedImage);
    const image = uploadedImage || str(ctx.body.image_url) || existing?.image || '';

    const uploadedBanner = saveUpload([].concat(ctx.files.banner_image ?? [])[0]);
    if (uploadedBanner) registerMedia(uploadedBanner);
    const bannerImage = uploadedBanner || str(ctx.body.banner_url) || existing?.banner_image || '';

    if (existing) {
      if (uploadedImage && existing.image && existing.image !== image) deleteUpload(existing.image);
      if (uploadedBanner && existing.banner_image && existing.banner_image !== bannerImage) {
        deleteUpload(existing.banner_image);
      }
      db.prepare(
        `UPDATE collections SET
           slug = ?, title = ?, description = ?, image = ?, banner_image = ?,
           seo_title = ?, seo_description = ?, position = ?, featured = ?, is_active = ?
         WHERE id = ?`
      ).run(
        slug,
        title,
        str(ctx.body.description),
        image,
        bannerImage,
        str(ctx.body.seo_title),
        str(ctx.body.seo_description),
        Math.round(num(ctx.body.position, 0)),
        bool(ctx.body.featured) ? 1 : 0,
        bool(ctx.body.is_active) ? 1 : 0,
        existing.id
      );
      ctx.session.flash('Koleksiyon güncellendi.');
      redirect(ctx.res, `/admin/koleksiyonlar/${existing.id}`);
      return;
    }

    const result = db
      .prepare(
        `INSERT INTO collections
           (slug, title, description, image, banner_image, seo_title, seo_description, position, featured, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        slug,
        title,
        str(ctx.body.description),
        image,
        bannerImage,
        str(ctx.body.seo_title),
        str(ctx.body.seo_description),
        Math.round(num(ctx.body.position, 0)),
        bool(ctx.body.featured) ? 1 : 0,
        bool(ctx.body.is_active) ? 1 : 0
      );
    ctx.session.flash('Koleksiyon oluşturuldu.');
    redirect(ctx.res, `/admin/koleksiyonlar/${Number(result.lastInsertRowid)}`);
  };

  router.post('/admin/koleksiyonlar/yeni', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    saveCollection(ctx, null);
  });

  router.get('/admin/koleksiyonlar/:id', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const collection = getCollectionById(Number(ctx.params.id));
    if (!collection) return ctx.notFound();
    const productCount = db.prepare('SELECT COUNT(*) AS n FROM products WHERE collection_id = ?').get(collection.id).n;
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: collection.title,
        active: 'collections',
        badges: adminBadges(),
        body: collectionFormView(ctx, { collection, productCount }),
      })
    );
  });

  router.post('/admin/koleksiyonlar/:id', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const collection = getCollectionById(Number(ctx.params.id));
    if (!collection) return ctx.notFound();
    saveCollection(ctx, collection);
  });

  router.post('/admin/koleksiyonlar/:id/sil', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    db.prepare('UPDATE products SET collection_id = NULL WHERE collection_id = ?').run(Number(ctx.params.id));
    db.prepare('DELETE FROM collections WHERE id = ?').run(Number(ctx.params.id));
    ctx.session.flash('Koleksiyon silindi.');
    redirect(ctx.res, '/admin/koleksiyonlar');
  });

  /* -------------------------------- medya --------------------------------- */

  router.get('/admin/medya', (ctx) => {
    if (!ctx.requireAdmin()) return;
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Medya Kütüphanesi',
        active: 'media',
        badges: adminBadges(),
        body: mediaView(ctx, { media: listMedia({ limit: 400 }) }),
      })
    );
  });

  router.post('/admin/medya', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    let count = 0;
    for (const file of [].concat(ctx.files.images ?? [])) {
      const url = saveUpload(file);
      if (!url) continue;
      addMedia({ url, filename: file.filename, size: file.data?.length || 0 });
      count++;
    }
    if (count) ctx.session.flash(`${count} görsel yüklendi.`);
    else ctx.session.flash('Yüklenebilir görsel bulunamadı.', 'error');
    redirect(ctx.res, '/admin/medya');
  });

  router.post('/admin/medya/:id/sil', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const row = db.prepare('SELECT * FROM media WHERE id = ?').get(Number(ctx.params.id));
    if (row) {
      deleteUpload(row.url);
      db.prepare('DELETE FROM media WHERE id = ?').run(row.id);
    }
    ctx.session.flash('Görsel silindi.');
    redirect(ctx.res, '/admin/medya');
  });

  router.get('/api/admin/medya', (ctx) => {
    if (!ctx.requireAdmin()) return;
    sendJson(ctx.res, { ok: true, media: listMedia({ limit: 400 }) });
  });
}
