"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { freshDb, sample, istanbulDay } = require("./helpers");
const events = require("../lib/events");
const { validateEvent } = require("../lib/validate");

async function add(db, overrides, opts) {
  const sourceIds = await events.sourceIdSet(db);
  const check = validateEvent(sample(overrides), { sourceIds });
  assert.equal(check.ok, true, JSON.stringify(check.errors));
  return events.createEvent(db, check.value, opts || { manual: true });
}

test("yayınlanan ve gelecekteki etkinlik genel listede görünür", async () => {
  const { db, close } = await freshDb();
  await add(db, { title: "Gelecek Etkinlik" });
  const list = await events.listPublic(db);
  assert.equal(list.length, 1);
  assert.equal(list[0].title, "Gelecek Etkinlik");
  assert.equal(list[0].price, 0);
  assert.equal(list[0].sourceName, "Kültür.İstanbul");
  assert.equal(list[0].sourceUrl, "https://example.com/etkinlik/1");
  await close();
});

test("taslak ve iptal edilen etkinlik genel listede görünmez", async () => {
  const { db, close } = await freshDb();
  await add(db, { title: "Taslak", status: "draft" });
  await add(db, { title: "Iptal", status: "cancelled", startTime: "12:00" });
  assert.equal((await events.listPublic(db)).length, 0);
  await close();
});

test("geçmiş etkinlik yaklaşan listeden otomatik çıkar, süren çok günlü etkinlik kalır", async () => {
  const { db, close } = await freshDb();
  await add(db, { title: "Dün", startDate: istanbulDay(-1) });
  await add(db, { title: "Süren", startDate: istanbulDay(-2), endDate: istanbulDay(2), endTime: "18:00", startTime: "10:00" });
  await add(db, { title: "Bugün", startDate: istanbulDay(0), startTime: "00:30" });
  const titles = (await events.listPublic(db)).map((e) => e.title).sort();
  assert.deepEqual(titles, ["Bugün", "Süren"]);
  await close();
});

test("tarih ve saat Europe/Istanbul olarak saklanır ve geri okunur", async () => {
  const { db, close } = await freshDb();
  const created = await add(db, { startDate: "2027-07-15", startTime: "23:30", title: "Gece Yarısı" });
  assert.equal(created.startDate, "2027-07-15");
  assert.equal(created.startTime, "23:30");
  const { rows } = await db.query("SELECT to_char(start_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS utc FROM events");
  // İstanbul UTC+3 (kalıcı): 23:30 yerel = 20:30 UTC
  assert.equal(rows[0].utc, "2027-07-15 20:30");
  await close();
});

test("aynı etkinlik tekrar eklenemez (parmak izi)", async () => {
  const { db, close } = await freshDb();
  await add(db, { title: "Masal Saati" });
  await assert.rejects(() => add(db, { title: "  masal   SAATİ  " }), (e) => e instanceof events.Conflict && e.kind === "exact");
  await close();
});

test("farklı kaynaktan gelen aynı etkinlik kopya sayılır", async () => {
  const { db, close } = await freshDb();
  await add(db, { title: "Deney Atölyesi", sourceId: "kultur-istanbul" });
  await assert.rejects(
    () => add(db, { title: "Deney Atölyesi", sourceId: "biletinial", sourceUrl: "https://example.com/b/9" }),
    (e) => e instanceof events.Conflict && e.kind === "exact"
  );
  await close();
});

test("benzer başlıklı kayıt uyarı verir, onayla eklenir", async () => {
  const { db, close } = await freshDb();
  await add(db, { title: "Küçük Kaşifler Müze Turu" });
  await assert.rejects(
    () => add(db, { title: "Küçük Kaşifler Müze Turu Özel", venueName: "Test Mekânı 2" }),
    (e) => e instanceof events.Conflict && e.kind === "similar"
  );
  const ok = await add(db, { title: "Küçük Kaşifler Müze Turu Özel", venueName: "Test Mekânı 2" }, { manual: true, confirmDuplicate: true });
  assert.ok(ok.id);
  await close();
});

test("aynı (kaynak, kaynak olay kimliği) ikinci kez eklenemez", async () => {
  const { db, close } = await freshDb();
  await add(db, { title: "Bir", sourceEventId: "abc-1" });
  await assert.rejects(
    () => add(db, { title: "Tamamen Farklı Başlık", sourceEventId: "abc-1", startDate: istanbulDay(9) }),
    (e) => e instanceof events.Conflict
  );
  await close();
});

test("güncelleme: bitiş tarihi eklenince geçerlilik uzar; tekrar yoksa kendi kaydıyla çakışmaz", async () => {
  const { db, close } = await freshDb();
  const created = await add(db, { title: "Güncellenecek" });
  const sourceIds = await events.sourceIdSet(db);
  const check = validateEvent(sample({ title: "Güncellenecek", endDate: istanbulDay(10), endTime: "17:00", description: "Yeni açıklama metni yeterince uzun." }), { sourceIds });
  assert.equal(check.ok, true);
  const updated = await events.updateEvent(db, created.id, check.value, { manual: true, markChecked: true });
  assert.equal(updated.endDate, istanbulDay(10));
  assert.equal(updated.manualOverride, true);
  await close();
});

test("kimlik uuid değilse null döner, enjeksiyon denemesi etkisiz", async () => {
  const { db, close } = await freshDb();
  assert.equal(await events.getPublic(db, "1; DROP TABLE events"), null);
  assert.equal(await events.getAdmin(db, "../../etc/passwd"), null);
  await db.query("SELECT 1 FROM events");
  await close();
});

test("görsel izin türü olmadan görsel kaydedilemez; izinli görsel krediyle birlikte döner", async () => {
  const { db, close } = await freshDb();
  const sourceIds = await events.sourceIdSet(db);
  const bad = validateEvent(sample({ imageUrl: "https://example.com/afis.jpg" }), { sourceIds });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.imagePermission);
  const noCredit = validateEvent(sample({ imageUrl: "https://example.com/a.jpg", imagePermission: "licensed" }), { sourceIds });
  assert.ok(noCredit.errors.imageCredit);
  const good = await add(db, { imageUrl: "https://example.com/a.jpg", imagePermission: "own", imageCredit: "Minik Rota" });
  const pub = (await events.listPublic(db))[0];
  assert.equal(pub.imageUrl, "https://example.com/a.jpg");
  assert.equal(good.imagePermission, "own");
  // veritabanı kısıtı da doğrudan eklemeyi engeller
  await assert.rejects(() => db.query("UPDATE events SET image_permission = 'none' WHERE image_url IS NOT NULL"));
  await close();
});

test("ücretli etkinlik fiyat bilgisi taşır", async () => {
  const { db, close } = await freshDb();
  await add(db, { isFree: false, priceMin: "150,50", title: "Ücretli" });
  const pub = (await events.listPublic(db))[0];
  assert.equal(pub.isFree, false);
  assert.equal(pub.price, 150.5);
  await close();
});
