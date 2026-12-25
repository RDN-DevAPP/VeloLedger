import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  FileSpreadsheet,
  Scale,
  BookOpen,
  Landmark,
  Clock,
  Package,
  RefreshCw,
} from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatBpsAsPercent, todayIsoDate } from "../../lib/currency";
import { promptAndExportReport } from "../../lib/exportHelper";
import { useI18n } from "../../lib/i18n";
import { AnalyticsDashboard } from "./AnalyticsDashboard";
import {
  PrintableReportHeader,
  PrintableSignatureFooter,
  ReportToolbar,
} from "./ReportChrome";
import {
  AgingReportView,
  BalanceSheetView,
  CashFlowView,
  GeneralLedgerView,
  InventoryValuationView,
  ProfitAndLossView,
  TrialBalanceView,
} from "./StatementsPanels";
import type {
  Account,
  AgingReport,
  BalanceSheetReport,
  CashFlowReport,
  Company,
  ExportRow,
  FinancialAnalytics,
  GeneralLedgerReport,
  InventoryValuationReport,
  ProfitAndLossReport,
  ReportSubTab,
  TrialBalanceReport,
} from "../../types/accounting";

interface ReportsModuleProps {
  company: Company;
  accounts: Account[];
  initialTab?: ReportSubTab;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function ReportsModule({
  company,
  accounts,
  initialTab = "analysis",
  onNotify,
}: ReportsModuleProps) {
  const { t, tr } = useI18n();
  const [tab, setTab] = useState<ReportSubTab>(initialTab);
  const [startDate, setStartDate] = useState(`${company.fiscal_year}-01-01`);
  const [endDate, setEndDate] = useState(todayIsoDate);
  const [glAccountId, setGlAccountId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [analytics, setAnalytics] = useState<FinancialAnalytics | null>(null);
  const [pnl, setPnl] = useState<ProfitAndLossReport | null>(null);
  const [bs, setBs] = useState<BalanceSheetReport | null>(null);
  const [tb, setTb] = useState<TrialBalanceReport | null>(null);
  const [cf, setCf] = useState<CashFlowReport | null>(null);
  const [gl, setGl] = useState<GeneralLedgerReport | null>(null);
  const [arAging, setArAging] = useState<AgingReport | null>(null);
  const [apAging, setApAging] = useState<AgingReport | null>(null);
  const [invVal, setInvVal] = useState<InventoryValuationReport | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const detailAccounts = useMemo(
    () => accounts.filter((a) => a.account_type === "Detail" && a.is_active),
    [accounts]
  );

  const loadActiveReport = useCallback(async () => {
    setLoading(true);
    try {
      switch (tab) {
        case "analysis":
          setAnalytics(await api.getFinancialAnalytics(company.fiscal_year));
          break;
        case "profit-loss":
          setPnl(await api.getProfitAndLoss(startDate, endDate));
          break;
        case "balance-sheet":
          setBs(await api.getBalanceSheet(endDate));
          break;
        case "trial-balance":
          setTb(await api.getTrialBalance(startDate, endDate));
          break;
        case "cash-flow":
          setCf(await api.getCashFlow(startDate, endDate));
          break;
        case "general-ledger":
          setGl(await api.getGeneralLedger(glAccountId, startDate, endDate));
          break;
        case "ar-aging":
          setArAging(await api.getArAging(endDate));
          break;
        case "ap-aging":
          setApAging(await api.getApAging(endDate));
          break;
        case "inventory-valuation":
          setInvVal(await api.getInventoryValuation());
          break;
      }
    } catch (err) {
      onNotify("error", "Report Error", extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [tab, company.fiscal_year, startDate, endDate, glAccountId, onNotify]);

  useEffect(() => {
    loadActiveReport();
  }, [loadActiveReport]);

  const buildExportPayload = (): {
    reportTitle: string;
    fileSlug: string;
    periodLabel: string;
    headers: string[];
    rows: ExportRow[];
  } | null => {
    if (tab === "profit-loss" && pnl) {
      const rows: ExportRow[] = [];
      const pushGroup = (title: string, lines: typeof pnl.income_lines, total: number, totalLabel: string) => {
        rows.push({ cells: [{ text: title }, { text: "" }, { text: "" }, { text: "" }], is_section: true, is_bold: true });
        for (const l of lines) {
          rows.push({
            cells: [
              { text: l.code },
              { text: l.name },
              { money_minor: l.amount },
              { text: formatBpsAsPercent(l.pct_of_revenue_bps) },
            ],
          });
        }
        rows.push({ cells: [{ text: "" }, { text: totalLabel }, { money_minor: total }, { text: "" }], is_bold: true });
      };
      pushGroup("INCOME", pnl.income_lines, pnl.total_income, "Total Income");
      pushGroup("COST OF SALES", pnl.cogs_lines, pnl.total_cogs, "Total Cost of Sales");
      rows.push({
        cells: [
          { text: "" },
          { text: "Gross Profit (Laba Kotor)" },
          { money_minor: pnl.gross_profit },
          { text: formatBpsAsPercent(pnl.gross_margin_bps) },
        ],
        is_bold: true,
      });
      pushGroup("EXPENSES", pnl.expense_lines, pnl.total_expense, "Total Expenses");
      rows.push({
        cells: [
          { text: "" },
          { text: "Operating Profit (Laba Usaha)" },
          { money_minor: pnl.operating_profit },
          { text: formatBpsAsPercent(pnl.operating_margin_bps) },
        ],
        is_bold: true,
      });
      if (pnl.other_income_lines.length > 0) {
        pushGroup("OTHER INCOME", pnl.other_income_lines, pnl.total_other_income, "Total Other Income");
      }
      if (pnl.other_expense_lines.length > 0) {
        pushGroup("OTHER EXPENSES", pnl.other_expense_lines, pnl.total_other_expense, "Total Other Expenses");
      }
      rows.push({
        cells: [
          { text: "" },
          { text: "Net Profit / (Loss)" },
          { money_minor: pnl.net_profit },
          { text: formatBpsAsPercent(pnl.net_margin_bps) },
        ],
        is_bold: true,
      });
      return {
        reportTitle: "Profit & Loss Statement (Laporan Laba Rugi)",
        fileSlug: `ProfitLoss_${startDate}_to_${endDate}`,
        periodLabel: `Period: ${startDate} to ${endDate}`,
        headers: ["Account Code", "Account Name", "Amount", "% of Sales"],
        rows,
      };
    }

    if (tab === "balance-sheet" && bs) {
      const rows: ExportRow[] = [];
      const pushGroup = (title: string, lines: typeof bs.asset_lines, total: number, totalLabel: string) => {
        rows.push({ cells: [{ text: title }, { text: "" }, { text: "" }], is_section: true, is_bold: true });
        for (const l of lines) {
          rows.push({ cells: [{ text: l.code }, { text: l.name }, { money_minor: l.amount }] });
        }
        rows.push({ cells: [{ text: "" }, { text: totalLabel }, { money_minor: total }], is_bold: true });
      };
      pushGroup("ASSETS", bs.asset_lines, bs.total_assets, "Total Assets");
      pushGroup("LIABILITIES", bs.liability_lines, bs.total_liabilities, "Total Liabilities");
      pushGroup("EQUITY", bs.equity_lines, bs.total_equity, "Total Equity");
      rows.push({
        cells: [{ text: "" }, { text: "Total Liabilities & Equity" }, { money_minor: bs.total_liabilities_and_equity }],
        is_bold: true,
      });
      return {
        reportTitle: "Balance Sheet (Neraca)",
        fileSlug: `BalanceSheet_${endDate}`,
        periodLabel: `As of ${bs.as_of_date}`,
        headers: ["Account Code", "Account Name", "Balance"],
        rows,
      };
    }

    if (tab === "trial-balance" && tb) {
      const rows: ExportRow[] = tb.rows.map((r) => ({
        cells: [
          { text: r.code },
          { text: r.name },
          { money_minor: r.opening_debit },
          { money_minor: r.opening_credit },
          { money_minor: r.period_debit },
          { money_minor: r.period_credit },
          { money_minor: r.ending_debit },
          { money_minor: r.ending_credit },
        ],
      }));
      rows.push({
        cells: [
          { text: "TOTAL" },
          { text: tb.is_balanced ? "Balanced" : "Out of Balance" },
          { money_minor: tb.total_opening_debit },
          { money_minor: tb.total_opening_credit },
          { money_minor: tb.total_period_debit },
          { money_minor: tb.total_period_credit },
          { money_minor: tb.total_ending_debit },
          { money_minor: tb.total_ending_credit },
        ],
        is_bold: true,
      });
      return {
        reportTitle: "Trial Balance (Neraca Saldo)",
        fileSlug: `TrialBalance_${startDate}_to_${endDate}`,
        periodLabel: `Period: ${startDate} to ${endDate}`,
        headers: ["Code", "Account", "Open Dr", "Open Cr", "Period Dr", "Period Cr", "End Dr", "End Cr"],
        rows,
      };
    }

    if (tab === "cash-flow" && cf) {
      const rows: ExportRow[] = [];
      const pushBlock = (title: string, lines: typeof cf.operating_lines, total: number) => {
        rows.push({ cells: [{ text: title }, { text: "" }, { text: "" }], is_section: true, is_bold: true });
        for (const l of lines) {
          rows.push({ cells: [{ text: l.account_code }, { text: l.label }, { money_minor: l.amount }] });
        }
        rows.push({ cells: [{ text: "" }, { text: `Net Cash from ${title}` }, { money_minor: total }], is_bold: true });
      };
      pushBlock("Operating Activities", cf.operating_lines, cf.operating_total);
      pushBlock("Investing Activities", cf.investing_lines, cf.investing_total);
      pushBlock("Financing Activities", cf.financing_lines, cf.financing_total);
      rows.push({ cells: [{ text: "" }, { text: "Opening Cash Balance" }, { money_minor: cf.opening_cash_balance }], is_bold: true });
      rows.push({ cells: [{ text: "" }, { text: "Net Cash Change" }, { money_minor: cf.net_cash_change }], is_bold: true });
      rows.push({ cells: [{ text: "" }, { text: "Ending Cash Balance" }, { money_minor: cf.ending_cash_balance }], is_bold: true });
      return {
        reportTitle: "Statement of Cash Flows (Laporan Arus Kas)",
        fileSlug: `CashFlow_${startDate}_to_${endDate}`,
        periodLabel: `Period: ${startDate} to ${endDate}`,
        headers: ["Code", "Activity", "Amount"],
        rows,
      };
    }

    if (tab === "general-ledger" && gl) {
      const rows: ExportRow[] = [];
      for (const sec of gl.accounts) {
        rows.push({
          cells: [
            { text: sec.code },
            { text: sec.name },
            { text: "Opening Balance" },
            { text: "" },
            { text: "" },
            { money_minor: sec.opening_balance },
          ],
          is_section: true,
          is_bold: true,
        });
        for (const l of sec.lines) {
          rows.push({
            cells: [
              { text: l.date },
              { text: l.journal_no },
              { text: l.memo },
              { money_minor: l.debit },
              { money_minor: l.credit },
              { money_minor: l.running_balance },
            ],
          });
        }
      }
      return {
        reportTitle: "General Ledger Detail (Buku Besar)",
        fileSlug: `GeneralLedger_${startDate}_to_${endDate}`,
        periodLabel: `Period: ${startDate} to ${endDate}`,
        headers: ["Date", "Journal No", "Memo", "Debit", "Credit", "Running Balance"],
        rows,
      };
    }

    if ((tab === "ar-aging" && arAging) || (tab === "ap-aging" && apAging)) {
      const rep = tab === "ar-aging" ? arAging! : apAging!;
      const rows: ExportRow[] = rep.rows.map((r) => ({
        cells: [
          { text: r.card_code },
          { text: r.card_name },
          { money_minor: r.current },
          { money_minor: r.days_1_30 },
          { money_minor: r.days_31_60 },
          { money_minor: r.days_61_90 },
          { money_minor: r.days_over_90 },
          { money_minor: r.total_due },
        ],
      }));
      rows.push({
        cells: [
          { text: "TOTAL" },
          { text: "" },
          { money_minor: rep.total_current },
          { money_minor: rep.total_1_30 },
          { money_minor: rep.total_31_60 },
          { money_minor: rep.total_61_90 },
          { money_minor: rep.total_over_90 },
          { money_minor: rep.grand_total },
        ],
        is_bold: true,
      });
      return {
        reportTitle: rep.kind === "AR" ? "Accounts Receivable Aging (Umur Piutang)" : "Accounts Payable Aging (Umur Utang)",
        fileSlug: `${rep.kind}_Aging_${endDate}`,
        periodLabel: `As of ${rep.as_of_date}`,
        headers: ["Code", "Name", "Current", "1-30 Days", "31-60 Days", "61-90 Days", "90+ Days", "Total Due"],
        rows,
      };
    }

    if (tab === "inventory-valuation" && invVal) {
      const rows: ExportRow[] = invVal.rows.map((r) => ({
        cells: [
          { text: r.item_code },
          { text: r.name },
          { text: r.asset_account_code },
          { number: r.quantity_on_hand },
          { money_minor: r.average_cost },
          { money_minor: r.total_value },
        ],
      }));
      rows.push({
        cells: [
          { text: "TOTAL" },
          { text: "Inventory Ledger Valuation" },
          { text: "" },
          { text: "" },
          { text: "" },
          { money_minor: invVal.total_inventory_value },
        ],
        is_bold: true,
      });
      return {
        reportTitle: "Inventory Valuation Summary (Ringkasan Nilai Persediaan)",
        fileSlug: `InventoryValuation_${todayIsoDate()}`,
        periodLabel: `As of ${todayIsoDate()}`,
        headers: ["Item Code", "Item Name", "Asset Account", "Qty On Hand", "Avg Cost", "Total Value"],
        rows,
      };
    }

    return null;
  };

  const handleExport = async (format: "xlsx" | "csv") => {
    const payload = buildExportPayload();
    if (!payload) return;
    setExporting(true);
    try {
      const savedPath = await promptAndExportReport({
        company,
        format,
        ...payload,
      });
      if (savedPath) {
        onNotify("success", `Exported ${format.toUpperCase()}`, `Saved to ${savedPath}`);
      }
    } catch (err) {
      onNotify("error", "Export Failed", extractErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const reportTabs: { id: ReportSubTab; label: string; icon: typeof BarChart3 }[] = [
    { id: "analysis", label: t("reports.tabAnalysis"), icon: BarChart3 },
    { id: "profit-loss", label: t("reports.tabPnl"), icon: FileSpreadsheet },
    { id: "balance-sheet", label: t("reports.tabBs"), icon: Scale },
    { id: "trial-balance", label: t("reports.tabTb"), icon: Scale },
    { id: "cash-flow", label: t("reports.tabCf"), icon: Landmark },
    { id: "general-ledger", label: t("reports.tabGl"), icon: BookOpen },
    { id: "ar-aging", label: t("reports.tabAr"), icon: Clock },
    { id: "ap-aging", label: t("reports.tabAp"), icon: Clock },
    { id: "inventory-valuation", label: t("reports.tabInv"), icon: Package },
  ];

  const needsStartDate = ["profit-loss", "trial-balance", "cash-flow", "general-ledger"].includes(tab);
  const needsEndDate = tab !== "analysis" && tab !== "inventory-valuation";

  const currentMeta = buildExportPayload();

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <div className="no-print bento-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-[#0F172A] tracking-tight">
              {t("reports.title")}
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">{t("reports.subtitle")}</p>
          </div>
          <button
            onClick={loadActiveReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200/80 text-xs font-semibold text-slate-700 hover:bg-slate-100 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {tr("Muat Ulang", "Refresh")}
          </button>
        </div>

        {/* Report Navigation Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {reportTabs.map((rt) => {
            const Icon = rt.icon;
            const active = tab === rt.id;
            return (
              <button
                key={rt.id}
                onClick={() => setTab(rt.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                  active
                    ? "bg-[#0F172A] text-white shadow-sm"
                    : "bg-[#F8FAFC] border border-slate-200/80 text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? "text-[#10B981]" : "text-slate-400"}`} />
                {rt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Date & Filter Controls */}
      {tab !== "analysis" && tab !== "inventory-valuation" && (
        <div className="no-print bg-white border border-slate-200 rounded-xl p-4 shadow-card flex flex-wrap items-end gap-4">
          {needsStartDate && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A]"
              />
            </div>
          )}

          {needsEndDate && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                {needsStartDate ? "End Date" : "As of Date"}
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A]"
              />
            </div>
          )}

          {tab === "general-ledger" && (
            <div className="w-full sm:w-auto sm:min-w-[260px] min-w-0">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Account Filter
              </label>
              <select
                value={glAccountId ?? ""}
                onChange={(e) =>
                  setGlAccountId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
                }
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A] bg-white"
              >
                <option value="">All Active Accounts with Activity</option>
                {detailAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {/* Analysis Tab vs Statement Print Card */}
      {tab === "analysis" ? (
        <AnalyticsDashboard
          analytics={analytics}
          currencyCode={company.currency_code}
          loading={loading}
        />
      ) : (
        <div className="print-container bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
          {currentMeta && (
            <>
              <ReportToolbar
                title={currentMeta.reportTitle}
                subtitle={currentMeta.periodLabel}
                exporting={exporting}
                onExportXlsx={() => handleExport("xlsx")}
                onExportCsv={() => handleExport("csv")}
                onPrint={() => window.print()}
              />
              <div className="p-0 sm:p-0">
                <div className="px-6 pt-4">
                  <PrintableReportHeader
                    company={company}
                    reportTitle={currentMeta.reportTitle}
                    periodLabel={currentMeta.periodLabel}
                  />
                </div>
              </div>
            </>
          )}

          {loading ? (
            <p className="py-16 text-center text-sm text-slate-400">Generating report...</p>
          ) : (
            <>
              {tab === "profit-loss" && pnl && (
                <ProfitAndLossView report={pnl} currencyCode={company.currency_code} />
              )}
              {tab === "balance-sheet" && bs && (
                <BalanceSheetView report={bs} currencyCode={company.currency_code} />
              )}
              {tab === "trial-balance" && tb && (
                <TrialBalanceView report={tb} currencyCode={company.currency_code} />
              )}
              {tab === "cash-flow" && cf && (
                <CashFlowView report={cf} currencyCode={company.currency_code} />
              )}
              {tab === "general-ledger" && gl && (
                <GeneralLedgerView report={gl} currencyCode={company.currency_code} />
              )}
              {tab === "ar-aging" && arAging && (
                <AgingReportView report={arAging} currencyCode={company.currency_code} />
              )}
              {tab === "ap-aging" && apAging && (
                <AgingReportView report={apAging} currencyCode={company.currency_code} />
              )}
              {tab === "inventory-valuation" && invVal && (
                <InventoryValuationView report={invVal} currencyCode={company.currency_code} />
              )}
            </>
          )}

          <div className="px-6 pb-6">
            <PrintableSignatureFooter />
          </div>
        </div>
      )}
    </div>
  );
}
