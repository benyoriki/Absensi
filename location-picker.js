/* ==========================================================================
   PT. DIGITAL PRG — PEMILIH TITIK ABSEN (v48)
   Peta ringan tanpa library: geser peta sampai pin (tengah) tepat di titik
   absen. Mendukung geser 1 jari, cubit 2 jari, roda mouse, tap-dua-kali,
   mode Peta/Satelit, lingkaran radius absensi (skala nyata), dan penanda
   titik lama. Ubin peta dimuat langsung dari server tile (butuh internet).
   ========================================================================== */
const LocationPicker = (function () {
  "use strict";

  const TILE = 256;
  const LAYERS = {
    map: { url: (z, x, y) => "https://tile.openstreetmap.org/" + z + "/" + x + "/" + y + ".png", max: 19, attr: "© OpenStreetMap" },
    sat: { url: (z, x, y) => "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/" + z + "/" + y + "/" + x, max: 19, attr: "Imagery © Esri" }
  };
  const PIN_SVG = '<svg viewBox="0 0 30 40" aria-hidden="true"><path d="M15 39C15 39 2 24.5 2 14.5A13 13 0 0 1 28 14.5C28 24.5 15 39 15 39Z" fill="#E5322D" stroke="#fff" stroke-width="2.4"/><circle cx="15" cy="14.5" r="4.6" fill="#fff"/></svg>';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lonToX = (lon) => (lon + 180) / 360;
  const latToY = (lat) => {
    const s = Math.sin(clamp(lat, -85.05, 85.05) * Math.PI / 180);
    return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
  };
  const xToLon = (x) => x * 360 - 180;
  const yToLat = (y) => { const n = Math.PI - 2 * Math.PI * y; return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };

  /**
   * create(root, opts)
   *  opts.onMove(lat, lon)   dipanggil saat pusat peta berubah oleh pengguna
   *  opts.getRadius()        radius absensi (m) untuk lingkaran
   * Mengembalikan { setCenter, getCenter, setOldPoint, refreshRadius, resize, setLayer, destroy }
   */
  function create(root, opts) {
    opts = opts || {};
    root.innerHTML =
      '<div class="lp__tiles"></div>' +
      '<div class="lp__circle"></div>' +
      '<div class="lp__old" style="position:absolute;left:0;top:0;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#64748b;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5);display:none;z-index:2;pointer-events:none" title="Titik lama"></div>' +
      '<div class="lp__pin">' + PIN_SVG + '</div>' +
      '<div class="lp__hint">Geser peta — pin harus tepat di titik absen</div>' +
      '<div class="lp__zoom"><button type="button" data-z="1" aria-label="Perbesar">+</button><button type="button" data-z="-1" aria-label="Perkecil">−</button></div>' +
      '<button type="button" class="lp__here" aria-label="Pusatkan ke lokasi saya" title="Lokasi saya">◎</button>' +
      '<div class="lp__attr"></div>';
    const tilesEl = root.querySelector(".lp__tiles");
    const circleEl = root.querySelector(".lp__circle");
    const oldEl = root.querySelector(".lp__old");
    const hintEl = root.querySelector(".lp__hint");
    const attrEl = root.querySelector(".lp__attr");

    let cx = lonToX(106.8), cy = latToY(-6.2), zoom = 17; // pusat dalam koordinat dunia 0..1
    let layer = "map";
    let W = root.clientWidth || 300, H = root.clientHeight || 260;
    let oldPt = null;
    const imgs = new Map();
    const pointers = new Map();
    let pinch = null, dragging = false, raf = 0;

    function maxZoom() { return LAYERS[layer].max; }
    function scale() { return Math.pow(2, zoom); }

    function layout() {
      raf = 0;
      W = root.clientWidth || W; H = root.clientHeight || H;
      const zi = clamp(Math.round(zoom), 2, maxZoom());
      const s = Math.pow(2, zoom - zi);                // skala piksel ubin
      const n = Math.pow(2, zi);
      const worldPx = TILE * n;
      const centerPx = cx * worldPx, centerPy = cy * worldPx;
      const tw = TILE * s;
      const x0 = Math.floor((centerPx - W / 2 / s) / TILE), x1 = Math.floor((centerPx + W / 2 / s) / TILE);
      const y0 = Math.floor((centerPy - H / 2 / s) / TILE), y1 = Math.floor((centerPy + H / 2 / s) / TILE);
      const keep = new Set();
      for (let ty = y0; ty <= y1; ty++) {
        if (ty < 0 || ty >= n) continue;
        for (let tx = x0; tx <= x1; tx++) {
          const wx = ((tx % n) + n) % n;
          const key = layer + "/" + zi + "/" + wx + "/" + ty + "@" + tx;
          keep.add(key);
          let im = imgs.get(key);
          if (!im) {
            im = new Image();
            im.alt = ""; im.draggable = false; im.decoding = "async";
            im.style.opacity = "0"; im.style.transition = "opacity .2s";
            im.onload = () => { im.style.opacity = "1"; };
            im.onerror = () => { im.style.opacity = "0"; };
            im.src = LAYERS[layer].url(zi, wx, ty);
            tilesEl.appendChild(im);
            imgs.set(key, im);
          }
          im.style.width = im.style.height = (tw + 0.5) + "px";
          im.style.left = Math.round(W / 2 + (tx * TILE - centerPx) * s) + "px";
          im.style.top = Math.round(H / 2 + (ty * TILE - centerPy) * s) + "px";
        }
      }
      imgs.forEach((im, key) => { if (!keep.has(key)) { im.src = ""; if (im.parentNode) im.parentNode.removeChild(im); imgs.delete(key); } });
      updateOverlays();
    }
    function schedule() { if (!raf) raf = requestAnimationFrame(layout); }

    function metersPerPixel() {
      const lat = yToLat(cy);
      return 156543.03392 * Math.cos(lat * Math.PI / 180) / scale();
    }
    function updateOverlays() {
      const r = typeof opts.getRadius === "function" ? Number(opts.getRadius()) : 0;
      if (r > 0) {
        const d = Math.min(2 * r / metersPerPixel(), 4000);
        circleEl.style.display = "";
        circleEl.style.width = circleEl.style.height = d + "px";
      } else circleEl.style.display = "none";
      if (oldPt) {
        const wp = TILE * scale();
        const px = W / 2 + (lonToX(oldPt.lon) - cx) * wp, py = H / 2 + (latToY(oldPt.lat) - cy) * wp;
        const inside = px > -10 && px < W + 10 && py > -10 && py < H + 10;
        oldEl.style.display = inside ? "" : "none";
        oldEl.style.transform = "translate(" + px + "px," + py + "px)";
      } else oldEl.style.display = "none";
      attrEl.textContent = LAYERS[layer].attr;
    }
    function emit() { if (opts.onMove) opts.onMove(yToLat(cy), xToLon(cx)); }
    function dismissHint() { hintEl.classList.add("is-off"); }

    function panBy(dx, dy) {
      const wp = TILE * scale();
      cx -= dx / wp; cy -= dy / wp;
      cy = clamp(cy, 0.001, 0.999);
      cx = ((cx % 1) + 1) % 1;
    }
    function setZoom(z) { zoom = clamp(z, 3, maxZoom() + 1); }

    /* ---------- input ---------- */
    root.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".lp__zoom, .lp__here")) return;
      try { root.setPointerCapture(e.pointerId); } catch (err) { /* abaikan */ }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dragging = true; root.classList.add("is-drag"); dismissHint();
      if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
      }
    });
    root.addEventListener("pointermove", (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pointers.size === 2 && pinch) {
        const [a, b] = Array.from(pointers.values());
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch.d > 0) setZoom(pinch.z + Math.log2(d / pinch.d));
      } else if (pointers.size === 1) {
        panBy(dx, dy);
      }
      schedule(); emit();
    });
    function endPointer(e) {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (!pointers.size) { dragging = false; root.classList.remove("is-drag"); zoom = Math.round(zoom * 4) / 4; schedule(); }
    }
    root.addEventListener("pointerup", endPointer);
    root.addEventListener("pointercancel", endPointer);
    root.addEventListener("wheel", (e) => {
      e.preventDefault(); dismissHint();
      setZoom(zoom - e.deltaY * 0.0025); schedule();
    }, { passive: false });
    root.addEventListener("dblclick", (e) => {
      if (e.target.closest(".lp__zoom, .lp__here")) return;
      setZoom(Math.round(zoom) + 1); schedule();
    });
    root.querySelectorAll(".lp__zoom button").forEach((b) => b.addEventListener("click", () => {
      setZoom(Math.round(zoom) + Number(b.dataset.z)); schedule(); dismissHint();
    }));
    root.querySelector(".lp__here").addEventListener("click", () => { if (opts.onLocate) opts.onLocate(); });

    const api = {
      setCenter(lat, lon, z) {
        cx = lonToX(lon); cy = latToY(lat);
        if (z) setZoom(z);
        schedule();
      },
      getCenter() { return { lat: yToLat(cy), lon: xToLon(cx), zoom }; },
      setOldPoint(lat, lon) { oldPt = (lat == null) ? null : { lat, lon }; schedule(); },
      refreshRadius() { updateOverlays(); },
      resize() { W = root.clientWidth || W; H = root.clientHeight || H; schedule(); },
      setLayer(name) {
        if (!LAYERS[name] || name === layer) return;
        layer = name; if (zoom > maxZoom() + 1) zoom = maxZoom();
        imgs.forEach((im) => { im.src = ""; if (im.parentNode) im.parentNode.removeChild(im); }); imgs.clear();
        schedule();
      },
      getLayer() { return layer; },
      showHint() { hintEl.classList.remove("is-off"); },
      destroy() { imgs.clear(); root.innerHTML = ""; }
    };
    schedule();
    return api;
  }

  return { create };
})();
