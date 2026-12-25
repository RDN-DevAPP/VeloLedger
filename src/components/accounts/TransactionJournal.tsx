import { useCallback, useEffect, useState } from "react";
import { Search, X, Ban, CheckCircle2, FileText, ScrollText } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatMoney } from "../../lib/currency";
import { EmptyState } from "../common/EmptyState";
import type { JournalEntryDetail, JournalEntryListItem } from "../../types/accounting";

interface TransactionJournalProps {
  currencyCode: string;
  refreshTrigger: number;
  onVoided: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function TransactionJournal({
  currencyCode,
  refreshTrigger,
  onVoided,
  onNotify,
}: TransactionJournalProps) {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sourceModule, setSourceModule] = useState("All");
  const [search, setSearch] = useState("");
  const [entries, setEntries] = useState<JournalEntryListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<JournalEntryDetail | null>(null);
  const [voiding, setVoiding] = useState(false);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listJournalEntries({
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        source_module: sourceModule,
        search: search || undefined,
      });
      setEntries(list);
    } catch (err) {
      onNotify("error", "Failed to Load Journal", extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, sourceModule, search, onNotify]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries, refreshTrigger]);

  const handleInspect = async (id: number) => {
    try {
      const d = await api.getJournalEntryDetail(id);
      setDetail(d);
    } catch (err) {
      onNotify("error", "Failed to Load Entry Detail", extractErrorMessage(err));
    }
  };

  const handleVoid = async (entry: JournalEntryListItem) => {
    setVoiding(true);
    try {
      await api.voidJournalEntry(entry.id);
      await onVoided();
      await loadEntries();
      const updated = await api.getJournalEntryDetail(entry.id);
      setDetail(updated);
      onNotify(
        "warning",
        "Transaction Voided",
        `${entry.journal_no} has been voided and all account balances rolled back.`
      );
    } catch (err) {
      onNotify("error", "Cannot Void Transaction", extractErrorMessage(err));
    } finally {
      setVoiding(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 shadow-card flex flex-wrap items-end gap-3">
        <div className="w-full sm:flex-1 sm:min-w-[200px] min-w-0">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search</label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Journal no, ref, memo, or contact..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-[#0F172A] focus:outline-none focus:border-[#10B981]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Source Module
          </label>
          <select
            value={sourceModule}
            onChange={(e) => setSourceModule(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
          >
            <option value="All">All Modules</option>
            <option value="General">General Journal</option>
            <option value="Banking">Banking</option>
            <option value="Sales">Sales</option>
            <option value="Purchases">Purchases</option>
            <option value="Inventory">Inventory</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A] focus:outline-none focus:border-[#10B981]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A] focus:outline-none focus:border-[#10B981]"
          />
        </div>

        {(startDate || endDate || search || sourceModule !== "All") && (
          <button
            type="button"
            onClick={() => {
              setStartDate("");
              setEndDate("");
              setSourceModule("All");
              setSearch("");
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Clear
          </button>
        )}
      </div>

      {/* Mobile Stacked Bento Cards */}
      <div className="md:hidden space-y-2.5">
        {loading ? (
          <div className="bento-card p-8 text-center text-sm text-slate-400">
            Loading transaction journal...
          </div>
        ) : entries.length === 0 ? (
          <div className="bento-card p-6">
            <EmptyState
              icon={ScrollText}
              title="Belum Ada Jurnal Transaksi"
              description="Tidak ada entri jurnal yang cocok dengan filter tanggal atau modul yang dipilih."
            />
          </div>
        ) : (
          entries.map((entry) => (
            <div
              key={`m-${entry.id}`}
              onClick={() => handleInspect(entry.id)}
              className={`bento-card p-3.5 cursor-pointer active:scale-[0.99] transition-transform ${
                entry.status === "Void" ? "opacity-60" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-financial text-xs font-bold text-[#0F172A]">
                      {entry.journal_no}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        entry.status === "Posted"
                          ? "bg-emerald-50 text-[#059669]"
                          : "bg-rose-50 text-rose-600"
                      }`}
                    >
                      {entry.status}
                    </span>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {entry.source_module}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-[#0F172A] truncate mt-1">
                    {entry.memo || "—"}
                  </p>
                  <p className="text-[11px] font-financial text-slate-400 mt-0.5">
                    {entry.date}
                    {entry.card_name ? ` · ${entry.card_name}` : ""}
                  </p>
                </div>
                <span className="font-financial text-xs font-bold text-[#0F172A] whitespace-nowrap shrink-0">
                  {formatMoney(entry.total_debit, currencyCode)}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Table (Tablet & Desktop) */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-5 pr-3 w-28">Date</th>
                <th className="py-3 px-3 w-36">Journal No</th>
                <th className="py-3 px-3 w-24">Source</th>
                <th className="py-3 px-3">Memo & Contact</th>
                <th className="py-3 px-3 w-24">Status</th>
                <th className="py-3 pl-3 pr-5 text-right w-44">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Loading transaction journal...
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState
                      icon={ScrollText}
                      title="Belum Ada Jurnal Transaksi"
                      description="Tidak ada entri jurnal yang cocok dengan filter tanggal atau modul yang dipilih."
                    />
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr
                    key={entry.id}
                    onClick={() => handleInspect(entry.id)}
                    className={`cursor-pointer hover:bg-[#F8FAFC] transition-colors ${
                      entry.status === "Void" ? "opacity-55" : ""
                    }`}
                  >
                    <td className="py-3 pl-5 pr-3 font-financial text-xs text-slate-600 whitespace-nowrap">
                      {entry.date}
                    </td>
                    <td className="py-3 px-3 font-financial text-xs font-bold text-[#0F172A] whitespace-nowrap">
                      {entry.journal_no}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {entry.source_module}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <p className="text-sm font-medium text-[#0F172A] truncate">
                        {entry.memo || "—"}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {[
                          entry.card_name,
                          entry.reference_no ? `Ref: ${entry.reference_no}` : null,
                          `${entry.line_count} lines`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {entry.status === "Posted" ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-[#059669]">
                          <CheckCircle2 className="w-3 h-3" />
                          Posted
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600">
                          <Ban className="w-3 h-3" />
                          Void
                        </span>
                      )}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-financial text-xs font-bold text-[#0F172A] whitespace-nowrap">
                      {formatMoney(entry.total_debit, currencyCode)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Entry Inspection Modal */}
      {detail && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setDetail(null)}
        >
          <div
            className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-elevated overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#F8FAFC] border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#10B981]" />
                  <h3 className="font-financial text-base font-bold text-[#0F172A]">
                    {detail.entry.journal_no}
                  </h3>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-200/80 text-slate-700">
                    {detail.entry.source_module}
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      detail.entry.status === "Posted"
                        ? "bg-emerald-50 text-[#059669]"
                        : "bg-rose-50 text-rose-600"
                    }`}
                  >
                    {detail.entry.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Date: <span className="font-financial font-semibold">{detail.entry.date}</span>
                  {detail.entry.reference_no ? ` · Ref: ${detail.entry.reference_no}` : ""}
                  {detail.entry.card_name ? ` · Contact: ${detail.entry.card_name}` : ""}
                </p>
                {detail.entry.memo && (
                  <p className="text-xs text-slate-700 mt-1 font-medium">{detail.entry.memo}</p>
                )}
              </div>
              <button
                onClick={() => setDetail(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 max-h-[60vh] overflow-y-auto overflow-x-auto">
              <table className="w-full min-w-[520px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2 pr-3">Account</th>
                    <th className="py-2 px-2">Memo</th>
                    <th className="py-2 px-2 w-16">Tax</th>
                    <th className="py-2 px-2 text-right w-36">Debit</th>
                    <th className="py-2 pl-2 text-right w-36">Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {detail.lines.map((line) => (
                    <tr key={line.id}>
                      <td className="py-2.5 pr-3">
                        <span className="font-financial font-bold text-[#0F172A] mr-2">
                          {line.account_code}
                        </span>
                        <span className="text-slate-700">{line.account_name}</span>
                        {line.is_reconciled && (
                          <span className="ml-2 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-[#059669]">
                            Reconciled
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-slate-500">{line.line_memo || "—"}</td>
                      <td className="py-2.5 px-2 font-financial text-[#D97706] font-semibold">
                        {line.tax_code || "—"}
                      </td>
                      <td className="py-2.5 px-2 text-right font-financial font-medium text-[#0F172A]">
                        {line.debit > 0 ? formatMoney(line.debit, currencyCode) : "—"}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-financial font-medium text-[#0F172A]">
                        {line.credit > 0 ? formatMoney(line.credit, currencyCode) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 font-financial text-xs font-bold text-[#0F172A]">
                    <td colSpan={3} className="py-3 text-right pr-3 uppercase text-slate-500">
                      Totals
                    </td>
                    <td className="py-3 px-2 text-right">
                      {formatMoney(detail.entry.total_debit, currencyCode)}
                    </td>
                    <td className="py-3 pl-2 text-right">
                      {formatMoney(detail.entry.total_credit, currencyCode)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-between">
              <div className="text-xs text-slate-500">
                {detail.entry.has_reconciled_lines
                  ? "This entry contains reconciled bank lines and cannot be voided."
                  : detail.entry.status === "Void"
                  ? "This transaction has been voided."
                  : "Voiding rolls back all affected account balances atomically."}
              </div>

              <div className="flex items-center gap-2">
                {detail.entry.status === "Posted" && (
                  <button
                    type="button"
                    disabled={voiding || detail.entry.has_reconciled_lines}
                    onClick={() => handleVoid(detail.entry)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    {voiding ? "Voiding..." : "Void Transaction"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDetail(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
