import { html, price, formatDate } from '../lib/html.js';
import { breadcrumb, icons } from './layout.js';
import { pagination, emptyState } from './components.js';
import { ORDER_STATUSES } from '../models.js';

/**
 * Müşteri hesabı görünümleri: giriş/kayıt/parola sıfırlama ekranları ve
 * /hesap panelinin tüm alt sayfaları.
 * Sahibi: hesap modülü.
 */

/* ------------------------------------------------------------------ */
/* iller                                                                */
/* ------------------------------------------------------------------ */

export const TR_CITIES = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Amasya', 'Ankara', 'Antalya', 'Ardahan',
  'Artvin', 'Aydın', 'Balıkesir', 'Bartın', 'Batman', 'Bayburt', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu',
  'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum', 'Denizli', 'Diyarbakır', 'Düzce', 'Edirne',
  'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkari', 'Hatay',
  'Iğdır', 'Isparta', 'İstanbul', 'İzmir', 'Kahramanmaraş', 'Karabük', 'Karaman', 'Kars', 'Kastamonu',
  'Kayseri', 'Kırıkkale', 'Kırklareli', 'Kırşehir', 'Kilis', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya',
  'Manisa', 'Mardin', 'Mersin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Osmaniye', 'Rize',
  'Sakarya', 'Samsun', 'Siirt', 'Sinop', 'Sivas', 'Şanlıurfa', 'Şırnak', 'Tekirdağ', 'Tokat', 'Trabzon',
  'Tunceli', 'Uşak', 'Van', 'Yalova', 'Yozgat', 'Zonguldak',
];

/* ------------------------------------------------------------------ */
/* kimlik ekranları (giriş / kayıt / parola)                           */
/* ------------------------------------------------------------------ */

function authWrap(title, text, inner) {
  return html`
    <div class="auth-wrap">
      <div class="auth-card">
        <div class="auth-head">
          <h1>${title}</h1>
          ${text ? html`<p>${text}</p>` : ''}
        </div>
        ${inner}
      </div>
    </div>
  `;
}

export function loginView(ctx, { error = '', email = '', next = '' } = {}) {
  return authWrap(
    'Giriş Yap',
    'Hesabınıza giriş yaparak siparişlerinizi ve favorilerinizi takip edin.',
    html`
      <form class="auth-form" method="post" action="/giris">
        <input type="hidden" name="_csrf" value="${ctx.csrf}" />
        <input type="hidden" name="next" value="${next}" />
        ${error ? html`<div class="inline-error">${error}</div>` : ''}
        <label class="field">
          <span>E-posta</span>
          <input type="email" name="email" required value="${email}" autocomplete="username" autofocus />
        </label>
        <label class="field">
          <span>Parola</span>
          <input type="password" name="password" required autocomplete="current-password" />
        </label>
        <button class="btn solid" type="submit">Giriş Yap</button>
        <div class="auth-links">
          <a href="/sifremi-unuttum">Parolamı unuttum</a>
          <a href="/kayit${next ? `?next=${encodeURIComponent(next)}` : ''}">Hesabın yok mu? Kayıt ol</a>
        </div>
      </form>
    `
  );
}

