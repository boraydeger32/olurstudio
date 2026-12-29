import { html, raw, toString } from '../../lib/html.js';
import { icons } from '../icons.js';

/**
 * Yönetim paneli iskeleti. Tüm panel sayfaları bunu kullanır.
 * Sahibi: çekirdek.
 */

/* ------------------------------------------------------------------ */
/* menü                                                                */
/* ------------------------------------------------------------------ */

/**
 * Menü, işin akışına göre gruplanır: önce günlük bakılan yerler (satış),
 * sonra kurulum/ayar tarafı. Her grup başlığı, altındaki sayfaların ne işe
 * yaradığını hatırlatır.
 */
const NAV_GROUPS = [
  {
    label: '',
    items: [{ href: '/admin', label: 'Genel Bakış', icon: 'chart', key: 'dashboard' }],
  },
  {
    label: 'Satış',
    items: [
      { href: '/admin/siparisler', label: 'Siparişler', icon: 'box', key: 'orders', badge: 'orders' },
      { href: '/admin/musteriler', label: 'Müşteriler', icon: 'users', key: 'customers' },
      { href: '/admin/kuponlar', label: 'İndirim Kuponları', icon: 'gift', key: 'coupons' },
    ],
  },
  {
    label: 'Ürünler',
    items: [
      { href: '/admin/urunler', label: 'Ürünler', icon: 'tag', key: 'products' },
      { href: '/admin/koleksiyonlar', label: 'Koleksiyonlar', icon: 'grid', key: 'collections' },
      { href: '/admin/stok', label: 'Stok Takibi', icon: 'box', key: 'stock' },
      { href: '/admin/yorumlar', label: 'Ürün Yorumları', icon: 'star', key: 'reviews', badge: 'reviews' },
    ],
  },
  {
    label: 'Site İçeriği',
    items: [
      { href: '/admin/anasayfa', label: 'Ana Sayfa Düzeni', icon: 'edit', key: 'home' },
      { href: '/admin/sayfalar', label: 'Bilgi Sayfaları', icon: 'edit', key: 'pages' },
      { href: '/admin/medya', label: 'Görsel Kitaplığı', icon: 'grid', key: 'media' },
      { href: '/admin/aboneler', label: 'Bülten Listesi', icon: 'users', key: 'subscribers' },
    ],
  },
  {
    label: 'Kurulum',
    items: [
      { href: '/admin/ayarlar', label: 'Mağaza Ayarları', icon: 'settings', key: 'settings' },
      { href: '/admin/kargo', label: 'Kargo Seçenekleri', icon: 'truck', key: 'shipping' },
      { href: '/admin/eposta', label: 'Giden E-postalar', icon: 'support', key: 'email' },
      { href: '/admin/yardim', label: 'Yardım', icon: 'support', key: 'help' },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* iskelet                                                             */
/* ------------------------------------------------------------------ */

export function adminPage({ ctx, title, body, active = 'dashboard', badges = {}, wide = false }) {
  const { settings, admin, flash } = ctx;
  const esc = (value) => toString(html`${value}`);

  const nav = NAV_GROUPS.map((group) => {
    const links = group.items
      .map((item) => {
        const badge = item.badge && badges[item.badge] ? `<span class="pill">${badges[item.badge]}</span>` : '';
        const current = item.key === active ? ' aria-current="page"' : '';
        return `<a href="${item.href}"${current}><span class="ico">${toString(icons[item.icon] || icons.grid)}</span>
          <span class="label">${item.label}</span>${badge}</a>`;
      })
      .join('');
    return `<div class="nav-group">${group.label ? `<div class="nav-group-label">${group.label}</div>` : ''}${links}</div>`;
  }).join('');

  return raw(`<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · ${esc(settings.site_name)} Yönetim</title>
<meta name="robots" content="noindex, nofollow">
<meta name="csrf-token" content="${esc(ctx.csrf)}">
<link rel="icon" href="/img/favicon-256.png" type="image/png">
<link rel="stylesheet" href="/css/admin.css?v=${esc(ctx.adminAssetVersion)}">
</head>
<body class="${wide ? 'wide' : ''}">
<a class="skip-link" href="#admin-main">İçeriğe geç</a>
<div class="admin">
  <aside class="sidebar" id="sidebar">
    <div class="brand">
      <img src="${esc(settings.logo_image_light || '/img/brand/logo-light.png')}" alt="${esc(settings.site_name)}">
      <small>YÖNETİM PANELİ</small>
    </div>
    <nav aria-label="Panel menüsü">${nav}</nav>
    <div class="foot">
      <span class="who">${esc(admin?.name || admin?.email || '')}</span>
      <a href="/" target="_blank" rel="noopener">Mağazayı görüntüle ↗</a>
      <form method="post" action="/admin/cikis">
        <input type="hidden" name="_csrf" value="${esc(ctx.csrf)}">
        <button type="submit">Çıkış yap</button>
      </form>
    </div>
  </aside>
  <main class="content" id="admin-main">
    <button class="sidebar-toggle" type="button" data-sidebar aria-label="Menü">☰</button>
    ${flash ? `<div class="flash ${flash.type === 'error' ? 'error' : ''}" role="status">${esc(flash.message)}</div>` : ''}
    ${toString(body)}
  </main>
</div>
<script src="/js/admin.js?v=${esc(ctx.adminAssetVersion)}" defer></script>
</body>
</html>`);
}

/* ------------------------------------------------------------------ */
/* küçük parçalar                                                      */
/* ------------------------------------------------------------------ */

export function pageTitle(title, { sub = '', actions = null, back = null } = {}) {
  return html`
    <div class="page-title">
      <div>
        ${back ? html`<a class="back-link" href="${back.href}">← ${back.label}</a>` : ''}
        <h1>${title}</h1>
        ${sub ? html`<div class="sub">${sub}</div>` : ''}
      </div>
      ${actions ? html`<div class="actions">${actions}</div>` : ''}
    </div>
  `;
}

/**
 * Sayfanın ne işe yaradığını tek cümleyle anlatan bilgi şeridi.
 * Karmaşık ekranlarda (ana sayfa düzeni, stok, kuponlar…) kullanılır.
 */
export function pageHelp(text, { link = null } = {}) {
  return html`
    <div class="page-help">
      <span class="page-help-icon" aria-hidden="true">${icons.support}</span>
      <p>${text}${link ? html` <a href="${link.href}">${link.label} →</a>` : ''}</p>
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

/** Liste boşken ne yapılması gerektiğini anlatan kutu. */
export function emptyState(title, text, action = null) {
  return html`
    <div class="empty-state">
      <strong>${title}</strong>
      <p>${text}</p>
      ${action ? html`<a class="btn ghost sm" href="${action.href}">${action.label}</a>` : ''}
    </div>
  `;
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
