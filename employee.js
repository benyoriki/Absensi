/* ==========================================================================
   DIGITAL PRG ATTENDANCE — EMPLOYEE DASHBOARD LOGIC
   ========================================================================== */
(function () {
  "use strict";

  // Bug fix (anti-duplikasi): sejumlah tool preview/live-reload (mis. saat
  // menguji lewat editor kode di HP) kadang menyuntikkan ulang skrip ini ke
  // halaman yang sama tanpa memuat ulang dokumen sepenuhnya. Jika ini
  // terjadi, IIFE di bawah bisa berjalan dua kali dan mendaftarkan dua set
  // listener + dua GeoMonitor independen — salah satu gejalanya adalah
  // modal/alarm yang tampak "nyangkut" atau muncul kembali dengan data lama.
  // Penjaga ini memastikan logika dashboard karyawan hanya diinisialisasi
  // sekali per halaman.
  if (window.__rakabuEmployeeInitialized) return;
  window.__rakabuEmployeeInitialized = true;

  // Pastikan semua skrip pustaka (config.store.js/modal.geo.js) benar-
  // benar berhasil dimuat SEBELUM kode di bawah memakainya. Kalau tidak,
  // tampilkan pesan yang jelas di layar (lihat ui-common.js) alih-alih
  // membiarkan seluruh dashboard "mati total" tanpa penjelasan.
  if (!assertDependenciesLoaded(["Store", "CONFIG", "Modal", "createGeoMonitor", "createZoneMonitor", "distanceToOffice", "ChatUI"])) return;

  const user = Store.currentUser();
  if (!user || user.role !== "employee") {
    window.location.replace("index.html");
    return;
  }

  const el = {};

  // GeoMonitor: HANYA untuk menampilkan jarak/akurasi GPS di kartu lokasi
  // (aktif sejak dashboard dibuka, membantu karyawan tahu apakah sudah
  // cukup dekat untuk absen). Ini TIDAK memicu notifikasi apa pun.
  const monitor = createGeoMonitor({
    onUpdate: onGeoUpdate,
    onError: (msg) => { setLocationNote(msg); showGpsError(); }
  });

  // GPS gagal/ditolak: JANGAN tampil "valid". Tampilkan status error yang jelas.
  function showGpsError() {
    if (el.gpsStateTitle) { el.gpsStateTitle.textContent = "GPS tidak tersedia"; el.gpsStateTitle.setAttribute("data-state", "bad"); }
    if (el.locationStatusPill && !zoneActive) {
      el.locationStatusPill.textContent = "GPS tidak tersedia";
      el.locationStatusPill.className = "pill pill--danger";
    }
  }
  function refreshGps() {
    monitor.stop();
    if (el.gpsStateTitle) { el.gpsStateTitle.textContent = "Sedang mendapatkan lokasi…"; el.gpsStateTitle.removeAttribute("data-state"); }
    if (el.locationStatusPill && !zoneActive) { el.locationStatusPill.textContent = "Memeriksa…"; el.locationStatusPill.className = "pill pill--neutral"; }
    el.statDistance.textContent = "— m"; el.statAccuracy.textContent = "±— m";
    monitor.start();
  }

  // ZoneMonitor: fitur "keluar area kerja" — lihat geo.js. HANYA
  // dijalankan setelah absen masuk (lihat finalizeAttendance & resume di
  // bawah) dan HARUS dihentikan setelah absen pulang / logout / sesi
  // berakhir. Tidak pernah dijalankan sejak halaman login/dashboard dibuka.
  let zoneActive = false;
  // Menyimpan id event zona yang sedang menunggu diisi alasannya oleh
  // karyawan (lihat openZoneReasonPrompt / bindEvents untuk tombol
  // kirim/lewati). null = tidak ada modal alasan yang perlu ditampilkan.
  let pendingReasonEventId = null;
  const zoneMonitor = createZoneMonitor({
    onEnterOutside() { updateZonePill("outside"); },
    onReturnSafe() { updateZonePill("inside"); },
    onOutsideLimitReached(meta) {
      const evt = Store.createLocationEvent(user.id, meta);
      updateZonePill("limit-reached");
      showToast(`Anda berada di luar area kerja selama ${CONFIG.OUTSIDE_AREA_MINUTES} menit. Admin telah diberi tahu.`, "warning");
      notifyBrowser("⚠️ Peringatan Lokasi", `Anda berada di luar area kerja selama ${CONFIG.OUTSIDE_AREA_MINUTES} menit.`);
      // ALARM: bunyi beep + getar (lihat playZoneAlarm di geo.js) supaya
      // peringatan benar-benar terdengar/terasa, bukan cuma teks diam-diam.
      playZoneAlarm();
      // Minta karyawan mengisi alasan keluar area — pesan ini akan dikirim
      // ke Dashboard Admin (lihat Store.setLocationEventReason).
      openZoneReasonPrompt(evt.id);
      return evt;
    },
    onReturnAfterEvent(meta) {
      Store.resolveLocationEvent(meta.id, meta);
      updateZonePill("inside");
      showToast("Anda telah kembali ke area kerja.", "success");
    },
    onError(msg) { setLocationNote(msg); }
  });

  function openZoneReasonPrompt(eventId) {
    if (!el.zoneReasonModal) return;
    pendingReasonEventId = eventId;
    if (el.zoneReasonInput) el.zoneReasonInput.value = "";
    if (el.zoneReasonError) el.zoneReasonError.hidden = true;
    Modal.show("zone-reason-modal");
  }

  function submitZoneReason(reasonText) {
    if (!pendingReasonEventId) { Modal.hide("zone-reason-modal"); return; }
    Store.setLocationEventReason(pendingReasonEventId, reasonText);
    pendingReasonEventId = null;
    Modal.hide("zone-reason-modal");
    showToast("Alasan terkirim ke admin.", "success");
  }

  function startZoneMonitoring() {
    if (zoneActive) return;
    zoneActive = true;
    zoneMonitor.start();
  }
  function stopZoneMonitoring() {
    zoneActive = false;
    zoneMonitor.stop();
    updateZonePill("off");
  }
  function updateZonePill(state) {
    if (!el.locationStatusPill) return;
    if (!zoneActive) return; // biarkan onGeoUpdate yang mengatur pill sebelum absen masuk
    const map = {
      inside: ["Dalam area kerja", "pill--success"],
      outside: ["Di luar area — sedang dihitung", "pill--warning"],
      "limit-reached": [`Peringatan: luar area ${CONFIG.OUTSIDE_AREA_MINUTES} menit`, "pill--danger"],
      off: ["Monitoring berhenti", "pill--neutral"]
    };
    const [text, cls] = map[state] || map.off;
    el.locationStatusPill.textContent = text;
    el.locationStatusPill.className = "pill " + cls;
  }

  document.addEventListener("DOMContentLoaded", () => {
    try {
      initEmployeeDashboard();
    } catch (err) {
      // Bug fix: sebelumnya, kalau ADA SATU SAJA error tak terduga di sini
      // (mis. elemen DOM yang belum sempat ter-render, data lama yang
      // rusak, dsb.), seluruh proses inisialisasi berhenti diam-diam —
      // tombol Absen Masuk/Pulang, menu navigasi, dan lainnya jadi terlihat
      // "mati total" tanpa penjelasan apa pun bagi pengguna. Sekarang
      // errornya ditampilkan jelas (lihat showFatalErrorBanner di
      // ui-common.js) sehingga masalahnya bisa segera diketahui.
      showFatalErrorBanner(err && err.message ? err.message : String(err));
    }
  });

  function initEmployeeDashboard() {
    cacheDom();
    // Bug fix: paksa semua modal ke kondisi tertutup saat halaman baru
    // dimuat lewat Modal.hideAll() (lihat modal.js) — jaring pengaman
    // terhadap kondisi DOM/form yang terwariskan secara tidak sengaja
    // (mis. bfcache browser, atau preview yang tidak benar-benar memuat
    // ulang dokumen).
    Modal.hideAll();

    bindNav();
    bindEvents();
    renderStaticInfo();
    renderDashboardBaseline();
    renderRiwayat("week");
    renderJadwal();
    renderCutiPage();
    renderLemburPage();
    renderProfil();
    renderNotifications();
    updateNotifBadge();
    initClock();
    requestNotificationPermission();
    monitor.start();
    ChatUI.init(user);

    // Bug fix (refresh setelah absen masuk): jika karyawan me-refresh
    // halaman setelah absen masuk tapi belum absen pulang, monitoring
    // zona harus DILANJUTKAN (bukan hilang begitu saja karena watchPosition
    // sebelumnya berhenti saat halaman ditutup/di-refresh).
    const todayRecord = Store.getTodayRecord(user.id);
    if (todayRecord && todayRecord.checkIn && !todayRecord.checkOut) {
      startZoneMonitoring();
      // Kalau ada event keluar-area yang masih aktif DAN belum diisi
      // alasannya (mis. karyawan me-refresh halaman sebelum sempat
      // mengisi/melewati modal alasan), tampilkan lagi modalnya — supaya
      // me-refresh halaman bukan cara untuk menghindari mengisi alasan.
      const activeEvt = Store.activeZoneEventFor(user.id);
      if (activeEvt && !activeEvt.reason) {
        openZoneReasonPrompt(activeEvt.id);
      }
    }

    route(location.hash.replace("#", "") || "dashboard");
  }

  // Monitoring HARUS berhenti jika halaman ditutup/berpindah — watchPosition
  // browser sudah otomatis berhenti, tapi kita bersihkan state secara
  // eksplisit untuk kebersihan (tidak ada efek pada data tersimpan).
  window.addEventListener("pagehide", () => { zoneMonitor.stop(); monitor.stop(); });

  function cacheDom() {
    [
      "greeting","today-date-label","attendance-status-badge","hero-checkin","hero-checkout",
      "location-status-pill","radar-dot","radar-limit-label","stat-distance","stat-accuracy","stat-updated",
      "progress-fill","progress-caption","location-permission-note","open-maps-btn",
      "check-in-btn","check-out-btn","check-in-sub","check-out-sub",
      "today-schedule","today-shift-name","leave-remaining","leave-used","leave-quota",
      "riwayat-list","jadwal-list",
      "cuti-remaining","cuti-quota","cuti-used","leave-form","leave-type","leave-start","leave-end","leave-reason","leave-form-error","leave-history-list",
      "overtime-form","ot-date","ot-start","ot-end","ot-task","ot-reason","ot-form-error","overtime-history-list",
      "profile-avatar","profile-name","profile-position","profile-id","profile-department","profile-email","profile-phone","profile-status","profile-join",
      "profile-photo-btn","profile-photo-input","profile-id-badge",
      "profile-form","profile-phone-input","profile-email-input","profile-degree-input","logout-btn",
      "notif-list","mark-all-read-btn","notif-btn","notif-dot","avatar-btn",
      "attendance-modal","attendance-modal-body","attendance-modal-close",
      "success-modal","success-name","success-time","success-distance","success-close-btn",
      "zone-reason-modal","zone-reason-input","zone-reason-error","zone-reason-skip-btn","zone-reason-submit-btn",
      "more-btn","more-modal","more-close-btn","more-logout-btn","sidebar-logout",
      "gps-refresh-btn","gps-state-title","office-info","welcome-sub","stat-radius",
      "sum-hadir","sum-terlambat","sum-tidak-hadir","sum-cuti","summary-month"
    ].forEach((id) => { el[toCamel(id)] = document.getElementById(id); });
  }
  function toCamel(id) { return id.replace(/-([a-z])/g, (_, c) => c.toUpperCase()); }

  /* ------------------------------------------------------------------ */
  /* NAVIGATION                                                          */
  /* ------------------------------------------------------------------ */
  function bindNav() {
    document.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => { route(btn.dataset.nav); closeMore(); });
    });
    el.moreBtn.addEventListener("click", () => { Modal.show("more-modal"); });
    el.moreCloseBtn.addEventListener("click", closeMore);
    function closeMore() { Modal.hide("more-modal"); }
  }

  // "Absensi" (sidebar) dan "Absen" (bottom-nav) sama-sama menuju halaman
  // dashboard — tidak ada section data-page="absensi" tersendiri, karena
  // absen memang dilakukan dari kartu di Dashboard. "dashboard" tetap jadi
  // nama section yang sesungguhnya ditampilkan.
  const PAGE_ALIASES = { absensi: "dashboard" };
  function route(page) {
    const valid = ["dashboard","riwayat","jadwal","cuti","lembur","chat","profil","notifikasi"];
    let requestedPage = page; // kunci literal seperti yang diklik ("absensi" atau "dashboard")
    let resolvedPage = PAGE_ALIASES[page] || page; // section konten yang benar-benar ditampilkan
    if (!valid.includes(resolvedPage)) { resolvedPage = "dashboard"; requestedPage = "dashboard"; }
    document.querySelectorAll("[data-page]").forEach((sec) => { sec.hidden = sec.dataset.page !== resolvedPage; });
    document.querySelectorAll("[data-nav]").forEach((btn) => {
      // Bug fix: dulu status "aktif" dicocokkan lewat halaman HASIL alias,
      // jadi begitu alias "absensi" -> "dashboard" diterapkan, SEMUA tombol
      // yang menuju dashboard (baik "Home" maupun "Absen") ikut menyala
      // bersamaan meski yang diklik cuma salah satunya. Sekarang dicocokkan
      // ke kunci literal yang benar-benar diklik/dituju, supaya "Home" dan
      // "Absen" — walau dua-duanya membuka konten dashboard yang sama —
      // tetap saling eksklusif secara visual sesuai yang diklik pengguna.
      btn.classList.toggle("is-active", btn.dataset.nav === requestedPage);
    });
    if (resolvedPage === "notifikasi") { Store.markAllRead(user.id); renderNotifications(); updateNotifBadge(); }
    if (resolvedPage === "riwayat") renderRiwayat("week");
    if (resolvedPage === "cuti") renderCutiPage();
    if (resolvedPage === "lembur") renderLemburPage();
    if (resolvedPage === "chat") ChatUI.onOpen();
    location.hash = requestedPage;
  }
  window.addEventListener("hashchange", () => route(location.hash.replace("#", "")));

  /* ------------------------------------------------------------------ */
  /* EVENTS                                                              */
  /* ------------------------------------------------------------------ */
  function bindEvents() {
    if (el.gpsRefreshBtn) el.gpsRefreshBtn.addEventListener("click", refreshGps);
    el.openMapsBtn.addEventListener("click", () => window.open(CONFIG.OFFICE_MAPS_URL, "_blank", "noopener"));
    el.checkInBtn.addEventListener("click", () => runAttendanceFlow("check-in"));
    el.checkOutBtn.addEventListener("click", () => runAttendanceFlow("check-out"));
    el.attendanceModalClose.addEventListener("click", () => Modal.hide("attendance-modal"));
    el.successCloseBtn.addEventListener("click", () => Modal.hide("success-modal"));

    el.logoutBtn.addEventListener("click", doLogout);
    el.sidebarLogout.addEventListener("click", doLogout);
    el.moreLogoutBtn.addEventListener("click", doLogout);

    document.querySelectorAll('[data-range]').forEach((chip) => {
      chip.addEventListener("click", () => {
        document.querySelectorAll('[data-range]').forEach((c) => c.classList.remove("is-active"));
        chip.classList.add("is-active");
        renderRiwayat(chip.dataset.range);
      });
    });

    el.leaveForm.addEventListener("submit", onSubmitLeave);
    el.overtimeForm.addEventListener("submit", onSubmitOvertime);
    el.profileForm.addEventListener("submit", onSubmitProfile);
    if (el.profilePhotoBtn) el.profilePhotoBtn.addEventListener("click", () => el.profilePhotoInput.click());
    if (el.profilePhotoInput) el.profilePhotoInput.addEventListener("change", onPickProfilePhoto);
    el.markAllReadBtn.addEventListener("click", () => { Store.markAllRead(user.id); renderNotifications(); updateNotifBadge(); });

    // Modal alasan keluar zona kerja (lihat openZoneReasonPrompt/submitZoneReason).
    if (el.zoneReasonSubmitBtn) {
      el.zoneReasonSubmitBtn.addEventListener("click", () => {
        const val = (el.zoneReasonInput && el.zoneReasonInput.value || "").trim();
        if (!val) {
          if (el.zoneReasonError) el.zoneReasonError.hidden = false;
          return;
        }
        if (el.zoneReasonError) el.zoneReasonError.hidden = true;
        submitZoneReason(val);
      });
    }
    if (el.zoneReasonSkipBtn) {
      el.zoneReasonSkipBtn.addEventListener("click", () => submitZoneReason(""));
    }
  }

  function doLogout() {
    // Bug fix: session HARUS benar-benar dihapus dan monitoring GPS zona
    // dihentikan sebelum karyawan diarahkan keluar — sebelumnya monitoring
    // bisa terus berjalan di latar belakang tab yang belum benar-benar
    // ditutup.
    stopZoneMonitoring();
    monitor.stop();
    Store.logout();
    window.location.replace("index.html");
  }

  /* ------------------------------------------------------------------ */
  /* STATIC INFO / CLOCK                                                 */
  /* ------------------------------------------------------------------ */
  function renderStaticInfo() {
    updateGreeting();
    if (el.welcomeSub) {
      const fresh0 = Store.findUserById(user.id) || user;
      el.welcomeSub.textContent = [fresh0.position, fresh0.department].filter(Boolean).join(" · ") || "Karyawan";
    }
    if (el.statRadius) el.statRadius.textContent = CONFIG.ATTENDANCE_RADIUS + " m";
    if (el.officeInfo) el.officeInfo.textContent = "Titik absen: " + Number(CONFIG.OFFICE_LOCATION.latitude).toFixed(6) + ", " + Number(CONFIG.OFFICE_LOCATION.longitude).toFixed(6) + " (PT. Digital PRG)";
    el.avatarBtn.innerHTML = avatarMarkup(user); syncWelcomeAvatar(user);
    // Bug fix: label radius sebelumnya di-hardcode di HTML ("15m" / "15
    // meter"), jadi kalau CONFIG.ATTENDANCE_RADIUS diubah, teksnya jadi
    // salah/basi. Sekarang selalu diisi dari CONFIG saat halaman dimuat.
    if (el.radarLimitLabel) el.radarLimitLabel.textContent = CONFIG.ATTENDANCE_RADIUS + "m";
    if (el.progressCaption) {
      el.progressCaption.innerHTML = `Batas absensi: <strong>${CONFIG.ATTENDANCE_RADIUS} meter</strong> dari kantor (+ toleransi akurasi GPS hingga ${CONFIG.GPS_TOLERANCE_MAX} m). Area kerja: <strong>${CONFIG.OUTSIDE_AREA_RADIUS} meter</strong> (peringatan jika keluar &gt; ${CONFIG.OUTSIDE_AREA_MINUTES} menit).`;
    }
    // Jadwal hari ini sekarang diambil dari SHIFT yang ditautkan admin ke
    // akun karyawan (bukan lagi teks "08:00–17:00" yang di-hardcode di
    // HTML) — lihat Store.getEffectiveSchedule().
    if (el.todaySchedule) {
      const fresh = Store.findUserById(user.id) || user;
      const schedule = Store.getEffectiveSchedule(fresh);
      el.todaySchedule.textContent = schedule.isWorkday ? `${schedule.start} – ${schedule.end}` : "Libur hari ini";
      if (el.todayShiftName) el.todayShiftName.textContent = schedule.name;
    }
  }

  // Foto/inisial di kartu sapaan (mockup v41) mengikuti avatar header.
  function syncWelcomeAvatar(u) {
    const w = document.getElementById("welcome-avatar");
    if (w) w.innerHTML = avatarMarkup(u);
  }

  // Sapaan mengikuti jam lokal perangkat (pagi 04–10, siang 11–14, sore 15–17, malam sisanya).
  let lastGreeting = "";
  function updateGreeting() {
    const h = new Date().getHours();
    const part = h >= 4 && h < 11 ? "pagi" : h < 15 ? "siang" : h < 18 ? "sore" : "malam";
    const text = `Selamat ${part}, ${user.name.split(" ")[0]} 👋`;
    if (text !== lastGreeting && el.greeting) { el.greeting.textContent = text; lastGreeting = text; }
  }

  // Ringkasan bulan ini — SEMUA angka dari Store.getUserMonthSummary (bukan hardcode).
  function renderSummary() {
    if (!el.sumHadir) return;
    const sm = Store.getUserMonthSummary(user.id);
    el.sumHadir.textContent = sm.hadir;
    el.sumTerlambat.textContent = sm.terlambat;
    el.sumTidakHadir.textContent = sm.tidakHadir;
    el.sumCuti.textContent = sm.cuti;
    if (el.summaryMonth) el.summaryMonth.textContent = new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  }

  function initClock() {
    updateClock();
    setInterval(updateClock, 1000);
  }
  function updateClock() {
    const now = new Date();
    const clockTime = document.getElementById("clock-time");
    const clockDate = document.getElementById("clock-date");
    updateGreeting();
    if (clockTime) clockTime.textContent = now.toTimeString().slice(0, 8);
    const heroClock = document.getElementById("hero-clock");
    if (heroClock) heroClock.textContent = now.toTimeString().slice(0, 8);
    if (clockDate) clockDate.textContent = now.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
    el.todayDateLabel.textContent = now.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }

  /* ------------------------------------------------------------------ */
  /* DASHBOARD BASELINE (status hari ini, sisa cuti ringkas)             */
  /* ------------------------------------------------------------------ */
  function renderDashboardBaseline() {
    const record = Store.getTodayRecord(user.id);
    updateAttendanceStatusUI(record);
    const fresh = Store.findUserById(user.id);
    el.leaveRemaining.textContent = (fresh.leaveQuota - fresh.leaveUsed);
    el.leaveUsed.textContent = fresh.leaveUsed;
    el.leaveQuota.textContent = fresh.leaveQuota;
    renderSummary();
  }

  function updateAttendanceStatusUI(record) {
    const badge = el.attendanceStatusBadge;
    if (!record) {
      badge.textContent = "Belum Absen"; badge.className = "badge badge--neutral";
      el.checkInBtn.disabled = false; el.checkInSub.textContent = "Tekan untuk memulai";
      el.checkOutBtn.disabled = true; el.checkOutSub.textContent = "Absen masuk dahulu";
      el.heroCheckin.textContent = "—"; el.heroCheckout.textContent = "—";
      return;
    }
    el.heroCheckin.textContent = record.checkIn || "—";
    el.heroCheckout.textContent = record.checkOut || "—";
    if (record.checkOut) {
      badge.textContent = "Sudah Absen Pulang"; badge.className = "badge badge--info";
      el.checkInBtn.disabled = true; el.checkInSub.textContent = "Sudah absen hari ini";
      el.checkOutBtn.disabled = true; el.checkOutSub.textContent = "Sudah absen pulang";
    } else {
      badge.textContent = record.status === "terlambat" ? "Terlambat" : "Sudah Absen Masuk";
      badge.className = record.status === "terlambat" ? "badge badge--warning" : "badge badge--success";
      el.checkInBtn.disabled = true; el.checkInSub.textContent = "Sudah absen masuk pukul " + record.checkIn;
      el.checkOutBtn.disabled = false; el.checkOutSub.textContent = "Tekan untuk pulang";
    }
  }

  /* ------------------------------------------------------------------ */
  /* GEOLOCATION UI (radar, jarak) — dipakai untuk kartu lokasi & absen   */
  /* ------------------------------------------------------------------ */
  function onGeoUpdate(data) {
    el.statDistance.textContent = data.distance.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " m";
    el.statAccuracy.textContent = "±" + Math.round(data.accuracy) + " m";
    el.statUpdated.textContent = new Date().toTimeString().slice(0, 8);

    const ev = data.eval || evaluateLocation(data.distance, data.accuracy);
    const withinAttendance = ev.allowed;
    // Jika ZoneMonitor sedang aktif (sudah absen masuk), biarkan
    // updateZonePill() yang mengatur teks pill (status area kerja).
    // Sebelum absen masuk, pill menampilkan status radius absensi biasa.
    const accuracyPoor = ev.status === "poor-accuracy";
    // Teks status HANYA tampilan. Aturan absen tetap divalidasi di
    // renderAttendanceCheck (radius + akurasi) — tidak diubah.
    if (el.gpsStateTitle) {
      el.gpsStateTitle.textContent = accuracyPoor ? "Akurasi GPS kurang baik"
        : ev.status === "tolerance" ? "Lokasi valid — dalam toleransi GPS"
        : withinAttendance ? "Lokasi valid — Anda dalam radius absensi"
        : "Di luar radius absensi";
      el.gpsStateTitle.setAttribute("data-state", accuracyPoor ? "warn" : withinAttendance ? "ok" : "bad");
    }
    if (!zoneActive) {
      if (accuracyPoor) {
        el.locationStatusPill.textContent = "Akurasi kurang baik";
        el.locationStatusPill.className = "pill pill--warning";
      } else {
        el.locationStatusPill.textContent = ev.status === "tolerance" ? "Lokasi valid (toleransi)" : withinAttendance ? "Lokasi valid" : "Di luar Radius";
        el.locationStatusPill.className = "pill " + (withinAttendance ? "pill--success" : "pill--danger");
      }
    }

    setLocationNote(accuracyPoor
      ? "Akurasi lokasi terlalu rendah. Aktifkan GPS 'akurasi tinggi', keluar ke area terbuka, lalu coba lagi."
      : ev.status === "tolerance"
        ? `Anda ${data.distance.toFixed(0)} m dari titik kantor — masih diterima karena toleransi GPS +${ev.bonus.toFixed(0)} m (batas ${ev.effectiveRadius.toFixed(0)} m).`
        : "Akurasi lokasi bergantung pada perangkat, GPS, jaringan, dan kondisi lingkungan.");

    // Radar dot: peta jarak ke radius piksel radar, diskalakan mengikuti
    // ATTENDANCE_RADIUS x3 (bukan angka tetap) supaya tetap masuk akal
    // secara visual kalau radius dikonfigurasi ulang.
    const maxRadar = Math.max(CONFIG.ATTENDANCE_RADIUS * 3, 45), maxPx = 76;
    const clamped = Math.min(data.distance, maxRadar);
    const pixelDist = (clamped / maxRadar) * maxPx;
    const angle = (Date.now() / 1500) % (Math.PI * 2); // sudut berputar halus agar tidak statis di satu sisi
    const x = 86 + pixelDist * Math.cos(angle);
    const y = 86 + pixelDist * Math.sin(angle);
    el.radarDot.style.left = x + "px";
    el.radarDot.style.top = y + "px";
    el.radarDot.classList.toggle("is-safe", withinAttendance);

    const progressPct = Math.min(100, (data.distance / maxRadar) * 100);
    el.progressFill.style.width = (100 - progressPct) + "%";
    el.progressFill.style.background = withinAttendance
      ? "linear-gradient(90deg,var(--success-600),var(--brand-600))"
      : "linear-gradient(90deg,var(--warning-600),var(--danger-600))";

    // Bagikan posisi terakhir ke Store HANYA saat sedang "bekerja" (sudah
    // absen masuk, belum absen pulang) supaya admin dapat melihatnya di
    // halaman Monitoring Lokasi (lihat catatan keterbatasan LocalStorage
    // di Store.setPresence).
    if (zoneActive) {
      Store.setPresence(user.id, { distance: data.distance, accuracy: data.accuracy, lat: data.lat, lon: data.lon });
    }
  }

  function setLocationNote(msg) { el.locationPermissionNote.textContent = msg; }

  /* ------------------------------------------------------------------ */
  /* CHECK-IN / CHECK-OUT FLOW                                           */
  /* ------------------------------------------------------------------ */
  // Bug fix (anti proses ganda): mencegah karyawan membuka dua alur absen
  // sekaligus (mis. menekan tombol Absen Masuk berkali-kali sebelum GPS
  // selesai diambil).
  let attendanceInProgress = false;

  function runAttendanceFlow(type) {
    if (attendanceInProgress) return;
    // Aturan: tidak boleh absen masuk dua kali, tidak boleh absen pulang
    // sebelum absen masuk, tidak boleh absen pulang dua kali.
    const today = Store.getTodayRecord(user.id);
    if (type === "check-in" && today && today.checkIn) {
      showToast("Anda sudah absen masuk hari ini.", "error"); return;
    }
    if (type === "check-out" && (!today || !today.checkIn)) {
      showToast("Anda belum absen masuk hari ini.", "error"); return;
    }
    if (type === "check-out" && today && today.checkOut) {
      showToast("Anda sudah absen pulang hari ini.", "error"); return;
    }

    attendanceInProgress = true;
    document.getElementById("attendance-modal-title").textContent = type === "check-in" ? "Absen Masuk" : "Absen Pulang";
    el.attendanceModalBody.innerHTML = `
      <div class="spinner" style="width:32px;height:32px;border-color:var(--border);border-top-color:var(--brand-600);margin:0 auto 1em"></div>
      <p class="text-muted text-sm" id="gps-lock-text">Mengunci sinyal GPS…</p>
      <div style="height:6px;border-radius:99px;background:var(--border);overflow:hidden;margin:.6em 0">
        <div id="gps-lock-bar" style="height:100%;width:4%;background:var(--brand-600);transition:width .4s"></div>
      </div>
      <p class="fine-print" id="gps-lock-hint">Diamkan HP sejenak. Beberapa pembacaan GPS dirata-ratakan agar jarak akurat.</p>`;
    Modal.show("attendance-modal");

    getCurrentPositionOnce({
      onProgress: (p) => {
        const t = document.getElementById("gps-lock-text");
        const bar = document.getElementById("gps-lock-bar");
        if (t) t.textContent = `Mengunci GPS… akurasi ±${Math.round(p.accuracy)} m · ${p.samples} pembacaan`;
        if (bar) bar.style.width = Math.min(96, Math.max(8, (p.elapsed / p.maxWait) * 100, p.target / Math.max(p.accuracy, p.target) * 70)) + "%";
      }
    })
      .then((res) => {
        const fix = res.fix;
        const distance = distanceToOffice(fix.lat, fix.lon);
        attendanceInProgress = false;
        renderAttendanceCheck(type, {
          lat: fix.lat, lon: fix.lon, accuracy: fix.accuracy, distance,
          samples: fix.samples, trust: fix.trust, trustLevel: fix.trustLevel, flags: fix.flags,
          eval: evaluateLocation(distance, fix.accuracy)
        });
      })
      .catch((err) => {
        attendanceInProgress = false;
        el.attendanceModalBody.innerHTML = `
          <p style="color:var(--danger-600);font-weight:600">❌ ${escapeHtml(err.message)}</p>
          <button id="attendance-retry-btn" type="button" class="btn btn--ghost btn--block mt-1">Coba Lagi</button>`;
        document.getElementById("attendance-retry-btn").addEventListener("click", () => runAttendanceFlow(type));
      });
  }

  function renderAttendanceCheck(type, meta) {
    const ev = meta.eval || evaluateLocation(meta.distance, meta.accuracy);
    const withinRadius = ev.allowed;
    const accuracyOk = ev.status !== "poor-accuracy";

    // Aturan bisnis: absen HANYA boleh di dalam radius kantor. Satu-satunya
    // jalan lain adalah admin memberi izin eksplisit untuk hari ini (lihat
    // Store.approvedOutsideRequestFor). Kalau belum ada izin sama sekali,
    // karyawan bisa mengajukan permintaan lewat form di bawah — bukan
    // otomatis lolos hanya karena mengisi alasan.
    const isOutside = ev.status === "outside";
    const approvedException = isOutside ? Store.approvedOutsideRequestFor(user.id, type) : null;
    const pendingException = isOutside && !approvedException ? Store.pendingOutsideRequestFor(user.id, type) : null;
    const canProceed = (withinRadius || approvedException) && accuracyOk;

    const statusBadge = ev.status === "poor-accuracy"
      ? '<span class="badge badge--warning">AKURASI RENDAH</span>'
      : ev.status === "tolerance"
        ? '<span class="badge badge--success">Boleh Absen · Toleransi GPS</span>'
      : withinRadius
      ? '<span class="badge badge--success">Boleh Absen</span>'
      : approvedException
        ? '<span class="badge badge--success">Diizinkan Admin</span>'
        : '<span class="badge badge--danger">DI LUAR RADIUS</span>';

    let outsideBlock = "";
    if (isOutside) {
      if (approvedException) {
        outsideBlock = `<p style="color:var(--success-600);font-size:.86rem;font-weight:600">✅ Admin mengizinkan Anda ${type === "check-in" ? "absen masuk" : "absen pulang"} di luar radius kantor hari ini.</p>`;
      } else if (pendingException) {
        outsideBlock = `
          <p style="color:var(--warning-600);font-size:.86rem;font-weight:600">⏳ Permintaan izin Anda sedang menunggu persetujuan admin.</p>
          <p class="text-muted text-sm">Alasan yang Anda kirim: "${escapeHtml(pendingException.reason || "-")}"</p>`;
      } else {
        outsideBlock = `
          <p style="color:var(--danger-600);font-size:.86rem;font-weight:600">❌ Anda berada ${meta.distance.toFixed(1)} meter dari kantor. Absensi hanya dapat dilakukan dalam radius ${ev.radius} meter (+${ev.bonus.toFixed(0)} m toleransi GPS = ${ev.effectiveRadius.toFixed(0)} m). Anda masih kurang dekat ${ev.shortBy.toFixed(0)} m.</p>
          ${meta.distance > 150 && ev.quality !== "poor" ? '<p class="text-muted text-sm" style="margin-top:.5em">Jarak ini sangat jauh padahal akurasi GPS baik. Jika Anda yakin sudah berada di kantor, titik kantor mungkin belum dikalibrasi — hubungi admin.</p>' : ""}
          <p class="text-muted text-sm" style="margin-top:.5em">Jika Anda memang perlu absen dari lokasi ini (mis. tugas lapangan), ajukan izin ke admin di bawah ini.</p>
          <label for="outside-reason-input">Alasan absen di luar lokasi</label>
          <textarea id="outside-reason-input" placeholder="Contoh: Sedang tugas di kandang blok C…" rows="2"></textarea>
          <p id="outside-reason-error" class="field-error" hidden>Alasan wajib diisi.</p>
          <button id="outside-request-btn" type="button" class="btn btn--ghost btn--block mt-1">📍 Ajukan Izin ke Admin</button>`;
      }
    }

    el.attendanceModalBody.innerHTML = `
      <dl class="stat-list" style="text-align:left;margin-bottom:1em">
        <div class="stat-list__item"><dt>Jarak dari kantor</dt><dd class="mono">${meta.distance.toFixed(1)} m dari kantor</dd></div>
        <div class="stat-list__item"><dt>Akurasi GPS</dt><dd class="mono">±${Math.round(meta.accuracy)} meter${meta.samples ? ` · ${meta.samples} pembacaan` : ""}</dd></div>
        <div class="stat-list__item"><dt>Batas jarak</dt><dd class="mono">${ev.radius} m + ${ev.bonus.toFixed(0)} m toleransi</dd></div>
        <div class="stat-list__item"><dt>Jam</dt><dd class="mono">${new Date().toTimeString().slice(0,8)}</dd></div>
        <div class="stat-list__item"><dt>Status</dt><dd>${statusBadge}</dd></div>
      </dl>
      ${outsideBlock}
      ${!accuracyOk ? `<p style="color:var(--warning-600);font-size:.86rem;font-weight:600">⚠️ GPS belum cukup akurat (±${Math.round(meta.accuracy)} m, batas ±${CONFIG.MAX_ACCEPTABLE_ACCURACY} m). Aktifkan GPS "akurasi tinggi", pindah ke area terbuka, lalu tekan Coba Lagi.</p>` : ""}
      ${ev.status === "tolerance" ? `<p class="text-muted text-sm">Posisi Anda ${meta.distance.toFixed(0)} m dari titik kantor — diterima berkat toleransi akurasi GPS.</p>` : ""}
      ${meta.flags && meta.flags.length && meta.trust < 80 ? `<p class="text-muted text-sm">ℹ️ Sinyal lokasi terdeteksi tidak biasa. Absen tetap bisa dilakukan dan akan ditandai untuk ditinjau admin.</p>` : ""}
      <button id="attendance-confirm-btn" type="button" class="btn btn--primary btn--block mt-1" ${canProceed ? "" : "disabled"}>
        ${type === "check-in" ? "📷 Ambil Foto & Absen Masuk" : "📷 Ambil Foto & Absen Pulang"}
      </button>
      <button id="attendance-retry-btn" type="button" class="btn btn--ghost btn--block mt-1">Coba Lagi</button>
    `;
    const confirmBtn = document.getElementById("attendance-confirm-btn");
    if (confirmBtn) confirmBtn.addEventListener("click", () => {
      const finalMeta = approvedException ? Object.assign({}, meta, { viaException: approvedException.id }) : meta;
      startPhotoStep(type, finalMeta);
    });
    document.getElementById("attendance-retry-btn").addEventListener("click", () => runAttendanceFlow(type));

    const outsideBtn = document.getElementById("outside-request-btn");
    if (outsideBtn) outsideBtn.addEventListener("click", () => {
      const input = document.getElementById("outside-reason-input");
      const errEl = document.getElementById("outside-reason-error");
      const reasonText = (input && input.value || "").trim();
      if (!reasonText) { if (errEl) errEl.hidden = false; return; }
      if (errEl) errEl.hidden = true;
      Modal.runOnce(outsideBtn, async () => {
        Store.submitOutsideRequest({
          userId: user.id, type, reason: reasonText,
          distance: meta.distance, accuracy: meta.accuracy, lat: meta.lat, lon: meta.lon
        });
        showToast("Permintaan izin terkirim ke admin.", "success");
        renderAttendanceCheck(type, meta);
      }, "Mengirim…");
    });
  }

  // Langkah foto: kamera + stempel jam/lokasi. Absen baru tersimpan setelah
  // foto dipakai (lihat photo.js).
  function startPhotoStep(type, meta) {
    AttendancePhoto.open({
      container: el.attendanceModalBody, type, user, meta,
      onCancel: () => renderAttendanceCheck(type, meta),
      onDone: (photo) => finalizeAttendance(type, Object.assign({}, meta, {
        photoId: photo.id, photoCode: photo.code, address: photo.address,
        heading: photo.heading, capturedAt: photo.capturedAt
      }))
    });
  }

  function finalizeAttendance(type, meta) {
    // Bug fix: pastikan data lokasi valid SEBELUM menyentuh Store — kalau
    // meta.distance rusak (bukan angka), lebih baik gagal dengan pesan
    // jelas daripada menampilkan modal "Berhasil" dengan field kosong
    // ("—") yang menyesatkan pengguna seolah absen benar-benar tersimpan.
    if (!meta || typeof meta.distance !== "number" || isNaN(meta.distance)) {
      Modal.hide("attendance-modal");
      showToast("Data lokasi tidak valid, absen dibatalkan. Silakan coba lagi.", "error");
      attendanceInProgress = false;
      return;
    }
    let record;
    if (type === "check-in") {
      record = Store.checkIn(user.id, meta);
      startZoneMonitoring();
    } else {
      record = Store.checkOut(user.id, meta);
      stopZoneMonitoring();
    }
    if (!record) {
      Modal.hide("attendance-modal");
      showToast("Gagal menyimpan absen. Silakan coba lagi.", "error");
      return;
    }
    // Kalau absen ini terjadi lewat izin admin (di luar radius normal),
    // tandai izin tsb sebagai "terpakai" supaya tidak dianggap masih
    // berlaku untuk absen berikutnya (lihat Store.approvedOutsideRequestFor).
    if (meta.viaException) Store.consumeOutsideRequest(meta.viaException);
    Modal.hide("attendance-modal");
    updateAttendanceStatusUI(record);
    renderRiwayat("week");
    renderSummary();

    el.successName.textContent = displayName(user);
    el.successTime.textContent = (type === "check-in" ? record.checkIn : record.checkOut) || "—";
    el.successDistance.textContent = meta.distance.toFixed(1) + " m" + (meta.viaException ? " (izin admin)" : "");
    document.getElementById("success-title").textContent = type === "check-in" ? "Absen Masuk Berhasil" : "Absen Pulang Berhasil";
    Modal.show("success-modal");
  }

  /* ------------------------------------------------------------------ */
  /* RIWAYAT ABSENSI                                                     */
  /* ------------------------------------------------------------------ */
  function renderRiwayat(range) {
    let list = Store.attendanceByUser(user.id);
    const now = new Date();
    if (range === "week") {
      const weekAgo = new Date(now); weekAgo.setDate(now.getDate() - 7);
      list = list.filter((r) => new Date(r.date) >= weekAgo);
    } else if (range === "month") {
      list = list.filter((r) => new Date(r.date).getMonth() === now.getMonth() && new Date(r.date).getFullYear() === now.getFullYear());
    }
    if (!list.length) {
      el.riwayatList.innerHTML = emptyStateHtml("Belum ada riwayat absensi pada rentang ini.");
      return;
    }
    el.riwayatList.innerHTML = list.map((r) => `
      <li>
        <div class="history-list__dot" style="background:${statusColor(r.status)}"></div>
        <div class="history-list__body">
          <div class="history-list__time">${formatDateID(r.date)}</div>
          <div class="history-list__meta">Masuk ${r.checkIn || "—"} · Pulang ${r.checkOut || "—"} · Jarak ${r.checkInDistance != null ? r.checkInDistance.toFixed(1) + " m" : "—"}</div>
          ${(r.checkInPhoto || r.checkOutPhoto) ? `<div class="history-list__meta" style="margin-top:.35em">${AttendancePhoto.buttonsHtml(r, "")}</div>` : ""}
        </div>
        <span class="badge ${badgeClassForStatus(r.status)}">${statusLabel(r.status)}</span>
      </li>`).join("");
    AttendancePhoto.bindViewButtons(el.riwayatList);
  }
  function statusColor(status) {
    return { hadir: "var(--success-600)", terlambat: "var(--warning-600)", "tidak-hadir": "var(--danger-600)" }[status] || "var(--brand-600)";
  }
  function badgeClassForStatus(status) {
    return { hadir: "badge--success", terlambat: "badge--warning", "tidak-hadir": "badge--danger" }[status] || "badge--neutral";
  }
  function statusLabel(status) {
    return { hadir: "Hadir", terlambat: "Terlambat", "tidak-hadir": "Tidak Hadir" }[status] || status;
  }

  /* ------------------------------------------------------------------ */
  /* JADWAL KERJA                                                        */
  /* ------------------------------------------------------------------ */
  function renderJadwal() {
    const fresh = Store.findUserById(user.id) || user;
    const shift = fresh.shiftId ? Store.findShiftById(fresh.shiftId) : null;
    const days = [1, 2, 3, 4, 5, 6, 7].map((iso) => {
      const isWorkday = shift ? shift.days.includes(iso) : (iso >= 1 && iso <= 5);
      const label = isWorkday ? `${shift ? shift.start : "08:00"} – ${shift ? shift.end : "17:00"}` : "Libur";
      return [SHIFT_DAY_LABELS_FULL[iso], label];
    });
    if (el.todayShiftName) {
      el.todayShiftName.textContent = shift ? `Shift: ${shift.name}` : "Jadwal Standar";
    }
    el.jadwalList.innerHTML = `
      ${shift ? `<li class="fine-print" style="padding:.4em 0">${escapeHtml(shift.name)}${shift.note ? " · " + escapeHtml(shift.note) : ""}</li>` : ""}
      ${days.map(([d, t]) => `
      <li>
        <div class="history-list__dot" style="background:${t === "Libur" ? "var(--text-400)" : "var(--brand-600)"}"></div>
        <div class="history-list__body"><div class="history-list__time">${d}</div></div>
        <span class="mono text-sm">${t}</span>
      </li>`).join("")}`;
  }

  /* ------------------------------------------------------------------ */
  /* CUTI                                                                */
  /* ------------------------------------------------------------------ */
  function renderCutiPage() {
    const fresh = Store.findUserById(user.id);
    el.cutiRemaining.textContent = fresh.leaveQuota - fresh.leaveUsed;
    el.cutiQuota.textContent = fresh.leaveQuota + " hari";
    el.cutiUsed.textContent = fresh.leaveUsed + " hari";
    const history = Store.leaveByUser(user.id);
    el.leaveHistoryList.innerHTML = history.length ? history.map((l) => `
      <li>
        <div class="history-list__dot" style="background:${statusDotColor(l.status)}"></div>
        <div class="history-list__body">
          <div class="history-list__time">${l.type} · ${l.days} hari</div>
          <div class="history-list__meta">${formatDateRangeID(l.startDate, l.endDate)} — ${escapeHtml(l.reason)}</div>
        </div>
        ${leaveStatusPill(l.status)}
      </li>`).join("") : emptyStateHtml("Belum ada pengajuan cuti.");
  }
  function statusDotColor(status) {
    return { pending: "var(--warning-600)", approved: "var(--success-600)", rejected: "var(--danger-600)" }[status];
  }
  function leaveStatusPill(status) {
    if (status === "pending") return '<span class="pill pill--warning">🟡 Menunggu</span>';
    if (status === "approved") return '<span class="pill pill--success">🟢 Disetujui</span>';
    return '<span class="pill pill--danger">🔴 Ditolak</span>';
  }

  function onSubmitLeave(e) {
    e.preventDefault();
    el.leaveFormError.textContent = "";
    const type = el.leaveType.value;
    const start = el.leaveStart.value;
    const end = el.leaveEnd.value;
    const reason = el.leaveReason.value.trim();
    if (!start || !end) { el.leaveFormError.textContent = "Tanggal mulai & selesai wajib diisi."; return; }
    if (end < start) { el.leaveFormError.textContent = "Tanggal selesai tidak boleh sebelum tanggal mulai."; return; }
    if (!reason) { el.leaveFormError.textContent = "Alasan wajib diisi."; return; }
    const days = Math.round((new Date(end) - new Date(start)) / 86400000) + 1;

    Store.submitLeave({ userId: user.id, type, startDate: start, endDate: end, days, reason });
    showToast("Pengajuan cuti terkirim. Menunggu persetujuan admin.", "success");
    el.leaveForm.reset();
    renderCutiPage();
  }

  /* ------------------------------------------------------------------ */
  /* LEMBUR                                                              */
  /* ------------------------------------------------------------------ */
  function renderLemburPage() {
    const history = Store.overtimeByUser(user.id);
    el.overtimeHistoryList.innerHTML = history.length ? history.map((o) => `
      <li>
        <div class="history-list__dot" style="background:${statusDotColor(o.status)}"></div>
        <div class="history-list__body">
          <div class="history-list__time">${formatDateID(o.date)} · ${o.duration} jam</div>
          <div class="history-list__meta">${o.startTime}–${o.endTime} — ${escapeHtml(o.reason)}</div>
        </div>
        ${leaveStatusPill(o.status)}
      </li>`).join("") : emptyStateHtml("Belum ada pengajuan lembur.");
  }

  function onSubmitOvertime(e) {
    e.preventDefault();
    el.otFormError.textContent = "";
    const date = el.otDate.value, start = el.otStart.value, end = el.otEnd.value;
    const task = el.otTask.value.trim(), reason = el.otReason.value.trim();
    if (!date || !start || !end) { el.otFormError.textContent = "Tanggal & jam wajib diisi."; return; }
    if (end <= start) { el.otFormError.textContent = "Jam selesai harus setelah jam mulai."; return; }
    if (!task || !reason) { el.otFormError.textContent = "Lengkapi pekerjaan dan alasan lembur."; return; }
    const duration = Math.round(((new Date("1970-01-01T" + end) - new Date("1970-01-01T" + start)) / 3600000) * 10) / 10;

    Store.submitOvertime({ userId: user.id, date, startTime: start, endTime: end, duration, reason: `${task} — ${reason}` });
    showToast("Pengajuan lembur terkirim. Menunggu persetujuan admin.", "success");
    el.overtimeForm.reset();
    renderLemburPage();
  }

  /* ------------------------------------------------------------------ */
  /* PROFIL                                                              */
  /* ------------------------------------------------------------------ */
  function renderProfil() {
    const fresh = Store.findUserById(user.id);
    el.profileAvatar.innerHTML = avatarMarkup(fresh);
    el.profileName.textContent = displayName(fresh);
    el.profilePosition.textContent = fresh.position;
    el.profileId.textContent = fresh.id;
    if (el.profileIdBadge) el.profileIdBadge.textContent = fresh.id;
    el.profileDepartment.textContent = fresh.department;
    el.profileEmail.textContent = fresh.email;
    el.profilePhone.textContent = fresh.phone;
    el.profileStatus.innerHTML = '<span class="badge badge--success">Aktif</span>';
    el.profileJoin.textContent = fresh.joinDate ? formatDateID(fresh.joinDate) : "-";
    el.profilePhoneInput.value = fresh.phone;
    el.profileEmailInput.value = fresh.email;
    if (el.profileDegreeInput) el.profileDegreeInput.value = fresh.degree || "";
  }

  function onSubmitProfile(e) {
    e.preventDefault();
    Store.updateUser(user.id, {
      phone: el.profilePhoneInput.value.trim(),
      email: el.profileEmailInput.value.trim(),
      degree: el.profileDegreeInput.value.trim() || null
    });
    showToast("Data profil diperbarui.", "success");
    renderProfil();
  }

  function onPickProfilePhoto() {
    const file = el.profilePhotoInput.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("File harus berupa gambar.", "error");
      el.profilePhotoInput.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast("Ukuran foto maksimal 2MB.", "error");
      el.profilePhotoInput.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      Store.updateUser(user.id, { photo: reader.result });
      renderProfil();
      // Foto profil juga tampil di avatar header, jadi ikut disegarkan.
      el.avatarBtn.innerHTML = avatarMarkup(Store.findUserById(user.id)); syncWelcomeAvatar(Store.findUserById(user.id));
      showToast("Foto profil diperbarui.", "success");
      el.profilePhotoInput.value = "";
    };
    reader.onerror = () => showToast("Gagal membaca file foto.", "error");
    reader.readAsDataURL(file);
  }

  /* ------------------------------------------------------------------ */
  /* NOTIFIKASI                                                          */
  /* ------------------------------------------------------------------ */
  function renderNotifications() {
    const list = Store.notificationsFor(user.id);
    el.notifList.innerHTML = list.length ? list.map((n) => `
      <li>
        <div class="history-list__dot" style="background:${n.read ? "var(--text-400)" : "var(--brand-600)"}"></div>
        <div class="history-list__body">
          <div class="history-list__time">${escapeHtml(n.title)}</div>
          <div class="history-list__meta">${escapeHtml(n.message)}</div>
        </div>
        <span class="text-sm text-muted">${timeAgoID(n.createdAt)}</span>
      </li>`).join("") : emptyStateHtml("Belum ada notifikasi.");
  }
  function updateNotifBadge() {
    const count = Store.unreadCount(user.id);
    el.notifDot.hidden = count === 0;
    el.notifDot.textContent = count;
  }

  function emptyStateHtml(msg) {
    return `<li class="history-empty" style="display:block;width:100%">${escapeHtml(msg)}</li>`;
  }
})();
