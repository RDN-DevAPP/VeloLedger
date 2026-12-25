import { useState } from "react";
import {
  Building2,
  Calendar,
  Layers,
  Check,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { LanguageToggle, useI18n } from "../../lib/i18n";
import { MONTHS, type Company, type CreateCompanyRequest } from "../../types/accounting";

interface CompanySetupWizardProps {
  onComplete: (company: Company) => void;
}

const TEMPLATES: {
  id: CreateCompanyRequest["coa_template"];
  name: string;
  badge: string;
  description: string;
  stats: string;
  highlights: string[];
}[] = [
  {
    id: "indonesian_trading",
    name: "Indonesian Trading & Service (MYOB Standard)",
    badge: "Recommended",
    description:
      "Complete 1-xxxx to 9-xxxx Chart of Accounts tailored for Indonesian PT/CV trading & service companies.",
    stats: "50+ accounts · PPN 11% & NT 0% · Full Linked Accounts",
    highlights: [
      "Cash & Bank (Kas Kecil, BCA, Mandiri, Undeposited Funds)",
      "Trade Debtors, Inventory, PPN Masukan & PPN Keluaran",
      "Fixed Assets + Accumulated Depreciation",
      "Locked System Equity (Retained, Current Year, Historical Balancing)",
    ],
  },
  {
    id: "indonesian_service",
    name: "Indonesian Service & Consulting",
    badge: "Streamlined",
    description:
      "Focused Chart of Accounts for agencies, consultancies, SaaS, and professional services without inventory accounts.",
    stats: "45+ accounts · PPN 11% & NT 0% · Linked Accounts",
    highlights: [
      "Service Revenue & Direct Service Costs",
      "Accounts Receivable, Payable, Payroll & Tax Liabilities",
      "Standard Indonesian Operating Expenses (6-xxxx)",
    ],
  },
  {
    id: "minimal",
    name: "Minimal Core Ledger",
    badge: "Custom Build",
    description:
      "Essential root headers and locked system accounts so you can craft a custom Chart of Accounts from scratch.",
    stats: "29 core accounts · PPN 11% & NT 0% · Core Links",
    highlights: [
      "MYOB 1-0000 to 9-0000 Root Headers",
      "Core Bank, AR, AP, Capital & System Equity",
      "Ready to expand with custom account codes",
    ],
  },
];

export function CompanySetupWizard({ onComplete }: CompanySetupWizardProps) {
  const { tr } = useI18n();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<CreateCompanyRequest>({
    name: "",
    address: "",
    phone: "",
    email: "",
    npwp: "",
    currency_code: "IDR",
    fiscal_year: new Date().getFullYear(),
    last_month_of_fiscal_year: 12,
    conversion_month: 1,
    accounting_periods: 12,
    coa_template: "indonesian_trading",
  });

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (!form.name.trim()) {
        setError("Please enter your company name to continue.");
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (form.fiscal_year < 1990 || form.fiscal_year > 2100) {
        setError("Fiscal year must be between 1990 and 2100.");
        return;
      }
      setStep(3);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const created = await api.createCompany(form);
      onComplete(created);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const steps = [
    { num: 1, title: tr("Info Perusahaan", "Company Info"), icon: Building2 },
    { num: 2, title: tr("Periode Akuntansi", "Accounting Period"), icon: Calendar },
    { num: 3, title: tr("Templat Daftar Akun", "CoA Template"), icon: Layers },
  ] as const;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-10 px-4">
      <div className="max-w-3xl w-full mx-auto">
        {/* Brand Header */}
        <div className="flex items-center justify-between mb-8 gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 p-1.5 shadow-card flex items-center justify-center">
              <img
                src="/veloledger-logo.png"
                alt="VeloLedger"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-[#0F172A] tracking-tight">
                {tr("Selamat Datang di VeloLedger", "Welcome to VeloLedger")}
              </h1>
              <p className="text-sm text-slate-500">
                {tr(
                  "Siapkan profil perusahaan, tahun buku, dan Daftar Akun (CoA) dalam kurang dari satu menit.",
                  "Set up your company file, fiscal calendar, and Chart of Accounts in under a minute."
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle compact />
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-medium text-slate-600 shadow-sm">
              <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
              {tr("Brankas SQLite Offline", "Offline SQLite Vault")}
            </span>
          </div>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 mb-6">
          {steps.map((s) => {
            const Icon = s.icon;
            const isCompleted = step > s.num;
            const isCurrent = step === s.num;
            return (
              <div
                key={s.num}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-all ${
                  isCurrent
                    ? "bg-[#0F172A] border-[#0F172A] text-white shadow-card"
                    : isCompleted
                    ? "bg-emerald-50/70 border-emerald-200 text-[#0F172A]"
                    : "bg-white border-slate-200 text-slate-400"
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                    isCurrent
                      ? "bg-[#10B981] text-white"
                      : isCompleted
                      ? "bg-[#10B981] text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {isCompleted ? <Check className="w-4 h-4" /> : <Icon className="w-3.5 h-3.5" />}
                </div>
                <div className="min-w-0">
                  <p
                    className={`text-[10px] uppercase tracking-wider font-semibold ${
                      isCurrent ? "text-emerald-300" : isCompleted ? "text-[#059669]" : "text-slate-400"
                    }`}
                  >
                    Step {s.num}
                  </p>
                  <p className="text-xs font-bold truncate">{s.title}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Main Card */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
          <div className="p-7">
            {error && (
              <div className="mb-5 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
                {error}
              </div>
            )}

            {/* STEP 1: COMPANY INFO */}
            {step === 1 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-[#0F172A]">Company Information</h2>
                  <p className="text-sm text-slate-500 mt-0.5">
                    This information appears on your financial statements, invoices, and tax reports.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Company Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. PT Nusantara Maju Bersama"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/15"
                      autoFocus
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      NPWP (Tax ID)
                    </label>
                    <input
                      type="text"
                      value={form.npwp}
                      onChange={(e) => setForm({ ...form, npwp: e.target.value })}
                      placeholder="01.234.567.8-012.000"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A] focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/15"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Base Currency
                    </label>
                    <select
                      value={form.currency_code}
                      onChange={(e) => setForm({ ...form, currency_code: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/15"
                    >
                      <option value="IDR">IDR — Indonesian Rupiah (Rp)</option>
                      <option value="USD">USD — US Dollar</option>
                      <option value="SGD">SGD — Singapore Dollar</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+62 21 5150 8899"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/15"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Business Email
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="finance@company.co.id"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/15"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Registered Address
                    </label>
                    <textarea
                      rows={2}
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      placeholder="Jl. Jenderal Sudirman Kav. 52-53, Jakarta Selatan"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/15 resize-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: ACCOUNTING PERIOD */}
            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-[#0F172A]">Accounting Period Configuration</h2>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Define your financial year, conversion month, and number of accounting periods (MYOB standard).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Current Fiscal Year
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
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A] focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/15"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Last Month of Fiscal Year
                    </label>
                    <select
                      value={form.last_month_of_fiscal_year}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          last_month_of_fiscal_year: Number.parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/15"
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
                      Conversion Month
                    </label>
                    <select
                      value={form.conversion_month}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          conversion_month: Number.parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/15"
                    >
                      {MONTHS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-400 mt-1">
                      The first month you begin recording transactions in VeloLedger.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Number of Accounting Periods
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      {[12, 13].map((p) => {
                        const selected = form.accounting_periods === p;
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setForm({ ...form, accounting_periods: p })}
                            className={`px-3.5 py-2.5 rounded-lg border text-left transition-all ${
                              selected
                                ? "border-[#10B981] bg-emerald-50/70 text-[#0F172A] ring-2 ring-[#10B981]/15"
                                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                            }`}
                          >
                            <span className="font-financial font-bold text-sm block">{p} Periods</span>
                            <span className="text-[11px] text-slate-500">
                              {p === 12 ? "Standard monthly" : "Includes audit period"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-4 flex items-start gap-3">
                  <Sparkles className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                  <p className="text-xs text-slate-600 leading-relaxed">
                    <strong className="text-[#0F172A]">Period 13 Tip:</strong> Choosing{" "}
                    <span className="font-financial font-semibold">13 Periods</span> gives your
                    accountant a dedicated year-end adjustment period without distorting December's
                    operational figures.
                  </p>
                </div>
              </div>
            )}

            {/* STEP 3: COA TEMPLATE */}
            {step === 3 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0F172A]">Select Chart of Accounts Template</h2>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Includes pre-configured <span className="font-financial font-semibold">PPN 11%</span> &{" "}
                    <span className="font-financial font-semibold">NT 0%</span> tax codes and MYOB Linked Accounts.
                  </p>
                </div>

                <div className="space-y-3">
                  {TEMPLATES.map((tpl) => {
                    const selected = form.coa_template === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setForm({ ...form, coa_template: tpl.id })}
                        className={`w-full text-left p-4 rounded-xl border transition-all ${
                          selected
                            ? "border-[#10B981] bg-emerald-50/40 ring-2 ring-[#10B981]/15"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-[#0F172A]">{tpl.name}</span>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                  tpl.id === "indonesian_trading"
                                    ? "bg-emerald-100 text-[#047857]"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {tpl.badge}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-1">{tpl.description}</p>
                            <p className="text-[11px] font-financial text-[#D97706] font-medium mt-1.5">
                              {tpl.stats}
                            </p>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                              selected
                                ? "border-[#10B981] bg-[#10B981] text-white"
                                : "border-slate-300 bg-white"
                            }`}
                          >
                            {selected && <Check className="w-3 h-3" />}
                          </div>
                        </div>
                        {selected && (
                          <ul className="mt-3 pt-3 border-t border-emerald-200/70 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {tpl.highlights.map((h) => (
                              <li key={h} className="text-[11px] text-slate-700 flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" />
                                {h}
                              </li>
                            ))}
                          </ul>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Footer Buttons */}
          <div className="px-7 py-4 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-between">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep((step - 1) as 1 | 2);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
            ) : (
              <div className="text-xs text-slate-400">All data is stored locally in SQLite.</div>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#10B981] text-white text-sm font-semibold hover:bg-[#059669] disabled:opacity-60 transition-colors shadow-sm"
              >
                {submitting ? "Initializing SQLite Ledger..." : "Create Company & Initialize CoA"}
                <Check className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
