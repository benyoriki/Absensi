# Redesign v35 — Modern Enterprise Command Center 2026

## Yang berubah (hanya tampilan)
- `app.css` + 5 lapisan tema (tema2026, tema-pro, tema-nova, tema-terang, tema-gelap; ±1.900 `!important`)
  diganti 5 file terstruktur (±88 KB, 7 `!important` saja, hanya untuk menimpa style inline JS):
  `ui-fonts.css` (font + ikon, diekstrak apa adanya) → `ui-core.css` (token terang/gelap, header, sidebar)
  → `ui-dashboard.css` (petugas, statistik, ticker, tabel, dll) → `ui-overlays.css` (modal, chat, notifikasi)
  → `ui-mobile.css` (layout HP).
- File CSS lama disimpan di `_arsip-css-v34/` (tidak dimuat, tidak di-cache) untuk rollback.
- `index.html`: daftar CSS baru, `<body class="formal-theme cc">`, tombol lonceng (memanggil tombol notifikasi yang sudah ada).
- `sw.js`: VERSION `v35cc01`, daftar CORE diganti. `offline-plus.js` & daftar pantau update di `jd.js`: hanya nama file CSS.
- JavaScript aplikasi, ID, class, data-attribute, Firebase, PWA: tidak diubah.

## Warna jadwal
Nilai P/S/M/OFF/C, Libur Nasional, Cuti Bersama disalin persis dari v34 (terang & gelap);
diverifikasi otomatis lewat computed style: 0 perbedaan.

## Rollback
Kembalikan 6 file dari `_arsip-css-v34/` ke root, kembalikan `<link>` di index.html, dan daftar di sw.js.

## Pembaruan v35cc02
- Loading screen: botol air baru (tutup bergerigi, leher, gelombang ganda, gelembung, tetesan, cincin berputar, bayangan), 4 detik, terang & gelap; animasi dimatikan pada `html.lite`.
- Popup promo benyoriki.com diperkecil (288px desktop, 244px HP, tombol 30px).
- Bug data kosong: pembacaan Firebase yang gagal (timeout/offline tanpa cache) dulu melempar error sehingga jadwal/serah terima/kegiatan tetap kosong. Sekarang jatuh ke cache lokal atau hasil kosong yang aman, timeout GET 8s→5s, dan setelah gagal tidak menunggu ulang selama 30 detik. SW cache: v35cc02.

## v35cc03
- Kartu statistik (Pagi/Sore/Malam/OFF/Total Staff) dipindah ke bawah tabel jadwal (urutan: petugas → ticker → pencarian → tabel → statistik → hari libur → keterangan → progres).

## v35cc04
- Pencarian staff dihapus total: markup (`search-bar-wrap`, `staffSearchInput`, `searchClear`, ikon), listener, `applySearchFilter()` dan pemanggilannya di MutationObserver — di `index.html`, `app.js` (sumber) dan `jd.js` (bundel yang dimuat browser). CSS pencarian dihapus dari `ui-dashboard.css` & `ui-mobile.css`.
- Navigasi minggu didesain ulang: satu baris penuh (tombol ‹ | WEEK nn + rentang tanggal | tombol ›), panah chevron CSS, hover/active/focus-visible, target sentuh 48–52px di HP. ID `prevWeekBtn`, `nextWeekBtn`, `quickNavLabel`, `weekSelect` dan `changeWeek()` tidak berubah.
- Warna badge jadwal, Firebase, OfflineSync, PWA: tidak disentuh. SW cache: v35cc04.
- Berkas diubah: index.html, app.js, jd.js, ui-dashboard.css, ui-mobile.css, sw.js, CATATAN-REDESIGN-v35.md.

