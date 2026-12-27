#!/usr/bin/env node
/**
 * Ücretsiz, ticari kullanıma açık (Pexels Lisansı) moda fotoğraflarını indirir
 * ve public/img/photos/manifest.json dosyasını üretir.
 *
 * Kaynak: Pexels (https://www.pexels.com) — Pexels Lisansı, atıf zorunlu değildir,
 * ücretsiz ve ticari kullanıma açıktır. https://www.pexels.com/license/
 *
 * Kullanım:
 *   node scripts/fetch-images.mjs            # eksik dosyaları indirir
 *   node scripts/fetch-images.mjs --force    # var olanları da yeniden indirir
 *
 * Bağımlılık yok: sadece global fetch + node:fs kullanılır.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'img', 'photos');
const MIN_BYTES = 30 * 1024;

const FORCE = process.argv.includes('--force');

/**
 * Her görsel: Pexels fotoğraf ID'si, hedef dosya adı, indirme genişliği,
 * manifest kategorisi ve atıf bilgisi.
 *
 * pageSlug, https://www.pexels.com/photo/<pageSlug>/ adresindeki tam slug'dır
 * (sonunda ID de dahil), böylece kaynak sayfası doğru oluşturulur.
 */
const IMAGES = [
  // --- hero (3) — geniş, sinematik, sıcak/kahve tonlu ---
  { file: 'hero-1.jpg', id: 9823824, width: 1920, category: 'hero', pageSlug: 'a-pretty-woman-in-brown-coat-posing-9823824', photographer: 'Daniel Ursache' },
  { file: 'hero-2.jpg', id: 36624483, width: 1920, category: 'hero', pageSlug: 'fashion-portrait-of-woman-in-sand-environment-36624483', photographer: 'Alina Zhabynska' },
  { file: 'hero-3.jpg', id: 33343523, width: 1920, category: 'hero', pageSlug: 'stylish-woman-in-beige-trench-coat-outdoors-33343523', photographer: 'Ress Vialy Mass' },

  // --- collections (4) — koleksiyon kapakları ---
  { file: 'collection-bodysuits.jpg', id: 14137819, width: 1000, category: 'collections', collectionSlug: 'bodysuits', pageSlug: 'standing-woman-wearing-grey-bodysuit-14137819', photographer: 'Andrea Musto' },
  { file: 'collection-tops.jpg', id: 6694760, width: 1000, category: 'collections', collectionSlug: 'tops', pageSlug: 'close-up-shot-of-a-person-wearing-beige-long-sleeves-6694760', photographer: 'cottonbro studio' },
  { file: 'collection-tanks-tees.jpg', id: 6809854, width: 1000, category: 'collections', collectionSlug: 'tanks-tees', pageSlug: 'woman-in-black-tank-top-6809854', photographer: 'cottonbro studio' },
  { file: 'collection-knitwear.jpg', id: 5475173, width: 1000, category: 'collections', collectionSlug: 'knitwear', pageSlug: 'close-up-shot-of-knitted-sweaters-on-white-surface-5475173', photographer: 'Tijana Drndarski' },

  // --- editorial (2) ---
  { file: 'editorial-1.jpg', id: 29657592, width: 1400, category: 'editorial', pageSlug: 'elegant-fashion-portrait-of-woman-in-stylish-attire-29657592', photographer: 'Jonatan Galvis' },
  { file: 'editorial-2.jpg', id: 19222080, width: 1400, category: 'editorial', pageSlug: 'fashionable-woman-posing-in-a-studio-19222080', photographer: 'Ogutomacedo' },

  // --- banner (1) — geniş pankart ---
  { file: 'banner-1.jpg', id: 9904207, width: 1920, category: 'banner', pageSlug: 'female-models-standing-back-to-back-9904207', photographer: 'cottonbro studio' },

  // --- lookbook (6) — dikey ---
  { file: 'look-1.jpg', id: 20620137, width: 1200, category: 'lookbook', pageSlug: 'woman-in-a-beige-dress-sitting-on-the-floor-20620137', photographer: 'Adelina Gridina' },
  { file: 'look-2.jpg', id: 31645049, width: 1200, category: 'lookbook', pageSlug: 'stylish-woman-posing-in-rustic-hat-and-outfit-31645049', photographer: 'Abdulkadir Muhammad Sani' },
  { file: 'look-3.jpg', id: 6592254, width: 1200, category: 'lookbook', pageSlug: 'women-standing-near-brown-background-while-posing-at-the-camera-6592254', photographer: 'Olia Danilevich' },
  { file: 'look-4.jpg', id: 24838994, width: 1200, category: 'lookbook', pageSlug: 'brunette-in-coat-reading-newspaper-24838994', photographer: 'Oz Art' },
  { file: 'look-5.jpg', id: 11718661, width: 1200, category: 'lookbook', pageSlug: 'woman-posing-in-nude-jacket-11718661', photographer: 'Mikhail Konetski' },
  { file: 'look-6.jpg', id: 8070398, width: 1200, category: 'lookbook', pageSlug: 'a-woman-in-a-khaki-outfit-sitting-on-the-floor-8070398', photographer: 'Julia Malushko' },

  // --- instagram (6) — kare ---
  { file: 'ig-1.jpg', id: 6727407, width: 800, category: 'instagram', pageSlug: 'a-woman-in-beige-coat-6727407', photographer: 'cottonbro studio' },
  { file: 'ig-2.jpg', id: 13436548, width: 800, category: 'instagram', pageSlug: 'woman-posing-on-chair-in-black-and-white-13436548', photographer: 'Mikhail Konetski' },
  { file: 'ig-3.jpg', id: 18516741, width: 800, category: 'instagram', pageSlug: 'blonde-woman-posing-in-black-outfit-18516741', photographer: 'Konrads Photo' },
  { file: 'ig-4.jpg', id: 20488094, width: 800, category: 'instagram', pageSlug: 'woman-sitting-in-a-chair-20488094', photographer: 'Michael Koneckiy' },
  { file: 'ig-5.jpg', id: 15823689, width: 800, category: 'instagram', pageSlug: 'woman-in-white-dress-15823689', photographer: 'Oluwakoreimage' },
  { file: 'ig-6.jpg', id: 34484103, width: 800, category: 'instagram', pageSlug: 'elegant-portrait-of-fashionable-woman-with-stylish-earrings-34484103', photographer: 'Pexels' },

  // --- products (12) — dikey 3:4, aynı fotoğrafçı/stüdyo serisi (görsel bütünlük için) ---
  { file: 'p-01.jpg', id: 14137821, width: 1200, category: 'products', pageSlug: 'woman-in-gray-bodysuit-dancing-14137821', photographer: 'Andrea Musto' },
  { file: 'p-02.jpg', id: 14137832, width: 1200, category: 'products', pageSlug: 'woman-in-gray-bodysuit-14137832', photographer: 'Andrea Musto' },
  { file: 'p-03.jpg', id: 14137833, width: 1200, category: 'products', pageSlug: 'woman-in-gray-bodysuit-posing-14137833', photographer: 'Andrea Musto' },
  { file: 'p-04.jpg', id: 14451079, width: 1200, category: 'products', pageSlug: 'young-woman-in-a-bodysuit-posing-in-studio-14451079', photographer: 'Andrea Musto' },
  { file: 'p-05.jpg', id: 14451078, width: 1200, category: 'products', pageSlug: 'young-woman-in-a-bodysuit-posing-in-studio-14451078', photographer: 'Andrea Musto' },
  { file: 'p-06.jpg', id: 14463786, width: 1200, category: 'products', pageSlug: 'woman-in-bodysuit-posing-in-studio-14463786', photographer: 'Andrea Musto' },
  { file: 'p-07.jpg', id: 14137820, width: 1200, category: 'products', pageSlug: 'beautiful-woman-posing-in-studio-14137820', photographer: 'Andrea Musto' },
  { file: 'p-08.jpg', id: 7479880, width: 1200, category: 'products', pageSlug: 'smiling-slim-female-model-resting-on-floor-in-light-studio-7479880', photographer: 'Angela Roma' },
  { file: 'p-09.jpg', id: 6856000, width: 1200, category: 'products', pageSlug: 'lady-in-jacket-and-bodysuit-on-white-background-in-studio-6856000', photographer: 'Pexels' },
  { file: 'p-10.jpg', id: 8181228, width: 1200, category: 'products', pageSlug: 'woman-in-black-bodysuit-sitting-on-a-chair-8181228', photographer: 'Heitor Verdi Fotos' },
  { file: 'p-11.jpg', id: 9167195, width: 1200, category: 'products', pageSlug: 'top-view-of-a-woman-in-a-nude-bodysuit-9167195', photographer: 'Darina Belonogova' },
  { file: 'p-12.jpg', id: 10837482, width: 1200, category: 'products', pageSlug: 'woman-holding-her-black-bodysuit-10837482', photographer: 'Ilyasick Photo' },
];

