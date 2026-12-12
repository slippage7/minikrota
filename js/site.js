/* Ortak menü, kart ve sayfa çizimi. Kart işaretlemesi yalnızca renderCard içindedir. */
(function () {
  "use strict";

  var MONTHS = [
    "Ocak",
    "Şubat",
    "Mart",
    "Nisan",
    "Mayıs",
    "Haziran",
    "Temmuz",
    "Ağustos",
    "Eylül",
    "Ekim",
    "Kasım",
    "Aralık",
  ];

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

  function slug(value) {
    var map = { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u", "â": "a", "î": "i", "û": "u" };
    return String(value == null ? "" : value)
      .toLowerCase()
      .replace(/[çğıöşüâîû]/g, function (ch) { return map[ch]; })
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function pricePill(price) {
    var free = Number(price) === 0;
    return '<span class="price-pill' + (free ? " is-free" : "") + '">' + esc(formatPrice(price)) + "</span>";
  }

  function formatPrice(price) {
    if (Number(price) === 0) return "Ücretsiz";
    return Number(price) + " TL";
  }

  function formatAge(event) {
    return event.ageMin + "–" + event.ageMax + " yaş";
  }

  function icon(kind) {
    var paths = {
      pin: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.2"/>',
      cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>',
      user: '<circle cx="12" cy="8" r="3"/><path d="M5 19c1.5-3 4-4.5 7-4.5S17.5 16 19 19"/>',
      tag: '<path d="M4 12V5h7l9 9-7 7-9-9z"/><circle cx="8.5" cy="8.5" r="1"/>',
    };
    return (
      '<svg class="icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">' +
      paths[kind] +
      "</svg>"
    );
  }

  function mapsHref(event) {
    var query = event.address + ", " + event.district + ", İstanbul";
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query);
  }

  function externalOrNote(url, note) {
    if (!url || url === "#") return esc(note);
    return '<a href="' + esc(url) + '" rel="noopener noreferrer">' + esc(note) + "</a>";
  }

  function renderCard(event) {
    var filter = F();
    var past = filter && !filter.isUpcoming(event) ? '<p class="past-flag">Tarihi geçti</p>' : "";
    var badge = event.sample ? '<p class="sample-flag">Örnek Etkinlik</p>' : "";
    return (
      '<article class="card" data-cat="' +
      esc(slug(event.category)) +
      '">' +
      '<div class="card-top">' +
      '<p class="cat-chip">' +
      esc(event.category) +
      "</p>" +
      badge +
      past +
      pricePill(event.price) +
      "</div>" +
      '<h3><a href="/etkinlik?id=' +
      encodeURIComponent(event.id) +
      '">' +
      esc(event.title) +
      "</a></h3>" +
      '<p class="summary">' +
      esc(event.summary) +
      "</p>" +
      '<ul class="meta">' +
      "<li>" +
      icon("cal") +
      "<span>" +
      esc(formatWhen(event)) +
      " · " +
      esc(event.time) +
      "</span></li>" +
      "<li>" +
      icon("pin") +
      "<span>" +
      esc(event.district) +
      "</span></li>" +
      "<li>" +
      icon("user") +
      "<span>" +
      esc(formatAge(event)) +
      "</span></li>" +
      "</ul></article>"
    );
  }

  function renderInto(el, events) {
    if (!el) return;
    if (!events.length) {
      el.innerHTML = '<div class="empty"><p><strong>Sonuç bulunamadı</strong></p><p>Bu filtrelere uyan örnek etkinlik yok. Filtreleri gevşetmeyi dene.</p></div>';
      return;
    }
    el.innerHTML = events.map(renderCard).join("");
  }

  function data() {
    return Array.isArray(window.MINIK_DATA) ? window.MINIK_DATA : [];
  }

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
    fillSelect(
      form.querySelector("[name=ilce]"),
      filter.DISTRICTS,
      function (d) { return d; },
      function (d) { return d; }
    );
    fillSelect(
      form.querySelector("[name=kategori]"),
      filter.CATEGORIES,
      function (d) { return d; },
      function (d) { return d; }
    );
    fillSelect(
      form.querySelector("[name=yas]"),
      filter.AGE_BANDS,
      function (d) { return d.id; },
      function (d) { return d.label; }
    );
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
    ["ilce", "tarih", "yas", "kategori", "ucret", "q"].forEach(function (name) {
      var el = form.elements[name];
      if (!el) return;
      var key = { ilce: "district", tarih: "date", yas: "age", kategori: "category", ucret: "price", q: "q" }[name];
      el.value = query[key] || "";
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

  function renderHome() {
    var filter = F();
    var all = data();
    var upcoming = filter.sortEvents(filter.filterEvents(all, { upcoming: true }));
    var weekend = filter.sortEvents(filter.filterEvents(all, { weekend: true }));
    var weekendLink = document.getElementById("hafta-etiket");
    if (weekendLink && filter.weekendDates) {
      var days = filter.weekendDates(filter.TODAY);
      var first = String(days[0]).split("-");
      var last = String(days[1]).split("-");
      if (first.length === 3 && last.length === 3) {
        var fm = MONTHS[Number(first[1]) - 1];
        var lm = MONTHS[Number(last[1]) - 1];
        weekendLink.textContent =
          fm === lm
            ? Number(first[2]) + "–" + Number(last[2]) + " " + lm
            : Number(first[2]) + " " + fm + " – " + Number(last[2]) + " " + lm;
      }
    }
    var free = filter.sortEvents(filter.filterEvents(all, { upcoming: true, freeOnly: true }));
    renderInto(document.getElementById("yaklasan"), upcoming.slice(0, 6));
    renderInto(document.getElementById("hafta-sonu"), weekend);
    renderInto(document.getElementById("ucretsiz-liste"), free.slice(0, 4));
    var cats = document.getElementById("kategoriler");
    if (cats) {
      cats.innerHTML = filter.CATEGORIES.map(function (cat) {
        var count = 0;
        upcoming.forEach(function (event) {
          if (event.category === cat) count += 1;
        });
        return (
          '<a class="cat-card" data-cat="' +
          esc(slug(cat)) +
          '" href="/etkinlikler?kategori=' +
          encodeURIComponent(cat) +
          '"><span>' +
          esc(cat) +
          '</span><span class="cat-count">' +
          count +
          " örnek</span></a>"
        );
      }).join("");
    }
    fillFilterForm(document.getElementById("arama"));
  }

  function renderList() {
    var filter = F();
    var form = document.getElementById("filtre");
    var freePage = document.body.getAttribute("data-page") === "free";
    var summary = document.getElementById("sonuc-ozet");
    var list = document.getElementById("sonuclar");
    fillFilterForm(form);
    writeForm(form, queryFromLocation());

    function apply(fromUser) {
      var query = readForm(form);
      if (freePage) query.freeOnly = true;
      if (queryFromLocation().weekend) query.weekend = true;
      if (fromUser) pushQuery(query);
      var matched = filter.sortEvents(filter.filterEvents(data(), query));
      if (summary) summary.textContent = matched.length + " örnek etkinlik";
      renderInto(list, matched);
    }

    apply(false);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      apply(true);
    });
    form.addEventListener("input", function () { apply(true); });
  }

  function fact(term, html) {
    return "<div><dt>" + esc(term) + "</dt><dd>" + html + "</dd></div>";
  }

  function renderDetail() {
    var filter = F();
    var root = document.getElementById("ayrinti");
    var id = new URLSearchParams(window.location.search).get("id");
    var found = null;
    data().forEach(function (event) {
      if (event.id === id) found = event;
    });
    if (!found) {
      document.title = "Etkinlik bulunamadı — Minik Rota";
      root.innerHTML =
        '<div class="empty"><h1>Etkinlik bulunamadı</h1><p>Bu kimlik örnek kayıtlarla eşleşmiyor.</p><p><a class="back-link" href="/etkinlikler">← Etkinliklere dön</a></p></div>';
      return;
    }
    document.title = found.title + " — Minik Rota";
    var past = filter.isUpcoming(found) ? "" : '<p class="past-flag">Tarihi geçti</p>';
    var badge = found.sample ? '<p class="sample-flag">Örnek Etkinlik</p>' : "";
    root.innerHTML = [
      '<article class="detail" data-cat="' + esc(slug(found.category)) + '">',
      '<div class="card-top"><p class="cat-chip">' + esc(found.category) + "</p>",
      badge,
      past,
      pricePill(found.price),
      "</div>",
      "<h1>",
      esc(found.title),
      "</h1>",
      '<p class="summary">',
      esc(found.summary),
      "</p>",
      '<p class="description">',
      esc(found.description),
      "</p>",
      '<dl class="facts">',
      fact("Tarih", esc(formatWhen(found))),
      fact("Saat", esc(found.time)),
      fact(
        "İlçe",
        '<a href="/etkinlikler?ilce=' + encodeURIComponent(found.district) + '">' + esc(found.district) + "</a>"
      ),
      fact("Adres", esc(found.address)),
      fact("Yaş aralığı", esc(formatAge(found))),
      fact("Ücret", esc(formatPrice(found.price))),
      fact(
        "Kategori",
        '<a href="/etkinlikler?kategori=' + encodeURIComponent(found.category) + '">' + esc(found.category) + "</a>"
      ),
      fact(
        "Konum",
        '<a href="' + esc(mapsHref(found)) + '" rel="noopener noreferrer" target="_blank">Haritada aç</a>'
      ),
      fact("Kayıt", externalOrNote(found.registrationUrl, "Kayıt bağlantısı örnek")),
      fact("Kaynak", externalOrNote(found.sourceUrl, "Kaynak bağlantısı örnek")),
      fact("Son doğrulama", esc(formatISODate(found.verified))),
      "</dl>",
      '<p><a class="back-link" href="/etkinlikler">← Etkinliklere dön</a></p>',
      "</article>",
    ].join("");
  }

  document.addEventListener("DOMContentLoaded", function () {
    setupNav();
    var page = document.body.getAttribute("data-page");
    var needsData = page === "home" || page === "list" || page === "free" || page === "detail";
    if (needsData && !F()) return;
    if (page === "home") renderHome();
    if (page === "list" || page === "free") renderList();
    if (page === "detail") renderDetail();
  });
})();
