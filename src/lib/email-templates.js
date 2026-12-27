/**
 * E-posta şablonları — Türkçe, markaya uygun (kahve #3e2b27 / krem #fffafa),
 * her biri hem düz metin hem HTML üretir.
 *
 * Her şablon fonksiyonu `(data) => { subject, body, html }` biçimindedir.
 * `renderEmailTemplate(name, data)` doğru şablonu seçip çalıştırır; bilinmeyen
 * isim için güvenli bir varsayılan (genel bilgilendirme) döner.
 *
 * `data` içinde beklenen alanlar (hepsi opsiyonel, eksikse makul varsayılanlar kullanılır):
 *   settings   — allSettings() çıktısı (site_name, site_url, currency_suffix, bank_* …)
 *   order      — getOrderByNumber/getOrderById çıktısı (items[], ship_*, bill_*, …)
 *   customer   — { name, email }
 *   email      — bülten aboneliğinde ham e-posta adresi
 *   product    — review_request için tek ürün { title, slug, image }
 */
import { escapeHtml } from './html.js';

export const TEMPLATES = [
  'order_confirmation',
  'order_paid',
  'order_shipped',
  'order_cancelled',
  'bank_transfer_info',
  'welcome',
  'newsletter_welcome',
  'review_request',
];

/* ------------------------------- yardımcılar ------------------------------ */

function esc(v) {
  return escapeHtml(v ?? '');
}

function siteName(settings) {
  return settings?.site_name || 'OLUR STUDIO';
}

function siteUrl(settings) {
  return String(settings?.site_url || 'https://olurstudio.com').replace(/\/+$/, '');
}

function currencySuffix(settings) {
  return settings?.currency_suffix || 'TL';
}

