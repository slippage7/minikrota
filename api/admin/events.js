"use strict";

const { route } = require("../../lib/http");
const events = require("../../lib/events");
const { validateEvent } = require("../../lib/validate");

function conflictBody(err) {
  return {
    error: err.message,
    conflict: err.kind,
    events: err.events,
    hint:
      err.kind === "exact"
        ? "Aynı etkinlik zaten var; mevcut kaydı düzenleyin."
        : "Aynı etkinlik olabilir. Farklı bir etkinlikse “Yine de ekle” ile onaylayın.",
  };
}

/* Yönetim uç noktası:
   GET    ?status=&q=        liste           GET ?id=            tek kayıt
   POST   {…alanlar…}        oluştur          PUT ?id=            güncelle
   PATCH  ?id=  {action}     publish | unpublish | cancel | archive | mark_checked
   DELETE ?id=               kalıcı sil */
module.exports = route({ methods: ["GET", "POST", "PUT", "PATCH", "DELETE"], admin: true }, async (ctx) => {
  const { db, method, query, body } = ctx;

  if (method === "GET") {
    if (query.id) {
      const one = await events.getAdmin(db, String(query.id));
      return one ? ctx.send(200, { event: one }) : ctx.send(404, { error: "Kayıt bulunamadı." });
    }
    const list = await events.listAdmin(db, { status: String(query.status || ""), q: String(query.q || "").trim() });
    return ctx.send(200, { events: list });
  }

  const sourceIds = await events.sourceIdSet(db);

  if (method === "POST") {
    const check = validateEvent(body.event || body, { sourceIds });
    if (!check.ok) return ctx.send(422, { error: "Alanları kontrol edin.", fields: check.errors });
    try {
      const created = await events.createEvent(db, check.value, {
        confirmDuplicate: body.confirmDuplicate === true,
        manual: true,
      });
      return ctx.send(201, { event: created });
    } catch (err) {
      if (err instanceof events.Conflict) return ctx.send(409, conflictBody(err));
      throw err;
    }
  }

  const id = String(query.id || "");
  if (!events.isUuid(id)) return ctx.send(400, { error: "Geçerli bir kayıt kimliği gerekli." });

  if (method === "PUT") {
    const check = validateEvent(body.event || body, { sourceIds });
    if (!check.ok) return ctx.send(422, { error: "Alanları kontrol edin.", fields: check.errors });
    try {
      const updated = await events.updateEvent(db, id, check.value, {
        confirmDuplicate: body.confirmDuplicate === true,
        markChecked: body.markChecked === true,
        manual: true,
      });
      return updated ? ctx.send(200, { event: updated }) : ctx.send(404, { error: "Kayıt bulunamadı." });
    } catch (err) {
      if (err instanceof events.Conflict) return ctx.send(409, conflictBody(err));
      throw err;
    }
  }

  if (method === "PATCH") {
    const action = String(body.action || "");
    if (action === "mark_checked") {
      const e = await events.markChecked(db, id);
      return e ? ctx.send(200, { event: e }) : ctx.send(404, { error: "Kayıt bulunamadı." });
    }
    const target = { publish: "published", unpublish: "draft", cancel: "cancelled", archive: "archived" }[action];
    if (!target) return ctx.send(400, { error: "Bilinmeyen işlem." });
    const current = await events.getAdmin(db, id);
    if (!current) return ctx.send(404, { error: "Kayıt bulunamadı." });
    if (target === "published") {
      // Yayınlamadan önce kaydın tamamı yeniden doğrulanır.
      const check = validateEvent({ ...current, status: "published" }, { sourceIds });
      if (!check.ok) return ctx.send(422, { error: "Yayınlamadan önce eksikleri tamamlayın.", fields: check.errors });
    }
    return ctx.send(200, { event: await events.setStatus(db, id, target) });
  }

  if (method === "DELETE") {
    const ok = await events.deleteEvent(db, id);
    return ok ? ctx.send(200, { ok: true }) : ctx.send(404, { error: "Kayıt bulunamadı." });
  }
});
