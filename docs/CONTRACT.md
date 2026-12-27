# OLUR STUDIO — modül geliştirme sözleşmesi

Bu belge, projede paralel çalışan modüllerin uyması gereken kuralları tanımlar.
Çekirdek (db, models, layout, components, router, server) **hazırdır ve değiştirilmez**.

---

## 0. Temel kurallar

1. **Hiçbir dış bağımlılık yok.** `npm install` çalıştırma. Yalnızca Node çekirdek modülleri
   (`node:sqlite`, `node:http`, `node:crypto`, `node:fs`…) kullanılabilir. Tarayıcıda da
   kütüphane yok — saf CSS + vanilya JS.
2. **Yalnızca sana atanan dosyaları yaz.** Başka modülün dosyasına dokunma. Ortak bir şey
   gerekiyorsa görevin sonunda raporunda belirt.
3. **Dil Türkçe.** Kullanıcıya görünen tüm metinler, yorum satırları ve commit benzeri
   açıklamalar Türkçe. Değişken/fonksiyon adları İngilizce kalabilir (mevcut kodla uyumlu).
4. **ES modülleri** (`import`/`export`), `type: module`. Dosya uzantıları import'ta zorunlu (`./x.js`).
5. Kod stili: 2 boşluk girinti, tek tırnak, noktalı virgül, satır ~110 karakter.
6. Mevcut kodun tonunu taklit et: açıklayıcı ama az yorum, bölüm ayırıcı yorum blokları.

---

## 1. İstek bağlamı (`ctx`)

Her rota işleyicisi tek bir `ctx` nesnesi alır:

```js
router.get('/yol/:id', (ctx) => { ... });
router.post('/yol', async (ctx) => { ... });
```

| Alan | Açıklama |
|---|---|
| `ctx.req`, `ctx.res` | Ham Node istek/yanıt |
| `ctx.url` | `URL` nesnesi |
| `ctx.query` | `URLSearchParams` — `ctx.query.get('sort')` |
| `ctx.params` | Yol parametreleri — `/products/:slug` → `ctx.params.slug` |
| `ctx.body` | POST alanları (düz nesne, string değerler) |
| `ctx.files` | Yüklenen dosyalar: `ctx.files.images` → `[{filename, contentType, data}]` |
| `ctx.session` | `get(k,d)`, `set(k,v)`, `unset(k)`, `flash(msg, 'success'\|'error')`, `id` |
| `ctx.settings` | Tüm ayarlar (string değerler) — `ctx.settings.currency_suffix` |
| `ctx.customer` | Giriş yapmış müşteri veya `null` |
| `ctx.admin` | Giriş yapmış yönetici veya `null` |
| `ctx.collections` | Aktif koleksiyonlar (başlık/footer için hazır) |
| `ctx.pages` | Footer sayfaları |
| `ctx.cart` | `buildCart()` sonucu (lazy, önbellekli) |
| `ctx.refreshCart()` | Sepeti yeniden hesaplar ve döndürür |
| `ctx.wishlistIds` | Favori ürün id listesi |
| `ctx.nav` | Aktif menü anahtarı: `'home'\|'new'\|'shop'\|'lookbook'\|'about'` |
| `ctx.ip` | İstemci IP |
| `ctx.notFound()` | 404 sayfası yollar |
| `ctx.requireAdmin()` | `false` dönerse **hemen `return`** et |
| `ctx.requireCustomer()` | `false` dönerse **hemen `return`** et |
| `ctx.verifyCsrf()` | POST'ta ilk satır. `false` dönerse **hemen `return`** et |
| `ctx.wantsJson()` | JSON yanıtı bekleniyor mu |

### Zorunlu POST kalıbı

```js
router.post('/yol', (ctx) => {
  if (!ctx.verifyCsrf()) return;
  // ...
  redirect(ctx.res, '/yol');
});
```

Formlarda gizli alan zorunlu: `<input type="hidden" name="_csrf" value="${ctx.csrf}">`
JSON isteklerinde `OS.api()` CSRF'i otomatik ekler.

---

## 2. Yanıt yardımcıları — `src/lib/http.js`

```js
import { sendHtml, sendJson, redirect, str, num, bool } from '../lib/http.js';

sendHtml(ctx.res, page({ ctx, title, body }), 200);
sendJson(ctx.res, { ok: true, cart });
redirect(ctx.res, '/sepet');

str(ctx.body.name)          // güvenli string (trim)
num(ctx.body.price, 0)      // sayı
bool(ctx.body.is_active)    // checkbox
```

---

## 3. HTML üretimi — `src/lib/html.js`

```js
import { html, raw, price, money, formatDate, slugify } from '../lib/html.js';

html`<p>${userInput}</p>`        // otomatik escape
html`${raw('<b>güvenli</b>')}`   // escape etmeden
price(1599, ctx.settings.currency_suffix)   // "1.599,00TL"
formatDate('2026-12-26 10:00')              // "26.12.2026 10:00"
```

