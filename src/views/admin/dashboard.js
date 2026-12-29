import { html, price, money, formatDate } from '../../lib/html.js';
import { pageTitle, card, icons, emptyState, pageHelp } from './shell.js';
import { ORDER_STATUSES } from '../../models.js';

/* ======================================================================== */
/* saf SVG satış grafiği                                                   */
/* ======================================================================== */

const STATUS_ORDER = ['pending', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled', 'refunded'];

function dayLabel(day) {
  const d = new Date(`${day}T00:00:00`);
  if (Number.isNaN(d.getTime())) return day;
  return d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' });
}

/**
 * Kütüphanesiz çizgi/alan grafiği. Noktalar `data-*` taşır; hover/odak
 * davranışı ve ipucu kutusu `40-dashboard.js` tarafından yönetilir.
 */
function salesChart(series, { suffix = 'TL' } = {}) {
  const width = 760;
  const height = 240;
  const pad = { top: 18, right: 10, bottom: 28, left: 64 };
  const w = width - pad.left - pad.right;
  const h = height - pad.top - pad.bottom;
  const n = series.length || 1;
  const max = Math.max(1, ...series.map((s) => s.revenue));
  const stepX = n > 1 ? w / (n - 1) : 0;

  const points = series.map((s, i) => ({
    x: pad.left + i * stepX,
    y: pad.top + h - (s.revenue / max) * h,
    day: s.day,
    revenue: s.revenue,
    orders: s.orders,
  }));

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = points.length
    ? `${line} L${points[points.length - 1].x.toFixed(1)},${(pad.top + h).toFixed(1)} ` +
      `L${points[0].x.toFixed(1)},${(pad.top + h).toFixed(1)} Z`
    : '';

  const labelEvery = Math.max(1, Math.ceil(n / 7));
  const xLabels = points.filter((_, i) => i % labelEvery === 0 || i === n - 1);

  return html`
    <div class="chart-wrap" data-currency="${suffix}">
      <svg
        class="chart-svg"
        viewBox="0 0 ${width} ${height}"
        preserveAspectRatio="none"
        data-chart
        role="img"
        aria-label="Son ${n} günün günlük cirosu"
      >
        <line class="chart-grid" x1="${pad.left}" y1="${pad.top}" x2="${width - pad.right}" y2="${pad.top}"></line>
        <line
          class="chart-grid"
          x1="${pad.left}"
          y1="${(pad.top + h / 2).toFixed(1)}"
          x2="${width - pad.right}"
          y2="${(pad.top + h / 2).toFixed(1)}"
        ></line>
        <line class="chart-axis" x1="${pad.left}" y1="${pad.top + h}" x2="${width - pad.right}" y2="${pad.top + h}"></line>

        <text class="chart-ylabel" x="${pad.left - 8}" y="${pad.top + 4}" text-anchor="end">${money(max)}</text>
        <text class="chart-ylabel" x="${pad.left - 8}" y="${(pad.top + h / 2 + 4).toFixed(1)}" text-anchor="end">
          ${money(max / 2)}
        </text>
        <text class="chart-ylabel" x="${pad.left - 8}" y="${pad.top + h + 4}" text-anchor="end">0</text>

        <path class="chart-area" d="${area}"></path>
        <path class="chart-line" d="${line}"></path>

        ${points.map(
          (p) => html`
            <circle
              class="chart-point"
              cx="${p.x.toFixed(1)}"
              cy="${p.y.toFixed(1)}"
              r="3.6"
              tabindex="0"
              data-day="${p.day}"
              data-revenue="${p.revenue}"
              data-orders="${p.orders}"
            ><title>${dayLabel(p.day)} · ${price(p.revenue, suffix)} · ${p.orders} sipariş</title></circle>
          `
        )}
        ${xLabels.map(
          (p) => html`<text class="chart-xlabel" x="${p.x.toFixed(1)}" y="${height - 8}" text-anchor="middle">
            ${dayLabel(p.day)}
          </text>`
        )}
      </svg>
      <div class="chart-tooltip" data-chart-tooltip hidden></div>
    </div>
  `;
}

function daysTabs(active, buildUrl) {
  return html`
    <div class="days-tabs" role="tablist" aria-label="Zaman aralığı">
      ${[7, 30, 90].map(
        (d) => html`<a href="${buildUrl(d)}" role="tab" aria-selected="${d === active}" class="${d === active ? 'is-active' : ''}"
          >${d} gün</a
        >`
      )}
    </div>
  `;
}

/* ------------------------------ durum çubukları -------------------------- */

function statusBars(rows, settings) {
  const total = rows.reduce((sum, r) => sum + r.n, 0) || 1;
  const sorted = [...rows].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));
  if (!sorted.length) {
    return emptyState('Sipariş durumu burada görünür', 'İlk sipariş geldiğinde hangi aşamada kaç sipariş olduğunu buradan takip edersin.');
  }
  return html`
    <div class="status-bars">
      ${sorted.map(
        (r) => html`
          <div class="status-bar-row">
            <div class="status-bar-label">
              <span class="badge ${r.status}">${ORDER_STATUSES[r.status] || r.status}</span>
              <span class="muted num">${r.n}</span>
            </div>
            <div class="status-bar-track">
              <div class="status-bar-fill ${r.status}" style="width:${Math.round((r.n / total) * 100)}%"></div>
            </div>
            <div class="status-bar-total num nowrap">${price(r.total, settings.currency_suffix)}</div>
          </div>
        `
      )}
    </div>
  `;
}

