import { html, price, formatDate } from '../../lib/html.js';
import { pageTitle, card, pageHelp, emptyState } from './shell.js';
import { stars } from '../layout.js';

/**
 * Yönetim paneli — kupon, yorum, bülten ve ana sayfa bölümü görünümleri.
 * Sahibi: pazarlama modülü.
 */

/* ======================================================================== */
/* kuponlar                                                                 */
/* ======================================================================== */

const COUPON_TYPES = {
  percent: 'Yüzde indirim',
  fixed: 'Sabit tutar',
  free_shipping: 'Ücretsiz kargo',
};

function couponStatus(c) {
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  if (!c.is_active) return { label: 'Pasif', cls: 'off' };
  if (c.ends_at && c.ends_at < now) return { label: 'Süresi doldu', cls: 'off' };
  if (c.usage_limit > 0 && c.used_count >= c.usage_limit) return { label: 'Limit doldu', cls: 'off' };
  if (c.starts_at && c.starts_at > now) return { label: 'Henüz başlamadı', cls: 'pending' };
  return { label: 'Aktif', cls: 'on' };
}

/** 'YYYY-MM-DD HH:MM:SS' -> 'YYYY-MM-DDTHH:MM' (datetime-local girişi için) */
function toLocalInput(value) {
  if (!value) return '';
  return String(value).replace(' ', 'T').slice(0, 16);
}

export function couponListView(ctx, { coupons, status }) {
  const { settings } = ctx;
  return html`
    ${pageHelp(
      'Kuponlar sepet sayfasındaki “indirim kodu” alanında kullanılır. Bir kuponu silmek yerine ' +
        '“Aktif” kutusunu kaldırarak geçici olarak kapatabilirsin.'
    )}
    ${pageTitle('İndirim Kuponları', {
      sub: `${coupons.length} kayıt`,
      actions: html`<a class="btn" href="/admin/kuponlar/yeni">+ Yeni kupon</a>`,
    })}
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Kod</th><th>Tip</th><th>Değer</th><th>Kullanım</th><th>Durum</th>
            <th class="right">Toplam indirim</th><th></th>
          </tr>
        </thead>
        <tbody>
          ${coupons.length
            ? coupons.map((c) => {
                const st = couponStatus(c);
                return html`<tr>
                  <td><a href="/admin/kuponlar/${c.id}"><strong>${c.code}</strong></a>
                    ${c.description ? html`<div class="muted">${c.description}</div>` : ''}</td>
                  <td class="muted">${COUPON_TYPES[c.type] || c.type}</td>
                  <td class="nowrap">
                    ${c.type === 'percent' ? `%${c.value}` : c.type === 'fixed' ? price(c.value, settings.currency_suffix) : '—'}
                  </td>
                  <td class="num">${c.used_count}${c.usage_limit > 0 ? ` / ${c.usage_limit}` : ''}</td>
                  <td><span class="badge ${st.cls}">${st.label}</span></td>
                  <td class="right nowrap num">${price(c.total_discount || 0, settings.currency_suffix)}</td>
                  <td class="right"><a class="btn ghost sm" href="/admin/kuponlar/${c.id}">Düzenle</a></td>
                </tr>`;
              })
            : html`<tr><td colspan="7"><div class="empty-state">Kupon yok.</div></td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}

