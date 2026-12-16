/* mobile-table.js v36nx03
   Menambah atribut ringkas (data-d, data-n, data-wk) pada header hari tabel jadwal,
   dipakai CSS HP (ui-mobile-table.css) untuk menampilkan "SEN / 30" saja.
   Tidak mengubah teks/isi sel mana pun, jadi pembacaan tanggal oleh skrip lain tetap sama. */
(function () {
  "use strict";
  var DAY = { senin: "SEN", selasa: "SEL", rabu: "RAB", kamis: "KAM", jumat: "JUM", "jum'at": "JUM", sabtu: "SAB", minggu: "MIN", ahad: "MIN" };
  var RX = /(\d{1,2})\/(\d{1,2})\/(\d{4})\s*([A-Za-z']+)/;

  function enhance() {
    var t = document.getElementById("scheduleTable");
    if (!t) return;
    var ths = t.querySelectorAll("tr:first-child th");
    for (var i = 0; i < ths.length; i++) {
      var th = ths[i];
      if (th.classList.contains("nama-col-header") || th.hasAttribute("data-d")) continue;
      var m = RX.exec(th.textContent.replace(/\s+/g, " "));
      if (!m) continue;
      var name = m[4].toLowerCase();
      th.setAttribute("data-d", DAY[name] || m[4].slice(0, 3).toUpperCase());
      th.setAttribute("data-n", String(parseInt(m[1], 10)));
      th.setAttribute("data-wk", (name === "sabtu" || name === "minggu" || name === "ahad") ? "1" : "0");
      th.setAttribute("title", m[1] + "/" + m[2] + "/" + m[3] + " " + m[4]);
    }
  }

  var MON = ["JAN","FEB","MAR","APR","MEI","JUN","JUL","AGU","SEP","OKT","NOV","DES"];
  var DOW = ["Min","Sen","Sel","Rab","Kam","Jum","Sab"];
  var HX = /^\s*[\u25CF\u2022]?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*[\u2014\u2013-]\s*([^:]+?)\s*:\s*(.+?)\s*$/;

  /* tandai sel kolom libur nasional / cuti bersama / akhir pekan (untuk warna kolom di HP) */
  function markColumns() {
    var t = document.getElementById("scheduleTable");
    if (!t) return;
    var rows = t.querySelectorAll("tr");
    if (rows.length < 2) return;
    var ths = rows[0].children;
    for (var i = 0; i < ths.length; i++) {
      var th = ths[i], cls = th.classList.contains("holiday-ln") ? "col-ln" : th.classList.contains("holiday-cb") ? "col-cb" : th.getAttribute("data-wk") === "1" ? "col-wk" : "";
      if (!cls) continue;
      for (var r = 1; r < rows.length; r++) { var td = rows[r].children[i]; if (td) td.classList.add(cls); }
    }
  }

  /* kotak "Hari Libur Minggu Ini": ubah tiap baris jadi kartu (tanggal | jenis + nama) */
  function formatHolidays() {
    var box = document.getElementById("holidayInfoBox");
    if (!box) return;
    var items = box.querySelectorAll(".holiday-item");
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.getAttribute("data-fmt")) continue;
      var m = HX.exec(it.textContent);
      if (!m) continue;
      var dt = new Date(+m[3], +m[2] - 1, +m[1]);
      var wrap = document.createElement("span"), d = document.createElement("span"), b = document.createElement("span");
      d.className = "hi-date"; d.innerHTML = "<b></b><i></i><u></u>";
      d.children[0].textContent = String(+m[1]); d.children[1].textContent = MON[+m[2] - 1]; d.children[2].textContent = DOW[dt.getDay()];
      b.className = "hi-body"; b.innerHTML = "<em></em><span></span>";
      b.children[0].textContent = m[4]; b.children[1].textContent = m[5];
      it.setAttribute("data-fmt", "1"); it.setAttribute("title", m[1] + "/" + m[2] + "/" + m[3] + " - " + m[4] + ": " + m[5]);
      it.textContent = ""; it.appendChild(d); it.appendChild(b);
    }
  }

  function all() { enhance(); markColumns(); formatHolidays(); }

  function start() {
    var t = document.getElementById("scheduleTable");
    if (!t) return;
    all();
    /* tabel dirender ulang lewat innerHTML saat ganti minggu / data masuk; kotak libur dibuat ulang tepat sesudahnya */
    new MutationObserver(all).observe(t, { childList: true });
    if (t.parentNode && t.parentNode.parentNode) new MutationObserver(formatHolidays).observe(t.parentNode.parentNode, { childList: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
