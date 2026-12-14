"use strict";

const { fingerprint, normalize, titleSimilarity } = require("./text");

const TZ = "Europe/Istanbul";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SELECT = `
  e.id, e.title, e.summary, e.description, e.hours_note, e.district, e.venue_name, e.address,
  e.age_min, e.age_max, e.category, e.organizer, e.is_free, e.price_min, e.price_note, e.ticket_url,
  e.source_id, e.source_url, e.source_event_id, s.name AS source_name, s.website_url AS source_website,
  e.image_url, e.image_credit, e.image_permission, e.status, e.manual_override,
  to_char(e.start_at AT TIME ZONE '${TZ}', 'YYYY-MM-DD') AS start_date,
  to_char(e.start_at AT TIME ZONE '${TZ}', 'HH24:MI')    AS start_time,
  to_char(e.end_at   AT TIME ZONE '${TZ}', 'YYYY-MM-DD') AS end_date,
  to_char(e.end_at   AT TIME ZONE '${TZ}', 'HH24:MI')    AS end_time,
  to_char(e.last_checked_at AT TIME ZONE '${TZ}', 'YYYY-MM-DD') AS checked_date,
  to_char(e.updated_at AT TIME ZONE '${TZ}', 'YYYY-MM-DD HH24:MI') AS updated_local
`;

const FROM = `FROM events e JOIN sources s ON s.id = e.source_id`;

function isUuid(id) {
  return typeof id === "string" && UUID_RE.test(id);
}

/* Görsel yalnızca izin türü belirtilmişse dışarı verilir. */
function visibleImage(row) {
  return row.image_url && row.image_permission !== "none"
    ? { imageUrl: row.image_url, imageCredit: row.image_credit || null }
    : { imageUrl: null, imageCredit: null };
}

function priceOf(row) {
  if (row.is_free) return 0;
  return row.price_min == null ? null : Number(row.price_min);
}

/* Genel site biçimi (eski örnek veri alanlarıyla uyumlu: start, time, end, ageMin…). */
function toPublic(row) {
  const sameDay = !row.end_date || row.end_date === row.start_date;
  return {
    id: row.id,
    title: row.title,
    summary: row.summary || "",
    description: row.description || "",
    start: row.start_date,
    time: row.start_time,
    end: sameDay ? null : row.end_date,
    endTime: row.end_time && row.end_time !== "23:59" ? row.end_time : null,
    hoursNote: row.hours_note || null,
    district: row.district,
    venue: row.venue_name,
    address: row.address,
    ageMin: row.age_min,
    ageMax: row.age_max,
    category: row.category,
    organizer: row.organizer || null,
    isFree: row.is_free,
    price: priceOf(row),
    priceNote: row.price_note || null,
    ticketUrl: row.ticket_url || null,
    sourceName: row.source_name,
    sourceUrl: row.source_url,
    verified: row.checked_date,
    ...visibleImage(row),
  };
}

/* Yönetim biçimi: formun doldurulması için ham alanlar da dahil. */
function toAdmin(row) {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary || "",
    description: row.description || "",
    startDate: row.start_date,
    startTime: row.start_time,
    endDate: row.end_date || "",
    endTime: row.end_time || "",
    hoursNote: row.hours_note || "",
    district: row.district,
    venueName: row.venue_name,
    address: row.address,
    ageMin: row.age_min == null ? "" : row.age_min,
    ageMax: row.age_max == null ? "" : row.age_max,
    category: row.category,
    organizer: row.organizer || "",
    isFree: row.is_free,
    priceMin: row.price_min == null ? "" : String(Number(row.price_min)),
    priceNote: row.price_note || "",
    ticketUrl: row.ticket_url || "",
    sourceId: row.source_id,
    sourceName: row.source_name,
    sourceUrl: row.source_url,
    sourceEventId: row.source_event_id || "",
    imageUrl: row.image_url || "",
    imageCredit: row.image_credit || "",
    imagePermission: row.image_permission,
    status: row.status,
    manualOverride: row.manual_override,
    lastChecked: row.checked_date,
    updated: row.updated_local,
  };
}

async function listPublic(db) {
  const { rows } = await db.query(
    `SELECT ${SELECT} ${FROM}
      WHERE e.status = 'published' AND e.expires_at > now()
      ORDER BY e.start_at ASC, e.title ASC
      LIMIT 1000`
  );
  return rows.map(toPublic);
}

async function getPublic(db, id) {
  if (!isUuid(id)) return null;
  const { rows } = await db.query(
    `SELECT ${SELECT} ${FROM} WHERE e.id = $1 AND e.status = 'published' AND e.expires_at > now()`,
    [id]
  );
  return rows[0] ? toPublic(rows[0]) : null;
}

async function getAdmin(db, id) {
  if (!isUuid(id)) return null;
  const { rows } = await db.query(`SELECT ${SELECT} ${FROM} WHERE e.id = $1`, [id]);
  return rows[0] ? toAdmin(rows[0]) : null;
}

