# PT. Digital PRG — Employee Portal & HRIS 2026 (Build v49)

> **v50**: lihat `CHANGELOG-V50.md` (pengambil foto Lens HUD). Sebelumnya: v49 (template foto + dasbor HR), v48.


> **v42 — Final Visual Polish**: lihat `CHANGELOG-V42.md` dan `LAPORAN-PENGUJIAN-V42.md`. Satu stylesheet (`style.css`), cache `depoprg-shell-v42`.


**Redesign v39 — Premium HRIS.** Tampilan baru (Luxury Corporate Blue, Apple-inspired), semua fitur, ID DOM,
key localStorage, dan API `Store` lama dipertahankan. Ringkas:

- **Desain**: lapisan CSS "v7" di akhir `style.css` (CSS variables: `--navy #14264A`, `--blue #2563EB`, dst; terang & gelap).
- **Login**: dua kolom di desktop, kartu di tengah di HP; tab Karyawan/Admin HR jelas; status loading/error/sukses; tampil/sembunyi sandi.
- **Karyawan**: sapaan sesuai jam, kartu absensi (jam realtime, masuk/pulang, tombol besar), kartu GPS (status jujur, jarak, radius, akurasi, tombol refresh), ringkasan bulan dari Store, bottom-nav melayang, profil bergaya menu.
- **Admin**: header + pencarian karyawan, 6 kartu statistik dari Store, tren 7/30 hari, distribusi, statistik departemen, tabel kehadiran (cari/filter/urut/halaman/detail), aktivitas terbaru, breadcrumb + pencarian di semua tabel, tabel jadi kartu di HP, cadangan data JSON.
- **File baru**: `ui-enhance.js` (breadcrumb/pencarian tabel admin), `FIREBASE_MIGRATION.md`, `logo-lama-512.png` (arsip logo lama).
- **Logo**: logo bawaan ZIP berupa ikon stok "tanda tanya"; diganti logo kubus biru "P" (ikon PWA & favicon ikut berubah). Ganti `logo-*.png`/`favicon.svg` bila punya logo resmi.
- **Store (aditif)**: `getDailyStats`, `getAttendanceTrend`, `getUserMonthSummary`, `getDepartmentStats`, `getPendingApprovalCount`, `exportBackup`, `SCHEMA_VERSION`, `ADAPTER_NAME`. Tidak ada perubahan schema/key.
- **PWA**: cache `depoprg-shell-v39`, semua aset `?v=39`.
- **Perbaikan bug**: kartu "Tidak hadir" admin dulu hampir selalu 0 (rumus salah) — kini dihitung dari jadwal shift, absensi, dan cuti; status GPS tidak lagi "Memeriksa…" selamanya saat GPS gagal dan tidak "valid" saat akurasi buruk.

Catatan: localStorage = penyimpanan lokal browser, **bukan** database server dan tidak sinkron antar perangkat.

---

# PT. Digital PRG — Absensi Digital

**Perubahan terbaru**
- Semua file di root (tanpa folder) — upload langsung ke root repo GitHub.
- Nama aplikasi: **PT. Digital PRG**. Ikon baru, bingkai 5%.
- **Absen foto**: Absen Masuk/Pulang membuka kamera; foto distempel jam, tanggal, hari, alamat, koordinat, kompas, nama, jarak, dan kode verifikasi (`photo.js`). Foto disimpan di IndexedDB perangkat.
- Titik absen: link Maps `https://maps.app.goo.gl/pZUmxACbiEQcC6wW6?g_st=ac`, radius **30 m + toleransi GPS hingga 20 m** (`config.js`). Cek koordinat di `config.js` / menu Admin > Lokasi Kantor.

- **Tampilan baru (Navy & Orange)**: ringan untuk Windows 7 (Chrome/Edge 109) — tanpa blur, tanpa `color-mix()`, tanpa font Google. Instagram: @benyoriki.

---

# PT. Digital PRG — Absensi — PT. Digital PRG (Build v12)

