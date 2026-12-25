import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Save } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import {
  addDaysIsoDate,
  calcDiscountedLine,
  formatBpsAsPercent,
  formatMoney,
  formatQty,
  parsePercentToBps,
  todayIsoDate,
} from "../../lib/currency";
import { CurrencyInput } from "../common/CurrencyInput";
import { SearchableAccountSelect } from "../common/SearchableAccountSelect";
import type {
  Account,
  Card,
  Currency,
  DocLayout,
  Item,
  PurchaseDetail,
  PurchaseDocType,
  TaxCode,
} from "../../types/accounting";

interface EnterPurchasesFormProps {
  accounts: Account[];
  cards: Card[];
  items: Item[];
  taxCodes: TaxCode[];
  currencies?: Currency[];
  currencyCode: string;
  initialDocType?: PurchaseDocType;
  initialSupplierId?: number | null;
  onCreated: (detail: PurchaseDetail) => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

interface DraftPurchaseLine {
  key: number;
  itemId: number | null;
  accountId: number | null;
  description: string;
  quantity: string;
  unitCost: number;
  discountText: string;
  taxCodeId: number | null;
}

function makeEmptyLine(defaultTaxId: number | null): DraftPurchaseLine {
  return {
    key: Date.now() + Math.floor(Math.random() * 10000),
    itemId: null,
    accountId: null,
    description: "",
    quantity: "1",
    unitCost: 0,
    discountText: "0",
    taxCodeId: defaultTaxId,
  };
}

export function EnterPurchasesForm({
  accounts,
  cards,
  items,
  taxCodes,
  currencies = [],
  currencyCode,
  initialDocType = "Bill",
  initialSupplierId = null,
  onCreated,
  onNotify,
}: EnterPurchasesFormProps) {
  const suppliers = useMemo(
    () => cards.filter((c) => c.card_type === "Supplier" && c.is_active),
    [cards]
  );
  const buyableItems = useMemo(
    () => items.filter((i) => i.is_bought && i.is_active),
    [items]
  );
  const expenseOrAssetAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.account_type === "Detail" &&
          a.is_active &&
          ["Expense", "CostOfSales", "OtherExpense", "Asset"].includes(a.classification)
      ),
    [accounts]
  );
  const defaultPpnId = useMemo(
    () => taxCodes.find((t) => t.code === "PPN")?.id ?? null,
    [taxCodes]
  );

  const [docType, setDocType] = useState<PurchaseDocType>(initialDocType);
  const [layout, setLayout] = useState<DocLayout>("Item");
  const [cardId, setCardId] = useState<number | null>(initialSupplierId);
  const [date, setDate] = useState(todayIsoDate);
  const [dueDate, setDueDate] = useState(() => addDaysIsoDate(todayIsoDate(), 30));
  const [billNo, setBillNo] = useState("");
  const [memo, setMemo] = useState("");
  const [isTaxInclusive, setIsTaxInclusive] = useState(false);
  const [selectedCurrency, setSelectedCurrency] = useState(currencyCode);
  const [rateText, setRateText] = useState("1");
  const [lines, setLines] = useState<DraftPurchaseLine[]>(() => [makeEmptyLine(defaultPpnId)]);
  const [saving, setSaving] = useState(false);

  const rateScaled = useMemo(() => {
    if (selectedCurrency === currencyCode) return 10000;
    const n = Number(rateText.replace(/,/g, "."));
    return Number.isFinite(n) && n > 0 ? Math.round(n * 10000) : 10000;
  }, [selectedCurrency, currencyCode, rateText]);

  const handleCurrencyChange = (code: string) => {
    setSelectedCurrency(code);
    const found = currencies.find((c) => c.code === code);
    if (found) {
      setRateText(String(found.exchange_rate_to_base / 10000));
    } else {
      setRateText("1");
    }
  };

  useEffect(() => {
    setDocType(initialDocType);
  }, [initialDocType]);

  useEffect(() => {
    if (initialSupplierId !== null) setCardId(initialSupplierId);
  }, [initialSupplierId]);

  useEffect(() => {
    api
      .getNextPurchaseNo(docType, date)
      .then((next) => setBillNo(next))
      .catch(() => {});
  }, [docType, date]);

  const handleSupplierChange = (nextId: number | null) => {
    setCardId(nextId);
    const s = suppliers.find((x) => x.id === nextId);
    if (s) {
      setDueDate(addDaysIsoDate(date, s.payment_terms_days));
    }
  };

  const updateLine = (key: number, patch: Partial<DraftPurchaseLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    let grandTotal = 0;
    for (const l of lines) {
      const qty = Number.parseFloat(l.quantity) || 0;
      const discBps = parsePercentToBps(l.discountText);
      const tc = taxCodes.find((t) => t.id === l.taxCodeId);
      const calc = calcDiscountedLine(qty, l.unitCost, discBps, tc?.rate_bps ?? 0, isTaxInclusive);
      subtotal += calc.net;
      taxTotal += calc.tax;
      grandTotal += calc.gross;
    }
    return { subtotal, taxTotal, grandTotal };
  }, [lines, taxCodes, isTaxInclusive]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardId) {
      onNotify("warning", "Select Supplier", "Please choose a Supplier from the Card File.");
      return;
    }

    const activeLines = lines.filter((l) => (Number.parseFloat(l.quantity) || 0) > 0 && l.unitCost > 0);
    if (activeLines.length === 0) {
      onNotify("warning", "No Line Items", "Please enter at least one item or service line.");
      return;
    }
    if (layout === "Item" && activeLines.some((l) => l.itemId === null)) {
      onNotify("warning", "Missing Item", "Please select an Item on every active line.");
      return;
    }
    if (layout === "Service" && activeLines.some((l) => l.accountId === null)) {
      onNotify("warning", "Missing Account", "Please select an Expense/Asset Account on every line.");
      return;
    }

    setSaving(true);
    try {
      const created = await api.createPurchase({
        bill_no: billNo.trim() || null,
        card_id: cardId,
        doc_type: docType,
        layout,
        date,
        due_date: dueDate,
        memo: memo.trim(),
        is_tax_inclusive: isTaxInclusive,
        allow_negative_stock: false,
        currency_code: selectedCurrency,
        exchange_rate_to_base: rateScaled,
        lines: activeLines.map((l) => ({
          item_id: layout === "Item" ? l.itemId : null,
          account_id: layout === "Service" ? l.accountId : null,
          description: l.description.trim(),
          quantity: Number.parseFloat(l.quantity) || 1,
          unit_cost: l.unitCost,
          discount_bps: parsePercentToBps(l.discountText),
          tax_code_id: l.taxCodeId,
        })),
      });

      await onCreated(created);
      setMemo("");
      setLines([makeEmptyLine(defaultPpnId)]);
      api
        .getNextPurchaseNo(docType, date)
        .then((next) => setBillNo(next))
        .catch(() => {});
    } catch (err) {
      onNotify("error", `Failed to Record ${docType}`, extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
            {(["Quote", "Order", "Bill", "DebitNote"] as PurchaseDocType[]).map((dt) => (
              <button
                key={dt}
                type="button"
                onClick={() => setDocType(dt)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  docType === dt
                    ? dt === "DebitNote"
                      ? "bg-[#D97706] text-white shadow-sm"
                      : "bg-[#0F172A] text-white shadow-sm"
                    : "text-slate-600 hover:text-[#0F172A]"
                }`}
              >
                {dt === "DebitNote" ? "Debit Note" : dt}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200">
              {(["Item", "Service"] as DocLayout[]).map((ly) => (
                <button
                  key={ly}
                  type="button"
                  onClick={() => setLayout(ly)}
                  className={`px-3 py-1 rounded-md text-xs font-semibold ${
                    layout === ly ? "bg-white text-[#0F172A] shadow-sm" : "text-slate-500"
                  }`}
                >
                  {ly} Layout
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs font-semibold text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={isTaxInclusive}
                onChange={(e) => setIsTaxInclusive(e.target.checked)}
                className="accent-[#10B981] rounded"
              />
              <span>Tax Inclusive</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Supplier <span className="text-rose-500">*</span>
            </label>
            <select
              value={cardId ?? ""}
              onChange={(e) =>
                handleSupplierChange(e.target.value ? Number.parseInt(e.target.value, 10) : null)
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
            >
              <option value="">Select Supplier...</option>
              {suppliers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.card_code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Document No
            </label>
            <input
              type="text"
              value={billNo}
              onChange={(e) => setBillNo(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial font-bold text-[#0F172A] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-2 py-2 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-2 py-2 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A]"
              />
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Memo</label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder={
                docType === "Quote" || docType === "Order"
                  ? "Purchase quote/order note (no stock or AP impact until converted to Bill)"
                  : "Supplier bill reference or delivery note..."
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Currency</label>
              <select
                value={selectedCurrency}
                onChange={(e) => handleCurrencyChange(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-financial font-semibold text-[#0F172A] bg-white"
              >
                {currencies.length > 0 ? (
                  currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol})
                    </option>
                  ))
                ) : (
                  <option value={currencyCode}>{currencyCode}</option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Rate → {currencyCode}
              </label>
              <input
                type="text"
                value={rateText}
                disabled={selectedCurrency === currencyCode}
                onChange={(e) => setRateText(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A] disabled:opacity-60"
              />
            </div>
          </div>
          {selectedCurrency !== currencyCode && (
            <div className="sm:col-span-2 lg:col-span-4 rounded-lg bg-amber-50/80 border border-amber-200 px-3 py-2 text-[11px] text-amber-800 flex items-center justify-between">
              <span>
                Multi-Currency Active: Enter unit costs in <strong>{selectedCurrency}</strong>.
                Inventory Valuation &amp; AP will post in base <strong>{currencyCode}</strong>.
              </span>
              <span className="font-financial font-bold">
                ≈ {formatMoney(Math.round((totals.grandTotal * rateScaled) / 10000), currencyCode)}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Lines Grid */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-visible">
        <div className="px-5 py-3 bg-[#F8FAFC] border-b border-slate-200 rounded-t-2xl flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            {layout === "Item" ? "Purchase Items (Updates Moving Average Cost)" : "Service / Expense Lines"}
          </h4>
          <button
            type="button"
            onClick={() => setLines((prev) => [...prev, makeEmptyLine(defaultPpnId)])}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
          >
            <Plus className="w-3.5 h-3.5 text-[#10B981]" />
            Add Line
          </button>
        </div>

        {/* Mobile Repeatable Line Cards */}
        <div className="md:hidden divide-y divide-slate-200">
          {lines.map((line, idx) => {
            const qty = Number.parseFloat(line.quantity) || 0;
            const discBps = parsePercentToBps(line.discountText);
            const tc = taxCodes.find((t) => t.id === line.taxCodeId);
            const calc = calcDiscountedLine(
              qty,
              line.unitCost,
              discBps,
              tc?.rate_bps ?? 0,
              isTaxInclusive
            );
            return (
              <div key={`m-${line.key}`} className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Line #{idx + 1}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-financial text-xs font-bold text-[#0F172A]">
                      {formatMoney(calc.gross, selectedCurrency)}
                    </span>
                    <button
                      type="button"
                      disabled={lines.length <= 1}
                      onClick={() => setLines((prev) => prev.filter((x) => x.key !== line.key))}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 disabled:opacity-30"
                      aria-label="Remove line"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {layout === "Item" ? (
                  <select
                    value={line.itemId ?? ""}
                    onChange={(e) => {
                      const nextId = e.target.value
                        ? Number.parseInt(e.target.value, 10)
                        : null;
                      const it = buyableItems.find((i) => i.id === nextId);
                      updateLine(line.key, {
                        itemId: nextId,
                        description: it ? it.name : line.description,
                        unitCost: it ? it.standard_buy_price : line.unitCost,
                        taxCodeId: it ? it.tax_code_buy_id : line.taxCodeId,
                      });
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 text-xs font-financial bg-white"
                  >
                    <option value="">Select Item...</option>
                    {buyableItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.item_code} — {it.name} (On Hand: {formatQty(it.quantity_on_hand)})
                      </option>
                    ))}
                  </select>
                ) : (
                  <SearchableAccountSelect
                    accounts={expenseOrAssetAccounts}
                    value={line.accountId}
                    onChange={(id) => updateLine(line.key, { accountId: id })}
                    placeholder="Expense / Asset account..."
                  />
                )}
                <input
                  type="text"
                  value={line.description}
                  onChange={(e) => updateLine(line.key, { description: e.target.value })}
                  placeholder="Line description..."
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Qty
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      value={line.quantity}
                      onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                      className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-right font-financial text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Unit Cost
                    </label>
                    <CurrencyInput
                      valueMinor={line.unitCost}
                      currencyCode={selectedCurrency}
                      onChangeMinor={(v) => updateLine(line.key, { unitCost: Math.max(0, v) })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Disc %
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={line.discountText}
                      onChange={(e) => updateLine(line.key, { discountText: e.target.value })}
                      className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-right font-financial text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Tax
                    </label>
                    <select
                      value={line.taxCodeId ?? ""}
                      onChange={(e) =>
                        updateLine(line.key, {
                          taxCodeId: e.target.value ? Number.parseInt(e.target.value, 10) : null,
                        })
                      }
                      className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial bg-white"
                    >
                      <option value="">NT (0%)</option>
                      {taxCodes.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.code} ({formatBpsAsPercent(t.rate_bps)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden md:block overflow-x-auto overflow-y-visible">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pl-5 pr-2 w-64">
                  {layout === "Item" ? "Item" : "Expense / Asset Account"}
                </th>
                <th className="py-2.5 px-2">Description</th>
                <th className="py-2.5 px-2 text-right w-20">Qty</th>
                <th className="py-2.5 px-2 text-right w-40">Unit Cost</th>
                <th className="py-2.5 px-2 text-right w-20">Disc %</th>
                <th className="py-2.5 px-2 w-32">Tax</th>
                <th className="py-2.5 px-2 text-right w-36">Total</th>
                <th className="py-2.5 pl-1 pr-4 w-9"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lines.map((line) => {
                const qty = Number.parseFloat(line.quantity) || 0;
                const discBps = parsePercentToBps(line.discountText);
                const tc = taxCodes.find((t) => t.id === line.taxCodeId);
                const calc = calcDiscountedLine(
                  qty,
                  line.unitCost,
                  discBps,
                  tc?.rate_bps ?? 0,
                  isTaxInclusive
                );

                return (
                  <tr key={line.key} className="hover:bg-[#F8FAFC]/60">
                    <td className="py-2.5 pl-5 pr-2">
                      {layout === "Item" ? (
                        <select
                          value={line.itemId ?? ""}
                          onChange={(e) => {
                            const nextId = e.target.value
                              ? Number.parseInt(e.target.value, 10)
                              : null;
                            const it = buyableItems.find((i) => i.id === nextId);
                            updateLine(line.key, {
                              itemId: nextId,
                              description: it ? it.name : line.description,
                              unitCost: it ? it.standard_buy_price : line.unitCost,
                              taxCodeId: it ? it.tax_code_buy_id : line.taxCodeId,
                            });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-financial bg-white"
                        >
                          <option value="">Select Item...</option>
                          {buyableItems.map((it) => (
                            <option key={it.id} value={it.id}>
                              {it.item_code} — {it.name} (On Hand: {formatQty(it.quantity_on_hand)})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <SearchableAccountSelect
                          accounts={expenseOrAssetAccounts}
                          value={line.accountId}
                          onChange={(id) => updateLine(line.key, { accountId: id })}
                          placeholder="Expense / Asset account..."
                        />
                      )}
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="text"
                        value={line.description}
                        onChange={(e) => updateLine(line.key, { description: e.target.value })}
                        placeholder="Line description..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={line.quantity}
                        onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-right font-financial text-xs"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <CurrencyInput
                        valueMinor={line.unitCost}
                        currencyCode={currencyCode}
                        onChangeMinor={(v) => updateLine(line.key, { unitCost: Math.max(0, v) })}
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="text"
                        value={line.discountText}
                        onChange={(e) => updateLine(line.key, { discountText: e.target.value })}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-right font-financial text-xs"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <select
                        value={line.taxCodeId ?? ""}
                        onChange={(e) =>
                          updateLine(line.key, {
                            taxCodeId: e.target.value ? Number.parseInt(e.target.value, 10) : null,
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs font-financial bg-white"
                      >
                        <option value="">NT (0%)</option>
                        {taxCodes.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.code} ({formatBpsAsPercent(t.rate_bps)})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-2 text-right font-financial font-bold text-[#0F172A] whitespace-nowrap">
                      {formatMoney(calc.gross, currencyCode)}
                    </td>
                    <td className="py-2.5 pl-1 pr-4 text-right">
                      <button
                        type="button"
                        disabled={lines.length <= 1}
                        onClick={() => setLines((prev) => prev.filter((x) => x.key !== line.key))}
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
      </div>

      {/* Sticky Grand Total Footer */}
      <div className="sticky sticky-footer-mobile z-20 px-4 sm:px-6 py-3 sm:py-4 bg-white border border-slate-200/80 rounded-2xl shadow-elevated flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-4 sm:gap-6">
          <div className="text-left sm:text-right">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
              Subtotal
            </span>
            <span className="font-financial text-xs sm:text-sm font-semibold text-slate-700">
              {formatMoney(totals.subtotal, selectedCurrency)}
            </span>
          </div>
          <div className="text-left sm:text-right">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
              PPN Masukan
            </span>
            <span className="font-financial text-xs sm:text-sm font-semibold text-[#D97706]">
              {formatMoney(totals.taxTotal, selectedCurrency)}
            </span>
          </div>
          <div className="sm:pl-5 sm:border-l border-slate-200 text-right">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
              Grand Total
            </span>
            <span className="font-financial text-sm sm:text-base font-bold text-[#0F172A]">
              {formatMoney(totals.grandTotal, selectedCurrency)}
            </span>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || totals.grandTotal <= 0}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-50 transition-all shadow-sm"
        >
          <Save className="w-4 h-4" />
          {saving
            ? "Saving..."
            : docType === "DebitNote"
              ? "Record Debit Note"
              : `Record ${docType}`}
        </button>
      </div>
    </form>
  );
}
