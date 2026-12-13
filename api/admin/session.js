"use strict";

const { route } = require("../../lib/http");
const auth = require("../../lib/auth");
const database = require("../../lib/db");
const { DISTRICTS, CATEGORIES } = require("../../public/js/filter.js");

/* Oturum durumu ve panelin ihtiyaç duyduğu sabit listeler. */
module.exports = route({ methods: ["GET"], db: false }, async (ctx) => {
  ctx.res.setHeader("Cache-Control", "no-store");
  const loginConfigured = auth.configured();
  const authenticated = loginConfigured && auth.isAuthenticated(ctx.req);
  const body = {
    loginConfigured,
    databaseConfigured: database.isConfigured(),
    authenticated,
  };
  if (authenticated) {
    body.districts = DISTRICTS;
    body.categories = CATEGORIES;
  }
  return ctx.send(200, body);
});
