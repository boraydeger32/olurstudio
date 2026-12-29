import { db } from '../../db.js';
import {
  dashboardKpis,
  salesSeries,
  topProducts,
  statusBreakdown,
  listOrders,
  lowStockVariants,
  adjustStock,
  stockMovements,
} from '../../models.js';
import { sendHtml, sendJson, redirect, str, num, bool } from '../../lib/http.js';
import { adminPage } from '../../views/admin/shell.js';
import { adminBadges } from './settings.js';
import { overviewView, reportView, stockView, stockHistoryView } from '../../views/admin/dashboard.js';

/** Yönetim paneli genel bakış, satış raporu ve stok yönetimi rotaları. */

const RANGE_DAYS = [7, 30, 90];

function isoDay(date) {
  return date.toISOString().slice(0, 10);
}

/**
 * Mağazayı yayına hazırlamak için yapılması gerekenler.
 * Her adım kendi kontrolünü yapar; hepsi tamamlanınca liste gizlenir.
 */
function setupSteps(settings) {
  const count = (sql) => db.prepare(sql).get().n;

  const realPhotos = count(
    "SELECT COUNT(*) AS n FROM product_images WHERE url NOT LIKE '/img/products/%' AND url NOT LIKE '%placeholder%'"
  );

  const steps = [
    {
      done: Boolean(settings.site_url) && !settings.site_url.includes('localhost'),
      title: 'Mağaza bilgilerini doldur',
      text: 'Site adı, alan adı, iletişim bilgileri ve ticari unvan.',
      href: '/admin/ayarlar',
    },
    {
      done: count('SELECT COUNT(*) AS n FROM products WHERE is_active = 1') > 0,
      title: 'İlk ürününü ekle',
      text: 'Ad, fiyat, bedenler ve stok girerek ürünü yayına al.',
      href: '/admin/urunler/yeni',
    },
    {
      done: realPhotos > 0,
      title: 'Kendi ürün fotoğraflarını yükle',
      text: 'Kurulumla gelen örnek görseller yer tutucudur; kendi çekimlerinle değiştir.',
      href: '/admin/medya',
    },
    {
      done: count('SELECT COUNT(*) AS n FROM shipping_methods WHERE is_active = 1') > 0,
      title: 'Kargo ücretini ayarla',
      text: 'Kargo seçeneklerini, ücretini ve ücretsiz kargo limitini belirle.',
      href: '/admin/kargo',
    },
    {
      done:
        Boolean(settings.iyzico_api_key || settings.paytr_merchant_id) ||
        (Boolean(settings.bank_iban) && !settings.bank_iban.includes('0000 0000')),
      title: 'Ödeme yöntemini bağla',
      text: 'Kart için iyzico/PayTR anahtarlarını gir ya da havale için IBAN’ını yaz.',
      href: '/admin/ayarlar',
    },
    {
      done: Boolean(settings.company_tax_no) && settings.company_tax_no !== '0000000000',
      title: 'Yasal metinleri güncelle',
      text: 'Mesafeli satış, gizlilik ve iade metinleri örnek taslaktır; kendi bilgilerini yaz.',
      href: '/admin/sayfalar',
    },
    {
      done: count('SELECT COUNT(*) AS n FROM orders') > 0,
      title: 'Test siparişi ver',
      text: 'Mağazadan kendine bir sipariş oluşturup akışın baştan sona çalıştığını gör.',
      href: '/',
    },
  ];

  return { steps, done: steps.filter((s) => s.done).length, total: steps.length };
}

function parseDateParam(value, fallback) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : fallback;
}

/** Belirli bir tarih aralığı için ciro/sipariş raporu çıkarır (ham SQL — models.js aralık desteklemiyor). */
function buildRangeReport(start, end) {
  const startAt = `${start} 00:00:00`;
  const endAt = `${end} 23:59:59`;
  const paidFilter = "status NOT IN ('cancelled','refunded')";

  const kpis = db
    .prepare(
      `SELECT COALESCE(SUM(total), 0) AS revenue, COUNT(*) AS orders,
              COALESCE(AVG(total), 0) AS avgOrder, COALESCE(SUM(discount), 0) AS discount
       FROM orders WHERE ${paidFilter} AND created_at BETWEEN ? AND ?`
    )
    .get(startAt, endAt);

  const itemsSold = db
    .prepare(
      `SELECT COALESCE(SUM(oi.qty), 0) AS n FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE o.${paidFilter} AND o.created_at BETWEEN ? AND ?`
    )
    .get(startAt, endAt).n;

  const seriesRows = db
    .prepare(
      `SELECT date(created_at) AS day, COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
       FROM orders WHERE ${paidFilter} AND created_at BETWEEN ? AND ? GROUP BY date(created_at)`
    )
    .all(startAt, endAt);
  const seriesMap = new Map(seriesRows.map((r) => [r.day, r]));

  const series = [];
  let cursor = new Date(`${start}T00:00:00`);
  const endDate = new Date(`${end}T00:00:00`);
  let guard = 0;
  while (cursor <= endDate && guard < 370) {
    const key = isoDay(cursor);
    const row = seriesMap.get(key);
    series.push({ day: key, orders: row?.orders ?? 0, revenue: row?.revenue ?? 0 });
    cursor = new Date(cursor.getTime() + 86400000);
    guard++;
  }

  const statusRows = db
    .prepare(
      `SELECT status, COUNT(*) AS n, COALESCE(SUM(total), 0) AS total FROM orders
       WHERE created_at BETWEEN ? AND ? GROUP BY status`
    )
    .all(startAt, endAt);

  const products = db
    .prepare(
      `SELECT oi.title, oi.color, oi.slug, SUM(oi.qty) AS qty, SUM(oi.qty * oi.price) AS revenue
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE o.${paidFilter} AND o.created_at BETWEEN ? AND ?
       GROUP BY oi.title, oi.color ORDER BY qty DESC LIMIT 10`
    )
    .all(startAt, endAt);

  const paymentRows = db
    .prepare(
      `SELECT payment_method, COUNT(*) AS n, COALESCE(SUM(total), 0) AS total FROM orders
       WHERE ${paidFilter} AND created_at BETWEEN ? AND ? GROUP BY payment_method`
    )
    .all(startAt, endAt);

  return { kpis: { ...kpis, itemsSold }, series, statusRows, products, paymentRows };
}

