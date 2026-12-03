# VeloLedger

**VeloLedger v1.0.0** — Modern, high-speed, offline-first desktop accounting application built with **Tauri v2**, **Rust**, **SQLite**, **React/TypeScript**, and **Tailwind CSS**.

## Highlights
- **Atomic Double-Entry Engine (`i64` Minor Units):** Zero floating-point rounding drift across General Journal, Opening Balances, Banking, Sales, Purchases, and Multi-Currency invoices.
- **Perpetual Moving-Average Inventory:** Automated COGS & PPN Keluaran/Masukan postings, stock opname, and low-stock alerts.
- **Financial Reports & Auditor:** Trial Balance, Profit & Loss, Balance Sheet, Cash Flow, General Ledger, AR/AP Aging, Inventory Valuation, Company Data Auditor, plus native `.xlsx` and Print/PDF exports.
- **Enterprise Security & RBAC:** Argon2id local authentication, Role-Based Access Control (`Admin`, `Accountant`, `Cashier`, `Viewer`), Audit Trail, Period Locks, Year-End Closing, and `.vlb` Online Backup/Restore.
- **Bilingual UI (`ID | EN`) & Guided Bento-Grid:** Clean Light/Dark Mode workspace with Command Palette (`Ctrl+K`) and full keyboard shortcuts.

## Cross-Platform Installers (Windows, macOS, Linux)
Push a version tag (e.g., `v1.0.0`) or run the **Release VeloLedger (Windows, macOS, Linux)** workflow in the **Actions** tab to build:
- **Windows (x64):** `.msi` & `-setup.exe` (NSIS)
- **macOS (Apple Silicon & Intel):** `.dmg`
- **Linux (x64):** `.deb`, `.rpm`, & `.AppImage`

## Documentation
- User Manual (Bahasa Indonesia): [`docs/PANDUAN_PENGGUNA_VELOLEDGER.md`](docs/PANDUAN_PENGGUNA_VELOLEDGER.md) & [`docs/PANDUAN_PENGGUNA_VELOLEDGER.pdf`](docs/PANDUAN_PENGGUNA_VELOLEDGER.pdf)

---

© 2026 **RDN-devApp**. All rights reserved.
