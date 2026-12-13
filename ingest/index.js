"use strict";

/* Etkinlik alım bağdaştırıcılarının kayıt defteri.

   ŞU AN BOŞ: hiçbir kaynakla otomatik veri alımı için yazılı izin ya da resmî API/akış yok.
   Bir kaynaktan resmî ve izinli bir akış elde edildiğinde:
     1) ingest/adapters/<kaynak>.js dosyasında lib/ingest.js'teki sözleşmeye uygun bir bağdaştırıcı yaz,
     2) buraya ekle,
     3) yönetim panelinde ilgili kaynağı “izinli-api” olarak işaretle.
   Ayrıntı: README.md → “Otomatik alım”. */

const adapters = [];

module.exports = { adapters };
