/**
 * Bağımlılıksız SMTP istemcisi — yalnızca `node:net` ve `node:tls`.
 *
 * Destekler: düz bağlantı + STARTTLS (ör. 587), doğrudan (implicit) TLS (ör. 465),
 * AUTH LOGIN ve AUTH PLAIN, EHLO/MAIL FROM/RCPT TO/DATA/QUIT, multipart/alternative
 * (metin + html) MIME gövdesi, RFC 2047 ile UTF-8 Subject kodlaması, CRLF satır sonu,
 * nokta kaçışı (dot-stuffing) ve 76 karakterde satır sarma (998 sınırını aşmamak için).
 *
 * Tek dışa aktarım: sendSmtp(). Hiçbir durumda throw etmez — her zaman
 * { ok, response } ya da { ok:false, error } döndürür.
 */
import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';

const CRLF = '\r\n';
const DEFAULT_TIMEOUT_MS = 15000;

/* ------------------------------ yardımcılar ------------------------------ */

/** "Ad Soyad <mail@x.com>" → "mail@x.com" */
function parseAddress(addr) {
  const str = String(addr || '').trim();
  const m = str.match(/<([^>]+)>/);
  return (m ? m[1] : str).trim();
}

function splitAddresses(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  return String(value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** RFC 2047 ile Subject/başlık kodlaması; 7-bit ASCII ise olduğu gibi döner. */
export function encodeHeaderWord(value) {
  const str = String(value ?? '');
  if (/^[\x00-\x7f]*$/.test(str)) return str;
  const chunks = [];
  let current = '';
  let currentBytes = 0;
  for (const ch of str) {
    const chBytes = Buffer.byteLength(ch, 'utf8');
    if (currentBytes + chBytes > 45 && current) {
      chunks.push(current);
      current = '';
      currentBytes = 0;
    }
    current += ch;
    currentBytes += chBytes;
  }
  if (current) chunks.push(current);
  return chunks.map((c) => `=?UTF-8?B?${Buffer.from(c, 'utf8').toString('base64')}?=`).join(`${CRLF} `);
}

/** Base64 gövdeyi 76 karakterlik satırlara sarar (RFC 2045). */
function wrapBase64(b64) {
  const lines = [];
  for (let i = 0; i < b64.length; i += 76) lines.push(b64.slice(i, i + 76));
  return lines.join(CRLF);
}

/** DATA gövdesinde satır başında "." olan satırları ".." yapar. */
function dotStuff(message) {
  return message
    .split(CRLF)
    .map((line) => (line.startsWith('.') ? `.${line}` : line))
    .join(CRLF);
}

function makeMessageId(host) {
  return `<${crypto.randomBytes(16).toString('hex')}@${host || 'olurstudio.local'}>`;
}

/** multipart/alternative (text + html) ya da düz metin MIME mesajı üretir. */
export function buildMime({ from, to, subject, text, html, messageId, date }) {
  const headers = [
    `From: ${from}`,
    `To: ${Array.isArray(to) ? to.join(', ') : to}`,
    `Subject: ${encodeHeaderWord(subject || '')}`,
    `Date: ${date || new Date().toUTCString()}`,
    `Message-ID: ${messageId || makeMessageId()}`,
    'MIME-Version: 1.0',
  ];

  const plain = String(text ?? '');
  const lines = [];

  if (html) {
    const boundary = `b_${crypto.randomBytes(12).toString('hex')}`;
    headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
    lines.push(`--${boundary}`);
    lines.push('Content-Type: text/plain; charset=UTF-8');
    lines.push('Content-Transfer-Encoding: base64');
    lines.push('');
    lines.push(wrapBase64(Buffer.from(plain, 'utf8').toString('base64')));
    lines.push(`--${boundary}`);
    lines.push('Content-Type: text/html; charset=UTF-8');
    lines.push('Content-Transfer-Encoding: base64');
    lines.push('');
    lines.push(wrapBase64(Buffer.from(String(html), 'utf8').toString('base64')));
    lines.push(`--${boundary}--`);
    lines.push('');
  } else {
    headers.push('Content-Type: text/plain; charset=UTF-8');
    headers.push('Content-Transfer-Encoding: base64');
    lines.push(wrapBase64(Buffer.from(plain, 'utf8').toString('base64')));
  }

  return `${headers.join(CRLF)}${CRLF}${CRLF}${lines.join(CRLF)}`;
}

/* --------------------------- bağlantı / protokol -------------------------- */

function connectPlain(host, port, timeoutMs) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error('Bağlantı zaman aşımına uğradı'));
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      socket.removeListener('error', onError);
      socket.removeListener('connect', onConnect);
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const onConnect = () => {
      cleanup();
      resolve(socket);
    };
    socket.once('error', onError);
    socket.once('connect', onConnect);
  });
}

