"use strict";

/* Veritabanı şeması. Her ifade idempotent: ilk istekte otomatik çalışır,
   elle migration gerekmez. Saat dilimi: tüm zamanlar timestamptz, gösterim Europe/Istanbul. */

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS sources (
    id            text PRIMARY KEY,
    name          text NOT NULL,
    kind          text NOT NULL CHECK (kind IN ('platform','resmi','belediye','kurum')),
    website_url   text,
    ingest_mode   text NOT NULL DEFAULT 'manual' CHECK (ingest_mode IN ('manual','izinli-api','beklemede')),
    notes         text,
    sort_order    integer NOT NULL DEFAULT 0
  )`,

  `CREATE TABLE IF NOT EXISTS events (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title            text NOT NULL,
    summary          text NOT NULL DEFAULT '',
    description      text NOT NULL DEFAULT '',
    start_at         timestamptz NOT NULL,
    end_at           timestamptz,
    expires_at       timestamptz NOT NULL,
    hours_note       text,
    district         text NOT NULL,
    venue_name       text NOT NULL,
    address          text NOT NULL,
    age_min          smallint NOT NULL CHECK (age_min BETWEEN 0 AND 18),
    age_max          smallint NOT NULL CHECK (age_max BETWEEN 0 AND 18),
    category         text NOT NULL,
    organizer        text,
    is_free          boolean NOT NULL,
    price_min        numeric(8,2) CHECK (price_min IS NULL OR price_min >= 0),
    price_note       text,
    ticket_url       text,
    source_id        text NOT NULL REFERENCES sources(id),
    source_url       text NOT NULL,
    source_event_id  text,
    image_url        text,
    image_credit     text,
    image_permission text NOT NULL DEFAULT 'none'
                     CHECK (image_permission IN ('none','own','licensed','source-permitted')),
    fingerprint      text NOT NULL,
    status           text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','cancelled')),
    manual_override  boolean NOT NULL DEFAULT false,
    last_checked_at  timestamptz NOT NULL DEFAULT now(),
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT age_order CHECK (age_max >= age_min),
    CONSTRAINT image_needs_permission CHECK (image_url IS NULL OR image_permission <> 'none'),
    CONSTRAINT events_fingerprint_key UNIQUE (fingerprint)
  )`,

  `ALTER TABLE events ALTER COLUMN age_min DROP NOT NULL`,
  `ALTER TABLE events ALTER COLUMN age_max DROP NOT NULL`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS organizer text`,
  `DO $$ BEGIN
     IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'events_status_check2') THEN
       ALTER TABLE events DROP CONSTRAINT IF EXISTS events_status_check;
       ALTER TABLE events ADD CONSTRAINT events_status_check2
         CHECK (status IN ('draft','published','cancelled','archived'));
     END IF;
   END $$`,
  `CREATE TABLE IF NOT EXISTS event_images (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    content_type  text NOT NULL CHECK (content_type IN ('image/jpeg','image/png','image/webp')),
    data          bytea NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
  )`,

  `CREATE UNIQUE INDEX IF NOT EXISTS events_source_event_key
     ON events (source_id, source_event_id) WHERE source_event_id IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS events_public_idx ON events (status, expires_at)`,
  `CREATE INDEX IF NOT EXISTS events_start_idx ON events (start_at)`,

  `CREATE TABLE IF NOT EXISTS admin_login_attempts (
    id  bigserial PRIMARY KEY,
    ip  text NOT NULL,
    at  timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS admin_login_attempts_idx ON admin_login_attempts (ip, at)`,
];

/* Kaynak kayıtları: yalnızca kuruluşun adı ve (bilinen) ana sayfası.
   ingest_mode: 'manual' = elle girilir; 'izinli-api' = yazılı izinle resmî API/akış var;
   'beklemede' = izin/akış araştırılıyor. Hiçbir kaynaktan şu an otomatik alım yapılmıyor. */
const SOURCES = [
  ["kultur-istanbul", "Kültür.İstanbul", "resmi", "https://kultur.istanbul", 10],
  ["akm-istanbul", "AKM İstanbul", "resmi", "https://akmistanbul.gov.tr", 20],
  ["idea-cocuk-kadikoy", "İDEA Çocuk – Kadıköy Belediyesi", "belediye", null, 30],
  ["ibb-yuvamiz-istanbul", "İBB Yuvamız İstanbul", "belediye", null, 40],
  ["biletinial", "Biletinial", "platform", "https://www.biletinial.com", 50],
  ["biletix", "Biletix", "platform", "https://www.biletix.com", 60],
  ["bubilet", "Bubilet", "platform", "https://www.bubilet.com.tr", 70],
  ["passo", "Passo", "platform", "https://www.passo.com.tr", 80],
  ["ilce-belediyeleri", "İlçe belediyeleri (resmî kültür/etkinlik takvimi)", "belediye", null, 90],
  ["kultur-kurumlari", "Müze, sanat merkezi ve kültür kurumları (kendi etkinlik sayfası)", "kurum", null, 100],
];

async function applySchema(db) {
  for (const sql of STATEMENTS) {
    await db.query(sql);
  }
  for (const [id, name, kind, url, order] of SOURCES) {
    await db.query(
      `INSERT INTO sources (id, name, kind, website_url, sort_order)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING`,
      [id, name, kind, url, order]
    );
  }
}

module.exports = { STATEMENTS, SOURCES, applySchema };
