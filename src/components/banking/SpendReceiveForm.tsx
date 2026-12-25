import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, ArrowUpRight, ArrowDownLeft } from "lucide-react";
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

interface SpendReceiveFormProps {
  mode: "spend" | "receive";
  accounts: Account[];
  cards: Card[];
  taxCodes: TaxCode[];
  currencyCode: string;
  onRecorded: (entry: JournalEntry) => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

interface AllocationRow {
  key: number;
  accountId: number | null;
  amount: number;
  taxCodeId: number | null;
  lineMemo: string;
}

function makeInitialRow(): AllocationRow[] {
  return [
    {
      key: Date.now(),
      accountId: null,
      amount: 0,
      taxCodeId: null,
      lineMemo: "",
    },
  ];
}

export function SpendReceiveForm({
  mode,
  accounts,
  cards,
  taxCodes,
  currencyCode,
  onRecorded,
  onNotify,
}: SpendReceiveFormProps) {
  const isSpend = mode === "spend";
  const prefix = isSpend ? "CD" : "CR";

  const bankAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.account_type === "Detail" &&
          a.is_active &&
          (a.sub_type === "Bank" || (isSpend && a.sub_type === "CreditCard"))
      ),
    [accounts, isSpend]
  );

  const [bankAccountId, setBankAccountId] = useState<number | null>(null);
  const [cardId, setCardId] = useState<number | null>(null);
  const [date, setDate] = useState(todayIsoDate);
  const [journalNo, setJournalNo] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [memo, setMemo] = useState("");
  const [taxInclusive, setTaxInclusive] = useState(false);
  const [rows, setRows] = useState<AllocationRow[]>(makeInitialRow);
  const [saving, setSaving] = useState(false);

  // Default to first active bank account (e.g. Bank BCA)
  useEffect(() => {
    if (bankAccountId === null && bankAccounts.length > 0) {
      const preferred = bankAccounts.find((a) => a.code === "1-1120") ?? bankAccounts[0];
      setBankAccountId(preferred.id);
    }
  }, [bankAccounts, bankAccountId]);

  useEffect(() => {
    api
      .getNextDocumentNo(prefix, date)
      .then((next) => setJournalNo(next))
      .catch(() => {});
  }, [prefix, date]);

  const allocationAccounts = useMemo(
    () =>
      accounts.filter(
        (a) => a.account_type === "Detail" && a.is_active && a.id !== bankAccountId
      ),
    [accounts, bankAccountId]
  );

  const activeCards = useMemo(() => cards.filter((c) => c.is_active), [cards]);

  const selectedBank = useMemo(
    () => bankAccounts.find((a) => a.id === bankAccountId) ?? null,
    [bankAccounts, bankAccountId]
  );

  const totals = useMemo(() => {
    let subtotal = 0;
    let totalTax = 0;
    let grandTotal = 0;
    for (const r of rows) {
      if (r.amount <= 0) continue;
      const tc = taxCodes.find((t) => t.id === r.taxCodeId);
      const bps = tc?.rate_bps ?? 0;
      const split = splitTaxInteger(r.amount, bps, taxInclusive);
      subtotal += split.net;
      totalTax += split.tax;
      grandTotal += split.gross;
    }
    return { subtotal, totalTax, grandTotal };
  }, [rows, taxCodes, taxInclusive]);

  const updateRow = (key: number, patch: Partial<AllocationRow>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        key: Date.now() + Math.floor(Math.random() * 10000),
        accountId: null,
        amount: 0,
        taxCodeId: null,
        lineMemo: "",
      },
    ]);
  };

  const removeRow = (key: number) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.key !== key));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankAccountId) {
      onNotify("warning", "Select Bank Account", "Please choose a Bank/Cash account.");
      return;
    }

    const activeRows = rows.filter((r) => r.amount > 0);
    if (activeRows.length === 0) {
      onNotify("warning", "No Amount Entered", "Please enter at least one allocation amount.");
      return;
    }
    if (activeRows.some((r) => r.accountId === null)) {
      onNotify("warning", "Missing Allocation Account", "Please select an account for every line.");
      return;
    }

    setSaving(true);
    try {
      const payloadLines = activeRows.map((r) => ({
        account_id: r.accountId!,
        amount: r.amount,
        tax_code_id: r.taxCodeId,
        line_memo: r.lineMemo.trim(),
      }));

      const entry = isSpend
        ? await api.recordSpendMoney({
            pay_from_account_id: bankAccountId,
            card_id: cardId,
            date,
            journal_no: journalNo.trim() || null,
            reference_no: referenceNo.trim(),
            memo: memo.trim(),
            tax_inclusive: taxInclusive,
            lines: payloadLines,
          })
        : await api.recordReceiveMoney({
            deposit_to_account_id: bankAccountId,
            card_id: cardId,
            date,
            journal_no: journalNo.trim() || null,
            reference_no: referenceNo.trim(),
            memo: memo.trim(),
            tax_inclusive: taxInclusive,
            lines: payloadLines,
          });

      await onRecorded(entry);
      setReferenceNo("");
      setCardId(null);
      setMemo("");
      setRows(makeInitialRow());
      api
        .getNextDocumentNo(prefix, date)
        .then((next) => setJournalNo(next))
        .catch(() => {});
    } catch (err) {
      onNotify(
        "error",
        isSpend ? "Spend Money Failed" : "Receive Money Failed",
        extractErrorMessage(err)
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Header Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                isSpend
                  ? "bg-amber-50 border border-amber-200 text-[#D97706]"
                  : "bg-emerald-50 border border-emerald-200 text-[#10B981]"
              }`}
            >
              {isSpend ? (
                <ArrowUpRight className="w-5 h-5" />
              ) : (
                <ArrowDownLeft className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">
                {isSpend ? "Spend Money (Kas Keluar)" : "Receive Money (Kas Masuk)"}
              </h3>
              <p className="text-xs text-slate-500">
                {isSpend
                  ? "Auto-credits your selected Bank/Cash account and debits expense, asset, and PPN Masukan accounts."
                  : "Auto-debits your selected Bank/Cash account and credits revenue, liability, and PPN Keluaran accounts."}
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs font-semibold text-[#0F172A] cursor-pointer select-none self-start sm:self-auto">
            <input
              type="checkbox"
              checked={taxInclusive}
              onChange={(e) => setTaxInclusive(e.target.checked)}
              className="accent-[#10B981] rounded"
            />
            <span>Tax Inclusive</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {isSpend ? "Pay from Account" : "Deposit to Account"}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <select
              value={bankAccountId ?? ""}
              onChange={(e) =>
                setBankAccountId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
            >
              {bankAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.code} — {acc.name}
                </option>
              ))}
            </select>
            {selectedBank && (
              <p className="text-[11px] text-slate-500 mt-1">
                Current Balance:{" "}
                <span className="font-financial font-bold text-[#0F172A]">
                  {formatMoney(selectedBank.current_balance, currencyCode)}
                </span>
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Document No ({prefix})
            </label>
            <input
              type="text"
              value={journalNo}
              onChange={(e) => setJournalNo(e.target.value)}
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

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {isSpend ? "Payee (Card File)" : "Payer (Card File)"}
            </label>
            <select
              value={cardId ?? ""}
              onChange={(e) =>
                setCardId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
            >
              <option value="">— Optional Contact —</option>
              {activeCards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.card_code} — {c.name} ({c.card_type})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ref / Cheque No</label>
            <input
              type="text"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder={isSpend ? "e.g. TRF-OUT-01" : "e.g. TRF-IN-01"}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Memo</label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder={isSpend ? "Payment description..." : "Receipt description..."}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
            />
          </div>
        </div>
      </div>

      {/* Allocation Lines */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-visible">
        <div className="px-5 py-3 bg-[#F8FAFC] border-b border-slate-200 rounded-t-2xl flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Allocation Lines
          </h4>
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
          >
            <Plus className="w-3.5 h-3.5 text-[#10B981]" />
            Add Allocation Line
          </button>
        </div>

        {/* Mobile Repeatable Allocation Cards */}
        <div className="md:hidden divide-y divide-slate-200">
          {rows.map((row, idx) => (
            <div key={`m-${row.key}`} className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Allocation #{idx + 1}
                </span>
                <button
                  type="button"
                  disabled={rows.length <= 1}
                  onClick={() => removeRow(row.key)}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-600 disabled:opacity-30"
                  aria-label="Remove allocation"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <SearchableAccountSelect
                accounts={allocationAccounts}
                value={row.accountId}
                onChange={(id) => updateRow(row.key, { accountId: id })}
                placeholder={isSpend ? "Select expense / asset..." : "Select income / account..."}
              />
              <input
                type="text"
                value={row.lineMemo}
                onChange={(e) => updateRow(row.key, { lineMemo: e.target.value })}
                placeholder="Line memo..."
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-200 text-xs text-[#0F172A]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Tax Code
                  </label>
                  <select
                    value={row.taxCodeId ?? ""}
                    onChange={(e) =>
                      updateRow(row.key, {
                        taxCodeId: e.target.value ? Number.parseInt(e.target.value, 10) : null,
                      })
                    }
                    className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A] bg-white"
                  >
                    <option value="">NT (0%)</option>
                    {taxCodes.map((tc) => (
                      <option key={tc.id} value={tc.id}>
                        {tc.code} ({formatBpsAsPercent(tc.rate_bps)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Amount
                  </label>
                  <CurrencyInput
                    valueMinor={row.amount}
                    currencyCode={currencyCode}
                    onChangeMinor={(val) => updateRow(row.key, { amount: Math.max(0, val) })}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto overflow-y-visible">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pl-5 pr-2 w-80">Account</th>
                <th className="py-2.5 px-2">Line Memo</th>
                <th className="py-2.5 px-2 w-36">Tax Code</th>
                <th className="py-2.5 px-2 text-right w-48">
                  Amount ({taxInclusive ? "Incl. Tax" : "Excl. Tax"})
                </th>
                <th className="py-2.5 pl-2 pr-4 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.key} className="hover:bg-[#F8FAFC]/60">
                  <td className="py-2.5 pl-5 pr-2">
                    <SearchableAccountSelect
                      accounts={allocationAccounts}
                      value={row.accountId}
                      onChange={(id) => updateRow(row.key, { accountId: id })}
                      placeholder={isSpend ? "Select expense / asset..." : "Select income / account..."}
                    />
                  </td>
                  <td className="py-2.5 px-2">
                    <input
                      type="text"
                      value={row.lineMemo}
                      onChange={(e) => updateRow(row.key, { lineMemo: e.target.value })}
                      placeholder="Line memo..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                    />
                  </td>
                  <td className="py-2.5 px-2">
                    <select
                      value={row.taxCodeId ?? ""}
                      onChange={(e) =>
                        updateRow(row.key, {
                          taxCodeId: e.target.value ? Number.parseInt(e.target.value, 10) : null,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
                    >
                      <option value="">NT (0%)</option>
                      {taxCodes.map((tc) => (
                        <option key={tc.id} value={tc.id}>
                          {tc.code} ({formatBpsAsPercent(tc.rate_bps)})
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-2">
                    <CurrencyInput
                      valueMinor={row.amount}
                      currencyCode={currencyCode}
                      onChangeMinor={(val) => updateRow(row.key, { amount: Math.max(0, val) })}
                    />
                  </td>
                  <td className="py-2.5 pl-1 pr-4 text-right">
                    <button
                      type="button"
                      disabled={rows.length <= 1}
                      onClick={() => removeRow(row.key)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer Totals */}
        <div className="sticky sticky-footer-mobile z-20 px-4 sm:px-6 py-3 sm:py-4 bg-[#F8FAFC] border-t border-slate-200 rounded-b-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                Subtotal (Net)
              </span>
              <span className="font-financial text-sm font-semibold text-slate-700">
                {formatMoney(totals.subtotal, currencyCode)}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                Tax ({isSpend ? "PPN Masukan" : "PPN Keluaran"})
              </span>
              <span className="font-financial text-sm font-semibold text-[#D97706]">
                {formatMoney(totals.totalTax, currencyCode)}
              </span>
            </div>
            <div className="pl-4 border-l border-slate-200">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                {isSpend ? "Total Paid" : "Total Received"}
              </span>
              <span
                className={`font-financial text-base font-bold ${
                  isSpend ? "text-[#0F172A]" : "text-[#10B981]"
                }`}
              >
                {formatMoney(totals.grandTotal, currencyCode)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving || totals.grandTotal <= 0}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-white text-xs font-semibold disabled:opacity-50 transition-colors shadow-sm ${
              isSpend
                ? "bg-[#0F172A] hover:bg-slate-800"
                : "bg-[#10B981] hover:bg-[#059669]"
            }`}
          >
            {saving
              ? "Recording..."
              : isSpend
              ? "Record Spend Money"
              : "Record Receive Money"}
          </button>
        </div>
      </div>
    </form>
  );
}
