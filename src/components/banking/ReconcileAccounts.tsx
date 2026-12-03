import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, AlertTriangle, ShieldCheck, History } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatMoney, todayIsoDate } from "../../lib/currency";
import { CurrencyInput } from "../common/CurrencyInput";
import type { Account, ReconciliationWorkspace } from "../../types/accounting";

interface ReconcileAccountsProps {
  accounts: Account[];
  currencyCode: string;
  refreshTrigger: number;
  onReconciled: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function ReconcileAccounts({
  accounts,
  currencyCode,
  refreshTrigger,
  onReconciled,
  onNotify,
}: ReconcileAccountsProps) {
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
  const [statementDate, setStatementDate] = useState(todayIsoDate);
  const [statementBalance, setStatementBalance] = useState(0);
  const [workspace, setWorkspace] = useState<ReconciliationWorkspace | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);

  useEffect(() => {
    if (accountId === null && bankAccounts.length > 0) {
      const preferred = bankAccounts.find((a) => a.code === "1-1120") ?? bankAccounts[0];
      setAccountId(preferred.id);
    }
  }, [bankAccounts, accountId]);

  const loadWorkspace = useCallback(async () => {
    if (accountId === null) return;
    setLoading(true);
    try {
      const ws = await api.getReconciliationWorkspace(accountId, statementDate);
      setWorkspace(ws);
      setSelectedIds(new Set());
    } catch (err) {
      onNotify("error", "Failed to Load Reconciliation", extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [accountId, statementDate, onNotify]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace, refreshTrigger]);

  const summary = useMemo(() => {
    const lastReconciled = workspace?.last_reconciled_balance ?? 0;
    let clearedDeposits = 0;
    let clearedWithdrawals = 0;

    if (workspace) {
      for (const item of workspace.unreconciled_items) {
        if (selectedIds.has(item.line_id)) {
          clearedDeposits += item.deposit;
          clearedWithdrawals += item.withdrawal;
        }
      }
    }

    const calculatedStatementBalance = lastReconciled + clearedDeposits - clearedWithdrawals;
    const outOfBalance = statementBalance - calculatedStatementBalance;

    return {
      lastReconciled,
      clearedDeposits,
      clearedWithdrawals,
      calculatedStatementBalance,
      outOfBalance,
      isBalanced: outOfBalance === 0,
    };
  }, [workspace, selectedIds, statementBalance]);

  const toggleLine = (lineId: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(lineId)) next.delete(lineId);
      else next.add(lineId);
      return next;
    });
  };

  const toggleAll = () => {
    if (!workspace) return;
    if (selectedIds.size === workspace.unreconciled_items.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(workspace.unreconciled_items.map((i) => i.line_id)));
    }
  };

  const handleReconcile = async () => {
    if (accountId === null || !summary.isBalanced) return;
    setCommitting(true);
    try {
      await api.commitBankReconciliation({
        account_id: accountId,
        statement_date: statementDate,
        statement_balance: statementBalance,
        line_ids: Array.from(selectedIds),
      });
      await onReconciled();
      await loadWorkspace();
      onNotify(
        "success",
        "Bank Account Reconciled",
        `Reconciled ${selectedIds.size} item(s) to ${formatMoney(statementBalance, currencyCode)} as of ${statementDate}.`
      );
    } catch (err) {
      onNotify("error", "Reconciliation Failed", extractErrorMessage(err));
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Input Setup Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-card grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Bank Account to Reconcile
          </label>
          <select
            value={accountId ?? ""}
            onChange={(e) =>
              setAccountId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
          >
            {bankAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} — {a.name}
              </option>
            ))}
          </select>
          {workspace?.last_reconciled_date && (
            <p className="text-[11px] text-slate-400 mt-1 font-financial">
              Last reconciled: {workspace.last_reconciled_date}
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Bank Statement Date
          </label>
          <input
            type="date"
            value={statementDate}
            onChange={(e) => setStatementDate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A] focus:outline-none focus:border-[#10B981]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Closing Statement Balance
          </label>
          <CurrencyInput
            valueMinor={statementBalance}
            currencyCode={currencyCode}
            onChangeMinor={setStatementBalance}
          />
        </div>
      </div>

      {/* Live Reconciliation Validation Banner */}
      <div
        className={`rounded-2xl border p-5 shadow-card transition-all ${
          summary.isBalanced
            ? "bg-white border-emerald-200"
            : "bg-amber-50/70 border-amber-300"
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {summary.isBalanced ? (
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#10B981] shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-[#D97706] shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
            )}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Out of Balance
              </p>
              <p
                className={`text-2xl font-bold font-financial mt-0.5 ${
                  summary.isBalanced ? "text-[#10B981]" : "text-[#D97706]"
                }`}
              >
                {formatMoney(summary.outOfBalance, currencyCode)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {selectedIds.size} item(s) cleared · Last Reconciled:{" "}
                <span className="font-financial font-semibold text-slate-700">
                  {formatMoney(summary.lastReconciled, currencyCode)}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="grid grid-cols-2 gap-4 bg-[#F8FAFC] border border-slate-200 rounded-xl px-4 py-2.5">
              <div>
                <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                  Calculated Statement
                </span>
                <span className="font-financial text-xs font-bold text-[#0F172A]">
                  {formatMoney(summary.calculatedStatementBalance, currencyCode)}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                  New Statement Balance
                </span>
                <span className="font-financial text-xs font-bold text-[#059669]">
                  {formatMoney(statementBalance, currencyCode)}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={committing || !summary.isBalanced}
              onClick={handleReconcile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              <ShieldCheck className="w-4 h-4" />
              {committing ? "Reconciling..." : "Reconcile"}
            </button>
          </div>
        </div>
      </div>

      {/* Unreconciled Transactions Checklist */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
        <div className="px-5 py-3 bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Unreconciled Transactions up to {statementDate} (
            {workspace?.unreconciled_items.length ?? 0})
          </h4>
          {workspace && workspace.unreconciled_items.length > 0 && (
            <button
              type="button"
              onClick={toggleAll}
              className="text-xs font-semibold text-[#059669] hover:text-[#047857]"
            >
              {selectedIds.size === workspace.unreconciled_items.length
                ? "Clear All"
                : "Select All"}
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pl-5 pr-2 w-10">
                  <input
                    type="checkbox"
                    checked={
                      Boolean(workspace && workspace.unreconciled_items.length > 0) &&
                      selectedIds.size === workspace?.unreconciled_items.length
                    }
                    onChange={toggleAll}
                    className="accent-[#10B981] rounded"
                  />
                </th>
                <th className="py-2.5 px-2 w-28">Date</th>
                <th className="py-2.5 px-2 w-32">Doc No</th>
                <th className="py-2.5 px-2">Payee / Memo</th>
                <th className="py-2.5 px-2 text-right w-40">Deposit</th>
                <th className="py-2.5 pl-2 pr-5 text-right w-40">Withdrawal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Loading unreconciled items...
                  </td>
                </tr>
              ) : !workspace || workspace.unreconciled_items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400 text-sm">
                    All transactions up to {statementDate} are reconciled!
                  </td>
                </tr>
              ) : (
                workspace.unreconciled_items.map((item) => {
                  const checked = selectedIds.has(item.line_id);
                  return (
                    <tr
                      key={item.line_id}
                      onClick={() => toggleLine(item.line_id)}
                      className={`cursor-pointer transition-colors ${
                        checked ? "bg-emerald-50/50" : "hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <td className="py-2.5 pl-5 pr-2" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLine(item.line_id)}
                          className="accent-[#10B981] rounded"
                        />
                      </td>
                      <td className="py-2.5 px-2 font-financial text-slate-600 whitespace-nowrap">
                        {item.date}
                      </td>
                      <td className="py-2.5 px-2 font-financial font-bold text-[#0F172A] whitespace-nowrap">
                        {item.journal_no}
                      </td>
                      <td className="py-2.5 px-2">
                        <p className="font-semibold text-[#0F172A] truncate">
                          {item.card_name || item.memo || "—"}
                        </p>
                        {item.card_name && item.memo && (
                          <p className="text-[11px] text-slate-400 truncate">{item.memo}</p>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-right font-financial font-medium text-[#059669] whitespace-nowrap">
                        {item.deposit > 0 ? formatMoney(item.deposit, currencyCode) : "—"}
                      </td>
                      <td className="py-2.5 pl-2 pr-5 text-right font-financial font-medium text-[#D97706] whitespace-nowrap">
                        {item.withdrawal > 0 ? formatMoney(item.withdrawal, currencyCode) : "—"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Past Reconciliations */}
      {workspace && workspace.history.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
          <div className="px-5 py-3 bg-[#F8FAFC] border-b border-slate-200 flex items-center gap-2">
            <History className="w-3.5 h-3.5 text-slate-500" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Reconciliation History
            </h4>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {workspace.history.map((h) => (
              <div key={h.id} className="px-5 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="font-financial font-bold text-[#0F172A]">
                    Statement Date: {h.statement_date}
                  </span>
                  <span className="text-slate-400">
                    Reconciled {h.reconciled_at.slice(0, 10)}
                  </span>
                </div>
                <span className="font-financial font-bold text-[#10B981]">
                  {formatMoney(h.statement_balance, currencyCode)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
