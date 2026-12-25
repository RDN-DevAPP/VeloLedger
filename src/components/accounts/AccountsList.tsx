import { useMemo, useState } from "react";
import {
  Plus,
  Search,
  ChevronDown,
  ChevronRight,
  Lock,
  Link2,
  Pencil,
  Power,
  Trash2,
} from "lucide-react";
import { buildAccountTree } from "../../lib/accountTree";
import { formatMoney } from "../../lib/currency";
import { useI18n } from "../../lib/i18n";
import {
  CLASSIFICATIONS,
  type Account,
  type AccountClassification,
  type LinkedAccount,
  type TaxCode,
} from "../../types/accounting";

interface AccountsListProps {
  accounts: Account[];
  linkedAccounts: LinkedAccount[];
  taxCodes: TaxCode[];
  currencyCode: string;
  onCreateNew: (defaultClass: AccountClassification) => void;
  onEdit: (account: Account) => void;
  onToggleActive: (account: Account) => void;
  onDelete: (account: Account) => void;
}

type FilterTab = "All" | AccountClassification;

export function AccountsList({
  accounts,
  linkedAccounts,
  taxCodes,
  currencyCode,
  onCreateNew,
  onEdit,
  onToggleActive,
  onDelete,
}: AccountsListProps) {
  const { tr } = useI18n();
  const [activeTab, setActiveTab] = useState<FilterTab>("All");
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(true);
  const [collapsedIds, setCollapsedIds] = useState<Set<number>>(new Set());

  const linkedAccountIds = useMemo(() => {
    const set = new Set<number>();
    for (const l of linkedAccounts) {
      if (l.account_id !== null) set.add(l.account_id);
    }
    for (const t of taxCodes) {
      if (t.tax_collected_account_id !== null) set.add(t.tax_collected_account_id);
      if (t.tax_paid_account_id !== null) set.add(t.tax_paid_account_id);
    }
    return set;
  }, [linkedAccounts, taxCodes]);

  const treeNodes = useMemo(() => buildAccountTree(accounts), [accounts]);

  const visibleNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const accById = new Map(accounts.map((a) => [a.id, a]));

    const isHiddenByCollapse = (acc: Account): boolean => {
      if (q) return false; // Always expand search results
      let curr = acc.parent_id;
      let guard = 0;
      while (curr !== null && guard < 20) {
        if (collapsedIds.has(curr)) return true;
        curr = accById.get(curr)?.parent_id ?? null;
        guard++;
      }
      return false;
    };

    return treeNodes.filter(({ account }) => {
      if (activeTab !== "All" && account.classification !== activeTab) return false;
      if (!showInactive && !account.is_active) return false;
      if (isHiddenByCollapse(account)) return false;
      if (q) {
        return (
          account.code.toLowerCase().includes(q) ||
          account.name.toLowerCase().includes(q) ||
          account.sub_type.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [treeNodes, accounts, activeTab, showInactive, collapsedIds, search]);

  const toggleCollapse = (id: number) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const classLabel = (key: string) => {
    switch (key) {
      case "Asset": return tr("Aset", "Asset");
      case "Liability": return tr("Kewajiban", "Liability");
      case "Equity": return tr("Ekuitas", "Equity");
      case "Income": return tr("Pendapatan", "Income");
      case "CostOfSales": return tr("HPP", "Cost of Sales");
      case "Expense": return tr("Beban", "Expense");
      case "OtherIncome": return tr("Pend. Lain", "Other Income");
      case "OtherExpense": return tr("Beban Lain", "Other Expense");
      default: return key;
    }
  };

  const tabs: { id: FilterTab; label: string }[] = [
    { id: "All", label: tr("Semua Akun", "All Accounts") },
    ...CLASSIFICATIONS.map((c) => ({ id: c.key as FilterTab, label: classLabel(c.key) })),
  ];

  return (
    <div className="space-y-4">
      {/* Classification Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                active
                  ? "bg-[#0F172A] text-white shadow-sm"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-3.5 sm:px-4 py-3 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
          <div className="relative flex-1 w-full sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Cari kode, nama, atau sub-tipe akun...", "Filter by code, name, or sub-type...")}
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/15"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 select-none cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="accent-[#10B981] rounded"
            />
            <span>{tr("Tampilkan Nonaktif", "Show Inactive")}</span>
          </label>
        </div>

        <button
          onClick={() => onCreateNew(activeTab === "All" ? "Asset" : activeTab)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] transition-colors shadow-sm w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" />
          {tr("Akun Baru", "New Account")}
        </button>
      </div>

      {/* Mobile Stacked Bento Cards */}
      <div className="md:hidden space-y-2.5">
        {visibleNodes.length === 0 ? (
          <div className="bento-card p-8 text-center text-sm text-slate-400">
            {tr("Tidak ada akun yang cocok dengan filter.", "No accounts match your filter.")}
          </div>
        ) : (
          visibleNodes.map((node) => {
            const { account, hasChildren, rollupCurrentBalance } = node;
            const isHeader = account.account_type === "Header";
            const isLinked = linkedAccountIds.has(account.id);
            const cannotDelete = account.is_locked || isLinked || hasChildren;
            return (
              <div
                key={`m-${account.id}`}
                onClick={() => onEdit(account)}
                className={`bento-card p-3.5 cursor-pointer active:scale-[0.99] transition-transform ${
                  isHeader ? "bg-slate-50/90" : ""
                } ${!account.is_active ? "opacity-60" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-financial text-xs font-bold text-[#0F172A]">
                        {account.code}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                          account.is_active
                            ? "bg-emerald-50 text-[#059669]"
                            : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {account.is_active ? tr("Aktif", "Active") : tr("Nonaktif", "Inactive")}
                      </span>
                      {isHeader && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#0F172A]/10 text-[#0F172A]">
                          {tr("Induk", "Header")}
                        </span>
                      )}
                      {account.is_locked && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-[#D97706]">
                          {tr("Sistem", "System")}
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-sm mt-1 truncate ${
                        isHeader ? "font-bold text-[#0F172A]" : "font-medium text-slate-700"
                      }`}
                    >
                      {account.name}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {isHeader ? account.classification : account.sub_type || account.classification}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`font-financial text-xs font-bold ${
                        isHeader
                          ? "text-[#0F172A]"
                          : rollupCurrentBalance > 0
                            ? "text-[#059669]"
                            : rollupCurrentBalance < 0
                              ? "text-rose-600"
                              : "text-slate-500"
                      }`}
                    >
                      {formatMoney(rollupCurrentBalance, currencyCode)}
                    </p>
                    <div
                      className="flex items-center justify-end gap-1 mt-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() => onEdit(account)}
                        className="p-2 rounded-lg text-slate-400 hover:bg-slate-100"
                        aria-label="Edit"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onToggleActive(account)}
                        disabled={account.is_locked || (account.is_active && isLinked)}
                        className="p-2 rounded-lg text-slate-400 hover:bg-amber-50 disabled:opacity-30"
                        aria-label="Toggle active"
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDelete(account)}
                        disabled={cannotDelete}
                        className="p-2 rounded-lg text-slate-400 hover:bg-rose-50 disabled:opacity-30"
                        aria-label="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Hierarchical Table (Tablet & Desktop) */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-5 pr-3 w-36">Account Code</th>
                <th className="py-3 px-3">Account Name</th>
                <th className="py-3 px-3 w-40">Type / Sub-Type</th>
                <th className="py-3 px-3 w-24">Status</th>
                <th className="py-3 px-4 text-right w-48">Current Balance</th>
                <th className="py-3 pl-3 pr-5 text-right w-32">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {visibleNodes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 text-sm">
                    No accounts match your filter.
                  </td>
                </tr>
              ) : (
                visibleNodes.map((node) => {
                  const { account, depth, hasChildren, rollupCurrentBalance } = node;
                  const isHeader = account.account_type === "Header";
                  const isCollapsed = collapsedIds.has(account.id);
                  const isLinked = linkedAccountIds.has(account.id);
                  const cannotDelete = account.is_locked || isLinked || hasChildren;

                  const indentPx = Math.min(depth, 4) * 20;

                  return (
                    <tr
                      key={account.id}
                      className={`group transition-colors ${
                        isHeader
                          ? "bg-slate-50/70 hover:bg-slate-100/70"
                          : "bg-white hover:bg-[#F8FAFC]"
                      } ${!account.is_active ? "opacity-55" : ""}`}
                    >
                      {/* Account Code */}
                      <td className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                        <div
                          className="flex items-center gap-1.5"
                          style={{ paddingLeft: `${indentPx}px` }}
                        >
                          {isHeader && hasChildren ? (
                            <button
                              onClick={() => toggleCollapse(account.id)}
                              className="p-0.5 rounded hover:bg-slate-200/80 text-slate-500"
                              aria-label={isCollapsed ? "Expand header" : "Collapse header"}
                            >
                              {isCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : (
                            <span className="w-4 inline-block" />
                          )}
                          <span
                            className={`font-financial text-xs ${
                              isHeader
                                ? "font-bold text-[#0F172A]"
                                : "font-medium text-slate-700"
                            }`}
                          >
                            {account.code}
                          </span>
                        </div>
                      </td>

                      {/* Account Name */}
                      <td className="py-2.5 px-3">
                        <div
                          className="flex items-center gap-2 min-w-0"
                          style={{ paddingLeft: `${indentPx}px` }}
                        >
                          <span
                            className={`truncate ${
                              isHeader
                                ? "font-bold text-[#0F172A]"
                                : "font-medium text-slate-700"
                            }`}
                          >
                            {account.name}
                          </span>
                          {account.is_locked && (
                            <span
                              title="Locked system account"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-[#D97706] border border-amber-200/80 shrink-0"
                            >
                              <Lock className="w-2.5 h-2.5" />
                              System
                            </span>
                          )}
                          {isLinked && (
                            <span
                              title="Used in Linked Accounts or Tax Codes"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 shrink-0"
                            >
                              <Link2 className="w-2.5 h-2.5" />
                              Linked
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Type / Sub-type */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {isHeader ? (
                          <span className="inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#0F172A]/5 text-[#0F172A]">
                            Header
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500">{account.sub_type || account.classification}</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {account.is_active ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#059669]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                            Inactive
                          </span>
                        )}
                      </td>

                      {/* Balance (Header Rollup vs Detail Balance) */}
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <span
                          className={`font-financial text-xs ${
                            isHeader
                              ? "font-bold text-[#0F172A]"
                              : rollupCurrentBalance > 0
                              ? "font-medium text-[#059669]"
                              : rollupCurrentBalance < 0
                              ? "font-medium text-rose-600"
                              : "text-slate-500"
                          }`}
                        >
                          {formatMoney(rollupCurrentBalance, currencyCode)}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => onEdit(account)}
                            title="Edit account"
                            className="p-1.5 rounded-md text-slate-400 hover:text-[#0F172A] hover:bg-slate-100 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onToggleActive(account)}
                            disabled={account.is_locked || (account.is_active && isLinked)}
                            title={
                              account.is_locked
                                ? "Locked system account cannot be deactivated"
                                : account.is_active && isLinked
                                ? "Reassign linked account before deactivating"
                                : account.is_active
                                ? "Deactivate account"
                                : "Reactivate account"
                            }
                            className="p-1.5 rounded-md text-slate-400 hover:text-[#D97706] hover:bg-amber-50 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onDelete(account)}
                            disabled={cannotDelete}
                            title={
                              cannotDelete
                                ? "Cannot delete locked, linked, or parent Header accounts"
                                : "Delete account"
                            }
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