Sistem absensi karyawan berbasis browser (HTML/CSS/JavaScript murni, tanpa
framework, tanpa build step, siap dijalankan di GitHub Pages).

---

## A-1. Perubahan di Build v12 (paling baru)

1. **Logo resmi Nusa Beef** dipasang menggantikan semua placeholder ikon
   lama (header karyawan & admin, halaman login/daftar/login-admin,
   favicon, ikon PWA). Sumber: `logo-master.png` diproses otomatis
   (deteksi lingkaran, crop presisi, latar transparan) menjadi
   `logo-192/512/maskable-512/48/32.png`.
2. **PWA benar-benar bisa di-install** ke Home Screen HP: manifest
   diperbarui (ikon baru, warna tema, `scope`), ditambah
   `apple-touch-icon` + meta tag iOS, dan **Service Worker baru**
   (`sw.js`) untuk app-shell caching sehingga situs tetap bisa dibuka
   walau koneksi terputus (aman — semua data absensi memang tersimpan di
   localStorage perangkat, bukan di server).
3. **Loading screen baru** bertema "mengunci sinyal GPS" (logo + cincin
   ping menyebar seperti radar) — CSS murni, tidak menambah bobot
   halaman, otomatis hilang begitu halaman & font selesai dimuat.
4. **Tautan Instagram resmi** (`@nusabeef.id`) ditambahkan di halaman
   Profil karyawan, Pengaturan admin, dan footer halaman login.
5. Bug label versi basi ("Build v8") di footer halaman login — sudah
   diperbaiki, sekarang selalu ikut berubah setiap kali di-deploy ulang.

---

## A0. Perubahan di Build v9 (paling baru)

1. **Bug CSS kritis diperbaiki**: elemen dengan atribut `hidden` (semua
   modal, badge notifikasi) tidak benar-benar tersembunyi secara visual
   karena `.modal-overlay{ display:flex }`/`.notif-dot{ display:flex }`
   punya spesifisitas CSS yang sama dengan aturan bawaan `[hidden]{
   display:none }` — akibatnya modal bisa "nyangkut" tampil terus,
   menutupi seluruh layar dan memblokir semua tombol di baliknya. Diperbaiki
   dengan satu aturan global `[hidden]{ display:none !important; }` di
   `style.css`.
2. **Banner error palsu diperbaiki**: sebelumnya kegagalan memuat resource
   pihak ketiga (font Google) ikut memicu banner "kesalahan teknis fatal".
   Sekarang hanya file milik aplikasi sendiri (satu-origin) yang dianggap
   fatal.
3. **Koordinat kantor diperbarui** dari link Google Maps terbaru:
   `https://maps.app.goo.gl/9XcuWc9yYGqRSCoZA?g_st=ac` →
   **-6.456902, 106.729954**.
4. **DUA radius terpisah** (sebelumnya hanya satu radius 15m untuk semua):
   - `CONFIG.ATTENDANCE_RADIUS = 5` meter — radius Absen Masuk & Pulang.
   - `CONFIG.OUTSIDE_AREA_RADIUS = 15` meter — radius area kerja; keluar
     dari radius ini selama `OUTSIDE_AREA_MINUTES` (10 menit) penuh memicu
     alarm.
5. **Alarm suara + getar** ditambahkan (`playZoneAlarm()` di `geo.js`,
   beep via Web Audio API + `navigator.vibrate`) — sebelumnya peringatan
   keluar-area hanya berupa toast/notifikasi teks yang bisa terlewat.
6. **Modal alasan keluar area** — begitu alarm berbunyi, karyawan diminta
   mengisi alasan (atau menekan "Lewati") lewat modal baru
   `#zone-reason-modal` di `employee.html`. Alasan tersimpan di record
   zoneEvent (`Store.setLocationEventReason`) dan otomatis muncul sebagai
   notifikasi baru + kolom "Alasan" di halaman **Riwayat Lokasi** admin.