## v35cc05 — penyempurnaan PC (≥1180px)
- File baru `ui-pc.css` (dimuat terakhir, hanya berlaku di layar PC): latar dengan cahaya gradasi statis, bayangan kartu bertingkat (terang & gelap), garis aksen header, kartu petugas lebih ringkas (tabel naik ke layar pertama), navigasi minggu + chip "Kembali ke minggu ini" sejajar satu baris, header tabel bergradasi, kolom hari ini dengan aksen, baris hover dengan penanda kiri, bayangan kolom nama, angka tabular, fokus keyboard jelas.
- Tanpa blur, tanpa animasi berulang. Warna badge jadwal tidak disentuh.
- Terdaftar di `index.html`, `sw.js` (CORE, cache v35cc05), `jd.js` & `offline-plus.js` (daftar pantau update).

## v35cc06 — jadwal week 50+ , week 53 , tahun 2027
- Pola Week 50 dan seterusnya = pola Week 50 (`basePattern50`); 6 admin (termasuk RIAN) berotasi normal tiap minggu (urutan Week 50: Kamil, Randhika, Rian, Budiyansah, Riki, M Daud; siklus 6 minggu). Week 49 tidak berubah.
- Week 53 (28 Des 2026 – 3 Jan 2027) ditambahkan. Setelahnya Week 01 2027 (4 Jan 2027) dst. sampai Week 52 2027 (27 Des 2027 – 2 Jan 2028). Penomoran internal berlanjut (54–105) agar rotasi, kunci Firebase `schedules/week_N`, dan override rotasi tetap memakai logika lama; di layar tampil "Week 1 · 2027".
- Libur nasional & cuti bersama 2027 (SKB 3 Menteri No. 1205/3/2 Tahun 2026, 15 Sep 2026): 18 tanggal libur nasional + 8 tanggal cuti bersama.
- Label progres tahun, tombol "Kembali ke minggu ini", ekspor Excel, dan riwayat rotasi ikut label tahun. Batas week 52 → 105 (jd.js, offline-plus.js). SW cache v35cc06.

## v35cc07 — tema tahun 2027
- File baru `ui-2027.css`: aktif otomatis lewat `body[data-year="2027"]` saat Week 01 2027 dst. dipilih. Terang = putih-mint + cyan dalam; gelap = navy-teal + cyan/indigo. Hiasan: lencana tahun gradien, label minggu pil gradien, garis aksen di kartu petugas & tabel, sidebar teal-navy.
- Warna badge jadwal (P/S/M/OFF/C), permukaan tabel, dan identitas shift TIDAK diubah.
- `jd.js`: fungsi baru `applyYearTheme()` (dipanggil dari `updateQuickNavLabel`) mengganti otomatis tahun di lencana header, brand sidebar, menu, footer, judul tab, dan "Progress Tahun". Kembali ke minggu 2026 → tampilan 2026 kembali.
- Terdaftar di index.html, sw.js (cache v35cc07), jd.js, offline-plus.js.

## v36nx01 — NEXUS 2027 · Smart Workforce Dashboard
- `ui-2027.css` ditulis ulang total (sebelumnya hanya aksen warna; versi lama diarsipkan di `_arsip-css-v35/ui-2027-v35cc07.css`).
  Semua aturan (266 rule, diverifikasi otomatis) diawali `body.cc[data-year="2027"]` → aktif otomatis hanya pada Week 1 · 2027 s.d. Week 52 · 2027. Week 2026 (termasuk Week 53) tetap desain 2026.
- Identitas: Midnight Nexus (gelap: navy berlapis + turquoise + indigo) dan Pearl Nexus (terang: putih mutiara + cyan dalam + indigo); komponen sama di kedua tema.
  Angka KPI/judul minggu memakai Big Shoulders Display (sudah ada di /fonts), jam & rentang jam memakai JetBrains Mono.
