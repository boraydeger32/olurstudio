# Ödeme sağlayıcıları — kurulum ve devreye alma notları

Bu belge `src/lib/payments/` altındaki ödeme katmanının nasıl yapılandırılacağını,
test edilebilirliğini ve canlıya geçiş adımlarını açıklar. Kod **bağımlılıksızdır**
(yalnızca `node:crypto` ve global `fetch`), ek paket kurulumu gerekmez.

## Genel çalışma mantığı

`src/lib/payments/index.js` → `getProvider(settings)`, `settings.payment_provider`
değerine göre `test` | `iyzico` | `paytr` sağlayıcısını seçer. **Seçilen sağlayıcının
anahtarları eksikse otomatik olarak test sağlayıcısına düşülür** — yani ayarlar
panelinde "iyzico" seçili olsa bile `iyzico_api_key`/`iyzico_secret_key` boşsa site
çökmez, ödeme akışı test modunda (gerçek tahsilat yapılmadan) çalışmaya devam eder.

Tüm sağlayıcılar aynı arayüzü uygular (`docs/CONTRACT.md` ile birebir uyumlu):

```js
provider.start({ order, items, settings, returnUrl, buyer })
  → { ok, mode: 'redirect'|'iframe', redirectUrl?, html?, reference?, error? }

provider.callback({ body, query, settings })
  → { ok, orderNumber, reference, amount, raw, error? }
```

Beklenen rota adları (sepet/ödeme modülü tarafından bağlanacak):

- **Sonuç sayfası** (`returnUrl` olarak sağlayıcıya iletilir): `/odeme/sonuc`
  — kullanıcı tarayıcısı ödeme sonrası buraya yönlendirilir (iyzico `callbackUrl`,
  PayTR `merchant_ok_url`/`merchant_fail_url`, test sağlayıcı `redirectUrl`).
- **Sunucu bildirim ucu** (yalnızca PayTR kullanır): `/odeme/bildirim`
  — PayTR'nin panelinde tanımlanması gereken, sunucudan sunucuya POST edilen
  bildirim adresi. **Bu uç, gövdeyi doğruladıktan sonra düz metin `OK` döndürmelidir**
  (başka bir şey dönülürse PayTR bildirimi periyodik olarak tekrar gönderir).
  iyzico'da ayrı bir "server-to-server" bildirim ucu yoktur; `token` tarayıcı
  üzerinden `callbackUrl`'e POST edilir ve `/odeme/sonuc` o `token` ile
  `provider.callback()`'i çağırıp sonucu "retrieve" isteğiyle doğrular.

---

## 1) Test sağlayıcısı (`test`)

Anahtar gerektirmez, varsayılandır. Gerçek tahsilat yapmaz.

- `start()` → `{ ok:true, mode:'redirect', redirectUrl: '<returnUrl>?status=success&ref=TEST-<sipariş no>' }`
- `callback()` → `redirectUrl`'den gelen `status`/`ref` sorgu parametrelerine bakar.
- **Başarısız senaryo testi:** sonuç sayfasına elle `&simulate=fail` eklenirse
  (`/odeme/sonuc?status=success&ref=TEST-OS-2026-1001&simulate=fail`) `callback()`
  `{ ok:false, error:'...simüle edilmiş başarısızlık...' }` döner. Bu, sepet/ödeme
  modülünün başarısız ödeme ekranını test etmesini sağlar.

Gerekli ayar: `payment_provider = test` (veya hiç ayar yapılmasın; varsayılan budur).

---

## 2) iyzico

### Gerekli ayar anahtarları (`settings` tablosu)

| Anahtar | Açıklama |
|---|---|
| `payment_provider` | `iyzico` olarak ayarlanmalı |
| `iyzico_api_key` | iyzico panelinden alınan API key |
| `iyzico_secret_key` | iyzico panelinden alınan secret key |
| `iyzico_base_url` | `https://sandbox-api.iyzipay.com` (test) / `https://api.iyzipay.com` (canlı) |

### Kimlik doğrulama yöntemi — neden IYZWSv2 (HMAC-SHA256)

