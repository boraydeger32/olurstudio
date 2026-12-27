/* ---- 00-core.js ---- */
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


/* ---- 10-chrome.js ---- */
/* =========================================================
   Kabuk davranışları: şerit kaydırma, hero slayt, arama önerisi,
   çerez bildirimi
   Sahibi: çekirdek.
   ========================================================= */

(() => {
  'use strict';
  const OS = window.OS;

  /* -------------------------------- şeritler ------------------------------ */

  function setupShelf(track) {
    const section = track.closest('.shelf-section');
    if (!section) return;
    const dots = section.querySelector('[data-dots]');
    const prev = section.querySelector('[data-prev]');
    const next = section.querySelector('[data-next]');
    if (!track.children.length) return;

    const pageWidth = () => track.clientWidth || 1;
    const pageCount = () => Math.max(1, Math.ceil(track.scrollWidth / pageWidth()));

    function sync() {
      const index = Math.round(track.scrollLeft / pageWidth());
      if (dots) {
        Array.from(dots.children).forEach((dot, i) =>
          dot.setAttribute('aria-current', i === index ? 'true' : 'false')
        );
      }
      if (prev) prev.disabled = track.scrollLeft < 4;
      if (next) next.disabled = track.scrollLeft + pageWidth() >= track.scrollWidth - 4;
    }

    function buildDots() {
      if (!dots) return sync();
      dots.innerHTML = '';
      const total = pageCount();
      if (total > 1) {
        for (let i = 0; i < total; i++) {
          const button = document.createElement('button');
          button.type = 'button';
          button.setAttribute('aria-label', `${i + 1}. sayfa`);
          button.addEventListener('click', () => track.scrollTo({ left: i * pageWidth(), behavior: 'smooth' }));
          dots.appendChild(button);
        }
      }
      sync();
    }

    if (prev) prev.addEventListener('click', () => track.scrollBy({ left: -pageWidth(), behavior: 'smooth' }));
    if (next) next.addEventListener('click', () => track.scrollBy({ left: pageWidth(), behavior: 'smooth' }));
    track.addEventListener('scroll', () => window.requestAnimationFrame(sync), { passive: true });
    window.addEventListener('resize', OS.debounce(buildDots, 150));
    buildDots();
  }

  document.querySelectorAll('[data-shelf]').forEach(setupShelf);

  /* ------------------------------- hero slayt ----------------------------- */

  const hero = document.querySelector('[data-hero]');
  if (hero) {
    const slides = Array.from(hero.querySelectorAll('.hero-slide'));
    const dots = hero.querySelector('[data-hero-dots]');
    let index = 0;
    let timer = null;

    if (slides.length > 1) {
      if (dots) {
        slides.forEach((_, i) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.setAttribute('aria-label', `${i + 1}. görsel`);
          button.addEventListener('click', () => go(i, true));
          dots.appendChild(button);
        });
      }

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      function go(next, manual) {
        index = (next + slides.length) % slides.length;
        slides.forEach((slide, i) => slide.classList.toggle('is-active', i === index));
        if (dots) {
          Array.from(dots.children).forEach((dot, i) =>
            dot.setAttribute('aria-current', i === index ? 'true' : 'false')
          );
        }
        if (manual) restart();
      }

      function restart() {
        clearInterval(timer);
        if (!reduced) timer = setInterval(() => go(index + 1), 6500);
      }

      go(0, false);
      restart();
      hero.addEventListener('mouseenter', () => clearInterval(timer));
      hero.addEventListener('mouseleave', restart);
    }
  }

  /* ------------------------------ arama önerisi --------------------------- */

  const searchOverlay = document.getElementById('search');
  if (searchOverlay) {
    const input = searchOverlay.querySelector('input[name="q"]');
    const box = searchOverlay.querySelector('[data-suggest]');

    const run = OS.debounce(async () => {
      const query = input.value.trim();
      if (query.length < 2) {
        box.classList.remove('is-visible');
        box.innerHTML = '';
        return;
      }
      const data = await OS.api(`/api/arama?q=${encodeURIComponent(query)}`);
      if (!data.ok || !data.products.length) {
        box.innerHTML = '<p class="muted" style="font-size:13px">Sonuç bulunamadı.</p>';
        box.classList.add('is-visible');
        return;
      }
      box.innerHTML = data.products
        .map(
          (p) => `<a class="suggest-row" href="/products/${p.slug}">
            <img src="${p.image}" alt="" loading="lazy">
            <span>${p.title}<br><span class="muted" style="font-size:11px">${p.color || ''}</span></span>
            <span>${OS.money(p.price)}</span>
          </a>`
        )
        .join('');
      box.classList.add('is-visible');
    }, 220);

    if (input && box) input.addEventListener('input', run);
  }

  /* ----------------------------- çerez bildirimi -------------------------- */

  const cookie = document.querySelector('[data-cookie]');
  if (cookie) {
    const KEY = 'os_cookie_ok';
    if (!localStorage.getItem(KEY)) {
      setTimeout(() => cookie.classList.add('is-visible'), 900);
    }
    cookie.addEventListener('click', (event) => {
      const button = event.target.closest('[data-cookie-accept], [data-cookie-reject]');
      if (!button) return;
      localStorage.setItem(KEY, button.hasAttribute('data-cookie-accept') ? 'all' : 'essential');
      cookie.classList.remove('is-visible');
    });
  }

  /* ------------------------------ başlık durumu --------------------------- */

  const header = document.querySelector('.header');
  if (header) {
    const overlay = document.body.classList.contains('hero-header');
    const heroEl = overlay ? document.querySelector('.hero') : null;

    function syncHeader() {
      const y = window.scrollY;
      header.classList.toggle('is-stuck', y > 10);
      if (!heroEl) return;
      // Hero'nun alt kenarı başlığın altına girdiğinde zemin krem olur.
      const bottom = heroEl.getBoundingClientRect().bottom;
      header.classList.toggle('is-solid', bottom <= header.offsetHeight + 1);
    }

    syncHeader();
    window.addEventListener('scroll', syncHeader, { passive: true });
    window.addEventListener('resize', OS.debounce(syncHeader, 120));
  }
})();


