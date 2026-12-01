# 💰 Saku-in – Personal Finance Management

## 1. Project Overview

Saku-in merupakan aplikasi pengelolaan keuangan pribadi berbasis web yang dirancang untuk membantu pengguna mencatat pemasukan dan pengeluaran, mengatur anggaran, serta memantau kondisi keuangan secara lebih terstruktur.

Aplikasi ini mengusung konsep desain modern dengan gaya *Glassmorphism*, tema Dark Blue, dan antarmuka yang minimalis serta mudah digunakan.

**Tagline:** Manage Your Money, Build Your Future.

## 2. Features

| Menu | Deskripsi |
|---|---|
| Login | Halaman masuk ke aplikasi dengan validasi email dan password. |
| Dashboard | Menampilkan ringkasan informasi keuangan pengguna. |
| Analytics & Reports | Menampilkan analisis dan laporan keuangan secara visual. |
| Transactions | Halaman pencatatan pemasukan dan pengeluaran. |
| Budget & Goals | Mengatur anggaran dan target keuangan. |
| Settings | Menyediakan pengaturan aplikasi. |
| Profile | Menampilkan informasi profil pengguna. |
| Logout | Keluar dari aplikasi dan kembali ke halaman login. |

## 3. User Flow

Alur penggunaan aplikasi dimulai dari halaman login. Setelah berhasil masuk, pengguna diarahkan ke dashboard dan dapat mengakses berbagai menu yang tersedia.

```mermaid
flowchart TD
    A([Start]) --> B[Login]
    B --> C{Validasi Login}
    C -->|Berhasil| D[Dashboard]
    C -->|Gagal| B
    D --> E[Analytics & Reports]
    D --> F[Transactions]
    D --> G[Budget & Goals]
    D --> H[Settings]
    D --> I[Profile]
    E --> D
    F --> D
    G --> D
    H --> D
    I --> D
    D --> J[Logout]
    J --> B
```

## 4. Wireframe & UI Design

Perancangan antarmuka Saku-in dilakukan menggunakan Google Stitch untuk menentukan tata letak, navigasi, dan pengalaman pengguna pada setiap halaman aplikasi.

Halaman yang dirancang meliputi:

- Login Page
- Dashboard
- Analytics & Reports
- Transactions
- Budget & Goals
- Settings
- Profile

## 5. Design System

Design System Saku-in dibuat menggunakan Figma sebagai pedoman visual agar seluruh halaman memiliki tampilan yang konsisten.

### 5.1 Color Palette

Saku-in menggunakan kombinasi warna Dark Blue dan Royal Blue untuk menciptakan tampilan modern, profesional, dan nyaman dilihat.

| Color | Hex Code | Usage |
|---|---|---|
| Primary | `#2563EB` | Tombol utama, CTA, dan elemen aktif |
| Secondary | `#1E3A8A` | Warna pendukung dan aksen visual |
| Background | `#0B1533` | Latar belakang utama |
| Surface | `#17233D` | Card, panel, dan container |
| Input | `#2D3D58` | Kolom input dan form |
| Text Primary | `#E9F1FF` | Judul dan teks utama |
| Text Secondary | `#A8B6D0` | Deskripsi dan teks pendukung |
| Success | `#22C55E` | Indikator pemasukan dan status berhasil |
| Danger | `#EF4444` | Indikator pengeluaran dan status gagal |
| Warning | `#F59E0B` | Peringatan anggaran |
| Info | `#38BDF8` | Informasi tambahan |

### 5.2 Gradient

Menggunakan kombinasi warna biru untuk memberikan kesan visual yang lebih dinamis.

- Gradient Start: `#2563EB`
- Gradient End: `#1E3A8A`

### 5.3 Typography

- Font Family: Plus Jakarta Sans
- Heading: Bold (700)
- Subheading: SemiBold (600)
- Body: Regular (400)
- Button: SemiBold (600)

### 5.4 Design Style

| Elemen | Deskripsi |
|---|---|
| Design Concept | Modern Dark UI |
| Visual Style | Glassmorphism |
| Primary Theme | Dark Blue |
| Accent Color | Royal Blue |
| Card Style | Rounded Corners |
| Button Style | Solid Blue |
| Input Style | Dark Slate |
| Layout | Modern Dashboard |

### 5.5 UI Components

- Buttons
- Input Fields
- Navigation Sidebar
- Cards
- Modal
- Charts
- Form Elements
- Navigation Menu

**Figma Design:**

https://www.figma.com/design/rFLYqwlyj713hIJTHcBK6N/Saku-in?node-id=0-1&t=lpj7tYa4nfMJ5Yy2-1

## 6. Technologies Used

Teknologi yang digunakan dalam pengembangan aplikasi Saku-in:

- HTML5 – Membuat struktur halaman web.
- CSS3 – Mengatur tampilan, layout, dan responsivitas.
- JavaScript – Menambahkan interaktivitas pada aplikasi.

## 7. Interactive Features

Interaktivitas aplikasi dikembangkan menggunakan JavaScript, meliputi:

- Validasi input pada halaman login.
- Navigasi antarhalaman.
- Interaksi komponen aplikasi.
- Pengelolaan tampilan menu dan navigasi.
- Visualisasi data keuangan.

## 8. Responsive Design

Saku-in dirancang agar dapat digunakan melalui berbagai ukuran layar, baik desktop maupun perangkat mobile.

Penyesuaian tampilan meliputi:

- Responsive layout.
- Penyesuaian ukuran komponen.
- Navigasi yang menyesuaikan ukuran layar.
- Pengaturan grid dan card.

## 9. Project Structure

```text
saku-in/
│
├── login.html
├── dashboard.html
├── analytics.html
├── transactions.html
├── budget.html
├── settings.html
├── profile.html
│
├── css/
│   └── style.css
│
├── js/
│   └── script.js
│
├── assets/
│   └── images/
│
└── README.md
```

*Catatan: Struktur folder di atas merupakan gambaran umum dan perlu disesuaikan dengan struktur project sebenarnya.*

## 10. Installation & Usage

1. Clone repository:

   ```bash
   git clone https://github.com/username/saku-in.git
   ```

2. Masuk ke direktori project:

   ```bash
   cd saku-in
   ```

3. Buka project menggunakan Visual Studio Code.

4. Jalankan file `login.html` melalui browser atau menggunakan ekstensi Live Server.

## 11. Live Demo

Aplikasi Saku-in dapat diakses melalui tautan berikut:

- **Live Website:** https://saku-in.site.je/saku-in/login.html
- **Figma Design:** https://www.figma.com/design/rFLYqwlyj713hIJTHcBK6N/Saku-in?node-id=0-1&t=lpj7tYa4nfMJ5Yy2-1

## 12. Development Status

Saku-in merupakan project pengembangan aplikasi web untuk pengelolaan keuangan pribadi.

Pengembangan aplikasi menggunakan HTML, CSS, dan JavaScript dengan fokus pada tampilan antarmuka, pengalaman pengguna, dan interaktivitas aplikasi.

Saat ini, aplikasi masih berfokus pada pengembangan frontend dan belum terintegrasi dengan database.

## 13. Developer

Developed as part of a college project.

---
