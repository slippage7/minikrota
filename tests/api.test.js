"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { freshDb, sample, istanbulDay } = require("./helpers");

process.env.ADMIN_PASSWORD = "dogru-sifre-123";
process.env.SESSION_SECRET = "x".repeat(40);
process.env.CRON_SECRET = "c".repeat(24);

const publicApi = require("../api/events");
const login = require("../api/admin/login");
const adminEvents = require("../api/admin/events");
const sources = require("../api/admin/sources");
const cron = require("../api/cron/import");
const auth = require("../lib/auth");
const { runImport } = require("../lib/ingest");
const events = require("../lib/events");

function call(handler, { method = "GET", query, body, headers } = {}) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      end(text) { resolve({ status: this.statusCode, headers: this.headers, json: text ? JSON.parse(text) : null }); },
    };
    handler({ method, query: query || {}, body, headers: Object.assign({ "x-forwarded-for": "1.2.3.4" }, headers || {}), socket: {} }, res);
  });
}

async function adminCookie() {
  const r = await call(login, { method: "POST", body: { password: "dogru-sifre-123" }, headers: { "x-requested-with": "minikrota" } });
  assert.equal(r.status, 200);
  return r.headers["set-cookie"].split(";")[0];
}

const AX = (cookie) => ({ "x-requested-with": "minikrota", cookie });

test("yönetim uçları oturumsuz 401 verir", async () => {
  const { close } = await freshDb();
  const r = await call(adminEvents, { headers: { "x-requested-with": "minikrota" } });
  assert.equal(r.status, 401);
  await close();
});

test("yanlış şifre reddedilir, 5 hatadan sonra kilitlenir", async () => {
  const { close } = await freshDb();
  const h = { "x-requested-with": "minikrota", "x-forwarded-for": "9.9.9.9" };
  for (let i = 0; i < 5; i++) {
    const r = await call(login, { method: "POST", body: { password: "yanlis" }, headers: h });
    assert.equal(r.status, 401);
  }
  const locked = await call(login, { method: "POST", body: { password: "dogru-sifre-123" }, headers: h });
  assert.equal(locked.status, 429);
  await close();
});

test("CSRF başlığı olmadan değiştiren istek reddedilir", async () => {
  const { close } = await freshDb();
  const cookie = await adminCookie();
  const r = await call(adminEvents, { method: "POST", body: sample(), headers: { cookie } });
  assert.equal(r.status, 403);
  await close();
});

test("süresi dolmuş veya bozuk oturum belirteci kabul edilmez", () => {
  const old = auth.makeToken(Date.now() - 13 * 3600 * 1000);
  assert.equal(auth.verifyToken(old), false);
  const good = auth.makeToken();
  assert.equal(auth.verifyToken(good), true);
  assert.equal(auth.verifyToken(good.slice(0, -2) + "xx"), false);
  assert.equal(auth.verifyToken("v1.9999999999.abc"), false);
});

test("panelden etkinlik ekle → yayınla → genel API'de görünür → geçmişe düşünce kaybolur", async () => {
  const { db, close } = await freshDb();
  const cookie = await adminCookie();

  const created = await call(adminEvents, { method: "POST", headers: AX(cookie), body: sample({ title: "Panelden Eklenen", status: "draft" }) });
  assert.equal(created.status, 201);
  const id = created.json.event.id;

  let pub = await call(publicApi);
  assert.equal(pub.json.events.length, 0);

  const published = await call(adminEvents, { method: "PATCH", query: { id }, headers: AX(cookie), body: { action: "publish" } });
  assert.equal(published.status, 200);

  pub = await call(publicApi);
  assert.equal(pub.json.events.length, 1);
  assert.equal(pub.json.events[0].sourceUrl, "https://example.com/etkinlik/1");
  const one = await call(publicApi, { query: { id } });
  assert.equal(one.status, 200);
  assert.equal(one.json.event.title, "Panelden Eklenen");

  await db.query("UPDATE events SET start_at = now() - interval '3 days', expires_at = now() - interval '2 days' WHERE id = $1", [id]);
  pub = await call(publicApi);
  assert.equal(pub.json.events.length, 0);
  assert.equal((await call(publicApi, { query: { id } })).status, 404);
  await close();
});

test("API tekrar eden kaydı 409 ile reddeder", async () => {
  const { close } = await freshDb();
  const cookie = await adminCookie();
  const first = await call(adminEvents, { method: "POST", headers: AX(cookie), body: sample() });
  assert.equal(first.status, 201);
  const second = await call(adminEvents, { method: "POST", headers: AX(cookie), body: sample({ sourceId: "biletinial" }) });
  assert.equal(second.status, 409);
  assert.equal(second.json.conflict, "exact");
  await close();
});

test("eksik alanlı yayın isteği 422 döner", async () => {
  const { close } = await freshDb();
  const cookie = await adminCookie();
  const r = await call(adminEvents, { method: "POST", headers: AX(cookie), body: sample({ sourceUrl: "" }) });
  assert.equal(r.status, 422);
  assert.ok(r.json.fields.sourceUrl);
  await close();
});

