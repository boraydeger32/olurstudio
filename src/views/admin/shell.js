import { html, raw, toString } from '../../lib/html.js';
import { icons } from '../icons.js';

/**
 * Yönetim paneli iskeleti. Tüm panel sayfaları bunu kullanır.
 * Sahibi: çekirdek.
 */

const NAV = [
  { href: '/admin', label: 'Genel Bakış', icon: 'chart', key: 'dashboard' },
  { href: '/admin/siparisler', label: 'Siparişler', icon: 'box', key: 'orders', badge: 'orders' },
  { href: '/admin/urunler', label: 'Ürünler', icon: 'tag', key: 'products' },
  { href: '/admin/koleksiyonlar', label: 'Koleksiyonlar', icon: 'grid', key: 'collections' },
  { href: '/admin/stok', label: 'Stok', icon: 'box', key: 'stock' },
  { href: '/admin/kuponlar', label: 'Kuponlar', icon: 'gift', key: 'coupons' },
  { href: '/admin/yorumlar', label: 'Yorumlar', icon: 'star', key: 'reviews', badge: 'reviews' },
  { href: '/admin/musteriler', label: 'Müşteriler', icon: 'users', key: 'customers' },
  { href: '/admin/aboneler', label: 'Bülten', icon: 'users', key: 'subscribers' },
  { href: '/admin/medya', label: 'Medya', icon: 'grid', key: 'media' },
  { href: '/admin/anasayfa', label: 'Ana Sayfa', icon: 'edit', key: 'home' },
  { href: '/admin/sayfalar', label: 'Sayfalar', icon: 'edit', key: 'pages' },
  { href: '/admin/kargo', label: 'Kargo', icon: 'truck', key: 'shipping' },
  { href: '/admin/ayarlar', label: 'Ayarlar', icon: 'settings', key: 'settings' },
];

export function adminPage({ ctx, title, body, active = 'dashboard', badges = {}, wide = false }) {
  const { settings, admin, flash } = ctx;
  const esc = (value) => toString(html`${value}`);

  const nav = NAV.map((item) => {
    const badge = item.badge && badges[item.badge] ? `<span class="pill">${badges[item.badge]}</span>` : '';
    const current = item.key === active ? ' aria-current="page"' : '';
    return `<a href="${item.href}"${current}><span class="ico">${toString(icons[item.icon] || icons.grid)}</span>
      <span class="label">${item.label}</span>${badge}</a>`;
  }).join('');

  return raw(`<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · ${esc(settings.site_name)} Yönetim</title>
<meta name="robots" content="noindex, nofollow">
<meta name="csrf-token" content="${esc(ctx.csrf)}">
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/css/admin.css?v=${esc(ctx.adminAssetVersion)}">
</head>
<body class="${wide ? 'wide' : ''}">
<div class="admin">
  <aside class="sidebar" id="sidebar">
    <div class="brand">
      <img src="${esc(settings.logo_image_light || '/img/brand/logo-light.png')}" alt="${esc(settings.site_name)}">
      <small>YÖNETİM PANELİ</small>
    </div>
    <nav>${nav}</nav>
    <div class="foot">
      <span class="who">${esc(admin?.name || admin?.email || '')}</span>
      <a href="/" target="_blank" rel="noopener">Mağazayı görüntüle ↗</a>
      <form method="post" action="/admin/cikis">
        <input type="hidden" name="_csrf" value="${esc(ctx.csrf)}">
        <button type="submit">Çıkış yap</button>
      </form>
    </div>
  </aside>
  <main class="content">
    <button class="sidebar-toggle" type="button" data-sidebar aria-label="Menü">☰</button>
    ${flash ? `<div class="flash ${flash.type === 'error' ? 'error' : ''}" role="status">${esc(flash.message)}</div>` : ''}
    ${toString(body)}
  </main>
</div>
<script src="/js/admin.js?v=${esc(ctx.adminAssetVersion)}" defer></script>
</body>
</html>`);
}

/* ---------------------------- küçük parçalar ----------------------------- */

export function pageTitle(title, { sub = '', actions = null } = {}) {
  return html`
    <div class="page-title">
      <div><h1>${title}</h1>${sub ? html`<div class="sub">${sub}</div>` : ''}</div>
      ${actions ? html`<div class="actions">${actions}</div>` : ''}
    </div>
  `;
}

export function card(title, body, { pad = true } = {}) {
  return html`<section class="card ${pad ? '' : 'flush'}">${title ? html`<h2>${title}</h2>` : ''}${body}</section>`;
}

export function stat(label, value, delta = '') {
  return html`<div class="stat"><div class="label">${label}</div><div class="value">${value}</div>
    ${delta ? html`<div class="delta">${delta}</div>` : ''}</div>`;
}

export function toolbar(children) {
  return html`<form class="toolbar" method="get">${children}</form>`;
}

export function adminPagination(current, totalPages, buildUrl) {
  if (totalPages <= 1) return html``;
  const pages = [];
  for (let n = 1; n <= totalPages; n++) {
    if (n === 1 || n === totalPages || Math.abs(n - current) <= 2) pages.push(n);
  }
  return html`<div class="pager">
    ${[...new Set(pages)].map((n) =>
      n === current ? html`<span>${n}</span>` : html`<a href="${buildUrl(n)}">${n}</a>`
    )}
  </div>`;
}

export { icons };
