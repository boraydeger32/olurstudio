import { html, raw, toString, price, formatDate } from '../../lib/html.js';
import { pageTitle, card, adminPagination, icons } from './shell.js';
import { ORDER_STATUSES, PAYMENT_STATUSES } from '../../models.js';

/* ======================================================================== */
/* yardımcılar                                                              */
/* ======================================================================== */

function paymentMethodLabel(method) {
  const map = { havale: 'Havale / EFT', kapida: 'Kapıda Ödeme', kart: 'Kredi Kartı' };
  return map[method] || method || '—';
}

const EVENT_ICON = { status: icons.check, shipping: icons.truck, payment: icons.card, note: icons.edit };

/* ======================================================================== */
/* liste                                                                    */
/* ======================================================================== */

export function orderListView(ctx, { rows, total, page, totalPages, filters, csvQuery }) {
  const { settings } = ctx;
  const { search, status, paymentStatus, from, to } = filters;
  const hasFilters = Boolean(search || status || paymentStatus || from || to);

  return html`
    ${pageTitle('Siparişler', { sub: `${total} kayıt` })}

    <form class="toolbar" method="get" action="/admin/siparisler">
      <input type="search" name="q" value="${search}" placeholder="No, ad, e-posta veya telefon…" />
      <select name="status">
        <option value="">Tüm durumlar</option>
        ${Object.entries(ORDER_STATUSES).map(
          ([key, label]) => html`<option value="${key}" ${status === key ? 'selected' : ''}>${label}</option>`
        )}
      </select>
      <select name="payment_status">
        <option value="">Tüm ödemeler</option>
        ${Object.entries(PAYMENT_STATUSES).map(
          ([key, label]) => html`<option value="${key}" ${paymentStatus === key ? 'selected' : ''}>${label}</option>`
        )}
      </select>
      <input type="date" name="from" value="${from}" title="Başlangıç tarihi" />
      <input type="date" name="to" value="${to}" title="Bitiş tarihi" />
      <button class="btn ghost sm" type="submit">Filtrele</button>
      ${hasFilters ? html`<a class="btn ghost sm" href="/admin/siparisler">Temizle</a>` : ''}
      <span class="spacer"></span>
      <a class="btn ghost sm" href="/admin/siparisler.csv${csvQuery}">${icons.download} CSV indir</a>
    </form>

    <form method="post" action="/admin/siparisler/toplu" id="order-bulk-form">
      <input type="hidden" name="_csrf" value="${ctx.csrf}" />
      <input type="hidden" name="back" value="${ctx.url.pathname}${ctx.url.search}" />

      <div class="bulk-bar" data-bulk-bar hidden>
        <span><strong data-bulk-count>0</strong> sipariş seçildi</span>
        <span class="spacer"></span>
        <button class="btn ghost sm" type="submit" name="status" value="preparing"
          data-confirm="Seçili siparişler &quot;Hazırlanıyor&quot; yapılsın mı?">Hazırlanıyor yap</button>
        <button class="btn ghost sm" type="submit" name="status" value="shipped"
          data-confirm="Seçili siparişler &quot;Kargoda&quot; yapılsın mı?">Kargoda yap</button>
        <button class="btn sm" type="submit" name="status" value="delivered"
          data-confirm="Seçili siparişler &quot;Teslim Edildi&quot; yapılsın mı?">Teslim Edildi yap</button>
      </div>

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th style="width:34px"><input type="checkbox" data-check-all aria-label="Tümünü seç" /></th>
              <th>No</th>
              <th>Müşteri</th>
              <th>Tarih</th>
              <th class="right">Kalem</th>
              <th>Ödeme</th>
              <th>Durum</th>
              <th class="right">Tutar</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${rows.length
              ? rows.map(
                  (o) => html`
                    <tr>
                      <td><input type="checkbox" name="ids" value="${o.id}" /></td>
                      <td><strong>${o.number}</strong></td>
                      <td>${o.name}<div class="muted">${o.email}</div></td>
                      <td class="nowrap muted">${formatDate(o.created_at)}</td>
                      <td class="right num">${o.item_count}</td>
                      <td class="muted nowrap">${paymentMethodLabel(o.payment_method)}</td>
                      <td><span class="badge ${o.status}">${ORDER_STATUSES[o.status] || o.status}</span></td>
                      <td class="right nowrap num">${price(o.total, settings.currency_suffix)}</td>
                      <td class="right"><a class="btn ghost sm" href="/admin/siparisler/${o.id}">Aç</a></td>
                    </tr>
                  `
                )
              : html`<tr><td colspan="9"><div class="empty-state">Sipariş bulunamadı.</div></td></tr>`}
          </tbody>
        </table>
      </div>
      ${adminPagination(page, totalPages, (n) => {
        const qs = new URLSearchParams(ctx.url.search);
        qs.set('page', n);
        return `/admin/siparisler?${qs.toString()}`;
      })}
    </form>
  `;
}

