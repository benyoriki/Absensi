/* ==========================================================================
   PT. DIGITAL PRG — ABSEN FOTO (kamera + stempel jam/lokasi)
   ==========================================================================
   Dipakai saat Absen Masuk & Absen Pulang. Alur:
   1. Kamera dibuka langsung (getUserMedia) — TIDAK bisa memilih foto dari
      galeri, jadi foto selalu foto langsung saat absen.
   2. Di atas foto ditempel (di-"burn" ke gambar) stempel: jam, tanggal, hari,
      alamat, koordinat GPS, arah kompas, nama karyawan, jarak ke titik absen,
      jenis absen (Masuk/Pulang) dan kode verifikasi unik.
   3. Foto disimpan di IndexedDB perangkat (bukan localStorage, karena foto
      terlalu besar untuk localStorage). Record absensi hanya menyimpan ID foto.

   Alamat diambil dari OpenStreetMap Nominatim (butuh internet). Jika gagal,
   foto tetap bisa diambil dengan alamat "tidak tersedia" — koordinat tetap ada.
   Kamera & kompas hanya jalan di HTTPS (GitHub Pages sudah HTTPS).
   ========================================================================== */

const AttendancePhoto = (function () {
  "use strict";

  const DB_NAME = "depoprg_photos";
  const STORE = "photos";
  const MAX_EDGE = 1024;          // sisi terpanjang foto (px)
  const JPEG_QUALITY = 0.8;
  const MAX_PREVIEW_AGE_MS = 2 * 60 * 1000; // foto > 2 menit harus diulang
  const FONT = "'Plus Jakarta Sans','Inter','Segoe UI',Roboto,Arial,sans-serif";
  const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

  /* ---------------------------- IndexedDB ---------------------------- */
  let dbPromise = null;
  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error("Penyimpanan foto tidak didukung browser ini.")); return; }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Gagal membuka penyimpanan foto."));
    });
    return dbPromise;
  }
  function savePhoto(rec) {
    return openDb().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(rec);
      tx.oncomplete = () => resolve(rec.id);
      tx.onerror = () => reject(tx.error || new Error("Gagal menyimpan foto."));
    }));
  }
  function getPhoto(id) {
    return openDb().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    }));
  }

  /* ---------------------------- Util ---------------------------- */
  function escapeHtmlLocal(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function pad2(n) { return String(n).padStart(2, "0"); }
  function genCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
    const arr = new Uint8Array(14);
    (window.crypto || window.msCrypto).getRandomValues(arr);
    return Array.from(arr, (b) => chars[b % chars.length]).join("");
  }
  function formatCoord(lat, lon) {
    const ns = lat < 0 ? "S" : "N";
    const ew = lon < 0 ? "W" : "E";
    return Math.abs(lat).toFixed(6) + "°" + ns + ", " + Math.abs(lon).toFixed(6) + "°" + ew;
  }
  function headingText(h) {
    if (h == null || isNaN(h)) return "—";
    const deg = Math.round(((h % 360) + 360) % 360);
    return deg + "° " + DIRS[Math.round(deg / 45) % 8];
  }

  /* ---------------------------- Alamat ---------------------------- */
  const addrCache = {};
  async function reverseGeocode(lat, lon) {
    const key = lat.toFixed(4) + "," + lon.toFixed(4);
    if (addrCache[key]) return addrCache[key];
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
      const url = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=id&lat=" + lat + "&lon=" + lon;
      const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error("http " + res.status);
      const json = await res.json();
      const addr = String(json.display_name || "").replace(/,\s*Indonesia$/i, "").trim();
      if (addr) addrCache[key] = addr;
      return addr;
    } catch (e) {
      return "";
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------------------------- Kompas ---------------------------- */
  let compassHeading = null;
  let compassStarted = false;
  function onOrientation(e) {
    if (typeof e.webkitCompassHeading === "number" && !isNaN(e.webkitCompassHeading)) {
      compassHeading = e.webkitCompassHeading; // iOS
    } else if (e.absolute && typeof e.alpha === "number") {
      compassHeading = (360 - e.alpha) % 360;  // Android (deviceorientationabsolute)
    }
  }
  function startCompass() {
    if (compassStarted) return;
    try {
      const DOE = window.DeviceOrientationEvent;
      if (DOE && typeof DOE.requestPermission === "function") {
        // iOS 13+: harus dipanggil dari tap pengguna (open() dipanggil dari tombol).
        DOE.requestPermission().then((r) => {
          if (r === "granted") { window.addEventListener("deviceorientation", onOrientation, true); compassStarted = true; }
        }).catch(() => {});
      } else {
        window.addEventListener("deviceorientationabsolute", onOrientation, true);
        window.addEventListener("deviceorientation", onOrientation, true);
        compassStarted = true;
      }
    } catch (e) { /* kompas opsional */ }
  }

  /* ---------------------------- Stempel ---------------------------- */
  let logoImg = null;
  function loadLogo() {
    if (logoImg) return;
    logoImg = new Image();
    logoImg.src = "logo-192.png";
  }

  function wrapLines(ctx, text, maxWidth, maxLines) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let line = "";
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line); line = w;
      } else { line = test; }
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      const kept = lines.slice(0, maxLines);
      kept[maxLines - 1] = kept[maxLines - 1].replace(/[,\s]+$/, "") + "…";
      return kept;
    }
    return lines;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* Pin lokasi kecil (path), dipakai di baris alamat. */
  function drawPin(ctx, cx, top, size, color) {
    const r = size * 0.36;
    ctx.save(); ctx.fillStyle = color; ctx.beginPath();
    ctx.arc(cx, top + r, r, Math.PI * 0.82, Math.PI * 2.18);
    ctx.lineTo(cx, top + size); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath(); ctx.arc(cx, top + r, r * 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /* Batang sinyal GPS: makin akurat makin hijau & tinggi. */
  function drawSignal(ctx, x, baseY, u, accuracy) {
    const a = Number(accuracy) || 99;
    const n = a <= 10 ? 4 : a <= 20 ? 3 : a <= 35 ? 2 : 1;
    const col = n >= 3 ? "#34D399" : n === 2 ? "#FBBF24" : "#F87171";
    for (let i = 0; i < 4; i++) {
      const bh = (7 + i * 5) * u;
      ctx.fillStyle = i < n ? col : "rgba(255,255,255,.25)";
      roundRect(ctx, x + i * 9 * u, baseY - bh, 6 * u, bh, 2 * u); ctx.fill();
    }
    return 34 * u;
  }

  function fitText(ctx, text, maxW) {
    let t = String(text);
    if (ctx.measureText(t).width <= maxW) return t;
    while (t.length > 3 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
    return t.replace(/\s+$/, "") + "…";
  }

  /**
   * Template foto v48 "Glass HUD": panel kaca di bawah (jam, alamat, data GPS),
   * lencana jenis absen berwarna, braket bidik di sudut, dan baris
   * pengembang + kode verifikasi di dasar. Semua diukur dari sisi terpendek
   * foto (u) sehingga rapi di potret maupun lanskap.
   */
  function drawStamp(ctx, w, h, d) {
    const u = Math.min(w / 720, h / 960);
    const pad = 26 * u;
    const now = d.now;
    const checkIn = d.type === "check-in";
    const accent = checkIn ? "#2DD4BF" : "#FBBF24";
    ctx.textBaseline = "alphabetic";

    // Gradasi atas tipis supaya header terbaca di latar terang.
    let g = ctx.createLinearGradient(0, 0, 0, 190 * u);
    g.addColorStop(0, "rgba(4,8,28,.62)"); g.addColorStop(1, "rgba(4,8,28,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, 190 * u);

    // Braket bidik di keempat sudut.
    const inset = 12 * u, bl = 30 * u;
    ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 3.5 * u; ctx.lineCap = "round";
    [[inset, inset, 1, 1], [w - inset, inset, -1, 1], [inset, h - inset, 1, -1], [w - inset, h - inset, -1, -1]].forEach((c) => {
      ctx.beginPath(); ctx.moveTo(c[0], c[1] + bl * c[3]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0] + bl * c[2], c[1]); ctx.stroke();
    });

    // --- Header kiri: logo + nama
    const ls = 60 * u, hx = pad + 4 * u, hy = pad + 8 * u;
    ctx.fillStyle = "#fff"; roundRect(ctx, hx, hy, ls, ls, 17 * u); ctx.fill();
    if (logoImg && logoImg.complete && logoImg.naturalWidth) {
      ctx.save(); roundRect(ctx, hx, hy, ls, ls, 17 * u); ctx.clip(); ctx.drawImage(logoImg, hx, hy, ls, ls); ctx.restore();
    }
    ctx.fillStyle = "#fff"; ctx.font = "800 " + (30 * u) + "px " + FONT;
    ctx.fillText("PT. Digital PRG", hx + ls + 14 * u, hy + 27 * u);
    ctx.font = "600 " + (20 * u) + "px " + FONT; ctx.fillStyle = "rgba(255,255,255,.78)";
    ctx.fillText("Absensi Digital", hx + ls + 14 * u, hy + 52 * u);

    // --- Header kanan: lencana (hijau-teal = masuk, amber = pulang)
    const badge = checkIn ? "MASUK" : "PULANG";
    ctx.font = "800 " + (22 * u) + "px " + FONT;
    const bw = ctx.measureText(badge).width + 62 * u, bh = 44 * u;
    const bx = w - pad - 4 * u - bw, by = hy + 8 * u;
    g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, checkIn ? "#14B8A6" : "#F59E0B"); g.addColorStop(1, checkIn ? "#22C55E" : "#FB923C");
    ctx.fillStyle = g; roundRect(ctx, bx, by, bw, bh, bh / 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(bx + 24 * u, by + bh / 2, 6 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = checkIn ? "#042F2E" : "#3B1D00";
    ctx.fillText(badge, bx + 40 * u, by + bh / 2 + 8 * u);

    // --- Panel kaca bawah (dihitung dari bawah ke atas)
    const px = pad, pw = w - pad * 2, ip = 22 * u;       // ip = padding dalam
    const innerW = pw - ip * 2;
    const footH = 44 * u, statH = 62 * u, addrLH = 33 * u, coordH = 32 * u, timeH = 96 * u;
    ctx.font = "600 " + (26 * u) + "px " + FONT;
    const addrText = d.address || (d.addressPending ? "Mencari alamat…" : "Alamat tidak tersedia (tanpa koneksi internet)");
    const addrLines = wrapLines(ctx, addrText, innerW - 34 * u, 2);
    const ph = ip + timeH + 10 * u + addrLines.length * addrLH + coordH + 12 * u + statH + 10 * u + footH;
    const py = h - pad - ph;
    g = ctx.createLinearGradient(0, py, 0, py + ph);
    g.addColorStop(0, "rgba(8,14,44,.66)"); g.addColorStop(1, "rgba(5,9,30,.86)");
    ctx.fillStyle = g; roundRect(ctx, px, py, pw, ph, 28 * u); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.2)"; ctx.lineWidth = 1.5 * u; roundRect(ctx, px, py, pw, ph, 28 * u); ctx.stroke();
    // garis aksen di tepi atas panel
    g = ctx.createLinearGradient(px + 28 * u, 0, px + pw * 0.5, 0);
    g.addColorStop(0, accent); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(px + 28 * u, py, pw * 0.5 - 28 * u, 3.5 * u);

    // Jam besar + detik kecil | tanggal & hari rata kanan
    let y = py + ip;
    const timeStr = pad2(now.getHours()) + ":" + pad2(now.getMinutes());
    const tf = 100 * u;
    ctx.font = "800 " + tf + "px " + FONT; ctx.fillStyle = "#fff";
    const tw = ctx.measureText(timeStr).width;
    const tBase = y + tf * 0.80;
    ctx.fillText(timeStr, px + ip, tBase);
    ctx.font = "700 " + (38 * u) + "px " + FONT; ctx.fillStyle = accent;
    const secStr = ":" + pad2(now.getSeconds());
    ctx.fillText(secStr, px + ip + tw + 4 * u, tBase);
    const secW = ctx.measureText(secStr).width;
    let df = 30 * u;
    const dateStr = now.getDate() + " " + MONTHS[now.getMonth()] + " " + now.getFullYear();
    ctx.font = "800 " + df + "px " + FONT;
    const room = innerW - tw - secW - 24 * u;
    while (ctx.measureText(dateStr).width > room && df > 18 * u) { df -= 1 * u; ctx.font = "800 " + df + "px " + FONT; }
    ctx.textAlign = "right"; ctx.fillStyle = "#fff";
    ctx.fillText(dateStr, px + pw - ip, tBase - 30 * u);
    ctx.font = "600 " + (26 * u) + "px " + FONT; ctx.fillStyle = "rgba(255,255,255,.8)";
    ctx.fillText(DAYS[now.getDay()], px + pw - ip, tBase - 0 * u);
    ctx.textAlign = "left";
    y += timeH + 10 * u;

    // Alamat dengan pin
    drawPin(ctx, px + ip + 11 * u, y + 5 * u, 26 * u, accent);
    ctx.font = "600 " + (26 * u) + "px " + FONT; ctx.fillStyle = "#fff";
    addrLines.forEach((t, i) => ctx.fillText(t, px + ip + 34 * u, y + 25 * u + i * addrLH));
    y += addrLines.length * addrLH;
    // Koordinat + arah kompas
    ctx.font = "500 " + (21 * u) + "px " + FONT; ctx.fillStyle = "rgba(255,255,255,.72)";
    const hd = headingText(d.heading);
    ctx.fillText(fitText(ctx, formatCoord(d.lat, d.lon) + (hd !== "—" ? "  ·  Arah " + hd : ""), innerW - 34 * u), px + ip + 34 * u, y + 24 * u);
    y += coordH + 12 * u;

    // Tiga sel data: Karyawan | Akurasi GPS | Jarak
    ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.lineWidth = 1.5 * u;
    ctx.beginPath(); ctx.moveTo(px + ip, y - 6 * u); ctx.lineTo(px + pw - ip, y - 6 * u); ctx.stroke();
    const cols = [innerW * 0.42, innerW * 0.30, innerW * 0.28];
    let cx = px + ip;
    const accTxt = "±" + Math.round(d.accuracy || 0) + " m";
    const distTxt = d.distance.toFixed(1) + " m";
    const cells = [
      ["Karyawan" + (d.userId ? " · " + d.userId : ""), d.name],
      ["Akurasi GPS", accTxt],
      ["Jarak ke titik", distTxt]
    ];
    cells.forEach((c, i) => {
      const cwid = cols[i] - 10 * u;
      ctx.font = "600 " + (17 * u) + "px " + FONT; ctx.fillStyle = "rgba(255,255,255,.58)";
      ctx.fillText(fitText(ctx, c[0], cwid), cx, y + 18 * u);
      let off = 0;
      if (i === 1) off = drawSignal(ctx, cx, y + 52 * u, u, d.accuracy) + 6 * u;
      ctx.font = "800 " + (26 * u) + "px " + FONT; ctx.fillStyle = "#fff";
      ctx.fillText(fitText(ctx, c[1], cwid - off), cx + off, y + 50 * u);
      cx += cols[i];
    });
    y += statH + 10 * u;

    // Footer: pengembang (kiri) + kode verifikasi (kanan)
    ctx.strokeStyle = "rgba(255,255,255,.16)";
    ctx.beginPath(); ctx.moveTo(px + ip, y); ctx.lineTo(px + pw - ip, y); ctx.stroke();
    const fb = y + 29 * u;
    ctx.font = "800 " + (19 * u) + "px " + FONT;
    const codeStr = "✓ " + d.code;
    const codeW = ctx.measureText(codeStr).width;
    ctx.textAlign = "right"; ctx.fillStyle = "#34D399";
    ctx.fillText(codeStr, px + pw - ip, fb);
    ctx.textAlign = "left";
    let fs = 19 * u;
    const lead = "Website & Sistem Developer ", site = "benyoriki.com";
    const maxF = innerW - codeW - 18 * u;
    ctx.font = "600 " + fs + "px " + FONT;
    while (fs > 12 * u && ctx.measureText(lead).width + (ctx.font = "800 " + fs + "px " + FONT, ctx.measureText(site).width) > maxF) { fs -= 1 * u; ctx.font = "600 " + fs + "px " + FONT; }
    ctx.font = "600 " + fs + "px " + FONT; ctx.fillStyle = "rgba(255,255,255,.68)";
    ctx.fillText(lead, px + ip, fb);
    const lw = ctx.measureText(lead).width;
    ctx.font = "800 " + fs + "px " + FONT; ctx.fillStyle = "#FFC45E";
    ctx.fillText(site, px + ip + lw, fb);
  }

  /* ---------------------------- Kamera ---------------------------- */
  function cameraErrorMessage(err) {
    const name = err && err.name;
    if (name === "NotAllowedError" || name === "SecurityError") return "Izin kamera ditolak. Aktifkan izin kamera untuk browser ini di pengaturan HP, lalu coba lagi.";
    if (name === "NotFoundError" || name === "OverconstrainedError") return "Kamera tidak ditemukan di perangkat ini.";
    if (name === "NotReadableError") return "Kamera sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.";
    return "Kamera tidak dapat dibuka. Pastikan halaman dibuka lewat HTTPS dan izin kamera aktif.";
  }

  /**
   * open({ container, type, user, meta, onDone, onCancel })
   *  - container: elemen tempat UI kamera dirender (badan modal absen)
   *  - meta: { lat, lon, accuracy, distance } hasil GPS sebelum foto
   *  - onDone({ id, code, address, heading, capturedAt })
   */
  const ICO_FLIP = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7h-9a5 5 0 0 0-5 5v1"/><path d="m17 4 3 3-3 3"/><path d="M4 17h9a5 5 0 0 0 5-5v-1"/><path d="m7 20-3-3 3-3"/></svg>';
  const ICO_TIMER = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5"/><path d="M9.5 2.5h5"/></svg>';

  /**
   * Pengambil foto absen v50 "Lens HUD":
   *  - kanvas 3:4 tetap, video di-crop penuh (tanpa garis hitam)
   *  - preview selfie dicerminkan; hasil foto TIDAK dicerminkan (teks stempel tetap benar)
   *  - bingkai wajah + garis pindai (DOM, tidak ikut tertulis di foto)
   *  - indikator cahaya/GPS/jarak real-time, timer 3 detik, lampu senter (bila ada)
   */
  function open(opts) {
    startCompass(); // harus sinkron dari tap pengguna (syarat iOS)
    loadLogo();

    const { container, type, user, meta } = opts;
    const state = {
      stream: null, raf: 0, stopped: false, facing: "user",
      address: "", addressPending: true, code: genCode(),
      ready: false, lastDraw: 0, shot: null,
      lum: null, lumAt: 0, timer: 0, counting: null, torch: false
    };
    const acc = Math.round(meta.accuracy || 0);
    const accCls = acc <= 10 ? "ok" : acc <= 25 ? "warn" : "bad";

    container.innerHTML = `
      <div class="att-cam">
        <div class="att-cam__stage" data-q="wait">
          <canvas class="att-cam__canvas" width="768" height="1024"></canvas>
          <img class="att-cam__shot" alt="Hasil foto absen" hidden />
          <div class="att-cam__hud" aria-hidden="true">
            <div class="att-cam__oval"><svg viewBox="0 0 100 130" preserveAspectRatio="none"><ellipse cx="50" cy="65" rx="48" ry="63" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="7 9" vector-effect="non-scaling-stroke" stroke-linecap="round"/></svg><i></i></div>
          </div>
          <div class="att-cam__count" hidden></div>
          <div class="att-cam__flash"></div>
          <div class="att-cam__msg" role="status">Menyiapkan kamera…</div>
        </div>
        <div data-step="live">
          <div class="att-cam__tip" id="att-tip" role="status" aria-live="polite"><i></i><span>Menyiapkan kamera…</span></div>
          <div class="att-cam__chips">
            <span class="att-chip att-chip--${accCls}">📡 GPS ±${acc} m</span>
            <span class="att-chip att-chip--ok">📍 ${Number(meta.distance || 0).toFixed(1)} m dari titik</span>
            <span class="att-chip" data-chip="light">☀️ Cahaya…</span>
            <button type="button" class="att-chip att-chip--btn" data-act="torch" hidden aria-pressed="false">🔦 Lampu</button>
          </div>
          <div class="att-cam__bar">
            <button type="button" class="att-ib" data-act="flip" aria-label="Ganti kamera"><span>${ICO_FLIP}</span><em>Putar</em></button>
            <button type="button" class="att-shutter" data-act="shoot" disabled aria-label="Ambil foto"><i></i></button>
            <button type="button" class="att-ib" data-act="timer" aria-pressed="false" aria-label="Timer 3 detik"><span>${ICO_TIMER}</span><em>Timer <b>Off</b></em></button>
          </div>
          <button type="button" class="att-back" data-act="back">Kembali</button>
        </div>
        <div class="att-cam__actions" data-step="review" hidden>
          <div class="att-cam__ok">✓ Foto siap — periksa wajah &amp; stempel terbaca jelas</div>
          <button type="button" class="btn btn--primary btn--block" data-act="use">${type === "check-in" ? "✅ Gunakan Foto & Absen Masuk" : "✅ Gunakan Foto & Absen Pulang"}</button>
          <button type="button" class="btn btn--ghost btn--block" data-act="retake">↺ Ulangi Foto</button>
        </div>
      </div>`;

    const $ = (sel) => container.querySelector(sel);
    const stage = $(".att-cam__stage"), canvas = $(".att-cam__canvas"), shotImg = $(".att-cam__shot");
    const msg = $(".att-cam__msg"), countEl = $(".att-cam__count"), flashEl = $(".att-cam__flash");
    const liveBox = $('[data-step="live"]'), reviewActions = $('[data-step="review"]');
    const shootBtn = $('[data-act="shoot"]'), useBtn = $('[data-act="use"]');
    const timerBtn = $('[data-act="timer"]'), torchBtn = $('[data-act="torch"]');
    const tipEl = $("#att-tip"), tipTxt = tipEl.querySelector("span"), lightChip = $('[data-chip="light"]');
    const ctx = canvas.getContext("2d");
    const video = document.createElement("video");
    video.setAttribute("playsinline", ""); video.muted = true; video.autoplay = true;
    const probe = document.createElement("canvas"); probe.width = 24; probe.height = 32;
    const pctx = probe.getContext("2d", { willReadFrequently: true });

    function stamp(now) {
      return {
        now, lat: meta.lat, lon: meta.lon, accuracy: meta.accuracy, distance: meta.distance,
        heading: compassHeading, address: state.address, addressPending: state.addressPending,
        type, name: (user && (user.name || user.fullName)) || "Karyawan",
        userId: user && (user.username || user.employeeId || user.id) || "", code: state.code
      };
    }

    /** Video di-crop menutupi seluruh kanvas 3:4 (tanpa garis hitam). */
    function drawFrame(mirror) {
      if (!video.videoWidth) return false;
      const cw = canvas.width, ch = canvas.height, vw = video.videoWidth, vh = video.videoHeight;
      const sc = Math.max(cw / vw, ch / vh), sw = cw / sc, sh = ch / sc;
      ctx.save();
      if (mirror) { ctx.translate(cw, 0); ctx.scale(-1, 1); }
      ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, cw, ch);
      ctx.restore();
      drawStamp(ctx, cw, ch, stamp(new Date()));
      return true;
    }

    /** Ukur kecerahan (rata-rata luminansi) ±1,5×/detik — murah, 24×32 piksel. */
    function sampleLight(ts) {
      if (ts - state.lumAt < 700 || !video.videoWidth) return;
      state.lumAt = ts;
      try {
        pctx.drawImage(video, 0, 0, 24, 32);
        const d = pctx.getImageData(0, 0, 24, 32).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        state.lum = sum / (d.length / 4);
      } catch (e) { state.lum = null; }
      updateQuality();
    }

    function updateQuality() {
      const L = state.lum;
      let q = "good", tip = "Tahan posisi, lalu ketuk tombol";
      let lt = "☀️ Cahaya baik", lc = "ok";
      if (!state.ready) { q = "wait"; tip = "Menyiapkan kamera…"; lt = "☀️ Cahaya…"; lc = ""; }
      else if (L != null && L < 12) { q = "bad"; tip = "Kamera tertutup / terlalu gelap"; lt = "🌑 Gelap sekali"; lc = "bad"; }
      else if (L != null && L < 55) { q = "warn"; tip = "Kurang terang — cari tempat lebih terang"; lt = "🌗 Kurang terang"; lc = "warn"; }
      else if (L != null && L > 215) { q = "warn"; tip = "Terlalu silau — jangan menghadap cahaya langsung"; lt = "🔆 Terlalu terang"; lc = "warn"; }
      else if (state.addressPending) { q = "warn"; tip = "Mencari alamat…"; }
      stage.dataset.q = q;
      state.quality = q;
      tipTxt.textContent = tip; tipEl.dataset.q = q;
      lightChip.textContent = lt; lightChip.className = "att-chip" + (lc ? " att-chip--" + lc : "");
      refreshShootBtn();
    }

    function stopCamera() {
      state.stopped = true;
      cancelCount();
      if (state.raf) cancelAnimationFrame(state.raf);
      state.raf = 0;
      if (state.stream) { state.stream.getTracks().forEach((t) => t.stop()); state.stream = null; }
      video.srcObject = null;
    }

    function loop(ts) {
      if (state.stopped) return;
      const modal = document.getElementById("attendance-modal");
      if (!canvas.isConnected || (modal && modal.hidden)) { stopCamera(); return; }
      if (ts - state.lastDraw > 66) { state.lastDraw = ts; drawFrame(state.facing === "user"); }
      sampleLight(ts);
      state.raf = requestAnimationFrame(loop);
    }

    function refreshShootBtn() {
      shootBtn.disabled = !(state.ready && !state.addressPending && state.quality !== "bad") && !state.counting;
    }

    async function startStream() {
      state.ready = false; state.lum = null; state.quality = "wait"; updateQuality();
      msg.hidden = false; msg.textContent = "Menyiapkan kamera…";
      torchBtn.hidden = true; state.torch = false; torchBtn.setAttribute("aria-pressed", "false");
      if (state.stream) { state.stream.getTracks().forEach((t) => t.stop()); state.stream = null; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        msg.textContent = "Browser ini tidak mendukung kamera, atau halaman tidak dibuka lewat HTTPS. Absen foto tidak dapat dilakukan.";
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: state.facing }, width: { ideal: 1080 }, height: { ideal: 1440 } }, audio: false
        });
        if (state.stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        state.stream = stream; video.srcObject = stream;
        await video.play().catch(() => {});
        state.ready = true; msg.hidden = true;
        state.stopped = false;
        try {
          const caps = stream.getVideoTracks()[0].getCapabilities ? stream.getVideoTracks()[0].getCapabilities() : {};
          torchBtn.hidden = !caps.torch;
        } catch (e) { torchBtn.hidden = true; }
        if (!state.raf) state.raf = requestAnimationFrame(loop);
        updateQuality();
      } catch (err) {
        msg.hidden = false; msg.textContent = cameraErrorMessage(err);
        tipTxt.textContent = "Kamera tidak tersedia";
      }
    }

    // Alamat dicari paralel dengan kamera.
    reverseGeocode(meta.lat, meta.lon).then((a) => {
      state.address = a; state.addressPending = false; updateQuality();
    });

    function showReview(dataUrl) {
      state.shot = { dataUrl, at: Date.now(), address: state.address, heading: compassHeading };
      shotImg.src = dataUrl; shotImg.hidden = false; canvas.hidden = true;
      stage.dataset.q = "done";
      liveBox.hidden = true; reviewActions.hidden = false;
    }

    function retake() {
      state.shot = null; state.code = genCode();
      shotImg.hidden = true; canvas.hidden = false;
      reviewActions.hidden = true; liveBox.hidden = false;
      state.stopped = false; state.raf = 0;
      startStream();
    }

    function cancelCount() {
      if (state.counting) { clearInterval(state.counting); state.counting = null; }
      countEl.hidden = true;
      shootBtn.classList.remove("is-counting");
    }

    function shootNow() {
      cancelCount();
      if (!drawFrame(false)) return;                  // hasil foto TIDAK dicerminkan
      flashEl.classList.remove("is-on"); void flashEl.offsetWidth; flashEl.classList.add("is-on");
      try { if (navigator.vibrate) navigator.vibrate(35); } catch (e) { /* abaikan */ }
      const url = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
      stopCamera();
      showReview(url);
    }

    function startShoot() {
      if (state.counting) { cancelCount(); refreshShootBtn(); return; }   // ketuk lagi = batal
      if (!state.timer) { shootNow(); return; }
      let n = state.timer;
      countEl.hidden = false; countEl.textContent = n;
      shootBtn.classList.add("is-counting");
      state.counting = setInterval(() => {
        n--;
        if (n <= 0) { shootNow(); return; }
        countEl.textContent = n;
        countEl.classList.remove("tick"); void countEl.offsetWidth; countEl.classList.add("tick");
      }, 1000);
    }

    container.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn || (btn.disabled && !(btn.dataset.act === "shoot" && state.counting))) return;
      const act = btn.dataset.act;
      if (act === "shoot") {
        startShoot();
      } else if (act === "flip") {
        cancelCount();
        state.facing = state.facing === "user" ? "environment" : "user";
        startStream();
      } else if (act === "timer") {
        state.timer = state.timer ? 0 : 3;
        btn.setAttribute("aria-pressed", String(!!state.timer));
        btn.querySelector("b").textContent = state.timer ? "3 dtk" : "Off";
      } else if (act === "torch") {
        try {
          state.torch = !state.torch;
          await state.stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: state.torch }] });
          btn.setAttribute("aria-pressed", String(state.torch));
        } catch (err) { state.torch = false; btn.hidden = true; }
      } else if (act === "retake") {
        retake();
      } else if (act === "back") {
        stopCamera();
        opts.onCancel && opts.onCancel();
      } else if (act === "use") {
        if (!state.shot) return;
        if (Date.now() - state.shot.at > MAX_PREVIEW_AGE_MS) {
          if (typeof showToast === "function") showToast("Foto sudah lebih dari 2 menit. Silakan ambil ulang.", "error");
          retake(); return;
        }
        useBtn.disabled = true; useBtn.textContent = "Menyimpan…";
        try {
          const id = "ph_" + Date.now().toString(36) + "_" + state.code.slice(0, 5);
          await savePhoto({
            id, dataUrl: state.shot.dataUrl, code: state.code, type,
            userId: user && user.id, createdAt: state.shot.at, address: state.shot.address,
            lat: meta.lat, lon: meta.lon
          });
          opts.onDone && opts.onDone({
            id, code: state.code, address: state.shot.address,
            heading: state.shot.heading, capturedAt: state.shot.at
          });
        } catch (err) {
          useBtn.disabled = false;
          useBtn.textContent = type === "check-in" ? "✅ Gunakan Foto & Absen Masuk" : "✅ Gunakan Foto & Absen Pulang";
          if (typeof showToast === "function") showToast((err && err.message) || "Gagal menyimpan foto.", "error");
        }
      }
    });

    updateQuality();
    startStream();
  }

  /* ---------------------------- Penampil foto ---------------------------- */
  function ensureViewer() {
    let ov = document.getElementById("photo-viewer-modal");
    if (ov) return ov;
    ov = document.createElement("div");
    ov.id = "photo-viewer-modal";
    ov.className = "modal-overlay";
    ov.hidden = true;
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.innerHTML = `
      <div class="modal photo-viewer">
        <div class="modal__head"><h2 id="photo-viewer-title">Foto Absen</h2><button class="icon-btn" type="button" id="photo-viewer-close" aria-label="Tutup">✕</button></div>
        <div id="photo-viewer-body" class="photo-viewer__body"></div>
      </div>`;
    document.body.appendChild(ov);
    ov.addEventListener("click", (e) => { if (e.target === ov) Modal.hide("photo-viewer-modal"); });
    ov.querySelector("#photo-viewer-close").addEventListener("click", () => Modal.hide("photo-viewer-modal"));
    return ov;
  }

  function view(photoId, title) {
    const ov = ensureViewer();
    ov.querySelector("#photo-viewer-title").textContent = title || "Foto Absen";
    const body = ov.querySelector("#photo-viewer-body");
    body.innerHTML = '<p class="text-muted text-sm">Memuat foto…</p>';
    Modal.show("photo-viewer-modal");
    getPhoto(photoId).then((rec) => {
      if (!rec) {
        body.innerHTML = '<p class="text-muted text-sm">Foto tidak ditemukan di perangkat ini. Foto hanya tersimpan di HP/browser yang dipakai saat absen.</p>';
        return;
      }
      body.innerHTML = `
        <img src="${rec.dataUrl}" alt="Foto absen" class="photo-viewer__img" />
        <a class="btn btn--ghost btn--block mt-1" href="${rec.dataUrl}" download="absen-${escapeHtmlLocal(rec.code)}.jpg">⬇️ Unduh Foto</a>`;
    }).catch(() => {
      body.innerHTML = '<p class="text-muted text-sm">Gagal membuka foto.</p>';
    });
  }

  /** HTML tombol "📷 Masuk / 📷 Pulang" untuk satu record absensi. */
  function buttonsHtml(record, who) {
    const out = [];
    const label = who ? " — " + escapeHtmlLocal(who) : "";
    if (record.checkInPhoto) out.push(`<button type="button" class="btn btn--ghost btn--sm" data-photo="${escapeHtmlLocal(record.checkInPhoto)}" data-photo-title="Foto Masuk${label}">📷 Masuk</button>`);
    if (record.checkOutPhoto) out.push(`<button type="button" class="btn btn--ghost btn--sm" data-photo="${escapeHtmlLocal(record.checkOutPhoto)}" data-photo-title="Foto Pulang${label}">📷 Pulang</button>`);
    return out.join(" ");
  }

  function bindViewButtons(root) {
    root.querySelectorAll("[data-photo]").forEach((btn) => {
      btn.addEventListener("click", () => view(btn.dataset.photo, btn.dataset.photoTitle));
    });
  }

  return { open, view, buttonsHtml, bindViewButtons, getPhoto };
})();
