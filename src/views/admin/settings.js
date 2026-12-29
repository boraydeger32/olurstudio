import { html, price, formatDate } from '../../lib/html.js';
import { pageTitle, card, pageHelp } from './shell.js';

/* ------------------------------- ayarlar -------------------------------- */

const text = (settings, name, label, hint = '', type = 'text') => html`
  <label class="field"><span>${label}</span>
    <input type="${type}" name="${name}" value="${settings[name] ?? ''}" />
    ${hint ? html`<span class="hint">${hint}</span>` : ''}</label>
`;

const area = (settings, name, label, hint = '') => html`
  <label class="field"><span>${label}</span><textarea name="${name}">${settings[name] ?? ''}</textarea>
    ${hint ? html`<span class="hint">${hint}</span>` : ''}</label>
`;

const toggle = (settings, name, label) => html`
  <label class="check"><input type="checkbox" name="${name}" value="1" ${settings[name] === '1' ? 'checked' : ''} />
    ${label}</label>
`;

export function settingsView(ctx, { settings }) {
  const t = (...args) => text(settings, ...args);
  const a = (...args) => area(settings, ...args);
  const c = (...args) => toggle(settings, ...args);

  return html`
    ${pageTitle('Mağaza Ayarları', {
      sub: 'Mağazanın kimliği, ticaret kuralları, ödeme ve e-posta yapılandırması',
    })}

    ${pageHelp(
      'Buradaki alanlar sitenin her yerini etkiler. Bir bölümü değiştirip sayfanın altındaki ' +
        '“Ayarları kaydet” düğmesine basman yeterli — sekmeler arasında geçiş yapsan bile ' +
        'tüm değişiklikler birlikte kaydedilir.'
    )}

    <form method="post" action="/admin/ayarlar" enctype="multipart/form-data">
      <input type="hidden" name="_csrf" value="${ctx.csrf}" />

      <div class="tabs" data-tabs>
        <div class="tab-nav" role="tablist">
          <button type="button" class="is-active" data-tab-btn="marka">Marka ve görünüm</button>
          <button type="button" data-tab-btn="ticaret">Ticaret kuralları</button>
          <button type="button" data-tab-btn="metin">Site metinleri</button>
          <button type="button" data-tab-btn="iletisim">İletişim ve kurumsal</button>
          <button type="button" data-tab-btn="odeme">Ödeme</button>
          <button type="button" data-tab-btn="eposta">E-posta</button>
          <button type="button" data-tab-btn="ileri">Arama motoru ve çerez</button>
        </div>

      <div class="tab-panel is-active" data-tab-panel="marka">
      ${card(
        'Marka',
        html`<div class="form-grid cols-2">
            ${t('site_name', 'Site adı')} ${t('site_domain', 'Alan adı')}
            ${t('site_url', 'Tam adres (SEO için)', 'Örn: https://olurstudio.com')}
            ${t('seo_title_suffix', 'Başlık soneki')}
            ${t('logo_text', 'Logo – ana kelime', 'Yalnızca metin yedeği için')}
            ${t('logo_suffix', 'Logo – küçük ek', 'Yalnızca metin yedeği için')}
          </div>
          <div class="form-grid cols-3" style="margin-top:14px">
            ${t('logo_image', 'Logo (koyu zemin üzeri açık sayfalar için)', 'Boşsa /img/brand/logo.png')}
            ${t('logo_image_light', 'Logo – açık/krem varyant', 'Boşsa /img/brand/logo-light.png')}
            ${t('logo_footer', 'Alt bilgi logosu', 'Boşsa açık varyant kullanılır')}
          </div>
          <div class="form-grid cols-3" style="margin-top:10px;align-items:end">
            <div style="background:var(--sand);padding:12px;border-radius:var(--radius-sm)">
              <img src="${settings.logo_image || '/img/brand/logo.png'}" alt="" style="height:34px;width:auto" />
            </div>
            <div style="background:var(--brown);padding:12px;border-radius:var(--radius-sm)">
              <img src="${settings.logo_image_light || '/img/brand/logo-light.png'}" alt="" style="height:34px;width:auto" />
            </div>
            <div style="background:var(--brown);padding:12px;border-radius:var(--radius-sm)">
              <img src="${settings.logo_footer || settings.logo_image_light || '/img/brand/logo-light.png'}" alt="" style="height:58px;width:auto" />
            </div>
          </div>
          <p class="hint" style="margin-top:8px">
            Yeni logo yüklemek için <a href="/admin/medya">Medya</a> bölümünden dosyayı yükleyip adresini
            buraya yapıştırın. Saydam zeminli PNG veya SVG önerilir.
          </p>
          <div class="form-grid" style="margin-top:14px">${a('tagline', 'Marka açıklaması (SEO)')}</div>`
      )}

      ${card(
        'Üst duyuru çubuğu',
        html`<div class="form-grid cols-2">
          ${t('announcement', 'Duyuru metni')} ${c('announcement_active', 'Duyuru çubuğunu göster')}
        </div>`
      )}

      </div>

      <div class="tab-panel" data-tab-panel="ticaret">
      ${card(
        'Ticaret kuralları',
        html`<div class="form-grid cols-4">
            ${t('currency_suffix', 'Para birimi eki')} ${t('currency_code', 'Para birimi kodu', 'TRY')}
            ${t('free_shipping_threshold', 'Ücretsiz kargo limiti', '0 = kapalı', 'number')}
            ${t('cod_fee', 'Kapıda ödeme ücreti', '', 'number')}
            ${t('tax_rate', 'KDV oranı (%)', '', 'number')}
            ${t('low_stock_threshold', 'Düşük stok eşiği', '', 'number')}
          </div>
          <div class="form-grid cols-3" style="margin-top:14px">
            ${c('reviews_enabled', 'Ürün yorumları açık')}
            ${c('reviews_auto_approve', 'Yorumlar otomatik onaylansın')}
            ${c('wishlist_enabled', 'Favoriler açık')}
          </div>`
      )}

      </div>

      <div class="tab-panel" data-tab-panel="metin">
      ${card(
        'Ürün sayfası metinleri',
        html`<div class="form-grid">
          ${a('shipping_info', 'Kargo ve teslimat')} ${a('return_info', 'İade koşulları')}
          ${a('care_info', 'Varsayılan kumaş/bakım')} ${t('quote_text', 'Kayan yazı / slogan')}
        </div>`
      )}

      ${card(
        'Bülten',
        html`<div class="form-grid cols-2">${t('newsletter_title', 'Başlık')} ${t('newsletter_text', 'Açıklama')}</div>`
      )}

      </div>

      <div class="tab-panel" data-tab-panel="iletisim">
      ${card(
        'İletişim ve kurumsal',
        html`<div class="form-grid cols-2">
          ${t('contact_email', 'E-posta')} ${t('contact_phone', 'Telefon')}
          ${t('contact_address', 'Adres')} ${t('company_legal_name', 'Ticari unvan')}
          ${t('company_tax_office', 'Vergi dairesi')} ${t('company_tax_no', 'Vergi no')}
          ${t('company_mersis', 'MERSİS no')}
          ${t('instagram', 'Instagram')} ${t('tiktok', 'TikTok')} ${t('pinterest', 'Pinterest')}
          ${t('whatsapp', 'WhatsApp bağlantısı')}
        </div>`
      )}

      ${card(
        'Banka / Havale bilgileri',
        html`<div class="form-grid cols-3">
          ${t('bank_name', 'Banka')} ${t('bank_account_name', 'Hesap adı')} ${t('bank_iban', 'IBAN')}
        </div>`
      )}

      </div>

      <div class="tab-panel" data-tab-panel="odeme">
      ${card(
        'Ödeme',
        html`<div class="form-grid cols-3">
            <label class="field"><span>Aktif sağlayıcı</span>
              <select name="payment_provider">
                ${[
                  ['test', 'Test sağlayıcı (gerçek tahsilat yok)'],
                  ['iyzico', 'iyzico'],
                  ['paytr', 'PayTR'],
                ].map(([value, label]) => html`<option value="${value}" ${settings.payment_provider === value ? 'selected' : ''}>${label}</option>`)}
              </select></label>
            ${c('payment_test_mode', 'Test modu')}
            ${c('enable_card_payment', 'Kart ile ödeme açık')}
            ${c('enable_bank_transfer', 'Havale/EFT açık')}
            ${c('enable_cod', 'Kapıda ödeme açık')}
          </div>
          <div class="form-grid cols-3" style="margin-top:14px">
            ${t('iyzico_api_key', 'iyzico API key')} ${t('iyzico_secret_key', 'iyzico secret key', '', 'password')}
            ${t('iyzico_base_url', 'iyzico adresi')}
            ${t('paytr_merchant_id', 'PayTR merchant id')}
            ${t('paytr_merchant_key', 'PayTR merchant key', '', 'password')}
            ${t('paytr_merchant_salt', 'PayTR merchant salt', '', 'password')}
          </div>
          <p class="hint" style="margin-top:10px">
            Anahtarlar boşken test sağlayıcı kullanılır; sipariş oluşur ama gerçek tahsilat yapılmaz.
          </p>`
      )}

      </div>

      <div class="tab-panel" data-tab-panel="eposta">
      ${card(
        'E-posta (SMTP)',
        html`<div class="form-grid cols-3">
            ${t('smtp_host', 'Sunucu')} ${t('smtp_port', 'Port', '587 veya 465', 'number')}
            ${c('smtp_secure', 'SSL (465) kullan')}
            ${t('smtp_user', 'Kullanıcı')} ${t('smtp_pass', 'Parola', '', 'password')}
            ${t('smtp_from', 'Gönderen')}
          </div>
          <p class="hint" style="margin-top:10px">
            SMTP boşsa e-postalar yalnızca kuyruğa yazılır; <a href="/admin/eposta">E-posta kuyruğu</a>nda görülebilir.
          </p>`
      )}

      </div>

      <div class="tab-panel" data-tab-panel="ileri">
      ${card(
        'SEO ve ölçümleme',
        html`<div class="form-grid cols-3">
          ${t('seo_default_image', 'Varsayılan paylaşım görseli')}
          ${t('google_analytics_id', 'Google Analytics ID')}
          ${t('meta_pixel_id', 'Meta Pixel ID')}
        </div>`
      )}

      ${card(
        'Çerez bildirimi',
        html`<div class="form-grid cols-2">
          ${c('cookie_notice_active', 'Çerez bildirimini göster')} ${t('cookie_notice_text', 'Metin')}
        </div>`
      )}

      </div>
      </div>

      <div class="sticky-actions"><button class="btn" type="submit">Ayarları kaydet</button></div>
    </form>

    ${card(
      'Yönetici parolası',
      html`<form method="post" action="/admin/parola" class="form-grid cols-4" style="align-items:end">
        <input type="hidden" name="_csrf" value="${ctx.csrf}" />
        <label class="field"><span>Mevcut parola</span><input type="password" name="current" required /></label>
        <label class="field"><span>Yeni parola</span><input type="password" name="next" required minlength="8" /></label>
        <label class="field"><span>Yeni parola (tekrar)</span><input type="password" name="next2" required minlength="8" /></label>
        <div><button class="btn ghost" type="submit">Parolayı değiştir</button></div>
      </form>`
    )}
  `;
}

