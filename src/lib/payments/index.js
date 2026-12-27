/**
 * Ödeme sağlayıcı arayüzü — ARAYÜZ SABİT.
 *
 * Sağlayıcı sözleşmesi:
 *   provider.id      : 'test' | 'iyzico' | 'paytr'
 *   provider.label   : kullanıcıya gösterilecek ad
 *   provider.start({ order, items, settings, returnUrl, buyer })
 *      → { ok, mode: 'redirect'|'iframe'|'direct', redirectUrl?, html?, reference?, error? }
 *   provider.callback({ body, query, settings })
 *      → { ok, orderNumber, reference, amount, raw, error? }
 *
 * Gerçek uygulamalar: ./test.js (sahte), ./iyzico.js, ./paytr.js.
 * Anahtarlar eksikse (veya ayar 'test' ise) otomatik olarak test sağlayıcısına düşülür.
 */
import { testProvider } from './test.js';
import { iyzicoProvider } from './iyzico.js';
import { paytrProvider } from './paytr.js';

export const PAYMENT_PROVIDERS = [
  ['test', 'Test sağlayıcı (gerçek tahsilat yok)'],
  ['iyzico', 'iyzico'],
  ['paytr', 'PayTR'],
];

function iyzicoConfigured(settings) {
  return Boolean(settings?.iyzico_api_key && settings?.iyzico_secret_key);
}

function paytrConfigured(settings) {
  return Boolean(settings?.paytr_merchant_id && settings?.paytr_merchant_key && settings?.paytr_merchant_salt);
}

/**
 * Ayarlara göre aktif sağlayıcıyı döndürür. Seçilen sağlayıcının anahtarları
 * eksikse (geliştirme/kurulum aşaması gibi) sessizce test sağlayıcısına düşer —
 * böylece ödeme akışı hiçbir zaman yapılandırma eksikliğinden çökmez.
 */
export function getProvider(settings = {}) {
  const wanted = settings?.payment_provider || 'test';

  if (wanted === 'iyzico') {
    return iyzicoConfigured(settings) ? iyzicoProvider : testProvider;
  }
  if (wanted === 'paytr') {
    return paytrConfigured(settings) ? paytrProvider : testProvider;
  }
  return testProvider;
}
