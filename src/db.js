import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/paths.js';

const DATA_DIR = path.join(ROOT, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'app.db'));

db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA busy_timeout = 5000');

db.exec(`
/* ----------------------------- temel kayıtlar ---------------------------- */

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS admins (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'owner',   -- owner | editor
  last_login    TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customers (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  email             TEXT NOT NULL UNIQUE,
  name              TEXT NOT NULL DEFAULT '',
  phone             TEXT NOT NULL DEFAULT '',
  password_hash     TEXT NOT NULL,
  accepts_marketing INTEGER NOT NULL DEFAULT 0,
  note              TEXT NOT NULL DEFAULT '',
  last_login        TEXT,
  created_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS addresses (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  title       TEXT NOT NULL DEFAULT 'Adresim',
  name        TEXT NOT NULL DEFAULT '',
  phone       TEXT NOT NULL DEFAULT '',
  address     TEXT NOT NULL DEFAULT '',
  district    TEXT NOT NULL DEFAULT '',
  city        TEXT NOT NULL DEFAULT '',
  zip         TEXT NOT NULL DEFAULT '',
  is_default  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

/* -------------------------------- katalog -------------------------------- */

CREATE TABLE IF NOT EXISTS collections (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  slug            TEXT NOT NULL UNIQUE,
  title           TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  image           TEXT NOT NULL DEFAULT '',
  banner_image    TEXT NOT NULL DEFAULT '',
  seo_title       TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  position        INTEGER NOT NULL DEFAULT 0,
  featured        INTEGER NOT NULL DEFAULT 1,
  is_active       INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS products (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  slug            TEXT NOT NULL UNIQUE,
  title           TEXT NOT NULL,
  subtitle        TEXT NOT NULL DEFAULT '',
  description     TEXT NOT NULL DEFAULT '',
  price           REAL NOT NULL DEFAULT 0,
  compare_price   REAL NOT NULL DEFAULT 0,
  cost            REAL NOT NULL DEFAULT 0,
  collection_id   INTEGER REFERENCES collections(id) ON DELETE SET NULL,
  color           TEXT NOT NULL DEFAULT '',
  color_hex       TEXT NOT NULL DEFAULT '',
  fabric          TEXT NOT NULL DEFAULT '',
  care            TEXT NOT NULL DEFAULT '',
  size_table      TEXT NOT NULL DEFAULT '',
  tags            TEXT NOT NULL DEFAULT '',
  seo_title       TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  is_active       INTEGER NOT NULL DEFAULT 1,
  is_new          INTEGER NOT NULL DEFAULT 0,
  is_featured     INTEGER NOT NULL DEFAULT 0,
  rating_avg      REAL NOT NULL DEFAULT 0,
  rating_count    INTEGER NOT NULL DEFAULT 0,
  view_count      INTEGER NOT NULL DEFAULT 0,
  position        INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS product_images (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url        TEXT NOT NULL,
  url_lg     TEXT NOT NULL DEFAULT '',
  alt        TEXT NOT NULL DEFAULT '',
  position   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS variants (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  size       TEXT NOT NULL,
  stock      INTEGER NOT NULL DEFAULT 0,
  sku        TEXT NOT NULL DEFAULT '',
  barcode    TEXT NOT NULL DEFAULT '',
  position   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  variant_id INTEGER NOT NULL,
  delta      INTEGER NOT NULL,
  reason     TEXT NOT NULL DEFAULT '',     -- order | cancel | manual | restock
  order_id   INTEGER,
  admin_id   INTEGER,
  note       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reviews (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  customer_id INTEGER,
  name        TEXT NOT NULL DEFAULT '',
  email       TEXT NOT NULL DEFAULT '',
  rating      INTEGER NOT NULL DEFAULT 5,
  title       TEXT NOT NULL DEFAULT '',
  body        TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'pending',  -- pending | approved | rejected
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS wishlists (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_key  TEXT NOT NULL,                     -- "c:<customerId>" | "s:<sessionId>"
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (owner_key, product_id)
);

/* ------------------------------- kampanya -------------------------------- */

CREATE TABLE IF NOT EXISTS coupons (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  code               TEXT NOT NULL UNIQUE,
  description        TEXT NOT NULL DEFAULT '',
  type               TEXT NOT NULL DEFAULT 'percent',  -- percent | fixed | free_shipping
  value              REAL NOT NULL DEFAULT 0,
  min_subtotal       REAL NOT NULL DEFAULT 0,
  starts_at          TEXT,
  ends_at            TEXT,
  usage_limit        INTEGER NOT NULL DEFAULT 0,       -- 0 = sınırsız
  per_customer_limit INTEGER NOT NULL DEFAULT 0,
  used_count         INTEGER NOT NULL DEFAULT 0,
  is_active          INTEGER NOT NULL DEFAULT 1,
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS coupon_uses (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  coupon_id  INTEGER NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  order_id   INTEGER,
  email      TEXT NOT NULL DEFAULT '',
  amount     REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS shipping_methods (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL,
  description    TEXT NOT NULL DEFAULT '',
  price          REAL NOT NULL DEFAULT 0,
  free_threshold REAL NOT NULL DEFAULT 0,
  eta            TEXT NOT NULL DEFAULT '',
  is_active      INTEGER NOT NULL DEFAULT 1,
  position       INTEGER NOT NULL DEFAULT 0
);

/* ------------------------------- siparişler ------------------------------ */

CREATE TABLE IF NOT EXISTS orders (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  number          TEXT NOT NULL UNIQUE,
  customer_id     INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  email           TEXT NOT NULL,
  name            TEXT NOT NULL,
  phone           TEXT NOT NULL DEFAULT '',

  ship_address    TEXT NOT NULL DEFAULT '',
  ship_district   TEXT NOT NULL DEFAULT '',
  ship_city       TEXT NOT NULL DEFAULT '',
  ship_zip        TEXT NOT NULL DEFAULT '',

  bill_same       INTEGER NOT NULL DEFAULT 1,
  bill_name       TEXT NOT NULL DEFAULT '',
  bill_address    TEXT NOT NULL DEFAULT '',
  bill_district   TEXT NOT NULL DEFAULT '',
  bill_city       TEXT NOT NULL DEFAULT '',
  bill_zip        TEXT NOT NULL DEFAULT '',

  invoice_type    TEXT NOT NULL DEFAULT 'bireysel',  -- bireysel | kurumsal
  tc_no           TEXT NOT NULL DEFAULT '',
  company         TEXT NOT NULL DEFAULT '',
  tax_office      TEXT NOT NULL DEFAULT '',
  tax_no          TEXT NOT NULL DEFAULT '',

  note            TEXT NOT NULL DEFAULT '',
  subtotal        REAL NOT NULL DEFAULT 0,
  discount        REAL NOT NULL DEFAULT 0,
  coupon_code     TEXT NOT NULL DEFAULT '',
  shipping        REAL NOT NULL DEFAULT 0,
  shipping_method TEXT NOT NULL DEFAULT '',
  total           REAL NOT NULL DEFAULT 0,

  status          TEXT NOT NULL DEFAULT 'pending',
  payment_status  TEXT NOT NULL DEFAULT 'unpaid',    -- unpaid | paid | failed | refunded
  payment_method  TEXT NOT NULL DEFAULT 'havale',
  payment_ref     TEXT NOT NULL DEFAULT '',
  tracking_no     TEXT NOT NULL DEFAULT '',
  carrier         TEXT NOT NULL DEFAULT '',

  kvkk_accepted   INTEGER NOT NULL DEFAULT 0,
  terms_accepted  INTEGER NOT NULL DEFAULT 0,
  ip              TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER,
  variant_id INTEGER,
  slug       TEXT NOT NULL DEFAULT '',
  title      TEXT NOT NULL,
  color      TEXT NOT NULL DEFAULT '',
  size       TEXT NOT NULL DEFAULT '',
  sku        TEXT NOT NULL DEFAULT '',
  image      TEXT NOT NULL DEFAULT '',
  price      REAL NOT NULL DEFAULT 0,
  qty        INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS order_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  type       TEXT NOT NULL DEFAULT 'note',   -- status | note | payment | shipping
  message    TEXT NOT NULL DEFAULT '',
  actor      TEXT NOT NULL DEFAULT 'sistem',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider   TEXT NOT NULL DEFAULT 'test',
  status     TEXT NOT NULL DEFAULT 'pending',
  amount     REAL NOT NULL DEFAULT 0,
  reference  TEXT NOT NULL DEFAULT '',
  payload    TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

/* -------------------------------- içerik --------------------------------- */

CREATE TABLE IF NOT EXISTS pages (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  slug            TEXT NOT NULL UNIQUE,
  title           TEXT NOT NULL,
  body            TEXT NOT NULL DEFAULT '',
  seo_title       TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  position        INTEGER NOT NULL DEFAULT 0,
  in_footer       INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS home_sections (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  type      TEXT NOT NULL,                  -- hero | shelf | tiles | banner | marquee | editorial | usp
  title     TEXT NOT NULL DEFAULT '',
  subtitle  TEXT NOT NULL DEFAULT '',
  config    TEXT NOT NULL DEFAULT '{}',     -- JSON
  position  INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS media (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  url        TEXT NOT NULL UNIQUE,
  filename   TEXT NOT NULL DEFAULT '',
  alt        TEXT NOT NULL DEFAULT '',
  size       INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS subscribers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  email      TEXT NOT NULL UNIQUE,
  source     TEXT NOT NULL DEFAULT 'footer',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS email_outbox (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  to_email   TEXT NOT NULL,
  subject    TEXT NOT NULL DEFAULT '',
  body       TEXT NOT NULL DEFAULT '',
  template   TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'queued',  -- queued | sent | failed
  error      TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  sent_at    TEXT
);

CREATE TABLE IF NOT EXISTS admin_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id   INTEGER,
  actor      TEXT NOT NULL DEFAULT '',
  action     TEXT NOT NULL DEFAULT '',
  entity     TEXT NOT NULL DEFAULT '',
  entity_id  INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,
  data       TEXT NOT NULL DEFAULT '{}',
  expires    INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

/* -------------------------------- indeksler ------------------------------ */

CREATE INDEX IF NOT EXISTS idx_products_collection ON products(collection_id);
CREATE INDEX IF NOT EXISTS idx_products_active     ON products(is_active, position);
CREATE INDEX IF NOT EXISTS idx_images_product      ON product_images(product_id, position);
CREATE INDEX IF NOT EXISTS idx_variants_product    ON variants(product_id, position);
CREATE INDEX IF NOT EXISTS idx_items_order         ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_events_order        ON order_events(order_id, id);
CREATE INDEX IF NOT EXISTS idx_orders_created      ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status       ON orders(status);
CREATE INDEX IF NOT EXISTS idx_reviews_product     ON reviews(product_id, status);
CREATE INDEX IF NOT EXISTS idx_wishlist_owner      ON wishlists(owner_key);
CREATE INDEX IF NOT EXISTS idx_stock_variant       ON stock_movements(variant_id, id DESC);
`);