/* -------------------------------- sayfalar ------------------------------ */

export function pageListView(ctx, { pages }) {
  return html`
    ${pageHelp(
      'İade politikası, mesafeli satış sözleşmesi, gizlilik gibi bilgi sayfaları. Kurulumla gelen ' +
        'metinler örnek taslaktır — yayına almadan önce kendi bilgilerinle güncellemelisin.'
    )}
    ${pageTitle('Bilgi Sayfaları', {
      sub: `${pages.length} kayıt`,
      actions: html`<a class="btn" href="/admin/sayfalar/yeni">+ Yeni sayfa</a>`,
    })}
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Başlık</th><th>Adres</th><th>Alt menü</th><th></th></tr></thead>
        <tbody>
          ${pages.map(
            (p) => html`<tr>
              <td><a href="/admin/sayfalar/${p.id}"><strong>${p.title}</strong></a></td>
              <td class="muted">/pages/${p.slug}</td>
              <td><span class="badge ${p.in_footer ? 'on' : ''}">${p.in_footer ? 'Evet' : 'Hayır'}</span></td>
              <td class="right">
                <a class="btn ghost sm" href="/pages/${p.slug}" target="_blank" rel="noopener">Gör</a>
                <a class="btn ghost sm" href="/admin/sayfalar/${p.id}">Düzenle</a>
              </td>
            </tr>`
          )}
        </tbody>
      </table>
    </div>
  `;
}

