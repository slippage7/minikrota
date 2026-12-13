"use strict";

/* Yerel geliştirme sunucusu: public/ klasörünü ve /api uçlarını sunar.
   Veritabanı: DATABASE_URL varsa o, yoksa BELLEK İÇİ (PGlite) — kapanınca veri silinir.
   Kullanım:  ADMIN_PASSWORD=denemesifre1 SESSION_SECRET=$(openssl rand -hex 24) node scripts/dev.js
   Bu betik hiçbir etkinlik eklemez; veri yönetim panelinden girilir. */

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const ROOT = path.join(__dirname, "..", "public");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
};

async function main() {
  if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) {
    const { PGlite } = require("@electric-sql/pglite");
    const pg = new PGlite();
    require("../lib/db").setDb({ query: (t, p) => pg.query(t, p) });
    console.log("Bellek içi veritabanı kullanılıyor (kalıcı değil).");
  }

  const routes = {
    "/api/events": require("../api/events"),
    "/api/admin/login": require("../api/admin/login"),
    "/api/admin/logout": require("../api/admin/logout"),
    "/api/admin/session": require("../api/admin/session"),
    "/api/admin/events": require("../api/admin/events"),
    "/api/admin/sources": require("../api/admin/sources"),
    "/api/cron/import": require("../api/cron/import"),
  };

  http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    const handler = routes[url.pathname];
    if (handler) {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        req.body = raw;
        req.query = Object.fromEntries(url.searchParams.entries());
        // Vercel'deki gibi: Secure çerez yerel http'de de çalışsın diye dev'de işaret kaldırılır.
        const origSet = res.setHeader.bind(res);
        res.setHeader = (k, v) => origSet(k, k.toLowerCase() === "set-cookie" && process.env.DEV_INSECURE_COOKIE ? String(v).replace("; Secure", "") : v);
        handler(req, res);
      });
      return;
    }
    let file = decodeURIComponent(url.pathname);
    if (file === "/") file = "/index";
    let target = path.join(ROOT, file);
    if (!target.startsWith(ROOT)) { res.statusCode = 403; return res.end("yasak"); }
    if (!path.extname(target)) target += ".html";
    fs.readFile(target, (err, data) => {
      if (err) { res.statusCode = 404; return res.end("bulunamadı"); }
      res.setHeader("Content-Type", TYPES[path.extname(target)] || "application/octet-stream");
      res.end(data);
    });
  }).listen(PORT, () => console.log("http://localhost:" + PORT));
}

main();