export function registerView(ctx, { error = '', fields = {}, next = '' } = {}) {
  return authWrap(
    'Hesap Oluştur',
    'Siparişlerinizi görüntülemek ve daha hızlı alışveriş yapmak için üye olun.',
    html`
      <form class="auth-form" method="post" action="/kayit">
        <input type="hidden" name="_csrf" value="${ctx.csrf}" />
        <input type="hidden" name="next" value="${next}" />
        ${error ? html`<div class="inline-error">${error}</div>` : ''}
        <div class="form-grid two">
          <label class="field">
            <span>Ad Soyad</span>
            <input type="text" name="name" required value="${fields.name || ''}" autocomplete="name" autofocus />
          </label>
          <label class="field">
            <span>Telefon</span>
            <input type="tel" name="phone" value="${fields.phone || ''}" autocomplete="tel" placeholder="05xx xxx xx xx" />
          </label>
        </div>
        <label class="field">
          <span>E-posta</span>
          <input type="email" name="email" required value="${fields.email || ''}" autocomplete="username" />
        </label>
        <div class="form-grid two">
          <label class="field">
            <span>Parola</span>
            <input type="password" name="password" required minlength="8" autocomplete="new-password" />
            <span class="hint">En az 8 karakter</span>
          </label>
          <label class="field">
            <span>Parola (tekrar)</span>
            <input type="password" name="password2" required minlength="8" autocomplete="new-password" />
          </label>
        </div>
        <label class="check">
          <input type="checkbox" name="kvkk_accepted" value="1" required />
          <span>
            <a href="/pages/kvkk-aydinlatma-metni" target="_blank" rel="noopener">KVKK Aydınlatma Metni</a>’ni
            okudum, kişisel verilerimin işlenmesini kabul ediyorum.
          </span>
        </label>
        <label class="check">
          <input type="checkbox" name="accepts_marketing" value="1" ${fields.accepts_marketing ? 'checked' : ''} />
          <span>Kampanya ve yeniliklerden e-posta ile haberdar olmak istiyorum.</span>
        </label>
        <button class="btn solid" type="submit">Hesap Oluştur</button>
        <div class="auth-links">
          <a href="/giris${next ? `?next=${encodeURIComponent(next)}` : ''}">Zaten üye misiniz? Giriş yapın</a>
        </div>
      </form>
    `
  );
}

export function forgotView(ctx, { sent = false, error = '', email = '', devLink = '' } = {}) {
  if (sent) {
    return authWrap(
      'Bağlantı Gönderildi',
      '',
      html`
        <div class="inline-note">
          Eğer ${email} adresi sistemimizde kayıtlıysa, parola sıfırlama bağlantısını içeren bir e-posta
          gönderdik. Gelen kutunuzu (ve spam klasörünü) kontrol edin.
        </div>
        ${devLink
          ? html`<div class="inline-note dev">
              Geliştirme modu — SMTP tanımlı değil, bağlantı burada gösteriliyor:<br />
              <a href="${devLink}">${devLink}</a>
            </div>`
          : ''}
        <div class="auth-links"><a href="/giris">Girişe dön</a></div>
      `
    );
  }
  return authWrap(
    'Parolamı Unuttum',
    'Hesabınıza kayıtlı e-posta adresinizi girin, size sıfırlama bağlantısı gönderelim.',
    html`
      <form class="auth-form" method="post" action="/sifremi-unuttum">
        <input type="hidden" name="_csrf" value="${ctx.csrf}" />
        ${error ? html`<div class="inline-error">${error}</div>` : ''}
        <label class="field">
          <span>E-posta</span>
          <input type="email" name="email" required value="${email}" autocomplete="username" autofocus />
        </label>
        <button class="btn solid" type="submit">Sıfırlama Bağlantısı Gönder</button>
        <div class="auth-links"><a href="/giris">Girişe dön</a></div>
      </form>
    `
  );
}

export function resetInvalidView() {
  return authWrap(
    'Bağlantı Geçersiz',
    '',
    html`
      <div class="inline-error">
        Bu parola sıfırlama bağlantısının süresi dolmuş veya bağlantı geçersiz.
      </div>
      <div class="auth-links"><a href="/sifremi-unuttum">Yeni bağlantı iste</a></div>
    `
  );
}

export function resetFormView(ctx, { email, exp, token, error = '' } = {}) {
  return authWrap(
    'Yeni Parola Belirle',
    `${email} hesabı için yeni bir parola belirleyin.`,
    html`
      <form class="auth-form" method="post" action="/sifre-sifirla">
        <input type="hidden" name="_csrf" value="${ctx.csrf}" />
        <input type="hidden" name="email" value="${email}" />
        <input type="hidden" name="exp" value="${exp}" />
        <input type="hidden" name="token" value="${token}" />
        ${error ? html`<div class="inline-error">${error}</div>` : ''}
        <label class="field">
          <span>Yeni Parola</span>
          <input type="password" name="password" required minlength="8" autocomplete="new-password" autofocus />
          <span class="hint">En az 8 karakter</span>
        </label>
        <label class="field">
          <span>Yeni Parola (tekrar)</span>
          <input type="password" name="password2" required minlength="8" autocomplete="new-password" />
        </label>
        <button class="btn solid" type="submit">Parolayı Güncelle</button>
      </form>
    `
  );
}