/** 1599.5 -> "1.599,50" */
function fmtNumber(amount) {
  const n = Number(amount) || 0;
  return n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtMoney(amount, settings) {
  return `${fmtNumber(amount)}${currencySuffix(settings)}`;
}

/**
 * Not: Sipariş takip sayfasının kesin yolu, ödeme/sepet modülü bu dosyalarla paralel
 * geliştirildiği için henüz kesinleşmemişti. Hesap girişi gerektirmeyen, e-posta +
 * sipariş numarası ile sorgulanan genel bir takip adresi varsayıldı:
 *   /siparis-takip?no=<SIPARIS_NO>&email=<E-POSTA>
 * Bu rota eklenmemişse, bağlantı yerine müşteri destek e-postası/telefonu
 * (settings.contact_email / contact_phone) ile iletişime geçme talimatı verilir.
 */
function orderTrackingUrl(order, settings) {
  if (!order?.number) return '';
  const params = new URLSearchParams({ no: order.number, email: order.email || '' });
  return `${siteUrl(settings)}/siparis-takip?${params.toString()}`;
}

function fullAddress(order) {
  const parts = [order?.ship_address, order?.ship_district, order?.ship_city, order?.ship_zip]
    .map((p) => String(p || '').trim())
    .filter(Boolean);
  return parts.join(', ');
}

/* --------------------------------- HTML iskeleti --------------------------------- */

const FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/**
 * Tek sütunlu, 600px üst sınırlı, tablo tabanlı (e-posta istemcisi uyumlu) HTML iskeleti.
 * `innerHtml` zaten güvenli (önceden escape edilmiş) kabul edilir.
 */
function emailShell({ settings, preheader = '', heading = '', innerHtml = '' }) {
  const brand = siteName(settings);
  const url = siteUrl(settings);
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(brand)}</title>
</head>
<body style="margin:0; padding:0; background-color:#fffafa; font-family:${FONT_STACK};">
<div style="display:none; max-height:0; overflow:hidden; opacity:0; mso-hide:all;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#fffafa;">
  <tr>
    <td align="center" style="padding:24px 12px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%; max-width:600px; background-color:#ffffff; border:1px solid #e8dfd6;">
        <tr>
          <td style="background-color:#3e2b27; padding:28px 32px; text-align:center;">
            <span style="color:#fffafa; font-size:20px; letter-spacing:3px; text-transform:uppercase; font-family:${FONT_STACK};">${esc(
    brand
  )}</span>
          </td>
        </tr>
        <tr>
          <td style="padding:32px 32px 8px 32px;">
            ${heading ? `<h1 style="margin:0 0 16px 0; font-size:20px; color:#3e2b27; font-family:${FONT_STACK};">${esc(heading)}</h1>` : ''}
            <div style="font-size:14px; line-height:1.65; color:#3e2b27; font-family:${FONT_STACK};">
              ${innerHtml}
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding:24px 32px 32px 32px; border-top:1px solid #efe6dc; margin-top:16px;">
            <p style="margin:0; font-size:12px; color:#8a7a72; font-family:${FONT_STACK};">
              ${esc(brand)} · ${esc(settings?.contact_email || 'info@olurstudio.com')}
              ${settings?.contact_phone ? ` · ${esc(settings.contact_phone)}` : ''}
            </p>
            <p style="margin:8px 0 0 0; font-size:12px; color:#b4a79d; font-family:${FONT_STACK};">
              <a href="${esc(url)}" style="color:#b4a79d; text-decoration:underline;">${esc(url.replace(/^https?:\/\//, ''))}</a>
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

function button(url, label) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px 0;">
  <tr>
    <td style="background-color:#3e2b27;">
      <a href="${esc(url)}" style="display:inline-block; padding:13px 28px; color:#fffafa; text-decoration:none; font-size:13px; letter-spacing:1px; text-transform:uppercase; font-family:${FONT_STACK};">${esc(
    label
  )}</a>
    </td>
  </tr>
</table>`;
}

function itemsTableHtml(items = [], settings) {
  const rows = items
    .map(
      (item) => `<tr>
        <td style="padding:10px 0; border-bottom:1px solid #efe6dc; font-size:13px; color:#3e2b27;">
          ${esc(item.title)}${item.color ? ` · ${esc(item.color)}` : ''}${item.size ? ` · ${esc(item.size)}` : ''}
          <br><span style="color:#8a7a72; font-size:12px;">Adet: ${esc(item.qty)}${item.sku ? ` · SKU: ${esc(item.sku)}` : ''}</span>
        </td>
        <td style="padding:10px 0; border-bottom:1px solid #efe6dc; font-size:13px; color:#3e2b27; text-align:right; white-space:nowrap;">
          ${esc(fmtMoney((item.price || 0) * (item.qty || 1), settings))}
        </td>
      </tr>`
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 16px 0;">${rows}</table>`;
}

function itemsTableText(items = [], settings) {
  return items
    .map(
      (item) =>
        `- ${item.title}${item.color ? ` (${item.color}` : ''}${item.size ? `${item.color ? ', ' : ' ('}${item.size})` : item.color ? ')' : ''} x${item.qty} — ${fmtMoney((item.price || 0) * (item.qty || 1), settings)}`
    )
    .join('\n');
}

function totalsRowHtml(label, value, { strong = false } = {}) {
  const weight = strong ? '700' : '400';
  return `<tr>
    <td style="padding:4px 0; font-size:13px; color:#3e2b27; font-weight:${weight};">${esc(label)}</td>
    <td style="padding:4px 0; font-size:13px; color:#3e2b27; text-align:right; font-weight:${weight};">${esc(value)}</td>
  </tr>`;
}

function totalsTableHtml(order, settings) {
  const rows = [totalsRowHtml('Ara toplam', fmtMoney(order.subtotal, settings))];
  if (Number(order.discount) > 0) {
    rows.push(totalsRowHtml(`İndirim${order.coupon_code ? ` (${order.coupon_code})` : ''}`, `-${fmtMoney(order.discount, settings)}`));
  }
  rows.push(totalsRowHtml('Kargo', Number(order.shipping) > 0 ? fmtMoney(order.shipping, settings) : 'Ücretsiz'));
  rows.push(totalsRowHtml('Genel toplam', fmtMoney(order.total, settings), { strong: true }));
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;">${rows.join('')}</table>`;
}

function addressBlockHtml(order) {
  return `<p style="margin:0; font-size:13px; color:#3e2b27; line-height:1.6;">
    <strong>${esc(order.name)}</strong><br>
    ${esc(fullAddress(order))}<br>
    ${esc(order.phone || '')}
  </p>`;
}

/* --------------------------------- şablonlar --------------------------------- */

function orderConfirmation({ order, settings } = {}) {
  const brand = siteName(settings);
  const trackUrl = orderTrackingUrl(order, settings);
  const subject = `${brand} · Siparişiniz alındı (${order?.number ?? ''})`;

  const body = [
    `Merhaba ${order?.name ?? ''},`,
    '',
    `${order?.number ?? ''} numaralı siparişinizi aldık, teşekkür ederiz.`,
    '',
    'Sipariş kalemleri:',
    itemsTableText(order?.items, settings),
    '',
    `Ara toplam: ${fmtMoney(order?.subtotal, settings)}`,
    Number(order?.discount) > 0 ? `İndirim: -${fmtMoney(order.discount, settings)}` : '',
    `Kargo: ${Number(order?.shipping) > 0 ? fmtMoney(order.shipping, settings) : 'Ücretsiz'}`,
    `Genel toplam: ${fmtMoney(order?.total, settings)}`,
    '',
    'Teslimat adresi:',
    `${order?.name ?? ''}`,
    fullAddress(order || {}),
    order?.phone || '',
    '',
    trackUrl ? `Siparişinizi şu adresten takip edebilirsiniz: ${trackUrl}` : '',
    '',
    `Sorularınız için bize ${settings?.contact_email || 'info@olurstudio.com'} adresinden ulaşabilirsiniz.`,
    '',
    `Teşekkürler,\n${brand}`,
  ]
    .filter((l) => l !== '')
    .join('\n');

  const inner = `
    <p>Merhaba <strong>${esc(order?.name)}</strong>,</p>
    <p><strong>${esc(order?.number)}</strong> numaralı siparişinizi aldık, teşekkür ederiz. Sipariş detaylarınız aşağıdadır.</p>
    ${itemsTableHtml(order?.items, settings)}
    ${totalsTableHtml(order || {}, settings)}
    <p style="margin:20px 0 6px 0; font-weight:700;">Teslimat adresi</p>
    ${addressBlockHtml(order || {})}
    ${trackUrl ? button(trackUrl, 'Siparişimi Takip Et') : ''}
    <p style="color:#8a7a72; font-size:12px;">Sorularınız için ${esc(settings?.contact_email || 'info@olurstudio.com')} adresinden bize ulaşabilirsiniz.</p>
  `;

  return {
    subject,
    body,
    html: emailShell({
      settings,
      preheader: `Siparişiniz alındı — ${order?.number ?? ''}`,
      heading: 'Siparişiniz Alındı',
      innerHtml: inner,
    }),
  };
}

function orderPaid({ order, settings } = {}) {
  const brand = siteName(settings);
  const trackUrl = orderTrackingUrl(order, settings);
  const subject = `${brand} · Ödemeniz alındı (${order?.number ?? ''})`;
  const body = [
    `Merhaba ${order?.name ?? ''},`,
    '',
    `${order?.number ?? ''} numaralı siparişiniz için ödemeniz başarıyla alındı.`,
    `Tutar: ${fmtMoney(order?.total, settings)}`,
    '',
    'Siparişiniz şimdi hazırlanmaya başlanacak.',
    '',
    trackUrl ? `Takip: ${trackUrl}` : '',
    '',
    `Teşekkürler,\n${brand}`,
  ]
    .filter((l) => l !== '')
    .join('\n');
  const inner = `
    <p>Merhaba <strong>${esc(order?.name)}</strong>,</p>
    <p><strong>${esc(order?.number)}</strong> numaralı siparişiniz için ödemeniz başarıyla alındı. Tutar: <strong>${esc(
    fmtMoney(order?.total, settings)
  )}</strong>.</p>
    <p>Siparişiniz şimdi hazırlanmaya başlanacak, kargoya verildiğinde tekrar bilgilendirileceksiniz.</p>
    ${trackUrl ? button(trackUrl, 'Siparişimi Takip Et') : ''}
  `;
  return {
    subject,
    body,
    html: emailShell({ settings, preheader: 'Ödemeniz alındı', heading: 'Ödemeniz Alındı', innerHtml: inner }),
  };
}

function orderShipped({ order, settings } = {}) {
  const brand = siteName(settings);
  const trackUrl = orderTrackingUrl(order, settings);
  const carrier = order?.carrier || '';
  const trackingNo = order?.tracking_no || '';
  const subject = `${brand} · Siparişiniz kargoya verildi (${order?.number ?? ''})`;
  const body = [
    `Merhaba ${order?.name ?? ''},`,
    '',
    `${order?.number ?? ''} numaralı siparişiniz kargoya verildi.`,
    carrier ? `Kargo firması: ${carrier}` : '',
    trackingNo ? `Takip numarası: ${trackingNo}` : '',
    '',
    trackUrl ? `Sipariş detayı: ${trackUrl}` : '',
    '',
    `Teşekkürler,\n${brand}`,
  ]
    .filter((l) => l !== '')
    .join('\n');
  const inner = `
    <p>Merhaba <strong>${esc(order?.name)}</strong>,</p>
    <p><strong>${esc(order?.number)}</strong> numaralı siparişiniz kargoya verildi.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0; background-color:#fbf7f3; border:1px solid #efe6dc;">
      ${carrier ? `<tr><td style="padding:12px 16px; font-size:13px; color:#8a7a72;">Kargo firması</td><td style="padding:12px 16px; font-size:13px; text-align:right; font-weight:700;">${esc(carrier)}</td></tr>` : ''}
      ${trackingNo ? `<tr><td style="padding:12px 16px; font-size:13px; color:#8a7a72;">Takip numarası</td><td style="padding:12px 16px; font-size:13px; text-align:right; font-weight:700;">${esc(trackingNo)}</td></tr>` : ''}
    </table>
    ${trackUrl ? button(trackUrl, 'Siparişimi Takip Et') : ''}
  `;
  return {
    subject,
    body,
    html: emailShell({ settings, preheader: 'Siparişiniz kargoya verildi', heading: 'Siparişiniz Kargoda', innerHtml: inner }),
  };
}

function orderCancelled({ order, settings, reason = '' } = {}) {
  const brand = siteName(settings);
  const subject = `${brand} · Siparişiniz iptal edildi (${order?.number ?? ''})`;
  const body = [
    `Merhaba ${order?.name ?? ''},`,
    '',
    `${order?.number ?? ''} numaralı siparişiniz iptal edilmiştir.`,
    reason ? `Açıklama: ${reason}` : '',
    '',
    'Ödemeniz alınmışsa iadeniz en kısa sürede hesabınıza yansıtılacaktır.',
    '',
    `Sorularınız için ${settings?.contact_email || 'info@olurstudio.com'} adresinden bize ulaşabilirsiniz.`,
    '',
    `Saygılarımızla,\n${brand}`,
  ]
    .filter((l) => l !== '')
    .join('\n');
  const inner = `
    <p>Merhaba <strong>${esc(order?.name)}</strong>,</p>
    <p><strong>${esc(order?.number)}</strong> numaralı siparişiniz iptal edilmiştir.</p>
    ${reason ? `<p style="color:#8a7a72;">Açıklama: ${esc(reason)}</p>` : ''}
    <p>Ödemeniz alınmışsa iadeniz en kısa sürede hesabınıza yansıtılacaktır.</p>
    <p style="color:#8a7a72; font-size:12px;">Sorularınız için ${esc(settings?.contact_email || 'info@olurstudio.com')} adresinden bize ulaşabilirsiniz.</p>
  `;
  return {
    subject,
    body,
    html: emailShell({ settings, preheader: 'Siparişiniz iptal edildi', heading: 'Siparişiniz İptal Edildi', innerHtml: inner }),
  };
}

function bankTransferInfo({ order, settings } = {}) {
  const brand = siteName(settings);
  const subject = `${brand} · Havale/EFT ile ödeme bilgileri (${order?.number ?? ''})`;
  const iban = settings?.bank_iban || '';
  const accountName = settings?.bank_account_name || brand;
  const bankName = settings?.bank_name || '';
  const body = [
    `Merhaba ${order?.name ?? ''},`,
    '',
    `${order?.number ?? ''} numaralı siparişiniz için havale/EFT ödeme bilgileri aşağıdadır.`,
    '',
    bankName ? `Banka: ${bankName}` : '',
    `Hesap adı: ${accountName}`,
    `IBAN: ${iban}`,
    `Tutar: ${fmtMoney(order?.total, settings)}`,
    '',
    `ÖNEMLİ: Açıklama/açıklama alanına mutlaka "${order?.number ?? ''}" sipariş numaranızı yazınız. Aksi halde ödemeniz eşleştirilemez.`,
    '',
    `Teşekkürler,\n${brand}`,
  ]
    .filter((l) => l !== '')
    .join('\n');
  const inner = `
    <p>Merhaba <strong>${esc(order?.name)}</strong>,</p>
    <p><strong>${esc(order?.number)}</strong> numaralı siparişiniz için havale/EFT ödeme bilgileri aşağıdadır.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0; background-color:#fbf7f3; border:1px solid #efe6dc;">
      ${bankName ? `<tr><td style="padding:12px 16px; font-size:13px; color:#8a7a72;">Banka</td><td style="padding:12px 16px; font-size:13px; text-align:right; font-weight:700;">${esc(bankName)}</td></tr>` : ''}
      <tr><td style="padding:12px 16px; font-size:13px; color:#8a7a72;">Hesap adı</td><td style="padding:12px 16px; font-size:13px; text-align:right; font-weight:700;">${esc(accountName)}</td></tr>
      <tr><td style="padding:12px 16px; font-size:13px; color:#8a7a72;">IBAN</td><td style="padding:12px 16px; font-size:13px; text-align:right; font-weight:700;">${esc(iban)}</td></tr>
      <tr><td style="padding:12px 16px; font-size:13px; color:#8a7a72;">Tutar</td><td style="padding:12px 16px; font-size:13px; text-align:right; font-weight:700;">${esc(fmtMoney(order?.total, settings))}</td></tr>
    </table>
    <p style="background-color:#fdf1e7; border:1px solid #f0dcc2; padding:12px 16px; font-size:13px;">
      <strong>Önemli:</strong> Açıklama alanına mutlaka <strong>${esc(order?.number)}</strong> sipariş numaranızı yazınız.
      Aksi halde ödemeniz siparişinizle eşleştirilemez ve gecikebilir.
    </p>
  `;
  return {
    subject,
    body,
    html: emailShell({ settings, preheader: 'Havale/EFT ödeme bilgileri', heading: 'Havale/EFT Bilgileri', innerHtml: inner }),
  };
}

function welcome({ customer, settings } = {}) {
  const brand = siteName(settings);
  const name = customer?.name || '';
  const subject = `${brand}'a hoş geldiniz`;
  const body = [
    `Merhaba ${name},`,
    '',
    `${brand} ailesine katıldığınız için teşekkür ederiz.`,
    'Hesabınızla siparişlerinizi takip edebilir, favori ürünlerinizi kaydedebilirsiniz.',
    '',
    `İyi alışverişler,\n${brand}`,
  ].join('\n');
  const inner = `
    <p>Merhaba <strong>${esc(name)}</strong>,</p>
    <p>${esc(brand)} ailesine katıldığınız için teşekkür ederiz.</p>
    <p>Hesabınızla siparişlerinizi takip edebilir, favori ürünlerinizi kaydedebilir ve adreslerinizi yönetebilirsiniz.</p>
    ${button(siteUrl(settings), 'Alışverişe Başla')}
  `;
  return {
    subject,
    body,
    html: emailShell({ settings, preheader: `${brand}'a hoş geldiniz`, heading: 'Hoş Geldiniz', innerHtml: inner }),
  };
}

function newsletterWelcome({ email, settings } = {}) {
  const brand = siteName(settings);
  const subject = `${brand} bültenine hoş geldiniz`;
  const body = [
    `Merhaba,`,
    '',
    `${email || ''} adresiyle ${brand} e-posta bültenine abone oldunuz.`,
    'Yeni koleksiyonlar ve size özel fırsatlardan ilk siz haberdar olacaksınız.',
    '',
    `Sevgiler,\n${brand}`,
  ].join('\n');
  const inner = `
    <p>Merhaba,</p>
    <p><strong>${esc(email || '')}</strong> adresiyle ${esc(brand)} e-posta bültenine abone oldunuz.</p>
    <p>Yeni koleksiyonlar, özel kampanyalar ve erken erişim fırsatlarından ilk siz haberdar olacaksınız.</p>
    ${button(siteUrl(settings), 'Koleksiyonları Keşfet')}
  `;
  return {
    subject,
    body,
    html: emailShell({ settings, preheader: 'Bültene hoş geldiniz', heading: 'Bültene Hoş Geldiniz', innerHtml: inner }),
  };
}

function reviewRequest({ order, product, settings } = {}) {
  const brand = siteName(settings);
  const item = product || order?.items?.[0] || {};
  const productUrl = item?.slug ? `${siteUrl(settings)}/urun/${item.slug}` : siteUrl(settings);
  const subject = `${brand} · Ürünümüzü nasıl buldunuz?`;
  const body = [
    `Merhaba ${order?.name ?? ''},`,
    '',
    `${order?.number ? `${order.number} numaralı siparişinizdeki ` : ''}${item?.title || 'ürünümüz'} hakkındaki görüşleriniz bizim için çok değerli.`,
    '',
    `Değerlendirme için: ${productUrl}`,
    '',
    `Teşekkürler,\n${brand}`,
  ].join('\n');
  const inner = `
    <p>Merhaba <strong>${esc(order?.name)}</strong>,</p>
    <p>${order?.number ? `<strong>${esc(order.number)}</strong> numaralı siparişinizdeki ` : ''}<strong>${esc(
    item?.title || 'ürünümüz'
  )}</strong> hakkındaki görüşleriniz diğer müşterilerimiz için çok değerli.</p>
    <p>Birkaç dakikanızı ayırıp ürünü değerlendirebilir misiniz?</p>
    ${button(productUrl, 'Ürünü Değerlendir')}
  `;
  return {
    subject,
    body,
    html: emailShell({ settings, preheader: 'Ürünü değerlendirin', heading: 'Görüşünüzü Paylaşın', innerHtml: inner }),
  };
}

function fallback(name, data = {}) {
  const brand = siteName(data.settings);
  return {
    subject: `${brand} bilgilendirme`,
    body: data.body || '',
    html: emailShell({
      settings: data.settings,
      preheader: 'Bilgilendirme',
      heading: 'Bilgilendirme',
      innerHtml: `<p>${esc(data.body || '')}</p>`,
    }),
  };
}

const RENDERERS = {
  order_confirmation: orderConfirmation,
  order_paid: orderPaid,
  order_shipped: orderShipped,
  order_cancelled: orderCancelled,
  bank_transfer_info: bankTransferInfo,
  welcome,
  newsletter_welcome: newsletterWelcome,
  review_request: reviewRequest,
};

/** Şablonu veriyle doldurur. @returns {{subject:string, body:string, html:string}} */
export function renderEmailTemplate(name, data = {}) {
  const renderer = RENDERERS[name];
  if (!renderer) return fallback(name, data);
  return renderer(data);
}
