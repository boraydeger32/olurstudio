import { html, raw, toString } from '../lib/html.js';
import { icons } from './icons.js';

export { icons };

/* ------------------------------------------------------------------ */
/* küçük parçalar                                                      */
/* ------------------------------------------------------------------ */

/**
 * Marka logosu. Koyu ve açık varyant birlikte basılır; hangisinin görüneceğine
 * CSS karar verir (şeffaf başlıkta açık, krem zeminde koyu).
 */
export function wordmark(settings, { size = '' } = {}) {
  const dark = settings.logo_image || '/img/brand/logo.png';
  const light = settings.logo_image_light || '/img/brand/logo-light.png';
  return html`<span class="wordmark ${size}">
    <img class="logo-ink" src="${dark}" alt="${settings.site_name}" />
    <img class="logo-cream" src="${light}" alt="" aria-hidden="true" />
  </span>`;
}

export function stars(rating, count = null) {
  const full = Math.round(Number(rating) || 0);
  return html`<span class="card-rating">
    <span class="stars" aria-label="${full} / 5">
      ${[1, 2, 3, 4, 5].map((i) => html`<span class="${i <= full ? '' : 'off'}">${icons.star}</span>`)}
    </span>
    ${count !== null ? html`<span>(${count})</span>` : ''}
  </span>`;
}

export function breadcrumb(trail) {
  return html`<nav class="breadcrumb" aria-label="Sayfa yolu">
    <a href="/">Ana Sayfa</a>
    ${trail.map(
      (item) => html`<span aria-hidden="true">/</span>${item.href
          ? html`<a href="${item.href}">${item.label}</a>`
          : html`<span>${item.label}</span>`}`
    )}
  </nav>`;
}

/* ------------------------------------------------------------------ */
/* başlık                                                              */
/* ------------------------------------------------------------------ */

function headerView(ctx) {
  const { settings, collections, cart, customer, wishlistCount, nav } = ctx;

  return html`
    ${settings.announcement_active === '1' && settings.announcement
      ? html`<div class="announce">${settings.announcement}</div>`
      : ''}

    <header class="header">
      <div class="header-inner">
        <nav class="nav desktop" aria-label="Ana menü">
          <a href="/" ${nav === 'home' ? 'aria-current="page"' : ''}>ANA SAYFA</a>
          <a href="/collections/all?sort=newest" ${nav === 'new' ? 'aria-current="page"' : ''}>YENİ GELENLER</a>
          <span class="has-menu">
            <a href="/collections/all" ${nav === 'shop' ? 'aria-current="page"' : ''}>ÜRÜNLER ＋</a>
            <div class="mega">
              <div class="mega-inner">
                <div class="mega-col">
                  <h3>Koleksiyonlar</h3>
                  <ul>
                    <li><a href="/collections/all">Tüm Ürünler</a></li>
                    ${collections.map((c) => html`<li><a href="/collections/${c.slug}">${c.title}</a></li>`)}
                  </ul>
                </div>
                <div class="mega-col">
                  <h3>Öne Çıkanlar</h3>
                  <ul>
                    <li><a href="/collections/all?sort=newest">Yeni Gelenler</a></li>
                    <li><a href="/collections/all?sort=popular">Çok Satanlar</a></li>
                    <li><a href="/collections/all?tag=indirim">İndirimdekiler</a></li>
                    <li><a href="/collections/all?in_stock=1">Stokta Olanlar</a></li>
                  </ul>
                </div>
                <div class="mega-col">
                  <h3>Beden</h3>
                  <ul>
                    ${['XS', 'S', 'M', 'L'].map(
                      (size) => html`<li><a href="/collections/all?size=${size}">${size} Beden</a></li>`
                    )}
                  </ul>
                </div>
                <div class="mega-col">
                  <h3>Yardım</h3>
                  <ul>
                    <li><a href="/pages/kargo-ve-teslimat">Kargo ve Teslimat</a></li>
                    <li><a href="/pages/iade-politikasi">İade ve Değişim</a></li>
                    <li><a href="/siparis-takip">Sipariş Takibi</a></li>
                    <li><a href="/pages/iletisim">İletişim</a></li>
                  </ul>
                </div>
                <a class="mega-promo" href="/lookbook">
                  <img src="${settings.seo_default_image || '/img/hero.svg'}" alt="Lookbook" loading="lazy" />
                  <span>Lookbook ’26</span>
                </a>
              </div>
            </div>
          </span>
          <a href="/lookbook" ${nav === 'lookbook' ? 'aria-current="page"' : ''}>LOOKBOOK</a>
          <a href="/pages/hakkimizda" ${nav === 'about' ? 'aria-current="page"' : ''}>HAKKIMIZDA</a>
        </nav>

        <button class="burger" type="button" data-open="drawer" aria-label="Menüyü aç" aria-controls="drawer">
          <span></span><span></span><span></span>
        </button>

        <a href="/" aria-label="${settings.site_name} ana sayfa">${wordmark(settings)}</a>

        <div class="header-actions">
          <a class="icon-btn desktop-only" href="/favorilerim" aria-label="Favorilerim">
            ${icons.heart}<span class="count" data-wish-count>${wishlistCount > 0 ? wishlistCount : ''}</span>
          </a>
          <a class="icon-btn" href="${customer ? '/hesap' : '/giris'}" aria-label="Hesabım">${icons.user}</a>
          <button class="icon-btn" type="button" data-open="search" aria-label="Ara" aria-controls="search">
            ${icons.search}
          </button>
          <button class="icon-btn" type="button" data-open="minicart" aria-label="Sepet" aria-controls="minicart">
            ${icons.bag}<span class="count" data-cart-count>${cart.count > 0 ? cart.count : ''}</span>
          </button>
        </div>
      </div>
    </header>
  `;
}

