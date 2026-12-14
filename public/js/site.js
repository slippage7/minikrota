/* Ortak menü, kart ve sayfa çizimi. Etkinlikler /api/events adresinden (veritabanı) gelir.
   Kullanıcıdan/veritabanından gelen her metin esc() ile kaçırılır. */
(function () {
  "use strict";

  var MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

  function F() {
    return window.MinikFilter;
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function formatISODate(iso) {
    var parts = String(iso).split("-");
    if (parts.length !== 3 || !MONTHS[Number(parts[1]) - 1]) return String(iso);
    return Number(parts[2]) + " " + MONTHS[Number(parts[1]) - 1] + " " + parts[0];
  }

  function formatWhen(event) {
    var start = formatISODate(event.start);
    if (event.end && event.end !== event.start) return start + " – " + formatISODate(event.end);
    return start;
  }

  function formatTime(event) {
    return event.endTime && (!event.end || event.end === event.start) ? event.time + "–" + event.endTime : event.time;
  }

  function formatPrice(event) {
    if (event.isFree) return "Ücretsiz";
    if (event.price == null) return "Ücretli";
    return String(event.price).replace(".", ",") + " TL";
  }

  function formatAge(event) {
    if (event.ageMin == null || event.ageMax == null) return "Yaş Belirtilmemiş";
    if (event.ageMax >= 18) return event.ageMin + "+ yaş";
    return event.ageMin === event.ageMax ? event.ageMin + " yaş" : event.ageMin + "–" + event.ageMax + " yaş";
  }

  function slug(value) {
    var map = { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u", "â": "a", "î": "i", "û": "u" };
    return String(value == null ? "" : value)
      .toLowerCase()
      .replace(/[çğıöşüâîû]/g, function (ch) { return map[ch]; })
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function pricePill(event) {
    return '<span class="price-pill' + (event.isFree ? " is-free" : "") + '">' + esc(formatPrice(event)) + "</span>";
  }

  function icon(kind) {
    var paths = {
      pin: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.2"/>',
      cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>',
      user: '<circle cx="12" cy="8" r="3"/><path d="M5 19c1.5-3 4-4.5 7-4.5S17.5 16 19 19"/>',
    };
    return (
      '<svg class="icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">' +
      paths[kind] +
      "</svg>"
    );
  }

  function mapsHref(event) {
    var query = [event.venue, event.address, event.district, "İstanbul"].filter(Boolean).join(", ");
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query);
  }

  /* Yalnızca http(s) bağlantılara izin ver. */
  function safeUrl(url) {
    if (/^\/api\/image\?id=[0-9a-f-]{36}$/i.test(String(url))) return String(url);
    try {
      var u = new URL(String(url));
      return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
    } catch (e) {
      return "";
    }
  }

  function renderCard(event) {
    var thumb = event.imageUrl && safeUrl(event.imageUrl)
      ? '<img class="card-thumb" src="' + esc(safeUrl(event.imageUrl)) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">'
      : "";
    return (
      '<article class="card' + (thumb ? " has-thumb" : "") + '" data-cat="' + esc(slug(event.category)) + '">' +
      thumb +
      '<div class="card-top"><p class="cat-chip">' + esc(event.category) + "</p>" + pricePill(event) + "</div>" +
      '<h3><a href="/etkinlik?id=' + encodeURIComponent(event.id) + '">' + esc(event.title) + "</a></h3>" +
      (event.summary ? '<p class="summary">' + esc(event.summary) + "</p>" : "") +
      '<ul class="meta">' +
      "<li>" + icon("cal") + "<span>" + esc(formatWhen(event)) + " · " + esc(formatTime(event)) + "</span></li>" +
      "<li>" + icon("pin") + "<span>" + esc(event.district) + " · " + esc(event.venue) + "</span></li>" +
      "<li>" + icon("user") + "<span>" + esc(formatAge(event)) + "</span></li>" +
      "</ul></article>"
    );
  }

  function emptyBox(title, text) {
    return '<div class="empty"><p><strong>' + esc(title) + "</strong></p><p>" + esc(text) + "</p></div>";
  }

  function renderInto(el, events, emptyTitle, emptyText) {
    if (!el) return;
    if (!events.length) {
      el.innerHTML = emptyBox(emptyTitle || "Sonuç bulunamadı", emptyText || "Bu filtrelere uyan etkinlik yok. Filtreleri gevşetmeyi dene.");
      return;
    }
    el.innerHTML = events.map(renderCard).join("");
  }

  /* ---------- Veri ---------- */

  var cache = null;
  var STORE_KEY = "mr-etkinlikler";
  var STORE_TTL = 5 * 60 * 1000;

  function readStore() {
    try {
      var raw = sessionStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || Date.now() - data.t > STORE_TTL || !Array.isArray(data.events)) return null;
      return data;
    } catch (e) { return null; }
  }

  function writeStore(body) {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify({ t: Date.now(), events: body.events, configured: body.configured !== false })); } catch (e) {}
  }

  function fetchEvents() {
    return fetch("/api/events", { headers: { Accept: "application/json" } })
      .then(function (res) {
        if (!res.ok) throw new Error("http " + res.status);
        return res.json();
      })
      .then(function (body) {
        if (Array.isArray(body.events)) writeStore(body);
        return { events: Array.isArray(body.events) ? body.events : [], configured: body.configured !== false, failed: false };
      });
  }

  /* Sayfalar arası geçişte liste anında gelsin diye son yanıt kısa süre saklanır. */
  function loadEvents() {
    if (cache) return cache;
    var stored = readStore();
    if (stored) {
      cache = Promise.resolve({ events: stored.events, configured: stored.configured, failed: false });
      fetchEvents().catch(function () {}); // arka planda tazele
      return cache;
    }
    cache = fetchEvents().catch(function () {
      return { events: [], configured: true, failed: true };
    });
    return cache;
  }

  function skeleton(n) {
    var out = "";
    for (var i = 0; i < n; i++) out += '<div class="card skeleton" aria-hidden="true"><span></span><span></span><span></span></div>';
    return out;
  }

  function noDataMessage(result) {
    if (result.failed) {
      return ["Etkinlikler yüklenemedi", "Bağlantını kontrol edip sayfayı yenile."];
    }
    if (!result.configured) {
      return ["Etkinlik veritabanı henüz bağlanmadı", "Site yakında doğrulanmış etkinliklerle dolacak."];
    }
    return ["Henüz yayınlanmış etkinlik yok", "Resmî kaynaklardan doğruladığımız etkinlikler eklendikçe burada görünecek."];
  }

  /* ---------- Menü ---------- */

  function setupNav() {
    var button = document.querySelector(".nav-toggle");
    var nav = document.getElementById("site-nav");
    if (!button || !nav) return;

    function close() {
      nav.classList.remove("is-open");
      button.setAttribute("aria-expanded", "false");
    }

    button.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      button.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) close();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") close();
    });
    document.addEventListener("click", function (event) {
      if (!nav.classList.contains("is-open")) return;
      if (event.target.closest("#site-nav") || event.target.closest(".nav-toggle")) return;
      close();
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 760) close();
    });
  }

  /* ---------- Filtre formları ---------- */

  function fillSelect(select, items, valueOf, labelOf) {
    if (!select || select.getAttribute("data-filled") === "1") return;
    items.forEach(function (item) {
      var option = document.createElement("option");
      option.value = valueOf(item);
      option.textContent = labelOf(item);
      select.appendChild(option);
    });
    select.setAttribute("data-filled", "1");
  }

  function fillFilterForm(form) {
    var filter = F();
    if (!form || !filter) return;
    fillSelect(form.querySelector("[name=ilce]"), filter.DISTRICTS, function (d) { return d; }, function (d) { return d; });
    fillSelect(form.querySelector("[name=kategori]"), filter.CATEGORIES, function (d) { return d; }, function (d) { return d; });
    fillSelect(form.querySelector("[name=yas]"), filter.AGE_BANDS, function (d) { return d.id; }, function (d) { return d.label; });
  }

  function val(form, name) {
    var el = form.elements[name];
    return el ? String(el.value || "").trim() : "";
  }

  function readForm(form) {
    return {
      district: val(form, "ilce"),
      date: val(form, "tarih"),
      age: val(form, "yas"),
      category: val(form, "kategori"),
      price: val(form, "ucret"),
      q: val(form, "q"),
    };
  }

  function writeForm(form, query) {
    var keys = { ilce: "district", tarih: "date", yas: "age", kategori: "category", ucret: "price", q: "q" };
    Object.keys(keys).forEach(function (name) {
      var el = form.elements[name];
      if (el) el.value = query[keys[name]] || "";
    });
  }

  function queryFromLocation() {
    var params = new URLSearchParams(window.location.search);
    return {
      district: params.get("ilce") || "",
      date: params.get("tarih") || "",
      age: params.get("yas") || "",
      category: params.get("kategori") || "",
      price: params.get("ucret") || "",
      q: params.get("q") || "",
      weekend: params.get("hafta") === "1",
    };
  }

  function pushQuery(query) {
    var params = new URLSearchParams();
    if (query.district) params.set("ilce", query.district);
    if (query.date) params.set("tarih", query.date);
    if (query.age) params.set("yas", query.age);
    if (query.category) params.set("kategori", query.category);
    if (query.price) params.set("ucret", query.price);
    if (query.q) params.set("q", query.q);
    if (query.weekend) params.set("hafta", "1");
    var search = params.toString();
    window.history.replaceState(null, "", search ? window.location.pathname + "?" + search : window.location.pathname);
  }

  /* ---------- Sayfalar ---------- */

  function weekendLabel(filter) {
    var days = filter.weekendDates(filter.TODAY);
    var first = String(days[0]).split("-");
    var last = String(days[1]).split("-");
    var fm = MONTHS[Number(first[1]) - 1];
    var lm = MONTHS[Number(last[1]) - 1];
    return fm === lm
      ? Number(first[2]) + "–" + Number(last[2]) + " " + lm
      : Number(first[2]) + " " + fm + " – " + Number(last[2]) + " " + lm;
  }

  function renderHome() {
    var filter = F();
    fillFilterForm(document.getElementById("arama"));
    var label = document.getElementById("hafta-etiket");
    if (label) label.textContent = weekendLabel(filter);
    ["yaklasan", "hafta-sonu", "ucretsiz-liste"].forEach(function (id) {
      var g = document.getElementById(id);
      if (g) g.innerHTML = skeleton(2);
    });

    loadEvents().then(function (result) {
      var all = result.events;
      var upcoming = filter.sortEvents(filter.filterEvents(all, { upcoming: true }));
      var weekend = filter.sortEvents(filter.filterEvents(all, { weekend: true }));
      var free = filter.sortEvents(filter.filterEvents(all, { upcoming: true, freeOnly: true }));
      var msg = noDataMessage(result);

      renderInto(document.getElementById("yaklasan"), upcoming.slice(0, 6), msg[0], msg[1]);
      renderInto(document.getElementById("hafta-sonu"), weekend, all.length ? "Bu hafta sonu için etkinlik yok" : msg[0], all.length ? "Yaklaşan etkinliklere göz atabilirsin." : msg[1]);
      renderInto(document.getElementById("ucretsiz-liste"), free.slice(0, 4), all.length ? "Şu an ücretsiz etkinlik yok" : msg[0], all.length ? "Yeni etkinlikler eklendikçe burada görünecek." : msg[1]);

      var cats = document.getElementById("kategoriler");
      if (cats) {
        var counts = filter.CATEGORIES.map(function (cat) {
          var n = 0;
          upcoming.forEach(function (event) { if (event.category === cat) n += 1; });
          return { cat: cat, n: n };
        }).filter(function (c) { return c.n > 0; });
        counts.sort(function (a, b) { return b.n - a.n; });
        if (!counts.length) {
          cats.innerHTML = emptyBox("Kategoriler etkinlik eklenince görünecek", "Yaklaşan etkinlik olan kategoriler burada listelenir.");
          return;
        }
        cats.innerHTML = counts.map(function (c) {
          return (
            '<a class="cat-card" data-cat="' + esc(slug(c.cat)) + '" href="/etkinlikler?kategori=' + encodeURIComponent(c.cat) + '"><span>' +
            esc(c.cat) + '</span><span class="cat-count">' + c.n + " etkinlik</span></a>"
          );
        }).join("");
      }
    });
  }

  function renderList() {
    var filter = F();
    var form = document.getElementById("filtre");
    var freePage = document.body.getAttribute("data-page") === "free";
    var summary = document.getElementById("sonuc-ozet");
    var list = document.getElementById("sonuclar");
    fillFilterForm(form);
    writeForm(form, queryFromLocation());
    if (list) list.innerHTML = skeleton(3);

    loadEvents().then(function (result) {
      function apply(fromUser) {
        var query = readForm(form);
        query.upcoming = true;
        if (freePage) query.freeOnly = true;
        if (queryFromLocation().weekend) query.weekend = true;
        if (fromUser) pushQuery(query);
        var matched = filter.sortEvents(filter.filterEvents(result.events, query));
        if (summary) summary.textContent = matched.length + " etkinlik";
        var msg = noDataMessage(result);
        if (!result.events.length) renderInto(list, [], msg[0], msg[1]);
        else renderInto(list, matched);
      }
      apply(false);
      form.addEventListener("submit", function (event) { event.preventDefault(); apply(true); });
      form.addEventListener("input", function () { apply(true); });
    });
  }

  function fact(term, html) {
    return "<div><dt>" + esc(term) + "</dt><dd>" + html + "</dd></div>";
  }

  function extLink(url, label) {
    var safe = safeUrl(url);
    return safe ? '<a href="' + esc(safe) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + "</a>" : "";
  }

  function notFound(root) {
    document.title = "Etkinlik bulunamadı — Minik Rota";
    root.innerHTML =
      '<div class="empty"><h1>Etkinlik bulunamadı</h1><p>Bu etkinlik kaldırılmış ya da tarihi geçmiş olabilir.</p><p><a class="back-link" href="/etkinlikler">← Etkinliklere Dön</a></p></div>';
  }

  function renderDetail() {
    var root = document.getElementById("ayrinti");
    var id = new URLSearchParams(window.location.search).get("id");
    if (!id) return notFound(root);
    root.innerHTML = '<p class="result-count">Yükleniyor…</p>';

    fetch("/api/events?id=" + encodeURIComponent(id), { headers: { Accept: "application/json" } })
      .then(function (res) {
        if (res.status === 404) return null;
        if (!res.ok) throw new Error("http " + res.status);
        return res.json();
      })
      .then(function (body) {
        if (!body || !body.event) return notFound(root);
        draw(root, body.event);
      })
      .catch(function () {
        root.innerHTML = '<div class="empty"><h1>Etkinlik yüklenemedi</h1><p>Bağlantını kontrol edip sayfayı yenile.</p></div>';
      });
  }

  function draw(root, found) {
    document.title = found.title + " — Minik Rota";
    var desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute("content", (found.summary || found.description || found.title).slice(0, 160));

    var image = found.imageUrl && safeUrl(found.imageUrl)
      ? '<figure class="detail-image"><img src="' + esc(safeUrl(found.imageUrl)) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' +
        (found.imageCredit ? "<figcaption>Görsel: " + esc(found.imageCredit) + "</figcaption>" : "") + "</figure>"
      : "";

    var ticket = extLink(found.ticketUrl, "Bilet / Rezervasyon Sayfası");
    var source = extLink(found.sourceUrl, "Orijinal Duyuruyu Gör");

    var priceText = esc(formatPrice(found)) + (found.priceNote ? " · " + esc(found.priceNote) : "");
    var whenText = esc(formatWhen(found)) + " · " + esc(formatTime(found));

    var html = [
      '<article class="detail" data-cat="' + esc(slug(found.category)) + '">',
      image,
      '<div class="card-top"><p class="cat-chip">' + esc(found.category) + "</p>" + pricePill(found) + "</div>",
      "<h1>" + esc(found.title) + "</h1>",
      found.summary ? '<p class="summary">' + esc(found.summary) + "</p>" : "",
      found.description ? '<p class="description">' + esc(found.description).replace(/\n+/g, "</p><p class=\"description\">") + "</p>" : "",
      '<div class="detail-cta">',
      source ? '<span class="button-link primary">' + source + "</span>" : "",
      ticket ? '<span class="button-link">' + ticket + "</span>" : "",
      "</div>",
      '<dl class="facts">',
      fact("Tarih ve Saat", whenText),
      found.hoursNote ? fact("Saat Notu", esc(found.hoursNote)) : "",
      fact("İlçe", '<a href="/etkinlikler?ilce=' + encodeURIComponent(found.district) + '">' + esc(found.district) + "</a>"),
      fact("Mekân", esc(found.venue)),
      fact("Adres", esc(found.address) + ' · <a href="' + esc(mapsHref(found)) + '" rel="noopener noreferrer" target="_blank">Haritada Aç</a>'),
      fact("Yaş Aralığı", esc(formatAge(found)) + (found.ageMin == null ? " · kaynakta belirtilmemiş" : "")),
      fact("Ücret", priceText),
      fact("Kategori", '<a href="/etkinlikler?kategori=' + encodeURIComponent(found.category) + '">' + esc(found.category) + "</a>"),
      found.organizer ? fact("Organizatör", esc(found.organizer)) : "",
      fact("Kaynak", esc(found.sourceName)),
      fact("Son Kontrol", esc(formatISODate(found.verified))),
      "</dl>",
      '<p class="detail-note">Tarih, saat ve ücret kaynak tarafından değiştirilebilir. Katılmadan önce orijinal duyuruyu kontrol edin.</p>',
      '<p><a class="back-link" href="/etkinlikler">← Etkinliklere Dön</a></p>',
      "</article>",
    ].join("");
    root.innerHTML = html;
  }

  document.addEventListener("DOMContentLoaded", function () {
    setupNav();
    var page = document.body.getAttribute("data-page");
    var needsFilter = page === "home" || page === "list" || page === "free";
    if (needsFilter && !F()) return;
    if (page === "home") renderHome();
    if (page === "list" || page === "free") renderList();
    if (page === "detail") renderDetail();
  });
})();