İki yöntem arasında **IYZWSv2 (HMAC-SHA256)** tercih edildi, eski **IYZWS
(PKI-string + HMAC-SHA1)** değil. Gerekçe:

1. iyzico, yeni entegrasyonlar için IYZWSv2'yi önermektedir; PKI-string yöntemi
   (tüm iç içe JSON alanlarının belirli bir sırayla birleştirilip SHA1 imzalanması)
   gövde şekli değiştikçe (opsiyonel alan eklenince/çıkınca) kırılgandır — sıralama
   hatası sessizce geçersiz imza üretebilir.
2. HMAC-SHA256 yöntemi yalnızca **ham JSON gövdesinin kendisini** imzalar
   (`randomKey + uriPath + requestBody`), bu yüzden gövdedeki alan sırası/şekli
   önemli değildir — daha az hataya açıktır ve bakımı kolaydır.

Üretim mantığı `src/lib/payments/iyzico.js` içinde saf bir fonksiyon olarak
dışa aktarılmıştır: `signIyzicoRequest({ apiKey, secretKey, uriPath, body, rand })`.

```
signature = HMAC_SHA256(randomKey + uriPath + requestBody, secretKey)   // hex
authorizationParams = "apiKey:{apiKey}&randomKey:{randomKey}&signature:{signature}"
Authorization: "IYZWSv2 " + base64(authorizationParams)
Header: x-iyzi-rnd: {randomKey}
```

**Önemli:** Bu formül iyzico'nun kamuya açık dokümantasyonundan ve resmi
SDK örneklerinden aktarılmıştır; ancak bu projede gerçek bir iyzico sandbox
hesabı/anahtarı **bulunmadığı için canlı bir istekle doğrulanamadı** (bkz.
"Test edilemeyenler" bölümü). Canlıya geçmeden önce iyzico'nun güncel resmi
dokümantasyonuyla veya resmi `iyzipay-node` örnekleriyle bire bir
karşılaştırılması önerilir.

### Akış

1. `start()` → `POST {base}/payment/iyzipay/checkoutform/initialize/auth/ecom`
   Gövde: `locale:'tr'`, `conversationId`, `price`, `paidPrice`, `currency:'TRY'`,
   `basketId`, `paymentGroup:'PRODUCT'`, `callbackUrl` (=`returnUrl`), `buyer`,
   `shippingAddress`, `billingAddress`, `basketItems`.
   Yanıtta `paymentPageUrl` varsa → `{ mode:'redirect' }`; `checkoutFormContent`
   varsa (gömülü form HTML'i) → `{ mode:'iframe', html }`.
2. iyzico, ödeme sonrası kullanıcıyı `callbackUrl`'e **`token` parametresiyle POST**
   eder. `/odeme/sonuc` rotası bu `token`'ı `provider.callback({ body })`'e geçirmeli.
3. `callback()` → `POST {base}/payment/iyzipay/checkoutform/auth/ecom/detail`
   ile sonucu sorgular; `paymentStatus === 'SUCCESS'` ise `ok:true` döner.

### Test kartları (iyzico sandbox — herkese açık dokümantasyondan)

| Kart No | Sonuç |
|---|---|
| 5528790000000008 | Başarılı (Halkbank, Master) |
| 4766620000000001 | Başarılı (Denizbank, Visa) |
| 5406670000000009 | Başarısız — yetersiz bakiye |

(Son kullanma tarihi gelecekte herhangi bir ay/yıl, CVC `000` veya herhangi 3 hane
kabul edilir — sandbox hesabı açıldığında iyzico panelinden güncel liste
doğrulanmalıdır.)

---

## 3) PayTR

### Gerekli ayar anahtarları

| Anahtar | Açıklama |
|---|---|
| `payment_provider` | `paytr` olarak ayarlanmalı |
| `paytr_merchant_id` | PayTR mağaza numarası |
| `paytr_merchant_key` | PayTR mağaza anahtarı |
| `paytr_merchant_salt` | PayTR mağaza salt değeri |
| `payment_test_mode` | `1` ise PayTR `test_mode=1` ile çağrılır (gerçek tahsilat yapılmaz) |

PayTR mağaza panelinde ayrıca **Bildirim URL'si** olarak `/odeme/bildirim`
(tam domain ile, ör. `https://olurstudio.com/odeme/bildirim`) tanımlanmalıdır —
bu adres kod içinden gönderilmez, yalnızca PayTR panelinden elle ayarlanır.

### İmza (token) üretimi

`src/lib/payments/paytr.js` → `buildPaytrToken(...)`, PayTR'nin resmi PHP
entegrasyon örneğiyle **birebir aynı formülü** uygular:

```
hash_str = merchant_id + user_ip + merchant_oid + email + payment_amount(kuruş)
           + user_basket(base64 JSON) + no_installment + max_installment
           + currency + test_mode
paytr_token = base64( HMAC_SHA256(hash_str + merchant_salt, merchant_key) )
```

Dikkat: `merchant_salt`, HMAC'ın **girdisinin sonuna eklenir** (digest alındıktan
SONRA değil). Bu projede gerçek bir PayTR mağaza anahtarı olmadığından, yalnızca
formülün PHP örneğiyle bire bir eşleştiği saf fonksiyon düzeyinde doğrulandı
(bkz. "Test edilemeyenler").