/* ------------------------------------------------------------------ */
/* /hesap iskeleti                                                      */
/* ------------------------------------------------------------------ */

const NAV = [
  { href: '/hesap', label: 'Özet', icon: 'chart', key: 'ozet' },
  { href: '/hesap/siparisler', label: 'Siparişlerim', icon: 'box', key: 'siparisler' },
  { href: '/hesap/adresler', label: 'Adreslerim', icon: 'truck', key: 'adresler' },
  { href: '/favorilerim', label: 'Favorilerim', icon: 'heart', key: 'favoriler' },
  { href: '/hesap/bilgilerim', label: 'Bilgilerim', icon: 'settings', key: 'bilgilerim' },
];

export function accountShell(ctx, active, inner, { title = 'Hesabım', trail = [] } = {}) {
  return html`
    ${breadcrumb([{ label: 'Hesabım', href: trail.length ? '/hesap' : '' }, ...trail])}
    <div class="account-wrap wrap">
      <div class="account-head">
        <h1>${title}</h1>
      </div>
      <div class="account-grid">
        <aside class="account-nav" aria-label="Hesap menüsü">
          <nav>
            ${NAV.map(
              (item) => html`<a href="${item.href}" ${item.key === active ? 'aria-current="page"' : ''}>
                ${icons[item.icon] || icons.grid}<span>${item.label}</span>
              </a>`
            )}
          </nav>
          <form method="post" action="/cikis">
            <input type="hidden" name="_csrf" value="${ctx.csrf}" />
            <button class="account-logout" type="submit">${icons.close}<span>Çıkış Yap</span></button>
          </form>
        </aside>
        <div class="account-content">${inner}</div>
      </div>
    </div>
  `;
}

/* ------------------------------------------------------------------ */
/* özet                                                                 */
/* ------------------------------------------------------------------ */

export function dashboardView(ctx, { customer, stats, recentOrders, defaultAddress }) {
  return html`
    <div class="account-welcome">
      <p>Merhaba, <strong>${customer.name || customer.email}</strong>. Hesap özetiniz aşağıda.</p>
    </div>
    <div class="account-stats">
      <div class="stat-card">
        <span class="label">Toplam Sipariş</span>
        <span class="value">${stats.totalOrders}</span>
      </div>
      <div class="stat-card">
        <span class="label">Bekleyen Sipariş</span>
        <span class="value">${stats.pendingOrders}</span>
      </div>
      <div class="stat-card">
        <span class="label">Favori Ürün</span>
        <span class="value">${stats.favoriteCount}</span>
      </div>
    </div>

    <div class="account-panels">
      <section class="account-panel">
        <div class="panel-head">
          <h2>Son Siparişler</h2>
          <a href="/hesap/siparisler">Tümünü gör</a>
        </div>
        ${recentOrders.length
          ? html`<ul class="mini-orders">
              ${recentOrders.map(
                (o) => html`<li>
                  <a href="/hesap/siparisler/${o.number}">
                    <span class="num">${o.number}</span>
                    <span class="date">${formatDate(o.created_at)}</span>
                    <span class="badge ${o.status}">${ORDER_STATUSES[o.status] || o.status}</span>
                    <span class="amount">${price(o.total, ctx.settings.currency_suffix)}</span>
                  </a>
                </li>`
              )}
            </ul>`
          : html`<p class="muted">Henüz bir siparişiniz yok.</p>`}
      </section>

      <section class="account-panel">
        <div class="panel-head">
          <h2>Varsayılan Adres</h2>
          <a href="/hesap/adresler">Yönet</a>
        </div>
        ${defaultAddress
          ? html`<address class="mini-address">
              <strong>${defaultAddress.title}</strong>
              <span>${defaultAddress.name}</span>
              <span>${defaultAddress.address}</span>
              <span>${defaultAddress.district} / ${defaultAddress.city} ${defaultAddress.zip}</span>
              <span>${defaultAddress.phone}</span>
            </address>`
          : html`<p class="muted">Henüz kayıtlı bir adresiniz yok.</p>
              <a class="btn sm light inline" href="/hesap/adresler">Adres ekle</a>`}
      </section>
    </div>
  `;
}

