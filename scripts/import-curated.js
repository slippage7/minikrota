"use strict";

/* Resmî etkinlik sayfalarından elle doğrulanmış kayıtları (ingest/curated/events.json) veritabanına aktarır.
   - Yalnızca üretim derlemesinde ve DATABASE_URL varken çalışır; derlemeyi asla başarısız kılmaz.
   - (kaynak, kaynak_olay_kimliği) ile tekrar çalıştırılabilir; yönetim panelinde düzenlenen kayıtlara dokunmaz.
   - Geçmiş tarihli kayıtlar atlanır. Son kontrol tarihi, kaydın doğrulandığı gün (verifiedOn) olarak saklanır. */

const fs = require("fs");
const path = require("path");
const events = require("../lib/events");
const { validateEvent } = require("../lib/validate");

const FILE = path.join(__dirname, "..", "ingest", "curated", "events.json");

async function importCurated(db, items, now) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(now || new Date());
  const sourceIds = await events.sourceIdSet(db);
  const out = { created: 0, updated: 0, skippedPast: 0, skippedManual: 0, duplicates: 0, invalid: [] };

  for (const item of items) {
    const last = item.endDate || item.startDate;
    if (last < today) { out.skippedPast += 1; continue; }
    const check = validateEvent(item, { sourceIds });
    if (!check.ok) { out.invalid.push({ id: item.sourceEventId, fields: check.errors }); continue; }

    const existing = await events.findBySourceEvent(db, item.sourceId, item.sourceEventId);
    try {
      let id;
      if (existing) {
        if (existing.manualOverride) { out.skippedManual += 1; continue; }
        await events.updateEvent(db, existing.id, check.value, { manual: false, markChecked: false, confirmDuplicate: true });
        id = existing.id;
        out.updated += 1;
      } else {
        const created = await events.createEvent(db, check.value, { manual: false, confirmDuplicate: true });
        id = created.id;
        out.created += 1;
      }
      await db.query("UPDATE events SET last_checked_at = $2::timestamptz WHERE id = $1", [id, item.verifiedOn + "T12:00:00+03:00"]);
    } catch (err) {
      if (err instanceof events.Conflict) { out.duplicates += 1; continue; }
      throw err;
    }
  }
  return out;
}

async function main() {
  if (process.env.VERCEL_ENV !== "production" && process.env.FORCE_CURATED_IMPORT !== "1") {
    console.log("[curated] Üretim derlemesi değil, atlandı.");
    return;
  }
  const dbm = require("../lib/db");
  if (!dbm.isConfigured()) { console.log("[curated] Veritabanı yok, atlandı."); return; }
  const db = await dbm.ready();
  const items = JSON.parse(fs.readFileSync(FILE, "utf8"));
  const res = await importCurated(db, items);
  console.log("[curated]", JSON.stringify(res));
}

module.exports = { importCurated };

if (require.main === module) {
  main().catch((err) => { console.error("[curated] hata (derleme devam ediyor):", err.message); }).finally(() => process.exit(0));
}