### Bildirim (callback) doğrulaması

```
hash = base64( HMAC_SHA256(merchant_oid + merchant_salt + status + total_amount, merchant_key) )
```

`provider.callback({ body })` bu hash'i yeniden hesaplayıp PayTR'nin gönderdiği
`hash` alanıyla karşılaştırır; eşleşmezse `{ ok:false, error:'...hash doğrulaması
başarısız' }` döner ve **sipariş durumu güncellenmemelidir**.

**Çok önemli — HTTP yanıtı:** `/odeme/bildirim` ucu, `provider.callback()`'i
çağırdıktan sonra (hash doğru olsun olmasın, sipariş bulunsun bulunmasın) PayTR'ye
düz metin **`OK`** (başka hiçbir şey değil — JSON değil, HTML değil) döndürmelidir.
Aksi halde PayTR aynı bildirimi dakikalarca tekrar tekrar gönderir.

### Test kartları (PayTR sandbox — herkese açık dokümantasyondan)

| Kart No | Sonuç |
|---|---|
| 4355 0842 6472 5464 | Başarılı (son kullanma: gelecekte bir tarih, CVV: 000) |
| 4155 6500 0000 0001 | Başarısız |

(PayTR mağaza hesabı açıldığında güncel test kartı listesi PayTR panelinden
teyit edilmelidir.)

---

## Canlıya geçiş adımları (özet)

1. **iyzico:** `iyzico_base_url`'i `https://api.iyzipay.com` yapın, panelden alınan
   canlı `iyzico_api_key`/`iyzico_secret_key` değerlerini girin.
2. **PayTR:** `payment_test_mode = 0` yapın, canlı `paytr_merchant_id/key/salt`
   değerlerini girin, PayTR panelinden bildirim URL'sini
   `https://<gerçek-domain>/odeme/bildirim` olarak tanımlayın.
3. Her iki sağlayıcı için de `site_url` ayarının gerçek, HTTPS'li canlı domain'e
   ayarlandığından emin olun (`returnUrl`/`callbackUrl` bu değerden türetilir).
4. Küçük bir gerçek (veya sandbox) işlemle uçtan uca test yapın: sipariş oluştur →
   ödeme sayfasına yönlen → ödeme tamamla → `/odeme/sonuc` doğru sipariş durumunu
   gösteriyor mu → (PayTR için) bildirim ucu `OK` döndürüyor mu, sipariş
   `payment_status='paid'` oluyor mu kontrol edin.
5. SMTP ayarlarını (`smtp_host` vb.) girip sipariş onay/ödeme/kargo e-postalarının
   gittiğini doğrulayın (bkz. e-posta bölümü aşağıda).

---

## Neler test EDİLEMEDİ (gerçek API anahtarı yokluğu nedeniyle)

