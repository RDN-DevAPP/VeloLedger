import { useCallback, useEffect, useState } from "react";
import { Lock, CalendarCheck2, AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatMoney } from "../../lib/currency";
import type { Company, FiscalLock, YearEndPreview } from "../../types/accounting";

interface YearEndClosingPanelProps {
  company: Company;
  onCompanyUpdated: (company: Company) => void;
  onRefresh: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function YearEndClosingPanel({
  company,
  onCompanyUpdated,
  onRefresh,
  onNotify,
}: YearEndClosingPanelProps) {
  const [locks, setLocks] = useState<FiscalLock[]>([]);
  const [preview, setPreview] = useState<YearEndPreview | null>(null);
  const [loading, setLoading] = useState(true);

  const [lockDateInput, setLockDateInput] = useState(`${company.fiscal_year}-06-30`);
  const [lockNotes, setLockNotes] = useState("");
  const [settingLock, setSettingLock] = useState(false);

  const [closingDate, setClosingDate] = useState(`${company.fiscal_year}-12-31`);
  const [closingMemo, setClosingMemo] = useState(`Fiscal Year ${company.fiscal_year} Closing Entry`);
  const [closingBusy, setClosingBusy] = useState(false);

  const loadData = useCallback(
    async (targetDate?: string) => {
      setLoading(true);
      try {
        const [lockList, prev] = await Promise.all([
          api.listFiscalLocks(),
          api.previewYearEndClosing(targetDate),
        ]);
        setLocks(lockList);
        setPreview(prev);
        if (!targetDate) {
          setClosingDate(prev.closing_date);
          setClosingMemo(`Fiscal Year ${prev.fiscal_year} Closing Entry`);
        }
      } catch (err) {
        onNotify("error", "Could not load fiscal closing data", extractErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSetLockDate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingLock(true);
    try {
      const created = await api.setLockDate({
        lock_date: lockDateInput,
        notes: lockNotes.trim() || "Manual period lock",
      });
      setLockNotes("");
      await loadData(closingDate);
      onNotify(
        "success",
        "Period Lock Activated",
        `Transactions on or before ${created.lock_date} are now locked.`
      );
    } catch (err) {
      onNotify("error", "Period Lock Failed", extractErrorMessage(err));
    } finally {
      setSettingLock(false);
    }
  };

  const handleCloseFiscalYear = async () => {
    if (!preview) return;
    const confirmed = window.confirm(
      `Execute Year-End Closing for FY ${preview.fiscal_year} as of ${closingDate}?\n\n` +
        `• Accounts to close: ${preview.accounts_to_close_count}\n` +
        `• Net Profit / (Loss) transferred to ${preview.retained_earnings_account_code} ${preview.retained_earnings_account_name}: ${formatMoney(
          preview.net_profit,
          company.currency_code
        )}\n` +
        `• Fiscal year will advance to FY ${preview.fiscal_year + 1}\n` +
        `• Period lock will be enforced through ${closingDate}\n\n` +
        `Recommendation: Create a Backup (.vlb) before closing. Proceed?`
    );
    if (!confirmed) return;

    setClosingBusy(true);
    try {
      const res = await api.closeFiscalYear({
        closing_date: closingDate,
        memo: closingMemo.trim() || undefined,
      });
      const updatedCompany = await api.getActiveCompany();
      if (updatedCompany) {
        onCompanyUpdated(updatedCompany);
      }
      await onRefresh();
      await loadData();
      onNotify(
        "success",
        `FY ${preview.fiscal_year} Closed (${res.closing_journal_no})`,
        `Transferred ${formatMoney(
          res.net_profit_transferred,
          company.currency_code
        )} to Retained Earnings. Active year is now FY ${res.new_fiscal_year}.`
      );
    } catch (err) {
      onNotify("error", "Year-End Closing Failed", extractErrorMessage(err));
    } finally {
      setClosingBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Year-End Closing Wizard Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0F172A] text-white flex items-center justify-center">
              <CalendarCheck2 className="w-4 h-4 text-[#10B981]" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                Start a New Financial Year (Year-End Closing Wizard)
              </h3>
              <p className="text-xs text-slate-500">
                Zeros all Income, COGS, and Expense accounts into Retained Earnings and rolls FY{" "}
                {company.fiscal_year} → FY {company.fiscal_year + 1}.
              </p>
            </div>
          </div>

          <button
            onClick={() => loadData(closingDate)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 self-start"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Recalculate Preview
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Closing Entry Date
            </label>
            <input
              type="date"
              value={closingDate}
              onChange={(e) => {
                setClosingDate(e.target.value);
                if (e.target.value.length === 10) loadData(e.target.value);
              }}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 font-financial"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Closing Journal Memo
            </label>
            <input
              type="text"
              value={closingMemo}
              onChange={(e) => setClosingMemo(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
          </div>
        </div>

        {loading || !preview ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Calculating closing balances...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5">
                <p className="text-[11px] font-semibold text-slate-500">Total Revenue (To Zero)</p>
                <p className="text-base font-bold font-financial text-[#0F172A] mt-1">
                  {formatMoney(preview.total_income, company.currency_code)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5">
                <p className="text-[11px] font-semibold text-slate-500">
                  Total COGS &amp; Expenses (To Zero)
                </p>
                <p className="text-base font-bold font-financial text-[#0F172A] mt-1">
                  {formatMoney(preview.total_expenses, company.currency_code)}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5">
                <p className="text-[11px] font-semibold text-emerald-700">
                  Net Profit → {preview.retained_earnings_account_code}{" "}
                  {preview.retained_earnings_account_name}
                </p>
                <p
                  className={`text-base font-bold font-financial mt-1 ${
                    preview.net_profit >= 0 ? "text-emerald-700" : "text-rose-600"
                  }`}
                >
                  {formatMoney(preview.net_profit, company.currency_code)}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                {preview.accounts_to_close_count > 0 ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />
                    <span>
                      Will post closing journal (<span className="font-financial">CL-YYYY-0001</span>
                      ) across <strong>{preview.accounts_to_close_count}</strong> P&amp;L accounts and
                      lock period through <span className="font-financial">{closingDate}</span>.
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>All P&amp;L accounts currently have zero balance through {closingDate}.</span>
                  </>
                )}
              </div>

              <button
                onClick={handleCloseFiscalYear}
                disabled={closingBusy || preview.accounts_to_close_count === 0}
                className="px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold transition-all disabled:opacity-40 shrink-0"
              >
                {closingBusy ? "Closing Fiscal Year..." : `Close FY ${preview.fiscal_year}`}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Period Lock Section */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
        <div className="flex items-center gap-2 mb-3">
          <Lock className="w-4 h-4 text-[#D97706]" />
          <h3 className="text-sm font-bold text-[#0F172A]">Lock Period (Prevent Backdated Edits)</h3>
        </div>
        <form onSubmit={handleSetLockDate} className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-5">
          <input
            type="date"
            value={lockDateInput}
            onChange={(e) => setLockDateInput(e.target.value)}
            required
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 font-financial"
          />
          <input
            type="text"
            placeholder="Reason / Notes (e.g. Monthly Audit Closed)"
            value={lockNotes}
            onChange={(e) => setLockNotes(e.target.value)}
            className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-200"
          />
          <button
            type="submit"
            disabled={settingLock}
            className="px-4 py-2 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-semibold disabled:opacity-50"
          >
            {settingLock ? "Locking..." : "Set Lock Date"}
          </button>
        </form>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <th className="text-left px-4 py-2 font-semibold">Lock Date</th>
                <th className="text-left px-4 py-2 font-semibold">Closing Journal</th>
                <th className="text-left px-4 py-2 font-semibold">Closed By</th>
                <th className="text-left px-4 py-2 font-semibold">Notes</th>
                <th className="text-left px-4 py-2 font-semibold">Recorded At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {locks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    No active period locks. All dates are currently open for posting.
                  </td>
                </tr>
              ) : (
                locks.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 font-financial font-bold text-[#0F172A]">
                      {l.lock_date}
                    </td>
                    <td className="px-4 py-2.5 font-financial text-[#10B981]">
                      {l.closing_journal_no ?? "—"}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{l.closed_by_username ?? "system"}</td>
                    <td className="px-4 py-2.5 text-slate-600">{l.notes || "—"}</td>
                    <td className="px-4 py-2.5 font-financial text-slate-500">
                      {l.created_at.slice(0, 16).replace("T", " ")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