/* ------------------------------------------------------------------ */
/* siparişler                                                          */
/* ------------------------------------------------------------------ */

export function ordersListView(ctx, { orders, page: current, totalPages }) {
  if (!orders.length) {
    return emptyState('Henüz siparişiniz yok', 'Verdiğiniz siparişler burada listelenecek.', '/collections/all', 'Alışverişe başla');
  }
  return html`
    <div class="table-scroll">
      <table class="table">
        <thead>
          <tr>
            <th>Sipariş No</th>
            <th>Tarih</th>
            <th>Durum</th>
            <th>Tutar</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${orders.map(
            (o) => html`<tr>
              <td>${o.number}</td>
              <td>${formatDate(o.created_at)}</td>
              <td><span class="badge ${o.status}">${ORDER_STATUSES[o.status] || o.status}</span></td>
              <td>${price(o.total, ctx.settings.currency_suffix)}</td>
              <td><a class="link-sm" href="/hesap/siparisler/${o.number}">Detay</a></td>
            </tr>`
          )}
        </tbody>
      </table>
    </div>
    ${pagination(current, totalPages, (n) => `/hesap/siparisler?page=${n}`)}
  `;
}

const STEP_ORDER = ['pending', 'preparing', 'shipped', 'delivered'];
const STEP_LABELS = ['Alındı', 'Hazırlanıyor', 'Kargoda', 'Teslim Edildi'];

function orderSteps(order) {
  if (['cancelled', 'refunded'].includes(order.status)) {
    return html`<div class="badge ${order.status}" style="font-size:var(--fs-sm);padding:8px 14px">
      ${ORDER_STATUSES[order.status]}
    </div>`;
  }
  const effective = order.status === 'paid' ? 'pending' : order.status;
  const currentIndex = Math.max(0, STEP_ORDER.indexOf(effective));
  return html`
    <ol class="order-steps">
      ${STEP_LABELS.map(
        (label, i) => html`<li class="${i <= currentIndex ? 'done' : ''} ${i === currentIndex ? 'current' : ''}">
          <span class="dot"></span><span>${label}</span>
        </li>`
      )}
    </ol>
  `;
}

