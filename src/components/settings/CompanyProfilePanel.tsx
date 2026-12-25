import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { useI18n } from "../../lib/i18n";
import { MONTHS, type Company } from "../../types/accounting";

interface CompanyProfilePanelProps {
  company: Company;
  onUpdated: (company: Company) => void;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function CompanyProfilePanel({
  company,
  onUpdated,
  onNotify,
}: CompanyProfilePanelProps) {
  const { tr } = useI18n();
  const [form, setForm] = useState(company);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(company);
  }, [company]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateCompany({
        id: form.id,
        name: form.name,
        address: form.address,
        phone: form.phone,
        email: form.email,
        npwp: form.npwp,
        currency_code: form.currency_code,
        fiscal_year: form.fiscal_year,
        last_month_of_fiscal_year: form.last_month_of_fiscal_year,
        conversion_month: form.conversion_month,
        accounting_periods: form.accounting_periods,
      });
      onUpdated(updated);
      onNotify(
        "success",
        tr("Profil Perusahaan Diperbarui", "Company Profile Updated"),
        tr(`${updated.name} tersimpan ke SQLite.`, `${updated.name} saved to SQLite.`)
      );
    } catch (err) {
      onNotify("error", tr("Gagal Memperbarui Perusahaan", "Failed to Update Company"), extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden"
    >
      <div className="px-4 sm:px-6 py-4 bg-[#F8FAFC] border-b border-slate-200">
        <h3 className="text-sm font-bold text-[#0F172A]">
          {tr("Informasi Perusahaan & Kalender Fiskal", "Company Information & Fiscal Calendar")}
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          {tr(
            "Kelola identitas legal, NPWP, mata uang dasar, dan periode akuntansi aktif.",
            "Manage legal registration details, NPWP, base currency, and active accounting periods."
          )}
        </p>
      </div>

      <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            {tr("Nama Perusahaan", "Company Name")} <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">NPWP</label>
          <input
            type="text"
            value={form.npwp}
            onChange={(e) => setForm({ ...form, npwp: e.target.value })}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A] focus:outline-none focus:border-[#10B981]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            {tr("Kode Mata Uang", "Currency Code")}
          </label>
          <select
            value={form.currency_code}
            onChange={(e) => setForm({ ...form, currency_code: e.target.value })}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
          >
            <option value="IDR">IDR — {tr("Rupiah Indonesia", "Indonesian Rupiah")}</option>
            <option value="USD">USD — {tr("Dolar AS", "US Dollar")}</option>
            <option value="SGD">SGD — {tr("Dolar Singapura", "Singapore Dollar")}</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            {tr("Telepon", "Phone")}
          </label>
          <input
            type="text"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email</label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            {tr("Alamat", "Address")}
          </label>
          <textarea
            rows={2}
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981] resize-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            {tr("Tahun Buku", "Fiscal Year")}
          </label>
          <input
            type="number"
            inputMode="numeric"
            min={1990}
            max={2100}
            value={form.fiscal_year}
            onChange={(e) =>
              setForm({ ...form, fiscal_year: Number.parseInt(e.target.value, 10) || 2026 })
            }
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A] focus:outline-none focus:border-[#10B981]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            {tr("Periode Akuntansi", "Accounting Periods")}
          </label>
          <select
            value={form.accounting_periods}
            onChange={(e) =>
              setForm({ ...form, accounting_periods: Number.parseInt(e.target.value, 10) })
            }
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
          >
            <option value={12}>{tr("12 Periode (Bulanan)", "12 Periods (Monthly)")}</option>
            <option value={13}>{tr("13 Periode (Termasuk Audit)", "13 Periods (Includes Audit Period)")}</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            {tr("Bulan Konversi", "Conversion Month")}
          </label>
          <select
            value={form.conversion_month}
            onChange={(e) =>
              setForm({ ...form, conversion_month: Number.parseInt(e.target.value, 10) })
            }
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
          >
            {MONTHS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            {tr("Bulan Terakhir Tahun Buku", "Last Month of Fiscal Year")}
          </label>
          <select
            value={form.last_month_of_fiscal_year}
            onChange={(e) =>
              setForm({
                ...form,
                last_month_of_fiscal_year: Number.parseInt(e.target.value, 10),
              })
            }
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
          >
            {MONTHS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="px-4 sm:px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-60 transition-colors shadow-sm"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? tr("Menyimpan...", "Saving...") : tr("Simpan Profil Perusahaan", "Save Company Profile")}
        </button>
      </div>
    </form>
  );
}
