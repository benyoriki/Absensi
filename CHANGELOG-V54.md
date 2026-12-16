# Changelog v54 — Neural Lens 4

1. **Menu Mode Cantik tersembunyi.** Tombol "Cantik" (ikon ✦) ada di rail kanan seperti tombol filter. Menu (Tanpa filter + 5 gaya + slider intensitas) baru muncul saat tombol ditekan; setelah memilih gaya, menu menutup sendiri. Menu juga menutup saat mengetuk di luar atau dibiarkan 6 detik. Tombol menyala bila filter aktif.
2. **Panduan posisi wajah.** Reticle berwarna amber + petunjuk ("Dekatkan wajah sedikit", "Jauhkan wajah sedikit", "Posisikan wajah di tengah bingkai"), lalu hijau berdenyut + getar halus saat posisi pas.
3. **Foto otomatis (tombol Auto).** Bila posisi pas stabil ±1 detik, hitung mundur 2 detik lalu jepret sendiri; batal bila wajah bergeser.
4. Rail kini: Cantik, Putar, Auto, Timer, Lampu (bila didukung), dengan label kecil di layar yang cukup tinggi.
- Cache SW `digitalprg-shell-v54`, aset `?v=54`, CSS di `style-v54.css`. API `AttendancePhoto.open()` tidak berubah.
