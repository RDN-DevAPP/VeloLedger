import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, RefreshCw } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { firstOfMonthIsoDate, formatMoney, todayIsoDate } from "../../lib/currency";
import type { Account, BankRegisterResponse } from "../../types/accounting";

interface BankRegisterProps {
  accounts: Account[];
  currencyCode: string;
  refreshTrigger: number;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function BankRegister({
  accounts,
  currencyCode,
  refreshTrigger,
  onNotify,
}: BankRegisterProps) {
  const bankAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.account_type === "Detail" &&
          a.is_active &&
          (a.sub_type === "Bank" || a.sub_type === "CreditCard")
      ),
    [accounts]
  );

  const [accountId, setAccountId] = useState<number | null>(null);
  const [startDate, setStartDate] = useState(firstOfMonthIsoDate);
  const [endDate, setEndDate] = useState(todayIsoDate);
  const [register, setRegister] = useState<BankRegisterResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (accountId === null && bankAccounts.length > 0) {
      const preferred = bankAccounts.find((a) => a.code === "1-1120") ?? bankAccounts[0];
      setAccountId(preferred.id);
    }
  }, [bankAccounts, accountId]);

  const loadRegister = useCallback(async () => {
    if (accountId === null) return;
    setLoading(true);
    try {
      const res = await api.getBankRegister(accountId, startDate, endDate);
      setRegister(res);
    } catch (err) {
      onNotify("error", "Failed to Load Bank Register", extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [accountId, startDate, endDate, onNotify]);

  useEffect(() => {
    loadRegister();
  }, [loadRegister, refreshTrigger]);

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-card flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[240px]">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Bank / Cash Account
          </label>
          <select
            value={accountId ?? ""}
            onChange={(e) =>
              setAccountId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
            }
            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
          >
            {bankAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} — {a.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">From</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A] focus:outline-none focus:border-[#10B981]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">To</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A] focus:outline-none focus:border-[#10B981]"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setStartDate("");
            setEndDate("");
          }}
          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          All Dates
        </button>

        <button
          type="button"
          onClick={loadRegister}
          className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-[#0F172A] hover:bg-slate-50"
          title="Refresh register"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Summary Strip */}
      {register && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-card">
            <span className="text-[11px] font-medium text-slate-400">Opening Balance</span>
            <p className="font-financial text-sm font-bold text-[#0F172A] mt-1">
              {formatMoney(register.opening_balance_before_range, currencyCode)}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-card">
            <span className="text-[11px] font-medium text-slate-400">Total Deposits</span>
            <p className="font-financial text-sm font-bold text-[#10B981] mt-1">
              {formatMoney(register.total_deposits, currencyCode)}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-card">
            <span className="text-[11px] font-medium text-slate-400">Total Withdrawals</span>
            <p className="font-financial text-sm font-bold text-[#D97706] mt-1">
              {formatMoney(register.total_withdrawals, currencyCode)}
            </p>
          </div>
          <div className="bg-[#0F172A] text-white rounded-xl p-3.5 shadow-card">
            <span className="text-[11px] font-medium text-slate-400">Closing Running Balance</span>
            <p className="font-financial text-sm font-bold text-emerald-400 mt-1">
              {formatMoney(register.closing_balance, currencyCode)}
            </p>
          </div>
        </div>
      )}

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-5 pr-2 w-28">Date</th>
                <th className="py-3 px-2 w-32">Doc No</th>
                <th className="py-3 px-2">Payee / Payer & Memo</th>
                <th className="py-3 px-2 text-right w-36">Deposit</th>
                <th className="py-3 px-2 text-right w-36">Withdrawal</th>
                <th className="py-3 px-3 text-right w-40">Running Balance</th>
                <th className="py-3 pl-2 pr-5 text-center w-16">Rec.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {register && (
                <tr className="bg-slate-50/70 font-medium text-slate-600">
                  <td colSpan={5} className="py-2.5 pl-5 pr-2 italic">
                    Brought Forward Balance
                  </td>
                  <td className="py-2.5 px-3 text-right font-financial font-bold text-[#0F172A]">
                    {formatMoney(register.opening_balance_before_range, currencyCode)}
                  </td>
                  <td></td>
                </tr>
              )}
              {!register || register.rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 text-sm">
                    No posted bank transactions in this date range.
                  </td>
                </tr>
              ) : (
                register.rows.map((row) => (
                  <tr key={row.line_id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-2.5 pl-5 pr-2 font-financial text-slate-600 whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="py-2.5 px-2 font-financial font-bold text-[#0F172A] whitespace-nowrap">
                      {row.journal_no}
                    </td>
                    <td className="py-2.5 px-2">
                      <p className="font-semibold text-[#0F172A] truncate">
                        {row.card_name || row.memo || "—"}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {[row.card_name ? row.memo : null, row.reference_no ? `Ref: ${row.reference_no}` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </td>
                    <td className="py-2.5 px-2 text-right font-financial font-medium text-[#059669] whitespace-nowrap">
                      {row.deposit > 0 ? formatMoney(row.deposit, currencyCode) : "—"}
                    </td>
                    <td className="py-2.5 px-2 text-right font-financial font-medium text-[#D97706] whitespace-nowrap">
                      {row.withdrawal > 0 ? formatMoney(row.withdrawal, currencyCode) : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-right font-financial font-bold text-[#0F172A] whitespace-nowrap">
                      {formatMoney(row.running_balance, currencyCode)}
                    </td>
                    <td className="py-2.5 pl-2 pr-5 text-center">
                      {row.is_reconciled ? (
                        <CheckCircle2 className="w-4 h-4 text-[#10B981] mx-auto" />
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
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
