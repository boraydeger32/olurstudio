import { html, raw, price } from '../lib/html.js';
import { bool } from '../lib/http.js';
import { breadcrumb, icons } from './layout.js';
import { productGrid, emptyState } from './components.js';
import { ORDER_STATUSES, shippingCostFor } from '../models.js';

/**
 * Sepet, mini sepet, ödeme ve sipariş sonucu görünümleri.
 * Sahibi: sepet/ödeme modülü.
 */

/** Koşullu HTML niteliği — escape edilmeden basılır (yalnızca sabit metinlerle kullan). */
const attr = (cond, text) => (cond ? raw(text) : '');

export const TURKISH_CITIES = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Amasya', 'Ankara', 'Antalya', 'Artvin', 'Aydın', 'Balıkesir',
  'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum', 'Denizli',
  'Diyarbakır', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkâri',
  'Hatay', 'Isparta', 'Mersin', 'İstanbul', 'İzmir', 'Kars', 'Kastamonu', 'Kayseri', 'Kırklareli', 'Kırşehir',
  'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa', 'Kahramanmaraş', 'Mardin', 'Muğla', 'Muş', 'Nevşehir',
  'Niğde', 'Ordu', 'Rize', 'Sakarya', 'Samsun', 'Siirt', 'Sinop', 'Sivas', 'Tekirdağ', 'Tokat',
  'Trabzon', 'Tunceli', 'Şanlıurfa', 'Uşak', 'Van', 'Yozgat', 'Zonguldak', 'Aksaray', 'Bayburt', 'Karaman',
  'Kırıkkale', 'Batman', 'Şırnak', 'Bartın', 'Ardahan', 'Iğdır', 'Yalova', 'Karabük', 'Kilis', 'Osmaniye', 'Düzce',
].sort((a, b) => a.localeCompare(b, 'tr'));

/* ======================================================================== */
/* küçük yardımcılar                                                       */
/* ======================================================================== */

function freeShippingPct(cart) {
  if (!cart.freeShippingThreshold) return 100;
  const afterDiscount = Math.max(0, cart.subtotal - cart.discount);
  return Math.max(0, Math.min(100, Math.round((afterDiscount / cart.freeShippingThreshold) * 100)));
}

function shippingLabel(method, cart, settings) {
  if (cart.coupon?.type === 'free_shipping') return 'Ücretsiz';
  const afterDiscount = Math.max(0, cart.subtotal - cart.discount);
  const cost = shippingCostFor(method, afterDiscount);
  return cost > 0 ? price(cost, settings.currency_suffix) : 'Ücretsiz';
}

function summaryRows(cart, settings, extra = null) {
  return html`
    <h2 class="summary-title">Sipariş Özeti</h2>
    <div class="summary-line"><span>Ara Toplam</span><span>${price(cart.subtotal, settings.currency_suffix)}</span></div>
    ${cart.discount > 0
      ? html`<div class="summary-line is-discount">
          <span>İndirim${cart.couponCode ? ` (${cart.couponCode})` : ''}</span>
          <span>-${price(cart.discount, settings.currency_suffix)}</span>
        </div>`
      : ''}
    <div class="summary-line">
      <span>Kargo</span>
      <span>${cart.shipping > 0 ? price(cart.shipping, settings.currency_suffix) : 'Ücretsiz'}</span>
    </div>
    ${extra || ''}
    <div class="summary-line is-total"><span>Toplam</span><span>${price(cart.total, settings.currency_suffix)}</span></div>
  `;
}

function textField(name, label, value, error, opts = {}) {
  const { type = 'text', required = false, autocomplete = '', tag = 'input', inputmode = '' } = opts;
  const describedBy = error ? `${name}-err` : '';
  const body =
    tag === 'textarea'
      ? html`<textarea name="${name}" ${attr(required, 'required')} aria-invalid="${error ? 'true' : 'false'}"
          ${describedBy ? raw(`aria-describedby="${describedBy}"`) : ''}>${value}</textarea>`
      : html`<input type="${type}" name="${name}" value="${value}" ${attr(required, 'required')}
          ${autocomplete ? raw(`autocomplete="${autocomplete}"`) : ''} ${inputmode ? raw(`inputmode="${inputmode}"`) : ''}
          aria-invalid="${error ? 'true' : 'false'}" ${describedBy ? raw(`aria-describedby="${describedBy}"`) : ''} />`;
  return html`<label class="field">
    <span>${label}${required ? ' *' : ''}</span>
    ${body}
    ${error ? html`<span class="field-error" id="${describedBy}">${error}</span>` : ''}
  </label>`;
}

