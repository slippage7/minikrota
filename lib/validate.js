"use strict";

const { DISTRICTS, CATEGORIES } = require("../public/js/filter.js");

const STATUSES = ["draft", "published", "cancelled", "archived"];
const OWN_IMAGE_RE = /^\/api\/image\?id=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMAGE_PERMISSIONS = ["none", "own", "licensed", "source-permitted"];

function str(value) {
  return typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
}

function isRealDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

function isTime(t) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
}

function cleanUrl(value) {
  const raw = str(value);
  if (!raw) return { value: null };
  if (raw.length > 2000) return { error: "Bağlantı çok uzun." };
  let url;
  try {
    url = new URL(raw);
  } catch (e) {
    return { error: "Geçerli bir bağlantı girin (https://… ile başlamalı)." };
  }
  if (url.protocol !== "https:") return { error: "Bağlantı https:// ile başlamalı." };
  if (url.username || url.password) return { error: "Bağlantıda kullanıcı adı/şifre olamaz." };
  return { value: url.toString() };
}

function intField(value, label, min, max, errors, key) {
  const raw = str(value);
  if (raw === "") {
    errors[key] = label + " zorunlu.";
    return null;
  }
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    errors[key] = label + " " + min + "–" + max + " arasında tam sayı olmalı.";
    return null;
  }
  return n;
}

/* Yönetim formundan ya da içe aktarma bağdaştırıcısından gelen kaydı doğrular.
   sourceIds: geçerli kaynak kimlikleri kümesi (yoksa kontrol edilmez).
   Dönüş: { ok, value, errors } — errors alan adına göre Türkçe ileti içerir. */
