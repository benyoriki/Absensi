# Changelog v50 — Pengambil Foto Absen "Lens HUD"

- **Tanpa garis hitam**: kanvas selalu 3:4 (768×1024) dan video di-crop penuh. Sebelumnya kanvas mengikuti ukuran stream kamera sehingga muncul pita hitam di atas/bawah.
- **Preview selfie dicerminkan** (natural), tetapi **hasil foto tidak dicerminkan** sehingga teks stempel selalu terbaca benar.
- **Bingkai wajah + garis pindai** (elemen DOM, tidak tertulis ke dalam foto); warna bingkai mengikuti kualitas: hijau (siap), kuning (peringatan), merah (tertahan).
- **Indikator real-time**: cahaya (diukur ±1,5×/detik dari 24×32 piksel), akurasi GPS, jarak ke titik absen, dan petunjuk teks. Tombol foto tertahan bila kamera tertutup/gelap sekali.
- **Tombol rana besar**, tombol Putar kamera, **Timer 3 detik** (hitung mundur, ketuk lagi untuk batal), **Lampu senter** (muncul bila perangkat mendukung), kilatan layar + getar saat jepret.
- Layar review: "Foto siap" + Gunakan / Ulangi.
- Permintaan kamera: portrait 1080×1440 (ideal), `facingMode: ideal`.
- Perbaikan CSS: deklarasi `font: … inherit` yang tidak valid di `style-v48.css` diganti properti terpisah.
- Cache SW `digitalprg-shell-v50`, aset `?v=50`. API `AttendancePhoto.open()` tidak berubah.
