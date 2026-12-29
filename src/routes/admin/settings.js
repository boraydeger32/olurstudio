import { db, allSettings, setSetting, DEFAULT_SETTINGS, logAdmin } from '../../db.js';
import { listShippingMethods, listPages } from '../../models.js';
import { hashPassword, verifyPassword } from '../../lib/auth.js';
import { saveUpload } from '../../lib/uploads.js';
import { sendHtml, redirect, str, num, bool } from '../../lib/http.js';
import { slugify } from '../../lib/html.js';
import { adminPage } from '../../views/admin/shell.js';
import { helpView } from '../../views/admin/help.js';
import {
  settingsView,
  pageListView,
  pageFormView,
  customerListView,
  customerDetailView,
  shippingView,
  emailQueueView,
} from '../../views/admin/settings.js';

/** Birden fazla modülün kullandığı benzersiz slug üretici. */
export function uniqueSlug(table, desired, excludeId = null) {
  const base = slugify(desired) || 'kayit';
  let slug = base;
  let i = 2;
  const stmt = db.prepare(
    excludeId ? `SELECT id FROM ${table} WHERE slug = ? AND id <> ?` : `SELECT id FROM ${table} WHERE slug = ?`
  );
  while (excludeId ? stmt.get(slug, excludeId) : stmt.get(slug)) slug = `${base}-${i++}`;
  return slug;
}

/** Kenar çubuğundaki sayaçlar. */
export function adminBadges() {
  return {
    orders: db.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'pending'").get().n,
    reviews: db.prepare("SELECT COUNT(*) AS n FROM reviews WHERE status = 'pending'").get().n,
  };
}

