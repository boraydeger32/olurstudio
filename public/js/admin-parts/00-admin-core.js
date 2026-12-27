/* =========================================================
   Yönetim paneli — çekirdek istemci katmanı
   Sahibi: çekirdek. Modüller window.OSAdmin üzerinden kullanır.
   ========================================================= */

window.OSAdmin = (() => {
  'use strict';

  function csrf() {
    const el = document.querySelector('meta[name="csrf-token"]');
    return el ? el.content : '';
  }

  async function api(url, { method = 'GET', body = null } = {}) {
    const options = { method, headers: { Accept: 'application/json' }, credentials: 'same-origin' };
    if (body) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify({ ...body, _csrf: csrf() });
    }
    const response = await fetch(url, options);
    try {
      return await response.json();
    } catch {
      return { ok: false, error: 'Sunucu yanıtı okunamadı.' };
    }
  }

  function slugify(text) {
    const map = { ç: 'c', ğ: 'g', ı: 'i', İ: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', Ö: 'o', Ş: 's', Ü: 'u' };
    return String(text || '')
      .split('')
      .map((c) => map[c] ?? c)
      .join('')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add('is-open');
  }

  function closeModal(el) {
    const modal = el?.closest?.('.modal') || el;
    if (modal && modal.classList) modal.classList.remove('is-open');
  }

  /* --------------------------- genel davranışlar ------------------------- */

  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-sidebar]')) {
      document.getElementById('sidebar')?.classList.toggle('is-open');
      return;
    }
    const opener = event.target.closest('[data-modal]');
    if (opener) {
      event.preventDefault();
      openModal(opener.dataset.modal);
      return;
    }
    if (event.target.closest('[data-modal-close], .modal-backdrop')) {
      closeModal(event.target.closest('.modal'));
      return;
    }
    const confirmer = event.target.closest('[data-confirm]');
    if (confirmer && !window.confirm(confirmer.dataset.confirm)) {
      event.preventDefault();
      event.stopPropagation();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') document.querySelectorAll('.modal.is-open').forEach((m) => m.classList.remove('is-open'));
  });

  /* toplu seçim */
  document.addEventListener('change', (event) => {
    const all = event.target.closest('[data-check-all]');
    if (!all) return;
    const scope = all.closest('table') || document;
    scope.querySelectorAll('input[type="checkbox"][name="ids"]').forEach((box) => {
      box.checked = all.checked;
    });
    updateBulkBar(scope);
  });

  document.addEventListener('change', (event) => {
    if (event.target.matches('input[type="checkbox"][name="ids"]')) {
      updateBulkBar(event.target.closest('table') || document);
    }
  });

  function updateBulkBar(scope) {
    const bar = document.querySelector('[data-bulk-bar]');
    if (!bar) return;
    const selected = (scope.querySelectorAll('input[name="ids"]:checked') || []).length;
    bar.hidden = selected === 0;
    const label = bar.querySelector('[data-bulk-count]');
    if (label) label.textContent = selected;
  }

  /* slug önerisi */
  const titleInput = document.querySelector('input[name="title"]');
  const slugInput = document.querySelector('input[name="slug"]');
  if (titleInput && slugInput) {
    titleInput.addEventListener('input', () => {
      slugInput.placeholder = slugify(titleInput.value);
    });
  }

  /* bildirim */
  const flash = document.querySelector('.flash');
  if (flash) {
    setTimeout(() => {
      flash.style.transition = 'opacity .4s';
      flash.style.opacity = '0';
      setTimeout(() => flash.remove(), 500);
    }, 4200);
  }

  return { api, csrf, slugify, openModal, closeModal };
})();
