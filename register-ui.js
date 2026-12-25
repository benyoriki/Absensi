/* PT. Digital PRG — tampilan interaktif halaman Daftar Akun (v67).
   Hanya indikator visual; penyimpanan & validasi akhir tetap di register.js. */
(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", function () {
    var form = document.getElementById("register-form");
    if (!form) return;
    var $ = function (id) { return document.getElementById(id); };
    var v = function (id) { return $(id).value.trim(); };
    // Aturan disamakan dengan register.js
    var rules = {
      "reg-name": function (x) { return x.length >= 3; },
      "reg-id": function (x) { return /^[A-Za-z0-9\-]{3,20}$/.test(x); },
      "reg-phone": function (x) { return /^0[0-9]{8,13}$/.test(x); },
      "reg-email": function (x) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x); },
      "reg-position": function (x) { return !!x; },
      "reg-department": function (x) { return !!x; },
      "reg-password": function (x) { return x.length >= 6; },
      "reg-password2": function (x) { return x.length >= 6 && x === v("reg-password"); }
    };
    var groups = { diri: ["reg-name", "reg-id", "reg-phone", "reg-email"], kerja: ["reg-position", "reg-department"], aman: ["reg-password", "reg-password2"] };

    function strength(p) {
      if (!p) return 0;
      if (p.length < 6) return 1;
      var n = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(function (r) { return r.test(p); }).length;
      return Math.min(4, 1 + (n > 1) + (n > 2) + (p.length >= 10));
    }
    function update() {
      var ok = {}, done = 0, ids = Object.keys(rules);
      ids.forEach(function (id) {
        ok[id] = rules[id](v(id));
        if (ok[id]) done++;
        $(id).closest(".rg-field").classList.toggle("is-ok", ok[id]);
      });
      var pct = Math.round(done / ids.length * 100);
      $("rg-percent").textContent = pct + "%";
      $("rg-bar").setAttribute("aria-valuenow", pct);
      $("rg-bar").firstElementChild.style.width = pct + "%";
      Object.keys(groups).forEach(function (k) {
        document.querySelector('[data-step="' + k + '"]').classList.toggle("is-done", groups[k].every(function (id) { return ok[id]; }));
      });
      var p = v("reg-password"), level = strength(p);
      $("rg-meter").dataset.level = level;
      $("rg-meter-text").textContent = !level ? "Gabungkan huruf, angka, dan simbol." : "Kekuatan sandi: " + ["lemah", "cukup", "baik", "sangat kuat"][level - 1];
      $("rg-match").textContent = !v("reg-password2") ? "" : (v("reg-password2") === p ? "Kata sandi cocok" : "Belum sama");
    }
    function touched(e) {
      var field = e.target.closest(".rg-field");
      if (field) {
        field.classList.remove("is-bad");
        var err = field.querySelector(".field-error");
        if (err) err.textContent = "";
      }
      update();
    }
    form.addEventListener("input", touched);
    form.addEventListener("change", touched);
    form.addEventListener("submit", function () {
      var first = null;
      form.querySelectorAll(".rg-field").forEach(function (f) {
        var err = f.querySelector(".field-error");
        var bad = !!(err && err.textContent);
        f.classList.toggle("is-bad", bad);
        if (bad && !first) first = f;
      });
      if (first) {
        first.scrollIntoView({ block: "center" });
        first.querySelector("input,select").focus({ preventScroll: true });
      }
    });
    update();
  });
})();