export function pageFormView(ctx, { pageRow = null }) {
  const isNew = !pageRow;
  const v = (key, fallback = '') => (pageRow ? pageRow[key] ?? fallback : fallback);
  return html`
    ${pageTitle(isNew ? 'Yeni Sayfa' : v('title'), {
      actions: html`<a class="btn ghost" href="/admin/sayfalar">Listeye dön</a>`,
    })}
    <form method="post" action="${isNew ? '/admin/sayfalar/yeni' : `/admin/sayfalar/${pageRow.id}`}">
      <input type="hidden" name="_csrf" value="${ctx.csrf}" />
      ${card(
        '',
        html`<div class="form-grid">
          <div class="form-grid cols-2">
            <label class="field"><span>Başlık *</span><input type="text" name="title" required value="${v('title')}" /></label>
            <label class="field"><span>URL (slug)</span><input type="text" name="slug" value="${v('slug')}" /></label>
          </div>
          <label class="field"><span>İçerik</span>
            <textarea name="body" style="min-height:340px">${v('body')}</textarea>
            <span class="hint">Düz metin; boş satırlar paragraf olarak gösterilir.</span></label>
          <div class="form-grid cols-2">
            <label class="field"><span>SEO başlığı</span><input type="text" name="seo_title" value="${v('seo_title')}" /></label>
            <label class="field"><span>SEO açıklaması</span><input type="text" name="seo_description" value="${v('seo_description')}" /></label>
          </div>
          <div class="form-grid cols-2">
            <label class="field"><span>Sıra</span><input type="number" name="position" value="${v('position', 0)}" /></label>
            <label class="check"><input type="checkbox" name="in_footer" value="1" ${isNew || v('in_footer') ? 'checked' : ''} /> Alt menüde göster</label>
          </div>
        </div>`
      )}
      <div class="sticky-actions">
        ${!isNew
          ? html`<button class="btn danger" type="submit" formaction="/admin/sayfalar/${pageRow.id}/sil"
              data-confirm="Sayfa silinsin mi?">Sil</button>`
          : ''}
        <button class="btn" type="submit">Kaydet</button>
      </div>
    </form>
  `;
}

