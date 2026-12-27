# SEO, Sistem Uçları ve JSON API

Bu belge; sitemap/robots/feed uçlarını, `src/lib/seo.js` içindeki JSON-LD
yardımcılarını ve `/api/*` uçlarını nasıl kullanacağını anlatır. Kod Türkçe
yorumludur; bu belge de uygulama/entegrasyon adımlarına odaklanır.

---

## 1. Uçlar

| Yol | Açıklama |
|---|---|
| `GET /sitemap.xml` | Ana sayfa, `/collections/all`, koleksiyonlar, içerik sayfaları, `/lookbook`, `/arama` ve aktif ürünler. 50.000 URL sınırını aşmaz (ürünler taşarsa önce diğer sayfalar korunur, ürünler kırpılır). |
| `GET /robots.txt` | `/admin`, `/sepet`, `/odeme`, `/hesap`, `/api` engelli. `Sitemap:` satırı `settings.site_url` ile mutlak verilir. |
| `GET /feed.xml` | Son 20 ürün için RSS 2.0 (başlık, bağlantı, açıklama, görsel `enclosure`). |
| `GET /urun-feed.xml` | Google Merchant Center'a uygun, `xmlns:g` ad alanlı RSS tabanlı ürün akışı (ilk 5000 aktif ürün). |
| `GET /saglik` | `{ ok, uptime, products, orders, db }` — izleme/uptime kontrolleri için. |
| `GET /manifest.webmanifest` | PWA manifesti (`#3e2b27` tema rengi, `/img/favicon.svg` ikon). |
| `GET /404-onizleme` | 404 görünümünü **200** ile döndürür — yalnızca geliştirme kolaylığı, arama motorlarına kapatılmalı (bkz. aşağıda "canlıya geçmeden önce"). |
| `GET /api/arama?q=...` | Canlı arama önerisi. `public/js/parts/10-chrome.js` bu biçimi birebir bekliyor, **değiştirilmedi**. |
| `GET /api/urunler` | `limit` (≤50), `collection` (slug), `sort` (`SORT_OPTIONS` anahtarlarından biri) parametreleriyle basit ürün listesi. |
| `GET /api/koleksiyonlar` | Aktif koleksiyonlar + ürün sayıları. |
| `POST /api/bulten` | JSON `{ email }` → `{ ok, message }`. `OS.api()` ile çağrılırsa CSRF otomatik eklenir. |

---

## 2. `src/lib/seo.js` — JSON-LD yardımcıları

Tüm fonksiyonlar **düz nesne** döndürür; `page({ jsonLd: JSON.stringify(...) })`
içine verirken `JSON.stringify` çağırman gerekir (bkz. `src/routes/shop.js`
ana sayfadaki `Organization` örneği — aynı kalıp).

```js
import {
  productJsonLd, collectionJsonLd, breadcrumbJsonLd,
  organizationJsonLd, websiteJsonLd, faqJsonLd, absoluteUrl, metaDescription,
} from '../lib/seo.js';

// Ürün detay sayfası (src/routes/product.js)
sendHtml(ctx.res, page({
  ctx,
  title: product.title,
  description: metaDescription(product.description),
  canonical: `/products/${product.slug}`,
  ogImage: product.image,
  jsonLd: JSON.stringify(productJsonLd(product, ctx.settings)),
  body: productView(ctx, product),
}));

// Koleksiyon sayfası (src/routes/catalog.js)
jsonLd: JSON.stringify(collectionJsonLd(collection, products, ctx.settings))

// Herhangi bir sayfada breadcrumb (breadcrumb() bileşeniyle aynı trail'i kullan)
jsonLd: JSON.stringify(breadcrumbJsonLd([{ label: 'Bodysuits', href: '/collections/bodysuits' }], ctx.settings))

// Ana sayfa / genel: Organization + WebSite birlikte (iki ayrı <script> veya dizi)
jsonLd: JSON.stringify([organizationJsonLd(ctx.settings), websiteJsonLd(ctx.settings)])

// SSS sayfası
jsonLd: JSON.stringify(faqJsonLd([{ question: 'Kargo ne zaman gelir?', answer: '1-3 iş günü içinde…' }]))
```