function validateEvent(input, opts) {
  const o = opts || {};
  const i = input || {};
  const errors = {};
  const v = {};

  v.title = str(i.title);
  if (v.title.length < 3 || v.title.length > 160) errors.title = "Başlık 3–160 karakter olmalı.";

  v.summary = str(i.summary);
  if (v.summary.length > 240) errors.summary = "Kısa özet en fazla 240 karakter olabilir.";

  v.description = str(i.description);
  if (v.description.length > 4000) errors.description = "Açıklama en fazla 4000 karakter olabilir.";

  const startDate = str(i.startDate);
  const startTime = str(i.startTime);
  if (!isRealDate(startDate)) errors.startDate = "Başlangıç tarihi geçerli değil.";
  if (!isTime(startTime)) errors.startTime = "Başlangıç saati SS:DD biçiminde olmalı.";
  const endDate = str(i.endDate);
  const endTime = str(i.endTime);
  if (endDate && !isRealDate(endDate)) errors.endDate = "Bitiş tarihi geçerli değil.";
  if (endTime && !isTime(endTime)) errors.endTime = "Bitiş saati SS:DD biçiminde olmalı.";

  v.startLocal = !errors.startDate && !errors.startTime ? startDate + " " + startTime : null;
  v.endLocal = null;
  if (v.startLocal && !errors.endDate && !errors.endTime && (endDate || endTime)) {
    const day = endDate || startDate;
    v.endLocal = day + " " + (endTime || "23:59");
    if (v.endLocal < v.startLocal) {
      errors.endDate = "Bitiş, başlangıçtan önce olamaz.";
      v.endLocal = null;
    }
  }
  v.startDate = startDate;
  v.startTime = startTime;

  v.hoursNote = str(i.hoursNote) || null;
  if (v.hoursNote && v.hoursNote.length > 120) errors.hoursNote = "Saat notu en fazla 120 karakter olabilir.";

  v.district = str(i.district);
  if (DISTRICTS.indexOf(v.district) === -1) errors.district = "Listeden bir ilçe seçin.";

  v.venueName = str(i.venueName);
  if (v.venueName.length < 2 || v.venueName.length > 160) errors.venueName = "Mekân adı 2–160 karakter olmalı.";

  v.address = str(i.address);
  if (v.address.length < 5 || v.address.length > 240) errors.address = "Adres 5–240 karakter olmalı.";

  /* Yaş aralığı kaynakta belirtilmemişse ikisi de boş bırakılır; yaş uydurulmaz. */
  const ageMinRaw = str(i.ageMin);
  const ageMaxRaw = str(i.ageMax);
  v.ageMin = null;
  v.ageMax = null;
  if (ageMinRaw !== "" || ageMaxRaw !== "") {
    v.ageMin = intField(i.ageMin, "En düşük yaş", 0, 18, errors, "ageMin");
    v.ageMax = intField(i.ageMax, "En yüksek yaş", 0, 18, errors, "ageMax");
    if (v.ageMin != null && v.ageMax != null && v.ageMax < v.ageMin) {
      errors.ageMax = "En yüksek yaş, en düşükten küçük olamaz.";
    }
  }

  v.category = str(i.category);
  if (CATEGORIES.indexOf(v.category) === -1) errors.category = "Listeden bir kategori seçin.";

  v.isFree = i.isFree === true || i.isFree === "true" || i.isFree === "on";
  v.priceNote = str(i.priceNote) || null;
  if (v.priceNote && v.priceNote.length > 120) errors.priceNote = "Ücret notu en fazla 120 karakter olabilir.";
  v.priceMin = null;
  const rawPrice = str(i.priceMin).replace(",", ".");
  if (!v.isFree) {
    if (rawPrice !== "") {
      const n = Number(rawPrice);
      if (!Number.isFinite(n) || n < 0 || n > 100000) errors.priceMin = "Ücret 0 ile 100000 arasında bir sayı olmalı.";
      else v.priceMin = Math.round(n * 100) / 100;
    }
    if (v.priceMin == null && !v.priceNote && !errors.priceMin) {
      errors.priceMin = "Ücretli etkinlik için ücret ya da ücret notu girin.";
    }
  }

  const ticket = cleanUrl(i.ticketUrl);
  if (ticket.error) errors.ticketUrl = ticket.error;
  v.ticketUrl = ticket.value || null;

  v.sourceId = str(i.sourceId);
  if (!v.sourceId) errors.sourceId = "Kaynak seçin.";
  else if (o.sourceIds && !o.sourceIds.has(v.sourceId)) errors.sourceId = "Bilinmeyen kaynak.";

  const source = cleanUrl(i.sourceUrl);
  if (source.error) errors.sourceUrl = source.error;
  else if (!source.value) errors.sourceUrl = "Resmî etkinlik sayfasının bağlantısı zorunlu.";
  v.sourceUrl = source.value;

  v.sourceEventId = str(i.sourceEventId) || null;

  v.imagePermission = str(i.imagePermission) || "none";
  if (IMAGE_PERMISSIONS.indexOf(v.imagePermission) === -1) errors.imagePermission = "Geçersiz görsel izin türü.";
  const rawImage = str(i.imageUrl);
  const image = OWN_IMAGE_RE.test(rawImage) ? { value: rawImage } : cleanUrl(i.imageUrl);
  if (image.error) errors.imageUrl = image.error;
  v.imageUrl = image.value || null;
  v.imageCredit = str(i.imageCredit) || null;
  if (v.imageCredit && v.imageCredit.length > 160) errors.imageCredit = "Görsel kaynağı en fazla 160 karakter olabilir.";
  if (v.imageUrl && v.imagePermission === "none") {
    errors.imagePermission = "Görsel eklemek için kullanım izni türünü belirtin; izin yoksa görsel eklemeyin.";
  }
  if (v.imageUrl && (v.imagePermission === "licensed" || v.imagePermission === "source-permitted") && !v.imageCredit) {
    errors.imageCredit = "Bu izin türünde görsel sahibini/kaynağını yazın.";
  }
  if (!v.imageUrl) {
    v.imageCredit = null;
    v.imagePermission = "none";
  }

  v.organizer = str(i.organizer) || null;
  if (v.organizer && v.organizer.length > 120) errors.organizer = "Organizatör adı en fazla 120 karakter olabilir.";

  v.status = str(i.status) || "draft";
  if (STATUSES.indexOf(v.status) === -1) errors.status = "Geçersiz durum.";
  if (v.status === "published") {
    if (v.description.length < 20 && v.summary.length < 20) {
      errors.description = "Yayınlamak için en az 20 karakterlik bir açıklama veya özet gerekli.";
    }
  }

  return { ok: Object.keys(errors).length === 0, value: v, errors };
}

module.exports = { validateEvent, STATUSES, IMAGE_PERMISSIONS, isRealDate, isTime };