- Header command center (logo, badge NEXUS · tahun dinamis, instal, notifikasi, jam WIB, tanggal/hari, online); Live Shift Monitor (chip jam mulai–selesai shift aktif, timeline 24 jam, penanda posisi); kartu SHIFT PAGI/SORE/MALAM; "Tidak bertugas" satu baris; navigasi minggu + progres tahun 12 segmen tepat di bawahnya; tabel header sticky; KPI "Total Shift …"; hari libur & keterangan berdampingan di PC.
- WARNA BADGE P/S/M/OFF/C TIDAK DISENTUH: file ini tidak menyetel background/color badge; diverifikasi computed style identik (terang & gelap, 2026 vs 2027).
- JS aplikasi (jd.js, app.js, Firebase, offline) TIDAK diubah. `index.html`: hanya 3 baris di skrip boot agar tahun di loading screen mengikuti tahun jadwal. `sw.js`: VERSION v36nx01 (ui-2027.css sudah ada di CORE & daftar pantau update).
- Ringan: tanpa backdrop-filter/blur/:has(); satu-satunya animasi berulang = shimmer skeleton saat tabel kosong (mati di mode ringan & prefers-reduced-motion).
- Rollback 2027: salin `_arsip-css-v35/ui-2027-v35cc07.css` menjadi `ui-2027.css`.

## v36nx03 — tabel jadwal HP satu minggu penuh + ikon baru
- File baru `ui-mobile-table.css` (dimuat terakhir, hanya ≤768px) dan `mobile-table.js` (hanya menambah atribut data-d/data-n/data-wk pada header hari; isi/teks tabel tidak diubah).
- HP: kolom No & NIK disembunyikan, kolom Nama ringkas (avatar di atas nama), 7 kolom hari berbagi lebar sama rata (`table-layout: fixed`) → seluruh Week terlihat tanpa geser. Header hari "SEN / 30", Sabtu/Minggu bertanda merah, hari ini ditandai "INI". Warna chip P/S/M/OFF/C tidak diubah. Diuji 320/360/390/430px, terang & gelap, tema 2027.
- Ikon: icon-192/512, maskable 192/512 (zona aman 78%), apple-touch-icon, favicon (di-zoom agar terbaca kecil), img/favicon, img/schedule256 dibuat dari gambar baru. SW cache v36nx03.

## v36nx04 — tabel HP lebih profesional + kotak libur di bawah tabel
- File baru `ui-schedule-pro.css` (dimuat terakhir). Urutan halaman: tabel → Hari Libur/Cuti Bersama → statistik → keterangan → progres (HP, PC, dan tema 2027; di PC 2027 kotak libur & keterangan tidak lagi berdampingan).
- Kotak libur menjadi kartu (kotak tanggal | jenis + nama), merah = Libur Nasional, kuning = Cuti Bersama; terang & gelap. `mobile-table.js` mengubah susunan teks tiap baris (isi tetap sama).
- Tabel HP: avatar dihapus (titik hijau = sedang bertugas), kolom nama lebih lebar sehingga nama utuh, baris 56px, chip rounded-square, kolom libur/cuti/akhir pekan diberi warna halus, header angka tanggal besar. Warna chip tidak diubah. SW cache v36nx04.

## v37cx03 — Chat Grup Real Time bergaya NEXUS 2027
- Hanya `chat2027.css` yang ditulis ulang (61 KB → 44 KB, tanpa gambar latar data-URI) + `sw.js` VERSION v37cx03. `chat2027.js`, `index.html`, ID & class tidak diubah.
- Tampilan: header bergaris aksen gradien + logo squircle + label "SISTEM BENYORIKI.COM", gelembung masuk berupa kartu halus & keluar bergradien indigo→turquoise, avatar squircle gradien, pil tanggal/pesan baru, komposer kapsul + tombol kirim bercahaya, menu/popover/dialog/lembar aksi membulat, FAB squircle. Terang = Pearl Nexus, gelap = Midnight Nexus.
- Ringan: gradien & bayangan statis; satu-satunya animasi berulang = cincin titik online (transform/opacity), mati di html.lite.
- Rollback: kembalikan chat2027.css v37cx02 (tema ala WhatsApp).

