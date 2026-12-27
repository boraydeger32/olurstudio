/**
 * Küçük HTML şablon yardımcıları.
 * `html` tagged template: interpolasyonlar otomatik escape edilir.
 * Escape istemediğin yerlerde `raw(...)` kullan.
 */

const RAW = Symbol('raw-html');

export function raw(value) {
  return { [RAW]: true, value: String(value ?? '') };
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function render(value) {
  if (value === null || value === undefined || value === false) return '';
  if (Array.isArray(value)) return value.map(render).join('');
  if (typeof value === 'object' && value[RAW]) return value.value;
  return escapeHtml(value);
}

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) {
    out += render(values[i]) + strings[i + 1];
  }
  return raw(out);
}

/** Şablon sonucunu string'e çevirir. */
export function toString(value) {
  return render(value);
}

/** 1599 -> "1.599,00" */
export function money(amount) {
  const n = Number(amount) || 0;
  return n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** 1599 -> "1.599,00TL" */
export function price(amount, suffix = 'TL') {
  return `${money(amount)}${suffix}`;
}

export function slugify(text) {
  const map = { ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', İ: 'i', ö: 'o', Ö: 'o', ş: 's', Ş: 's', ü: 'u', Ü: 'u' };
  return String(text ?? '')
    .split('')
    .map((ch) => map[ch] ?? ch)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function formatDate(value) {
  if (!value) return '';
  const d = new Date(String(value).replace(' ', 'T') + (String(value).includes('Z') ? '' : 'Z'));
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' });
}