/* ---------------------- eski kurulumlar için ek sütunlar ------------------ */

function addColumnIfMissing(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.length) return;
  if (columns.some((c) => c.name === column)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

for (const [table, column, definition] of [
  ['products', 'color_hex', "TEXT NOT NULL DEFAULT ''"],
  ['products', 'care', "TEXT NOT NULL DEFAULT ''"],
  ['products', 'tags', "TEXT NOT NULL DEFAULT ''"],
  ['products', 'is_featured', 'INTEGER NOT NULL DEFAULT 0'],
  ['products', 'rating_avg', 'REAL NOT NULL DEFAULT 0'],
  ['products', 'rating_count', 'INTEGER NOT NULL DEFAULT 0'],
  ['products', 'view_count', 'INTEGER NOT NULL DEFAULT 0'],
  ['products', 'seo_title', "TEXT NOT NULL DEFAULT ''"],
  ['products', 'seo_description', "TEXT NOT NULL DEFAULT ''"],
  ['products', 'cost', 'REAL NOT NULL DEFAULT 0'],
  ['product_images', 'url_lg', "TEXT NOT NULL DEFAULT ''"],
  ['product_images', 'alt', "TEXT NOT NULL DEFAULT ''"],
  ['variants', 'barcode', "TEXT NOT NULL DEFAULT ''"],
  ['collections', 'banner_image', "TEXT NOT NULL DEFAULT ''"],
  ['collections', 'seo_title', "TEXT NOT NULL DEFAULT ''"],
  ['collections', 'seo_description', "TEXT NOT NULL DEFAULT ''"],
  ['admins', 'role', "TEXT NOT NULL DEFAULT 'owner'"],
  ['admins', 'last_login', 'TEXT'],
  ['customers', 'accepts_marketing', 'INTEGER NOT NULL DEFAULT 0'],
  ['customers', 'note', "TEXT NOT NULL DEFAULT ''"],
  ['customers', 'last_login', 'TEXT'],
  ['pages', 'seo_title', "TEXT NOT NULL DEFAULT ''"],
  ['pages', 'seo_description', "TEXT NOT NULL DEFAULT ''"],
  ['subscribers', 'source', "TEXT NOT NULL DEFAULT 'footer'"],
]) {
  try {
    addColumnIfMissing(table, column, definition);
  } catch {
    /* tablo henüz yoksa sorun değil */
  }
}

/* ------------------------------- ayarlar --------------------------------- */

const selSetting = db.prepare('SELECT value FROM settings WHERE key = ?');
const upSetting = db.prepare(
  'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
);

export const DEFAULT_SETTINGS = {
  /* marka */
  site_name: 'OLUR STUDIO',
  site_domain: 'olurstudio.com',
  site_url: 'http://localhost:3000',
  logo_text: 'olur',
  logo_suffix: 'studio',
  /* Logo görselleri — boşsa public/img/brand altındaki varsayılanlar kullanılır */
  logo_image: '',
  logo_image_light: '',
  logo_lockup_light: '',
  logo_footer: '',
  tagline:
    'Her gardırobun temelini oluşturan yüksek kaliteli, çok yönlü ve şık parçalar sunmak. Moda ile işlevsellik arasındaki boşluğu kapatıyor, müşterilerimizin kendi mükemmel görünümünü kolaylıkla, konforla ve güvenle kurmasını sağlıyoruz.',

  /* üst çubuk */
  announcement: 'TÜRKİYE İÇİ 2.500 TL ÜZERİ KARGO ÜCRETSİZ · 14 GÜN KOŞULSUZ İADE',
  announcement_active: '1',

  /* içerik metinleri */
  quote_text: 'Gerçek stil daha fazlasına sahip olmak değil—doğru olana sahip olmaktır.',
  newsletter_title: 'Abone ol',
  newsletter_text:
    'E-posta bültenimize abone olarak size özel fırsatlardan yararlanın, yeni koleksiyonlara önceden erişim sağlayın.',

  /* ticaret */
  currency_suffix: 'TL',
  currency_code: 'TRY',
  shipping_fee: '149',
  free_shipping_threshold: '2500',
  cod_fee: '49',
  tax_rate: '10',
  low_stock_threshold: '3',
  reviews_enabled: '1',
  reviews_auto_approve: '0',
  wishlist_enabled: '1',

  /* ürün sekmeleri */
  shipping_info:
    'Siparişleriniz 1-3 iş günü içerisinde kargoya verilir. Kargo takip numaranız e-posta ile tarafınıza iletilir. 2.500 TL ve üzeri siparişlerde kargo ücretsizdir.',
  return_info:
    'Ürünü teslim aldığınız tarihten itibaren 14 gün içinde iade talebi oluşturabilirsiniz. Ürünün kullanılmamış ve etiketlerinin sökülmemiş olması gerekir.',
  care_info:
    "Maksimum 30°C'de ters yüz ederek yıkayınız. Çamaşır suyu kullanmayınız. Kuru temizlemeye vermeyiniz. Düşük ısıda ütüleyiniz.",

  /* iletişim */
  contact_email: 'info@olurstudio.com',
  contact_phone: '+90 212 000 00 00',
  contact_address: 'Nispetiye Cd. No:12, Beşiktaş / İstanbul',
  company_legal_name: 'OLUR STUDIO Tekstil ve Tasarım A.Ş.',
  company_tax_office: 'Beşiktaş',
  company_tax_no: '0000000000',
  company_mersis: '0000000000000000',
  instagram: 'https://instagram.com/olurstudio',
  tiktok: '',
  pinterest: '',
  whatsapp: '',

  /* banka */
  bank_name: 'Örnek Bankası',
  bank_account_name: 'OLUR STUDIO Tekstil ve Tasarım A.Ş.',
  bank_iban: 'TR00 0000 0000 0000 0000 0000 00',

  /* ödeme */
  payment_provider: 'test', // test | iyzico | paytr
  payment_test_mode: '1',
  iyzico_api_key: '',
  iyzico_secret_key: '',
  iyzico_base_url: 'https://sandbox-api.iyzipay.com',
  paytr_merchant_id: '',
  paytr_merchant_key: '',
  paytr_merchant_salt: '',
  enable_card_payment: '1',
  enable_bank_transfer: '1',
  enable_cod: '1',

  /* e-posta */
  smtp_host: '',
  smtp_port: '587',
  smtp_user: '',
  smtp_pass: '',
  smtp_from: 'OLUR STUDIO <info@olurstudio.com>',
  smtp_secure: '0',

  /* seo */
  seo_title_suffix: 'OLUR STUDIO®',
  seo_default_image: '/img/photos/hero-1.jpg',
  google_analytics_id: '',
  meta_pixel_id: '',

  /* çerez bildirimi */
  cookie_notice_active: '1',
  cookie_notice_text:
    'Deneyiminizi iyileştirmek için çerezler kullanıyoruz. Detaylar için Gizlilik Politikamızı inceleyebilirsiniz.',
};

export function getSetting(key, fallback = '') {
  const row = selSetting.get(key);
  if (row) return row.value;
  return DEFAULT_SETTINGS[key] ?? fallback;
}

export function allSettings() {
  const out = { ...DEFAULT_SETTINGS };
  for (const row of db.prepare('SELECT key, value FROM settings').all()) {
    out[row.key] = row.value;
  }
  return out;
}

export function setSetting(key, value) {
  upSetting.run(String(key), String(value ?? ''));
}

export function logAdmin({ adminId = null, actor = '', action, entity = '', entityId = null }) {
  db.prepare('INSERT INTO admin_log (admin_id, actor, action, entity, entity_id) VALUES (?, ?, ?, ?, ?)').run(
    adminId,
    actor,
    action,
    entity,
    entityId
  );
}

export default db;
