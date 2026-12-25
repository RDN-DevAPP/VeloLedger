import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatBpsAsPercent } from "../../lib/currency";
import { CurrencyInput } from "../common/CurrencyInput";
import type { Account, Item, TaxCode } from "../../types/accounting";

interface ItemModalProps {
  isOpen: boolean;
  editingItem: Item | null;
  accounts: Account[];
  taxCodes: TaxCode[];
  currencyCode: string;
  onClose: () => void;
  onSaved: (item: Item, isNew: boolean) => void;
}

export function ItemModal({
  isOpen,
  editingItem,
  accounts,
  taxCodes,
  currencyCode,
  onClose,
  onSaved,
}: ItemModalProps) {
  const [itemCode, setItemCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [unit, setUnit] = useState("Pcs");
  const [isBought, setIsBought] = useState(true);
  const [isSold, setIsSold] = useState(true);
  const [isInventoried, setIsInventoried] = useState(true);
  const [cogsAccId, setCogsAccId] = useState<number | null>(null);
  const [incomeAccId, setIncomeAccId] = useState<number | null>(null);
  const [assetAccId, setAssetAccId] = useState<number | null>(null);
  const [buyPrice, setBuyPrice] = useState(0);
  const [sellPrice, setSellPrice] = useState(0);
  const [taxBuyId, setTaxBuyId] = useState<number | null>(null);
  const [taxSellId, setTaxSellId] = useState<number | null>(null);
  const [minStock, setMinStock] = useState("5");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const detailAccounts = useMemo(
    () => accounts.filter((a) => a.account_type === "Detail" && a.is_active),
    [accounts]
  );

  const costAccounts = useMemo(
    () =>
      detailAccounts.filter((a) =>
        ["CostOfSales", "Expense", "OtherExpense"].includes(a.classification)
      ),
    [detailAccounts]
  );
  const incomeAccounts = useMemo(
    () =>
      detailAccounts.filter((a) => ["Income", "OtherIncome"].includes(a.classification)),
    [detailAccounts]
  );
  const assetAccounts = useMemo(
    () => detailAccounts.filter((a) => a.classification === "Asset"),
    [detailAccounts]
  );

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingItem) {
      setItemCode(editingItem.item_code);
      setName(editingItem.name);
      setDescription(editingItem.description);
      setUnit(editingItem.unit);
      setIsBought(editingItem.is_bought);
      setIsSold(editingItem.is_sold);
      setIsInventoried(editingItem.is_inventoried);
      setCogsAccId(editingItem.cost_of_sales_account_id);
      setIncomeAccId(editingItem.income_account_id);
      setAssetAccId(editingItem.asset_account_id);
      setBuyPrice(editingItem.standard_buy_price);
      setSellPrice(editingItem.standard_sell_price);
      setTaxBuyId(editingItem.tax_code_buy_id);
      setTaxSellId(editingItem.tax_code_sell_id);
      setMinStock(String(editingItem.min_stock_level));
      setIsActive(editingItem.is_active);
    } else {
      const defAsset = assetAccounts.find((a) => a.code === "1-1300") ?? assetAccounts[0] ?? null;
      const defCogs = costAccounts.find((a) => a.code === "5-1100") ?? costAccounts[0] ?? null;
      const defInc = incomeAccounts.find((a) => a.code === "4-1100") ?? incomeAccounts[0] ?? null;
      const defPpn = taxCodes.find((t) => t.code === "PPN") ?? null;

      setName("");
      setDescription("");
      setUnit("Pcs");
      setIsBought(true);
      setIsSold(true);
      setIsInventoried(true);
      setCogsAccId(defCogs?.id ?? null);
      setIncomeAccId(defInc?.id ?? null);
      setAssetAccId(defAsset?.id ?? null);
      setBuyPrice(0);
      setSellPrice(0);
      setTaxBuyId(defPpn?.id ?? null);
      setTaxSellId(defPpn?.id ?? null);
      setMinStock("5");
      setIsActive(true);
      api
        .getNextItemCode()
        .then((code) => setItemCode(code))
        .catch(() => setItemCode("BRG-001"));
    }
  }, [isOpen, editingItem, assetAccounts, costAccounts, incomeAccounts, taxCodes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Item name is required.");
      return;
    }

    const parsedMinStock = Math.max(0, Number.parseFloat(minStock) || 0);
    setSaving(true);
    try {
      const payload = {
        item_code: itemCode.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim(),
        unit: unit.trim() || "Pcs",
        is_bought: isBought,
        is_sold: isSold,
        is_inventoried: isInventoried,
        cost_of_sales_account_id: isBought || isInventoried ? cogsAccId : null,
        income_account_id: isSold ? incomeAccId : null,
        asset_account_id: isInventoried ? assetAccId : null,
        standard_buy_price: buyPrice,
        standard_sell_price: sellPrice,
        tax_code_buy_id: taxBuyId,
        tax_code_sell_id: taxSellId,
        min_stock_level: parsedMinStock,
        is_active: isActive,
      };

      if (editingItem) {
        const updated = await api.updateItem({ id: editingItem.id, ...payload });
        onSaved(updated, false);
      } else {
        const created = await api.createItem(payload);
        onSaved(created, true);
      }
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-elevated overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#0F172A]">
              {editingItem ? `Edit Item — ${editingItem.item_code}` : "New Inventory Item"}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure MYOB buy/sell/inventory flags, linked GL accounts, and pricing.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
            {error && (
              <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Item Code *
                </label>
                <input
                  type="text"
                  value={itemCode}
                  onChange={(e) => setItemCode(e.target.value.toUpperCase())}
                  placeholder="BRG-001"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial font-bold text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Item Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. USB-C Docking Hub"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Unit</label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Pcs"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Description
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional specification or SKU note"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
              />
            </div>

            {/* 3 MYOB Item Profile Checkboxes + Linked Accounts */}
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                MYOB Item Profile & Account Mapping
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isBought}
                    onChange={(e) => setIsBought(e.target.checked)}
                    className="w-4 h-4 accent-[#10B981] rounded"
                  />
                  <span>I Buy This Item</span>
                </label>
                <select
                  disabled={!isBought && !isInventoried}
                  value={cogsAccId ?? ""}
                  onChange={(e) =>
                    setCogsAccId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial bg-white disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">Cost of Sales / Expense Account...</option>
                  {costAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSold}
                    onChange={(e) => setIsSold(e.target.checked)}
                    className="w-4 h-4 accent-[#10B981] rounded"
                  />
                  <span>I Sell This Item</span>
                </label>
                <select
                  disabled={!isSold}
                  value={incomeAccId ?? ""}
                  onChange={(e) =>
                    setIncomeAccId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial bg-white disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">Income Account for Tracking Sales...</option>
                  {incomeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isInventoried}
                    onChange={(e) => setIsInventoried(e.target.checked)}
                    className="w-4 h-4 accent-[#10B981] rounded"
                  />
                  <span>I Inventory This Item (Perpetual)</span>
                </label>
                <select
                  disabled={!isInventoried}
                  value={assetAccId ?? ""}
                  onChange={(e) =>
                    setAssetAccId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial bg-white disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">Asset Account for Item Inventory...</option>
                  {assetAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Pricing & Tax Codes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Standard Buy Price
                </label>
                <CurrencyInput
                  valueMinor={buyPrice}
                  currencyCode={currencyCode}
                  onChangeMinor={(v) => setBuyPrice(Math.max(0, v))}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Standard Sell Price
                </label>
                <CurrencyInput
                  valueMinor={sellPrice}
                  currencyCode={currencyCode}
                  onChangeMinor={(v) => setSellPrice(Math.max(0, v))}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Default Buying Tax Code
                </label>
                <select
                  value={taxBuyId ?? ""}
                  onChange={(e) =>
                    setTaxBuyId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-financial bg-white"
                >
                  <option value="">None (NT)</option>
                  {taxCodes.map((tc) => (
                    <option key={tc.id} value={tc.id}>
                      {tc.code} ({formatBpsAsPercent(tc.rate_bps)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Default Selling Tax Code
                </label>
                <select
                  value={taxSellId ?? ""}
                  onChange={(e) =>
                    setTaxSellId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-financial bg-white"
                >
                  <option value="">None (NT)</option>
                  {taxCodes.map((tc) => (
                    <option key={tc.id} value={tc.id}>
                      {tc.code} ({formatBpsAsPercent(tc.rate_bps)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Minimum Stock Alert Level
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={0}
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-right text-[#0F172A]"
                />
              </div>

              {editingItem && (
                <div className="flex items-end">
                  <label className="w-full flex items-center justify-between px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-slate-200 cursor-pointer">
                    <span className="text-xs font-semibold text-[#0F172A]">Item Active</span>
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="w-4 h-4 accent-[#10B981] rounded"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>

          <div className="px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-60 shadow-sm"
            >
              {saving ? "Saving..." : editingItem ? "Save Changes" : "Create Item"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
