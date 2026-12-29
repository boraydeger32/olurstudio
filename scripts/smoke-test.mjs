/**
 * Uçtan uca duman testi.
 *
 *   node scripts/smoke-test.mjs            # varsayılan http://127.0.0.1:3000
 *   BASE=http://127.0.0.1:3111 node scripts/smoke-test.mjs
 *
 * Sunucunun ayakta olması gerekir. Mağaza ve yönetim panelinin temel
 * akışlarını sırayla dener ve bir özet tablo basar.
 */

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@olurstudio.com';
const ADMIN_PASS = process.env.ADMIN_PASS || 'olur12345';

const results = [];
let failures = 0;

/* ------------------------------ çerez yönetimi --------------------------- */

function makeJar() {
  const jar = new Map();
  return {
    header() {
      return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    },
    absorb(response) {
      const raw = response.headers.getSetCookie?.() ?? [];
      for (const cookie of raw) {
        const [pair] = cookie.split(';');
        const index = pair.indexOf('=');
        if (index > 0) jar.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
      }
    },
  };
}

async function request(jar, path, { method = 'GET', form = null, json = null, redirect = 'manual' } = {}) {
  const headers = { Cookie: jar.header() };
  let body;
  if (form) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(form).toString();
  } else if (json) {
    headers['Content-Type'] = 'application/json';
    headers.Accept = 'application/json';
    body = JSON.stringify(json);
  }
  const response = await fetch(`${BASE}${path}`, { method, headers, body, redirect });
  jar.absorb(response);
  const text = await response.text();
  return { status: response.status, location: response.headers.get('location'), text };
}

function csrfFrom(html) {
  return html.match(/name="_csrf"\s+value="([^"]+)"/)?.[1] ?? '';
}

function check(name, condition, detail = '') {
  const ok = Boolean(condition);
  if (!ok) failures++;
  results.push({ name, ok, detail });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${detail}` : ''}`);
  return ok;
}

function group(title) {
  console.log(`\n${title}`);
}

/* --------------------------------- testler ------------------------------- */

async function testPublicPages(jar) {
  group('Mağaza sayfaları');
  const paths = [
    ['/', 'Ana sayfa'],
    ['/collections/all', 'Tüm ürünler'],
    ['/collections/bodysuits', 'Koleksiyon'],
    ['/collections/all?sort=newest&in_stock=1', 'Filtreli liste'],
    ['/arama?q=bodysuit', 'Arama'],
    ['/lookbook', 'Lookbook'],
    ['/pages/hakkimizda', 'İçerik sayfası'],
    ['/pages/iade-politikasi', 'İade politikası'],
    ['/sepet', 'Sepet'],
    ['/giris', 'Giriş'],
    ['/kayit', 'Kayıt'],
    ['/siparis-takip', 'Sipariş takibi'],
    ['/favorilerim', 'Favoriler'],
    ['/sitemap.xml', 'Sitemap'],
    ['/robots.txt', 'robots.txt'],
    ['/saglik', 'Sağlık kontrolü'],
    ['/css/site.css', 'CSS paketi'],
    ['/js/site.js', 'JS paketi'],
  ];
  for (const [path, label] of paths) {
    const response = await request(jar, path);
    check(`${label} (${path})`, response.status === 200, `HTTP ${response.status}`);
  }
  const missing = await request(jar, '/boyle-bir-sayfa-yok');
  check('Bilinmeyen adres 404 veriyor', missing.status === 404, `HTTP ${missing.status}`);
}

async function firstProductSlug(jar) {
  const response = await request(jar, '/collections/all');
  return response.text.match(/href="\/products\/([a-z0-9-]+)"/)?.[1] ?? null;
}

async function testProduct(jar) {
  group('Ürün detay');
  const slug = await firstProductSlug(jar);
  if (!check('Listede ürün bağlantısı var', slug, slug || 'bulunamadı')) return null;

  const page = await request(jar, `/products/${slug}`);
  check(`Ürün sayfası açılıyor (/products/${slug})`, page.status === 200, `HTTP ${page.status}`);
  check('Sepete ekle formu var', /name="variant_id"/.test(page.text));
  check('JSON-LD var', /application\/ld\+json/.test(page.text));

  // Stokta olan ilk bedeni seç (devre dışı radyo düğmeleri tükenmiş bedenlerdir)
  let variantId = null;
  for (const tag of page.text.match(/<input[^>]*name="variant_id"[^>]*>/g) ?? []) {
    if (/disabled/.test(tag)) continue;
    variantId = tag.match(/value="(\d+)"/)?.[1] ?? null;
    if (variantId) break;
  }
  check('Stokta beden bulundu', variantId, variantId ? `variant ${variantId}` : 'hepsi tükenmiş');
  return { slug, variantId, csrf: csrfFrom(page.text) };
}

