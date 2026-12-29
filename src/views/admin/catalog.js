import { html, price, formatDate } from '../../lib/html.js';
import { pageTitle, card, adminPagination, pageHelp } from './shell.js';
import { stars } from '../layout.js';

/**
 * Yönetim paneli — ürün, koleksiyon ve medya görünümleri.
 * Sahibi: katalog modülü.
 */

/* ======================================================================== */
/* yardımcılar                                                              */
/* ======================================================================== */

const SORT_LABELS = {
  position: 'Varsayılan sıra',
  newest: 'En yeni',
  price_asc: 'Fiyat: Artan',
  price_desc: 'Fiyat: Azalan',
  title: 'İsme göre',
  popular: 'En çok görüntülenen',
  rating: 'En yüksek puan',
  stock_asc: 'Stok: Azdan çoğa',
  stock_desc: 'Stok: Çoktan aza',
};

function formatSize(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function buildListUrl(base, params, overrides = {}) {
  const merged = { ...params, ...overrides };
  const qs = Object.entries(merged)
    .filter(([, value]) => value !== '' && value !== null && value !== undefined && value !== 0)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
  return qs ? `${base}?${qs}` : base;
}

/* ======================================================================== */
/* ürün listesi                                                             */
/* ======================================================================== */

export function productListView(ctx, opts) {
  const {
    products, total, page, totalPages, search, collectionId, status, stock, sort, collections,
  } = opts;
  const { settings } = ctx;
  const params = { q: search, collection: collectionId || '', status, stock, sort };

  return html`
    ${pageTitle('Ürünler', {
      sub: `${total} kayıt`,
      actions: html`<a class="btn" href="/admin/urunler/yeni">+ Yeni ürün</a>`,
    })}

    <form class="toolbar" method="get">
      <input type="search" name="q" value="${search}" placeholder="Ürün, renk, etiket ara…" />
      <select name="collection">
        <option value="">Tüm koleksiyonlar</option>
        ${collections.map(
          (c) => html`<option value="${c.id}" ${Number(collectionId) === c.id ? 'selected' : ''}>${c.title}</option>`
        )}
      </select>
      <select name="status">
        <option value="">Tüm durumlar</option>
        <option value="active" ${status === 'active' ? 'selected' : ''}>Yayında</option>
        <option value="draft" ${status === 'draft' ? 'selected' : ''}>Taslak</option>
      </select>
      <select name="stock">
        <option value="">Tüm stoklar</option>
        <option value="in" ${stock === 'in' ? 'selected' : ''}>Stokta</option>
        <option value="out" ${stock === 'out' ? 'selected' : ''}>Tükendi</option>
      </select>
      <select name="sort">
        ${Object.entries(SORT_LABELS).map(
          ([key, label]) => html`<option value="${key}" ${sort === key ? 'selected' : ''}>${label}</option>`
        )}
      </select>
      <button class="btn ghost sm" type="submit">Filtrele</button>
      ${search || collectionId || status || stock
        ? html`<a class="btn ghost sm" href="/admin/urunler">Temizle</a>`
        : ''}
    </form>

    <form method="post" action="/admin/urunler/toplu" id="product-bulk-form">
      <input type="hidden" name="_csrf" value="${ctx.csrf}" />

      <div class="bulk-bar" data-bulk-bar hidden>
        <span><strong data-bulk-count>0</strong> ürün seçildi</span>
        <select name="action">
          <option value="publish">Yayınla</option>
          <option value="draft">Taslağa al</option>
          <option value="collection">Koleksiyona ata</option>
          <option value="delete">Sil</option>
        </select>
        <select name="collection_id">
          <option value="">— Koleksiyon seç —</option>
          ${collections.map((c) => html`<option value="${c.id}">${c.title}</option>`)}
        </select>
        <button class="btn sm" type="submit" data-confirm="Seçili ürünlerde bu işlem uygulansın mı?">Uygula</button>
      </div>

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th><input type="checkbox" data-check-all /></th>
              <th></th>
              <th>Ürün</th>
              <th>Koleksiyon</th>
              <th>Fiyat</th>
              <th>Stok</th>
              <th>Durum</th>
              <th class="right">Görüntülenme</th>
              <th>Puan</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${products.length
              ? products.map(
                  (p) => html`<tr>
                    <td><input type="checkbox" name="ids" value="${p.id}" /></td>
                    <td><img class="thumb" src="${p.image || '/img/placeholder.svg'}" alt="" /></td>
                    <td>
                      <a href="/admin/urunler/${p.id}"><strong>${p.title}</strong></a>
                      <div class="muted">${p.color || '—'} · /${p.slug}</div>
                    </td>
                    <td class="muted">${p.collection_title || '—'}</td>
                    <td class="nowrap num">${price(p.price, settings.currency_suffix)}</td>
                    <td><span class="badge ${p.total_stock > 0 ? 'on' : 'off'}">${p.total_stock}</span></td>
                    <td><span class="badge ${p.is_active ? 'on' : 'off'}">${p.is_active ? 'Yayında' : 'Taslak'}</span></td>
                    <td class="right num">${p.view_count}</td>
                    <td>${stars(p.rating_avg, p.rating_count)}</td>
                    <td class="right nowrap">
                      <a class="btn ghost sm" href="/products/${p.slug}" target="_blank" rel="noopener">Gör</a>
                      <a class="btn ghost sm" href="/admin/urunler/${p.id}">Düzenle</a>
                      <button class="btn ghost sm" type="submit" formaction="/admin/urunler/${p.id}/kopyala"
                        formmethod="post">Kopyala</button>
                    </td>
                  </tr>`
                )
              : html`<tr><td colspan="10"><div class="empty-state">Ürün bulunamadı.</div></td></tr>`}
          </tbody>
        </table>
      </div>
    </form>

    ${adminPagination(page, totalPages, (n) => buildListUrl('/admin/urunler', params, { page: n }))}
  `;
}

/* ======================================================================== */
/* ürün formu                                                               */
/* ======================================================================== */

function variantRow(variant, index) {
  return html`
    <div class="variant-row" data-variant>
      <input type="hidden" name="variant_id_${index}" value="${variant.id ?? ''}" />
      <input type="text" name="variant_size_${index}" value="${variant.size ?? ''}" placeholder="XS / S / M / L" />
      <input type="number" name="variant_stock_${index}" value="${variant.stock ?? 0}" min="0" />
      <input type="text" name="variant_sku_${index}" value="${variant.sku ?? ''}" placeholder="Stok kodu" />
      <input type="text" name="variant_barcode_${index}" value="${variant.barcode ?? ''}" placeholder="Barkod" />
      <input type="number" name="variant_position_${index}" value="${variant.position ?? index}" />
      <button class="icon-del" type="button" data-remove-variant title="Satırı kaldır">×</button>
    </div>
  `;
}

function imageItem(img, index) {
  return html`
    <div class="img-item ${index === 0 ? 'is-cover' : ''}" draggable="true" data-img-item data-id="${img.id}">
      <div class="img-item-media">
        <img src="${img.url}" alt="${img.alt || ''}" />
        <span class="cover-badge">Kapak</span>
        <span class="drag-handle" title="Sürükleyip sırala">⠿</span>
      </div>
      <input type="hidden" class="img-pos" name="image_pos_${img.id}" value="${img.position ?? index}" />
      <input type="text" name="image_alt_${img.id}" value="${img.alt || ''}" placeholder="Alt metin" />
      <label class="del"><input type="checkbox" name="image_delete" value="${img.id}" /> Sil</label>
    </div>
  `;
}

export function productFormView(ctx, { product = null, collections, images = [], variants = [] }) {
  const isNew = !product;
  const v = (key, fallback = '') => (product ? (product[key] ?? fallback) : fallback);
  const checked = (key, defaultOn = false) => (isNew ? defaultOn : !!v(key));
  const currentCollection = collections.find((c) => c.id === v('collection_id'));

  return html`
    ${pageTitle(isNew ? 'Yeni Ürün' : v('title'), {
      sub: isNew ? 'Mağazaya yeni bir ürün ekleyin' : `/products/${v('slug')}`,
      actions: html`<a class="btn ghost" href="/admin/urunler">Listeye dön</a>`,
    })}

    <form method="post" action="${isNew ? '/admin/urunler/yeni' : `/admin/urunler/${product.id}`}"
      enctype="multipart/form-data" data-product-form>
      <input type="hidden" name="_csrf" value="${ctx.csrf}" />

      <div class="layout-2">
        <div>
          <div class="tabs" data-tabs>
            <div class="tab-nav" role="tablist">
              <button type="button" class="is-active" data-tab-btn="general">Genel</button>
              <button type="button" data-tab-btn="pricing">Fiyat &amp; Stok</button>
              <button type="button" data-tab-btn="images">Görseller</button>
              <button type="button" data-tab-btn="seo">SEO</button>
              <button type="button" data-tab-btn="settings">Ayarlar</button>
            </div>

            <div class="tab-panel is-active" data-tab-panel="general">
              ${card(
                'Genel bilgiler',
                html`<div class="form-grid">
                  <div class="form-grid cols-2">
                    <label class="field"><span>Ürün adı *</span>
                      <input type="text" name="title" required value="${v('title')}" /></label>
                    <label class="field"><span>Bağlantı adresi</span>
                      <input type="text" name="slug" value="${v('slug')}" placeholder="otomatik oluşturulur" />
                      <span class="hint">Ürünün site adresinin sonundaki kısım. Boş bırakırsan ürün adından üretilir.</span></label>
                  </div>
                  <div class="form-grid cols-3">
                    <label class="field"><span>Renk adı</span>
                      <input type="text" name="color" value="${v('color')}" placeholder="Siyah / Kahve / Beyaz" /></label>
                    <label class="field color-field"><span>Renk kodu</span>
                      <input type="color" name="color_hex" value="${v('color_hex') || '#3e2b27'}" /></label>
                    <label class="field"><span>Koleksiyon</span>
                      <select name="collection_id">
                        <option value="">— Seçilmedi —</option>
                        ${collections.map(
                          (c) => html`<option value="${c.id}" ${v('collection_id') === c.id ? 'selected' : ''}>
                            ${c.title}</option>`
                        )}
                      </select></label>
                  </div>
                  <label class="field"><span>Kısa açıklama (ürün kartında görünür)</span>
                    <input type="text" name="subtitle" value="${v('subtitle')}" placeholder="Ürün kartında görünür" /></label>
                  <label class="field"><span>Açıklama</span><textarea name="description">${v('description')}</textarea></label>
                  <label class="field"><span>Etiketler (virgülle ayır)</span>
                    <input type="text" name="tags" value="${v('tags')}" placeholder="yeni, keten, yazlık (virgülle ayırın)" />
                    <span class="hint">Arama ve filtrelemede kullanılır. Örn: bodysuit, kare yaka, indirim</span></label>
                  <div class="form-grid cols-2">
                    <label class="field"><span>Kumaş</span><textarea name="fabric">${v('fabric')}</textarea></label>
                    <label class="field"><span>Bakım</span><textarea name="care">${v('care')}</textarea></label>
                  </div>
                  <label class="field"><span>Ölçü tablosu</span>
                    <textarea name="size_table" placeholder="Satır satır ölçüler">${v('size_table')}</textarea></label>
                </div>`
              )}
            </div>

            <div class="tab-panel" data-tab-panel="pricing">
              ${card(
                'Fiyat',
                html`<div class="form-grid cols-3">
                    <label class="field"><span>Satış fiyatı *</span>
                      <input type="number" name="price" step="0.01" min="0" required
                        value="${v('price', 0)}" data-price /></label>
                    <label class="field"><span>Eski fiyat (indirim göstergesi)</span>
                      <input type="number" name="compare_price" step="0.01" min="0"
                        value="${v('compare_price', 0)}" data-compare-price />
                      <span class="hint">Satış fiyatından yüksek yazarsan ürün kartında üstü çizili görünür ve indirim rozeti çıkar. 0 = kapalı.</span></label>
                    <label class="field"><span>Maliyet (yalnızca sana görünür)</span>
                      <input type="number" name="cost" step="0.01" min="0" value="${v('cost', 0)}" data-cost /></label>
                  </div>
                  <div class="margin-box" data-margin-box>
                    <span>Kâr marjı</span><strong data-margin-value>—</strong>
                  </div>`
              )}
              ${card(
                'Bedenler ve stok',
                html`<div class="variant-row variant-head">
                    <span>Beden</span><span>Stok</span><span>SKU</span><span>Barkod</span><span>Sıra</span><span></span>
                  </div>
                  <div id="variants" data-variants data-next-index="${variants.length}">
                    ${variants.map((variant, i) => variantRow(variant, i))}
                  </div>
                  <div class="actions" style="margin-top:12px">
                    <button class="btn ghost sm" type="button" data-add-variant>+ Beden ekle</button>
                    <button class="btn ghost sm" type="button" data-add-standard-sizes>
                      Standart bedenleri ekle (XS, S, M, L, XL)
                    </button>
                  </div>
                  <template data-variant-template>${variantRow({ id: '', size: '', stock: 0, sku: '', barcode: '', position: 0 }, '__i__')}</template>`
              )}
            </div>

            <div class="tab-panel" data-tab-panel="images">
              ${card(
                'Görseller',
                html`${images.length
                    ? html`<div class="img-list" data-img-list>
                        ${images.map((img, i) => imageItem(img, i))}
                      </div>`
                    : html`<p class="muted" style="margin-top:0">Henüz görsel yok. Kaydettikten sonra buradan sıralayabilirsiniz.</p>`}
                  <div class="form-grid" style="margin-top:16px">
                    <div class="form-grid cols-2">
                      <label class="field"><span>Görsel yükle (birden fazla seçebilirsiniz)</span>
                        <input type="file" name="images" accept="image/*" multiple /></label>
                      <div class="field">
                        <span>Medya kütüphanesi</span>
                        <button class="btn ghost" type="button" data-modal="media-picker">Medya kütüphanesinden seç</button>
                      </div>
                    </div>
                    <label class="field"><span>veya görsel adresleri (her satıra bir URL)</span>
                      <textarea name="image_urls" placeholder="https://…" data-image-urls></textarea></label>
                  </div>`
              )}
            </div>

            <div class="tab-panel" data-tab-panel="seo">
              ${card(
                'Arama motoru görünümü',
                html`<div class="form-grid">
                    <label class="field"><span>SEO başlığı</span>
                      <input type="text" name="seo_title" value="${v('seo_title')}" data-seo-title
                        placeholder="${v('title') || 'Ürün adı'}" /></label>
                    <div class="char-counter" data-counter-for="seo_title" data-limit="60"></div>
                    <label class="field"><span>SEO açıklaması</span>
                      <textarea name="seo_description" data-seo-desc
                        placeholder="${v('subtitle') || 'Kısa açıklama'}">${v('seo_description')}</textarea></label>
                    <div class="char-counter" data-counter-for="seo_description" data-limit="160"></div>
                  </div>
                  <div class="seo-preview" data-seo-preview>
                    <div class="seo-preview-url">${ctx.settings.site_url || ctx.settings.site_domain}
                      › products › <span data-seo-preview-slug>${v('slug') || 'urun-adi'}</span></div>
                    <div class="seo-preview-title" data-seo-preview-title>${v('seo_title') || v('title') || 'Ürün adı'}</div>
                    <div class="seo-preview-desc" data-seo-preview-desc>${v('seo_description') || v('subtitle') || 'Kısa açıklama burada görünür.'}</div>
                  </div>`
              )}
            </div>

            <div class="tab-panel" data-tab-panel="settings">
              ${card(
                'Yayın ayarları',
                html`<div class="form-grid">
                  <label class="check"><input type="checkbox" name="is_active" value="1" ${checked('is_active', true) ? 'checked' : ''} />
                    Mağazada yayında</label>
                  <label class="check"><input type="checkbox" name="is_new" value="1" ${checked('is_new') ? 'checked' : ''} />
                    "Yeni Gelenler" rozetinde göster</label>
                  <label class="check"><input type="checkbox" name="is_featured" value="1" ${checked('is_featured') ? 'checked' : ''} />
                    Öne çıkan ürünlerde göster</label>
                  <label class="field" style="max-width:160px"><span>Sıra</span>
                    <input type="number" name="position" value="${v('position', 0)}" /></label>
                </div>`
              )}
            </div>
          </div>
        </div>

        <div>
          ${card(
            'Durum',
            html`<div style="display:grid;gap:10px;font-size:13px">
              <span class="badge ${v('is_active', true) ? 'on' : 'off'}" style="width:fit-content">
                ${isNew || v('is_active', true) ? 'Yayında' : 'Taslak'}</span>
              ${!isNew
                ? html`<div class="muted">Görüntülenme: ${v('view_count', 0)}</div>
                    <div class="muted">${stars(v('rating_avg', 0), v('rating_count', 0))}</div>
                    <div class="muted">Eklenme: ${formatDate(v('created_at'))}</div>`
                : ''}
            </div>`
          )}
          ${card(
            'Koleksiyon',
            currentCollection
              ? html`<a class="btn ghost sm" href="/admin/koleksiyonlar/${currentCollection.id}">${currentCollection.title}</a>`
              : html`<p class="muted" style="margin:0">Henüz bir koleksiyon seçilmedi.</p>`
          )}
          ${!isNew
            ? card(
                'Önizleme',
                html`<a class="btn ghost" href="/products/${v('slug')}" target="_blank" rel="noopener">
                  Mağazada görüntüle ↗</a>`
              )
            : ''}
          ${!isNew
            ? card(
                'İşlemler',
                html`<div class="actions" style="flex-direction:column;align-items:stretch">
                  <button class="btn ghost" type="submit" formaction="/admin/urunler/${product.id}/kopyala"
                    formmethod="post">Ürünü kopyala</button>
                  <button class="btn danger" type="submit" formaction="/admin/urunler/${product.id}/sil"
                    formmethod="post" data-confirm="Bu ürün ve tüm görselleri kalıcı olarak silinsin mi?">Ürünü sil</button>
                </div>`
              )
            : ''}
        </div>
      </div>

      <div class="sticky-actions"><button class="btn" type="submit">Kaydet</button></div>
    </form>

    ${mediaPickerModal()}
  `;
}

function mediaPickerModal() {
  return html`
    <div class="modal" id="media-picker">
      <div class="modal-backdrop" data-modal-close></div>
      <div class="modal-panel">
        <div class="page-title" style="margin-bottom:14px">
          <div><h1 style="font-size:16px">Medya kütüphanesi</h1><div class="sub">Eklemek istediğiniz görselleri seçin</div></div>
          <button class="btn ghost sm" type="button" data-modal-close>Kapat</button>
        </div>
        <div class="media-picker-grid" data-media-picker-grid>
          <p class="muted">Yükleniyor…</p>
        </div>
        <div class="sticky-actions" style="position:static;background:none;border:0;padding-top:16px">
          <button class="btn" type="button" data-media-picker-confirm>Seçilenleri ekle</button>
        </div>
      </div>
    </div>
  `;
}

/* ======================================================================== */
/* koleksiyonlar                                                           */
/* ======================================================================== */

export function collectionListView(ctx, { collections }) {
  return html`
    ${pageTitle('Koleksiyonlar', {
      sub: `${collections.length} kayıt`,
      actions: html`<a class="btn" href="/admin/koleksiyonlar/yeni">+ Yeni koleksiyon</a>`,
    })}
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th></th><th>Başlık</th><th class="right">Ürün</th><th>Ana sayfa</th><th>Durum</th><th></th></tr></thead>
        <tbody>
          ${collections.length
            ? collections.map(
                (c) => html`<tr>
                  <td><img class="thumb" src="${c.image || '/img/placeholder.svg'}" alt="" /></td>
                  <td><a href="/admin/koleksiyonlar/${c.id}"><strong>${c.title}</strong></a>
                    <div class="muted">/collections/${c.slug}</div></td>
                  <td class="right num">${c.product_count ?? '—'}</td>
                  <td><span class="badge ${c.featured ? 'on' : ''}">${c.featured ? 'Gösteriliyor' : 'Hayır'}</span></td>
                  <td><span class="badge ${c.is_active ? 'on' : 'off'}">${c.is_active ? 'Yayında' : 'Gizli'}</span></td>
                  <td class="right nowrap">
                    <a class="btn ghost sm" href="/collections/${c.slug}" target="_blank" rel="noopener">Gör</a>
                    <a class="btn ghost sm" href="/admin/koleksiyonlar/${c.id}">Düzenle</a>
                  </td>
                </tr>`
              )
            : html`<tr><td colspan="6"><div class="empty-state">Koleksiyon yok.</div></td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}

export function collectionFormView(ctx, { collection = null, productCount = 0 }) {
  const isNew = !collection;
  const v = (key, fallback = '') => (collection ? (collection[key] ?? fallback) : fallback);

  return html`
    ${pageTitle(isNew ? 'Yeni Koleksiyon' : v('title'), {
      sub: isNew ? '' : `/collections/${v('slug')} · ${productCount} ürün`,
      actions: html`<a class="btn ghost" href="/admin/koleksiyonlar">Listeye dön</a>`,
    })}
    <form method="post" action="${isNew ? '/admin/koleksiyonlar/yeni' : `/admin/koleksiyonlar/${collection.id}`}"
      enctype="multipart/form-data">
      <input type="hidden" name="_csrf" value="${ctx.csrf}" />

      <div class="layout-2">
        <div>
          ${card(
            'Genel bilgiler',
            html`<div class="form-grid">
              <div class="form-grid cols-2">
                <label class="field"><span>Başlık *</span><input type="text" name="title" required value="${v('title')}" /></label>
                <label class="field"><span>Bağlantı adresi</span><input type="text" name="slug" value="${v('slug')}" />
                  <span class="hint">Boş bırakırsan başlıktan üretilir.</span></label>
              </div>
              <label class="field"><span>Açıklama</span><textarea name="description">${v('description')}</textarea></label>
            </div>`
          )}
          ${card(
            'Görseller',
            html`<div class="form-grid cols-2">
              <div>
                <span class="field-label">Kapak görseli</span>
                ${v('image') ? html`<img src="${v('image')}" alt="" class="cover-preview" />` : ''}
                <div class="form-grid" style="margin-top:8px">
                  <label class="field"><span>Yükle</span><input type="file" name="image" accept="image/*" /></label>
                  <label class="field"><span>veya adres</span><input type="text" name="image_url" value="${v('image')}" /></label>
                </div>
              </div>
              <div>
                <span class="field-label">Banner görseli</span>
                ${v('banner_image') ? html`<img src="${v('banner_image')}" alt="" class="cover-preview" />` : ''}
                <div class="form-grid" style="margin-top:8px">
                  <label class="field"><span>Yükle</span><input type="file" name="banner_image" accept="image/*" /></label>
                  <label class="field"><span>veya adres</span><input type="text" name="banner_url" value="${v('banner_image')}" /></label>
                </div>
              </div>
            </div>`
          )}
          ${card(
            'SEO',
            html`<div class="form-grid cols-2">
              <label class="field"><span>SEO başlığı</span><input type="text" name="seo_title" value="${v('seo_title')}" /></label>
              <label class="field"><span>SEO açıklaması</span><input type="text" name="seo_description" value="${v('seo_description')}" /></label>
            </div>`
          )}
        </div>
        <div>
          ${card(
            'Yayın',
            html`<div class="form-grid">
              <label class="field"><span>Sıra</span><input type="number" name="position" value="${v('position', 0)}" /></label>
              <label class="check"><input type="checkbox" name="featured" value="1" ${isNew || v('featured') ? 'checked' : ''} />
                Ana sayfada göster</label>
              <label class="check"><input type="checkbox" name="is_active" value="1" ${isNew || v('is_active') ? 'checked' : ''} />
                Yayında</label>
            </div>`
          )}
          ${!isNew
            ? card('', html`<a class="btn ghost" href="/collections/${v('slug')}" target="_blank" rel="noopener">
                Mağazada görüntüle ↗</a>`)
            : ''}
        </div>
      </div>

      <div class="sticky-actions">
        ${!isNew
          ? html`<button class="btn danger" type="submit" formaction="/admin/koleksiyonlar/${collection.id}/sil"
              formmethod="post" data-confirm="Koleksiyon silinsin mi? Ürünler silinmez, yalnızca koleksiyonsuz kalır.">Sil</button>`
          : ''}
        <button class="btn" type="submit">Kaydet</button>
      </div>
    </form>
  `;
}

/* ======================================================================== */
/* medya kütüphanesi                                                       */
/* ======================================================================== */

export function mediaView(ctx, { media }) {
  return html`
    ${pageTitle('Görsel Kitaplığı', { sub: `${media.length} görsel` })}

    ${pageHelp(
      'Siteye yüklediğin tüm görseller burada toplanır. Bir görselin adresini kopyalayıp ' +
        'ana sayfa bloklarında, koleksiyon kapaklarında veya ayarlardaki logo alanlarında ' +
        'kullanabilirsin.'
    )}

    ${card(
      'Görsel yükle',
      html`<form method="post" action="/admin/medya" enctype="multipart/form-data" data-upload-form>
        <input type="hidden" name="_csrf" value="${ctx.csrf}" />
        <label class="dropzone" data-dropzone>
          <input type="file" name="images" accept="image/*" multiple />
          <span>Görselleri buraya sürükleyin veya seçmek için tıklayın</span>
        </label>
        <div class="sticky-actions" style="position:static;background:none;border:0;padding-top:12px">
          <button class="btn" type="submit">Yükle</button>
        </div>
      </form>`
    )}

    <div class="media-grid">
      ${media.length
        ? media.map(
            (m) => html`<div class="media-item">
              <img src="${m.url}" alt="${m.alt || ''}" loading="lazy" />
              <div class="media-item-info">
                <div class="muted" title="${m.filename}">${m.filename || m.url.split('/').pop()}</div>
                <div class="muted">${formatSize(m.size)}</div>
              </div>
              <div class="media-item-actions">
                <button class="btn ghost sm" type="button" data-copy-url="${m.url}">Adresi kopyala</button>
                <form method="post" action="/admin/medya/${m.id}/sil">
                  <input type="hidden" name="_csrf" value="${ctx.csrf}" />
                  <button class="btn danger sm" type="submit" data-confirm="Bu görsel silinsin mi?">Sil</button>
                </form>
              </div>
            </div>`
          )
        : html`<div class="empty-state">Medya kütüphanesi boş.</div>`}
    </div>
  `;
}
