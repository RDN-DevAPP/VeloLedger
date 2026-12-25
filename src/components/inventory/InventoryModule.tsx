import { useEffect, useMemo, useState } from "react";
import {
  Package,
  SlidersHorizontal,
  ClipboardCheck,
  Plus,
  Search,
  AlertTriangle,
  Pencil,
  Power,
  Trash2,
  Eye,
} from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatMoney, formatQty } from "../../lib/currency";
import { useI18n } from "../../lib/i18n";
import { EmptyState } from "../common/EmptyState";
import { ItemModal } from "./ItemModal";
import { StockCardDrawer } from "./StockCardDrawer";
import { AdjustInventoryPanel } from "./AdjustInventoryPanel";
import { CountInventoryPanel } from "./CountInventoryPanel";
import type { Account, InventorySubTab, Item, TaxCode } from "../../types/accounting";

interface InventoryModuleProps {
  items: Item[];
  accounts: Account[];
  taxCodes: TaxCode[];
  currencyCode: string;
  initialTab?: InventorySubTab;
  onRefresh: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function InventoryModule({
  items,
  accounts,
  taxCodes,
  currencyCode,
  initialTab = "items",
  onRefresh,
  onNotify,
}: InventoryModuleProps) {
  const { t, tr } = useI18n();
  const [subTab, setSubTab] = useState<InventorySubTab>(initialTab);
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [inspectingItem, setInspectingItem] = useState<Item | null>(null);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (!showInactive && !item.is_active) return false;
      if (q) {
        return (
          item.item_code.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, search, showInactive]);

  const totalInventoryValue = useMemo(
    () => items.filter((i) => i.is_inventoried).reduce((sum, i) => sum + i.total_value, 0),
    [items]
  );

  const lowStockCount = useMemo(
    () =>
      items.filter(
        (i) => i.is_inventoried && i.is_active && i.min_stock_level > 0 && i.quantity_on_hand <= i.min_stock_level
      ).length,
    [items]
  );

  const handleToggleActive = async (item: Item) => {
    try {
      const updated = await api.setItemActive(item.id, !item.is_active);
      await onRefresh();
      onNotify(
        "success",
        updated.is_active ? "Item Reactivated" : "Item Deactivated",
        `${updated.item_code} — ${updated.name}`
      );
    } catch (err) {
      onNotify("error", "Unable to Update Item", extractErrorMessage(err));
    }
  };

  const handleDelete = async (item: Item) => {
    try {
      await api.deleteItem(item.id);
      await onRefresh();
      if (inspectingItem?.id === item.id) setInspectingItem(null);
      onNotify("success", "Item Deleted", `${item.item_code} removed.`);
    } catch (err) {
      onNotify("error", "Cannot Delete Item", extractErrorMessage(err));
    }
  };

  const tabs: { id: InventorySubTab; label: string; icon: typeof Package }[] = [
    { id: "items", label: t("inventory.tabItems"), icon: Package },
    { id: "adjust", label: t("inventory.tabAdjust"), icon: SlidersHorizontal },
    { id: "opname", label: t("inventory.tabOpname"), icon: ClipboardCheck },
  ];

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <div className="bento-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#0F172A] tracking-tight">
            {t("inventory.title")}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {t("inventory.subtitle")}{" "}
            <span className="font-financial font-bold text-[#0F172A]">
              {formatMoney(totalInventoryValue, currencyCode)}
            </span>
            {lowStockCount > 0 && (
              <span className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-[#D97706]">
                <AlertTriangle className="w-3.5 h-3.5" />
                {lowStockCount} {tr("stok menipis", "low stock")}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap p-1 rounded-xl bg-slate-200/70 border border-slate-200 w-full lg:w-auto max-w-full">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  active
                    ? "bg-white text-[#0F172A] shadow-sm"
                    : "text-slate-600 hover:text-[#0F172A]"
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-[#10B981]" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {subTab === "items" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-3.5 sm:px-4 py-3 shadow-card">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
              <div className="relative flex-1 w-full sm:max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr("Cari kode, nama, atau deskripsi barang...", "Search item code, name, or description...")}
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                  className="accent-[#10B981] rounded"
                />
                <span>{tr("Tampilkan Nonaktif", "Show Inactive")}</span>
              </label>
            </div>

            <button
              onClick={() => {
                setEditingItem(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] shadow-sm w-full sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              {tr("Barang Baru", "New Item")}
            </button>
          </div>

          {/* Mobile Stacked Bento Cards */}
          <div className="md:hidden space-y-2.5">
            {filteredItems.length === 0 ? (
              <div className="bento-card p-6">
                <EmptyState
                  icon={Package}
                  title={
                    items.length === 0
                      ? tr("Belum Ada Barang Persediaan", "No Inventory Items Yet")
                      : tr("Barang Tidak Ditemukan", "No Matching Items")
                  }
                  description={
                    items.length === 0
                      ? tr(
                          "Tambahkan produk pertama Anda untuk penilaian HPP otomatis.",
                          "Add your first product for automated valuation."
                        )
                      : tr("Coba ubah kata kunci pencarian.", "Try adjusting your search.")
                  }
                  actionLabel={
                    items.length === 0
                      ? tr("+ Tambah Barang Pertama", "+ Add First Item")
                      : undefined
                  }
                  onAction={() => {
                    setEditingItem(null);
                    setModalOpen(true);
                  }}
                />
              </div>
            ) : (
              filteredItems.map((item) => {
                const isLow =
                  item.is_inventoried &&
                  item.min_stock_level > 0 &&
                  item.quantity_on_hand <= item.min_stock_level;
                return (
                  <div
                    key={`m-${item.id}`}
                    onClick={() => setInspectingItem(item)}
                    className={`bento-card p-3.5 cursor-pointer active:scale-[0.99] transition-transform ${
                      !item.is_active ? "opacity-60" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-financial text-xs font-bold text-[#0F172A]">
                            {item.item_code}
                          </span>
                          {item.is_inventoried ? (
                            <span
                              className={`font-financial text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                isLow
                                  ? "bg-amber-50 text-[#D97706]"
                                  : "bg-emerald-50 text-[#059669]"
                              }`}
                            >
                              {isLow && <AlertTriangle className="w-2.5 h-2.5" />}
                              {formatQty(item.quantity_on_hand)} {item.unit}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400">Non-Stock</span>
                          )}
                        </div>
                        <p className="text-sm font-bold text-[#0F172A] mt-1 truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] font-financial text-slate-400 mt-0.5">
                          {tr("Jual", "Sell")}: {formatMoney(item.standard_sell_price, currencyCode)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-financial text-xs font-bold text-[#0F172A]">
                          {item.is_inventoried
                            ? formatMoney(item.total_value, currencyCode)
                            : "—"}
                        </p>
                        {item.is_inventoried && (
                          <p className="font-financial text-[10px] text-slate-400 mt-0.5">
                            {tr("Rata-rata", "Avg")} {formatMoney(item.average_cost, currencyCode)}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden md:block bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pl-5 pr-3 w-28">{tr("Kode", "Code")}</th>
                    <th className="py-3 px-3">{tr("Nama Barang", "Item Name")}</th>
                    <th className="py-3 px-3 text-right w-28">{tr("Stok", "Qty On Hand")}</th>
                    <th className="py-3 px-3 text-right w-36">{tr("HPP Rata-Rata", "Avg Cost")}</th>
                    <th className="py-3 px-3 text-right w-40">{tr("Total Nilai", "Total Value")}</th>
                    <th className="py-3 px-3 text-right w-36">{tr("Harga Jual", "Sell Price")}</th>
                    <th className="py-3 pl-3 pr-5 text-right w-32">{tr("Aksi", "Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <EmptyState
                          icon={Package}
                          title={
                            items.length === 0
                              ? tr("Belum Ada Barang Persediaan", "No Inventory Items Yet")
                              : tr("Barang Tidak Ditemukan", "No Matching Items")
                          }
                          description={
                            items.length === 0
                              ? tr(
                                  "Tambahkan produk pertama Anda untuk mengaktifkan penilaian HPP Rata-Rata Bergerak dan Kartu Stok otomatis.",
                                  "Add your first product to enable perpetual Moving Average Cost valuation and automated Stock Cards."
                                )
                              : tr(
                                  "Coba ubah kata kunci pencarian atau tampilkan barang nonaktif.",
                                  "Try adjusting your search query or toggling inactive items."
                                )
                          }
                          actionLabel={
                            items.length === 0
                              ? tr("+ Tambah Barang Pertama", "+ Add First Item")
                              : undefined
                          }
                          onAction={() => {
                            setEditingItem(null);
                            setModalOpen(true);
                          }}
                        />
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((item) => {
                      const isLow =
                        item.is_inventoried &&
                        item.min_stock_level > 0 &&
                        item.quantity_on_hand <= item.min_stock_level;

                      return (
                        <tr
                          key={item.id}
                          onClick={() => setInspectingItem(item)}
                          className={`cursor-pointer hover:bg-[#F8FAFC] transition-colors ${
                            !item.is_active ? "opacity-55" : ""
                          }`}
                        >
                          <td className="py-3 pl-5 pr-3 font-financial text-xs font-bold text-[#0F172A] whitespace-nowrap">
                            {item.item_code}
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-semibold text-[#0F172A] leading-tight">{item.name}</p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[11px] text-slate-400">{item.unit}</span>
                              {item.is_inventoried && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-emerald-50 text-[#059669]">
                                  Inventoried
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            {item.is_inventoried ? (
                              <span
                                className={`font-financial text-xs font-bold inline-flex items-center gap-1 ${
                                  isLow ? "text-[#D97706] bg-amber-50 px-2 py-0.5 rounded-full" : "text-[#0F172A]"
                                }`}
                              >
                                {isLow && <AlertTriangle className="w-3 h-3" />}
                                {formatQty(item.quantity_on_hand)}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">Non-Stock</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-financial text-xs text-slate-700 whitespace-nowrap">
                            {item.is_inventoried ? formatMoney(item.average_cost, currencyCode) : "—"}
                          </td>
                          <td className="py-3 px-3 text-right font-financial text-xs font-bold text-[#0F172A] whitespace-nowrap">
                            {item.is_inventoried ? formatMoney(item.total_value, currencyCode) : "—"}
                          </td>
                          <td className="py-3 px-3 text-right font-financial text-xs font-medium text-[#059669] whitespace-nowrap">
                            {formatMoney(item.standard_sell_price, currencyCode)}
                          </td>
                          <td
                            className="py-3 pl-3 pr-5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => setInspectingItem(item)}
                                title="View Kartu Stok"
                                className="p-1.5 rounded-md text-slate-400 hover:text-[#10B981] hover:bg-emerald-50"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  setEditingItem(item);
                                  setModalOpen(true);
                                }}
                                title="Edit item"
                                className="p-1.5 rounded-md text-slate-400 hover:text-[#0F172A] hover:bg-slate-100"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleToggleActive(item)}
                                title={item.is_active ? "Deactivate" : "Reactivate"}
                                className="p-1.5 rounded-md text-slate-400 hover:text-[#D97706] hover:bg-amber-50"
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDelete(item)}
                                title="Delete item"
                                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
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
      )}

      {subTab === "adjust" && (
        <AdjustInventoryPanel
          items={items}
          accounts={accounts}
          currencyCode={currencyCode}
          onAdjusted={onRefresh}
          onNotify={onNotify}
        />
      )}

      {subTab === "opname" && (
        <CountInventoryPanel
          items={items}
          accounts={accounts}
          currencyCode={currencyCode}
          onAdjusted={onRefresh}
          onNotify={onNotify}
        />
      )}

      <ItemModal
        isOpen={modalOpen}
        editingItem={editingItem}
        accounts={accounts}
        taxCodes={taxCodes}
        currencyCode={currencyCode}
        onClose={() => setModalOpen(false)}
        onSaved={async (saved, isNew) => {
          await onRefresh();
          if (inspectingItem?.id === saved.id) setInspectingItem(saved);
          onNotify(
            "success",
            isNew ? "Inventory Item Created" : "Inventory Item Updated",
            `${saved.item_code} — ${saved.name}`
          );
        }}
      />

      <StockCardDrawer
        item={inspectingItem}
        currencyCode={currencyCode}
        onClose={() => setInspectingItem(null)}
        onEdit={(it) => {
          setEditingItem(it);
          setModalOpen(true);
        }}
      />
    </div>
  );
}
