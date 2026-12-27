import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.js';
import { PUBLIC_DIR } from './lib/paths.js';
import { garmentSvg, editorialSvg, faviconSvg } from './lib/placeholder.js';
import { slugify } from './lib/html.js';

/**
 * Örnek veri ve yer tutucu görseller.
 *
 * Gerçek fotoğraflar `public/img/photos/manifest.json` dosyasıyla sağlanır
 * (bkz. scripts/fetch-images.mjs). Dosya yoksa üretilmiş SVG'ler kullanılır.
 */

const IMG_DIR = path.join(PUBLIC_DIR, 'img');
const PRODUCT_IMG_DIR = path.join(IMG_DIR, 'products');
const PHOTO_MANIFEST = path.join(IMG_DIR, 'photos', 'manifest.json');

const COLORS = {
  Siyah: '#141414',
  Kahve: '#4a3328',
  Beyaz: '#f1eeea',
  Gri: '#b4afa8',
  Bej: '#d9cdbd',
  Krem: '#efe6d9',
  Bordo: '#5c2029',
  Lacivert: '#243049',
};

const COLLECTIONS = [
  {
    slug: 'bodysuits',
    title: 'Bodysuits',
    description: 'İkinci ten etkisi veren, dikişsiz ve yüksek esnekliğe sahip bodysuit koleksiyonu.',
  },
  { slug: 'tops', title: 'Tops', description: 'Sade kesimler, zamansız detaylar; tek başına ya da katmanlı.' },
  { slug: 'tanks-tees', title: 'Tanks & Tees', description: 'Her gardıropta olması gereken temel parçalar.' },
  { slug: 'knitwear', title: 'Knitwear', description: 'Yumuşak dokulu, nefes alan örme parçalar.' },
];

const SIZE_TABLE =
  'XS — Göğüs 80-84 cm · Bel 60-64 cm · Kalça 86-90 cm\n' +
  'S  — Göğüs 84-88 cm · Bel 64-68 cm · Kalça 90-94 cm\n' +
  'M  — Göğüs 88-92 cm · Bel 68-72 cm · Kalça 94-98 cm\n' +
  'L  — Göğüs 92-96 cm · Bel 72-76 cm · Kalça 98-102 cm\n' +
  'XL — Göğüs 96-102 cm · Bel 76-82 cm · Kalça 102-108 cm';

