/* Rock Bench · admin nav visibility (auto-boot, only shows for admins) */
(function () {
  "use strict";
  function applyNow(admin) {
    var ls = document.querySelectorAll("[data-admin-link]");
    for (var i = 0; i < ls.length; i++) {
      if (admin) ls[i].style.display = "";
      else ls[i].style.display = "none";
    }
  }
  function check() {
    var isAdmin = false;
    try {
      if (window.RB && typeof window.RB.signedIn === "function" && window.RB.signedIn()) {
        Promise.resolve(window.RB.me()).then(function (me) {
          isAdmin = !!(me && me.isAdmin);
          applyNow(isAdmin);
        }).catch(function () { applyNow(false); });
        return;
      }
    } catch (e) { /* ignore */ }
    applyNow(false);
  }
  check();
  window.RB = window.RB || {};
  window.RB.navRefresh = check;
})();
