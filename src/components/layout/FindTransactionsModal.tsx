import { useCallback, useEffect, useState } from "react";
import { Search, X, FileText, ArrowLeft } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatMoney } from "../../lib/currency";
import { CurrencyInput } from "../common/CurrencyInput";
import type {
  Account,
  Card,
  FoundTransactionRow,
  JournalEntryDetail,
} from "../../types/accounting";

interface FindTransactionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  cards: Card[];
  currencyCode: string;
}

export function FindTransactionsModal({
  isOpen,
  onClose,
  accounts,
  cards,
  currencyCode,
}: FindTransactionsModalProps) {
  const [search, setSearch] = useState("");
  const [sourceModule, setSourceModule] = useState("All");
  const [accountId, setAccountId] = useState<number | null>(null);
  const [cardId, setCardId] = useState<number | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [exactAmount, setExactAmount] = useState(0);
  const [useExactAmount, setUseExactAmount] = useState(false);

  const [results, setResults] = useState<FoundTransactionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inspectDetail, setInspectDetail] = useState<JournalEntryDetail | null>(null);

  const runSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.findTransactions({
        search: search || undefined,
        source_module: sourceModule,
        account_id: accountId,
        card_id: cardId,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        exact_amount: useExactAmount && exactAmount > 0 ? exactAmount : null,
      });
      setResults(list);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, sourceModule, accountId, cardId, startDate, endDate, useExactAmount, exactAmount]);

  useEffect(() => {
    if (isOpen) {
      setInspectDetail(null);
      runSearch();
    }
  }, [isOpen, runSearch]);

  if (!isOpen) return null;

  const detailAccounts = accounts.filter((a) => a.account_type === "Detail");

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white rounded-2xl border border-slate-200 shadow-elevated overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#0F172A] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Search className="w-4 h-4 text-[#10B981]" />
            <div>
              <h3 className="text-sm font-bold">Find Transactions (Global Ledger Search)</h3>
              <p className="text-[11px] text-slate-400">
                Search across General Journals, Banking, Sales, Purchases & Inventory
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {inspectDetail ? (
          <div className="p-6 overflow-y-auto space-y-4">
            <button
              onClick={() => setInspectDetail(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0F172A]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Search Results
            </button>

            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#10B981]" />
                  <span className="font-financial font-bold text-[#0F172A]">
                    {inspectDetail.entry.journal_no}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">
                    {inspectDetail.entry.source_module}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {inspectDetail.entry.date} · {inspectDetail.entry.memo || "No memo"}
                  {inspectDetail.entry.card_name ? ` · ${inspectDetail.entry.card_name}` : ""}
                </p>
              </div>
              <span className="font-financial text-sm font-bold text-[#0F172A]">
                {formatMoney(inspectDetail.entry.total_debit, currencyCode)}
              </span>
            </div>

            <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] font-semibold uppercase text-slate-500">
                  <th className="py-2 pr-2">Account</th>
                  <th className="py-2 px-2">Memo</th>
                  <th className="py-2 px-2 text-right w-36">Debit</th>
                  <th className="py-2 pl-2 text-right w-36">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {inspectDetail.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-2">
                      <span className="font-financial font-bold mr-2">{l.account_code}</span>
                      {l.account_name}
                    </td>
                    <td className="py-2 px-2 text-slate-500">{l.line_memo || "—"}</td>
                    <td className="py-2 px-2 text-right font-financial">
                      {l.debit > 0 ? formatMoney(l.debit, currencyCode) : "—"}
                    </td>
                    <td className="py-2 pl-2 text-right font-financial">
                      {l.credit > 0 ? formatMoney(l.credit, currencyCode) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        ) : (
          <>
            {/* Filter Controls */}
            <div className="p-4 bg-[#F8FAFC] border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                  Keyword (Doc / Ref / Memo / Card)
                </label>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search..."
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-[#0F172A]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                  Module
                </label>
                <select
                  value={sourceModule}
                  onChange={(e) => setSourceModule(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  <option value="All">All Modules</option>
                  <option value="General">General</option>
                  <option value="Banking">Banking</option>
                  <option value="Sales">Sales</option>
                  <option value="Purchases">Purchases</option>
                  <option value="Inventory">Inventory</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                  Account
                </label>
                <select
                  value={accountId ?? ""}
                  onChange={(e) =>
                    setAccountId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-financial"
                >
                  <option value="">All Accounts</option>
                  {detailAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                  Contact Card
                </label>
                <select
                  value={cardId ?? ""}
                  onChange={(e) =>
                    setCardId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  <option value="">All Contacts</option>
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.card_code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-financial"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-financial"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 text-[10px] font-semibold uppercase text-slate-400 mb-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useExactAmount}
                    onChange={(e) => setUseExactAmount(e.target.checked)}
                    className="accent-[#10B981] rounded"
                  />
                  <span>Match Exact Amount</span>
                </label>
                <CurrencyInput
                  disabled={!useExactAmount}
                  valueMinor={exactAmount}
                  currencyCode={currencyCode}
                  onChangeMinor={(v) => setExactAmount(Math.max(0, v))}
                />
              </div>
            </div>

            {error && (
              <div className="px-6 py-2 bg-rose-50 text-xs text-rose-600">{error}</div>
            )}

            {/* Results Table */}
            <div className="flex-1 overflow-y-auto overflow-x-auto">
              <table className="w-full min-w-[520px] text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-white border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-2.5 pl-6 pr-2 w-24">Date</th>
                    <th className="py-2.5 px-2 w-32">Doc No</th>
                    <th className="py-2.5 px-2 w-24">Module</th>
                    <th className="py-2.5 px-2">Memo & Contact</th>
                    <th className="py-2.5 pl-2 pr-6 text-right w-40">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        Searching transactions...
                      </td>
                    </tr>
                  ) : results.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        No transactions match your criteria.
                      </td>
                    </tr>
                  ) : (
                    results.map((row) => (
                      <tr
                        key={row.journal_entry_id}
                        onClick={() =>
                          api
                            .getJournalEntryDetail(row.journal_entry_id)
                            .then((d) => setInspectDetail(d))
                            .catch(() => {})
                        }
                        className={`cursor-pointer hover:bg-[#F8FAFC] ${
                          row.status === "Void" ? "opacity-50" : ""
                        }`}
                      >
                        <td className="py-2.5 pl-6 pr-2 font-financial text-slate-600">
                          {row.date}
                        </td>
                        <td className="py-2.5 px-2 font-financial font-bold text-[#0F172A]">
                          {row.journal_no}
                        </td>
                        <td className="py-2.5 px-2">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                            {row.source_module}
                          </span>
                        </td>
                        <td className="py-2.5 px-2">
                          <p className="font-medium text-[#0F172A] truncate">{row.memo || "—"}</p>
                          {row.card_name && (
                            <p className="text-[11px] text-slate-400">{row.card_name}</p>
                          )}
                        </td>
                        <td className="py-2.5 pl-2 pr-6 text-right font-financial font-bold text-[#0F172A]">
                          {formatMoney(row.total_amount, currencyCode)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