export function couponFormView(ctx, { coupon = null }) {
  const isNew = !coupon;
  const v = (key, fallback = '') => (coupon ? (coupon[key] ?? fallback) : fallback);

  return html`
    ${pageTitle(isNew ? 'Yeni Kupon' : coupon.code, {
      actions: html`<a class="btn ghost" href="/admin/kuponlar">Listeye dön</a>`,
    })}
    <form method="post" action="${isNew ? '/admin/kuponlar/yeni' : `/admin/kuponlar/${coupon.id}`}">
      <input type="hidden" name="_csrf" value="${ctx.csrf}" />

      <div class="layout-2">
        <div>
          ${card(
            'Kupon bilgileri',
            html`<div class="form-grid">
              <div class="form-grid cols-2">
                <label class="field"><span>Kod *</span>
                  <input type="text" name="code" required value="${v('code')}" style="text-transform:uppercase"
                    placeholder="OLUR10" /></label>
                <label class="field"><span>Açıklama</span><input type="text" name="description" value="${v('description')}" /></label>
              </div>
              <div class="form-grid cols-2">
                <label class="field"><span>Tip</span>
                  <select name="type">
                    ${Object.entries(COUPON_TYPES).map(
                      ([key, label]) => html`<option value="${key}" ${v('type', 'percent') === key ? 'selected' : ''}>${label}</option>`
                    )}
                  </select></label>
                <label class="field"><span>Değer</span>
                  <input type="number" name="value" step="0.01" min="0" value="${v('value', 0)}" />
                  <span class="hint">Yüzde veya sabit tutar; ücretsiz kargoda kullanılmaz.</span></label>
              </div>
            </div>`
          )}
          ${card(
            'Koşullar',
            html`<div class="form-grid cols-2">
              <label class="field"><span>Minimum sepet tutarı</span>
                <input type="number" name="min_subtotal" step="0.01" min="0" value="${v('min_subtotal', 0)}" /></label>
              <div></div>
              <label class="field"><span>Başlangıç tarihi</span>
                <input type="datetime-local" name="starts_at" value="${toLocalInput(v('starts_at'))}" /></label>
              <label class="field"><span>Bitiş tarihi</span>
                <input type="datetime-local" name="ends_at" value="${toLocalInput(v('ends_at'))}" /></label>
              <label class="field"><span>Toplam kullanım limiti</span>
                <input type="number" name="usage_limit" min="0" value="${v('usage_limit', 0)}" />
                <span class="hint">0 = sınırsız</span></label>
              <label class="field"><span>Kişi başı kullanım limiti</span>
                <input type="number" name="per_customer_limit" min="0" value="${v('per_customer_limit', 0)}" />
                <span class="hint">0 = sınırsız</span></label>
            </div>`
          )}
        </div>
        <div>
          ${card(
            'Yayın',
            html`<label class="check"><input type="checkbox" name="is_active" value="1" ${isNew || v('is_active') ? 'checked' : ''} />
              Aktif</label>`
          )}
          ${!isNew
            ? card(
                'Kullanım',
                html`<div style="font-size:13px;line-height:2">
                  Kullanım: ${v('used_count', 0)}${v('usage_limit', 0) > 0 ? ` / ${v('usage_limit', 0)}` : ''}<br />
                  Oluşturulma: ${formatDate(v('created_at'))}
                </div>`
              )
            : ''}
        </div>
      </div>

      <div class="sticky-actions">
        ${!isNew
          ? html`<button class="btn danger" type="submit" formaction="/admin/kuponlar/${coupon.id}/sil"
              formmethod="post" data-confirm="Kupon silinsin mi?">Sil</button>`
          : ''}
        <button class="btn" type="submit">Kaydet</button>
      </div>
    </form>
  `;
}

/* ======================================================================== */
/* yorumlar                                                                 */
/* ======================================================================== */

export function reviewListView(ctx, { reviews, status }) {
  const tabs = [
    ['', 'Tümü'],
    ['pending', 'Bekleyen'],
    ['approved', 'Onaylı'],
    ['rejected', 'Reddedilen'],
  ];
  return html`
    ${pageTitle('Ürün Yorumları', { sub: `${reviews.length} kayıt` })}

    ${pageHelp(
      'Müşterilerin yazdığı yorumlar önce burada bekler; onayladıkların ürün sayfasında yayınlanır ' +
        've ürünün puan ortalamasına katılır. Yorumların otomatik yayınlanmasını istersen ' +
        'Mağaza Ayarları’ndan açabilirsin.',
      { href: '/admin/ayarlar', label: 'Ayarlara git' }
    )}
    <div class="toolbar">
      ${tabs.map(
        ([key, label]) => html`<a class="btn ${status === key ? '' : 'ghost'} sm" href="/admin/yorumlar${key ? `?status=${key}` : ''}">
          ${label}</a>`
      )}
    </div>
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Ürün</th><th>Puan</th><th>Yorum</th><th>Durum</th><th>Tarih</th><th></th></tr></thead>
        <tbody>
          ${reviews.length
            ? reviews.map(
                (r) => html`<tr>
                  <td><a href="/products/${r.product_slug}" target="_blank" rel="noopener"><strong>${r.product_title}</strong></a>
                    <div class="muted">${r.name || 'Misafir'}${r.email ? ` · ${r.email}` : ''}</div></td>
                  <td>${stars(r.rating)}</td>
                  <td style="max-width:360px">
                    ${r.title ? html`<strong>${r.title}</strong><br />` : ''}
                    <span class="muted">${r.body}</span></td>
                  <td><span class="badge ${r.status}">${{ pending: 'Bekliyor', approved: 'Onaylı', rejected: 'Reddedildi' }[r.status] || r.status}</span></td>
                  <td class="muted nowrap">${formatDate(r.created_at)}</td>
                  <td class="right nowrap">
                    ${r.status !== 'approved'
                      ? html`<form method="post" action="/admin/yorumlar/${r.id}/durum" style="display:inline">
                          <input type="hidden" name="_csrf" value="${ctx.csrf}" />
                          <input type="hidden" name="status" value="approved" />
                          <button class="btn ghost sm" type="submit">Onayla</button>
                        </form>`
                      : ''}
                    ${r.status !== 'rejected'
                      ? html`<form method="post" action="/admin/yorumlar/${r.id}/durum" style="display:inline">
                          <input type="hidden" name="_csrf" value="${ctx.csrf}" />
                          <input type="hidden" name="status" value="rejected" />
                          <button class="btn ghost sm" type="submit">Reddet</button>
                        </form>`
                      : ''}
                    <form method="post" action="/admin/yorumlar/${r.id}/sil" style="display:inline">
                      <input type="hidden" name="_csrf" value="${ctx.csrf}" />
                      <button class="btn danger sm" type="submit" data-confirm="Yorum silinsin mi?">Sil</button>
                    </form>
                  </td>
                </tr>`
              )
            : html`<tr><td colspan="6"><div class="empty-state">Yorum bulunamadı.</div></td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}

