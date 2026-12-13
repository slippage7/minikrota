/* Gece / gündüz modu. Sayfa çizilmeden önce çalışır (titremeyi önler). */
(function () {
  var root = document.documentElement;
  var KEY = "mr-tema";
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function systemDark() { return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches; }
  function current() { var t = saved(); return t === "dark" || t === "light" ? t : systemDark() ? "dark" : "light"; }
  function apply(t) {
    root.setAttribute("data-theme", t);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", t === "dark" ? "#17120f" : "#fffaf4");
  }
  apply(current());

  document.addEventListener("DOMContentLoaded", function () {
    var anchor = document.querySelector(".header-inner");
    if (!anchor) return;
    var b = document.createElement("button");
    b.type = "button";
    b.className = "theme-toggle";
    b.innerHTML =
      '<svg class="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>' +
      '<svg class="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
    function label() {
      var dark = root.getAttribute("data-theme") === "dark";
      b.setAttribute("aria-label", dark ? "Gündüz Moduna Geç" : "Gece Moduna Geç");
      b.title = dark ? "Gündüz Modu" : "Gece Modu";
    }
    label();
    b.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      apply(next);
      try { localStorage.setItem(KEY, next); } catch (e) {}
      label();
    });
    anchor.appendChild(b);
  });
})();
