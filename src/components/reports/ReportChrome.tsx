import { FileSpreadsheet, FileText, Printer } from "lucide-react";
import { useI18n } from "../../lib/i18n";
import type { Company } from "../../types/accounting";

interface ReportToolbarProps {
  title: string;
  subtitle: string;
  exporting: boolean;
  onExportXlsx: () => void;
  onExportCsv: () => void;
  onPrint: () => void;
}

export function ReportToolbar({
  title,
  subtitle,
  exporting,
  onExportXlsx,
  onExportCsv,
  onPrint,
}: ReportToolbarProps) {
  const { t } = useI18n();
  return (
    <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-[#F8FAFC] border-b border-slate-200">
      <div>
        <h3 className="text-base font-bold text-[#0F172A]">{title}</h3>
        <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={exporting}
          onClick={onExportXlsx}
          className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-50 shadow-sm"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          {t("reports.exportExcel")}
        </button>
        <button
          type="button"
          disabled={exporting}
          onClick={onExportCsv}
          className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
        >
          <FileText className="w-3.5 h-3.5 text-[#D97706]" />
          CSV
        </button>
        <button
          type="button"
          onClick={onPrint}
          className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800"
        >
          <Printer className="w-3.5 h-3.5" />
          {t("reports.printPdf")}
        </button>
      </div>
    </div>
  );
}

interface PrintableReportHeaderProps {
  company: Company;
  reportTitle: string;
  periodLabel: string;
}

export function PrintableReportHeader({
  company,
  reportTitle,
  periodLabel,
}: PrintableReportHeaderProps) {
  const { lang, tr } = useI18n();
  const printedAt = new Date().toLocaleString(lang === "id" ? "id-ID" : "en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="print-only border-b-2 border-[#0F172A] pb-4 mb-5">
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-3">
          <img
            src="/veloledger-logo.png"
            alt="VeloLedger"
            className="w-10 h-10 object-contain rounded-lg border border-slate-200 p-1 shrink-0"
          />
          <div>
            <h1 className="text-lg font-extrabold text-[#0F172A]">{company.name}</h1>
            {company.address && <p className="text-xs text-slate-600">{company.address}</p>}
            {company.npwp && (
              <p className="text-xs font-financial text-slate-600">NPWP: {company.npwp}</p>
            )}
          </div>
        </div>
        <div className="text-right">
          <p className="text-base font-bold text-[#0F172A]">{reportTitle}</p>
          <p className="text-xs font-financial text-slate-600">{periodLabel}</p>
          <p className="text-[10px] font-financial text-slate-400 mt-1">
            {tr("Dicetak", "Printed")}: {printedAt}
          </p>
        </div>
      </div>
    </div>
  );
}

export function PrintableSignatureFooter() {
  const { t } = useI18n();
  return (
    <div className="print-only mt-12 pt-6 border-t border-slate-200">
      <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-4 sm:gap-8 text-center text-xs text-slate-600">
        <div>
          <p className="font-semibold text-[#0F172A]">{t("reports.preparedBy")}</p>
          <div className="h-16 border-b border-slate-400 mx-4" />
          <p className="mt-1 text-[11px] text-slate-500">{t("reports.accountingStaff")}</p>
        </div>
        <div>
          <p className="font-semibold text-[#0F172A]">{t("reports.reviewedBy")}</p>
          <div className="h-16 border-b border-slate-400 mx-4" />
          <p className="mt-1 text-[11px] text-slate-500">{t("reports.financeManager")}</p>
        </div>
        <div>
          <p className="font-semibold text-[#0F172A]">{t("reports.approvedBy")}</p>
          <div className="h-16 border-b border-slate-400 mx-4" />
          <p className="mt-1 text-[11px] text-slate-500">{t("reports.director")}</p>
        </div>
      </div>
    </div>
  );
}
