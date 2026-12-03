import { save } from "@tauri-apps/plugin-dialog";
import { api } from "./api";
import type { Company, ExportRow } from "../types/accounting";

export async function promptAndExportReport(params: {
  company: Company;
  reportTitle: string;
  fileSlug: string;
  periodLabel: string;
  format: "xlsx" | "csv";
  headers: string[];
  rows: ExportRow[];
}): Promise<string | null> {
  const ext = params.format;
  const defaultPath = `VeloLedger_${params.fileSlug}.${ext}`;
  const selected = await save({
    defaultPath,
    filters: [
      ext === "xlsx"
        ? { name: "Excel Workbook", extensions: ["xlsx"] }
        : { name: "CSV Spreadsheet", extensions: ["csv"] },
    ],
  });

  if (!selected) return null;

  return api.exportReportFile({
    file_path: selected,
    format: ext,
    company_name: params.company.name,
    npwp: params.company.npwp,
    report_title: params.reportTitle,
    period_label: params.periodLabel,
    currency_code: params.company.currency_code,
    headers: params.headers,
    rows: params.rows,
  });
}
