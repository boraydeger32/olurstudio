import { db } from '../../db.js';
import { getOrderById, setOrderStatus, addOrderEvent, ORDER_STATUSES } from '../../models.js';
import { sendHtml, redirect, str, num } from '../../lib/http.js';
import { sendMail, renderTemplate } from '../../lib/mailer.js';
import { adminPage } from '../../views/admin/shell.js';
import { adminBadges } from './settings.js';
import { orderListView, orderDetailView, orderInvoiceView } from '../../views/admin/orders.js';

/** Yönetim paneli sipariş yönetimi. */

const STATUS_EMAIL_TEMPLATE = { paid: 'order_paid', shipped: 'order_shipped', cancelled: 'order_cancelled' };

/** Durum değişince (varsa) ilgili şablonla müşteriye bilgilendirme e-postası gönderir. */
async function notifyStatusChange(order, status, settings) {
  const template = STATUS_EMAIL_TEMPLATE[status];
  if (!template || !order.email) return;
  try {
    const mail = renderTemplate(template, { order, settings });
    await sendMail({ to: order.email, ...mail, template });
  } catch (error) {
    console.error('Durum e-postası gönderilemedi:', order.number, error);
  }
}

/** Liste + CSV ortak filtresi. models.js'teki listOrders tarih aralığını desteklemediği için ham SQL kullanılır. */
function buildOrderFilter({ status = '', paymentStatus = '', search = '', from = '', to = '' } = {}) {
  const where = [];
  const params = [];
  if (status && status in ORDER_STATUSES) {
    where.push('o.status = ?');
    params.push(status);
  }
  if (paymentStatus) {
    where.push('o.payment_status = ?');
    params.push(paymentStatus);
  }
  if (search) {
    where.push('(o.number LIKE ? OR o.name LIKE ? OR o.email LIKE ? OR o.phone LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    where.push('o.created_at >= ?');
    params.push(`${from} 00:00:00`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    where.push('o.created_at <= ?');
    params.push(`${to} 23:59:59`);
  }
  return { whereSql: where.length ? 'WHERE ' + where.join(' AND ') : '', params };
}

function queryOrders(filter, { limit, offset }) {
  const { whereSql, params } = buildOrderFilter(filter);
  const rows = db
    .prepare(
      `SELECT o.*, (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
       FROM orders o ${whereSql} ORDER BY o.id DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);
  const total = db.prepare(`SELECT COUNT(*) AS n FROM orders o ${whereSql}`).get(...params).n;
  return { rows, total };
}

function csvField(value) {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function registerAdminOrderRoutes(router) {
  /* --------------------------------- liste -------------------------------- */

  router.get('/admin/siparisler', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const filter = {
      status: str(ctx.query.get('status')),
      paymentStatus: str(ctx.query.get('payment_status')),
      search: str(ctx.query.get('q')),
      from: str(ctx.query.get('from')),
      to: str(ctx.query.get('to')),
    };
    const limit = 25;
    const page = Math.max(1, Math.round(num(ctx.query.get('page'), 1)));
    const { rows, total } = queryOrders(filter, { limit, offset: (page - 1) * limit });
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const csvQs = new URLSearchParams();
    if (filter.search) csvQs.set('q', filter.search);
    if (filter.status) csvQs.set('status', filter.status);
    if (filter.paymentStatus) csvQs.set('payment_status', filter.paymentStatus);
    if (filter.from) csvQs.set('from', filter.from);
    if (filter.to) csvQs.set('to', filter.to);

    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: 'Siparişler',
        active: 'orders',
        badges: adminBadges(),
        body: orderListView(ctx, {
          rows,
          total,
          page: Math.min(page, totalPages),
          totalPages,
          filters: filter,
          csvQuery: csvQs.toString() ? `?${csvQs.toString()}` : '',
        }),
      })
    );
  });

  /* ------------------------------- CSV dışa aktar -------------------------- */

  router.get('/admin/siparisler.csv', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const filter = {
      status: str(ctx.query.get('status')),
      paymentStatus: str(ctx.query.get('payment_status')),
      search: str(ctx.query.get('q')),
      from: str(ctx.query.get('from')),
      to: str(ctx.query.get('to')),
    };
    const { whereSql, params } = buildOrderFilter(filter);
    const rows = db.prepare(`SELECT * FROM orders o ${whereSql} ORDER BY o.id DESC LIMIT 20000`).all(...params);

    const header = ['no', 'tarih', 'müşteri', 'eposta', 'telefon', 'il', 'durum', 'ödeme', 'ara toplam', 'indirim', 'kargo', 'toplam'];
    const lines = [header.join(',')];
    for (const o of rows) {
      lines.push(
        [
          o.number,
          o.created_at,
          o.name,
          o.email,
          o.phone,
          o.ship_city,
          ORDER_STATUSES[o.status] || o.status,
          o.payment_method,
          o.subtotal,
          o.discount,
          o.shipping,
          o.total,
        ]
          .map(csvField)
          .join(',')
      );
    }

    ctx.res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="siparisler.csv"',
    });
    ctx.res.end('﻿' + lines.join('\n'));
  });

  /* -------------------------------- toplu işlem ----------------------------- */

  router.post('/admin/siparisler/toplu', async (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;

    const ids = [].concat(ctx.body.ids ?? []).map(Number).filter((id) => Number.isInteger(id) && id > 0);
    const status = str(ctx.body.status);
    const backTo = str(ctx.body.back) || '/admin/siparisler';

    if (!ids.length || !(status in ORDER_STATUSES)) {
      ctx.session.flash('Toplu işlem için geçerli bir seçim yapın.', 'error');
      return redirect(ctx.res, backTo);
    }

    let updated = 0;
    for (const id of ids) {
      const order = getOrderById(id);
      if (!order || order.status === status) continue;
      setOrderStatus(id, status, { actor: ctx.admin.email });
      await notifyStatusChange(order, status, ctx.settings);
      updated++;
    }

    ctx.session.flash(`${updated} sipariş "${ORDER_STATUSES[status]}" olarak güncellendi.`);
    redirect(ctx.res, backTo);
  });

  /* --------------------------------- fatura --------------------------------- */

  router.get('/admin/siparisler/:id/fatura', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const order = getOrderById(Number(ctx.params.id));
    if (!order) return ctx.notFound();

    const rate = Number(ctx.settings.tax_rate) || 0;
    const matrah = rate > 0 ? Math.round((order.subtotal / (1 + rate / 100)) * 100) / 100 : order.subtotal;
    const kdv = Math.round((order.subtotal - matrah) * 100) / 100;

    sendHtml(ctx.res, orderInvoiceView(ctx, { order, matrah, kdv, rate }));
  });

  /* --------------------------------- detay ---------------------------------- */

  router.get('/admin/siparisler/:id', (ctx) => {
    if (!ctx.requireAdmin()) return;
    const order = getOrderById(Number(ctx.params.id));
    if (!order) return ctx.notFound();
    const customerLink = order.customer_id ? `/admin/musteriler/${order.customer_id}` : '';

    sendHtml(
      ctx.res,
      adminPage({
        ctx,
        title: order.number,
        active: 'orders',
        badges: adminBadges(),
        body: orderDetailView(ctx, { order, customerLink }),
      })
    );
  });

  router.post('/admin/siparisler/:id', async (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;

    const id = Number(ctx.params.id);
    const order = getOrderById(id);
    if (!order) return ctx.notFound();

    const status = str(ctx.body.status);
    const carrier = str(ctx.body.carrier);
    const trackingNo = str(ctx.body.tracking_no);
    const note = str(ctx.body.note);

    db.prepare("UPDATE orders SET carrier = ?, tracking_no = ?, updated_at = datetime('now') WHERE id = ?").run(
      carrier,
      trackingNo,
      id
    );

    const statusChanged = status in ORDER_STATUSES && status !== order.status;
    if (statusChanged) {
      setOrderStatus(id, status, { actor: ctx.admin.email, note });
      await notifyStatusChange({ ...order, status }, status, ctx.settings);
    } else if (carrier !== order.carrier || trackingNo !== order.tracking_no || note) {
      const parts = [];
      if (carrier) parts.push(carrier);
      if (trackingNo) parts.push(`Takip: ${trackingNo}`);
      addOrderEvent(id, {
        type: 'shipping',
        message: note || (parts.length ? `Kargo bilgisi güncellendi (${parts.join(' · ')})` : 'Sipariş bilgisi güncellendi.'),
        actor: ctx.admin.email,
      });
    }

    ctx.session.flash('Sipariş güncellendi.');
    redirect(ctx.res, `/admin/siparisler/${id}`);
  });

  router.post('/admin/siparisler/:id/not', (ctx) => {
    if (!ctx.requireAdmin()) return;
    if (!ctx.verifyCsrf()) return;
    const id = Number(ctx.params.id);
    const message = str(ctx.body.message);
    if (!message) {
      ctx.session.flash('Not boş olamaz.', 'error');
      return redirect(ctx.res, `/admin/siparisler/${id}`);
    }
    addOrderEvent(id, { type: 'note', message, actor: ctx.admin.email });
    ctx.session.flash('Not eklendi.');
    redirect(ctx.res, `/admin/siparisler/${id}`);
  });
}
