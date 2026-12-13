"use strict";

const crypto = require("node:crypto");

const TR_MAP = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };

/* Türkçe karakterleri sadeleştirip noktalama ve fazla boşlukları atar. */
function normalize(value) {
  return String(value == null ? "" : value)
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşüâîû]/g, (ch) => TR_MAP[ch])
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/* Başlıklarda ayırt edici olmayan sözcükler. */
const STOPWORDS = new Set([
  "ve", "ile", "bir", "the", "cocuk", "cocuklar", "icin", "cocuklara", "tiyatrosu", "tiyatro",
  "atolyesi", "atolye", "etkinligi", "etkinlik", "oyunu", "oyun", "gosterisi", "gosteri",
  "konseri", "konser", "sergisi", "sergi", "film", "gosterimi", "workshop", "special", "ozel",
]);

function tokens(title) {
  return normalize(title)
    .split(" ")
    .filter((t) => t && !STOPWORDS.has(t));
}

/* Aynı etkinlik için kararlı anahtar: normalize başlık + İstanbul yerel tarihi + normalize mekân. */
function fingerprint({ title, localDate, venueName }) {
  const key = [normalize(title), localDate, normalize(venueName)].join("|");
  return crypto.createHash("sha256").update(key).digest("hex");
}

/* İki başlığın benzerliği 0..1. Biri diğerinin tamamen içindeyse 1 sayılır. */
function titleSimilarity(a, b) {
  const A = new Set(tokens(a));
  const B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  let common = 0;
  for (const t of A) if (B.has(t)) common += 1;
  const union = A.size + B.size - common;
  const jaccard = common / union;
  const containment = common / Math.min(A.size, B.size);
  return containment === 1 ? 1 : jaccard;
}

module.exports = { normalize, tokens, fingerprint, titleSimilarity };