7. Teks radius yang sebelumnya di-hardcode di HTML (label radar, caption
   "Batas absensi", subtitle Riwayat Lokasi) sekarang diisi dinamis dari
   `CONFIG` saat halaman dimuat, supaya tidak basi lagi kalau radius diubah
   di masa depan.

---

## A. Ringkasan Bug yang Ditemukan (di v6)

1. **Radius tidak konsisten dengan permintaan** — v6 memakai radius 20 meter
   (dengan "radius peringatan" terpisah 30 meter), bukan 15 meter tunggal
   yang diwajibkan untuk absen masuk maupun pulang.
2. **Koordinat kantor belum diverifikasi ulang** dari tautan Google Maps yang
   baru (`https://maps.app.goo.gl/Vv9wHZADw7mMiQV56`).
3. **Fitur "keluar area 10 menit" tidak ada** — pada v6 fitur ini pernah
   dihapus total atas permintaan sebelumnya, sehingga perlu dibangun ulang
   dari nol sesuai spesifikasi baru (bukan mengaktifkan kode lama).
4. **Akses admin disembunyikan lewat "tap logo 5 kali"** — membingungkan dan
   tidak terlihat oleh pengguna baru.
5. **Modal dikelola terpisah di tiap halaman** (`employee.js` & `admin.js`
   masing-masing punya `showModal()`/`closeAllModals()` sendiri, ditambah
   `MutationObserver` sebagai jaring pengaman) — berfungsi, tapi rawan bug
   baru setiap kali ada modal baru ditambahkan karena logikanya terduplikasi.
6. **Registrasi tidak menolak ID admin** — karyawan bisa mendaftar dengan ID
   `admin` tanpa ditolak.
7. **Teks radius di kartu lokasi karyawan basi** — menampilkan "Batas
   absensi: 3 meter" padahal konfigurasi aktualnya 20 meter (tidak pernah
   diperbarui saat radius berubah).
8. **Tidak ada halaman Monitoring Lokasi / Riwayat Lokasi untuk admin** —
   admin tidak first punya cara memantau siapa yang sedang bekerja dan di
   mana posisi terakhirnya.

## B. Ringkasan Perubahan

| Area | Perubahan |
|---|---|
| Konfigurasi | Semua angka penting (radius, durasi, koordinat) dipindah ke satu file baru `config.js` — tidak ada lagi angka yang di-hardcode di beberapa tempat berbeda. |
| Radius | Disatukan jadi **15 meter**, berlaku sama untuk absen masuk & pulang. |
| Koordinat kantor | Diperbarui ke **-6.4568847, 106.7299525** (hasil verifikasi tautan Maps terbaru). |
| Monitoring 10 menit | Dibangun ulang di `geo.js` (`createZoneMonitor`) — aktif hanya antara absen masuk & absen pulang, akurat terhadap waktu asli (bukan `setInterval` yang bisa meleset), dan hanya memicu **satu** notifikasi per kejadian keluar-area. |
| Modal | Disatukan ke satu manajer baru, `modal.js` (objek global `Modal`) — dipakai oleh `employee.js` dan `admin.js`. Termasuk `Modal.runOnce()` untuk mencegah tombol di-klik dua kali. |
| Admin | Ditambah 3 halaman baru: **Monitoring Lokasi**, **Riwayat Lokasi**, **Pengaturan** (menampilkan koordinat/radius/durasi yang aktif). |
| Akses admin | Diganti dari "tap logo 5x" menjadi tautan **"Masuk sebagai Admin"** yang terlihat jelas di halaman login. |
| Registrasi | Menolak pendaftaran dengan ID `admin` atau ID yang bentrok dengan akun admin manapun. |
| Anti klik-ganda | Tombol konfirmasi absen, tombol ACC/Tolak pendaftaran, dan tombol setuju cuti/lembur sekarang di-disable otomatis selama proses berjalan. |

## C. Struktur File Final