/* ------------------------------------------------------------------ */
/* katmanlar                                                           */
/* ------------------------------------------------------------------ */

function layersView(ctx) {
  const { settings, collections, customer } = ctx;
  return html`
    <!-- mobil menü -->
    <div class="drawer" id="drawer" hidden>
      <div class="drawer-backdrop" data-close></div>
      <div class="drawer-panel">
        <div style="display:flex;justify-content:space-between;align-items:center">
          ${wordmark(settings)}
          <button class="drawer-close" type="button" data-close aria-label="Kapat">&times;</button>
        </div>
        <nav class="drawer-nav" aria-label="Mobil menü">
          <a href="/">Ana Sayfa</a>
          <a href="/collections/all?sort=newest">Yeni Gelenler</a>
          <a href="/collections/all">Tüm Ürünler</a>
          ${collections.map((c) => html`<a href="/collections/${c.slug}">${c.title}</a>`)}
          <a href="/lookbook">Lookbook</a>
          <a href="/pages/hakkimizda">Hakkımızda</a>
          <a href="/favorilerim">Favorilerim</a>
          <a href="/siparis-takip">Sipariş Takibi</a>
          <a href="${customer ? '/hesap' : '/giris'}">${customer ? 'Hesabım' : 'Giriş Yap'}</a>
        </nav>
        <div class="drawer-foot">
          ${settings.contact_email ? html`<span>${settings.contact_email}</span>` : ''}
          ${settings.contact_phone ? html`<span>${settings.contact_phone}</span>` : ''}
        </div>
      </div>
    </div>

    <!-- arama -->
    <div class="search-overlay" id="search" hidden>
      <div class="search-panel">
        <form class="search-form" action="/arama" method="get" role="search">
          <input type="search" name="q" placeholder="Ürün, koleksiyon veya renk ara…" aria-label="Arama"
            autocomplete="off" />
          <button class="link-sm" type="submit">ARA</button>
          <button class="drawer-close" type="button" data-close aria-label="Kapat">&times;</button>
        </form>
        <div class="search-suggest" data-suggest></div>
        <div class="search-terms">
          <span>Popüler:</span>
          <a href="/arama?q=bodysuit">bodysuit</a>
          <a href="/arama?q=top">top</a>
          <a href="/arama?q=siyah">siyah</a>
          <a href="/collections/all?sort=newest">yeni gelenler</a>
        </div>
      </div>
      <div class="drawer-backdrop" data-close></div>
    </div>

    <!-- mini sepet -->
    <div class="drawer" id="minicart" hidden>
      <div class="drawer-backdrop" data-close></div>
      <aside class="drawer-panel right" aria-label="Sepet">
        <div class="drawer-head">
          <h2>Sepetim (<span data-cart-count>${ctx.cart.count}</span>)</h2>
          <button class="drawer-close" type="button" data-close aria-label="Kapat">&times;</button>
        </div>
        <div class="minicart-body" data-minicart-body>
          <div class="minicart-loading"><span class="spinner"></span></div>
        </div>
      </aside>
    </div>

    ${settings.cookie_notice_active === '1'
      ? html`<div class="cookie" data-cookie>
          <p>${settings.cookie_notice_text} <a class="link-underline" href="/pages/gizlilik-politikasi">Gizlilik Politikası</a></p>
          <div class="actions">
            <button class="btn sm light" type="button" data-cookie-reject>Yalnızca gerekli</button>
            <button class="btn sm solid" type="button" data-cookie-accept>Kabul et</button>
          </div>
        </div>`
      : ''}
  `;
}

