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
