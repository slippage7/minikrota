"use strict";

const events = require("./events");
const { validateEvent } = require("./validate");

/* Otomatik alım altyapısı.

   Bir bağdaştırıcı (adapter) şu biçimde bir nesnedir:
     {
       id: "kisa-kimlik",
       sourceId: "kultur-istanbul",          // sources tablosundaki kayıt
       autoPublish: false,                    // true ise doğrulanan kayıtlar doğrudan yayınlanır
       async fetchItems({ now }) -> any[],    // resmî API/akıştan ham kayıtlar
       toEvent(item) -> { ...yönetim formu alanları, sourceUrl, sourceEventId }
     }

   Güvenlik kapıları:
   - Yalnızca sources.ingest_mode = 'izinli-api' olan kaynaklar çalışır (yazılı izin/resmî akış işareti).
   - Varsayılan olarak içe aktarılan kayıtlar TASLAK gelir; yönetici inceleyip yayınlar.
   - Yönetim panelinden düzenlenen kayıtlar (manual_override) içe aktarma tarafından ezilmez.
   - Aynı etkinlik parmak izi / (kaynak, kaynak_olay_kimliği) ile tekrar eklenmez. */

async function runImport(db, adapters, opts) {
  const now = (opts && opts.now) || new Date();
  const summary = { adapters: [], created: 0, updated: 0, touched: 0, duplicates: 0, similar: 0, invalid: 0 };
  const sourceIds = await events.sourceIdSet(db);
  const sources = new Map((await events.listSources(db)).map((s) => [s.id, s]));

  for (const adapter of adapters) {
    const report = { id: adapter.id, sourceId: adapter.sourceId, status: "ok", errors: [] };
    summary.adapters.push(report);

    const source = sources.get(adapter.sourceId);
    if (!source) {
      report.status = "atlandi";
      report.reason = "Bilinmeyen kaynak.";
      continue;
    }
    if (source.ingestMode !== "izinli-api") {
      report.status = "atlandi";
      report.reason = "Kaynak 'izinli-api' olarak işaretli değil.";
      continue;
    }

    let items;
    try {
      items = await adapter.fetchItems({ now });
    } catch (err) {
      report.status = "hata";
      report.reason = "Veri alınamadı: " + (err && err.message ? err.message : String(err));
      continue;
    }

    for (const item of items) {
      let input;
      try {
        input = adapter.toEvent(item);
      } catch (err) {
        summary.invalid += 1;
        report.errors.push({ item: null, error: "Dönüştürülemedi: " + err.message });
        continue;
      }
      input = { ...input, sourceId: adapter.sourceId };

      const existing = await events.findBySourceEvent(db, adapter.sourceId, input.sourceEventId);
      // Mevcut kaydın durumunu içe aktarma değiştirmez.
      input.status = existing ? existing.status : adapter.autoPublish ? "published" : "draft";

      const check = validateEvent(input, { sourceIds });
      if (!check.ok) {
        summary.invalid += 1;
        report.errors.push({ item: input.sourceEventId || input.title || null, fields: check.errors });
        continue;
      }

      try {
        if (existing) {
          if (existing.manualOverride) {
            await events.markChecked(db, existing.id);
            summary.touched += 1;
          } else {
            await events.updateEvent(db, existing.id, check.value, { manual: false, markChecked: true, confirmDuplicate: true });
            summary.updated += 1;
          }
        } else {
          await events.createEvent(db, check.value, { manual: false });
          summary.created += 1;
        }
      } catch (err) {
        if (err instanceof events.Conflict) {
          if (err.kind === "exact") summary.duplicates += 1;
          else summary.similar += 1;
          continue;
        }
        throw err;
      }
    }
  }
  return summary;
}

module.exports = { runImport };