/* -------------------------------- müşteriler ---------------------------- */

export function customerListView(ctx, { customers, search }) {
  const { settings } = ctx;
  return html`
    ${pageTitle('Müşteriler', { sub: `${customers.length} kayıt` })}
    <form class="toolbar" method="get">
      <input type="search" name="q" value="${search}" placeholder="Ad veya e-posta…" />
      <button class="btn ghost sm" type="submit">Ara</button>
      ${search ? html`<a class="btn ghost sm" href="/admin/musteriler">Temizle</a>` : ''}
      <span class="spacer"></span>
      <a class="btn ghost sm" href="/admin/musteriler.csv">CSV indir</a>
    </form>
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Ad</th><th>E-posta</th><th>Telefon</th><th class="right">Sipariş</th>
          <th class="right">Harcama</th><th>Bülten</th><th>Kayıt</th></tr></thead>
        <tbody>
          ${customers.length
            ? customers.map(
                (c) => html`<tr>
                  <td><a href="/admin/musteriler/${c.id}"><strong>${c.name || '—'}</strong></a></td>
                  <td>${c.email}</td>
                  <td class="muted">${c.phone || '—'}</td>
                  <td class="right num">${c.order_count}</td>
                  <td class="right num nowrap">${price(c.spent, settings.currency_suffix)}</td>
                  <td>${c.accepts_marketing ? html`<span class="badge on">Evet</span>` : html`<span class="badge">Hayır</span>`}</td>
                  <td class="muted nowrap">${formatDate(c.created_at)}</td>
                </tr>`
              )
            : html`<tr><td colspan="7"><div class="empty-state">Müşteri bulunamadı.</div></td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}

