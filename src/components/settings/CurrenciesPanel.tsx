import { useState } from "react";
import { Coins, Plus, Trash2, RefreshCw } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { useI18n } from "../../lib/i18n";
import type { Currency } from "../../types/accounting";

interface CurrenciesPanelProps {
  currencies: Currency[];
  baseCurrencyCode: string;
  onRefresh: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

function formatScaledRate(rateScaled: number): string {
  const val = rateScaled / 10000;
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(val);
}

export function CurrenciesPanel({
  currencies,
  baseCurrencyCode,
  onRefresh,
  onNotify,
}: CurrenciesPanelProps) {
  const { tr } = useI18n();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [rateInput, setRateInput] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(rateInput.replace(/,/g, "."));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      onNotify("error", "Invalid Exchange Rate", "Enter a positive numeric exchange rate.");
      return;
    }
    const scaled = Math.round(numeric * 10000);
    setSaving(true);
    try {
      const saved = await api.upsertCurrency({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        symbol: symbol.trim(),
        exchange_rate_to_base: scaled,
      });
      setCode("");
      setName("");
      setSymbol("");
      setRateInput("");
      await onRefresh();
      onNotify(
        "success",
        "Currency Saved",
        `1 ${saved.code} = ${formatScaledRate(saved.exchange_rate_to_base)} ${baseCurrencyCode}`
      );
    } catch (err) {
      onNotify("error", "Save Failed", extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleQuickUpdate = async (cur: Currency) => {
    const raw = window.prompt(
      `Enter new exchange rate for 1 ${cur.code} in ${baseCurrencyCode}:`,
      String(cur.exchange_rate_to_base / 10000)
    );
    if (raw === null) return;
    const numeric = Number(raw.replace(/,/g, "."));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      onNotify("error", "Invalid Rate", "Please enter a valid positive number.");
      return;
    }
    try {
      await api.upsertCurrency({
        code: cur.code,
        name: cur.name,
        symbol: cur.symbol,
        exchange_rate_to_base: Math.round(numeric * 10000),
        is_base: cur.is_base,
      });
      await onRefresh();
      onNotify("success", "Exchange Rate Updated", `${cur.code} rate saved.`);
    } catch (err) {
      onNotify("error", "Update Failed", extractErrorMessage(err));
    }
  };

  const handleDelete = async (cur: Currency) => {
    try {
      await api.deleteCurrency(cur.id);
      await onRefresh();
      onNotify("success", "Currency Deleted", `${cur.code} removed.`);
    } catch (err) {
      onNotify("error", "Cannot Delete Currency", extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card">
        <div className="flex items-center gap-2 mb-3">
          <Plus className="w-4 h-4 text-[#10B981]" />
          <h3 className="text-sm font-bold text-[#0F172A]">
            {tr("Tambah atau Perbarui Kurs Mata Uang", "Add or Update Currency Rate")}
          </h3>
        </div>
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            placeholder={tr("Kode (mis. EUR, JPY)", "Code (e.g. EUR, JPY)")}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={6}
            required
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 font-financial"
          />
          <input
            type="text"
            placeholder={tr("Nama (mis. Euro)", "Name (e.g. Euro)")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="px-3 py-2 text-xs rounded-lg border border-slate-200"
          />
          <input
            type="text"
            placeholder={tr("Simbol (mis. €)", "Symbol (e.g. €)")}
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            required
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 font-financial"
          />
          <input
            type="text"
            placeholder={tr(`Kurs ke ${baseCurrencyCode} (mis. 17250)`, `Rate to ${baseCurrencyCode} (e.g. 17250)`)}
            value={rateInput}
            onChange={(e) => setRateInput(e.target.value)}
            required
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 font-financial"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold disabled:opacity-50"
          >
            {saving ? tr("Menyimpan...", "Saving...") : tr("Simpan Mata Uang", "Save Currency")}
          </button>
        </form>
        <p className="text-[11px] text-slate-500 mt-2.5">
          {tr(
            `Semua kurs disimpan secara internal sebagai bilangan bulat terskala (×10.000) dan dikonversi ke ${baseCurrencyCode} dengan aritmetika integer 128-bit untuk posting Buku Besar.`,
            `All exchange rates are stored internally as scaled integers (×10,000 for 4 decimal places) and converted via 128-bit integer math into base ${baseCurrencyCode} for General Ledger postings.`
          )}
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center gap-2">
          <Coins className="w-4 h-4 text-[#D97706]" />
          <h3 className="text-sm font-bold text-[#0F172A]">
            {tr("Mata Uang Aktif", "Active Currencies")} ({currencies.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <th className="text-left px-4 py-2.5 font-semibold">{tr("Kode", "Code")}</th>
                <th className="text-left px-4 py-2.5 font-semibold">{tr("Mata Uang", "Currency")}</th>
                <th className="text-left px-4 py-2.5 font-semibold">{tr("Simbol", "Symbol")}</th>
                <th className="text-right px-4 py-2.5 font-semibold">
                  Rate (1 Unit → {baseCurrencyCode})
                </th>
                <th className="text-left px-4 py-2.5 font-semibold">Updated</th>
                <th className="text-right px-4 py-2.5 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {currencies.map((cur) => (
                <tr key={cur.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3 font-financial font-bold text-[#0F172A]">
                    {cur.code}
                    {cur.is_base && (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                        BASE
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{cur.name}</td>
                  <td className="px-4 py-3 font-financial text-slate-600">{cur.symbol}</td>
                  <td className="px-4 py-3 text-right font-financial font-semibold text-[#0F172A]">
                    {formatScaledRate(cur.exchange_rate_to_base)}
                  </td>
                  <td className="px-4 py-3 font-financial text-slate-500">
                    {cur.updated_at.slice(0, 10)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {!cur.is_base && (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleQuickUpdate(cur)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:text-[#0F172A]"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Update Rate
                        </button>
                        <button
                          onClick={() => handleDelete(cur)}
                          className="p-1.5 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50"
                          title="Delete currency"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