function citySelect(name, label, value, error) {
  return html`<label class="field">
    <span>${label} *</span>
    <select name="${name}" required aria-invalid="${error ? 'true' : 'false'}">
      <option value="">Seçiniz</option>
      ${TURKISH_CITIES.map((c) => html`<option value="${c}" ${attr(value === c, 'selected')}>${c}</option>`)}
    </select>
    ${error ? html`<span class="field-error">${error}</span>` : ''}
  </label>`;
}

function paymentOption(value, id, title, hint, icon, current) {
  return html`<label class="payment-method">
    <input type="radio" name="payment_method" id="${id}" value="${value}" ${attr(current === value, 'checked')} />
    ${icon}
    <span class="payment-method-text"><strong>${title}</strong><span class="muted">${hint}</span></span>
  </label>`;
}

function hasShippingError(errors) {
  return [
    'ship_address', 'ship_district', 'ship_city', 'ship_zip',
    'bill_address', 'bill_district', 'bill_city', 'bill_zip',
    'invoice_type', 'tc_no', 'company', 'tax_office', 'tax_no',
  ].some((k) => errors[k]);
}

function hasPaymentError(errors) {
  return ['payment_method', 'kvkk_accepted', 'terms_accepted'].some((k) => errors[k]);
}

function bankInfoBox(settings) {
  return html`
    <div class="bank-info-box">
      <h2 class="order-section-title">Banka Hesap Bilgileri</h2>
      <p>Lütfen ödemenizi aşağıdaki hesaba yapıp açıklama kısmına sipariş numaranızı yazınız.</p>
      <dl>
        <dt>Banka</dt><dd>${settings.bank_name}</dd>
        <dt>Hesap Sahibi</dt><dd>${settings.bank_account_name}</dd>
        <dt>IBAN</dt><dd>${settings.bank_iban}</dd>
      </dl>
    </div>
  `;
}

function orderStatusSteps(order) {
  if (['cancelled', 'refunded'].includes(order.status)) {
    return html`<div class="order-status-badge">
      <span class="badge ${order.status}">${ORDER_STATUSES[order.status]}</span>
    </div>`;
  }
  const flow = ['pending', 'preparing', 'shipped', 'delivered'];
  const labels = { pending: 'Alındı', preparing: 'Hazırlanıyor', shipped: 'Kargoda', delivered: 'Teslim Edildi' };
  const effective = order.status === 'paid' ? 'pending' : order.status;
  const index = Math.max(0, flow.indexOf(effective));
  return html`
    <ol class="order-steps">
      ${flow.map(
        (step, i) => html`<li class="${i <= index ? 'is-done' : ''} ${i === index ? 'is-current' : ''}"
          ${attr(i === index, 'aria-current="step"')}>
          <span class="order-step-dot"></span><span>${labels[step]}</span>
        </li>`
      )}
    </ol>
  `;
}

/* ======================================================================== */
/* mini sepet                                                              */
/* ======================================================================== */

function minicartRow(item, settings) {
  return html`
    <div class="minicart-row" data-cart-line="${item.variant_id}">
      <a class="minicart-media" href="/products/${item.slug}">
        <img src="${item.image || '/img/placeholder.svg'}" alt="${item.title}" loading="lazy" />
      </a>
      <div class="minicart-info">
        <a class="minicart-title" href="/products/${item.slug}">${item.title}</a>
        <div class="minicart-meta">${[item.color, item.size].filter(Boolean).join(' · ')}</div>
        <div class="minicart-row-foot">
          <div class="qty" data-qty data-variant="${item.variant_id}">
            <button type="button" data-step="-1" aria-label="Azalt">−</button>
            <input type="number" name="qty" value="${item.qty}" min="1" max="${item.stock}" inputmode="numeric"
              aria-label="${item.title} adedi" />
            <button type="button" data-step="1" aria-label="Artır" ${attr(item.qty >= item.stock, 'disabled')}>+</button>
          </div>
          <button type="button" class="minicart-remove" data-remove="${item.variant_id}" aria-label="Sepetten kaldır">
            ${icons.trash}
          </button>
        </div>
      </div>
      <strong class="minicart-price">${price(item.lineTotal, settings.currency_suffix)}</strong>
    </div>
  `;
}

