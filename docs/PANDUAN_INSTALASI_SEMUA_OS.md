# Panduan Instalasi & Pengoperasian VeloLedger v1.0.0 (Windows, macOS & Linux)

Panduan ini merangkum langkah instalasi, pengaturan izin sistem operasi, migrasi database antar-OS, pemecahan masalah (*troubleshooting*), dan penghapusan (*uninstall*) untuk **VeloLedger v1.0.0** di **Windows**, **macOS**, dan **Linux**.

---

## 1. Spesifikasi Minimum Sistem

| Komponen | Windows | macOS | Linux |
| :--- | :--- | :--- | :--- |
| **Versi OS** | Windows 10 (1809+) / Windows 11 (64-bit) | macOS 12 Monterey atau lebih baru | Ubuntu 22.04+, Debian 12+, Fedora 38+, atau setara (64-bit) |
| **Arsitektur** | `x86_64` (x64) | Apple Silicon (`aarch64`) & Intel (`x86_64`) | `x86_64` (`amd64`) |
| **RAM** | Minimal 4 GB (disarankan 8 GB) | Minimal 4 GB (disarankan 8 GB) | Minimal 4 GB (disarankan 8 GB) |
| **Penyimpanan** | 150 MB ruang kosong + ruang database | 150 MB ruang kosong + ruang database | 150 MB ruang kosong + ruang database |
| **Runtime Web** | Microsoft Edge WebView2 (bawaan Windows 10/11) | WebKit (bawaan macOS) | `webkit2gtk-4.1` & `libgtk-3` |
| **Koneksi Internet** | Tidak diperlukan (100% offline) | Tidak diperlukan (100% offline) | Tidak diperlukan (100% offline) |

---

## 2. Instalasi di Windows (10 / 11)

### Pilihan File Installer (Unduh Langsung)
1. [**`VeloLedger_1.0.0_x64-setup.exe`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger_1.0.0_x64-setup.exe) *(NSIS — Direkomendasikan)*: Cepat, ringan, mendukung instalasi per-pengguna tanpa hak administrator penuh.
2. [**`VeloLedger_1.0.0_x64_en-US.msi`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger_1.0.0_x64_en-US.msi) *(Windows Installer)*: Cocok untuk distribusi perusahaan (*Group Policy* / IT admin).

### Langkah Instalasi
1. Jalankan file installer yang sudah diunduh.
2. Jika muncul jendela **Windows Defender SmartScreen** (*"Windows protected your PC"*):
   - Klik **More info** (*Informasi selengkapnya*).
   - Klik tombol **Run anyway** (*Tetap jalankan*).
3. Pilih folder instalasi (atau gunakan bawaan) lalu klik **Install → Finish**.
4. Jalankan **VeloLedger** melalui Start Menu atau pintasan Desktop.

