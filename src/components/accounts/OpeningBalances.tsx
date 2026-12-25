import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, AlertTriangle, RotateCcw, Save } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { computeLiveOpeningSummary } from "../../lib/accountTree";
import { formatMoney } from "../../lib/currency";
import { useI18n } from "../../lib/i18n";
import { CurrencyInput } from "../common/CurrencyInput";
import { CLASSIFICATIONS, type Account, type OpeningBalanceSummary } from "../../types/accounting";

interface OpeningBalancesProps {
  accounts: Account[];
  currencyCode: string;
  onSaved: (summary: OpeningBalanceSummary) => void;
  onError: (msg: string) => void;
}

export function OpeningBalances({
  accounts,
  currencyCode,
  onSaved,
  onError,
}: OpeningBalancesProps) {
  const { tr } = useI18n();
  const detailAccounts = useMemo(
    () => accounts.filter((a) => a.account_type === "Detail" && a.is_active),
    [accounts]
  );

  const [drafts, setDrafts] = useState<Record<number, number>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const initial: Record<number, number> = {};
    for (const acc of detailAccounts) {
      initial[acc.id] = acc.opening_balance;
    }
    setDrafts(initial);
  }, [detailAccounts]);

  const liveSummary = useMemo(
    () => computeLiveOpeningSummary(accounts, drafts),
    [accounts, drafts]
  );

  const hasChanges = useMemo(
    () => detailAccounts.some((acc) => (drafts[acc.id] ?? acc.opening_balance) !== acc.opening_balance),
    [detailAccounts, drafts]
  );

  const grouped = useMemo(() => {
    return CLASSIFICATIONS.map((cls) => ({
      ...cls,
      items: detailAccounts.filter((a) => a.classification === cls.key),
    })).filter((g) => g.items.length > 0);
  }, [detailAccounts]);

  const handleReset = () => {
    const resetMap: Record<number, number> = {};
    for (const acc of detailAccounts) {
      resetMap[acc.id] = acc.opening_balance;
    }
    setDrafts(resetMap);
  };

  const handleSave = async () => {
    if (!liveSummary.is_balanced) {
      onError(
        tr(
          "Selisih alokasi saldo awal harus tepat Rp 0,00 sebelum disimpan.",
          "Amount Left to be Allocated must equal Rp 0,00 before saving."
        )
      );
      return;
    }
    setSaving(true);
    try {
      const updates = detailAccounts.map((acc) => ({
        account_id: acc.id,
        opening_balance: drafts[acc.id] ?? acc.opening_balance,
      }));
      const savedSummary = await api.saveOpeningBalances(updates);
      onSaved(savedSummary);
    } catch (err) {
      onError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const classLabel = (key: string, fallback: string) => {
    switch (key) {
      case "Asset": return tr("Aset", "Assets");
      case "Liability": return tr("Kewajiban", "Liabilities");
      case "Equity": return tr("Ekuitas", "Equity");
      case "Income": return tr("Pendapatan", "Income");
      case "CostOfSales": return tr("HPP", "Cost of Sales");
      case "Expense": return tr("Beban", "Expenses");
      case "OtherIncome": return tr("Pendapatan Lain", "Other Income");
      case "OtherExpense": return tr("Beban Lain", "Other Expenses");
      default: return fallback;
    }
  };

  return (
    <div className="space-y-5">
      {/* Live Validation Sticky Banner */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 shadow-card transition-all ${
          liveSummary.is_balanced
            ? "bg-white border-emerald-200"
            : "bg-amber-50/70 border-amber-300"
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {liveSummary.is_balanced ? (
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#10B981] shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-[#D97706] shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {tr("Selisih Belum Dialokasikan", "Amount Left to be Allocated")}
              </p>
              <p
                className={`text-xl sm:text-2xl font-bold font-financial mt-0.5 break-words ${
                  liveSummary.is_balanced ? "text-[#10B981]" : "text-[#D97706]"
                }`}
              >
                {formatMoney(liveSummary.amount_left_to_allocate, currencyCode)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {liveSummary.is_balanced
                  ? tr(
                      "Persamaan akuntansi seimbang: Aset = Kewajiban + Ekuitas.",
                      "Accounting equation balanced: Assets = Liabilities + Equity."
                    )
                  : tr(
                      "Sesuaikan saldo awal hingga selisih alokasi tepat Rp 0,00.",
                      "Adjust opening balances until Amount Left to be Allocated equals 0."
                    )}
              </p>
            </div>
          </div>

          {/* Equation Breakdown + Save */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-4 w-full lg:w-auto">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 bg-[#F8FAFC] border border-slate-200/80 rounded-xl px-4 py-2.5">
              <div>
                <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                  {tr("Aset", "Assets")}
                </span>
                <span className="font-financial text-xs font-bold text-[#0F172A]">
                  {formatMoney(liveSummary.total_assets, currencyCode)}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                  {tr("Kewajiban", "Liabilities")}
                </span>
                <span className="font-financial text-xs font-bold text-[#0F172A]">
                  {formatMoney(liveSummary.total_liabilities, currencyCode)}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                  {tr("Ekuitas", "Equity")}
                </span>
                <span className="font-financial text-xs font-bold text-[#059669]">
                  {formatMoney(liveSummary.total_equity, currencyCode)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasChanges && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-50 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {tr("Reset", "Reset")}
                </button>
              )}
              <button
                type="button"
                disabled={saving || !liveSummary.is_balanced || !hasChanges}
                onClick={handleSave}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? tr("Menyimpan...", "Saving...") : tr("Simpan Saldo Awal", "Save Opening Balances")}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Grouped Editable Grid */}
      <div className="space-y-4">
        {grouped.map((group) => {
          const groupTotal = group.items.reduce(
            (sum, acc) => sum + (drafts[acc.id] ?? acc.opening_balance),
            0
          );

          return (
            <div
              key={group.key}
              className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-financial text-xs font-bold px-2 py-0.5 rounded bg-[#0F172A] text-white shrink-0">
                    {group.prefix}-xxxx
                  </span>
                  <h3 className="text-sm font-bold text-[#0F172A] truncate">
                    {classLabel(group.key, group.shortLabel)}
                  </h3>
                  <span className="text-xs text-slate-400 shrink-0">
                    ({group.items.length} {tr("akun", "accounts")})
                  </span>
                </div>
                <span className="font-financial text-xs font-bold text-[#0F172A]">
                  {tr("Subtotal", "Subtotal")}: {formatMoney(groupTotal, currencyCode)}
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {group.items.map((acc) => {
                  const val = drafts[acc.id] ?? acc.opening_balance;
                  const dirty = val !== acc.opening_balance;
                  return (
                    <div
                      key={acc.id}
                      className={`px-4 sm:px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                        dirty ? "bg-emerald-50/30" : "hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-financial text-xs font-semibold text-slate-600 w-20 shrink-0">
                          {acc.code}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#0F172A] truncate">{acc.name}</p>
                          <p className="text-[11px] text-slate-400">{acc.sub_type}</p>
                        </div>
                      </div>
                      <div className="w-full sm:w-56 shrink-0">
                        <CurrencyInput
                          valueMinor={val}
                          currencyCode={currencyCode}
                          onChangeMinor={(nextMinor) =>
                            setDrafts((prev) => ({ ...prev, [acc.id]: nextMinor }))
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
