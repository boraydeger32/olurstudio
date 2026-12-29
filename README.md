# OLUR STUDIO — e-ticaret sitesi ve yönetim paneli

`olurstudio.com` için sıfırdan yazılmış, tam çalışan bir moda e-ticaret sitesi ve yönetim paneli.
Arayüz düzeni referans alınan minimal moda mağazası estetiğine göre kurgulandı; tüm metin,
marka ve görseller OLUR STUDIO'ya özgü olarak yeniden üretildi.

- **Hiç bağımlılık yok.** `npm install` gerekmez. Node.js 22.5+ yeter — veritabanı Node'un
  içindeki `node:sqlite`, HTTP sunucusu `node:http`, parola/oturum `node:crypto`.
- Sunucu tarafında üretilen HTML, kendi CSS'i, kütüphanesiz vanilya JS.
- Veritabanı: `data/app.db` · Yüklenen görseller: `public/uploads/`

---

## Hızlı başlangıç

```bash
cd e-ticaret-website
npm start
```

| | Adres |
|---|---|
| Mağaza | http://localhost:3000 |
| Yönetim paneli | http://localhost:3000/admin |

Farklı port: `PORT=8080 npm start` · Geliştirme (otomatik yeniden başlatma): `npm run dev`

### İlk yönetici hesabı

`/admin` adresine ilk girişte **yönetici hesabı oluşturma ekranı** gelir: ad, e-posta ve en az
8 karakterlik bir parola girin. Parolayı sonradan **Ayarlar → Yönetici parolası**'ndan değiştirebilirsiniz.

### Komutlar

```bash
npm start          # sunucuyu başlat
npm run dev        # dosya değişince otomatik yeniden başlat
npm run seed       # eksik örnek verileri tamamla (mevcut veriye dokunmaz)
npm run seed:reset # ürün/koleksiyon/ana sayfa bölümlerini silip yeniden kur
npm run images     # yer tutucu fotoğrafları yeniden indir
npm test           # uçtan uca duman testi (sunucu açıkken)
```

---

## Mağaza

| Sayfa | Adres |
|---|---|
| Ana sayfa (panelden kurgulanabilir bölümler) | `/` |
| Koleksiyon / tüm ürünler (filtreli) | `/collections/all`, `/collections/bodysuits` |
| Ürün detay | `/products/cami-bodysuit-siyah` |
| Arama | `/arama?q=bodysuit` |
| Lookbook | `/lookbook` |
| Sepet · Ödeme · Sipariş sonucu | `/sepet`, `/odeme`, `/siparis/OS-2026-1001` |
| Sipariş takibi (üyeliksiz) | `/siparis-takip` |
| Favoriler | `/favorilerim` |
| Üyelik | `/giris`, `/kayit`, `/sifremi-unuttum` |
| Hesabım | `/hesap`, `/hesap/siparisler`, `/hesap/adresler`, `/hesap/bilgilerim` |
| İçerik sayfaları | `/pages/iade-politikasi`, `/pages/hakkimizda` … |

### Öne çıkan özellikler

