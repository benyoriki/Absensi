// ================= CONFIG =================
const START_WEEK = 6;
const START_DATE = new Date(2026, 1, 2); // 2 Feb 2026 00:00 waktu lokal (sebelumnya UTC → minggu baru terlambat 7 jam di WIB)
const START_ROTATION_WEEK = 19;

const nationalHolidays = {
  "2026-01-01": { type: "LN", name: "Tahun Baru 2026 Masehi" },
  "2026-01-16": { type: "LN", name: "Isra Mi'raj Nabi Muhammad SAW" },
  "2026-02-17": { type: "LN", name: "Tahun Baru Imlek 2577 Kongzili" },
  "2026-03-19": { type: "LN", name: "Hari Suci Nyepi (Tahun Baru Saka 1948)" },
  "2026-03-21": { type: "LN", name: "Hari Raya Idul Fitri 1447 H" },
  "2026-03-22": { type: "LN", name: "Hari Raya Idul Fitri 1447 H" },
  "2026-04-03": { type: "LN", name: "Wafat Yesus Kristus / Jumat Agung" },
  "2026-04-05": { type: "LN", name: "Kebangkitan Yesus Kristus (Paskah)" },
  "2026-05-01": { type: "LN", name: "Hari Buruh Internasional" },
  "2026-05-14": { type: "LN", name: "Kenaikan Yesus Kristus" },
  "2026-05-27": { type: "LN", name: "Hari Raya Idul Adha 1447 H" },
  "2026-05-31": { type: "LN", name: "Hari Raya Waisak 2570 BE" },
  "2026-06-01": { type: "LN", name: "Hari Lahir Pancasila" },
  "2026-06-16": { type: "LN", name: "Tahun Baru Islam 1448 H" },
  "2026-08-17": { type: "LN", name: "Hari Kemerdekaan RI" },
  "2026-08-25": { type: "LN", name: "Maulid Nabi Muhammad SAW" },
  "2026-12-25": { type: "LN", name: "Hari Raya Natal" },
  "2026-02-16": { type: "CB", name: "Cuti Bersama Tahun Baru Imlek" },
  "2026-03-18": { type: "CB", name: "Cuti Bersama Nyepi" },
  "2026-03-20": { type: "CB", name: "Cuti Bersama Hari Raya Idul Fitri" },
  "2026-03-23": { type: "CB", name: "Cuti Bersama Hari Raya Idul Fitri" },
  "2026-03-24": { type: "CB", name: "Cuti Bersama Hari Raya Idul Fitri" },
  "2026-05-15": { type: "CB", name: "Cuti Bersama Kenaikan Yesus Kristus" },
  "2026-05-28": { type: "CB", name: "Cuti Bersama Hari Raya Idul Adha" },
  "2026-12-24": { type: "CB", name: "Cuti Bersama Hari Raya Natal" }
};

// ================= DATA STAFF =================
// Staff aktif (Week 25 ke atas) — Achmad Tahir dikeluarkan
// Urutan index 0-4 harus sama persis dengan urutan baris basePattern
const staff = [
  { nik: "107537", nama: "KAMIL M NUR",   avatar: "KM" },  // index 0 → row 0
  { nik: "105855", nama: "RANDHIKA",      avatar: "RD" },  // index 1 → row 1
  { nik: "103356", nama: "BUDIYANSAH",    avatar: "BY" },  // index 2 → row 2
  { nik: "107271", nama: "RIKI HERMAWAN", avatar: "RH" },  // index 3 → row 3
  { nik: "108191", nama: "M DAUD",        avatar: "MD" }   // index 4 → row 4
];

const staffOld = [
  { nik: "108191", nama: "M DAUD",        avatar: "MD" },
  { nik: "107271", nama: "RIKI HERMAWAN", avatar: "RH" },
  { nik: "107537", nama: "KAMIL M NUR",   avatar: "KM" },
  { nik: "103356", nama: "BUDIYANSAH",    avatar: "BY" },
  { nik: "105855", nama: "RANDHIKA",      avatar: "RD" },
  { nik: "107317", nama: "ACHMAD TAHIR",  avatar: "AT" }
];

// Pola jadwal LAMA (sebelum Week 25) — 6 orang
const basePatternOld = [
  ["P","P","P","OFF","OFF","M","M"],
  ["P","P","OFF","P","P","P","OFF"],
  ["OFF","OFF","P","P","P","P","P"],
  ["S","S","S","OFF","OFF","S","S"],
  ["S","S","S","S","S","OFF","OFF"],
  ["M","M","M","M","M","OFF","OFF"]
];

// Pola jadwal BARU (Week 25 ke atas) — 5 orang
// Urutan baris harus sama persis dengan urutan staff[] di atas
// Kolom: Sen, Sel, Rab, Kam, Jum, Sab, Min
const basePattern = [
  ["P",  "P",  "P",  "OFF","OFF","M",  "M"  ],  // KAMIL M NUR
  ["OFF","OFF","P",  "P",  "P",  "P",  "P"  ],  // RANDHIKA
  ["P",  "P",  "OFF","P",  "P",  "P",  "S"  ],  // BUDIYANSAH
  ["S",  "S",  "S",  "S",  "S",  "S",  "OFF"],  // RIKI HERMAWAN
  ["M",  "M",  "M",  "M",  "M",  "OFF","OFF"]   // M DAUD
];

// ================= ADMIN BARU: RIAN ARSYANSYAH (mulai Week 35) =================
// RIAN ARSYANSYAH bergabung sebagai admin ke-6 mulai Week 35. Jadwalnya TETAP
// setiap minggu (tidak ikut rotasi), 5 admin lain tetap berotasi.
//  - Week 35–42 : Rian di baris index 2, shift Pagi (P) Sen–Sab, Minggu OFF.
//  - Week 43+   : Rian di baris index 3, shift Sore (S) Sen–Jum, Sab OFF, Min S.
const NEW_ADMIN_WEEK = 35;
const RIAN_REVISION_WEEK = 43;

const staffRian = { nik: "109639", nama: "RIAN ARSYANSYAH", avatar: "RA" };

// Pola Week 35–42 (lama) — Rian di baris index 2.
const basePatternWithRianOld = [
  ["P",  "P",  "P",  "OFF","OFF","M",  "M"  ],  // baris 0
  ["S",  "OFF","OFF","P",  "P",  "P",  "P"  ],  // baris 1
  ["P",  "P",  "P",  "P",  "P",  "P",  "OFF"],  // baris 2 — RIAN (TETAP)
  ["S",  "S",  "OFF","OFF","S",  "S",  "S"  ],  // baris 3
  ["OFF","S",  "S",  "S",  "S",  "S",  "OFF"],  // baris 4
  ["M",  "M",  "M",  "M",  "M",  "OFF","OFF"]   // baris 5
];
const RIAN_ROW_INDEX_OLD = 2;
const ROTATING_ROW_INDEXES_OLD = [0, 1, 3, 4, 5];

// Pola Week 43 dst (baru) — Rian di baris index 3.
const basePatternWithRian = [
  ["P",  "P",  "P",  "OFF","OFF","M",  "M"  ],  // baris 0
  ["OFF","OFF","P",  "P",  "P",  "P",  "P"  ],  // baris 1
  ["P",  "P",  "OFF","P",  "P",  "P",  "OFF"],  // baris 2
  ["S",  "S",  "S",  "S",  "S",  "OFF","S"  ],  // baris 3 — RIAN (TETAP)
  ["S",  "S",  "OFF","S",  "S",  "S",  "OFF"],  // baris 4
  ["M",  "M",  "M",  "M",  "M",  "OFF","OFF"]   // baris 5
];
const RIAN_ROW_INDEX = 3;
const ROTATING_ROW_INDEXES = [0, 1, 2, 4, 5];

// Pola Week 44 dst (formasi terbaru) — berlaku seterusnya.
//  - RIAN ARSYANSYAH (baris 3) tetap di posisi yang sama, libur hari Jumat.
//  - Baris 4 (BUDIYANSAH di Week 44): libur Sabtu & Minggu.
const FORMATION_WEEK_44 = 44;
const basePatternWithRian44 = [
  ["P",  "P",  "P",  "OFF","OFF","M",  "M"  ],  // baris 0
  ["OFF","OFF","P",  "P",  "P",  "P",  "P"  ],  // baris 1
  ["P",  "P",  "OFF","P",  "P",  "P",  "OFF"],  // baris 2
  ["S",  "S",  "S",  "S",  "OFF","S",  "S"  ],  // baris 3 — RIAN (TETAP, libur Jumat)
  ["S",  "S",  "S",  "S",  "S",  "OFF","OFF"],  // baris 4 — libur Sabtu & Minggu
  ["M",  "M",  "M",  "M",  "M",  "OFF","OFF"]   // baris 5
];

