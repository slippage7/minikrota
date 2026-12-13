"use strict";

const { PGlite } = require("@electric-sql/pglite");
const database = require("../lib/db");
const { applySchema } = require("../lib/schema");

async function freshDb() {
  const pg = new PGlite();
  const db = { query: (text, params) => pg.query(text, params) };
  await applySchema(db);
  database.setDb(db);
  return { db, close: () => pg.close() };
}

function pad(n) {
  return String(n).padStart(2, "0");
}

/* İstanbul takvim gününe göre YYYY-MM-DD (offset gün). */
function istanbulDay(offsetDays) {
  const base = new Date(Date.now() + offsetDays * 86400000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(base);
  return parts;
}

function sample(overrides) {
  return Object.assign(
    {
      title: "Test Etkinliği",
      summary: "Test amaçlı kısa özet metni burada.",
      description: "Bu kayıt yalnızca otomatik testlerde, bellek içi veritabanında kullanılır.",
      startDate: istanbulDay(3),
      startTime: "11:00",
      district: "Kadıköy",
      venueName: "Test Mekânı",
      address: "Test Mah. Test Sok. No: 1",
      ageMin: 4,
      ageMax: 8,
      category: "Atölye",
      isFree: true,
      sourceId: "kultur-istanbul",
      sourceUrl: "https://example.com/etkinlik/1",
      status: "published",
    },
    overrides || {}
  );
}

module.exports = { freshDb, sample, istanbulDay, pad };
