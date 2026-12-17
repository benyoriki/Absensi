/* ==========================================================================
   PT. DIGITAL PRG — ABSEN FOTO v54 "Neural Lens 4" (kamera + Mode Cantik + stempel jam/lokasi)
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
  const JPEG_QUALITY = 0.88;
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
   * Template foto v52 "Slim Glass": panel kaca RAMPING di dasar (± 24% tinggi foto, dulu ± 37%)
   * supaya wajah & leher tetap terlihat. Isi sama: logo + nama, jam besar + detik, tanggal & hari,
   * lencana jenis absen, alamat, koordinat + arah kompas, karyawan, akurasi GPS, jarak,
   * pengembang + kode verifikasi. Tanpa header di atas (area atas dipakai UI kamera).
   * Semua diukur dari u (skala) sehingga rapi di berbagai ukuran. Mengembalikan posisi atas
   * panel (0–1) agar UI bisa menaruh kontrol tepat di atasnya.
   */
  function drawStamp(ctx, w, h, d) {
    const u = Math.min(w / 720, h / 960);
    const pad = 22 * u, ip = 20 * u, px = pad, pw = w - pad * 2, innerW = pw - ip * 2;
    const now = d.now;
    const checkIn = d.type === "check-in";
    const accent = checkIn ? "#2DD4BF" : "#FBBF24";
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";

    ctx.font = "600 " + (21 * u) + "px " + FONT;
    const addrText = d.address || (d.addressPending ? "Mencari alamat…" : "Alamat tidak tersedia (tanpa koneksi internet)");
    const addrLines = wrapLines(ctx, addrText, innerW - 30 * u, 2);
    const ls = 34 * u, headH = ls + 6 * u + 70 * u, addrLH = 27 * u, coordH = 24 * u, statH = 50 * u, footH = 32 * u;
    const ph = ip + headH + 6 * u + addrLines.length * addrLH + coordH + 8 * u + statH + footH;
    const py = h - pad - ph;

    // Panel kaca
    let g = ctx.createLinearGradient(0, py, 0, py + ph);
    g.addColorStop(0, "rgba(8,14,44,.58)"); g.addColorStop(1, "rgba(5,9,30,.84)");
    ctx.fillStyle = g; roundRect(ctx, px, py, pw, ph, 26 * u); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.2)"; ctx.lineWidth = 1.5 * u; roundRect(ctx, px, py, pw, ph, 26 * u); ctx.stroke();
    g = ctx.createLinearGradient(px + 26 * u, 0, px + pw * 0.55, 0);
    g.addColorStop(0, accent); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(px + 26 * u, py, pw * 0.55 - 26 * u, 3.5 * u);

    // Kiri atas: logo + nama
    const lx = px + ip, ly = py + ip;
    ctx.fillStyle = "#fff"; roundRect(ctx, lx, ly, ls, ls, 10 * u); ctx.fill();
    if (logoImg && logoImg.complete && logoImg.naturalWidth) {
      ctx.save(); roundRect(ctx, lx, ly, ls, ls, 10 * u); ctx.clip(); ctx.drawImage(logoImg, lx, ly, ls, ls); ctx.restore();
    }
    ctx.fillStyle = "#fff"; ctx.font = "800 " + (22 * u) + "px " + FONT;
    ctx.fillText("PT. Digital PRG", lx + ls + 10 * u, ly + 15 * u);
    ctx.font = "600 " + (14 * u) + "px " + FONT; ctx.fillStyle = "rgba(255,255,255,.7)";
    ctx.fillText("Absensi Digital", lx + ls + 10 * u, ly + 31 * u);

    // Kanan atas: lencana, tanggal, hari
    const badge = checkIn ? "MASUK" : "PULANG";
    ctx.font = "800 " + (18 * u) + "px " + FONT;
    const bw = ctx.measureText(badge).width + 46 * u, bh = 34 * u, bx = px + pw - ip - bw, by = ly;
    g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, checkIn ? "#14B8A6" : "#F59E0B"); g.addColorStop(1, checkIn ? "#22C55E" : "#FB923C");
    ctx.fillStyle = g; roundRect(ctx, bx, by, bw, bh, bh / 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(bx + 18 * u, by + bh / 2, 5 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = checkIn ? "#042F2E" : "#3B1D00";
    ctx.fillText(badge, bx + 30 * u, by + bh / 2 + 6.5 * u);

    // Jam besar + detik
    const timeStr = pad2(now.getHours()) + ":" + pad2(now.getMinutes());
    const tf = 78 * u, tBase = ly + ls + 6 * u + tf * 0.8;
    ctx.font = "800 " + tf + "px " + FONT; ctx.fillStyle = "#fff";
    const tw = ctx.measureText(timeStr).width;
    ctx.fillText(timeStr, lx, tBase);
    ctx.font = "700 " + (30 * u) + "px " + FONT; ctx.fillStyle = accent;
    const secStr = ":" + pad2(now.getSeconds());
    ctx.fillText(secStr, lx + tw + 4 * u, tBase);
    const secW = ctx.measureText(secStr).width;
    let df = 24 * u;
    const dateStr = now.getDate() + " " + MONTHS[now.getMonth()] + " " + now.getFullYear();
    ctx.font = "800 " + df + "px " + FONT;
    const room = innerW - tw - secW - 20 * u;
    while (ctx.measureText(dateStr).width > room && df > 15 * u) { df -= 1 * u; ctx.font = "800 " + df + "px " + FONT; }
    ctx.textAlign = "right"; ctx.fillStyle = "#fff";
    ctx.fillText(dateStr, px + pw - ip, tBase - 26 * u);
    ctx.font = "600 " + (21 * u) + "px " + FONT; ctx.fillStyle = "rgba(255,255,255,.8)";
    ctx.fillText(DAYS[now.getDay()], px + pw - ip, tBase);
    ctx.textAlign = "left";

    // Alamat dengan pin
    let y = py + ip + headH + 6 * u;
    drawPin(ctx, px + ip + 9 * u, y + 4 * u, 22 * u, accent);
    ctx.font = "600 " + (21 * u) + "px " + FONT; ctx.fillStyle = "#fff";
    addrLines.forEach((t, i) => ctx.fillText(t, px + ip + 30 * u, y + 20 * u + i * addrLH));
    y += addrLines.length * addrLH;
    // Koordinat + arah kompas
    ctx.font = "500 " + (17 * u) + "px " + FONT; ctx.fillStyle = "rgba(255,255,255,.7)";
    const hd = headingText(d.heading);
    ctx.fillText(fitText(ctx, formatCoord(d.lat, d.lon) + (hd !== "—" ? "  ·  Arah " + hd : ""), innerW - 30 * u), px + ip + 30 * u, y + 18 * u);
    y += coordH + 8 * u;

    // Tiga sel data
    ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.lineWidth = 1.5 * u;
    ctx.beginPath(); ctx.moveTo(px + ip, y - 4 * u); ctx.lineTo(px + pw - ip, y - 4 * u); ctx.stroke();
    const cols = [innerW * 0.42, innerW * 0.30, innerW * 0.28];
    let cx = px + ip;
    const accTxt = "±" + Math.round(d.accuracy || 0) + " m";
    const distTxt = d.distance.toFixed(1) + " m";
    const cells = [["Karyawan" + (d.userId ? " · " + d.userId : ""), d.name], ["Akurasi GPS", accTxt], ["Jarak ke titik", distTxt]];
    cells.forEach((c, i) => {
      const cwid = cols[i] - 8 * u;
      ctx.font = "600 " + (14 * u) + "px " + FONT; ctx.fillStyle = "rgba(255,255,255,.58)";
      ctx.fillText(fitText(ctx, c[0], cwid), cx, y + 15 * u);
      let off = 0;
      if (i === 1) off = drawSignal(ctx, cx, y + 42 * u, u * 0.85, d.accuracy) + 5 * u;
      ctx.font = "800 " + (22 * u) + "px " + FONT; ctx.fillStyle = "#fff";
      ctx.fillText(fitText(ctx, c[1], cwid - off), cx + off, y + 40 * u);
      cx += cols[i];
    });
    y += statH;

    // Footer: pengembang (kiri) + kode verifikasi (kanan)
    ctx.strokeStyle = "rgba(255,255,255,.16)";
    ctx.beginPath(); ctx.moveTo(px + ip, y); ctx.lineTo(px + pw - ip, y); ctx.stroke();
    const fb = y + 22 * u;
    ctx.font = "800 " + (15 * u) + "px " + FONT;
    const codeStr = "✓ " + d.code, codeW = ctx.measureText(codeStr).width;
    ctx.textAlign = "right"; ctx.fillStyle = "#34D399";
    ctx.fillText(codeStr, px + pw - ip, fb);
    ctx.textAlign = "left";
    let fs = 15 * u;
    const lead = "Website & Sistem Developer ", site = "benyoriki.com", maxF = innerW - codeW - 14 * u;
    ctx.font = "600 " + fs + "px " + FONT;
    while (fs > 10 * u && ctx.measureText(lead).width + (ctx.font = "800 " + fs + "px " + FONT, ctx.measureText(site).width) > maxF) { fs -= 1 * u; ctx.font = "600 " + fs + "px " + FONT; }
    ctx.font = "600 " + fs + "px " + FONT; ctx.fillStyle = "rgba(255,255,255,.68)";
    ctx.fillText(lead, px + ip, fb);
    const lw = ctx.measureText(lead).width;
    ctx.font = "800 " + fs + "px " + FONT; ctx.fillStyle = "#FFC45E";
    ctx.fillText(site, px + ip + lw, fb);
    return { top: py / h };
  }

  /* ---------------------------- Mode Cantik (v52) ----------------------------
     Filter kulit real-time ala kamera sosial media. TIDAK mengubah bentuk wajah:
       • haluskan kulit (bilateral: tepi mata/bibir/rambut tetap tajam)
       • cerahkan, hangatkan, semburat pipi, glow tipis
       • auto-exposure ringan saat cahaya redup
     Jalur utama = shader WebGL (mengikuti fps kamera, hemat baterai). Bila WebGL
     tidak ada, jatuh otomatis ke jalur kanvas 2D (lebih berat, fps diturunkan).
     Semua di perangkat — tidak ada unggahan ke server.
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
  const QW = [720, 576, 480, 384], QT = [14, 9, 6, 4], QG = [8, 4, 0, 0];   // tingkat kualitas preview (turun otomatis bila HP lambat)
  const CW = 1080, PW = 720, FW = 720, SW = 720;   // foto hasil 1080, preview WebGL 720, jalur 2D cadangan 720;    // lebar foto hasil & preview WebGL; tinggi mengikuti rasio layar (3:4 … 9:16)

  function loadBeautyPrefs() {
    try {
      const o = JSON.parse(localStorage.getItem(BEAUTY_KEY) || "null");
      if (o && typeof o === "object") {
        const lv = Number(o.level);
        return {
          on: o.on !== false,
          preset: PRESETS.some((p) => p.id === o.preset) ? o.preset : BEAUTY_DEFAULT.preset,
          level: isNaN(lv) ? BEAUTY_DEFAULT.level : Math.max(0, Math.min(100, lv))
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

  /** Peluang piksel = kulit (YCbCr, 0–1). Dipakai pelacak wajah & jalur 2D. */
  function skinProb(r, g, b) {
    const Y = 0.299 * r + 0.587 * g + 0.114 * b;
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    const dx = (cb - 106) / 24, dy = (cr - 152) / 22, dd = dx * dx + dy * dy;
    let a = dd <= 0.55 ? 1 : dd >= 1.35 ? 0 : 1 - (dd - 0.55) / 0.8;
    if (a > 0) {
      if (Y < 40) a *= Math.max(0, (Y - 22) / 18);
      else if (Y > 240) a *= Math.max(0, (250 - Y) / 10);
      const rg = (r - g + 4) / 12; if (rg < 1) a *= rg < 0 ? 0 : rg;
    }
    return a;
  }

  /* ---------------------------- Shader WebGL ---------------------------- */
  const VERT = "attribute vec2 aPos;varying vec2 vUv;void main(){vUv=vec2(aPos.x*.5+.5,.5-aPos.y*.5);gl_Position=vec4(aPos,0.,1.);}";
  const FRAG = [
    "#ifdef GL_FRAGMENT_PRECISION_HIGH", "precision highp float;", "#else", "precision mediump float;", "#endif",
    "varying vec2 vUv;uniform sampler2D uTex;uniform vec2 uScale,uPx;",
    "uniform vec3 uWB;uniform float uMirror,uFlip,uR,uFloor,uEV,uGl,uNR,uSh,uTaps,uGt;uniform vec4 uFace,uA;",
    "vec3 tx(vec2 o){vec2 u=o;if(uMirror>.5)u.x=1.-u.x;if(uFlip>.5)u.y=1.-u.y;return clamp(texture2D(uTex,(u-.5)*uScale+.5).rgb*uWB,0.,1.);}",
    "float skin(vec3 c){float Y=dot(c,vec3(.299,.587,.114));",
    " float cb=.5-.168736*c.r-.331264*c.g+.5*c.b,cr=.5+.5*c.r-.418688*c.g-.081312*c.b;",
    " float dx=(cb-.4157)/.0941,dy=(cr-.5961)/.0863,dd=dx*dx+dy*dy;",
    " float a=1.-smoothstep(.55,1.35,dd);",
    " a*=smoothstep(.086,.157,Y)*(1.-smoothstep(.941,.98,Y));",
    " a*=clamp(((c.r-c.g)*255.+4.)/12.,0.,1.);return a;}",
    "vec3 softl(vec3 b,vec3 s){vec3 d=mix(sqrt(b),((16.*b-12.)*b+4.)*b,step(b,vec3(.25)));",
    " return mix(b-(1.-2.*s)*b*(1.-b),b+(2.*s-1.)*(d-b),step(.5,s));}",
    "void main(){",
    " vec3 raw=tx(vUv);vec3 nb=raw;float wn=1.;vec3 bx=raw;",
    " float nv=.004+uNR*.03;",
    " for(int k=0;k<4;k++){float ak=float(k)*1.5708+.7854;vec2 dk=vec2(cos(ak),sin(ak))*uPx;",
    "  vec3 s1=tx(vUv+dk*1.3);vec3 d1=s1-raw;float w1=exp(-dot(d1,d1)/nv);nb+=s1*w1;wn+=w1;",
    "  bx+=tx(vUv+dk*3.2);}",
    " nb/=wn;bx/=5.;",
    " vec3 c0=mix(raw,nb,uNR);",
    " c0+=clamp(nb-bx,-.07,.07)*uSh*1.6;c0=clamp(c0,0.,1.);",
    " float sk=skin(c0);",
    " vec2 q=(vUv-uFace.xy)/uFace.zw;float fw=max(uFloor,1.-smoothstep(1.,2.2,dot(q,q)));",
    " float m=sk*fw;vec3 o=c0;",
    " if(uA.x>.001&&m>.01){vec3 acc=c0;float ws=1.;",
    "  for(int i=0;i<14;i++){if(float(i)>=uTaps)break;float fi=float(i);float a=fi*2.39996;float r=sqrt((fi+.5)/uTaps)*uR;",
    "   vec3 s=tx(vUv+vec2(cos(a),sin(a))*r*uPx);vec3 dc=s-c0;",
    "   float w=exp(-dot(dc,dc)/.02)*(1.-.5*r/uR);acc+=s*w;ws+=w;}",
    "  o=mix(c0,acc/ws,clamp(uA.x*m*1.15,0.,.9));}",
    " if(uA.y>.001)o=1.-(1.-o)*(1.-vec3(1.,.925,.886)*uA.y*.30*m);",
    " if(uA.z>.001)o=mix(o,softl(o,vec3(1.,.769,.588)),uA.z*.55*m);",
    " if(uA.w>.001)o=mix(o,softl(o,vec3(1.,.36,.51)),uA.w*.5*m);",
    " if(uGl>.001&&uGt>.5){vec3 g=vec3(0.);",
    "  for(int j=0;j<8;j++){if(float(j)>=uGt)break;float fj=float(j);float a=fj*.7854*(8./uGt)+.3;",
    "   g+=tx(vUv+vec2(cos(a),sin(a))*uR*2.4*uPx);}",
    "  g/=uGt;o=1.-(1.-o)*(1.-g*uGl*.13);}",
    " o*=exp2(uEV);o=pow(max(o,vec3(0.)),vec3(1./(1.+uEV*.35)));",
    " vec3 hx=max(o-.78,0.)/.22;o=mix(o,.78+.22*hx/(1.+hx),step(.78,o));",
    " o=mix(o,o*o*(3.-2.*o),.12);",
    " gl_FragColor=vec4(o,1.);}"
  ].join("\n");

  /** Pass 1 (preview): campur frame sekarang dengan frame sebelumnya untuk meredam noise sensor (seperti NR temporal kamera HP); piksel yang bergerak dibiarkan. */
  const TFRAG = [
    "precision mediump float;varying vec2 vUv;uniform sampler2D uTex,uHist;uniform vec2 uScale;uniform float uMirror,uK;",
    "void main(){vec2 u=vUv;if(uMirror>.5)u.x=1.-u.x;vec3 c=texture2D(uTex,(u-.5)*uScale+.5).rgb;vec3 h=texture2D(uHist,vec2(vUv.x,1.-vUv.y)).rgb;",
    " vec3 d=c-h;float m=dot(d,d);float w=uK*(1.-smoothstep(.006,.05,m));gl_FragColor=vec4(mix(c,h,w),1.);}"
  ].join("\n");

  function createGL(canvas) {
    let gl = null;
    try {
      gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
    } catch (e) { gl = null; }
    if (!gl) return null;
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.bindAttribLocation(prog, 0, "aPos"); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const U = {};
    ["uTex", "uScale", "uPx", "uMirror", "uFlip", "uR", "uFloor", "uEV", "uGl", "uNR", "uSh", "uTaps", "uGt", "uWB", "uFace", "uA"].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
    gl.uniform1i(U.uTex, 0);
    // Program temporal (opsional: bila gagal, preview tetap jalan tanpa NR temporal)
    let texW = 0, texH = 0, tp = null, TU = {}, fbo = null, hist = [null, null], hi = 0, hw = 0, hh = 0, hvalid = false;
    try {
      const tfs = sh(gl.FRAGMENT_SHADER, TFRAG);
      if (tfs) {
        const t = gl.createProgram(); gl.attachShader(t, vs); gl.attachShader(t, tfs); gl.bindAttribLocation(t, 0, "aPos"); gl.linkProgram(t);
        if (gl.getProgramParameter(t, gl.LINK_STATUS)) {
          tp = t; ["uTex", "uHist", "uScale", "uMirror", "uK"].forEach((n) => { TU[n] = gl.getUniformLocation(tp, n); });
          fbo = gl.createFramebuffer();
          for (let i = 0; i < 2; i++) {
            hist[i] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, hist[i]);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          }
          gl.useProgram(prog);
        }
      }
    } catch (e) { tp = null; }

    /** o: { video, mirror, face:{cx,cy,w,h}|null, p:{sm,br,wm,bl,gl}|null, ev } */
    function render(o) {
      const w = canvas.width, h = canvas.height, v = o.video, vw = v.videoWidth || v.width, vh = v.videoHeight || v.height;
      gl.viewport(0, 0, w, h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (texW !== vw || texH !== vh) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v); texW = vw; texH = vh; }
      else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, v);
      const sc = Math.max(w / vw, h / vh), sx = (w / sc) / vw, sy = (h / sc) / vh;
      let mirror = o.mirror ? 1 : 0, ux = sx, uy = sy, src = tex, flip = 0;
      if (o.temporal && tp && !gl.isContextLost()) {
        if (hw !== w || hh !== h) {
          for (let i = 0; i < 2; i++) { gl.bindTexture(gl.TEXTURE_2D, hist[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
          hw = w; hh = h; hvalid = false;
        }
        const nx = 1 - hi;
        gl.useProgram(tp);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, hist[nx], 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, hist[hi]);
        gl.uniform1i(TU.uTex, 0); gl.uniform1i(TU.uHist, 1); gl.uniform2f(TU.uScale, sx, sy); gl.uniform1f(TU.uMirror, mirror); gl.uniform1f(TU.uK, hvalid ? (o.tk || 0.6) : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        hi = nx; hvalid = true; src = hist[hi];
        gl.useProgram(prog); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src);
        mirror = 0; ux = 1; uy = 1; flip = 1;
      }
      gl.uniform2f(U.uScale, ux, uy);
      gl.uniform2f(U.uPx, 1 / w, 1 / h);
      gl.uniform1f(U.uMirror, mirror); gl.uniform1f(U.uFlip, flip);
      gl.uniform1f(U.uR, w * 0.0095);
      const f = o.face;
      if (f) {
        gl.uniform4f(U.uFace, o.mirror ? 1 - f.cx : f.cx, f.cy, Math.max(0.12, f.w * 0.85), Math.max(0.15, f.h * 0.95));
        gl.uniform1f(U.uFloor, 0);
      } else {
        gl.uniform4f(U.uFace, 0.5, 0.40, 0.6, 0.62); gl.uniform1f(U.uFloor, 0.3);
      }
      const p = o.p;
      gl.uniform4f(U.uA, p ? p.sm : 0, p ? p.br : 0, p ? p.wm : 0, p ? p.bl : 0);
      gl.uniform1f(U.uGl, p ? p.gl : 0);
      gl.uniform1f(U.uEV, o.ev || 0);
      gl.uniform3f(U.uWB, o.wb ? o.wb[0] : 1, o.wb ? o.wb[1] : 1, o.wb ? o.wb[2] : 1);
      gl.uniform1f(U.uTaps, o.taps || 14); gl.uniform1f(U.uGt, o.gt == null ? 8 : o.gt);
      gl.uniform1f(U.uNR, o.nr == null ? 0.4 : o.nr);
      gl.uniform1f(U.uSh, o.sh == null ? 0.5 : o.sh);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    return { render, lost: () => gl.isContextLost(), resetHist: () => { hvalid = false; } };
  }

  /* ---------------------------- Jalur 2D (cadangan) ---------------------------- */
  function createBeauty(cw, ch) {
    const W = Math.round(cw / 8), H = Math.round(ch / 8);
    const mk = (w, h, read) => {
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d", read ? { willReadFrequently: true } : undefined);
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
      return { c, x };
    };
    const half = mk(cw / 2, ch / 2), quarter = mk(cw / 4, ch / 4), tiny = mk(W, H, true);
    const mask = mk(W, H), soft = mk(cw / 4, ch / 4), tone = mk(W, H);
    const md = mask.x.createImageData(W, H);
    for (let i = 0; i < md.data.length; i += 4) { md.data[i] = md.data[i + 1] = md.data[i + 2] = 255; }

    function buildMask(px, face) {
      const d = md.data;
      let rx = 0.6, ry = 0.62, fcx = 0.5, fcy = 0.4, floor = 0.3;
      if (face) { rx = Math.max(0.12, face.w * 0.85); ry = Math.max(0.15, face.h * 0.95); fcx = face.cx; fcy = face.cy; floor = 0; }
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          let a = skinProb(px[i], px[i + 1], px[i + 2]);
          if (a > 0) {
            const ex = (x / W - fcx) / rx, ey = (y / H - fcy) / ry, fd = ex * ex + ey * ey;
            a *= fd <= 1 ? 1 : Math.max(floor, fd >= 2.2 ? 0 : 1 - (fd - 1) / 1.2);
          }
          d[i + 3] = a * 255;
        }
      }
      mask.x.putImageData(md, 0, 0);
    }
    function toneLayer(main, color, op, alpha) {
      if (alpha <= 0.004) return;
      const t = tone.x;
      t.globalCompositeOperation = "source-over"; t.clearRect(0, 0, W, H);
      t.drawImage(mask.c, 0, 0);
      t.globalCompositeOperation = "source-in"; t.fillStyle = color; t.fillRect(0, 0, W, H);
      t.globalCompositeOperation = "source-over";
      main.globalCompositeOperation = op; main.globalAlpha = alpha;
      main.drawImage(tone.c, 0, 0, cw, ch);
    }
    function apply(main, p, face) {
      half.x.drawImage(main.canvas, 0, 0, cw / 2, ch / 2);
      quarter.x.drawImage(half.c, 0, 0, cw / 4, ch / 4);
      tiny.x.drawImage(quarter.c, 0, 0, W, H);
      buildMask(tiny.x.getImageData(0, 0, W, H).data, face);
      main.save();
      if (p.sm > 0.01) {
        const s = soft.x;
        s.globalCompositeOperation = "source-over"; s.globalAlpha = 1; s.clearRect(0, 0, cw / 4, ch / 4);
        s.drawImage(quarter.c, 0, 0);
        if (p.sm > 0.5) { s.globalAlpha = Math.min(0.5, (p.sm - 0.5) * 1.8); s.drawImage(tiny.c, 0, 0, cw / 4, ch / 4); s.globalAlpha = 1; }
        s.globalCompositeOperation = "destination-in"; s.drawImage(mask.c, 0, 0, cw / 4, ch / 4);
        s.globalCompositeOperation = "source-over";
        main.globalAlpha = p.sm; main.drawImage(soft.c, 0, 0, cw, ch);
      }
      toneLayer(main, "rgb(255,236,226)", "screen", p.br * 0.30);
      toneLayer(main, "rgb(255,196,150)", "soft-light", p.wm * 0.55);
      toneLayer(main, "rgb(255,92,130)", "soft-light", p.bl * 0.50);
      if (p.gl > 0.01) { main.globalCompositeOperation = "screen"; main.globalAlpha = p.gl * 0.13; main.drawImage(quarter.c, 0, 0, cw, ch); }
      main.restore();
    }
    return { apply };
  }

  /* ---------------------------- Pengukur cahaya ----------------------------
     Hanya mengukur kecerahan rata-rata & tengah bingkai (16×28 piksel, ±4×/detik) untuk auto-exposure,
     peredam noise adaptif dan peringatan gelap. TIDAK ada pendeteksi wajah. */
  function createMeter() {
    const W = 16, H = 28, c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d", { willReadFrequently: true });
    function step(video) {
      const vw = video.videoWidth, vh = video.videoHeight, sc = Math.max(W / vw, H / vh), sw = W / sc, sh = H / sc;
      x.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, W, H);
      const d = x.getImageData(0, 0, W, H).data;
      let a = 0, na = 0, m = 0, nm = 0, mr = 0, mg = 0, mb = 0;
      for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) {
        const i = (yy * W + xx) * 4, l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        a += l; na++;
        if (xx >= 3 && xx < 13 && yy >= 4 && yy < 20) { m += l; nm++; mr += d[i]; mg += d[i + 1]; mb += d[i + 2]; }
      }
      return { lum: a / na, lumC: m / nm, r: mr / nm, g: mg / nm, b: mb / nm };
    }
    return { step };
  }

  /* ---------------------------- Kamera ---------------------------- */
  function cameraErrorMessage(err) {
    const name = err && err.name;
    if (name === "NotAllowedError" || name === "SecurityError") return "Izin kamera ditolak. Aktifkan izin kamera untuk browser ini di pengaturan HP, lalu coba lagi.";
    if (name === "NotFoundError" || name === "OverconstrainedError") return "Kamera tidak ditemukan di perangkat ini.";
    if (name === "NotReadableError") return "Kamera sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.";
    return "Kamera tidak dapat dibuka. Pastikan halaman dibuka lewat HTTPS dan izin kamera aktif.";
  }

  const svg = (d, s) => '<svg viewBox="0 0 24 24" width="' + (s || 22) + '" height="' + (s || 22) + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>";
  const CHIP_GPS = svg('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>', 12);
  const CHIP_PIN = svg('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>', 12);
  const CHIP_SUN = svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', 12);
  const ICO_BACK = svg('<path d="m15 5-7 7 7 7"/>');
  const ICO_FLIP = svg('<path d="M20 7h-9a5 5 0 0 0-5 5v1"/><path d="m17 4 3 3-3 3"/><path d="M4 17h9a5 5 0 0 0 5-5v-1"/><path d="m7 20-3-3 3-3"/>');
  const ICO_TIMER = svg('<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5"/><path d="M9.5 2.5h5"/>');
  const ICO_BOLT = svg('<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/>', 12);
  const ICO_EYEOFF = svg('<path d="M3 3l18 18"/><path d="M10.6 6.2A9.6 9.6 0 0 1 12 6c5 0 8.5 4.2 9.5 6-.4.8-1.3 2.1-2.7 3.3M6.6 7.6C4.3 9 2.9 11 2.5 12c1 1.8 4.5 6 9.5 6 1.5 0 2.8-.4 4-.9"/><path d="M9.9 10A3 3 0 0 0 14 14"/>', 30);
  const ICO_AUTO = svg('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><circle cx="12" cy="11" r="3"/><path d="M7.5 17c.8-2 2.4-3 4.5-3s3.7 1 4.5 3"/>');
  const ICO_SPARK = svg('<path d="M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7z"/><path d="M19 15.5c.2 1.6.9 2.3 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.2 2.3-.9 2.5-2.5z"/>', 20);

  /**
   * Pengambil foto absen v54 "Neural Lens 4":
   *  - kamera full-bleed 9:16, kontrol melayang di atas kamera
   *  - preview WebGL (fps kamera) + stempel sebagai lapisan terpisah (1×/detik), fallback kanvas 2D
   *  - pelacak wajah ringan (FaceDetector bila ada) → bingkai & filter mengikuti wajah
   *  - Mode Cantik + auto-exposure; preview selfie dicerminkan, hasil foto TIDAK dicerminkan
   */
  /* ---------------------------- Mode kamera bawaan HP ----------------------------
     Foto diambil oleh aplikasi kamera HP (HDR, fokus, noise reduction & sudut pandang normal — tanpa zoom),
     lalu di sini hanya ditambah filter Cantik (opsional) + stempel jam/lokasi. Tanpa preview langsung → sangat ringan. */
  const NATIVE_MAX_AGE_MS = 10 * 60 * 1000;
  function isMobileDevice() {
    return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") || (navigator.maxTouchPoints > 1 && window.matchMedia && matchMedia("(pointer:coarse)").matches);
  }
  function decodeImageFile(file) {
    const tryBitmap = () => createImageBitmap(file, { imageOrientation: "from-image", resizeWidth: 1620, resizeQuality: "high" })
      .catch(() => createImageBitmap(file, { imageOrientation: "from-image" }));
    if (window.createImageBitmap) return tryBitmap().catch(() => decodeViaImg(file));
    return decodeViaImg(file);
  }
  function decodeViaImg(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => { URL.revokeObjectURL(url); res(im); };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Foto tidak bisa dibaca")); };
      im.src = url;
    });
  }

  function openNative(opts) {
    const { container, type, user, meta } = opts;
    const AR = 0.75, CH = Math.round(CW / AR), SH = Math.round(SW / AR);   // 3:4 = rasio foto kamera HP → sudut pandang normal
    if (container.__attAbort) container.__attAbort.abort();
    const abort = container.__attAbort = new AbortController();
    const isIn = type === "check-in";
    const acc = Math.round(meta.accuracy || 0), accCls = acc <= 10 ? "ok" : acc <= 25 ? "warn" : "bad";
    const who = escapeHtmlLocal((user && (user.name || user.fullName)) || "Karyawan");
    const useLabel = isIn ? "Gunakan &amp; Absen Masuk" : "Gunakan &amp; Absen Pulang";
    const state = { beauty: loadBeautyPrefs(), address: "", addressPending: true, code: genCode(), src: null, shot: null, busy: false, at: 0 };
    const chips = ["off"].concat(PRESETS.map((p) => p.id)).map((id) => {
      const p = PRESETS.find((x) => x.id === id) || { id: "off", label: "Tanpa filter" };
      return `<button type="button" class="nx-chip" data-preset="${p.id}" role="radio" aria-checked="false"><i class="nx-dot nx-dot--${p.id}"></i>${p.label}</button>`;
    }).join("");

    container.innerHTML = `
      <div class="lx nx" data-type="${isIn ? "in" : "out"}" data-step="intro">
        <header class="nx-top">
          <button type="button" class="lx-icon" data-act="back" aria-label="Kembali">${ICO_BACK}</button>
          <div class="lx-title"><small>VERIFIKASI WAJAH · ${who}</small><b>${isIn ? "Absen Masuk" : "Absen Pulang"}</b></div>
          <button type="button" class="nx-burger" data-act="menu" aria-expanded="false" aria-controls="nx-menu" aria-label="Buka menu"><i></i><i></i><i></i><u></u></button>
        </header>
        <div class="nx-menu" id="nx-menu" data-open="false" role="menu">
          <div class="nx-fl">Mode Cantik</div>
          <div class="nx-chips" role="radiogroup" aria-label="Filter Mode Cantik">${chips}</div>
          <div class="nx-sep"></div>
          <button type="button" class="nx-mi" data-act="inapp" role="menuitem"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.8"/></svg><span>Kamera dalam aplikasi<small>Preview langsung (lebih berat)</small></span></button>
        </div>
        <div class="nx-stage">
          <div class="nx-hero">
            <span class="nx-orb"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H8l1.4-2h5.2L16 6h1.5A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.5" r="3.4"/></svg></span>
            <b>Selfie dengan kamera HP</b>
            <small>Hadap kamera depan, pastikan wajah terlihat jelas dan cukup terang.</small>
          </div>
          <canvas class="nx-prev" width="${SW}" height="${SH}" aria-hidden="true"></canvas>
          <img class="nx-shot" alt="Hasil foto absen" hidden />
          <div class="nx-busy" hidden><i></i><span>Memproses foto…</span></div>
        </div>
        <div class="nx-verify" hidden></div>
        <div class="nx-actions">
          <div class="nx-intro">
            <button type="button" class="lx-btn lx-btn--primary nx-go" data-act="camera"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H8l1.4-2h5.2L16 6h1.5A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.5" r="3.4"/></svg>Buka Kamera</button>
          </div>
          <div class="lx-review nx-review" hidden>
            <button type="button" class="lx-btn lx-btn--ghost" data-act="retake">↺ Ulangi</button>
            <button type="button" class="lx-btn lx-btn--primary" data-act="use">${useLabel}</button>
          </div>
        </div>
        <input type="file" accept="image/*" capture="user" hidden />
      </div>`;

    const $ = (s) => container.querySelector(s);
    const root = $(".nx"), prev = $(".nx-prev"), shotImg = $(".nx-shot"), busyEl = $(".nx-busy"), hero = $(".nx-hero");
    const fileIn = $('input[type="file"]'), verifyEl = $(".nx-verify"), introBox = $(".nx-intro"), reviewBox = $(".nx-review"), useBtn = $('[data-act="use"]');
    const pctx = prev.getContext("2d");

    function stampData(now) {
      return {
        now, lat: meta.lat, lon: meta.lon, accuracy: meta.accuracy, distance: meta.distance,
        heading: compassHeading, address: state.address, addressPending: state.addressPending,
        type, name: (user && (user.name || user.fullName)) || "Karyawan",
        userId: user && (user.username || user.employeeId || user.id) || "", code: state.code
      };
    }
    // Pratinjau stempel (1×/detik) supaya pengguna tahu apa yang akan tertulis di foto.
    function drawPrev() {
      if (root.dataset.step !== "intro") return;
      pctx.clearRect(0, 0, SW, SH);
      const r = drawStamp(pctx, SW, SH, stampData(new Date()));
      hero.style.bottom = ((1 - r.top) * 100 + 4).toFixed(1) + "%";
    }
    drawPrev();
    const tick = setInterval(() => { if (!document.body.contains(root)) { clearInterval(tick); return; } drawPrev(); }, 1000);
    abort.signal.addEventListener("abort", () => clearInterval(tick));
    reverseGeocode(meta.lat, meta.lon).then((a) => { state.address = a; state.addressPending = false; drawPrev(); });

    function paintChips() {
      const b = state.beauty, cur = b.on ? b.preset : "off";
      container.querySelectorAll(".nx-chip").forEach((el) => { const on = el.dataset.preset === cur; el.classList.toggle("is-on", on); el.setAttribute("aria-checked", String(on)); });
    }
    paintChips();
    const menuEl = $(".nx-menu"), burger = $(".nx-burger");
    let menuT = 0;
    function openMenu(open) {
      menuEl.dataset.open = String(open); burger.setAttribute("aria-expanded", String(open)); burger.setAttribute("aria-label", open ? "Tutup menu" : "Buka menu");
      clearTimeout(menuT);
      if (open) menuT = setTimeout(() => openMenu(false), 12000);
    }
    function paintBurger() { burger.dataset.dot = String(!!(state.beauty.on && state.beauty.level > 0)); }
    paintBurger();
    document.addEventListener("click", (e) => { if (menuEl.dataset.open === "true" && !e.target.closest(".nx-menu") && !e.target.closest(".nx-burger")) openMenu(false); }, { signal: abort.signal });

    let gl = null, glView = null;
    function ensureGL() {
      if (gl !== null) return gl;
      try { glView = document.createElement("canvas"); glView.width = CW; glView.height = CH; gl = createGL(glView) || false; } catch (e) { gl = false; }
      return gl;
    }
    const out = document.createElement("canvas"); out.width = CW; out.height = CH;
    /** Susun foto akhir: sumber (+ filter GPU ringan) + stempel → data URL. */
    function compose() {
      const octx = out.getContext("2d");
      octx.drawImage(state.src, 0, 0, CW, CH);
      const bp = beautyParams(state.beauty);
      if (bp && ensureGL()) {
        try {
          gl.render({ video: state.src, mirror: false, face: null, p: bp, ev: 0, nr: 0.22, sh: 0.25, wb: null, taps: 14, gt: 8, temporal: false });
          octx.drawImage(glView, 0, 0, CW, CH);
        } catch (e) { /* tanpa filter bila GPU bermasalah */ }
      }
      drawStamp(octx, CW, CH, stampData(new Date(state.at)));
      return out.toDataURL("image/jpeg", JPEG_QUALITY);
    }
    function show(dataUrl) {
      const b = state.beauty, used = b.on && b.level > 0 && beautyParams(b);
      state.shot = { dataUrl, at: state.at, address: state.address, heading: compassHeading };
      shotImg.src = dataUrl; shotImg.hidden = false; prev.hidden = true; hero.hidden = true; busyEl.hidden = true;
      root.dataset.step = "review"; introBox.hidden = true; reviewBox.hidden = false; verifyEl.hidden = false;
      verifyEl.innerHTML = [
        ["ok", "Foto dari kamera HP"], ["ok", "Dalam radius · " + Number(meta.distance || 0).toFixed(1) + " m"], [accCls, "Akurasi GPS ±" + acc + " m"],
        ["ok", used ? "Filter " + (PRESETS.find((x) => x.id === b.preset) || PRESETS[0]).label : "Tanpa filter"]
      ].map((r) => `<span class="nx-vi nx-vi--${r[0]}"><b>${r[0] === "ok" ? "✓" : "!"}</b>${r[1]}</span>`).join("");
    }
    async function handleFile(file) {
      if (!file) return;
      if (file.lastModified && Date.now() - file.lastModified > NATIVE_MAX_AGE_MS) {
        if (typeof showToast === "function") showToast("Foto harus diambil langsung sekarang dengan kamera, bukan dari galeri.", "error");
        return;
      }
      state.busy = true; busyEl.hidden = false; hero.hidden = true;
      try {
        const bmp = await decodeImageFile(file);
        const bw = bmp.width, bh = bmp.height, sc = Math.max(CW / bw, CH / bh), sw = CW / sc, sh = CH / sc;
        const c = document.createElement("canvas"); c.width = CW; c.height = CH;
        const x = c.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
        x.drawImage(bmp, (bw - sw) / 2, (bh - sh) / 2, sw, sh, 0, 0, CW, CH);
        if (bmp.close) bmp.close();
        state.src = c; state.at = Date.now();
        if (state.addressPending) await Promise.race([new Promise((r) => { const t = setInterval(() => { if (!state.addressPending) { clearInterval(t); r(); } }, 120); }), new Promise((r) => setTimeout(r, 2500))]);
        await new Promise((r) => setTimeout(r, 30));   // beri kesempatan UI menampilkan "Memproses"
        show(compose());
      } catch (err) {
        busyEl.hidden = true; hero.hidden = false;
        if (typeof showToast === "function") showToast((err && err.message) || "Gagal memproses foto.", "error");
      } finally { state.busy = false; fileIn.value = ""; }
    }
    function retake() {
      state.shot = null; state.src = null;
      shotImg.hidden = true; prev.hidden = false; hero.hidden = false; busyEl.hidden = true;
      root.dataset.step = "intro"; introBox.hidden = false; reviewBox.hidden = true; verifyEl.hidden = true; useBtn.disabled = false; useBtn.innerHTML = useLabel;
      drawPrev();
    }

    fileIn.addEventListener("change", () => handleFile(fileIn.files && fileIn.files[0]), { signal: abort.signal });
    container.addEventListener("click", async (e) => {
      const chip = e.target.closest(".nx-chip");
      if (chip && container.contains(chip)) {
        const id = chip.dataset.preset;
        if (id === "off") state.beauty.on = false; else { state.beauty.on = true; state.beauty.preset = id; if (!(state.beauty.level > 0)) state.beauty.level = 60; }
        saveBeautyPrefs(state.beauty); paintChips(); paintBurger(); clearTimeout(menuT); menuT = setTimeout(() => openMenu(false), 450);
        if (state.src && !state.busy) { state.busy = true; busyEl.hidden = false; await new Promise((r) => setTimeout(r, 20)); show(compose()); state.busy = false; }
        return;
      }
      const btn = e.target.closest("[data-act]");
      if (!btn || !container.contains(btn)) return;
      const act = btn.dataset.act;
      if (act === "camera") { fileIn.click(); }
      else if (act === "menu") { openMenu(menuEl.dataset.open !== "true"); }
      else if (act === "inapp") { openMenu(false); open(Object.assign({}, opts, { forceInApp: true })); }
      else if (act === "retake") { retake(); }
      else if (act === "back") { opts.onCancel && opts.onCancel(); }
      else if (act === "use") {
        if (!state.shot) return;
        if (Date.now() - state.shot.at > MAX_PREVIEW_AGE_MS) {
          if (typeof showToast === "function") showToast("Foto sudah lebih dari 2 menit. Silakan ambil ulang.", "error");
          retake(); return;
        }
        useBtn.disabled = true; useBtn.textContent = "Menyimpan…";
        try {
          const id = "ph_" + Date.now().toString(36) + "_" + state.code.slice(0, 5);
          await savePhoto({ id, dataUrl: state.shot.dataUrl, code: state.code, type, userId: user && user.id, createdAt: state.shot.at, address: state.shot.address, lat: meta.lat, lon: meta.lon });
          opts.onDone && opts.onDone({ id, code: state.code, address: state.shot.address, heading: state.shot.heading, capturedAt: state.shot.at });
        } catch (err) {
          useBtn.disabled = false; useBtn.innerHTML = useLabel;
          if (typeof showToast === "function") showToast((err && err.message) || "Gagal menyimpan foto.", "error");
        }
      }
    }, { signal: abort.signal });
  }


  function open(opts) {
    startCompass(); // harus sinkron dari tap pengguna (syarat iOS)
    loadLogo();
    if (!opts.forceInApp && isMobileDevice()) return openNative(opts);   // HP: pakai kamera bawaan

    const { container, type, user, meta } = opts;
    // Rasio kamera mengikuti layar (edge-to-edge): dibatasi 3:4 … 9:16. Foto hasil memakai rasio yang sama (WYSIWYG).
    const vv = window.visualViewport, vwid = vv ? vv.width : window.innerWidth, vhei = vv ? vv.height : window.innerHeight;
    const ar = Math.max(0.5625, Math.min(0.75, vwid / Math.max(300, vhei - 110)));
    const CH = Math.round(CW / ar), PH = Math.round(PW / ar), FH = Math.round(FW / ar), SH = Math.round(SW / ar);
    // Listener klik dari pembukaan sebelumnya menumpuk di container yang sama → bersihkan.
    if (container.__attAbort) container.__attAbort.abort();
    const abort = container.__attAbort = new AbortController();

    const state = {
      qlv: 0, jump: 0,
      stream: null, raf: 0, stopped: false, facing: "user",
      address: "", addressPending: true, code: genCode(),
      ready: false, shot: null, lum: null, timer: 0, counting: null, torch: false,
      beauty: loadBeautyPrefs(), beautyBroken: false, cost: 0, lastDraw: 0,
      face: null, faceSrc: "", faceAt: 0, faceMiss: 0, detecting: false, detectAt: 0, detector: null,
      auto: false, aligned: false, alignSteps: 0, guide: "", ev: 0, trkAt: 0, qAt: 0, lastT: -1, dirty: true, stampAt: 0, stampDirty: true, gl: null
    };
    const acc = Math.round(meta.accuracy || 0);
    const accCls = acc <= 10 ? "ok" : acc <= 25 ? "warn" : "bad";
    const isIn = type === "check-in";
    const useLabel = isIn ? "Gunakan &amp; Absen Masuk" : "Gunakan &amp; Absen Pulang";
    const who = escapeHtmlLocal((user && (user.name || user.fullName)) || "Karyawan");
    const presetsHtml = ["off"].concat(PRESETS.map((p) => p.id)).map((id) => { const p = PRESETS.find((x) => x.id === id) || { id: "off", label: "Tanpa filter" }; return `<button type="button" class="lx-preset" data-preset="${p.id}" role="radio" aria-checked="false" aria-label="${p.label}" title="${p.label}"><span class="lx-sw lx-sw--${p.id}"></span></button>`; }).join("");

    container.innerHTML = `
      <div class="lx" data-type="${isIn ? "in" : "out"}" style="--ar:${ar.toFixed(4)}">
        <div class="lx-stage" data-q="wait">
          <canvas class="lx-canvas" width="${PW}" height="${PH}"></canvas>
          <img class="lx-shot" alt="Hasil foto absen" hidden />
          <canvas class="lx-stamp" width="${SW}" height="${SH}" aria-hidden="true"></canvas>
          <div class="lx-dark" aria-hidden="true"><b>${ICO_EYEOFF}</b><span>Kamera gelap atau tertutup</span><small>Buka penutup kamera atau cari tempat lebih terang</small></div>

          <header class="lx-hd">
            <div class="lx-top">
              <button type="button" class="lx-icon" data-act="back" aria-label="Kembali">${ICO_BACK}</button>
              <div class="lx-title"><small>VERIFIKASI WAJAH · ${who}</small><b>${isIn ? "Absen Masuk" : "Absen Pulang"}</b></div>
              <div class="lx-live"><i></i>LIVE</div>
            </div>
            <div class="lx-tip" id="att-tip" role="status" aria-live="polite"><i></i><span>Menyiapkan kamera…</span></div>
            <div class="lx-chips">
              <span class="lx-chip" data-chip="light">${CHIP_SUN} Cahaya…</span>
            </div>
          </header>

          <div class="lx-dock" data-open="false">
          <button type="button" class="lx-burger" data-act="menu" aria-expanded="false" aria-label="Buka menu kamera"><i></i><i></i><i></i><u></u></button>
          <nav class="lx-rail" aria-label="Alat kamera" id="lx-rail">
            <button type="button" class="lx-ib" data-act="beauty" aria-pressed="${state.beauty.on}" aria-expanded="false" aria-label="Mode Cantik"><span>${ICO_SPARK}</span><em>Cantik</em></button>
            <button type="button" class="lx-ib" data-act="flip" aria-label="Ganti kamera"><span>${ICO_FLIP}</span><em>Putar</em></button>
            <button type="button" class="lx-ib" data-act="timer" aria-pressed="false" aria-label="Timer 3 detik"><span>${ICO_TIMER}</span><em>Timer <b>Off</b></em></button>
            <button type="button" class="lx-ib" data-act="torch" hidden aria-pressed="false" aria-label="Lampu senter"><span>${ICO_BOLT}</span><em>Lampu</em></button>
          </nav>
          </div>

          <section class="lx-bty" data-on="${state.beauty.on}" data-open="false" aria-label="Pilihan Mode Cantik">
            <div class="lx-bty__row">
              <div class="lx-presets" role="radiogroup" aria-label="Gaya filter">${presetsHtml}</div>
            </div>
            <label class="lx-level"><span data-lv>Natural</span><input type="range" min="0" max="100" step="1" value="${state.beauty.level}" aria-label="Intensitas Mode Cantik" /><output>${state.beauty.level}%</output></label>
          </section>

          <div class="lx-verify" hidden aria-label="Ringkasan verifikasi"></div>
          <div class="lx-seal" hidden aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="m16 27 7 7 14-15"/></svg></div>
          <div class="lx-count" hidden></div>
          <div class="lx-flash"></div>
          <div class="lx-msg" role="status">Menyiapkan kamera…</div>
        </div>

        <div class="lx-bottom">
          <div class="lx-bar" data-step="live">
            <button type="button" class="lx-shutter" data-act="shoot" disabled aria-label="Ambil foto">
              <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="lx-shutter__trk" cx="50" cy="50" r="46"/><circle class="lx-shutter__prg" cx="50" cy="50" r="46" pathLength="100"/></svg><i></i>
            </button>
          </div>
          <div class="lx-review" data-step="review" hidden>
            <button type="button" class="lx-btn lx-btn--ghost" data-act="retake">↺ Ulangi</button>
            <button type="button" class="lx-btn lx-btn--primary" data-act="use">${useLabel}</button>
          </div>
        </div>
      </div>`;

    const $ = (sel) => container.querySelector(sel);
    const stage = $(".lx-stage"), stampCv = $(".lx-stamp"), shotImg = $(".lx-shot");
    let view = $(".lx-canvas");
    const msg = $(".lx-msg"), countEl = $(".lx-count"), flashEl = $(".lx-flash"), sealEl = $(".lx-seal");
    const verifyEl = $(".lx-verify");
    const liveBox = $('[data-step="live"]'), reviewActions = $('[data-step="review"]');
    const shootBtn = $('[data-act="shoot"]'), useBtn = $('[data-act="use"]'), torchBtn = $('[data-act="torch"]');
    const tipEl = $("#att-tip"), tipTxt = tipEl.querySelector("span"), lightChip = $('[data-chip="light"]');
    const btyBox = $(".lx-bty"), btySwitch = $('[data-act="beauty"]'), levelInput = $(".lx-level input"), levelOut = $(".lx-level output");
    const lvTag = $("[data-lv]");
    const sctx = stampCv.getContext("2d");
    function setMsg(txt, err) { msg.hidden = false; msg.textContent = txt; if (err) msg.dataset.err = "1"; else delete msg.dataset.err; }
    const video = document.createElement("video");
    video.setAttribute("playsinline", ""); video.muted = true; video.autoplay = true;
    const meter = createMeter();
    const out = document.createElement("canvas"); out.width = CW; out.height = CH;
    const octx = out.getContext("2d");
    let ctx2d = null, beauty2d = null;

    // Mesin gambar: WebGL (utama) → kanvas 2D (cadangan).
    function initView(forceFallback) {
      state.gl = null;
      if (!forceFallback && !window.__ATT_NOGL) state.gl = createGL(view);
      if (!state.gl) {
        if (view.width !== FW) { view.width = FW; view.height = FH; }
        ctx2d = view.getContext("2d"); beauty2d = createBeauty(FW, FH);
      }
      stage.dataset.engine = state.gl ? "gl" : "2d";
    }
    initView(false);
    view.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      const nc = document.createElement("canvas"); nc.className = "lx-canvas"; nc.width = FW; nc.height = FH;
      view.replaceWith(nc); view = nc; initView(true); state.dirty = true;
    });

    // Deteksi wajah bawaan browser (opsional, lebih akurat bila ada).

    /* ---- Mode Cantik: UI ---- */
    function beautyLabel() {
      const p = PRESETS.find((x) => x.id === state.beauty.preset) || PRESETS[0];
      return p.label + " " + state.beauty.level + "%";
    }
    function refreshBeautyUi() {
      const b = state.beauty, p = PRESETS.find((x) => x.id === b.preset) || PRESETS[0];
      btyBox.dataset.on = String(b.on);
      btySwitch.setAttribute("aria-pressed", String(b.on));
      container.querySelectorAll(".lx-preset").forEach((el) => {
        const on = b.on ? el.dataset.preset === b.preset : el.dataset.preset === "off";
        el.classList.toggle("is-on", on); el.setAttribute("aria-checked", String(on));
      });
      levelOut.textContent = b.level + "%"; levelInput.value = b.level;
      levelInput.style.setProperty("--p", b.level + "%");
      lvTag.textContent = p.label;
      state.dirty = true;
    }
    refreshBeautyUi();
    // Menu Cantik tersembunyi; tombol "Cantik" di rail membukanya. Setelah memilih gaya, menu menutup sendiri.
    const dockEl = $(".lx-dock"), burgerBtn = $('[data-act="menu"]');
    function openDock(open) {
      dockEl.dataset.open = String(open); burgerBtn.setAttribute("aria-expanded", String(open));
      burgerBtn.setAttribute("aria-label", open ? "Tutup menu kamera" : "Buka menu kamera");
      clearTimeout(state.dockT);
      if (!open) openMenu(false);
      else state.dockT = setTimeout(() => { if (btyBox.dataset.open !== "true") openDock(false); }, 10000);   // lipat sendiri bila dibiarkan
    }
    function refreshBurgerDot() { burgerBtn.dataset.dot = String(!!(state.beauty.on || state.timer || state.torch)); }
    refreshBurgerDot();
    function openMenu(open) {
      btyBox.dataset.open = String(open); btySwitch.setAttribute("aria-expanded", String(open)); btySwitch.dataset.open = String(open);
      clearTimeout(state.menuT);
      if (open) { state.menuT = setTimeout(() => openMenu(false), 6000); clearTimeout(state.dockT); }   // tutup otomatis bila dibiarkan
    }

    function stampData(now) {
      return {
        now, lat: meta.lat, lon: meta.lon, accuracy: meta.accuracy, distance: meta.distance,
        heading: compassHeading, address: state.address, addressPending: state.addressPending,
        type, name: (user && (user.name || user.fullName)) || "Karyawan",
        userId: user && (user.username || user.employeeId || user.id) || "", code: state.code
      };
    }
    /** Stempel = lapisan terpisah (digambar ulang 1×/detik), bukan di setiap frame video. */
    function drawStampOverlay() {
      sctx.clearRect(0, 0, SW, SH);
      const r = drawStamp(sctx, SW, SH, stampData(new Date()));
      stage.style.setProperty("--stampTop", (r.top * 100).toFixed(2) + "%");
      state.stampAt = performance.now(); state.stampDirty = false;
    }

    function faceFor() { return null; }   // tanpa pendeteksi wajah: filter memakai area tengah bingkai + peta kulit

    /** Gambar satu frame ke `view`. capture=true → resolusi foto & tanpa cermin. */
    function renderView(capture, src) {
      const mirror = !capture && state.facing === "user";
      const bp = state.beautyBroken ? null : beautyParams(state.beauty);
      if (state.gl) {
        const lv = capture ? 0 : state.qlv, W = capture ? CW : QW[lv], H = capture ? CH : Math.round(QW[lv] / ar);
        if (view.width !== W || view.height !== H) { view.width = W; view.height = H; }
        state.gl.render({ video: src || video, mirror, face: faceFor(), p: bp, ev: state.ev, nr: state.nr, sh: state.sh, wb: state.wb, taps: capture ? 14 : QT[state.qlv], gt: capture ? 8 : QG[state.qlv], temporal: !capture, tk: 0.3 + (state.nr == null ? 0.2 : state.nr) * 0.55 });
        return;
      }
      const S = src || video, vw = S.videoWidth || S.width, vh = S.videoHeight || S.height, sc = Math.max(FW / vw, FH / vh), sw = FW / sc, sh = FH / sc;
      ctx2d.save();
      if (mirror) { ctx2d.translate(FW, 0); ctx2d.scale(-1, 1); }
      ctx2d.drawImage(S, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, FW, FH);
      ctx2d.restore();
      if (bp) {
        const f = faceFor(), t0 = performance.now();
        try { beauty2d.apply(ctx2d, bp, f ? { cx: mirror ? 1 - f.cx : f.cx, cy: f.cy, w: f.w, h: f.h } : null); }
        catch (e) { state.beautyBroken = true; }
        state.cost = state.cost * 0.8 + (performance.now() - t0) * 0.2;
      }
    }

    /** ±4×/detik: ukur cahaya untuk auto-exposure & peredam noise adaptif. */
    function meterStep(ts) {
      if (ts - state.trkAt < 250 || !state.ready || video.readyState < 2 || !video.videoWidth) return;
      state.trkAt = ts;
      let r; try { r = meter.step(video); } catch (e) { return; }
      state.lum = r.lum;
      // Koreksi white balance ringan (gray-world, dibatasi ±8%, dihaluskan) untuk menetralkan warna miring (mis. dinding hijau/lampu kuning).
      if (r.lumC > 30) {
        const gm = (r.r + r.g + r.b) / 3, cl = (v) => Math.max(0.92, Math.min(1.08, v));
        const tg = [cl(gm / Math.max(1, r.r)), cl(gm / Math.max(1, r.g)), cl(gm / Math.max(1, r.b))];
        state.wb = state.wb || [1, 1, 1];
        for (let k = 0; k < 3; k++) state.wb[k] += (1 + (tg[k] - 1) * 0.6 - state.wb[k]) * 0.12;
      }
      const ref = r.lumC;
      const ev = ref < 20 ? 0 : Math.max(0, Math.min(0.5, Math.log2(105 / Math.max(25, ref))));   // jangan perkuat noise saat nyaris gelap
      state.nr = Math.max(0.3, Math.min(0.85, (140 - ref) / 110)); state.sh = ref < 60 ? 0.35 : 0.65;   // makin gelap → redam noise lebih kuat, tajamkan lebih lembut
      state.ev += (ev - state.ev) * 0.15; state.dirty = true;
      if (ts - state.qAt > 700) { state.qAt = ts; updateQuality(); }
    }

    function updateQuality() {
      const L = state.lum;
      let q = "good", tip = "Tahan posisi, lalu ketuk tombol";
      let lt = "Cahaya baik", lc = "ok";
      if (!state.ready) { q = "wait"; tip = "Menyiapkan kamera…"; lt = "Cahaya…"; lc = ""; }
      else if (L != null && L < 12) { q = "bad"; tip = "Kamera tertutup / terlalu gelap"; lt = "Gelap sekali"; lc = "bad"; }
      else if (L != null && L < 55) { q = "warn"; tip = "Kurang terang — cari tempat lebih terang"; lt = "Kurang terang"; lc = "warn"; }
      else if (L != null && L > 215) { q = "warn"; tip = "Terlalu silau — jangan menghadap cahaya langsung"; lt = "Terlalu terang"; lc = "warn"; }
      else if (state.addressPending) { q = "warn"; tip = "Mencari alamat…"; }
      stage.dataset.q = q; state.quality = q;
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

    /** Penjaga kelancaran: bila rAF melambat (HP kurang kuat) turunkan resolusi/tap shader preview; naik lagi bila lega. */
    function governor(ts) {
      if (!state.ready) { state.gT = 0; return; }
      if (!state.gT) { state.gT = ts; state.gSince = ts; state.gEma = 16.7; state.gLast = ts; return; }
      const dt = Math.min(200, ts - state.gLast); state.gLast = ts;
      state.gEma += (dt - state.gEma) * 0.08;
      if (ts - state.gSince < 1500) return;                      // beri waktu setelah perubahan / start
      if (state.gEma > 27 && state.qlv < 3 && !document.hidden) {
        state.qlv++; state.gSince = ts; state.gEma = 16.7; state.gDown = (state.gDown || 0) + 1; state.dirty = true;
      } else if (state.gEma < 18.5 && state.qlv > 0 && !(state.gDown >= 2) && ts - state.gSince > 9000) {
        state.qlv--; state.gSince = ts; state.dirty = true;
      }
      stage.dataset.ql = String(state.qlv);
    }
    function loop(ts) {
      if (state.stopped) return;
      const modal = document.getElementById("attendance-modal");
      if (!view.isConnected || (modal && modal.hidden)) { stopCamera(); return; }
      if (state.stampDirty || ts - state.stampAt > 1000) drawStampOverlay();
      governor(ts);
      if (state.ready && video.videoWidth) {
        const vt = video.currentTime;
        if ((vt !== state.lastT || state.dirty) && !state.shooting) {
          // Jalur 2D yang berat dijarangkan otomatis; WebGL jalan di setiap frame kamera baru.
          const gap = state.gl ? 0 : state.cost > 38 ? 120 : state.cost > 22 ? 90 : 66;
          if (ts - state.lastDraw >= gap) { state.lastDraw = ts; state.lastT = vt; state.dirty = false; renderView(false); }
        }
        meterStep(ts);
      }
      state.raf = requestAnimationFrame(loop);
    }

    function refreshShootBtn() {
      shootBtn.disabled = !(state.ready && !state.addressPending && state.quality !== "bad") && !state.counting;
    }

    /** Buka kamera dengan resolusi setinggi mungkin: coba potret 1080×1920 lalu lanskap 1920×1080, ambil yang piksel-nya terbanyak. */
    async function openBestStream() {
      const gum = (v) => navigator.mediaDevices.getUserMedia({ video: Object.assign({ facingMode: { ideal: state.facing } }, v), audio: false });
      // Bila foto akhir diambil dari ImageCapture (resolusi penuh), stream preview cukup 720p: decode & upload texture lebih ringan → lebih lancar.
      const light = !!window.ImageCapture;
      const tries = light ? [
        { width: { ideal: 720 }, height: { ideal: 1280 }, frameRate: { ideal: 30, max: 30 } },
        {}
      ] : [
        { width: { ideal: 1080 }, height: { ideal: 1920 }, frameRate: { ideal: 30 } },
        { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
        {}
      ];
      let best = null, bestPx = 0, lastErr = null;
      for (let i = 0; i < tries.length; i++) {
        let s;
        try { s = await gum(tries[i]); } catch (e) { lastErr = e; if (e && (e.name === "NotAllowedError" || e.name === "SecurityError")) break; continue; }
        const st = s.getVideoTracks()[0].getSettings ? s.getVideoTracks()[0].getSettings() : {};
        const px = (st.width || 0) * (st.height || 0), long = Math.max(st.width || 0, st.height || 0);
        if (px > bestPx || !best) { if (best) best.getTracks().forEach((t) => t.stop()); best = s; bestPx = px; } else s.getTracks().forEach((t) => t.stop());
        if (long >= (light ? 1200 : 1600)) break;   // sudah cukup
      }
      if (!best) throw lastErr || new Error("Kamera tidak tersedia");
      try {   // fokus, eksposur & white balance otomatis terus-menerus bila didukung
        const tr = best.getVideoTracks()[0], caps = tr.getCapabilities ? tr.getCapabilities() : {}, adv = {};
        ["focusMode", "exposureMode", "whiteBalanceMode"].forEach((k) => { if (caps[k] && caps[k].indexOf && caps[k].indexOf("continuous") >= 0) adv[k] = "continuous"; });
        if (caps.zoom && typeof caps.zoom.min === "number") adv.zoom = caps.zoom.min;   // sudut pandang selebar mungkin (hindari tampilan ter-zoom)
        const ec = caps.exposureCompensation;   // sedikit terangkan eksposur kamera (lebih baik daripada menguatkan noise di shader)
        if (ec && typeof ec.max === "number" && ec.max > 0) { const st = ec.step || 0.1; adv.exposureCompensation = Math.min(ec.max, Math.round(0.7 / st) * st); }
        if (Object.keys(adv).length) tr.applyConstraints({ advanced: [adv] }).catch(() => {});
      } catch (e) { /* abaikan */ }
      return best;
    }

    async function startStream() {
      state.ready = false; state.lum = null; state.quality = "wait"; state.face = null; state.faceSrc = ""; state.aligned = false; state.guide = ""; state.alignSteps = 0; state.ev = 0; state.lastT = -1;
      updateQuality(); if (state.gl && state.gl.resetHist) state.gl.resetHist();
      setMsg("Menyiapkan kamera…");
      torchBtn.hidden = true; state.torch = false; torchBtn.setAttribute("aria-pressed", "false");
      if (state.stream) { state.stream.getTracks().forEach((t) => t.stop()); state.stream = null; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setMsg("Browser ini tidak mendukung kamera, atau halaman tidak dibuka lewat HTTPS. Absen foto tidak dapat dilakukan.", true);
        return;
      }
      try {
        const stream = await openBestStream();
        if (state.stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        state.stream = stream; video.srcObject = stream;
        await video.play().catch(() => {});
        state.ready = true; msg.hidden = true; state.stopped = false;
        stage.classList.remove("is-live"); void stage.offsetWidth; stage.classList.add("is-live");
        try {
          const caps = stream.getVideoTracks()[0].getCapabilities ? stream.getVideoTracks()[0].getCapabilities() : {};
          torchBtn.hidden = !caps.torch;
        } catch (e) { torchBtn.hidden = true; }
        if (!state.raf) state.raf = requestAnimationFrame(loop);
        updateQuality();
      } catch (err) {
        setMsg(cameraErrorMessage(err), true);
        tipTxt.textContent = "Kamera tidak tersedia";
      }
    }

    // Alamat dicari paralel dengan kamera.
    reverseGeocode(meta.lat, meta.lon).then((a) => {
      state.address = a; state.addressPending = false; state.stampDirty = true; updateQuality();
    });

    function showReview(dataUrl) {
      const b = state.beauty, usedBeauty = b.on && b.level > 0 && !state.beautyBroken;
      state.shot = { dataUrl, at: Date.now(), address: state.address, heading: compassHeading };
      shotImg.src = dataUrl; shotImg.hidden = false; view.hidden = true; stampCv.hidden = true;
      stage.dataset.q = "done";
      tipTxt.textContent = "Foto siap · " + state.code.slice(0, 6) + (usedBeauty ? " · Filter " + beautyLabel() : " · Tanpa filter"); tipEl.dataset.q = "good";
      liveBox.hidden = true; reviewActions.hidden = false;
      // Ringkasan verifikasi: hanya fakta yang benar-benar terukur saat jepret.
      const rows = [
        ["ok", "Foto langsung dari kamera"],
        ["ok", "Dalam radius · " + Number(meta.distance || 0).toFixed(1) + " m"],
        [accCls, "Akurasi GPS ±" + acc + " m"]
      ];
      verifyEl.innerHTML = rows.map((r, i) => `<span class="lx-vi lx-vi--${r[0]}" style="--i:${i}"><b>${r[0] === "ok" ? "✓" : "!"}</b>${r[1]}</span>`).join("");
      verifyEl.hidden = false;
      sealEl.hidden = false; sealEl.classList.remove("is-on"); void sealEl.offsetWidth; sealEl.classList.add("is-on");
    }

    function retake() {
      state.shot = null; state.code = genCode(); state.stampDirty = true;
      shotImg.hidden = true; view.hidden = false; stampCv.hidden = false; sealEl.hidden = true; verifyEl.hidden = true;
      reviewActions.hidden = true; liveBox.hidden = false;
      state.stopped = false; state.raf = 0; state.dirty = true;
      startStream();
    }

    function cancelCount() {
      if (state.counting) { clearInterval(state.counting); state.counting = null; }
      countEl.hidden = true;
      shootBtn.classList.remove("is-counting");
    }

    /** Foto diam resolusi penuh dari ISP kamera (HDR / pengurangan noise bawaan HP) via ImageCapture — seperti kamera aplikasi.
        Dikembalikan sebagai kanvas CW×CH (crop "cover" sama seperti preview), atau null bila tidak didukung / gagal. */
    async function grabStill() {
      try {
        const track = state.stream && state.stream.getVideoTracks()[0];
        if (!track || !window.ImageCapture || track.readyState !== "live") return null;
        state.ic = state.ic && state.ic.__t === track ? state.ic : Object.assign(new window.ImageCapture(track), { __t: track });
        const blob = await Promise.race([state.ic.takePhoto(), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 3500))]);
        if (!blob || !blob.size) return null;
        const bmp = await createImageBitmap(blob, { imageOrientation: "from-image", resizeWidth: 1620, resizeQuality: "high" }).catch(() => createImageBitmap(blob, { imageOrientation: "from-image" }));
        const vP = video.videoHeight > video.videoWidth, bP = bmp.height > bmp.width;
        if (vP !== bP) { bmp.close && bmp.close(); return null; }      // orientasi tidak cocok → pakai frame video
        // Perkecil bertahap supaya tidak aliasing, lalu crop "cover" ke CW×CH.
        const sc = Math.max(CW / bmp.width, CH / bmp.height), sw = CW / sc, sh = CH / sc;
        const c = document.createElement("canvas"); c.width = CW; c.height = CH;
        const x = c.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
        x.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, 0, 0, CW, CH);
        bmp.close && bmp.close();
        const d = x.getImageData(CW * 0.25, CH * 0.25, 8, 8).data; let l = 0; for (let i = 0; i < d.length; i += 4) l += d[i] + d[i + 1] + d[i + 2];
        if (l / (d.length / 4 * 3) < 6) return null;                    // hitam = gagal
        return c;
      } catch (e) { return null; }
    }

    /** Tunggu frame kamera berikutnya (maks 120 ms). */
    function nextFrame() {
      return new Promise((res) => {
        const t = setTimeout(res, 120);
        if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(() => { clearTimeout(t); res(); });
        else { clearTimeout(t); setTimeout(res, 50); }
      });
    }
    async function shootNow() {
      if (state.shooting) return;
      cancelCount();
      if (!video.videoWidth) return;
      state.shooting = true; setMsg("Memproses foto…");
      try {
        const still = await grabStill();
        if (still) {                                     // jalur utama: foto diam ISP + filter GPU (seperti TikTok)
          renderView(true, still);
          octx.globalAlpha = 1; octx.drawImage(view, 0, 0, CW, CH);
          state.usedStill = true;
        } else {
        state.usedStill = false;
        renderView(true);                               // resolusi foto, TIDAK dicerminkan
        octx.globalAlpha = 1; octx.drawImage(view, 0, 0, CW, CH);
        // Cahaya redup → rata-ratakan 3 frame untuk membuang noise; dibatalkan bila HP/wajah bergerak.
        if (state.lum != null && state.lum < 100) {
          const pc = document.createElement("canvas"); pc.width = 24; pc.height = 36;
          const px = pc.getContext("2d", { willReadFrequently: true });
          const sample = () => { px.drawImage(video, 0, 0, 24, 36); return px.getImageData(0, 0, 24, 36).data; };
          const base = sample();
          for (let k = 1; k < 3; k++) {
            await nextFrame();
            if (state.stopped || !video.videoWidth) break;
            const cur = sample(); let d = 0;
            for (let i = 1; i < cur.length; i += 4) d += Math.abs(cur[i] - base[i]);
            if (d / (24 * 36) > 5) break;
            renderView(true);
            octx.globalAlpha = 1 / (k + 1); octx.drawImage(view, 0, 0, CW, CH); octx.globalAlpha = 1;
          }
        }
        }
      } finally { octx.globalAlpha = 1; state.shooting = false; msg.hidden = true; stage.dataset.still = state.usedStill ? "1" : "0"; }
      drawStamp(octx, CW, CH, stampData(new Date())); // stempel terbaru ditulis ke foto
      flashEl.classList.remove("is-on"); void flashEl.offsetWidth; flashEl.classList.add("is-on");
      try { if (navigator.vibrate) navigator.vibrate(35); } catch (e) { /* abaikan */ }
      const url = out.toDataURL("image/jpeg", JPEG_QUALITY);
      stopCamera();
      showReview(url);
    }

    function beginCount(n, auto) {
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
    function startShoot() {
      if (state.counting) { cancelCount(); refreshShootBtn(); return; }   // ketuk lagi = batal
      if (!state.timer) { shootNow(); return; }
      beginCount(state.timer, false);
    }

    levelInput.addEventListener("input", () => {
      state.beauty.level = Number(levelInput.value);
      if (state.beauty.level > 0 && !state.beauty.on) state.beauty.on = true;
      saveBeautyPrefs(state.beauty); refreshBeautyUi(); openMenu(true);   // geser slider = menu tetap terbuka
    }, { signal: abort.signal });

    container.addEventListener("click", async (e) => {
      const pre = e.target.closest("[data-preset]");
      if (btyBox.dataset.open === "true" && !e.target.closest(".lx-bty") && !e.target.closest('[data-act="beauty"]')) openMenu(false);
      if (dockEl.dataset.open === "true" && !e.target.closest(".lx-dock") && !e.target.closest(".lx-bty")) openDock(false);
      else if (dockEl.dataset.open === "true" && e.target.closest(".lx-dock") && !e.target.closest('[data-act="menu"]') && btyBox.dataset.open !== "true") { clearTimeout(state.dockT); state.dockT = setTimeout(() => openDock(false), 10000); }
      setTimeout(refreshBurgerDot, 0);
      if (pre) {
        if (pre.dataset.preset === "off") state.beauty.on = false;
        else { state.beauty.preset = pre.dataset.preset; state.beauty.on = true; if (state.beauty.level <= 0) state.beauty.level = 60; }
        saveBeautyPrefs(state.beauty); refreshBeautyUi();
        clearTimeout(state.menuT); state.menuT = setTimeout(() => openMenu(false), 550);   // beri jeda agar efek terlihat, lalu sembunyikan
        return;
      }
      const btn = e.target.closest("[data-act]");
      if (!btn || (btn.disabled && !(btn.dataset.act === "shoot" && state.counting))) return;
      const act = btn.dataset.act;
      if (act === "shoot") {
        startShoot();
      } else if (act === "menu") {
        openDock(dockEl.dataset.open !== "true");
      } else if (act === "beauty") {
        openMenu(btyBox.dataset.open !== "true");
      } else if (act === "flip") {
        cancelCount();
        state.facing = state.facing === "user" ? "environment" : "user";
        startStream();
      } else if (act === "timer") {
        state.timer = state.timer ? 0 : 3;
        btn.setAttribute("aria-pressed", String(!!state.timer));
        btn.querySelector("b").textContent = state.timer ? "3 dtk" : "Off"; btn.dataset.val = state.timer ? "3" : "";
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