/** GET /api/sepet ve diğer JSON uçlarının `cart.html` alanı için mini sepet gövdesi. */
export function minicartView(ctx) {
  const cart = ctx.cart;
  const { settings } = ctx;

  if (!cart.items.length) {
    return html`
      <div class="minicart-empty">
        <p>Sepetiniz şu anda boş.</p>
        <a class="btn inline" href="/collections/all" data-close>Alışverişe başla</a>
      </div>
    `;
  }

  const pct = freeShippingPct(cart);

  return html`
    <div class="minicart-progress">
      ${cart.remainingForFreeShipping > 0
        ? html`<p>${price(cart.remainingForFreeShipping, settings.currency_suffix)} daha ekleyin, kargo ücretsiz olsun!</p>`
        : html`<p>${icons.check} Ücretsiz kargo kazandınız.</p>`}
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
    </div>
    <div class="minicart-list">${cart.items.map((item) => minicartRow(item, settings))}</div>
    <div class="minicart-foot">
      <div class="minicart-subtotal"><span>Ara Toplam</span><strong>${price(cart.subtotal, settings.currency_suffix)}</strong></div>
      <p class="muted minicart-note">Kargo ve indirimler ödeme adımında hesaplanır.</p>
      <div class="minicart-actions">
        <a class="btn light" href="/sepet" data-close>Sepete Git</a>
        <a class="btn solid" href="/odeme">Ödemeye Geç</a>
      </div>
    </div>
  `;
}

/* ======================================================================== */
/* sepet sayfası                                                           */
/* ======================================================================== */

function cartRow(item, ctx, settings) {
  return html`
    <div class="cart-row" data-cart-line="${item.variant_id}">
      <a class="cart-row-media" href="/products/${item.slug}">
        <img src="${item.image || '/img/placeholder.svg'}" alt="${item.title}" loading="lazy" />
      </a>
      <div class="cart-row-info">
        <a class="cart-row-title" href="/products/${item.slug}">${item.title}</a>
        <div class="cart-row-meta">${[item.color, item.size].filter(Boolean).join(' · ')}</div>
        <div class="cart-row-meta muted">SKU: ${item.sku}</div>
        ${item.qty >= item.stock ? html`<div class="cart-row-stock">Son ${item.stock} adet kaldı</div>` : ''}
        <form class="cart-row-remove-form" action="/sepet/sil" method="post">
          <input type="hidden" name="_csrf" value="${ctx.csrf}" />
          <input type="hidden" name="variant_id" value="${item.variant_id}" />
          <button type="submit" class="link-sm" data-remove="${item.variant_id}">Kaldır</button>
        </form>
      </div>
      <div class="cart-row-price muted">${price(item.price, settings.currency_suffix)}</div>
      <form class="cart-row-qty-form" action="/sepet/guncelle" method="post">
        <input type="hidden" name="_csrf" value="${ctx.csrf}" />
        <input type="hidden" name="variant_id" value="${item.variant_id}" />
        <div class="qty" data-qty data-variant="${item.variant_id}">
          <button type="button" data-step="-1" aria-label="Azalt">−</button>
          <input type="number" name="qty" value="${item.qty}" min="1" max="${item.stock}" inputmode="numeric"
            aria-label="${item.title} adedi" />
          <button type="button" data-step="1" aria-label="Artır" ${attr(item.qty >= item.stock, 'disabled')}>+</button>
        </div>
        <button type="submit" class="btn sm light cart-qty-submit">Güncelle</button>
      </form>
      <strong class="cart-row-total">${price(item.lineTotal, settings.currency_suffix)}</strong>
    </div>
  `;
}