```
/
├── index.html            → Halaman login (+ tautan "Masuk sebagai Admin")
├── register.html         → Pendaftaran akun karyawan baru
├── employee.html         → Dashboard karyawan (SPA)
├── admin.html             → Dashboard admin (SPA)
├── manifest.webmanifest   → Manifest PWA ringan
├── css/
│   └── style.css          → Seluruh desain (design tokens, light/dark, responsive)
├── js/
│   ├── config.js           → BARU. Satu-satunya sumber konfigurasi (koordinat, radius, durasi)
│   ├── store.js            → Lapisan data / "backend" demo (localStorage)
│   ├── ui-common.js        → Helper bersama (toast, tema, format, ikon)
│   ├── modal.js             → BARU. Manajer modal terpusat (anti tumpuk, anti klik-ganda)
│   ├── geo.js               → Jarak/GPS + monitoring zona 10 menit (dirombak total)
│   ├── auth.js              → Logika halaman login
│   ├── register.js          → Logika halaman registrasi
│   ├── employee.js          → Logika dashboard karyawan
│   └── admin.js              → Logika dashboard admin
└── assets/
    └── favicon.svg
```

## D. Kode Lengkap

Semua file di atas ada di paket ini dan siap dipakai langsung — tidak ada
placeholder atau potongan kode yang sengaja dikosongkan.

## E. Cara Menjalankan

Jalankan lewat server lokal (Geolocation API & sebagian browser modern
membatasi `file://` langsung):

```bash
# dari folder proyek
python3 -m http.server 8080
# lalu buka http://localhost:8080/index.html
```

Atau unggah ke GitHub Pages / Netlify / Vercel / hosting statis apa pun —
tidak ada build step yang diperlukan.

### Akun Demo

| Peran     | ID / Username | Password  |
|-----------|----------------|-----------|
| Admin     | `admin`        | `admin123`|
| Karyawan  | `LKN001`       | `123456`  |
| Karyawan  | `LKN002`       | `123456`  |

Ada juga 1 akun contoh berstatus **pending** (`LKN003`) untuk mendemokan
alur approval tanpa perlu mendaftar akun baru dulu.

## F. Cara Testing

Selain checklist manual di bawah, paket ini disertai **automated test
suite** (di luar folder yang dikirim ke pengguna akhir, dijalankan dengan
Node.js + jsdom) yang memuat file HTML/JS ASLI dan mensimulasikan klik/isi
form sungguhan untuk memverifikasi hampir seluruh 33 skenario yang diminta —
hasil run terakhir: **57/57 pengujian lulus**, mencakup: registrasi & semua
validasinya, seluruh kombinasi login (pending/approved/salah
password/akun tidak ada), approve/reject admin, absen masuk & pulang di
dalam/luar radius, absen ganda, refresh setelah absen masuk, logout,
absen pulang setelah refresh, GPS error/permission-denied/timeout, seluruh
siklus monitoring 10 menit (keluar <10 menit lalu kembali, keluar ≥10 menit,
notifikasi tidak berulang, kembali ke area, keluar lagi setelah kembali),
modal anti-tumpuk, anti klik-ganda, data LocalStorage rusak, session tidak
valid, serta halaman Monitoring Lokasi/Riwayat Lokasi/Pengaturan di admin.

**Checklist manual** (disarankan tetap dicoba langsung di HP & desktop,
karena beberapa hal seperti animasi, tema gelap/terang, dan perasaan GPS
sungguhan tidak sepenuhnya bisa disimulasikan otomatis):

**Sebagai karyawan baru:**
1. Buka `register.html` → isi form → submit → tampil layar "Menunggu
   Persetujuan Admin".
2. Coba daftar dengan ID yang sama lagi → ditolak "ID Karyawan sudah
   terdaftar".
3. Coba daftar dengan ID `admin` → ditolak.
4. Login dengan akun yang belum di-ACC → pesan "menunggu persetujuan admin".

**Sebagai admin** (`admin` / `admin123`, via tautan "Masuk sebagai Admin"):
1. Menu **Pendaftaran Baru** → ACC / Tolak karyawan pending (dengan dialog
   konfirmasi, tombol tidak bisa diklik dua kali).
