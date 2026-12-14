/* Yönetim paneli. Tüm kullanıcı verisi textContent ile yazılır; innerHTML'e veri verilmez. */
(function () {
  "use strict";

  var STATUS_LABEL = { draft: "Taslak", published: "Yayında", cancelled: "İptal", archived: "Arşiv" };
  var MODE_LABEL = { manual: "Elle", beklemede: "İzin bekleniyor", "izinli-api": "İzinli API/akış" };
  var FIELDS = [
    "title", "summary", "description", "startDate", "startTime", "endDate", "endTime", "hoursNote",
    "district", "venueName", "address", "ageMin", "ageMax", "category", "isFree", "priceMin", "priceNote",
    "organizer", "sourceId", "sourceUrl", "ticketUrl", "sourceEventId", "imageUrl", "imagePermission", "imageCredit", "status",
  ];

  var state = { sources: [], districts: [], categories: [], editingId: null, listTimer: null };

  function $(id) { return document.getElementById(id); }

  function el(tag, props, children) {
    var node = document.createElement(tag);
    Object.keys(props || {}).forEach(function (key) {
      if (key === "class") node.className = props[key];
      else if (key === "text") node.textContent = props[key];
      else if (key.slice(0, 2) === "on") node.addEventListener(key.slice(2), props[key]);
      else node.setAttribute(key, props[key]);
    });
    (children || []).forEach(function (c) {
      if (c != null) node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }

  function api(path, options) {
    var o = options || {};
    var init = {
      method: o.method || "GET",
      credentials: "same-origin",
      headers: { "X-Requested-With": "minikrota", Accept: "application/json" },
    };
    if (o.body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(o.body);
    }
    return fetch(path, init).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
        return { status: res.status, ok: res.ok, data: data || {} };
      });
    });
  }

  function banner(message, kind) {
    var box = $("durum");
    box.className = "admin-banner" + (kind ? " " + kind : "");
    box.textContent = message;
    box.hidden = !message;
  }

  function show(id, visible) { $(id).hidden = !visible; }

  /* ---------- Oturum ---------- */

  function boot() {
    api("/api/admin/session").then(function (r) {
      var s = r.data;
      if (!s.loginConfigured) {
        banner("Yönetim girişi henüz yapılandırılmadı. Vercel proje ayarlarında ADMIN_PASSWORD (en az 8 karakter) ve SESSION_SECRET (en az 32 karakter) ortam değişkenlerini tanımlayıp siteyi yeniden dağıtın.", "warn");
        return;
      }
      if (!s.databaseConfigured) {
        banner("Veritabanı bağlı değil. Vercel → Storage bölümünden bir Postgres veritabanı (Neon) bağlayın; DATABASE_URL otomatik eklenir.", "warn");
      }
      if (!s.authenticated) {
        show("giris", true);
        $("sifre").focus();
        return;
      }
      state.districts = s.districts || [];
      state.categories = s.categories || [];
      enterPanel(s.databaseConfigured);
    }).catch(function () {
      banner("Sunucuya ulaşılamadı. Bağlantınızı kontrol edip sayfayı yenileyin.", "warn");
    });
  }

  function enterPanel(dbReady) {
    show("giris", false);
    show("panel", true);
    show("cikis", true);
    if (!dbReady) return;
    fillSelect($("a-district"), state.districts, "İlçe seçin");
    fillSelect($("a-category"), state.categories, "Kategori seçin");
    api("/api/admin/sources").then(function (r) {
      state.sources = r.data.sources || [];
      var sel = $("a-sourceId");
      sel.textContent = "";
      sel.appendChild(el("option", { value: "", text: "Kaynak seçin" }));
      state.sources.forEach(function (s) { sel.appendChild(el("option", { value: s.id, text: s.name })); });
      renderSources();
    });
    loadList();
  }

  function fillSelect(select, items, placeholder) {
    select.textContent = "";
    select.appendChild(el("option", { value: "", text: placeholder }));
    items.forEach(function (v) { select.appendChild(el("option", { value: v, text: v })); });
  }

  $("giris-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var err = $("giris-hata");
    err.hidden = true;
    api("/api/admin/login", { method: "POST", body: { password: $("sifre").value } }).then(function (r) {
      if (r.ok) { $("sifre").value = ""; banner("", ""); boot(); return; }
      err.textContent = r.data.error || "Giriş yapılamadı.";
      err.hidden = false;
    });
  });

  $("cikis").addEventListener("click", function () {
    api("/api/admin/logout", { method: "POST" }).then(function () { window.location.reload(); });
  });

  /* ---------- Sekmeler ---------- */

  function selectTab(name) {
    ["etkinlikler", "kaynaklar"].forEach(function (t) {
      $("sekme-" + t).setAttribute("aria-selected", t === name ? "true" : "false");
      $("gorunum-" + t).hidden = t !== name;
    });
  }
  $("sekme-etkinlikler").addEventListener("click", function () { selectTab("etkinlikler"); });
  $("sekme-kaynaklar").addEventListener("click", function () { selectTab("kaynaklar"); });

  /* ---------- Liste ---------- */

  function loadList() {
    var q = $("f-ara").value.trim();
    var status = $("f-durum").value;
    var qs = "?status=" + encodeURIComponent(status) + "&q=" + encodeURIComponent(q);
    api("/api/admin/events" + qs).then(function (r) {
      if (r.status === 401) { window.location.reload(); return; }
      renderList(r.data.events || []);
    });
  }

  function isPast(ev) {
    var end = ev.endDate || ev.startDate;
    return end < window.MinikFilter.TODAY;
  }

  function renderList(items) {
    var box = $("liste");
    box.textContent = "";
    $("liste-ozet").textContent = items.length + " kayıt";
    if (!items.length) {
      box.appendChild(el("div", { class: "empty" }, [el("p", {}, [el("strong", { text: "Henüz etkinlik yok" })]), el("p", { text: "“+ Yeni etkinlik” ile resmî bir kaynaktan doğruladığınız ilk etkinliği ekleyin." })]));
      return;
    }
    items.forEach(function (ev) { box.appendChild(renderRow(ev)); });
  }

  function renderRow(ev) {
    var when = ev.startDate + " " + ev.startTime + (ev.endDate && ev.endDate !== ev.startDate ? " → " + ev.endDate : "");
    var pills = [el("span", { class: "pill " + ev.status, text: STATUS_LABEL[ev.status] || ev.status })];
    if (isPast(ev)) pills.push(el("span", { class: "pill past", text: "Geçmiş" }));

    var actions = [el("button", { class: "button button-quiet", type: "button", text: "Düzenle", onclick: function () { openForm(ev.id); } })];
    if (ev.status !== "published" && !isPast(ev)) {
      actions.push(el("button", { class: "button button-quiet", type: "button", text: "Yayınla", onclick: function () { act(ev.id, "publish"); } }));
    }
    if (ev.status === "published") {
      actions.push(el("button", { class: "button button-quiet", type: "button", text: "Yayından al", onclick: function () { act(ev.id, "unpublish"); } }));
    }
    if (ev.status !== "archived") {
      actions.push(el("button", { class: "button button-quiet", type: "button", text: "Arşivle", onclick: function () { act(ev.id, "archive"); } }));
    }
    if (ev.status !== "cancelled") {
      actions.push(el("button", { class: "button button-quiet", type: "button", text: "İptal edildi", onclick: function () { if (window.confirm("Etkinlik iptal edildi olarak işaretlensin ve sitede gizlensin mi?")) act(ev.id, "cancel"); } }));
    }
    actions.push(el("button", { class: "button button-quiet", type: "button", text: "Kontrol ettim", onclick: function () { act(ev.id, "mark_checked"); } }));
    actions.push(el("button", { class: "button button-danger", type: "button", text: "Sil", onclick: function () { remove(ev); } }));

    return el("article", { class: "admin-row" }, [
      el("div", {}, [
        el("h3", { text: ev.title }),
        el("p", { class: "meta-line" }, pills),
        el("p", { class: "meta-line", text: when + " · " + ev.district + " · " + ev.venueName }),
        el("p", { class: "meta-line" }, [
          "Kaynak: " + ev.sourceName + " · ",
          el("a", { href: ev.sourceUrl, target: "_blank", rel: "noopener noreferrer", text: "Resmî sayfa" }),
          " · Son kontrol: " + (ev.lastChecked || "—"),
        ]),
      ]),
      el("div", { class: "row-actions" }, actions),
    ]);
  }

  function act(id, action) {
    api("/api/admin/events?id=" + encodeURIComponent(id), { method: "PATCH", body: { action: action } }).then(function (r) {
      if (!r.ok) {
        var fields = r.data.fields ? Object.keys(r.data.fields).map(function (k) { return r.data.fields[k]; }).join(" ") : "";
        banner((r.data.error || "İşlem yapılamadı.") + " " + fields, "warn");
      } else {
        banner(action === "publish" ? "Etkinlik yayınlandı." : "Kaydedildi.", "ok");
      }
      loadList();
    });
  }

  function remove(ev) {
    if (!window.confirm("“" + ev.title + "” kalıcı olarak silinsin mi? Bu işlem geri alınamaz.")) return;
    api("/api/admin/events?id=" + encodeURIComponent(ev.id), { method: "DELETE" }).then(function (r) {
      banner(r.ok ? "Etkinlik silindi." : r.data.error || "Silinemedi.", r.ok ? "ok" : "warn");
      loadList();
    });
  }

  $("f-durum").addEventListener("change", loadList);
  $("f-ara").addEventListener("input", function () {
    clearTimeout(state.listTimer);
    state.listTimer = setTimeout(loadList, 250);
  });
  $("yeni").addEventListener("click", function () { openForm(null); });

  /* ---------- Form ---------- */

  function input(name) { return document.getElementById("a-" + name); }

  function clearErrors() {
    $("form-genel").hidden = true;
    $("benzer-uyari").hidden = true;
    $("yine-de").hidden = true;
    Array.prototype.forEach.call(document.querySelectorAll("#etkinlik-form .field"), function (f) {
      f.classList.remove("has-error");
      var e = f.querySelector(".field-error");
      if (e) e.remove();
    });
  }

  function setFieldError(name, message) {
    var node = input(name);
    if (!node) return;
    var field = node.closest(".field");
    field.classList.add("has-error");
    field.appendChild(el("p", { class: "field-error", text: message }));
  }

  function fillForm(ev) {
    FIELDS.forEach(function (name) {
      var node = input(name);
      if (!node) return;
      var v = ev ? ev[name] : "";
      if (node.type === "checkbox") node.checked = Boolean(v);
      else node.value = v == null ? "" : String(v);
    });
    if (!ev) {
      input("status").value = "draft";
      input("imagePermission").value = "none";
    }
    $("a-markChecked").checked = true;
    syncPrice();
  }

  function syncPrice() {
    var free = input("isFree").checked;
    input("priceMin").disabled = free;
    input("priceNote").disabled = free && !input("priceNote").value;
    if (free) input("priceMin").value = "";
  }
  input("isFree").addEventListener("change", syncPrice);

  function openForm(id) {
    clearErrors();
    state.editingId = id;
    $("form-baslik").textContent = id ? "Etkinliği düzenle" : "Yeni etkinlik";
    if (!id) {
      fillForm(null);
      $("form-dialog").showModal();
      return;
    }
    api("/api/admin/events?id=" + encodeURIComponent(id)).then(function (r) {
      if (!r.ok) { banner(r.data.error || "Kayıt açılamadı.", "warn"); return; }
      fillForm(r.data.event);
      $("form-dialog").showModal();
    });
  }

  function collect() {
    var out = {};
    FIELDS.forEach(function (name) {
      var node = input(name);
      out[name] = node.type === "checkbox" ? node.checked : node.value;
    });
    return out;
  }

  function submit(confirmDuplicate) {
    clearErrors();
    var payload = { event: collect(), confirmDuplicate: Boolean(confirmDuplicate), markChecked: $("a-markChecked").checked };
    var path = "/api/admin/events" + (state.editingId ? "?id=" + encodeURIComponent(state.editingId) : "");
    $("kaydet").disabled = true;
    api(path, { method: state.editingId ? "PUT" : "POST", body: payload }).then(function (r) {
      $("kaydet").disabled = false;
      if (r.ok) {
        $("form-dialog").close();
        banner(state.editingId ? "Değişiklikler kaydedildi." : "Etkinlik eklendi.", "ok");
        loadList();
        return;
      }
      if (r.status === 422 && r.data.fields) {
        Object.keys(r.data.fields).forEach(function (k) { setFieldError(k, r.data.fields[k]); });
        $("form-genel").textContent = "Lütfen işaretli alanları düzeltin.";
        $("form-genel").hidden = false;
        var first = document.querySelector("#etkinlik-form .has-error input, #etkinlik-form .has-error select, #etkinlik-form .has-error textarea");
        if (first) first.focus();
        return;
      }
      if (r.status === 409) {
        var box = $("benzer-uyari");
        box.textContent = "";
        box.appendChild(el("p", { text: r.data.error + " " + (r.data.hint || "") }));
        var list = el("ul", {});
        (r.data.events || []).forEach(function (e) {
          list.appendChild(el("li", { text: e.title + " — " + e.startDate + " " + e.startTime + " · " + e.venueName + " (" + (STATUS_LABEL[e.status] || e.status) + ")" }));
        });
        box.appendChild(list);
        box.hidden = false;
        $("yine-de").hidden = r.data.conflict !== "similar";
        box.scrollIntoView({ block: "nearest" });
        return;
      }
      if (r.status === 401) { window.location.reload(); return; }
      $("form-genel").textContent = r.data.error || "Kaydedilemedi.";
      $("form-genel").hidden = false;
    }).catch(function () {
      $("kaydet").disabled = false;
      $("form-genel").textContent = "Sunucuya ulaşılamadı.";
      $("form-genel").hidden = false;
    });
  }

  $("etkinlik-form").addEventListener("submit", function (event) { event.preventDefault(); submit(false); });
  $("yine-de").addEventListener("click", function () { submit(true); });
  $("iptal").addEventListener("click", function () { $("form-dialog").close(); });
  $("form-kapat").addEventListener("click", function () { $("form-dialog").close(); });

  /* ---------- Kaynaklar ---------- */

  function renderSources() {
    var box = $("kaynak-listesi");
    box.textContent = "";
    state.sources.forEach(function (s) {
      var select = el("select", { "aria-label": s.name + " alım modu" }, Object.keys(MODE_LABEL).map(function (m) {
        var o = el("option", { value: m, text: MODE_LABEL[m] });
        if (m === s.ingestMode) o.selected = true;
        return o;
      }));
      select.addEventListener("change", function () {
        if (select.value === "izinli-api" && !window.confirm("Bu kaynaktan yazılı izin ya da resmî bir API/veri akışı aldığınızı onaylıyor musunuz?")) {
          select.value = s.ingestMode;
          return;
        }
        api("/api/admin/sources", { method: "PATCH", body: { id: s.id, ingestMode: select.value } }).then(function (r) {
          if (r.ok) { s.ingestMode = select.value; banner("Kaynak güncellendi.", "ok"); }
          else { select.value = s.ingestMode; banner(r.data.error || "Güncellenemedi.", "warn"); }
        });
      });
      box.appendChild(el("article", { class: "admin-row source-row" }, [
        el("div", {}, [
          el("h3", { text: s.name }),
          s.websiteUrl ? el("p", { class: "meta-line" }, [el("a", { href: s.websiteUrl, target: "_blank", rel: "noopener noreferrer", text: s.websiteUrl })]) : null,
        ]),
        el("div", { class: "mode" }, [select]),
      ]));
    });
  }

  boot();

  /* Görsel yükleme: dosya base64 olarak gönderilir, dönen adres görsel alanına yazılır. */
  var fileInput = document.getElementById("a-imageFile");
  if (fileInput) {
    fileInput.addEventListener("change", function () {
      var file = fileInput.files && fileInput.files[0];
      var note = $("a-imageNote");
      if (!file) return;
      if (file.size > 1500 * 1024) { note.textContent = "Dosya 1,5 MB'dan büyük; daha küçük bir görsel seçin."; fileInput.value = ""; return; }
      var reader = new FileReader();
      reader.onload = function () {
        var data = String(reader.result).split(",")[1] || "";
        note.textContent = "Yükleniyor…";
        api("/api/admin/upload", { method: "POST", body: { contentType: file.type, data: data } }).then(function (r) {
          if (r.ok && r.data.url) {
            $("a-imageUrl").value = r.data.url;
            note.textContent = "Yüklendi. Şimdi izin türünü ve görsel sahibini girin.";
          } else {
            note.textContent = r.data.error || "Yüklenemedi.";
          }
          fileInput.value = "";
        });
      };
      reader.readAsDataURL(file);
    });
  }
})();
