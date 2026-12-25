import { useMemo, useState } from "react";
import { Plus, Pencil, Trash2, X, Percent } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatBpsAsPercent, parsePercentToBps } from "../../lib/currency";
import { useI18n } from "../../lib/i18n";
import type { Account, TaxCode } from "../../types/accounting";

interface TaxCodesPanelProps {
  taxCodes: TaxCode[];
  accounts: Account[];
  onRefresh: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function TaxCodesPanel({
  taxCodes,
  accounts,
  onRefresh,
  onNotify,
}: TaxCodesPanelProps) {
  const { tr } = useI18n();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TaxCode | null>(null);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [rateText, setRateText] = useState("11.00");
  const [collectedId, setCollectedId] = useState<number | null>(null);
  const [paidId, setPaidId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const detailAccounts = useMemo(
    () => accounts.filter((a) => a.account_type === "Detail" && a.is_active),
    [accounts]
  );

  const accountLabel = (id: number | null) => {
    if (id === null) return "—";
    const acc = accounts.find((a) => a.id === id);
    return acc ? `${acc.code} ${acc.name}` : `#${id}`;
  };

  const openCreate = () => {
    setEditing(null);
    setCode("");
    setDescription("");
    setRateText("11.00");
    setCollectedId(null);
    setPaidId(null);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (tc: TaxCode) => {
    setEditing(tc);
    setCode(tc.code);
    setDescription(tc.description);
    setRateText(formatBpsAsPercent(tc.rate_bps).replace("%", ""));
    setCollectedId(tc.tax_collected_account_id);
    setPaidId(tc.tax_paid_account_id);
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!code.trim() || !description.trim()) {
      setError("Tax code and description are required.");
      return;
    }

    const rateBps = parsePercentToBps(rateText);
    setSaving(true);
    try {
      if (editing) {
        const updated = await api.updateTaxCode({
          id: editing.id,
          code: code.trim().toUpperCase(),
          description: description.trim(),
          rate_bps: rateBps,
          tax_collected_account_id: collectedId,
          tax_paid_account_id: paidId,
        });
        await onRefresh();
        onNotify("success", "Tax Code Updated", `${updated.code} (${formatBpsAsPercent(updated.rate_bps)})`);
      } else {
        const created = await api.createTaxCode({
          code: code.trim().toUpperCase(),
          description: description.trim(),
          rate_bps: rateBps,
          tax_collected_account_id: collectedId,
          tax_paid_account_id: paidId,
        });
        await onRefresh();
        onNotify("success", "Tax Code Created", `${created.code} (${formatBpsAsPercent(created.rate_bps)})`);
      }
      setModalOpen(false);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tc: TaxCode) => {
    try {
      await api.deleteTaxCode(tc.id);
      await onRefresh();
      onNotify("success", "Tax Code Deleted", `${tc.code} has been removed.`);
    } catch (err) {
      onNotify("error", "Cannot Delete Tax Code", extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-4 shadow-card">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-[#0F172A]">{tr("Kode Pajak", "Tax Codes")}</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr("Disimpan sebagai basis point bilangan bulat (contoh:", "Stored strictly as integer basis points (e.g.,")}{" "}
            <span className="font-financial">1100 bps = 11.00%</span>) {tr("untuk perhitungan pajak presisi.", "for exact tax calculation.")}
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] transition-colors shadow-sm shrink-0 w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" />
          {tr("Kode Pajak Baru", "New Tax Code")}
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-5 pr-3 w-28">{tr("Kode", "Code")}</th>
                <th className="py-3 px-3">{tr("Deskripsi", "Description")}</th>
                <th className="py-3 px-3 text-right w-28">{tr("Tarif", "Rate")}</th>
                <th className="py-3 px-3">{tr("Akun Pajak Keluaran", "Tax Collected Account")}</th>
                <th className="py-3 px-3">{tr("Akun Pajak Masukan", "Tax Paid Account")}</th>
                <th className="py-3 pl-3 pr-5 text-right w-28">{tr("Aksi", "Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {taxCodes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    {tr("Belum ada kode pajak yang dikonfigurasi.", "No tax codes configured yet.")}
                  </td>
                </tr>
              ) : (
                taxCodes.map((tc) => (
                  <tr key={tc.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 pl-5 pr-3">
                      <span className="inline-flex items-center gap-1.5 font-financial text-xs font-bold px-2.5 py-1 rounded-md bg-[#0F172A]/5 text-[#0F172A]">
                        <Percent className="w-3 h-3 text-[#D97706]" />
                        {tc.code}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-700">{tc.description}</td>
                    <td className="py-3 px-3 text-right font-financial text-xs font-bold text-[#0F172A]">
                      {formatBpsAsPercent(tc.rate_bps)}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 font-financial">
                      {accountLabel(tc.tax_collected_account_id)}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 font-financial">
                      {accountLabel(tc.tax_paid_account_id)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openEdit(tc)}
                          title="Edit tax code"
                          className="p-1.5 rounded-md text-slate-400 hover:text-[#0F172A] hover:bg-slate-100 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(tc)}
                          title="Delete tax code"
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-elevated overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h4 className="text-base font-bold text-[#0F172A]">
                {editing ? `Edit Tax Code (${editing.code})` : "New Tax Code"}
              </h4>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div className="p-6 space-y-4">
                {error && (
                  <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Code <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={16}
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      placeholder="e.g. PPN"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial font-bold text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Rate (%) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={rateText}
                      onChange={(e) => setRateText(e.target.value)}
                      placeholder="11.00"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-right text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                    />
                    <p className="text-[10px] text-slate-400 mt-1 font-financial">
                      = {parsePercentToBps(rateText)} bps
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Description <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Pajak Pertambahan Nilai (11%)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Linked Account for Tax Collected (Output VAT)
                  </label>
                  <select
                    value={collectedId ?? ""}
                    onChange={(e) =>
                      setCollectedId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
                  >
                    <option value="">None</option>
                    {detailAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} — {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Linked Account for Tax Paid (Input VAT)
                  </label>
                  <select
                    value={paidId ?? ""}
                    onChange={(e) =>
                      setPaidId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
                  >
                    <option value="">None</option>
                    {detailAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} — {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-60"
                >
                  {saving ? "Saving..." : editing ? "Update Tax Code" : "Create Tax Code"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