export function registerAdminSettingsRoutes(router) {
  /* -------------------------------- ayarlar ----------------------------- */

  router.get('/admin/ayarlar', (ctx) => {
    if (!ctx.requireAdmin()) return;
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Ayarlar',
        active: 'settings',
        badges: adminBadges(),
        body: settingsView(ctx, { settings: allSettings() }),
      })
    );
  });

  router.post('/admin/ayarlar', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;

    const booleans = [
      'announcement_active',
      'reviews_enabled',
      'reviews_auto_approve',
      'wishlist_enabled',
      'payment_test_mode',
      'enable_card_payment',
      'enable_bank_transfer',
      'enable_cod',
      'smtp_secure',
      'cookie_notice_active',
    ];

    const heroUpload = saveUpload([].concat(ctx.files.hero_file ?? [])[0]);
    if (heroUpload) setSetting('seo_default_image', heroUpload);

    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (booleans.includes(key)) continue;
      if (key in ctx.body) setSetting(key, str(ctx.body[key]));
    }
    for (const key of booleans) setSetting(key, bool(ctx.body[key]) ? '1' : '0');

    logAdmin({ adminId: ctx.admin.id, actor: ctx.admin.email, action: 'settings.update', entity: 'settings' });
    ctx.session.flash('Ayarlar kaydedildi.');
    redirect(ctx.res, '/admin/ayarlar');
  });

  router.post('/admin/parola', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const row = db.prepare('SELECT * FROM admins WHERE id = ?').get(ctx.admin.id);
    const next = str(ctx.body.next);
    if (!verifyPassword(str(ctx.body.current), row.password_hash)) {
      ctx.session.flash('Mevcut parola hatalı.', 'error');
    } else if (next.length < 8) {
      ctx.session.flash('Yeni parola en az 8 karakter olmalı.', 'error');
    } else if (next !== str(ctx.body.next2)) {
      ctx.session.flash('Yeni parolalar eşleşmiyor.', 'error');
    } else {
      db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(hashPassword(next), row.id);
      ctx.session.flash('Parola güncellendi.');
    }
    redirect(ctx.res, '/admin/ayarlar');
  });

  /* -------------------------------- sayfalar ---------------------------- */

  router.get('/admin/sayfalar', (ctx) => {
    if (!ctx.requireAdmin()) return;
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Sayfalar',
        active: 'pages',
        badges: adminBadges(),
        body: pageListView(ctx, { pages: listPages() }),
      })
    );
  });

  router.get('/admin/sayfalar/yeni', (ctx) => {
    if (!ctx.requireAdmin()) return;
    sendHtml(
      ctx.res,
      adminPage({ ctx, title: 'Yeni Sayfa', active: 'pages', badges: adminBadges(), body: pageFormView(ctx, {}) })
    );
  });

  router.post('/admin/sayfalar/yeni', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const title = str(ctx.body.title);
    if (!title) {
      ctx.session.flash('Başlık zorunlu.', 'error');
      return redirect(ctx.res, '/admin/sayfalar/yeni');
    }
    const result = db
      .prepare(
        'INSERT INTO pages (slug, title, body, seo_title, seo_description, position, in_footer) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        uniqueSlug('pages', str(ctx.body.slug) || title),
        title,
        str(ctx.body.body),
        str(ctx.body.seo_title),
        str(ctx.body.seo_description),
        Math.round(num(ctx.body.position, 0)),
        bool(ctx.body.in_footer) ? 1 : 0
      );
    ctx.session.flash('Sayfa oluşturuldu.');
    redirect(ctx.res, `/admin/sayfalar/${Number(result.lastInsertRowid)}`);
  });

  router.get('/admin/sayfalar/:id', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const pageRow = db.prepare('SELECT * FROM pages WHERE id = ?').get(Number(ctx.params.id));
    if (!pageRow) return ctx.notFound();
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: pageRow.title,
        active: 'pages',
        badges: adminBadges(),
        body: pageFormView(ctx, { pageRow }),
      })
    );
  });

  router.post('/admin/sayfalar/:id', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const id = Number(ctx.params.id);
    const existing = db.prepare('SELECT * FROM pages WHERE id = ?').get(id);
    if (!existing) return ctx.notFound();
    const title = str(ctx.body.title) || existing.title;
    db.prepare(
      'UPDATE pages SET slug = ?, title = ?, body = ?, seo_title = ?, seo_description = ?, position = ?, in_footer = ? WHERE id = ?'
    ).run(
      uniqueSlug('pages', str(ctx.body.slug) || title, id),
      title,
      str(ctx.body.body),
      str(ctx.body.seo_title),
      str(ctx.body.seo_description),
      Math.round(num(ctx.body.position, 0)),
      bool(ctx.body.in_footer) ? 1 : 0,
      id
    );
    ctx.session.flash('Sayfa güncellendi.');
    redirect(ctx.res, `/admin/sayfalar/${id}`);
  });

  router.post('/admin/sayfalar/:id/sil', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    db.prepare('DELETE FROM pages WHERE id = ?').run(Number(ctx.params.id));
    ctx.session.flash('Sayfa silindi.');
    redirect(ctx.res, '/admin/sayfalar');
  });

  /* ------------------------------- müşteriler --------------------------- */

  router.get('/admin/musteriler', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const search = str(ctx.query.get('q'));
    const where = search ? 'WHERE c.name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?' : '';
    const params = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : [];
    const customers = db
      .prepare(
        `SELECT c.*,
           (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id) AS order_count,
           (SELECT COALESCE(SUM(o.total), 0) FROM orders o
             WHERE o.customer_id = c.id AND o.status NOT IN ('cancelled','refunded')) AS spent
         FROM customers c ${where} ORDER BY c.id DESC LIMIT 500`
      )
      .all(...params);
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Müşteriler',
        active: 'customers',
        badges: adminBadges(),
        body: customerListView(ctx, { customers, search }),
      })
    );
  });

  router.get('/admin/musteriler.csv', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const rows = db.prepare('SELECT name, email, phone, accepts_marketing, created_at FROM customers ORDER BY id DESC').all();
    const csv = [
      'ad,eposta,telefon,bulten,kayit',
      ...rows.map((r) => `"${r.name}","${r.email}","${r.phone}",${r.accepts_marketing ? 'evet' : 'hayir'},${r.created_at}`),
    ].join('\n');
    ctx.res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="musteriler.csv"',
    });
    ctx.res.end('﻿' + csv);
  });

  router.get('/admin/musteriler/:id', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(ctx.params.id));
    if (!customer) return ctx.notFound();
    const orders = db.prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC').all(customer.id);
    const addresses = db.prepare('SELECT * FROM addresses WHERE customer_id = ? ORDER BY is_default DESC, id').all(customer.id);
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: customer.name || customer.email,
        active: 'customers',
        badges: adminBadges(),
        body: customerDetailView(ctx, { customer, orders, addresses }),
      })
    );
  });

  router.post('/admin/musteriler/:id', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    db.prepare('UPDATE customers SET note = ?, accepts_marketing = ? WHERE id = ?').run(
      str(ctx.body.note),
      bool(ctx.body.accepts_marketing) ? 1 : 0,
      Number(ctx.params.id)
    );
    ctx.session.flash('Müşteri güncellendi.');
    redirect(ctx.res, `/admin/musteriler/${ctx.params.id}`);
  });

  /* --------------------------------- kargo ------------------------------ */

  router.get('/admin/kargo', (ctx) => {
    if (!ctx.requireAdmin()) return;
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Kargo',
        active: 'shipping',
        badges: adminBadges(),
        body: shippingView(ctx, { methods: listShippingMethods({ onlyActive: false }) }),
      })
    );
  });

  router.post('/admin/kargo', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const update = db.prepare(
      'UPDATE shipping_methods SET name = ?, description = ?, price = ?, free_threshold = ?, eta = ?, position = ?, is_active = ? WHERE id = ?'
    );
    for (const key of Object.keys(ctx.body)) {
      const match = key.match(/^id_(\d+)$/);
      if (!match) continue;
      const id = Number(match[1]);
      update.run(
        str(ctx.body[`name_${id}`]),
        str(ctx.body[`description_${id}`]),
        num(ctx.body[`price_${id}`], 0),
        num(ctx.body[`free_${id}`], 0),
        str(ctx.body[`eta_${id}`]),
        Math.round(num(ctx.body[`position_${id}`], 0)),
        bool(ctx.body[`active_${id}`]) ? 1 : 0,
        id
      );
    }
    ctx.session.flash('Kargo yöntemleri güncellendi.');
    redirect(ctx.res, '/admin/kargo');
  });

  router.post('/admin/kargo/yeni', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const name = str(ctx.body.name);
    if (name) {
      db.prepare('INSERT INTO shipping_methods (name, price, free_threshold, position) VALUES (?, ?, ?, ?)').run(
        name,
        num(ctx.body.price, 0),
        num(ctx.body.free_threshold, 0),
        99
      );
      ctx.session.flash('Kargo yöntemi eklendi.');
    }
    redirect(ctx.res, '/admin/kargo');
  });

  router.post('/admin/kargo/:id/sil', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    db.prepare('DELETE FROM shipping_methods WHERE id = ?').run(Number(ctx.params.id));
    ctx.session.flash('Kargo yöntemi silindi.');
    redirect(ctx.res, '/admin/kargo');
  });

  /* ------------------------------- e-posta ------------------------------ */

  router.get('/admin/eposta', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const emails = db.prepare('SELECT * FROM email_outbox ORDER BY id DESC LIMIT 200').all();
    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Giden E-postalar',
        active: 'email',
        badges: adminBadges(),
        body: emailQueueView(ctx, { emails }),
      })
    );
  });

  /* -------------------------------- yardım ------------------------------ */

  router.get('/admin/yardim', (ctx) => {
    if (!ctx.requireAdmin()) return;
    sendHtml(
      ctx.res,
      adminPage({ ctx, title: 'Yardım', active: 'help', badges: adminBadges(), body: helpView(ctx) })
    );
  });
}
