/* ==========================================================
   Saku-in — Boot script (loaded in <head>, runs before paint)
- Applies the saved theme early (no flash of wrong theme)
- Route guard:
       data-guard="private" → must be logged in, else → login
       data-guard="public"  → already logged in → dashboard
- Re-checks on `pageshow` so the browser Back button cannot
     restore a protected page from bfcache after logout.
   ========================================================== */
(function () {
  var script = document.currentScript;
  var guard = script ? script.getAttribute("data-guard") : null;
  var root = (script && script.getAttribute("data-root")) || "./";
  window.SAKUIN_ROOT = root;

  function hasSession() {
    try {
      return !!(
        sessionStorage.getItem("sakuin_session") ||
        localStorage.getItem("sakuin_session")
      );
    } catch (e) {
      return false;
    }
  }

  function applyTheme() {
    var pref = "dark";
    try {
      pref = localStorage.getItem("sakuin_theme") || "dark";
    } catch (e) {
      /* ignore */
    }
    if (pref === "system") pref = "dark";
    var dark = pref !== "light";
    document.documentElement.setAttribute(
      "data-theme",
      dark ? "dark" : "light",
    );
  }

  function check() {
    if (guard === "private" && !hasSession()) {
      document.documentElement.style.visibility = "hidden";
      location.replace(root + "login.html");
    } else if (guard === "public" && hasSession()) {
      location.replace(root + "pages/dashboard.html");
    }
  }

  applyTheme();
  check();
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) applyTheme();
    check();
  });
})();