/** Stok tablosu için varyant + ürün bilgilerini birleştirir (models.js'te genel liste yok). */
function listStockVariants({ search = '', onlyLow = false, threshold = 3 } = {}) {
  const where = [];
  const params = [];
  if (search) {
    where.push('(p.title LIKE ? OR p.color LIKE ? OR v.sku LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (onlyLow) {
    where.push('v.stock <= ?');
    params.push(threshold);
  }
  return db
    .prepare(
      `SELECT v.*, p.title, p.color, p.id AS product_id,
         (SELECT url FROM product_images WHERE product_id = p.id ORDER BY position, id LIMIT 1) AS image,
         (SELECT MAX(created_at) FROM stock_movements WHERE variant_id = v.id) AS last_movement
       FROM variants v JOIN products p ON p.id = v.product_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY p.title, p.color, v.position, v.id`
    )
    .all(...params);
}

export function registerAdminDashboardRoutes(router) {
  /* ------------------------------ genel bakış ---------------------------- */

  router.get('/admin', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const days = RANGE_DAYS.includes(Number(ctx.query.get('days'))) ? Number(ctx.query.get('days')) : 30;

    const setup = setupSteps(ctx.settings);
    const kpis = dashboardKpis();
    const series = salesSeries(days);
    const statusRows = statusBreakdown();
    const products = topProducts(8, 90);
    const recentOrders = listOrders({ limit: 8 });
    const lowStock = lowStockVariants(8);

    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Genel Bakış',
        active: 'dashboard',
        badges: adminBadges(),
        body: overviewView(ctx, { setup, kpis, series, days, statusRows, products, recentOrders, lowStock }),
      })
    );
  });

  /* ------------------------------ satış raporu --------------------------- */

  router.get('/admin/rapor', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const today = isoDay(new Date());
    const monthAgo = isoDay(new Date(Date.now() - 29 * 86400000));
    let from = parseDateParam(str(ctx.query.get('from')), monthAgo);
    let to = parseDateParam(str(ctx.query.get('to')), today);
    if (from > to) [from, to] = [to, from];

    const report = buildRangeReport(from, to);
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Satış Raporu',
        active: 'dashboard',
        badges: adminBadges(),
        body: reportView(ctx, { from, to, ...report }),
      })
    );
  });

  /* -------------------------------- stok ---------------------------------- */

  router.get('/admin/stok', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const search = str(ctx.query.get('q'));
    const onlyLow = bool(ctx.query.get('low'));
    const threshold = Number(ctx.settings.low_stock_threshold) || 3;
    const variants = listStockVariants({ search, onlyLow, threshold });

    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Stok',
        active: 'stock',
        badges: adminBadges(),
        body: stockView(ctx, { variants, search, onlyLow, threshold }),
      })
    );
  });

  router.post('/admin/stok', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;

    let changed = 0;
    for (const key of Object.keys(ctx.body)) {
      const match = key.match(/^stock_(\d+)$/);
      if (!match) continue;
      const variantId = Number(match[1]);
      const nextStock = Math.max(0, Math.round(num(ctx.body[key], -1)));
      if (nextStock < 0) continue;
      const current = db.prepare('SELECT stock FROM variants WHERE id = ?').get(variantId);
      if (!current || current.stock === nextStock) continue;
      adjustStock(variantId, nextStock - current.stock, {
        reason: 'manual',
        adminId: ctx.admin.id,
        note: 'Panelden manuel stok güncellemesi',
      });
      changed++;
    }

    ctx.session.flash(changed ? `${changed} varyantta stok güncellendi.` : 'Değişiklik bulunamadı.');
    const qs = new URLSearchParams();
    if (str(ctx.body.q)) qs.set('q', str(ctx.body.q));
    if (bool(ctx.body.low)) qs.set('low', '1');
    redirect(ctx.res, `/admin/stok${qs.toString() ? '?' + qs.toString() : ''}`);
  });

  router.get('/admin/stok/:variantId', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const variantId = Number(ctx.params.variantId);
    const variant = db
      .prepare(
        `SELECT v.*, p.title, p.color FROM variants v JOIN products p ON p.id = v.product_id WHERE v.id = ?`
      )
      .get(variantId);
    if (!variant) return ctx.notFound();

    const movements = stockMovements(variantId, 30).map((m) => ({
      ...m,
      order_number: m.order_id ? db.prepare('SELECT number FROM orders WHERE id = ?').get(m.order_id)?.number || '' : '',
    }));

    if (ctx.wantsJson()) return sendJson(ctx.res, { ok: true, variant, movements });

    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: `${variant.title} · Stok Geçmişi`,
        active: 'stock',
        badges: adminBadges(),
        body: stockHistoryView(ctx, { variant, movements }),
      })
    );
  });
}