const PRODUCTS = [
  {
    title: 'CAMI BODYSUIT',
    type: 'bodysuit',
    price: 1599,
    collection: 'bodysuits',
    colors: ['Kahve', 'Siyah', 'Beyaz'],
    isNew: true,
    featured: true,
    tags: 'bodysuit,kare yaka,ince askı',
    description:
      'Kare yaka, ince askılı bodysuit. Yüksek geri dönüşlü esnek kumaşı sayesinde vücudu sarar, gün boyu formunu korur. Alt kısmındaki çıtçıt kapama ile pratik kullanım sunar.',
    fabric: '%92 Polyamid, %8 Elastan',
    care: "Maksimum 30°C'de ters yüz ederek yıkayınız. Kurutma makinesinde kurutmayınız. Ağartıcı kullanmayınız.",
  },
  {
    title: 'HIGH NECK BODYSUIT',
    type: 'highneck',
    price: 1799,
    compare: 1999,
    collection: 'bodysuits',
    colors: ['Siyah', 'Kahve', 'Beyaz'],
    isNew: true,
    featured: true,
    tags: 'bodysuit,dik yaka,indirim',
    description:
      'Dik yakalı, kolsuz bodysuit. Dikişsiz yapısı sayesinde dış giyimde iz bırakmaz; ofisten akşam kombinlerine kadar her yerde çalışır.',
    fabric: '%90 Polyamid, %10 Elastan',
    care: "30°C'de narin programda yıkayınız. Kuru temizlemeye vermeyiniz.",
  },
  {
    title: 'STRAPLESS BODYSUIT',
    type: 'strapless',
    price: 1599,
    collection: 'bodysuits',
    colors: ['Siyah', 'Kahve'],
    featured: true,
    tags: 'bodysuit,straplez',
    description:
      'Straplez bodysuit. İç kısmındaki silikon bant sayesinde kaymaz; omuz detaysız elbise ve bluzların altında rahatlıkla kullanılır.',
    fabric: '%92 Polyamid, %8 Elastan',
  },
  {
    title: 'CAMI TOP',
    type: 'top',
    price: 1499,
    collection: 'tops',
    colors: ['Kahve', 'Siyah', 'Beyaz'],
    isNew: true,
    tags: 'top,crop,kare yaka',
    description: 'Kare yaka ince askılı crop üst. Tek başına ya da gömlek altında katmanlı kullanıma uygun.',
    fabric: '%92 Polyamid, %8 Elastan',
  },
  {
    title: 'HALTER TOP',
    type: 'top',
    price: 1499,
    collection: 'tops',
    colors: ['Siyah', 'Beyaz'],
    tags: 'top,halter,açık sırt',
    description: 'Boyundan bağlamalı halter üst. Sırt kısmı açık, modern bir siluet sunar.',
    fabric: '%92 Polyamid, %8 Elastan',
  },
  {
    title: 'LONG SLEEVE TOP',
    type: 'top',
    price: 1699,
    collection: 'tops',
    colors: ['Siyah', 'Bej'],
    isNew: true,
    tags: 'top,uzun kol',
    description: 'Uzun kollu, bodyfit üst. İnce dokusu sayesinde ara mevsimde tek başına kullanılabilir.',
    fabric: '%88 Polyamid, %12 Elastan',
  },
  {
    title: 'RIBBED TANK',
    type: 'tank',
    price: 1299,
    collection: 'tanks-tees',
    colors: ['Gri', 'Siyah', 'Bej'],
    featured: true,
    tags: 'atlet,fitilli',
    description: 'Fitilli örgü atlet. Yumuşak dokusu ve rahat kesimiyle günlük kullanıma uygun.',
    fabric: '%95 Pamuk, %5 Elastan',
  },
  {
    title: 'BASIC TEE',
    type: 'tee',
    price: 1199,
    compare: 1399,
    collection: 'tanks-tees',
    colors: ['Beyaz', 'Siyah', 'Krem'],
    tags: 'tişört,basic,indirim',
    description: 'Kısa kollu basic tişört. Orta kalınlıkta pamuklu kumaş, regular kesim, yıkamada form kaybetmez.',
    fabric: '%100 Pamuk',
  },
  {
    title: 'KNIT TOP',
    type: 'top',
    price: 1899,
    collection: 'knitwear',
    colors: ['Krem', 'Kahve'],
    isNew: true,
    tags: 'triko,örme',
    description: 'İnce örme triko üst. Yumuşak tuşesi ve hafif yapısıyla katmanlı kombinlerin tamamlayıcısı.',
    fabric: '%70 Viskoz, %30 Polyamid',
  },
  {
    title: 'KNIT CARDIGAN',
    type: 'tee',
    price: 2499,
    collection: 'knitwear',
    colors: ['Krem', 'Siyah'],
    featured: true,
    tags: 'triko,hırka',
    description: 'Düğmeli ince triko hırka. Oversize kesim, düşük omuz detayı.',
    fabric: '%65 Viskoz, %35 Polyamid',
  },
];