**Hangi sayfada hangi JSON-LD?**

| Sayfa | JSON-LD |
|---|---|
| Ana sayfa (`/`) | `organizationJsonLd` + `websiteJsonLd` (arama kutusu için `SearchAction`) |
| Ürün detay (`/products/:slug`) | `productJsonLd` (+ istenirse `breadcrumbJsonLd`) |
| Koleksiyon (`/collections/:slug`, `/collections/all`) | `collectionJsonLd` |
| İçerik sayfaları (`/pages/:slug`) — SSS içerenler | `faqJsonLd` |
| Tüm iç sayfalar (opsiyonel, SEO'yu güçlendirir) | `breadcrumbJsonLd` |

`page()` yalnızca **tek** bir `jsonLd` string'i kabul eder; birden fazla
JSON-LD bloğu gerekiyorsa üstteki örnekte olduğu gibi bir dizi olarak
`JSON.stringify` et (Google birden çok `@graph`/dizi biçimini destekler).

`absoluteUrl(settings, '/products/x')` → `settings.site_url` temel alınarak
mutlak adres üretir; `metaDescription(text, 158)` ise kelime sınırında kesilmiş,
üç nokta (`…`) ile biten açıklama döndürür — meta description ve
`productJsonLd` içindeki `description` alanında kullanılabilir.

---

## 3. Google Search Console

1. `src/db.js` → `DEFAULT_SETTINGS.site_url` değerini (veya admin panelinden
   **Ayarlar**'da `site_url`'yi) gerçek alan adına çevir, örn.
   `https://olurstudio.com` (sonda `/` **olmadan**).
2. Search Console'da mülkü doğrula (DNS TXT kaydı ya da HTML meta — bu proje
   zaten `<meta>` etiketlerini `page()` içinde üretiyor, ekstra bir doğrulama
   etiketi gerekiyorsa `src/views/layout.js`'teki `<head>` bloğuna eklenmeli;
   bu dosya çekirdeğe ait, değişiklik gerekiyorsa çekirdek ekibine bildir).
3. **Site Haritaları** → `sitemap.xml` gönder (tam adres:
   `https://olurstudio.com/sitemap.xml`).
4. **URL Denetimi** ile birkaç ürün/koleksiyon sayfasını canlı test et, dizine
   eklenmeyi iste.
5. "Kapsam" raporunu birkaç gün sonra kontrol et; `robots.txt` tarafından
   engellenen (`/admin`, `/sepet`, `/odeme`, `/hesap`, `/api`) yolların
   "Hariç tutuldu" listesinde göründüğünden emin ol — bu **beklenen** durumdur.

## 4. Google Merchant Center

1. Merchant Center hesabı aç / mevcutsa seç, işletme bilgilerini doğrula.
2. **Ürünler → Akışlar → Yeni akış ekle** → Ülke: Türkiye, Dil: Türkçe.
3. Alım yöntemi: **Zamanlanmış getirme** seç, akış URL'si olarak
   `https://olurstudio.com/urun-feed.xml` gir, günlük sıklık öner.
4. Akış, `g:id, g:title (<title>), g:description, g:image_link, g:availability,
   g:price, g:brand, g:condition, g:google_product_category` alanlarını içerir.
   Merchant Center'ın "Tanılama" sekmesinde eksik/hatalı alan uyarılarını
   kontrol et — özellikle `google_product_category` şu an sabit bir değerle
   ("Apparel & Accessories > Clothing") geliyor; ürün tipine göre daha
   spesifik kategoriler (örn. bodysuit, üst giyim) atanması önerilir.
