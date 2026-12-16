# Catatan perbaikan (PWA Windows 7 + versi ringan)

## Cara pasang di GitHub
1. Hapus isi lama repo, lalu upload SEMUA isi folder ini (termasuk `sw.js`, `manifest.json`, folder `vendor/` dan `fonts/`).
2. Tunggu GitHub Pages selesai (1-2 menit), buka situsnya sekali saat online.

## Di setiap PC (WAJIB sekali, karena ID aplikasi berubah)
1. Buka `chrome://apps`, klik kanan aplikasi lama, Hapus. Hapus juga shortcut desktop lama (termasuk yang berakhiran "(1)").
2. Buka situsnya di Chrome, klik tombol "Pasang/Instal Aplikasi" (atau ikon instal di kolom alamat).
3. Windows 7 butuh Chrome/Edge versi 109 (terakhir yang mendukung Win 7).

## Update otomatis
Setiap file diperiksa saat aplikasi dibuka; bila ada versi baru, halaman memuat ulang sendiri.
Jika mengedit file langsung di GitHub, tidak perlu mengubah apa pun di sw.js.

## Mode ringan Jadwal Admin
Otomatis di Windows XP-8 / PC spek rendah. Paksa: tambahkan ?lite=1 di alamat, matikan: ?lite=0.

## v28 — Tema 2026
- File baru `tema2026.css` (dimuat setelah app.css): tampilan bersih & profesional, tanpa blur/glow/animasi dekoratif.
- Warna shift di tabel (P/S/M/OFF/C/libur) tidak diubah. Loading screen tetap 4 detik. jd.js tidak diubah.
- Cara pasang: upload SEMUA isi folder ke GitHub (termasuk tema2026.css). sw.js sudah diperbarui.

## v29 — Tema Pro (terang & gelap, HP & PC)
- File baru `tema-pro.css` (dimuat paling akhir). `jd.js` tidak diubah; loading screen tetap 4 detik.
- Permukaan datar & netral (gradasi aqua/glow dihapus). Warna jenuh hanya untuk makna shift & "hari ini".
- Chip OFF dan Cuti dibuat lembut (isi transparan + garis warna); P/S/M tetap penuh. Untuk mengembalikan OFF/C penuh, hapus 2 baris `td.shift-OFF` & `td.shift-C` di bagian 7 `tema-pro.css`.
- Huruf: Space Grotesk (judul & angka), Inter (isi), JetBrains Mono (jam). Label tidak lagi HURUF BESAR.
- Teks footer "SYSTEM CORE ... cyber interface" diganti teks yang lebih wajar.
- Kembali ke tampilan lama: hapus baris `<link ... tema-pro.css>` di index.html dan class `pro26` di <body>.
- Pasang: upload SEMUA isi folder ke GitHub (termasuk `tema-pro.css`, `sw.js`, `index.html`).

## v30 — Tema Nova (terang & gelap, HP & PC)
- File baru `tema-nova.css` (dimuat paling akhir) + class `nova` di <body>. Tanpa blur/backdrop-filter; aman Chrome 109 (Windows 7). Mode ringan (?lite=1) otomatis menghapus latar gradasi.
- Identitas baru: "pita 3-shift" (hijau Pagi, jingga Sore, ungu Malam) di header & footer; kartu ringkasan berpita warna; progres tahun tiga warna.
- Petugas hari ini: kartu "papan jaga" — ikon shift, jam kerja, avatar inisial, kartu AKTIF berbingkai gradasi + bilah progres shift. HP: tiap shift satu baris (nama tidak meluber). PC: 3 shift + kolom "Tidak bertugas".
- jd.js diubah kecil (4 tempat): jam shift, atribut inisial `data-i`, elemen `.crew-prog`, dan pengisian progres di fungsi E(). Loading screen tetap 4 detik.
- sw.js: ditambah `tema-nova.css`, VERSION v30nova0001.
- Kembali ke v29: hapus <link> tema-nova.css & class `nova` (jd.js tetap kompatibel).
- Pasang: upload SEMUA isi folder ke GitHub.

