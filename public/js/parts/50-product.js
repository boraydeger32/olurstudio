/* =========================================================
   Ürün detay sayfası: galeri, lightbox, büyüteç, favori, hızlı bakış,
   sepete ekleme (AJAX + klasik yedek), paylaşım
   Sahibi: ürün modülü.
   ========================================================= */

(() => {
  'use strict';
  const OS = window.OS;
  if (!OS) return;

  /* --------------------------------- galeri -------------------------------- */

  function setupGallery(root) {
    const thumbs = Array.from(root.querySelectorAll('[data-thumb]'));
    const slides = Array.from(root.querySelectorAll('[data-slide]'));
    const dots = root.querySelector('[data-gallery-dots]');
    const track = root.querySelector('[data-gallery-track]');
    if (!slides.length) return;

    function setActive(index) {
      thumbs.forEach((t, i) => t.classList.toggle('is-active', i === index));
      slides.forEach((s, i) => s.classList.toggle('is-active', i === index));
      if (dots) {
        Array.from(dots.children).forEach((d, i) => d.setAttribute('aria-current', i === index ? 'true' : 'false'));
      }
    }

    thumbs.forEach((thumb, i) => {
      thumb.addEventListener('click', () => {
        setActive(i);
        const target = slides[i];
        if (target && track) track.scrollTo({ left: target.offsetLeft, behavior: 'smooth' });
      });
    });

    if (dots) {
      Array.from(dots.children).forEach((dot, i) => {
        dot.addEventListener('click', () => {
          const target = slides[i];
          if (target && track) track.scrollTo({ left: target.offsetLeft, behavior: 'smooth' });
        });
      });
    }

    if (track && slides.length > 1) {
      track.addEventListener(
        'scroll',
        OS.debounce(() => {
          if (!track.clientWidth) return;
          const index = Math.round(track.scrollLeft / track.clientWidth);
          setActive(Math.max(0, Math.min(slides.length - 1, index)));
        }, 80),
        { passive: true }
      );
    }

    /* büyüteç: yalnızca fare ile çalışan cihazlarda */
    if (window.matchMedia('(hover: hover)').matches) {
      root.querySelectorAll('[data-zoomable]').forEach((img) => {
        img.addEventListener('mousemove', (event) => {
          const rect = img.getBoundingClientRect();
          const x = ((event.clientX - rect.left) / rect.width) * 100;
          const y = ((event.clientY - rect.top) / rect.height) * 100;
          img.style.transformOrigin = `${x}% ${y}%`;
        });
        img.addEventListener('mouseenter', () => img.classList.add('is-zoomed'));
        img.addEventListener('mouseleave', () => img.classList.remove('is-zoomed'));
      });
    }

    /* lightbox */
    const lightbox = document.getElementById('lightbox');
    if (lightbox) {
      const urls = Array.from(root.querySelectorAll('[data-zoomable]')).map((img) => img.getAttribute('src'));
      const imgEl = lightbox.querySelector('[data-lightbox-image]');
      const counter = lightbox.querySelector('[data-lightbox-current]');
      let current = 0;

      function render() {
        if (!imgEl || !urls.length) return;
        imgEl.src = urls[current];
        if (counter) counter.textContent = String(current + 1);
      }

      function goTo(delta) {
        current = (current + delta + urls.length) % urls.length;
        render();
      }

      root.querySelectorAll('[data-gallery-open]').forEach((btn, i) => {
        btn.addEventListener('click', () => {
          current = i;
          render();
          OS.openLayer(lightbox);
        });
      });

      lightbox.querySelector('[data-lightbox-prev]')?.addEventListener('click', () => goTo(-1));
      lightbox.querySelector('[data-lightbox-next]')?.addEventListener('click', () => goTo(1));

      document.addEventListener('keydown', (event) => {
        if (!lightbox.classList.contains('is-open')) return;
        if (event.key === 'ArrowRight') goTo(1);
        if (event.key === 'ArrowLeft') goTo(-1);
      });
    }
  }

  document.querySelectorAll('[data-gallery]').forEach(setupGallery);

  /* ----------------------------- beden / stok uyarısı ----------------------- */

  document.addEventListener('change', (event) => {
    const radio = event.target.closest('[data-size-radio]');
    if (!radio) return;
    const form = radio.closest('[data-cart-form]');
    if (!form) return;

    const stock = Number(radio.dataset.stock || 0);
    const threshold = Number(form.dataset.lowStockThreshold || 3);
    const qtyInput = form.querySelector('input[name="qty"]');
    if (qtyInput) {
      const max = Math.max(1, stock);
      qtyInput.max = max;
      if (Number(qtyInput.value) > max) qtyInput.value = max;
    }
    const msg = form.querySelector('[data-stock-msg]');
    if (msg) {
      if (stock > 0 && stock <= threshold) {
        msg.textContent = `Son ${stock} adet`;
        msg.hidden = false;
      } else {
        msg.hidden = true;
      }
    }
  });

  /* --------------------------------- sepete ekle ----------------------------- */

  document.addEventListener('submit', async (event) => {
    const form = event.target.closest('[data-cart-form]');
    if (!form) return;

    const submitter = event.submitter;
    const isBuyNow = submitter && submitter.name === 'action' && submitter.value === 'buy';
    if (isBuyNow) return; // "Hemen satın alın": klasik form gönderimiyle devam eder

    event.preventDefault();

    const variantInput = form.querySelector('input[name="variant_id"]:checked');
    if (!variantInput) {
      OS.toast('Lütfen bir beden seçin.', 'error');
      return;
    }
    const qtyInput = form.querySelector('input[name="qty"]');
    const qty = Math.max(1, Number(qtyInput?.value) || 1);
    const button = form.querySelector('[data-add-cart]');
    if (button) button.disabled = true;

    const data = await OS.api('/api/sepet/ekle', {
      method: 'POST',
      body: { variant_id: Number(variantInput.value), qty },
    });

    if (button) button.disabled = false;

    if (!data.ok) {
      OS.toast(data.error || 'Ürün sepete eklenemedi.', 'error');
      return;
    }

    OS.emit('cart:updated', data.cart);
    OS.toast('Ürün sepete eklendi.');
    const minicart = document.getElementById('minicart');
    if (minicart) OS.openLayer(minicart);
  });

  /* --------------------------------- favoriler ------------------------------- */

  function syncWishBubble(count) {
    const link = document.querySelector('a.icon-btn[href="/favorilerim"]');
    if (!link) return;
    let bubble = link.querySelector('.count');
    if (count > 0) {
      if (!bubble) {
        bubble = document.createElement('span');
        bubble.className = 'count';
        link.appendChild(bubble);
      }
      bubble.textContent = String(count);
    } else if (bubble) {
      bubble.remove();
    }
  }

  document.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-wish]');
    if (!btn) return;
    event.preventDefault();
    const productId = Number(btn.dataset.wish);
    if (!productId) return;

    btn.disabled = true;
    const data = await OS.api('/api/favori', { method: 'POST', body: { product_id: productId } });
    btn.disabled = false;

    if (!data.ok) {
      OS.toast(data.error || 'İşlem gerçekleştirilemedi.', 'error');
      return;
    }

    document.querySelectorAll(`[data-wish="${productId}"]`).forEach((el) => {
      el.classList.toggle('is-active', data.active);
      el.setAttribute('aria-pressed', data.active ? 'true' : 'false');
      const label = el.querySelector('span');
      if (label) label.textContent = data.active ? 'Favorilerde' : 'Favorilere Ekle';
    });

    OS.toast(data.active ? 'Favorilere eklendi.' : 'Favorilerden çıkarıldı.');
    syncWishBubble(data.count);
  });

  /* --------------------------------- hızlı bakış ------------------------------ */

  let quickviewModal = null;

  function ensureQuickviewModal() {
    if (quickviewModal) return quickviewModal;
    quickviewModal = document.createElement('div');
    quickviewModal.className = 'modal';
    quickviewModal.id = 'quickview-modal';
    quickviewModal.innerHTML = '<div class="modal-backdrop" data-close></div><div class="modal-panel qv-panel" data-qv-body></div>';
    document.body.appendChild(quickviewModal);
    return quickviewModal;
  }

  document.addEventListener('click', async (event) => {
    const trigger = event.target.closest('[data-quickview]');
    if (!trigger) return;
    event.preventDefault();

    const slug = trigger.dataset.quickview;
    const modal = ensureQuickviewModal();
    const body = modal.querySelector('[data-qv-body]');
    body.innerHTML = '<div class="qv-loading"><span class="spinner"></span></div>';
    OS.openLayer(modal);

    const data = await OS.api(`/api/quickview/${encodeURIComponent(slug)}`);
    if (!data.ok) {
      body.innerHTML = '<p class="muted" style="padding:30px">Ürün yüklenemedi.</p>';
      return;
    }
    body.innerHTML = data.html;
  });

  /* ---------------------------------- paylaş ---------------------------------- */

  document.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-share]');
    if (!btn) return;
    const url = btn.dataset.share || window.location.href;
    const title = document.title;

    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        /* kullanıcı paylaşımı iptal etti */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      OS.toast('Bağlantı kopyalandı.');
    } catch {
      OS.toast('Bağlantı kopyalanamadı.', 'error');
    }
  });
})();