function downloadUrl(id, width) {
  return `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${width}`;
}

function pageUrl(pageSlug) {
  return `https://www.pexels.com/photo/${pageSlug}/`;
}

async function downloadOne(item) {
  const dest = path.join(OUT_DIR, item.file);

  if (fs.existsSync(dest) && !FORCE) {
    const size = fs.statSync(dest).size;
    if (size > MIN_BYTES) {
      console.log(`[atla]   ${item.file} (zaten var, ${(size / 1024).toFixed(0)} KB)`);
      return { ok: true, skipped: true, size };
    }
  }

  const url = downloadUrl(item.id, item.width);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; OlurStudioImageFetcher/1.0)' },
    });
    if (!res.ok) {
      console.warn(`[hata]   ${item.file} — HTTP ${res.status}`);
      return { ok: false };
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength < MIN_BYTES) {
      console.warn(`[hata]   ${item.file} — dosya çok küçük (${buf.byteLength} B), atlanıyor`);
      return { ok: false };
    }
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(dest, buf);
    console.log(`[indi]   ${item.file} (${(buf.byteLength / 1024).toFixed(0)} KB)`);
    return { ok: true, skipped: false, size: buf.byteLength };
  } catch (err) {
    console.warn(`[hata]   ${item.file} — ${err.message}`);
    return { ok: false };
  }
}

