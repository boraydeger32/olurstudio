import crypto from 'node:crypto';
import { db } from '../db.js';
import { parseCookies, setCookie } from './http.js';

const SESSION_COOKIE = 'os_sid';
const SESSION_TTL = 60 * 60 * 24 * 30; // 30 gün

/* ------------------------------- parola ------------------------------- */

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, stored) {
  if (!stored) return false;
  const [scheme, salt, hash] = String(stored).split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  const a = Buffer.from(derived, 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ------------------------------ oturumlar ----------------------------- */

const selSession = db.prepare('SELECT data, expires FROM sessions WHERE id = ?');
const insSession = db.prepare('INSERT INTO sessions (id, data, expires) VALUES (?, ?, ?)');
const updSession = db.prepare('UPDATE sessions SET data = ?, expires = ? WHERE id = ?');
const delSession = db.prepare('DELETE FROM sessions WHERE id = ?');

export function cleanupSessions() {
  db.prepare('DELETE FROM sessions WHERE expires < ?').run(Math.floor(Date.now() / 1000));
}

/**
 * İsteğe oturum bağlar. `req.session` okunup değiştirilebilir;
 * `session.save()` çağrısı veritabanına yazar.
 */
export function attachSession(req, res) {
  const cookies = parseCookies(req);
  let id = cookies[SESSION_COOKIE];
  let data = {};
  let isNew = true;

  if (id) {
    const row = selSession.get(id);
    if (row && row.expires > Math.floor(Date.now() / 1000)) {
      try {
        data = JSON.parse(row.data);
      } catch {
        data = {};
      }
      isNew = false;
    }
  }

  if (isNew) {
    id = crypto.randomBytes(24).toString('hex');
  }

  const session = {
    id,
    data,
    get(key, fallback = undefined) {
      return key in data ? data[key] : fallback;
    },
    set(key, value) {
      data[key] = value;
      session.save();
    },
    unset(key) {
      delete data[key];
      session.save();
    },
    /** Tek kullanımlık mesaj yazar. */
    flash(message, type = 'success') {
      data.flash = { message, type };
      session.save();
    },
    takeFlash() {
      const f = data.flash;
      if (f) {
        delete data.flash;
        session.save();
      }
      return f || null;
    },
    save() {
      const expires = Math.floor(Date.now() / 1000) + SESSION_TTL;
      const payload = JSON.stringify(data);
      if (isNew) {
        insSession.run(id, payload, expires);
        isNew = false;
      } else {
        const changed = updSession.run(payload, expires, id);
        if (changed.changes === 0) insSession.run(id, payload, expires);
      }
      setCookie(res, SESSION_COOKIE, id, { maxAge: SESSION_TTL });
    },
    destroy() {
      delSession.run(id);
      data = {};
      setCookie(res, SESSION_COOKIE, '', { maxAge: 0 });
    },
  };

  // Her istekte çerezi tazele (yeni oturumda kayıt save() ile oluşur)
  if (!isNew) setCookie(res, SESSION_COOKIE, id, { maxAge: SESSION_TTL });

  req.session = session;
  return session;
}

/* --------------------------------- CSRF -------------------------------- */

export function csrfToken(session) {
  let token = session.get('csrf');
  if (!token) {
    token = crypto.randomBytes(20).toString('hex');
    session.set('csrf', token);
  }
  return token;
}

export function checkCsrf(session, value) {
  const token = session.get('csrf');
  if (!token || !value) return false;
  const a = Buffer.from(String(token));
  const b = Buffer.from(String(value));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ------------------------------ kullanıcılar ---------------------------- */

export function currentAdmin(session) {
  const id = session.get('admin_id');
  if (!id) return null;
  return db.prepare('SELECT id, email, name FROM admins WHERE id = ?').get(id) || null;
}

export function currentCustomer(session) {
  const id = session.get('customer_id');
  if (!id) return null;
  return db.prepare('SELECT id, email, name, phone FROM customers WHERE id = ?').get(id) || null;
}