/* ======================================================================== */
/* bülten aboneleri                                                        */
/* ======================================================================== */

export function subscriberListView(ctx, { subscribers }) {
  return html`
    ${pageHelp(
      'Sitenin altındaki bülten formundan kaydolan e-posta adresleri. CSV olarak indirip ' +
        'toplu e-posta aracına aktarabilirsin.'
    )}
    ${pageTitle('Bülten Aboneleri', {
      sub: `${subscribers.length} kayıt`,
      actions: html`<a class="btn ghost" href="/admin/aboneler.csv">CSV indir</a>`,
    })}
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>E-posta</th><th>Kaynak</th><th>Tarih</th><th></th></tr></thead>
        <tbody>
          ${subscribers.length
            ? subscribers.map(
                (s) => html`<tr>
                  <td>${s.email}</td>
                  <td class="muted">${s.source}</td>
                  <td class="muted nowrap">${formatDate(s.created_at)}</td>
                  <td class="right">
                    <form method="post" action="/admin/aboneler/${s.id}/sil">
                      <input type="hidden" name="_csrf" value="${ctx.csrf}" />
                      <button class="btn danger sm" type="submit" data-confirm="Abone silinsin mi?">Sil</button>
                    </form>
                  </td>
                </tr>`
              )
            : html`<tr><td colspan="4"><div class="empty-state">Abone yok.</div></td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}

/* ======================================================================== */
/* ana sayfa düzenleyici                                                    */
/* ======================================================================== */

/**
 * Bölüm tipleri. `label` menülerde görünen sade ad, `about` ise bölümün
 * sitede neye benzediğini bir cümleyle anlatır.
 */
const SECTION_TYPES = {
  hero: {
    label: 'Kapak görseli',
    about: 'Sayfanın en üstünde tam ekran görsel; birden fazla görsel eklersen slayt gibi döner.',
  },
  usp: {
    label: 'Avantaj şeridi',
    about: 'Ücretsiz kargo, 14 gün iade, güvenli ödeme ve destek bilgilerini gösteren ince şerit.',
  },
  shelf: {
    label: 'Ürün şeridi',
    about: 'Yan yana dizilmiş, oklarla kaydırılan ürün listesi. Hangi ürünlerin geleceğini aşağıdan seçersin.',
  },
  tiles: {
    label: 'Koleksiyon kutuları',
    about: 'Yan yana büyük koleksiyon görselleri; üzerinde koleksiyonun adı yazar.',
  },
  marquee: {
    label: 'Kayan yazı',
    about: 'Soldan sağa akan tek satırlık slogan şeridi.',
  },
  editorial: {
    label: 'Görsel + metin bloğu',
    about: 'Bir yanda büyük görsel, diğer yanda başlık, açıklama ve düğme.',
  },
  banner: {
    label: 'Geniş pankart',
    about: 'Arka planı görsel olan, ortasında başlık ve düğme bulunan geniş şerit.',
  },
  grid: {
    label: 'Ürün ızgarası',
    about: 'Alt alta satırlar hâlinde ürün kartları (kaydırma yok, hepsi görünür).',
  },
  instagram: {
    label: 'Instagram galerisi',
    about: 'Kare görsellerden oluşan, Instagram hesabına bağlanan galeri.',
  },
};

function sectionLabel(type) {
  return SECTION_TYPES[type]?.label || type;
}

const SOURCE_LABELS = {
  featured: 'Öne çıkanlar',
  new: 'Yeni gelenler',
  popular: 'Çok görüntülenenler',
  collection: 'Belirli koleksiyon',
};