/** IP adresi değilse SNI için servername ekler (TLS, IP'ye servername kabul etmez). */
function tlsServername(host) {
  return net.isIP(host) ? undefined : host;
}

function connectImplicitTls(host, port, timeoutMs) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host, port, servername: tlsServername(host), rejectUnauthorized: false });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error('TLS bağlantısı zaman aşımına uğradı'));
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      socket.removeListener('error', onError);
      socket.removeListener('secureConnect', onConnect);
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const onConnect = () => {
      cleanup();
      resolve(socket);
    };
    socket.once('error', onError);
    socket.once('secureConnect', onConnect);
  });
}

function upgradeToTls(socket, host, timeoutMs) {
  return new Promise((resolve, reject) => {
    const secureSocket = tls.connect({ socket, servername: tlsServername(host), rejectUnauthorized: false });
    const timer = setTimeout(() => {
      secureSocket.destroy();
      reject(new Error('STARTTLS zaman aşımına uğradı'));
    }, timeoutMs);
    const onError = (err) => {
      clearTimeout(timer);
      reject(err);
    };
    secureSocket.once('secureConnect', () => {
      clearTimeout(timer);
      secureSocket.removeListener('error', onError);
      resolve(secureSocket);
    });
    secureSocket.once('error', onError);
  });
}

/** Tek bir SMTP bağlantısının satır tamponlama/yanıt ayrıştırma mantığı. */
class SmtpSession {
  constructor(socket) {
    this.buffer = '';
    this.pending = null;
    this._attach(socket);
  }

  _attach(socket) {
    this.socket = socket;
    this._onData = (chunk) => this._handleData(chunk);
    this._onError = (err) => this._handleError(err);
    this._onClose = () => this._handleError(new Error('Bağlantı sunucu tarafından kapatıldı'));
    socket.on('data', this._onData);
    socket.on('error', this._onError);
    socket.on('close', this._onClose);
  }

  detach() {
    this.socket.removeListener('data', this._onData);
    this.socket.removeListener('error', this._onError);
    this.socket.removeListener('close', this._onClose);
  }

  _handleData(chunk) {
    this.buffer += chunk.toString('utf8');
    this._tryResolve();
  }

  _handleError(err) {
    if (!this.pending) return;
    const { reject } = this.pending;
    this.pending = null;
    reject(err);
  }

  _tryResolve() {
    if (!this.pending) return;
    if (!this.buffer.endsWith(CRLF)) return;
    const raw = this.buffer;
    const body = raw.slice(0, -2);
    const lines = body.length ? body.split(CRLF) : [];
    const last = lines[lines.length - 1] || '';
    if (!/^\d{3} /.test(last)) return; // çok satırlı yanıt devam ediyor
    const code = Number(last.slice(0, 3));
    this.buffer = '';
    const { resolve } = this.pending;
    this.pending = null;
    resolve({ code, raw, lines });
  }

  /** Sunucudan tek bir (olası çok satırlı) yanıt bekler. */
  waitResponse() {
    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject };
      this._tryResolve();
    });
  }

  async command(line) {
    this.socket.write(line + CRLF);
    return this.waitResponse();
  }

  write(raw) {
    this.socket.write(raw);
  }
}

/**
 * E-posta gönderir.
 * @returns {Promise<{ok:true,response:string}|{ok:false,error:string}>}
 */
