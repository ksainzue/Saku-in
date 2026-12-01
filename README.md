# Saku-in — Aplikasi Manajemen Keuangan Pribadi

**Atur Uangmu, Atur Masa Depanmu.**

Saku-in adalah aplikasi web modern untuk pelacakan keuangan pribadi (*personal finance tracking*) dengan antarmuka bertema *glassmorphism*. Aplikasi ini telah dilengkapi dengan integrasi **Fullstack**: Frontend modern (HTML5, CSS3, Vanilla JS) dan Backend **PHP REST API + Database MySQL** via XAMPP.

---

## 🚀 Panduan Lengkap Menjalankan Aplikasi

Ikuti langkah-langkah di bawah ini untuk menjalankan aplikasi secara penuh dari awal:

### 1. Nyalakan Server XAMPP
1. Buka aplikasi **XAMPP Control Panel** di komputer Anda.
2. Klik tombol **Start** pada dua modul berikut:
   - **Apache** (Server Web & PHP)
   - **MySQL** (Server Database)
3. Pastikan indikator kedua modul telah berwarna **hijau**.

### 2. Siapkan Database MySQL di phpMyAdmin
1. Buka browser dan kunjungi:
   ```text
   http://localhost/phpmyadmin
   ```
2. Pastikan database **`sakuin_db`** sudah ada di panel sebelah kiri.
3. *Jika belum ada*, Anda bisa membuatnya dan meng-import skema:
   - Klik tab **SQL** di phpMyAdmin.
   - Buka file `database.sql` di root project, copy seluruh isinya, lalu paste ke kotak SQL di phpMyAdmin.
   - Klik tombol **Go / Kirim**.
   - Database `sakuin_db` akan otomatis terbentuk dengan 7 tabel: `users`, `transactions`, `budgets`, `goals`, `notifications`, `password_resets`, dan `user_settings`.

### 3. Buka Website di Browser
Buka browser (Google Chrome, Edge, Firefox, dll.) lalu akses URL:
```text
http://localhost/Puan/saku-in/
```

### 4. Masuk ke Akun (Login / Demo / Register)
- **Akun Demo (Paling Cepat)**:
  - Klik tombol **"Use Demo"** di halaman login, atau login manual dengan:
    - **Email**: `demo@sakuin.id`
    - **Password**: `demo1234`
- **Daftar Akun Baru**:
  - Klik link **Create Account**, isi Nama, Email, dan Password, lalu klik Submit.

### 5. Menggunakan Fitur-Fitur Aplikasi
- **Dashboard (`pages/dashboard.html`)**: Pantau total saldo bersih (*Net Balance*), ringkasan pemasukan & pengeluaran, grafik arus kas, pemakaian budget, dan progres target tabungan.
- **Transactions (`pages/transactions.html`)**: Tambah transaksi baru (**+ Add Transaction**), edit, hapus, filter, dan cari transaksi. Setiap perubahan data **otomatis tersinkronisasi real-time ke tabel `transactions` di MySQL**.
- **Analytics & Reports (`pages/analytics.html`)**: Analisis mendalam per kategori, perbandingan bulan ke bulan, dan fitur cetak laporan keuangan.
- **Budget & Goals (`pages/budget-goals.html`)**: Atur batas anggaran bulanan per kategori dan buat target tujuan tabungan masa depan.
- **Settings & Profile (`pages/settings.html` & `pages/profile.html`)**: Personalisasi profil, ubah tema (*Dark / Light Mode*), ganti mata uang, atau reset data demo.

### 6. Mematikan Aplikasi
1. Klik tombol **Logout** pada menu di pojok kiri bawah website.
2. Tutup tab browser.
3. Buka **XAMPP Control Panel**, lalu klik tombol **Stop** pada modul **Apache** dan **MySQL**.

---

## 📁 Struktur Folder Project

```text
Puan/
├── README.md                 # Dokumentasi panduan lengkap aplikasi
├── database.sql              # Skema master database MySQL (sakuin_db)
├── api/                      # Backend REST API (PHP)
│   ├── config.php            # Konfigurasi database MySQL, session, & helper
│   ├── auth.php              # Endpoint autentikasi (login, register, demo, logout)
│   └── api.php               # Endpoint REST API (transaksi, budget, goals, sync)
├── js/
│   └── backend-bridge.js     # Script penghubung frontend ke PHP API
└── saku-in/                  # Frontend Web App
    ├── index.html            # Entry point (auto redirect ke Dashboard / Login)
    ├── login.html            # Halaman Login
    ├── register.html         # Halaman Registrasi Akun
    ├── forgot-password.html  # Halaman Lupa Password
    ├── README.md             # Dokumentasi frontend Saku-in
    ├── pages/                # Halaman aplikasi terproteksi
    │   ├── dashboard.html
    │   ├── transactions.html
    │   ├── analytics.html
    │   ├── budget-goals.html
    │   ├── profile.html
    │   └── settings.html
    ├── css/                  # File styling (style.css, auth.css, responsive.css)
    ├── js/                   # Logika UI, storage, kalkulasi keuangan, bridge
    │   └── backend-bridge.js # Script sinkronisasi real-time ke MySQL
    └── assets/               # Aset statis & logo
```

---

## ⚙️ Persyaratan Sistem

- **XAMPP** (dengan PHP >= 8.0 dan MySQL / MariaDB)
- **Web Browser Modern** (Google Chrome, Microsoft Edge, Mozilla Firefox)
- **Koneksi Internet** (Dibutuhkan saat pertama kali membuka halaman untuk memuat CDN *Chart.js*, *Lucide Icons*, dan font *Plus Jakarta Sans*).
