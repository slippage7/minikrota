"use strict";

const { route } = require("../../lib/http");
const auth = require("../../lib/auth");

module.exports = route({ methods: ["POST"] }, async (ctx) => {
  ctx.res.setHeader("Cache-Control", "no-store");
  if (!auth.configured()) {
    return ctx.send(503, { error: "Yönetim girişi henüz yapılandırılmadı (ADMIN_PASSWORD ve SESSION_SECRET gerekli)." });
  }
  if (ctx.req.headers["x-requested-with"] !== "minikrota") {
    return ctx.send(403, { error: "İstek doğrulanamadı." });
  }
  const ip = auth.clientIp(ctx.req);
  if (await auth.tooManyAttempts(ctx.db, ip)) {
    return ctx.send(429, { error: "Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin." });
  }
  const password = typeof ctx.body.password === "string" ? ctx.body.password : "";
  if (!auth.passwordOk(password)) {
    await auth.recordFailure(ctx.db, ip);
    return ctx.send(401, { error: "Şifre hatalı." });
  }
  await auth.clearFailures(ctx.db, ip);
  return ctx.send(200, { ok: true }, { "Set-Cookie": auth.sessionCookie(auth.makeToken()) });
});
