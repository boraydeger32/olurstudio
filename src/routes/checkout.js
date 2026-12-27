import { db } from '../db.js';
import {
  addToCart, updateCartLine, clearCart, validateCoupon, getShippingMethod,
  createOrder, getOrderByNumber, getOrderById, setOrderStatus, addOrderEvent, listProducts,
} from '../models.js';
import { sendHtml, sendJson, redirect, str, num, bool } from '../lib/http.js';
import { toString } from '../lib/html.js';
import { page } from '../views/layout.js';
import { getProvider } from '../lib/payments/index.js';
import { sendMail, renderTemplate } from '../lib/mailer.js';
import { minicartView, cartView, checkoutView, orderResultView, orderTrackView } from '../views/checkout.js';

/**
 * Sepet, mini sepet, kupon, kargo, çok adımlı ödeme ve sipariş sonucu rotaları.
 * Sahibi: sepet/ödeme modülü.
 */

/* ======================================================================== */
/* yardımcılar                                                             */
/* ======================================================================== */

/** JSON uçlarının ortak yanıt gövdesi. */
function cartPayload(ctx) {
  const cart = ctx.cart;
  return {
    ok: true,
    cart: {
      count: cart.count,
      subtotal: cart.subtotal,
      discount: cart.discount,
      shipping: cart.shipping,
      total: cart.total,
      couponCode: cart.couponCode || '',
      html: toString(minicartView(ctx)),
    },
  };
}

