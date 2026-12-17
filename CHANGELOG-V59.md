# v59 — kamera lancar
Analisis rekaman layar: preview hanya ~13-15 fps dengan jeda tidak rata (median 62 ms, p90 140 ms, maks 830 ms) + bingkai wajah melompat ke tangan/benda berwarna kulit.
- Penjaga kelancaran otomatis: ukur rAF; bila lambat turunkan resolusi preview (720→576→480→384) dan jumlah tap shader; naik lagi bila lega.
- Stream preview 720p bila ImageCapture tersedia (foto akhir tetap dari still resolusi penuh); texSubImage2D menggantikan texImage2D tiap frame.
- Overlay stempel 1080x1920 -> 720 px (lebih ringan di-composite).
- CSS: semua backdrop-filter (blur di atas video) dihapus; animasi dash SVG dan box-shadow dihentikan/dipindah ke opacity.
- Bingkai wajah tidak melompat: lompatan >22% harus terkonfirmasi 3 kali.
- Buffer pelacak adaptif dipakai ulang (tanpa alokasi tiap langkah).
