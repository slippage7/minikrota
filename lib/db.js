"use strict";

const { applySchema } = require("./schema");

/* Tek bir `query(text, params) -> { rows }` arayüzü. Üretimde `pg`, testlerde PGlite.
   Bağlantı dizesi: Vercel/Neon entegrasyonunun eklediği DATABASE_URL (ya da POSTGRES_URL). */

let pool = null;
let override = null;
let schemaReady = null;

function connectionString() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
}

function isConfigured() {
  return Boolean(override || connectionString());
}

function getDb() {
  if (override) return override;
  const url = connectionString();
  if (!url) return null;
  if (!pool) {
    const { Pool } = require("pg");
    pool = new Pool({
      connectionString: url,
      max: 1, // sunucusuz işlev: örnek başına tek bağlantı yeter
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 8000,
    });
    pool.on("error", (err) => console.error("pg havuz hatası:", err.message));
  }
  return pool;
}

async function ready() {
  const db = getDb();
  if (!db) return null;
  if (!schemaReady) {
    schemaReady = applySchema(db).catch((err) => {
      schemaReady = null; // bir sonraki istekte yeniden dene
      throw err;
    });
  }
  await schemaReady;
  return db;
}

/* Testler için: sahte veya bellek içi veritabanı ver. */
function setDb(db) {
  override = db;
  schemaReady = null;
}

module.exports = { getDb, ready, isConfigured, setDb };
