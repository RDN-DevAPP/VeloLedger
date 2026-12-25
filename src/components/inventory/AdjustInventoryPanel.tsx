import { useMemo, useState } from "react";
import { Plus, Trash2, SlidersHorizontal } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatMoney, formatQty, todayIsoDate } from "../../lib/currency";
import { CurrencyInput } from "../common/CurrencyInput";
import type { Account, Item } from "../../types/accounting";

interface AdjustInventoryPanelProps {
  items: Item[];
  accounts: Account[];
  currencyCode: string;
  onAdjusted: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

interface AdjRow {
  key: number;
  itemId: number | null;
  qtyChange: string;
  unitCost: number;
  contraAccountId: number | null;
  lineMemo: string;
}

export function AdjustInventoryPanel({
  items,
  accounts,
  currencyCode,
  onAdjusted,
  onNotify,
}: AdjustInventoryPanelProps) {
  const inventoriedItems = useMemo(
    () => items.filter((i) => i.is_inventoried && i.is_active),
    [items]
  );

  const contraAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.account_type === "Detail" &&
          a.is_active &&
          ["CostOfSales", "Expense", "OtherExpense", "Equity", "OtherIncome"].includes(
            a.classification
          )
      ),
    [accounts]
  );

  const defaultContraId = useMemo(
    () =>
      (contraAccounts.find((a) => a.code === "5-1100") ?? contraAccounts[0])?.id ?? null,
    [contraAccounts]
  );

  const [date, setDate] = useState(todayIsoDate);
  const [referenceNo, setReferenceNo] = useState("");
  const [memo, setMemo] = useState("");
  const [rows, setRows] = useState<AdjRow[]>([
    {
      key: Date.now(),
      itemId: null,
      qtyChange: "",
      unitCost: 0,
      contraAccountId: defaultContraId,
      lineMemo: "",
    },
  ]);
  const [saving, setSaving] = useState(false);

  const updateRow = (key: number, patch: Partial<AdjRow>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validRows = rows
      .map((r) => ({
        ...r,
        qtyNum: Number.parseFloat(r.qtyChange) || 0,
      }))
      .filter((r) => r.itemId !== null && Math.abs(r.qtyNum) > 1e-9);

    if (validRows.length === 0) {
      onNotify("warning", "No Adjustment Entered", "Select an item and enter a non-zero quantity (+/-).");
      return;
    }
    if (validRows.some((r) => r.contraAccountId === null)) {
      onNotify("warning", "Missing Account", "Please select a contra expense/adjustment account.");
      return;
    }

    setSaving(true);
    try {
      const entry = await api.adjustInventory({
        date,
        reference_no: referenceNo.trim(),
        memo: memo.trim(),
        movement_type: "Adjustment",
        lines: validRows.map((r) => ({
          item_id: r.itemId!,
          quantity_change: r.qtyNum,
          unit_cost: r.unitCost > 0 ? r.unitCost : null,
          contra_account_id: r.contraAccountId!,
          line_memo: r.lineMemo.trim(),
        })),
      });
      await onAdjusted();
      setReferenceNo("");
      setMemo("");
      setRows([
        {
          key: Date.now(),
          itemId: null,
          qtyChange: "",
          unitCost: 0,
          contraAccountId: defaultContraId,
          lineMemo: "",
        },
      ]);
      onNotify("success", "Inventory Adjusted", `${entry.journal_no} posted to ledger.`);
    } catch (err) {
      onNotify("error", "Adjustment Failed", extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-card grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Date</label>
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Reference No</label>
          <input
            type="text"
            value={referenceNo}
            onChange={(e) => setReferenceNo(e.target.value)}
            placeholder="Auto (ADJ-YYYY-NNNN)"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Memo</label>
          <input
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="e.g. Damaged stock write-off or initial stock"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A]"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
        <div className="px-5 py-3 bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#D97706]" />
            Adjustment Lines (+ for Stock In, - for Stock Out)
          </h4>
          <button
            type="button"
            onClick={() =>
              setRows((prev) => [
                ...prev,
                {
                  key: Date.now() + Math.floor(Math.random() * 10000),
                  itemId: null,
                  qtyChange: "",
                  unitCost: 0,
                  contraAccountId: defaultContraId,
                  lineMemo: "",
                },
              ])
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
          >
            <Plus className="w-3.5 h-3.5 text-[#10B981]" />
            Add Line
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pl-5 pr-2 w-64">Item</th>
                <th className="py-2.5 px-2 w-28 text-right">Qty Δ (+/-)</th>
                <th className="py-2.5 px-2 w-44 text-right">Unit Cost</th>
                <th className="py-2.5 px-2 w-60">Contra Account</th>
                <th className="py-2.5 px-2">Memo</th>
                <th className="py-2.5 pl-1 pr-4 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                const selectedItem = inventoriedItems.find((i) => i.id === row.itemId);
                return (
                  <tr key={row.key}>
                    <td className="py-2.5 pl-5 pr-2">
                      <select
                        value={row.itemId ?? ""}
                        onChange={(e) => {
                          const nextId = e.target.value ? Number.parseInt(e.target.value, 10) : null;
                          const it = inventoriedItems.find((i) => i.id === nextId);
                          updateRow(row.key, {
                            itemId: nextId,
                            unitCost: it
                              ? it.average_cost > 0
                                ? it.average_cost
                                : it.standard_buy_price
                              : 0,
                          });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial bg-white"
                      >
                        <option value="">Select inventoried item...</option>
                        {inventoriedItems.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.item_code} — {it.name} (On Hand: {formatQty(it.quantity_on_hand)})
                          </option>
                        ))}
                      </select>
                      {selectedItem && (
                        <p className="text-[10px] font-financial text-slate-400 mt-1">
                          Avg: {formatMoney(selectedItem.average_cost, currencyCode)}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        value={row.qtyChange}
                        onChange={(e) => updateRow(row.key, { qtyChange: e.target.value })}
                        placeholder="-1 or +5"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-right font-financial text-xs text-[#0F172A]"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <CurrencyInput
                        valueMinor={row.unitCost}
                        currencyCode={currencyCode}
                        onChangeMinor={(v) => updateRow(row.key, { unitCost: Math.max(0, v) })}
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <select
                        value={row.contraAccountId ?? ""}
                        onChange={(e) =>
                          updateRow(row.key, {
                            contraAccountId: e.target.value
                              ? Number.parseInt(e.target.value, 10)
                              : null,
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial bg-white"
                      >
                        {contraAccounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.code} — {a.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="text"
                        value={row.lineMemo}
                        onChange={(e) => updateRow(row.key, { lineMemo: e.target.value })}
                        placeholder="Reason..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                      />
                    </td>
                    <td className="py-2.5 pl-1 pr-4 text-right">
                      <button
                        type="button"
                        disabled={rows.length <= 1}
                        onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 disabled:opacity-30"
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

        <div className="px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-50 shadow-sm"
          >
            {saving ? "Posting Adjustment..." : "Record Inventory Adjustment"}
          </button>
        </div>
      </div>
    </form>
  );
}
