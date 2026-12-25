import { useEffect, useState } from "react";
import { X, Pencil, Package } from "lucide-react";
import { api } from "../../lib/api";
import { formatMoney, formatQty } from "../../lib/currency";
import { useI18n } from "../../lib/i18n";
import type { InventoryMovement, Item } from "../../types/accounting";

interface StockCardDrawerProps {
  item: Item | null;
  currencyCode: string;
  onClose: () => void;
  onEdit: (item: Item) => void;
}

export function StockCardDrawer({
  item,
  currencyCode,
  onClose,
  onEdit,
}: StockCardDrawerProps) {
  const { tr } = useI18n();
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!item) return;
    setLoading(true);
    api
      .listItemMovements(item.id)
      .then((list) => setMovements(list))
      .catch(() => setMovements([]))
      .finally(() => setLoading(false));
  }, [item]);

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-[2px] flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white h-full shadow-elevated border-l border-slate-200 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 bg-[#F8FAFC] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-financial text-xs font-bold px-2 py-0.5 rounded bg-[#0F172A] text-white">
                {item.item_code}
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-[#059669] border border-emerald-200">
                Kartu Stok · {item.unit}
              </span>
            </div>
            <h3 className="text-lg font-bold text-[#0F172A] mt-2 truncate">{item.name}</h3>
            {item.description && (
              <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onEdit(item)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 bg-white">
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
            <span className="text-[11px] font-medium text-slate-400">{tr("Stok Tersedia", "Qty On Hand")}</span>
            <p className="font-financial text-base font-bold text-[#0F172A] mt-0.5">
              {formatQty(item.quantity_on_hand)} {item.unit}
            </p>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
            <span className="text-[11px] font-medium text-slate-400">{tr("HPP Rata-Rata", "Moving Avg Cost")}</span>
            <p className="font-financial text-base font-bold text-[#D97706] mt-0.5">
              {formatMoney(item.average_cost, currencyCode)}
            </p>
          </div>
          <div className="rounded-xl bg-[#0F172A] text-white p-3">
            <span className="text-[11px] font-medium text-slate-400">{tr("Total Valuasi", "Total Valuation")}</span>
            <p className="font-financial text-base font-bold text-emerald-400 mt-0.5">
              {formatMoney(item.total_value, currencyCode)}
            </p>
          </div>
        </div>

        {/* Chronological Stock Ledger */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-[#10B981]" />
              {tr("Mutasi Kartu Stok", "Stock Movement Ledger (Kartu Stok)")}
            </h4>
            <span className="font-financial text-xs text-slate-400">
              {movements.length} {tr("mutasi", "movements")}
            </span>
          </div>

          {loading ? (
            <p className="text-xs text-slate-400 py-8 text-center">{tr("Memuat kartu stok...", "Loading stock card...")}</p>
          ) : movements.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-8 text-center">
              <p className="text-xs text-slate-500">
                {tr(
                  "Belum ada mutasi persediaan. Catat Tagihan Pembelian atau Penyesuaian Stok untuk mulai melacak kartu stok.",
                  "No inventory movements recorded yet. Post a Purchase Bill or Stock Adjustment to begin tracking stock."
                )}
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full min-w-[480px] text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pl-3 pr-2">{tr("Tanggal", "Date")}</th>
                    <th className="py-2.5 px-2">{tr("Tipe / Ref", "Type / Ref")}</th>
                    <th className="py-2.5 px-2 text-right">{tr("Selisih Qty", "Qty Δ")}</th>
                    <th className="py-2.5 px-2 text-right">{tr("Harga Satuan", "Unit Cost")}</th>
                    <th className="py-2.5 px-2 text-right">{tr("Saldo Qty", "Bal Qty")}</th>
                    <th className="py-2.5 pl-2 pr-3 text-right">{tr("HPP Rata-Rata", "Avg Cost")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movements.map((m) => (
                    <tr key={m.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 pl-3 pr-2 font-financial text-slate-600 whitespace-nowrap">
                        {m.date}
                      </td>
                      <td className="py-2.5 px-2">
                        <span className="font-semibold text-[#0F172A] block">{m.movement_type}</span>
                        <span className="font-financial text-[10px] text-slate-400">
                          {m.reference_no || m.journal_no || "—"}
                        </span>
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-financial font-bold whitespace-nowrap ${
                          m.quantity_change >= 0 ? "text-[#10B981]" : "text-[#D97706]"
                        }`}
                      >
                        {m.quantity_change > 0 ? "+" : ""}
                        {formatQty(m.quantity_change)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-financial text-slate-700 whitespace-nowrap">
                        {formatMoney(m.unit_cost, currencyCode)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-financial font-bold text-[#0F172A] whitespace-nowrap">
                        {formatQty(m.balance_qty)}
                      </td>
                      <td className="py-2.5 pl-2 pr-3 text-right font-financial text-slate-700 whitespace-nowrap">
                        {formatMoney(m.balance_avg_cost, currencyCode)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