const PAGES = [
  {
    slug: 'iade-politikasi',
    title: 'İade Politikası',
    position: 1,
    body: `Ürünlerimizi teslim aldığınız tarihten itibaren 14 gün içinde iade edebilirsiniz.

İade koşulları
• Ürün kullanılmamış, yıkanmamış ve etiketleri sökülmemiş olmalıdır.
• Hijyen gereği iç giyim ürünlerinde hijyen bandı çıkarılmamış olmalıdır.
• İade talebinizi info@olurstudio.com adresine sipariş numaranızla iletmeniz gerekir.

İade süreci
1. Talebinizi e-posta ile iletin; size iade kodu ve kargo bilgisi gönderelim.
2. Ürünü orijinal paketiyle anlaşmalı kargoya teslim edin.
3. Ürün depomuza ulaştıktan sonra 3 iş günü içinde kontrol edilir.
4. Onaylanan iadelerde ödeme, 10 iş günü içinde aynı ödeme yöntemiyle iade edilir.

Değişim
Beden değişimi talepleriniz için de aynı adımları izleyebilirsiniz. Stok durumuna bağlı olarak değişim veya iade seçeneği sunulur.`,
  },
  {
    slug: 'kargo-ve-teslimat',
    title: 'Kargo ve Teslimat',
    position: 2,
    body: `Siparişleriniz, ödemenizin onaylanmasının ardından 1-3 iş günü içinde kargoya verilir.

• Türkiye içi teslimat süresi ortalama 2-4 iş günüdür.
• 2.500 TL ve üzeri siparişlerde standart kargo ücretsizdir.
• Ekspres kargo seçeneğinde teslimat 1-2 iş günüdür.
• Kargo takip numaranız, siparişiniz kargoya verildiğinde e-posta ile iletilir.
• Resmî tatillerde kargo çıkışı yapılmamaktadır.

Teslimat sırasında paketinizde hasar olduğunu fark ederseniz, kargo görevlisine tutanak tutturmadan teslim almayınız.`,
  },
  {
    slug: 'mesafeli-satis-sozlesmesi',
    title: 'Mesafeli Satış Sözleşmesi',
    position: 3,
    body: `Bu sözleşme, 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği uyarınca düzenlenmiştir.

1. Taraflar
Satıcı: OLUR STUDIO Tekstil ve Tasarım A.Ş. — olurstudio.com
Alıcı: Sipariş formunda bilgileri yer alan kişi.

2. Sözleşmenin Konusu
Alıcının, satıcıya ait internet sitesi üzerinden elektronik ortamda siparişini verdiği ürünlerin satışı ve teslimi.

3. Cayma Hakkı
Alıcı, teslim tarihinden itibaren 14 gün içinde cayma hakkını kullanabilir. Hijyen koşulları gereği iç giyim ürünlerinde hijyen bandı açılmış ürünler cayma hakkı kapsamı dışındadır.

4. Uyuşmazlıklar
Uyuşmazlık durumunda Tüketici Hakem Heyetleri ve Tüketici Mahkemeleri yetkilidir.

Not: Bu metin örnek niteliğindedir; yayına almadan önce hukuk danışmanınıza göre güncelleyin.`,
  },
  {
    slug: 'yasal-bildirim',
    title: 'Yasal Bildirim',
    position: 4,
    body: `Bu internet sitesinde yer alan tüm görseller, metinler ve tasarımlar OLUR STUDIO'ya aittir ve izinsiz kullanılamaz.

Site içeriği bilgilendirme amaçlıdır. Fiyatlar ve stok bilgileri önceden haber verilmeksizin değiştirilebilir. Dizgi ve sistem hatalarından kaynaklanan fiyat yanlışlıklarında satıcı siparişi iptal etme hakkını saklı tutar.`,
  },
  {
    slug: 'iletisim',
    title: 'İletişim',
    position: 5,
    body: `Bize ulaşın

E-posta: info@olurstudio.com
Telefon: +90 212 000 00 00
Adres: Nispetiye Cd. No:12, Beşiktaş / İstanbul
Çalışma saatleri: Hafta içi 09:00 - 18:00

Sipariş, iade ve iş birliği talepleriniz için e-posta adresimizden bize yazabilirsiniz. Mesajlarınıza en geç 1 iş günü içinde dönüş yapıyoruz.`,
  },
  {
    slug: 'gizlilik-politikasi',
    title: 'Gizlilik Politikası',
    position: 6,
    body: `Kişisel verileriniz, 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) kapsamında işlenmektedir.

Toplanan veriler
• Sipariş işlemleri için ad, soyad, adres, telefon ve e-posta bilgisi.
• Fatura düzenlemek için TC kimlik numarası veya vergi bilgileri.
• Bülten aboneliği için e-posta adresi.
• Site deneyimini iyileştirmek için çerez verileri.

Verilerin kullanımı
Verileriniz yalnızca siparişinizin işlenmesi, yasal yükümlülüklerin yerine getirilmesi ve size bilgi verilmesi amacıyla kullanılır; üçüncü taraflarla pazarlama amacıyla paylaşılmaz.

Haklarınız
KVKK kapsamında verilerinize erişme, düzeltilmesini veya silinmesini talep etme hakkınız vardır. Talepleriniz için info@olurstudio.com adresine yazabilirsiniz.

Not: Bu metin örnek niteliğindedir; yayına almadan önce güncelleyin.`,
  },
  {
    slug: 'hakkimizda',
    title: 'Hakkımızda',
    position: 7,
    inFooter: 0,
    body: `OLUR STUDIO, her gardırobun temelini oluşturan yüksek kaliteli, çok yönlü ve şık parçalar üretmek için kuruldu.

Moda ile işlevsellik arasındaki boşluğu kapatmayı; müşterilerimizin kendi mükemmel görünümünü kolaylıkla, konforla ve güvenle kurmasını sağlamayı hedefliyoruz.

Üretim yaklaşımımız
Koleksiyonlarımızdaki her parça, uzun ömürlü kullanım düşünülerek sınırlı sayıda üretiliyor. Kumaşlarımızı İstanbul ve İzmir'deki atölyelerden tedarik ediyor, üretim süreçlerini kendi ekibimizle takip ediyoruz.

Sürdürülebilirlik
Aşırı üretim yapmıyoruz. Stoklarımızı talep doğrultusunda planlıyor, ambalajlarımızda geri dönüştürülmüş malzeme kullanıyoruz.`,
  },
  {
    slug: 'sikca-sorulan-sorular',
    title: 'Sıkça Sorulan Sorular',
    position: 8,
    body: `Siparişim ne zaman kargoya verilir?
Ödemesi onaylanan siparişler 1-3 iş günü içinde kargoya verilir.

Kargo ücreti ne kadar?
Standart kargo 149 TL'dir. 2.500 TL ve üzeri siparişlerde ücretsizdir.

Beden değişimi yapabilir miyim?
Evet. Teslimattan itibaren 14 gün içinde, ürün kullanılmamışsa beden değişimi yapılabilir.

Hangi ödeme yöntemlerini kullanabilirim?
Kredi/banka kartı (3D Secure), havale/EFT ve kapıda ödeme.

Siparişimi nasıl takip ederim?
Hesabınızdan ya da "Sipariş Takibi" sayfasından sipariş numaranız ve e-postanızla sorgulayabilirsiniz.`,
  },
];

