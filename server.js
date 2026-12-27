import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { PUBLIC_DIR } from './src/lib/paths.js';
import { allSettings } from './src/db.js';
import { Router } from './src/router.js';
import {
  attachSession,
  csrfToken,
  checkCsrf,
  currentAdmin,
  currentCustomer,
  cleanupSessions,
} from './src/lib/auth.js';
import { parseBody, sendHtml, sendJson, redirect } from './src/lib/http.js';
import { listCollections, listPages, buildCart, wishlistKey, wishlistIds } from './src/models.js';
import { isBundle, serveBundle, assetVersion } from './src/lib/assets.js';
import { page } from './src/views/layout.js';
import { notFoundView, messageView } from './src/views/shop.js';
import { registerAllRoutes } from './src/routes/index.js';
import { ensureSeed } from './src/seed.js';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

ensureSeed();

const router = new Router();
registerAllRoutes(router);

/* ------------------------------ statik dosya ----------------------------- */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function serveStatic(req, res, pathname) {
  const relative = path.normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, relative);
  if (!filePath.startsWith(PUBLIC_DIR)) return false;

  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;

  const ext = path.extname(filePath).toLowerCase();
  const etag = `W/"${stat.size}-${stat.mtimeMs.toString(36)}"`;
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304).end();
    return true;
  }

  const immutable = relative.includes('/img/') || relative.includes('/uploads/');
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': immutable ? 'public, max-age=604800' : 'public, max-age=3600',
    ETag: etag,
  });
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  fs.createReadStream(filePath).pipe(res);
  return true;
}

/* -------------------------------- istek ---------------------------------- */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  try {
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (isBundle(pathname) && serveBundle(req, res, pathname)) return;
      if (pathname !== '/' && serveStatic(req, res, pathname)) return;
    }

    const session = attachSession(req, res);
    const { fields, files } = await parseBody(req);
    const settings = allSettings();

    const ctx = {
      req,
      res,
      url,
      query: url.searchParams,
      params: {},
      body: fields,
      files,
      session,
      settings,
      csrf: csrfToken(session),
      flash: session.takeFlash(),
      admin: currentAdmin(session),
      customer: currentCustomer(session),
      collections: listCollections({ onlyActive: true }),
      pages: listPages({ footerOnly: true }),
      assetVersion: assetVersion('/css/site.css'),
      adminAssetVersion: assetVersion('/css/admin.css'),
      ip: (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString().split(',')[0].trim(),
      nav: '',

      get cart() {
        if (!this._cart) this._cart = buildCart(session);
        return this._cart;
      },
      /** Sepet yeniden hesaplanması gerektiğinde çağrılır. */
      refreshCart() {
        this._cart = buildCart(session);
        return this._cart;
      },
      get wishlistIds() {
        if (!this._wish) this._wish = wishlistIds(wishlistKey(this));
        return this._wish;
      },
      get wishlistCount() {
        return this.wishlistIds.length;
      },

      /** JSON isteği mi? */
      wantsJson() {
        return (
          (req.headers.accept || '').includes('application/json') ||
          (req.headers['content-type'] || '').includes('application/json')
        );
      },

      notFound() {
        sendHtml(
          res,
          page({ ctx, title: 'Sayfa bulunamadı', body: notFoundView(), showNewsletter: false }),
          404
        );
      },

      requireAdmin() {
        if (ctx.admin) return true;
        redirect(res, `/admin/giris?next=${encodeURIComponent(pathname)}`);
        return false;
      },

      requireCustomer() {
        if (ctx.customer) return true;
        redirect(res, `/giris?next=${encodeURIComponent(pathname)}`);
        return false;
      },

      verifyCsrf() {
        if (checkCsrf(session, fields._csrf)) return true;
        if (ctx.wantsJson()) {
          sendJson(res, { ok: false, error: 'Oturum doğrulaması geçersiz. Sayfayı yenileyin.' }, 403);
          return false;
        }
        sendHtml(
          res,
          page({
            ctx,
            title: 'Oturum zaman aşımı',
            showNewsletter: false,
            body: messageView(
              'Oturum zaman aşımına uğradı',
              'Güvenlik doğrulaması geçersiz. Lütfen sayfayı yenileyip işlemi tekrar deneyin.',
              req.headers.referer || '/',
              'Geri dön'
            ),
          }),
          403
        );
        return false;
      },
    };

    const matched = router.match(req.method, pathname);
    if (!matched) return ctx.notFound();

    ctx.params = matched.params;
    await matched.handler(ctx);
  } catch (error) {
    console.error('İstek hatası:', req.method, pathname, error);
    if (res.headersSent) return res.end();
    res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
      `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Sunucu hatası</title>
       <link rel="stylesheet" href="/css/site.css"></head>
       <body><div class="empty"><h2>Bir şeyler ters gitti</h2>
       <p>İsteğiniz işlenirken bir hata oluştu. Lütfen tekrar deneyin.</p>
       <a class="btn inline" href="/">Ana sayfaya dön</a></div></body></html>`
    );
  }
});

setInterval(cleanupSessions, 60 * 60 * 1000).unref();

server.listen(PORT, HOST, () => {
  console.log(`\n  OLUR STUDIO çalışıyor`);
  console.log(`  Mağaza          http://localhost:${PORT}`);
  console.log(`  Yönetim paneli  http://localhost:${PORT}/admin\n`);
});
