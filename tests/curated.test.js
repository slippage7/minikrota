"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { freshDb } = require("./helpers");
const { importCurated } = require("../scripts/import-curated");
const { validateEvent } = require("../lib/validate");
const events = require("../lib/events");

const items = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "ingest", "curated", "events.json"), "utf8"));

test("derlenmiş etkinliklerin hepsi doğrulamadan geçer, kaynak bağlantısı vardır", () => {
  for (const it of items) {
    const r = validateEvent(it);
    assert.ok(r.ok, it.sourceEventId + " " + JSON.stringify(r.errors));
    assert.ok(it.sourceUrl.startsWith("https://"));
    assert.ok(it.verifiedOn);
  }
});

test("içe aktarma tekrar çalıştırılabilir, çift kayıt oluşmaz, geçmiş atlanır", async () => {
  const { db, close } = await freshDb();
  try {
    const now = new Date("2026-12-13T09:00:00Z");
    const a = await importCurated(db, items, now);
    assert.strictEqual(a.created, items.length);
    const b = await importCurated(db, items, now);
    assert.strictEqual(b.created, 0);
    assert.strictEqual(b.updated, items.length);
    const list = await events.listPublic(db);
    assert.ok(list.length >= 1);
    const later = await importCurated(db, items, new Date("2027-02-01T09:00:00Z"));
    assert.strictEqual(later.skippedPast, items.length);
    const noAge = list.find((e) => e.ageMin === null);
    assert.ok(noAge, "yaşı belirtilmemiş kayıt null olarak saklanır");
  } finally { await close(); }
});
