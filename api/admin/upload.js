"use strict";

const { route } = require("../../lib/http");

const MAX_BYTES = 1500 * 1024;
const TYPES = { "image/jpeg": [0xff, 0xd8, 0xff], "image/png": [0x89, 0x50, 0x4e, 0x47], "image/webp": null };

function looksRight(type, buf) {
  if (type === "image/webp") return buf.length > 12 && buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP";
  const sig = TYPES[type];
  return sig.every((b, i) => buf[i] === b);
}

/* POST {contentType, data(base64)} -> {url}. Yalnızca jpeg/png/webp, en çok 1,5 MB.
   Yüklemek izin anlamına gelmez; kayıtta izin türü ayrıca zorunludur. */
module.exports = route({ methods: ["POST"], admin: true }, async (ctx) => {
  const type = String(ctx.body.contentType || "");
  const b64 = String(ctx.body.data || "");
  if (!Object.prototype.hasOwnProperty.call(TYPES, type)) {
    return ctx.send(422, { error: "Yalnızca JPEG, PNG veya WebP yüklenebilir." });
  }
  if (!/^[A-Za-z0-9+/=\s]+$/.test(b64) || b64.length > MAX_BYTES * 1.4) {
    return ctx.send(422, { error: "Görsel çok büyük (en çok 1,5 MB) ya da geçersiz." });
  }
  const buf = Buffer.from(b64, "base64");
  if (!buf.length || buf.length > MAX_BYTES) return ctx.send(422, { error: "Görsel çok büyük (en çok 1,5 MB) ya da boş." });
  if (!looksRight(type, buf)) return ctx.send(422, { error: "Dosya içeriği seçilen türle uyuşmuyor." });
  const { rows } = await ctx.db.query("INSERT INTO event_images (content_type, data) VALUES ($1, $2) RETURNING id", [type, buf]);
  return ctx.send(201, { url: "/api/image?id=" + rows[0].id });
});