/* ======================================================================== */
/* genel bakış                                                              */
/* ======================================================================== */

/** Yayına hazırlık listesi — tüm adımlar tamamlanınca kendini gizler. */
function setupCard(setup) {
  if (!setup || setup.done >= setup.total) return html``;
  const percent = Math.round((setup.done / setup.total) * 100);
  return html`
    <section class="setup">
      <div class="setup-head">
        <div>
          <h2>Mağazanı yayına hazırla</h2>
          <p>
            Aşağıdaki adımları tamamladığında mağazan satışa hazır olur. Her satıra tıklayarak
            ilgili ekrana gidebilirsin.
          </p>
        </div>
        <div class="setup-progress">
          <span>${setup.done}/${setup.total} tamam</span>
          <span class="setup-bar"><span style="width:${percent}%"></span></span>
        </div>
      </div>
      <div class="setup-list">
        ${setup.steps.map(
          (step) => html`
            <a class="setup-item ${step.done ? 'done' : ''}" href="${step.href}">
              <span class="setup-check" aria-hidden="true">✓</span>
              <span class="setup-text"><strong>${step.title}</strong><span>${step.text}</span></span>
              <span class="muted">${step.done ? '' : 'Git →'}</span>
            </a>
          `
        )}
      </div>
    </section>
  `;
}

