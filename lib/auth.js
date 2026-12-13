"use strict";

const crypto = require("node:crypto");

const COOKIE = "mr_admin";
const SESSION_SECONDS = 12 * 60 * 60;
const MAX_FAILS = 5;
const WINDOW_MINUTES = 15;

function configured() {
  const pw = process.env.ADMIN_PASSWORD || "";
  const secret = process.env.SESSION_SECRET || "";
  return pw.length >= 8 && secret.length >= 32;
}

function sha(value) {
  return crypto.createHash("sha256").update(String(value)).digest();
}

/* Sabit sürede karşılaştırma. */
function passwordOk(candidate) {
  const expected = process.env.ADMIN_PASSWORD || "";
  if (!expected) return false;
  return crypto.timingSafeEqual(sha(candidate), sha(expected));
}

function sign(payload) {
  return crypto
    .createHmac("sha256", process.env.SESSION_SECRET || "")
    .update(payload)
    .digest("base64url");
}

function makeToken(nowMs) {
  const exp = Math.floor((nowMs || Date.now()) / 1000) + SESSION_SECONDS;
  const payload = "v1." + exp;
  return payload + "." + sign(payload);
}

function verifyToken(token, nowMs) {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const payload = parts[0] + "." + parts[1];
  const expected = sign(payload);
  const given = parts[2];
  if (given.length !== expected.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return false;
  const exp = Number(parts[1]);
  return Number.isFinite(exp) && exp > Math.floor((nowMs || Date.now()) / 1000);
}

function parseCookies(header) {
  const out = {};
  String(header || "")
    .split(";")
    .forEach((part) => {
      const idx = part.indexOf("=");
      if (idx === -1) return;
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    });
  return out;
}

function sessionCookie(token) {
  return `${COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_SECONDS}`;
}

function clearCookie() {
  return `${COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
}

function isAuthenticated(req) {
  if (!configured()) return false;
  const cookies = parseCookies(req.headers && req.headers.cookie);
  return verifyToken(cookies[COOKIE]);
}

/* Değiştiren isteklerde özel başlık zorunlu: çapraz site form gönderimini engeller. */
function csrfOk(req) {
  const method = String(req.method || "GET").toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  return req.headers && req.headers["x-requested-with"] === "minikrota";
}

function clientIp(req) {
  const fwd = String((req.headers && req.headers["x-forwarded-for"]) || "");
  return (fwd.split(",")[0] || (req.socket && req.socket.remoteAddress) || "bilinmiyor").trim();
}

async function tooManyAttempts(db, ip) {
  const { rows } = await db.query(
    `SELECT count(*)::int AS n FROM admin_login_attempts
      WHERE ip = $1 AND at > now() - ($2::int * interval '1 minute')`,
    [ip, WINDOW_MINUTES]
  );
  return rows[0].n >= MAX_FAILS;
}

async function recordFailure(db, ip) {
  await db.query("INSERT INTO admin_login_attempts (ip) VALUES ($1)", [ip]);
  await db.query("DELETE FROM admin_login_attempts WHERE at < now() - interval '1 day'");
}

async function clearFailures(db, ip) {
  await db.query("DELETE FROM admin_login_attempts WHERE ip = $1", [ip]);
}

module.exports = {
  COOKIE,
  configured,
  passwordOk,
  makeToken,
  verifyToken,
  parseCookies,
  sessionCookie,
  clearCookie,
  isAuthenticated,
  csrfOk,
  clientIp,
  tooManyAttempts,
  recordFailure,
  clearFailures,
};