`html` içinde dizi interpolasyonu desteklenir: `${items.map(i => html`<li>${i}</li>`)}`

---

## 4. Sayfa iskeleti — `src/views/layout.js`

```js
import { page, breadcrumb, stars, icons } from '../views/layout.js';

sendHtml(ctx.res, page({
  ctx,
  title: 'Sepet',                 // <title> ve og:title
  description: '...',             // meta description
  canonical: '/sepet',            // kanonik yol (opsiyonel)
  ogImage: '/img/photos/x.jpg',   // opsiyonel
  jsonLd: JSON.stringify({...}),  // opsiyonel
  showNewsletter: false,          // sepet/ödeme sayfalarında false
  body: myView(ctx, data),
}));
```

Panel sayfaları için — `src/views/admin/shell.js`:

```js
import { adminPage, pageTitle, card, stat, adminPagination, icons } from '../../views/admin/shell.js';
import { adminBadges } from './settings.js';   // kenar çubuğu sayaçları

sendHtml(ctx.res, adminPage({
  ctx, title: 'Siparişler', active: 'orders', badges: adminBadges(), body: myView(ctx, data),
}));
```

`active` değerleri: `dashboard, orders, products, collections, stock, coupons, reviews,
customers, subscribers, media, home, pages, shipping, settings`.

---

## 5. Paylaşılan bileşenler — `src/views/components.js`

```js
import { productCard, shelf, productGrid, collectionTiles, marquee,
         pagination, uspBar, emptyState } from '../views/components.js';

productCard(product, ctx)                       // ctx şart (favori/ayar erişimi)
productGrid(products, ctx, { columns: 4 })
shelf(products, ctx, { title, link, id })
pagination(current, totalPages, (n) => `/collections/all?page=${n}`)
```

---

## 6. Veri katmanı — `src/models.js`

Bu dosya **değiştirilmez**. Mevcut dışa aktarımlar:

**Katalog:** `listCollections, getCollection, getCollectionById, listProducts, countProducts,
productFacets, getProduct, getProductById, colorSiblings, relatedProducts, bumpProductView,
getVariant, SORT_OPTIONS`

`listProducts(opts)` seçenekleri: `collectionId, collectionSlug, onlyActive, onlyNew,
onlyFeatured, search, excludeId, sizes[], colors[], priceMin, priceMax, inStock, tag, ids[],
sort, limit, offset`. `sort` ∈ `position|newest|price_asc|price_desc|title|popular|rating`.

`productFacets(opts)` → `{ colors:[{name,hex,n}], sizes:[{name,n}], price:{min,max} }`

Ürün nesnesi: `id, slug, title, description, price, compare_price, color, color_hex, fabric,
care, size_table, tags, tagList[], is_new, is_featured, rating_avg, rating_count, view_count,
collection_slug, collection_title, image, image_hover, total_stock` ve detay sorgularında
`images[] (url, alt, position)`, `variants[] (id, size, stock, sku)`.

**Yorumlar:** `listReviews, listReviewsByTitle, addReview, recalcRating, setReviewStatus`
**Favoriler:** `wishlistKey(ctx), toggleWishlist, wishlistIds, wishlistProducts, mergeWishlist`
**Kargo:** `listShippingMethods, getShippingMethod, shippingCostFor`
**Kupon:** `getCoupon, validateCoupon(code,{subtotal,email}), redeemCoupon`
**Sepet:** `buildCart(session), addToCart, updateCartLine, clearCart`
**Stok:** `adjustStock, stockMovements, lowStockVariants`
**Sipariş:** `createOrder({cart,customer,buyer,ip}), getOrderById, getOrderByNumber,
setOrderStatus, addOrderEvent, listOrders, countOrders, ORDER_STATUSES, PAYMENT_STATUSES`
**İçerik:** `listPages, getPage, listHomeSections, listMedia, addMedia`
**Rapor:** `dashboardKpis, salesSeries(days), topProducts(limit,days), statusBreakdown`

`buildCart()` döndürür:
```
{ items[], count, subtotal, coupon, couponCode, discount, shipping, shippingMethod,
  shippingMethods[], total, freeShippingThreshold, remainingForFreeShipping }
```
Sepet kalemi: `{ variant_id, product_id, slug, title, color, size, sku, price, qty, stock, image, lineTotal }`

`createOrder` için `buyer` alanları: `name, email, phone, ship_address, ship_district,
ship_city, ship_zip, bill_same, bill_name, bill_address, bill_district, bill_city, bill_zip,
invoice_type ('bireysel'|'kurumsal'), tc_no, company, tax_office, tax_no, note,
payment_method, kvkk_accepted, terms_accepted`.

