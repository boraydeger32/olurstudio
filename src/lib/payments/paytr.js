/**
 * PayTR ödeme sağlayıcısı — iframe API entegrasyonu.
 *
 * 1) Token alma: POST https://www.paytr.com/odeme/api/get-token
 * 2) Ödeme ekranı: https://www.paytr.com/odeme/guvenli/<token> (iframe ile gömülür)
 * 3) Bildirim (callback): PayTR, ödeme sonucunu merchant panelinde tanımlı bildirim
 *    URL'sine (ör. /odeme/bildirim) POST eder; bu uca "OK" düz metin yanıtı
 *    dönülmesi ZORUNLUDUR, aksi halde PayTR bildirimi tekrar tekrar gönderir
 *    (bkz. docs/PAYMENTS.md).
 */
import crypto from 'node:crypto';

const TOKEN_URL = 'https://www.paytr.com/odeme/api/get-token';
const REQUEST_TIMEOUT_MS = 20000;

function toKurus(amount) {
  return Math.round((Number(amount) || 0) * 100);
}

/**
 * PayTR "get-token" isteği için paytr_token üretir — PayTR'nin resmi PHP örneğiyle
 * birebir aynı formül: merchant_salt, HMAC girdisine (hash_str'nin sonuna) eklenir,
 * HMAC çıktısı base64'lenir (salt'ın digest SONRASI eklenmesi DEĞİL).
 *
 * hash_str = merchant_id + user_ip + merchant_oid + email + payment_amount(kuruş)
 *            + user_basket(base64) + no_installment + max_installment + currency + test_mode
 * paytr_token = base64( HMAC_SHA256(hash_str + merchant_salt, merchant_key) )
 */
export function buildPaytrToken({
  merchantId,
  userIp,
  merchantOid,
  email,
  paymentAmount,
  userBasketB64,
  noInstallment,
  maxInstallment,
  currency,
  testMode,
  merchantKey,
  merchantSalt,
}) {
  const hashStr = `${merchantId}${userIp}${merchantOid}${email}${paymentAmount}${userBasketB64}${noInstallment}${maxInstallment}${currency}${testMode}`;
  return crypto.createHmac('sha256', merchantKey).update(hashStr + merchantSalt, 'utf8').digest('base64');
}

/**
 * PayTR bildirim (notification) hash doğrulaması.
 * hash = base64( HMAC_SHA256(merchant_oid + merchant_salt + status + total_amount, merchant_key) )
 */
export function verifyPaytrNotification({ merchantOid, status, totalAmount, merchantKey, merchantSalt, hash }) {
  const hashStr = `${merchantOid}${merchantSalt}${status}${totalAmount}`;
  const expected = crypto.createHmac('sha256', merchantKey).update(hashStr, 'utf8').digest('base64');
  return expected === String(hash || '');
}

/** PayTR merchant_oid yalnızca alfanumerik kabul eder. */
function toMerchantOid(orderNumberOrId) {
  return String(orderNumberOrId).replace(/[^a-zA-Z0-9]/g, '') || `OID${Date.now()}`;
}

export const paytrProvider = {
  id: 'paytr',
  label: 'PayTR',

  async start({ order, items = [], settings, returnUrl, buyer = {} }) {
    try {
      const merchantId = settings.paytr_merchant_id;
      const merchantKey = settings.paytr_merchant_key;
      const merchantSalt = settings.paytr_merchant_salt;
      if (!merchantId || !merchantKey || !merchantSalt) {
        return { ok: false, error: 'PayTR mağaza bilgileri (merchant_id/key/salt) tanımlı değil' };
      }

      const testMode = settings.payment_test_mode === '1' ? '1' : '0';
      const merchantOid = toMerchantOid(order.number || order.id);
      const email = buyer.email || order.email || '';
      const userIp = buyer.ip || order.ip || '127.0.0.1';

      const basketSource = items.length ? items : order.items || [];
      const basket = basketSource.map((item) => [
        String(item.title || 'Ürün').slice(0, 90),
        (Number(item.price) || 0).toFixed(2),
        Number(item.qty || 1),
      ]);
      const userBasketB64 = Buffer.from(JSON.stringify(basket), 'utf8').toString('base64');

      const paymentAmount = toKurus(order.total);
      const noInstallment = '0';
      const maxInstallment = '0';
      const currency = 'TL';

      const paytrToken = buildPaytrToken({
        merchantId,
        userIp,
        merchantOid,
        email,
        paymentAmount,
        userBasketB64,
        noInstallment,
        maxInstallment,
        currency,
        testMode,
        merchantKey,
        merchantSalt,
      });

      const form = new URLSearchParams({
        merchant_id: String(merchantId),
        user_ip: userIp,
        merchant_oid: merchantOid,
        email,
        payment_amount: String(paymentAmount),
        paytr_token: paytrToken,
        user_basket: userBasketB64,
        debug_on: '1',
        no_installment: noInstallment,
        max_installment: maxInstallment,
        user_name: order.name || buyer.name || '-',
        user_address: order.ship_address || '-',
        user_phone: order.phone || buyer.phone || '-',
        merchant_ok_url: returnUrl,
        merchant_fail_url: returnUrl,
        timeout_limit: '30',
        currency,
        test_mode: testMode,
        lang: 'tr',
      });

      const res = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = { raw: text };
      }

      if (data.status !== 'success' || !data.token) {
        return { ok: false, error: data.reason || `PayTR token alınamadı (HTTP ${res.status})` };
      }

      return {
        ok: true,
        mode: 'iframe',
        redirectUrl: `https://www.paytr.com/odeme/guvenli/${data.token}`,
        reference: merchantOid,
      };
    } catch (error) {
      return { ok: false, error: error?.message || String(error) };
    }
  },

  async callback({ body = {}, settings }) {
    try {
      const merchantKey = settings.paytr_merchant_key;
      const merchantSalt = settings.paytr_merchant_salt;
      if (!merchantKey || !merchantSalt) return { ok: false, error: 'PayTR anahtarları tanımlı değil' };

      const merchantOid = String(body.merchant_oid || '');
      const status = String(body.status || '');
      const totalAmount = String(body.total_amount || '');
      const hash = String(body.hash || '');
      if (!merchantOid || !hash) return { ok: false, error: 'PayTR bildiriminde eksik alan var (merchant_oid/hash)' };

      const valid = verifyPaytrNotification({ merchantOid, status, totalAmount, merchantKey, merchantSalt, hash });
      if (!valid) {
        return { ok: false, orderNumber: merchantOid, reference: merchantOid, raw: body, error: 'PayTR hash doğrulaması başarısız' };
      }

      return {
        ok: status === 'success',
        orderNumber: merchantOid,
        reference: merchantOid,
        amount: totalAmount ? Number(totalAmount) / 100 : undefined,
        raw: body,
        error: status === 'success' ? undefined : body.failed_reason_msg || 'PayTR: ödeme başarısız',
      };
    } catch (error) {
      return { ok: false, error: error?.message || String(error) };
    }
  },
};
