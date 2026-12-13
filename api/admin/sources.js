"use strict";

const { route } = require("../../lib/http");
const events = require("../../lib/events");

/* GET: kaynak listesi. PATCH {id, ingestMode, notes}: kaynağın alım modunu işaretle
   (manual | beklemede | izinli-api). 'izinli-api' yalnızca yazılı izin/resmî akış varsa kullanılmalı. */
module.exports = route({ methods: ["GET", "PATCH"], admin: true }, async (ctx) => {
  if (ctx.method === "GET") return ctx.send(200, { sources: await events.listSources(ctx.db) });

  const id = String(ctx.body.id || "");
  const mode = String(ctx.body.ingestMode || "");
  if (["manual", "beklemede", "izinli-api"].indexOf(mode) === -1) {
    return ctx.send(400, { error: "Geçersiz alım modu." });
  }
  const notes = typeof ctx.body.notes === "string" ? ctx.body.notes.trim().slice(0, 500) : null;
  const row = await events.setSourceIngestMode(ctx.db, id, mode, notes);
  return row ? ctx.send(200, { ok: true }) : ctx.send(404, { error: "Kaynak bulunamadı." });
});
