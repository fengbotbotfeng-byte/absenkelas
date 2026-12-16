ABSENMURID — MIGRASI FIREBASE AUTHENTICATION
============================================

Isi paket
- absenmurid/: aplikasi web dengan login username + password melalui Firebase Authentication.
- firestore.rules: aturan akses Firestore berbasis custom claims.
- accounts.json: daftar 34 akun awal (admin, guru, 32 siswa) yang diambil dari roster proyek.
- scripts/provision-users.mjs: skrip server-side untuk membuat akun Auth, custom claims, dan profil Firestore.

PENTING SEBELUM DIPAKAI
1. Paket ini belum terhubung/terdeploy ke project Firebase kamu. File harus dipasang dan skrip provisioning harus dijalankan oleh pemilik project.
2. Jangan Publish Rules sebelum akun diprovisikan. Setelah Rules dipasang, aplikasi lama yang memakai login Firestore tidak akan bisa dipakai lagi.
3. Skrip provisioning menghasilkan password acak baru untuk semua akun dan menulisnya ke generated-credentials.csv. Jalankan sekali saja untuk tahap awal. Menjalankannya ulang akan mengganti password semua akun.
4. generated-credentials.csv dan service-account.json adalah file rahasia. Jangan unggah ke GitHub, hosting, atau kirim ke grup. Bagikan password setiap siswa secara pribadi dan minta segera diganti.
5. Alias email akun berbentuk username@absen-bc0f8.firebaseapp.com. Ini hanya identitas login Firebase, bukan kotak email sungguhan; reset password lewat email tidak tersedia. Admin harus mengatur ulang password melalui proses admin tepercaya.
6. Perubahan password dari menu Pengaturan memerlukan password lama dan minimal 8 karakter.
7. Data absensi lama tidak dihapus oleh skrip provisioning. Dokumen users lama ditimpa dengan profil baru tanpa salt/passwordHash. Buat backup Firestore sebelum menjalankan.

LANGKAH PEMASANGAN (KOMPUTER/LAPTOP)
A. Pastikan Firebase Authentication > Sign-in method > Email/Password Enabled.
B. Di Firebase Console > Project settings > Service accounts, buat/gunakan private key Admin SDK. Simpan file JSON sebagai service-account.json di folder project hasil ekstrak. Jangan pernah masukkan file ini ke folder hosting publik.
C. Pastikan Node.js 20+ terpasang. Buka terminal di folder project (folder yang berisi package.json), lalu jalankan:
   npm install
   npm run provision
D. Skrip membuat 34 akun Firebase Authentication dan profil Firestore. Simpan generated-credentials.csv secara aman dan distribusikan password secara privat. Minta setiap pengguna mengganti password awal.
E. Firebase Console > Firestore Database > Rules. Ganti isi Rules dengan file firestore.rules, lalu Publish. Aturan ini memberi akses baca profil sendiri; admin/guru membaca data siswa dan absensi kelas; siswa hanya membaca absensi dengan NIS pada custom claims miliknya; perubahan absensi hanya admin/guru.
F. Deploy folder absenmurid ke hosting web yang memakai HTTPS. Buka index.html melalui hosting, bukan file://.

CATATAN TEKNIS
- Login username dipetakan ke alias email Firebase dengan domain project. Profil dan role dibaca dari users/{username}.
- Role, username, NIS, dan kelas juga ditetapkan sebagai Firebase Auth custom claims oleh Admin SDK. Browser tidak bisa mengubahnya.
- Koleksi users hanya bisa dibaca sesuai identitas; penulisan profil ditolak dari client. Perubahan profil/role harus melalui Admin SDK.
- Firestore Rules tidak bisa dipasang otomatis dari ZIP; pemilik project harus mem-publish file rules.
- Jika aplikasi meminta indeks Firestore, ikuti tautan error Firebase untuk membuat indeks yang diperlukan.
- Uji dahulu dengan akun percobaan. Jangan masukkan data pribadi siswa sungguhan sebelum semua tes role dan akses selesai.

TES MINIMUM SETELAH DEPLOY
1. Siswa A login dan hanya melihat riwayat absensi dengan NIS miliknya.
2. Siswa A tidak bisa membaca dokumen absensi siswa B dengan query langsung.
3. Siswa tidak bisa menulis/mengubah absensi, profil users, daftar siswa, atau log.
4. Guru dapat membaca daftar siswa dan menyimpan absensi kelas XI-D.
5. Admin dapat membaca log aktivitas dan mengelola fungsi yang tersedia.
6. Logout mengakhiri sesi Firebase; refresh halaman tidak menghidupkan sesi buatan dari localStorage.

Paket ini menyediakan migrasi teknis, tetapi belum merupakan audit keamanan independen. Uji aturan melalui Rules Playground/Emulator sebelum penggunaan nyata.
