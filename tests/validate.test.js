"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { validateEvent } = require("../lib/validate");
const { sample } = require("./helpers");

const ids = new Set(["kultur-istanbul"]);

test("geçerli kayıt kabul edilir", () => {
  assert.equal(validateEvent(sample(), { sourceIds: ids }).ok, true);
});

test("kaynak bağlantısı zorunlu ve https olmalı", () => {
  assert.ok(validateEvent(sample({ sourceUrl: "" }), { sourceIds: ids }).errors.sourceUrl);
  assert.ok(validateEvent(sample({ sourceUrl: "http://example.com" }), { sourceIds: ids }).errors.sourceUrl);
  assert.ok(validateEvent(sample({ sourceUrl: "javascript:alert(1)" }), { sourceIds: ids }).errors.sourceUrl);
  assert.ok(validateEvent(sample({ sourceUrl: "https://u:p@example.com" }), { sourceIds: ids }).errors.sourceUrl);
});

test("bilinmeyen kaynak, ilçe ve kategori reddedilir", () => {
  const r = validateEvent(sample({ sourceId: "yok", district: "Atlantis", category: "Kumar" }), { sourceIds: ids });
  assert.ok(r.errors.sourceId && r.errors.district && r.errors.category);
});

test("olmayan tarih ve bitişin başlangıçtan önce olması reddedilir", () => {
  assert.ok(validateEvent(sample({ startDate: "2027-02-30" }), { sourceIds: ids }).errors.startDate);
  const r = validateEvent(sample({ startDate: "2027-03-10", endDate: "2027-03-09" }), { sourceIds: ids });
  assert.ok(r.errors.endDate);
});

test("yaş aralığı sınırları", () => {
  assert.ok(validateEvent(sample({ ageMin: 9, ageMax: 5 }), { sourceIds: ids }).errors.ageMax);
  assert.ok(validateEvent(sample({ ageMin: -1 }), { sourceIds: ids }).errors.ageMin);
  assert.ok(validateEvent(sample({ ageMax: 40 }), { sourceIds: ids }).errors.ageMax);
});

test("ücretli etkinlikte ücret ya da not gerekir", () => {
  assert.ok(validateEvent(sample({ isFree: false }), { sourceIds: ids }).errors.priceMin);
  assert.equal(validateEvent(sample({ isFree: false, priceNote: "Bilet için kaynağa bakın" }), { sourceIds: ids }).ok, true);
});
