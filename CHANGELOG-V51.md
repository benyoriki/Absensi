# Changelog v51 — Selfie "Neural Lens" + Mode Cantik

## Tampilan absen selfie
- Kamera kini **layar penuh** bergaya HUD 2027 (latar gelap bergradasi + kisi halus, panel kaca/blur, aksen neon cyan-violet-pink; Absen Pulang otomatis beraksen amber).
- Header baru (nama karyawan, jenis absen, penanda LIVE), status pill dinamis, chip GPS / jarak / cahaya dengan ikon SVG.
- Bingkai wajah dengan cincin putus-putus berputar, mesh titik, garis pindai, dan tanda "FACE LOCK". Bila browser mendukung `FaceDetector`, bingkai **mengikuti wajah**; bila tidak, bingkai tetap di tengah (tanpa klaim palsu "wajah terdeteksi").
- Tombol rana cincin konik berputar; saat timer aktif muncul progress ring + hitung mundur bercahaya.
- Layar tinjau: segel centang animasi, kartu "Foto siap diverifikasi" (kode + filter yang dipakai), tombol utama gradien.
- Stempel foto (jam, alamat, GPS, kode) tidak berubah — tetap tertulis di hasil foto.

## Mode Cantik
- Toggle + 5 preset (Natural, Glow, Porselen, Rosy, Hangat) + slider intensitas 0–100%. Pilihan diingat (localStorage `att_beauty_v51`).
- Real-time di kanvas 2D, tanpa library & tanpa kirim ke server: haluskan kulit (tekstur tetap), cerahkan, hangatkan, semburat pipi, glow tipis.
- **Tidak mengubah bentuk wajah** (tanpa slim/besarkan mata) agar tidak lebay.
- Area kulit dideteksi via warna (YCbCr) + prior posisi selfie; dibatasi ke sekitar wajah bila `FaceDetector` tersedia.
- Efek ikut tertulis di foto hasil. Frame rate preview turun otomatis di HP lawas.

## Perbaikan
- Bug: listener klik kamera menumpuk setiap kamera dibuka (tombol Kembali memicu `onCancel` berkali-kali). Kini dibersihkan lewat AbortController.
- CSS kamera lama v50 dipindah/diganti ke `style-v51.css`. Cache SW `digitalprg-shell-v51`, aset `?v=51`. API `AttendancePhoto.open()` tidak berubah.