export function cartView(ctx, { cart, suggested = [] }) {
  const { settings } = ctx;

  if (!cart.items.length) {
    return html`
      ${breadcrumb([{ label: 'Sepetim' }])}
      ${emptyState(
        'Sepetiniz boş',
        'Sepetinize henüz ürün eklemediniz. Yeni sezon parçalarımıza göz atın.',
        '/collections/all',
        'Alışverişe başla'
      )}
      ${suggested.length
        ? html`<div class="section-head"><h2>Sizin İçin Seçtiklerimiz</h2></div>${productGrid(suggested, ctx)}`
        : ''}
    `;
  }

  const pct = freeShippingPct(cart);

  return html`
    ${breadcrumb([{ label: 'Sepetim' }])}
    <div class="page-head left wrap"><h1>Sepetim (${cart.count})</h1></div>

    <div class="cart-layout wrap">
      <div class="cart-main">
        <div class="cart-progress">
          ${cart.remainingForFreeShipping > 0
            ? html`<p>${price(cart.remainingForFreeShipping, settings.currency_suffix)} daha ekleyin, kargo ücretsiz olsun!</p>`
            : html`<p>${icons.check} Ücretsiz kargo kazandınız.</p>`}
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>

        <div class="cart-list">${cart.items.map((item) => cartRow(item, ctx, settings))}</div>

        <div class="cart-coupon">
          ${cart.coupon
            ? html`
              <div class="coupon-chip">
                <span>${icons.tag} Kupon uygulandı: <strong>${cart.couponCode}</strong></span>
                <form action="/sepet/kupon/sil" method="post">
                  <input type="hidden" name="_csrf" value="${ctx.csrf}" />
                  <button type="submit" class="link-sm">Kaldır</button>
                </form>
              </div>
            `
            : html`
              <form class="coupon-form" action="/sepet/kupon" method="post">
                <input type="hidden" name="_csrf" value="${ctx.csrf}" />
                <input type="text" name="code" placeholder="Kupon kodu" aria-label="Kupon kodu" autocomplete="off" />
                <button type="submit" class="btn sm">Uygula</button>
              </form>
            `}
        </div>

        <div class="cart-shipping">
          <h2>Kargo Yöntemi</h2>
          <form action="/sepet/kargo" method="post">
            <input type="hidden" name="_csrf" value="${ctx.csrf}" />
            ${cart.shippingMethods.map(
              (method) => html`
                <label class="shipping-option">
                  <input type="radio" name="method_id" value="${method.id}"
                    ${attr(cart.shippingMethod?.id === method.id, 'checked')} />
                  <span class="shipping-option-body">
                    <span class="shipping-option-name">${method.name}</span>
                    ${method.eta ? html`<span class="shipping-option-eta">${method.eta}</span>` : ''}
                    ${method.description ? html`<span class="shipping-option-eta">${method.description}</span>` : ''}
                  </span>
                  <span class="shipping-option-price">${shippingLabel(method, cart, settings)}</span>
                </label>
              `
            )}
            <button type="submit" class="btn sm light">Kargoyu Güncelle</button>
          </form>
        </div>

        <a class="btn light cart-continue" href="/collections/all">&larr; Alışverişe Devam Et</a>
      </div>

      <aside class="cart-summary summary-box">
        ${summaryRows(cart, settings)}
        <a class="btn solid" href="/odeme">Ödemeye Geç</a>
      </aside>
    </div>

    ${suggested.length
      ? html`<div class="section-head"><h2>Beğenebileceğiniz Diğer Ürünler</h2></div>${productGrid(suggested, ctx)}`
      : ''}
  `;
}

/* ======================================================================== */
/* ödeme sayfası                                                           */
/* ======================================================================== */

