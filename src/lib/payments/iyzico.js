/**
 * iyzico ödeme sağlayıcısı — "Checkout Form" entegrasyonu.
 *
 * Kimlik doğrulama yöntemi: IYZWSv2 (HMAC-SHA256) — iyzico'nun önerdiği güncel yöntem.
 * Gerekçe ve eski IYZWS/PKI-string yöntemiyle farkı docs/PAYMENTS.md içinde.
 *
 * Uç noktalar:
 *   POST {base}/payment/iyzipay/checkoutform/initialize/auth/ecom   → ödeme sayfası/iframe başlatma
 *   POST {base}/payment/iyzipay/checkoutform/auth/ecom/detail       → sonucu doğrulama (callback)
 */
import crypto from 'node:crypto';

const DEFAULT_BASE_URL = 'https://sandbox-api.iyzipay.com';
const INIT_PATH = '/payment/iyzipay/checkoutform/initialize/auth/ecom';
const RETRIEVE_PATH = '/payment/iyzipay/checkoutform/auth/ecom/detail';
const REQUEST_TIMEOUT_MS = 20000;

function randomKey() {
  return `${Date.now()}${crypto.randomBytes(8).toString('hex')}`;
}

/**
 * IYZWSv2 HMAC-SHA256 imza/yetkilendirme başlığı üretir (saf fonksiyon — test edilebilir).
 * Formül: signature = HMACSHA256(randomKey + uriPath + requestBody, secretKey) (hex)
 *         authorizationParams = "apiKey:{apiKey}&randomKey:{randomKey}&signature:{signature}"
 *         Authorization: "IYZWSv2 " + base64(authorizationParams)
 */
export function signIyzicoRequest({ apiKey, secretKey, uriPath, body = '', rand }) {
  const rnd = rand || randomKey();
  const signaturePayload = `${rnd}${uriPath}${body}`;
  const signature = crypto.createHmac('sha256', secretKey).update(signaturePayload, 'utf8').digest('hex');
  const authorizationParams = `apiKey:${apiKey}&randomKey:${rnd}&signature:${signature}`;
  const authorization = `IYZWSv2 ${Buffer.from(authorizationParams, 'utf8').toString('base64')}`;
  return { authorization, randomKey: rnd, signature };
}

function toAmount(value) {
  const n = Number(value) || 0;
  return n.toFixed(2);
}

function surnameFrom(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/);
  if (parts.length < 2) return '-';
  return parts.slice(1).join(' ');
}

function buildBasketItems(order, items) {
  const source = items?.length ? items : order.items || [];
  return source.map((item, i) => ({
    id: String(item.variant_id || item.sku || i + 1),
    name: String(item.title || 'Ürün').slice(0, 100),
    category1: 'Giyim',
    itemType: 'PHYSICAL',
    price: toAmount((item.price || 0) * (item.qty || 1)),
  }));
}

async function iyzicoRequest({ settings, uriPath, payload }) {
  const apiKey = settings.iyzico_api_key;
  const secretKey = settings.iyzico_secret_key;
  const baseUrl = String(settings.iyzico_base_url || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const body = JSON.stringify(payload);
  const { authorization, randomKey: rnd } = signIyzicoRequest({ apiKey, secretKey, uriPath, body });

  const res = await fetch(`${baseUrl}${uriPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authorization,
      'x-iyzi-rnd': rnd,
      'x-iyzi-client-version': 'olurstudio-native-1.0.0',
    },
    body,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  return { httpStatus: res.status, data };
}

export const iyzicoProvider = {
  id: 'iyzico',
  label: 'iyzico',

  async start({ order, items = [], settings, returnUrl, buyer = {} }) {
    try {
      if (!settings.iyzico_api_key || !settings.iyzico_secret_key) {
        return { ok: false, error: 'iyzico API anahtarları tanımlı değil' };
      }

      const name = buyer.name || order.name || 'Müşteri';
      const billCity = order.bill_same ? order.ship_city : order.bill_city || order.ship_city;
      const billAddress = order.bill_same ? order.ship_address : order.bill_address || order.ship_address;

      const payload = {
        locale: 'tr',
        conversationId: String(order.number || order.id),
        price: toAmount(order.subtotal ?? order.total),
        paidPrice: toAmount(order.total),
        currency: 'TRY',
        basketId: String(order.number || order.id),
        paymentGroup: 'PRODUCT',
        callbackUrl: returnUrl,
        enabledInstallments: [1],
        buyer: {
          id: String(buyer.id || order.customer_id || order.email || 'misafir'),
          name,
          surname: buyer.surname || surnameFrom(name),
          gsmNumber: buyer.phone || order.phone || '',
          email: buyer.email || order.email || '',
          identityNumber: buyer.tc_no || order.tc_no || '11111111111',
          registrationAddress: order.ship_address || '-',
          ip: buyer.ip || order.ip || '127.0.0.1',
          city: order.ship_city || '-',
          country: 'Turkey',
        },
        shippingAddress: {
          contactName: order.name || name,
          city: order.ship_city || '-',
          country: 'Turkey',
          address: order.ship_address || '-',
        },
        billingAddress: {
          contactName: order.bill_same ? order.name || name : order.bill_name || order.name || name,
          city: billCity || '-',
          country: 'Turkey',
          address: billAddress || '-',
        },
        basketItems: buildBasketItems(order, items),
      };

      const { httpStatus, data } = await iyzicoRequest({ settings, uriPath: INIT_PATH, payload });

      if (data.status !== 'success') {
        return {
          ok: false,
          error: data.errorMessage || `iyzico başlatma hatası (HTTP ${httpStatus}, kod ${data.errorCode || '-'})`,
        };
      }

      if (data.paymentPageUrl) {
        return { ok: true, mode: 'redirect', redirectUrl: data.paymentPageUrl, reference: data.token || '' };
      }
      if (data.checkoutFormContent) {
        return { ok: true, mode: 'iframe', html: data.checkoutFormContent, reference: data.token || '' };
      }
      return { ok: false, error: 'iyzico yanıtında ödeme sayfası/iframe içeriği bulunamadı' };
    } catch (error) {
      return { ok: false, error: error?.message || String(error) };
    }
  },

  async callback({ body = {}, query, settings }) {
    try {
      if (!settings.iyzico_api_key || !settings.iyzico_secret_key) {
        return { ok: false, error: 'iyzico API anahtarları tanımlı değil' };
      }
      const token = body?.token || (typeof query?.get === 'function' ? query.get('token') : query?.token);
      if (!token) return { ok: false, error: 'iyzico bildiriminde "token" parametresi eksik' };

      const payload = { locale: 'tr', token, conversationId: String(token) };
      const { httpStatus, data } = await iyzicoRequest({ settings, uriPath: RETRIEVE_PATH, payload });

      const paid = data.status === 'success' && data.paymentStatus === 'SUCCESS';
      return {
        ok: paid,
        orderNumber: data.basketId || data.conversationId || '',
        reference: String(token),
        amount: Number(data.paidPrice || data.price || 0) || undefined,
        raw: data,
        error: paid ? undefined : data.errorMessage || `iyzico ödeme doğrulanamadı (HTTP ${httpStatus})`,
      };
    } catch (error) {
      return { ok: false, error: error?.message || String(error) };
    }
  },
};
