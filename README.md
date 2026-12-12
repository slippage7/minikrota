# Minik Rota

İstanbul'da çocuk etkinliklerini keşfetmek için sade bir statik site. Slogan: "Küçük keşifler, güzel anılar."

Sitedeki etkinlik kartları **örnek veridir**. Her kartta ve ayrıntı sayfasında "Örnek Etkinlik" yazar. Gerçek bilet veya kayıt satışı yoktur. Keşfet sayfasındaki park, müze ve kültür merkezleri bilinen kamusal mekânlardır.

## Veri

`data/etkinlikler.js` tek bir dizi sunar (`window.MINIK_DATA`). Yönetici veya ileride bir API bu diziyi aynı alanlarla değiştirebilir. Arayüz yoktur.

Yaklaşan etkinlik, bitiş günü 12 Aralık 2026 veya sonrası olan kayıttır. Hafta sonu, içinde bulunulan haftanın cumartesi ve pazar günüdür; hafta pazartesi başlar. Bugün cumartesi olduğundan bu hafta sonu 12–13 Aralık 2026'dır. Daha önceki örnekler yaklaşan listede ve bu hafta sonunda görünmez.

## Yayımlama

Derleme yoktur, bağımlılık yoktur, `npm install` gerekmez. Vercel dosyaları olduğu gibi sunar. `vercel.json` yalnızca `cleanUrls` açar; böylece `/etkinlikler` adresi `etkinlikler.html` dosyasını gösterir.

Filtreler tarayıcıda çalışır. Hesap, çerez bildirimi ve analiz aracı yoktur.