const kegiatanDefault = [
  { nama: "KAMIL M NUR",     tugas: "Basmi sarang laba-laba, Arsip rapi sejajar, Lantai depan kinclong" },
  { nama: "RANDHIKA",        tugas: "Jalur loading bebas debu, Koridor licin berkilau, Sapu bersih tanpa sisa" },
  { nama: "BUDIYANSAH",      tugas: "Toilet wangi segar, Meja bebas noda, Sampah harian beres tuntas" },
  { nama: "RIKI HERMAWAN",   tugas: "Rak gudang tertata lurus, Label barang terbaca jelas, Area storage steril" },
  { nama: "M DAUD",          tugas: "Parkiran bersih bersinar, Gerobak berbaris rapi, Patroli atap anti bocor" },
  { nama: "RIAN ARSYANSYAH", tugas: "Kaca & pintu bening mengilap, Ruangan harum semerbak, Tong sampah selalu lega, Meja admin rapi jali" }
];
// Teks lama (bawaan sebelumnya) otomatis diganti dengan teks baru; teks hasil edit admin tidak disentuh.
const kegiatanLegacy = {
  "KAMIL M NUR": "Perapihan arsip, Sawang-sawang, Kebersihan lantai area depan",
  "RANDHIKA": "Kebersihan area loading, Sapu & pel koridor",
  "BUDIYANSAH": "Kebersihan toilet, Lap meja, Buang sampah harian",
  "RIKI HERMAWAN": "Perapihan rak gudang, Cek label barang, Kebersihan area storage",
  "M DAUD": "Kebersihan parkir, Rapikan gerobak, Cek kebocoran atap",
  "RIAN ARSYANSYAH": "Poles kaca & pintu sampai berkilau, Semprot wangi ruangan, Kawal tong sampah tetap kosong, Tata meja admin rapi jali"
};

// ================= STATE =================
let isAdmin = false;
// Urutan rotasi kustom (KA Gudang). Key: "week_<n>" → array NIK 5 admin rotasi
// dalam urutan baru, berlaku mulai minggu <n> dan seterusnya sampai ada
// perubahan baru. Dimuat dari Firebase path "rotationOverrides".
let rotationOverrides = {};
let rotationOrderDraft = [];
let currentDateKey = todayISO();
let chatLastCount = 0;
let chatPollingInterval = null;
let isTyping = false;
let typingTimeout = null;
let unreadMessages = 0;
let chatOpen = false;
let replyTo = null;
let currentUserName = null;

// ================= WAIT FOR FIREBASE =================
function waitForFirebase(cb, attempts = 0) {
  if (window.firebaseReady && window.db) {
    cb();
  } else if (attempts > 100) {
    // Setelah 6 detik tetap tidak ready, jalankan saja tanpa Firebase
    console.warn("Firebase tidak merespons, melanjutkan tanpa koneksi.");
    cb();
  } else {
    setTimeout(() => waitForFirebase(cb, attempts + 1), 100);
  }
}

// ================= CLOSE LOADER =================
function closeLoader() {
  const MIN_MS = window.__LOADER_MS || 4000;
  const elapsed = Date.now() - (window.__loaderStart || Date.now());
  const remaining = Math.max(0, MIN_MS - elapsed);
  setTimeout(() => {
    if (window.__finishLoader) window.__finishLoader();
  }, remaining);
}

// ================= INIT =================
document.addEventListener("DOMContentLoaded", () => {
  generateWeekOptions();
  const currentWeek = getCurrentWeekNumber();
  const sel = document.getElementById("weekSelect");
  if (sel) sel.value = currentWeek;

  waitForFirebase(() => {
    loadRotationOverrides().finally(() => {
      renderSchedule(currentWeek);
      loadSerahTerima();
      initChat();
      loadKegiatan();
      initPresence();
      closeLoader(); // tutup loader begitu data siap
    });
  });

  setupEvents();
  updateClock();
  setInterval(() => { if (!document.hidden) updateClock(); }, 1000);
  updateShiftIndicator();
  setInterval(updateShiftIndicator, 10000);
  updateShiftCountdown();
  setInterval(updateShiftCountdown, 60000);

  // Auto-refresh schedule
  setInterval(() => {
    if (!document.hidden && !isAdmin) {
      const week = parseInt(document.getElementById("weekSelect").value);
      renderSchedule(week);
    }
  }, 120000);

  setInterval(loadSerahTerima, 60000);
  setInterval(checkDateChange, 60000);

  // Theme restore
  const saved = localStorage.getItem("theme") || "dark";
  applyTheme(saved);
});

// ================= THEME =================
function applyTheme(theme) {
  const body = document.body;
  const btn = document.getElementById("themeToggle");
  if (theme === "formal") {
    body.classList.add("formal-theme");
    if (btn) btn.innerHTML = '<i class="fas fa-moon"></i> Mode Gelap';
  } else {
    body.classList.remove("formal-theme");
    if (btn) btn.innerHTML = '<i class="fas fa-sun"></i> Mode Terang';
  }
  localStorage.setItem("theme", theme);
}