/* filters: { status: 'draft'|'published'|'cancelled'|'past'|'', q } */
async function listAdmin(db, filters) {
  const f = filters || {};
  const where = [];
  const params = [];
  if (f.status === "past") {
    where.push("e.expires_at <= now()");
  } else if (f.status === "upcoming") {
    where.push("e.expires_at > now()");
  } else if (f.status) {
    params.push(f.status);
    where.push("e.status = $" + params.length);
  }
  if (f.q) {
    params.push("%" + String(f.q).replace(/[%_\\]/g, "\\$&") + "%");
    where.push(`(e.title ILIKE $${params.length} OR e.venue_name ILIKE $${params.length} OR e.district ILIKE $${params.length})`);
  }
  const { rows } = await db.query(
    `SELECT ${SELECT} ${FROM}
      ${where.length ? "WHERE " + where.join(" AND ") : ""}
      ORDER BY e.start_at DESC
      LIMIT 500`,
    params
  );
  return rows.map(toAdmin);
}

async function listSources(db) {
  const { rows } = await db.query(
    "SELECT id, name, kind, website_url, ingest_mode, notes FROM sources ORDER BY sort_order, name"
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    websiteUrl: r.website_url || "",
    ingestMode: r.ingest_mode,
    notes: r.notes || "",
  }));
}

async function sourceIdSet(db) {
  const { rows } = await db.query("SELECT id FROM sources");
  return new Set(rows.map((r) => r.id));
}

function fingerprintOf(value) {
  return fingerprint({ title: value.title, localDate: value.startDate, venueName: value.venueName });
}

/* Aynı kayıt (birebir) ya da çok benzer kayıtlar. excludeId: güncellenen kaydın kendisi. */
async function findDuplicates(db, value, excludeId) {
  const fp = fingerprintOf(value);
  const exclude = isUuid(excludeId) ? excludeId : null;

  const exact = await db.query(
    `SELECT ${SELECT} ${FROM} WHERE e.fingerprint = $1 AND ($2::uuid IS NULL OR e.id <> $2::uuid)`,
    [fp, exclude]
  );
  if (exact.rows.length) return { exact: exact.rows.map(toAdmin), similar: [] };

  let bySource = [];
  if (value.sourceEventId) {
    const r = await db.query(
      `SELECT ${SELECT} ${FROM}
        WHERE e.source_id = $1 AND e.source_event_id = $2 AND ($3::uuid IS NULL OR e.id <> $3::uuid)`,
      [value.sourceId, value.sourceEventId, exclude]
    );
    bySource = r.rows.map(toAdmin);
    if (bySource.length) return { exact: bySource, similar: [] };
  }

  const near = await db.query(
    `SELECT ${SELECT} ${FROM}
      WHERE (e.start_at AT TIME ZONE '${TZ}')::date = $1::date
        AND e.status <> 'cancelled'
        AND ($2::uuid IS NULL OR e.id <> $2::uuid)`,
    [value.startDate, exclude]
  );
  const venueNorm = normalize(value.venueName);
  const similar = near.rows
    .filter((row) => {
      const sameWhere = row.district === value.district || normalize(row.venue_name) === venueNorm;
      return sameWhere && titleSimilarity(row.title, value.title) >= 0.6;
    })
    .map(toAdmin);
  return { exact: [], similar };
}

function endExpr(n) {
  return `CASE WHEN $${n}::text IS NULL THEN NULL ELSE ($${n}::text::timestamp AT TIME ZONE '${TZ}') END`;
}

/* expires_at: bitiş verilmişse bitiş, yoksa başlangıç gününün sonu (İstanbul). */
function expiresExpr(startN, endN) {
  return `COALESCE(
    CASE WHEN $${endN}::text IS NULL THEN NULL ELSE ($${endN}::text::timestamp AT TIME ZONE '${TZ}') END,
    ((date_trunc('day', $${startN}::text::timestamp) + interval '1 day') AT TIME ZONE '${TZ}')
  )`;
}

class Conflict extends Error {
  constructor(kind, events) {
    super(kind === "exact" ? "Bu etkinlik zaten kayıtlı." : "Çok benzer bir etkinlik kayıtlı.");
    this.name = "Conflict";
    this.kind = kind;
    this.events = events;
  }
}

function mapUniqueViolation(err) {
  if (err && err.code === "23505") {
    return new Conflict("exact", []);
  }
  return err;
}