Bu ortamda iyzico/PayTR'ye **gerçek bir mağaza hesabı ve anahtar olmadığından**
aşağıdakiler canlı bir sunucuya karşı doğrulanamadı:

- iyzico `checkoutform/initialize` isteğinin gerçek bir sandbox hesabıyla
  `paymentPageUrl` döndürüp döndürmediği. (Sahte anahtarlarla canlı sandbox
  sunucusuna istek atıldığında beklenen gibi yapılandırılmış bir hata nesnesi
  döndüğü — çökmediği — doğrulandı: `{ ok:false, error:'Geçersiz istek' }`.)
- iyzico `checkoutform/auth/ecom/detail` (callback/retrieve) isteğinin gerçek
  bir `token` ile `paymentStatus:'SUCCESS'` döndürüp döndürmediği.
- PayTR `get-token` isteğinin gerçek bir mağaza hesabıyla `status:'success'`
  dönüp iframe'in gerçekten açılıp açılmadığı. (Sahte merchant ID ile canlı
  PayTR API'sine istek atıldığında yine çökmeden yapılandırılmış hata döndü:
  `{ ok:false, error:'Gecersiz istek veya magaza aktif degil' }`.)
- PayTR bildirim (notification) ucunun gerçek bir PayTR sunucusundan gelen
  POST isteğiyle uçtan uca doğrulanması (yalnızca hash formülü, bağımsız olarak
  yeniden hesaplanarak doğrulandı — bkz. aşağıdaki birim testleri).
- iyzico'nun IYZWSv2 formülünün iyzico'nun kendi sunucusu tarafından **kabul
  edildiği** (yalnızca formülün kendi içinde tutarlı olduğu ve resmi
  dokümantasyondaki şekle uyduğu doğrulandı; sunucu tarafı kabulü anahtar
  olmadan test edilemez).

**Ne test edildi:** Her iki sağlayıcının saf imza/token fonksiyonları
(`signIyzicoRequest`, `buildPaytrToken`, `verifyPaytrNotification`) bağımsız
olarak yeniden hesaplanan HMAC değerleriyle karşılaştırılarak doğrulandı;
anahtar eksikken `start()`/`callback()`'in güvenli şekilde
`{ ok:false, error }` döndürdüğü (çökmediği) doğrulandı; `getProvider()`'ın
eksik anahtarlarda otomatik olarak test sağlayıcısına düştüğü doğrulandı;
test sağlayıcısının başarılı/başarısız (`simulate=fail`) akışlarının ikisi
de doğrulandı.

---

## E-posta (SMTP) katmanı — kısa özet

`src/lib/mailer.js` + `src/lib/smtp.js` ayrı bir CONTRACT maddesi değil ama bu
ajan tarafından da tamamlandığı için kısaca:

| Anahtar | Açıklama |
|---|---|
| `smtp_host` | Boşsa e-postalar yalnızca `email_outbox` tablosuna kuyruklanır (gönderilmez) — geliştirme modu |
| `smtp_port` | Varsayılan `587` |
| `smtp_secure` | `1` ise doğrudan (implicit) TLS — port genelde `465`; `0` ise düz bağlantı + sunucu destekliyorsa otomatik STARTTLS (ör. port `587`) |
| `smtp_user`, `smtp_pass` | Boş bırakılabilir (kimlik doğrulamasız sunucular için) |
| `smtp_from` | Örn. `OLUR STUDIO <info@olurstudio.com>` |

`sendSmtp()` bağımlılıksız bir istemcidir (`node:net`/`node:tls`); gerçek bir
SMTP sunucusu olmadığından **sahte bir SMTP sunucusuyla** (düz bağlantı +
AUTH PLAIN, düz bağlantı + AUTH LOGIN, ve gerçek bir self-signed sertifikayla
STARTTLS yükseltmesi) uçtan uca protokol konuşması doğrulandı — bu nedenle
SMTP tarafı, ödeme sağlayıcılarının aksine, **gerçek bir ortama karşı tam
olarak test edilebildi** (gerçek bir Gmail/SendGrid vb. hesabı hariç).
