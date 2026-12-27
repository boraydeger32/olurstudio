import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { UPLOAD_DIR } from './paths.js';

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED = {
  'image/jpeg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
};

const MAX_FILE = 8 * 1024 * 1024; // 8 MB

/**
 * Yüklenen dosyayı public/uploads altına kaydeder.
 * @returns {string|null} Site içi yol (/uploads/...) veya null
 */
export function saveUpload(file) {
  if (!file || !file.data || file.data.length === 0) return null;
  if (file.data.length > MAX_FILE) return null;

  const type = String(file.contentType || '').split(';')[0].trim().toLowerCase();
  let ext = ALLOWED[type];
  if (!ext) {
    const guess = path.extname(String(file.filename || '')).toLowerCase();
    if (!Object.values(ALLOWED).includes(guess)) return null;
    ext = guess;
  }

  const name = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), file.data);
  return `/uploads/${name}`;
}

/** Birden fazla dosyayı kaydeder. */
export function saveUploads(files) {
  if (!files) return [];
  return [].concat(files).map(saveUpload).filter(Boolean);
}

/** Yüklenmiş bir görseli diskten siler (yalnızca /uploads altındakiler). */
export function deleteUpload(url) {
  if (!url || !url.startsWith('/uploads/')) return;
  const name = path.basename(url);
  const target = path.join(UPLOAD_DIR, name);
  if (path.dirname(target) !== UPLOAD_DIR) return;
  fs.rm(target, { force: true }, () => {});
}