function defaultPaymentMethod(settings) {
  if (bool(settings.enable_card_payment)) return 'kart';
  if (bool(settings.enable_bank_transfer)) return 'havale';
  if (bool(settings.enable_cod)) return 'kapida';
  return '';
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STEP_FIELDS = {
  contact: ['name', 'email', 'phone'],
  shipping: [
    'ship_address', 'ship_district', 'ship_city', 'ship_zip',
    'bill_address', 'bill_district', 'bill_city', 'bill_zip',
    'invoice_type', 'tc_no', 'company', 'tax_office', 'tax_no',
  ],
  payment: ['payment_method', 'kvkk_accepted', 'terms_accepted'],
};

function firstErrorStep(errors) {
  for (const [step, fields] of Object.entries(STEP_FIELDS)) {
    if (fields.some((f) => errors[f])) return step;
  }
  return 'contact';
}

/** Ödeme formu doğrulaması. @returns {{[field:string]: string}} */
function validateCheckoutForm(v, settings) {
  const errors = {};

  if (!v.name) errors.name = 'Ad soyad gerekli.';
  if (!v.email) errors.email = 'E-posta gerekli.';
  else if (!EMAIL_RE.test(v.email)) errors.email = 'Geçerli bir e-posta adresi girin.';

  const phoneDigits = v.phone.replace(/\D/g, '');
  if (!v.phone) errors.phone = 'Telefon numarası gerekli.';
  else if (phoneDigits.length < 10) errors.phone = 'Telefon numarası en az 10 rakam içermeli.';

  if (!v.ship_address) errors.ship_address = 'Teslimat adresi gerekli.';
  if (!v.ship_district) errors.ship_district = 'İlçe gerekli.';
  if (!v.ship_city) errors.ship_city = 'İl gerekli.';

  if (!v.bill_same) {
    if (!v.bill_address) errors.bill_address = 'Fatura adresi gerekli.';
    if (!v.bill_district) errors.bill_district = 'Fatura ilçesi gerekli.';
    if (!v.bill_city) errors.bill_city = 'Fatura ili gerekli.';
  }

  if (v.invoice_type === 'kurumsal') {
    if (!v.company) errors.company = 'Firma adı gerekli.';
    if (!v.tax_office) errors.tax_office = 'Vergi dairesi gerekli.';
    if (!v.tax_no) errors.tax_no = 'Vergi numarası gerekli.';
    else if (!/^\d{10,11}$/.test(v.tax_no)) errors.tax_no = 'Vergi numarası 10-11 rakam olmalı.';
  } else if (v.tc_no && !/^\d{11}$/.test(v.tc_no)) {
    errors.tc_no = 'TC kimlik numarası 11 rakam olmalı.';
  }

  const allowed = [];
  if (bool(settings.enable_card_payment)) allowed.push('kart');
  if (bool(settings.enable_bank_transfer)) allowed.push('havale');
  if (bool(settings.enable_cod)) allowed.push('kapida');
  if (!v.payment_method || !allowed.includes(v.payment_method)) errors.payment_method = 'Bir ödeme yöntemi seçin.';

  if (!v.kvkk_accepted) errors.kvkk_accepted = 'KVKK aydınlatma metnini onaylamanız gerekir.';
  if (!v.terms_accepted) errors.terms_accepted = 'Mesafeli satış sözleşmesini onaylamanız gerekir.';

  return errors;
}

function memberAddresses(ctx) {
  if (!ctx.customer) return [];
  return db
    .prepare('SELECT * FROM addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC')
    .all(ctx.customer.id);
}

export function registerCheckoutRoutes(router) {
  /* ====================================================================== */
  /* sepet sayfası                                                         */
  /* ====================================================================== */

  router.get('/sepet', (ctx) => {
    const cart = ctx.cart;
    let suggested = [];
    if (!cart.items.length) {
      suggested = listProducts({ onlyActive: true, onlyFeatured: true, limit: 4 });
      if (!suggested.length) suggested = listProducts({ onlyActive: true, limit: 4, sort: 'newest' });
    }
    sendHtml(
      ctx.res,
      page({
        ctx,
        title: 'Sepetim',
        description: 'Sepetinizdeki ürünleri inceleyin, kupon kodunuzu uygulayın ve kargo yönteminizi seçin.',
        canonical: '/sepet',
        showNewsletter: false,
        body: cartView(ctx, { cart, suggested }),
      })
    );
  });

  router.post('/sepet/ekle', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const variantId = num(ctx.body.variant_id);
    const qty = Math.max(1, Math.round(num(ctx.body.qty, 1)));
    const action = str(ctx.body.action);
    const result = addToCart(ctx.session, variantId, qty);
    ctx.refreshCart();

    if (!result.ok) {
      ctx.session.flash(result.error || 'Ürün sepete eklenemedi.', 'error');
    } else if (result.capped) {
      ctx.session.flash(`Stok sınırlı olduğundan sepete en fazla ${result.stock} adet eklenebildi.`, 'error');
    } else {
      ctx.session.flash('Ürün sepete eklendi.', 'success');
    }

    if (result.ok && action === 'buy') return redirect(ctx.res, '/odeme');
    redirect(ctx.res, '/sepet');
  });

  router.post('/sepet/guncelle', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    updateCartLine(ctx.session, num(ctx.body.variant_id), num(ctx.body.qty));
    ctx.refreshCart();
    redirect(ctx.res, '/sepet');
  });

  router.post('/sepet/sil', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    updateCartLine(ctx.session, num(ctx.body.variant_id), 0);
    ctx.refreshCart();
    ctx.session.flash('Ürün sepetten kaldırıldı.', 'success');
    redirect(ctx.res, '/sepet');
  });

  router.post('/sepet/kupon', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const code = str(ctx.body.code);
    const cart = ctx.cart;
    const check = validateCoupon(code, { subtotal: cart.subtotal, email: ctx.customer?.email || '' });
    if (!check.ok) {
      ctx.session.flash(check.error, 'error');
    } else {
      ctx.session.set('coupon', check.coupon.code);
      ctx.session.flash('Kupon uygulandı.', 'success');
    }
    redirect(ctx.res, '/sepet');
  });

  router.post('/sepet/kupon/sil', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    ctx.session.unset('coupon');
    ctx.session.flash('Kupon kaldırıldı.', 'success');
    redirect(ctx.res, '/sepet');
  });

  router.post('/sepet/kargo', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const method = getShippingMethod(num(ctx.body.method_id));
    if (method) ctx.session.set('shipping_method', method.id);
    redirect(ctx.res, '/sepet');
  });

  /* ====================================================================== */
  /* JSON API                                                              */
  /* ====================================================================== */

  router.post('/api/sepet/ekle', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const variantId = num(ctx.body.variant_id);
    const qty = Math.max(1, Math.round(num(ctx.body.qty, 1)));
    const result = addToCart(ctx.session, variantId, qty);
    if (!result.ok) return sendJson(ctx.res, { ok: false, error: result.error }, 400);
    ctx.refreshCart();
    const payload = cartPayload(ctx);
    if (result.capped) payload.capped = true;
    sendJson(ctx.res, payload);
  });

  router.post('/api/sepet/guncelle', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    updateCartLine(ctx.session, num(ctx.body.variant_id), num(ctx.body.qty));
    ctx.refreshCart();
    sendJson(ctx.res, cartPayload(ctx));
  });

  router.post('/api/sepet/sil', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    updateCartLine(ctx.session, num(ctx.body.variant_id), 0);
    ctx.refreshCart();
    sendJson(ctx.res, cartPayload(ctx));
  });

  router.get('/api/sepet', (ctx) => {
    sendJson(ctx.res, cartPayload(ctx));
  });

  /* ====================================================================== */
  /* ödeme                                                                 */
  /* ====================================================================== */

  router.get('/odeme', (ctx) => {
    const cart = ctx.cart;
    if (!cart.items.length) {
      ctx.session.flash('Ödemeye geçmeden önce sepetinize ürün ekleyin.', 'error');
      return redirect(ctx.res, '/sepet');
    }

    const addresses = memberAddresses(ctx);
    const defaultAddress = addresses.find((a) => a.is_default) || addresses[0] || null;

    const values = {
      name: ctx.customer?.name || '',
      email: ctx.customer?.email || '',
      phone: ctx.customer?.phone || '',
      address_id: defaultAddress ? String(defaultAddress.id) : '',
      ship_address: defaultAddress?.address || '',
      ship_district: defaultAddress?.district || '',
      ship_city: defaultAddress?.city || '',
      ship_zip: defaultAddress?.zip || '',
      note: '',
      bill_same: '1',
      bill_name: '', bill_address: '', bill_district: '', bill_city: '', bill_zip: '',
      invoice_type: 'bireysel',
      tc_no: '', company: '', tax_office: '', tax_no: '',
      payment_method: defaultPaymentMethod(ctx.settings),
      kvkk_accepted: '', terms_accepted: '',
    };

    sendHtml(
      ctx.res,
      page({
        ctx,
        title: 'Ödeme',
        canonical: '/odeme',
        showNewsletter: false,
        body: checkoutView(ctx, { cart, values, errors: {}, addresses, activeStep: 'contact' }),
      })
    );
  });

  router.post('/odeme', async (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const cart = ctx.refreshCart();
    if (!cart.items.length) {
      ctx.session.flash('Sepetiniz boş.', 'error');
      return redirect(ctx.res, '/sepet');
    }

    const body = ctx.body;
    const values = {
      name: str(body.name),
      email: str(body.email),
      phone: str(body.phone),
      address_id: str(body.address_id),
      ship_address: str(body.ship_address),
      ship_district: str(body.ship_district),
      ship_city: str(body.ship_city),
      ship_zip: str(body.ship_zip),
      note: str(body.note),
      bill_same: bool(body.bill_same) ? '1' : '',
      bill_name: str(body.bill_name),
      bill_address: str(body.bill_address),
      bill_district: str(body.bill_district),
      bill_city: str(body.bill_city),
      bill_zip: str(body.bill_zip),
      invoice_type: str(body.invoice_type) === 'kurumsal' ? 'kurumsal' : 'bireysel',
      tc_no: str(body.tc_no),
      company: str(body.company),
      tax_office: str(body.tax_office),
      tax_no: str(body.tax_no),
      payment_method: str(body.payment_method),
      kvkk_accepted: bool(body.kvkk_accepted) ? '1' : '',
      terms_accepted: bool(body.terms_accepted) ? '1' : '',
    };

    const errors = validateCheckoutForm(values, ctx.settings);

    if (Object.keys(errors).length) {
      const addresses = memberAddresses(ctx);
      return sendHtml(
        ctx.res,
        page({
          ctx,
          title: 'Ödeme',
          showNewsletter: false,
          body: checkoutView(ctx, { cart, values, errors, addresses, activeStep: firstErrorStep(errors) }),
        }),
        400
      );
    }

    const buyer = {
      name: values.name,
      email: values.email,
      phone: values.phone,
      ship_address: values.ship_address,
      ship_district: values.ship_district,
      ship_city: values.ship_city,
      ship_zip: values.ship_zip,
      bill_same: !!values.bill_same,
      bill_name: values.bill_same ? values.name : values.bill_name || values.name,
      bill_address: values.bill_same ? values.ship_address : values.bill_address,
      bill_district: values.bill_same ? values.ship_district : values.bill_district,
      bill_city: values.bill_same ? values.ship_city : values.bill_city,
      bill_zip: values.bill_same ? values.ship_zip : values.bill_zip,
      invoice_type: values.invoice_type,
      tc_no: values.tc_no,
      company: values.company,
      tax_office: values.tax_office,
      tax_no: values.tax_no,
      note: values.note,
      payment_method: values.payment_method,
      kvkk_accepted: !!values.kvkk_accepted,
      terms_accepted: !!values.terms_accepted,
    };

    /* kapıda ödeme ek ücreti kargoya eklenir, toplam tutarla tutarlı kalır */
    let orderCart = cart;
    const codFee = Number(ctx.settings.cod_fee) || 0;
    if (values.payment_method === 'kapida' && codFee > 0) {
      orderCart = {
        ...cart,
        shipping: Math.round((cart.shipping + codFee) * 100) / 100,
        shippingMethod: cart.shippingMethod
          ? { ...cart.shippingMethod, name: `${cart.shippingMethod.name} + Kapıda Ödeme Ücreti` }
          : cart.shippingMethod,
        total: Math.round((cart.total + codFee) * 100) / 100,
      };
    }

    const created = createOrder({ cart: orderCart, customer: ctx.customer, buyer, ip: ctx.ip });
    const order = getOrderById(created.id);

    clearCart(ctx.session);
    ctx.session.set('last_order', order.number);

    try {
      const mail = renderTemplate('order_confirmation', { order, settings: ctx.settings });
      await sendMail({ to: order.email, ...mail, template: 'order_confirmation' });
    } catch (error) {
      console.error('Sipariş e-postası gönderilemedi:', error);
    }

    if (values.payment_method === 'kart') {
      try {
        const provider = getProvider(ctx.settings);
        const result = await provider.start({
          order,
          items: order.items,
          settings: ctx.settings,
          returnUrl: `${ctx.url.origin}/odeme/sonuc`,
          buyer,
        });
        if (result.ok && result.mode === 'redirect' && result.redirectUrl) {
          return redirect(ctx.res, result.redirectUrl);
        }
        ctx.session.flash('Ödeme başlatılamadı. Siparişiniz oluşturuldu, ödeme bekleniyor.', 'error');
      } catch (error) {
        console.error('Ödeme sağlayıcı hatası:', error);
        ctx.session.flash('Ödeme sağlayıcıya ulaşılamadı. Siparişiniz oluşturuldu, ödeme bekleniyor.', 'error');
      }
    }

    redirect(ctx.res, `/siparis/${order.number}`);
  });

  router.get('/odeme/sonuc', async (ctx) => {
    const number = ctx.session.get('last_order', '');
    const order = number ? getOrderByNumber(number) : null;
    if (!order) {
      ctx.session.flash('Sipariş bulunamadı. Lütfen sipariş takibi üzerinden sorgulayın.', 'error');
      return redirect(ctx.res, '/siparis-takip');
    }

    try {
      const provider = getProvider(ctx.settings);
      const result = await provider.callback({ body: ctx.body, query: ctx.query, settings: ctx.settings });
      if (result.ok) {
        setOrderStatus(order.id, 'paid', { actor: 'ödeme sağlayıcı', note: 'Ödeme onaylandı.' });
        db.prepare(
          'INSERT INTO payments (order_id, provider, status, amount, reference, payload) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(order.id, provider.id, 'paid', order.total, result.reference || '', JSON.stringify(result.raw || {}));
        try {
          const mail = renderTemplate('order_paid', { order: getOrderById(order.id), settings: ctx.settings });
          await sendMail({ to: order.email, ...mail, template: 'order_paid' });
        } catch (error) {
          console.error('Ödeme e-postası gönderilemedi:', error);
        }
      } else {
        addOrderEvent(order.id, { type: 'payment', message: 'Ödeme başarısız oldu.', actor: 'ödeme sağlayıcı' });
        ctx.session.flash('Ödeme tamamlanamadı. Sipariş kaydınız oluşturuldu ancak ödeme alınamadı.', 'error');
      }
    } catch (error) {
      console.error('Ödeme sonucu doğrulanamadı:', error);
      ctx.session.flash('Ödeme sonucu doğrulanamadı. Lütfen bizimle iletişime geçin.', 'error');
    }

    redirect(ctx.res, `/siparis/${order.number}`);
  });

  /* ====================================================================== */
  /* sipariş sonucu / takip                                                */
  /* ====================================================================== */

  router.get('/siparis-takip', (ctx) => {
    sendHtml(
      ctx.res,
      page({
        ctx,
        title: 'Sipariş Takibi',
        canonical: '/siparis-takip',
        showNewsletter: false,
        body: orderTrackView(ctx, { values: { number: '', email: '' }, errors: {}, order: null }),
      })
    );
  });

  router.post('/siparis-takip', (ctx) => {
    if (!ctx.verifyCsrf()) return;
    const number = str(ctx.body.number);
    const email = str(ctx.body.email);
    const order = number ? getOrderByNumber(number) : null;
    const matches = order && order.email.toLowerCase() === email.toLowerCase();

    if (!matches) {
      return sendHtml(
        ctx.res,
        page({
          ctx,
          title: 'Sipariş Takibi',
          showNewsletter: false,
          body: orderTrackView(ctx, {
            values: { number, email },
            errors: { number: 'Sipariş bulunamadı. Numara ve e-postayı kontrol edin.' },
            order: null,
          }),
        }),
        404
      );
    }

    sendHtml(
      ctx.res,
      page({
        ctx,
        title: `Sipariş ${order.number}`,
        showNewsletter: false,
        body: orderTrackView(ctx, { values: { number, email }, errors: {}, order }),
      })
    );
  });

  router.get('/siparis/:number', (ctx) => {
    const order = getOrderByNumber(ctx.params.number);
    if (!order) return ctx.notFound();

    const isOwner =
      (ctx.customer && order.customer_id === ctx.customer.id) || ctx.session.get('last_order', '') === order.number;
    if (!isOwner) {
      ctx.session.flash('Bu siparişi görüntülemek için sipariş numaranız ve e-postanızla sorgulayın.', 'error');
      return redirect(ctx.res, '/siparis-takip');
    }

    sendHtml(
      ctx.res,
      page({
        ctx,
        title: `Sipariş ${order.number}`,
        showNewsletter: false,
        body: orderResultView(ctx, order, { justPlaced: ctx.session.get('last_order', '') === order.number }),
      })
    );
  });
}
