import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Globe } from "lucide-react";

export type Language = "id" | "en";

const STORAGE_KEY = "veloledger_lang";

export const DICTIONARY = {
  // Navigation & Brand
  "nav.commandCentre": { id: "Pusat Kendali", en: "Command Centre" },
  "nav.accounts": { id: "Akun & Jurnal", en: "Accounts" },
  "nav.banking": { id: "Kas & Bank", en: "Banking" },
  "nav.sales": { id: "Penjualan", en: "Sales" },
  "nav.purchases": { id: "Pembelian", en: "Purchases" },
  "nav.inventory": { id: "Persediaan", en: "Inventory" },
  "nav.cardFile": { id: "Kartu Kontak", en: "Card File" },
  "nav.reports": { id: "Laporan", en: "Reports" },
  "nav.settings": { id: "Pengaturan", en: "Settings" },
  "brand.subtitle": { id: "v1.0.0 · Edisi Produksi", en: "v1.0.0 · Production Suite" },
  "brand.engine": { id: "Mesin SQLite Lokal", en: "SQLite Local Engine" },
  "brand.offlineReady": { id: "Siap Offline", en: "Offline Ready" },

  // TopBar
  "topbar.find": { id: "Cari Transaksi", en: "Find" },
  "topbar.findTooltip": { id: "Cari Transaksi (Ctrl+Shift+F)", en: "Find Transactions (Ctrl+Shift+F)" },
  "topbar.search": { id: "Pencarian cepat...", en: "Search..." },
  "topbar.shortcuts": { id: "Pintasan Keyboard (?)", en: "Keyboard Shortcuts (?)" },
  "topbar.lightMode": { id: "Beralih ke Mode Terang", en: "Switch to Light Mode" },
  "topbar.darkMode": { id: "Beralih ke Mode Gelap", en: "Switch to Dark Mode" },
  "topbar.signOut": { id: "Keluar", en: "Sign Out" },
  "topbar.fy": { id: "TB", en: "FY" },

  // Login Screen
  "login.tagline": { id: "Akuntansi Desktop Offline-First", en: "Offline-First Desktop Accounting" },
  "login.title": { id: "Masuk ke Brankas VeloLedger", en: "Sign in to Vault" },
  "login.subtitle": {
    id: "Kontrol Akses Berbasis Peran & autentikasi lokal Argon2id",
    en: "Role-Based Access Control & Argon2id local authentication",
  },
  "login.username": { id: "Nama Pengguna", en: "Username" },
  "login.usernamePlaceholder": { id: "Masukkan username", en: "Enter username" },
  "login.password": { id: "Kata Sandi", en: "Password" },
  "login.passwordPlaceholder": { id: "Masukkan kata sandi", en: "Enter password" },
  "login.submitting": { id: "Memverifikasi kredensial...", en: "Verifying credentials..." },
  "login.submit": { id: "Masuk", en: "Sign In" },
  "login.securityRec": { id: "Rekomendasi Keamanan", en: "Security Recommendation" },
  "login.securityDesc": {
    id: "Anda masuk menggunakan kata sandi awal. Buat kata sandi pribadi yang kuat sekarang atau lewati untuk sesi ini.",
    en: "You signed in with an initial password. Set a strong personal password now or skip for this session.",
  },
  "login.newPassword": { id: "Kata Sandi Baru (min 6 karakter)", en: "New Password (min 6 chars)" },
  "login.confirmPassword": { id: "Konfirmasi Kata Sandi Baru", en: "Confirm New Password" },
  "login.remindLater": { id: "Ingatkan Nanti", en: "Remind Me Later" },
  "login.updateContinue": { id: "Perbarui & Lanjutkan", en: "Update & Continue" },
  "login.updating": { id: "Memperbarui...", en: "Updating..." },
  "login.footer": {
    id: "© 2026 RDN-devApp. All rights reserved.",
    en: "© 2026 RDN-devApp. All rights reserved.",
  },

  // Command Centre
  "cc.subtitle": { id: "Alur kerja operasional interaktif untuk", en: "Interactive operational flowchart for" },
  "cc.enterPurchase": { id: "Catat Pembelian", en: "Enter Purchase" },
  "cc.enterSale": { id: "Catat Penjualan", en: "Enter Sale" },
  "cc.cashBank": { id: "Kas & Bank", en: "Cash & Bank" },
  "cc.liveBankRegister": { id: "Buku Kas & Bank Langsung", en: "Live Bank Register" },
  "cc.totalAssets": { id: "Total Aset", en: "Total Assets" },
  "cc.stock": { id: "Stok", en: "Stock" },
  "cc.totalLiabilities": { id: "Total Kewajiban", en: "Total Liabilities" },
  "cc.openBills": { id: "tagihan belum lunas", en: "open bill(s)" },
  "cc.totalEquity": { id: "Total Ekuitas", en: "Total Equity" },
  "cc.openInvoices": { id: "faktur belum lunas", en: "open invoice(s)" },

  // Accounts Module
  "accounts.title": { id: "Akun & Jurnal", en: "Accounts" },
  "accounts.subtitle": {
    id: "Daftar Akun (CoA), Saldo Awal, Jurnal Umum, dan Buku Jurnal Transaksi.",
    en: "Chart of Accounts, Opening Balances, General Journal, and Transaction Ledger.",
  },
  "accounts.tabList": { id: "Daftar Akun", en: "Accounts List" },
  "accounts.tabOpening": { id: "Saldo Awal", en: "Opening Balances" },
  "accounts.tabRecord": { id: "Catat Jurnal Umum", en: "Record Journal" },
  "accounts.tabJournal": { id: "Jurnal Transaksi", en: "Transaction Journal" },

  // Banking Module
  "banking.title": { id: "Kas & Bank", en: "Banking" },
  "banking.subtitle": {
    id: "Pengeluaran & Penerimaan Kas, transfer antar-bank, mutasi berjalan, dan rekonsiliasi bank.",
    en: "Spend & Receive Money, inter-bank transfers, live running register, and bank reconciliation.",
  },
  "banking.tabSpend": { id: "Kas Keluar", en: "Spend Money" },
  "banking.tabReceive": { id: "Kas Masuk", en: "Receive Money" },
  "banking.tabTransfer": { id: "Transfer Dana", en: "Transfer Money" },
  "banking.tabRegister": { id: "Buku Kas/Bank", en: "Bank Register" },
  "banking.tabReconcile": { id: "Rekonsiliasi Bank", en: "Reconcile Accounts" },

  // Sales Module
  "sales.title": { id: "Penjualan", en: "Sales" },
  "sales.subtitle": {
    id: "Penawaran, Pesanan, Faktur Pajak dengan HPP perpetual & PPN Keluaran otomatis, dan Penerimaan Piutang.",
    en: "Quotes, Orders, Tax Invoices with automated perpetual COGS & PPN Keluaran, and AR Receipts.",
  },
  "sales.tabEnter": { id: "Buat Penjualan", en: "Enter Sales" },
  "sales.tabReceive": { id: "Terima Pembayaran", en: "Receive Payments" },
  "sales.tabRegister": { id: "Daftar Penjualan", en: "Sales Register" },

  // Purchases Module
  "purchases.title": { id: "Pembelian", en: "Purchases" },
  "purchases.subtitle": {
    id: "Pesanan Pembelian, Tagihan Pemasok (HPP Rata-Rata & PPN Masukan otomatis), dan Pembayaran Hutang.",
    en: "Purchase Orders, Supplier Bills updating Moving Average Cost & PPN Masukan, and AP Disbursements.",
  },
  "purchases.tabEnter": { id: "Buat Pembelian", en: "Enter Purchases" },
  "purchases.tabPay": { id: "Bayar Tagihan", en: "Pay Bills" },
  "purchases.tabRegister": { id: "Daftar Pembelian", en: "Purchases Register" },

  // Inventory Module
  "inventory.title": { id: "Persediaan", en: "Inventory" },
  "inventory.subtitle": {
    id: "Penilaian Rata-Rata Bergerak Perpetual · Total Nilai Stok:",
    en: "Perpetual Moving Average valuation · Total Stock Value:",
  },
  "inventory.tabItems": { id: "Daftar Barang", en: "Items List" },
  "inventory.tabAdjust": { id: "Penyesuaian Stok", en: "Adjust Inventory" },
  "inventory.tabOpname": { id: "Stok Opname", en: "Count Inventory (Opname)" },

  // Card File Module
  "cards.title": { id: "Kartu Kontak", en: "Card File" },
  "cards.subtitle": {
    id: "Direktori terpusat untuk Pelanggan, Pemasok, Karyawan, dan Kontak Pribadi.",
    en: "Central registry for Customers, Suppliers, Employees, and Personal contacts.",
  },
  "cards.newCard": { id: "Kontak Baru", en: "New Card" },
  "cards.all": { id: "Semua Kontak", en: "All Cards" },

  // Reports Module
  "reports.title": { id: "Laporan & Analitik Keuangan", en: "Financial Reports & Analytics" },
  "reports.subtitle": {
    id: "Laporan keuangan standar PSAK/MYOB real-time dengan ekspor Excel (.xlsx), CSV, dan Cetak PDF.",
    en: "Real-time MYOB/PSAK financial statements with native Excel (.xlsx), CSV, and Print/PDF export.",
  },
  "reports.tabAnalysis": { id: "Analisis Bisnis", en: "Business Analysis" },
  "reports.tabPnl": { id: "Laba Rugi", en: "Profit & Loss" },
  "reports.tabBs": { id: "Neraca", en: "Balance Sheet" },
  "reports.tabTb": { id: "Neraca Saldo", en: "Trial Balance" },
  "reports.tabCf": { id: "Arus Kas", en: "Cash Flow" },
  "reports.tabGl": { id: "Buku Besar", en: "General Ledger" },
  "reports.tabAr": { id: "Umur Piutang", en: "AR Aging" },
  "reports.tabAp": { id: "Umur Hutang", en: "AP Aging" },
  "reports.tabInv": { id: "Valuasi Stok", en: "Inventory Valuation" },
  "reports.exportExcel": { id: "Ekspor Excel (.xlsx)", en: "Export Excel (.xlsx)" },
  "reports.printPdf": { id: "Cetak / PDF", en: "Print / PDF" },
  "reports.preparedBy": { id: "Dibuat Oleh", en: "Prepared By" },
  "reports.reviewedBy": { id: "Diperiksa Oleh", en: "Reviewed By" },
  "reports.approvedBy": { id: "Disetujui Oleh", en: "Approved By" },
  "reports.accountingStaff": { id: "Staf Akuntansi", en: "Accounting Staff" },
  "reports.financeManager": { id: "Manajer Keuangan", en: "Finance Manager" },
  "reports.director": { id: "Direktur", en: "Director" },

  // Settings Module
  "settings.title": { id: "Pengaturan & Administrasi", en: "Settings & Administration" },
  "settings.subtitle": {
    id: "Kode pajak, akun tertaut, kurs multi-mata uang, cadangan database, tutup buku, pengguna RBAC & jejak audit.",
    en: "Tax codes, linked accounts, multi-currency rates, backups, fiscal closing, RBAC users & audit trail.",
  },
  "settings.tabTax": { id: "Kode Pajak", en: "Tax Codes" },
  "settings.tabLinked": { id: "Akun Tertaut", en: "Linked Accounts" },
  "settings.tabCurrencies": { id: "Mata Uang", en: "Currencies" },
  "settings.tabAuditor": { id: "Auditor Data", en: "Data Auditor" },
  "settings.tabCompany": { id: "Profil Perusahaan", en: "Company Profile" },
  "settings.tabBackup": { id: "Cadangkan & Pulihkan", en: "Backup & Restore" },
  "settings.tabYearEnd": { id: "Tutup Buku & Kunci", en: "Year-End & Locks" },
  "settings.tabUsers": { id: "Pengguna & RBAC", en: "Users & RBAC" },
  "settings.tabAudit": { id: "Jejak Audit", en: "Audit Trail" },

  // Shortcuts Modal
  "shortcuts.title": { id: "Pintasan Keyboard Global", en: "Global Keyboard Shortcuts" },
  "shortcuts.subtitle": {
    id: "Dirancang untuk pencatatan akuntansi cepat berbasis keyboard",
    en: "Built for high-speed keyboard-driven accounting",
  },
  "shortcuts.groupNav": { id: "Navigasi & Pencarian", en: "Navigation & Search" },
  "shortcuts.groupEntry": {
    id: "Entri Akuntansi Cepat (Mode Power-User)",
    en: "Rapid Accounting Entry (Power-User Mode)",
  },
} as const;