Ham SQL gerektiğinde `import { db } from '../db.js'` kullanılabilir (şema `src/db.js` içinde).

---

## 7. Varlık hattı (CSS / JS)

CSS ve JS **parçalara bölünmüştür** ve sunucu tarafından tek yanıtta birleştirilir.
Dosya adının başındaki sayı yükleme sırasını belirler.

- Mağaza CSS → `public/css/parts/NN-ad.css` → `/css/site.css`
- Panel CSS → `public/css/admin-parts/NN-ad.css` → `/css/admin.css`
- Mağaza JS → `public/js/parts/NN-ad.js` → `/js/site.js`
- Panel JS → `public/js/admin-parts/NN-ad.js` → `/js/admin.js`

**Yeni `<link>` veya `<script>` ekleme** — sadece kendi parça dosyanı oluştur.

### Tasarım değişkenleri (`00-tokens.css`) — yalnızca bunları kullan

`--brown #3e2b27`, `--brown-2`, `--brown-3`, `--cream #fffafa`, `--sand`, `--sand-2`,
`--muted`, `--on-brown`, `--line`, `--line-strong`, `--ink`, `--ink-soft`, `--white`,
`--ok/--ok-bg`, `--warn/--warn-bg`, `--bad/--bad-bg`, `--info/--info-bg`,
`--font`, `--serif`, `--fs-2xs…--fs-lg`, `--ls-wide`, `--ls-nav`,
`--header-h`, `--bar-h`, `--wrap`, `--wrap-narrow`, `--gutter`,
`--ease`, `--fast`, `--slow`, `--shadow-sm/--shadow/--shadow-lg`.

Yeni renk **uydurma**. Köşeler keskin (border-radius yok) — panel tarafında `--radius` var.

### Hazır sınıflar (10-base.css)
`.wrap .wrap-narrow .btn .btn.solid .btn.light .btn.inline .btn.sm .link-sm .field
.form-grid(.two/.three) .check .qty .badge .flash .inline-error .inline-note .empty
.page-head .breadcrumb .prose .table .pagination .modal(.modal-panel/.modal-backdrop)
.section-title .section-head .eyebrow .muted .sr-only .skip-link .toast`

### İstemci API'si — `window.OS` (00-core.js)

```js
OS.api('/api/sepet/ekle', { method: 'POST', body: { variant_id: 12, qty: 1 } })  // CSRF otomatik
OS.openLayer(el) / OS.closeLayer(el) / OS.closeAllLayers()
OS.toast('Sepete eklendi')  /  OS.toast('Hata', 'error')
OS.money(1599)   // "1.599,00TL"
OS.debounce(fn, 250)
OS.on('cart:updated', (cart) => {...}) / OS.emit('cart:updated', cart)
```

Katman açmak için işaretleme: `<button data-open="minicart">`, kapatmak için `data-close`.
Adet kutusu: `<div class="qty" data-qty><button data-step="-1">…<input name="qty">…`

Panelde `window.OSAdmin`: `api, csrf, slugify, openModal, closeModal`.
`data-confirm="Emin misiniz?"` onay sorar, `data-modal="id"` modal açar,
`data-check-all` + `input[name=ids]` toplu seçim, `[data-bulk-bar]` toplu işlem çubuğu.

---

## 8. Sepet olayı sözleşmesi

Sepeti değiştiren her JSON ucu şu biçimde yanıtlar:

```json
{ "ok": true, "cart": { "count": 3, "subtotal": 4797, "total": 4797, "html": "<...mini sepet gövdesi...>" } }
```

İstemci tarafında sepet değişince:
```js
OS.emit('cart:updated', data.cart);
```
Çekirdek bu olayı dinleyip başlıktaki `[data-cart-count]` öğelerini günceller — bunu
**mini sepet modülü** (`60-checkout.js`) yapar.

---

## 9. Test

Sunucuyu kendi portunda çalıştır (görev talimatında verilen portu kullan):

```bash
PORT=32NN node server.js
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:32NN/
```

Tarayıcı ekran görüntüsü için (headless Chrome zaten kurulu):

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu \
  --hide-scrollbars --window-size=1440,900 --screenshot=/tmp/shot.png \
  --virtual-time-budget=4000 "http://127.0.0.1:32NN/yol"
```

Veritabanı tüm modüllerde ortaktır (`data/app.db`, WAL açık). Şemayı değiştirme.

Yönetim paneli testinde ilk kurulum ekranından bir hesap açman gerekebilir
(e-posta `admin@olurstudio.com`, parola `olur12345`). Hesap zaten varsa onunla giriş yap.

---

## 10. Teslim

Görev bitince kısa bir rapor döndür:
- Yazdığın dosyalar
- Eklediğin rotalar (method + yol)
- Test ettiğin akışlar ve sonuçları (HTTP kodları)
- Çekirdekte eksik bulduğun ve ihtiyaç duyduğun şeyler
