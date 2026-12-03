import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X, BookOpen, ArrowRight } from "lucide-react";
import { formatMoney } from "../../lib/currency";
import type { Account, NavModule } from "../../types/accounting";

interface QuickSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  currencyCode: string;
  onSelectAccount: (account: Account) => void;
  onNavigate: (module: NavModule, subTab?: string) => void;
}

const QUICK_NAV: { label: string; subtitle: string; target: NavModule; subTab?: string }[] = [
  { label: "Enter Sales (Invoice / Quote)", subtitle: "Create customer invoice with perpetual COGS & PPN", target: "sales", subTab: "enter" },
  { label: "Receive Customer Payments", subtitle: "Allocate receipts against open sales invoices", target: "sales", subTab: "receive-payments" },
  { label: "Enter Purchases (Bill / PO)", subtitle: "Record supplier bill & update Moving Average Cost", target: "purchases", subTab: "enter" },
  { label: "Pay Supplier Bills", subtitle: "Disburse payments against open AP bills", target: "purchases", subTab: "pay-bills" },
  { label: "Inventory Items & Kartu Stok", subtitle: "Manage SKUs, stock valuation, and Stock Opname", target: "inventory", subTab: "items" },
  { label: "Record Journal Entry", subtitle: "Post a manual General Journal entry (GJ)", target: "accounts", subTab: "record-journal" },
  { label: "Reconcile Accounts", subtitle: "Match bank statement to ledger lines", target: "banking", subTab: "reconcile" },
];

export function QuickSearchModal({
  isOpen,
  onClose,
  accounts,
  currencyCode,
  onSelectAccount,
  onNavigate,
}: QuickSearchModalProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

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
      className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-[2px] flex items-start justify-center pt-20 px-4"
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
            placeholder="Search account code (e.g. 1-1120), name, or jump to workflow..."
            className="flex-1 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[440px] overflow-y-auto p-2">
          {!query.trim() && (
            <div className="mb-2">
              <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Quick Workflows
              </p>
              {QUICK_NAV.map((item) => (
                <button
                  key={`${item.target}-${item.subTab ?? ""}`}
                  onClick={() => {
                    onNavigate(item.target, item.subTab);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[#F8FAFC] text-left transition-colors"
                >
                  <div>
                    <p className="text-sm font-medium text-[#0F172A]">{item.label}</p>
                    <p className="text-xs text-slate-500">{item.subtitle}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-300" />
                </button>
              ))}
            </div>
          )}

          <div>
            <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Accounts ({filteredAccounts.length})
            </p>
            {filteredAccounts.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-slate-400">
                No matching accounts found.
              </p>
            ) : (
              filteredAccounts.map((acc) => (
                <button
                  key={acc.id}
                  onClick={() => {
                    onSelectAccount(acc);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[#F8FAFC] text-left transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BookOpen
                      className={`w-4 h-4 shrink-0 ${
                        acc.account_type === "Header" ? "text-[#0F172A]" : "text-slate-400"
                      }`}
                    />
                    <span className="font-financial text-xs font-semibold text-[#0F172A] bg-slate-100 px-2 py-0.5 rounded">
                      {acc.code}
                    </span>
                    <span className="text-sm text-slate-700 truncate">{acc.name}</span>
                  </div>
                  <span className="font-financial text-xs font-medium text-slate-600 shrink-0 ml-3">
                    {acc.account_type === "Detail"
                      ? formatMoney(acc.current_balance, currencyCode)
                      : "Header"}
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