export function overviewView(ctx, { setup, kpis, series, days, statusRows, products, recentOrders, lowStock }) {
  const { settings } = ctx;
  const suffix = settings.currency_suffix;

  return html`
    ${pageTitle('Genel Bakış', {
      sub: `${settings.site_domain} — mağazanın bugünkü durumu`,
      actions: html`
        <a class="btn ghost" href="/admin/urunler/yeni">${icons.plus} Yeni ürün</a>
        <a class="btn ghost" href="/admin/siparisler">${icons.box} Siparişler</a>
        <a class="btn" href="/admin/ayarlar">${icons.settings} Ayarlar</a>
      `,
    })}

    ${setupCard(setup)}

    <div class="stats">
      <div class="stat">
        <div class="label">Toplam Ciro</div>
        <div class="value">${price(kpis.revenue, suffix)}</div>
        <div class="delta">İptal/iade hariç</div>
      </div>
      <div class="stat">
        <div class="label">Son 30 Gün Ciro</div>
        <div class="value">${price(kpis.revenue30, suffix)}</div>
        <div class="delta">${kpis.orders30} sipariş</div>
      </div>
      <div class="stat">
        <div class="label">Sipariş</div>
        <div class="value">${kpis.orders}</div>
        <div class="delta">${kpis.pendingOrders} bekliyor</div>
      </div>
      <div class="stat">
        <div class="label">Ortalama Sepet</div>
        <div class="value">${price(kpis.avgOrder, suffix)}</div>
        <div class="delta">İptal/iade hariç</div>
      </div>
      <div class="stat">
        <div class="label">Bekleyen Sipariş</div>
        <div class="value">${kpis.pendingOrders}</div>
        <div class="delta"><a href="/admin/siparisler?status=pending">İncele →</a></div>
      </div>
      <div class="stat">
        <div class="label">Müşteri</div>
        <div class="value">${kpis.customers}</div>
        <div class="delta">${kpis.pendingReviews} bekleyen yorum</div>
      </div>
      <div class="stat">
        <div class="label">Bülten Abonesi</div>
        <div class="value">${kpis.subscribers}</div>
        <div class="delta"><a href="/admin/aboneler">Listeyi gör →</a></div>
      </div>
      <div class="stat">
        <div class="label">Stoğu Biten Beden</div>
        <div class="value">${kpis.outOfStock}</div>
        <div class="delta"><a href="/admin/stok?low=1">Stoğa bak →</a></div>
      </div>
    </div>

    <div class="layout-2">
      <div>
        ${card(
          'Satış Grafiği',
          html`
            <div class="card-head-row">
              <div class="muted">Son ${days} günün günlük cirosu</div>
              ${daysTabs(days, (d) => `/admin?days=${d}`)}
            </div>
            ${series.length ? salesChart(series, { suffix }) : html`<div class="empty-state">Veri yok.</div>`}
          `
        )}

        ${card(
          'Son Siparişler',
          recentOrders.length
            ? html`
                <div class="table-wrap">
                  <table class="table">
                    <thead>
                      <tr>
                        <th>No</th>
                        <th>Müşteri</th>
                        <th>Tarih</th>
                        <th>Durum</th>
                        <th class="right">Tutar</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${recentOrders.map(
                        (o) => html`
                          <tr>
                            <td><a href="/admin/siparisler/${o.id}"><strong>${o.number}</strong></a></td>
                            <td>${o.name}<div class="muted">${o.email}</div></td>
                            <td class="nowrap muted">${formatDate(o.created_at)}</td>
                            <td><span class="badge ${o.status}">${ORDER_STATUSES[o.status] || o.status}</span></td>
                            <td class="right nowrap num">${price(o.total, suffix)}</td>
                          </tr>
                        `
                      )}
                    </tbody>
                  </table>
                </div>
              `
            : emptyState('Henüz sipariş yok', 'Mağazandan gelen siparişler buraya düşer. Akışı denemek için kendine bir test siparişi verebilirsin.', { href: '/', label: 'Mağazayı aç' })
        )}

        ${card(
          'En Çok Satanlar',
          products.length
            ? html`
                <div class="table-wrap">
                  <table class="table">
                    <thead>
                      <tr>
                        <th>Ürün</th>
                        <th class="right">Adet</th>
                        <th class="right">Ciro</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${products.map(
                        (p) => html`
                          <tr>
                            <td>
                              <a href="/products/${p.slug}" target="_blank" rel="noopener"><strong>${p.title}</strong></a>
                              <div class="muted">${p.color || '—'}</div>
                            </td>
                            <td class="right num">${p.qty}</td>
                            <td class="right nowrap num">${price(p.revenue, suffix)}</td>
                          </tr>
                        `
                      )}
                    </tbody>
                  </table>
                </div>
              `
            : emptyState('Son 90 günde satış yok', 'Satış yapmaya başladığında en çok satan ürünlerin sıralaması burada çıkar.')
        )}
      </div>

      <div>
        ${card('Sipariş Durumu', statusBars(statusRows, settings))}

        ${card(
          'Stok Uyarısı',
          lowStock.length
            ? html`
                <table class="table">
                  <tbody>
                    ${lowStock.map(
                      (v) => html`
                        <tr>
                          <td>
                            <a href="/admin/urunler/${v.product_id}">${v.title}</a>
                            <div class="muted">${v.color ? `${v.color} · ` : ''}Beden ${v.size}</div>
                          </td>
                          <td class="right">
                            <span class="badge ${v.stock === 0 ? 'off' : 'pending'}">${v.stock} adet</span>
                          </td>
                        </tr>
                      `
                    )}
                  </tbody>
                </table>
              `
            : emptyState('Stoklar iyi durumda', 'Bir bedenin stoğu azaldığında burada uyarı görürsün.')
        )}
      </div>
    </div>
  `;
}

/* ======================================================================== */
/* detaylı satış raporu                                                     */
/* ======================================================================== */