## v37cx04 — Chat Grup Real Time: HUD futuristik, senada tema website
- Hanya `chat2027.css` (ditulis ulang, 50 KB, tanpa gambar) + `sw.js` VERSION v37cx04. JS/HTML/ID/class tidak diubah.
- 4 palet otomatis: Minggu 2026 = Azure Night (navy-biru-violet, sama dengan ui-core.css) gelap/terang; Minggu 2027 = NEXUS Midnight/Pearl (turquoise-indigo). Terang/gelap mengikuti body.formal-theme.
- Baru: latar aurora + kisi garis memudar, header HUD (garis aksen, logo bercincin, pil status online), gelembung berkilau, pil tanggal berbingkai gradien, penanda "Pesan baru" bergaris, komposer dock kapsul melayang (cincin fokus, tombol kirim bulat bercahaya), kartu balasan/lampiran melayang, empty-state berorbit.
- Mode ringan (html.lite): kisi & animasi dimatikan. Rollback: chat2027.css v37cx03/v37cx02.

## v37cx05 — penyempurnaan chat + menu/footer
- Menu "Uang Ritase" dihapus dari sidebar (index.html).
- Teks "Website Developer by @benyoriki" diganti "Sistem & Website benyoriki.com" (benyoriki.com bisa diklik, buka tab baru) di: footer sidebar (dulu CSS ::after, kini elemen `.hf-by` di index.html; ui-core.css), footer halaman (`.cyber-signature`), dan loading screen (teks "Sistem & Website").
- Chat (chat2027.css + 1 baris di chat2027.js: class `cx-hasimg` pada bubble berfoto): header HP lebih ringkas & tombol tanpa bingkai, scrollbar HP disembunyikan, bingkai foto tipis dengan teks/jam rapi di bawah foto, tautan berbentuk chip beribu ikon rantai, bayangan lembut tepi atas/bawah daftar pesan.
- sw.js VERSION v37cx05.

## v37cx06 — Pratinjau tautan di chat (gambar + judul + deskripsi, gaya WhatsApp)
- chat2027.js: modul `PRATINJAU TAUTAN` (lpGet/lpCardHTML/lpDraftSync...) + 8 kait kecil (rowHTML, sigOf, cache, writeMsg, sendText, onInput, saveEdit, boot). chat2027.css bagian 14. sw.js VERSION v37cx06.
- Cara kerja: saat pengirim mengetik tautan, kartu pratinjau muncul di atas kolom ketik (tombol X untuk membuang). Saat kirim, data kecil disimpan di pesan: `chatGlobal/<id>/lp = {u,k,t,d,s,i}`. Penerima tidak mengambil ulang. Bila pratinjau belum siap saat kirim, ditempelkan otomatis setelah pesan tersimpan.
- Sumber data (di browser pengirim, timeout 7 dtk): YouTube = oEmbed YouTube + gambar i.ytimg.com; TikTok = oEmbed TikTok; lainnya = Microlink (cadangan JSONLink). YouTube/TikTok jatuh ke Microlink bila oEmbed gagal. Gagal semua = tetap tautan biasa.
- Batas: Microlink gratis ±50 permintaan/hari/IP pengirim; gambar TikTok bisa kedaluwarsa (kartu tetap tampil tanpa gambar); tautan privat/login tidak punya pratinjau. URL dikirim ke layanan tersebut untuk membaca info.
- Firebase: tidak perlu node baru. Jika aturan `chatGlobal/$id` membatasi anak yang boleh ditulis, izinkan `lp` (objek berisi string).
- Rollback: kembalikan chat2027.js/css v37cx05.

## v37cx07 — notifikasi pesan belum dibaca (gaya WhatsApp)
- Lencana angka merah di menu bawah HP "Chat" (`#mobileNavBadge`, 1–99+, animasi muncul sekali, ikon Chat berwarna aksen). Tombol chat mengambang di PC tetap punya lencana.
- Judul tab "(5) Jadwal Admin…" dan angka di ikon aplikasi terpasang (PWA, bila didukung browser).
- Di dalam chat: pemisah "5 PESAN BELUM DIBACA" di batas pesan terakhir yang sudah dibaca; angka direset saat chat dibuka dan dilihat.
- Menghitung juga saat panel terbuka tetapi tab/aplikasi sedang di latar belakang. Pesan sendiri tidak dihitung. Hitungan bertahan setelah muat ulang (memakai penanda terakhir dibaca di perangkat).
- Berkas: chat2027.js (setBadge, onMsgs, render), chat2027.css bagian 15, index.html (aria), sw.js v37cx07.

