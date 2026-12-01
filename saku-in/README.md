# Saku-in

**Atur Uangmu, Atur Masa Depanmu.**

Saku-in adalah aplikasi manajemen keuangan pribadi (finance tracking) berbasis HTML5, CSS3, dan JavaScript murni. Desainnya glassmorphism. Semua data disimpan di `localStorage` browser.

## Cara menjalankan

### Cara 1: Lewat XAMPP (Direkomendasikan - Fullstack PHP + MySQL)
1. Nyalakan modul **Apache** dan **MySQL** di **XAMPP Control Panel**.
2. Pastikan database `sakuin_db` sudah di-import di `http://localhost/phpmyadmin` (menggunakan skrip `../database.sql`).
3. Buka browser dan akses:
   ```text
   http://localhost/Puan/saku-in/
   ```
   *Data transaksi dan akun otomatis tersinkronisasi ke database MySQL.*

### Cara 2: Tanpa Server / Standalone Frontend
1. Langsung buka `index.html` di browser (Chrome, Edge, atau Firefox).
2. Atau jalankan lewat local server:
   ```bash
   cd saku-in
   python -m http.server 5500
   ```
   Lalu buka `http://localhost:5500`.

> Butuh koneksi internet untuk memuat Chart.js, Lucide Icons, dan font Plus Jakarta Sans dari CDN.

### Akun demo
Akun demo dibuat otomatis saat aplikasi pertama kali dibuka:

| Email | Password |
|---|---|
| `demo@sakuin.id` | `demo1234` |

Bisa juga klik **Use Demo** di halaman Login. Akun baru dari halaman Register bisa langsung diisi data demo (ada checkbox-nya, aktif secara default).

## Alur aplikasi

```
Register → Login → Dashboard → Transactions → Analytics & Reports
        → Budget & Goals → Profile → Settings → Logout → Login
```

- Halaman di `pages/` dilindungi oleh `js/boot.js`. Kalau belum login, pengguna diarahkan ke Login.
- Pengguna yang sudah login dan membuka Login atau Register diarahkan ke Dashboard.
- Logout menghapus session lalu memakai `location.replace()`. Event `pageshow` memeriksa session lagi, jadi tombol **Back** di browser tidak bisa membuka Dashboard setelah logout.
- **Remember Me**: kalau dicentang, session disimpan di `localStorage`. Kalau tidak, session ada di `sessionStorage` dan hilang saat tab ditutup.

## Struktur folder

```
saku-in/
├── index.html              # Entry point → redirect ke Dashboard / Login
├── login.html
├── register.html
├── forgot-password.html
├── pages/
│   ├── dashboard.html
│   ├── transactions.html
│   ├── analytics.html
│   ├── budget-goals.html
│   ├── profile.html
│   └── settings.html
├── css/
│   ├── style.css           # Design tokens (light/dark), glass components
│   ├── auth.css            # Halaman Register / Login / Forgot Password
│   └── responsive.css      # Tablet, mobile, dan style cetak (Print Report)
├── js/
│   ├── boot.js             # Tema awal + route guard (dimuat di <head>)
│   ├── utils.js            # Konstanta kategori, format Rupiah, helper tanggal
│   ├── storage.js          # "Database" localStorage, hashing, data demo
│   ├── ui.js               # Toast, modal, confirm, tema, helper Chart.js
│   ├── finance.js          # Engine perhitungan: totals, series, budget, insight, notifikasi
│   ├── auth.js             # Register, login, logout, forgot password
│   ├── layout.js           # Sidebar, topbar, dropdown notifikasi, modal logout
│   ├── transaction-form.js # Modal Add/Edit/Delete transaksi (dipakai di semua halaman)
│   ├── dashboard.js
│   ├── transactions.js
│   ├── analytics.js
│   ├── budget.js
│   ├── goals.js
│   ├── profile.js
│   └── settings.js
└── assets/
    ├── icons/logo.svg
    └── images/
```

## Data flow

Semua halaman membaca data dari satu sumber, yaitu `Store.getData()`. Angka-angkanya dihitung oleh `Finance`. Setiap kali data disimpan, `Store.saveData()` mengirim event `sakuin:data`. Halaman yang terbuka mendengarkan event ini dan langsung me-render ulang tanpa reload.

Contohnya, saat pengguna menambah Expense "Makan Rp500.000":
- Total Expense bertambah, Balance dan Savings berkurang
- Cash flow chart dan donut chart ikut berubah
- Progress budget Food naik, dan bisa memicu notifikasi 70%, 90%, atau 100%
- Recent Transactions, Analytics, dan Insights ikut diperbarui

Event `storage` juga didengarkan, jadi perubahan di satu tab ikut muncul di tab lain.

### Skema localStorage

| Key | Isi |
|---|---|
| `sakuin_users` | `[{ id, name, email, passwordHash, salt, phone, dob, avatar, createdAt }]` |
| `sakuin_session` | `{ userId, email, loginAt, remember }` |
| `sakuin_data_<userId>` | `{ transactions, budgets, goals, notifications, settings }` |
| `sakuin_theme` | `light` / `dark` / `system` |

## Catatan keamanan (penting)

Ini adalah **aplikasi frontend/demo**:

- Password **tidak** disimpan sebagai plain text. Password di-hash dengan SHA-256 dan salt acak per pengguna lewat Web Crypto API.
- Autentikasi berbasis `localStorage`/`sessionStorage` **bukan sistem keamanan untuk production**. Data di browser bisa dibaca dan diubah oleh siapa pun yang memakai perangkat tersebut, atau oleh script di origin yang sama.
- Untuk production, autentikasi harus dilakukan di server: hashing dengan bcrypt atau argon2, cookie HttpOnly atau token, HTTPS, dan rate limiting.
- **Jangan memasukkan data keuangan, nomor rekening, atau password asli.** Semua data demo adalah data dummy.