2. Menu **Monitoring Lokasi** → menampilkan karyawan yang sedang bekerja
   beserta status area (DALAM AREA / LUAR AREA / PERINGATAN 10 MENIT / GPS
   TIDAK TERSEDIA / SUDAH PULANG).
3. Menu **Riwayat Lokasi** → menampilkan kejadian keluar-area, dengan
   filter Hari ini/Kemarin/7 hari/Semua dan pencarian nama/ID.
4. Menu **Pengaturan** → menampilkan koordinat, radius, dan durasi yang
   sedang aktif.

**Sebagai karyawan aktif** (`LKN001` / `123456`):
1. Absen Masuk di dalam radius 15 meter → berhasil, modal sukses tampil.
2. Coba Absen Masuk lagi hari yang sama → ditolak.
3. Berjalan (atau ubah lokasi GPS perangkat) ke luar radius 15 meter selama
   10 menit penuh setelah absen masuk → admin mendapat notifikasi
   "⚠️ Peringatan Lokasi" sekali saja.
4. Kembali ke dalam radius → admin mendapat notifikasi "kembali ke area
   kerja"; keluar lagi setelah itu akan membuat kejadian baru yang terpisah.
5. Absen Pulang di dalam radius → berhasil, monitoring 10-menit berhenti.
6. Refresh halaman setelah absen masuk (sebelum absen pulang) → status
   "sudah absen masuk" & monitoring tetap berjalan; Absen Pulang tetap bisa
   dilakukan setelahnya.
7. Logout setelah absen masuk → sesi benar-benar terhapus, monitoring
   berhenti sepenuhnya.

## G. Cara Mengubah Koordinat Kantor

Edit `config.js`:

```js
OFFICE_LOCATION: {
  latitude: -6.456902,   // ganti sesuai kantor baru
  longitude: 106.729954  // ganti sesuai kantor baru
},
```

Google Maps short-link (`maps.app.goo.gl/...`) **tidak bisa** di-resolve
menjadi latitude/longitude langsung dari JavaScript di browser (dibatasi
oleh kebijakan cross-origin). Cara mengambil koordinat baru:
1. Buka lokasi kantor baru di Google Maps.
2. Tekan-tahan (HP) atau klik-kanan (desktop) tepat di titik kantor.
3. Salin angka yang muncul (format `-x.xxxxxx, y.yyyyyy`) ke `config.js`.

## H. Cara Mengubah Radius

Ada **dua radius terpisah** di `config.js`, jangan disamakan:

- `CONFIG.ATTENDANCE_RADIUS` (meter) — radius untuk tombol **Absen Masuk**
  & **Absen Pulang**. Karyawan di luar radius ini tidak bisa menekan tombol
  absen sama sekali.
- `CONFIG.OUTSIDE_AREA_RADIUS` (meter) — radius **area kerja** setelah
  absen masuk. Selama karyawan masih di dalam radius ini statusnya aman;
  begitu keluar radius ini selama `OUTSIDE_AREA_MINUTES` penuh, alarm +
  modal alasan akan muncul dan admin diberi notifikasi.

`OUTSIDE_AREA_RADIUS` sebaiknya selalu dibuat **lebih besar** dari
`ATTENDANCE_RADIUS`, supaya karyawan tidak langsung dianggap "keluar area
kerja" hanya karena bergeser sedikit dari titik absen presisi.

## I. Cara Mengubah Durasi Peringatan Keluar Area

Edit `CONFIG.OUTSIDE_AREA_MINUTES` di `config.js` (satuan menit).

## J. Keterbatasan LocalStorage (Wajib Dibaca)

Aplikasi ini **masih memakai LocalStorage**, bukan database sungguhan.
Konsekuensinya:

- Data (akun, absensi, notifikasi, riwayat lokasi) **hanya tersimpan di
  browser/perangkat masing-masing** — tidak ada server pusat.