function baseFields(section) {
  const id = section.id;
  return html`
    <div class="form-grid cols-4">
      <label class="field"><span>Başlık</span><input type="text" name="title_${id}" value="${section.title}" /></label>
      <label class="field"><span>Alt başlık</span><input type="text" name="subtitle_${id}" value="${section.subtitle}" /></label>
      <label class="field"><span>Sıra</span><input type="number" name="position_${id}" value="${section.position}" /></label>
      <label class="check" style="align-self:center">
        <input type="checkbox" name="active_${id}" value="1" ${section.is_active ? 'checked' : ''} /> Aktif</label>
    </div>
  `;
}

function typeFields(section) {
  const id = section.id;
  const d = section.data || {};
  switch (section.type) {
    case 'hero':
      return html`<div class="form-grid" style="margin-top:14px">
        <label class="field"><span>Slayt görselleri (her satıra bir adres)</span>
          <textarea name="slides_${id}">${(d.slides || []).map((s) => s.image || s).join('\n')}</textarea></label>
        <div class="form-grid cols-3">
          <label class="field"><span>Üst etiket (eyebrow)</span><input type="text" name="eyebrow_${id}" value="${d.eyebrow || ''}" /></label>
          <label class="field"><span>1. buton metni</span><input type="text" name="cta_text_${id}" value="${d.cta_text || ''}" /></label>
          <label class="field"><span>1. buton bağlantısı</span><input type="text" name="cta_link_${id}" value="${d.cta_link || ''}" /></label>
          <div></div>
          <label class="field"><span>2. buton metni</span><input type="text" name="cta2_text_${id}" value="${d.cta2_text || ''}" /></label>
          <label class="field"><span>2. buton bağlantısı</span><input type="text" name="cta2_link_${id}" value="${d.cta2_link || ''}" /></label>
        </div>
      </div>`;
    case 'shelf':
    case 'grid':
      return html`<div class="form-grid cols-4" style="margin-top:14px">
        <label class="field"><span>Kaynak</span>
          <select name="source_${id}">
            ${Object.entries(SOURCE_LABELS).map(
              ([key, label]) => html`<option value="${key}" ${(d.source || 'featured') === key ? 'selected' : ''}>${label}</option>`
            )}
          </select></label>
        <label class="field"><span>Koleksiyon slug'ı</span>
          <input type="text" name="collection_${id}" value="${d.collection || ''}" placeholder="yalnızca 'Belirli koleksiyon' için" /></label>
        <label class="field"><span>Adet</span><input type="number" name="limit_${id}" value="${d.limit || 12}" /></label>
        <label class="field"><span>"Tümünü gör" bağlantısı</span><input type="text" name="link_${id}" value="${d.link || ''}" /></label>
        <label class="field"><span>Bağlantı metni</span><input type="text" name="link_text_${id}" value="${d.link_text || ''}" /></label>
      </div>`;
    case 'tiles':
      return html`<div class="form-grid" style="margin-top:14px">
        <label class="field"><span>Koleksiyon slug'ları (virgülle ayırın, boş = öne çıkanlar)</span>
          <input type="text" name="collections_${id}" value="${(d.collections || []).join(', ')}" /></label>
      </div>`;
    case 'editorial':
    case 'banner':
      return html`<div class="form-grid" style="margin-top:14px">
        <div class="form-grid cols-2">
          <label class="field"><span>Görsel adresi</span><input type="text" name="image_${id}" value="${d.image || ''}" /></label>
          <label class="field"><span>Üst etiket (eyebrow)</span><input type="text" name="eyebrow_${id}" value="${d.eyebrow || ''}" /></label>
        </div>
        <div class="form-grid cols-3">
          <label class="field"><span>Buton metni</span><input type="text" name="cta_text_${id}" value="${d.cta_text || ''}" /></label>
          <label class="field"><span>Buton bağlantısı</span><input type="text" name="cta_link_${id}" value="${d.cta_link || ''}" /></label>
          ${section.type === 'editorial'
            ? html`<label class="check" style="align-self:center">
                <input type="checkbox" name="reverse_${id}" value="1" ${d.reverse ? 'checked' : ''} /> Ters yerleşim</label>`
            : ''}
        </div>
      </div>`;
    case 'instagram':
      return html`<div class="form-grid" style="margin-top:14px">
        <label class="field"><span>Görsel adresleri (her satıra bir adres)</span>
          <textarea name="images_${id}">${(d.images || []).join('\n')}</textarea></label>
        <div class="form-grid cols-2">
          <label class="field"><span>Kullanıcı adı</span><input type="text" name="handle_${id}" value="${d.handle || ''}" /></label>
          <label class="field"><span>Bağlantı</span><input type="text" name="link_${id}" value="${d.link || ''}" /></label>
        </div>
      </div>`;
    case 'usp':
      return html`<p class="muted" style="margin:14px 0 0">
        Bu bölüm Ayarlar'daki sabit avantaj metinlerini gösterir, ek alan gerekmez.</p>`;
    case 'marquee':
      return html`<p class="muted" style="margin:14px 0 0">
        Başlık boş bırakılırsa Ayarlar'daki kayan yazı metni kullanılır.</p>`;
    default:
      return html``;
  }
}

