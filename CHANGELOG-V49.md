# Changelog v49 — Template Foto "Glass HUD" & Dasbor HR Profesional

## 1. Template foto absen (`photo.js`)
- Panel kaca di bawah: jam besar + detik, tanggal & hari, alamat dengan ikon pin, koordinat + arah kompas.
- Tiga data utama: Karyawan (+ID), Akurasi GPS (dengan batang sinyal hijau/kuning/merah), Jarak ke titik absen.
- Lencana MASUK (hijau-teal) / PULANG (amber), braket bidik di keempat sudut, garis aksen berwarna.
- Footer: **"Website & Sistem Developer benyoriki.com"** + kode verifikasi (✓). Teks vertikal lama dihapus.
- Ukuran dihitung dari sisi terpendek foto → rapi di potret & lanskap. Foto tetap ≤1024 px, JPEG 0.8.

## 2. Dasbor Admin HR (`admin.html`, `admin.js`, `style-v48.css`, `store.js`)
- **Perlu Tindakan**: semua yang menunggu keputusan HR dalam satu daftar berprioritas (izin luar lokasi, cuti, lembur, pendaftaran, belum absen, titik belum terkalibrasi) + tombol langsung ke halamannya.
- **Pantauan Hari Ini**: tab Belum absen / Terlambat / Cuti, dengan tombol **WA** untuk mengingatkan karyawan lewat WhatsApp (pesan terisi otomatis).
- **Aksi Cepat**: Rekap, Koreksi Absen, Pendaftaran (badge), Laporan, Titik Absen, Chat.
- Sapaan sesuai jam, ringkasan "X dari Y karyawan terjadwal sudah hadir", pembanding vs kemarin.
- Kartu statistik dirampingkan (tanpa ornamen bulat), grid 2/3/6 kolom.
- PC: kolom utama + rel samping (sticky); HP: satu kolom, tindakan paling penting di atas.
- Menu Lainnya (HP): kisi ubin 2 kolom, bukan daftar panjang.
- Store: `getRoster(dateKey)` baru (hanya-baca).
- Ringan: tanpa library/blur; hanya HTML/CSS/JS biasa.

Cache service worker `digitalprg-shell-v49`, aset `?v=49`.