export async function sendSmtp({ host, port = 587, secure = false, user, pass, from, to, subject, text, html }) {
  const timeoutMs = DEFAULT_TIMEOUT_MS;
  let socket;
  let overallTimer;
  try {
    if (!host) throw new Error('SMTP sunucu adresi (host) gerekli');
    if (!from) throw new Error('Gönderen adres (from) gerekli');
    const toList = splitAddresses(to);
    if (!toList.length) throw new Error('Alıcı adres (to) gerekli');

    socket = secure ? await connectImplicitTls(host, port, timeoutMs) : await connectPlain(host, port, timeoutMs);
    overallTimer = setTimeout(() => {
      socket.destroy();
    }, timeoutMs);

    const session = new SmtpSession(socket);

    const greeting = await session.waitResponse();
    if (greeting.code !== 220) throw new Error(`Sunucu karşılaması reddedildi: ${greeting.code}`);

    const localName = 'olurstudio.local';
    let ehlo = await session.command(`EHLO ${localName}`);
    if (ehlo.code !== 250) {
      // Bazı eski sunucular EHLO'yu desteklemez; HELO'ya düş.
      ehlo = await session.command(`HELO ${localName}`);
      if (ehlo.code !== 250) throw new Error(`EHLO/HELO reddedildi: ${ehlo.code}`);
    }

    if (!secure) {
      const supportsStartTls = ehlo.lines.some((l) => /STARTTLS/i.test(l));
      if (supportsStartTls) {
        const startReply = await session.command('STARTTLS');
        if (startReply.code !== 220) throw new Error(`STARTTLS reddedildi: ${startReply.code}`);
        session.detach();
        socket = await upgradeToTls(socket, host, timeoutMs);
        session._attach(socket);
        ehlo = await session.command(`EHLO ${localName}`);
        if (ehlo.code !== 250) throw new Error(`STARTTLS sonrası EHLO reddedildi: ${ehlo.code}`);
      }
    }

    if (user && pass) {
      const authLine = ehlo.lines.find((l) => /^\d{3}[- ]AUTH/i.test(l)) || '';
      const mechanisms = authLine.toUpperCase();
      if (mechanisms.includes('PLAIN')) {
        const token = Buffer.from(`\0${user}\0${pass}`, 'utf8').toString('base64');
        const authReply = await session.command(`AUTH PLAIN ${token}`);
        if (authReply.code !== 235) throw new Error(`AUTH PLAIN reddedildi: ${authReply.code}`);
      } else {
        const startReply = await session.command('AUTH LOGIN');
        if (startReply.code !== 334) throw new Error(`AUTH LOGIN başlatılamadı: ${startReply.code}`);
        const userReply = await session.command(Buffer.from(String(user), 'utf8').toString('base64'));
        if (userReply.code !== 334) throw new Error(`Kullanıcı adı reddedildi: ${userReply.code}`);
        const passReply = await session.command(Buffer.from(String(pass), 'utf8').toString('base64'));
        if (passReply.code !== 235) throw new Error(`Parola reddedildi: ${passReply.code}`);
      }
    }

    const fromAddr = parseAddress(from);

    const mailFromReply = await session.command(`MAIL FROM:<${fromAddr}>`);
    if (mailFromReply.code !== 250) throw new Error(`MAIL FROM reddedildi: ${mailFromReply.code}`);

    for (const recipient of toList) {
      const rcptReply = await session.command(`RCPT TO:<${parseAddress(recipient)}>`);
      if (![250, 251].includes(rcptReply.code)) {
        throw new Error(`RCPT TO reddedildi (${recipient}): ${rcptReply.code}`);
      }
    }

    const dataReply = await session.command('DATA');
    if (dataReply.code !== 354) throw new Error(`DATA komutu reddedildi: ${dataReply.code}`);

    const mime = buildMime({ from, to: toList, subject, text, html, messageId: makeMessageId(host) });
    const payload = `${dotStuff(mime)}${CRLF}.${CRLF}`;
    session.write(payload);
    const sendReply = await session.waitResponse();
    if (sendReply.code !== 250) throw new Error(`Sunucu mesajı reddetti: ${sendReply.code}`);

    try {
      await session.command('QUIT');
    } catch {
      /* QUIT yanıtı alınamasa da gönderim tamamlanmış sayılır */
    }

    return { ok: true, response: sendReply.raw.trim() };
  } catch (error) {
    return { ok: false, error: error?.message || String(error) };
  } finally {
    clearTimeout(overallTimer);
    try {
      socket?.destroy();
    } catch {
      /* yok sayılır */
    }
  }
}
