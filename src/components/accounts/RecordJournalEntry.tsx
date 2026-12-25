import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, CheckCircle2, AlertTriangle, Sparkles, Save } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import {
  formatBpsAsPercent,
  formatMoney,
  splitTaxInteger,
  todayIsoDate,
} from "../../lib/currency";
import { CurrencyInput } from "../common/CurrencyInput";
import { SearchableAccountSelect } from "../common/SearchableAccountSelect";
import type { Account, Card, JournalEntry, TaxCode } from "../../types/accounting";

interface RecordJournalEntryProps {
  accounts: Account[];
  taxCodes: TaxCode[];
  cards: Card[];
  currencyCode: string;
  onRecorded: (entry: JournalEntry) => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

interface DraftLine {
  key: number;
  accountId: number | null;
  debit: number;
  credit: number;
  taxCodeId: number | null;
  autoSplitTax: boolean;
  lineMemo: string;
}

function makeEmptyLines(): DraftLine[] {
  const base = Date.now();
  return [
    { key: base + 1, accountId: null, debit: 0, credit: 0, taxCodeId: null, autoSplitTax: false, lineMemo: "" },
    { key: base + 2, accountId: null, debit: 0, credit: 0, taxCodeId: null, autoSplitTax: false, lineMemo: "" },
  ];
}

export function RecordJournalEntry({
  accounts,
  taxCodes,
  cards,
  currencyCode,
  onRecorded,
  onNotify,
}: RecordJournalEntryProps) {
  const [date, setDate] = useState(todayIsoDate);
  const [journalNo, setJournalNo] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [cardId, setCardId] = useState<number | null>(null);
  const [memo, setMemo] = useState("");
  const [lines, setLines] = useState<DraftLine[]>(makeEmptyLines);
  const [saving, setSaving] = useState(false);

  const detailAccounts = useMemo(
    () => accounts.filter((a) => a.account_type === "Detail" && a.is_active),
    [accounts]
  );

  const activeCards = useMemo(() => cards.filter((c) => c.is_active), [cards]);

  useEffect(() => {
    api
      .getNextDocumentNo("GJ", date)
      .then((next) => setJournalNo(next))
      .catch(() => {});
  }, [date]);

  const totals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const l of lines) {
      debit += l.debit;
      credit += l.credit;
    }
    return {
      debit,
      credit,
      outOfBalance: debit - credit,
    };
  }, [lines]);

  const isBalanced = totals.outOfBalance === 0 && totals.debit > 0;

  const updateLine = (key: number, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      {
        key: Date.now() + Math.floor(Math.random() * 10000),
        accountId: null,
        debit: 0,
        credit: 0,
        taxCodeId: null,
        autoSplitTax: false,
        lineMemo: "",
      },
    ]);
  };

  const removeLine = (key: number) => {
    if (lines.length <= 2) return;
    setLines((prev) => prev.filter((l) => l.key !== key));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isBalanced) return;

    const populated = lines.filter((l) => l.debit > 0 || l.credit > 0);
    if (populated.length < 2) {
      onNotify("warning", "Incomplete Journal", "Please enter at least 2 lines with amounts.");
      return;
    }
    if (populated.some((l) => l.accountId === null)) {
      onNotify("warning", "Missing Account", "Please select a Detail account for every active line.");
      return;
    }

    setSaving(true);
    try {
      const entry = await api.recordJournalEntry({
        journal_no: journalNo.trim() || null,
        date,
        reference_no: referenceNo.trim(),
        memo: memo.trim(),
        card_id: cardId,
        lines: populated.map((l) => ({
          account_id: l.accountId!,
          debit: l.debit,
          credit: l.credit,
          tax_code_id: l.taxCodeId,
          line_memo: l.lineMemo.trim(),
          auto_split_tax: l.autoSplitTax && l.taxCodeId !== null,
        })),
      });

      await onRecorded(entry);
      setReferenceNo("");
      setCardId(null);
      setMemo("");
      setLines(makeEmptyLines());
      api
        .getNextDocumentNo("GJ", date)
        .then((next) => setJournalNo(next))
        .catch(() => {});
    } catch (err) {
      onNotify("error", "Failed to Record Journal", extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Header Metadata Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-card">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Journal No (Auto)
            </label>
            <input
              type="text"
              value={journalNo}
              onChange={(e) => setJournalNo(e.target.value)}
              placeholder="GJ-2026-0001"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial font-bold text-[#0F172A] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A] focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Reference No
            </label>
            <input
              type="text"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder="e.g. ADJ-03"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Card / Contact (Optional)
            </label>
            <select
              value={cardId ?? ""}
              onChange={(e) =>
                setCardId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
            >
              <option value="">— None —</option>
              {activeCards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.card_code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Journal Memo
            </label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="Describe the purpose of this General Journal entry (e.g., Monthly depreciation adjustment)"
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
            />
          </div>
        </div>
      </div>

      {/* Spreadsheet Grid */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-visible">
        <div className="px-5 py-3 bg-[#F8FAFC] border-b border-slate-200 rounded-t-2xl flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Journal Lines (Detail Accounts Only)
            </h3>
          </div>
          <button
            type="button"
            onClick={addLine}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#10B981]" />
            Add Line
          </button>
        </div>

        {/* Mobile Repeatable Line Cards */}
        <div className="md:hidden divide-y divide-slate-200">
          {lines.map((line, idx) => {
            const selectedTax = taxCodes.find((t) => t.id === line.taxCodeId) ?? null;
            const activeAmt = line.debit > 0 ? line.debit : line.credit;
            const splitPreview =
              line.autoSplitTax && selectedTax && selectedTax.rate_bps > 0 && activeAmt > 0
                ? splitTaxInteger(activeAmt, selectedTax.rate_bps, true)
                : null;
            return (
              <div key={`m-${line.key}`} className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Line #{idx + 1}
                  </span>
                  <button
                    type="button"
                    disabled={lines.length <= 2}
                    onClick={() => removeLine(line.key)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 disabled:opacity-30"
                    aria-label="Remove line"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Account
                  </label>
                  <SearchableAccountSelect
                    accounts={detailAccounts}
                    value={line.accountId}
                    onChange={(id) => updateLine(line.key, { accountId: id })}
                    placeholder="Search account code or name..."
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Debit
                    </label>
                    <CurrencyInput
                      valueMinor={line.debit}
                      currencyCode={currencyCode}
                      onChangeMinor={(val) =>
                        updateLine(line.key, {
                          debit: Math.max(0, val),
                          credit: val > 0 ? 0 : line.credit,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Credit
                    </label>
                    <CurrencyInput
                      valueMinor={line.credit}
                      currencyCode={currencyCode}
                      onChangeMinor={(val) =>
                        updateLine(line.key, {
                          credit: Math.max(0, val),
                          debit: val > 0 ? 0 : line.debit,
                        })
                      }
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Tax Code
                    </label>
                    <select
                      value={line.taxCodeId ?? ""}
                      onChange={(e) => {
                        const nextId = e.target.value
                          ? Number.parseInt(e.target.value, 10)
                          : null;
                        const tc = taxCodes.find((t) => t.id === nextId);
                        updateLine(line.key, {
                          taxCodeId: nextId,
                          autoSplitTax: Boolean(tc && tc.rate_bps > 0),
                        });
                      }}
                      className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A] bg-white"
                    >
                      <option value="">None</option>
                      {taxCodes.map((tc) => (
                        <option key={tc.id} value={tc.id}>
                          {tc.code} ({formatBpsAsPercent(tc.rate_bps)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Memo
                    </label>
                    <input
                      type="text"
                      value={line.lineMemo}
                      onChange={(e) => updateLine(line.key, { lineMemo: e.target.value })}
                      placeholder="Description..."
                      className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-[#0F172A]"
                    />
                  </div>
                </div>
                {splitPreview && (
                  <p className="text-[11px] font-financial text-[#059669] bg-emerald-50 border border-emerald-200/70 rounded-lg px-2.5 py-1">
                    Auto-split: Net {formatMoney(splitPreview.net, currencyCode)} + Tax{" "}
                    {formatMoney(splitPreview.tax, currencyCode)}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="hidden md:block overflow-x-auto overflow-y-visible">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 bg-white">
                <th className="py-2.5 pl-5 pr-2 w-72">Account</th>
                <th className="py-2.5 px-2 w-44 text-right">Debit</th>
                <th className="py-2.5 px-2 w-44 text-right">Credit</th>
                <th className="py-2.5 px-2 w-44">Tax Code</th>
                <th className="py-2.5 px-2">Line Memo</th>
                <th className="py-2.5 pl-2 pr-4 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lines.map((line) => {
                const selectedTax = taxCodes.find((t) => t.id === line.taxCodeId) ?? null;
                const activeAmt = line.debit > 0 ? line.debit : line.credit;
                const splitPreview =
                  line.autoSplitTax && selectedTax && selectedTax.rate_bps > 0 && activeAmt > 0
                    ? splitTaxInteger(activeAmt, selectedTax.rate_bps, true)
                    : null;

                return (
                  <tr key={line.key} className="align-top hover:bg-[#F8FAFC]/60">
                    <td className="py-2.5 pl-5 pr-2">
                      <SearchableAccountSelect
                        accounts={detailAccounts}
                        value={line.accountId}
                        onChange={(id) => updateLine(line.key, { accountId: id })}
                        placeholder="Search account code or name..."
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <CurrencyInput
                        valueMinor={line.debit}
                        currencyCode={currencyCode}
                        onChangeMinor={(val) =>
                          updateLine(line.key, {
                            debit: Math.max(0, val),
                            credit: val > 0 ? 0 : line.credit,
                          })
                        }
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <CurrencyInput
                        valueMinor={line.credit}
                        currencyCode={currencyCode}
                        onChangeMinor={(val) =>
                          updateLine(line.key, {
                            credit: Math.max(0, val),
                            debit: val > 0 ? 0 : line.debit,
                          })
                        }
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="space-y-1.5">
                        <select
                          value={line.taxCodeId ?? ""}
                          onChange={(e) => {
                            const nextId = e.target.value
                              ? Number.parseInt(e.target.value, 10)
                              : null;
                            const tc = taxCodes.find((t) => t.id === nextId);
                            updateLine(line.key, {
                              taxCodeId: nextId,
                              autoSplitTax: Boolean(tc && tc.rate_bps > 0),
                            });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
                        >
                          <option value="">None</option>
                          {taxCodes.map((tc) => (
                            <option key={tc.id} value={tc.id}>
                              {tc.code} ({formatBpsAsPercent(tc.rate_bps)})
                            </option>
                          ))}
                        </select>
                        {selectedTax && selectedTax.rate_bps > 0 && (
                          <label className="flex items-center gap-1.5 text-[10px] text-slate-600 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={line.autoSplitTax}
                              onChange={(e) =>
                                updateLine(line.key, { autoSplitTax: e.target.checked })
                              }
                              className="accent-[#10B981] rounded"
                            />
                            <Sparkles className="w-3 h-3 text-[#D97706]" />
                            <span>Auto-split {selectedTax.code}</span>
                          </label>
                        )}
                        {splitPreview && (
                          <p className="text-[10px] font-financial text-[#059669] bg-emerald-50 border border-emerald-200/70 rounded px-1.5 py-0.5">
                            Net {formatMoney(splitPreview.net, currencyCode)} + Tax{" "}
                            {formatMoney(splitPreview.tax, currencyCode)}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="text"
                        value={line.lineMemo}
                        onChange={(e) => updateLine(line.key, { lineMemo: e.target.value })}
                        placeholder="Line description..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                      />
                    </td>
                    <td className="py-2.5 pl-1 pr-4 text-right">
                      <button
                        type="button"
                        disabled={lines.length <= 2}
                        onClick={() => removeLine(line.key)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                        title="Remove line"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sticky Live Totals Footer */}
      <div className="sticky sticky-footer-mobile z-20 px-4 sm:px-6 py-3 sm:py-4 bg-white border border-slate-200/80 rounded-2xl shadow-elevated flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-4 sm:gap-6">
          <div className="text-left sm:text-right">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
              Total Debit
            </span>
            <span className="font-financial text-xs sm:text-sm font-bold text-[#0F172A]">
              {formatMoney(totals.debit, currencyCode)}
            </span>
          </div>
          <div className="text-left sm:text-right">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
              Total Kredit
            </span>
            <span className="font-financial text-xs sm:text-sm font-bold text-[#0F172A]">
              {formatMoney(totals.credit, currencyCode)}
            </span>
          </div>
          <div className="sm:pl-5 sm:border-l border-slate-200 flex items-center gap-2">
            {isBalanced ? (
              <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#E11D48] shrink-0" />
            )}
            <div className="text-right">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                Out of Balance
              </span>
              <span
                className={`font-financial text-xs sm:text-sm font-bold ${
                  totals.outOfBalance === 0 ? "text-[#10B981]" : "text-[#E11D48]"
                }`}
              >
                {formatMoney(totals.outOfBalance, currencyCode)}
              </span>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || !isBalanced}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm"
        >
          <Save className="w-4 h-4" />
          {saving ? "Posting Journal..." : "Record Journal Entry"}
        </button>
      </div>
    </form>
  );
}