/* ---- 40-catalog.js ---- */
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


/* ---- 50-product.js ---- */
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


/* ---- 60-checkout.js ---- */
/* =========================================================
   Sepet, mini sepet, kupon/kargo yardımcıları ve ödeme adımları
   Sahibi: sepet/ödeme modülü.
   ========================================================= */

(() => {
  'use strict';
  const OS = window.OS;
  if (!OS) return;

  /* ------------------------------ sepet sayacı ---------------------------- */

  function updateCartCount(cart) {
    document.querySelectorAll('[data-cart-count]').forEach((el) => {
      el.textContent = cart.count;
      if (cart.count > 0) el.removeAttribute('hidden');
      else el.setAttribute('hidden', '');
    });
  }

  OS.on('cart:updated', updateCartCount);

  /* -------------------------------- mini sepet ----------------------------- */

  const minicart = document.getElementById('minicart');
  const minicartBody = minicart ? minicart.querySelector('[data-minicart-body]') : null;

  async function loadMinicart() {
    if (!minicartBody) return;
    const data = await OS.api('/api/sepet');
    if (!data.ok) return;
    minicartBody.innerHTML = data.cart.html;
  }

  if (minicart) {
    OS.on('layer:open', (el) => {
      if (el === minicart) loadMinicart();
    });
    OS.on('cart:updated', () => {
      if (minicart.classList.contains('is-open')) loadMinicart();
    });
  }

  /* --------------------------- sepet satırı AJAX --------------------------- */

  async function updateLine(variantId, qty) {
    const data = await OS.api('/api/sepet/guncelle', { method: 'POST', body: { variant_id: variantId, qty } });
    if (!data.ok) {
      OS.toast(data.error || 'Sepet güncellenemedi.', 'error');
      return;
    }
    OS.emit('cart:updated', data.cart);
    if (window.location.pathname === '/sepet') window.location.reload();
  }

  async function removeLine(variantId) {
    const data = await OS.api('/api/sepet/sil', { method: 'POST', body: { variant_id: variantId } });
    if (!data.ok) {
      OS.toast(data.error || 'Ürün kaldırılamadı.', 'error');
      return;
    }
    OS.emit('cart:updated', data.cart);
    OS.toast('Ürün sepetten kaldırıldı.');
    if (window.location.pathname === '/sepet') window.location.reload();
  }

  document.addEventListener('change', (event) => {
    const input = event.target.closest('[data-qty] input[name="qty"]');
    if (!input) return;
    const box = input.closest('[data-qty]');
    const variantId = box && box.dataset.variant;
    if (!variantId) return;
    updateLine(variantId, input.value);
  });

  document.addEventListener('click', (event) => {
    const removeBtn = event.target.closest('[data-remove]');
    if (!removeBtn) return;
    const variantId = removeBtn.dataset.remove;
    if (!variantId) return;
    if (removeBtn.closest('form')) event.preventDefault();
    removeLine(variantId);
  });

  /* ---------------------------- kayıtlı adres seçimi ------------------------ */

  const addressSelect = document.querySelector('[data-address-select]');
  if (addressSelect) {
    addressSelect.addEventListener('change', () => {
      const option = addressSelect.selectedOptions[0];
      const form = addressSelect.closest('form');
      if (!form || !option) return;
      const set = (name, value) => {
        const field = form.querySelector(`[name="${name}"]`);
        if (field) field.value = value || '';
      };
      if (option.value) {
        set('ship_address', option.dataset.address);
        set('ship_district', option.dataset.district);
        set('ship_city', option.dataset.city);
        set('ship_zip', option.dataset.zip);
      }
    });
  }

  /* ------------------------------ ödeme adımları ---------------------------- */

  const checkoutForm = document.getElementById('checkout-form');
  if (checkoutForm) {
    const steps = Array.from(checkoutForm.querySelectorAll('.checkout-step'));
    const indicators = Array.from(document.querySelectorAll('[data-step-indicator]'));

    function syncIndicator(stepName) {
      indicators.forEach((li) => {
        if (li.dataset.stepIndicator === stepName) li.setAttribute('aria-current', 'step');
        else li.removeAttribute('aria-current');
      });
    }

    function applyOpenState(targetStep) {
      const targetIndex = steps.indexOf(targetStep);
      steps.forEach((el, index) => {
        el.open = el === targetStep || el.hasAttribute('data-has-error');
        const edit = el.querySelector('[data-step-edit]');
        if (edit) edit.hidden = el.open || index >= targetIndex;
      });
    }

    function openStep(targetStep) {
      applyOpenState(targetStep);
      syncIndicator(targetStep.dataset.step);
      targetStep.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    const initialIndicator = document.querySelector('[data-step-indicator][aria-current]');
    const initialStep = steps.find((el) => el.dataset.step === (initialIndicator?.dataset.stepIndicator || 'contact'));
    applyOpenState(initialStep || steps[0]);

    checkoutForm.querySelectorAll('[data-step-next]').forEach((button) => {
      button.addEventListener('click', () => {
        const current = button.closest('.checkout-step');
        const fields = current.querySelectorAll('input, select, textarea');
        for (const field of fields) {
          if (typeof field.checkValidity === 'function' && !field.checkValidity()) {
            field.reportValidity();
            return;
          }
        }
        const index = steps.indexOf(current);
        const next = steps[index + 1];
        if (next) openStep(next);
      });
    });

    checkoutForm.querySelectorAll('[data-step-edit]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const step = button.closest('.checkout-step');
        if (step) openStep(step);
      });
    });

    steps.forEach((el) => {
      el.addEventListener('toggle', () => {
        if (el.open) syncIndicator(el.dataset.step);
      });
    });
  }

  /* --------------------------- mobil sipariş özeti --------------------------- */

  const summaryToggle = document.querySelector('[data-summary-toggle]');
  const summaryBody = document.querySelector('[data-summary-body]');
  if (summaryToggle && summaryBody) {
    summaryBody.classList.add('is-collapsed');
    summaryToggle.setAttribute('aria-expanded', 'false');
    summaryToggle.addEventListener('click', () => {
      const collapsed = summaryBody.classList.toggle('is-collapsed');
      summaryToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    });
  }

  /* --------------------------------- yazdır ---------------------------------- */

  document.querySelectorAll('[data-print]').forEach((button) => {
    button.addEventListener('click', () => window.print());
  });

  /* -------------------------- hata özetine odaklan ---------------------------- */

  const errorSummary = document.querySelector('[data-error-summary]');
  if (errorSummary) errorSummary.focus();
})();