export function checkoutView(ctx, { cart, values, errors, addresses, activeStep }) {
  const { settings } = ctx;
  const codFee = Number(settings.cod_fee) || 0;
  const showCodFee = values.payment_method === 'kapida' && codFee > 0;
  const total = showCodFee ? Math.round((cart.total + codFee) * 100) / 100 : cart.total;

  const steps = ['contact', 'shipping', 'payment'];
  const stepLabels = { contact: 'İletişim', shipping: 'Teslimat', payment: 'Ödeme' };
  const errorList = Object.values(errors);

  return html`
    ${breadcrumb([{ href: '/sepet', label: 'Sepetim' }, { label: 'Ödeme' }])}
    <div class="page-head left wrap"><h1>Ödeme</h1></div>

    <div class="checkout-layout wrap">
      <div class="checkout-main">
        ${errorList.length
          ? html`<div class="inline-error" data-error-summary tabindex="-1" role="alert">
              <strong>Lütfen aşağıdaki alanları kontrol edin:</strong>
              <ul>${errorList.map((msg) => html`<li>${msg}</li>`)}</ul>
            </div>`
          : ''}

        <ol class="checkout-indicator" aria-label="Sipariş adımları">
          ${steps.map(
            (step, i) => html`<li data-step-indicator="${step}" ${attr(activeStep === step, 'aria-current="step"')}>
              <span class="checkout-indicator-num">${i + 1}</span><span>${stepLabels[step]}</span>
            </li>`
          )}
        </ol>

        <form id="checkout-form" class="checkout-form" action="/odeme" method="post" novalidate>
          <input type="hidden" name="_csrf" value="${ctx.csrf}" />

          <details class="checkout-step" data-step="contact" open
            ${attr(!!(errors.name || errors.email || errors.phone), 'data-has-error')}>
            <summary class="checkout-step-head">
              <span class="checkout-step-num">1</span><span>İletişim Bilgileri</span>
              <button type="button" class="checkout-step-edit" data-step-edit hidden>Düzenle</button>
            </summary>
            <div class="checkout-step-body">
              ${!ctx.customer
                ? html`<p class="muted">Zaten üye misiniz? <a class="link-underline" href="/giris?next=/odeme">Giriş yapın</a>.</p>`
                : ''}
              <div class="form-grid two">
                ${textField('name', 'Ad Soyad', values.name, errors.name, { required: true, autocomplete: 'name' })}
                ${textField('email', 'E-posta', values.email, errors.email, {
                  type: 'email', required: true, autocomplete: 'email',
                })}
              </div>
              ${textField('phone', 'Telefon', values.phone, errors.phone, {
                type: 'tel', required: true, autocomplete: 'tel',
              })}
              <div class="checkout-step-actions">
                <button type="button" class="btn sm" data-step-next>Teslimata Devam Et</button>
              </div>
            </div>
          </details>

          <details class="checkout-step" data-step="shipping" open ${attr(hasShippingError(errors), 'data-has-error')}>
            <summary class="checkout-step-head">
              <span class="checkout-step-num">2</span><span>Teslimat Bilgileri</span>
              <button type="button" class="checkout-step-edit" data-step-edit hidden>Düzenle</button>
            </summary>
            <div class="checkout-step-body">
              ${addresses.length
                ? html`
                  <label class="field">
                    <span>Kayıtlı Adreslerim</span>
                    <select name="address_id" data-address-select>
                      ${addresses.map(
                        (a) => html`<option value="${a.id}"
                          data-address="${a.address}" data-district="${a.district}" data-city="${a.city}" data-zip="${a.zip}"
                          ${attr(values.address_id === String(a.id), 'selected')}>
                          ${a.title} — ${a.address.slice(0, 44)}${a.address.length > 44 ? '…' : ''}
                        </option>`
                      )}
                      <option value="" ${attr(!values.address_id, 'selected')}>Yeni adres gir</option>
                    </select>
                  </label>
                `
                : ''}
              ${textField('ship_address', 'Adres', values.ship_address, errors.ship_address, {
                required: true, tag: 'textarea',
              })}
              <div class="form-grid three">
                ${textField('ship_district', 'İlçe', values.ship_district, errors.ship_district, { required: true })}
                ${citySelect('ship_city', 'İl', values.ship_city, errors.ship_city)}
                ${textField('ship_zip', 'Posta Kodu', values.ship_zip, errors.ship_zip, { inputmode: 'numeric' })}
              </div>
              ${textField('note', 'Sipariş Notu (opsiyonel)', values.note, '', { tag: 'textarea' })}

              <div class="checkout-divider"></div>

              <label class="check">
                <input type="checkbox" name="bill_same" id="billSame" value="1" ${attr(!!values.bill_same, 'checked')} />
                Fatura adresi teslimat adresiyle aynı
              </label>

              <div class="billing-fields">
                <div class="form-grid two">
                  ${textField('bill_name', 'Fatura Adı Soyadı', values.bill_name, errors.bill_name)}
                </div>
                ${textField('bill_address', 'Fatura Adresi', values.bill_address, errors.bill_address, { tag: 'textarea' })}
                <div class="form-grid three">
                  ${textField('bill_district', 'İlçe', values.bill_district, errors.bill_district)}
                  ${citySelect('bill_city', 'İl', values.bill_city, errors.bill_city)}
                  ${textField('bill_zip', 'Posta Kodu', values.bill_zip, errors.bill_zip, { inputmode: 'numeric' })}
                </div>
              </div>

              <div class="invoice-type-options">
                <label class="radio-pill">
                  <input type="radio" name="invoice_type" id="invBireysel" value="bireysel"
                    ${attr(values.invoice_type !== 'kurumsal', 'checked')} /> Bireysel Fatura
                </label>
                <label class="radio-pill">
                  <input type="radio" name="invoice_type" id="invKurumsal" value="kurumsal"
                    ${attr(values.invoice_type === 'kurumsal', 'checked')} /> Kurumsal Fatura
                </label>
              </div>

              <div class="invoice-fields" data-fields="bireysel">
                ${textField('tc_no', 'TC Kimlik No (opsiyonel)', values.tc_no, errors.tc_no, { inputmode: 'numeric' })}
              </div>
              <div class="invoice-fields" data-fields="kurumsal">
                ${textField('company', 'Firma Adı', values.company, errors.company)}
                <div class="form-grid two">
                  ${textField('tax_office', 'Vergi Dairesi', values.tax_office, errors.tax_office)}
                  ${textField('tax_no', 'Vergi No', values.tax_no, errors.tax_no, { inputmode: 'numeric' })}
                </div>
              </div>

              <div class="checkout-step-actions">
                <button type="button" class="btn sm" data-step-next>Ödemeye Devam Et</button>
              </div>
            </div>
          </details>

          <details class="checkout-step" data-step="payment" open ${attr(hasPaymentError(errors), 'data-has-error')}>
            <summary class="checkout-step-head">
              <span class="checkout-step-num">3</span><span>Ödeme</span>
            </summary>
            <div class="checkout-step-body">
              ${errors.payment_method ? html`<p class="field-error">${errors.payment_method}</p>` : ''}
              <div class="payment-methods">
                ${bool(settings.enable_card_payment)
                  ? paymentOption(
                      'kart', 'payKart', 'Kart ile Öde', '3D Secure ile güvenli ödeme',
                      icons.card, values.payment_method
                    )
                  : ''}
                ${bool(settings.enable_bank_transfer)
                  ? paymentOption(
                      'havale', 'payHavale', 'Havale / EFT', 'Sipariş sonrası banka bilgileri gösterilir',
                      icons.bank, values.payment_method
                    )
                  : ''}
                ${bool(settings.enable_cod)
                  ? paymentOption(
                      'kapida', 'payKapida', 'Kapıda Ödeme',
                      codFee > 0 ? `+${price(codFee, settings.currency_suffix)} ek ücret` : 'Teslimatta nakit veya kart',
                      icons.cash, values.payment_method
                    )
                  : ''}

                <div class="payment-fields" data-fields="kart">
                  <div class="form-grid two">
                    <label class="field"><span>Kart Üzerindeki Ad</span><input type="text" autocomplete="cc-name" /></label>
                    <label class="field"><span>Kart Numarası</span>
                      <input type="text" inputmode="numeric" autocomplete="cc-number" placeholder="•••• •••• •••• ••••" />
                    </label>
                  </div>
                  <div class="form-grid three">
                    <label class="field"><span>Son Kullanma</span><input type="text" autocomplete="cc-exp" placeholder="AA/YY" /></label>
                    <label class="field"><span>CVC</span><input type="text" inputmode="numeric" autocomplete="cc-csc" placeholder="•••" /></label>
                  </div>
                  <p class="inline-note">Kart bilgileriniz sunucumuzda saklanmaz; ödeme güvenli sağlayıcı sayfasında tamamlanır.</p>
                </div>
                <div class="payment-fields" data-fields="havale">
                  <p class="inline-note">Siparişiniz onaylandıktan sonra banka hesap bilgileri bu sayfada ve e-postanızda gösterilecektir.</p>
                </div>
                <div class="payment-fields" data-fields="kapida">
                  <p class="inline-note">
                    ${codFee > 0
                      ? `Kapıda ödeme seçeneğinde ${price(codFee, settings.currency_suffix)} ek hizmet bedeli uygulanır.`
                      : 'Kapıda ödemede ek ücret bulunmamaktadır.'}
                  </p>
                </div>
              </div>

              <div class="checkout-legal">
                <label class="check">
                  <input type="checkbox" name="kvkk_accepted" value="1" required ${attr(!!values.kvkk_accepted, 'checked')}
                    aria-invalid="${errors.kvkk_accepted ? 'true' : 'false'}" />
                  <span><a class="link-underline" href="/pages/gizlilik-politikasi" target="_blank" rel="noopener">KVKK Aydınlatma Metni</a>'ni okudum, onaylıyorum. *</span>
                </label>
                ${errors.kvkk_accepted ? html`<span class="field-error">${errors.kvkk_accepted}</span>` : ''}
                <label class="check">
                  <input type="checkbox" name="terms_accepted" value="1" required ${attr(!!values.terms_accepted, 'checked')}
                    aria-invalid="${errors.terms_accepted ? 'true' : 'false'}" />
                  <span><a class="link-underline" href="/pages/mesafeli-satis-sozlesmesi" target="_blank" rel="noopener">Mesafeli Satış Sözleşmesi</a>'ni okudum, kabul ediyorum. *</span>
                </label>
                ${errors.terms_accepted ? html`<span class="field-error">${errors.terms_accepted}</span>` : ''}
              </div>

              <button type="submit" class="btn solid checkout-submit">
                Siparişi Tamamla · ${price(total, settings.currency_suffix)}
              </button>
            </div>
          </details>
        </form>
      </div>

      <aside class="checkout-summary-wrap">
        <button type="button" class="order-summary-toggle" data-summary-toggle aria-expanded="true" aria-controls="orderSummaryBody">
          <span>Sipariş Özeti</span><strong>${price(total, settings.currency_suffix)}</strong>
        </button>
        <div class="checkout-summary summary-box" id="orderSummaryBody" data-summary-body>
          <div class="checkout-summary-items">
            ${cart.items.map(
              (item) => html`<div class="checkout-summary-item">
                <div class="checkout-summary-thumb">
                  <img src="${item.image || '/img/placeholder.svg'}" alt="${item.title}" loading="lazy" />
                  <span>${item.qty}</span>
                </div>
                <div class="checkout-summary-item-info">
                  <span>${item.title}</span>
                  <span class="muted">${[item.color, item.size].filter(Boolean).join(' · ')}</span>
                </div>
                <strong>${price(item.lineTotal, settings.currency_suffix)}</strong>
              </div>`
            )}
          </div>
          ${summaryRows(
            cart,
            settings,
            showCodFee
              ? html`<div class="summary-line"><span>Kapıda Ödeme Ücreti</span><span>${price(codFee, settings.currency_suffix)}</span></div>`
              : null
          )}
        </div>
      </aside>
    </div>
  `;
}

