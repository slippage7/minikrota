"use strict";

const { route } = require("../lib/http");
const events = require("../lib/events");

/* Genel uç nokta. ?id=<uuid> tek etkinlik, parametresiz yaklaşan yayınlanmış etkinlikler.
   Geçmiş etkinlikler (bitişi geçmiş) veritabanı sorgusunda otomatik elenir. */
module.exports = route({ methods: ["GET"], optionalDb: true }, async (ctx) => {
  const now = new Date();
  const cache = { "Cache-Control": "public, max-age=0, s-maxage=60" };

  if (!ctx.db) {
    // Veritabanı henüz bağlanmadıysa site boş durum gösterir; hata fırlatmaz.
    return ctx.send(200, { configured: false, events: [], generatedAt: now.toISOString() }, { "Cache-Control": "no-store" });
  }

  if (ctx.query.id) {
    const event = await events.getPublic(ctx.db, String(ctx.query.id));
    if (!event) return ctx.send(404, { error: "Etkinlik bulunamadı." }, { "Cache-Control": "no-store" });
    return ctx.send(200, { configured: true, event, generatedAt: now.toISOString() }, cache);
  }

  const list = await events.listPublic(ctx.db);
  return ctx.send(200, { configured: true, events: list, generatedAt: now.toISOString() }, cache);
});