export type TranslationKey = keyof typeof DICTIONARY;

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (key: TranslationKey) => string;
  tr: (idText: string, enText: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "id") return saved;
    } catch {
      // ignore
    }
    return "id";
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === "id" ? "en" : "id"));
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => {
      return DICTIONARY[key][lang];
    },
    [lang]
  );

  const tr = useCallback(
    (idText: string, enText: string): string => {
      return lang === "id" ? idText : enText;
    },
    [lang]
  );

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t, tr }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within LanguageProvider");
  }
  return ctx;
}

interface LanguageToggleProps {
  compact?: boolean;
  darkSurface?: boolean;
}

export function LanguageToggle({ compact = false, darkSurface = false }: LanguageToggleProps) {
  const { lang, setLang } = useI18n();

  return (
    <div
      className={`inline-flex items-center rounded-lg border p-0.5 text-[11px] font-semibold select-none ${
        darkSurface
          ? "bg-slate-800/80 border-slate-700 text-slate-300"
          : "bg-[#F8FAFC] border-slate-200 text-slate-600"
      }`}
      title={lang === "id" ? "Bahasa Indonesia / English" : "English / Bahasa Indonesia"}
    >
      {!compact && <Globe className="w-3.5 h-3.5 mx-1.5 text-[#10B981] shrink-0" />}
      <button
        type="button"
        onClick={() => setLang("id")}
        className={`px-2 py-1 rounded-md font-financial transition-all ${
          lang === "id"
            ? "bg-[#10B981] text-white shadow-sm"
            : darkSurface
              ? "text-slate-400 hover:text-white"
              : "text-slate-500 hover:text-[#0F172A]"
        }`}
      >
        ID
      </button>
      <button
        type="button"
        onClick={() => setLang("en")}
        className={`px-2 py-1 rounded-md font-financial transition-all ${
          lang === "en"
            ? "bg-[#10B981] text-white shadow-sm"
            : darkSurface
              ? "text-slate-400 hover:text-white"
              : "text-slate-500 hover:text-[#0F172A]"
        }`}
      >
        EN
      </button>
    </div>
  );
}
