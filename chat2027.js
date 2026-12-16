/* ==========================================================================
   CHAT 2027 — Chat Grup Real Time Sistem benyoriki.com
   --------------------------------------------------------------------------
   Menggantikan fungsi chat lama (initChat, loadChatMessages, sendChatMessage,
   openChat, closeChat, toggleChat, updateChatBadge) tanpa menyentuh jadwal.
   • Real time sungguhan (Firebase onValue / WebSocket) — bukan polling 5 dtk.
   • Kirim foto: dikompres di HP (maks 1280px, ±100-200 KB), foto disimpan di
     node terpisah chatImg/<id> dan dimuat malas (lazy) -> daftar chat tetap ringan.
   • Reaksi, balas (swipe), edit, hapus, sematkan, cari, mengetik, online,
     draf, balasan cepat, emoji, lightbox foto, drag-drop & paste foto.
   • Kirim dokumen & video (v37cx08): file dipecah jadi potongan base64 di
     chatFile/<id>/<n>, diunduh hanya saat diketuk. Tanpa library.
   Tidak memakai library. Aman Chrome 109 / Windows 7.
   ========================================================================== */
(function () {
  "use strict";
  if (window.__cx2027) return;
  window.__cx2027 = true;

  /* ---------- konstanta ---------- */
  var MAX_SHOW = 120;           // pesan yang ditampilkan
  var MAX_KEEP = 300;           // lebih dari ini, pesan tertua dibersihkan
  var IMG_TTL = 7 * 864e5;      // foto otomatis dihapus setelah 7 hari
  var MAX_B64 = 230000;         // batas ukuran foto setelah kompres (karakter base64)
  var MAX_PHOTOS = 5;
  var MAX_DOC = 8 * 1048576;    // dokumen maks 8 MB
  var MAX_VID = 16 * 1048576;   // video maks 16 MB
  var CHUNK = 180000;           // byte per potongan (kelipatan 3 -> 240000 karakter base64)
  var FILE_TTL = 7 * 864e5;     // dokumen/video otomatis dihapus setelah 7 hari
  var BLOCKED = /\.(exe|bat|cmd|com|msi|scr|pif|vbs|vbe|js|jse|wsf|jar|apk|ps1|hta|lnk|dll|reg|sh)$/i;
  var NOEMO = !!window.__NOEMOJI;
  var RX = NOEMO ? ["+1", "<3", ":D", "!!", "OK", "Siap"] : ["👍", "❤️", "😂", "😮", "🙏", "✅"];
  var QUICK = NOEMO
    ? ["Siap", "Oke", "Otw", "Barang sudah datang", "Mohon tunggu", "Terima kasih", "Sudah selesai", "Ada kendala"]
    : ["Siap ✅", "Oke 👍", "Otw 🚛", "Barang sudah datang 📦", "Mohon tunggu ⏳", "Terima kasih 🙏", "Sudah selesai ✔️", "Ada kendala ⚠️"];
  var EMO = NOEMO ? { ":)": [":)", ":D", ";)", ":(", "<3", "(y)", "OK", "Siap", "Oke", "Mantap", "Sip", "Makasih"] } : {
    "😀": ["😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "😇", "🙂", "😉", "😍", "🥰", "😘", "😎", "🤩", "🥳", "🤔", "😴", "😮", "😢", "😭", "😡"],
    "👍": ["👍", "👎", "👌", "✌️", "🤝", "👏", "🙌", "🙏", "💪", "👋", "🤞", "☝️", "👉", "👈", "✍️", "🫡", "🤙", "🖐️", "🫶", "🤲"],
    "📦": ["📦", "🚛", "🚚", "🏭", "🧹", "🧰", "📋", "📝", "📅", "⏰", "⏳", "🔧", "🔒", "🔑", "📍", "📞", "💻", "🖨️", "📷", "🧾", "🛒", "🧯", "🦺", "🪜"],
    "❤️": ["❤️", "🧡", "💛", "💚", "💙", "💜", "🔥", "⭐", "✨", "🎉", "✅", "❌", "⚠️", "❗", "❓", "💯", "🚨", "☕", "🍜", "🌧️", "☀️", "🌙", "🎯", "🏆"]
  };
  var WEBP = (function () { try { return document.createElement("canvas").toDataURL("image/webp").indexOf("data:image/webp") === 0; } catch (e) { return false; } })();
  var COARSE = !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);

  var IC = {
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7z"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01M15 9h.01"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    more: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
    reply: '<path d="M9 14 4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    pin: '<path d="M12 17v5"/><path d="M9 3h6l-1 7 4 3v2H6v-2l4-3z"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    check2: '<path d="M2 12.5l4.5 4.5L16 7.5"/><path d="M11 15.5l2 1.5L22 7.5"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    shrink: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    bellOff: '<path d="M13.7 21a2 2 0 0 1-3.4 0"/><path d="M18.6 13A17 17 0 0 1 18 8a6 6 0 0 0-9.3-5"/><path d="M6.3 6.3A6 6 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="m1 1 22 22"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    film: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m10 9 5 3-5 3z"/>',
    play: '<path d="M7 4.5v15l13-7.5z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2.6"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
    pause: '<rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/>',
    clip: '<path d="m21 11-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2L9.9 16.9a1.8 1.8 0 0 1-2.6-2.6L15 6.6"/>'
  };
  function ic(n, c) { return '<svg class="cx-i ' + (c || "") + '" viewBox="0 0 24 24" aria-hidden="true">' + (IC[n] || "") + "</svg>"; }

  /* ---------- state ---------- */
  var S = {
    me: "", msgs: {}, ids: [], pend: {}, known: {}, nodes: {}, pin: null, typing: {}, pres: {},
    open: false, loaded: false, started: false, conn: true, sound: true, wide: false,
    lastRead: 0, unreadFrom: 0, unread: 0, replyTo: null, editId: null, files: [],
    imgs: {}, imgOrder: [], gone: {}, imgQ: [], imgBusy: 0, search: "", atBottom: true, newBelow: 0,
    up: {}, dl: {}, aud: null, rec: null, blobs: {}, blobOrder: [], fgone: {}, fdel: {}, lbUrl: "",
    hs: false, io: null, lastTypeW: 0, typeT: 0, hbT: 0, prunedOnce: false, firstRender: true, popId: null
  };

  /* ---------- util ---------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  /* Mode tampilan: "mobile" = layar penuh ala WhatsApp. Termasuk HP yang membuka "Situs desktop"
     (lebar halaman 980px tetapi layar fisik < 600px) -> panel diskalakan agar tulisan tetap terbaca. */
  function calcMode() {
    var iw = window.innerWidth || 1024, sw = 0;
    try { sw = Math.min(screen.width || 0, screen.height || 0); } catch (e) { }
    var phone = !!(COARSE && sw && sw <= 600);
    var vw = (window.visualViewport && window.visualViewport.width) || iw;
    S.mobile = iw <= 768 || phone;
    S.ph = phone && iw > 768;
    S.f = S.ph && sw ? clamp(vw / sw, 1, 4) : 1;
    var h = document.documentElement;
    h.classList.toggle("cx-m", S.mobile); h.classList.toggle("cx-ph", S.ph);
    h.style.setProperty("--cx-f", S.f.toFixed(3));
  }
  function isMobile() { return !!S.mobile; }
  function fit(node) {
    if (!node) return;
    var st = node.style;
    if (!S.mobile) { st.left = st.top = st.width = st.height = st.right = st.bottom = st.transform = st.transformOrigin = ""; return; }
    var vv = window.visualViewport, f = S.f || 1;
    var w = vv ? vv.width : window.innerWidth, h = vv ? vv.height : window.innerHeight;
    st.left = (vv ? vv.offsetLeft : 0) + "px"; st.top = (vv ? vv.offsetTop : 0) + "px"; st.right = "auto"; st.bottom = "auto";
    st.width = (w / f) + "px"; st.height = (h / f) + "px";
    st.transformOrigin = "0 0"; st.transform = f > 1.01 ? "scale(" + f + ")" : "";
  }
  function relayout() {
    calcMode();
    var p = $("chatPanel"); if (!p) return;
    if (S.open) { fit(p); fit($("cxLb")); if (S.mobile && S.atBottom) scrollBottom(false); }
    else if (!S.mobile) fit(p);
  }
  function isAdminNow() { try { return !!isAdmin; } catch (e) { return false; } }
  function nk(n) { return String(n || "anon").replace(/[.#$\/\[\]\s]+/g, "_").slice(0, 30) || "anon"; }
  function hue(n) { var h = 7; n = String(n || ""); for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) % 360; return h; }
  function initials(n) { var p = String(n || "?").trim().split(/\s+/); return ((p[0] || "?")[0] + (p.length > 1 ? p[1][0] : "")).toUpperCase(); }
  function timeStr(t) { try { return new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function dayLabel(t) {
    var d = new Date(t), n = new Date(), y = new Date(Date.now() - 864e5);
    if (dayKey(d) === dayKey(n)) return "Hari Ini";
    if (dayKey(d) === dayKey(y)) return "Kemarin";
    try { return d.toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short", year: "numeric" }); } catch (e) { return d.toDateString(); }
  }
  function newId() { return "msg_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5); }
  function setOpenFlag(v) { try { chatOpen = v; } catch (e) { } }
  function setGlobalName(n) { try { currentUserName = n; } catch (e) { } }
  function preview(m) { return m.img && !m.pesan ? (NOEMO ? "[Foto]" : "📷 Foto") : m.file && !m.pesan ? fTxt(m) : (m.pesan || ""); }
  function raw() { return (window.__fbRaw && window.db && !window.__fbOffline) ? window.__fbRaw : null; }
  function toast(t) {
    var p = $("chatPanel"); if (!p) return;
    var old = p.querySelector(".cx-toast"); if (old) old.remove();
    var e = el("div", "cx-toast"); e.textContent = t; p.appendChild(e);
    setTimeout(function () { if (e.parentNode) e.remove(); }, 2500);
  }
  function vib(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } }

  /* ---------- format teks ---------- */
  var URL_RE = /https?:\/\/[^\s<>"']+/g;
  function fmtInline(t) {
    t = esc(t);
    t = t.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    t = t.replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,!?])/g, "$1<b>$2</b>");
    t = t.replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,!?])/g, "$1<i>$2</i>").replace(/(^|[\s(])~([^~\n]+)~(?=$|[\s).,!?])/g, "$1<s>$2</s>");
    t = t.replace(/(^|[\s(])@([\w.\-]{2,24})/g, '$1<span class="cx-mention">@$2</span>');
    return t;
  }
  function fmt(raw_) {
    var s = String(raw_ || ""), out = "", last = 0, m;
    URL_RE.lastIndex = 0;
    while ((m = URL_RE.exec(s))) {
      var u = m[0], tail = "", tm = u.match(/[.,;:!?)\]]+$/);
      if (tm) { tail = tm[0]; u = u.slice(0, -tail.length); }
      out += fmtInline(s.slice(last, m.index));
      var label = u.replace(/^https?:\/\//, ""); if (label.length > 38) label = label.slice(0, 36) + "…";
      out += '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + "</a>" + fmtInline(tail);
      last = m.index + m[0].length;
    }
    out += fmtInline(s.slice(last));
    return out.replace(/\n/g, "<br>");
  }

  /* ==========================================================================
     STATIS: ikon pada markup awal, nama, event
     ========================================================================== */
  function injectIcons() {
    var map = { cxLogoIc: "chat", chatToggleBtn: "chat", cxSearchBtn: "search", cxMenuBtn: "more", cxExpandBtn: "expand", cxCloseBtn: "x", cxEmojiBtn: "smile", cxAttachBtn: "clip", cxQuickBtn: "mic", cxSend: "send", cxJump: "down", cxPinIc: "pin", cxReplyIc: "reply" };
    Object.keys(map).forEach(function (id) { var e = $(id); if (e && !e.querySelector("svg")) e.insertAdjacentHTML("afterbegin", ic(map[id])); });
    var sx = $("cxSearchClose"); if (sx && !sx.querySelector("svg")) sx.innerHTML = ic("x");
    var pu = $("cxPinX"); if (pu && !pu.querySelector("svg")) pu.innerHTML = ic("x");
    var rx = $("cxReplyX"); if (rx && !rx.querySelector("svg")) rx.innerHTML = ic("x");
  }

  function wireUI() {
    var panel = $("chatPanel"); if (!panel) return false;
    injectIcons();
    $("cxCloseBtn").addEventListener("click", function () { closeChat(); });
    $("cxExpandBtn").addEventListener("click", toggleWide);
    $("cxSearchBtn").addEventListener("click", function () { toggleSearch(); });
    $("cxSearchClose").addEventListener("click", function () { toggleSearch(false); });
    $("cxSearchInput").addEventListener("input", function () { S.search = this.value.trim().toLowerCase(); applySearch(); });
    $("cxMenuBtn").addEventListener("click", function (e) { e.stopPropagation(); toggleMenu(); });
    $("cxSend").addEventListener("click", send);
    $("cxEmojiBtn").addEventListener("click", function (e) { e.stopPropagation(); togglePicker("emoji"); });
    $("cxAttachBtn").addEventListener("click", function (e) { e.stopPropagation(); togglePicker("attach"); });
    var qb = $("cxQuickBtn"); qb.setAttribute("aria-label", "Pesan suara"); qb.title = "Pesan suara"; qb.addEventListener("click", function (e) { e.stopPropagation(); closePickers(); recStart(); });
    $("cxFileGallery").addEventListener("change", function () { addFiles(this.files); this.value = ""; });
    $("cxFileCamera").addEventListener("change", function () { addFiles(this.files); this.value = ""; });
    ensureFileInputs();
    $("cxFileDoc").addEventListener("change", function () { addFiles(this.files); this.value = ""; });
    $("cxFileVideo").addEventListener("change", function () { addFiles(this.files); this.value = ""; });
    var ab = $("cxAttachBtn"); ab.setAttribute("aria-label", "Lampirkan foto, video, dokumen"); ab.title = "Lampirkan";
    $("cxReplyX").addEventListener("click", cancelCompose);
    $("cxPinX").addEventListener("click", function (e) { e.stopPropagation(); setPin(null); });
    $("cxPin").addEventListener("click", function () { if (S.pin && S.pin.id) jumpTo(S.pin.id); });
    $("cxJump").addEventListener("click", function () { scrollBottom(true); });

    // daftar balasan cepat
    var q = $("cxQuick");
    QUICK.forEach(function (t) { var b = el("button"); b.type = "button"; b.textContent = t; b.addEventListener("click", function () { var ta = $("cxInput"); ta.value = (ta.value ? ta.value + " " : "") + t; onInput(); if (!COARSE) ta.focus(); }); q.appendChild(b); });

    // textarea
    var ta = $("cxInput");
    ta.addEventListener("input", onInput);
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
    ta.addEventListener("paste", function (e) {
      var items = (e.clipboardData && e.clipboardData.files) || [];
      var imgs = []; for (var i = 0; i < items.length; i++) if (/^image\//.test(items[i].type)) imgs.push(items[i]);
      if (imgs.length) { e.preventDefault(); addFiles(imgs); }
    });

    // daftar pesan: delegasi
    var box = $("chatMessages");
    box.addEventListener("scroll", onScroll, { passive: true });
    box.addEventListener("click", onMsgClick);
    box.addEventListener("contextmenu", function (e) { var b = e.target.closest(".cx-bub"); if (!b) return; e.preventDefault(); openActions(b.parentNode.dataset.id, e.clientX, e.clientY); });
    wireTouch(box);

    // drag & drop foto
    var dragN = 0;
    panel.addEventListener("dragenter", function (e) { if (hasFiles(e)) { dragN++; panel.classList.add("dragging"); } });
    panel.addEventListener("dragover", function (e) { if (hasFiles(e)) e.preventDefault(); });
    panel.addEventListener("dragleave", function () { dragN = Math.max(0, dragN - 1); if (!dragN) panel.classList.remove("dragging"); });
    panel.addEventListener("drop", function (e) { dragN = 0; panel.classList.remove("dragging"); if (hasFiles(e)) { e.preventDefault(); addFiles(e.dataTransfer.files); } });

    // klik di luar menutup picker/menu
    document.addEventListener("click", function (e) {
      if (!e.target.closest || !e.target.closest("#cxMenu, #cxMenuBtn")) closeMenu();
      if (!e.target.closest(".cx-emoji, .cx-attach, #cxEmojiBtn, #cxAttachBtn")) closePickers();
    });
    // Esc berlapis (lightbox > popover > pencarian) sebelum handler lama menutup chat
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || !S.open) return;
      if ($("cxLb")) { closeLightbox(); e.stopImmediatePropagation(); return; }
      if (panel.querySelector(".cx-pop, .cx-dialog")) { closePop(); e.stopImmediatePropagation(); return; }
      if (!$("cxSearch").hidden) { toggleSearch(false); e.stopImmediatePropagation(); return; }
      if ($("cxMenu") || panel.querySelector(".cx-emoji, .cx-attach")) { closeMenu(); closePickers(); e.stopImmediatePropagation(); return; }
      if (S.editId || S.replyTo) { cancelCompose(); e.stopImmediatePropagation(); }
    }, true);
    window.addEventListener("popstate", function () { if (S.hs) { S.hs = false; if (S.open) closeChat(true); } });
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) { heartbeat(); if (S.open) markRead(); }
    });
    window.addEventListener("pagehide", function () { if (S.me && window.firebaseSet && window.db) { try { window.firebaseSet(window.firebaseRef(window.db, "presence/" + nk(S.me)), null); } catch (e) { } } });

    // keyboard HP (iOS/Android): sesuaikan tinggi panel
    calcMode();
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", relayout);
      window.visualViewport.addEventListener("scroll", function () { if (S.open && S.mobile) fit(panel), fit($("cxLb")); });
    }
    window.addEventListener("resize", relayout);
    window.addEventListener("orientationchange", function () { setTimeout(relayout, 250); });
    S.onVV = relayout;

    S.wide = lsGet("cxWide") === "1"; panel.classList.toggle("cx-wide", S.wide); updateWideIcon();
    S.sound = lsGet("cxSound") !== "0";
    S.me = lsGet("chatNama") || "";
    S.lastRead = +lsGet("cxLastRead") || 0;
    var draft = lsGet("cxDraft"); if (draft) { ta.value = draft; autoGrow(); }
    updateSend();
    return true;
  }
  function hasFiles(e) { var t = e.dataTransfer && e.dataTransfer.types; if (!t) return false; for (var i = 0; i < t.length; i++) if (t[i] === "Files") return true; return false; }

  /* ---------- buka / tutup ---------- */
  function openChat() {
    var panel = $("chatPanel"); if (!panel) return;
    S.unreadFrom = S.lastRead;
    S.open = true; setOpenFlag(true);
    panel.classList.add("open"); panel.setAttribute("aria-hidden", "false");
    document.body.classList.add("cx-open");
    calcMode();
    if (isMobile()) { document.documentElement.classList.add("cx-lock"); pushHist(); }
    fit(panel);
    var b = $("chatBadge"); if (b) b.style.display = "none";
    S.unread = 0; setBadge(0);
    if (!S.me && S.started) showOnboard(false);
    S.firstRender = true;
    render();
    // gulir ke "pesan baru" bila ada, kalau tidak ke bawah
    setTimeout(function () {
      var d = panel.querySelector(".cx-unread");
      if (d) { var box = $("chatMessages"); box.scrollTop = Math.max(0, d.offsetTop - 60); onScroll(); } else scrollBottom(false);
      markRead();
    }, 30);
    if (!COARSE && S.me) setTimeout(function () { var t = $("cxInput"); if (t) t.focus(); }, 260);
    heartbeat();
  }
  function closeChat(fromPop) {
    var panel = $("chatPanel"); if (!panel) return;
    closePop(); closeMenu(); closePickers(); closeLightbox(); recStop(false); audStop();
    S.open = false; setOpenFlag(false); S.unreadFrom = 0;
    panel.classList.remove("open"); panel.setAttribute("aria-hidden", "true");
    document.body.classList.remove("cx-open");
    document.documentElement.classList.remove("cx-lock");
    var ps = panel.style; ps.height = ps.top = ps.bottom = ps.left = ps.right = ps.width = ps.transform = ps.transformOrigin = "";
    toggleSearch(false);
    stopTyping();
    if (S.hs && !fromPop) { S.hs = false; try { history.back(); } catch (e) { } }
  }
  function toggleChat() { S.open ? closeChat() : openChat(); }
  function pushHist() { if (!S.hs) { try { history.pushState({ cx: 1 }, ""); S.hs = true; } catch (e) { } } }
  function toggleWide() { S.wide = !S.wide; lsSet("cxWide", S.wide ? "1" : "0"); $("chatPanel").classList.toggle("cx-wide", S.wide); updateWideIcon(); setTimeout(function () { if (S.atBottom) scrollBottom(false); }, 280); }
  function updateWideIcon() { var b = $("cxExpandBtn"); if (b) { b.innerHTML = ic(S.wide ? "shrink" : "expand"); b.title = S.wide ? "Perkecil" : "Perbesar"; } }

  /* ---------- badge ---------- */
  function setBadge(n) {
    n = +n || 0; var txt = n > 99 ? "99+" : String(n);
    var b = $("chatBadge");
    if (b) {
      if (n > 0) { b.style.display = "flex"; b.textContent = txt; b.classList.add("pulse"); }
      else { b.style.display = "none"; b.classList.remove("pulse"); }
    }
    /* lencana angka di menu bawah HP (seperti WhatsApp) */
    var nb = $("mobileNavBadge");
    if (nb) {
      var btn = nb.parentNode;
      if (n > 0) {
        var ch = nb.textContent !== txt; nb.textContent = txt; nb.style.display = "flex";
        if (ch) { nb.classList.remove("cx-bump"); void nb.offsetWidth; nb.classList.add("cx-bump"); }
        if (btn) { btn.classList.add("has-unread"); btn.setAttribute("aria-label", "Chat, " + n + " pesan belum dibaca"); }
      } else {
        nb.style.display = "none"; nb.classList.remove("cx-bump");
        if (btn) { btn.classList.remove("has-unread"); btn.removeAttribute("aria-label"); }
      }
    }
    /* judul tab "(5) Jadwal Admin…" + angka di ikon aplikasi terpasang (PWA) */
    try { var base = document.title.replace(/^\(\d+\+?\)\s*/, ""); document.title = n > 0 ? "(" + txt + ") " + base : base; } catch (e) { }
    try {
      if (n > 0 && navigator.setAppBadge) navigator.setAppBadge(n).catch(function () { });
      else if (n <= 0 && navigator.clearAppBadge) navigator.clearAppBadge().catch(function () { });
    } catch (e) { }
  }

  /* ==========================================================================
     DATA REAL TIME
     ========================================================================== */
  function startData() {
    var r = raw();
    if (r && r.onValue) {
      try {
        r.onValue(r.ref(window.db, "chatGlobal"), function (s) { S.rt = true; onMsgs(s.exists() ? s.val() : {}); }, function () { S.rt = false; fallbackPoll(); });
        r.onValue(r.ref(window.db, "chatPin"), function (s) { S.pin = s.exists() ? s.val() : null; renderPin(); }, function () { });
        r.onValue(r.ref(window.db, "typing"), function (s) { S.typing = s.exists() ? s.val() : {}; renderSub(); }, function () { });
        r.onValue(r.ref(window.db, "presence"), function (s) { S.pres = s.exists() ? s.val() : {}; renderSub(); }, function () { });
        r.onValue(r.ref(window.db, ".info/connected"), function (s) { S.conn = s.val() === true; renderSub(); }, function () { });
        return;
      } catch (e) { }
    }
    fallbackPoll();
  }
  function fallbackPoll() {
    if (S.poll || !window.firebaseGet || !window.db) return;
    var go = function () {
      if (!S.open && Date.now() - (S.lastPoll || 0) < 30000) return;
      if (document.hidden) return;
      S.lastPoll = Date.now();
      window.firebaseGet(window.firebaseRef(window.db, "chatGlobal")).then(function (s) { onMsgs(s.exists() ? s.val() : {}); }).catch(function () { });
    };
    go(); S.poll = setInterval(go, 5000);
  }

  function saveCache() {
    if (S.cacheT) return;
    S.cacheT = setTimeout(function () {
      S.cacheT = 0;
      try {
        var o = {}; S.ids.slice(-60).forEach(function (k) { var m = S.msgs[k]; o[k] = { nama: m.nama, pesan: m.pesan, waktu: m.waktu, replyTo: m.replyTo, img: m.img ? { w: m.img.w, h: m.img.h } : undefined, edited: m.edited, lp: m.lp, file: m.file }; });
        var j = JSON.stringify(o); if (j.length < 120000) lsSet("cxCache", j);
      } catch (e) { }
    }, 3000);
  }
  function onMsgs(d, fromCache) {
    var first = !S.synced; if (!fromCache) S.synced = true; S.loaded = true;
    S.msgs = d && typeof d === "object" ? d : {};
    var ids = Object.keys(S.msgs).filter(function (k) { var m = S.msgs[k]; return m && typeof m === "object" && m.waktu; });
    ids.sort(function (a, b) { return (S.msgs[a].waktu - S.msgs[b].waktu) || (a < b ? -1 : 1); });
    S.ids = ids;
    Object.keys(S.pend).forEach(function (k) { if (S.msgs[k]) delete S.pend[k]; });

    var fresh = [];
    ids.forEach(function (k) { if (!S.known[k]) { S.known[k] = 1; if (!first) fresh.push(k); } });
    var newest = ids.length ? S.msgs[ids[ids.length - 1]].waktu : 0;
    if (first && !S.lastRead) { S.lastRead = newest; lsSet("cxLastRead", String(newest)); }

    var others = fresh.filter(function (k) { return S.msgs[k].nama !== S.me; });
    if (others.length && (!S.open || document.hidden)) notify(others);
    if (!S.open || document.hidden) {
      S.unread = ids.filter(function (k) { return S.msgs[k].nama !== S.me && S.msgs[k].waktu > S.lastRead; }).length;
      setBadge(S.unread);
    }
    var wasBottom = S.atBottom;
    render();
    if (S.open) {
      if (wasBottom) { scrollBottom(!first); markRead(); }
      else if (others.length) { S.newBelow += others.length; updateJump(); }
    }
    if (!fromCache) saveCache();
    if (!fromCache && !S.prunedOnce && S.me && ids.length) { S.prunedOnce = true; setTimeout(prune, 4000); }
  }

  function notify(keys) {
    if (S.sound) beep();
    if (window.showOSNotification) {
      try {
        var lines = keys.slice(-3).map(function (k) { var m = S.msgs[k]; return "<b>" + esc(m.nama) + "</b>: " + esc(preview(m)).substring(0, 60); });
        window.showOSNotification({ kind: "chat", title: "Chat Grup Real Time", lines: lines, onClick: function () { openChat(); } });
      } catch (e) { }
    }
  }
  function beep() {
    try {
      var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      var ctx = S.ac || (S.ac = new C()); if (ctx.state === "suspended") ctx.resume();
      var o = ctx.createOscillator(), g = ctx.createGain(); o.connect(g); g.connect(ctx.destination);
      o.type = "sine"; o.frequency.setValueAtTime(880, ctx.currentTime); o.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + .09);
      g.gain.setValueAtTime(.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(.14, ctx.currentTime + .02); g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + .28);
      o.start(); o.stop(ctx.currentTime + .3);
    } catch (e) { }
  }

  function markRead() {
    if (!S.open || document.hidden) return;
    var newest = S.ids.length ? S.msgs[S.ids[S.ids.length - 1]].waktu : 0;
    if (newest > S.lastRead) { S.lastRead = newest; lsSet("cxLastRead", String(newest)); }
    S.unread = 0; setBadge(0);
  }

  /* kebersihan data (diam-diam; gagal tidak masalah) */
  function prune() {
    try {
      var r = raw(), now = Date.now(), n = 0;
      S.ids.forEach(function (k) {
        var m = S.msgs[k];
        if (m && m.file && now - m.waktu > FILE_TTL && !S.fdel[k] && n < 8) { n++; delFile(k); }
        if (m && m.img && now - m.waktu > IMG_TTL && n < 8) { n++; S.gone[k] = 1; markGone(null, k); if (r) r.set(r.ref(window.db, "chatImg/" + k), null).catch(function () { }); }
      });
      if (S.ids.length > MAX_KEEP) {
        var cut = S.ids.slice(0, Math.min(S.ids.length - (MAX_KEEP - 50), 80));
        cut.forEach(function (k) {
          window.firebaseSet(window.firebaseRef(window.db, "chatGlobal/" + k), null).catch(function () { });
          if (S.msgs[k] && S.msgs[k].img && r) r.set(r.ref(window.db, "chatImg/" + k), null).catch(function () { });
          if (S.msgs[k] && S.msgs[k].file) delFile(k);
        });
      }
    } catch (e) { }
  }

  /* ==========================================================================
     RENDER
     ========================================================================== */
  function allIds() {
    var ids = S.ids.slice(-MAX_SHOW);
    var p = Object.keys(S.pend).filter(function (k) { return !S.msgs[k]; }).sort(function (a, b) { return S.pend[a].waktu - S.pend[b].waktu; });
    return ids.concat(p);
  }
  function getMsg(id) { return S.msgs[id] || S.pend[id]; }

  function sigOf(id, m) {
    var st = !S.msgs[id] ? (m._st || "sending") : "ok";
    return [m.nama, m.pesan, m.edited || 0, JSON.stringify(m.rx || 0), m.replyTo ? (m.replyTo.id || "") + (m.replyTo.pesan || "") : "", m.img ? 1 : 0, m.file ? m.file.n + (m.file.s || 0) : 0, m.lp && m.lp.u ? m.lp.u + (m.lp.t || "") : 0, st, S.me === m.nama ? 1 : 0, mentionsMe(m) ? 1 : 0, S.pin && S.pin.id === id ? 1 : 0].join("\u0001");
  }
  function mentionsMe(m) { return !!(S.me && m.nama !== S.me && m.pesan && new RegExp("@" + S.me.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\w])", "i").test(m.pesan)); }

  function rowHTML(id, m) {
    var mine = m.nama === S.me, h = hue(m.nama);
    var st = !S.msgs[id] ? (m._st || "sending") : "ok";
    var html = "";
    if (!mine) html += '<div class="cx-av" style="--h:' + h + '" aria-hidden="true">' + esc(initials(m.nama)) + "</div>";
    html += '<div class="cx-bub' + (m.img ? " cx-hasimg" : "") + (m.file ? " cx-hasfile" : "") + (m.lp ? " cx-haslp" : "") + (m.img && !m.pesan ? " ionly" : "") + '"><div class="cx-name" style="--h:' + h + '">' + esc(m.nama) + "</div>";
    if (m.replyTo) {
      var rp = m.replyTo.img && !m.replyTo.pesan ? (NOEMO ? "[Foto]" : "📷 Foto") : (m.replyTo.pesan || "");
      html += '<button type="button" class="cx-quote"' + (m.replyTo.id ? ' data-jump="' + esc(m.replyTo.id) + '"' : "") + "><b>" + esc(m.replyTo.nama) + "</b><span>" + esc(String(rp).substring(0, 90)) + "</span></button>";
    }
    if (m.img) {
      var w = clamp(+m.img.w || 4, 1, 4000), hh = clamp(+m.img.h || 3, 1, 4000);
      html += '<button type="button" class="cx-img" data-img="' + esc(id) + '" style="aspect-ratio:' + w + " / " + hh + '" aria-label="Buka foto">' +
        (m.img.t ? '<img class="cx-tn" alt="" src="' + esc(m.img.t) + '">' : "") + '<img class="cx-fl" alt="Foto dari ' + esc(m.nama) + '" decoding="async"><span class="cx-spin"></span>' +
        '<span class="cx-gone" hidden>' + ic("image") + " Foto sudah kedaluwarsa</span></button>";
    }
    if (m.file && typeof m.file === "object" && m.file.n) html += fCardHTML(id, m, mine);
    if (m.lp && typeof m.lp === "object") html += lpCardHTML(m.lp, false);
    if (m.pesan && !(m.lp && m.lp.u && String(m.pesan).trim() === m.lp.u)) html += '<div class="cx-txt">' + fmt(m.pesan) + "</div>";
    var rx = m.rx && typeof m.rx === "object" ? m.rx : null;
    if (rx) {
      var chips = "";
      Object.keys(rx).forEach(function (e) {
        var who = rx[e] && typeof rx[e] === "object" ? Object.keys(rx[e]) : []; if (!who.length) return;
        var me = who.indexOf(nk(S.me)) > -1;
        chips += '<button type="button" class="cx-rx' + (me ? " mine" : "") + '" data-rx="' + esc(e) + '" title="' + esc(who.join(", ").replace(/_/g, " ")) + '">' + esc(e) + " <b>" + who.length + "</b></button>";
      });
      if (chips) html += '<div class="cx-rxs">' + chips + "</div>";
    }
    var tick = !mine ? "" : (st === "ok" ? ic("check2") : (st === "failed" ? ic("alert") : ic("clock")));
    html += '<div class="cx-meta">' + (m.edited ? '<span class="cx-ed">diedit</span>' : "") + "<time>" + timeStr(m.waktu) + "</time>" + tick + "</div>";
    if (st === "failed") html += '<button type="button" class="cx-retry" data-retry="' + esc(id) + '">' + (m._why ? esc(m._why) + " · " : "Gagal terkirim · ") + "Ketuk untuk kirim ulang</button>";
    html += "</div>";
    html += '<button type="button" class="cx-more" aria-label="Aksi pesan" tabindex="-1">' + ic("more", "cx-fill") + "</button>";
    html += '<span class="cx-swipe-ic">' + ic("reply") + "</span>";
    return html;
  }

  function rowEl(id, m) {
    var sig = sigOf(id, m), old = S.nodes[id];
    if (old && old._sig === sig) return old;
    var n = el("div", "cx-row " + (m.nama === S.me ? "me" : "other"), rowHTML(id, m));
    n.dataset.id = id; n._sig = sig;
    if (!S.firstRender && !old && S.loaded) n.classList.add("cx-new");
    if (mentionsMe(m)) n.classList.add("cx-mentioned");
    if (!S.msgs[id]) n.classList.add(m._st === "failed" ? "cx-failed" : "cx-sending");
    S.nodes[id] = n; if (m.file && m.file.k === "aud") audSync(id, n);
    var im = n.querySelector(".cx-img"); if (im) { if (S.gone[id]) markGone(n, id); else if (S.imgs[id]) applyImg(id, n); else observe(im); }
    return n;
  }

  function render() {
    var box = $("chatMessages"); if (!box) return;
    if (!S.loaded) {
      if (!box.querySelector(".cx-skel")) box.innerHTML = '<div class="cx-skel"><i></i><i></i><i></i><i></i></div>';
      return;
    }
    var sk = box.querySelector(".cx-skel"); if (sk) sk.remove();
    var ids = allIds(), want = [];
    if (!ids.length) {
      var e = S.nodes.__empty || (S.nodes.__empty = el("div", "cx-empty", '<div class="cx-eic">' + ic("chat") + "</div><b>Belum ada pesan</b><span>Mulai percakapan pertama di grup real time ini. Foto, balasan, dan reaksi siap dipakai.</span>"));
      want.push(e);
    } else {
      var lastDay = "", prev = null, placed = false, rows = [];
      ids.forEach(function (id) {
        var m = getMsg(id), dk = dayKey(m.waktu);
        if (dk !== lastDay) {
          var dn = S.nodes["d:" + dk] || (S.nodes["d:" + dk] = el("div", "cx-day")); dn.textContent = dayLabel(m.waktu);
          want.push(dn); lastDay = dk; prev = null;
        }
        if (S.unreadFrom && !placed && m.nama !== S.me && m.waktu > S.unreadFrom) {
          var un = S.nodes.__unread || (S.nodes.__unread = el("div", "cx-unread", "Pesan baru")), uc = 0;
          ids.forEach(function (k2) { var m2 = getMsg(k2); if (m2 && m2.nama !== S.me && m2.waktu > S.unreadFrom) uc++; });
          un.textContent = uc + (uc === 1 ? " pesan belum dibaca" : " pesan belum dibaca"); want.push(un); placed = true; prev = null;
        }
        var row = rowEl(id, m);
        var cont = !!(prev && prev.nama === m.nama && (m.waktu - prev.waktu) < 300000);
        row._cont = cont; want.push(row); rows.push(row); prev = m;
      });
      for (var i = 0; i < want.length; i++) {
        var w = want[i]; if (!w.classList || !w.classList.contains("cx-row")) continue;
        var nx = want[i + 1];
        w.classList.toggle("cx-cont", !!w._cont);
        w.classList.toggle("cx-last", !(nx && nx.classList && nx.classList.contains("cx-row") && nx._cont));
      }
    }
    // rekonsiliasi DOM (hanya ubah yang berbeda)
    for (var j = 0; j < want.length; j++) { if (box.children[j] !== want[j]) box.insertBefore(want[j], box.children[j] || null); }
    while (box.children.length > want.length) box.removeChild(box.lastChild);
    // bersihkan cache node yang sudah tidak ada
    Object.keys(S.nodes).forEach(function (k) { if (k.indexOf("__") === 0) return; var n = S.nodes[k]; if (n && !n.parentNode) delete S.nodes[k]; });
    S.firstRender = false;
    applySearch();
    renderPin(); renderSub();
  }

  /* ---------- scroll ---------- */
  function onScroll() {
    var b = $("chatMessages"); if (!b) return;
    S.atBottom = b.scrollHeight - b.scrollTop - b.clientHeight < 90;
    if (S.atBottom) { S.newBelow = 0; markRead(); }
    updateJump();
  }
  function updateJump() {
    var j = $("cxJump"); if (!j) return;
    j.hidden = S.atBottom;
    j.classList.toggle("has", S.newBelow > 0);
    var n = $("cxJumpN"); if (n) n.textContent = S.newBelow > 99 ? "99+" : S.newBelow;
  }
  function scrollBottom(smooth) {
    var b = $("chatMessages"); if (!b) return;
    var go = function () { try { b.scrollTo({ top: b.scrollHeight, behavior: smooth ? "smooth" : "auto" }); } catch (e) { b.scrollTop = b.scrollHeight; } };
    go(); requestAnimationFrame(go);
    S.atBottom = true; S.newBelow = 0; updateJump();
  }
  function jumpTo(id) {
    var n = S.nodes[id];
    if (!n || !n.parentNode) { toast("Pesan lama tidak tersedia"); return; }
    try { n.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { n.scrollIntoView(); }
    n.classList.remove("cx-flash"); void n.offsetWidth; n.classList.add("cx-flash");
    setTimeout(function () { n.classList.remove("cx-flash"); }, 1500);
  }

  /* ---------- header: online / mengetik / koneksi ---------- */
  function renderSub() {
    var s = $("chatOnlineSub"), live = $("cxLive"), dots = $("cxDots"); if (!s) return;
    var now = Date.now(), typers = Object.keys(S.typing || {}).filter(function (k) { return k !== nk(S.me) && now - (+S.typing[k] || 0) < 5000; });
    var on = Object.keys(S.pres || {}).filter(function (k) { var v = S.pres[k]; return v && v.ts && now - v.ts < 120000; });
    if (S.me && on.indexOf(nk(S.me)) < 0) on.push(nk(S.me));
    if (live) live.classList.toggle("off", !S.conn);
    if (typers.length) {
      s.textContent = typers.slice(0, 2).join(", ").replace(/_/g, " ") + (typers.length > 2 ? " dan lainnya" : "") + " sedang mengetik";
      if (dots) dots.hidden = false;
    } else {
      if (dots) dots.hidden = true;
      var pend = 0; try { pend = window.OfflineSync ? window.OfflineSync.pending() : 0; } catch (e) { }
      s.textContent = !S.conn ? ("Offline" + (pend ? " · " + pend + " menunggu kirim" : "")) : (S.loaded ? ("Real Time · " + Math.max(1, on.length) + " online") : "Menghubungkan…");
    }
  }

  /* ---------- sematan ---------- */
  function renderPin() {
    var bar = $("cxPin"); if (!bar) return;
    if (!S.pin || !S.pin.pesan && !S.pin.img) { bar.hidden = true; return; }
    bar.hidden = false;
    $("cxPinWho").textContent = "Disematkan · " + (S.pin.nama || "");
    $("cxPinTx").textContent = S.pin.img && !S.pin.pesan ? (NOEMO ? "[Foto]" : "📷 Foto") : S.pin.pesan;
  }
  function setPin(m, id) {
    if (!window.firebaseSet) return;
    var val = m ? { id: id, nama: m.nama, pesan: String(m.pesan || (m.file ? fTxt(m) : "")).slice(0, 120), img: !!m.img, by: S.me, ts: Date.now() } : null;
    var before = S.pin;
    S.pin = val; renderPin();
    window.firebaseSet(window.firebaseRef(window.db, "chatPin"), val).catch(function () {
      S.pin = before; renderPin();   /* jangan tampilkan sematan yang sebenarnya tidak tersimpan */
      toast("Gagal menyematkan — tambahkan aturan chatPin di Firebase");
    });
  }

  /* ---------- pencarian ---------- */
  function toggleSearch(force) {
    var bar = $("cxSearch"); if (!bar) return;
    var show = force == null ? bar.hidden : force;
    bar.hidden = !show; $("chatMessages").classList.toggle("cx-searching", !!show && !!S.search);
    if (show) { setTimeout(function () { $("cxSearchInput").focus(); }, 30); }
    else { $("cxSearchInput").value = ""; S.search = ""; applySearch(); }
  }
  function applySearch() {
    var q = S.search, box = $("chatMessages"); if (!box) return;
    box.classList.toggle("cx-searching", !!q);
    var n = 0, rows = box.querySelectorAll(".cx-row");
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], m = getMsg(r.dataset.id), hit = !q || (m && ((m.pesan || "").toLowerCase().indexOf(q) > -1 || (m.nama || "").toLowerCase().indexOf(q) > -1 || (m.file && String(m.file.n || "").toLowerCase().indexOf(q) > -1)));
      r.hidden = !hit; if (q && hit) n++;
    }
    var c = $("cxCount"); if (c) c.textContent = q ? n + " cocok" : "";
  }

  /* ==========================================================================
     FOTO
     ========================================================================== */
  function observe(node) {
    if (!("IntersectionObserver" in window)) { loadImg(node.dataset.img); return; }
    if (!S.io) S.io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { S.io.unobserve(en.target); loadImg(en.target.dataset.img); } });
    }, { root: $("chatMessages"), rootMargin: "400px 0px" });
    S.io.observe(node);
  }
  function applyImg(id, node) {
    node = node || S.nodes[id]; if (!node) return;
    var b = node.querySelector(".cx-img"), f = node.querySelector(".cx-fl"); if (!b || !f) return;
    if (S.imgs[id]) { if (f.getAttribute("src") !== S.imgs[id]) f.src = S.imgs[id]; f.onload = function () { b.classList.add("ok"); }; if (f.complete && f.naturalWidth) b.classList.add("ok"); }
  }
  function markGone(node, id) {
    node = node || S.nodes[id]; if (!node) return;
    var b = node.querySelector(".cx-img"); if (!b) return;
    b.classList.add("gone"); b.disabled = true; var g = b.querySelector(".cx-gone"); if (g) g.hidden = false;
  }
  function cacheOpen() { return ("caches" in window) ? caches.open("cx-img-v1") : Promise.reject(); }
  function cacheGet(id) { return cacheOpen().then(function (c) { return c.match("/__cx/" + id); }).then(function (r) { return r ? r.text() : null; }).catch(function () { return null; }); }
  function cachePut(id, v) {
    cacheOpen().then(function (c) {
      c.put("/__cx/" + id, new Response(v));
      return c.keys().then(function (ks) { if (ks.length > 80) for (var i = 0; i < ks.length - 80; i++) c.delete(ks[i]); });
    }).catch(function () { });
  }
  function remember(id, v) {
    S.imgs[id] = v; S.imgOrder.push(id);
    if (S.imgOrder.length > 40) { var d = S.imgOrder.shift(); if (d !== id && !S.pend[d]) delete S.imgs[d]; }
  }
  function loadImg(id) {
    if (!id || S.imgs[id] || S.gone[id]) { if (S.imgs[id]) applyImg(id); return; }
    if (S.imgQ.indexOf(id) < 0) S.imgQ.push(id);
    pumpImg();
  }
  function pumpImg() {
    while (S.imgBusy < 2 && S.imgQ.length) {
      (function (id) {
        S.imgBusy++;
        var done = function () { S.imgBusy--; pumpImg(); };
        cacheGet(id).then(function (v) {
          if (v) return v;
          var r = raw(); if (!r) throw new Error("offline");
          return r.get(r.ref(window.db, "chatImg/" + id)).then(function (s) {
            if (!s.exists()) { S.gone[id] = 1; return null; }
            var val = s.val(); cachePut(id, val); return val;
          });
        }).then(function (v) {
          if (v) { remember(id, v); applyImg(id); if (S.lbId === id) openLightbox(id); }
          else if (S.gone[id]) markGone(null, id);
        }).catch(function () {
          var n = S.nodes[id]; if (n) { var b = n.querySelector(".cx-img"); if (b) { var sp = b.querySelector(".cx-spin"); if (sp) sp.style.display = "none"; } }
        }).then(done, done);
      })(S.imgQ.shift());
    }
  }

  function addFiles(list) {
    if (!list || !list.length) return;
    if (!raw()) { toast("Kirim file butuh koneksi internet"); return; }
    var all = Array.prototype.slice.call(list), isImg = function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name || ""); };
    var oth = all.filter(function (f) { return !isImg(f); });
    if (oth.length) { addDoc(oth[0]); if (oth.length > 1 || all.length > oth.length) toast("Satu dokumen/video sekali kirim"); return; }
    if (S.files.some(function (f) { return f.kind; })) { S.files = []; }
    var arr = all;
    if (!arr.length) { toast("File bukan foto"); return; }
    if (S.files.length + arr.length > MAX_PHOTOS) { toast("Maksimal " + MAX_PHOTOS + " foto sekali kirim"); arr = arr.slice(0, Math.max(0, MAX_PHOTOS - S.files.length)); }
    arr.forEach(function (f) {
      if (f.size > 30 * 1048576) { toast("Foto terlalu besar (maks 30 MB)"); return; }
      var item = { key: Math.random().toString(36).slice(2), state: "work", url: URL.createObjectURL(f) };
      S.files.push(item); renderFiles();
      compress(f).then(function (r) { item.full = r.full; item.w = r.w; item.h = r.h; item.t = r.t; item.state = "ready"; item.prev = r.t; renderFiles(); updateSend(); })
        .catch(function () { item.state = "bad"; toast("Foto tidak bisa dibaca"); renderFiles(); setTimeout(function () { removeFile(item.key); }, 900); });
    });
    updateSend();
    if (!COARSE) $("cxInput").focus();
  }
  function removeFile(key) {
    S.files = S.files.filter(function (f) { if (f.key === key && f.url) { try { URL.revokeObjectURL(f.url); } catch (e) { } } return f.key !== key; });
    renderFiles(); updateSend();
  }
  /* ===== DOKUMEN & VIDEO (v37cx08) ===== */
  function ensureFileInputs() {
    var host = $("cxComposer") || document.body;
    [["cxFileDoc", ""], ["cxFileVideo", "video/*"]].forEach(function (a) {
      if ($(a[0])) return; var i = document.createElement("input"); i.type = "file"; i.id = a[0]; i.hidden = true; if (a[1]) i.accept = a[1]; host.appendChild(i);
    });
  }
  function fExt(n) { var m = /\.([A-Za-z0-9]{1,5})$/.exec(n || ""); return m ? m[1].toLowerCase() : ""; }
  function fKind(f) { return /^video\//.test(f.type || "") || /\.(mp4|mov|m4v|webm|3gp|mkv|avi)$/i.test(f.name || "") ? "vid" : "doc"; }
  function fSize(b) { b = +b || 0; return b >= 1048576 ? (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB"; }
  function fClass(ext) { return /^(pdf)$/.test(ext) ? "pdf" : /^(docx?|rtf|odt)$/.test(ext) ? "doc" : /^(xlsx?|csv|ods)$/.test(ext) ? "xls" : /^(pptx?|odp)$/.test(ext) ? "ppt" : /^(zip|rar|7z|tar|gz)$/.test(ext) ? "zip" : /^(txt|log|md|json|xml)$/.test(ext) ? "txt" : "etc"; }
  function fSafe(n) { n = String(n || "file").replace(/[\\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^\.+/, "").slice(0, 100); return n || "file"; }
  function fT(d) { d = Math.max(0, Math.round(+d || 0)); return Math.floor(d / 60) + ":" + ("0" + (d % 60)).slice(-2); }
  function fMime(f) { var m = String(f.m || "").split(";")[0]; if (f.k === "aud") return /^audio\/(webm|ogg|mp4|mpeg|aac|x-m4a|wav)$/.test(m) ? m : "audio/webm"; if (f.k === "vid") return /^video\/(mp4|webm|ogg|quicktime|3gpp|x-matroska)$/.test(m) ? m : "video/mp4"; return "application/octet-stream"; }
  function fTxt(m) { if (m.file && m.file.k === "aud") return (NOEMO ? "[Suara] " : "🎤 Pesan suara ") + fT(m.file.d); return m.file && m.file.k === "vid" ? (NOEMO ? "[Video]" : "🎬 Video") + (m.file.n ? " " + m.file.n : "") : (NOEMO ? "[Dokumen] " : "📄 ") + (m.file ? m.file.n : ""); }
  function fDur(d) { d = Math.round(+d || 0); if (!d) return ""; return Math.floor(d / 60) + ":" + ("0" + (d % 60)).slice(-2); }
  function poster(f) {
    return new Promise(function (res) {
      var u, v, done = false, fin = function (o) { if (done) return; done = true; try { URL.revokeObjectURL(u); } catch (e) { } try { v.removeAttribute("src"); v.load(); } catch (e) { } res(o || {}); };
      try {
        u = URL.createObjectURL(f); v = document.createElement("video"); v.muted = true; v.preload = "metadata"; v.playsInline = true; v.setAttribute("playsinline", "");
        v.onloadedmetadata = function () { var d = v.duration || 0; try { v.currentTime = Math.min(1, d / 3) || 0; } catch (e) { fin({ d: d }); } };
        v.onseeked = function () {
          try {
            var w = v.videoWidth, h = v.videoHeight; if (!w || !h) return fin({ d: v.duration });
            var sc = Math.min(1, 150 / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * sc)); c.height = Math.max(1, Math.round(h * sc));
            c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); fin({ th: c.toDataURL("image/jpeg", .5), w: w, h: h, d: v.duration });
          } catch (e) { fin({ d: v.duration }); }
        };
        v.onerror = function () { fin({}); }; setTimeout(function () { fin({}); }, 4500); v.src = u;
      } catch (e) { fin({}); }
    });
  }
  function addDoc(f) {
    if (!f) return;
    var name = fSafe(f.name || "file"), kind = fKind(f);
    if (BLOCKED.test(name)) { toast("Jenis file ini tidak diizinkan (berbahaya)"); return; }
    if (!f.size) { toast("File kosong"); return; }
    if (f.size > (kind === "vid" ? MAX_VID : MAX_DOC)) { toast((kind === "vid" ? "Video" : "Dokumen") + " terlalu besar (maks " + (kind === "vid" ? 16 : 8) + " MB). Kirim lewat link Drive saja."); return; }
    S.files.forEach(function (x) { if (x.url) { try { URL.revokeObjectURL(x.url); } catch (e) { } } });
    var item = { key: Math.random().toString(36).slice(2), kind: kind, file: f, name: name, size: f.size, mime: f.type || "", state: kind === "vid" ? "work" : "ready" };
    S.files = [item]; renderFiles(); updateSend();
    if (kind === "vid") poster(f).then(function (o) { item.th = o.th; item.w = o.w; item.h = o.h; item.d = o.d; item.state = "ready"; renderFiles(); updateSend(); });
    if (!COARSE) $("cxInput").focus();
  }
  function fCardHTML(id, m, mine) {
    var f = m.file, ext = fExt(f.n), vid = f.k === "vid", up = S.up[id], dl = S.dl[id], have = !!S.blobs[id], gone = !!S.fgone[id] || (Date.now() - m.waktu > FILE_TTL);
    var cls = "cx-fc " + (vid ? "k-vid" : f.k === "aud" ? "k-aud" : "k-doc ext-" + fClass(ext)) + (up ? " is-up" : "") + (dl ? " is-dl" : "") + (have && !up ? " is-have" : "") + (gone && !have ? " is-gone" : "");
    var p = up ? up.p : dl ? dl.p : 0;
    if (f.k === "aud") {
      var sd = 0, bars = ""; for (var q = 0; q < id.length; q++) sd = (sd * 31 + id.charCodeAt(q)) >>> 0;
      for (var b = 0; b < 30; b++) { sd = (sd * 1103515245 + 12345) >>> 0; bars += '<b style="height:' + (22 + (sd >>> 8) % 70) + '%"></b>'; }
      return '<div class="' + cls + '" data-fid="' + esc(id) + '"><div class="cx-frow cx-arow"><button type="button" class="cx-aplay" data-aplay="' + esc(id) + '" aria-label="Putar pesan suara">' + (dl ? '<span class="cx-spin2"></span>' : ic("play", "cx-fill")) + '</button><div class="cx-awrap"><div class="cx-wave" data-aseek="' + esc(id) + '">' + bars + '</div><small class="cx-fst">' + fStatus(id, m) + "</small></div></div>" +
        '<div class="cx-fbar"><i style="width:' + Math.round(p * 100) + '%"></i></div></div>';
    }
    var h = '<div class="' + cls + '" data-fid="' + esc(id) + '">';
    if (vid) {
      var w = clamp(+f.w || 16, 1, 4000), hh = clamp(+f.h || 9, 1, 4000), ar = clamp(w / hh, .6, 1.8);
      h += '<button type="button" class="cx-fposter" data-fopen="' + esc(id) + '" style="aspect-ratio:' + ar.toFixed(3) + '" aria-label="Putar video">' + (f.t ? '<img alt="" src="' + esc(f.t) + '">' : "") +
        '<span class="cx-fplay">' + ic("play", "cx-fill") + '</span>' + (f.d ? '<span class="cx-fdur">' + esc(fDur(f.d)) + "</span>" : "") + "</button>";
    }
    h += '<div class="cx-frow">' + (vid ? "" : '<button type="button" class="cx-fic" data-fopen="' + esc(id) + '" aria-label="Unduh"><b>' + esc((ext || "file").slice(0, 4).toUpperCase()) + "</b></button>") +
      '<div class="cx-finfo"><span class="cx-fn">' + esc(f.n) + '</span><small><span class="cx-fst">' + fStatus(id, m) + "</span></small></div>" +
      '<button type="button" class="cx-fact" ' + (up ? 'data-fcancel="' : 'data-fopen="') + esc(id) + '" aria-label="Aksi file">' + fActIcon(id, m) + "</button></div>" +
      '<div class="cx-fbar"><i style="width:' + Math.round(p * 100) + '%"></i></div></div>';
    return h;
  }
  function fStatus(id, m) {
    var f = m.file, up = S.up[id], dl = S.dl[id], gone = !!S.fgone[id] || (Date.now() - m.waktu > FILE_TTL);
    if (f.k === "aud") return up ? "Mengirim " + Math.round(up.p * 100) + "%" : dl ? "Mengunduh " + Math.round(dl.p * 100) + "%" : gone && !S.blobs[id] ? "Kedaluwarsa" : fT(f.d);
    if (up) return "Mengirim " + Math.round(up.p * 100) + "% · " + fSize(f.s);
    if (dl) return "Mengunduh " + Math.round(dl.p * 100) + "% · " + fSize(f.s);
    if (S.blobs[id]) return fSize(f.s) + (f.k === "vid" ? " · ketuk untuk putar" : " · ketuk untuk simpan");
    if (gone) return "Sudah kedaluwarsa";
    var e = fExt(f.n); return fSize(f.s) + (e ? " · " + e.toUpperCase() : "");
  }
  function fActIcon(id, m) {
    if (S.up[id]) return ic("x");
    if (S.dl[id]) return '<span class="cx-spin2"></span>';
    if (S.blobs[id]) return ic(m.file.k === "vid" ? "play" : "check", m.file.k === "vid" ? "cx-fill" : "");
    return ic("download");
  }
  function fUI(id) {
    var n = S.nodes[id], m = getMsg(id); if (!n || !m || !m.file) return;
    var c = n.querySelector(".cx-fc"); if (!c) return;
    var up = S.up[id], dl = S.dl[id], have = !!S.blobs[id], gone = !!S.fgone[id] || (Date.now() - m.waktu > FILE_TTL), p = up ? up.p : dl ? dl.p : 0;
    c.classList.toggle("is-up", !!up); c.classList.toggle("is-dl", !!dl); c.classList.toggle("is-have", have && !up); c.classList.toggle("is-gone", gone && !have);
    var b = c.querySelector(".cx-fbar i"); if (b) b.style.width = Math.round(p * 100) + "%";
    var st = c.querySelector(".cx-fst"); if (st) st.textContent = fStatus(id, m);
    var ap = c.querySelector(".cx-aplay"); if (ap && !(S.aud && S.aud.id === id)) ap.innerHTML = dl ? '<span class="cx-spin2"></span>' : ic("play", "cx-fill");
    var a = c.querySelector(".cx-fact"); if (a) { a.innerHTML = fActIcon(id, m); if (up) { a.removeAttribute("data-fopen"); a.setAttribute("data-fcancel", id); } else { a.removeAttribute("data-fcancel"); a.setAttribute("data-fopen", id); } }
  }
  /* ----- pesan suara ----- */
  function audSync(id, node) {
    var n = node || S.nodes[id]; if (!n) return; var c = n.querySelector(".cx-fc.k-aud"); if (!c) return;
    var m = getMsg(id), cur = S.aud && S.aud.id === id ? S.aud : null, el = cur && cur.el;
    if (el && el._fx) return;
    var tot = el && isFinite(el.duration) && el.duration > 0 ? el.duration : (m && m.file ? +m.file.d || 0 : 0), pct = el && tot ? el.currentTime / tot : 0;
    var bars = c.querySelectorAll(".cx-wave b"), k = Math.round(pct * bars.length);
    for (var i = 0; i < bars.length; i++) bars[i].classList.toggle("on", i < k);
    var ap = c.querySelector(".cx-aplay"); if (ap && !S.dl[id]) ap.innerHTML = cur && !el.paused ? ic("pause", "cx-fill") : ic("play", "cx-fill");
    var st = c.querySelector(".cx-fst"); if (st && m && m.file && !S.up[id] && !S.dl[id]) st.textContent = cur ? fT(el.currentTime) + " / " + fT(tot) : fStatus(id, m);
  }
  function audStop() {
    if (!S.aud) return; var id = S.aud.id, u = S.aud.url; try { S.aud.el.pause(); } catch (e) { } S.aud = null;
    try { URL.revokeObjectURL(u); } catch (e) { } audSync(id);
  }
  function prepAudio(el, go) {
    el.preload = "auto";
    var once = function () {
      el.removeEventListener("loadedmetadata", once);
      if (el.duration === Infinity) {
        el._fx = 1; el.currentTime = 1e101;
        var g = function () { el.removeEventListener("timeupdate", g); el.currentTime = 0; setTimeout(function () { el._fx = 0; go(); }, 30); };
        el.addEventListener("timeupdate", g);
      } else go();
    };
    el.addEventListener("loadedmetadata", once);
  }
  function audPlay(id) {
    audStop(); var b = S.blobs[id]; if (!b) return;
    var url = URL.createObjectURL(b), el = new Audio(); S.aud = { id: id, el: el, url: url };
    el.addEventListener("timeupdate", function () { audSync(id); }); el.addEventListener("play", function () { audSync(id); }); el.addEventListener("pause", function () { audSync(id); });
    el.addEventListener("ended", function () { if (!el._fx) audStop(); });
    el.addEventListener("error", function () { toast("Pesan suara tidak bisa diputar di perangkat ini"); audStop(); });
    prepAudio(el, function () { var pr = el.play(); if (pr && pr.catch) pr.catch(function () { audStop(); }); audSync(id); });
    el.src = url; audSync(id);
  }
  function audToggle(id) {
    var m = getMsg(id); if (!m || !m.file || S.up[id] || S.dl[id]) return;
    if (S.aud && S.aud.id === id) { var a = S.aud.el; if (a.paused) a.play(); else a.pause(); return; }
    if (S.blobs[id]) return audPlay(id);
    if (S.fgone[id] || Date.now() - m.waktu > FILE_TTL) { toast("Pesan suara sudah kedaluwarsa (dihapus otomatis setelah 7 hari)"); return; }
    dlFile(id, function () { audPlay(id); });
  }
  function audSeek(id, e) {
    if (!S.aud || S.aud.id !== id) { audToggle(id); return; }
    var w = e.target.closest(".cx-wave"), r = w.getBoundingClientRect(), mm = getMsg(id), t = isFinite(S.aud.el.duration) ? S.aud.el.duration : (mm && mm.file ? +mm.file.d || 0 : 0);
    if (r.width && t > 0) S.aud.el.currentTime = clamp((e.clientX - r.left) / r.width, 0, 1) * t;
  }
  var REC_MAX = 120;
  function recMime() { var c = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]; for (var i = 0; i < c.length; i++) { try { if (window.MediaRecorder && MediaRecorder.isTypeSupported(c[i])) return c[i]; } catch (e) { } } return ""; }
  function recStart() {
    if (S.rec) return;
    if (!raw()) { toast("Kirim pesan suara butuh koneksi internet"); return; }
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)) { toast("Perangkat/browser ini belum mendukung rekam suara"); return; }
    ensureName(function () {
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (st) {
        var mime = recMime(), mr;
        try { mr = new MediaRecorder(st, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 }); } catch (e) { try { mr = new MediaRecorder(st); } catch (e2) { st.getTracks().forEach(function (t) { t.stop(); }); toast("Rekam suara tidak didukung"); return; } }
        var rec = S.rec = { mr: mr, st: st, chunks: [], t0: Date.now(), mime: mr.mimeType || mime || "audio/webm", phase: "rec", mode: "", tm: 0 };
        mr.ondataavailable = function (e) { if (e.data && e.data.size) rec.chunks.push(e.data); };
        mr.onstop = function () { recDone(rec); };
        mr.start(300); vib(10); recUI(rec);
      }).catch(function (e) {
        toast(e && /denied|permission|notallowed/i.test(String(e.name || e.message)) ? "Izin mikrofon ditolak — aktifkan di pengaturan browser" : "Mikrofon tidak ditemukan");
      });
    });
  }
  function waveHTML(seed) {
    var sd = 0, h = ""; seed = String(seed); for (var q = 0; q < seed.length; q++) sd = (sd * 31 + seed.charCodeAt(q)) >>> 0;
    for (var i = 0; i < 30; i++) { sd = (sd * 1103515245 + 12345) >>> 0; h += '<b style="height:' + (22 + (sd >>> 8) % 70) + '%"></b>'; }
    return h;
  }
  function recUI(rec) {
    var host = $("cxComposer"), o = el("div", "cx-rec");
    o.innerHTML = '<button type="button" class="cx-rec-x" aria-label="Batalkan rekaman">' + ic("trash") + '</button><span class="cx-rec-dot"></span><span class="cx-rec-t">0:00</span><span class="cx-rec-h">Merekam…</span>' +
      '<button type="button" class="cx-rec-st" aria-label="Berhenti, lalu dengarkan dulu">' + ic("stop", "cx-fill") + '</button><button type="button" class="cx-rec-ok" aria-label="Kirim pesan suara">' + ic("send") + "</button>";
    host.appendChild(o); rec.ui = o;
    o.querySelector(".cx-rec-x").addEventListener("click", function () { recStop(false); });
    o.querySelector(".cx-rec-st").addEventListener("click", recReview);
    o.querySelector(".cx-rec-ok").addEventListener("click", function () { recStop(true); });
    rec.tm = setInterval(function () { var t = (Date.now() - rec.t0) / 1000; o.querySelector(".cx-rec-t").textContent = fT(t); if (t >= REC_MAX) recReview(); }, 250);
  }
  function recTracks(rec) { try { rec.st.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { } }
  function recClose(rec) {
    if (S.rec === rec) S.rec = null; clearInterval(rec.tm); recTracks(rec); rec.fin = true;
    if (rec.pa) { try { rec.pa.pause(); } catch (e) { } rec.pa = null; }
    if (rec.url) { try { URL.revokeObjectURL(rec.url); } catch (e) { } rec.url = ""; }
    if (rec.ui) { rec.ui.remove(); rec.ui = null; }
  }
  function recHalt(rec) {
    clearInterval(rec.tm); rec.dur = (Date.now() - rec.t0) / 1000; rec.phase = "stopping"; recTracks(rec);
    try { if (rec.mr.state !== "inactive") rec.mr.stop(); else recDone(rec); } catch (e) { recDone(rec); }
  }
  function recStop(send) {   /* send=true: berhenti & kirim · send=false: batal (fase apa pun) */
    var rec = S.rec; if (!rec) return;
    if (rec.phase === "review") { recClose(rec); if (send) recSend(rec); return; }
    if (!send) { rec.mode = "drop"; try { if (rec.mr.state !== "inactive") rec.mr.stop(); } catch (e) { } recClose(rec); return; }
    if (rec.phase !== "rec") return;
    rec.mode = "send"; recHalt(rec);
  }
  function recReview() { var rec = S.rec; if (!rec || rec.phase !== "rec") return; rec.mode = "review"; recHalt(rec); }
  function recDone(rec) {
    if (rec.fin || rec.mode === "drop") return; rec.fin = true;
    if (rec.dur < 1 || !rec.chunks.length) { toast("Terlalu singkat — rekam lebih lama"); recClose(rec); return; }
    var mime = String(rec.mime || "audio/webm").split(";")[0];
    rec.blob = new Blob(rec.chunks, { type: mime }); rec.mime2 = mime;
    if (rec.blob.size > MAX_DOC) { toast("Rekaman terlalu besar"); recClose(rec); return; }
    if (rec.mode === "send") { recClose(rec); recSend(rec); return; }
    rec.phase = "review"; rec.fin = false; recReviewUI(rec);
  }
  function recSend(rec) {
    var mime = rec.mime2 || "audio/webm", ext = /mp4/.test(mime) ? "m4a" : /ogg/.test(mime) ? "ogg" : "webm";
    sendFile({ file: rec.blob, name: "Pesan suara." + ext, kind: "aud", mime: mime, d: rec.dur }, "");
  }
  function recReviewUI(rec) {
    var o = rec.ui; if (!o) return; o.classList.add("is-review");
    o.innerHTML = '<button type="button" class="cx-rec-x" aria-label="Hapus rekaman">' + ic("trash") + '</button><button type="button" class="cx-rec-p" aria-label="Putar rekaman">' + ic("play", "cx-fill") + '</button>' +
      '<div class="cx-awrap"><div class="cx-wave">' + waveHTML(rec.t0) + '</div><small class="cx-rec-d">' + fT(rec.dur) + '</small></div><button type="button" class="cx-rec-ok" aria-label="Kirim pesan suara">' + ic("send") + "</button>";
    rec.url = URL.createObjectURL(rec.blob); var pa = rec.pa = new Audio(), ready = false;
    var bars = o.querySelectorAll(".cx-wave b"), pb = o.querySelector(".cx-rec-p"), dt = o.querySelector(".cx-rec-d");
    function dur() { return isFinite(pa.duration) && pa.duration > 0 ? pa.duration : rec.dur; }
    function sync() {
      if (pa._fx) return; var cur = pa.currentTime || 0, k = Math.round(cur / dur() * bars.length);
      for (var i = 0; i < bars.length; i++) bars[i].classList.toggle("on", i < k);
      pb.innerHTML = !pa.paused ? ic("pause", "cx-fill") : ic("play", "cx-fill"); dt.textContent = cur > 0.05 ? fT(cur) + " / " + fT(rec.dur) : fT(rec.dur);
    }
    pa.addEventListener("timeupdate", sync); pa.addEventListener("play", sync); pa.addEventListener("pause", sync);
    pa.addEventListener("ended", function () { if (pa._fx) return; pa.currentTime = 0; sync(); });
    function go() { ready = true; var pr = pa.play(); if (pr && pr.catch) pr.catch(function () { }); sync(); }
    pb.addEventListener("click", function () { if (!ready) { prepAudio(pa, go); pa.src = rec.url; return; } if (pa.paused) pa.play(); else pa.pause(); });
    o.querySelector(".cx-wave").addEventListener("click", function (e) { if (!ready) return; var r = this.getBoundingClientRect(); if (r.width) pa.currentTime = clamp((e.clientX - r.left) / r.width, 0, 1) * dur(); });
    o.querySelector(".cx-rec-x").addEventListener("click", function () { recStop(false); });
    o.querySelector(".cx-rec-ok").addEventListener("click", function () { recStop(true); });
  }
  function rememberBlob(id, b) {
    S.blobs[id] = b; S.blobOrder = S.blobOrder.filter(function (k) { return k !== id; }); S.blobOrder.push(id);
    while (S.blobOrder.length > 4) { var d = S.blobOrder.shift(); if (!S.up[d]) { delete S.blobs[d]; fUI(d); } else S.blobOrder.push(d); if (S.blobOrder.length > 8) break; }
  }
  function b64Bytes(t) { var b = atob(t), n = b.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = b.charCodeAt(i); return u; }
  function readChunk(f, i) {
    return new Promise(function (res, rej) {
      var fr = new FileReader(); fr.onload = function () { var r = String(fr.result || ""); res(r.slice(r.indexOf(",") + 1)); }; fr.onerror = function () { rej(new Error("read")); };
      fr.readAsDataURL(f.slice(i * CHUNK, (i + 1) * CHUNK));
    });
  }
  function putChunk(id, f, i, r, tries) {
    return readChunk(f, i).then(function (b) { return r.set(r.ref(window.db, "chatFile/" + id + "/" + i), b); }).catch(function (e) {
      if (tries < 2 && !/permission|denied/i.test(String(e && (e.code || e.message)))) return new Promise(function (ok) { setTimeout(ok, 700 * (tries + 1)); }).then(function () { return putChunk(id, f, i, r, tries + 1); });
      throw e;
    });
  }
  function upload(id, f, n, r) {
    return new Promise(function (res, rej) {
      var next = 0, done = 0, busy = 0, failed = false, up = S.up[id];
      function pump() {
        if (failed) return;
        if (up.abort) { failed = true; return rej(new Error("abort")); }
        if (done === n) return res();
        while (busy < 3 && next < n) {
          (function (i) { busy++; putChunk(id, f, i, r, 0).then(function () { busy--; done++; up.p = done / n; fUI(id); pump(); }, function (e) { busy--; if (!failed) { failed = true; rej(e); } }); })(next++);
        }
      }
      pump();
    });
  }
  function delFile(id) { var r = raw(); if (r && !S.fdel[id]) { S.fdel[id] = 1; r.set(r.ref(window.db, "chatFile/" + id), null).catch(function () { }); } }
  function sendFile(it, caption) {
    var r = raw(); if (!r) { toast("Kirim file butuh koneksi internet"); return; }
    var rp = takeReply(), f = it.file, id = newId(), n = Math.ceil(f.size / CHUNK);
    S.files = []; renderFiles();
    var meta = { n: it.name, s: f.size, m: String(it.mime || "").slice(0, 80), k: it.kind, c: n };
    if (it.th) meta.t = it.th; if (it.w) { meta.w = it.w; meta.h = it.h; } if (it.d && isFinite(it.d)) meta.d = Math.round(it.d);
    var msg = { nama: S.me, pesan: caption.slice(0, 500), waktu: Date.now(), file: meta };
    if (rp) { if (!rp.img) delete rp.img; msg.replyTo = rp; }
    rememberBlob(id, f);
    S.pend[id] = Object.assign({ _st: "sending", _f: f, _msg2: msg }, msg);
    S.atBottom = true; render(); scrollBottom(true);
    runUpload(id, f, msg, r);
  }
  function runUpload(id, f, msg, r) {
    var n = msg.file.c; S.up[id] = { p: 0, abort: false }; fUI(id);
    upload(id, f, n, r).then(function () {
      if (S.up[id] && S.up[id].abort) throw new Error("abort");
      return window.firebaseSet(window.firebaseRef(window.db, "chatGlobal/" + id), msg);
    }).then(function () { delete S.up[id]; fUI(id); if (!S.rt) fallbackPollOnce(); }).catch(function (e) {
      var aborted = e && e.message === "abort"; delete S.up[id]; S.fdel[id] = 0; delFile(id);
      if (aborted) { delete S.pend[id]; delete S.blobs[id]; render(); toast("Pengiriman dibatalkan"); return; }
      var t = String(e && (e.code || e.message) || ""), denied = /permission|denied/i.test(t), why = denied ? "Ditolak server (aturan chatFile)" : /network|offline|timeout|disconnect|fetch/i.test(t) ? "Koneksi terputus" : "File gagal terkirim";
      if (S.pend[id]) { S.pend[id]._st = "failed"; S.pend[id]._fail = "file"; S.pend[id]._why = why; render(); }
      toast(denied ? "File ditolak server — tambahkan aturan Firebase untuk chatFile (lihat catatan)" : why + " · ketuk pesan untuk kirim ulang");
    });
  }
  function dlFile(id, then) {
    var m = getMsg(id), r = raw(); if (!m || !m.file || S.dl[id]) return;
    if (!r) { toast("Butuh koneksi internet"); return; }
    var f = m.file, n = clamp(parseInt(f.c, 10) || 1, 1, 120), parts = new Array(n), done = 0, next = 0, busy = 0, over = false;
    S.dl[id] = { p: 0 }; fUI(id);
    function end(err, gone) {
      if (over) return; over = true; delete S.dl[id];
      if (err) { if (gone) { S.fgone[id] = 1; toast("File sudah kedaluwarsa"); } else toast("Gagal mengunduh · coba lagi"); fUI(id); return; }
      try { rememberBlob(id, new Blob(parts, { type: fMime(f) })); } catch (e) { toast("Gagal menyusun file"); fUI(id); return; }
      fUI(id); if (then) then();
    }
    function pump() {
      if (over) return; if (done === n) return end(false);
      while (busy < 3 && next < n) {
        (function (i) {
          busy++;
          r.get(r.ref(window.db, "chatFile/" + id + "/" + i)).then(function (sn) {
            if (!sn.exists()) throw { gone: 1 };
            var v = sn.val(); if (typeof v !== "string") throw new Error("bad");
            parts[i] = b64Bytes(v); busy--; done++; if (S.dl[id]) S.dl[id].p = done / n; fUI(id); pump();
          }).catch(function (e) { busy--; end(true, e && e.gone); });
        })(next++);
      }
    }
    pump();
  }
  function saveBlob(id) {
    var b = S.blobs[id], m = getMsg(id); if (!b || !m || !m.file) return;
    var u = URL.createObjectURL(b), a = document.createElement("a"); a.href = u; a.download = fSafe(m.file.n); a.rel = "noopener"; a.style.display = "none"; document.body.appendChild(a); a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(u); }, 5000); toast("Disimpan ke folder Unduhan");
  }
  function openFile(id) {
    var m = getMsg(id); if (!m || !m.file || S.up[id] || S.dl[id]) return;
    var vid = m.file.k === "vid", act = function () { if (vid) openVideo(id); else saveBlob(id); };
    if (S.blobs[id]) return act();
    if (S.fgone[id] || Date.now() - m.waktu > FILE_TTL) { toast("File sudah kedaluwarsa (dihapus otomatis setelah 7 hari)"); return; }
    dlFile(id, act);
  }
  function openVideo(id) {
    var m = getMsg(id), b = S.blobs[id]; if (!m || !b) return;
    closeLightbox(); var old = $("cxLb"); if (old) old.remove();
    S.lbUrl = URL.createObjectURL(b);
    var lb = el("div", "cx-lb"); lb.id = "cxLb"; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-label", "Video");
    lb.innerHTML = '<div class="cx-lb-top"><div class="cx-lb-who"><b>' + esc(m.nama) + "</b><span>" + esc(dayLabel(m.waktu)) + " · " + timeStr(m.waktu) + "</span></div>" +
      '<a class="cx-ib" title="Simpan video" download="' + esc(fSafe(m.file.n)) + '" href="' + esc(S.lbUrl) + '">' + ic("download") + "</a>" +
      '<button type="button" class="cx-ib" id="cxLbX" aria-label="Tutup">' + ic("x") + '</button></div><div class="cx-lb-stage cx-vstage"><video controls autoplay playsinline preload="auto" src="' + esc(S.lbUrl) + '"></video></div>';
    document.body.appendChild(lb); fit(lb);
    lb.querySelector("#cxLbX").addEventListener("click", closeLightbox);
    lb.querySelector(".cx-lb-stage").addEventListener("click", function (e) { if (e.target === this) closeLightbox(); });
    var v = lb.querySelector("video"); v.addEventListener("error", function () { toast("Video tidak bisa diputar di perangkat ini — simpan lalu buka dengan aplikasi lain"); });
  }
  function renderFiles() {
    var box = $("cxFiles"); if (!box) return;
    if (!S.files.length) { box.hidden = true; box.innerHTML = ""; $("cxInput").placeholder = "Ketik pesan…"; return; }
    box.hidden = false;
    if (S.files[0] && S.files[0].kind) {
      var d = S.files[0], ex = fExt(d.name);
      box.innerHTML = '<div class="cx-file cx-fdoc ' + (d.state === "ready" ? "ready" : "") + '"><span class="cx-fic ' + (d.kind === "vid" ? "vid" : "ext-" + fClass(ex)) + '">' + (d.th ? '<img alt="" src="' + esc(d.th) + '">' : d.kind === "vid" ? ic("film") : "<b>" + esc((ex || "file").slice(0, 4).toUpperCase()) + "</b>") + '</span><div class="cx-finfo"><span class="cx-fn">' + esc(d.name) + "</span><small>" + fSize(d.size) + (d.kind === "vid" ? " · video" : "") + (d.state === "work" ? " · menyiapkan…" : "") + '</small></div><button type="button" data-rmf="' + d.key + '" aria-label="Hapus lampiran">' + ic("x") + "</button></div>";
      $("cxInput").placeholder = "Tambah keterangan…";
      Array.prototype.forEach.call(box.querySelectorAll("[data-rmf]"), function (b) { b.addEventListener("click", function () { removeFile(b.dataset.rmf); }); });
      return;
    }
    box.innerHTML = S.files.map(function (f) {
      return '<div class="cx-file ' + (f.state === "ready" ? "ready" : f.state === "bad" ? "bad" : "") + '"><img alt="" src="' + esc(f.url) + '"><span class="cx-spin"></span><button type="button" data-rmf="' + f.key + '" aria-label="Hapus foto">' + ic("x") + "</button></div>";
    }).join("") + '<div class="cx-file-hint">' + S.files.length + " foto · tulis keterangan lalu kirim</div>";
    $("cxInput").placeholder = "Tambah keterangan foto…";
    Array.prototype.forEach.call(box.querySelectorAll("[data-rmf]"), function (b) { b.addEventListener("click", function () { removeFile(b.dataset.rmf); }); });
  }
  function compress(file) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        try {
          var w = im.naturalWidth, h = im.naturalHeight; if (!w || !h) throw new Error("size");
          var sc = Math.min(1, 1280 / Math.max(w, h)), cw = Math.round(w * sc), ch = Math.round(h * sc);
          var c = document.createElement("canvas"), x = c.getContext("2d"), mime = WEBP ? "image/webp" : "image/jpeg";
          var draw = function () { c.width = cw; c.height = ch; x.fillStyle = "#fff"; x.fillRect(0, 0, cw, ch); x.drawImage(im, 0, 0, cw, ch); };
          draw(); var q = .74, out = c.toDataURL(mime, q), g = 0;
          while (out.length > MAX_B64 && g++ < 6) { if (q > .46) q -= .1; else { cw = Math.round(cw * .85); ch = Math.round(ch * .85); draw(); } out = c.toDataURL(mime, q); }
          var ts = Math.min(1, 28 / Math.max(w, h)), tw = Math.max(1, Math.round(w * ts)), th = Math.max(1, Math.round(h * ts));
          var tc = document.createElement("canvas"); tc.width = tw; tc.height = th; var tx = tc.getContext("2d"); tx.drawImage(im, 0, 0, tw, th);
          var thumb = tc.toDataURL("image/jpeg", .5);
          URL.revokeObjectURL(u); res({ full: out, w: cw, h: ch, t: thumb });
        } catch (e) { URL.revokeObjectURL(u); rej(e); }
      };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error("decode")); };
      im.src = u;
    });
  }

  /* lightbox */
  function openLightbox(id) {
    var m = getMsg(id); if (!m) return;
    S.lbId = id; var old = $("cxLb"); if (old) old.remove();
    var v = S.imgs[id];
    var lb = el("div", "cx-lb"); lb.id = "cxLb"; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-label", "Foto");
    lb.innerHTML = '<div class="cx-lb-top"><div class="cx-lb-who"><b>' + esc(m.nama) + "</b><span>" + esc(dayLabel(m.waktu)) + " · " + timeStr(m.waktu) + "</span></div>" +
      (v ? '<a class="cx-ib" id="cxLbDl" title="Simpan foto" download="' + esc("chat-" + nk(m.nama) + "-" + m.waktu + (v.indexOf("image/webp") > 4 ? ".webp" : ".jpg")) + '" href="' + esc(v) + '">' + ic("download") + "</a>" : "") +
      '<button type="button" class="cx-ib" id="cxLbX" aria-label="Tutup">' + ic("x") + '</button></div><div class="cx-lb-stage" id="cxLbStage">' +
      (v ? '<img alt="Foto" src="' + esc(v) + '">' : '<div class="cx-lb-load"></div>') + "</div>";
    document.body.appendChild(lb); fit(lb);
    lb.querySelector("#cxLbX").addEventListener("click", closeLightbox);
    var st = lb.querySelector("#cxLbStage");
    st.addEventListener("click", function (e) { if (e.target.tagName === "IMG") st.classList.toggle("zoom"); else closeLightbox(); });
    if (!v) loadImg(id);
  }
  function closeLightbox() { var l = $("cxLb"); if (l) l.remove(); S.lbId = null; if (S.lbUrl) { try { URL.revokeObjectURL(S.lbUrl); } catch (e) { } S.lbUrl = ""; } }

  /* ==========================================================================
     KIRIM / EDIT / HAPUS / REAKSI
     ========================================================================== */
  function autoGrow() { var t = $("cxInput"); if (!t) return; t.style.height = "auto"; t.style.height = Math.min(128, t.scrollHeight + 2) + "px"; }
  function updateSend() {
    var b = $("cxSend"), t = $("cxInput"); if (!b || !t) return;
    var busy = S.files.some(function (f) { return f.state === "work"; });
    var has = t.value.trim().length > 0 || S.files.some(function (f) { return f.state === "ready"; });
    b.disabled = !has || busy;
  }
  function onInput() {
    autoGrow(); updateSend();
    clearTimeout(S.lpT); S.lpT = setTimeout(lpDraftSync, 450);
    lsSet("cxDraft", S.editId ? null : $("cxInput").value || null);
    if (!S.me || !window.firebaseSet || !window.db || S.editId) return;
    var now = Date.now();
    if ($("cxInput").value && now - S.lastTypeW > 2000) { S.lastTypeW = now; try { window.firebaseSet(window.firebaseRef(window.db, "typing/" + nk(S.me)), now); } catch (e) { } }
    clearTimeout(S.typeT); S.typeT = setTimeout(stopTyping, 3000);
  }
  function stopTyping() {
    clearTimeout(S.typeT); S.lastTypeW = 0;
    if (S.me && window.firebaseSet && window.db) { try { window.firebaseSet(window.firebaseRef(window.db, "typing/" + nk(S.me)), null); } catch (e) { } }
  }
  function cancelCompose() {
    S.replyTo = null; S.editId = null;
    $("cxReply").hidden = true; $("cxInput").value = lsGet("cxDraft") || ""; autoGrow(); updateSend();
  }
  function setReply(id) {
    var m = getMsg(id); if (!m) return;
    S.editId = null; S.replyTo = { id: id, nama: m.nama, pesan: String(m.pesan || (m.file ? fTxt(m) : "")).slice(0, 120), img: !!m.img };
    showComposeBar("reply", "Membalas " + m.nama, preview(m));
    $("cxInput").focus();
  }
  function startEdit(id) {
    var m = getMsg(id); if (!m || m.nama !== S.me) return;
    S.replyTo = null; S.editId = id;
    showComposeBar("edit", "Mengedit pesan", preview(m));
    var t = $("cxInput"); t.value = m.pesan || ""; autoGrow(); updateSend(); t.focus();
  }
  function showComposeBar(kind, title, text) {
    var bar = $("cxReply"); bar.hidden = false;
    $("cxReplyIc").innerHTML = ic(kind === "edit" ? "edit" : "reply");
    $("cxReplyName").textContent = title; $("cxReplyText").textContent = text;
  }

  function ensureName(cb) { if (S.me) return cb(); showOnboard(false, cb); }

  function send() {
    var ta = $("cxInput"), text = ta.value.trim();
    if (S.editId) return saveEdit(text);
    var ready = S.files.filter(function (f) { return f.state === "ready"; });
    if (S.files.some(function (f) { return f.state === "work"; })) { toast("Tunggu, lampiran sedang disiapkan…"); return; }
    if (!text && !ready.length) return;
    ensureName(function () {
      if (ready.length && ready[0].kind) sendFile(ready[0], text); else if (ready.length) sendPhotos(ready, text); else sendText(text);
      ta.value = ""; lsSet("cxDraft", null); autoGrow(); updateSend(); stopTyping(); lpReset();
      var b = $("cxSend"); b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); vib(8);
    });
  }
  function takeReply() {
    var r = S.replyTo; S.replyTo = null; $("cxReply").hidden = true;
    return r ? { id: r.id, nama: r.nama, pesan: r.pesan, img: r.img || null } : null;
  }
  function sendText(text) {
    var id = newId(), msg = { nama: S.me, pesan: text.slice(0, 1000), waktu: Date.now() }, rp = takeReply(), lt = lpTake(text);
    if (rp) { if (!rp.img) delete rp.img; msg.replyTo = rp; }
    if (lt.v) msg.lp = lt.v;
    S.pend[id] = Object.assign({ _st: "sending" }, msg);
    S.atBottom = true; render(); scrollBottom(true);
    writeMsg(id, msg, lt.url && !lt.v ? function () { lpLater(id, lt.url); } : null);
  }
  function writeMsg(id, msg, after) {
    window.firebaseSet(window.firebaseRef(window.db, "chatGlobal/" + id), msg).then(function () {
      if (after) after();
      if (!S.rt) { S.lastPoll = 0; fallbackPollOnce(); }
    }).catch(function () {
      if (S.pend[id]) { S.pend[id]._st = "failed"; S.pend[id]._msg = msg; render(); }
      toast("Pesan gagal terkirim");
    });
    renderSub();
  }
  function fallbackPollOnce() { if (window.firebaseGet && window.db) window.firebaseGet(window.firebaseRef(window.db, "chatGlobal")).then(function (s) { onMsgs(s.exists() ? s.val() : {}); }).catch(function () { }); }

  function sendPhotos(items, caption) {
    var r = raw(); if (!r) { toast("Kirim foto butuh koneksi internet"); return; }
    var rp = takeReply();
    S.files.forEach(function (f) { try { URL.revokeObjectURL(f.url); } catch (e) { } });
    S.files = []; renderFiles();
    items.forEach(function (it, i) {
      var id = newId() + i, msg = { nama: S.me, pesan: i === 0 ? caption.slice(0, 500) : "", waktu: Date.now() + i, img: { w: it.w, h: it.h, t: it.t } };
      if (i === 0 && rp) { if (!rp.img) delete rp.img; msg.replyTo = rp; }
      remember(id, it.full);
      S.pend[id] = Object.assign({ _st: "sending" }, msg);
      S.atBottom = true; render(); scrollBottom(true);
      r.set(r.ref(window.db, "chatImg/" + id), it.full).then(function () {
        return window.firebaseSet(window.firebaseRef(window.db, "chatGlobal/" + id), msg);
      }).then(function () { if (!S.rt) fallbackPollOnce(); }).catch(function (e) {
        r.set(r.ref(window.db, "chatImg/" + id), null).catch(function () { });
        if (S.pend[id]) { S.pend[id]._st = "failed"; S.pend[id]._msg = null; S.pend[id]._fail = "img"; render(); }
        var denied = e && /permission|denied/i.test(String(e.code || e.message || ""));
        toast(denied ? "Foto ditolak server — cek aturan Firebase (chatImg)" : "Foto gagal terkirim");
      });
    });
  }
  function retry(id) {
    var m = S.pend[id]; if (!m) return;
    if (m._fail === "file" && m._f) { var rr = raw(); if (!rr) { toast("Butuh koneksi internet"); return; } m._st = "sending"; m._why = ""; render(); runUpload(id, m._f, m._msg2, rr); return; }
    if (m._fail === "img" || m._fail === "file") { delete S.pend[id]; delete S.blobs[id]; render(); toast(m._fail === "file" ? "Pilih ulang filenya" : "Pilih ulang fotonya"); return; }
    if (m._msg) { m._st = "sending"; render(); writeMsg(id, m._msg); }
  }
  function saveEdit(text) {
    var id = S.editId, m = S.msgs[id]; if (!m) { cancelCompose(); return; }
    if (!text && !m.img) { toast("Pesan tidak boleh kosong"); return; }
    S.editId = null; $("cxReply").hidden = true;
    $("cxInput").value = ""; autoGrow(); updateSend();
    if (text === (m.pesan || "")) return;
    var now = Date.now(); m.pesan = text.slice(0, 1000); m.edited = now; lpEditFix(id, m); render();
    window.firebaseSet(window.firebaseRef(window.db, "chatGlobal/" + id + "/pesan"), m.pesan).then(function () {
      return window.firebaseSet(window.firebaseRef(window.db, "chatGlobal/" + id + "/edited"), now);
    }).catch(function () { toast("Gagal menyimpan perubahan"); fallbackPollOnce(); });
  }
  function delMsg(id) {
    var m = getMsg(id); if (!m) return;
    delete S.msgs[id]; delete S.pend[id]; S.ids = S.ids.filter(function (k) { return k !== id; }); render();
    window.firebaseSet(window.firebaseRef(window.db, "chatGlobal/" + id), null).catch(function () { toast("Gagal menghapus"); fallbackPollOnce(); });
    var r = raw(); if (m.img && r) r.set(r.ref(window.db, "chatImg/" + id), null).catch(function () { });
    if (m.file) { if (S.aud && S.aud.id === id) audStop(); if (S.up[id]) S.up[id].abort = true; delete S.blobs[id]; delFile(id); }
    if (S.pin && S.pin.id === id) setPin(null);
    toast("Pesan dihapus");
  }
  function react(id, e) {
    var m = S.msgs[id]; if (!m) return;
    if (!S.me) { ensureName(function () { react(id, e); }); return; }
    var k = nk(S.me); m.rx = m.rx || {}; m.rx[e] = m.rx[e] || {};
    var had = !!m.rx[e][k]; if (had) delete m.rx[e][k]; else m.rx[e][k] = 1;
    if (!Object.keys(m.rx[e]).length) delete m.rx[e];
    render(); vib(6);
    window.firebaseSet(window.firebaseRef(window.db, "chatGlobal/" + id + "/rx/" + e + "/" + k), had ? null : 1).catch(function () { toast("Reaksi gagal"); fallbackPollOnce(); });
  }

  /* ==========================================================================
     INTERAKSI PESAN: klik, tekan lama, geser untuk balas, menu aksi
     ========================================================================== */
  function onMsgClick(e) {
    var t = e.target, row = t.closest && t.closest(".cx-row"); if (!row) return;
    var id = row.dataset.id, b;
    if ((b = t.closest(".cx-rx"))) { react(id, b.dataset.rx); return; }
    if ((b = t.closest(".cx-quote")) && b.dataset.jump) { jumpTo(b.dataset.jump); return; }
    if ((b = t.closest(".cx-retry"))) { retry(id); return; }
    if ((b = t.closest("[data-fcancel]"))) { if (S.up[id]) { S.up[id].abort = true; toast("Membatalkan…"); } return; }
    if ((b = t.closest("[data-aseek]"))) { audSeek(id, e); return; }
    if ((b = t.closest("[data-aplay]"))) { audToggle(id); return; }
    if ((b = t.closest("[data-fopen]"))) { openFile(id); return; }
    if ((b = t.closest(".cx-img"))) { if (!b.classList.contains("gone")) openLightbox(id); return; }
    if ((b = t.closest(".cx-more"))) { var r = b.getBoundingClientRect(); openActions(id, r.left, r.top); return; }
  }
  function wireTouch(box) {
    var sx = 0, sy = 0, row = null, bub = null, lp = 0, moved = false, swiped = false, dx = 0;
    box.addEventListener("touchstart", function (e) {
      var b = e.target.closest && e.target.closest(".cx-bub"); if (!b || e.touches.length > 1) return;
      bub = b; row = b.parentNode; sx = e.touches[0].clientX; sy = e.touches[0].clientY; moved = false; swiped = false; dx = 0;
      clearTimeout(lp);
      lp = setTimeout(function () { if (!moved && row) { vib(14); openActions(row.dataset.id, sx, sy); row = null; } }, 430);
    }, { passive: true });
    box.addEventListener("touchmove", function (e) {
      if (!row) return;
      var fz = S.f || 1, x = (e.touches[0].clientX - sx) / fz, y = (e.touches[0].clientY - sy) / fz;   /* bagi skala agar jarak geser sama di mode "Situs desktop" */
      if (!moved && (Math.abs(x) > 8 || Math.abs(y) > 8)) { moved = true; clearTimeout(lp); }
      if (moved && Math.abs(x) > Math.abs(y) * 1.4 && x > 0) {
        dx = Math.min(x, 90); swiped = dx > 60; bub.style.transition = "none"; bub.style.transform = "translateX(" + dx + "px)"; row.classList.add("swiping");
      }
    }, { passive: true });
    var end = function () {
      clearTimeout(lp);
      if (bub) { bub.style.transition = ""; bub.style.transform = ""; }
      if (row) { row.classList.remove("swiping"); if (swiped) { vib(10); ensureName(function () { setReply(row.dataset.id); }); } }
      row = null; bub = null;
    };
    box.addEventListener("touchend", end, { passive: true });
    box.addEventListener("touchcancel", end, { passive: true });
  }

  function closePop() { var p = $("chatPanel"); if (!p) return; Array.prototype.forEach.call(p.querySelectorAll(".cx-pop, .cx-scrim, .cx-dialog"), function (n) { n.remove(); }); }
  function openActions(id, x, y) {
    var m = getMsg(id); if (!m) return;
    closePop(); closeMenu(); closePickers();
    var panel = $("chatPanel"), mine = m.nama === S.me, canDel = mine || isAdminNow(), pinned = S.pin && S.pin.id === id, ok = !!S.msgs[id];
    var myRx = {}; if (m.rx) Object.keys(m.rx).forEach(function (k) { if (m.rx[k] && m.rx[k][nk(S.me)]) myRx[k] = 1; });
    var sc = el("div", "cx-scrim"), pop = el("div", "cx-pop");
    var li = function (a, i, t, c) { return '<button type="button" data-act="' + a + '"' + (c ? ' class="' + c + '"' : "") + ">" + ic(i) + "<span>" + t + "</span></button>"; };
    pop.innerHTML = (ok ? '<div class="cx-pop-rx">' + RX.map(function (e) { return '<button type="button" data-act="rx" data-e="' + esc(e) + '" class="' + (myRx[e] ? "mine" : "") + '" aria-label="Reaksi ' + esc(e) + '">' + esc(e) + "</button>"; }).join("") + "</div>" : "") +
      '<div class="cx-pop-list">' + (ok ? li("reply", "reply", "Balas") : "") +
      (m.pesan ? li("copy", "copy", "Salin teks") : "") + (m.img && S.imgs[id] ? li("save", "download", "Simpan foto") : "") + (m.file && ok && !S.up[id] ? li("fsave", "download", m.file.k === "vid" ? "Simpan video" : m.file.k === "aud" ? "Simpan suara" : "Unduh file") : "") +
      (ok ? li("pin", "pin", pinned ? "Lepas sematan" : "Sematkan") : "") +
      (mine && ok ? li("edit", "edit", "Edit pesan") : "") + (canDel ? li("del", "trash", "Hapus pesan", "danger") : "") + "</div>";
    panel.appendChild(sc); panel.appendChild(pop);
    sc.addEventListener("click", closePop);
    if (!isMobile()) {
      var pr = panel.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
      pop.style.left = clamp(x - pr.left - 20, 10, pr.width - pw - 10) + "px";
      pop.style.top = clamp(y - pr.top - 10, 70, pr.height - ph - 80) + "px";
    }
    pop.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-act]"); if (!b) return;
      var a = b.dataset.act; closePop();
      if (a === "rx") react(id, b.dataset.e);
      else if (a === "reply") ensureName(function () { setReply(id); });
      else if (a === "copy") copyText(m.pesan);
      else if (a === "save") { var v = S.imgs[id], l = document.createElement("a"); l.href = v; l.download = "chat-" + m.waktu + ".jpg"; document.body.appendChild(l); l.click(); l.remove(); }
      else if (a === "fsave") { if (S.blobs[id]) saveBlob(id); else dlFile(id, function () { saveBlob(id); }); }
      else if (a === "pin") { if (pinned) setPin(null); else ensureName(function () { setPin(m, id); toast("Pesan disematkan"); }); }
      else if (a === "edit") startEdit(id);
      else if (a === "del") confirmBox("Hapus pesan ini?", "Pesan akan hilang untuk semua anggota grup.", "Hapus", function () { delMsg(id); });
    });
  }
  function confirmBox(title, text, okLabel, cb) {
    closePop();
    var panel = $("chatPanel"), sc = el("div", "cx-scrim"), d = el("div", "cx-dialog");
    d.innerHTML = "<b>" + esc(title) + "</b><p>" + esc(text) + '</p><div class="cx-btns"><button type="button" class="cx-btn" data-n>Batal</button><button type="button" class="cx-btn dng" data-y>' + esc(okLabel) + "</button></div>";
    panel.appendChild(sc); panel.appendChild(d);
    sc.addEventListener("click", closePop);
    d.querySelector("[data-n]").addEventListener("click", closePop);
    d.querySelector("[data-y]").addEventListener("click", function () { closePop(); cb(); });
  }
  function copyText(t) {
    var ok = function () { toast("Disalin"); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, fb); else fb();
    function fb() { try { var a = document.createElement("textarea"); a.value = t; a.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(a); a.select(); document.execCommand("copy"); a.remove(); ok(); } catch (e) { toast("Gagal menyalin"); } }
  }

  /* ---------- menu header ---------- */
  function toggleMenu() { if ($("cxMenu")) { closeMenu(); return; } closePop(); closePickers(); buildMenu(); }
  function closeMenu() { var m = $("cxMenu"); if (m) m.remove(); }
  function buildMenu() {
    var m = el("div", "cx-menu"); m.id = "cxMenu";
    m.innerHTML = '<button type="button" data-m="search">' + ic("search") + "Cari pesan</button>" +
      '<button type="button" data-m="pin">' + ic("pin") + "Lihat pesan tersemat</button>" +
      '<button type="button" data-m="sound">' + ic(S.sound ? "bell" : "bellOff") + (S.sound ? "Suara notifikasi: aktif" : "Suara notifikasi: mati") + "</button>" +
      '<button type="button" data-m="name">' + ic("user") + "Ubah nama (" + esc(S.me || "belum diatur") + ")</button>";
    $("cxHact").appendChild(m);
    m.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-m]"); if (!b) return; var a = b.dataset.m; closeMenu();
      if (a === "search") toggleSearch(true);
      else if (a === "pin") { if (S.pin && S.pin.id) jumpTo(S.pin.id); else toast("Belum ada pesan tersemat"); }
      else if (a === "sound") { S.sound = !S.sound; lsSet("cxSound", S.sound ? "1" : "0"); toast(S.sound ? "Suara aktif" : "Suara dimatikan"); if (S.sound) beep(); }
      else if (a === "name") showOnboard(true);
    });
  }

  /* ---------- emoji & lampiran ---------- */
  function closePickers() { var p = $("chatPanel"); if (!p) return; Array.prototype.forEach.call(p.querySelectorAll(".cx-emoji, .cx-attach"), function (n) { n.remove(); }); }
  function togglePicker(kind) {
    var had = $("chatPanel").querySelector(kind === "emoji" ? ".cx-emoji" : ".cx-attach"); closePickers(); closeMenu(); if (had) return;
    var host = $("cxComposer"), p;
    if (kind === "attach") {
      p = el("div", "cx-attach",
        (COARSE ? '<button type="button" data-a="cam"><span class="cx-ico c">' + ic("camera") + "</span>Ambil foto</button>" : "") +
        '<button type="button" data-a="gal"><span class="cx-ico g">' + ic("image") + "</span>Foto</button>" +
        '<button type="button" data-a="vid"><span class="cx-ico v">' + ic("film") + "</span>Video</button>" +
        '<button type="button" data-a="doc"><span class="cx-ico d">' + ic("file") + "</span>Dokumen</button>");
      p.addEventListener("click", function (e) { var b = e.target.closest("button[data-a]"); if (!b) return; closePickers(); $({ cam: "cxFileCamera", gal: "cxFileGallery", vid: "cxFileVideo", doc: "cxFileDoc" }[b.dataset.a]).click(); });
    } else {
      var cats = Object.keys(EMO); p = el("div", "cx-emoji" + (NOEMO ? " txt" : ""));
      p.innerHTML = (cats.length > 1 ? '<div class="cx-emoji-tabs">' + cats.map(function (c, i) { return '<button type="button" data-c="' + i + '" class="' + (i ? "" : "on") + '">' + esc(c) + "</button>"; }).join("") + "</div>" : "") + '<div class="cx-emoji-grid"></div>';
      var grid = p.querySelector(".cx-emoji-grid");
      var fill = function (i) { grid.innerHTML = ""; EMO[cats[i]].forEach(function (em) { var b = el("button"); b.type = "button"; b.textContent = em; b.addEventListener("click", function () { insertAtCursor(em); }); grid.appendChild(b); }); };
      fill(0);
      p.addEventListener("click", function (e) { var t = e.target.closest("[data-c]"); if (!t) return; Array.prototype.forEach.call(p.querySelectorAll("[data-c]"), function (x) { x.classList.remove("on"); }); t.classList.add("on"); fill(+t.dataset.c); });
    }
    host.appendChild(p);
  }
  function insertAtCursor(txt) {
    var t = $("cxInput"), s = t.selectionStart == null ? t.value.length : t.selectionStart, e = t.selectionEnd == null ? s : t.selectionEnd;
    t.value = t.value.slice(0, s) + txt + t.value.slice(e); t.selectionStart = t.selectionEnd = s + txt.length; onInput(); if (!COARSE) t.focus();
  }

  /* ---------- nama pengguna ---------- */
  function showOnboard(isRename, cb) {
    var panel = $("chatPanel"), old = panel.querySelector(".cx-onb"); if (old) old.remove();
    closePop(); closePickers();
    var o = el("div", "cx-onb"), start = S.me && S.me !== "Anonim" ? S.me : "";
    o.innerHTML = '<div class="cx-onb-card"><div class="cx-onb-av" id="cxOnbAv" style="--h:' + hue(start || "?") + '">' + esc(initials(start || "?")) + "</div><h3>" + (isRename ? "Ubah nama" : "Siapa nama Anda?") + "</h3><p>" +
      (isRename ? "Nama baru dipakai untuk pesan berikutnya." : "Nama tampil di setiap pesan grup. Cukup sekali, tersimpan di perangkat ini.") + '</p><input id="cxOnbIn" type="text" maxlength="24" autocomplete="nickname" placeholder="Contoh: Riki" value="' + esc(start) + '"><button type="button" class="cx-btn pri" id="cxOnbGo">' + (isRename ? "Simpan" : "Mulai Chat") + "</button>" +
      ('<button type="button" class="cx-link" id="cxOnbNo">' + (isRename ? "Batal" : (cb ? "Nanti saja" : "Lihat dulu tanpa nama")) + "</button>") + "</div>";
    panel.appendChild(o);
    var inp = o.querySelector("#cxOnbIn"), av = o.querySelector("#cxOnbAv"), go = o.querySelector("#cxOnbGo");
    var upd = function () { var v = inp.value.trim(); av.textContent = initials(v || "?"); av.style.setProperty("--h", hue(v || "?")); go.disabled = v.length < 2; };
    inp.addEventListener("input", upd); upd(); setTimeout(function () { inp.focus(); inp.select(); }, 120);
    var save = function (name) { setName(name); o.remove(); if (cb) cb(); };
    go.addEventListener("click", function () { var v = inp.value.trim(); if (v.length >= 2) save(v); });
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go.click(); } });
    var no = o.querySelector("#cxOnbNo"); if (no) no.addEventListener("click", function () { o.remove(); });
  }
  function setName(n) {
    n = String(n).trim().slice(0, 24) || "Anonim";
    var changed = S.me && S.me !== n;
    if (changed && window.firebaseSet && window.db) { try { window.firebaseSet(window.firebaseRef(window.db, "presence/" + nk(S.me)), null); } catch (e) { } }
    S.me = n; lsSet("chatNama", n); setGlobalName(n);
    heartbeat(); render();
    toast("Halo, " + n + "!");
  }

  /* ---------- online ---------- */
  function heartbeat() {
    if (!S.me || !window.firebaseSet || !window.db || document.hidden) return;
    try { window.firebaseSet(window.firebaseRef(window.db, "presence/" + nk(S.me)), { online: true, ts: Date.now() }); } catch (e) { }
  }

  /* ==========================================================================
     INISIALISASI & OVERRIDE FUNGSI LAMA
     ========================================================================== */
  /* ==========================================================================
     PRATINJAU TAUTAN — YouTube, TikTok & situs lain (gambar + judul + deskripsi)
     Situs ini statis (tanpa server), jadi data diambil SEKALI di HP/PC pengirim:
       YouTube : oEmbed YouTube (judul/channel) + gambar i.ytimg.com (tanpa fetch)
       TikTok  : oEmbed TikTok (judul/akun/gambar)
       Lainnya : Microlink (cadangan: JSONLink)  — YouTube/TikTok jatuh ke Microlink bila oEmbed gagal
     Hasil kecil disimpan di pesan (msg.lp = {u,k,t,d,s,i}); penerima tidak mengambil ulang.
     Semua teks di-escape; hanya tautan http(s) dan gambar https yang dirender.
     ========================================================================== */
  var LP_MS = 7000;
  S.lp = {}; S.lpd = { url: "", v: null, dis: "" };

  function lpUrlOf(text) {
    var m = String(text || "").match(/https?:\/\/[^\s<>"']+/); if (!m) return "";
    var u = m[0].replace(/[.,;:!?)\]]+$/, ""); return u.length <= 400 ? u : "";
  }
  function lpHost(u) { var m = String(u).match(/^https?:\/\/([^\/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, "") : ""; }
  function lpKind(u) {
    var h = lpHost(u);
    if (/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(h)) return "yt";
    if (/(^|\.)tiktok\.com$/.test(h)) return "tt";
    return "web";
  }
  function lpYtId(u) { var m = String(u).match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/); return m ? m[1] : ""; }
  function lpCut(s, n) { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  function lpHttps(s) { s = String(s || ""); if (/^\/\//.test(s)) s = "https:" + s; return /^https:\/\//i.test(s) && s.length <= 500 ? s : ""; }
  function lpJson(u) {
    return new Promise(function (res, rej) {
      var done = false, ac = window.AbortController ? new AbortController() : null;
      var t = setTimeout(function () { if (!done) { done = true; try { if (ac) ac.abort(); } catch (e) { } rej(new Error("timeout")); } }, LP_MS);
      var o = { credentials: "omit", referrerPolicy: "no-referrer" }; if (ac) o.signal = ac.signal;
      fetch(u, o).then(function (r) { if (!r.ok) throw new Error("http"); return r.json(); })
        .then(function (j) { if (!done) { done = true; clearTimeout(t); res(j); } })
        .catch(function (e) { if (!done) { done = true; clearTimeout(t); rej(e); } });
    });
  }
  function lpMicro(url) {
    return lpJson("https://api.microlink.io/?url=" + encodeURIComponent(url)).then(function (j) {
      var d = j && j.data; if (!d || j.status !== "success") throw new Error("ml");
      return { t: d.title, d: d.description, s: d.publisher, i: (d.image && d.image.url) || (d.logo && d.logo.url) || "" };
    });
  }
  function lpJsonlink(url) {
    return lpJson("https://jsonlink.io/api/extract?url=" + encodeURIComponent(url)).then(function (j) {
      if (!j || !(j.title || (j.images && j.images.length))) throw new Error("jl");
      return { t: j.title, d: j.description, s: j.sitename || j.domain, i: j.images && j.images[0] };
    });
  }
  function lpYT(url) {
    var id = lpYtId(url), thumb = id ? "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg" : "";
    return lpJson("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent(url)).then(function (j) {
      return { t: j.title, d: j.author_name, s: "YouTube", i: thumb || j.thumbnail_url };
    }).catch(function () {
      return lpMicro(url).then(function (m) { m.s = "YouTube"; if (thumb) m.i = thumb; return m; })
        .catch(function () { return { t: thumb ? "Video YouTube" : "", s: "YouTube", i: thumb }; });
    });
  }
  function lpTT(url) {
    return lpJson("https://www.tiktok.com/oembed?url=" + encodeURIComponent(url)).then(function (j) {
      return { t: j.title, d: j.author_name, s: "TikTok", i: j.thumbnail_url };
    }).catch(function () { return lpMicro(url).then(function (m) { m.s = "TikTok"; return m; }); });
  }
  function lpClean(o, url, k) {
    if (!o) return null;
    var v = { u: url, k: k, t: lpCut(o.t, 110), d: lpCut(o.d, 150), s: lpCut(o.s, 30), i: lpHttps(o.i) };
    if (!v.t && !v.i) return null;
    ["t", "d", "s", "i"].forEach(function (x) { if (!v[x]) delete v[x]; });
    return v;
  }
  function lpGet(url) {
    if (S.lp[url]) return S.lp[url];
    var k = lpKind(url), p;
    if (!/^https?:\/\//i.test(url) || /^(localhost|[\d.]+|\[.*\])$/.test(lpHost(url)) || typeof fetch !== "function" || typeof Promise === "undefined") p = Promise.resolve(null);
    else p = (k === "yt" ? lpYT(url) : k === "tt" ? lpTT(url) : lpMicro(url).catch(function () { return lpJsonlink(url); }))
      .then(function (o) { return lpClean(o, url, k); }).catch(function () { return null; });
    S.lp[url] = p;
    p.then(function (v) { if (!v) setTimeout(function () { if (S.lp[url] === p) delete S.lp[url]; }, 30000); });
    return p;
  }

  function lpCardHTML(v, draft) {
    var u = String(v.u || ""); if (!/^https?:\/\//i.test(u)) return "";
    var k = v.k === "yt" || v.k === "tt" ? v.k : "web";
    var img = v.i && /^https:\/\//i.test(String(v.i)) ? '<span class="cx-lp-img"><img src="' + esc(v.i) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>' : "";
    var body = '<span class="cx-lp-b">' + (v.s ? '<span class="cx-lp-s">' + esc(v.s) + "</span>" : "") + (v.t ? '<span class="cx-lp-t">' + esc(v.t) + "</span>" : "") +
      (v.d ? '<span class="cx-lp-d">' + esc(v.d) + "</span>" : "") + '<span class="cx-lp-h">' + esc(lpHost(u)) + "</span></span>";
    var cls = "cx-lp cx-lp-" + k + (img ? "" : " cx-lp-noimg") + (draft ? " cx-lp-c" : "");
    return draft ? '<div class="' + cls + '">' + img + body + "</div>"
      : '<a class="' + cls + '" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + img + body + "</a>";
  }
  function lpImgErr(e) {
    var t = e.target; if (!t || t.tagName !== "IMG" || !t.parentNode || t.parentNode.className !== "cx-lp-img") return;
    var card = t.parentNode.parentNode; card.className += " cx-lp-noimg"; card.removeChild(t.parentNode);
  }

  /* kartu pratinjau di atas kolom ketik (seperti WhatsApp) */
  function lpInit() {
    var comp = document.querySelector("#chatPanel .cx-composer"); if (!comp) return;
    var box = el("div", "cx-lpd"); box.hidden = true; comp.parentNode.insertBefore(box, comp); S.lpBox = box;
    box.addEventListener("click", function (e) { var x = e.target; while (x && x !== box) { if (x.className === "cx-lpd-x") { S.lpd.dis = S.lpd.url; lpHide(); return; } x = x.parentNode; } });
    document.addEventListener("error", lpImgErr, true);
  }
  var LP_X = '<button type="button" class="cx-lpd-x" aria-label="Tutup pratinjau">' + ic("x") + "</button>";
  function lpHide() { if (S.lpBox) S.lpBox.hidden = true; }
  function lpShow(html) { var b = S.lpBox; if (!b) return; b.innerHTML = html + LP_X; b.hidden = false; if (S.open && S.atBottom) scrollBottom(false); }
  function lpReset() { clearTimeout(S.lpT); S.lpd = { url: "", v: null, dis: "" }; lpHide(); }
  function lpDraftSync() {
    var ta = $("cxInput"); if (!ta || !S.lpBox) return;
    var url = S.editId || S.files.length ? "" : lpUrlOf(ta.value);
    if (!url) { S.lpd.url = ""; S.lpd.v = null; lpHide(); return; }
    if (url === S.lpd.dis) { lpHide(); return; }
    if (url === S.lpd.url) return;
    S.lpd.url = url; S.lpd.v = null;
    lpShow('<div class="cx-lp cx-lp-c cx-lp-load"><span class="cx-lp-img"></span><span class="cx-lp-b"><span class="cx-lp-s"></span><span class="cx-lp-t"></span><span class="cx-lp-h"></span></span></div>');
    lpGet(url).then(function (v) {
      if (S.lpd.url !== url) return;
      if (v) { S.lpd.v = v; lpShow(lpCardHTML(v, true)); } else lpHide();
    });
  }
  function lpTake(text) {
    var url = lpUrlOf(text);
    if (!url || url === S.lpd.dis) return { url: "", v: null };
    return { url: url, v: S.lpd.url === url ? S.lpd.v : null };
  }
  /* pratinjau belum siap saat kirim -> tempelkan ke pesan begitu selesai (setelah pesan tersimpan) */
  function lpLater(id, url) {
    lpGet(url).then(function (v) {
      if (!v || !window.firebaseSet || !window.db) return;
      window.firebaseSet(window.firebaseRef(window.db, "chatGlobal/" + id + "/lp"), v).then(function () { if (!S.rt) { S.lastPoll = 0; fallbackPollOnce(); } }).catch(function () { });
    });
  }
  function lpEditFix(id, m) {
    if (m.lp && lpUrlOf(m.pesan) !== m.lp.u) {
      delete m.lp;
      try { window.firebaseSet(window.firebaseRef(window.db, "chatGlobal/" + id + "/lp"), null).catch(function () { }); } catch (e) { }
    }
  }

  function initChat() {
    if (S.started) return;
    S.started = true;
    try { if (typeof chatPollingInterval !== "undefined" && chatPollingInterval) { clearInterval(chatPollingInterval); chatPollingInterval = null; } } catch (e) { }
    if (S.me) setGlobalName(S.me);
    try { var c = JSON.parse(lsGet("cxCache") || "null"); if (c && typeof c === "object") onMsgs(c, true); } catch (e) { }
    render(); startData();
    setTimeout(function () { if (!S.loaded) { S.loaded = true; render(); } }, 7000);
    clearInterval(S.hbT); S.hbT = setInterval(function () { heartbeat(); renderSub(); }, 45000);
    setInterval(function () { if (S.open && !document.hidden) renderSub(); }, 2500);
    heartbeat();
  }

  window.initChat = initChat;
  window.loadChatMessages = function () { if (!S.rt) fallbackPollOnce(); };
  window.sendChatMessage = send;
  window.openChat = openChat;
  window.closeChat = closeChat;
  window.toggleChat = toggleChat;
  window.updateChatBadge = setBadge;
  window.scrollChatToBottom = scrollBottom;
  window.toggleEmojiPicker = function () { togglePicker("emoji"); };
  window.handleTypingIndicator = function () { };
  window.__cx = S; // untuk pemeriksaan/debug

  function boot() {
    if (!wireUI()) return;
    lpInit();
    // bila data Firebase sudah siap tetapi app.js belum memanggil initChat (jaga-jaga)
    var tries = 0, t = setInterval(function () {
      if (S.started || ++tries > 60) { clearInterval(t); return; }
      if (window.firebaseReady && window.db) { clearInterval(t); initChat(); }
    }, 500);
    render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
