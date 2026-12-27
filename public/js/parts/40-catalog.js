/* =========================================================
   Katalog: koleksiyon listeleme + arama sonuçları
   Mobil filtre çekmecesi, ızgara sıklığı, canlı filtre geri bildirimi.
   Sahibi: bu modül.
   ========================================================= */

(() => {
  'use strict';

  const form = document.querySelector('.cat-form');
  if (!form) return;

  const GRID_KEY = 'os:catalog:cols';

  /* --------------------------- sıralama otomatik gönderim --------------------------- */

  const sortSelect = form.querySelector('[data-auto-submit]');
  if (sortSelect) {
    form.classList.add('js-enhanced');
    sortSelect.addEventListener('change', () => form.submit());
  }

  /* ----------------------------- filtre çekmecesi (mobil) --------------------------- */

  const filterPanel = document.getElementById('catalog-filters');
  const filterToggle = form.querySelector('.cat-filter-toggle');

  if (filterPanel && filterToggle && window.OS) {
    window.OS.on('layer:open', (el) => {
      if (el === filterPanel) filterToggle.setAttribute('aria-expanded', 'true');
    });
    window.OS.on('layer:close', (el) => {
      if (el === filterPanel) filterToggle.setAttribute('aria-expanded', 'false');
    });
  }

  /* ------------------------- anlık işaretleme geri bildirimi ------------------------ */

  form.querySelectorAll('.cat-swatch-opt input, .cat-size-opt input').forEach((input) => {
    input.addEventListener('change', () => {
      input.closest('.cat-swatch-opt, .cat-size-opt')?.classList.toggle('is-checked', input.checked);
    });
  });

  /* ------------------------------- ızgara sıklığı ----------------------------------- */

  const densityGroup = form.querySelector('[data-density]');
  const grid = form.querySelector('.cat-results .product-grid');

  function applyDensity(cols) {
    if (!grid) return;
    grid.classList.remove('cols-2', 'cols-3', 'cols-4');
    grid.classList.add(`cols-${cols}`);
    densityGroup?.querySelectorAll('[data-density-btn]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.densityBtn === String(cols)));
    });
  }

  if (densityGroup && grid) {
    let stored = '4';
    try {
      stored = window.localStorage.getItem(GRID_KEY) || '4';
    } catch {
      stored = '4';
    }
    if (stored !== '4') applyDensity(stored);

    densityGroup.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-density-btn]');
      if (!btn) return;
      const cols = btn.dataset.densityBtn;
      applyDensity(cols);
      try {
        window.localStorage.setItem(GRID_KEY, cols);
      } catch {
        /* depolama kapalıysa sorun değil */
      }
    });
  }
})();
