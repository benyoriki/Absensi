# Changelog v53 — Neural Lens 3

Berdasarkan screenshot v52 di HP: pita hitam kiri-kanan, tray Cantik tebal (dua pil), header 3 baris, area gelap terasa kosong, noise merah saat kamera gelap.

- **Edge-to-edge adaptif**: rasio kamera mengikuti layar (dibatasi 3:4 … 9:16), tidak ada lagi pita hitam. Foto hasil memakai rasio yang sama (mis. 720×1071) sehingga yang terlihat = yang tersimpan. Pelacak wajah ikut menyesuaikan rasio.
- **Rail kontrol kanan** (Putar, Timer, Lampu bila didukung) ala kamera sosial media; bar bawah hanya tombol rana. Timer aktif menampilkan lencana "3".
- **Tray Cantik satu kartu**: hanya baris Cantik + 5 gaya; slider intensitas muncul 3,5 detik setelah memilih gaya/menggeser, lalu menyingkir agar wajah tidak tertutup.
- **Header ringan**: judul, satu pill status, dan telemetri (GPS · jarak · cahaya) sebagai teks, bukan tiga pil.
- **Reticle lock-on**: saat wajah terlacak, cincin putus-putus memudar dan braket sudut "mengunci" wajah dengan animasi.
- **Boot & reveal**: spinner neon saat kamera menyala, garis cahaya menyapu saat kamera siap.
- **Kamera gelap/tertutup**: kartu penjelasan di tengah (bukan bingkai kosong). Auto-exposure tidak lagi memperkuat noise saat nyaris gelap.
- **Layar tinjau**: checklist verifikasi animasi berisi fakta yang benar-benar terukur (foto langsung dari kamera, dalam radius + jarak, akurasi GPS, wajah terlacak atau tidak). Tidak ada klaim pengenalan wajah.
- Cache SW `digitalprg-shell-v53`, aset `?v=53`, CSS di `style-v53.css`. API `AttendancePhoto.open()` tidak berubah. Tanpa library baru.