export function orderDetailView(ctx, { order }) {
  const { settings } = ctx;
  return html`
    ${orderSteps(order)}

    <div class="order-detail-grid">
      <section class="account-panel">
        <div class="panel-head">
          <h2>Ürünler</h2>
        </div>
        <ul class="order-items">
          ${order.items.map(
            (item) => html`<li>
              <img src="${item.image || '/img/placeholder.svg'}" alt="${item.title}" loading="lazy" />
              <div class="info">
                <span class="title">${item.title}</span>
                <span class="muted">${[item.color, item.size].filter(Boolean).join(' · ')}</span>
                <span class="muted">${item.qty} adet</span>
              </div>
              <div class="line-total">${price(item.price * item.qty, settings.currency_suffix)}</div>
            </li>`
          )}
        </ul>
        <div class="order-totals">
          <div><span>Ara Toplam</span><span>${price(order.subtotal, settings.currency_suffix)}</span></div>
          ${order.discount > 0
            ? html`<div><span>İndirim ${order.coupon_code ? `(${order.coupon_code})` : ''}</span>
                <span>-${price(order.discount, settings.currency_suffix)}</span></div>`
            : ''}
          <div><span>Kargo</span><span>${order.shipping > 0 ? price(order.shipping, settings.currency_suffix) : 'Ücretsiz'}</span></div>
          <div class="grand"><span>Toplam</span><span>${price(order.total, settings.currency_suffix)}</span></div>
        </div>

        <div class="order-actions">
          <form method="post" action="/hesap/siparisler/${order.number}/tekrar-siparis">
            <input type="hidden" name="_csrf" value="${ctx.csrf}" />
            <button class="btn sm light" type="submit">Tekrar sipariş ver</button>
          </form>
          ${order.status === 'pending'
            ? html`<form method="post" action="/hesap/siparisler/${order.number}/iptal">
                <input type="hidden" name="_csrf" value="${ctx.csrf}" />
                <button class="btn sm light" type="submit">Siparişi iptal et</button>
              </form>`
            : ''}
        </div>
      </section>

      <section class="account-panel">
        <div class="panel-head"><h2>Teslimat Adresi</h2></div>
        <address class="mini-address">
          <span>${order.name}</span>
          <span>${order.phone}</span>
          <span>${order.ship_address}</span>
          <span>${order.ship_district} / ${order.ship_city} ${order.ship_zip}</span>
        </address>

        <div class="panel-head"><h2>Fatura Bilgisi</h2></div>
        <address class="mini-address">
          ${order.bill_same
            ? html`<span class="muted">Teslimat adresiyle aynı</span>`
            : html`<span>${order.bill_name}</span><span>${order.bill_address}</span>
                <span>${order.bill_district} / ${order.bill_city} ${order.bill_zip}</span>`}
          ${order.invoice_type === 'kurumsal'
            ? html`<span class="muted">${order.company} · ${order.tax_office} / ${order.tax_no}</span>`
            : order.tc_no
              ? html`<span class="muted">TC: ${order.tc_no}</span>`
              : ''}
        </address>

        ${order.tracking_no
          ? html`<div class="panel-head"><h2>Kargo Takip</h2></div>
              <p>${order.carrier ? `${order.carrier} · ` : ''}${order.tracking_no}</p>`
          : ''}

        <div class="panel-head"><h2>Sipariş Geçmişi</h2></div>
        <ul class="order-events">
          ${order.events.map(
            (ev) => html`<li><span class="muted">${formatDate(ev.created_at)}</span><span>${ev.message}</span></li>`
          )}
        </ul>
      </section>
    </div>
  `;
}

/* ------------------------------------------------------------------ */
/* adresler                                                             */
/* ------------------------------------------------------------------ */

function cityOptions(selected) {
  return html`<option value="">İl seçin</option>
    ${TR_CITIES.map((c) => html`<option value="${c}" ${c === selected ? 'selected' : ''}>${c}</option>`)}`;
}

function addressForm({ ctx, address = {}, action, error = '', submitLabel = 'Kaydet' }) {
  return html`
    <form class="address-form" method="post" action="${action}">
      <input type="hidden" name="_csrf" value="${ctx.csrf}" />
      ${error ? html`<div class="inline-error">${error}</div>` : ''}
      <div class="form-grid two">
        <label class="field">
          <span>Adres Başlığı</span>
          <input type="text" name="title" value="${address.title || ''}" placeholder="Ev, İş…" />
        </label>
        <label class="field">
          <span>Ad Soyad</span>
          <input type="text" name="name" required value="${address.name || ''}" />
        </label>
      </div>
      <div class="form-grid two">
        <label class="field">
          <span>Telefon</span>
          <input type="tel" name="phone" required value="${address.phone || ''}" placeholder="05xx xxx xx xx" />
        </label>
        <label class="field">
          <span>Posta Kodu</span>
          <input type="text" name="zip" value="${address.zip || ''}" />
        </label>
      </div>
      <label class="field">
        <span>Adres</span>
        <textarea name="address" required>${address.address || ''}</textarea>
      </label>
      <div class="form-grid two">
        <label class="field">
          <span>İlçe</span>
          <input type="text" name="district" required value="${address.district || ''}" />
        </label>
        <label class="field">
          <span>İl</span>
          <select name="city" required>${cityOptions(address.city)}</select>
        </label>
      </div>
      <label class="check">
        <input type="checkbox" name="is_default" value="1" ${address.is_default ? 'checked' : ''} />
        <span>Varsayılan adresim yap</span>
      </label>
      <div class="address-form-actions">
        <button class="btn sm solid" type="submit">${submitLabel}</button>
      </div>
    </form>
  `;
}