export function homeSectionsView(ctx, { sections }) {
  const active = sections.filter((x) => x.is_active).length;

  return html`
    ${pageTitle('Ana Sayfa Düzeni', {
      sub: `${sections.length} bölüm · ${active} tanesi yayında`,
      actions: html`<a class="btn ghost" href="/" target="_blank" rel="noopener">Ana sayfayı gör ↗</a>`,
    })}

    ${pageHelp(
      'Ana sayfa, yukarıdan aşağıya sıralanmış bloklardan oluşur. Bir bloğu açıp içeriğini ' +
        'değiştirebilir, “Yayında” kutusunu kaldırarak gizleyebilir ya da okları kullanarak ' +
        'sırasını değiştirebilirsin. Değişiklikler “Tüm bölümleri kaydet” ile birlikte kaydedilir.'
    )}

    <form method="post" action="/admin/anasayfa">
      <input type="hidden" name="_csrf" value="${ctx.csrf}" />
      ${sections.length
        ? html`<div class="section-list">
            ${sections.map((section, index) => {
              const meta = SECTION_TYPES[section.type] || {};
              const summary = section.title || meta.label || section.type;
              return html`
                <details class="section-card" ${index === 0 ? 'open' : ''}>
                  <summary class="section-summary">
                    <span class="section-order">${index + 1}</span>
                    <span class="section-ident">
                      <strong>${summary}</strong>
                      <span class="muted">${meta.label || section.type}</span>
                    </span>
                    <span class="badge ${section.is_active ? 'on' : 'off'}">
                      ${section.is_active ? 'Yayında' : 'Gizli'}
                    </span>
                    <span class="section-toggle" aria-hidden="true">Düzenle</span>
                  </summary>

                  <div class="section-body">
                    ${meta.about ? html`<p class="section-about">${meta.about}</p>` : ''}
                    ${baseFields(section)}
                    ${typeFields(section)}
                    <div class="section-actions">
                      <button class="btn ghost sm" type="submit" formaction="/admin/anasayfa/${section.id}/tasi?yon=yukari"
                        formmethod="post" ${index === 0 ? 'disabled' : ''}>↑ Yukarı taşı</button>
                      <button class="btn ghost sm" type="submit" formaction="/admin/anasayfa/${section.id}/tasi?yon=asagi"
                        formmethod="post" ${index === sections.length - 1 ? 'disabled' : ''}>↓ Aşağı taşı</button>
                      <span class="spacer"></span>
                      <button class="btn danger sm" type="submit" formaction="/admin/anasayfa/${section.id}/sil"
                        formmethod="post" data-confirm="Bu bölüm silinsin mi?">Bölümü sil</button>
                    </div>
                  </div>
                </details>
              `;
            })}
          </div>`
        : emptyState(
            'Ana sayfa boş',
            'Aşağıdan bir blok ekleyerek ana sayfanı kurmaya başla. En çok kullanılan sıralama: kapak görseli → avantaj şeridi → ürün şeridi → koleksiyon kutuları.'
          )}
      <div class="sticky-actions"><button class="btn" type="submit">Tüm bölümleri kaydet</button></div>
    </form>

    ${card(
      'Yeni blok ekle',
      html`<form method="post" action="/admin/anasayfa/yeni" class="form-grid cols-3" style="align-items:end">
          <input type="hidden" name="_csrf" value="${ctx.csrf}" />
          <label class="field"><span>Blok tipi</span>
            <select name="type">
              ${Object.entries(SECTION_TYPES).map(
                ([key, meta]) => html`<option value="${key}">${meta.label}</option>`
              )}
            </select>
            <span class="hint">Yeni blok listenin en altına eklenir; sonra yukarı taşıyabilirsin.</span></label>
          <div><button class="btn ghost" type="submit">Blok ekle</button></div>
        </form>
        <div class="section-legend">
          ${Object.entries(SECTION_TYPES).map(
            ([key, meta]) => html`<div><strong>${meta.label}</strong><span>${meta.about}</span></div>`
          )}
        </div>`
    )}
  `;
}
