import { useEffect, useMemo, useState } from "react";
import { ClipboardCheck, CheckCircle2 } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatMoney, formatQty, todayIsoDate } from "../../lib/currency";
import type { Account, Item } from "../../types/accounting";

interface CountInventoryPanelProps {
  items: Item[];
  accounts: Account[];
  currencyCode: string;
  onAdjusted: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function CountInventoryPanel({
  items,
  accounts,
  currencyCode,
  onAdjusted,
  onNotify,
}: CountInventoryPanelProps) {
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
          ["CostOfSales", "Expense", "OtherExpense", "OtherIncome"].includes(a.classification)
      ),
    [accounts]
  );

  const [date, setDate] = useState(todayIsoDate);
  const [contraAccountId, setContraAccountId] = useState<number | null>(null);
  const [memo, setMemo] = useState("Monthly Stock Opname");
  const [countedMap, setCountedMap] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (contraAccountId === null && contraAccounts.length > 0) {
      const def = contraAccounts.find((a) => a.code === "5-1100") ?? contraAccounts[0];
      setContraAccountId(def.id);
    }
  }, [contraAccounts, contraAccountId]);

  useEffect(() => {
    const initial: Record<number, string> = {};
    for (const item of inventoriedItems) {
      initial[item.id] = String(item.quantity_on_hand);
    }
    setCountedMap(initial);
  }, [inventoriedItems]);

  const discrepancies = useMemo(() => {
    return inventoriedItems
      .map((item) => {
        const raw = countedMap[item.id];
        const counted = raw === undefined || raw.trim() === "" ? item.quantity_on_hand : Number.parseFloat(raw);
        const safeCounted = Number.isFinite(counted) ? counted : item.quantity_on_hand;
        const diff = safeCounted - item.quantity_on_hand;
        return { item, counted: safeCounted, diff };
      })
      .filter((row) => Math.abs(row.diff) > 1e-6);
  }, [inventoriedItems, countedMap]);

  const handlePostOpname = async () => {
    if (discrepancies.length === 0 || contraAccountId === null) return;
    setSaving(true);
    try {
      const entry = await api.adjustInventory({
        date,
        reference_no: "",
        memo: memo.trim() || "Stock Opname Adjustment",
        movement_type: "StockOpname",
        lines: discrepancies.map((d) => ({
          item_id: d.item.id,
          quantity_change: d.diff,
          unit_cost: d.item.average_cost > 0 ? d.item.average_cost : d.item.standard_buy_price,
          contra_account_id: contraAccountId,
          line_memo: `Stock Opname: System ${formatQty(d.item.quantity_on_hand)} -> Counted ${formatQty(d.counted)}`,
        })),
      });
      await onAdjusted();
      onNotify(
        "success",
        "Stock Opname Posted",
        `${entry.journal_no} adjusted ${discrepancies.length} item(s) and updated Inventory Asset & Shrinkage accounts.`
      );
    } catch (err) {
      onNotify("error", "Stock Opname Failed", extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-card grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Stock Opname Date
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Adjustment / Shrinkage Account
          </label>
          <select
            value={contraAccountId ?? ""}
            onChange={(e) =>
              setContraAccountId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A] bg-white"
          >
            {contraAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} — {a.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Memo</label>
          <input
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A]"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
        <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#10B981]" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Physical Inventory Count ({inventoriedItems.length} Inventoried Items)
            </h4>
          </div>
          <button
            type="button"
            disabled={saving || discrepancies.length === 0 || contraAccountId === null}
            onClick={handlePostOpname}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-45 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {saving
              ? "Posting Adjustment Journal..."
              : `Post Adjustment Journal (${discrepancies.length} Changes)`}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-5 pr-3 w-32">Item Code</th>
                <th className="py-3 px-3">Item Name</th>
                <th className="py-3 px-3 text-right w-36">Avg Cost</th>
                <th className="py-3 px-3 text-right w-32">System Qty</th>
                <th className="py-3 px-3 text-right w-36">Counted Qty</th>
                <th className="py-3 pl-3 pr-5 text-right w-32">Difference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inventoriedItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No active inventoried items to count yet.
                  </td>
                </tr>
              ) : (
                inventoriedItems.map((item) => {
                  const raw = countedMap[item.id] ?? String(item.quantity_on_hand);
                  const counted = Number.parseFloat(raw);
                  const diff = Number.isFinite(counted) ? counted - item.quantity_on_hand : 0;
                  const changed = Math.abs(diff) > 1e-6;

                  return (
                    <tr
                      key={item.id}
                      className={changed ? "bg-amber-50/40" : "hover:bg-[#F8FAFC]"}
                    >
                      <td className="py-2.5 pl-5 pr-3 font-financial text-xs font-bold text-[#0F172A]">
                        {item.item_code}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-medium text-[#0F172A]">{item.name}</span>
                        <span className="text-xs text-slate-400 ml-2">({item.unit})</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-financial text-xs text-slate-600">
                        {formatMoney(item.average_cost, currencyCode)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-financial text-xs font-semibold text-slate-700">
                        {formatQty(item.quantity_on_hand)}
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min={0}
                          value={raw}
                          onChange={(e) =>
                            setCountedMap((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-right font-financial text-xs font-bold text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
                        />
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-financial text-xs font-bold">
                        {changed ? (
                          <span className={diff > 0 ? "text-[#10B981]" : "text-[#D97706]"}>
                            {diff > 0 ? "+" : ""}
                            {formatQty(diff)}
                          </span>
                        ) : (
                          <span className="text-slate-300">0</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
