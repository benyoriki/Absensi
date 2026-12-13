# Changelog v48 — Pindah Titik Absen Mudah, Loading Modern, Brand "PT. Digital PRG"

## 1. Ganti lokasi titik absen (Admin > Pengaturan > Ubah Lokasi Kantor)
- **Peta pemilih titik** (`location-picker.js`, tanpa library): geser peta sampai pin merah tepat di titik absen. Lingkaran biru = radius absensi (skala nyata), titik abu-abu = lokasi lama, tampil jarak pergeseran. Cubit 2 jari / tombol +/− / dobel-tap untuk zoom, tombol **Peta ⇄ Satelit** (satelit memudahkan menempatkan pin di atap gedung), tombol **🎯 Lokasi saya**.
- **Tempel otomatis** (tanpa tombol "Baca"): terbaca saat ditempel/diketik. Format yang kini dikenali:
  - koordinat koma-desimal ala Maps Indonesia: `-6,4568354, 106,7299746` (penyebab gagal sebelumnya)
  - koordinat titik-desimal, `lat lon`, `geo:`; derajat-menit-detik `6°27'24.7"S 106°43'48.0"E`
  - **Plus Code** `GPVH+7X9` (dipulihkan relatif ke titik kantor; dihitung offline)
  - link panjang Google Maps (`!3d!4d` > `@` > `?q=`), dan teks "Bagikan" panjang yang berisi koordinat
- Tombol **📋 Tempel** membaca clipboard langsung.
- Link pendek `maps.app.goo.gl` tetap tidak bisa di-resolve dari browser (batasan CORS); pesannya kini memberi langkah jelas + opsi geser peta.
- Tombol **Simpan** menempel di bawah modal (tidak perlu scroll).
- **Salin kode untuk config.js**: karena data tersimpan di localStorage per perangkat, titik yang diubah lewat menu hanya berlaku di browser admin. Tombol ini membuat blok `OFFICE_LOCATION` siap tempel agar berlaku di SEMUA HP karyawan.
- Titik bawaan `config.js` diganti ke pin Anda: **-6.4568354, 106.7299746** (`SETTINGS_VERSION` 5).

## 2. Loading screen "Signal Lock" (`style-v48.css`, `ui-common.js`)
- Radar GPS berputar + ping + titik orbit di sekitar logo, judul bercahaya, progres 4 segmen (GPS · Data · Jadwal · Siap) dengan persentase besar, lalu **tirai naik** membuka aplikasi.
- Tetap 4 detik, tampil di setiap buka & muat ulang di semua halaman (index, register, employee, admin).
- Ringan: hanya `transform`/`opacity`, tanpa blur/filter. Font Google dimuat non-blocking agar layar loading muncul instan. Menghormati `prefers-reduced-motion`.

## 3. Nama
- "PT. Depo PRG" → **"PT. Digital PRG"** di seluruh tampilan, manifest PWA, cap foto, ekspor, dan dokumen.
- Sengaja TIDAK diubah: email login bawaan (`@depoprg.co.id`), nama database foto & prefix localStorage — mengubahnya akan membuat akun/foto yang sudah tersimpan tidak terbaca.

## Teknis
- Cache service worker `digitalprg-shell-v48`, semua aset `?v=48`.
- Tes: `node tests/geo.test.js .` → 41 tes (14 baru untuk parser/Plus Code).
