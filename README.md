<p align="center">
  <img src="public/veloledger-logo.png" alt="VeloLedger Logo" width="96" />
</p>

<h1 align="center">VeloLedger v1.1.0</h1>

<p align="center">
  <strong>Aplikasi Akuntansi Offline-First Berbasis Rust, Tauri v2 & SQLite</strong><br/>
  Cepat, aman, presisi akuntansi penuh (<em>zero floating-point</em>), dan tersedia untuk <strong>Windows, macOS, Linux, Android & iOS</strong>.
</p>

<p align="center">
  <a href="https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_android-arm64.apk">
    <img src="https://img.shields.io/badge/Unduh_Android-.apk_(arm64)-10B981?style=for-the-badge&logo=android" alt="Download Android APK" />
  </a>
  <a href="https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_ios-arm64-unsigned.ipa">
    <img src="https://img.shields.io/badge/Unduh_iOS-.ipa_(arm64)-0F172A?style=for-the-badge&logo=apple" alt="Download iOS IPA" />
  </a>
  <a href="https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_x64-setup.exe">
    <img src="https://img.shields.io/badge/Unduh_Windows-.exe_(NSIS)-059669?style=for-the-badge&logo=windows" alt="Download Windows" />
  </a>
  <a href="https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_aarch64.dmg">
    <img src="https://img.shields.io/badge/Unduh_macOS-Apple_Silicon_.dmg-0F172A?style=for-the-badge&logo=apple" alt="Download macOS Apple Silicon" />
  </a>
  <a href="https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_x64.dmg">
    <img src="https://img.shields.io/badge/Unduh_macOS-Intel_.dmg-334155?style=for-the-badge&logo=apple" alt="Download macOS Intel" />
  </a>
  <a href="https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_amd64.deb">
    <img src="https://img.shields.io/badge/Unduh_Linux-.deb-D97706?style=for-the-badge&logo=ubuntu" alt="Download Linux DEB" />
  </a>
  <a href="https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_amd64.AppImage">
    <img src="https://img.shields.io/badge/Unduh_Linux-.AppImage-B45309?style=for-the-badge&logo=linux" alt="Download Linux AppImage" />
  </a>
</p>

---

## Unduh Langsung Installer VeloLedger v1.1.0 (Desktop & Mobile)