/* ======================================================================== */
/* detay                                                                    */
/* ======================================================================== */

export function orderDetailView(ctx, { order, customerLink }) {
  const { settings } = ctx;
  const suffix = settings.currency_suffix;

  return html`
    <div class="page-title">
      <div>
        <h1>${order.number} <span class="badge ${order.status}">${ORDER_STATUSES[order.status] || order.status}</span></h1>
        <div class="sub">${formatDate(order.created_at)} · ${order.email}</div>
      </div>
      <div class="actions">
        <a class="btn ghost" href="/admin/siparisler/${order.id}/fatura" target="_blank" rel="noopener">
          ${icons.print} Fatura yazdır
        </a>
        <a class="btn ghost" href="/hesap/siparisler/${order.number}" target="_blank" rel="noopener">Mağazada gör ↗</a>
        <a class="btn ghost" href="/admin/siparisler">Listeye dön</a>
      </div>
    </div>

    <div class="layout-2">
      <div>
        ${card(
          'Ürünler',
          html`
            <table class="table">
              <tbody>
                ${order.items.map(
                  (item) => html`
                    <tr>
                      <td style="width:56px"><img class="thumb" src="${item.image || '/img/placeholder.svg'}" alt="" /></td>
                      <td>
                        <strong>${item.title}</strong>
                        <div class="muted">${item.color ? `${item.color} · ` : ''}Beden ${item.size} · SKU ${item.sku || '—'}</div>
                      </td>
                      <td class="nowrap num">${item.qty} × ${price(item.price, suffix)}</td>
                      <td class="right nowrap num">${price(item.price * item.qty, suffix)}</td>
                    </tr>
                  `
                )}
              </tbody>
            </table>
            <div class="order-summary">
              <div><span class="muted">Ara toplam</span><span class="num">${price(order.subtotal, suffix)}</span></div>
              ${order.discount
                ? html`<div>
                    <span class="muted">İndirim${order.coupon_code ? ` (${order.coupon_code})` : ''}</span>
                    <span class="num">-${price(order.discount, suffix)}</span>
                  </div>`
                : ''}
              <div>
                <span class="muted">Kargo${order.shipping_method ? ` (${order.shipping_method})` : ''}</span>
                <span class="num">${price(order.shipping, suffix)}</span>
              </div>
              <div class="order-summary-total"><span>Toplam</span><strong class="num">${price(order.total, suffix)}</strong></div>
            </div>
          `
        )}

        ${card(
          'Teslimat ve Fatura Adresi',
          html`
            <div class="grid-2">
              <div class="address-block">
                <h3>Teslimat</h3>
                <p>
                  <strong>${order.name}</strong><br />
                  ${order.phone || '—'}<br />
                  ${order.ship_address || '—'}<br />
                  ${order.ship_district} ${order.ship_district ? '/' : ''} ${order.ship_city} ${order.ship_zip}
                </p>
              </div>
              <div class="address-block">
                <h3>Fatura · ${order.invoice_type === 'kurumsal' ? 'Kurumsal' : 'Bireysel'}</h3>
                ${order.invoice_type === 'kurumsal'
                  ? html`
                      <p>
                        <strong>${order.company || order.bill_name || order.name}</strong><br />
                        Vergi dairesi: ${order.tax_office || '—'}<br />
                        Vergi no: ${order.tax_no || '—'}
                      </p>
                    `
                  : html`<p>TC Kimlik No: ${order.tc_no || '—'}</p>`}
                <p class="muted">
                  ${order.bill_same
                    ? 'Teslimat adresiyle aynı.'
                    : html`${order.bill_name}<br />${order.bill_address}<br />${order.bill_district} / ${order.bill_city}
                        ${order.bill_zip}`}
                </p>
              </div>
            </div>
            ${order.note ? html`<p class="hint" style="margin-top:12px">Müşteri notu: ${order.note}</p>` : ''}
          `
        )}

        ${card(
          'Zaman Çizelgesi',
          order.events.length
            ? html`
                <div class="timeline">
                  ${order.events.map(
                    (e) => html`
                      <div class="timeline-item">
                        <div class="timeline-icon ${e.type}">${EVENT_ICON[e.type] || icons.chart}</div>
                        <div class="timeline-body">
                          <div class="timeline-msg">${e.message}</div>
                          <div class="timeline-meta muted">${formatDate(e.created_at)} · ${e.actor}</div>
                        </div>
                      </div>
                    `
                  )}
                </div>
              `
            : html`<div class="empty-state">Henüz olay yok.</div>`
        )}

        ${card(
          'İç Not Ekle',
          html`
            <form method="post" action="/admin/siparisler/${order.id}/not" class="form-grid">
              <input type="hidden" name="_csrf" value="${ctx.csrf}" />
              <label class="field"><textarea name="message" placeholder="Yalnızca ekip içinde görünür…" required></textarea></label>
              <div><button class="btn ghost sm" type="submit">Not ekle</button></div>
            </form>
          `
        )}

        ${order.payments.length
          ? card(
              'Ödeme Kayıtları',
              html`
                <table class="table">
                  <thead>
                    <tr>
                      <th>Sağlayıcı</th>
                      <th>Durum</th>
                      <th class="right">Tutar</th>
                      <th>Referans</th>
                      <th>Tarih</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${order.payments.map(
                      (p) => html`
                        <tr>
                          <td>${p.provider}</td>
                          <td><span class="badge ${p.status === 'paid' ? 'paid' : p.status === 'failed' ? 'failed' : 'pending'}">${p.status}</span></td>
                          <td class="right nowrap num">${price(p.amount, suffix)}</td>
                          <td class="muted">${p.reference || '—'}</td>
                          <td class="muted nowrap">${formatDate(p.created_at)}</td>
                        </tr>
                      `
                    )}
                  </tbody>
                </table>
              `
            )
          : ''}
      </div>

      <div>
        ${card(
          'Durum Güncelle',
          html`
            <form method="post" action="/admin/siparisler/${order.id}" class="form-grid">
              <input type="hidden" name="_csrf" value="${ctx.csrf}" />
              <label class="field"
                ><span>Sipariş durumu</span>
                <select name="status">
                  ${Object.entries(ORDER_STATUSES).map(
                    ([key, label]) => html`<option value="${key}" ${order.status === key ? 'selected' : ''}>${label}</option>`
                  )}
                </select>
                <span class="hint">"İptal Edildi" veya "İade Edildi" seçilirse stok otomatik olarak geri yüklenir.</span>
              </label>
              <div class="form-grid cols-2">
                <label class="field"><span>Kargo firması</span><input type="text" name="carrier" value="${order.carrier}" /></label>
                <label class="field"><span>Takip no</span><input type="text" name="tracking_no" value="${order.tracking_no}" /></label>
              </div>
              <label class="field"
                ><span>Müşteriye bilgi notu</span>
                <textarea name="note" placeholder="Zaman çizelgesine ve e-postaya eklenir (opsiyonel)…"></textarea>
              </label>
              <button class="btn" type="submit">Güncelle</button>
            </form>
          `
        )}
        ${card(
          'Müşteri',
          html`
            <p style="margin:0 0 10px;font-size:13px;line-height:1.8">
              <strong>${order.name}</strong><br />
              ${order.email}<br />
              ${order.phone || '—'}
            </p>
            ${customerLink ? html`<a class="btn ghost sm" href="${customerLink}">Müşteri sayfasına git</a>` : ''}
          `
        )}
        ${card(
          'Ödeme',
          html`<p style="margin:0;font-size:13px">
            ${paymentMethodLabel(order.payment_method)} ·
            <span class="badge ${order.payment_status}">${PAYMENT_STATUSES[order.payment_status] || order.payment_status}</span>
          </p>`
        )}
      </div>
    </div>
  `;
}