5. Fiyatlar akışta `price` sütunundan (`products.price`) geliyor; `compare_price`
   akışa dahil değil — indirim göstermek istersen `g:sale_price` eklemek için
   `src/routes/system.js`'teki `/urun-feed.xml` işleyicisine dokunulmalı
   (bu dosya artık bu modülün sorumluluğunda).
6. Ürün onaylandıktan sonra **Ücretsiz listelemeler** veya **Alışveriş
   Reklamları** kampanyasına bağla.

## 5. Canlıya geçmeden önce kontrol listesi

- [ ] `site_url` ayarı gerçek alan adına ve **https://** önekine çevrildi
      (admin panel → Ayarlar, veya `DEFAULT_SETTINGS.site_url`).
- [ ] `/robots.txt` çıktısında `Sitemap:` satırının gerçek alan adını
      gösterdiği doğrulandı (ayar değişince otomatik güncellenir, kod
      değişikliği gerekmez).
- [ ] `/sitemap.xml` 50.000 URL sınırının altında — ürün sayısı bu sınıra
      yaklaşırsa (gerçekçi değil ama) sitemap index (çoklu sitemap dosyası)
      yapısına geçilmeli; şu an tek dosya yeterli.
- [ ] Her sayfanın `canonical` değeri doğru yola işaret ediyor —
      `page({ canonical })` parametresi verilmeyen sayfalarda otomatik
      `ctx.url.pathname` kullanılır; sorgu parametreli (ör. `?page=2`,
      `?sort=...`) sayfalarda yinelenen içerik riskine karşı kanonik **ana**
      yola (parametresiz) işaret edilmesi önerilir.
- [ ] Eski/var olmayan yollar için **301 yönlendirme** gerekiyorsa
      (ör. eski bir ürün slug'ı değiştiyse) bu proje statik bir yönlendirme
      tablosu tutmuyor — gerekirse `server.js`'teki istek döngüsünden önce
      basit bir slug-eşleştirme tablosu eklenmeli (çekirdek değişikliği,
      ilgili ekibe bildirildi — bkz. "Eksikler").
- [ ] `/404-onizleme` yalnızca geliştirme amaçlı; prod ortamında arama
      motorları onu dizine eklemesin diye `robots.txt`'ye
      `Disallow: /404-onizleme` eklenmesi düşünülebilir (şu an eklenmedi
      çünkü içeriği boş/düşük değerli olsa da teknik olarak "engelli" bir
      yol değil; istenirse kolayca eklenir).
- [ ] Google Search Console + Merchant Center kurulumu tamamlandı (bkz. §3-4).
- [ ] `google_analytics_id` / `meta_pixel_id` ayarları dolduruldu (bu alanlar
      ayar tablosunda mevcut; bu modül onları kullanmıyor — ilgili `<script>`
      enjeksiyonu çekirdek `layout.js`'e ait).
- [ ] Ürün görselleri gerçek/yeterli çözünürlükte — `productJsonLd` ve
      `urun-feed.xml` ilk görseli (`product.image`) kullanıyor.

---

## 6. Eksikler / çekirdekten ihtiyaç duyulanlar

- `products`, `collections`, `pages` tablolarında `updated_at` kolonu yok;
  sitemap'te yalnızca ürünler için (`created_at` üzerinden) `lastmod`
  üretilebildi. Koleksiyon/sayfa güncellemeleri gerçek zamanlı yansımıyor.
  İleride bir `updated_at` kolonu eklenirse sitemap bunu otomatik kullanacak
  şekilde kolayca genişletilebilir.
- 301 yönlendirme mekanizması çekirdekte yok (bkz. yukarıdaki kontrol listesi).
- `urun-feed.xml` sabit bir Google ürün kategorisi kullanıyor; ürün bazında
  kategori alanı eklenirse (örn. `products.google_category`) daha doğru
  eşleşme sağlanır.
