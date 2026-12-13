/* Saf filtre fonksiyonları. Tarayıcıda window.MinikFilter, Node'da module.exports.
   DOM kullanmaz; böylece `node --test` aynı kuralları çalıştırabilir. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.MinikFilter = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Bugün: ziyaretçinin cihaz saatinden değil, İstanbul saatine göre hesaplanır.
  function todayISO() {
    try {
      var parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Istanbul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      if (/^\d{4}-\d{2}-\d{2}$/.test(parts)) return parts;
    } catch (e) {
      /* eski tarayıcı: aşağıdaki yedeğe düş */
    }
    var d = new Date();
    return (
      d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
    );
  }

  var TODAY = todayISO();

  var DISTRICTS = [
    "Adalar",
    "Arnavutköy",
    "Ataşehir",
    "Avcılar",
    "Bağcılar",
    "Bahçelievler",
    "Bakırköy",
    "Başakşehir",
    "Bayrampaşa",
    "Beşiktaş",
    "Beykoz",
    "Beylikdüzü",
    "Beyoğlu",
    "Büyükçekmece",
    "Çatalca",
    "Çekmeköy",
    "Esenler",
    "Esenyurt",
    "Eyüpsultan",
    "Fatih",
    "Gaziosmanpaşa",
    "Güngören",
    "Kadıköy",
    "Kağıthane",
    "Kartal",
    "Küçükçekmece",
    "Maltepe",
    "Pendik",
    "Sancaktepe",
    "Sarıyer",
    "Silivri",
    "Sultanbeyli",
    "Sultangazi",
    "Şile",
    "Şişli",
    "Tuzla",
    "Ümraniye",
    "Üsküdar",
    "Zeytinburnu",
  ];

  var CATEGORIES = [
    "Atölye",
    "Tiyatro",
    "Müzik",
    "Müze",
    "Sergi",
    "Sinema",
    "Bilim",
    "Spor",
    "Park",
    "Festival",
  ];

  var AGE_BANDS = [
    { id: "0-2", label: "0–2", min: 0, max: 2 },
    { id: "3-5", label: "3–5", min: 3, max: 5 },
    { id: "6-8", label: "6–8", min: 6, max: 8 },
    { id: "9-12", label: "9–12", min: 9, max: 12 },
    { id: "13+", label: "13+", min: 13, max: 99 },
  ];

  function endDate(event) {
    return event.end || event.start;
  }

  function isUpcoming(event, today) {
    return endDate(event) >= (today || TODAY);
  }

  function isOnDate(event, date) {
    if (!date) return false;
    return date >= event.start && date <= endDate(event);
  }

  function agesOverlap(event, bandId) {
    if (!bandId) return true;
    if (event.ageMin == null || event.ageMax == null) return false; // yaş belirtilmemişse yaş filtresine girmez
    var band = null;
    for (var i = 0; i < AGE_BANDS.length; i++) {
      if (AGE_BANDS[i].id === bandId) band = AGE_BANDS[i];
    }
    if (!band) return true;
    return event.ageMin <= band.max && event.ageMax >= band.min;
  }

  function parseISO(iso) {
    var parts = String(iso).split("-");
    return new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  }

  function formatISO(date) {
    var month = String(date.getUTCMonth() + 1);
    var day = String(date.getUTCDate());
    if (month.length < 2) month = "0" + month;
    if (day.length < 2) day = "0" + day;
    return date.getUTCFullYear() + "-" + month + "-" + day;
  }

  function addDays(date, days) {
    return new Date(date.getTime() + days * 86400000);
  }

  // weekend = Saturday and Sunday of the week containing today, where week starts Monday.
  function weekendDates(today) {
    var date = parseISO(today || TODAY);
    var day = date.getUTCDay();
    var mondayOffset = day === 0 ? -6 : 1 - day;
    var monday = addDays(date, mondayOffset);
    return [formatISO(addDays(monday, 5)), formatISO(addDays(monday, 6))];
  }

  function isThisWeekend(event, today) {
    var days = weekendDates(today || TODAY);
    var overlaps = false;
    for (var i = 0; i < days.length; i++) {
      if (isOnDate(event, days[i])) overlaps = true;
    }
    return overlaps && isUpcoming(event, today || TODAY);
  }

  function includesText(event, q) {
    if (!q) return true;
    var hay = [
      event.title,
      event.summary,
      event.description,
      event.district,
      event.category,
      event.venue,
      event.address,
    ]
      .join(" ")
      .toLocaleLowerCase("tr-TR");
    return hay.indexOf(String(q).toLocaleLowerCase("tr-TR")) !== -1;
  }

  function filterEvents(events, query, today) {
    var q = query || {};
    var day = today || TODAY;
    var out = [];
    for (var i = 0; i < events.length; i++) {
      var event = events[i];
      if (q.upcoming && !isUpcoming(event, day)) continue;
      if (q.weekend && !isThisWeekend(event, day)) continue;
      if ((q.freeOnly || q.price === "ucretsiz") && event.price !== 0) continue;
      if (q.price === "ucretli" && event.price === 0) continue;
      if (q.district && event.district !== q.district) continue;
      if (q.category && event.category !== q.category) continue;
      if (q.date && !isOnDate(event, q.date)) continue;
      if (!agesOverlap(event, q.age)) continue;
      if (!includesText(event, q.q)) continue;
      out.push(event);
    }
    return out;
  }

  function sortEvents(events) {
    return events.slice().sort(function (a, b) {
      if (a.start !== b.start) return a.start < b.start ? -1 : 1;
      if (a.time === b.time) return 0;
      return a.time < b.time ? -1 : 1;
    });
  }

  return {
    TODAY: TODAY,
    DISTRICTS: DISTRICTS,
    CATEGORIES: CATEGORIES,
    AGE_BANDS: AGE_BANDS,
    isUpcoming: isUpcoming,
    isOnDate: isOnDate,
    agesOverlap: agesOverlap,
    weekendDates: weekendDates,
    isThisWeekend: isThisWeekend,
    filterEvents: filterEvents,
    sortEvents: sortEvents,
  };
});