export function reportView(ctx, { from, to, kpis, series, statusRows, products, paymentRows }) {
  const { settings } = ctx;
  const suffix = settings.currency_suffix;

  return html`
    ${pageTitle('Satış Raporu', { sub: 'Seçtiğin tarih aralığındaki ciro, sipariş ve ürün dökümü' })}

    ${card(
      '',
      html`
        <form class="toolbar" method="get" action="/admin/rapor">
          <label class="field" style="margin:0"><span>Başlangıç</span><input type="date" name="from" value="${from}" /></label>
          <label class="field" style="margin:0"><span>Bitiş</span><input type="date" name="to" value="${to}" /></label>
          <button class="btn sm" type="submit" style="align-self:flex-end">Uygula</button>
          <span class="spacer"></span>
          <div class="days-tabs" style="align-self:flex-end">
            <a href="/admin/rapor?from=${isoDaysAgo(6)}&to=${isoDaysAgo(0)}">Son 7 gün</a>
            <a href="/admin/rapor?from=${isoDaysAgo(29)}&to=${isoDaysAgo(0)}">Son 30 gün</a>
            <a href="/admin/rapor?from=${isoDaysAgo(89)}&to=${isoDaysAgo(0)}">Son 90 gün</a>
          </div>
        </form>
      `
    )}

    <div class="stats">
      <div class="stat">
        <div class="label">Ciro</div>
        <div class="value">${price(kpis.revenue, suffix)}</div>
        <div class="delta">İptal/iade hariç</div>
      </div>
      <div class="stat">
        <div class="label">Sipariş</div>
        <div class="value">${kpis.orders}</div>
      </div>
      <div class="stat">
        <div class="label">Ortalama Sepet</div>
        <div class="value">${price(kpis.avgOrder, suffix)}</div>
      </div>
      <div class="stat">
        <div class="label">Satılan Adet</div>
        <div class="value">${kpis.itemsSold}</div>
        <div class="delta">${price(kpis.discount, suffix)} indirim verildi</div>
      </div>
    </div>

    <div class="layout-2">
      <div>
        ${card(
          'Günlük Ciro',
          series.length ? salesChart(series, { suffix }) : html`<div class="empty-state">Bu aralıkta veri yok.</div>`
        )}
        ${card(
          'En Çok Satan Ürünler',
          products.length
            ? html`
                <table class="table">
                  <thead>
                    <tr>
                      <th>Ürün</th>
                      <th class="right">Adet</th>
                      <th class="right">Ciro</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${products.map(
                      (p) => html`
                        <tr>
                          <td><strong>${p.title}</strong><div class="muted">${p.color || '—'}</div></td>
                          <td class="right num">${p.qty}</td>
                          <td class="right nowrap num">${price(p.revenue, suffix)}</td>
                        </tr>
                      `
                    )}
                  </tbody>
                </table>
              `
            : html`<div class="empty-state">Bu aralıkta satış yok.</div>`
        )}
      </div>
      <div>
        ${card('Durum Dağılımı', statusBars(statusRows, settings))}
        ${card(
          'Ödeme Yöntemi',
          paymentRows.length
            ? html`
                <table class="table">
                  <tbody>
                    ${paymentRows.map(
                      (r) => html`
                        <tr>
                          <td>${paymentMethodLabel(r.payment_method)}</td>
                          <td class="right num">${r.n}</td>
                          <td class="right nowrap num">${price(r.total, suffix)}</td>
                        </tr>
                      `
                    )}
                  </tbody>
                </table>
              `
            : html`<div class="empty-state">Veri yok.</div>`
        )}
      </div>
    </div>
  `;
}

function paymentMethodLabel(method) {
  const map = { havale: 'Havale / EFT', kapida: 'Kapıda Ödeme', kart: 'Kredi Kartı' };
  return map[method] || method || '—';
}

function isoDaysAgo(n) {
  return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
}

/* ======================================================================== */
/* stok yönetimi                                                            */
/* ======================================================================== */