export function addressesView(ctx, { addresses, editingId = null, error = '' }) {
  return html`
    <div class="address-grid">
      ${addresses.map((a) =>
        editingId === a.id
          ? html`<div class="address-card is-editing">
              ${addressForm({ ctx, address: a, action: `/hesap/adresler/${a.id}`, error, submitLabel: 'Güncelle' })}
              <a class="link-sm" href="/hesap/adresler">Vazgeç</a>
            </div>`
          : html`<div class="address-card">
              ${a.is_default ? html`<span class="badge paid">Varsayılan</span>` : ''}
              <strong>${a.title || 'Adresim'}</strong>
              <span>${a.name}</span>
              <span>${a.address}</span>
              <span>${a.district} / ${a.city} ${a.zip}</span>
              <span>${a.phone}</span>
              <div class="address-card-actions">
                <a class="link-sm" href="/hesap/adresler?edit=${a.id}">Düzenle</a>
                <form method="post" action="/hesap/adresler/${a.id}/sil">
                  <input type="hidden" name="_csrf" value="${ctx.csrf}" />
                  <button class="link-sm" type="submit">Sil</button>
                </form>
              </div>
            </div>`
      )}

      <details class="address-card new-address" ${addresses.length === 0 || editingId === 'new' ? 'open' : ''}>
        <summary>${icons.plus}<span>Yeni adres ekle</span></summary>
        ${addressForm({ ctx, action: '/hesap/adresler', error: editingId === 'new' ? error : '', submitLabel: 'Adresi Kaydet' })}
      </details>
    </div>
  `;
}

/* ------------------------------------------------------------------ */
/* bilgilerim                                                           */
/* ------------------------------------------------------------------ */

export function profileView(ctx, { customer, profileError = '', passwordError = '' }) {
  return html`
    <div class="account-panels stack-panels">
      <section class="account-panel">
        <div class="panel-head"><h2>Profil Bilgileri</h2></div>
        <form method="post" action="/hesap/bilgilerim">
          <input type="hidden" name="_csrf" value="${ctx.csrf}" />
          <input type="hidden" name="form" value="profile" />
          ${profileError ? html`<div class="inline-error">${profileError}</div>` : ''}
          <div class="form-grid two">
            <label class="field">
              <span>Ad Soyad</span>
              <input type="text" name="name" required value="${customer.name || ''}" />
            </label>
            <label class="field">
              <span>Telefon</span>
              <input type="tel" name="phone" value="${customer.phone || ''}" placeholder="05xx xxx xx xx" />
            </label>
          </div>
          <label class="field">
            <span>E-posta</span>
            <input type="email" name="email" required value="${customer.email || ''}" />
          </label>
          <label class="check">
            <input type="checkbox" name="accepts_marketing" value="1" ${customer.accepts_marketing ? 'checked' : ''} />
            <span>Kampanya ve yeniliklerden e-posta ile haberdar olmak istiyorum.</span>
          </label>
          <button class="btn sm solid" type="submit">Bilgileri Güncelle</button>
        </form>
      </section>

      <section class="account-panel">
        <div class="panel-head"><h2>Parola Değiştir</h2></div>
        <form method="post" action="/hesap/bilgilerim">
          <input type="hidden" name="_csrf" value="${ctx.csrf}" />
          <input type="hidden" name="form" value="password" />
          ${passwordError ? html`<div class="inline-error">${passwordError}</div>` : ''}
          <label class="field">
            <span>Mevcut Parola</span>
            <input type="password" name="current_password" required autocomplete="current-password" />
          </label>
          <div class="form-grid two">
            <label class="field">
              <span>Yeni Parola</span>
              <input type="password" name="new_password" required minlength="8" autocomplete="new-password" />
            </label>
            <label class="field">
              <span>Yeni Parola (tekrar)</span>
              <input type="password" name="new_password2" required minlength="8" autocomplete="new-password" />
            </label>
          </div>
          <button class="btn sm solid" type="submit">Parolayı Değiştir</button>
        </form>
      </section>
    </div>
  `;
}
