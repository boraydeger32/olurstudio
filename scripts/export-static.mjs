/**
 * Statik tanıtım kopyası üretici (GitHub Pages için).
 *
 *   node server.js &                       # kaynak sunucu açık olmalı
 *   node scripts/export-static.mjs
 *   BASE_PATH=/olurstudio SITE_URL=https://boraydeger32.github.io/olurstudio \
 *     SOURCE=http://127.0.0.1:3000 OUT=build/pages node scripts/export-static.mjs
 *
 * Çalışan siteyi gezer, HTML sayfalarını ve görselleri diske yazar, kök
 * bağlantıları alt dizine göre yeniden yazar ve sayfalara "bu statik bir
 * tanıtım kopyasıdır" uyarısı ile form/istek engelleyici bir betik ekler.
 *
 * Sepet, ödeme, üyelik, arama ve yönetim paneli statik kopyada ÇALIŞMAZ.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = (process.env.SOURCE || 'http://127.0.0.1:3000').replace(/\/$/, '');
const BASE_PATH = (process.env.BASE_PATH ?? '/olurstudio').replace(/\/$/, '');
const SITE_URL = (process.env.SITE_URL || `https://boraydeger32.github.io${BASE_PATH}`).replace(/\/$/, '');
const OUT = path.resolve(ROOT, process.env.OUT || 'build/pages');
const REPO_URL = process.env.REPO_URL || 'https://github.com/boraydeger32/olurstudio';

/* ----------------------------- yardımcılar ------------------------------ */

async function get(pathname) {
  const response = await fetch(`${SOURCE}${pathname}`, { redirect: 'follow' });
  return { status: response.status, text: await response.text() };
}

