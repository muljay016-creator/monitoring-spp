Monitoring SPP Santri

Aplikasi web Monitoring SPP Santri yang modern, responsif (mobile & desktop), dan modular menggunakan HTML5, Tailwind CSS, JavaScript ES Modules, Firebase Authentication, dan Cloud Firestore.

Dirancang agar mudah di-deploy secara langsung ke GitHub Pages, VPS (Nginx/Apache/Caddy), Netlify, maupun Firebase Hosting tanpa memerlukan proses build Node.js.

Struktur Proyek
text
monitoring-spp-santri/
├── index.html              # Antarmuka utama, modal pembayaran, WA, dan Print Preview
├── css/
│   └── styles.css          # Font Inter, scrollbar, dan @media print in-app
├── js/
│   ├── firebase-config.js  # Konfigurasi API Key Firebase (mudah diganti)
│   ├── utils.js            # Format Rupiah, tanggal, kwitansi otomatis, normalisasi WA
│   ├── auth.js             # Firebase Auth & RBAC (Admin/Bendahara vs Staff)
│   ├── db.js               # Operasi Firestore, transaksi atomik, status otomatis, seed data
│   ├── wa.js               # Template pesan dinamis WhatsApp & tautan wa.me
│   ├── print.js            # Preview & Cetak langsung di dalam aplikasi (tanpa window.open)
│   └── app.js              # Controller utama & state aplikasi
├── firestore.rules         # Aturan keamanan Firestore berbasis role
└── README.md

Cara Konfigurasi Firebase
Buka Firebase Console dan buat project baru (atau gunakan project yang sudah ada).
Aktifkan Authentication -> Sign-in method -> Email/Password.
Buat minimal 1 user pertama di Authentication -> Users (misalnya bendahara@pesantren.id).
Aktifkan Cloud Firestore (pilih lokasi region terdekat, mis. asia-southeast2 Jakarta).
Salin aturan keamanan dari file firestore.rules ke tab Firestore Database -> Rules, lalu Publish.
Buka Project Settings -> Your Apps -> Web App (</>), salin firebaseConfig, lalu tempelkan ke js/firebase-config.js.
Jalankan aplikasi via web server statis (misalnya npx serve . atau VS Code Live Server).
Login menggunakan user pertama yang sudah dibuat — akun tersebut otomatis terdaftar sebagai Admin / Bendahara pertama di koleksi users.
Masuk ke menu Pengaturan & Seed Data, lalu klik "Isi Data Dummy" untuk langsung mencoba alur pembayaran, pengingat WA, dan cetak kwitansi/laporan PDF.
Hak Akses (Role-Based Access Control)
Admin / Bendahara (admin): Akses penuh (kelola data master santri, buat tagihan bulanan massal, ubah nominal dasar & pengaturan lembaga, catat & edit pembayaran, kelola akun staff, kirim WA, cetak kwitansi & laporan).
Staff Administrasi (staff): Akses operasional (lihat dashboard & tagihan, catat pembayaran SPP, kirim pengingat WA & tandai status terkirim, cetak kwitansi & rekap laporan), tanpa akses hapus/edit data master santri maupun ubah nominal dasar.
Deploy ke Hosting Sendiri

Karena seluruh kode menggunakan HTML5 & ES Modules standar, Anda cukup mengunggah folder proyek ini ke:

GitHub Pages: Push ke repository lalu aktifkan Pages dari branch main folder root.
VPS / Nginx: Arahkan root virtual host ke folder proyek ini (pastikan mengakses via http:// atau https://, bukan file://, karena ES Modules membutuhkan protokol HTTP/HTTPS).
