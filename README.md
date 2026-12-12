# Minik Rota

İstanbul'da çocuk etkinliklerini keşfetmek için sade bir statik site. Slogan: "Küçük keşifler, güzel anılar."

Sitedeki etkinlik kartları **örnek veridir**. Her kartta ve ayrıntı sayfasında "Örnek Etkinlik" yazar. Gerçek bilet veya kayıt satışı yoktur. Keşfet sayfasındaki park, müze ve kültür merkezleri bilinen kamusal mekânlardır.

## Veri

`data/etkinlikler.js` tek bir dizi sunar (`window.MINIK_DATA`). Yönetici veya ileride bir API bu diziyi aynı alanlarla değiştirebilir. Arayüz yoktur.

Bugünün tarihi `js/filter.js` içinde İstanbul saatine göre otomatik hesaplanır; elle güncellemek gerekmez. Yaklaşan etkinlik, bitiş günü bugün veya sonrası olan kayıttır. Hafta sonu, içinde bulunulan haftanın cumartesi ve pazar günüdür; hafta pazartesi başlar. Geçmiş örnekler yaklaşan listede ve bu hafta sonunda görünmez. Örnek kayıtların kendi tarihleri sabittir; yeni kayıtlar `data/etkinlikler.js` dosyasına eklenir.

## Yayımlama

Derleme yoktur, bağımlılık yoktur, `npm install` gerekmez. Vercel dosyaları olduğu gibi sunar. `vercel.json` yalnızca `cleanUrls` açar; böylece `/etkinlikler` adresi `etkinlikler.html` dosyasını gösterir.

Filtreler tarayıcıda çalışır. Hesap, çerez bildirimi ve analiz aracı yoktur.

## Görseller ve mobil

`img/` klasöründe amblem (`emblem.svg`), favicon, uygulama ikonları ve paylaşım görseli (`og-image.png`) bulunur. `manifest.webmanifest` sayesinde site Android'de ana ekrana eklenebilir; iOS için `apple-touch-icon` tanımlıdır.
