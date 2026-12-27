/**
 * Marka logosu varyant üretici.
 *
 *   node scripts/build-logo.mjs
 *
 * Kaynak: assets/brand/olur-logo-source.png (düz zeminli, kare)
 * Çıktı : public/img/brand/*.png
 *
 * Yaptığı iş:
 *   1. ffmpeg ile ham RGBA piksellere açar (başka bağımlılık yok)
 *   2. Düz arka planı yumuşak kenarları koruyarak saydamlaştırır
 *   3. Sözcük markasını, tam kilidi ve "O" işaretini ayrı ayrı kırpar
 *   4. Koyu zeminlerde kullanmak için krem (açık) varyantını üretir
 *   5. ffmpeg ile tekrar PNG'ye yazar
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'assets', 'brand', 'olur-logo-source.png');
const OUT_DIR = path.join(ROOT, 'public', 'img', 'brand');
const TMP = path.join('/tmp', `olur-logo-${process.pid}`);

/** Koyu mürekkebin açık varyantta alacağı renk (krem). */
const LIGHT_INK = [255, 250, 250];
/** Kenar yumuşatma eşiği: bu farkın altındaki pikseller kısmi saydam olur. */
const EDGE = 58;

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

/* ----------------------------- ffmpeg köprüsü ---------------------------- */

function probeSize(file) {
  const out = execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', file,
  ]).toString().trim();
  const [width, height] = out.split('x').map(Number);
  return { width, height };
}

function toRaw(file) {
  const { width, height } = probeSize(file);
  const raw = path.join(TMP, 'in.raw');
  execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', raw, '-y']);
  return { data: fs.readFileSync(raw), width, height };
}

function toPng(image, file) {
  const raw = path.join(TMP, 'out.raw');
  fs.writeFileSync(raw, image.data);
  execFileSync('ffmpeg', [
    '-v', 'error', '-nostdin', '-f', 'rawvideo', '-pix_fmt', 'rgba',
    '-s', `${image.width}x${image.height}`, '-i', raw,
    '-frames:v', '1', file, '-y',
  ]);
}

/* ------------------------------ piksel işlemleri ------------------------- */

/**
 * Düz arka planı saydamlaştırır; kenarlarda kısmi alfa üretir.
 *
 * Mürekkep rengi, kenar piksellerinde ara tonlara kaymak yerine iki saf renge
 * (koyu ve kırmızı) sabitlenir. Böylece görsel yalnızca iki RGB değeri içerir
 * ve PNG sıkıştırması çok daha verimli çalışır; kenar yumuşaklığı alfa
 * kanalında korunur.
 */
function keyBackground(image, bg, inks) {
  const { data, width, height } = image;
  const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const diff = Math.max(Math.abs(r - bg[0]), Math.abs(g - bg[1]), Math.abs(b - bg[2]));
    const alpha = Math.min(1, diff / EDGE);
    if (alpha <= 0.02) continue; // tamamen arka plan → saydam
    const ink = r - Math.max(g, b) > 24 ? inks.red : inks.dark;
    out[i] = ink[0];
    out[i + 1] = ink[1];
    out[i + 2] = ink[2];
    out[i + 3] = Math.round(alpha * 255);
  }
  return { data: out, width, height };
}

/** Kaynaktaki baskın koyu ve kırmızı mürekkep renklerini ölçer. */
function sampleInks(image, bg) {
  const { data } = image;
  const dark = [0, 0, 0, 0];
  const red = [0, 0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const diff = Math.max(Math.abs(r - bg[0]), Math.abs(g - bg[1]), Math.abs(b - bg[2]));
    if (diff < 110) continue; // yalnızca dolu pikseller
    const target = r - Math.max(g, b) > 40 ? red : dark;
    target[0] += r;
    target[1] += g;
    target[2] += b;
    target[3]++;
  }
  const average = (acc, fallback) =>
    acc[3] > 0 ? [Math.round(acc[0] / acc[3]), Math.round(acc[1] / acc[3]), Math.round(acc[2] / acc[3])] : fallback;
  return { dark: average(dark, [26, 26, 26]), red: average(red, [214, 69, 58]) };
}

/** Görünür piksellerin sınırlayıcı kutusu. */
function bounds(image, { top = 0, bottom = image.height } = {}) {
  const { data, width } = image;
  let x0 = width;
  let y0 = bottom;
  let x1 = -1;
  let y1 = -1;
  for (let y = top; y < bottom; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Hiç mürekkep içermeyen yatay boşlukları bulur (blokları ayırmak için). */
function emptyRowRanges(image, minHeight) {
  const { data, width, height } = image;
  const ranges = [];
  let start = null;
  for (let y = 0; y < height; y++) {
    let ink = false;
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 12) {
        ink = true;
        break;
      }
    }
    if (!ink && start === null) start = y;
    if (ink && start !== null) {
      if (y - start >= minHeight) ranges.push([start, y]);
      start = null;
    }
  }
  if (start !== null && height - start >= minHeight) ranges.push([start, height]);
  return ranges;
}

function crop(image, box, pad = 0) {
  const x0 = Math.max(0, box.x - pad);
  const y0 = Math.max(0, box.y - pad);
  const x1 = Math.min(image.width, box.x + box.w + pad);
  const y1 = Math.min(image.height, box.y + box.h + pad);
  const width = x1 - x0;
  const height = y1 - y0;
  const out = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const from = ((y0 + y) * image.width + x0) * 4;
    image.data.copy(out, y * width * 4, from, from + width * 4);
  }
  return { data: out, width, height };
}

