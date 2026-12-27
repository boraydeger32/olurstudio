import crypto from 'node:crypto';
import { db, getSetting, setSetting } from '../db.js';
import { hashPassword, verifyPassword } from '../lib/auth.js';
import { sendHtml, redirect, str, bool } from '../lib/http.js';
import { sendMail } from '../lib/mailer.js';
import { page } from '../views/layout.js';
import { mergeWishlist, addToCart, getOrderByNumber, setOrderStatus } from '../models.js';
import {
  loginView,
  registerView,
  forgotView,
  resetInvalidView,
  resetFormView,
  accountShell,
  dashboardView,
  ordersListView,
  orderDetailView,
  addressesView,
  profileView,
} from '../views/account.js';

/**
 * Müşteri üyelik ve hesap rotaları: giriş/kayıt/parola sıfırlama,
 * /hesap paneli (özet, siparişler, adresler, bilgilerim).
 * Sahibi: hesap modülü.
 */

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const RESET_TTL = 60 * 60 * 24; // 24 saat

/* ------------------------------------------------------------------ */
/* yardımcılar                                                         */
/* ------------------------------------------------------------------ */

/** Açık yönlendirmeyi önlemek için `next` parametresini siteye özgü yola indirger. */
function safeNext(value, fallback = '/hesap') {
  const v = str(value);
  if (v.startsWith('/') && !v.startsWith('//')) return v;
  return fallback;
}

function getResetSecret() {
  let secret = getSetting('reset_secret', '');
  if (!secret) {
    secret = crypto.randomBytes(32).toString('hex');
    setSetting('reset_secret', secret);
  }
  return secret;
}

function makeResetToken(email, exp) {
  return crypto.createHmac('sha256', getResetSecret()).update(`${email}|${exp}`).digest('hex');
}