async function testCartAndOrder(jar, product) {
  group('Sepet ve sipariş');
  if (!product?.variantId) return check('Varyant bulundu', false, 'ürün sayfasından alınamadı');

  const add = await request(jar, '/api/sepet/ekle', {
    method: 'POST',
    json: { variant_id: Number(product.variantId), qty: 2 },
  });
  let cartOk = add.status === 200 && JSON.parse(add.text || '{}').ok;
  if (!cartOk) {
    const fallback = await request(jar, '/sepet/ekle', {
      method: 'POST',
      form: { _csrf: product.csrf, variant_id: product.variantId, qty: 2, slug: product.slug, action: 'add' },
    });
    cartOk = fallback.status === 302;
  }
  check('Sepete ekleme', cartOk);

  const cart = await request(jar, '/sepet');
  check('Sepet sayfası dolu', cart.status === 200 && !/Sepetiniz boş/.test(cart.text), `HTTP ${cart.status}`);

  const cartCsrf = csrfFrom(cart.text);
  const coupon = await request(jar, '/sepet/kupon', {
    method: 'POST',
    form: { _csrf: cartCsrf, code: 'KARGOBEDAVA' },
  });
  check('Kupon uygulanıyor', [200, 302].includes(coupon.status), `HTTP ${coupon.status}`);

  const checkout = await request(jar, '/odeme');
  check('Ödeme sayfası açılıyor', checkout.status === 200, `HTTP ${checkout.status}`);

  const order = await request(jar, '/odeme', {
    method: 'POST',
    form: {
      _csrf: csrfFrom(checkout.text),
      name: 'Test Müşteri',
      email: 'test@example.com',
      phone: '05551112233',
      ship_address: 'Test Mah. Deneme Sok. No:1 D:2',
      address: 'Test Mah. Deneme Sok. No:1 D:2',
      ship_district: 'Kadıköy',
      district: 'Kadıköy',
      ship_city: 'İstanbul',
      city: 'İstanbul',
      ship_zip: '34700',
      zip: '34700',
      invoice_type: 'bireysel',
      bill_same: '1',
      payment_method: 'havale',
      kvkk_accepted: '1',
      terms_accepted: '1',
      shipping_method: '1',
    },
  });
  const orderOk = order.status === 302 && /\/siparis\//.test(order.location || '');
  check('Sipariş oluşturuldu', orderOk, order.location || `HTTP ${order.status}`);

  if (orderOk) {
    const detail = await request(jar, order.location.replace(BASE, ''));
    check('Sipariş sonucu sayfası', detail.status === 200, `HTTP ${detail.status}`);
    return order.location.split('/').pop();
  }
  return null;
}

async function testAccount(jar) {
  group('Üyelik');
  const email = `test${Date.now()}@example.com`;
  const form = await request(jar, '/kayit');
  const register = await request(jar, '/kayit', {
    method: 'POST',
    form: {
      _csrf: csrfFrom(form.text),
      name: 'Test Üye',
      email,
      phone: '05551112233',
      password: 'olur12345',
      password2: 'olur12345',
      kvkk_accepted: '1',
    },
  });
  check('Kayıt olunuyor', [302, 200].includes(register.status), `HTTP ${register.status}`);

  const account = await request(jar, '/hesap');
  check('Hesap sayfası açılıyor', account.status === 200, `HTTP ${account.status}`);
  return email;
}

async function testAdmin() {
  group('Yönetim paneli');
  const jar = makeJar();
  const login = await request(jar, '/admin/giris');
  const firstRun = /password2/.test(login.text);
  const form = {
    _csrf: csrfFrom(login.text),
    email: ADMIN_EMAIL,
    password: ADMIN_PASS,
  };
  if (firstRun) {
    form.name = 'Yönetici';
    form.password2 = ADMIN_PASS;
  }
  const auth = await request(jar, '/admin/giris', { method: 'POST', form });
  check('Panel girişi', auth.status === 302, `HTTP ${auth.status}`);

  const paths = [
    ['/admin', 'Genel bakış'],
    ['/admin/siparisler', 'Siparişler'],
    ['/admin/urunler', 'Ürünler'],
    ['/admin/koleksiyonlar', 'Koleksiyonlar'],
    ['/admin/stok', 'Stok'],
    ['/admin/kuponlar', 'Kuponlar'],
    ['/admin/yorumlar', 'Yorumlar'],
    ['/admin/musteriler', 'Müşteriler'],
    ['/admin/aboneler', 'Bülten'],
    ['/admin/medya', 'Medya'],
    ['/admin/anasayfa', 'Ana sayfa düzenleyici'],
    ['/admin/sayfalar', 'Sayfalar'],
    ['/admin/kargo', 'Kargo'],
    ['/admin/eposta', 'Giden e-postalar'],
    ['/admin/yardim', 'Yardım'],
    ['/admin/ayarlar', 'Ayarlar'],
    ['/css/admin.css', 'Panel CSS'],
    ['/js/admin.js', 'Panel JS'],
  ];
  for (const [path, label] of paths) {
    const response = await request(jar, path);
    check(`${label} (${path})`, response.status === 200, `HTTP ${response.status}`);
  }
  return jar;
}

/* --------------------------------- çalıştır ------------------------------ */

console.log(`OLUR STUDIO duman testi — ${BASE}\n`);

try {
  const jar = makeJar();
  await testPublicPages(jar);
  const product = await testProduct(jar);
  await testCartAndOrder(jar, product);
  await testAccount(jar);
  await testAdmin();
} catch (error) {
  console.error('\nTest sırasında hata:', error.message);
  failures++;
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${'─'.repeat(52)}`);
console.log(`Toplam ${results.length} kontrol · ${passed} başarılı · ${failures} başarısız`);
if (failures) {
  console.log('\nBaşarısız olanlar:');
  for (const r of results.filter((x) => !x.ok)) console.log(`  · ${r.name}${r.detail ? ` (${r.detail})` : ''}`);
}
process.exit(failures ? 1 : 0);
