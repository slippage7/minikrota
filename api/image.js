"use strict";

const { route } = require("../lib/http");
const { isUuid } = require("../lib/events");

/* Yönetim panelinden yüklenen (kullanım izni olan) görselleri sunar. Kimlik tahmin edilemez UUID'dir. */
module.exports = route({ methods: ["GET"] }, async (ctx) => {
  const id = String(ctx.query.id || "");
  if (!isUuid(id)) return ctx.send(400, { error: "Geçersiz görsel." });
  const { rows } = await ctx.db.query("SELECT content_type, data FROM event_images WHERE id = $1", [id]);
  if (!rows.length) return ctx.send(404, { error: "Görsel bulunamadı." });
  const res = ctx.res;
  res.statusCode = 200;
  res.setHeader("Content-Type", rows[0].content_type);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.end(Buffer.from(rows[0].data));
});
