import { html } from '../../lib/html.js';
import { pageTitle, card, pageHelp } from './shell.js';

/**
 * Panel içi yardım sayfası: her bölümün ne işe yaradığını ve sık yapılan
 * işlerin nasıl yapıldığını sade bir dille anlatır.
 * Sahibi: çekirdek.
 */

const SECTIONS = [
  {
    title: 'Panelde ne nerede?',
    items: [
      ['Genel Bakış', 'Cironun, sipariş sayının ve stok uyarılarının özeti. Mağaza yeni kurulduysa üstte "yayına hazırla" listesi çıkar.'],
      ['Siparişler', 'Gelen siparişleri görür, durumunu değiştirir, kargo takip numarası girer ve fatura yazdırırsın.'],
      ['Müşteriler', 'Üye olan müşteriler, sipariş geçmişleri, adresleri ve bıraktığın iç notlar.'],
      ['İndirim Kuponları', 'Yüzde, sabit tutar veya ücretsiz kargo kuponları oluşturursun.'],
      ['Ürünler', 'Ürün ekleme, düzenleme, fotoğraf yükleme, beden ve stok girme.'],
      ['Koleksiyonlar', 'Ürün grupları (Bodysuits, Tops gibi). Menüde ve ana sayfada bunlar görünür.'],
      ['Stok Takibi', 'Tüm bedenlerin stoğunu tek tabloda görür ve toplu güncellersin.'],
      ['Ürün Yorumları', 'Müşteri yorumlarını onaylar veya reddedersin.'],
      ['Ana Sayfa Düzeni', 'Ana sayfanın bloklarını (kapak görseli, ürün şeridi, banner…) sıralar ve düzenlersin.'],
      ['Bilgi Sayfaları', 'İade, gizlilik, mesafeli satış gibi yazı sayfaları.'],
      ['Görsel Kitaplığı', 'Yüklediğin tüm görseller. Adreslerini kopyalayıp başka yerlerde kullanırsın.'],
      ['Bülten Listesi', 'Bültene kaydolan e-posta adresleri.'],
      ['Mağaza Ayarları', 'Marka bilgileri, kargo ücreti, ödeme ve e-posta yapılandırması.'],
      ['Kargo Seçenekleri', 'Ödeme adımında çıkacak teslimat seçenekleri ve ücretleri.'],
      ['Giden E-postalar', 'Sistemin gönderdiği otomatik e-postaların kaydı.'],
    ],
  },
];

