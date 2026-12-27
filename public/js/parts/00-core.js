/* =========================================================
   OLUR STUDIO — çekirdek istemci katmanı
   Diğer parçalar window.OS üzerinden bu yardımcıları kullanır.
   Sahibi: çekirdek.
   ========================================================= */

window.OS = (() => {
  'use strict';

  const listeners = new Map();

  /* ------------------------------ olay yolu ------------------------------ */

  function on(event, handler) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(handler);
    return () => listeners.get(event).delete(handler);
  }

  function emit(event, detail) {
    for (const handler of listeners.get(event) || []) {
      try {
        handler(detail);
      } catch (error) {
        console.error(`[OS] ${event} dinleyicisi hata verdi`, error);
      }
    }
  }

  /* --------------------------------- ağ ---------------------------------- */

  function csrf() {
    const el = document.querySelector('meta[name="csrf-token"]');
    return el ? el.content : '';
  }

  async function api(url, { method = 'GET', body = null } = {}) {
    const options = {
      method,
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
    };
    if (body) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify({ ...body, _csrf: csrf() });
    }
    const response = await fetch(url, options);
    const text = await response.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { ok: false, error: 'Sunucu yanıtı okunamadı.' };
    }
    if (!response.ok && data.ok === undefined) data.ok = false;
    return data;
  }

  /* ------------------------------- katmanlar ----------------------------- */

  let scrollLocks = 0;

  function lockScroll() {
    scrollLocks++;
    document.body.classList.add('no-scroll');
  }

  function unlockScroll() {
    scrollLocks = Math.max(0, scrollLocks - 1);
    if (scrollLocks === 0) document.body.classList.remove('no-scroll');
  }

  function openLayer(el) {
    if (!el || el.classList.contains('is-open')) return;
    el.classList.add('is-open');
    el.removeAttribute('hidden');
    lockScroll();
    const focusable = el.querySelector('input, button, a[href], select, textarea');
    if (focusable) setTimeout(() => focusable.focus(), 70);
    emit('layer:open', el);
  }

  function closeLayer(el) {
    if (!el || !el.classList.contains('is-open')) return;
    el.classList.remove('is-open');
    el.setAttribute('hidden', '');
    unlockScroll();
    emit('layer:close', el);
  }

  function closeAllLayers() {
    document.querySelectorAll('.drawer.is-open, .search-overlay.is-open, .modal.is-open').forEach(closeLayer);
  }

  /* -------------------------------- bildirim ----------------------------- */

  let toastHost = null;

  function toast(message, type = 'success') {
    if (!toastHost) {
      toastHost = document.createElement('div');
      toastHost.className = 'toast-host';
      document.body.appendChild(toastHost);
    }
    const item = document.createElement('div');
    item.className = `toast ${type}`;
    item.setAttribute('role', 'status');
    item.textContent = message;
    toastHost.appendChild(item);
    setTimeout(() => {
      item.classList.add('out');
      setTimeout(() => item.remove(), 400);
    }, 3200);
  }

  /* -------------------------------- biçim -------------------------------- */

  function money(amount) {
    const suffix = document.documentElement.dataset.currency || 'TL';
    return `${Number(amount || 0).toLocaleString('tr-TR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}${suffix}`;
  }

  function debounce(fn, wait = 250) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), wait);
    };
  }

  /* ------------------------- genel olay delegasyonu ---------------------- */

  document.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-open]');
    if (opener) {
      event.preventDefault();
      openLayer(document.getElementById(opener.dataset.open));
      return;
    }
    const closer = event.target.closest('[data-close]');
    if (closer) {
      event.preventDefault();
      closeLayer(closer.closest('.drawer, .search-overlay, .modal'));
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeAllLayers();
  });

  /* adet kutuları */
  document.addEventListener('click', (event) => {
    const step = event.target.closest('[data-step]');
    if (!step) return;
    const box = step.closest('[data-qty]');
    const input = box && box.querySelector('input[name="qty"]');
    if (!input) return;
    const min = Number(input.min || 1);
    const max = Number(input.max || 99);
    const next = Math.min(max, Math.max(min, (Number(input.value) || 0) + Number(step.dataset.step)));
    if (next === Number(input.value)) return;
    input.value = next;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });

  /* duyuru çubuğu yüksekliği */
  function syncBarHeight() {
    const bar = document.querySelector('.announce');
    document.documentElement.style.setProperty('--bar-h', bar ? `${bar.offsetHeight}px` : '0px');
  }
  syncBarHeight();
  window.addEventListener('resize', debounce(syncBarHeight, 120));

  /* sunucu bildirimi */
  const flash = document.querySelector('.flash');
  if (flash) {
    setTimeout(() => {
      flash.style.transition = 'opacity .5s';
      flash.style.opacity = '0';
      setTimeout(() => flash.remove(), 600);
    }, 4200);
  }

  return { on, emit, api, csrf, openLayer, closeLayer, closeAllLayers, toast, money, debounce, lockScroll, unlockScroll };
})();
