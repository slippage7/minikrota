"use strict";

const { route } = require("../../lib/http");
const auth = require("../../lib/auth");

module.exports = route({ methods: ["POST"], db: false }, async (ctx) => {
  ctx.res.setHeader("Cache-Control", "no-store");
  if (!auth.csrfOk(ctx.req)) return ctx.send(403, { error: "İstek doğrulanamadı." });
  return ctx.send(200, { ok: true }, { "Set-Cookie": auth.clearCookie() });
});