/* ======================================================================== */
/* sipariş sonucu                                                          */
/* ======================================================================== */

export function orderResultView(ctx, order, { justPlaced = true } = {}) {
  const { settings } = ctx;
  const firstName = String(order.name || '').split(' ')[0] || '';

  return html`
    <div class="order-result wrap-narrow">
      ${justPlaced
        ? html`<div class="order-thanks">
            <div class="order-thanks-icon">${icons.check}</div>
            <h1>Teşekkürler${firstName ? `, ${firstName}` : ''}!</h1>
            <p>Siparişiniz başarıyla alındı. Sipariş numaranız: <strong>${order.number}</strong></p>
          </div>`
        : html`<div class="page-head left"><h1>Sipariş ${order.number}</h1></div>`}

      ${orderStatusSteps(order)}

      ${order.payment_status === 'unpaid' && order.payment_method === 'havale' ? bankInfoBox(settings) : ''}
      ${order.payment_status === 'unpaid' && order.payment_method === 'kart'
        ? html`<div class="inline-note">Ödemeniz onay bekliyor. Sorun yaşıyorsanız bizimle iletişime geçin.</div>`
        : ''}
      ${order.payment_status === 'unpaid' && order.payment_method === 'kapida'
        ? html`<div class="inline-note">Siparişiniz hazırlanıyor, ödemeniz teslimat sırasında alınacaktır.</div>`
        : ''}

      <div class="order-detail-grid">
        <div>
          <h2 class="order-section-title">Ürünler</h2>
          <div class="order-items">
            ${order.items.map(
              (item) => html`<div class="order-item">
                <img src="${item.image || '/img/placeholder.svg'}" alt="${item.title}" loading="lazy" />
                <div class="order-item-info">
                  <span>${item.title}</span>
                  <span class="muted">${[item.color, item.size].filter(Boolean).join(' · ')} · Adet: ${item.qty}</span>
                </div>
                <strong>${price(item.price * item.qty, settings.currency_suffix)}</strong>
              </div>`
            )}
          </div>
          <div class="order-totals summary-box">
            <div class="summary-line"><span>Ara Toplam</span><span>${price(order.subtotal, settings.currency_suffix)}</span></div>
            ${order.discount > 0
              ? html`<div class="summary-line is-discount">
                  <span>İndirim${order.coupon_code ? ` (${order.coupon_code})` : ''}</span>
                  <span>-${price(order.discount, settings.currency_suffix)}</span>
                </div>`
              : ''}
            <div class="summary-line">
              <span>Kargo${order.shipping_method ? ` (${order.shipping_method})` : ''}</span>
              <span>${order.shipping > 0 ? price(order.shipping, settings.currency_suffix) : 'Ücretsiz'}</span>
            </div>
            <div class="summary-line is-total"><span>Toplam</span><span>${price(order.total, settings.currency_suffix)}</span></div>
          </div>
        </div>

        <div>
          <h2 class="order-section-title">Teslimat Adresi</h2>
          <p class="order-address">
            ${order.name}<br />${order.ship_address}<br />${order.ship_district} / ${order.ship_city} ${order.ship_zip}<br />${order.phone}
          </p>

          <h2 class="order-section-title">Fatura Bilgileri</h2>
          <p class="order-address">
            ${order.invoice_type === 'kurumsal'
              ? html`${order.company}<br />${order.tax_office} V.D. · ${order.tax_no}<br />`
              : html`${order.bill_name || order.name}<br />${order.tc_no ? html`TC: ${order.tc_no}<br />` : ''}`}
            ${order.bill_same
              ? html`${order.ship_address}<br />${order.ship_district} / ${order.ship_city}`
              : html`${order.bill_address}<br />${order.bill_district} / ${order.bill_city}`}
          </p>
          ${order.note ? html`<h2 class="order-section-title">Sipariş Notu</h2><p>${order.note}</p>` : ''}
        </div>
      </div>

      <div class="order-actions">
        <button type="button" class="btn light" data-print>${icons.print} Siparişi Yazdır</button>
        <a class="btn solid" href="/collections/all">Alışverişe Devam Et</a>
      </div>
    </div>
  `;
}

/* ======================================================================== */
/* sipariş takibi                                                          */
/* ======================================================================== */

export function orderTrackView(ctx, { values, errors, order }) {
  return html`
    ${breadcrumb([{ label: 'Sipariş Takibi' }])}
    <div class="page-head">
      <h1>Sipariş Takibi</h1>
      <p>Sipariş numaranız ve e-posta adresinizle sipariş durumunuzu sorgulayın.</p>
    </div>

    <div class="wrap-narrow">
      <form class="order-track-form" action="/siparis-takip" method="post" novalidate>
        <input type="hidden" name="_csrf" value="${ctx.csrf}" />
        <div class="form-grid two">
          ${textField('number', 'Sipariş Numarası', values.number, errors.number, { required: true })}
          ${textField('email', 'E-posta', values.email, '', { type: 'email', required: true, autocomplete: 'email' })}
        </div>
        <button type="submit" class="btn solid inline">Sorgula</button>
      </form>

      ${order ? orderResultView(ctx, order, { justPlaced: false }) : ''}
    </div>
  `;
}
