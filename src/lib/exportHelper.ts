import { save } from "@tauri-apps/plugin-dialog";
import { api } from "./api";
import type { Company, ExportRow } from "../types/accounting";

function buildCsvBlob(params: {
  company: Company;
  reportTitle: string;
  periodLabel: string;
  headers: string[];
  rows: ExportRow[];
}): Blob {
  const esc = (v: string) => {
    const safe =
      v.startsWith("=") || v.startsWith("@") || v.startsWith("\t") || v.startsWith("\r")
        ? `'${v}`
        : v;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const fmtMoney = (minor: number) => (minor / 100).toFixed(2);
  const lines: string[] = [
    esc(params.company.name),
    ...(params.company.npwp.trim() ? [esc(`NPWP: ${params.company.npwp.trim()}`)] : []),
    esc(params.reportTitle),
    esc(params.periodLabel),
    "",
    params.headers.map(esc).join(","),
    ...params.rows.map((r) =>
      r.cells
        .map((c) => {
          if (typeof c.money_minor === "number") return esc(fmtMoney(c.money_minor));
          if (typeof c.number === "number") return esc(c.number.toFixed(2));
          return esc(c.text ?? "");
        })
        .join(",")
    ),
  ];
  return new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
}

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

  let targetPath: string | null = null;
  let useSandboxFallback = false;

  try {
    const storageInfo = await api.getPlatformStorageInfo().catch(() => null);
    if (storageInfo?.is_mobile) {
      // On Android/iOS save directly into sandbox Document/Cache folder for reliable native FS access
      targetPath = defaultPath;
      useSandboxFallback = true;
    } else {
      const selected = await save({
        defaultPath,
        filters: [
          ext === "xlsx"
            ? { name: "Excel Workbook", extensions: ["xlsx"] }
            : { name: "CSV Spreadsheet", extensions: ["csv"] },
        ],
      });
      if (!selected) return null;
      if (selected.toLowerCase().startsWith("content://")) {
        targetPath = defaultPath;
        useSandboxFallback = true;
      } else {
        targetPath = selected;
      }
    }
  } catch {
    // Fallback to sandboxed export directory if platform dialog is unavailable
    targetPath = defaultPath;
    useSandboxFallback = true;
  }

  const savedPath = await api.exportReportFile({
    file_path: targetPath ?? defaultPath,
    format: ext,
    company_name: params.company.name,
    npwp: params.company.npwp,
    report_title: params.reportTitle,
    period_label: params.periodLabel,
    currency_code: params.company.currency_code,
    headers: params.headers,
    rows: params.rows,
  });

  // On mobile CSV exports, offer native Web Share Sheet when supported by the OS WebView
  if (useSandboxFallback && ext === "csv" && typeof navigator !== "undefined" && "share" in navigator) {
    try {
      const blob = buildCsvBlob(params);
      const file = new File([blob], defaultPath, { type: "text/csv" });
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: params.reportTitle, files: [file] });
      }
    } catch {
      // User cancelled share sheet; file is still safely saved in app storage
    }
  }

  return savedPath;
}