/* ======================================================================== */
/* fatura / irsaliye (bağımsız, basılabilir sayfa)                         */
/* ======================================================================== */

export function orderInvoiceView(ctx, { order, matrah, kdv, rate }) {
  const { settings } = ctx;
  const suffix = settings.currency_suffix;
  const esc = (value) => toString(html`${value}`);

  const billName = order.invoice_type === 'kurumsal' ? order.company || order.bill_name || order.name : order.bill_name || order.name;
  const billAddress = order.bill_same ? order.ship_address : order.bill_address;
  const billDistrictCity = order.bill_same
    ? `${order.ship_district} / ${order.ship_city} ${order.ship_zip}`
    : `${order.bill_district} / ${order.bill_city} ${order.bill_zip}`;

  return raw(`<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Fatura ${esc(order.number)} · ${esc(settings.site_name)}</title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/css/admin.css?v=${esc(ctx.adminAssetVersion)}">
</head>
<body class="invoice-body">
  <div class="invoice-bar no-print">
    <button class="btn" type="button" onclick="window.print()">Yazdır</button>
    <a class="btn ghost" href="/admin/siparisler/${esc(order.id)}">Siparişe dön</a>
  </div>
  <div class="invoice-page">
    <div class="invoice-head">
      <div>
        <div class="invoice-brand">${esc(settings.logo_text)}<em>${esc(settings.logo_suffix)}</em></div>
        <p>
          ${esc(settings.company_legal_name)}<br>
          ${esc(settings.contact_address)}<br>
          Vergi Dairesi: ${esc(settings.company_tax_office)} · Vergi No: ${esc(settings.company_tax_no)}<br>
          MERSİS: ${esc(settings.company_mersis)}<br>
          ${esc(settings.contact_phone)} · ${esc(settings.contact_email)}
        </p>
      </div>
      <div class="invoice-meta">
        <h1>SATIŞ FATURASI</h1>
        <table>
          <tr><th>Sipariş No</th><td>${esc(order.number)}</td></tr>
          <tr><th>Tarih</th><td>${esc(formatDate(order.created_at))}</td></tr>
          <tr><th>Ödeme Yöntemi</th><td>${esc(order.payment_method)}</td></tr>
        </table>
      </div>
    </div>

    <div class="invoice-parties">
      <div>
        <h3>Fatura Edilen</h3>
        <p>
          <strong>${esc(billName)}</strong><br>
          ${order.invoice_type === 'kurumsal'
            ? `Vergi Dairesi: ${esc(order.tax_office)} · Vergi No: ${esc(order.tax_no)}<br>`
            : order.tc_no
              ? `TC Kimlik No: ${esc(order.tc_no)}<br>`
              : ''}
          ${esc(billAddress)}<br>
          ${esc(billDistrictCity)}
        </p>
      </div>
      <div>
        <h3>Teslimat</h3>
        <p>
          <strong>${esc(order.name)}</strong><br>
          ${esc(order.ship_address)}<br>
          ${esc(order.ship_district)} / ${esc(order.ship_city)} ${esc(order.ship_zip)}<br>
          ${esc(order.phone)}
        </p>
      </div>
    </div>

    <table class="invoice-table">
      <thead>
        <tr><th>Ürün</th><th>Renk / Beden</th><th>SKU</th><th class="right">Adet</th><th class="right">Birim Fiyat</th><th class="right">Tutar</th></tr>
      </thead>
      <tbody>
        ${order.items
          .map(
            (item) => `<tr>
              <td>${esc(item.title)}</td>
              <td>${esc(item.color)} ${esc(item.size)}</td>
              <td>${esc(item.sku)}</td>
              <td class="right">${esc(item.qty)}</td>
              <td class="right">${esc(price(item.price, suffix))}</td>
              <td class="right">${esc(price(item.price * item.qty, suffix))}</td>
            </tr>`
          )
          .join('')}
      </tbody>
    </table>

    <div class="invoice-totals">
      <div><span>KDV Matrahı</span><span>${esc(price(matrah, suffix))}</span></div>
      <div><span>KDV (%${esc(rate)})</span><span>${esc(price(kdv, suffix))}</span></div>
      <div><span>Ara Toplam</span><span>${esc(price(order.subtotal, suffix))}</span></div>
      ${order.discount
        ? `<div><span>İndirim${order.coupon_code ? ` (${esc(order.coupon_code)})` : ''}</span><span>-${esc(price(order.discount, suffix))}</span></div>`
        : ''}
      <div><span>Kargo</span><span>${esc(price(order.shipping, suffix))}</span></div>
      <div class="invoice-grand"><span>GENEL TOPLAM</span><span>${esc(price(order.total, suffix))}</span></div>
    </div>

    <p class="invoice-footer">Bu belge ${esc(settings.site_name)} tarafından elektronik olarak düzenlenmiştir.</p>
  </div>
</body>
</html>`);
}
