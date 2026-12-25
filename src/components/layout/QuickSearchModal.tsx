import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X, BookOpen, ArrowRight } from "lucide-react";
import { formatMoney } from "../../lib/currency";
import { useI18n } from "../../lib/i18n";
import type { Account, NavModule } from "../../types/accounting";

interface QuickSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  currencyCode: string;
  onSelectAccount: (account: Account) => void;
  onNavigate: (module: NavModule, subTab?: string) => void;
}

export function QuickSearchModal({
  isOpen,
  onClose,
  accounts,
  currencyCode,
  onSelectAccount,
  onNavigate,
}: QuickSearchModalProps) {
  const { tr } = useI18n();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const quickNav: { label: string; subtitle: string; target: NavModule; subTab?: string }[] = [
    {
      label: tr("Buat Penjualan (Faktur / Penawaran)", "Enter Sales (Invoice / Quote)"),
      subtitle: tr("Buat faktur pelanggan lengkap dengan HPP & PPN otomatis", "Create customer invoice with perpetual COGS & PPN"),
      target: "sales",
      subTab: "enter",
    },
    {
      label: tr("Terima Pembayaran Pelanggan", "Receive Customer Payments"),
      subtitle: tr("Alokasikan pembayaran terhadap faktur piutang terbuka", "Allocate receipts against open sales invoices"),
      target: "sales",
      subTab: "receive-payments",
    },
    {
      label: tr("Catat Pembelian (Tagihan / PO)", "Enter Purchases (Bill / PO)"),
      subtitle: tr("Input tagihan pemasok & perbarui HPP Rata-Rata Bergerak", "Record supplier bill & update Moving Average Cost"),
      target: "purchases",
      subTab: "enter",
    },
    {
      label: tr("Bayar Tagihan Pemasok", "Pay Supplier Bills"),
      subtitle: tr("Catat pembayaran atas tagihan utang yang terbuka", "Disburse payments against open AP bills"),
      target: "purchases",
      subTab: "pay-bills",
    },
    {
      label: tr("Persediaan & Kartu Stok", "Inventory Items & Stock Card"),
      subtitle: tr("Kelola barang, valuasi stok, dan Stok Opname", "Manage SKUs, stock valuation, and Stock Opname"),
      target: "inventory",
      subTab: "items",
    },
    {
      label: tr("Catat Jurnal Umum", "Record Journal Entry"),
      subtitle: tr("Posting entri Jurnal Umum (GJ) manual", "Post a manual General Journal entry (GJ)"),
      target: "accounts",
      subTab: "record-journal",
    },
    {
      label: tr("Rekonsiliasi Rekening Bank", "Reconcile Accounts"),
      subtitle: tr("Cocokkan mutasi rekening koran dengan buku besar", "Match bank statement to ledger lines"),
      target: "banking",
      subTab: "reconcile",
    },
  ];

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const filteredAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return accounts.slice(0, 6);
    return accounts
      .filter(
        (a) =>
          a.code.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          a.classification.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [accounts, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-[2px] flex items-start justify-center pt-16 sm:pt-20 px-3.5 sm:px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-elevated overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
            }}
            placeholder={tr(
              "Cari kode akun (mis. 1-1120), nama, atau buka menu...",
              "Search account code (e.g. 1-1120), name, or jump to workflow..."
            )}
            className="flex-1 min-w-0 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-md shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[440px] overflow-y-auto p-2">
          {!query.trim() && (
            <div className="mb-2">
              <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {tr("Pintasan Alur Kerja", "Quick Workflows")}
              </p>
              {quickNav.map((item) => (
                <button
                  key={`${item.target}-${item.subTab ?? ""}`}
                  onClick={() => {
                    onNavigate(item.target, item.subTab);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-[#F8FAFC] text-left transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] truncate">{item.label}</p>
                    <p className="text-xs text-slate-500 truncate">{item.subtitle}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-300 shrink-0" />
                </button>
              ))}
            </div>
          )}

          <div>
            <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {tr("Daftar Akun", "Accounts")} ({filteredAccounts.length})
            </p>
            {filteredAccounts.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-slate-400">
                {tr("Tidak ada akun yang cocok.", "No matching accounts found.")}
              </p>
            ) : (
              filteredAccounts.map((acc) => (
                <button
                  key={acc.id}
                  onClick={() => {
                    onSelectAccount(acc);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-[#F8FAFC] text-left transition-colors"
                >
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <BookOpen
                      className={`w-4 h-4 shrink-0 ${
                        acc.account_type === "Header" ? "text-[#0F172A]" : "text-slate-400"
                      }`}
                    />
                    <span className="font-financial text-xs font-semibold text-[#0F172A] bg-slate-100 px-2 py-0.5 rounded shrink-0">
                      {acc.code}
                    </span>
                    <span className="text-sm text-slate-700 truncate">{acc.name}</span>
                  </div>
                  <span className="font-financial text-xs font-medium text-slate-600 shrink-0 ml-2">
                    {acc.account_type === "Detail"
                      ? formatMoney(acc.current_balance, currencyCode)
                      : tr("Induk", "Header")}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
