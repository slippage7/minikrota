"use strict";

const auth = require("./auth");
const database = require("./db");

function send(res, status, body, headers) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  Object.keys(headers || {}).forEach((k) => res.setHeader(k, headers[k]));
  res.end(JSON.stringify(body));
}

function readBody(req) {
  const b = req.body;
  if (b == null || b === "") return {};
  if (typeof b === "string") {
    try {
      return JSON.parse(b);
    } catch (e) {
      return null;
    }
  }
  return typeof b === "object" ? b : null;
}

function query(req) {
  if (req.query && typeof req.query === "object") return req.query;
  const url = new URL(req.url || "/", "http://localhost");
  return Object.fromEntries(url.searchParams.entries());
}

/* Ortak sarmalayıcı: yöntem denetimi, hata yakalama ve (admin için) oturum + CSRF kontrolü. */
function route(options, handler) {
  const methods = options.methods;
  return async function (req, res) {
    try {
      const method = String(req.method || "GET").toUpperCase();
      if (methods.indexOf(method) === -1) {
        res.setHeader("Allow", methods.join(", "));
        return send(res, 405, { error: "Bu yöntem desteklenmiyor." });
      }
      if (options.admin) {
        res.setHeader("Cache-Control", "no-store");
        if (!auth.configured()) {
          return send(res, 503, { error: "Yönetim girişi henüz yapılandırılmadı (ADMIN_PASSWORD ve SESSION_SECRET gerekli)." });
        }
        if (!auth.csrfOk(req)) return send(res, 403, { error: "İstek doğrulanamadı." });
        if (!auth.isAuthenticated(req)) return send(res, 401, { error: "Oturum gerekli." });
      }
      let db = null;
      if (options.db !== false) {
        if (!database.isConfigured()) {
          if (options.optionalDb) {
            db = null;
          } else {
            return send(res, 503, { error: "Veritabanı bağlı değil." });
          }
        } else {
          db = await database.ready();
        }
      }
      const ctx = {
        db,
        method,
        query: query(req),
        body: method === "GET" || method === "HEAD" ? {} : readBody(req),
        send: (status, body, headers) => send(res, status, body, headers),
        res,
        req,
      };
      if (ctx.body === null) return send(res, 400, { error: "Gövde geçerli JSON değil." });
      return await handler(ctx);
    } catch (err) {
      console.error("API hatası:", err && err.stack ? err.stack : err);
      return send(res, 500, { error: "Beklenmeyen bir hata oluştu." });
    }
  };
}

module.exports = { send, readBody, query, route };