const SHIPPING_METHODS = [
  { name: 'Standart Kargo', description: 'Anlaşmalı kargo ile teslimat', price: 149, free_threshold: 2500, eta: '2-4 iş günü', position: 0 },
  { name: 'Ekspres Kargo', description: 'Öncelikli gönderim', price: 249, free_threshold: 0, eta: '1-2 iş günü', position: 1 },
  { name: 'Mağazadan Teslim', description: 'Beşiktaş mağazamızdan ücretsiz teslim alın', price: 0, free_threshold: 0, eta: 'Aynı gün', position: 2 },
];

const COUPONS = [
  { code: 'HOSGELDIN10', description: 'İlk siparişe %10 indirim', type: 'percent', value: 10, min_subtotal: 1000, per_customer_limit: 1 },
  { code: 'KARGOBEDAVA', description: 'Ücretsiz kargo', type: 'free_shipping', value: 0, min_subtotal: 0 },
  { code: 'OLUR250', description: '3.000 TL üzeri 250 TL indirim', type: 'fixed', value: 250, min_subtotal: 3000 },
];

const REVIEWS = [
  ['Zeynep K.', 5, 'Tam beklediğim gibi', 'Kumaşı çok kaliteli, vücudu güzel sarıyor. Normalde S beden giyiyorum, S aldım tam oldu.'],
  ['Elif D.', 5, 'Favorim oldu', 'İkinci kez sipariş veriyorum. Yıkamada hiç deforme olmadı.'],
  ['Merve A.', 4, 'Güzel ama biraz dar', 'Kalitesi çok iyi fakat bir beden büyük almanızı öneririm.'],
  ['Selin T.', 5, 'Hızlı kargo', 'İki günde elime ulaştı, paketleme çok özenliydi.'],
  ['Buse Y.', 4, 'Beğendim', 'Rengi fotoğraftaki gibi. Günlük kullanımda çok rahat.'],
];

