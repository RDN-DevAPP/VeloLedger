import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, CheckCircle2, AlertTriangle, XCircle, RefreshCw } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatMoney, todayIsoDate } from "../../lib/currency";
import { useI18n } from "../../lib/i18n";
import type { CompanyAuditReport } from "../../types/accounting";

interface CompanyDataAuditorProps {
  currencyCode: string;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function CompanyDataAuditor({ currencyCode, onNotify }: CompanyDataAuditorProps) {
  const { tr } = useI18n();
  const [asOfDate, setAsOfDate] = useState(todayIsoDate);
  const [report, setReport] = useState<CompanyAuditReport | null>(null);
  const [loading, setLoading] = useState(false);

  const runAudit = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.runCompanyDataAuditor(asOfDate);
      setReport(res);
    } catch (err) {
      onNotify("error", tr("Audit Gagal", "Audit Failed"), extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [asOfDate, onNotify, tr]);

  useEffect(() => {
    runAudit();
  }, [runAudit]);

  const statusLabel = (s: "Pass" | "Warning" | "Error") => {
    if (s === "Pass") return tr("Sehat", "Pass");
    if (s === "Warning") return tr("Peringatan", "Warning");
    return tr("Error", "Error");
  };

  return (
    <div className="space-y-5">
      {/* Audit Controls & Overall Health Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#10B981]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#0F172A]">
              {tr("Auditor Data Perusahaan", "Company Data Auditor")}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {tr(
                "Diagnostik otomatis untuk memverifikasi keseimbangan Buku Besar, akun kontrol Piutang/Utang, valuasi persediaan perpetual, dan kebersihan data.",
                "Automated MYOB-style diagnostic verifying General Ledger equilibrium, AR/AP control accounts, perpetual inventory valuation, and data hygiene."
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-2.5 shrink-0">
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-0.5">
              {tr("Audit Per Tanggal", "Audit As Of")}
            </label>
            <input
              type="date"
              value={asOfDate}
              onChange={(e) => setAsOfDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A]"
            />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={runAudit}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-50 shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {tr("Jalankan Audit", "Run Audit")}
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      {report && (
        <div
          className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
            report.overall_status === "Pass"
              ? "bg-emerald-50/70 border-emerald-200"
              : report.overall_status === "Warning"
              ? "bg-amber-50/70 border-amber-200"
              : "bg-rose-50/70 border-rose-200"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {report.overall_status === "Pass" ? (
              <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0" />
            ) : report.overall_status === "Warning" ? (
              <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0" />
            ) : (
              <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span className="text-sm font-bold text-[#0F172A]">
              {tr("Kesehatan Pembukuan:", "Overall Ledger Health:")} {statusLabel(report.overall_status)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-financial font-bold">
            <span className="px-2.5 py-1 rounded-full bg-white text-[#059669] border border-emerald-200">
              {report.pass_count} {tr("Lulus", "Passed")}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white text-[#D97706] border border-amber-200">
              {report.warning_count} {tr("Peringatan", "Warnings")}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white text-rose-600 border border-rose-200">
              {report.error_count} {tr("Error", "Errors")}
            </span>
          </div>
        </div>
      )}

      {/* Diagnostic Check Cards */}
      {report && (
        <div className="space-y-3">
          {report.checks.map((chk) => {
            const badge =
              chk.status === "Pass" ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-[#059669] border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {tr("Lulus", "Pass")}
                </span>
              ) : chk.status === "Warning" ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-[#D97706] border border-amber-200">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {tr("Peringatan", "Warning")}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-600 border border-rose-200">
                  <XCircle className="w-3.5 h-3.5" />
                  Error
                </span>
              );

            return (
              <div
                key={chk.id}
                className="bg-white border border-slate-200 rounded-xl p-4 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {badge}
                    <h4 className="text-sm font-bold text-[#0F172A]">{chk.title}</h4>
                  </div>
                  <p className="text-xs text-slate-700 font-medium">{chk.summary}</p>
                  <p className="text-[11px] text-slate-400">{chk.detail}</p>
                </div>

                {chk.expected_amount !== null && chk.actual_amount !== null && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 bg-[#F8FAFC] border border-slate-200 rounded-xl px-4 py-2.5 w-full lg:w-auto shrink-0">
                    <div>
                      <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                        {tr("Seharusnya / Sub", "Expected / Sub")}
                      </span>
                      <span className="font-financial text-xs font-bold text-[#0F172A]">
                        {formatMoney(chk.expected_amount, currencyCode)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                        {tr("Aktual / Buku Besar", "Actual / GL")}
                      </span>
                      <span className="font-financial text-xs font-bold text-[#0F172A]">
                        {formatMoney(chk.actual_amount, currencyCode)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                        {tr("Selisih", "Variance")}
                      </span>
                      <span
                        className={`font-financial text-xs font-bold ${
                          (chk.variance ?? 0) === 0 ? "text-[#10B981]" : "text-rose-600"
                        }`}
                      >
                        {formatMoney(chk.variance ?? 0, currencyCode)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