/* ------------------------------------------------------------------ */
/* bülten + alt bilgi                                                  */
/* ------------------------------------------------------------------ */

function newsletterView(ctx) {
  const { settings } = ctx;
  return html`
    <section class="newsletter">
      <div class="newsletter-inner">
        <div>
          <h2>${settings.newsletter_title}</h2>
          <p>${settings.newsletter_text}</p>
        </div>
        <form action="/abone" method="post">
          <input type="hidden" name="_csrf" value="${ctx.csrf}" />
          <input type="email" name="email" required placeholder="E-posta adresiniz" aria-label="E-posta adresiniz" />
          <button type="submit">Abone Ol &rarr;</button>
        </form>
      </div>
    </section>
  `;
}

function footerView(ctx) {
  const { settings, pages, collections } = ctx;
  const social = [
    [settings.instagram, icons.instagram, 'Instagram'],
    [settings.tiktok, icons.tiktok, 'TikTok'],
    [settings.pinterest, icons.pinterest, 'Pinterest'],
    [settings.whatsapp, icons.whatsapp, 'WhatsApp'],
  ].filter(([url]) => url);

  return html`
    <footer class="footer">
      <div class="footer-inner">
        <div class="footer-brand">
          <img class="footer-mark" src="${settings.logo_footer || settings.logo_image_light || '/img/brand/logo-light.png'}"
            alt="${settings.site_name}" loading="lazy" />
          <p class="footer-about">${settings.tagline}</p>
          ${social.length
            ? html`<div class="social">
                ${social.map(
                  ([url, icon, label]) =>
                    html`<a href="${url}" target="_blank" rel="noopener" aria-label="${label}">${icon}</a>`
                )}
              </div>`
            : ''}
        </div>
        <div>
          <h3>Alışveriş</h3>
          <ul>
            <li><a href="/collections/all">Tüm Ürünler</a></li>
            ${collections.map((c) => html`<li><a href="/collections/${c.slug}">${c.title}</a></li>`)}
            <li><a href="/lookbook">Lookbook</a></li>
          </ul>
        </div>
        <div>
          <h3>Yardım</h3>
          <ul>
            <li><a href="/siparis-takip">Sipariş Takibi</a></li>
            <li><a href="/favorilerim">Favorilerim</a></li>
            ${pages.map((p) => html`<li><a href="/pages/${p.slug}">${p.title}</a></li>`)}
          </ul>
        </div>
        <div>
          <h3>İletişim</h3>
          <ul>
            ${settings.contact_email
              ? html`<li><a href="mailto:${settings.contact_email}">${settings.contact_email}</a></li>`
              : ''}
            ${settings.contact_phone
              ? html`<li><a href="tel:${settings.contact_phone.replace(/\s/g, '')}">${settings.contact_phone}</a></li>`
              : ''}
            ${settings.contact_address ? html`<li><span>${settings.contact_address}</span></li>` : ''}
            ${settings.company_legal_name ? html`<li><span>${settings.company_legal_name}</span></li>` : ''}
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© ${new Date().getFullYear()}, ${settings.site_name}® — Tüm hakları saklıdır.</span>
        <div class="pay-icons">
          <span>Visa</span><span>Mastercard</span><span>Troy</span><span>Havale/EFT</span><span>Kapıda Ödeme</span>
        </div>
      </div>
    </footer>
  `;
}