function verifyResetToken(email, exp, token) {
  const expNum = Number(exp);
  if (!email || !token || !Number.isFinite(expNum)) return false;
  if (expNum < Math.floor(Date.now() / 1000)) return false;
  const expected = makeResetToken(email, expNum);
  const a = Buffer.from(expected);
  const b = Buffer.from(String(token));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function absoluteUrl(ctx, pathWithQuery) {
  const base = ctx.settings.site_url?.replace(/\/$/, '') || `http://${ctx.req.headers.host}`;
  return `${base}${pathWithQuery}`;
}

function findCustomerByEmail(email) {
  return db.prepare('SELECT * FROM customers WHERE LOWER(email) = LOWER(?)').get(email) || null;
}

/* ------------------------------------------------------------------ */
/* rotalar                                                              */
/* ------------------------------------------------------------------ */

export function registerAccountRoutes(router) {
  /* ------------------------------- giriş -------------------------------- */

  router.get('/giris', (ctx) => {
    const next = safeNext(ctx.query.get('next'), '/hesap');
    if (ctx.customer) return redirect(ctx.res, next);
    sendHtml(ctx.res, page({ ctx, title: 'Giriş Yap', showNewsletter: false, body: loginView(ctx, { next }) }));
  });

  router.post('/giris', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const email = str(ctx.body.email).toLowerCase();
    const password = str(ctx.body.password);
    const next = safeNext(ctx.body.next, '/hesap');

    const row = findCustomerByEmail(email);
    if (!row || !verifyPassword(password, row.password_hash)) {
      return sendHtml(
        ctx.res,
        page({
          ctx,
          title: 'Giriş Yap',
          showNewsletter: false,
          body: loginView(ctx, { email, next, error: 'E-posta veya parola hatalı.' }),
        }),
        401
      );
    }

    db.prepare("UPDATE customers SET last_login = datetime('now') WHERE id = ?").run(row.id);
    ctx.session.set('customer_id', row.id);
    mergeWishlist(`s:${ctx.session.id}`, `c:${row.id}`);
    redirect(ctx.res, next);
  });

  /* ------------------------------- kayıt --------------------------------- */

  router.get('/kayit', (ctx) => {
    const next = safeNext(ctx.query.get('next'), '/hesap');
    if (ctx.customer) return redirect(ctx.res, next);
    sendHtml(ctx.res, page({ ctx, title: 'Hesap Oluştur', showNewsletter: false, body: registerView(ctx, { next }) }));
  });

  router.post('/kayit', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const next = safeNext(ctx.body.next, '/hesap');
    const fields = {
      name: str(ctx.body.name),
      phone: str(ctx.body.phone),
      email: str(ctx.body.email).toLowerCase(),
      accepts_marketing: bool(ctx.body.accepts_marketing),
    };
    const password = str(ctx.body.password);
    const password2 = str(ctx.body.password2);
    const kvkk = bool(ctx.body.kvkk_accepted);

    const fail = (error, status = 400) =>
      sendHtml(
        ctx.res,
        page({ ctx, title: 'Hesap Oluştur', showNewsletter: false, body: registerView(ctx, { fields, next, error }) }),
        status
      );

    if (!fields.name) return fail('Ad soyad gerekli.');
    if (!EMAIL_RE.test(fields.email)) return fail('Geçerli bir e-posta adresi girin.');
    if (password.length < 8) return fail('Parola en az 8 karakter olmalı.');
    if (password !== password2) return fail('Parolalar eşleşmiyor.');
    if (!kvkk) return fail('KVKK aydınlatma metnini onaylamanız gerekiyor.');

    if (findCustomerByEmail(fields.email)) {
      return fail('Bu e-posta adresiyle zaten bir hesap var. Giriş yapmayı deneyin.', 409);
    }

    const result = db
      .prepare('INSERT INTO customers (email, name, phone, password_hash, accepts_marketing) VALUES (?, ?, ?, ?, ?)')
      .run(fields.email, fields.name, fields.phone, hashPassword(password), fields.accepts_marketing ? 1 : 0);

    const id = Number(result.lastInsertRowid);
    ctx.session.set('customer_id', id);
    mergeWishlist(`s:${ctx.session.id}`, `c:${id}`);
    redirect(ctx.res, next);
  });

  /* ------------------------------- çıkış --------------------------------- */

  router.post('/cikis', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    ctx.session.unset('customer_id');
    redirect(ctx.res, '/');
  });

  /* --------------------------- parola sıfırlama --------------------------- */

  router.get('/sifremi-unuttum', (ctx) => {
    sendHtml(ctx.res, page({ ctx, title: 'Parolamı Unuttum', showNewsletter: false, body: forgotView(ctx) }));
  });

  router.post('/sifremi-unuttum', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const email = str(ctx.body.email).toLowerCase();

    if (!EMAIL_RE.test(email)) {
      return sendHtml(
        ctx.res,
        page({
          ctx,
          title: 'Parolamı Unuttum',
          showNewsletter: false,
          body: forgotView(ctx, { email, error: 'Geçerli bir e-posta adresi girin.' }),
        }),
        400
      );
    }

    const exp = Math.floor(Date.now() / 1000) + RESET_TTL;
    const token = makeResetToken(email, exp);
    const resetPath = `/sifre-sifirla?email=${encodeURIComponent(email)}&exp=${exp}&token=${token}`;

    const customer = findCustomerByEmail(email);
    if (customer) {
      sendMail({
        to: email,
        subject: `${ctx.settings.site_name} · Parola sıfırlama`,
        body:
          `Merhaba ${customer.name || ''},\n\n` +
          `Parolanızı sıfırlamak için aşağıdaki bağlantıya tıklayın (24 saat geçerlidir):\n` +
          `${absoluteUrl(ctx, resetPath)}\n\n` +
          `Bu talebi siz yapmadıysanız bu e-postayı yok sayabilirsiniz.\n\n${ctx.settings.site_name}`,
        template: 'password_reset',
      });
    }

    const devLink = !ctx.settings.smtp_host ? resetPath : '';
    sendHtml(
      ctx.res,
      page({ ctx, title: 'Bağlantı Gönderildi', showNewsletter: false, body: forgotView(ctx, { sent: true, email, devLink }) })
    );
  });

  router.get('/sifre-sifirla', (ctx) => {
    const email = str(ctx.query.get('email'));
    const exp = str(ctx.query.get('exp'));
    const token = str(ctx.query.get('token'));

    if (!verifyResetToken(email, exp, token)) {
      return sendHtml(
        ctx.res,
        page({ ctx, title: 'Bağlantı Geçersiz', showNewsletter: false, body: resetInvalidView() }),
        400
      );
    }
    sendHtml(
      ctx.res,
      page({ ctx, title: 'Yeni Parola Belirle', showNewsletter: false, body: resetFormView(ctx, { email, exp, token }) })
    );
  });

  router.post('/sifre-sifirla', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const email = str(ctx.body.email);
    const exp = str(ctx.body.exp);
    const token = str(ctx.body.token);

    if (!verifyResetToken(email, exp, token)) {
      return sendHtml(
        ctx.res,
        page({ ctx, title: 'Bağlantı Geçersiz', showNewsletter: false, body: resetInvalidView() }),
        400
      );
    }

    const password = str(ctx.body.password);
    const password2 = str(ctx.body.password2);
    const fail = (error) =>
      sendHtml(
        ctx.res,
        page({
          ctx,
          title: 'Yeni Parola Belirle',
          showNewsletter: false,
          body: resetFormView(ctx, { email, exp, token, error }),
        }),
        400
      );

    if (password.length < 8) return fail('Parola en az 8 karakter olmalı.');
    if (password !== password2) return fail('Parolalar eşleşmiyor.');

    const customer = findCustomerByEmail(email);
    if (!customer) {
      return sendHtml(
        ctx.res,
        page({ ctx, title: 'Bağlantı Geçersiz', showNewsletter: false, body: resetInvalidView() }),
        400
      );
    }

    db.prepare('UPDATE customers SET password_hash = ? WHERE id = ?').run(hashPassword(password), customer.id);
    ctx.session.flash('Parolanız güncellendi. Şimdi giriş yapabilirsiniz.');
    redirect(ctx.res, '/giris');
  });

  /* -------------------------------- /hesap -------------------------------- */

  router.get('/hesap', (ctx) => {
    if (!ctx.requireCustomer()) return;
    const id = ctx.customer.id;
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);

    const stats = {
      totalOrders: db.prepare('SELECT COUNT(*) AS n FROM orders WHERE customer_id = ?').get(id).n,
      pendingOrders: db.prepare("SELECT COUNT(*) AS n FROM orders WHERE customer_id = ? AND status = 'pending'").get(id).n,
      favoriteCount: ctx.wishlistIds.length,
    };
    const recentOrders = db
      .prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC LIMIT 3')
      .all(id);
    const defaultAddress = db
      .prepare('SELECT * FROM addresses WHERE customer_id = ? AND is_default = 1 LIMIT 1')
      .get(id);

    sendHtml(
      ctx.res,
      page({
        ctx,
        title: 'Hesabım',
        showNewsletter: false,
        body: accountShell(ctx, 'ozet', dashboardView(ctx, { customer, stats, recentOrders, defaultAddress })),
      })
    );
  });

  /* ------------------------------ siparişler ------------------------------ */

  router.get('/hesap/siparisler', (ctx) => {
    if (!ctx.requireCustomer()) return;
    const id = ctx.customer.id;
    const pageSize = 10;
    const current = Math.max(1, Number(ctx.query.get('page')) || 1);
    const total = db.prepare('SELECT COUNT(*) AS n FROM orders WHERE customer_id = ?').get(id).n;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const orders = db
      .prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC LIMIT ? OFFSET ?')
      .all(id, pageSize, (current - 1) * pageSize);

    sendHtml(
      ctx.res,
      page({
        ctx,
        title: 'Siparişlerim',
        showNewsletter: false,
        body: accountShell(ctx, 'siparisler', ordersListView(ctx, { orders, page: current, totalPages }), {
          title: 'Siparişlerim',
          trail: [{ label: 'Siparişlerim' }],
        }),
      })
    );
  });

  router.get('/hesap/siparisler/:number', (ctx) => {
    if (!ctx.requireCustomer()) return;
    const order = getOrderByNumber(ctx.params.number);
    if (!order || order.customer_id !== ctx.customer.id) return ctx.notFound();

    sendHtml(
      ctx.res,
      page({
        ctx,
        title: `Sipariş ${order.number}`,
        showNewsletter: false,
        body: accountShell(ctx, 'siparisler', orderDetailView(ctx, { order }), {
          title: `Sipariş ${order.number}`,
          trail: [{ label: 'Siparişlerim', href: '/hesap/siparisler' }, { label: order.number }],
        }),
      })
    );
  });

  router.post('/hesap/siparisler/:number/tekrar-siparis', (ctx) => {
    if (!ctx.requireCustomer()) return;
    if (!ctx.verifyCsrf()) return;
    const order = getOrderByNumber(ctx.params.number);
    if (!order || order.customer_id !== ctx.customer.id) return ctx.notFound();

    let capped = false;
    let missing = false;
    for (const item of order.items) {
      if (!item.variant_id) {
        missing = true;
        continue;
      }
      const result = addToCart(ctx.session, item.variant_id, item.qty);
      if (!result.ok) missing = true;
      else if (result.capped) capped = true;
    }
    ctx.refreshCart();

    if (missing) ctx.session.flash('Bazı ürünler artık mevcut değil, sepete eklenemedi.', 'error');
    else if (capped) ctx.session.flash('Sepete eklendi, ancak bazı bedenlerde stok sınırlı.', 'error');
    else ctx.session.flash('Ürünler sepetinize eklendi.');
    redirect(ctx.res, '/sepet');
  });

  router.post('/hesap/siparisler/:number/iptal', (ctx) => {
    if (!ctx.requireCustomer()) return;
    if (!ctx.verifyCsrf()) return;
    const order = getOrderByNumber(ctx.params.number);
    if (!order || order.customer_id !== ctx.customer.id) return ctx.notFound();

    if (order.status !== 'pending') {
      ctx.session.flash('Bu sipariş artık iptal edilemiyor.', 'error');
    } else {
      setOrderStatus(order.id, 'cancelled', { actor: 'müşteri' });
      ctx.session.flash('Siparişiniz iptal edildi.');
    }
    redirect(ctx.res, `/hesap/siparisler/${order.number}`);
  });

  /* ------------------------------- adresler -------------------------------- */

  router.get('/hesap/adresler', (ctx) => {
    if (!ctx.requireCustomer()) return;
    const id = ctx.customer.id;
    const addresses = db
      .prepare('SELECT * FROM addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC')
      .all(id);

    const editRaw = str(ctx.query.get('edit'));
    let editingId = null;
    if (editRaw) {
      const found = addresses.find((a) => String(a.id) === editRaw);
      if (found) editingId = found.id;
    }

    sendHtml(
      ctx.res,
      page({
        ctx,
        title: 'Adreslerim',
        showNewsletter: false,
        body: accountShell(ctx, 'adresler', addressesView(ctx, { addresses, editingId }), {
          title: 'Adreslerim',
          trail: [{ label: 'Adreslerim' }],
        }),
      })
    );
  });

  function readAddressFields(body) {
    return {
      title: str(body.title) || 'Adresim',
      name: str(body.name),
      phone: str(body.phone),
      address: str(body.address),
      district: str(body.district),
      city: str(body.city),
      zip: str(body.zip),
      is_default: bool(body.is_default),
    };
  }

  function addressError(fields) {
    if (!fields.name) return 'Ad soyad gerekli.';
    if (!fields.phone) return 'Telefon gerekli.';
    if (!fields.address) return 'Adres gerekli.';
    if (!fields.district) return 'İlçe gerekli.';
    if (!fields.city) return 'İl seçin.';
    return '';
  }

  router.post('/hesap/adresler', (ctx) => {
    if (!ctx.requireCustomer()) return;
    if (!ctx.verifyCsrf()) return;
    const id = ctx.customer.id;
    const fields = readAddressFields(ctx.body);
    const error = addressError(fields);

    if (error) {
      const addresses = db
        .prepare('SELECT * FROM addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC')
        .all(id);
      return sendHtml(
        ctx.res,
        page({
          ctx,
          title: 'Adreslerim',
          showNewsletter: false,
          body: accountShell(ctx, 'adresler', addressesView(ctx, { addresses, editingId: 'new', error }), {
            title: 'Adreslerim',
            trail: [{ label: 'Adreslerim' }],
          }),
        }),
        400
      );
    }

    const isFirst = db.prepare('SELECT COUNT(*) AS n FROM addresses WHERE customer_id = ?').get(id).n === 0;
    const makeDefault = fields.is_default || isFirst;
    if (makeDefault) db.prepare('UPDATE addresses SET is_default = 0 WHERE customer_id = ?').run(id);

    db.prepare(
      `INSERT INTO addresses (customer_id, title, name, phone, address, district, city, zip, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, fields.title, fields.name, fields.phone, fields.address, fields.district, fields.city, fields.zip, makeDefault ? 1 : 0);

    ctx.session.flash('Adres eklendi.');
    redirect(ctx.res, '/hesap/adresler');
  });

  router.post('/hesap/adresler/:id', (ctx) => {
    if (!ctx.requireCustomer()) return;
    if (!ctx.verifyCsrf()) return;
    const id = ctx.customer.id;
    const addressId = Number(ctx.params.id);
    const existing = db.prepare('SELECT * FROM addresses WHERE id = ?').get(addressId);
    if (!existing || existing.customer_id !== id) return ctx.notFound();

    const fields = readAddressFields(ctx.body);
    const error = addressError(fields);

    if (error) {
      const addresses = db
        .prepare('SELECT * FROM addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC')
        .all(id);
      return sendHtml(
        ctx.res,
        page({
          ctx,
          title: 'Adreslerim',
          showNewsletter: false,
          body: accountShell(
            ctx,
            'adresler',
            addressesView(ctx, { addresses: addresses.map((a) => (a.id === addressId ? { ...a, ...fields } : a)), editingId: addressId, error }),
            { title: 'Adreslerim', trail: [{ label: 'Adreslerim' }] }
          ),
        }),
        400
      );
    }

    if (fields.is_default) db.prepare('UPDATE addresses SET is_default = 0 WHERE customer_id = ?').run(id);

    db.prepare(
      `UPDATE addresses SET title = ?, name = ?, phone = ?, address = ?, district = ?, city = ?, zip = ?, is_default = ?
       WHERE id = ?`
    ).run(
      fields.title,
      fields.name,
      fields.phone,
      fields.address,
      fields.district,
      fields.city,
      fields.zip,
      fields.is_default ? 1 : existing.is_default,
      addressId
    );

    ctx.session.flash('Adres güncellendi.');
    redirect(ctx.res, '/hesap/adresler');
  });

  router.post('/hesap/adresler/:id/sil', (ctx) => {
    if (!ctx.requireCustomer()) return;
    if (!ctx.verifyCsrf()) return;
    const id = ctx.customer.id;
    const addressId = Number(ctx.params.id);
    const existing = db.prepare('SELECT * FROM addresses WHERE id = ?').get(addressId);
    if (!existing || existing.customer_id !== id) return ctx.notFound();

    db.prepare('DELETE FROM addresses WHERE id = ?').run(addressId);

    if (existing.is_default) {
      const next = db.prepare('SELECT id FROM addresses WHERE customer_id = ? ORDER BY id DESC LIMIT 1').get(id);
      if (next) db.prepare('UPDATE addresses SET is_default = 1 WHERE id = ?').run(next.id);
    }

    ctx.session.flash('Adres silindi.');
    redirect(ctx.res, '/hesap/adresler');
  });

  /* ------------------------------- bilgilerim ------------------------------ */

  router.get('/hesap/bilgilerim', (ctx) => {
    if (!ctx.requireCustomer()) return;
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(ctx.customer.id);
    sendHtml(
      ctx.res,
      page({
        ctx,
        title: 'Bilgilerim',
        showNewsletter: false,
        body: accountShell(ctx, 'bilgilerim', profileView(ctx, { customer }), {
          title: 'Bilgilerim',
          trail: [{ label: 'Bilgilerim' }],
        }),
      })
    );
  });

  router.post('/hesap/bilgilerim', (ctx) => {
    if (!ctx.requireCustomer()) return;
    if (!ctx.verifyCsrf()) return;
    const id = ctx.customer.id;
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    const formType = str(ctx.body.form);

    const render = (opts, status = 400) =>
      sendHtml(
        ctx.res,
        page({
          ctx,
          title: 'Bilgilerim',
          showNewsletter: false,
          body: accountShell(ctx, 'bilgilerim', profileView(ctx, { customer, ...opts }), {
            title: 'Bilgilerim',
            trail: [{ label: 'Bilgilerim' }],
          }),
        }),
        status
      );

    if (formType === 'password') {
      const current = str(ctx.body.current_password);
      const next = str(ctx.body.new_password);
      const next2 = str(ctx.body.new_password2);

      if (!verifyPassword(current, customer.password_hash)) return render({ passwordError: 'Mevcut parola hatalı.' });
      if (next.length < 8) return render({ passwordError: 'Yeni parola en az 8 karakter olmalı.' });
      if (next !== next2) return render({ passwordError: 'Yeni parolalar eşleşmiyor.' });

      db.prepare('UPDATE customers SET password_hash = ? WHERE id = ?').run(hashPassword(next), id);
      ctx.session.flash('Parolanız değiştirildi.');
      return redirect(ctx.res, '/hesap/bilgilerim');
    }

    const name = str(ctx.body.name);
    const phone = str(ctx.body.phone);
    const email = str(ctx.body.email).toLowerCase();
    const marketing = bool(ctx.body.accepts_marketing);

    if (!name) return render({ profileError: 'Ad soyad gerekli.' });
    if (!EMAIL_RE.test(email)) return render({ profileError: 'Geçerli bir e-posta adresi girin.' });

    const conflict = db.prepare('SELECT id FROM customers WHERE LOWER(email) = LOWER(?) AND id <> ?').get(email, id);
    if (conflict) return render({ profileError: 'Bu e-posta başka bir hesapta kullanılıyor.' }, 409);

    db.prepare('UPDATE customers SET name = ?, phone = ?, email = ?, accepts_marketing = ? WHERE id = ?').run(
      name,
      phone,
      email,
      marketing ? 1 : 0,
      id
    );
    ctx.session.flash('Bilgileriniz güncellendi.');
    redirect(ctx.res, '/hesap/bilgilerim');
  });
}
