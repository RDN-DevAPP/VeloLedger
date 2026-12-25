# VeloLedger v1.1.1 — Panduan Build Desktop, Android & iOS

Panduan lengkap untuk menjalankan dan membangun **VeloLedger** (`com.veloledger.app` · © 2026 RDN-devApp) pada **Windows Desktop**, **Android (`.apk`/`.aab`)**, dan **iOS (`.ipa`)**.

---

## 1. Windows Desktop (`.exe` / `.msi` / NSIS)

Build aplikasi Windows produksi (sudah siap pakai di mesin ini dengan VS2022 Build Tools):

```powershell
npm run desktop:build
```

Hasil build akan tersedia di:
- Binary langsung: `src-tauri\target\release\veloledger.exe`
- Installer MSI: `src-tauri\target\release\bundle\msi\`
- Installer NSIS: `src-tauri\target\release\bundle\nsis\`

---

## 2. Android (`.apk` / `.aab`)

### Cara Paling Cepat: Unduh Langsung dari GitHub Releases (Tanpa Login)
- **Android (`.apk` signed `arm64-v8a`):** https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.1/VeloLedger_1.1.1_android-arm64.apk
- **iOS (`.ipa` unsigned `arm64` untuk Sideloadly / AltStore / TrollStore):** https://github.com/RDN-DevAPP/VeloLedger/releases/download/v1.1.1/VeloLedger_1.1.1_ios-arm64-unsigned.ipa

Seluruh file rilis di atas otomatis dibangun dan dipublikasikan oleh workflow [`.github/workflows/release.yml`](../.github/workflows/release.yml) setiap kali tag versi baru (`v*`) di-push ke GitHub.

*(Opsional: Untuk rilis Google Play / update jangka panjang dengan key tetap, tambahkan GitHub Secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, dan `ANDROID_KEY_PASSWORD`.)*

### Build Lokal (Prasyarat)
1. **Java JDK 17/21** (sudah terpasang di `C:\Program Files\Java\jdk-21`)
2. **Android Studio** (atau Android SDK Command-Line Tools) beserta:
   - Android SDK Platform (API 34 atau terbaru)
   - Android SDK Build-Tools
   - Android NDK (Side by side)
3. Set Environment Variables (PowerShell):
   ```powershell
   [Environment]::SetEnvironmentVariable("ANDROID_HOME", "$env:LOCALAPPDATA\Android\Sdk", "User")
   [Environment]::SetEnvironmentVariable("NDK_HOME", "$env:LOCALAPPDATA\Android\Sdk\ndk\<versi-ndk>", "User")
   ```
   *(Tutup dan buka ulang terminal setelah mengatur env var.)*

### Langkah Build Android
```bash
# 1. Pasang target Rust Android
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android

# 2. Inisialisasi proyek Android Tauri v2 (cukup sekali)
npm run android:init

# 3a. Jalankan di Emulator / HP Android via USB debugging
npm run android:dev

# 3b. Build APK siap install (.apk)
npm run android:build

# 3c. Build Google Play App Bundle (.aab)
npm run android:aab
```

Output `.apk` / `.aab` berada di:
- `src-tauri/gen/android/app/build/outputs/apk/`
- `src-tauri/gen/android/app/build/outputs/bundle/`

---

## 3. iOS (`.ipa` — Khusus macOS)

Build iOS wajib dijalankan di **macOS** dengan **Xcode** dan **CocoaPods**:

```bash
# 1. Pasang target Rust iOS
rustup target add aarch64-apple-ios x86_64-apple-ios aarch64-apple-ios-sim

# 2. Inisialisasi proyek iOS Tauri v2 (cukup sekali)
npm run ios:init

# 3. Build IPA untuk App Store / TestFlight
npm run ios:build
```

Output `.ipa` berada di:
- `src-tauri/gen/apple/build/arm64/`

---

## 4. Catatan Penyimpanan & Backup Mobile
- **Database SQLite:** Otomatis tersimpan di sandbox aplikasi (`app_data_dir/veloledger.sqlite`) dengan fitur `rusqlite` `bundled`.
- **In-App Backup Vault:** Pada Android/iOS (dan juga Desktop), menu **Pengaturan → Backup & Restore → Quick Snapshot** menyimpan file `.vlb` langsung ke `<app_data_dir>/backups/` tanpa terhalang pembatasan `content://` URI.
- **Ekspor Laporan (Excel/CSV):** Tersimpan aman ke `document_dir/VeloLedger/` (fallback `app_cache_dir/exports/`). Untuk CSV di perangkat mobile, sistem otomatis memunculkan native **Share Sheet** bila didukung oleh WebView.
- **Login Awal:** Pastikan segera mengganti password admin awal setelah pertama kali masuk ke brankas VeloLedger.
