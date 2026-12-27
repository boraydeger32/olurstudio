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