// ================= SETUP EVENTS =================
function setupEvents() {
  // Week select
  document.getElementById("weekSelect")?.addEventListener("change", e => {
    const w = parseInt(e.target.value);
    renderSchedule(w);
    updateQuickNavLabel(w);
    updateWeekProgress(w);
    setTimeout(updateStatsAfterRender, 600);
  });

  // Admin
  document.getElementById("adminBtn")?.addEventListener("click", () => {
    document.getElementById("loginModal")?.classList.add("active");
    document.getElementById("adminEmail").value = "";
    document.getElementById("adminPassword").value = "";
    document.getElementById("bootText").innerHTML = "";
  });

  document.getElementById("logoutBtn")?.addEventListener("click", () => {
    if (window.signOutFirebase && window.auth) {
      window.signOutFirebase(window.auth).then(() => {
        toggleAdminButtons(false);
        showToast("✅ Logout berhasil");
      }).catch(() => {
        toggleAdminButtons(false);
        showToast("✅ Berhasil keluar");
      });
    } else {
      toggleAdminButtons(false);
      showToast("✅ Berhasil keluar dari mode KA Gudang");
    }
  });

  document.getElementById("saveBtn")?.addEventListener("click", saveChanges);
  document.getElementById("exportBtn")?.addEventListener("click", exportToExcel);
  document.getElementById("printBtn")?.addEventListener("click", () => window.print());

  // Atur urutan rotasi (KA Gudang)
  document.getElementById("rotationOrderBtn")?.addEventListener("click", openRotationOrderModal);
  document.getElementById("rotationOrderCloseBtn")?.addEventListener("click", closeRotationOrderModal);
  document.getElementById("rotationOrderSaveBtn")?.addEventListener("click", saveRotationOrder);
  document.getElementById("rotationOrderResetBtn")?.addEventListener("click", () => {
    const week = parseInt(document.getElementById("rotationWeekSelect")?.value);
    if (week) deleteRotationOverride(week);
  });
  document.getElementById("rotationWeekSelect")?.addEventListener("change", e => {
    loadRotationDraftForWeek(parseInt(e.target.value));
  });

  // Theme toggle
  document.getElementById("themeToggle")?.addEventListener("click", () => {
    const isFormal = document.body.classList.contains("formal-theme");
    applyTheme(isFormal ? "dark" : "formal");
  });

  // Serah terima
  document.getElementById("serahTerimaBtn")?.addEventListener("click", openSerahTerimaModal);
  document.getElementById("historyBtn")?.addEventListener("click", openHistoryModal);

  // Chat
  document.getElementById("chatSendBtn")?.addEventListener("click", sendChatMessage);
  document.getElementById("chatInput")?.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendChatMessage();
    }
    handleTypingIndicator();
  });

  document.getElementById("chatInput")?.addEventListener("input", handleTypingIndicator);

  document.getElementById("chatToggleBtn")?.addEventListener("click", toggleChat);
  document.getElementById("chatCloseFab")?.addEventListener("click", () => closeChat());

  // Cancel reply
  document.getElementById("cancelReply")?.addEventListener("click", () => {
    replyTo = null;
    const box = document.getElementById("replyPreview");
    if (box) box.style.display = "none";
  });

  // Emoji picker toggle
  document.getElementById("emojiBtn")?.addEventListener("click", toggleEmojiPicker);

  // Kegiatan toggle
  document.getElementById("kegiatanToggleBtn")?.addEventListener("click", () => {
    const body = document.getElementById("kegiatanBody");
    const arrow = document.getElementById("kegiatanArrow");
    body?.classList.toggle("open");
    if (arrow) arrow.textContent = body?.classList.contains("open") ? "▲" : "▼";
  });

  // Quick nav
  document.getElementById("prevWeekBtn")?.addEventListener("click", () => changeWeek(-1));
  document.getElementById("nextWeekBtn")?.addEventListener("click", () => changeWeek(1));

  // Scroll to top
  const scrollBtn = document.getElementById("scrollTopBtn");
  if (scrollBtn) {
    window.addEventListener("scroll", () => {
      scrollBtn.classList.toggle("visible", window.scrollY > 300);
    });
    scrollBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  // Close modals on backdrop click
  document.querySelectorAll(".modal").forEach(modal => {
    modal.addEventListener("click", e => {
      if (e.target === modal) modal.classList.remove("active");
    });
  });

  // Swipe gesture — DINONAKTIFKAN
  // Fitur swipe untuk pindah week dimatikan karena terlalu sensitif
  // dan bentrok dengan scroll tabel horizontal di HP.
  // Gunakan tombol ‹ › atau dropdown weekSelect untuk navigasi week.

  // Keyboard shortcuts
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      document.querySelectorAll(".modal.active").forEach(m => m.classList.remove("active"));
      if (chatOpen) closeChat();
    }
    if (e.altKey && e.key === "ArrowRight") changeWeek(1);
    if (e.altKey && e.key === "ArrowLeft") changeWeek(-1);
    if (e.altKey && e.key === "c") toggleChat();
  });

  // Ripple effect
  document.addEventListener("click", function(e) {
    const btn = e.target.closest("button, .cyber-link-btn, .mobile-nav-item");
    if (!btn) return;
    const ripple = document.createElement("span");
    ripple.className = "ripple";
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    ripple.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX-rect.left-size/2}px;top:${e.clientY-rect.top-size/2}px;`;
    btn.appendChild(ripple);
    setTimeout(() => ripple.remove(), 600);
  });

  // MutationObserver for table
  const tbl = document.getElementById("scheduleTable");
  if (tbl) {
    new MutationObserver(() => {
      const wn = parseInt(document.getElementById("weekSelect")?.value || 1);
      setTimeout(() => {
        updateStatsAfterRender();
        highlightTodayColumn(wn);
        addShiftTooltips();
      }, 50);
    }).observe(tbl, { childList: true, subtree: true });
  }

  // Initial updates
  const w = getCurrentWeekNumber();
  updateQuickNavLabel(w);
  updateWeekProgress(w);
  setTimeout(updateStatsAfterRender, 800);
  initOnlineIndicator();

  // Auth state listener
  const attachAuth = () => {
    if (!(window.onAuthStateChangedFirebase && window.auth) || window.__authBound) return;
    window.__authBound = true;
    window.onAuthStateChangedFirebase(window.auth, (user) => {
      if (user) {
        isAdmin = true;
        toggleAdminButtons(true);
        document.body.classList.add("admin-active");
      } else {
        isAdmin = false;
        toggleAdminButtons(false);
        document.body.classList.remove("admin-active");
      }
    });
  };
  window.addEventListener("firebase-auth-ready", attachAuth);
  attachAuth();
  if (window.ensureAuth) setTimeout(() => window.ensureAuth(), 1500);
}

// ================= ROTATION ORDER OVERRIDES (KA Gudang) =================
// Memuat seluruh override urutan rotasi dari Firebase satu kali di awal.
function loadRotationOverrides() {
  if (!window.db) { rotationOverrides = {}; return Promise.resolve(); }
  return window.firebaseGet(window.firebaseRef(window.db, "rotationOverrides"))
    .then(snapshot => { rotationOverrides = snapshot.exists() ? snapshot.val() : {}; })
    .catch(err => { console.error("Gagal memuat rotationOverrides:", err); rotationOverrides = {}; });
}

// Mengembalikan urutan array staff[] (5 admin rotasi) yang berlaku untuk
// minggu tertentu. Mencari override terdekat yang mulai berlaku pada minggu
// <= weekNumber; jika tidak ada, kembalikan urutan asli staff[].
// Sekali diubah pada suatu minggu, urutan baru ini otomatis terus berlanjut
// ke minggu-minggu berikutnya (mengikuti rumus rotasi normal) sampai ada
// override baru yang lebih baru.
function getEffectiveStaffOrder(weekNumber) {
  const weeks = Object.keys(rotationOverrides)
    .map(k => parseInt(String(k).replace("week_", "")))
    .filter(w => !isNaN(w) && w <= weekNumber)
    .sort((a, b) => b - a);
  if (weeks.length === 0) return staff;

  const niks = rotationOverrides["week_" + weeks[0]];
  if (!Array.isArray(niks) || niks.length !== staff.length) return staff;

  const byNik = {};
  staff.forEach(s => { byNik[s.nik] = s; });
  const reordered = niks.map(nik => byNik[nik]).filter(Boolean);
  return reordered.length === staff.length ? reordered : staff;
}

// ================= WEEK ROW BUILDER =================
// Mengembalikan array baris { person, pattern } sesuai urutan tampil di tabel
// untuk minggu tertentu. Menyatukan logika lama (staffOld/basePatternOld),
// logika Week 25-34 (staff/basePattern, 5 orang rotasi), dan logika baru
// Week 35+ (6 orang, RIAN ARSYANSYAH jadwal tetap tidak ikut rotasi).
function getWeekRows(weekNumber) {
  const NEW_FORMAT_WEEK = 25;
  const rows = [];

  if (weekNumber < NEW_FORMAT_WEEK) {
    const rotation = weekNumber < START_ROTATION_WEEK
      ? (weekNumber - START_WEEK) % 6
      : (weekNumber - START_ROTATION_WEEK) % 6;
    for (let i = 0; i < staffOld.length; i++) {
      const idx = (i + rotation) % staffOld.length;
      rows.push({ person: staffOld[idx], pattern: basePatternOld[i] });
    }
  } else if (weekNumber < NEW_ADMIN_WEEK) {
    const staffOrder = getEffectiveStaffOrder(weekNumber);
    const rotation = (weekNumber - NEW_FORMAT_WEEK) % 5;
    for (let i = 0; i < staffOrder.length; i++) {
      const idx = (i + rotation) % staffOrder.length;
      rows.push({ person: staffOrder[idx], pattern: basePattern[i] });
    }
  } else {
    // Week 35+: 6 baris. RIAN ARSYANSYAH selalu di RIAN_ROW_INDEX dengan
    // pattern tetap. 5 admin lain rotasi mengisi ROTATING_ROW_INDEXES,
    // memakai urutan efektif (asli atau hasil override KA Gudang).
    const staffOrder = getEffectiveStaffOrder(weekNumber);
    const rotation = (weekNumber - NEW_FORMAT_WEEK) % 5;
    const useNew = weekNumber >= RIAN_REVISION_WEEK;
    const pat = weekNumber >= FORMATION_WEEK_44 ? basePatternWithRian44
                : (useNew ? basePatternWithRian : basePatternWithRianOld);
    const rotRows = useNew ? ROTATING_ROW_INDEXES : ROTATING_ROW_INDEXES_OLD;
    const rianRow = useNew ? RIAN_ROW_INDEX : RIAN_ROW_INDEX_OLD;
    const tempRows = new Array(6);
    for (let j = 0; j < staffOrder.length; j++) {
      const idx = (j + rotation) % staffOrder.length;
      const rowIdx = rotRows[j];
      tempRows[rowIdx] = { person: staffOrder[idx], pattern: pat[rowIdx] };
    }
    tempRows[rianRow] = { person: staffRian, pattern: pat[rianRow] };
    for (let k = 0; k < 6; k++) rows.push(tempRows[k]);
  }
  return rows;
}

// ================= WEEK NAVIGATION =================
function changeWeek(delta) {
  const sel = document.getElementById("weekSelect");
  if (!sel) return;
  const newVal = parseInt(sel.value) + delta;
  if (newVal >= 6 && newVal <= 52) {
    sel.value = newVal;
    sel.dispatchEvent(new Event("change"));
  }
}

// ================= WEEK OPTIONS =================
function generateWeekOptions() {
  const select = document.getElementById("weekSelect");
  if (!select) return;
  for (let i = 6; i <= 52; i++) {
    const opt = document.createElement("option");
    opt.value = i;
    opt.textContent = "Week " + i;
    select.appendChild(opt);
  }
}

// ================= RENDER SCHEDULE =================
function renderSchedule(weekNumber) {
  if (!window.db) return;

  // Show skeleton
  const table = document.getElementById("scheduleTable");
  if (!table) return;

  window.firebaseGet(window.firebaseRef(window.db, "schedules/week_" + weekNumber))
    .then(snapshot => {
      const overrides = snapshot.exists() ? snapshot.val() : {};
      const weekRows = getWeekRows(weekNumber);
      const monday = new Date(START_DATE);
      monday.setDate(START_DATE.getDate() + (weekNumber - START_WEEK) * 7);
      const days = ["Senin","Selasa","Rabu","Kamis","Jumat","Sabtu","Minggu"];

      let header = "<tr><th>No</th><th>NIK</th><th class='nama-col-header'>Nama</th>";
      const holidayInfo = [];

      for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        const iso = formatISO(d);
        let holidayClass = "";
        if (nationalHolidays[iso]) {
          const h = nationalHolidays[iso];
          holidayClass = h.type === "LN" ? "holiday-ln" : "holiday-cb";
          holidayInfo.push({ date: formatDate(d), name: h.name, type: h.type === "LN" ? "Libur Nasional" : "Cuti Bersama" });
        }
        const isToday = formatISO(d) === todayISO();
        header += `<th class="${holidayClass}${isToday ? " today-col" : ""}">${formatDate(d)}<br>${days[i]}${isToday ? '<br><span class="today-tag">HARI INI</span>' : ""}</th>`;
      }
      header += "</tr>";
      let tableHTML = header;

      for (let i = 0; i < weekRows.length; i++) {
        const person = weekRows[i].person;
        const pattern = weekRows[i].pattern;
        let row = `<tr>
          <td>${i + 1}</td>
          <td class="nik-cell">${person.nik}</td>
          <td class="nama-cell">
            <div class="staff-cell">
              <div class="staff-avatar" data-initial="${person.avatar}">${person.avatar}</div>
              <span>${person.nama}</span>
            </div>
          </td>`;

        for (let j = 0; j < 7; j++) {
          let shift = pattern[j];
          if (overrides[i] && overrides[i][j]) shift = overrides[i][j];
          row += `<td class="shift-${shift}" onclick="editShift(this)" data-row="${i}" data-col="${j}" data-shift="${shift}"><span class="shift-label">${shift}</span></td>`;
        }
        row += "</tr>";
        tableHTML += row;
      }
      table.innerHTML = tableHTML;

      // Holiday info box
      const old = document.getElementById("holidayInfoBox");
      if (old) old.remove();
      if (holidayInfo.length > 0) {
        const box = document.createElement("div");
        box.id = "holidayInfoBox";
        box.className = "holiday-info-box";
        let html = "<strong><i class=\"fas fa-calendar-day\"></i> Hari Libur Minggu Ini:</strong><br>";
        holidayInfo.forEach(h => {
          html += `<span class="holiday-item ${h.type === 'Libur Nasional' ? 'ln' : 'cb'}">● ${h.date} — ${h.type}: ${h.name}</span><br>`;
        });
        box.innerHTML = html;
        document.querySelector(".table-wrapper")?.after(box);
      }
    })
    .catch(err => console.error("Firebase error:", err));
}

// ================= EDIT SHIFT =================
const SHIFT_HINTS = { P:"Pagi — 07:00 s/d 15:00", S:"Sore — 15:00 s/d 23:00", M:"Malam — 23:00 s/d 07:00", OFF:"Hari Libur", C:"Cuti" };

function editShift(cell) {
  if (!isAdmin) return;
  const options = ["P","S","M","OFF","C"];
  const current = cell.dataset.shift;
  const next = options[(options.indexOf(current) + 1) % options.length];
  cell.dataset.shift = next;
  cell.className = "shift-" + next;
  cell.innerHTML = `<span class="shift-label">${next}</span>`;
  cell.setAttribute("onclick", "editShift(this)");
  if (SHIFT_HINTS[next]) cell.setAttribute("data-hint", SHIFT_HINTS[next]);
  // Visual feedback — scale the chip only, never the <td> itself
  // (transforming the cell can visually spill into the sticky name column)
  const label = cell.querySelector(".shift-label");
  if (label) {
    label.style.transform = "scale(1.22)";
    setTimeout(() => { label.style.transform = ""; }, 200);
  }
}

// ================= SAVE =================
function saveChanges() {
  const week = document.getElementById("weekSelect").value;
  const cells = document.querySelectorAll("#scheduleTable td[data-row]");
  const data = {};
  cells.forEach(cell => {
    const r = cell.dataset.row;
    const c = cell.dataset.col;
    if (!data[r]) data[r] = {};
    data[r][c] = cell.dataset.shift;
  });

  const btn = document.getElementById("saveBtn");
  if (btn) { btn.disabled = true; btn.textContent = "Menyimpan..."; }

  window.firebaseSet(window.firebaseRef(window.db, "schedules/week_" + week), data)
    .then(() => {
      showToast("💾 Perubahan berhasil disimpan!");
      if (btn) { btn.disabled = false; btn.textContent = "Simpan Perubahan"; }
    })
    .catch(err => {
      showToast("❌ Gagal menyimpan: " + err.message);
      if (btn) { btn.disabled = false; btn.textContent = "Simpan Perubahan"; }
    });
}

// ================= EXPORT =================
function loadXLSX() {
  return new Promise((res, rej) => {
    if (typeof XLSX !== "undefined") return res();
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
    s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
}
function exportToExcel() {
  if (typeof XLSX === "undefined") {
    showToast("Menyiapkan library Excel...");
    loadXLSX().then(exportToExcel).catch(() => showToast("❌ Library XLSX tidak tersedia"));
    return;
  }
  const weekNumber = parseInt(document.getElementById("weekSelect").value);
  const weekRows = getWeekRows(weekNumber);
  const monday = new Date(START_DATE);
  monday.setDate(START_DATE.getDate() + (weekNumber - START_WEEK) * 7);

  const cells = document.querySelectorAll("#scheduleTable td[data-row]");
  const overrides = {};
  cells.forEach(cell => {
    const r = cell.dataset.row, c = cell.dataset.col;
    if (!overrides[r]) overrides[r] = {};
    overrides[r][c] = cell.dataset.shift;
  });

  const days = ["Senin","Selasa","Rabu","Kamis","Jumat","Sabtu","Minggu"];
  const data = [["No","NIK","Nama"]];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    data[0].push(formatDate(d) + " " + days[i]);
  }

  for (let i = 0; i < weekRows.length; i++) {
    const p = weekRows[i].person;
    const pattern = weekRows[i].pattern;
    const row = [i + 1, p.nik, p.nama];
    for (let j = 0; j < 7; j++) {
      row.push((overrides[i] && overrides[i][j]) ? overrides[i][j] : pattern[j]);
    }
    data.push(row);
  }

  if (typeof XLSX === "undefined") { showToast("❌ Library XLSX tidak tersedia"); return; }
  const ws = XLSX.utils.aoa_to_sheet(data);
  const colorMap = { P:"26DE3C", S:"FF9066", M:"5A54B8", OFF:"A60000", C:"FFFF26" };
  for (let r = 1; r <= weekRows.length; r++) {
    for (let c = 3; c <= 9; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      const cell = ws[ref];
      if (!cell) continue;
      cell.s = {
        fill: { patternType:"solid", fgColor:{ rgb: colorMap[cell.v] || "FFFFFF" } },
        alignment: { horizontal:"center", vertical:"center" },
        font: { bold:true, color:{ rgb:(cell.v==="M"||cell.v==="OFF")?"FFFFFF":"000000" } }
      };
    }
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Week " + weekNumber);
  XLSX.writeFile(wb, `Jadwal_Week_${weekNumber}.xlsx`, { cellStyles:true });
  showToast("📊 Export Excel berhasil!");
}

// ================= LOGIN =================
async function startBiometricScan() {
  const email = document.getElementById("adminEmail")?.value.trim();
  const password = document.getElementById("adminPassword")?.value;
  const boot = document.getElementById("bootText");
  if (!email || !password) { showToast("⚠️ Email dan password wajib diisi"); return; }

  if (boot) boot.innerHTML = "› Connecting Firebase...<br>";
  await delay(400);
  if (boot) boot.innerHTML += "› Verifying administrator...<br>";
  await delay(500);
  if (boot) boot.innerHTML += "› Authenticating secure access...<br>";

  try {
    if (window.ensureAuth) await window.ensureAuth();
    await window.signInWithEmailAndPassword(window.auth, email, password);
    if (boot) boot.innerHTML += '<span style="color:#00ff88">✔ ACCESS GRANTED</span><br>';
    await delay(700);
    isAdmin = true;
    document.body.classList.add("admin-active");
    document.getElementById("loginModal")?.classList.remove("active");
    toggleAdminButtons(true);
    showToast("✅ Login berhasil sebagai KA Gudang");
  } catch (err) {
    if (boot) boot.innerHTML += '<span style="color:#ff4444">✘ LOGIN FAILED: ' + (err.code || "unknown") + '</span><br>';
    showToast("❌ Email atau password salah");
  }
}

function closeModal() {
  document.getElementById("loginModal")?.classList.remove("active");
}

function toggleAdminButtons(state) {
  isAdmin = state;
  ["adminBtn"].forEach(id => document.getElementById(id)?.classList.toggle("hidden", state));
  ["logoutBtn","saveBtn","exportBtn","printBtn","rotationOrderBtn"].forEach(id => document.getElementById(id)?.classList.toggle("hidden", !state));
  document.body.classList.toggle("admin-active", state);
  renderSchedule(parseInt(document.getElementById("weekSelect").value));
}

// ================= ATUR URUTAN ROTASI (KA Gudang) =================
// Menampilkan 5 admin rotasi (di luar RIAN ARSYANSYAH) sesuai urutan yang
// berlaku pada minggu terpilih, dan mengizinkan KA Gudang menukar posisi
// mereka. Urutan baru disimpan sebagai override yang berlaku mulai minggu
// tersebut dan otomatis berlanjut ke minggu-minggu berikutnya.

function renderRotationOrderList() {
  const wrap = document.getElementById("rotationOrderList");
  if (!wrap) return;
  wrap.innerHTML = rotationOrderDraft.map((s, idx) => `
    <div class="rotation-order-item" data-nik="${s.nik}">
      <span class="rotation-order-num">${idx + 1}</span>
      <div class="staff-avatar" data-initial="${s.avatar}">${s.avatar}</div>
      <span class="rotation-order-name">${s.nama}</span>
      <div class="rotation-order-actions">
        <button type="button" class="rot-move-btn" onclick="moveRotationItem(${idx},-1)" ${idx === 0 ? "disabled" : ""} aria-label="Naik"><i class="fas fa-chevron-up"></i></button>
        <button type="button" class="rot-move-btn" onclick="moveRotationItem(${idx},1)" ${idx === rotationOrderDraft.length - 1 ? "disabled" : ""} aria-label="Turun"><i class="fas fa-chevron-down"></i></button>
      </div>
    </div>`).join("");
}

function moveRotationItem(idx, dir) {
  const j = idx + dir;
  if (j < 0 || j >= rotationOrderDraft.length) return;
  const tmp = rotationOrderDraft[idx];
  rotationOrderDraft[idx] = rotationOrderDraft[j];
  rotationOrderDraft[j] = tmp;
  renderRotationOrderList();
}

function loadRotationDraftForWeek(week) {
  rotationOrderDraft = getEffectiveStaffOrder(week).slice();
  renderRotationOrderList();
}

function renderRotationOverrideHistory() {
  const el = document.getElementById("rotationOverrideHistory");
  if (!el) return;
  const weeks = Object.keys(rotationOverrides)
    .map(k => parseInt(String(k).replace("week_", "")))
    .filter(w => !isNaN(w))
    .sort((a, b) => a - b);

  if (weeks.length === 0) {
    el.innerHTML = `<p class="rotation-history-empty">Belum ada perubahan urutan rotasi.</p>`;
    return;
  }

  el.innerHTML = `<div class="rotation-history-title">Riwayat Perubahan Urutan</div>` +
    weeks.map(w => {
      const niks = rotationOverrides["week_" + w] || [];
      const names = niks.map(nik => (staff.find(s => s.nik === nik) || {}).nama || nik).join(" → ");
      return `<div class="rotation-history-item">
        <span>Week ${w}: ${names}</span>
        <button type="button" class="rot-history-del" onclick="deleteRotationOverride(${w})" aria-label="Hapus override"><i class="fas fa-trash"></i></button>
      </div>`;
    }).join("");
}

function buildRotationWeekOptions() {
  const sel = document.getElementById("rotationWeekSelect");
  if (!sel || sel.dataset.built) return;
  for (let i = 25; i <= 52; i++) {
    const opt = document.createElement("option");
    opt.value = i;
    opt.textContent = "Week " + i;
    sel.appendChild(opt);
  }
  sel.dataset.built = "1";
}

function openRotationOrderModal() {
  buildRotationWeekOptions();
  const sel = document.getElementById("rotationWeekSelect");
  const activeWeek = parseInt(document.getElementById("weekSelect")?.value) || 25;
  const startWeek = Math.min(52, Math.max(25, activeWeek));
  if (sel) sel.value = startWeek;
  loadRotationDraftForWeek(startWeek);
  renderRotationOverrideHistory();
  document.getElementById("rotationOrderModal")?.classList.add("active");
}

function closeRotationOrderModal() {
  document.getElementById("rotationOrderModal")?.classList.remove("active");
}

function saveRotationOrder() {
  const week = parseInt(document.getElementById("rotationWeekSelect")?.value);
  if (!week) return;
  const niks = rotationOrderDraft.map(s => s.nik);
  const btn = document.getElementById("rotationOrderSaveBtn");
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Menyimpan...'; }

  window.firebaseSet(window.firebaseRef(window.db, "rotationOverrides/week_" + week), niks)
    .then(() => {
      rotationOverrides["week_" + week] = niks;
      showToast("✅ Urutan rotasi diperbarui mulai Week " + week);
      renderRotationOverrideHistory();
      renderSchedule(parseInt(document.getElementById("weekSelect").value));
    })
    .catch(err => showToast("❌ Gagal menyimpan: " + err.message))
    .finally(() => {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-save"></i> Simpan'; }
    });
}

function deleteRotationOverride(week) {
  window.firebaseSet(window.firebaseRef(window.db, "rotationOverrides/week_" + week), null)
    .then(() => {
      delete rotationOverrides["week_" + week];
      showToast("🗑️ Override Week " + week + " dihapus");
      renderRotationOverrideHistory();
      const selWeek = parseInt(document.getElementById("rotationWeekSelect")?.value) || week;
      loadRotationDraftForWeek(selWeek);
      renderSchedule(parseInt(document.getElementById("weekSelect").value));
    })
    .catch(err => showToast("❌ Gagal menghapus: " + err.message));
}

// ================= FORMAT =================
function formatDate(date) {
  return `${String(date.getDate()).padStart(2,"0")}/${String(date.getMonth()+1).padStart(2,"0")}/${date.getFullYear()}`;
}

function formatISO(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}

// Local-timezone "today" key (WIB). IMPORTANT: never use `new Date().toISOString()`
// for this — toISOString() converts to UTC, so before 07:00 WIB the UTC date is
// still "yesterday", which caused the "HARI INI" tag to land on the wrong day.
function todayISO() {
  return formatISO(new Date());
}

function getCurrentWeekNumber() {
  const today = new Date();
  if (today < START_DATE) return START_WEEK;
  const diff = Math.floor((today - START_DATE) / 86400000);
  return Math.min(START_WEEK + Math.floor(diff / 7), 52);
}

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

// ================= CLOCK =================
function updateClock() {
  const now = new Date();
  const hari = ["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"];
  const pad = n => String(n).padStart(2,"0");
  const el = document.getElementById("liveClock");
  if (el) el.innerHTML = `<span class="ck-date">${hari[now.getDay()]} ${pad(now.getDate())}/${pad(now.getMonth()+1)}/${now.getFullYear()}</span><span class="ck-time">${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())} WIB</span>`;
}

// ================= SHIFT LOGIC =================
function getCurrentShift() {
  const now = new Date();
  const min = now.getHours() * 60 + now.getMinutes();
  if (min > 420 && min <= 900) return 1;   // 07:00 - 15:00
  if (min > 900 && min <= 1380) return 2;  // 15:00 - 23:00
  return 3;                                  // 23:00 - 07:00
}

function updateShiftIndicator() {
  const shift = getCurrentShift();
  const box = document.getElementById("shiftAktifBox");
  if (box) {
    box.className = "shift-box gauge-shift-num shift" + shift + "-box";
    box.innerText = shift;
  }

  const gaugeWrap = document.getElementById("shiftGauge");
  if (gaugeWrap) gaugeWrap.setAttribute("data-active-shift", shift);

  const marker = document.getElementById("gaugeMarker");
  if (marker) {
    const now = new Date();
    const minutes = now.getHours() * 60 + now.getMinutes();
    const angle = (minutes / 1440) * 360;
    marker.style.transform = "rotate(" + angle + "deg)";
  }

  // Timeline 24 jam (tampilan PC)
  const tl = document.getElementById("shiftTimeline"), nowEl = document.getElementById("stNow");
  if (tl && nowEl) {
    const d = new Date();
    tl.setAttribute("data-active-shift", shift);
    nowEl.style.left = (((d.getHours() * 60 + d.getMinutes()) / 1440) * 100) + "%";
  }
}

function updateShiftCountdown() {
  const el = document.getElementById("shiftCountdown");
  if (!el) return;
  const shift = getCurrentShift();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const endMap = { 1: 900, 2: 1380, 3: 420 };
  let end = endMap[shift];
  let rem = end - nowMin;
  if (rem < 0) rem += 1440;
  if (rem > 1440) rem = 0;
  const h = Math.floor(rem / 60), m = rem % 60;
  el.textContent = rem > 0 ? `SHIFT ${shift} berakhir dalam ${h > 0 ? h + "j " : ""}${m}m` : "";
}

// ================= SERAH TERIMA =================
let serahTerimaLastSnapshot = null; // dateKey|s1|s2|s3 sebelumnya, buat deteksi perubahan
let serahTerimaFirstLoad = true;    // supaya tidak notif saat load pertama kali buka web

function loadSerahTerima() {
  if (!window.db) return;
  const dateKey = todayISO();
  window.firebaseGet(window.firebaseRef(window.db, "serahTerima/" + dateKey))
    .then(snapshot => {
      const data = snapshot.exists() ? snapshot.val() : {};
      const s1 = data.shift1 || "Belum ada catatan";
      const s2 = data.shift2 || "Belum ada catatan";
      const s3 = data.shift3 || "Belum ada catatan";
      const text = `<span class="ticker-item"><i class="fas fa-calendar-day"></i> ${dateKey} ◆ SHIFT 3 ➜ ${s3}</span><span class="ticker-item">◆ SHIFT 1 ➜ ${s1}</span><span class="ticker-item">◆ SHIFT 2 ➜ ${s2}</span>`;
      const el = document.getElementById("serahTerimaText");
      const clone = document.getElementById("serahTerimaClone");
      if (el) el.innerHTML = text;
      if (clone) clone.innerHTML = text;

      // Deteksi ada serah terima baru/berubah -> tampilkan notif OS-style
      const sig = dateKey + "|" + s1 + "|" + s2 + "|" + s3;
      if (!serahTerimaFirstLoad && sig !== serahTerimaLastSnapshot && window.showOSNotification) {
        const changedShift = !serahTerimaLastSnapshot || !serahTerimaLastSnapshot.startsWith(dateKey)
          ? null
          : (() => {
              const prev = serahTerimaLastSnapshot.split("|");
              if (prev[1] !== s1) return { shift: 1, isi: s1 };
              if (prev[2] !== s2) return { shift: 2, isi: s2 };
              if (prev[3] !== s3) return { shift: 3, isi: s3 };
              return null;
            })();
        if (changedShift) {
          window.showOSNotification({
            kind: "serahterima",
            title: "Serah Terima Shift " + changedShift.shift,
            lines: [escapeHtml(changedShift.isi).substring(0, 90)],
            onClick: () => scrollToSection("serahTerimaTicker")
          });
        }
      }
      serahTerimaLastSnapshot = sig;
      serahTerimaFirstLoad = false;
    });
}

function checkDateChange() {
  const newKey = todayISO();
  if (newKey !== currentDateKey) { currentDateKey = newKey; loadSerahTerima(); }
}

function openSerahTerimaModal() {
  const shift = getCurrentShift();
  const modal = document.getElementById("serahTerimaModal");
  const label = document.getElementById("serahTerimaShiftLabel");
  const input = document.getElementById("serahTerimaInput");
  if (label) label.textContent = "Input Serah Terima SHIFT " + shift;
  if (input) input.value = "";
  if (modal) modal.classList.add("active");

  // Load existing note
  const dateKey = todayISO();
  window.firebaseGet(window.firebaseRef(window.db, "serahTerima/" + dateKey + "/shift" + shift))
    .then(snap => { if (snap.exists() && input) input.value = snap.val(); })
    .catch(() => {});

  document.getElementById("serahTerimaSaveBtn").onclick = () => {
    const isi = input?.value.trim();
    if (!isi) { showToast("⚠️ Catatan tidak boleh kosong!"); return; }
    const btn = document.getElementById("serahTerimaSaveBtn");
    btn.disabled = true; btn.textContent = "Menyimpan...";
    window.firebaseSet(window.firebaseRef(window.db, "serahTerima/" + dateKey + "/shift" + shift), isi)
      .then(() => {
        showToast("✅ Serah Terima Shift " + shift + " disimpan!");
        modal?.classList.remove("active");
        loadSerahTerima();
        btn.disabled = false; btn.textContent = "Simpan";
      });
  };

  document.getElementById("serahTerimaCloseBtn").onclick = () => modal?.classList.remove("active");
}

async function openHistoryModal() {
  if (!window.db) return;
  const modal = document.getElementById("historyModal");
  const content = document.getElementById("historyContent");
  if (content) content.innerHTML = '<div class="loading-pulse">Memuat history...</div>';
  if (modal) modal.classList.add("active");

  try {
    const snapshot = await window.firebaseGet(window.firebaseRef(window.db, "serahTerima"));
    if (!snapshot.exists()) {
      content.innerHTML = "<p style='text-align:center;opacity:0.6;padding:20px'>Belum ada history serah terima.</p>";
    } else {
      const data = snapshot.val();
      let html = "";
      Object.keys(data).sort().slice(-7).reverse().forEach(date => {
        const d = data[date];
        html += `<div class="history-card">
          <div class="history-date"><i class="fas fa-calendar-day"></i> ${date}</div>
          <div class="history-shifts">
            <div class="history-shift shift1-label"><span class="shift-dot s1"></span>SHIFT 1: <span>${d.shift1 || "—"}</span></div>
            <div class="history-shift shift2-label"><span class="shift-dot s2"></span>SHIFT 2: <span>${d.shift2 || "—"}</span></div>
            <div class="history-shift shift3-label"><span class="shift-dot s3"></span>SHIFT 3: <span>${d.shift3 || "—"}</span></div>
          </div>
        </div>`;
      });
      if (content) content.innerHTML = html;
    }
  } catch(e) {
    if (content) content.innerHTML = "<p style='color:red;padding:20px'>Gagal memuat history.</p>";
  }

  document.getElementById("historyCloseBtn").onclick = () => modal?.classList.remove("active");
}

// ================= TOAST =================
const TOAST_ICONS = {"✅":"fa-check-circle","❌":"fa-times-circle","⚠":"fa-exclamation-triangle","💾":"fa-save","📊":"fa-file-excel","🗑":"fa-trash","📋":"fa-clipboard-check","🔔":"fa-bell"};
function showToast(message, type = "info", duration = 3000) {
  const existing = document.getElementById("toastNotif");
  if (existing) existing.remove();
  message = String(message);
  let icon = type === "success" ? "fa-check-circle" : type === "error" ? "fa-times-circle" : "fa-info-circle";
  const first = message.split(" ")[0];
  const key = first.replace(/\uFE0F/g, "");
  if (TOAST_ICONS[key]) { icon = TOAST_ICONS[key]; message = message.slice(first.length).trim(); }
  const toast = document.createElement("div");
  toast.id = "toastNotif";
  toast.className = `toast-notif toast-${type}`;
  toast.innerHTML = `<span class="toast-icon"><i class="fas ${icon}"></i></span><span></span>`;
  toast.lastChild.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.classList.add("show"), 10);
  setTimeout(() => { toast.classList.remove("show"); setTimeout(() => toast.remove(), 400); }, duration);
}

// ================= CHAT — ENHANCED =================
function initChat() {
  if (!window.db) return;
  // Get or prompt for username
  currentUserName = localStorage.getItem("chatNama");
  loadChatMessages();
  if (chatPollingInterval) clearInterval(chatPollingInterval);
  chatPollingInterval = setInterval(() => {
    if (document.hidden) return;
    // chat tertutup: cek tiap 30 dtk saja; chat terbuka: tiap ~5 dtk
    if (!chatOpen && Date.now() - (window.__lastChatPoll || 0) < 30000) return;
    loadChatMessages();
  }, 5000);
}

async function loadChatMessages() {
  if (!window.db) return;
  window.__lastChatPoll = Date.now();
  try {
    const snapshot = await window.firebaseGet(window.firebaseRef(window.db, "chatGlobal"));
    const container = document.getElementById("chatMessages");
    if (!container) return;
    if (!snapshot.exists()) {
      container.innerHTML = '<div class="chat-empty"><i class="fas fa-comments"></i><p>Belum ada pesan. Mulai percakapan!</p></div>';
      return;
    }

    const data = snapshot.val();
    const keys = Object.keys(data).sort();
    const last100 = keys.slice(-100);

    // Check new messages
    if (last100.length > chatLastCount && chatLastCount > 0) {
      if (!chatOpen) {
        unreadMessages = last100.length - chatLastCount;
        updateChatBadge(unreadMessages);
        // Play notification sound
        playNotifSound();
        // OS-style popup notification (mirip notif WhatsApp Web)
        if (window.showOSNotification) {
          const newKeys = last100.slice(-unreadMessages);
          const lines = newKeys.map(k => {
            const m = data[k];
            return `<b>${escapeHtml(m.nama)}</b>: ${escapeHtml(m.pesan).substring(0, 60)}`;
          });
          window.showOSNotification({
            kind: "chat",
            title: "Team Operasional",
            lines: lines,
            onClick: () => toggleChat()
          });
        }
      }
    }
    chatLastCount = last100.length;

    const myName = currentUserName || "User";
    const wasAtBottom = container.scrollHeight - container.clientHeight <= container.scrollTop + 60;

    let html = "";
    let lastDate = "";
    let lastSender = "";

    last100.forEach((key, idx) => {
      const msg = data[key];
      const msgDate = new Date(msg.waktu).toLocaleDateString("id-ID");
      const waktu = new Date(msg.waktu).toLocaleTimeString("id-ID", { hour:"2-digit", minute:"2-digit" });
      const isMe = msg.nama === myName;
      const isSame = lastSender === msg.nama && !isMe;

      // Date separator
      if (msgDate !== lastDate) {
        html += `<div class="chat-date-sep"><span>${msgDate === new Date().toLocaleDateString("id-ID") ? "Hari Ini" : msgDate}</span></div>`;
        lastDate = msgDate;
        lastSender = "";
      }

      // Reply preview
      let replyHtml = "";
      if (msg.replyTo) {
        replyHtml = `<div class="chat-reply-preview"><span class="reply-name">${escapeHtml(msg.replyTo.nama)}</span><span class="reply-text">${escapeHtml(msg.replyTo.pesan.substring(0, 60))}</span></div>`;
      }

      // Avatar
      const avatarHtml = !isMe ? `<div class="chat-avatar">${getInitials(msg.nama)}</div>` : "";

      html += `<div class="chat-bubble-wrap ${isMe ? "me" : "other"} ${isSame && !isMe ? "same-sender" : ""}">
        ${!isMe && !isSame ? avatarHtml : (isMe ? "" : '<div class="chat-avatar-placeholder"></div>')}
        <div class="chat-bubble" data-id="${key}" oncontextmenu="showMsgMenu(event,'${key}','${escapeHtml(msg.nama)}','${escapeHtml(msg.pesan)}')">
          ${!isMe && !isSame ? `<div class="chat-sender">${escapeHtml(msg.nama)}</div>` : ""}
          ${replyHtml}
          <div class="chat-text">${formatChatText(escapeHtml(msg.pesan))}</div>
          <div class="chat-meta">
            <span class="chat-time">${waktu}</span>
            ${isMe ? '<span class="chat-status"><i class="fas fa-check-double"></i></span>' : ""}
          </div>
        </div>
      </div>`;
      lastSender = msg.nama;
    });

    container.innerHTML = html;
    if (chatOpen && wasAtBottom) scrollChatToBottom(true);
    if (chatOpen) unreadMessages = 0;
  } catch(e) {
    console.error("Chat load error:", e);
  }
}

async function sendChatMessage() {
  const input = document.getElementById("chatInput");
  const pesan = input?.value.trim();
  if (!pesan) return;

  // Ensure username
  if (!currentUserName) {
    currentUserName = prompt("Masukkan nama Anda untuk chat:") || "Anonim";
    localStorage.setItem("chatNama", currentUserName);
  }

  const btn = document.getElementById("chatSendBtn");
  if (btn) { btn.disabled = true; }

  const msgData = {
    nama: currentUserName,
    pesan: pesan,
    waktu: Date.now()
  };

  if (replyTo) {
    msgData.replyTo = { nama: replyTo.nama, pesan: replyTo.pesan };
    replyTo = null;
    const rp = document.getElementById("replyPreview");
    if (rp) rp.style.display = "none";
  }

  const msgId = "msg_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5);
  try {
    await window.firebaseSet(window.firebaseRef(window.db, "chatGlobal/" + msgId), msgData);
    if (input) input.value = "";
    await loadChatMessages();
    scrollChatToBottom(true);
  } catch(e) {
    showToast("❌ Gagal mengirim pesan");
  }
  if (btn) { btn.disabled = false; }
}

function showMsgMenu(e, id, nama, pesan) {
  e.preventDefault();
  const existing = document.getElementById("msgContextMenu");
  if (existing) existing.remove();
  const menu = document.createElement("div");
  menu.id = "msgContextMenu";
  menu.className = "msg-context-menu";
  menu.style.cssText = `left:${Math.min(e.clientX, window.innerWidth - 160)}px;top:${Math.min(e.clientY, window.innerHeight - 120)}px;`;
  menu.innerHTML = `
    <div class="ctx-item" onclick="setReplyTo('${escapeHtml(nama)}','${escapeHtml(pesan)}')"><i class="fas fa-reply"></i> Balas</div>
    <div class="ctx-item" onclick="copyToClipboard('${escapeHtml(pesan)}')"><i class="fas fa-copy"></i> Salin</div>
    ${(nama === currentUserName || isAdmin) ? `<div class="ctx-item danger" onclick="deleteMessage('${id}')"><i class="fas fa-trash"></i> Hapus</div>` : ""}
  `;
  document.body.appendChild(menu);
  setTimeout(() => document.addEventListener("click", () => menu.remove(), { once: true }), 100);
}

function setReplyTo(nama, pesan) {
  replyTo = { nama, pesan };
  const box = document.getElementById("replyPreview");
  const nameEl = document.getElementById("replyName");
  const textEl = document.getElementById("replyText");
  if (nameEl) nameEl.textContent = nama;
  if (textEl) textEl.textContent = pesan.substring(0, 80);
  if (box) box.style.display = "flex";
  document.getElementById("chatInput")?.focus();
}

async function deleteMessage(id) {
  if (!confirm("Hapus pesan ini?")) return;
  try {
    const { getDatabase, ref, remove } = window._firebaseDB || {};
    // Fallback: use firebaseSet with null
    await window.firebaseSet(window.firebaseRef(window.db, "chatGlobal/" + id), null);
    await loadChatMessages();
    showToast("🗑️ Pesan dihapus");
  } catch(e) {
    showToast("❌ Gagal menghapus pesan");
  }
}

function copyToClipboard(text) {
  navigator.clipboard?.writeText(text).then(() => showToast("📋 Disalin!")).catch(() => showToast("❌ Gagal menyalin"));
}

function handleTypingIndicator() {
  if (!window.db || !currentUserName) return;
  clearTimeout(typingTimeout);
  window.firebaseSet(window.firebaseRef(window.db, "typing/" + currentUserName), Date.now());
  typingTimeout = setTimeout(() => {
    window.firebaseSet(window.firebaseRef(window.db, "typing/" + currentUserName), null);
  }, 2500);
}

function toggleChat() {
  chatOpen ? closeChat() : openChat();
}

function openChat() {
  chatOpen = true;
  document.getElementById("chatPanel")?.classList.add("open");
  document.getElementById("chatBadge").style.display = "none";
  unreadMessages = 0;
  updateChatBadge(0);
  setTimeout(() => scrollChatToBottom(true), 100);
  document.getElementById("chatInput")?.focus();
}

function closeChat() {
  chatOpen = false;
  document.getElementById("chatPanel")?.classList.remove("open");
}

function updateChatBadge(count) {
  const badge = document.getElementById("chatBadge");
  if (!badge) return;
  if (count > 0) {
    badge.style.display = "flex";
    badge.textContent = count > 99 ? "99+" : count;
    badge.classList.add("pulse");
  } else {
    badge.style.display = "none";
    badge.classList.remove("pulse");
  }
}

function scrollChatToBottom(smooth = false) {
  const c = document.getElementById("chatMessages");
  if (c) c.scrollTo({ top: c.scrollHeight, behavior: smooth ? "smooth" : "auto" });
}

function playNotifSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.value = 800;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.3);
  } catch(e) {}
}

// Emoji picker (simple)
const EMOJIS = window.__NOEMOJI ? [":)",":D",";)",":(","<3","(y)","OK","Siap","Oke","Mantap","Sip","Makasih"] : ["😀","😂","🙏","👍","👎","❤️","🔥","✅","❌","⚠️","📦","🚛","🧹","💪","🎉","👏","😎","🤔","💡","📝"];
function toggleEmojiPicker() {
  let picker = document.getElementById("emojiPicker");
  if (picker) { picker.remove(); return; }
  picker = document.createElement("div");
  picker.id = "emojiPicker";
  picker.className = "emoji-picker";
  EMOJIS.forEach(em => {
    const btn = document.createElement("button");
    btn.className = "emoji-btn";
    btn.textContent = em;
    btn.onclick = () => {
      const inp = document.getElementById("chatInput");
      if (inp) inp.value += em;
      picker.remove();
      inp?.focus();
    };
    picker.appendChild(btn);
  });
  document.getElementById("chatInputWrap")?.appendChild(picker);
  setTimeout(() => document.addEventListener("click", e => {
    if (!picker.contains(e.target) && e.target.id !== "emojiBtn") picker.remove();
  }, { once: true }), 100);
}

function getInitials(name) {
  return name.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();
}

function formatChatText(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/_(.*?)_/g, "<em>$1</em>")
    .replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
}

function escapeHtml(text) {
  if (!text) return "";
  return String(text).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}

// ================= PRESENCE / ONLINE =================
function initPresence() {
  if (!window.db || !currentUserName) return;
  const key = currentUserName || "guest_" + Math.random().toString(36).substr(2, 5);
  window.firebaseSet(window.firebaseRef(window.db, "presence/" + key), { online: true, ts: Date.now() });
  window.addEventListener("beforeunload", () => {
    window.firebaseSet(window.firebaseRef(window.db, "presence/" + key), null);
  });
}

function initOnlineIndicator() {
  const el = document.getElementById("onlineCount");
  if (!el) return;
  const update = () => {
    if (window.db) {
      window.firebaseGet(window.firebaseRef(window.db, "presence"))
        .then(snap => {
          if (snap.exists()) {
            const now = Date.now();
            const active = Object.values(snap.val()).filter(v => v.ts && (now - v.ts) < 120000).length;
            el.textContent = Math.max(1, active);
          } else el.textContent = 1;
        }).catch(() => { el.textContent = 1; });
    }
  };
  update();
  setInterval(() => { if (!document.hidden) update(); }, 30000);
}

// ================= KEGIATAN =================
async function loadKegiatan() {
  if (!window.db) return;
  try {
    const snapshot = await window.firebaseGet(window.firebaseRef(window.db, "kegiatan"));
    let data = snapshot.exists() ? snapshot.val() : null;
    if (!data) {
      data = {};
      kegiatanDefault.forEach((k, i) => { data["k_" + i] = { nama: k.nama, tugas: k.tugas }; });
    }
    Object.keys(data).forEach(k => {
      const v = data[k], dflt = v && kegiatanDefault.find(x => x.nama === v.nama);
      if (dflt && String(v.tugas).trim() === kegiatanLegacy[v.nama]) data[k] = { nama: v.nama, tugas: dflt.tugas };
    });
    // Pastikan semua admin terdaftar (mis. admin baru yang belum ada di database)
    const have = Object.values(data).map(v => v && v.nama);
    kegiatanDefault.forEach((k, i) => {
      if (have.indexOf(k.nama) === -1) {
        let key = "k_" + i; while (data[key]) key += "x";
        data[key] = { nama: k.nama, tugas: k.tugas };
      }
    });
    renderKegiatan(data);
  } catch(e) { renderKegiatan(null); }
}

function renderKegiatan(data) {
  const container = document.getElementById("kegiatanList");
  if (!container) return;
  const items = data ? Object.values(data) : kegiatanDefault;
  container.innerHTML = items.map((item, idx) => {
    const initials = getInitials(item.nama);
    return `<div class="kegiatan-card" id="kCard_${idx}">
      <div class="kegiatan-header">
        <div class="kegiatan-avatar">${initials}</div>
        <span class="kegiatan-nama">${item.nama}</span>
        ${isAdmin ? `<button class="kegiatan-edit-btn" onclick="editKegiatan(${idx},'${item.nama}',\`${item.tugas.replace(/`/g,"'")}\`)"><i class="fas fa-pen"></i> Edit</button>` : ""}
      </div>
      <div class="kegiatan-tugas kg-chips">${String(item.tugas).split(",").map(t => t.trim()).filter(Boolean).map(t => `<span class="kg-chip">${t}</span>`).join("")}</div>
    </div>`;
  }).join("");
}

function editKegiatan(idx, nama, tugasLama) {
  const modal = document.getElementById("editKegiatanModal");
  const input = document.getElementById("editKegiatanInput");
  const label = document.getElementById("editKegiatanLabel");
  if (label) label.textContent = "Edit tugas: " + nama;
  if (input) input.value = tugasLama;
  if (modal) modal.classList.add("active");

  document.getElementById("editKegiatanSaveBtn").onclick = () => {
    const baru = input?.value.trim();
    if (!baru) { showToast("⚠️ Tugas tidak boleh kosong"); return; }
    window.firebaseSet(window.firebaseRef(window.db, "kegiatan/k_" + idx), { nama, tugas: baru })
      .then(() => { showToast("✅ Tugas berhasil diupdate!"); modal?.classList.remove("active"); loadKegiatan(); })
      .catch(e => showToast("❌ Gagal: " + e.message));
  };
  document.getElementById("editKegiatanCloseBtn").onclick = () => modal?.classList.remove("active");
}

// ================= SCHEDULE FEATURES =================
function updateQuickNavLabel(week) {
  const el = document.getElementById("quickNavLabel");
  if (el) el.textContent = "WEEK " + week;
}

function updateWeekProgress(week) {
  const pct = Math.min(100, Math.round(((week - 6) / 46) * 100));
  const fill = document.getElementById("weekProgressFill");
  const text = document.getElementById("weekProgressText");
  if (fill) fill.style.width = pct + "%";
  if (text) text.textContent = `WEEK ${week} / 52 (${pct}%)`;
}

function updateStatsAfterRender() {
  const cells = document.querySelectorAll("#scheduleTable td[data-shift]");
  const counts = { P:0, S:0, M:0, OFF:0, C:0 };
  cells.forEach(c => { if (counts[c.dataset.shift] !== undefined) counts[c.dataset.shift]++; });
  const ids = { P:"statP", S:"statS", M:"statM", OFF:"statOFF" };
  Object.entries(ids).forEach(([key, id]) => {
    const el = document.getElementById(id);
    if (el) {
      el.textContent = counts[key];
      el.style.transform = "scale(1.3)";
      setTimeout(() => { el.style.transform = ""; el.style.transition = "transform 0.3s"; }, 200);
    }
  });
}

function highlightTodayColumn(weekNumber) {
  const today = new Date();
  const monday = new Date(START_DATE);
  monday.setDate(START_DATE.getDate() + (weekNumber - START_WEEK) * 7);
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    if (d.toDateString() === today.toDateString()) {
      document.querySelectorAll("#scheduleTable tr").forEach(row => {
        const cell = row.cells[3 + i];
        if (cell) cell.classList.add("today-col");
      });
      break;
    }
  }
}

function addShiftTooltips() {
  document.querySelectorAll("#scheduleTable td[data-shift]").forEach(cell => {
    const h = SHIFT_HINTS[cell.dataset.shift];
    if (h) cell.setAttribute("data-hint", h);
  });
}

// ================= SCROLL TO SECTION (mobile nav) =================
function scrollToSection(id) {
  const el = id === "header" ? document.querySelector("header") : document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  document.querySelectorAll(".mobile-nav-item").forEach(b => b.classList.remove("active"));
  const map = { header: 0, scheduleSection: 1, kegiatanSection: 2 };
  if (map[id] !== undefined) document.querySelectorAll(".mobile-nav-item")[map[id]]?.classList.add("active");
}