Klik langsung file installer sesuai sistem operasi Anda di bawah ini — **100% langsung unduh tanpa perlu login** (seluruh file rilis juga tersedia di **[GitHub Releases v1.1.0](https://github.com/RDN-DevAPP/VeloLedger/releases/tag/v1.1.0)**):

| Sistem Operasi | Arsitektur | File Installer (Klik untuk Unduh Langsung) | Panduan Instalasi |
| :--- | :--- | :--- | :--- |
| **Android** (HP / Tablet) | `arm64-v8a` | [**`VeloLedger_1.1.0_android-arm64.apk`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_android-arm64.apk) *(Signed — Siap Install)* | [Cara Instal Android](#android-hp--tablet--apk) |
| **iOS** (iPhone / iPad) | `arm64` | [**`VeloLedger_1.1.0_ios-arm64-unsigned.ipa`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_ios-arm64-unsigned.ipa) *(Unsigned — Sideload)* | [Cara Instal iOS](#ios-iphone--ipad--ipa) |
| **Windows 10 / 11** | x64 (64-bit) | [**`VeloLedger_1.1.0_x64-setup.exe`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_x64-setup.exe) *(NSIS — Direkomendasikan)* | [Cara Instal Windows](#windows-10--11--64-bit) |
| **Windows 10 / 11** | x64 (64-bit) | [**`VeloLedger_1.1.0_x64_en-US.msi`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_x64_en-US.msi) *(MSI — Kantor/IT)* | [Cara Instal Windows](#windows-10--11--64-bit) |
| **macOS** (M1/M2/M3/M4) | Apple Silicon (`aarch64`) | [**`VeloLedger_1.1.0_aarch64.dmg`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_aarch64.dmg) | [Cara Instal macOS](#macos-apple-silicon--intel) |
| **macOS** (Intel) | Intel (`x64`) | [**`VeloLedger_1.1.0_x64.dmg`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_x64.dmg) | [Cara Instal macOS](#macos-apple-silicon--intel) |
| **Linux** (Ubuntu / Debian / Mint) | x64 (`amd64`) | [**`VeloLedger_1.1.0_amd64.deb`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_amd64.deb) | [Cara Instal Linux](#linux-ubuntudebian-fedorarhel-appimage) |
| **Linux** (Fedora / RHEL / openSUSE) | x64 (`x86_64`) | [**`VeloLedger-1.1.0-1.x86_64.rpm`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger-1.1.0-1.x86_64.rpm) | [Cara Instal Linux](#linux-ubuntudebian-fedorarhel-appimage) |
| **Linux** (Semua Distro) | x64 (`amd64`) | [**`VeloLedger_1.1.0_amd64.AppImage`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_amd64.AppImage) | [Cara Instal Linux](#linux-ubuntudebian-fedorarhel-appimage) |

> Panduan instalasi mendalam, pemecahan masalah (*troubleshooting*), migrasi database, dan cara *uninstall* tersedia di **[`docs/PANDUAN_INSTALASI_SEMUA_OS.md`](docs/PANDUAN_INSTALASI_SEMUA_OS.md)**.

---

## Daftar Isi

- [Unduh Langsung Installer VeloLedger v1.1.0 (Desktop & Mobile)](#unduh-langsung-installer-veloledger-v110-desktop--mobile)
- [Fitur Utama](#fitur-utama)
- [Panduan Instalasi per Sistem Operasi](#panduan-instalasi-per-sistem-operasi)
  - [Android (HP / Tablet — `.apk`)](#android-hp--tablet--apk)
  - [iOS (iPhone / iPad — `.ipa`)](#ios-iphone--ipad--ipa)
  - [Windows (10 / 11 — 64-bit)](#windows-10--11--64-bit)
  - [macOS (Apple Silicon & Intel)](#macos-apple-silicon--intel)
  - [Linux (Ubuntu/Debian, Fedora/RHEL, AppImage)](#linux-ubuntudebian-fedorarhel-appimage)
- [Panduan Memulai Cepat (First-Run)](#panduan-memulai-cepat-first-run)
- [Lokasi Database Lokal & Backup](#lokasi-database-lokal--backup)
- [Pintasan Keyboard](#pintasan-keyboard)
- [Dokumentasi Lengkap](#dokumentasi-lengkap)
- [Build dari Source (Developer)](#build-dari-source-developer)
- [Hak Cipta](#hak-cipta)

---

## Fitur Utama

- **Mesin Jurnal Berpasangan Atomik (`i64` Minor Units):** Seluruh perhitungan keuangan menggunakan integer 64-bit tanpa *floating-point*, menjamin keseimbangan mutlak (`Total Debit == Total Credit`) pada Jurnal Umum, Saldo Awal, Kas & Bank, Penjualan, Pembelian, dan Multi-Mata Uang.
- **Persediaan Perpetual & HPP Rata-Rata Bergerak:** Posting otomatis HPP (*Cost of Goods Sold*), PPN Keluaran/Masukan, Penyesuaian Stok, dan Stok Opname.
- **Laporan Keuangan Standar PSAK/MYOB & Ekspor:** Neraca Saldo, Laba Rugi, Neraca, Arus Kas, Buku Besar, Umur Piutang/Hutang, Valuasi Stok, Analisis Bisnis, dan *Company Data Auditor* — lengkap dengan ekspor **Excel (`.xlsx`)**, **CSV**, dan **Cetak/PDF**.
- **Keamanan & Kontrol Akses (RBAC):** Autentikasi lokal Argon2id dengan peran `Admin`, `Accountant`, `Cashier`, dan `Viewer`, *Audit Trail* terenkripsi lokal, *Period Lock*, Tutup Buku Akhir Tahun (*Year-End Closing*), serta *Online Backup & Restore* (`.vlb`).
- **Antarmuka Guided Bento-Grid Dwibahasa (`ID | EN`):** Mendukung Mode Terang & Gelap, pencarian cepat (`Ctrl+K`), dan 100% bekerja tanpa internet (*offline-first*).

---

## Panduan Instalasi per Sistem Operasi

### Android (HP / Tablet — `.apk`)

**Persyaratan:** Android 8.0 (Oreo) atau lebih baru, arsitektur `arm64-v8a` (hampir semua HP Android modern).

1. Unduh langsung APK **siap install (sudah ditandatangani & di-align, tanpa login)**:
   - [**`VeloLedger_1.1.0_android-arm64.apk`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_android-arm64.apk)
2. Ketuk file **`VeloLedger_1.1.0_android-arm64.apk`** langsung dari notifikasi Download atau File Manager di HP Android Anda.
3. Jika muncul peringatan **"Untuk keamanan Anda, ponsel tidak diizinkan menginstal aplikasi tidak dikenal"**:
   - Ketuk **Setelan / Settings**.
   - Aktifkan **Izinkan dari sumber ini / Allow from this source** untuk aplikasi Browser atau File Manager yang Anda gunakan.
4. Kembali, ketuk **Instal / Install**, dan jika muncul peringatan **Google Play Protect** (*aplikasi belum dikenal*), pilih **Detail lainnya → Tetap instal / Install anyway**.
5. Buka **VeloLedger** dari layar utama. Antarmuka otomatis menggunakan **Navigasi Bawah 5 Tab** (`Home`, `Transaksi`, `+`, `Laporan`, `Menu`) dengan dukungan *safe-area* layar berponi dan *dark mode*.

> **Tips Backup & Ekspor di Android:** Gunakan menu **Pengaturan → Backup & Restore → Quick Snapshot** (*In-App Backup Vault*) untuk menyimpan cadangan `.vlb` aman di dalam sandbox aplikasi. Ekspor CSV otomatis memunculkan menu **Share Sheet** Android (WhatsApp, Google Drive, Email, dll.).

---

### iOS (iPhone / iPad — `.ipa`)

**Persyaratan:** iOS 14+ atau iPadOS 14+.

1. Unduh langsung file `.ipa` unsigned (tanpa login):
   - [**`VeloLedger_1.1.0_ios-arm64-unsigned.ipa`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_ios-arm64-unsigned.ipa)
2. Karena Apple mewajibkan tanda tangan kode untuk setiap aplikasi iOS, pasang file `.ipa` menggunakan salah satu cara berikut:
   - **Sideloadly (Windows / macOS — paling mudah):** Buka Sideloadly → hubungkan iPhone via kabel USB → seret `VeloLedger_1.1.0_ios-arm64-unsigned.ipa` → masukkan Apple ID Anda → klik **Start**.
   - **AltStore (Windows / macOS):** Buka AltStore di iPhone → tab **My Apps** → ketuk **`+`** → pilih `VeloLedger_1.1.0_ios-arm64-unsigned.ipa`.
   - **TrollStore (iOS kompatibel):** Langsung buka file `.ipa` → **Open in TrollStore → Install** (permanen).
   - **Build langsung via Xcode (macOS Developer):** Lihat langkah di **[`docs/MOBILE_BUILD.md`](docs/MOBILE_BUILD.md)**.
3. Setelah terpasang (khusus Sideloadly/AltStore dengan Apple ID gratis), buka **Settings → General → VPN & Device Management** → ketuk email Apple ID Anda → **Trust**, lalu jalankan **VeloLedger**.

---

### Windows (10 / 11 — 64-bit)

**Persyaratan:** Windows 10 (1809+) atau Windows 11 64-bit, RAM minimal 4 GB, dan **Microsoft Edge WebView2 Runtime** (sudah terpasang otomatis di Windows 11 dan Windows 10 terbaru).

1. Unduh installer langsung:
   - [**VeloLedger_1.1.0_x64-setup.exe**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_x64-setup.exe) *(NSIS — direkomendasikan)*
   - [**VeloLedger_1.1.0_x64_en-US.msi**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_x64_en-US.msi) *(MSI)*
2. Klik dua kali file installer untuk menjalankan wizard instalasi.
3. Jika muncul peringatan **Windows Defender SmartScreen** (*"Windows protected your PC"*):
   - Klik **More info** (*Informasi selengkapnya*).
   - Klik **Run anyway** (*Tetap jalankan*).
4. Ikuti petunjuk hingga selesai, lalu buka **VeloLedger** dari Start Menu atau ikon Desktop.

---

### macOS (Apple Silicon & Intel)

**Persyaratan:** macOS 12 (Monterey) atau lebih baru.

1. Unduh installer sesuai prosesor Mac Anda (cek di menu Apple ** → About This Mac**):
   - Chip **Apple M1/M2/M3/M4** → [**VeloLedger_1.1.0_aarch64.dmg**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_aarch64.dmg)
   - Prosesor **Intel** → [**VeloLedger_1.1.0_x64.dmg**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_x64.dmg)
2. Buka file `.dmg`, lalu seret (*drag & drop*) ikon **VeloLedger.app** ke folder **Applications**.
3. Saat pertama kali dibuka, jika macOS menampilkan pesan *"VeloLedger cannot be opened because the developer cannot be verified"* atau *"damaged"*:
   - **Cara 1 (System Settings):** Buka **System Settings → Privacy & Security**, gulir ke bawah, lalu klik **Open Anyway** pada pesan VeloLedger.
   - **Cara 2 (Terminal — paling cepat):** Jalankan perintah berikut sekali saja:
     ```bash
     xattr -cr /Applications/VeloLedger.app
     ```
4. Buka kembali **VeloLedger** dari Launchpad atau folder Applications.

---

### Linux (Ubuntu/Debian, Fedora/RHEL, AppImage)

**Persyaratan:** Distro Linux 64-bit dengan `webkit2gtk-4.1` dan `libgtk-3`.

#### A. Ubuntu / Debian / Linux Mint (`.deb`)
Unduh langsung: [**VeloLedger_1.1.0_amd64.deb**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_amd64.deb)
```bash
sudo apt update
sudo apt install ./VeloLedger_1.1.0_amd64.deb
```
Jalankan melalui menu aplikasi atau ketik `veloledger` di terminal.

#### B. Fedora / RHEL / Rocky / AlmaLinux (`.rpm`)
Unduh langsung: [**VeloLedger-1.1.0-1.x86_64.rpm**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger-1.1.0-1.x86_64.rpm)
```bash
sudo dnf install ./VeloLedger-1.1.0-1.x86_64.rpm
```

#### C. Semua Distro Linux (`.AppImage` — Portabel)
Unduh langsung: [**VeloLedger_1.1.0_amd64.AppImage**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.0/VeloLedger_1.1.0_amd64.AppImage)
```bash
chmod +x VeloLedger_1.1.0_amd64.AppImage
./VeloLedger_1.1.0_amd64.AppImage
```
> **Catatan Ubuntu 22.04 / 24.04 untuk AppImage:** Jika AppImage gagal dijalankan karena FUSE, jalankan `./VeloLedger_1.1.0_amd64.AppImage --appimage-extract-and-run` atau pasang `sudo apt install libfuse2` (`libfuse2t64` di Ubuntu 24.04).

---

## Panduan Memulai Cepat (First-Run)

1. **Login Awal:** Masuk menggunakan akun administrator yang disiapkan pada instalasi pertama, lalu **segera ganti kata sandi** saat diminta oleh layar keamanan VeloLedger.
2. **Setup Awal Perusahaan:** Lengkapi *Company Setup Wizard* (Nama Perusahaan, NPWP, Tahun Buku, Periode Akuntansi 12/13 bulan, dan Template Daftar Akun Indonesia).
3. **Saldo Awal & Akun Terhubung:** Isi saldo awal di **Akun & Jurnal → Saldo Awal** hingga selisih `Rp 0,00`, lalu periksa **Pengaturan → Kode Pajak & Akun Terhubung**.
4. **Pilih Bahasa & Tema:** Gunakan tombol **`ID | EN`** dan ikon **Mode Terang/Gelap** di bilah atas sesuai preferensi Anda.
5. **Mulai Bertransaksi:** Gunakan **Pusat Kendali** (*Command Centre*) untuk mengakses alur Penjualan, Pembelian, Kas & Bank, Persediaan, hingga Laporan Keuangan.

---

## Lokasi Database Lokal & Backup

VeloLedger menyimpan seluruh data pembukuan 100% lokal di komputer Anda dalam satu file SQLite (`veloledger.sqlite`):

| Sistem Operasi | Lokasi Database (`veloledger.sqlite`) |
| :--- | :--- |
| **Windows** | `%APPDATA%\com.veloledger.app\veloledger.sqlite` |
| **macOS** | `~/Library/Application Support/com.rdndevapp.veloledger/veloledger.sqlite` |
| **Linux** | `~/.local/share/com.veloledger.app/veloledger.sqlite` |
| **Android** | `/data/user/0/com.veloledger.app/files/veloledger.sqlite` *(sandbox aplikasi)* |
| **iOS** | `<App Sandbox>/Library/Application Support/com.rdndevapp.veloledger/veloledger.sqlite` |

> **Rekomendasi Backup:** Lakukan pencadangan berkala langsung dari dalam aplikasi melalui menu **Pengaturan → Backup & Restore** untuk menghasilkan arsip terverifikasi `.vlb` (bisa dipindahkan antar-komputer Windows, macOS, maupun Linux!).

---

## Pintasan Keyboard

| Pintasan (Windows / Linux) | Pintasan (macOS) | Fungsi |
| :--- | :--- | :--- |
| `Ctrl + K` | `Cmd + K` | Command Palette / Pencarian Cepat |
| `Ctrl + Shift + F` | `Cmd + Shift + F` | Cari Transaksi Global |
| `Ctrl + J` | `Cmd + J` | Catat Jurnal Umum Baru |
| `Ctrl + I` | `Cmd + I` | Buat Faktur Penjualan Baru |
| `Ctrl + B` | `Cmd + B` | Catat Tagihan Pembelian Baru |
| `Ctrl + R` | `Cmd + R` | Buka Modul Laporan Keuangan |
| `?` | `?` | Tampilkan Daftar Pintasan Keyboard |
| `Esc` | `Esc` | Tutup Modal / Dialog Aktif |

---

## Dokumentasi Lengkap

- **Panduan Build & Instalasi Mobile (Android & iOS):** [`docs/MOBILE_BUILD.md`](docs/MOBILE_BUILD.md)
- **Panduan Instalasi & Troubleshooting Semua OS:** [`docs/PANDUAN_INSTALASI_SEMUA_OS.md`](docs/PANDUAN_INSTALASI_SEMUA_OS.md)
- **Buku Panduan Pengguna Lengkap (PDF):** [`docs/PANDUAN_PENGGUNA_VELOLEDGER.pdf`](docs/PANDUAN_PENGGUNA_VELOLEDGER.pdf)
- **Buku Panduan Pengguna Lengkap (Markdown):** [`docs/PANDUAN_PENGGUNA_VELOLEDGER.md`](docs/PANDUAN_PENGGUNA_VELOLEDGER.md)

---

## Build dari Source (Developer)

**Prasyarat:** Node.js 20+, Rust stable (`rustup`), dan dependensi native Tauri v2 (Visual Studio C++ Build Tools di Windows, Xcode Command Line Tools di macOS, atau `libwebkit2gtk-4.1-dev libgtk-3-dev libappindicator3-dev librsvg2-dev patchelf` di Ubuntu/Debian).

```bash
# 1. Clone repositori
git clone https://github.com/RDN-DevAPP/VeloLedger.git
cd VeloLedger

# 2. Pasang dependensi frontend
npm ci

# 3. Jalankan mode pengembangan (dev)
npm run tauri dev

# 4. Bangun installer produksi untuk OS saat ini
npm run tauri build
```

Untuk membangun installer seluruh OS (Desktop & Mobile) sekaligus secara otomatis melalui GitHub Actions, dorong tag versi baru (contoh `v1.1.0`) atau jalankan workflow **Release VeloLedger (Windows, macOS, Linux, Android, iOS)** pada tab **Actions**.

---

## Hak Cipta

Copyright © 2026 **RDN-devApp**. All rights reserved.