test("veritabanı yokken genel API boş liste ve configured:false döner", async () => {
  const database = require("../lib/db");
  database.setDb(null);
  delete process.env.DATABASE_URL;
  delete process.env.POSTGRES_URL;
  const r = await call(publicApi);
  assert.equal(r.status, 200);
  assert.equal(r.json.configured, false);
  assert.deepEqual(r.json.events, []);
});

test("içe aktarma: izinsiz kaynak atlanır; izinli kaynak taslak üretir, tekrar çalışınca kopya üretmez, elle düzenleneni ezmez", async () => {
  const { db, close } = await freshDb();
  const day = istanbulDay(5);
  const adapter = {
    id: "deneme",
    sourceId: "kultur-istanbul",
    autoPublish: false,
    async fetchItems() { return [{ id: "k1", t: "Resmî Akıştan Etkinlik" }]; },
    toEvent(item) {
      return sample({ title: item.t, sourceEventId: item.id, startDate: day, sourceUrl: "https://example.com/akis/" + item.id });
    },
  };

  let s = await runImport(db, [adapter]);
  assert.equal(s.created, 0);
  assert.equal(s.adapters[0].status, "atlandi");

  await events.setSourceIngestMode(db, "kultur-istanbul", "izinli-api", "test");
  s = await runImport(db, [adapter]);
  assert.equal(s.created, 1);
  let all = await events.listAdmin(db, {});
  assert.equal(all[0].status, "draft"); // yönetici onayı olmadan yayınlanmaz
  assert.equal(all[0].manualOverride, false);

  s = await runImport(db, [adapter]);
  assert.equal(s.created, 0);
  assert.equal(s.updated, 1);
  assert.equal((await events.listAdmin(db, {})).length, 1);

  // yönetici düzenler → içe aktarma artık ezmez
  const id = all[0].id;
  const edited = await events.getAdmin(db, id);
  await events.updateEvent(db, id, { ...sample({ title: "Elle Düzeltilmiş Başlık", sourceEventId: "k1", startDate: day, status: "published" }), startLocal: day + " 11:00", endLocal: null, ageMin: 4, ageMax: 8, priceMin: null, priceNote: null, hoursNote: null, ticketUrl: null, imageUrl: null, imageCredit: null, imagePermission: "none", sourceEventId: "k1" }, { manual: true });
  s = await runImport(db, [adapter]);
  assert.equal(s.touched, 1);
  const after = await events.getAdmin(db, id);
  assert.equal(after.title, "Elle Düzeltilmiş Başlık");
  assert.equal(after.status, "published");
  assert.ok(edited);
  await close();
});

test("zamanlanmış içe aktarma yetkisiz isteği reddeder", async () => {
  const { close } = await freshDb();
  assert.equal((await call(cron)).status, 401);
  assert.equal((await call(cron, { headers: { authorization: "Bearer yanlis-yanlis-yanlis" } })).status, 401);
  assert.equal((await call(cron, { headers: { authorization: "Bearer " + "c".repeat(24) } })).status, 200);
  await close();
});

test("kaynak listesi 10 kaynağı içerir", async () => {
  const { close } = await freshDb();
  const cookie = await adminCookie();
  const r = await call(sources, { headers: AX(cookie) });
  assert.equal(r.json.sources.length, 10);
  assert.ok(r.json.sources.every((s) => s.ingestMode === "manual"));
  await close();
});

test("genel API tarayıcı önbelleğini kullandırmaz (yalnızca CDN kısa süre önbellekler)", async () => {
  const { close } = await freshDb();
  const r = await call(publicApi);
  assert.match(r.headers["cache-control"], /max-age=0/);
  assert.doesNotMatch(r.headers["cache-control"], /stale-while-revalidate/);
  await close();
});

test("organizatör, arşivleme ve görsel yükleme", async () => {
  const { close } = await freshDb();
  const upload = require("../api/admin/upload");
  const cookie = await adminCookie();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

  const up = await call(upload, { method: "POST", headers: AX(cookie), body: { contentType: "image/png", data: png.toString("base64") } });
  assert.equal(up.status, 201);
  assert.match(up.json.url, /^\/api\/image\?id=/);
  const bad = await call(upload, { method: "POST", headers: AX(cookie), body: { contentType: "image/png", data: Buffer.from("not an image").toString("base64") } });
  assert.equal(bad.status, 422);

  const created = await call(adminEvents, { method: "POST", headers: AX(cookie), body: sample({
    title: "Görselli Etkinlik", status: "published", organizer: "Test Belediyesi",
    imageUrl: up.json.url, imagePermission: "own", imageCredit: "Minik Rota",
  }) });
  assert.equal(created.status, 201);
  const id = created.json.event.id;
  let pub = await call(publicApi);
  assert.equal(pub.json.events[0].organizer, "Test Belediyesi");
  assert.equal(pub.json.events[0].imageUrl, up.json.url);

  const arch = await call(adminEvents, { method: "PATCH", query: { id }, headers: AX(cookie), body: { action: "archive" } });
  assert.equal(arch.status, 200);
  assert.equal(arch.json.event.status, "archived");
  pub = await call(publicApi);
  assert.equal(pub.json.events.length, 0);
  await close();
});
