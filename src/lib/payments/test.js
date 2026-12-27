/**
 * Test ödeme sağlayıcısı — gerçek tahsilat yapmaz, her zaman kullanılabilir
 * (anahtar gerektirmez). Diğer sağlayıcılar yapılandırılmamışken otomatik
 * olarak bu sağlayıcıya düşülür (bkz. payments/index.js → getProvider).
 *
 * `?simulate=fail` sorgu parametresiyle başarısız ödeme senaryosu denenebilir:
 * sonuç sayfasına (ör. /odeme/sonuc) bu parametre eklenerek callback() çağrıldığında
 * ödeme başarısız kabul edilir.
 */

function readParam(query, key) {
  if (!query) return '';
  if (typeof query.get === 'function') return query.get(key) || '';
  return query[key] || '';
}

export const testProvider = {
  id: 'test',
  label: 'Test sağlayıcı (gerçek tahsilat yok)',

  async start({ order, returnUrl }) {
    return {
      ok: true,
      mode: 'redirect',
      reference: `TEST-${order.number}`,
      redirectUrl: `${returnUrl}?status=success&ref=TEST-${order.number}`,
    };
  },

  async callback({ query }) {
    const simulate = readParam(query, 'simulate');
    const reference = readParam(query, 'ref');
    const orderNumber = reference.replace(/^TEST-/, '');

    if (simulate === 'fail') {
      return {
        ok: false,
        orderNumber,
        reference,
        amount: undefined,
        raw: { simulate: 'fail' },
        error: 'Test sağlayıcı: simüle edilmiş başarısızlık (?simulate=fail)',
      };
    }

    const status = readParam(query, 'status');
    const ok = status === 'success';
    return {
      ok,
      orderNumber,
      reference,
      amount: undefined,
      raw: { status },
      error: ok ? undefined : 'Test sağlayıcı: ödeme başarısız (status != success)',
    };
  },
};