/* ------------------------------------------------------------------ */
/* görseller                                                           */
/* ------------------------------------------------------------------ */

function writeIfMissing(filePath, content) {
  if (fs.existsSync(filePath)) return;
  fs.writeFileSync(filePath, content);
}

/** Gerçek fotoğraf manifestini okur (yoksa null). */
export function readPhotoManifest() {
  try {
    const raw = fs.readFileSync(PHOTO_MANIFEST, 'utf8');
    const manifest = JSON.parse(raw);
    return manifest && typeof manifest === 'object' ? manifest : null;
  } catch {
    return null;
  }
}

function productImageSvg(type, colorName, variant) {
  const color = COLORS[colorName] || '#8b8178';
  const name = `${slugify(type)}-${slugify(colorName)}-${variant}.svg`;
  writeIfMissing(path.join(PRODUCT_IMG_DIR, name), garmentSvg({ type, color, variant }));
  return `/img/products/${name}`;
}

function ensureImages() {
  fs.mkdirSync(PRODUCT_IMG_DIR, { recursive: true });

  writeIfMissing(path.join(IMG_DIR, 'favicon.svg'), faviconSvg('o'));
  writeIfMissing(path.join(IMG_DIR, 'placeholder.svg'), garmentSvg({ type: 'top', color: '#ded7d0' }));
  writeIfMissing(
    path.join(IMG_DIR, 'hero.svg'),
    editorialSvg({ width: 1800, height: 1050, from: '#53402f', to: '#15100c', accent: '#e4cdb8', seed: 3 })
  );

  for (const [name, from, to, seed] of [
    ['collection-bodysuits.svg', '#4a382f', '#1b1310', 7],
    ['collection-tops.svg', '#3d3430', '#17120f', 11],
    ['collection-tanks-tees.svg', '#5a4c43', '#1d1714', 17],
    ['collection-knitwear.svg', '#6a5a4c', '#201815', 23],
  ]) {
    writeIfMissing(path.join(IMG_DIR, name), editorialSvg({ width: 900, height: 1100, from, to, accent: '#e0cbbb', seed }));
  }

  for (let i = 1; i <= 6; i++) {
    writeIfMissing(
      path.join(IMG_DIR, `look-${i}.svg`),
      editorialSvg({
        width: 1000,
        height: 1250,
        from: i % 2 ? '#4b3a30' : '#3a322d',
        to: '#16100d',
        accent: '#e2cebd',
        seed: i * 5,
      })
    );
  }

  for (const product of PRODUCTS) {
    for (const colorName of product.colors) {
      productImageSvg(product.type, colorName, 'front');
      productImageSvg(product.type, colorName, 'back');
    }
  }
}

/** Ürün için görsel listesi: önce gerçek fotoğraflar, yoksa SVG. */
function imagesFor(manifest, product, colorName, index) {
  const pool = Array.isArray(manifest?.products) ? manifest.products : [];
  if (pool.length >= 3) {
    const start = (index * 3) % pool.length;
    return [pool[start], pool[(start + 1) % pool.length], pool[(start + 2) % pool.length]];
  }
  return [productImageSvg(product.type, colorName, 'front'), productImageSvg(product.type, colorName, 'back')];
}

function pick(list, index, fallback) {
  if (Array.isArray(list) && list.length) return list[index % list.length];
  return fallback;
}

/* ------------------------------------------------------------------ */
/* tohumlama                                                           */
/* ------------------------------------------------------------------ */