### Pemecahan Masalah Windows
- **Aplikasi tidak terbuka / layar kosong:** Pastikan **Microsoft Edge WebView2 Runtime** terpasang. Unduh dari situs resmi Microsoft (*Evergreen Bootstrapper*) jika menggunakan Windows 10 versi lama.
- **Uninstall:** Buka **Settings → Apps → Installed Apps → VeloLedger → Uninstall**. Database pembukuan Anda di `%APPDATA%\com.rdndevapp.veloledger\` **tidak dihapus otomatis** agar data akuntansi tetap aman.

---

## 3. Instalasi di macOS (Apple Silicon & Intel)

### Menentukan File yang Tepat (Unduh Langsung)
Klik ikon **** di pojok kiri atas → **About This Mac**:
- Jika tertulis **Chip: Apple M1 / M2 / M3 / M4** → unduh [**`VeloLedger_1.0.0_aarch64.dmg`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger_1.0.0_aarch64.dmg).
- Jika tertulis **Processor: Intel Core ...** → unduh [**`VeloLedger_1.0.0_x64.dmg`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger_1.0.0_x64.dmg).

### Langkah Instalasi
1. Klik dua kali file `.dmg` yang telah diunduh.
2. Seret ikon **VeloLedger.app** ke dalam folder **Applications**.
3. Tutup jendela `.dmg` lalu *Eject* disk virtual VeloLedger di Finder.

### Mengizinkan Aplikasi pada macOS Gatekeeper
Karena rilis komunitas/mandiri belum melalui *Apple Notarization*, saat pertama kali dibuka macOS mungkin menampilkan peringatan keamanan. Gunakan salah satu cara berikut:

- **Opsi A — Melalui System Settings (GUI):**
  1. Coba buka VeloLedger sekali, lalu klik **Done / OK** pada peringatan.
  2. Buka **System Settings → Privacy & Security**.
  3. Gulir ke bagian **Security**, klik **Open Anyway** di samping pesan VeloLedger, lalu masukkan kata sandi Mac Anda.
- **Opsi B — Melalui Terminal (Menghapus atribut karantina):**
  ```bash
  xattr -cr /Applications/VeloLedger.app
  ```
  Setelah itu buka VeloLedger secara normal dari Applications / Launchpad.

### Uninstall macOS
Seret **VeloLedger.app** dari folder **Applications** ke **Trash**. Database pembukuan Anda tetap aman di `~/Library/Application Support/com.rdndevapp.veloledger/`.

---

## 4. Instalasi di Linux

Klik langsung paket yang sesuai dengan distribusi Linux Anda:

### A. Ubuntu / Debian / Linux Mint / Pop!_OS (`.deb`)
Unduh langsung: [**`VeloLedger_1.0.0_amd64.deb`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger_1.0.0_amd64.deb)
```bash
sudo apt update
sudo apt install ./VeloLedger_1.0.0_amd64.deb
```
**Uninstall:**
```bash
sudo apt remove veloledger
```

### B. Fedora / RHEL / Rocky Linux / AlmaLinux / openSUSE (`.rpm`)
Unduh langsung: [**`VeloLedger-1.0.0-1.x86_64.rpm`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger-1.0.0-1.x86_64.rpm)
```bash
sudo dnf install ./VeloLedger-1.0.0-1.x86_64.rpm
```
*(Untuk openSUSE gunakan `sudo zypper install ./VeloLedger-1.0.0-1.x86_64.rpm`)*

**Uninstall:**
```bash
sudo dnf remove veloledger
```

### C. Semua Distribusi Linux — Portabel (`.AppImage`)
Unduh langsung: [**`VeloLedger_1.0.0_amd64.AppImage`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger_1.0.0_amd64.AppImage)
```bash
chmod +x VeloLedger_1.0.0_amd64.AppImage
./VeloLedger_1.0.0_amd64.AppImage
```

### Pemecahan Masalah Linux
- **Error FUSE saat menjalankan AppImage di Ubuntu 22.04/24.04:**
  - Jalankan tanpa FUSE:
    ```bash
    ./VeloLedger_1.0.0_amd64.AppImage --appimage-extract-and-run
    ```
  - Atau pasang library FUSE: `sudo apt install libfuse2` (Ubuntu 22.04) / `sudo apt install libfuse2t64` (Ubuntu 24.04).
- **Layar putih / kendala rendering GPU Wayland/NVIDIA:**
  Jalankan dengan menonaktifkan DMABUF WebKitGTK sementara:
  ```bash
  WEBKIT_DISABLE_DMABUF_RENDERER=1 veloledger
  ```
- **Dependensi WebKitGTK belum terpasang (saat memakai `.deb`/`.rpm` di distro minimal):**
  - Ubuntu/Debian: `sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0`
  - Fedora: `sudo dnf install webkit2gtk4.1 gtk3`

---

## 5. Lokasi Database & Migrasi Data Antar-OS

Format database SQLite (`veloledger.sqlite`) dan file backup (`.vlb`) **100% kompatibel lintas sistem operasi** (Windows ↔ macOS ↔ Linux).

| Sistem Operasi | Lokasi File Database |
| :--- | :--- |
| **Windows** | `C:\Users\<NamaUser>\AppData\Roaming\com.rdndevapp.veloledger\veloledger.sqlite` |
| **macOS** | `/Users/<NamaUser>/Library/Application Support/com.rdndevapp.veloledger/veloledger.sqlite` |
| **Linux** | `/home/<NamaUser>/.local/share/com.rdndevapp.veloledger/veloledger.sqlite` |

### Cara Memindahkan Pembukuan ke Komputer / OS Lain
1. Di komputer lama, masuk sebagai **Admin**, buka **Pengaturan → Backup & Restore → Buat Backup (`.vlb`)**.
2. Salin file `.vlb` ke komputer baru (Windows, macOS, atau Linux).
3. Di komputer baru, buka VeloLedger → **Pengaturan → Backup & Restore → Restore Backup**, lalu pilih file `.vlb` tersebut. Seluruh akun, transaksi, stok, pengguna, dan log audit akan pulih secara utuh.

---

## 6. Referensi Tambahan

- **Panduan Penggunaan Lengkap (Setup, Jurnal, Penjualan, Pembelian, Stok, Laporan, Tutup Buku):**
  - Versi PDF siap cetak: [`PANDUAN_PENGGUNA_VELOLEDGER.pdf`](PANDUAN_PENGGUNA_VELOLEDGER.pdf)
  - Versi Markdown: [`PANDUAN_PENGGUNA_VELOLEDGER.md`](PANDUAN_PENGGUNA_VELOLEDGER.md)

---

Copyright © 2026 **RDN-devApp**. All rights reserved.
