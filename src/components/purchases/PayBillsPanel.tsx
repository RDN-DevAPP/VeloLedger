import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CreditCard } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatMoney, todayIsoDate } from "../../lib/currency";
import { CurrencyInput } from "../common/CurrencyInput";
import type { Account, Card, Payment, Purchase } from "../../types/accounting";

interface PayBillsPanelProps {
  accounts: Account[];
  cards: Card[];
  purchases: Purchase[];
  currencyCode: string;
  initialSupplierId?: number | null;
  onRecorded: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function PayBillsPanel({
  accounts,
  cards,
  purchases,
  currencyCode,
  initialSupplierId = null,
  onRecorded,
  onNotify,
}: PayBillsPanelProps) {
  const suppliers = useMemo(
    () => cards.filter((c) => c.card_type === "Supplier" && c.is_active),
    [cards]
  );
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

  const [supplierId, setSupplierId] = useState<number | null>(initialSupplierId);
  const [bankAccountId, setBankAccountId] = useState<number | null>(null);
  const [date, setDate] = useState(todayIsoDate);
  const [paymentNo, setPaymentNo] = useState("");
  const [memo, setMemo] = useState("");
  const [allocMap, setAllocMap] = useState<Record<number, number>>({});
  const [history, setHistory] = useState<Payment[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialSupplierId !== null) setSupplierId(initialSupplierId);
  }, [initialSupplierId]);

  useEffect(() => {
    if (bankAccountId === null && bankAccounts.length > 0) {
      const def = bankAccounts.find((a) => a.code === "1-1120") ?? bankAccounts[0];
      setBankAccountId(def.id);
    }
  }, [bankAccounts, bankAccountId]);

  useEffect(() => {
    api
      .getNextPaymentNo("SupplierPayment", date)
      .then((n) => setPaymentNo(n))
      .catch(() => {});
  }, [date]);

  const loadHistory = () => {
    api
      .listPayments("SupplierPayment")
      .then((list) => setHistory(list))
      .catch(() => {});
  };

  useEffect(() => {
    loadHistory();
  }, [purchases]);

  const openBills = useMemo(
    () =>
      purchases.filter(
        (p) => p.card_id === supplierId && p.doc_type === "Bill" && p.status === "Open"
      ),
    [purchases, supplierId]
  );

  useEffect(() => {
    setAllocMap({});
  }, [supplierId]);

  const totalApplied = useMemo(
    () => openBills.reduce((sum, b) => sum + (allocMap[b.id] ?? 0), 0),
    [openBills, allocMap]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId || !bankAccountId || totalApplied <= 0) return;

    setSaving(true);
    try {
      const allocations = openBills
        .map((b) => ({
          target_id: b.id,
          amount_applied: allocMap[b.id] ?? 0,
        }))
        .filter((a) => a.amount_applied > 0);

      const pmt = await api.recordSupplierPayment({
        payment_no: paymentNo.trim() || null,
        card_id: supplierId,
        bank_account_id: bankAccountId,
        date,
        memo: memo.trim(),
        allocations,
      });

      await onRecorded();
      loadHistory();
      setAllocMap({});
      setMemo("");
      api
        .getNextPaymentNo("SupplierPayment", date)
        .then((n) => setPaymentNo(n))
        .catch(() => {});
      onNotify(
        "success",
        "Supplier Payment Recorded",
        `${pmt.payment_no} paid ${formatMoney(pmt.amount, currencyCode)} and updated AP & Bank.`
      );
    } catch (err) {
      onNotify("error", "Payment Failed", extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Supplier <span className="text-rose-500">*</span>
            </label>
            <select
              value={supplierId ?? ""}
              onChange={(e) =>
                setSupplierId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white"
            >
              <option value="">Select Supplier to pay open bills...</option>
              {suppliers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.card_code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Pay from Bank Account <span className="text-rose-500">*</span>
            </label>
            <select
              value={bankAccountId ?? ""}
              onChange={(e) =>
                setBankAccountId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A] bg-white"
            >
              {bankAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Payment No</label>
            <input
              type="text"
              value={paymentNo}
              onChange={(e) => setPaymentNo(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial font-bold bg-[#F8FAFC]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Memo</label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="e.g. Wire disbursement for supplier invoice"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </div>
        </div>

        {/* Open Bills Allocation Grid */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
          <div className="px-5 py-3 bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-2">
              <CreditCard className="w-3.5 h-3.5 text-[#D97706]" />
              Open Supplier Bills ({openBills.length})
            </h4>
          </div>

          {/* Mobile Allocation Cards */}
          <div className="md:hidden divide-y divide-slate-200">
            {!supplierId ? (
              <p className="py-8 px-4 text-center text-xs text-slate-400">
                Select a supplier above to view open bills.
              </p>
            ) : openBills.length === 0 ? (
              <p className="py-8 px-4 text-center text-xs text-slate-400">
                No open bills remaining for this supplier.
              </p>
            ) : (
              openBills.map((bill) => {
                const remaining = Math.max(0, bill.total_amount - bill.amount_paid);
                const applied = allocMap[bill.id] ?? 0;
                return (
                  <div
                    key={`m-${bill.id}`}
                    className={`p-4 space-y-2.5 ${applied > 0 ? "bg-amber-50/40" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-financial text-xs font-bold text-[#0F172A]">
                          {bill.bill_no}
                        </p>
                        <p className="font-financial text-[11px] text-slate-500">
                          {bill.date} {bill.due_date ? `→ ${bill.due_date}` : ""}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-financial text-xs font-bold text-[#D97706]">
                          Due {formatMoney(remaining, currencyCode)}
                        </p>
                        <p className="font-financial text-[10px] text-slate-400">
                          Total {formatMoney(bill.total_amount, currencyCode)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <CurrencyInput
                          valueMinor={applied}
                          currencyCode={currencyCode}
                          onChangeMinor={(v) =>
                            setAllocMap((prev) => ({
                              ...prev,
                              [bill.id]: Math.min(remaining, Math.max(0, v)),
                            }))
                          }
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setAllocMap((prev) => ({ ...prev, [bill.id]: remaining }))
                        }
                        className="min-h-[42px] px-3 rounded-lg bg-amber-50 text-[#B45309] border border-amber-200 font-semibold text-xs shrink-0"
                      >
                        Pay Full
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pl-5 pr-2">Bill No</th>
                  <th className="py-2.5 px-2">Date / Due</th>
                  <th className="py-2.5 px-2 text-right">Total</th>
                  <th className="py-2.5 px-2 text-right">Paid</th>
                  <th className="py-2.5 px-2 text-right">Balance Due</th>
                  <th className="py-2.5 px-2 text-right w-48">Amount Applied</th>
                  <th className="py-2.5 pl-2 pr-5 text-right w-24">Quick</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!supplierId ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      Select a supplier above to view open bills.
                    </td>
                  </tr>
                ) : openBills.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      No open bills remaining for this supplier.
                    </td>
                  </tr>
                ) : (
                  openBills.map((bill) => {
                    const remaining = Math.max(0, bill.total_amount - bill.amount_paid);
                    const applied = allocMap[bill.id] ?? 0;
                    return (
                      <tr key={bill.id} className={applied > 0 ? "bg-amber-50/40" : "hover:bg-[#F8FAFC]"}>
                        <td className="py-2.5 pl-5 pr-2 font-financial font-bold text-[#0F172A]">
                          {bill.bill_no}
                        </td>
                        <td className="py-2.5 px-2 font-financial text-slate-500">
                          {bill.date} {bill.due_date ? `→ ${bill.due_date}` : ""}
                        </td>
                        <td className="py-2.5 px-2 text-right font-financial text-slate-700">
                          {formatMoney(bill.total_amount, currencyCode)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-financial text-slate-500">
                          {formatMoney(bill.amount_paid, currencyCode)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-financial font-bold text-[#D97706]">
                          {formatMoney(remaining, currencyCode)}
                        </td>
                        <td className="py-2.5 px-2">
                          <CurrencyInput
                            valueMinor={applied}
                            currencyCode={currencyCode}
                            onChangeMinor={(v) =>
                              setAllocMap((prev) => ({
                                ...prev,
                                [bill.id]: Math.min(remaining, Math.max(0, v)),
                              }))
                            }
                          />
                        </td>
                        <td className="py-2.5 pl-2 pr-5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setAllocMap((prev) => ({ ...prev, [bill.id]: remaining }))
                            }
                            className="px-2.5 py-1 rounded-md bg-amber-50 text-[#B45309] hover:bg-amber-100 font-semibold text-[11px]"
                          >
                            Pay Full
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 sm:px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                Total Payment Applied
              </span>
              <span className="font-financial text-base font-bold text-[#0F172A]">
                {formatMoney(totalApplied, currencyCode)}
              </span>
            </div>
            <button
              type="submit"
              disabled={saving || totalApplied <= 0}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
              {saving ? "Recording Payment..." : "Record Supplier Payment"}
            </button>
          </div>
        </div>
      </form>

      {history.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
          <div className="px-5 py-3 bg-[#F8FAFC] border-b border-slate-200">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Recent Supplier Payments
            </h4>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {history.slice(0, 10).map((p) => (
              <div key={p.id} className="px-5 py-2.5 flex items-center justify-between">
                <div>
                  <span className="font-financial font-bold text-[#0F172A] mr-2">
                    {p.payment_no}
                  </span>
                  <span className="font-medium text-slate-700 mr-2">{p.card_name}</span>
                  <span className="font-financial text-slate-400">
                    {p.date} · {p.bank_account_name}
                  </span>
                </div>
                <span className="font-financial font-bold text-[#D97706]">
                  {formatMoney(p.amount, currencyCode)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