/** Kırmızı olmayan (koyu) mürekkebi verilen renge boyar. */
function recolorInk(image, ink) {
  const out = Buffer.from(image.data);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    const isRed = r > g + 40 && r > b + 40; // kırmızı nokta korunur
    if (isRed) continue;
    out[i] = ink[0];
    out[i + 1] = ink[1];
    out[i + 2] = ink[2];
  }
  return { data: out, width: image.width, height: image.height };
}

/** En-boy oranını koruyarak kutuyu kareye tamamlar. */
function squarePad(image, padRatio = 0.1) {
  const side = Math.round(Math.max(image.width, image.height) * (1 + padRatio * 2));
  const out = Buffer.alloc(side * side * 4);
  const offsetX = Math.round((side - image.width) / 2);
  const offsetY = Math.round((side - image.height) / 2);
  for (let y = 0; y < image.height; y++) {
    const from = y * image.width * 4;
    const to = ((offsetY + y) * side + offsetX) * 4;
    image.data.copy(out, to, from, from + image.width * 4);
  }
  return { data: out, width: side, height: side };
}

function scaleTo(file, target, { height = null, width = null }) {
  const filter = height ? `scale=-1:${height}:flags=lanczos` : `scale=${width}:-1:flags=lanczos`;
  // ffmpeg aynı dosyayı hem okuyup hem yazamaz; geçici dosya üzerinden gidilir
  const temp = path.join(TMP, `scale-${path.basename(target)}`);
  execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-i', file, '-vf', filter, temp, '-y']);
  fs.copyFileSync(temp, target);
  fs.rmSync(temp, { force: true });
}

/* --------------------------------- üretim -------------------------------- */

console.log('Kaynak okunuyor…');
const source = toRaw(SOURCE);
const bg = [source.data[0], source.data[1], source.data[2]];
console.log(`Arka plan rengi: rgb(${bg.join(', ')})`);

const inks = sampleInks(source, bg);
console.log(`Mürekkep: koyu rgb(${inks.dark.join(', ')}) · kırmızı rgb(${inks.red.join(', ')})`);
const keyed = keyBackground(source, bg, inks);
const full = bounds(keyed);
console.log(`Tüm içerik: ${full.w}×${full.h} @ ${full.x},${full.y}`);

// logo bloğu ile alt yazıları ayıran boşluğu bul
const gaps = emptyRowRanges(keyed, 24).filter((g) => g[0] > full.y + full.h * 0.3 && g[1] < full.y + full.h);
const splitAt = gaps.length ? gaps[0][0] : full.y + full.h;
const markBox = bounds(keyed, { top: full.y, bottom: splitAt });
console.log(`Sözcük markası: ${markBox.w}×${markBox.h} @ ${markBox.x},${markBox.y}`);

const mark = crop(keyed, markBox, 6);
const lockup = crop(keyed, full, 10);

// "O" işareti: sözcük markasının solundaki kare bölge
const oBox = { x: markBox.x, y: markBox.y, w: markBox.h, h: markBox.h };
const oMark = squarePad(crop(keyed, oBox, 0), 0.08);

const files = {
  'logo.png': mark,
  'logo-light.png': recolorInk(mark, LIGHT_INK),
  'logo-lockup.png': lockup,
  'logo-lockup-light.png': recolorInk(lockup, LIGHT_INK),
  'mark.png': oMark,
  'mark-light.png': recolorInk(oMark, LIGHT_INK),
};

for (const [name, image] of Object.entries(files)) {
  const target = path.join(OUT_DIR, name);
  toPng(image, target);
}

// yayın boyutlarına indir (retina için 2×'e yakın)
scaleTo(path.join(OUT_DIR, 'logo.png'), path.join(OUT_DIR, 'logo.png'), { height: 180 });
scaleTo(path.join(OUT_DIR, 'logo-light.png'), path.join(OUT_DIR, 'logo-light.png'), { height: 180 });
scaleTo(path.join(OUT_DIR, 'logo-lockup.png'), path.join(OUT_DIR, 'logo-lockup.png'), { height: 420 });
scaleTo(path.join(OUT_DIR, 'logo-lockup-light.png'), path.join(OUT_DIR, 'logo-lockup-light.png'), { height: 420 });
scaleTo(path.join(OUT_DIR, 'mark.png'), path.join(OUT_DIR, 'mark.png'), { width: 512 });
scaleTo(path.join(OUT_DIR, 'mark-light.png'), path.join(OUT_DIR, 'mark-light.png'), { width: 512 });

// favicon (küçük boy, koyu mürekkep)
scaleTo(path.join(OUT_DIR, 'mark.png'), path.join(ROOT, 'public', 'img', 'favicon-256.png'), { width: 256 });
scaleTo(path.join(OUT_DIR, 'mark.png'), path.join(ROOT, 'public', 'img', 'apple-touch-icon.png'), { width: 180 });

fs.rmSync(TMP, { recursive: true, force: true });

console.log('\nÜretilen dosyalar:');
for (const name of [...Object.keys(files), '../favicon-256.png', '../apple-touch-icon.png']) {
  const target = path.join(OUT_DIR, name);
  const { width, height } = probeSize(target);
  console.log(`  ${path.relative(ROOT, target).padEnd(42)} ${width}×${height}  ${(fs.statSync(target).size / 1024).toFixed(1)} KB`);
}
