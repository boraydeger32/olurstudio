import { db, allSettings } from '../db.js';
import { sendSmtp } from './smtp.js';
import { TEMPLATES, renderEmailTemplate } from './email-templates.js';

/**
 * E-posta katmanı — ARAYÜZ SABİT.
 *
 * Her e-posta önce `email_outbox` tablosuna 'queued' olarak yazılır. Ayarlarda
 * `smtp_host` doluysa hemen gönderim denenir: başarılıysa 'sent' + sent_at,
 * başarısızsa 'failed' + error. SMTP ayarlanmamışsa kayıt 'queued' kalır
 * (geliştirme modu) ve `flushOutbox()` ile daha sonra tekrar denenebilir.
 *
 * Kullanım:
 *   import { sendMail, renderTemplate } from '../lib/mailer.js';
 *   const mail = renderTemplate('order_confirmation', { order, settings });
 *   await sendMail({ to: order.email, ...mail, template: 'order_confirmation' });
 */

export { TEMPLATES };

/** Şablonu veriyle doldurur. @returns {{subject:string, body:string, html?:string}} */
export function renderTemplate(name, data = {}) {
  return renderEmailTemplate(name, data);
}

const selOutboxRow = db.prepare('SELECT * FROM email_outbox WHERE id = ?');
const insOutbox = db.prepare(
  'INSERT INTO email_outbox (to_email, subject, body, template, status) VALUES (?, ?, ?, ?, ?)'
);
const markSent = db.prepare("UPDATE email_outbox SET status = 'sent', error = '', sent_at = datetime('now') WHERE id = ?");
const markFailed = db.prepare("UPDATE email_outbox SET status = 'failed', error = ? WHERE id = ?");

/** SMTP ayarları yeterince doluysa true. */
function hasSmtpConfig(settings) {
  return Boolean(settings.smtp_host && String(settings.smtp_host).trim());
}

async function deliver(settings, { to, subject, body, html }) {
  return sendSmtp({
    host: settings.smtp_host,
    port: Number(settings.smtp_port) || 587,
    secure: settings.smtp_secure === '1' || settings.smtp_secure === true,
    user: settings.smtp_user || undefined,
    pass: settings.smtp_pass || undefined,
    from: settings.smtp_from || `${settings.site_name || 'OLUR STUDIO'} <${settings.contact_email || 'info@olurstudio.com'}>`,
    to,
    subject,
    text: body,
    html: html || '',
  });
}

/**
 * E-postayı kuyruğa yazar; SMTP ayarlıysa hemen göndermeyi dener.
 * @returns {Promise<{ok:boolean, id:number, queued?:boolean, sent?:boolean, error?:string}>}
 */
export async function sendMail({ to, subject, body, html = '', template = '' }) {
  const toAddr = String(to || '').trim();
  const result = insOutbox.run(toAddr, String(subject || ''), String(body || ''), template, 'queued');
  const id = Number(result.lastInsertRowid);

  let settings;
  try {
    settings = allSettings();
  } catch {
    settings = {};
  }

  if (!toAddr) {
    markFailed.run('Alıcı adresi boş', id);
    return { ok: false, id, error: 'Alıcı adresi boş' };
  }

  if (!hasSmtpConfig(settings)) {
    // Geliştirme modu: SMTP yapılandırılmamış, mesaj kuyrukta bekler.
    return { ok: true, id, queued: true };
  }

  const sendResult = await deliver(settings, { to: toAddr, subject, body, html });
  if (sendResult.ok) {
    markSent.run(id);
    return { ok: true, id, sent: true };
  }

  markFailed.run(sendResult.error || 'Bilinmeyen SMTP hatası', id);
  return { ok: false, id, queued: false, error: sendResult.error };
}

/**
 * Kuyrukta bekleyen ('queued' veya 'failed') e-postaları yeniden göndermeyi dener
 * (en fazla 50 kayıt). SMTP ayarlı değilse hiçbir şey yapmaz.
 * @returns {Promise<{sent:number, failed:number, skipped?:boolean}>}
 */
export async function flushOutbox() {
  let settings;
  try {
    settings = allSettings();
  } catch {
    settings = {};
  }

  if (!hasSmtpConfig(settings)) {
    return { sent: 0, failed: 0, skipped: true };
  }

  const pending = db
    .prepare("SELECT * FROM email_outbox WHERE status IN ('queued', 'failed') ORDER BY id ASC LIMIT 50")
    .all();

  let sent = 0;
  let failed = 0;

  for (const row of pending) {
    // Not: `email_outbox` şeması yalnızca düz metin gövdeyi saklar (html sütunu yok,
    // şema çekirdekte sabit). Yeniden denemede yalnızca metin gövdesi gönderilir;
    // ilk denemede SMTP açıksa zaten zengin HTML ile gönderilmiş olur.
    const result = await deliver(settings, {
      to: row.to_email,
      subject: row.subject,
      body: row.body,
      html: '',
    });
    if (result.ok) {
      markSent.run(row.id);
      sent += 1;
    } else {
      markFailed.run(result.error || 'Bilinmeyen SMTP hatası', row.id);
      failed += 1;
    }
  }

  return { sent, failed };
}

/* Yalnızca test/iç kullanım için: outbox kaydını okur. */
export function _getOutboxRow(id) {
  return selOutboxRow.get(id);
}
