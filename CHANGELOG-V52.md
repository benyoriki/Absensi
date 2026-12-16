# Changelog v52 — Neural Lens 2: full-bleed, WebGL, pelacak wajah, stempel ramping

1. **Kamera full-bleed 9:16**: preview memenuhi lebar layar (dulu ±57%). Header, status, chip, dan tray Mode Cantik melayang di atas kamera; bar bawah hanya berisi Putar / Rana / Timer. Tray Cantik menempel tepat di atas stempel (mengikuti tinggi stempel) dan mengerut jadi satu tombol "Cantik" saat dimatikan.
2. **Bingkai wajah mengikuti wajah tanpa FaceDetector**: pelacak ringan (peta kulit 36×64, komponen terhubung, ±5×/detik). Memakai `FaceDetector` bila browser menyediakan. Label "TRACKING" (pelacak warna) vs "FACE LOCK" (deteksi bawaan) — tidak ada klaim palsu. Area filter ikut dibatasi ke sekitar wajah.
3. **Preview WebGL**: satu shader (bilateral smoothing, cerah, hangat, blush, glow) mengikuti fps kamera, bukan 15 fps kanvas 2D. Stempel jadi lapisan terpisah yang digambar 1×/detik. Otomatis jatuh ke jalur kanvas 2D bila WebGL tidak ada / context hilang.
4. **Stempel ramping "Slim Glass"**: ±24% tinggi foto (dulu ±37%), tanpa header di atas. Isi data tetap sama (jam, tanggal, alamat, koordinat, arah, karyawan, GPS, jarak, kode verifikasi, developer).
5. **Auto-exposure**: kecerahan wajah diukur ±5×/detik; saat redup, preview & foto dicerahkan hingga +0,65 EV plus kurva kontras halus. Tidak menggelapkan.

Perubahan lain: foto hasil kini 720×1280 (9:16, ±90 KB). Label tombol review dipersingkat. Cache SW `digitalprg-shell-v52`, aset `?v=52`, CSS kamera di `style-v52.css`. API `AttendancePhoto.open()` tidak berubah. Preferensi Mode Cantik tetap di `localStorage` kunci `att_beauty_v51`.