/* ------------------------------------------------------------------ */
/* ölçümleme                                                           */
/* ------------------------------------------------------------------ */

/**
 * Ölçümleme kodlarını yalnızca çerez onayı "tümü" ise yükler (KVKK uyumu).
 * Onay yoksa hiçbir üçüncü taraf isteği yapılmaz.
 */
function analyticsScript(settings) {
  const ga = String(settings.google_analytics_id || '').trim();
  const pixel = String(settings.meta_pixel_id || '').trim();
  if (!ga && !pixel) return '';

  const safe = (value) => value.replace(/[^A-Za-z0-9_-]/g, '');
  return `<script>
(function () {
  if (localStorage.getItem('os_cookie_ok') !== 'all') return;
  ${
    ga
      ? `var s = document.createElement('script');
  s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=${safe(ga)}';
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  function gtag(){ dataLayer.push(arguments); }
  window.gtag = gtag; gtag('js', new Date()); gtag('config', '${safe(ga)}');`
      : ''
  }
  ${
    pixel
      ? `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
  n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,
  'script','https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', '${safe(pixel)}'); fbq('track', 'PageView');`
      : ''
  }
})();
</script>`;
}

/* ------------------------------------------------------------------ */
/* iskelet                                                             */
/* ------------------------------------------------------------------ */

/**
 * Mağaza sayfası iskeleti.
 *
 * @param {object}  o
 * @param {object}  o.ctx             istek bağlamı
 * @param {string}  o.title           sayfa başlığı
 * @param {string}  o.description     meta açıklama
 * @param {any}     o.body            gövde (html`` sonucu)
 * @param {string}  o.canonical       kanonik yol
 * @param {string}  o.ogImage         paylaşım görseli
 * @param {string}  o.jsonLd          hazır JSON-LD metni
 * @param {boolean} o.showNewsletter
 * @param {string}  o.bodyClass
 */
export function page({
  ctx,
  title = '',
  description = '',
  body,
  canonical = '',
  ogImage = '',
  jsonLd = '',
  showNewsletter = true,
  bodyClass = '',
  heroHeader = false,
}) {
  const { settings, flash } = ctx;
  const fullTitle = title ? `${title} – ${settings.seo_title_suffix}` : `${settings.site_name}®`;
  const desc = (description || settings.tagline).slice(0, 300);
  const base = settings.site_url?.replace(/\/$/, '') || '';
  const canonicalUrl = canonical ? `${base}${canonical}` : `${base}${ctx.url.pathname}`;
  const image = `${base}${ogImage || settings.seo_default_image || '/img/hero.svg'}`;
  const esc = (value) => toString(html`${value}`);

  return raw(`<!doctype html>
<html lang="tr" data-currency="${esc(settings.currency_suffix)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="csrf-token" content="${esc(ctx.csrf)}">
<link rel="canonical" href="${esc(canonicalUrl)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(settings.site_name)}">
<meta property="og:title" content="${esc(title || settings.site_name)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonicalUrl)}">
<meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#3e2b27">
<link rel="icon" href="/img/favicon-256.png" type="image/png" sizes="256x256">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="preconnect" href="/">
<link rel="stylesheet" href="/css/site.css?v=${esc(ctx.assetVersion)}">
${jsonLd ? `<script type="application/ld+json">${jsonLd}</script>` : ''}
</head>
<body class="${esc([bodyClass, heroHeader ? 'hero-header' : ''].filter(Boolean).join(' '))}">
<a class="skip-link" href="#main">İçeriğe geç</a>
${toString(headerView(ctx))}
${flash ? `<div class="flash ${flash.type === 'error' ? 'error' : ''}" role="status">${esc(flash.message)}</div>` : ''}
<main id="main">
${toString(body)}
</main>
${showNewsletter ? toString(newsletterView(ctx)) : ''}
${toString(footerView(ctx))}
${toString(layersView(ctx))}
<script src="/js/site.js?v=${esc(ctx.assetVersion)}" defer></script>
${analyticsScript(settings)}
</body>
</html>`);
}