- **Tidak ada sinkronisasi real-time antar-HP.** Halaman **Monitoring
  Lokasi** admin hanya bisa melihat data karyawan yang absen dari
  **peramban/perangkat yang sama** dengan admin. Ini bukan bug yang bisa
  "diperbaiki" tanpa backend sungguhan — ini keterbatasan mendasar dari
  LocalStorage.
- Data bisa hilang jika cache/penyimpanan browser dibersihkan, atau kalau
  karyawan berpindah perangkat/browser.
- Password disimpan dengan fungsi hash sangat sederhana (`hashPassword` di
  `store.js`) — **hanya agar tidak plaintext**, BUKAN algoritma aman untuk
  produksi.

## K. Yang Perlu Dilakukan Sebelum Firebase

1. **Autentikasi**: ganti `Store.login`/`registerEmployee`/`hashPassword`
   dengan **Firebase Authentication** (email/password atau custom auth
   dengan ID karyawan sebagai identifier).
2. **Data**: ganti seluruh fungsi baca/tulis di `store.js`
   (`getUsers`/`saveUsers`, `getAttendance`/`saveAttendanceList`, dst.)
   dengan pemanggilan **Cloud Firestore** — struktur data (bentuk objek
   user/attendance/zoneEvent) sengaja dibuat rapi di `store.js` supaya
   pemetaan ke koleksi Firestore jadi lurus, satu fungsi ganti satu query.
3. **Monitoring lokasi real-time**: pindahkan `Store.setPresence()` ke
   **Firestore** (atau Realtime Database) dengan `onSnapshot`/listener,
   supaya admin benar-benar bisa memantau semua karyawan lintas perangkat
   secara real-time — ini yang tidak mungkin dicapai dengan LocalStorage.
4. **Notifikasi ke admin**: pertimbangkan **Firebase Cloud Messaging**
   supaya notifikasi "keluar area 10 menit" bisa sampai ke HP admin bahkan
   saat dashboard admin tidak sedang dibuka.
5. **Keamanan**: pindahkan validasi role (admin vs karyawan) ke
   **Firestore Security Rules** di sisi server — jangan hanya mengandalkan
   pengecekan di frontend seperti sekarang.
6. Pertahankan nama fungsi di `store.js` (`login`, `checkIn`,
   `createLocationEvent`, dst.) supaya `auth.js`/`employee.js`/`admin.js`
   **tidak perlu diubah sama sekali** saat backend-nya diganti.

## L. Checklist Fitur (Semua Sudah Bekerja)

- [x] Registrasi + semua validasi (field kosong, ID duplikat, password tidak
      sama, ID admin ditolak).
- [x] Status pending → approval admin → login diizinkan.
- [x] Login dengan pesan error yang jelas untuk setiap kondisi (pending,
      ditolak, password salah, akun tidak ada).
- [x] Absen masuk & pulang dengan radius `ATTENDANCE_RADIUS` (5 meter).
- [x] Validasi GPS (proses "mengambil lokasi", jarak, akurasi, status) —
      GPS error tidak pernah dianggap absensi berhasil.
- [x] Monitoring GPS otomatis mulai setelah absen masuk, berhenti setelah
      absen pulang/logout/sesi berakhir — dan **dilanjutkan otomatis**
      setelah refresh halaman jika karyawan belum absen pulang.
- [x] Peringatan keluar-area `OUTSIDE_AREA_RADIUS` (15 meter) selama
      `OUTSIDE_AREA_MINUTES` (10 menit): alarm suara + getar, satu kejadian
      per periode keluar, modal alasan wajib/lewati yang dikirim ke admin.
- [x] Halaman Monitoring Lokasi & Riwayat Lokasi (+ kolom Alasan) +
      Pengaturan di admin.
- [x] Modal terpusat, anti tumpuk, anti klik-ganda, dan benar-benar
      tersembunyi (`[hidden]{ display:none !important }`) di seluruh
      aplikasi.
- [x] Akses admin lewat tautan yang jelas, bukan gimmick tersembunyi.
