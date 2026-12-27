import { toString } from './html.js';

export function parseCookies(req) {
  const header = req.headers.cookie;
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function serializeCookie(name, value, opts = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${opts.path ?? '/'}`);
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(opts.maxAge)}`);
  if (opts.httpOnly !== false) parts.push('HttpOnly');
  parts.push(`SameSite=${opts.sameSite ?? 'Lax'}`);
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

export function setCookie(res, name, value, opts) {
  const prev = res.getHeader('Set-Cookie');
  const cookie = serializeCookie(name, value, opts);
  if (!prev) res.setHeader('Set-Cookie', [cookie]);
  else res.setHeader('Set-Cookie', [].concat(prev, cookie));
}

export function clearCookie(res, name) {
  setCookie(res, name, '', { maxAge: 0 });
}

const MAX_BODY = 12 * 1024 * 1024; // 12 MB

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Gövde çok büyük'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseContentDisposition(line) {
  const out = {};
  for (const m of line.matchAll(/(\w+)="([^"]*)"/g)) out[m[1]] = m[2];
  return out;
}

/** multipart/form-data gövdesini ayrıştırır. */
function parseMultipart(buffer, boundary) {
  const fields = {};
  const files = {};
  const delimiter = Buffer.from(`--${boundary}`);
  let start = buffer.indexOf(delimiter);
  if (start < 0) return { fields, files };
  start += delimiter.length;

  while (start < buffer.length) {
    if (buffer[start] === 45 && buffer[start + 1] === 45) break; // "--" => son
    // satır sonunu atla
    if (buffer[start] === 13 && buffer[start + 1] === 10) start += 2;

    const headerEnd = buffer.indexOf('\r\n\r\n', start, 'utf8');
    if (headerEnd < 0) break;
    const headerText = buffer.toString('utf8', start, headerEnd);
    const bodyStart = headerEnd + 4;
    let bodyEnd = buffer.indexOf(delimiter, bodyStart);
    if (bodyEnd < 0) bodyEnd = buffer.length;
    let contentEnd = bodyEnd;
    if (buffer[contentEnd - 2] === 13 && buffer[contentEnd - 1] === 10) contentEnd -= 2;

    let name = '';
    let filename = '';
    let contentType = 'application/octet-stream';
    for (const line of headerText.split('\r\n')) {
      const lower = line.toLowerCase();
      if (lower.startsWith('content-disposition:')) {
        const info = parseContentDisposition(line);
        name = info.name || '';
        filename = info.filename || '';
      } else if (lower.startsWith('content-type:')) {
        contentType = line.slice(line.indexOf(':') + 1).trim();
      }
    }

    if (name) {
      if (filename) {
        const data = buffer.subarray(bodyStart, contentEnd);
        if (data.length > 0) {
          (files[name] ||= []).push({ filename, contentType, data });
        }
      } else {
        const value = buffer.toString('utf8', bodyStart, contentEnd);
        if (name in fields) {
          fields[name] = [].concat(fields[name], value);
        } else {
          fields[name] = value;
        }
      }
    }
    start = bodyEnd + delimiter.length;
  }
  return { fields, files };
}

/** İstek gövdesini ayrıştırıp { fields, files } döndürür. */
export async function parseBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return { fields: {}, files: {} };
  const type = String(req.headers['content-type'] || '');
  const buffer = await readRawBody(req);

  if (type.includes('multipart/form-data')) {
    const match = type.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    const boundary = (match?.[1] || match?.[2] || '').trim();
    if (!boundary) return { fields: {}, files: {} };
    return parseMultipart(buffer, boundary);
  }

  if (type.includes('application/json')) {
    try {
      return { fields: JSON.parse(buffer.toString('utf8') || '{}'), files: {} };
    } catch {
      return { fields: {}, files: {} };
    }
  }

  const params = new URLSearchParams(buffer.toString('utf8'));
  const fields = {};
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    fields[key] = values.length > 1 ? values : values[0];
  }
  return { fields, files: {} };
}

export function sendHtml(res, body, status = 200, headers = {}) {
  const out = toString(body);
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(out),
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(out);
}

export function sendJson(res, data, status = 200) {
  const out = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(out),
  });
  res.end(out);
}

export function redirect(res, location, status = 302) {
  res.writeHead(status, { Location: location });
  res.end();
}

/** Form alanını güvenli string'e çevirir. */
export function str(value, fallback = '') {
  if (Array.isArray(value)) value = value[0];
  if (value === undefined || value === null) return fallback;
  return String(value).trim();
}

export function num(value, fallback = 0) {
  const raw = str(value);
  if (raw === '') return fallback;
  const n = Number(raw.replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}

export function bool(value) {
  const v = str(value).toLowerCase();
  return v === '1' || v === 'on' || v === 'true' || v === 'yes';
}
