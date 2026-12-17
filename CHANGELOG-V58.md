# v58
- BUG: menu Cantik kosong (hanya bar tipis) saat filter dimatikan -> pilihan gaya kini selalu tampil.
- BUG: wajah tidak terdeteksi pada cahaya redup / warna miring (cincin amber terus) -> pelacak belajar warna wajah dari tengah bingkai (adaptif), dengan penjagaan agar dinding tidak dianggap wajah.
- Noise: peredam noise temporal di WebGL (campur frame sebelumnya, piksel bergerak dibiarkan) + kompensasi eksposur kamera +0,7 EV bila didukung.
- Status cahaya memakai kecerahan wajah: "Wajah gelap — hadapkan wajah ke sumber cahaya".
