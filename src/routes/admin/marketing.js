import { db } from '../../db.js';
import { setReviewStatus, recalcRating, listHomeSections } from '../../models.js';
import { sendHtml, redirect, str, num, bool } from '../../lib/http.js';
import { adminPage } from '../../views/admin/shell.js';
import { adminBadges } from './settings.js';
import { couponListView, couponFormView, reviewListView, subscriberListView, homeSectionsView } from '../../views/admin/marketing.js';

/** Yönetim paneli kupon/yorum/bülten/ana sayfa yönetimi. */

/* -------------------------------- kuponlar ------------------------------- */

function listCouponsWithStats() {
  return db
    .prepare(
      `SELECT c.*, (SELECT COALESCE(SUM(amount), 0) FROM coupon_uses WHERE coupon_id = c.id) AS total_discount
       FROM coupons c ORDER BY c.created_at DESC, c.id DESC`
    )
    .all();
}

function uniqueCouponCode(desired, excludeId = null) {
  const base = String(desired || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'KUPON';
  let code = base;
  let i = 2;
  const stmt = db.prepare(
    excludeId ? 'SELECT id FROM coupons WHERE code = ? AND id <> ?' : 'SELECT id FROM coupons WHERE code = ?'
  );
  while (excludeId ? stmt.get(code, excludeId) : stmt.get(code)) code = `${base}${i++}`;
  return code;
}

/** 'YYYY-MM-DDTHH:MM' (datetime-local) -> 'YYYY-MM-DD HH:MM:SS' */
function toDbDateTime(value) {
  const v = str(value);
  if (!v) return null;
  return `${v.replace('T', ' ')}:00`.slice(0, 19);
}

/* ---------------------------- ana sayfa bölümleri ------------------------ */

function linesToArray(value) {
  return str(value)
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

function buildSectionConfig(type, id, body) {
  const f = (name) => str(body[`${name}_${id}`]);
  switch (type) {
    case 'hero':
      return {
        slides: linesToArray(body[`slides_${id}`]).map((image) => ({ image })),
        eyebrow: f('eyebrow'),
        cta_text: f('cta_text'),
        cta_link: f('cta_link'),
        cta2_text: f('cta2_text'),
        cta2_link: f('cta2_link'),
      };
    case 'shelf':
    case 'grid':
      return {
        source: f('source') || 'featured',
        collection: f('collection'),
        limit: Math.round(num(body[`limit_${id}`], 12)) || 12,
        link: f('link'),
        link_text: f('link_text'),
      };
    case 'tiles':
      return {
        collections: f('collections')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
    case 'editorial':
      return {
        image: f('image'),
        eyebrow: f('eyebrow'),
        cta_text: f('cta_text'),
        cta_link: f('cta_link'),
        reverse: bool(body[`reverse_${id}`]),
      };
    case 'banner':
      return { image: f('image'), eyebrow: f('eyebrow'), cta_text: f('cta_text'), cta_link: f('cta_link') };
    case 'instagram':
      return { images: linesToArray(body[`images_${id}`]), handle: f('handle'), link: f('link') };
    default:
      return {};
  }
}

export function registerAdminMarketingRoutes(router) {
  /* -------------------------------- kuponlar ----------------------------- */

  router.get('/admin/kuponlar', (ctx) => {
    if (!ctx.requireAdmin()) return;
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Kuponlar',
        active: 'coupons',
        badges: adminBadges(),
        body: couponListView(ctx, { coupons: listCouponsWithStats() }),
      })
    );
  });

  router.get('/admin/kuponlar/yeni', (ctx) => {
    if (!ctx.requireAdmin()) return;
    sendHtml(
      ctx.res,
      adminPage({ ctx, title: 'Yeni Kupon', active: 'coupons', badges: adminBadges(), body: couponFormView(ctx, {}) })
    );
  });

  router.post('/admin/kuponlar/yeni', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const code = uniqueCouponCode(str(ctx.body.code) || 'KUPON');
    const result = db
      .prepare(
        `INSERT INTO coupons
           (code, description, type, value, min_subtotal, starts_at, ends_at, usage_limit, per_customer_limit, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        str(ctx.body.description),
        str(ctx.body.type) || 'percent',
        num(ctx.body.value, 0),
        num(ctx.body.min_subtotal, 0),
        toDbDateTime(ctx.body.starts_at),
        toDbDateTime(ctx.body.ends_at),
        Math.round(num(ctx.body.usage_limit, 0)),
        Math.round(num(ctx.body.per_customer_limit, 0)),
        bool(ctx.body.is_active) ? 1 : 0
      );
    ctx.session.flash('Kupon oluşturuldu.');
    redirect(ctx.res, `/admin/kuponlar/${Number(result.lastInsertRowid)}`);
  });

  router.get('/admin/kuponlar/:id', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const coupon = db.prepare('SELECT * FROM coupons WHERE id = ?').get(Number(ctx.params.id));
    if (!coupon) return ctx.notFound();
    sendHtml(
      ctx.res,
      adminPage({ ctx, title: coupon.code, active: 'coupons', badges: adminBadges(), body: couponFormView(ctx, { coupon }) })
    );
  });

  router.post('/admin/kuponlar/:id', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const id = Number(ctx.params.id);
    const existing = db.prepare('SELECT * FROM coupons WHERE id = ?').get(id);
    if (!existing) return ctx.notFound();
    const code = uniqueCouponCode(str(ctx.body.code) || existing.code, id);
    db.prepare(
      `UPDATE coupons SET
         code = ?, description = ?, type = ?, value = ?, min_subtotal = ?, starts_at = ?, ends_at = ?,
         usage_limit = ?, per_customer_limit = ?, is_active = ?
       WHERE id = ?`
    ).run(
      code,
      str(ctx.body.description),
      str(ctx.body.type) || 'percent',
      num(ctx.body.value, 0),
      num(ctx.body.min_subtotal, 0),
      toDbDateTime(ctx.body.starts_at),
      toDbDateTime(ctx.body.ends_at),
      Math.round(num(ctx.body.usage_limit, 0)),
      Math.round(num(ctx.body.per_customer_limit, 0)),
      bool(ctx.body.is_active) ? 1 : 0,
      id
    );
    ctx.session.flash('Kupon güncellendi.');
    redirect(ctx.res, `/admin/kuponlar/${id}`);
  });

  router.post('/admin/kuponlar/:id/sil', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    db.prepare('DELETE FROM coupons WHERE id = ?').run(Number(ctx.params.id));
    ctx.session.flash('Kupon silindi.');
    redirect(ctx.res, '/admin/kuponlar');
  });

  /* -------------------------------- yorumlar ------------------------------ */

  router.get('/admin/yorumlar', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const status = str(ctx.query.get('status'));
    const where = status ? 'WHERE r.status = ?' : '';
    const reviews = db
      .prepare(
        `SELECT r.*, p.title AS product_title, p.slug AS product_slug
         FROM reviews r JOIN products p ON p.id = r.product_id
         ${where} ORDER BY r.id DESC LIMIT 300`
      )
      .all(...(status ? [status] : []));
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Yorumlar',
        active: 'reviews',
        badges: adminBadges(),
        body: reviewListView(ctx, { reviews, status }),
      })
    );
  });

  router.post('/admin/yorumlar/:id/durum', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const status = str(ctx.body.status);
    if (['approved', 'rejected', 'pending'].includes(status)) {
      setReviewStatus(Number(ctx.params.id), status);
      ctx.session.flash(status === 'approved' ? 'Yorum onaylandı.' : status === 'rejected' ? 'Yorum reddedildi.' : 'Yorum güncellendi.');
    }
    const referer = ctx.req.headers.referer || '';
    redirect(ctx.res, referer.includes('/admin/yorumlar') ? referer : '/admin/yorumlar');
  });

  router.post('/admin/yorumlar/:id/sil', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const id = Number(ctx.params.id);
    const review = db.prepare('SELECT product_id FROM reviews WHERE id = ?').get(id);
    db.prepare('DELETE FROM reviews WHERE id = ?').run(id);
    if (review) recalcRating(review.product_id);
    ctx.session.flash('Yorum silindi.');
    redirect(ctx.res, '/admin/yorumlar');
  });

  /* ------------------------------- bülten aboneleri ------------------------ */

  router.get('/admin/aboneler', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const subscribers = db.prepare('SELECT * FROM subscribers ORDER BY id DESC').all();
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Bülten',
        active: 'subscribers',
        badges: adminBadges(),
        body: subscriberListView(ctx, { subscribers }),
      })
    );
  });

  router.get('/admin/aboneler.csv', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const rows = db.prepare('SELECT email, source, created_at FROM subscribers ORDER BY id DESC').all();
    const csv = ['eposta,kaynak,tarih', ...rows.map((r) => `"${r.email}","${r.source}",${r.created_at}`)].join('\n');
    ctx.res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="aboneler.csv"',
    });
    ctx.res.end('﻿' + csv);
  });

  router.post('/admin/aboneler/:id/sil', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    db.prepare('DELETE FROM subscribers WHERE id = ?').run(Number(ctx.params.id));
    ctx.session.flash('Abone silindi.');
    redirect(ctx.res, '/admin/aboneler');
  });

  /* ----------------------------- ana sayfa düzeni -------------------------- */

  router.get('/admin/anasayfa', (ctx) => {
    if (!ctx.requireAdmin()) return;
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Ana Sayfa',
        active: 'home',
        badges: adminBadges(),
        body: homeSectionsView(ctx, { sections: listHomeSections({ onlyActive: false }) }),
      })
    );
  });

  router.post('/admin/anasayfa', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const sections = listHomeSections({ onlyActive: false });
    const update = db.prepare(
      'UPDATE home_sections SET title = ?, subtitle = ?, config = ?, position = ?, is_active = ? WHERE id = ?'
    );
    for (const section of sections) {
      const id = section.id;
      const title = str(ctx.body[`title_${id}`]);
      const subtitle = str(ctx.body[`subtitle_${id}`]);
      const position = Math.round(num(ctx.body[`position_${id}`], section.position));
      const isActive = bool(ctx.body[`active_${id}`]) ? 1 : 0;
      const config = buildSectionConfig(section.type, id, ctx.body);
      update.run(title, subtitle, JSON.stringify(config), position, isActive, id);
    }
    ctx.session.flash('Ana sayfa güncellendi.');
    redirect(ctx.res, '/admin/anasayfa');
  });

  router.post('/admin/anasayfa/yeni', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const type = str(ctx.body.type) || 'shelf';
    const maxRow = db.prepare('SELECT COALESCE(MAX(position), -1) AS p FROM home_sections').get();
    db.prepare('INSERT INTO home_sections (type, title, subtitle, config, position, is_active) VALUES (?, ?, ?, ?, ?, 1)').run(
      type,
      '',
      '',
      '{}',
      maxRow.p + 1
    );
    ctx.session.flash('Bölüm eklendi.');
    redirect(ctx.res, '/admin/anasayfa');
  });

  router.post('/admin/anasayfa/:id/sil', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    db.prepare('DELETE FROM home_sections WHERE id = ?').run(Number(ctx.params.id));
    ctx.session.flash('Bölüm silindi.');
    redirect(ctx.res, '/admin/anasayfa');
  });

  /** Bölümü bir sıra yukarı/aşağı taşır (komşu bölümle sıra numarasını takas eder). */
  router.post('/admin/anasayfa/:id/tasi', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;

    const id = Number(ctx.params.id);
    const up = str(ctx.query.get('yon')) !== 'asagi';
    const rows = db.prepare('SELECT id FROM home_sections ORDER BY position, id').all();
    const index = rows.findIndex((r) => r.id === id);
    const target = index + (up ? -1 : 1);

    if (index >= 0 && target >= 0 && target < rows.length) {
      const order = [...rows];
      [order[index], order[target]] = [order[target], order[index]];
      const update = db.prepare('UPDATE home_sections SET position = ? WHERE id = ?');
      order.forEach((row, i) => update.run(i, row.id));
      ctx.session.flash('Bölüm sırası güncellendi.');
    }
    redirect(ctx.res, '/admin/anasayfa');
  });
}
