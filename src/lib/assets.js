import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { PUBLIC_DIR } from './paths.js';

/**
 * Basit varlık paketleyici.
 *
 * CSS ve JS dosyaları parçalara bölünmüştür; her parça ayrı bir dosyadır ve
 * dosya adının başındaki sayı yükleme sırasını belirler (00-, 10-, 20- …).
 * Bu modül parçaları tek bir yanıtta birleştirir, böylece tarayıcı yine tek
 * istek yapar ama kaynak kodu modüler kalır.
 */

const BUNDLES = {
  '/css/site.css': { dir: path.join(PUBLIC_DIR, 'css', 'parts'), type: 'text/css; charset=utf-8' },
  '/css/admin.css': { dir: path.join(PUBLIC_DIR, 'css', 'admin-parts'), type: 'text/css; charset=utf-8' },
  '/js/site.js': { dir: path.join(PUBLIC_DIR, 'js', 'parts'), type: 'text/javascript; charset=utf-8' },
  '/js/admin.js': { dir: path.join(PUBLIC_DIR, 'js', 'admin-parts'), type: 'text/javascript; charset=utf-8' },
};

const cache = new Map();

function readParts(dir) {
  let names;
  try {
    names = fs.readdirSync(dir).filter((n) => /\.(css|js)$/.test(n) && !n.startsWith('.'));
  } catch {
    return { body: '', stamp: '0' };
  }
  names.sort();

  const pieces = [];
  const stamps = [];
  for (const name of names) {
    const file = path.join(dir, name);
    const stat = fs.statSync(file);
    stamps.push(`${name}:${stat.mtimeMs}:${stat.size}`);
    pieces.push(`/* ---- ${name} ---- */\n${fs.readFileSync(file, 'utf8')}`);
  }
  return { body: pieces.join('\n\n'), stamp: crypto.createHash('sha1').update(stamps.join('|')).digest('hex') };
}

export function isBundle(pathname) {
  return Object.hasOwn(BUNDLES, pathname);
}

/** Paketlenmiş varlığı yanıtlar. */
export function serveBundle(req, res, pathname) {
  const bundle = BUNDLES[pathname];
  if (!bundle) return false;

  const { body, stamp } = readParts(bundle.dir);
  const previous = cache.get(pathname);
  if (!previous || previous.stamp !== stamp) cache.set(pathname, { body, stamp });

  const etag = `W/"${stamp}"`;
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304).end();
    return true;
  }

  res.writeHead(200, {
    'Content-Type': bundle.type,
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'public, max-age=0, must-revalidate',
    ETag: etag,
  });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}

/** Şablonlarda cache-busting için kullanılacak sürüm damgası. */
export function assetVersion(pathname) {
  const bundle = BUNDLES[pathname];
  if (!bundle) return '1';
  return readParts(bundle.dir).stamp.slice(0, 10);
}
