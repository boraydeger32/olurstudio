import { db } from '../../db.js';
import { hashPassword, verifyPassword } from '../../lib/auth.js';
import { sendHtml, redirect, str } from '../../lib/http.js';
import { html, raw, toString } from '../../lib/html.js';

/**
 * Yönetim paneli giriş/çıkış akışı ve ilk kurulum.
 * Sahibi: çekirdek.
 */

export function adminCount() {
  return db.prepare('SELECT COUNT(*) AS n FROM admins').get().n;
}

function loginView(ctx, { error = '', email = '', firstRun = false, next = '' } = {}) {
  const { settings } = ctx;
  const esc = (value) => toString(html`${value}`);
  return raw(`<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Yönetim Girişi · ${esc(settings.site_name)}</title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/css/admin.css?v=${esc(ctx.adminAssetVersion)}">
</head>
<body>
<div class="login-wrap">
  <form class="login-card" method="post" action="/admin/giris">
    <input type="hidden" name="_csrf" value="${esc(ctx.csrf)}">
    <input type="hidden" name="next" value="${esc(next)}">
    <div class="brand">
      <img src="${esc(settings.logo_image || '/img/brand/logo.png')}" alt="${esc(settings.site_name)}">
    </div>
    <p class="sub">${firstRun ? 'İlk yönetici hesabını oluşturun' : 'Yönetim paneline giriş yapın'}</p>
    ${error ? `<div class="flash error">${esc(error)}</div>` : ''}
    <div class="form-grid">
      ${firstRun ? '<label class="field"><span>Ad Soyad</span><input type="text" name="name" required autocomplete="name"></label>' : ''}
      <label class="field"><span>E-posta</span>
        <input type="email" name="email" required value="${esc(email)}" autocomplete="username"></label>
      <label class="field"><span>Parola</span>
        <input type="password" name="password" required autocomplete="${firstRun ? 'new-password' : 'current-password'}"></label>
      ${firstRun ? '<label class="field"><span>Parola (tekrar)</span><input type="password" name="password2" required autocomplete="new-password"></label>' : ''}
      <button class="btn" type="submit">${firstRun ? 'Hesabı oluştur' : 'Giriş yap'}</button>
    </div>
  </form>
</div>
</body>
</html>`);
}

export function registerAdminAuthRoutes(router) {
  router.get('/admin/giris', (ctx) => {
    if (ctx.admin) return redirect(ctx.res, '/admin');
    sendHtml(ctx.res, loginView(ctx, { firstRun: adminCount() === 0, next: str(ctx.query.get('next')) }));
  });

  router.post('/admin/giris', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const firstRun = adminCount() === 0;
    const email = str(ctx.body.email).toLowerCase();
    const password = str(ctx.body.password);
    const next = str(ctx.body.next).startsWith('/admin') ? str(ctx.body.next) : '/admin';

    if (firstRun) {
      if (password.length < 8) {
        return sendHtml(ctx.res, loginView(ctx, { firstRun, email, error: 'Parola en az 8 karakter olmalı.' }), 400);
      }
      if (password !== str(ctx.body.password2)) {
        return sendHtml(ctx.res, loginView(ctx, { firstRun, email, error: 'Parolalar eşleşmiyor.' }), 400);
      }
      const result = db
        .prepare("INSERT INTO admins (email, name, password_hash, role) VALUES (?, ?, ?, 'owner')")
        .run(email, str(ctx.body.name) || 'Yönetici', hashPassword(password));
      ctx.session.set('admin_id', Number(result.lastInsertRowid));
      return redirect(ctx.res, '/admin');
    }

    const row = db.prepare('SELECT * FROM admins WHERE email = ?').get(email);
    if (!row || !verifyPassword(password, row.password_hash)) {
      return sendHtml(ctx.res, loginView(ctx, { email, error: 'E-posta veya parola hatalı.', next }), 401);
    }
    db.prepare("UPDATE admins SET last_login = datetime('now') WHERE id = ?").run(row.id);
    ctx.session.set('admin_id', row.id);
    redirect(ctx.res, next);
  });

  router.post('/admin/cikis', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    ctx.session.unset('admin_id');
    redirect(ctx.res, '/admin/giris');
  });
}