const TASKS = [
  {
    title: 'Yeni ürün nasıl eklenir?',
    steps: [
      'Ürünler → “Yeni ürün” düğmesine bas.',
      '“Genel” sekmesinde ürün adını, rengini ve açıklamasını yaz.',
      '“Fiyat & Stok” sekmesinde fiyatı gir, “Standart bedenleri ekle” ile XS–XL satırlarını oluştur ve her bedenin stoğunu yaz.',
      '“Görseller” sekmesinden fotoğrafları yükle; ilk görsel kapak olur, sürükleyerek sırayı değiştirebilirsin.',
      '“Ayarlar” sekmesinde “Mağazada yayında” kutusunun işaretli olduğundan emin ol ve kaydet.',
    ],
  },
  {
    title: 'Gelen siparişi nasıl işlerim?',
    steps: [
      'Siparişler listesinden siparişin numarasına tıkla.',
      'Ödeme havale ile yapıldıysa hesabına para geçtiğini doğrula.',
      'Sağdaki “Durum” kutusundan “Hazırlanıyor”u seç ve kaydet.',
      'Kargoya verince durumu “Kargoda” yap, kargo firmasını ve takip numarasını gir — müşteriye otomatik e-posta gider.',
      'Teslim edildiğinde durumu “Teslim Edildi” olarak işaretle.',
      'İptal veya iade seçersen ürünlerin stoğu otomatik geri yüklenir.',
    ],
  },
  {
    title: 'Ana sayfayı nasıl değiştiririm?',
    steps: [
      'Ana Sayfa Düzeni ekranını aç; her satır sitedeki bir bloktur.',
      'Bir bloğa tıklayarak aç, içindeki başlık, görsel ve düğme alanlarını değiştir.',
      'Bloğu gizlemek için “Aktif” kutusunun işaretini kaldır — silmek zorunda değilsin.',
      'Sırayı değiştirmek için bloğun içindeki “Yukarı taşı / Aşağı taşı” düğmelerini kullan.',
      'En altta “Tüm bölümleri kaydet” düğmesine bas; sağ üstteki bağlantıdan sonucu görebilirsin.',
    ],
  },
  {
    title: 'İndirim kuponu nasıl oluştururum?',
    steps: [
      'İndirim Kuponları → “Yeni kupon”.',
      'Kodu yaz (örn. BAHAR20). Büyük harfe otomatik çevrilir.',
      'Tipini seç: yüzde indirim, sabit tutar indirimi veya ücretsiz kargo.',
      'İstersen minimum sepet tutarı, başlangıç/bitiş tarihi ve kullanım limiti belirle.',
      'Kaydet; müşteri sepette bu kodu yazarak indirimi kullanır.',
    ],
  },
  {
    title: 'Kendi ürün fotoğraflarımı nasıl koyarım?',
    steps: [
      'Kurulumla gelen fotoğraflar yer tutucudur, ürün adlarıyla örtüşmez.',
      'Ürünler → ilgili ürün → “Görseller” sekmesi → dosya seç ve yükle.',
      'Eski yer tutucu görsellerin yanındaki “Sil” kutusunu işaretleyip kaydet.',
      'Ana sayfa kapak görseli için: Görsel Kitaplığı’na yükle, adresini kopyala, Ana Sayfa Düzeni’ndeki kapak bloğuna yapıştır.',
    ],
  },
  {
    title: 'Kart ile ödeme nasıl açılır?',
    steps: [
      'iyzico veya PayTR’den bir satıcı hesabı aç ve API anahtarlarını al.',
      'Mağaza Ayarları → “Ödeme” sekmesine anahtarları gir ve sağlayıcıyı seç.',
      'Anahtarlar boşken sistem test modunda çalışır: sipariş oluşur ama gerçek tahsilat yapılmaz.',
      'Canlıya almadan önce sağlayıcının test ortamında bir deneme siparişi ver.',
    ],
  },
];

export function helpView(ctx) {
  const { settings } = ctx;
  return html`
    ${pageTitle('Yardım', { sub: 'Panelin nasıl kullanılacağına dair kısa rehber' })}

    ${pageHelp(
      'Bu sayfa panelin içindeki bölümleri ve sık yapılan işleri anlatır. Teknik kurulum ve ' +
        'yayına alma adımları için proje klasöründeki README dosyasına bakabilirsin.'
    )}

    <div class="grid-2">
      <div>
        ${TASKS.map((task) =>
          card(
            task.title,
            html`<ol class="help-steps">
              ${task.steps.map((step) => html`<li>${step}</li>`)}
            </ol>`
          )
        )}
      </div>

      <div>
        ${SECTIONS.map((group) =>
          card(
            group.title,
            html`<dl class="help-list">
              ${group.items.map(
                ([name, text]) => html`<div><dt>${name}</dt><dd>${text}</dd></div>`
              )}
            </dl>`
          )
        )}

        ${card(
          'Bilmen gerekenler',
          html`<ul class="help-notes">
            <li>
              <strong>Yer tutucu fotoğraflar.</strong> Kurulumla gelen görseller ücretsiz lisanslı örneklerdir;
              gerçek ürünlerinle değiştirmelisin.
            </li>
            <li>
              <strong>Yasal metinler taslaktır.</strong> Mesafeli satış, gizlilik ve iade metinlerini
              yayına almadan önce kendi bilgilerinle güncelle.
            </li>
            <li>
              <strong>Kart tahsilatı.</strong> Ödeme anahtarları girilmeden sistem test modundadır;
              sipariş oluşur ama para çekilmez.
            </li>
            <li>
              <strong>Yedekleme.</strong> Tüm veriler <code>data/app.db</code> dosyasında, yüklenen görseller
              <code>public/uploads</code> klasöründe tutulur. İkisini düzenli yedekle.
            </li>
          </ul>`
        )}

        ${card(
          'Destek',
          html`<p style="margin:0;font-size:13px;line-height:1.8">
            Mağaza adresi: <a href="/" target="_blank" rel="noopener">${settings.site_domain} ↗</a><br />
            İletişim e-postası: ${settings.contact_email || '—'}
          </p>`
        )}
      </div>
    </div>
  `;
}
