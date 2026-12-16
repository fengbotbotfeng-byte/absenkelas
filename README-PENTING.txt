# ABSENMURID — Paket Pengembangan

Project ini merupakan pengembangan dari file sumber yang diberikan. Struktur utama tetap dipertahankan:
- `index.html`
- `styles.css`
- `firebase.js`
- `app.js`

## Perubahan dalam paket ini
1. Dashboard siswa hanya menampilkan data absensi miliknya sendiri (bukan daftar status seluruh kelas).
2. Query absensi hari ini untuk akun siswa dibatasi berdasarkan NIS miliknya.
3. Pencarian data siswa berdasarkan nama, NIS, atau username.
4. Export laporan absensi menjadi CSV yang dapat dibuka di Excel/Google Sheets.
5. Keterangan persentase laporan diperjelas: perhitungan saat ini berdasarkan catatan absensi yang tersimpan, bukan kalender hari efektif sekolah.
6. Validasi akses halaman berdasarkan role tetap dipertahankan.

## Konfigurasi
1. Buka `firebase.js` dan pastikan konfigurasi Firebase mengarah ke project milik sekolah.
2. Jalankan melalui hosting/web server (misalnya Firebase Hosting atau Vercel). Jangan membuka `index.html` langsung dengan `file://` karena aplikasi memakai JavaScript module.
3. Aktifkan Cloud Firestore dan pastikan indeks Firestore dibuat bila Firebase meminta composite index.
4. Data awal kelas dibuat oleh `ensureSeed()` saat aplikasi pertama kali dijalankan.

## Akun demo awal
Jika database belum pernah di-seed:
- Admin: `admin` / `admin123`
- Guru: `guru` / `guru123`
- Siswa: `siswa01` sampai `siswa32` / `siswa123`

Segera ganti semua password demo sebelum penggunaan uji coba dengan pengguna sungguhan. Jangan membagikan kredensial demo secara publik.

## PENTING — keamanan sebelum dipakai sungguhan
Versi sumber menggunakan autentikasi buatan sendiri: username, salt, dan hash password disimpan di Firestore, lalu diverifikasi di browser. Ini **bukan pengganti Firebase Authentication**. SHA-256 biasa juga bukan algoritma penyimpanan password yang direkomendasikan. Pembatasan menu di JavaScript hanya untuk tampilan dan tidak dapat menjadi kontrol keamanan database.

Karena itu, paket ini **belum boleh dipakai untuk data pribadi siswa sungguhan atau dipublikasikan dengan Firestore Rules terbuka**. Untuk produksi, lakukan migrasi ke Firebase Authentication (email/password atau metode resmi lain), simpan role/kelas/NIS sebagai custom claims atau profil yang hanya dapat dikelola server tepercaya, lalu buat Firestore Security Rules yang mewajibkan `request.auth` dan membatasi akses berdasarkan UID/role. Jangan memakai aturan `allow read, write: if true`.

## Batasan yang belum diimplementasikan
Fitur QR dinamis, pengajuan izin dengan lampiran, persetujuan guru, notifikasi push, kalender akademik, import Excel, PWA/offline, serta PDF/Excel native belum ditambahkan. Export CSV tersedia sebagai format spreadsheet sederhana.

## Catatan data
Daftar siswa dan kelas pada aplikasi ini masih mengikuti data sumber (kelas XI-D, SMAN 1 BOLAANG). Periksa dan koreksi data/NIS/akun awal sebelum digunakan.