## v30.1 — Perbaikan "Petugas hari ini" di PC
- Layar PC/laptop sempit (±770–1339 px): kolom "Tidak bertugas" kini di bawah 3 kartu shift (sebelumnya di samping dan kartu jadi sempit, nama terpotong).
- Layar ≥1340 px: 3 kartu shift + kolom "Tidak bertugas" di samping.
- Penyebab: aturan lama `grid-auto-flow:column` di tema2026.css; kini dibatalkan di tema-nova.css.

## v30.2 — Sistem offline & update otomatis
Hasil uji: halaman terbuka normal tanpa internet (jadwal, Petugas hari ini, font, tema, pill "Mode offline") dan otomatis memuat versi baru saat internet kembali.
- sw.js: batas tunggu jaringan 3,5 dtk -> 2 dtk (sinyal lemah tetap cepat); font disimpan sesaat setelah aktif; file inti diperbarui "semua-atau-tidak-sama-sekali" (tidak ada versi campur); Periodic Background Sync (PWA terpasang) menyegarkan file tiap ±12 jam walau aplikasi tidak dibuka. VERSION v30nova0003.
- File baru offline-plus.js: (1) prefetch data jadwal minggu -2..+4 saat online agar bisa dibuka offline; (2) cek versi otomatis begitu online kembali (perbaikan celah: update yang terbit saat Anda offline sebelumnya tidak terdeteksi); (3) penanda "Siap dipakai tanpa internet" sekali; (4) peringatan penyimpanan hampir penuh.
- jd.js: daftar pantauan update diperluas ke semua file tema & offline-plus.js.
- Catatan: perubahan data (tulis) saat offline sudah antre otomatis (OfflineSync) dan dikirim saat online — tidak diubah.

## v31 — Rotasi 6 orang (mulai Week 49) + Tema Terang baru
- jd.js: mulai Week 49 semua 6 admin (termasuk RIAN ARSYANSYAH) ikut berotasi. Pola baru `basePattern49`, urutan putaran: M DAUD → KAMIL → RANDHIKA → RIAN → BUDIYANSAH → RIKI (tiap minggu naik satu baris). Week 48 ke bawah tidak berubah. Week 49 sama persis dengan gambar Excel.
- Override urutan rotasi (menu KA Gudang) untuk Week ≥ 49 kini memakai 6 nama.
- File baru `tema-terang.css` (dimuat paling akhir, hanya aktif di tema terang): latar datar lembut, kartu putih bergaris tipis, bayangan kecil (blur ≤ 10px), tabel zebra + hover, kartu shift berwarna lembut, kartu ringkasan bertint. Tanpa blur/backdrop-filter. Aman Windows 7.
- sw.js VERSION v31terang01; daftar file di sw.js, jd.js, offline-plus.js ditambah tema-terang.css.
- Kembali ke v30: hapus <link> tema-terang.css di index.html.

## v32 — Tema Terang dirombak
- tema-terang.css ditulis ulang: header kolom "hari ini" berwarna aksen, chip P/S/M jenuh & timbul, OFF/Cuti lembut, kotak hari libur dirapikan (tanpa jarak aneh), nav bawah aktif berwarna aksen, kartu ringkasan & petugas bertint. Tetap tanpa blur (aman Windows 7). VERSION sw.js v32terang01.

## v33 — Tema Gelap baru + penyempurnaan terang
- tema-gelap.css (baru, hanya tema gelap): kartu bertingkat, header hari ini beraksen, chip pastel kontras, tombol "Kembali ke minggu ini" terbaca jelas, kotak libur dirapikan. Tanpa blur/glow berat.
- Tema terang: tepi chip lebih halus, garis aksen kotak libur tidak melengkung.
- index.html: teks modal rotasi diperbarui (Rian ikut rotasi mulai Week 49).
- Kembali ke v30: hapus <link> tema-terang.css & tema-gelap.css.
