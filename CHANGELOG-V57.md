# v57
- Foto diam resolusi penuh dari ISP kamera (ImageCapture.takePhoto: HDR, pengurangan noise, fokus bawaan HP), lalu filter GPU diterapkan pada foto itu. Bila tidak didukung (mis. iOS Safari) atau gagal/timeout 3,5 dtk -> otomatis pakai frame video (rata-rata 3 frame bila redup).
- Framing foto = preview (crop "cover" sama); orientasi tidak cocok / foto hitam -> fallback.
- Deteksi wajah terlalu dekat (kulit >50% layar): "Jauhkan wajah sedikit", Auto tidak memotret.