export function customerDetailView(ctx, { customer, orders, addresses }) {
  const { settings } = ctx;
  return html`
    ${pageTitle(customer.name || customer.email, {
      sub: customer.email,
      actions: html`<a class="btn ghost" href="/admin/musteriler">Listeye dön</a>`,
    })}
    <div class="layout-2">
      <div>
        ${card(
          'Siparişler',
          orders.length
            ? html`<table class="table">
                <thead><tr><th>No</th><th>Tarih</th><th>Durum</th><th class="right">Tutar</th></tr></thead>
                <tbody>
                  ${orders.map(
                    (o) => html`<tr>
                      <td><a href="/admin/siparisler/${o.id}">${o.number}</a></td>
                      <td class="muted nowrap">${formatDate(o.created_at)}</td>
                      <td><span class="badge ${o.status}">${o.status}</span></td>
                      <td class="right nowrap">${price(o.total, settings.currency_suffix)}</td>
                    </tr>`
                  )}
                </tbody>
              </table>`
            : html`<div class="empty-state">Sipariş yok.</div>`
        )}
        ${card(
          'Adresler',
          addresses.length
            ? html`<div class="grid-2">
                ${addresses.map(
                  (a) => html`<div style="font-size:13px;line-height:1.8;border:1px solid var(--line);border-radius:8px;padding:12px">
                    <strong>${a.title}</strong><br />${a.name} · ${a.phone}<br />${a.address}<br />${a.district} / ${a.city} ${a.zip}
                  </div>`
                )}
              </div>`
            : html`<div class="empty-state">Kayıtlı adres yok.</div>`
        )}
      </div>
      <div>
        ${card(
          'Müşteri notu',
          html`<form method="post" action="/admin/musteriler/${customer.id}" class="form-grid">
            <input type="hidden" name="_csrf" value="${ctx.csrf}" />
            <label class="field"><textarea name="note">${customer.note}</textarea></label>
            <label class="check"><input type="checkbox" name="accepts_marketing" value="1"
              ${customer.accepts_marketing ? 'checked' : ''} /> Bülten izni var</label>
            <button class="btn" type="submit">Kaydet</button>
          </form>`
        )}
        ${card(
          'Özet',
          html`<div style="font-size:13px;line-height:2">
            Kayıt: ${formatDate(customer.created_at)}<br />
            Son giriş: ${customer.last_login ? formatDate(customer.last_login) : '—'}<br />
            Sipariş: ${orders.length}
          </div>`
        )}
      </div>
    </div>
  `;
}

/* --------------------------------- kargo -------------------------------- */

