# Chat 2027 (v37cx01) — "Chat Grup Real Time Sistem benyoriki.com"

## File baru / berubah
- BARU  `chat2027.css`  — tampilan baru (gelap & terang, HP layar penuh, PC jendela mengambang + mode lebar).
- BARU  `chat2027.js`   — logika chat (real time, foto, reaksi, dll). Mengganti fungsi chat lama saat runtime.
- UBAH  `index.html`    — markup chat baru, judul baru, 1 `<link>` CSS + 1 `<script>`.
- UBAH  `jd.js`         — hanya 1 baris: membuka akses `window.__fbRaw` (Firebase onValue/get/set) + daftar pantau update.
- UBAH  `sw.js`, `offline-plus.js` — daftar cache + VERSION `v37cx01`.
- Jadwal, serah terima, login, PWA, warna shift: TIDAK disentuh.

## WAJIB: Aturan Firebase Realtime Database
Chat baru memakai 2 node baru: `chatImg` (isi foto) dan `chatPin` (pesan tersemat).
Tambahkan di Firebase Console -> Realtime Database -> Rules (samakan dengan aturan `chatGlobal` yang sudah ada):

    "chatImg":  { ".read": true, ".write": true, "$id": { ".validate": "newData.isString() && newData.val().length < 300000" } },
    "chatPin":  { ".read": true, ".write": true },

Jika aturan Anda sudah `".read": true, ".write": true` di root, tidak perlu diubah.
Tanpa aturan ini: teks tetap jalan, tetapi kirim foto/sematan akan ditolak (muncul pesan di chat).

## Cara kerja foto (tetap ringan)
- Foto dikecilkan di HP/PC sebelum dikirim: maks 1280 px, WebP/JPEG, ±80–200 KB.
- Daftar pesan hanya membawa miniatur kecil (±1 KB). Foto penuh ada di `chatImg/<id>` dan baru diunduh
  saat pesannya terlihat di layar (lazy), maks 2 unduhan bersamaan, disimpan di cache perangkat.
- Foto otomatis dihapus dari server setelah 7 hari; pesan lama > 300 dibersihkan otomatis.

## Fitur
Real time (WebSocket, bukan polling), kirim sampai 5 foto sekaligus (galeri/kamera/paste/drag-drop),
lightbox + simpan foto, balas (geser kanan di HP), reaksi emoji, edit, hapus, sematkan, cari pesan,
indikator mengetik & jumlah online, pesan baru + tombol turun, draf tersimpan, balasan cepat gudang,
emoji, suara notifikasi (bisa dimatikan), mode lebar di PC, tombol Back HP menutup chat.

## Rollback
Kembalikan index.html, jd.js, sw.js, offline-plus.js dari zip v36nx04; hapus chat2027.css/js.

## v37cx02 — perbaikan bug + tampilan ala WhatsApp
- Chat di HP yang membuka "Situs desktop" kini layar penuh & terbaca (sebelumnya jendela kecil).
- Penanda pesan belum dibaca tersimpan lagi (cxLastRead dipulihkan).
- Sematan yang ditolak server dibatalkan di layar; edit/hapus/reaksi gagal disinkronkan ulang.
- Foto tanpa keterangan tidak lagi mengecil; penanda tanggal tidak lagi bertumpuk.
- Latar wallpaper doodle, gelembung berekor, warna hijau ala WhatsApp (gelap & terang).
- Rules Firebase lengkap: lihat firebase-rules.json (tambahan chatImg & chatPin).
