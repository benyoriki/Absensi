# v56 — kualitas kamera
- Resolusi stream: coba 1080x1920 lalu 1920x1080, pakai yang piksel-nya terbanyak; fokus/eksposur/white balance continuous bila didukung.
- Foto hasil 720 -> 1080 px (JPEG 0.88). Preview 576 -> 720 px.
- Shader: peredam noise (bilateral) yang menguat saat redup + penajaman terbatas; jalur kulit tetap halus.
- Highlight shoulder + EV maks 0.5 supaya pipi/dahi tidak terbakar.
- Cahaya redup: 3 frame dirata-ratakan saat jepret (batal otomatis bila bergerak).
- Jalur 2D cadangan tetap 720 px agar ringan.
