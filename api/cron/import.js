"use strict";

const crypto = require("node:crypto");
const { route } = require("../../lib/http");
const { runImport } = require("../../lib/ingest");
const { adapters } = require("../../ingest");

function bearerOk(req) {
  const secret = process.env.CRON_SECRET || "";
  if (secret.length < 16) return null; // yapılandırılmamış
  const header = String((req.headers && req.headers.authorization) || "");
  const a = crypto.createHash("sha256").update(header).digest();
  const b = crypto.createHash("sha256").update("Bearer " + secret).digest();
  return crypto.timingSafeEqual(a, b);
}

/* Zamanlanmış içe aktarma. Vercel Cron, CRON_SECRET tanımlıysa Authorization: Bearer … gönderir. */
module.exports = route({ methods: ["GET", "POST"] }, async (ctx) => {
  ctx.res.setHeader("Cache-Control", "no-store");
  const ok = bearerOk(ctx.req);
  if (ok === null) return ctx.send(503, { error: "CRON_SECRET tanımlı değil." });
  if (!ok) return ctx.send(401, { error: "Yetkisiz." });
  const summary = await runImport(ctx.db, adapters, { now: new Date() });
  return ctx.send(200, summary);
});
