import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatMoney, todayIsoDate } from "../../lib/currency";
import { CurrencyInput } from "../common/CurrencyInput";
import type { Account, JournalEntry } from "../../types/accounting";

interface TransferMoneyFormProps {
  accounts: Account[];
  currencyCode: string;
  onRecorded: (entry: JournalEntry) => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function TransferMoneyForm({
  accounts,
  currencyCode,
  onRecorded,
  onNotify,
}: TransferMoneyFormProps) {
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

  const [fromId, setFromId] = useState<number | null>(null);
  const [toId, setToId] = useState<number | null>(null);
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(todayIsoDate);
  const [journalNo, setJournalNo] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [memo, setMemo] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (fromId === null && bankAccounts.length >= 1) {
      setFromId(bankAccounts[0].id);
    }
    if (toId === null && bankAccounts.length >= 2) {
      setToId(bankAccounts[1].id);
    }
  }, [bankAccounts, fromId, toId]);

  useEffect(() => {
    api
      .getNextDocumentNo("TR", date)
      .then((next) => setJournalNo(next))
      .catch(() => {});
  }, [date]);

  const fromAcc = bankAccounts.find((a) => a.id === fromId) ?? null;
  const toAcc = bankAccounts.find((a) => a.id === toId) ?? null;
  const sameAccount = fromId !== null && fromId === toId;
  const isValid = fromId !== null && toId !== null && !sameAccount && amount > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;

    setSaving(true);
    try {
      const entry = await api.recordTransferMoney({
        from_account_id: fromId!,
        to_account_id: toId!,
        amount,
        date,
        journal_no: journalNo.trim() || null,
        reference_no: referenceNo.trim(),
        memo: memo.trim(),
      });
      await onRecorded(entry);
      setAmount(0);
      setReferenceNo("");
      setMemo("");
      api
        .getNextDocumentNo("TR", date)
        .then((next) => setJournalNo(next))
        .catch(() => {});
    } catch (err) {
      onNotify("error", "Transfer Failed", extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden"
    >
      <div className="px-6 py-4 bg-[#F8FAFC] border-b border-slate-200 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#0F172A] text-white flex items-center justify-center">
          <ArrowLeftRight className="w-5 h-5 text-[#10B981]" />
        </div>
        <div>
          <h3 className="text-base font-bold text-[#0F172A]">Transfer Money</h3>
          <p className="text-xs text-slate-500">
            Move funds between Cash, Bank, or Corporate Credit Card accounts atomically.
          </p>
        </div>
      </div>

      <div className="p-6 space-y-5">
        {sameAccount && (
          <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-[#B45309] font-medium">
            From Account and To Account must be different.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Transfer From Account <span className="text-rose-500">*</span>
            </label>
            <select
              value={fromId ?? ""}
              onChange={(e) =>
                setFromId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
            >
              {bankAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
            {fromAcc && (
              <p className="text-[11px] text-slate-500 mt-1">
                Balance:{" "}
                <span className="font-financial font-bold text-[#0F172A]">
                  {formatMoney(fromAcc.current_balance, currencyCode)}
                </span>
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Transfer To Account <span className="text-rose-500">*</span>
            </label>
            <select
              value={toId ?? ""}
              onChange={(e) =>
                setToId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
            >
              {bankAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
            {toAcc && (
              <p className="text-[11px] text-slate-500 mt-1">
                Balance:{" "}
                <span className="font-financial font-bold text-[#0F172A]">
                  {formatMoney(toAcc.current_balance, currencyCode)}
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Amount <span className="text-rose-500">*</span>
            </label>
            <CurrencyInput
              valueMinor={amount}
              currencyCode={currencyCode}
              onChangeMinor={(val) => setAmount(Math.max(0, val))}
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
              Transfer No (Auto)
            </label>
            <input
              type="text"
              value={journalNo}
              onChange={(e) => setJournalNo(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial font-bold text-[#0F172A] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#10B981]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ref No</label>
            <input
              type="text"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder="e.g. TRF-001"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Memo</label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="e.g. Petty cash replenishment"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
            />
          </div>
        </div>
      </div>

      <div className="px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-between">
        <span className="text-xs text-slate-500">
          Debits <strong>{toAcc?.code ?? "To"}</strong> · Credits{" "}
          <strong>{fromAcc?.code ?? "From"}</strong>
        </span>
        <button
          type="submit"
          disabled={saving || !isValid}
          className="px-5 py-2.5 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-50 transition-colors shadow-sm"
        >
          {saving ? "Transferring..." : "Record Transfer"}
        </button>
      </div>
    </form>
  );
}