function buildManifest(results) {
  const manifest = { credits: [] };
  const byCategory = { hero: [], editorial: [], banner: [], lookbook: [], instagram: [], products: [] };
  const collections = {};

  for (const item of IMAGES) {
    const result = results.get(item.file);
    if (!result || !result.ok) continue;

    const publicPath = `/img/photos/${item.file}`;

    if (item.category === 'collections') {
      collections[item.collectionSlug] = publicPath;
    } else if (byCategory[item.category]) {
      byCategory[item.category].push(publicPath);
    }

    manifest.credits.push({
      file: item.file,
      source: 'Pexels',
      page: pageUrl(item.pageSlug),
      photographer: item.photographer,
      license: 'Pexels License',
    });
  }

  if (byCategory.hero.length) manifest.hero = byCategory.hero;
  if (Object.keys(collections).length) manifest.collections = collections;
  if (byCategory.editorial.length) manifest.editorial = byCategory.editorial;
  if (byCategory.banner.length) manifest.banner = byCategory.banner;
  if (byCategory.lookbook.length) manifest.lookbook = byCategory.lookbook;
  if (byCategory.instagram.length) manifest.instagram = byCategory.instagram;
  if (byCategory.products.length) manifest.products = byCategory.products;

  return manifest;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  console.log(`Hedef klasör: ${OUT_DIR}`);
  console.log(`Toplam görsel: ${IMAGES.length}${FORCE ? ' (--force: hepsi yeniden indirilecek)' : ''}\n`);

  const results = new Map();
  let okCount = 0;
  let failCount = 0;
  let totalBytes = 0;

  for (const item of IMAGES) {
    const result = await downloadOne(item);
    results.set(item.file, result);
    if (result.ok) {
      okCount++;
      totalBytes += result.size || 0;
    } else {
      failCount++;
    }
  }

  const manifest = buildManifest(results);
  const manifestPath = path.join(OUT_DIR, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

  console.log('\n--- Özet ---');
  console.log(`Başarılı: ${okCount}/${IMAGES.length}`);
  if (failCount) console.log(`Başarısız: ${failCount}`);
  console.log(`Toplam boyut: ${(totalBytes / 1024 / 1024).toFixed(2)} MB (bu çalıştırmada indirilenler)`);
  console.log(`Manifest yazıldı: ${manifestPath}`);

  const missingCategories = ['hero', 'collections', 'editorial', 'banner', 'lookbook', 'instagram', 'products'].filter(
    (k) => !(k in manifest)
  );
  if (missingCategories.length) {
    console.log(`Eksik kategoriler (SVG yer tutucuya düşecek): ${missingCategories.join(', ')}`);
  } else {
    console.log('Tüm kategoriler dolu.');
  }
}

main();