export function ensureSeed({ force = false } = {}) {
  ensureImages();
  const manifest = readPhotoManifest();

  seedPages();
  seedShipping();
  seedCoupons();

  const productCount = db.prepare('SELECT COUNT(*) AS n FROM products').get().n;
  if (productCount > 0 && !force) {
    seedHomeSections(manifest);
    return false;
  }

  if (force) {
    db.exec(
      'DELETE FROM reviews; DELETE FROM product_images; DELETE FROM variants; DELETE FROM products; DELETE FROM collections; DELETE FROM home_sections;'
    );
  }

  /* koleksiyonlar */
  const insCollection = db.prepare(
    `INSERT INTO collections (slug, title, description, image, banner_image, position, featured, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
  );
  const collectionIds = {};
  COLLECTIONS.forEach((c, i) => {
    const image = manifest?.collections?.[c.slug] || `/img/collection-${c.slug}.svg`;
    const banner = pick(manifest?.banner, i, '') || image;
    const result = insCollection.run(c.slug, c.title, c.description, image, banner, i, i < 3 ? 1 : 0);
    collectionIds[c.slug] = Number(result.lastInsertRowid);
  });

  /* ürünler */
  const insProduct = db.prepare(
    `INSERT INTO products (slug, title, description, price, compare_price, collection_id, color, color_hex,
                           fabric, care, size_table, tags, is_active, is_new, is_featured, position, view_count)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`
  );
  const insImage = db.prepare('INSERT INTO product_images (product_id, url, alt, position) VALUES (?, ?, ?, ?)');
  const insVariant = db.prepare('INSERT INTO variants (product_id, size, stock, sku, position) VALUES (?, ?, ?, ?, ?)');
  const insReview = db.prepare(
    "INSERT INTO reviews (product_id, name, rating, title, body, status) VALUES (?, ?, ?, ?, ?, 'approved')"
  );

  let position = 0;
  let imageIndex = 0;

  for (const product of PRODUCTS) {
    for (const colorName of product.colors) {
      const slug = slugify(`${product.title}-${colorName}`);
      const result = insProduct.run(
        slug,
        product.title,
        product.description,
        product.price,
        product.compare || 0,
        collectionIds[product.collection] ?? null,
        colorName,
        COLORS[colorName] || '',
        product.fabric || '',
        product.care || '',
        SIZE_TABLE,
        product.tags || '',
        product.isNew ? 1 : 0,
        product.featured ? 1 : 0,
        position,
        40 + ((position * 37) % 260)
      );
      const id = Number(result.lastInsertRowid);

      imagesFor(manifest, product, colorName, imageIndex++).forEach((url, i) => {
        insImage.run(id, url, `${product.title} – ${colorName}`, i);
      });

      ['XS', 'S', 'M', 'L', 'XL'].forEach((size, i) => {
        const soldOut = size === 'XL' && colorName === 'Beyaz';
        const low = size === 'XS' && position % 4 === 0;
        const stock = soldOut ? 0 : low ? 2 : 5 + ((position * 3 + i * 7) % 14);
        insVariant.run(id, size, stock, `OS-${slug.toUpperCase().slice(0, 14)}-${size}`, i);
      });

      /* örnek yorumlar: her üründe değil, dağınık */
      if (position % 3 === 0) {
        const count = 1 + (position % 3);
        for (let r = 0; r < count; r++) {
          const [name, rating, title, body] = REVIEWS[(position + r) % REVIEWS.length];
          insReview.run(id, name, rating, title, body);
        }
      }
      position++;
    }
  }

  /* derecelendirme özetlerini güncelle */
  db.exec(`
    UPDATE products SET
      rating_avg = COALESCE((SELECT ROUND(AVG(rating),1) FROM reviews r WHERE r.product_id = products.id AND r.status='approved'), 0),
      rating_count = COALESCE((SELECT COUNT(*) FROM reviews r WHERE r.product_id = products.id AND r.status='approved'), 0)
  `);

  seedHomeSections(manifest);
  return true;
}

/* ------------------------------ alt tohumlar ----------------------------- */

function seedPages() {
  const exists = db.prepare('SELECT id FROM pages WHERE slug = ?');
  const insert = db.prepare('INSERT INTO pages (slug, title, body, position, in_footer) VALUES (?, ?, ?, ?, ?)');
  for (const p of PAGES) {
    if (!exists.get(p.slug)) insert.run(p.slug, p.title, p.body, p.position, p.inFooter ?? 1);
  }
}

function seedShipping() {
  if (db.prepare('SELECT COUNT(*) AS n FROM shipping_methods').get().n > 0) return;
  const insert = db.prepare(
    'INSERT INTO shipping_methods (name, description, price, free_threshold, eta, position) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const m of SHIPPING_METHODS) {
    insert.run(m.name, m.description, m.price, m.free_threshold, m.eta, m.position);
  }
}

function seedCoupons() {
  if (db.prepare('SELECT COUNT(*) AS n FROM coupons').get().n > 0) return;
  const insert = db.prepare(
    'INSERT INTO coupons (code, description, type, value, min_subtotal, per_customer_limit) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const c of COUPONS) {
    insert.run(c.code, c.description, c.type, c.value, c.min_subtotal, c.per_customer_limit || 0);
  }
}

function seedHomeSections(manifest) {
  if (db.prepare('SELECT COUNT(*) AS n FROM home_sections').get().n > 0) return;

  const heroSlides = (manifest?.hero?.length ? manifest.hero : ['/img/hero.svg']).map((image) => ({ image }));
  const editorial1 = pick(manifest?.editorial, 0, '/img/look-1.svg');
  const editorial2 = pick(manifest?.editorial, 1, '/img/look-2.svg');
  const banner = pick(manifest?.banner, 0, '/img/look-3.svg');
  const instagram = Array.isArray(manifest?.instagram) ? manifest.instagram.slice(0, 6) : [];

  const insert = db.prepare(
    'INSERT INTO home_sections (type, title, subtitle, config, position, is_active) VALUES (?, ?, ?, ?, ?, 1)'
  );

  const sections = [
    [
      'hero',
      'Yeni Sezon',
      'Zamansız parçalarla kurulan yeni gardırop',
      { slides: heroSlides, eyebrow: '2026 Koleksiyonu', cta_text: 'Koleksiyonu keşfet', cta_link: '/collections/all', cta2_text: 'Lookbook', cta2_link: '/lookbook' },
    ],
    ['usp', '', '', {}],
    ['shelf', 'Öne Çıkanlar', '', { source: 'featured', limit: 12, link: '/collections/all' }],
    ['tiles', '', '', { collections: ['bodysuits', 'tops', 'tanks-tees'] }],
    [
      'editorial',
      'Az ama doğru',
      'Her sezon yenilenmeyen, yıllarca giyilebilecek parçalar tasarlıyoruz. Kumaş seçiminden dikim detaylarına kadar her adımda uzun ömürlü kullanımı önceliyoruz.',
      { image: editorial1, eyebrow: 'Marka Hikâyesi', cta_text: 'Hakkımızda', cta_link: '/pages/hakkimizda' },
    ],
    ['shelf', 'Yeni Gelenler', '', { source: 'new', limit: 12, link: '/collections/all?sort=newest' }],
    [
      'banner',
      'Lookbook ’26',
      'Sezonun tüm kombinlerini bir arada görün.',
      { image: banner, cta_text: 'Lookbook’u gör', cta_link: '/lookbook' },
    ],
    ['marquee', '', '', {}],
    ['shelf', 'Çok Satanlar', '', { source: 'popular', limit: 12, link: '/collections/all?sort=popular' }],
    [
      'editorial',
      'Bedeninizi bulun',
      'Ölçü tablomuz ve beden rehberimizle doğru bedeni ilk seferde seçin. Emin olamazsanız müşteri hizmetlerimiz yardımcı olur.',
      { image: editorial2, reverse: true, eyebrow: 'Beden Rehberi', cta_text: 'Sıkça sorulan sorular', cta_link: '/pages/sikca-sorulan-sorular' },
    ],
  ];

  if (instagram.length >= 3) {
    sections.push(['instagram', '@olurstudio', '', { images: instagram, handle: '@olurstudio', link: 'https://instagram.com/olurstudio' }]);
  }

  sections.forEach(([type, title, subtitle, config], i) => {
    insert.run(type, title, subtitle, JSON.stringify(config), i);
  });
}

/* CLI: npm run seed */
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const created = ensureSeed({ force: process.argv.includes('--force') });
  console.log(created ? 'Örnek veriler yüklendi.' : 'Veritabanında zaten ürün var; yalnızca eksikler tamamlandı.');
}
