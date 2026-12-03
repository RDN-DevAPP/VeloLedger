# Buku Panduan Pengguna VeloLedger v1.0.0
**Aplikasi Akuntansi Desktop Modern, Cepat & Offline-First Berbasis Rust**

> **Versi Dokumen:** 1.0.0 (Edisi Produksi)  
> **Target Pembaca:** Pemilik UMKM, Staf Akuntansi, Kasir, Auditor Internal, dan Mahasiswa Akuntansi  
> **Dukungan Bahasa Aplikasi:** Bilingual — Bahasa Indonesia (`ID`) & English (`EN`)

---

## Daftar Isi

- [Halaman Sampul & Pengenalan VeloLedger](#halaman-sampul--pengenalan-veloledger)
- [Bab 1: Setup Awal Perusahaan (First-Run Setup)](#bab-1-setup-awal-perusahaan-first-run-setup)
- [Bab 2: Navigasi & Command Centre](#bab-2-navigasi--command-centre)
- [Bab 3: Transaksi Harian (Accounts, Banking & Card File)](#bab-3-transaksi-harian-accounts-banking--card-file)
- [Bab 4: Persediaan, Penjualan & Pembelian (Inventory, Sales & Purchases)](#bab-4-persediaan-penjualan--pembelian-inventory-sales--purchases)
- [Bab 5: Laporan Keuangan, Analisis & Export](#bab-5-laporan-keuangan-analisis--export)
- [Bab 6: Pemeliharaan Data, Keamanan & Tutup Buku](#bab-6-pemeliharaan-data-keamanan--tutup-buku)
- [Bab 7: Troubleshooting & FAQ](#bab-7-troubleshooting--faq)

---

## Halaman Sampul & Pengenalan VeloLedger

### Tentang VeloLedger v1.0.0

**VeloLedger** adalah aplikasi akuntansi desktop modern berkecepatan tinggi yang terinspirasi dari keandalan MYOB Accounting/Premier, namun dirancang ulang dengan antarmuka modern dan mesin **Rust + Tauri v2 + SQLite** yang berjalan 100% secara lokal (**offline-first**).

Keunggulan utama VeloLedger v1.0.0:
- **Zero Rounding Error (Nol Selisih Pembulatan):** Seluruh nilai moneter dihitung dan disimpan sebagai bilangan bulat satuan terkecil (`i64` / `i128` sen/rupiah) — tidak pernah menggunakan bilangan pecahan *floating-point*, sehingga **Total Debit == Total Kredit** selalu seimbang hingga satuan sen.
- **Pembukuan Berpasangan Atomik (*Atomic Double-Entry*):** Setiap faktur penjualan, tagihan pembelian, pembayaran, penyesuaian stok, hingga tutup buku akhir tahun dijalankan di dalam satu transaksi SQLite atomik.
- **Persediaan Perpetual (*Moving Average Cost*):** Nilai stok dan Harga Pokok Penjualan (HPP / COGS) diperbarui otomatis setiap kali terjadi pembelian, penjualan, retur, atau stok opname.
- **Keamanan & Kontrol Akses Lokal:** Autentikasi lokal dengan *hashing* **Argon2id**, kontrol hak akses berbasis peran (**RBAC**), jejak audit (*Audit Trail*), kunci periode (*Period Lock*), dan pencadangan online (`.vlb`).
- **Bilingual (`ID | EN`) & Dark/Light Mode:** Dapat diganti kapan saja melalui tombol **`ID | EN`** dan ikon bulan/matahari di bilah atas (*TopBar*).

### Spesifikasi Sistem & Instalasi (Windows, macOS & Linux)

| Komponen | Spesifikasi Minimum | Rekomendasi |
|---|---|---|
| **Sistem Operasi** | Windows 10 (64-bit) / macOS 12+ / Ubuntu 22.04+, Fedora 38+ | Windows 11 / macOS 14+ / Ubuntu 24.04 |
| **WebView Runtime** | Windows: Edge WebView2 · macOS: WebKit (bawaan) · Linux: `webkit2gtk-4.1` | Versi terbaru |
| **RAM** | 4 GB | 8 GB atau lebih |
| **Penyimpanan** | 150 MB ruang kosong untuk aplikasi & database SQLite | 500 MB+ (termasuk ruang backup `.vlb`) |
| **Resolusi Layar** | `1024 × 680` piksel (minimum jendela) | `1280 × 800` piksel atau Full HD |

#### Cara Instalasi di Windows (10 / 11 — 64-bit)
1. Unduh langsung [**`VeloLedger_1.0.0_x64-setup.exe`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger_1.0.0_x64-setup.exe) (NSIS, direkomendasikan) atau [**`VeloLedger_1.0.0_x64_en-US.msi`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger_1.0.0_x64_en-US.msi).
2. Klik dua kali file installer untuk menjalankan wizard instalasi.
3. Jika muncul peringatan **Windows Defender SmartScreen** (*"Windows protected your PC"*), klik **More info** lalu klik **Run anyway**.
4. Ikuti petunjuk hingga selesai, lalu buka **VeloLedger** dari *Start Menu* atau ikon Desktop.
5. *(Alternatif Portabel)* Jika menggunakan `VeloLedger_1.0.0_Windows_x64_Portable.zip`, ekstrak seluruh isi ZIP ke folder pilihan lalu klik dua kali `VeloLedger.exe`.

#### Cara Instalasi di macOS (Apple Silicon & Intel)
1. Cek jenis prosesor Mac melalui menu ** → About This Mac**:
   - Chip **Apple M1/M2/M3/M4** → unduh [**`VeloLedger_1.0.0_aarch64.dmg`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger_1.0.0_aarch64.dmg).
   - Prosesor **Intel** → unduh [**`VeloLedger_1.0.0_x64.dmg`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger_1.0.0_x64.dmg).
2. Klik dua kali file `.dmg`, lalu seret (*drag & drop*) ikon **VeloLedger.app** ke folder **Applications**.
3. Jika saat pertama dibuka muncul peringatan Gatekeeper (*"cannot be opened because the developer cannot be verified"*):
   - Buka **System Settings → Privacy & Security**, gulir ke bawah, lalu klik **Open Anyway**; **atau**
   - Jalankan perintah berikut satu kali di **Terminal**:
     ```bash
     xattr -cr /Applications/VeloLedger.app
     ```
4. Jalankan **VeloLedger** dari Launchpad atau folder Applications.

#### Cara Instalasi di Linux (`.deb`, `.rpm`, `.AppImage`)
- **Ubuntu / Debian / Linux Mint (`.deb`):** Unduh [**`VeloLedger_1.0.0_amd64.deb`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger_1.0.0_amd64.deb)
  ```bash
  sudo apt update
  sudo apt install ./VeloLedger_1.0.0_amd64.deb
  ```
- **Fedora / RHEL / Rocky / AlmaLinux (`.rpm`):** Unduh [**`VeloLedger-1.0.0-1.x86_64.rpm`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger-1.0.0-1.x86_64.rpm)
  ```bash
  sudo dnf install ./VeloLedger-1.0.0-1.x86_64.rpm
  ```
- **Semua Distro — Portabel (`.AppImage`):** Unduh [**`VeloLedger_1.0.0_amd64.AppImage`**](https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.0.0/VeloLedger_1.0.0_amd64.AppImage)
  ```bash
  chmod +x VeloLedger_1.0.0_amd64.AppImage
  ./VeloLedger_1.0.0_amd64.AppImage
  ```
  *(Jika Ubuntu 22.04/24.04 meminta FUSE, jalankan `./VeloLedger_1.0.0_amd64.AppImage --appimage-extract-and-run` atau pasang `libfuse2` / `libfuse2t64`.)*

#### Lokasi Database SQLite Lokal per OS
| Sistem Operasi | Lokasi Database (`veloledger.sqlite`) |
|---|---|
| **Windows** | `%APPDATA%\com.rdndevapp.veloledger\veloledger.sqlite` |
| **macOS** | `~/Library/Application Support/com.rdndevapp.veloledger/veloledger.sqlite` |
| **Linux** | `~/.local/share/com.rdndevapp.veloledger/veloledger.sqlite` |

### Login Pertama Kali & Ganti Kata Sandi

Saat pertama kali membuka VeloLedger, Anda akan melihat layar **Masuk ke Brankas VeloLedger (*Sign in to Vault*)**.

| Kredensial Bawaan | Nilai |
|---|---|
| **Nama Pengguna (*Username*)** | `admin` |
| **Kata Sandi (*Password*)** | `admin123` |
| **Peran (*Role*)** | `Admin` (Akses Penuh) |

1. Pilih bahasa tampilan melalui tombol **`ID | EN`** di pojok kanan atas layar login.
2. Masukkan username `admin` dan password `admin123`, lalu klik **Masuk (*Sign In*)**.
3. Sistem akan langsung menampilkan layar **Rekomendasi Keamanan (*Security Recommendation*)** untuk mengganti kata sandi bawaan.
4. Masukkan kata sandi baru minimal **6 karakter**, ketik ulang di kolom konfirmasi, lalu klik **Perbarui & Lanjutkan (*Update & Continue*)**.

> **Penting:** Segera ubah kata sandi bawaan `admin123` sebelum mencatat data keuangan perusahaan agar keamanan database lokal Anda terjaga.

---

## Bab 1: Setup Awal Perusahaan (First-Run Setup)

Jika database belum memiliki profil perusahaan, VeloLedger secara otomatis membuka **Company Setup Wizard** 3 langkah.

### 1.1 Langkah demi Langkah Company Setup Wizard

1. **Langkah 1 — Info Perusahaan (*Company Info*):**
   - Isi **Nama Perusahaan** (wajib, mis. `PT Nusantara Maju Bersama`), alamat lengkap, nomor telepon, email, **NPWP** (format pajak Indonesia), dan pilih mata uang dasar (bawaan `IDR`).
   - Klik **Lanjut (*Next*)**.
2. **Langkah 2 — Periode Akuntansi (*Accounting Period*):**
   - Tentukan **Tahun Fiskal (*Fiscal Year*)**, mis. `2026`.
   - Pilih **Bulan Terakhir Tahun Fiskal (*Last Month of Fiscal Year*)** (umumnya Desember / bulan `12`).
   - Pilih **Bulan Konversi (*Conversion Month*)**, yaitu bulan pertama Anda mulai mencatat transaksi di VeloLedger (mis. Januari / bulan `1`).
   - Pilih jumlah periode akuntansi: **12 periode** (standar bulanan) atau **13 periode** (jika membutuhkan periode khusus penyesuaian audit akhir tahun).
3. **Langkah 3 — Templat Daftar Akun (*CoA Template*):**
   - **`Indonesian Trading & Service (MYOB Standard)` (Direkomendasikan):** 50+ akun lengkap kode `1-0000` hingga `9-1200` (Kas/Bank BCA & Mandiri, Piutang, Persediaan, Aset Tetap, PPN Masukan & PPN Keluaran, Modal, HPP, Beban Operasional), plus kode pajak `PPN 11%` & `NT 0%` serta *Linked Accounts* yang langsung terhubung.
   - **`Indonesian Service & Consulting`:** 45+ akun khusus perusahaan jasa/konsultan/agensi tanpa akun persediaan barang dagang.
   - **`Minimal Core Ledger`:** 29 akun inti untuk menyusun struktur Daftar Akun sepenuhnya dari awal.
   - Klik **Selesai & Buat Perusahaan** untuk menginisialisasi database.

### 1.2 Mengelola Daftar Akun (*Chart of Accounts*)

Buka menu **Akun & Jurnal (*Accounts*) → Daftar Akun (*Accounts List*)**.

VeloLedger mengelompokkan akun berdasarkan standar klasifikasi MYOB (`1`–`9`):
- `1-xxxx` **Asset** (Aset) · `2-xxxx` **Liability** (Kewajiban) · `3-xxxx` **Equity** (Ekuitas)
- `4-xxxx` **Income** (Pendapatan) · `5-xxxx` **Cost of Sales** (HPP) · `6-xxxx` **Expense** (Beban)
- `8-xxxx` **Other Income** (Pendapatan Lain-lain) · `9-xxxx` **Other Expense** (Beban Lain-lain)

**Perbedaan Akun *Header* vs *Detail*:**
- **Header:** Akun induk pengelompokan (cetak tebal) yang menjumlahkan saldo seluruh akun anak di bawahnya. Akun *Header* **tidak dapat** diposting transaksi secara langsung.
- **Detail:** Akun operasional yang menerima postingan transaksi dan menyimpan saldo aktual.

**Menambah atau Mengubah Akun:**
1. Klik tombol **+ Akun Baru (*New Account*)**.
2. Pilih tipe (`Header` atau `Detail`), klasifikasi, *Sub-Type* (mis. `Bank`, `AccountsReceivable`, `OtherCurrentAsset`, dll.), akun induk (*Parent*), kode akun unik (mis. `1-1150`), dan nama akun (mis. `Bank BNI Giro`).
3. Klik **Simpan**.

> **Penting:** Akun sistem terkunci (seperti `3-8000 Laba Ditahan / Retained Earnings`) dan akun yang sudah memiliki histori transaksi atau terhubung di *Linked Accounts* tidak dapat dihapus demi menjaga integritas buku besar.

### 1.3 Mengisi Saldo Awal (*Account Opening Balances*)

Saldo awal digunakan saat memindahkan pembukuan dari sistem lama ke VeloLedger pada awal bulan konversi.

1. Buka **Akun & Jurnal (*Accounts*) → Saldo Awal (*Opening Balances*)**.
2. Masukkan nominal saldo awal untuk setiap akun *Detail* (Aset, Kewajiban, dan Ekuitas).
3. Perhatikan indikator **Amount Left to be Allocated (Selisih Belum Dialokasikan)** di bagian atas/bawah tabel.
4. Pastikan persamaan dasar akuntansi terpenuhi:
   $$\text{Total Aset} = \text{Total Kewajiban} + \text{Total Ekuitas}$$
5. Ketika selisih sudah tepat **`Rp 0,00`** (indikator hijau *Balanced*), klik **Simpan Saldo Awal (*Save Opening Balances*)**.

> **Tips:** Jika nilai selisih bukan `Rp 0,00`, VeloLedger akan menolak penyimpanan agar Neraca awal Anda tidak pernah timpang.

### 1.4 Mengatur Kode Pajak (*Tax Codes*) & *Linked Accounts*

1. **Kode Pajak:** Buka **Pengaturan (*Settings*) → Kode Pajak (*Tax Codes*)**.
   - Bawaan tersedia **`PPN`** (`11%`, terhubung ke *PPN Keluaran* & *PPN Masukan*) dan **`NT`** (*Non-Taxable / Bebas Pajak* `0%`).
   - Anda dapat menambah kode pajak baru (mis. `PPH23` tarif `2%`) dan memilih akun pajak keluaran serta pajak masukan yang sesuai.
2. **Akun Tertaut (*Linked Accounts*):** Buka **Pengaturan (*Settings*) → Akun Tertaut (*Linked Accounts*)**.
   - Pastikan tiga kategori akun tertaut sudah terisi benar:
     - **Accounts:** *Retained Earnings* (Laba Ditahan), *Current Year Earnings*, *Historical Balancing*, *Undeposited Funds*.
     - **Sales:** *Trade Debtors* (Piutang Usaha `1-1200`), *Bank Account for Customer Receipts*.
     - **Purchases:** *Trade Creditors* (Utang Usaha `2-1100`), *Bank Account for Paying Bills*.

---

## Bab 2: Navigasi & Command Centre

### 2.1 Mengenal Ruang Kerja VeloLedger

- **Sidebar (Panel Kiri):** Berisi navigasi 9 modul utama (*Pusat Kendali, Akun & Jurnal, Kas & Bank, Penjualan, Pembelian, Persediaan, Kartu Kontak, Laporan, Pengaturan*). Modul yang tampil otomatis menyesuaikan hak akses peran (*RBAC*) pengguna yang sedang login.
- **TopBar (Bilah Atas):** Menampilkan nama perusahaan aktif, mata uang dasar, NPWP, Tahun Fiskal (`TB/FY 2026`), tombol **Cari Transaksi (*Find*)**, kotak **Pencarian Cepat (`Ctrl+K`)**, tombol ganti bahasa **`ID | EN`**, tombol **Pintasan Keyboard (`?`)**, tombol **Mode Gelap/Terang (Dark/Light Mode)**, serta badge pengguna aktif & tombol **Keluar (*Sign Out*)**.
- **Pusat Kendali (*Command Centre*):**
  - **KPI Strip:** Ringkasan langsung *Kas & Bank*, *Total Aset* (beserta nilai stok), *Total Kewajiban* (beserta jumlah tagihan terbuka), dan *Total Ekuitas* (beserta jumlah faktur belum lunas).
  - **Diagram Alir Interaktif:** Tab alur kerja bergaya MYOB (*Accounts, Banking, Sales, Purchases, Inventory, Card File*) untuk melompat cepat ke tugas harian.
  - **To Do List:** Peringatan otomatis untuk **Faktur Piutang Jatuh Tempo**, **Tagihan Pemasok Jatuh Tempo**, dan **Barang Stok Menipis** (di bawah *Min Stock Level*).
- **Find Transactions (`Ctrl+Shift+F`):** Pencarian lintas seluruh jurnal berdasarkan rentang tanggal, kata kunci memo/referensi, akun tertentu, kartu kontak, sumber modul, atau **nominal tepat**.

### 2.2 Tabel Lengkap Keyboard Shortcuts

Gunakan pintasan keyboard untuk bekerja secepat pengguna profesional (tekan `?` kapan saja di luar kolom ketik untuk membuka jendela bantuan pintasan):

| Pintasan (*Shortcut*) | Fungsi | Keterangan Akses |
|---|---|---|
| `Ctrl` + `K` | Buka Pencarian Cepat (*Quick Search / Command Palette*) | Semua pengguna |
| `Ctrl` + `Shift` + `F` | Buka *Find Transactions* (Cari Transaksi lintas jurnal) | Semua pengguna |
| `Ctrl` + `J` | Buat **Jurnal Umum Baru** (*Record Journal Entry*) | `Admin`, `Accountant` |
| `Ctrl` + `I` | Buat **Faktur Penjualan Baru** (*Enter Sales*) | `Admin`, `Accountant`, `Cashier` |
| `Ctrl` + `B` | Buat **Tagihan Pembelian Baru** (*Enter Purchases*) | `Admin`, `Accountant`, `Cashier` |
| `Ctrl` + `R` | Buka **Pusat Laporan & Analitik** (*Reports*) | `Admin`, `Accountant`, `Viewer` |
| `?` atau `Ctrl` + `/` | Tampilkan / Sembunyikan Panduan *Keyboard Shortcuts* | Semua pengguna |
| `Esc` | Tutup modal / dialog yang sedang aktif | Semua pengguna |

---

## Bab 3: Transaksi Harian (Accounts, Banking & Card File)

### 3.1 Kartu Kontak (*Card File*)

Buka **Kartu Kontak (*Card File*)** untuk mengelola seluruh pihak yang bertransaksi dengan perusahaan Anda.

- **Kategori Kontak:** `Pelanggan (Customer)`, `Pemasok (Supplier)`, `Karyawan (Employee)`, dan `Pribadi (Personal)`.
- **Menambah Kontak Baru:**
  1. Klik **+ Kontak Baru (*New Card*)**.
  2. Pilih tipe kontak — kode otomatis dibuat (mis. `CUST-001`, `SUPP-001`).
  3. Isi nama, telepon, email, alamat, NPWP, *Credit Limit* (batas kredit), dan *Payment Terms* (termin jatuh tempo, bawaan `30` hari).
  4. Klik **Simpan**.
- **Melihat Histori Transaksi:** Klik ikon mata (*Inspect*) pada baris kontak untuk membuka laci detail berisi seluruh jurnal/faktur terkait kontak tersebut.

### 3.2 Jurnal Umum & Jurnal Transaksi (*Accounts*)

**Mencatat Jurnal Umum (*Record Journal Entry*):**
1. Buka **Akun & Jurnal (*Accounts*) → Catat Jurnal Umum (*Record Journal*)** atau tekan `Ctrl+J`.
2. Nomor jurnal (`GJ-2026-0001`) terisi otomatis. Masukkan tanggal, nomor referensi, memo, dan kontak (opsional).
3. Tambahkan minimal 2 baris akun *Detail* beserta nominal **Debit** dan **Kredit**.
4. Jika memilih **Kode Pajak** (mis. `PPN`) dan mencentang pemisahan pajak otomatis, sistem akan memecah nilai DPP dan PPN secara otomatis menggunakan kalkulasi integer presisi.
5. Pastikan **Out of Balance = `Rp 0,00`**, lalu klik **Rekam Jurnal (*Record*)**.

**Melihat & Mem-void Jurnal (*Transaction Journal*):**
1. Buka **Akun & Jurnal (*Accounts*) → Jurnal Transaksi (*Transaction Journal*)**.
2. Filter berdasarkan sumber modul (*All, General, Banking, Sales, Purchases, Inventory, YearEndClosing*) atau rentang tanggal.
3. Klik baris jurnal untuk melihat rincian Debit/Kredit.
4. Untuk membatalkan transaksi yang salah, klik **Void**. Sistem akan membalikkan saldo akun buku besar (dan mengembalikan stok atau status faktur terkait secara atomik) sambil tetap menyimpan histori berstatus `Void` untuk jejak audit.

> **Penting:** Transaksi yang sudah **Direkonsiliasi Bank**, berada di dalam **Periode Terkunci (*Lock Date*)**, merupakan **Jurnal Tutup Buku**, atau **Faktur/Tagihan yang sudah ada pembayaran aktif** tidak dapat di-void secara langsung.

### 3.3 Kas & Bank (*Banking*)

Buka menu **Kas & Bank (*Banking*)**:

1. **Kas Keluar (*Spend Money*):** Mencatat pengeluaran operasional langsung dari kas/bank (gaji, sewa kantor, listrik, internet) tanpa membuat tagihan pemasok. Pilih rekening *Pay From*, penerima (*Card*), tanggal, lalu alokasikan ke akun beban (bisa dengan atau tanpa PPN *Tax Inclusive/Exclusive*). Nomor dokumen: `CD-YYYY-NNNN`.
2. **Kas Masuk (*Receive Money*):** Mencatat penerimaan kas langsung (bunga bank, setoran modal, penjualan tunai non-faktur) ke rekening *Deposit To*. Nomor dokumen: `CR-YYYY-NNNN`.
3. **Transfer Dana (*Transfer Money*):** Memindahkan saldo antar rekening Kas/Bank (mis. dari Bank BCA ke Kas Kecil atau Bank Mandiri). Nomor dokumen: `TR-YYYY-NNNN`.
4. **Buku Kas/Bank (*Bank Register*):** Menampilkan mutasi masuk/keluar beserta **Saldo Berjalan (*Running Balance*)** secara langsung untuk setiap rekening bank.

**Melakukan Rekonsiliasi Bank (*Reconcile Accounts*):**
1. Pilih tab **Rekonsiliasi Bank (*Reconcile Accounts*)**.
2. Pilih rekening bank dan masukkan **Statement Date** (tanggal rekening koran) serta **New Statement Balance** (saldo akhir sesuai rekening koran bank).
3. Centang setiap transaksi yang sudah cocok/muncul di rekening koran bank.
4. Pantau angka **Out of Balance**. Jika seluruh mutasi sudah cocok, nilai **Out of Balance** harus tepat **`Rp 0,00`**.
5. Klik **Reconcile** untuk mengunci baris yang sudah direkonsiliasi. Riwayat rekonsiliasi tersimpan otomatis di bagian bawah.

---

## Bab 4: Persediaan, Penjualan & Pembelian (Inventory, Sales & Purchases)

### 4.1 Persediaan (*Inventory*)

Buka menu **Persediaan (*Inventory*)**:

**Membuat Master Barang (*Items List*):**
1. Klik **+ Barang Baru (*New Item*)**.
2. Isi kode barang (`BRG-001`), nama, satuan (`Pcs`, `Box`, `Kg`, `Unit`), harga beli standar, harga jual standar, dan **Batas Stok Minimum (*Min Stock Level*)** untuk notifikasi *To Do List*.
3. Aktifkan profil item bergaya MYOB sesuai kebutuhan:
   - **`I Buy This Item`** (Saya Beli Barang Ini)
   - **`I Sell This Item`** (Saya Jual Barang Ini)
   - **`I Inventory This Item`** (Saya Simpan sebagai Persediaan — mengaktifkan stok perpetual & HPP otomatis)
4. Hubungkan tiga akun wajib untuk barang berpersediaan:
   - *Cost of Sales Account* (HPP, mis. `5-1100`)
   - *Income Account* (Penjualan Barang, mis. `4-1100`)
   - *Asset Account for Item Inventory* (Persediaan Barang, mis. `1-1300`)

**Cara Kerja Metode HPP *Moving Average* (Rata-Rata Bergerak):**
Setiap kali Anda mencatat Tagihan Pembelian (*Purchase Bill*), VeloLedger menghitung ulang biaya rata-rata secara otomatis dengan rumus integer presisi:
$$\text{Average Cost Baru} = \frac{\text{Nilai Stok Lama} + \text{Total Harga Beli Bersih Baru}}{\text{Qty Lama} + \text{Qty Beli Baru}}$$
Saat barang dijual melalui Faktur Penjualan, jurnal HPP (`Dr. HPP / Cr. Persediaan`) otomatis diposting sebesar `Qty Terjual × Average Cost`.

**Kartu Stok & Stok Opname:**
- **Kartu Stok (*Stock Card*):** Klik ikon mata pada baris barang untuk melihat setiap mutasi masuk/keluar, referensi dokumen, saldo qty, dan saldo *Average Cost*.
- **Penyesuaian Stok (*Adjust Inventory*):** Tambah/kurangi stok manual (mis. barang rusak atau sampel) dengan memilih akun lawan penyesuaian.
- **Stok Opname (*Count Inventory / Opname*):** Masukkan jumlah stok fisik hasil penghitungan gudang; sistem otomatis menghitung selisih (+ atau -) dan memposting jurnal penyesuaian `OPN-YYYY-NNNN` ke Buku Besar.

### 4.2 Penjualan (*Sales*)

Buka menu **Penjualan (*Sales*)** (atau tekan `Ctrl+I`):

1. **Jenis Dokumen:**
   - **Quote (`QT`)** & **Order (`SO`):** Penawaran/pesanan pelanggan. **Belum** memengaruhi stok maupun Buku Besar hingga dikonversi menjadi Faktur melalui **Daftar Penjualan (*Sales Register*) → Convert to Invoice**.
   - **Invoice (`INV`):** Faktur penjualan resmi. Otomatis memposting:
     - `Dr. Piutang Usaha (AR)` / `Cr. Pendapatan Penjualan` & `Cr. PPN Keluaran`
     - `Dr. Harga Pokok Penjualan (HPP)` / `Cr. Persediaan Barang` (untuk barang berpersediaan)
   - **Credit Note (`CN`):** Retur penjualan dari pelanggan. Mengurangi Piutang Usaha, mengurangi Penjualan & PPN Keluaran, serta mengembalikan stok ke gudang.
2. **Pilihan Layout:**
   - **Item Layout:** Memilih barang dari master *Inventory*.
   - **Service Layout:** Memilih langsung akun Pendapatan Jasa (cocok untuk konsultasi, langganan, atau jasa).
3. **Tax Inclusive:** Centang bila harga satuan yang Anda ketik sudah termasuk PPN 11%; biarkan tidak tercentang bila PPN ditambahkan di atas subtotal.
4. **Terima Pembayaran Piutang (*Receive Payments*):**
   - Buka tab **Terima Pembayaran (*Receive Payments*)**, pilih Pelanggan dan rekening Bank tujuan (*Deposit To*).
   - Masukkan nominal pembayaran (bisa pelunasan sebagian/*partial* maupun penuh) pada faktur yang masih berstatus `Open`.
   - Klik **Record Payment** (`RCP-YYYY-NNNN`). Jurnal `Dr. Kas/Bank / Cr. Piutang Usaha` diposting otomatis, dan status faktur berubah menjadi **`Paid`** begitu lunas.

### 4.3 Pembelian (*Purchases*)

Buka menu **Pembelian (*Purchases*)** (atau tekan `Ctrl+B`):

1. **Jenis Dokumen:**
   - **Quote (`PQ`)** & **Order (`PO`):** Permintaan penawaran/pesanan pembelian (belum memengaruhi stok atau Utang Usaha hingga dikonversi menjadi *Bill* di *Purchases Register*).
   - **Bill (`BILL`):** Tagihan pemasok resmi. Otomatis menambah stok & memperbarui *Moving Average Cost*, serta memposting `Dr. Persediaan / Beban`, `Dr. PPN Masukan`, dan `Cr. Utang Usaha (AP)`.
   - **Debit Note (`DN`):** Retur pembelian ke pemasok. Mengurangi stok, mengurangi PPN Masukan, dan mengurangi Utang Usaha.
2. **Bayar Tagihan Pemasok (*Pay Bills*):**
   - Buka tab **Bayar Tagihan (*Pay Bills*)**, pilih Pemasok dan rekening Bank pembayaran (*Pay From*).
   - Alokasikan pembayaran (sebagian atau penuh) ke tagihan `Open`, lalu klik **Record Payment** (`PAY-YYYY-NNNN`). Jurnal `Dr. Utang Usaha / Cr. Kas/Bank` diposting otomatis.

### 4.4 Multi-Currency (Transaksi Mata Uang Asing)

VeloLedger mendukung transaksi lintas mata uang (mis. `USD`, `SGD`, `AUD`, `EUR`) dengan pembukuan Buku Besar dalam mata uang dasar (`IDR`).

1. **Mengatur Daftar Mata Uang & Kurs:**
   - Buka **Pengaturan (*Settings*) → Mata Uang (*Currencies*)**.
   - Klik **Update Rate** pada mata uang yang ada (mis. `USD` = `16000`) atau tambah mata uang baru (kode, nama, simbol, kurs terhadap `IDR`).
2. **Menggunakan Mata Uang Asing pada Faktur/Tagihan:**
   - Di form **Buat Penjualan** atau **Buat Pembelian**, pilih kolom **Currency** (mis. `USD`).
   - Kolom **Rate → IDR** otomatis terisi sesuai kurs terbaru dan dapat disesuaikan khusus untuk transaksi tersebut.
   - Ketik harga satuan dalam mata uang asing (`USD`). Banner kuning di bawah form menampilkan estimasi nilai ekuivalen `IDR` secara langsung.
   - Saat direkam, VeloLedger mengonversi angka secara presisi (`i128` tanpa *float*) ke `IDR` untuk Buku Besar & Piutang/Utang, sementara tampilan **Pratinjau & Cetak Dokumen** tetap menampilkan baik total mata uang asli (`USD` beserta kursnya) maupun nilai dasar `IDR`.

---

## Bab 5: Laporan Keuangan, Analisis & Export

Buka menu **Laporan (*Reports*)** atau tekan `Ctrl+R`.

### 5.1 Daftar Laporan Keuangan Standar

| Tab Laporan | Nama Indonesia | Fungsi Utama |
|---|---|---|
| **Laba Rugi (*Profit & Loss*)** | Laporan Laba Rugi | Menampilkan Pendapatan, HPP, **Laba Kotor**, Beban Operasional, **Laba Usaha**, Pendapatan/Beban Lain, **Laba Bersih**, serta kolom `% of Sales` untuk analisis margin. |
| **Neraca (*Balance Sheet*)** | Laporan Posisi Keuangan | Menampilkan Aset, Kewajiban, dan Ekuitas per tanggal tertentu. Otomatis menghitung **Laba Tahun Berjalan (*Current Year Earnings*)** sehingga `Total Aset == Total Kewajiban + Ekuitas`. |
| **Neraca Saldo (*Trial Balance*)** | Neraca Saldo | Daftar seluruh akun Detail beserta Saldo Awal, Mutasi Periode (Debit/Kredit), dan Saldo Akhir untuk memastikan keseimbangan buku besar. |
| **Arus Kas (*Cash Flow*)** | Laporan Arus Kas | Mengelompokkan arus kas masuk/keluar ke aktivitas **Operasi, Investasi, dan Pendanaan** beserta rekonsiliasi saldo kas awal ke kas akhir. |
| **Buku Besar (*General Ledger*)** | Rincian Buku Besar | Mutasi transaksi lengkap per akun beserta saldo berjalan (dapat difilter untuk semua akun atau satu akun spesifik). |
| **Umur Piutang (*AR Aging*)** | Analisis Umur Piutang | Mengelompokkan piutang pelanggan ke dalam kategori *Current*, `1–30`, `31–60`, `61–90`, dan `>90 Hari`. |
| **Umur Hutang (*AP Aging*)** | Analisis Umur Utang | Mengelompokkan utang pemasok berdasarkan keterlambatan jatuh tempo. |
| **Valuasi Stok (*Inventory Valuation*)** | Ringkasan Nilai Persediaan | Membandingkan total nilai seluruh SKU persediaan terhadap saldo akun GL Persediaan untuk mendeteksi selisih. |

### 5.2 Dashboard Analisis Bisnis & Rasio Keuangan

Buka tab **Analisis Bisnis (*Analysis*)** untuk melihat visualisasi interaktif tahun fiskal berjalan:
- **Grafik Pendapatan vs Beban Bulanan** (12 bulan).
- **Tren Laba Bersih Bulanan** dan **Peringkat 5 Pelanggan & 5 Produk Teratas**.
- **Rasio Keuangan Utama:** *Gross Profit Margin (%)*, *Net Profit Margin (%)*, *Current Ratio (Rasio Lancar)*, serta total Piutang & Utang aktif.

### 5.3 Cetak PDF & Ekspor Excel (`.xlsx`) / CSV

Pada setiap laporan keuangan (serta jendela Pratinjau Faktur/Tagihan):
- **Ekspor Excel (`.xlsx`):** Klik tombol hijau **Ekspor Excel (.xlsx)**, pilih lokasi penyimpanan. File Excel otomatis dibuat dengan header perusahaan, NPWP, format mata uang akuntansi, dan kolom terformat rapi.
- **Ekspor CSV (`.csv`):** Klik tombol **CSV** untuk mengolah data mentah di spreadsheet lain.
- **Cetak / PDF (*Print / PDF*):** Klik tombol **Cetak / PDF** lalu pilih printer fisik atau **Save as PDF / Microsoft Print to PDF**. Tampilan cetak otomatis menyembunyikan menu navigasi, menampilkan logo **VeloLedger** + kop perusahaan, dan menyertakan kolom tanda tangan (*Dibuat Oleh, Diperiksa Oleh, Disetujui Oleh*).

---

## Bab 6: Pemeliharaan Data, Keamanan & Tutup Buku

### 6.1 Manajemen Pengguna, Hak Akses (RBAC) & Jejak Audit

VeloLedger memvalidasi hak akses secara ketat di **Backend Rust** maupun antarmuka UI. Kelola pengguna melalui **Pengaturan → Pengguna & RBAC (*Users & RBAC*)** (khusus `Admin`).

| Fitur / Modul | `Admin` | `Accountant` | `Cashier` | `Viewer` |
|---|:---:|:---:|:---:|:---:|
| Pusat Kendali (*Command Centre*) & Cari Transaksi | ✅ | ✅ | ✅ | ✅ |
| Penjualan, Pembelian, Persediaan, Kartu Kontak, Pembayaran | ✅ Penuh | ✅ Penuh | ✅ Penuh | 👁️ Lihat Saja |
| Daftar Akun, Jurnal Umum, Kas & Bank, Rekonsiliasi Bank | ✅ Penuh | ✅ Penuh | ❌ | 👁️ Lihat Saja |
| Laporan Keuangan, Analisis Bisnis & Data Auditor | ✅ Penuh | ✅ Penuh | ❌ | ✅ Lihat & Ekspor |
| Kode Pajak, Akun Tertaut & Mata Uang | ✅ Penuh | ✅ Penuh | ❌ | ❌ |
| Profil Perusahaan | ✅ | ❌ | ❌ | ❌ |
| Manajemen Pengguna (`Users`), Jejak Audit (`Audit Trail`) | ✅ | ❌ | ❌ | ❌ |
| Cadangkan/Pulihkan Database (`.vlb`), Kunci Periode & Tutup Buku | ✅ | ❌ | ❌ | ❌ |

**Memeriksa Jejak Audit (*Audit Trail*):**
Buka **Pengaturan → Jejak Audit (*Audit Trail*)** untuk menelusuri log permanen seluruh aktivitas penting (`USER_LOGIN`, `CREATE_JOURNAL`, `VOID_JOURNAL`, `CREATE_SALE`, `CREATE_PURCHASE`, `BACKUP_DATABASE`, `RESTORE_BACKUP`, `SET_LOCK_DATE`, `CLOSE_FISCAL_YEAR`, `CREATE_USER`) lengkap dengan waktu UTC, username, dan ringkasan objek.

### 6.2 Company Data Auditor (6 Pemeriksaan Integritas)

Buka **Pengaturan → Auditor Data (*Data Auditor*)**, pilih tanggal audit (*Audit As Of*), lalu klik **Run Audit**. VeloLedger menjalankan 6 pemeriksaan otomatis:

1. **Trial Balance Equilibrium:** Memastikan total Debit akhir sama persis dengan total Kredit akhir.
2. **Balance Sheet Equation:** Memastikan `Total Aset == Total Kewajiban + Total Ekuitas` (termasuk Laba Tahun Berjalan).
3. **Accounts Receivable Subsidiary vs GL:** Memastikan saldo bersih faktur piutang dikurangi retur (*Credit Note*) sama persis dengan akun GL Piutang Usaha (`trade_debtors`).
4. **Accounts Payable Subsidiary vs GL:** Memastikan saldo bersih tagihan utang dikurangi retur (*Debit Note*) sama persis dengan akun GL Utang Usaha (`trade_creditors`).
5. **Inventory Valuation vs GL Asset:** Memastikan total nilai stok seluruh barang sama persis dengan akun GL Persediaan Barang.
6. **Future-Dated Transactions & Negative Stock Scan:** Mendeteksi transaksi bertanggal masa depan atau item dengan stok negatif.

**Arti Status:**
- **`Pass` (Hijau):** Data sehat dan seimbang 100%.
- **`Warning` (Kuning):** Perlu perhatian operasional (mis. ada transaksi bertanggal setelah tanggal audit atau stok minus), tetapi persamaan akuntansi masih seimbang.
- **`Error` (Merah):** Ditemukan selisih antara sub-buku dan Buku Besar; segera periksa rincian selisih sebelum melakukan tutup buku.

### 6.3 Cadangkan & Pulihkan Database (*Backup & Restore* `.vlb`)

Buka **Pengaturan → Cadangkan & Pulihkan (*Backup & Restore*)** (khusus `Admin`).

**Prosedur Mencadangkan (*Backup*):**
1. Klik **Backup Database (.vlb)**.
2. Pilih folder tujuan (disarankan *flash drive* eksternal atau folder sinkronisasi cloud seperti Google Drive/OneDrive). Nama file bawaan: `VeloLedger_Backup_YYYY-MM-DD.vlb`.
3. VeloLedger menggunakan **SQLite Online Backup API** sehingga snapshot konsisten 100% tanpa perlu menutup aplikasi.

**Prosedur Memulihkan (*Restore*):**
1. Klik **Restore Backup (.vlb)** dan pilih file cadangan `.vlb` / `.sqlite` Anda.
2. Konfirmasi dialog pemulihan.
3. VeloLedger secara otomatis:
   - Memverifikasi *header* biner SQLite 3, integritas internal (`PRAGMA quick_check`), dan kelengkapan tabel inti VeloLedger.
   - Membuat cadangan pengaman otomatis (`VeloLedger_PreRestore_YYYYMMDD_HHMMSS.vlb`) di folder database aktif sebelum menimpa data.
   - Memulihkan data secara aman dan memuat ulang seluruh tampilan aplikasi.

**Beralih File Perusahaan (*Switch Company File*):**
Klik **Switch Company File** di pojok kanan atas panel untuk membuka database SQLite milik entitas/perusahaan lain tanpa menginstal ulang aplikasi.

> **Tips:** Biasakan membuat backup `.vlb` setiap akhir minggu, serta **wajib** membuat backup sebelum menjalankan Tutup Buku Akhir Tahun.

### 6.4 Kunci Periode & Tutup Buku Akhir Tahun (*Year-End Closing*)

Buka **Pengaturan → Tutup Buku & Kunci (*Year-End & Locks*)** (khusus `Admin`).

**Mengaktifkan Kunci Periode (*Lock Period*):**
- Masukkan tanggal kunci (mis. `2026-06-30` setelah laporan semester I selesai diaudit) beserta catatan, lalu klik **Set Lock Date**.
- **Dampak `Lock Date`:** Sistem akan **memblokir seluruh upaya pencatatan baru, konversi, rekonsiliasi bank, ubah saldo awal, maupun pembatalan (*void*)** untuk tanggal yang sama atau lebih awal dari `Lock Date` di semua modul.

**Langkah Aman Menjalankan Tutup Buku Akhir Tahun (*Year-End Closing Wizard*):**
1. Jalankan **Company Data Auditor** per 31 Desember dan pastikan seluruh 6 pemeriksaan berstatus **`Pass`**.
2. Buat cadangan database **`.vlb`** melalui menu *Backup & Restore*.
3. Buka **Pengaturan → Tutup Buku & Kunci (*Year-End & Locks*)**.
4. Pilih tanggal tutup buku (bawaan hari terakhir tahun fiskal, mis. `2026-12-31`) dan periksa ringkasan pratinjau (*Total Revenue*, *Total COGS & Expenses*, serta *Net Profit* yang akan dipindahkan ke akun `3-8000 Laba Ditahan`).
5. Klik **Close FY 2026** dan konfirmasi.
6. VeloLedger secara atomik akan:
   - Membuat Jurnal Penutup seimbang **`CL-2026-0001`** yang mengenolkan seluruh akun Pendapatan, HPP, dan Beban.
   - Memindahkan Laba/(Rugi) Bersih ke akun tertaut **Laba Ditahan (*Retained Earnings*)**.
   - Memajukan Tahun Fiskal perusahaan secara otomatis (`FY 2026 → FY 2027`).
   - Memasang *Period Lock* hingga tanggal tutup buku (`2026-12-31`) sehingga data tahun lalu aman dari perubahan tidak disengaja.

---

## Bab 7: Troubleshooting & FAQ

### 1. Mengapa Faktur Penjualan atau Tagihan Pembelian tidak bisa di-Void?
**Penyebab:** Faktur/Tagihan tersebut sudah memiliki alokasi pembayaran (*Receive Payments* atau *Pay Bills*).  
**Solusi:** Buka **Akun & Jurnal → Jurnal Transaksi**, cari dan **Void** jurnal pembayaran (`RCP-...` atau `PAY-...`) terlebih dahulu. Status faktur/tagihan akan otomatis kembali menjadi `Open`, barulah faktur/tagihan tersebut dapat di-Void.

### 2. Muncul pesan *"Fiscal period is locked through YYYY-MM-DD"* saat menyimpan atau mem-void transaksi.
**Penyebab:** Tanggal transaksi yang Anda pilih sama dengan atau lebih lama dari *Lock Date* yang ditetapkan Administrator.  
**Solusi:** Pastikan tanggal transaksi Anda berada pada periode aktif setelah *Lock Date*. Jika transaksi memang perlu penyesuaian atas periode lama, buat jurnal koreksi pada tanggal periode yang masih terbuka (jangan membuka periode yang sudah diaudit).

### 3. Muncul pesan *"Insufficient stock for BRG-xxx"* saat menyimpan Faktur Penjualan atau Penyesuaian Stok.
**Penyebab:** Jumlah unit yang hendak dijual melebihi *Quantity on Hand* di gudang.  
**Solusi:** Periksa Kartu Stok di modul **Persediaan**. Pastikan **Tagihan Pembelian (*Purchase Bill*)** untuk barang masuk sudah dicatat (ingat: *Purchase Order* belum menambah stok hingga dikonversi menjadi *Bill*), atau lakukan **Stok Opname / Penyesuaian Stok** bila stok fisik di gudang memang tersedia.

### 4. Mengapa tombol Void ditolak dengan pesan *"one or more lines have already been reconciled"*?
**Penyebab:** Transaksi kas/bank tersebut sudah dicocokkan dan dikunci di **Rekonsiliasi Bank**.  
**Solusi:** Transaksi yang telah cocok dengan rekening koran bank tidak boleh dihapus/di-void agar saldo rekonsiliasi tetap valid. Buatlah transaksi pembalik atau jurnal penyesuaian baru pada tanggal berjalan.

### 5. Mengapa saya tidak bisa menghapus sebuah akun di Daftar Akun?
**Penyebab:** Akun tersebut merupakan akun sistem terkunci (`3-8000`, `3-9000`, `3-9999`), sedang digunakan di *Linked Accounts* / *Tax Codes*, merupakan *Header* yang masih memiliki akun anak, atau sudah memiliki riwayat jurnal transaksi.  
**Solusi:** Jika akun sudah tidak ingin dipakai lagi, cukup **nonaktifkan (*Deactivate*)** akun tersebut agar tidak muncul di daftar pilihan transaksi baru tanpa merusak histori laporan.

### 6. Lupa kata sandi pengguna selain `admin`?
**Solusi:** Minta pengguna dengan peran **`Admin`** masuk ke **Pengaturan → Pengguna & RBAC**, klik **Edit** pada akun terkait, lalu isi kolom **Reset password** dan simpan.

### 7. File cadangan `.vlb` gagal dipulihkan (*Restore aborted*)?
**Penyebab:** File rusak, bukan file SQLite 3 yang sah, atau tidak memiliki struktur tabel VeloLedger.  
**Solusi:** Pastikan Anda memilih file `.vlb` / `.sqlite` hasil fitur *Backup Database* VeloLedger. Database aktif Anda tetap aman tidak berubah apabila validasi gagal.

---

*VeloLedger v1.0.0 — Modern, High-Speed Offline-First Desktop Accounting*
