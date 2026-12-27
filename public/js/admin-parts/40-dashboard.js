/* =========================================================
   OLUR STUDIO — yönetim paneli: genel bakış / siparişler / stok
   Saf SVG satış grafiğinde hover ipucu davranışı.
   ========================================================= */

(() => {
  'use strict';

  function formatMoney(n) {
    return Number(n || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatDay(day) {
    const d = new Date(`${day}T00:00:00`);
    if (Number.isNaN(d.getTime())) return day;
    return d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'long', year: 'numeric' });
  }

  function tooltipFor(svg) {
    const wrap = svg.closest('.chart-wrap');
    return wrap ? wrap.querySelector('[data-chart-tooltip]') : null;
  }

  function showPoint(svg, point) {
    const tooltip = tooltipFor(svg);
    const wrap = svg.closest('.chart-wrap');
    if (!tooltip || !wrap) return;

    const suffix = wrap.dataset.currency || 'TL';
    const revenue = Number(point.dataset.revenue || 0);
    const orders = Number(point.dataset.orders || 0);

    tooltip.innerHTML = `<strong>${formatDay(point.dataset.day)}</strong><br>${formatMoney(revenue)}${suffix} · ${orders} sipariş`;
    tooltip.hidden = false;

    const wrapRect = wrap.getBoundingClientRect();
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = Number(point.getAttribute('cx'));
      pt.y = Number(point.getAttribute('cy'));
      const screenPt = pt.matrixTransform(ctm);
      tooltip.style.left = `${screenPt.x - wrapRect.left}px`;
      tooltip.style.top = `${screenPt.y - wrapRect.top - 10}px`;
    }

    svg.querySelectorAll('.chart-point.is-active').forEach((p) => p.classList.remove('is-active'));
    point.classList.add('is-active');
  }

  function hidePoint(svg) {
    const tooltip = tooltipFor(svg);
    if (tooltip) tooltip.hidden = true;
    svg.querySelectorAll('.chart-point.is-active').forEach((p) => p.classList.remove('is-active'));
  }

  document.addEventListener(
    'mouseover',
    (event) => {
      const point = event.target.closest('.chart-point');
      if (!point) return;
      const svg = point.closest('[data-chart]');
      if (svg) showPoint(svg, point);
    },
    true
  );

  document.addEventListener(
    'mouseout',
    (event) => {
      const point = event.target.closest('.chart-point');
      if (!point) return;
      const svg = point.closest('[data-chart]');
      if (svg && !(event.relatedTarget && svg.contains(event.relatedTarget))) hidePoint(svg);
    },
    true
  );

  document.addEventListener('focusin', (event) => {
    const point = event.target.closest('.chart-point');
    if (!point) return;
    const svg = point.closest('[data-chart]');
    if (svg) showPoint(svg, point);
  });

  document.addEventListener('focusout', (event) => {
    const point = event.target.closest('.chart-point');
    if (!point) return;
    const svg = point.closest('[data-chart]');
    if (svg) hidePoint(svg);
  });

  /* tarih aralığı formunda "bitiş" alanı boşsa bugünü öner */
  document.addEventListener('change', (event) => {
    if (!event.target.matches('input[name="from"]')) return;
    const form = event.target.closest('form');
    const toInput = form && form.querySelector('input[name="to"]');
    if (toInput && !toInput.value) toInput.value = new Date().toISOString().slice(0, 10);
  });
})();