async function createEvent(db, value, opts) {
  const o = opts || {};
  const dup = await findDuplicates(db, value, null);
  if (dup.exact.length) throw new Conflict("exact", dup.exact);
  if (dup.similar.length && !o.confirmDuplicate) throw new Conflict("similar", dup.similar);

  try {
    const { rows } = await db.query(
      `INSERT INTO events (
         title, summary, description, start_at, end_at, expires_at, hours_note,
         district, venue_name, address, age_min, age_max, category,
         is_free, price_min, price_note, ticket_url, source_id, source_url, source_event_id,
         image_url, image_credit, image_permission, fingerprint, status, manual_override, organizer
       ) VALUES (
         $1, $2, $3, ($4::text::timestamp AT TIME ZONE '${TZ}'), ${endExpr(5)}, ${expiresExpr(4, 5)}, $6,
         $7, $8, $9, $10, $11, $12,
         $13, $14, $15, $16, $17, $18, $19,
         $20, $21, $22, $23, $24, $25, $26
       ) RETURNING id`,
      [
        value.title, value.summary, value.description, value.startLocal, value.endLocal, value.hoursNote,
        value.district, value.venueName, value.address, value.ageMin, value.ageMax, value.category,
        value.isFree, value.priceMin, value.priceNote, value.ticketUrl, value.sourceId, value.sourceUrl, value.sourceEventId,
        value.imageUrl, value.imageCredit, value.imagePermission, fingerprintOf(value), value.status,
        Boolean(o.manual), value.organizer,
      ]
    );
    return getAdmin(db, rows[0].id);
  } catch (err) {
    throw mapUniqueViolation(err);
  }
}

async function updateEvent(db, id, value, opts) {
  const o = opts || {};
  if (!isUuid(id)) return null;
  const current = await getAdmin(db, id);
  if (!current) return null;

  const dup = await findDuplicates(db, value, id);
  if (dup.exact.length) throw new Conflict("exact", dup.exact);
  if (dup.similar.length && !o.confirmDuplicate) throw new Conflict("similar", dup.similar);

  try {
    await db.query(
      `UPDATE events SET
         title = $2, summary = $3, description = $4,
         start_at = ($5::text::timestamp AT TIME ZONE '${TZ}'),
         end_at = ${endExpr(6)}, expires_at = ${expiresExpr(5, 6)},
         hours_note = $7, district = $8, venue_name = $9, address = $10,
         age_min = $11, age_max = $12, category = $13,
         is_free = $14, price_min = $15, price_note = $16, ticket_url = $17,
         source_id = $18, source_url = $19, source_event_id = $20,
         image_url = $21, image_credit = $22, image_permission = $23,
         fingerprint = $24, status = $25,
         manual_override = CASE WHEN $26::boolean THEN true ELSE manual_override END,
         last_checked_at = CASE WHEN $27::boolean THEN now() ELSE last_checked_at END,
         organizer = $28,
         updated_at = now()
       WHERE id = $1`,
      [
        id, value.title, value.summary, value.description, value.startLocal, value.endLocal,
        value.hoursNote, value.district, value.venueName, value.address,
        value.ageMin, value.ageMax, value.category,
        value.isFree, value.priceMin, value.priceNote, value.ticketUrl,
        value.sourceId, value.sourceUrl, value.sourceEventId,
        value.imageUrl, value.imageCredit, value.imagePermission,
        fingerprintOf(value), value.status,
        o.manual !== false, // yönetim panelinden yapılan düzenleme içe aktarımın üzerine yazmasını engeller
        Boolean(o.markChecked), value.organizer,
      ]
    );
  } catch (err) {
    throw mapUniqueViolation(err);
  }
  return getAdmin(db, id);
}

async function findBySourceEvent(db, sourceId, sourceEventId) {
  if (!sourceEventId) return null;
  const { rows } = await db.query(
    `SELECT ${SELECT} ${FROM} WHERE e.source_id = $1 AND e.source_event_id = $2`,
    [sourceId, sourceEventId]
  );
  return rows[0] ? toAdmin(rows[0]) : null;
}

async function setSourceIngestMode(db, id, ingestMode, notes) {
  const { rows } = await db.query(
    `UPDATE sources SET ingest_mode = $2, notes = COALESCE($3, notes) WHERE id = $1
     RETURNING id, name, kind, website_url, ingest_mode, notes`,
    [id, ingestMode, notes == null ? null : notes]
  );
  return rows[0] || null;
}

async function setStatus(db, id, status) {
  if (!isUuid(id)) return null;
  await db.query("UPDATE events SET status = $2, updated_at = now() WHERE id = $1", [id, status]);
  return getAdmin(db, id);
}

async function markChecked(db, id) {
  if (!isUuid(id)) return null;
  await db.query("UPDATE events SET last_checked_at = now(), updated_at = now() WHERE id = $1", [id]);
  return getAdmin(db, id);
}

async function deleteEvent(db, id) {
  if (!isUuid(id)) return false;
  const { rows } = await db.query("DELETE FROM events WHERE id = $1 RETURNING id", [id]);
  return rows.length > 0;
}

module.exports = {
  Conflict,
  isUuid,
  toPublic,
  toAdmin,
  listPublic,
  getPublic,
  getAdmin,
  listAdmin,
  listSources,
  sourceIdSet,
  findDuplicates,
  findBySourceEvent,
  setSourceIngestMode,
  createEvent,
  updateEvent,
  setStatus,
  markChecked,
  deleteEvent,
  fingerprintOf,
};