**Katalog** — renk (swatch'lı), beden, fiyat aralığı ve stok filtreleri; uygulanan filtreler
kaldırılabilir çipler hâlinde; sıralama (önerilen, yeni, fiyat, popüler, puan); 2'li/4'lü ızgara
yoğunluğu; klasik sayfalama. Filtreler URL'de taşınır ve **JavaScript kapalıyken de çalışır**.

**Ürün detay** — dikey küçük görsel şeridi, fareyle büyüteç, tam ekran lightbox; mobilde kaydırmalı
galeri. Renk varyantları arasında geçiş, beden seçimi (tükenenler devre dışı), "Son X adet" uyarısı,
adet seçimi. AJAX sepete ekleme + mini sepet açılışı; "Hemen satın alın" doğrudan ödemeye gider.
Favorilere ekleme, paylaşma, beden tablosu modalı, kargo/iade/kumaş akordeonları, puan dağılımlı
yorumlar ve yorum formu, ilgili ürünler, son görüntülenenler, Product JSON-LD.

**Sepet ve ödeme** — çekmece şeklinde mini sepet (AJAX adet/silme), ücretsiz kargo ilerleme çubuğu,
kupon kodu, kargo yöntemi seçimi. Çok adımlı ödeme: iletişim → teslimat → ödeme; 81 il listesi,
üyelerde kayıtlı adres seçimi, ayrı fatura adresi, bireysel/kurumsal fatura (TC veya vergi bilgileri),
KVKK ve mesafeli satış onayı zorunlu. Ödeme yöntemleri: kart (3D Secure sağlayıcısı), havale/EFT
(IBAN bilgileri sipariş sonrası gösterilir), kapıda ödeme (ek ücretli).

**Üyelik** — kayıt, giriş, HMAC tabanlı parola sıfırlama, adres defteri (varsayılan adres),
sipariş geçmişi, sipariş iptali, "tekrar sipariş ver", profil ve parola güncelleme.
Misafirken eklenen favoriler girişte hesaba taşınır.

**Diğer** — canlı arama önerisi, çerez bildirimi (onay verilmeden ölçümleme kodu yüklenmez),
bülten aboneliği, sitemap/robots/RSS/ürün akışı, PWA manifesti, atlama bağlantısı ve klavye erişimi.

---

## Yönetim paneli

Menü, işin akışına göre gruplanmıştır: **Satış** (siparişler, müşteriler, kuponlar) ·
**Ürünler** (ürünler, koleksiyonlar, stok, yorumlar) · **Site İçeriği** (ana sayfa, bilgi
sayfaları, görseller, bülten) · **Kurulum** (ayarlar, kargo, e-posta, yardım).

Karmaşık ekranların üstünde o sayfanın ne işe yaradığını anlatan bir bilgi şeridi, listelerin
boş hâlinde ise ne yapılması gerektiğini söyleyen yönlendirmeler vardır. **Yardım** bölümü,
"yeni ürün nasıl eklenir", "gelen sipariş nasıl işlenir", "ana sayfa nasıl değiştirilir" gibi
sık yapılan işleri adım adım anlatır.

| Bölüm | İçerik |
|---|---|
| **Genel Bakış** | Yeni mağazalar için **yayına hazırlık listesi** (7 adım, ilerleme çubuğu), 8 KPI kartı, saf SVG satış grafiği (7/30/90 gün), sipariş durumu dağılımı, en çok satanlar, son siparişler, stok uyarıları |
| **Siparişler** | Arama/durum/ödeme/tarih filtreleri, sayfalama, toplu durum değiştirme, CSV dışa aktarma |
| **Sipariş detayı** | Kalemler, tutarlar, müşteri ve adres kartları, durum + kargo takip güncelleme, zaman çizelgesi, iç notlar, ödeme kayıtları, yazdırılabilir fatura/irsaliye (KDV ayrıştırmalı) |
| **Ürünler** | Sekmeli form (Genel / Fiyat & Stok / Görseller / SEO / Ayarlar), varyant matrisi, sürükle-bırak görsel sıralama, medya kütüphanesinden seçim, Google SEO önizlemesi, kâr marjı, kopyalama, toplu işlemler |
| **Koleksiyonlar** | Kapak ve banner görseli, SEO alanları, ana sayfada gösterme |
| **Stok Takibi** | Tüm bedenler tek tabloda, toplu güncelleme, stok hareket geçmişi |
| **İndirim Kuponları** | Yüzde / sabit tutar / ücretsiz kargo, minimum sepet, tarih aralığı, kullanım ve kişi başı limit, kullanım istatistiği |
| **Ürün Yorumları** | Onay bekleyenler, onayla/reddet/sil (puan ortalaması otomatik güncellenir) |
| **Müşteriler** | Liste + detay (sipariş geçmişi, adresler, iç not, bülten izni), CSV |
| **Bülten** | Aboneler, CSV indirme |
| **Görsel Kitaplığı** | Çoklu yükleme, ızgara görünümü, adres kopyalama, silme |
| **Ana Sayfa Düzeni** | Katlanabilir blok listesi: kapak görseli, avantaj şeridi, ürün şeritleri, koleksiyon kutuları, görsel+metin blokları, pankart, kayan yazı, Instagram ızgarası. Her bloğun ne olduğu yanında yazar; yukarı/aşağı taşınabilir |
| **Bilgi Sayfaları** | Yasal/bilgi sayfaları, SEO alanları, alt menüde gösterme |
| **Kargo Seçenekleri** | Kargo yöntemleri, ücret, ücretsiz limit, tahmini süre |
| **Mağaza Ayarları** | 7 sekmeye bölünmüş tek ekran: marka ve logo, ticaret kuralları, site metinleri, iletişim/kurumsal, ödeme sağlayıcı, SMTP, arama motoru ve çerez; ayrıca yönetici parolası |
| **Giden E-postalar** | Gönderilen/bekleyen/başarısız e-postalar |
| **Yardım** | Panel içi rehber: bölüm sözlüğü ve sık yapılan işlerin adım adım anlatımı |

Sipariş durumları: Ödeme Bekliyor · Ödendi · Hazırlanıyor · Kargoda · Teslim Edildi · İptal · İade.
İptal ve iade durumunda stok otomatik geri yüklenir ve stok hareketi kaydedilir.

---

## Ödeme sağlayıcıları

Ödeme katmanı sağlayıcıdan bağımsızdır: `src/lib/payments/` altında ortak bir arayüz ve
**test**, **iyzico**, **PayTR** adaptörleri bulunur.

- Anahtar girilmemişse otomatik olarak **test sağlayıcısı** kullanılır: sipariş oluşur,
  ödeme akışı uçtan uca çalışır, **gerçek tahsilat yapılmaz**.
- Ayarlar → Ödeme bölümünden sağlayıcıyı seçip anahtarlarınızı girdiğinizde gerçek tahsilata geçer.
- Kurulum adımları, imza üretimi, test kartları ve callback adresleri: **`docs/PAYMENTS.md`**

> Gerçek iyzico/PayTR anahtarları olmadığı için bu iki adaptörün sağlayıcı sunucusuyla
> başarılı bir tahsilat turu test **edilememiştir**; hangi kısımların doğrulandığı
> `docs/PAYMENTS.md` içinde açıkça yazılıdır. Canlıya almadan önce sağlayıcının test
> ortamında bir uçtan uca deneme yapın.

## E-posta

`src/lib/smtp.js` bağımlılıksız bir SMTP istemcisidir (587 + STARTTLS ve 465 implicit TLS,
AUTH LOGIN/PLAIN, UTF-8 başlık kodlaması). Ayarlarda SMTP tanımlı değilse e-postalar yalnızca
kuyruğa yazılır ve **E-posta kuyruğu** sayfasından görülebilir — geliştirme sırasında hiçbir şey
dışarı gitmez. Şablonlar (sipariş onayı, ödeme alındı, kargoya verildi, iptal, havale bilgileri,
hoş geldiniz, bülten, değerlendirme daveti) `src/lib/email-templates.js` içindedir.

---

## Görseller

`public/img/photos/` altındaki fotoğraflar **Pexels Lisansı** ile ücretsiz ve ticari kullanıma
açıktır; kaynak ve fotoğrafçı listesi `docs/IMAGE-CREDITS.md` dosyasındadır.

Bunlar **yer tutucudur**: ürün adlarıyla birebir örtüşmezler. Kendi çekimlerinizi panelden
(Ürünler → Görseller, Medya kütüphanesi, Ayarlar → hero) yükleyip değiştirin.
`npm run images` betiği aynı seti yeniden indirir.

Fotoğraf bulunamazsa sistem otomatik olarak üretilmiş SVG yer tutucularına düşer.

---

## Dosya yapısı

```
server.js                     HTTP sunucusu, statik dosyalar, istek bağlamı (ctx)
scripts/
  fetch-images.mjs            yer tutucu fotoğrafları indirir
  smoke-test.mjs              uçtan uca duman testi
src/
  db.js                       SQLite şeması (22 tablo) + ayarlar
  models.js                   katalog, sepet, kupon, sipariş, stok, rapor sorguları
  router.js                   yol eşleştirici
  seed.js                     örnek veriler ve yer tutucu görseller
  lib/
    auth.js                   scrypt parola, oturum, CSRF
    http.js                   çerez, gövde ve multipart ayrıştırma
    html.js                   kaçışlı HTML şablonu, para/tarih biçimi
    assets.js                 CSS/JS parçalarını tek yanıtta birleştirir
    uploads.js                görsel yükleme
    seo.js                    JSON-LD ve meta yardımcıları
    mailer.js / smtp.js / email-templates.js
    payments/                 index · test · iyzico · paytr
    placeholder.js            SVG yer tutucu üretici
  routes/
    shop.js catalog.js product.js checkout.js account.js api.js system.js
    admin/  auth.js dashboard.js orders.js catalog.js marketing.js settings.js
  views/
    layout.js components.js icons.js shop.js catalog.js product.js checkout.js account.js
    admin/ shell.js dashboard.js orders.js catalog.js marketing.js settings.js
public/
  css/parts/                  mağaza stilleri (sırayla birleşir) → /css/site.css
  css/admin-parts/            panel stilleri                      → /css/admin.css
  js/parts/                   mağaza betikleri                    → /js/site.js
  js/admin-parts/             panel betikleri                     → /js/admin.js
  img/photos/                 gerçek fotoğraflar + manifest.json
  img/products/               üretilmiş SVG yer tutucular
  uploads/                    panelden yüklenen görseller
docs/
  CONTRACT.md                 modül geliştirme sözleşmesi (mimari referansı)
  PAYMENTS.md  SEO.md  IMAGE-CREDITS.md
data/app.db                   SQLite veritabanı
```

**CSS ve JS parçalıdır.** `public/css/parts/40-catalog.css` gibi dosyalar sunucu tarafından
alfabetik sırayla tek bir yanıtta birleştirilir; tarayıcı yine tek istek yapar. Yeni stil eklemek
için yeni bir parça dosyası oluşturmanız yeterlidir, HTML'e dokunmanız gerekmez.

---

## Yayına alırken

1. **Görseller.** Kendi ürün fotoğraflarınızı yükleyin (yukarıdaki not).
2. **Ayarlar.** Marka bilgileri, iletişim, ticari unvan/vergi bilgileri, IBAN ve
   **Site adresi** (`site_url`) alanını gerçek alan adınızla doldurun — sitemap ve
   paylaşım etiketleri bunu kullanır.
3. **Ödeme.** Sağlayıcı anahtarlarını girin ve sağlayıcının test ortamında bir sipariş deneyin.
4. **E-posta.** SMTP bilgilerini girin; bir test siparişiyle onay e-postasının gittiğini doğrulayın.
5. **Yasal metinler.** Mesafeli satış sözleşmesi, gizlilik ve iade metinleri örnek taslaktır;
   kendi bilgilerinizle güncelleyin (Panel → Sayfalar).
6. **HTTPS.** Üretimde bir ters vekil (Nginx/Caddy) arkasında TLS ile yayınlayın ve
   `src/lib/http.js` içindeki çerezlerde `secure: true` kullanın.
7. **Yedekleme.** `data/app.db` ve `public/uploads/` klasörünü düzenli yedekleyin.
8. **Doğrulama.** Yayın öncesi `npm test` ile 51 kontrolün tamamının geçtiğini görün.

## Sınırlar

- Kart tahsilatı gerçek sağlayıcı anahtarlarıyla test edilmedi (yukarıda açıklandı).
- Tek sunucu / tek SQLite dosyası tasarımı; çok sunuculu dağıtım için veritabanı değişimi gerekir.
- Çoklu dil ve çoklu para birimi yok (para birimi eki ayarlardan değiştirilebilir).
- Kargo firması API entegrasyonu yok; takip numarası elle girilir.