function writeFile(relative, content) {
  const target = path.join(OUT, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

/** "/products/foo" → "products/foo/index.html" */
function outputPathFor(pathname) {
  if (pathname === '/') return 'index.html';
  return `${pathname.replace(/^\/|\/$/g, '')}/index.html`;
}

/* ------------------------- sayfaya eklenen parça ------------------------ */

const DEMO_NOTICE = `
<div class="demo-bar" role="note">
  <span><strong>Statik tanıtım kopyası.</strong>
  Sepet, ödeme, üyelik, arama ve yönetim paneli yalnızca canlı sunucuda çalışır.</span>
  <a href="${REPO_URL}" target="_blank" rel="noopener">Kaynak kodu →</a>
</div>
<style>
.demo-bar{position:fixed;left:0;right:0;bottom:0;z-index:300;display:flex;gap:14px;
  align-items:center;justify-content:center;flex-wrap:wrap;background:#1b1512;color:#e6ddd9;
  font:400 12px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;padding:10px 16px;
  text-align:center}
.demo-bar strong{color:#fff}
.demo-bar a{color:#fff;border-bottom:1px solid currentColor;text-decoration:none;white-space:nowrap}
body{padding-bottom:46px}
.demo-toast{position:fixed;left:50%;bottom:66px;transform:translateX(-50%);z-index:320;
  background:#3e2b27;color:#fffafa;padding:12px 18px;font:400 13px system-ui,sans-serif;
  box-shadow:0 8px 30px rgba(0,0,0,.25);max-width:92vw;text-align:center}
</style>
<script>
(function () {
  function notice(message) {
    var old = document.querySelector('.demo-toast');
    if (old) old.remove();
    var el = document.createElement('div');
    el.className = 'demo-toast';
    el.setAttribute('role', 'status');
    el.textContent = message || 'Bu özellik statik tanıtım kopyasında çalışmıyor.';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 3200);
  }

  // Form gönderimlerini engelle
  document.addEventListener('submit', function (event) {
    event.preventDefault();
    notice('Form gönderimi statik tanıtım kopyasında devre dışı.');
  }, true);

  // Sunucuya gidecek istekleri engelle
  if (window.fetch) {
    window.fetch = function () {
      notice('Canlı veri isteği statik kopyada devre dışı.');
      return Promise.resolve(new Response(JSON.stringify({ ok: false }), {
        headers: { 'Content-Type': 'application/json' },
      }));
    };
  }

  // Sepete ekleme / favori gibi düğmeler
  document.addEventListener('click', function (event) {
    var el = event.target.closest('[data-wish], [data-quickview], .card-quick');
    if (!el) return;
    event.preventDefault();
    event.stopPropagation();
    notice('Bu özellik statik tanıtım kopyasında çalışmıyor.');
  }, true);
})();
</script>
`;

/* ------------------------------ dönüştürme ------------------------------ */

function transform(html) {
  let out = html;

  // mutlak kök bağlantıları alt dizine taşı
  if (BASE_PATH) {
    out = out.replace(/\b(href|src|action)="\/(?!\/)/g, `$1="${BASE_PATH}/`);
    out = out.replace(/\b(href|src|action)="\/"/g, `$1="${BASE_PATH}/"`);
  }

  // kanonik/paylaşım adreslerini Pages adresine çevir
  out = out.replace(new RegExp(SOURCE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), SITE_URL);
  out = out.replace(/http:\/\/localhost:\d+/g, SITE_URL);

  // arama motorları statik kopyayı indekslemesin (asıl site ayrı yayınlanacak)
  out = out.replace('</head>', '<meta name="robots" content="noindex, nofollow">\n</head>');

  // Oturuma bağlı CSRF jetonlarını temizle: statik kopyada form gönderimi zaten
  // kapalı, jetonun işlevi yok. Çıkarılmazsa her dışa aktarmada tüm sayfalar
  // "değişmiş" görünür ve kullanılmış bir oturum jetonu depoya yazılır.
  out = out.replace(/<meta name="csrf-token" content="[^"]*">\s*/g, '');
  out = out.replace(/<input type="hidden" name="_csrf" value="[^"]*"\s*\/?>\s*/g, '');

  // tanıtım uyarısı
  out = out.replace('</body>', `${DEMO_NOTICE}\n</body>`);
  return out;
}

/* -------------------------------- gezinme ------------------------------- */

console.log(`Kaynak : ${SOURCE}`);
console.log(`Çıktı  : ${OUT}`);
console.log(`Taban  : ${BASE_PATH || '(kök)'}\n`);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// 1) dışa aktarılacak yolları topla
const paths = new Set(['/', '/collections/all', '/lookbook', '/sepet', '/giris', '/kayit', '/siparis-takip', '/favorilerim', '/arama']);

const home = await get('/');
for (const match of home.text.matchAll(/href="(\/collections\/[a-z0-9-]+)"/g)) paths.add(match[1]);
for (const match of home.text.matchAll(/href="(\/pages\/[a-z0-9-]+)"/g)) paths.add(match[1]);

const all = await get('/collections/all?limit=200');
const listing = await get('/collections/all');
for (const source of [all.text, listing.text, home.text]) {
  for (const match of source.matchAll(/href="(\/products\/[a-z0-9-]+)"/g)) paths.add(match[1]);
}

// koleksiyon sayfalarındaki ürünleri de topla (sayfalama nedeniyle)
for (const pathname of [...paths].filter((p) => p.startsWith('/collections/'))) {
  for (let page = 1; page <= 4; page++) {
    const response = await get(`${pathname}?page=${page}`);
    if (response.status !== 200) break;
    const before = paths.size;
    for (const match of response.text.matchAll(/href="(\/products\/[a-z0-9-]+)"/g)) paths.add(match[1]);
    if (paths.size === before && page > 1) break;
  }
}

// 2) sayfaları yaz
let written = 0;
let failed = 0;
for (const pathname of [...paths].sort()) {
  const response = await get(pathname);
  if (response.status !== 200) {
    console.warn(`  ! ${pathname} → HTTP ${response.status}`);
    failed++;
    continue;
  }
  writeFile(outputPathFor(pathname), transform(response.text));
  written++;
}

// 3) 404 sayfası
const notFound = await get('/bulunamayan-sayfa');
writeFile('404.html', transform(notFound.text));

// 4) varlıklar
const css = await get('/css/site.css');
writeFile('css/site.css', css.text);
const js = await get('/js/site.js');
writeFile('js/site.js', js.text);

copyDir(path.join(ROOT, 'public', 'img'), path.join(OUT, 'img'));

// 5) Pages yardımcı dosyaları
writeFile('.nojekyll', '');
writeFile('robots.txt', 'User-agent: *\nDisallow: /\n');

/* --------------------------------- özet --------------------------------- */

function dirSize(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const target = path.join(dir, entry.name);
    total += entry.isDirectory() ? dirSize(target) : fs.statSync(target).size;
  }
  return total;
}

console.log(`\n${written} sayfa yazıldı${failed ? `, ${failed} atlandı` : ''}.`);
console.log(`Toplam boyut: ${(dirSize(OUT) / 1024 / 1024).toFixed(1)} MB`);
console.log(`Önizleme: npx --yes serve ${path.relative(ROOT, OUT)}  (ya da herhangi bir statik sunucu)`);