export function stockView(ctx, { variants, search, onlyLow, threshold }) {
  return html`
    ${pageTitle('Stok Takibi', { sub: `${variants.length} beden kaydı · uyarı eşiği ${threshold} adet` })}

    ${pageHelp(
      'Her ürünün her bedeni ayrı bir stok satırıdır. “Yeni stok” sütununa güncel adedi yazıp ' +
        'sayfanın altından kaydet; sistem farkı hesaplayıp stok hareketi olarak kaydeder. ' +
        'Sipariş geldiğinde stok otomatik düşer, sipariş iptal edilirse geri yüklenir.'
    )}

    <form class="toolbar" method="get" action="/admin/stok">
      <input type="search" name="q" value="${search}" placeholder="Ürün, renk veya SKU ara…" />
      <label class="check"><input type="checkbox" name="low" value="1" ${onlyLow ? 'checked' : ''} /> Yalnızca düşük stok</label>
      <button class="btn ghost sm" type="submit">Filtrele</button>
      ${search || onlyLow ? html`<a class="btn ghost sm" href="/admin/stok">Temizle</a>` : ''}
    </form>

    <form method="post" action="/admin/stok">
      <input type="hidden" name="_csrf" value="${ctx.csrf}" />
      <input type="hidden" name="q" value="${search}" />
      <input type="hidden" name="low" value="${onlyLow ? '1' : ''}" />
      <div class="table-wrap">
        <table class="table stock-table">
          <thead>
            <tr>
              <th>Ürün</th>
              <th>Beden</th>
              <th>SKU</th>
              <th class="right">Mevcut</th>
              <th>Yeni stok</th>
              <th>Son hareket</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${variants.length
              ? variants.map(
                  (v) => html`
                    <tr>
                      <td>
                        <div class="row-media">
                          <img class="thumb" src="${v.image || '/img/placeholder.svg'}" alt="" />
                          <div>
                            <a href="/admin/urunler/${v.product_id}"><strong>${v.title}</strong></a>
                            <div class="muted">${v.color || '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td class="nowrap">${v.size}</td>
                      <td class="muted nowrap">${v.sku || '—'}</td>
                      <td class="right"><span class="badge ${v.stock <= threshold ? (v.stock === 0 ? 'off' : 'pending') : 'on'}">${v.stock}</span></td>
                      <td>
                        <input type="number" name="stock_${v.id}" value="${v.stock}" min="0" style="width:90px" />
                      </td>
                      <td class="muted nowrap">${v.last_movement ? formatDate(v.last_movement) : '—'}</td>
                      <td class="right"><a class="btn ghost sm" href="/admin/stok/${v.id}">Geçmiş</a></td>
                    </tr>
                  `
                )
              : html`<tr><td colspan="7"><div class="empty-state">Varyant bulunamadı.</div></td></tr>`}
          </tbody>
        </table>
      </div>
      ${variants.length ? html`<div class="sticky-actions"><button class="btn" type="submit">Stokları kaydet</button></div>` : ''}
    </form>
  `;
}

const MOVEMENT_LABELS = {
  order: 'Sipariş',
  cancel: 'İptal',
  refund: 'İade',
  manual: 'Manuel düzeltme',
  restock: 'Stok girişi',
};

export function stockHistoryView(ctx, { variant, movements }) {
  return html`
    ${pageTitle(`${variant.title} · Stok Geçmişi`, {
      sub: `${variant.color ? `${variant.color} · ` : ''}Beden ${variant.size} · SKU ${variant.sku || '—'}`,
      actions: html`<a class="btn ghost" href="/admin/stok">Stok listesine dön</a>`,
    })}
    ${card(
      '',
      movements.length
        ? html`
            <table class="table">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Değişim</th>
                  <th>Sebep</th>
                  <th>Sipariş</th>
                  <th>Not</th>
                </tr>
              </thead>
              <tbody>
                ${movements.map(
                  (m) => html`
                    <tr>
                      <td class="nowrap muted">${formatDate(m.created_at)}</td>
                      <td class="num ${m.delta > 0 ? '' : 'muted'}" style="color:${m.delta > 0 ? 'var(--ok)' : 'var(--bad)'}">
                        ${m.delta > 0 ? '+' : ''}${m.delta}
                      </td>
                      <td>${MOVEMENT_LABELS[m.reason] || m.reason || '—'}</td>
                      <td>
                        ${m.order_number
                          ? html`<a href="/admin/siparisler/${m.order_id}">${m.order_number}</a>`
                          : html`<span class="muted">—</span>`}
                      </td>
                      <td class="muted">${m.note || '—'}</td>
                    </tr>
                  `
                )}
              </tbody>
            </table>
          `
        : html`<div class="empty-state">Bu varyant için hareket kaydı yok.</div>`
    )}
  `;
}
