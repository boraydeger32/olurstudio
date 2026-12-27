/* =========================================================
   OLUR STUDIO — katalog modülü istemci davranışları
   Sekmeler · varyant satırları · görsel sürükle-bırak ·
   medya seçici · SEO önizleme · kâr marjı · toplu işlemler
   ========================================================= */

(() => {
  'use strict';

  /* ---------------------------------- sekmeler ---------------------------- */

  document.querySelectorAll('[data-tabs]').forEach((tabs) => {
    tabs.classList.add('tabs-ready');
    const buttons = [...tabs.querySelectorAll('[data-tab-btn]')];
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tabBtn;
        buttons.forEach((b) => b.classList.toggle('is-active', b === btn));
        tabs.querySelectorAll('[data-tab-panel]').forEach((panel) => {
          panel.classList.toggle('is-active', panel.dataset.tabPanel === target);
        });
      });
    });
  });

  /* ------------------------------- varyant satırları ------------------------ */

  const variantsBox = document.querySelector('[data-variants]');
  const variantTemplate = document.querySelector('[data-variant-template]');

  function nextVariantIndex() {
    if (!variantsBox) return 0;
    const n = Number(variantsBox.dataset.nextIndex || variantsBox.children.length);
    variantsBox.dataset.nextIndex = String(n + 1);
    return n;
  }

  function addVariantRow(size = '', stock = 0) {
    if (!variantsBox || !variantTemplate) return;
    const index = nextVariantIndex();
    const html = variantTemplate.innerHTML.replaceAll('__i__', String(index));
    const wrap = document.createElement('div');
    wrap.innerHTML = html.trim();
    const row = wrap.firstElementChild;
    if (size) row.querySelector(`[name="variant_size_${index}"]`).value = size;
    if (stock) row.querySelector(`[name="variant_stock_${index}"]`).value = stock;
    row.querySelector(`[name="variant_position_${index}"]`).value = variantsBox.children.length;
    variantsBox.appendChild(row);
  }

  document.querySelector('[data-add-variant]')?.addEventListener('click', () => addVariantRow());

  document.querySelector('[data-add-standard-sizes]')?.addEventListener('click', () => {
    if (!variantsBox) return;
    const existing = [...variantsBox.querySelectorAll('[data-variant] input[type="text"]')]
      .filter((input) => input.name.startsWith('variant_size_'))
      .map((input) => input.value.trim().toUpperCase());
    for (const size of ['XS', 'S', 'M', 'L', 'XL']) {
      if (!existing.includes(size)) addVariantRow(size, 10);
    }
  });

  variantsBox?.addEventListener('click', (event) => {
    if (event.target.closest('[data-remove-variant]')) {
      event.target.closest('[data-variant]')?.remove();
    }
  });

  /* --------------------------------- görseller -------------------------- */

  const imgList = document.querySelector('[data-img-list]');
  let dragged = null;

  function renumberImages() {
    if (!imgList) return;
    const items = [...imgList.querySelectorAll('[data-img-item]')];
    items.forEach((item, i) => {
      const pos = item.querySelector('.img-pos');
      if (pos) pos.value = i;
      item.classList.toggle('is-cover', i === 0);
    });
  }

  imgList?.addEventListener('dragstart', (event) => {
    const item = event.target.closest('[data-img-item]');
    if (!item) return;
    dragged = item;
    item.classList.add('is-dragging');
    event.dataTransfer.effectAllowed = 'move';
  });

  imgList?.addEventListener('dragend', (event) => {
    event.target.closest('[data-img-item]')?.classList.remove('is-dragging');
    imgList.querySelectorAll('.is-over').forEach((el) => el.classList.remove('is-over'));
    dragged = null;
    renumberImages();
  });

  imgList?.addEventListener('dragover', (event) => {
    event.preventDefault();
    const over = event.target.closest('[data-img-item]');
    if (!over || over === dragged || !dragged) return;
    imgList.querySelectorAll('.is-over').forEach((el) => el.classList.remove('is-over'));
    over.classList.add('is-over');
    const rect = over.getBoundingClientRect();
    const before = event.clientX - rect.left < rect.width / 2;
    over.parentNode.insertBefore(dragged, before ? over : over.nextSibling);
  });

  /* ----------------------------- medya seçici modal ------------------------ */

  const picker = document.getElementById('media-picker');
  const pickerGrid = picker?.querySelector('[data-media-picker-grid]');
  const imageUrlsBox = document.querySelector('[data-image-urls]');
  let pickerLoaded = false;
  const picked = new Set();

  async function loadMediaPicker() {
    if (pickerLoaded || !pickerGrid) return;
    pickerLoaded = true;
    try {
      const response = await fetch('/api/admin/medya', { headers: { Accept: 'application/json' } });
      const data = await response.json();
      const media = data.media || [];
      pickerGrid.innerHTML = media.length
        ? media
            .map(
              (m) => `<div class="pick-item" data-url="${m.url.replaceAll('"', '&quot;')}">
                <img src="${m.url}" alt="" loading="lazy" /></div>`
            )
            .join('')
        : '<p class="muted">Medya kütüphanesi boş.</p>';
    } catch {
      pickerGrid.innerHTML = '<p class="muted">Medya listesi yüklenemedi.</p>';
    }
  }

  document.querySelector('[data-modal="media-picker"]')?.addEventListener('click', loadMediaPicker);

  pickerGrid?.addEventListener('click', (event) => {
    const item = event.target.closest('.pick-item');
    if (!item) return;
    const url = item.dataset.url;
    if (picked.has(url)) {
      picked.delete(url);
      item.classList.remove('is-picked');
    } else {
      picked.add(url);
      item.classList.add('is-picked');
    }
  });

  document.querySelector('[data-media-picker-confirm]')?.addEventListener('click', () => {
    if (imageUrlsBox && picked.size) {
      const current = imageUrlsBox.value.split('\n').map((s) => s.trim()).filter(Boolean);
      for (const url of picked) if (!current.includes(url)) current.push(url);
      imageUrlsBox.value = current.join('\n');
    }
    picked.clear();
    pickerGrid?.querySelectorAll('.is-picked').forEach((el) => el.classList.remove('is-picked'));
    window.OSAdmin?.closeModal(picker);
  });

  /* --------------------------------- seo önizleme ---------------------------- */

  const seoTitle = document.querySelector('[data-seo-title]');
  const seoDesc = document.querySelector('[data-seo-desc]');
  const titleInput = document.querySelector('input[name="title"]');
  const subtitleInput = document.querySelector('input[name="subtitle"]');
  const previewTitle = document.querySelector('[data-seo-preview-title]');
  const previewDesc = document.querySelector('[data-seo-preview-desc]');

  function updateCounter(input, limit) {
    const box = document.querySelector(`[data-counter-for="${input.name}"]`);
    if (!box) return;
    const n = input.value.length;
    box.textContent = `${n} / ${limit} karakter`;
    box.classList.toggle('is-warn', n > limit * 0.85 && n <= limit);
    box.classList.toggle('is-over', n > limit);
  }

  function refreshSeoPreview() {
    if (previewTitle) previewTitle.textContent = seoTitle?.value || titleInput?.value || 'Ürün adı';
    if (previewDesc) previewDesc.textContent = seoDesc?.value || subtitleInput?.value || 'Kısa açıklama burada görünür.';
  }

  if (seoTitle) {
    updateCounter(seoTitle, Number(document.querySelector('[data-counter-for="seo_title"]')?.dataset.limit || 60));
    seoTitle.addEventListener('input', () => {
      updateCounter(seoTitle, 60);
      refreshSeoPreview();
    });
  }
  if (seoDesc) {
    updateCounter(seoDesc, Number(document.querySelector('[data-counter-for="seo_description"]')?.dataset.limit || 160));
    seoDesc.addEventListener('input', () => {
      updateCounter(seoDesc, 160);
      refreshSeoPreview();
    });
  }
  titleInput?.addEventListener('input', refreshSeoPreview);
  subtitleInput?.addEventListener('input', refreshSeoPreview);

  /* ------------------------------- kâr marjı -------------------------------- */

  const priceInput = document.querySelector('[data-price]');
  const comparePriceInput = document.querySelector('[data-compare-price]');
  const costInput = document.querySelector('[data-cost]');
  const marginValue = document.querySelector('[data-margin-value]');

  function refreshMargin() {
    if (!marginValue) return;
    const price = Number(priceInput?.value) || 0;
    const cost = Number(costInput?.value) || 0;
    if (!price) {
      marginValue.textContent = '—';
      marginValue.className = '';
      return;
    }
    const margin = ((price - cost) / price) * 100;
    marginValue.textContent = `%${margin.toFixed(1)}`;
    marginValue.className = margin < 15 ? 'bad' : margin < 35 ? 'warn' : 'ok';
  }

  [priceInput, comparePriceInput, costInput].forEach((input) => input?.addEventListener('input', refreshMargin));
  refreshMargin();

  /* --------------------------------- medya kütüphanesi ---------------------- */

  document.querySelectorAll('[data-copy-url]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const url = btn.dataset.copyUrl;
      try {
        await navigator.clipboard.writeText(new URL(url, window.location.origin).href);
        const original = btn.textContent;
        btn.textContent = 'Kopyalandı!';
        setTimeout(() => (btn.textContent = original), 1500);
      } catch {
        window.prompt('Görsel adresi:', url);
      }
    });
  });

  const dropzone = document.querySelector('[data-dropzone]');
  const dropzoneInput = dropzone?.querySelector('input[type="file"]');
  if (dropzone && dropzoneInput) {
    ['dragenter', 'dragover'].forEach((type) =>
      dropzone.addEventListener(type, (event) => {
        event.preventDefault();
        dropzone.classList.add('is-drag');
      })
    );
    ['dragleave', 'drop'].forEach((type) =>
      dropzone.addEventListener(type, (event) => {
        event.preventDefault();
        dropzone.classList.remove('is-drag');
      })
    );
    dropzone.addEventListener('drop', (event) => {
      if (event.dataTransfer?.files?.length) dropzoneInput.files = event.dataTransfer.files;
    });
  }
})();
