/* ==========================================================================
   PT. DIGITAL PRG — ABSEN FOTO v51 "Neural Lens" (kamera + Mode Cantik + stempel jam/lokasi)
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

  /* ---------------------------- Mode Cantik (v51) ----------------------------
     Filter kulit real-time ala kamera sosial media, 100% di kanvas 2D (tanpa
     library, tanpa unggah ke server). TIDAK mengubah bentuk wajah — hanya:
       • haluskan kulit (blend versi blur ke area kulit, tekstur tetap ada)
       • cerahkan, hangatkan & semburat pipi (lapisan 'screen' / 'soft-light')
       • glow lembut (bloom tipis)
     Area kulit dideteksi lewat warna (YCbCr) pada gambar mini 96×128, lalu
     dihaluskan tepinya. Bila browser punya FaceDetector, area dibatasi ke
     sekitar wajah supaya dinding/tangan berwarna kulit tidak ikut diproses.
     Efek ikut tertulis di foto hasil (kanvas yang sama dengan stempel).
     -------------------------------------------------------------------------- */
  const BEAUTY_KEY = "att_beauty_v51";
  const PRESETS = [
    { id: "natural",   label: "Natural",  sm: 0.50, br: 0.30, wm: 0.25, bl: 0.18, gl: 0.25 },
    { id: "glow",      label: "Glow",     sm: 0.55, br: 0.48, wm: 0.35, bl: 0.28, gl: 0.60 },
    { id: "porcelain", label: "Porselen", sm: 0.72, br: 0.58, wm: 0.04, bl: 0.14, gl: 0.35 },
    { id: "rosy",      label: "Rosy",     sm: 0.50, br: 0.30, wm: 0.22, bl: 0.55, gl: 0.30 },
    { id: "warm",      label: "Hangat",   sm: 0.45, br: 0.26, wm: 0.60, bl: 0.25, gl: 0.25 }
  ];
  const BEAUTY_DEFAULT = { on: true, preset: "natural", level: 60 };

  function loadBeautyPrefs() {
    try {
      const o = JSON.parse(localStorage.getItem(BEAUTY_KEY) || "null");
      if (o && typeof o === "object") {
        return {
          on: o.on !== false,
          preset: PRESETS.some((p) => p.id === o.preset) ? o.preset : BEAUTY_DEFAULT.preset,
          level: Math.max(0, Math.min(100, Number(o.level))) || (o.level === 0 ? 0 : BEAUTY_DEFAULT.level)
        };
      }
    } catch (e) { /* storage bisa diblokir */ }
    return Object.assign({}, BEAUTY_DEFAULT);
  }
  function saveBeautyPrefs(p) { try { localStorage.setItem(BEAUTY_KEY, JSON.stringify(p)); } catch (e) { /* abaikan */ } }

  /** Parameter efektif: preset × (intensitas / 60), dibatasi supaya tidak lebay. */
  function beautyParams(prefs) {
    if (!prefs.on || prefs.level <= 0) return null;
    const p = PRESETS.find((x) => x.id === prefs.preset) || PRESETS[0];
    const k = prefs.level / 60, cap = (v, m) => Math.min(m, v * k);
    return { sm: cap(p.sm, 0.82), br: cap(p.br, 0.8), wm: cap(p.wm, 0.8), bl: cap(p.bl, 0.8), gl: cap(p.gl, 0.9) };
  }

  function createBeauty() {
    const W = 96, H = 128;
    const mk = (w, h, read) => {
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d", read ? { willReadFrequently: true } : undefined);
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
      return { c, x };
    };
    // Turun skala bertahap (maks 2× per langkah) supaya hasilnya rata-rata, bukan loncat piksel.
    const half = mk(384, 512), quarter = mk(192, 256), tiny = mk(W, H, true);
    const mask = mk(W, H), soft = mk(192, 256), tone = mk(W, H);
    const md = mask.x.createImageData(W, H);
    for (let i = 0; i < md.data.length; i += 4) { md.data[i] = md.data[i + 1] = md.data[i + 2] = 255; }

    function buildMask(px, face) {
      const d = md.data;
      // Tanpa deteksi wajah: pakai "prior" selfie (wajah umumnya di tengah-atas) — area luar tetap
      // diproses tipis (floor) supaya leher/tangan tidak beda warna, tetapi dinding di tepi tidak ikut kabur.
      let rx = 0.6, ry = 0.62, fcx = 0.5, fcy = 0.42, floor = 0.3;
      if (face) { rx = Math.max(0.12, face.w * 0.85); ry = Math.max(0.15, face.h * 0.95); fcx = face.cx; fcy = face.cy; floor = 0; }
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4, r = px[i], g = px[i + 1], b = px[i + 2];
          const Y = 0.299 * r + 0.587 * g + 0.114 * b;
          const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
          const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
          const dx = (cb - 106) / 24, dy = (cr - 152) / 22, dd = dx * dx + dy * dy;
          let a = dd <= 0.55 ? 1 : dd >= 1.35 ? 0 : 1 - (dd - 0.55) / 0.8;
          if (a > 0) {
            if (Y < 40) a *= Math.max(0, (Y - 22) / 18);
            else if (Y > 240) a *= Math.max(0, (250 - Y) / 10);
            const rg = (r - g + 4) / 12; if (rg < 1) a *= rg < 0 ? 0 : rg;
            const ex = (x / W - fcx) / rx, ey = (y / H - fcy) / ry, fd = ex * ex + ey * ey;
            a *= fd <= 1 ? 1 : Math.max(floor, fd >= 2.2 ? 0 : 1 - (fd - 1) / 1.2);
          }
          d[i + 3] = a * 255;
        }
      }
      mask.x.putImageData(md, 0, 0);
    }

    function toneLayer(main, cw, ch, color, op, alpha) {
      if (alpha <= 0.004) return;
      const t = tone.x;
      t.globalCompositeOperation = "source-over"; t.clearRect(0, 0, W, H);
      t.drawImage(mask.c, 0, 0);
      t.globalCompositeOperation = "source-in"; t.fillStyle = color; t.fillRect(0, 0, W, H);
      t.globalCompositeOperation = "source-over";
      main.globalCompositeOperation = op; main.globalAlpha = alpha;
      main.drawImage(tone.c, 0, 0, cw, ch);
    }

    /** main = konteks kanvas 768×1024 yang sudah berisi frame video (tanpa stempel). */
    function apply(main, cw, ch, p, face) {
      half.x.drawImage(main.canvas, 0, 0, 384, 512);
      quarter.x.drawImage(half.c, 0, 0, 192, 256);
      tiny.x.drawImage(quarter.c, 0, 0, W, H);
      buildMask(tiny.x.getImageData(0, 0, W, H).data, face);

      main.save();
      // 1) Haluskan kulit: versi blur, hanya di area kulit, dicampur sebagian (tekstur tetap terlihat).
      if (p.sm > 0.01) {
        const s = soft.x;
        s.globalCompositeOperation = "source-over"; s.globalAlpha = 1; s.clearRect(0, 0, 192, 256);
        s.drawImage(quarter.c, 0, 0);
        if (p.sm > 0.5) { s.globalAlpha = Math.min(0.5, (p.sm - 0.5) * 1.8); s.drawImage(tiny.c, 0, 0, 192, 256); s.globalAlpha = 1; }
        s.globalCompositeOperation = "destination-in"; s.drawImage(mask.c, 0, 0, 192, 256);
        s.globalCompositeOperation = "source-over";
        main.globalAlpha = p.sm; main.drawImage(soft.c, 0, 0, cw, ch);
      }
      // 2) Cerah, hangat, semburat pipi (lapisan warna bermasker kulit).
      toneLayer(main, cw, ch, "rgb(255,236,226)", "screen", p.br * 0.30);
      toneLayer(main, cw, ch, "rgb(255,196,150)", "soft-light", p.wm * 0.55);
      toneLayer(main, cw, ch, "rgb(255,92,130)", "soft-light", p.bl * 0.50);
      // 3) Glow lembut: bloom tipis dari versi blur seluruh frame.
      if (p.gl > 0.01) { main.globalCompositeOperation = "screen"; main.globalAlpha = p.gl * 0.13; main.drawImage(quarter.c, 0, 0, cw, ch); }
      main.restore();
    }
    return { apply };
  }

  /* ---------------------------- Kamera ---------------------------- */
  function cameraErrorMessage(err) {
    const name = err && err.name;
    if (name === "NotAllowedError" || name === "SecurityError") return "Izin kamera ditolak. Aktifkan izin kamera untuk browser ini di pengaturan HP, lalu coba lagi.";
    if (name === "NotFoundError" || name === "OverconstrainedError") return "Kamera tidak ditemukan di perangkat ini.";
    if (name === "NotReadableError") return "Kamera sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.";
    return "Kamera tidak dapat dibuka. Pastikan halaman dibuka lewat HTTPS dan izin kamera aktif.";
  }

  const svg = (d, extra) => '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || "") + ">" + d + "</svg>";
  const CHIP_GPS = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';
  const CHIP_PIN = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/></svg>';
  const CHIP_SUN = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const ICO_BACK = svg('<path d="m15 5-7 7 7 7"/>');
  const ICO_FLIP = svg('<path d="M20 7h-9a5 5 0 0 0-5 5v1"/><path d="m17 4 3 3-3 3"/><path d="M4 17h9a5 5 0 0 0 5-5v-1"/><path d="m7 20-3-3 3-3"/>');
  const ICO_TIMER = svg('<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5"/><path d="M9.5 2.5h5"/>');
  const ICO_BOLT = svg('<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/>');
  const ICO_SPARK = svg('<path d="M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7z"/><path d="M19 15.5c.2 1.6.9 2.3 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.2 2.3-.9 2.5-2.5z"/>');

  /**
   * Pengambil foto absen v51 "Neural Lens":
   *  - kamera layar penuh bergaya HUD, bingkai wajah yang mengikuti wajah (bila FaceDetector ada)
   *  - Mode Cantik real-time (5 preset + intensitas), ikut tertulis di foto
   *  - kanvas 3:4 tetap; preview selfie dicerminkan, hasil foto TIDAK dicerminkan
   *  - indikator cahaya/GPS/jarak, timer 3 detik, lampu senter, getar & kilatan saat jepret
   */
  function open(opts) {
    startCompass(); // harus sinkron dari tap pengguna (syarat iOS)
    loadLogo();

    const { container, type, user, meta } = opts;
    // Perbaikan bug lama: listener klik dari pembukaan kamera sebelumnya menumpuk di container yang sama.
    if (container.__attAbort) container.__attAbort.abort();
    const abort = container.__attAbort = new AbortController();

    const state = {
      stream: null, raf: 0, stopped: false, facing: "user",
      address: "", addressPending: true, code: genCode(),
      ready: false, lastDraw: 0, shot: null,
      lum: null, lumAt: 0, timer: 0, counting: null, torch: false,
      beauty: loadBeautyPrefs(), beautyBroken: false, cost: 0,
      face: null, faceAt: 0, faceMiss: 0, detecting: false, detectAt: 0, detector: null, faceSupport: false
    };
    const acc = Math.round(meta.accuracy || 0);
    const accCls = acc <= 10 ? "ok" : acc <= 25 ? "warn" : "bad";
    const isIn = type === "check-in";
    const useLabel = isIn ? "Gunakan Foto &amp; Absen Masuk" : "Gunakan Foto &amp; Absen Pulang";
    const who = escapeHtmlLocal((user && (user.name || user.fullName)) || "Karyawan");
    const presetsHtml = PRESETS.map((p) =>
      `<button type="button" class="lx-preset" data-preset="${p.id}" role="radio" aria-checked="false"><span class="lx-sw lx-sw--${p.id}"></span><em>${p.label}</em></button>`).join("");

    container.innerHTML = `
      <div class="lx" data-type="${isIn ? "in" : "out"}">
        <header class="lx-top">
          <button type="button" class="lx-icon" data-act="back" aria-label="Kembali">${ICO_BACK}</button>
          <div class="lx-title">
            <small>VERIFIKASI WAJAH · ${who}</small>
            <b>${isIn ? "Absen Masuk" : "Absen Pulang"}</b>
          </div>
          <div class="lx-live"><i></i>LIVE</div>
        </header>

        <div class="lx-tip" id="att-tip" role="status" aria-live="polite"><i></i><span>Menyiapkan kamera…</span></div>

        <div class="lx-chips">
          <span class="lx-chip lx-chip--${accCls}">${CHIP_GPS} GPS ±${acc} m</span>
          <span class="lx-chip lx-chip--ok">${CHIP_PIN} ${Number(meta.distance || 0).toFixed(1)} m dari titik</span>
          <span class="lx-chip" data-chip="light">${CHIP_SUN} Cahaya…</span>
          <button type="button" class="lx-chip lx-chip--btn" data-act="torch" hidden aria-pressed="false">${ICO_BOLT.replace('width="22" height="22"', 'width="13" height="13"')} Lampu</button>
        </div>

        <div class="lx-wrap">
          <div class="lx-stage" data-q="wait" data-face="na">
            <canvas class="lx-canvas" width="768" height="1024"></canvas>
            <img class="lx-shot" alt="Hasil foto absen" hidden />
            <div class="lx-hud" aria-hidden="true">
              <div class="lx-face">
                <svg viewBox="0 0 100 130" preserveAspectRatio="none"><ellipse class="lx-ring" cx="50" cy="65" rx="48" ry="63" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="3 9" vector-effect="non-scaling-stroke" stroke-linecap="round"/><ellipse cx="50" cy="65" rx="48" ry="63" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>
                <span class="lx-mesh"></span><span class="lx-sweep"></span>
                <span class="lx-tick lx-tick--t"></span><span class="lx-tick lx-tick--b"></span><span class="lx-tick lx-tick--l"></span><span class="lx-tick lx-tick--r"></span>
                <em class="lx-tag">FACE LOCK</em>
              </div>
            </div>
            <div class="lx-seal" hidden aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="m16 27 7 7 14-15"/></svg></div>
            <div class="lx-count" hidden></div>
            <div class="lx-flash"></div>
            <div class="lx-msg" role="status">Menyiapkan kamera…</div>
          </div>
        </div>

        <div class="lx-dock" data-step="live">
          <section class="lx-beauty" data-on="${state.beauty.on}">
            <div class="lx-beauty__head">
              <span class="lx-beauty__t">${ICO_SPARK.replace('width="22" height="22"', 'width="16" height="16"')} Mode Cantik <small data-lv></small></span>
              <button type="button" class="lx-switch" role="switch" aria-checked="${state.beauty.on}" data-act="beauty" aria-label="Mode Cantik"><i></i></button>
            </div>
            <div class="lx-beauty__body"><div>
              <div class="lx-presets" role="radiogroup" aria-label="Gaya filter">${presetsHtml}</div>
              <label class="lx-level"><span>Intensitas</span><input type="range" min="0" max="100" step="1" value="${state.beauty.level}" aria-label="Intensitas Mode Cantik" /><output>${state.beauty.level}%</output></label>
            </div></div>
          </section>
          <div class="lx-bar">
            <button type="button" class="lx-ib" data-act="flip" aria-label="Ganti kamera"><span>${ICO_FLIP}</span><em>Putar</em></button>
            <button type="button" class="lx-shutter" data-act="shoot" disabled aria-label="Ambil foto">
              <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="lx-shutter__trk" cx="50" cy="50" r="46"/><circle class="lx-shutter__prg" cx="50" cy="50" r="46" pathLength="100"/></svg><i></i>
            </button>
            <button type="button" class="lx-ib" data-act="timer" aria-pressed="false" aria-label="Timer 3 detik"><span>${ICO_TIMER}</span><em>Timer <b>Off</b></em></button>
          </div>
        </div>

        <div class="lx-review" data-step="review" hidden>
          <div class="lx-ok"><span class="lx-ok__ic">✓</span><div><b>Foto siap diverifikasi</b><small data-ok-meta></small></div></div>
          <button type="button" class="lx-btn lx-btn--primary" data-act="use">${useLabel}</button>
          <button type="button" class="lx-btn lx-btn--ghost" data-act="retake">↺ Ulangi Foto</button>
        </div>
      </div>`;

    const $ = (sel) => container.querySelector(sel);
    const stage = $(".lx-stage"), canvas = $(".lx-canvas"), shotImg = $(".lx-shot");
    const msg = $(".lx-msg"), countEl = $(".lx-count"), flashEl = $(".lx-flash"), sealEl = $(".lx-seal");
    const faceEl = $(".lx-face");
    const liveBox = $('[data-step="live"]'), reviewActions = $('[data-step="review"]');
    const shootBtn = $('[data-act="shoot"]'), useBtn = $('[data-act="use"]');
    const torchBtn = $('[data-act="torch"]');
    const tipEl = $("#att-tip"), tipTxt = tipEl.querySelector("span"), lightChip = $('[data-chip="light"]');
    const beautyBox = $(".lx-beauty"), beautySwitch = $('[data-act="beauty"]'), levelInput = $(".lx-level input"), levelOut = $(".lx-level output");
    const lvTag = $("[data-lv]"), okMeta = $("[data-ok-meta]");
    const ctx = canvas.getContext("2d");
    const video = document.createElement("video");
    video.setAttribute("playsinline", ""); video.muted = true; video.autoplay = true;
    const probe = document.createElement("canvas"); probe.width = 24; probe.height = 32;
    const pctx = probe.getContext("2d", { willReadFrequently: true });
    const beauty = createBeauty();

    // Deteksi wajah (opsional): hanya aktif bila browser menyediakan FaceDetector.
    try {
      if ("FaceDetector" in window) { state.detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 }); state.faceSupport = true; }
    } catch (e) { state.detector = null; state.faceSupport = false; }
    stage.dataset.face = state.faceSupport ? "none" : "na";

    /* ---- Mode Cantik: UI ---- */
    function beautyLabel() {
      const p = PRESETS.find((x) => x.id === state.beauty.preset) || PRESETS[0];
      return p.label + " " + state.beauty.level + "%";
    }
    function refreshBeautyUi() {
      const b = state.beauty;
      beautyBox.dataset.on = String(b.on);
      beautySwitch.setAttribute("aria-checked", String(b.on));
      container.querySelectorAll(".lx-preset").forEach((el) => {
        const on = el.dataset.preset === b.preset;
        el.classList.toggle("is-on", on); el.setAttribute("aria-checked", String(on));
      });
      levelOut.textContent = b.level + "%"; levelInput.value = b.level;
      levelInput.style.setProperty("--p", b.level + "%");
      lvTag.textContent = b.on && b.level > 0 ? "· " + beautyLabel() : "";
    }
    refreshBeautyUi();

    function stamp(now) {
      return {
        now, lat: meta.lat, lon: meta.lon, accuracy: meta.accuracy, distance: meta.distance,
        heading: compassHeading, address: state.address, addressPending: state.addressPending,
        type, name: (user && (user.name || user.fullName)) || "Karyawan",
        userId: user && (user.username || user.employeeId || user.id) || "", code: state.code
      };
    }

    /** Wajah (koordinat ternormalisasi kanvas) untuk orientasi yang sedang digambar. */
    function faceFor(mirror) {
      const f = state.face;
      if (!f || performance.now() - state.faceAt > 1200) return null;
      return { cx: mirror ? 1 - f.cx : f.cx, cy: f.cy, w: f.w, h: f.h };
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
      const bp = state.beautyBroken ? null : beautyParams(state.beauty);
      if (bp) {
        const t0 = performance.now();
        try { beauty.apply(ctx, cw, ch, bp, faceFor(mirror)); }
        catch (e) { state.beautyBroken = true; }
        state.cost = state.cost * 0.8 + (performance.now() - t0) * 0.2;
      }
      drawStamp(ctx, cw, ch, stamp(new Date()));
      return true;
    }

    /** Cari wajah ±4×/detik (bila didukung) → HUD mengikuti wajah & Mode Cantik dibatasi ke area wajah. */
    function detectFace(ts) {
      if (!state.detector || state.detecting || !state.ready || ts - state.detectAt < 260 || video.readyState < 2) return;
      state.detecting = true; state.detectAt = ts;
      state.detector.detect(video).then((faces) => {
        const vw = video.videoWidth, vh = video.videoHeight, cw = canvas.width, ch = canvas.height;
        if (!faces || !faces.length || !vw) {
          if (++state.faceMiss >= 3) { state.face = null; setFaceUi(false); }
          return;
        }
        state.faceMiss = 0;
        const bb = faces.reduce((a, b) => (b.boundingBox.width * b.boundingBox.height > a.boundingBox.width * a.boundingBox.height ? b : a)).boundingBox;
        const sc = Math.max(cw / vw, ch / vh), ox = (vw - cw / sc) / 2, oy = (vh - ch / sc) / 2;
        const n = { cx: ((bb.x + bb.width / 2 - ox) * sc) / cw, cy: ((bb.y + bb.height / 2 - oy) * sc) / ch, w: (bb.width * sc) / cw, h: (bb.height * sc) / ch };
        const p = state.face;
        state.face = p ? { cx: p.cx + (n.cx - p.cx) * 0.55, cy: p.cy + (n.cy - p.cy) * 0.55, w: p.w + (n.w - p.w) * 0.4, h: p.h + (n.h - p.h) * 0.4 } : n;
        state.faceAt = performance.now();
        setFaceUi(true);
      }).catch(() => { state.detector = null; state.faceSupport = false; stage.dataset.face = "na"; })
        .finally(() => { state.detecting = false; });
    }
    function setFaceUi(found) {
      if (!state.faceSupport) return;
      const mirror = state.facing === "user";
      if (found && state.face) {
        const f = state.face, cx = mirror ? 1 - f.cx : f.cx;
        const w = Math.min(0.9, f.w * 1.3), h = Math.min(0.75, f.h * 1.45);
        faceEl.style.setProperty("--fx", (cx * 100).toFixed(1) + "%");
        faceEl.style.setProperty("--fy", ((f.cy - f.h * 0.05) * 100).toFixed(1) + "%");
        faceEl.style.setProperty("--fw", (w * 100).toFixed(1) + "%");
        faceEl.style.setProperty("--fh", (h * 100).toFixed(1) + "%");
      } else {
        ["--fx", "--fy", "--fw", "--fh"].forEach((k) => faceEl.style.removeProperty(k));
      }
      const v = found ? "found" : "none";
      if (stage.dataset.face !== v) { stage.dataset.face = v; updateQuality(); }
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
      let lt = "Cahaya baik", lc = "ok";
      const faceState = stage.dataset.face;
      if (!state.ready) { q = "wait"; tip = "Menyiapkan kamera…"; lt = "Cahaya…"; lc = ""; }
      else if (L != null && L < 12) { q = "bad"; tip = "Kamera tertutup / terlalu gelap"; lt = "Gelap sekali"; lc = "bad"; }
      else if (L != null && L < 55) { q = "warn"; tip = "Kurang terang — cari tempat lebih terang"; lt = "Kurang terang"; lc = "warn"; }
      else if (L != null && L > 215) { q = "warn"; tip = "Terlalu silau — jangan menghadap cahaya langsung"; lt = "Terlalu terang"; lc = "warn"; }
      else if (state.addressPending) { q = "warn"; tip = "Mencari alamat…"; }
      else if (faceState === "none") { q = "warn"; tip = "Arahkan wajah ke dalam bingkai"; }
      else if (faceState === "found") { tip = "Wajah terkunci — tahan posisi, lalu ketuk tombol"; }
      stage.dataset.q = q;
      state.quality = q;
      tipTxt.textContent = tip; tipEl.dataset.q = q;
      lightChip.innerHTML = CHIP_SUN + " " + lt; lightChip.className = "lx-chip" + (lc ? " lx-chip--" + lc : "");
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
      // Bila efek terasa berat di HP lawas, turunkan frame rate preview otomatis.
      const gap = state.cost > 38 ? 120 : state.cost > 22 ? 90 : 66;
      if (ts - state.lastDraw > gap) { state.lastDraw = ts; drawFrame(state.facing === "user"); }
      sampleLight(ts);
      detectFace(ts);
      state.raf = requestAnimationFrame(loop);
    }

    function refreshShootBtn() {
      shootBtn.disabled = !(state.ready && !state.addressPending && state.quality !== "bad") && !state.counting;
    }

    async function startStream() {
      state.ready = false; state.lum = null; state.quality = "wait"; state.face = null; updateQuality();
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
      const b = state.beauty, usedBeauty = b.on && b.level > 0 && !state.beautyBroken;
      state.shot = { dataUrl, at: Date.now(), address: state.address, heading: compassHeading };
      shotImg.src = dataUrl; shotImg.hidden = false; canvas.hidden = true;
      stage.dataset.q = "done";
      okMeta.textContent = "Kode " + state.code + (usedBeauty ? " · Filter " + beautyLabel() : " · Tanpa filter");
      liveBox.hidden = true; reviewActions.hidden = false;
      tipTxt.textContent = "Foto siap — periksa wajah & stempel terbaca jelas"; tipEl.dataset.q = "good";
      sealEl.hidden = false; sealEl.classList.remove("is-on"); void sealEl.offsetWidth; sealEl.classList.add("is-on");
    }

    function retake() {
      state.shot = null; state.code = genCode();
      shotImg.hidden = true; canvas.hidden = false; sealEl.hidden = true;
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
      shootBtn.style.setProperty("--dur", n + "s");
      shootBtn.classList.remove("is-counting"); void shootBtn.offsetWidth; shootBtn.classList.add("is-counting");
      state.counting = setInterval(() => {
        n--;
        if (n <= 0) { shootNow(); return; }
        countEl.textContent = n;
        countEl.classList.remove("tick"); void countEl.offsetWidth; countEl.classList.add("tick");
      }, 1000);
    }

    // Slider intensitas (input langsung, simpan tiap geser).
    levelInput.addEventListener("input", () => {
      state.beauty.level = Number(levelInput.value);
      if (state.beauty.level > 0 && !state.beauty.on) state.beauty.on = true;
      saveBeautyPrefs(state.beauty); refreshBeautyUi();
    }, { signal: abort.signal });

    container.addEventListener("click", async (e) => {
      const pre = e.target.closest("[data-preset]");
      if (pre) {
        state.beauty.preset = pre.dataset.preset; state.beauty.on = true;
        if (state.beauty.level <= 0) state.beauty.level = 60;
        saveBeautyPrefs(state.beauty); refreshBeautyUi();
        return;
      }
      const btn = e.target.closest("[data-act]");
      if (!btn || (btn.disabled && !(btn.dataset.act === "shoot" && state.counting))) return;
      const act = btn.dataset.act;
      if (act === "shoot") {
        startShoot();
      } else if (act === "beauty") {
        state.beauty.on = !state.beauty.on;
        if (state.beauty.on && state.beauty.level <= 0) state.beauty.level = 60;
        saveBeautyPrefs(state.beauty); refreshBeautyUi();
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
          useBtn.innerHTML = useLabel;
          if (typeof showToast === "function") showToast((err && err.message) || "Gagal menyimpan foto.", "error");
        }
      }
    }, { signal: abort.signal });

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