export function shippingView(ctx, { methods }) {
  const { settings } = ctx;
  return html`
    ${pageTitle('Kargo Seçenekleri', { sub: 'Ödeme adımında müşteriye sunulan teslimat seçenekleri' })}

    ${pageHelp(
      'Müşteri ödeme adımında bu seçeneklerden birini seçer. “Ücretsiz limiti” alanına yazdığın ' +
        'tutarın üzerindeki sepetlerde o yöntemin kargo ücreti alınmaz; 0 yazarsan her zaman ücretlidir.'
    )}
    ${card(
      '',
      html`<form method="post" action="/admin/kargo">
        <input type="hidden" name="_csrf" value="${ctx.csrf}" />
        <table class="table">
          <thead><tr><th>Ad</th><th>Açıklama</th><th>Ücret</th><th>Ücretsiz limiti</th><th>Süre</th>
            <th>Sıra</th><th>Aktif</th><th></th></tr></thead>
          <tbody>
            ${methods.map(
              (m) => html`<tr>
                <td><input type="hidden" name="id_${m.id}" value="${m.id}" />
                  <input type="text" name="name_${m.id}" value="${m.name}" /></td>
                <td><input type="text" name="description_${m.id}" value="${m.description}" /></td>
                <td><input type="number" step="0.01" name="price_${m.id}" value="${m.price}" style="width:110px" /></td>
                <td><input type="number" step="0.01" name="free_${m.id}" value="${m.free_threshold}" style="width:120px" /></td>
                <td><input type="text" name="eta_${m.id}" value="${m.eta}" style="width:140px" /></td>
                <td><input type="number" name="position_${m.id}" value="${m.position}" style="width:70px" /></td>
                <td><input type="checkbox" name="active_${m.id}" value="1" ${m.is_active ? 'checked' : ''} /></td>
                <td class="right"><button class="btn danger sm" type="submit"
                  formaction="/admin/kargo/${m.id}/sil" data-confirm="Yöntem silinsin mi?">Sil</button></td>
              </tr>`
            )}
          </tbody>
        </table>
        <div class="sticky-actions"><button class="btn" type="submit">Kaydet</button></div>
      </form>`
    )}
    ${card(
      'Yeni yöntem ekle',
      html`<form method="post" action="/admin/kargo/yeni" class="form-grid cols-4" style="align-items:end">
        <input type="hidden" name="_csrf" value="${ctx.csrf}" />
        <label class="field"><span>Ad *</span><input type="text" name="name" required placeholder="Standart Kargo" /></label>
        <label class="field"><span>Ücret (${settings.currency_suffix})</span><input type="number" step="0.01" name="price" value="0" /></label>
        <label class="field"><span>Ücretsiz limiti</span><input type="number" step="0.01" name="free_threshold" value="0" /></label>
        <div><button class="btn ghost" type="submit">Ekle</button></div>
      </form>`
    )}
  `;
}

/* ------------------------------ e-posta kuyruğu ------------------------- */

export function emailQueueView(ctx, { emails }) {
  return html`
    ${pageTitle('Giden E-postalar', { sub: `${emails.length} kayıt` })}

    ${pageHelp(
      'Sipariş onayı, kargo bildirimi gibi otomatik e-postalar burada listelenir. Mağaza ' +
        'Ayarları’nda SMTP bilgileri boşsa e-postalar gönderilmez, yalnızca kuyrukta görünür.',
      { href: '/admin/ayarlar', label: 'SMTP ayarları' }
    )}
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Alıcı</th><th>Konu</th><th>Şablon</th><th>Durum</th><th>Tarih</th></tr></thead>
        <tbody>
          ${emails.length
            ? emails.map(
                (e) => html`<tr>
                  <td>${e.to_email}</td>
                  <td>${e.subject}</td>
                  <td class="muted">${e.template || '—'}</td>
                  <td><span class="badge ${e.status === 'sent' ? 'on' : e.status === 'failed' ? 'failed' : 'pending'}">${e.status}</span>
                    ${e.error ? html`<div class="muted" style="font-size:11px">${e.error}</div>` : ''}</td>
                  <td class="muted nowrap">${formatDate(e.created_at)}</td>
                </tr>`
              )
            : html`<tr><td colspan="5"><div class="empty-state">Kuyrukta e-posta yok.</div></td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}