## v37cx08 — Kirim dokumen & video di chat grup
- Tombol lampir (klip/gambar) kini membuka menu: Ambil foto (HP), Foto, Video, Dokumen. Juga bisa seret-lepas file ke panel chat.
- Batas: dokumen maks 8 MB, video maks 16 MB, satu file sekali kirim (foto tetap sampai 5). File dihapus otomatis setelah 7 hari.
- Cara kerja (tetap ringan, tanpa library, tanpa Firebase Storage): file dipecah 180 KB, disimpan sebagai teks base64 di `chatFile/<id>/<n>`. Pesan hanya membawa info kecil `file:{n,s,m,k,c,t,w,h,d}` (nama, ukuran, tipe, jumlah potongan, poster video). File baru diunduh saat kartu diketuk, jadi daftar chat tetap cepat.
- Pengirim: progres unggah di kartu, tombol batal. Penerima: ketuk -> progres unduh -> video diputar di layar penuh / dokumen disimpan ke Unduhan.
- Keamanan: file .exe .bat .cmd .msi .scr .vbs .js .jar .apk .ps1 dsb. ditolak; dokumen diunduh sebagai `application/octet-stream` (tidak pernah dibuka sebagai halaman web).
- WAJIB tambah aturan Firebase (Realtime Database -> Rules):

      "chatFile": { ".read": true, ".write": true, "$id": { "$n": { ".validate": "newData.isString() && newData.val().length < 300000" } } }

  Aturan `chatGlobal` harus mengizinkan anak `file` (objek). Jika root sudah `.read/.write: true`, tidak perlu diubah.
- Video: HP biasanya merekam 1080p (~10 MB per 10 dtk). Klip lebih besar dari 16 MB ditolak; kirim klip pendek atau link Drive.

## v37cx09 — Perbaikan gagal kirim file
- Penyebab paling mungkin "Gagal terkirim" pada file: aturan Firebase `chatFile` belum ditambahkan (server menolak tulis). Kini alasan tampil jelas di pesan: "Ditolak server (aturan chatFile)" atau "Koneksi terputus".
- Ketuk pesan gagal sekarang mengirim ulang file yang sama (tanpa memilih ulang).
- Ikon tombol lampir diganti dari ikon gambar menjadi ikon klip/file.

## v37cx10 — Pesan suara (pengganti tombol ⚡ balasan cepat)
- Tombol ⚡ diganti ikon mikrofon. Ketuk -> rekam (izin mikrofon diminta sekali) -> tombol tempat sampah = batal, tombol kirim = kirim. Maks 120 detik (~±360 KB, bitrate 24 kbps).
- Kartu pesan suara: tombol putar/jeda, gelombang suara (ketuk untuk geser posisi), durasi. Diunduh saat diketuk, lalu diputar. Satu suara diputar sekali waktu.
- Memakai jalur file yang sama (`chatFile`), jadi aturan Firebase TIDAK berubah dari v37cx08. Hapus otomatis 7 hari.
- Butuh HTTPS (GitHub Pages sudah HTTPS) dan browser dengan MediaRecorder (Chrome 109 / Windows 7 didukung; perlu mikrofon).

## v37cx11 — Pesan suara lengkap + latar chat bermotif
- Rekam suara: tombol berhenti (kotak), tombol kirim langsung, tempat sampah untuk batal. Setelah berhenti masuk mode pratinjau: putar/jeda, gelombang suara yang bisa digeser, durasi, lalu kirim atau hapus. Otomatis berhenti ke pratinjau di 120 detik.
- Perbaikan durasi webm dari MediaRecorder (durasi Infinity) agar geser posisi berfungsi.
- Latar chat: pola ikon gudang tipis (kotak, truk, jam, papan tugas, chat, kalender, chip) satu ubin SVG 168px dalam mask, diwarnai aksen tema (opasitas ~8-10%). Statis, tanpa animasi, tidak ikut bergulir. Tetap tampil di mode lite (hanya kisi garis yang dimatikan di lite).
- Aturan Firebase tidak berubah.
