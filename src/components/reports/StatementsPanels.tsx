import { CheckCircle2, AlertTriangle } from "lucide-react";
import { formatBpsAsPercent, formatMoney, formatQty } from "../../lib/currency";
import type {
  AgingReport,
  BalanceSheetReport,
  CashFlowReport,
  FinancialStatementLine,
  GeneralLedgerReport,
  InventoryValuationReport,
  ProfitAndLossReport,
  TrialBalanceReport,
} from "../../types/accounting";

// 1. Profit & Loss
export function ProfitAndLossView({
  report,
  currencyCode,
}: {
  report: ProfitAndLossReport;
  currencyCode: string;
}) {
  const renderSection = (title: string, lines: FinancialStatementLine[], total: number, totalLabel: string) => (
    <>
      <tr className="bg-slate-50/90">
        <td colSpan={4} className="py-2 pl-5 pr-4 text-xs font-bold uppercase tracking-wider text-[#0F172A]">
          {title}
        </td>
      </tr>
      {lines.length === 0 ? (
        <tr>
          <td colSpan={4} className="py-2 pl-8 text-xs text-slate-400 italic">
            No activity in this period
          </td>
        </tr>
      ) : (
        lines.map((l) => (
          <tr key={l.account_id} className="hover:bg-[#F8FAFC]">
            <td className="py-2 pl-8 pr-2 font-financial text-xs text-slate-500 w-28">{l.code}</td>
            <td className="py-2 px-2 text-xs text-slate-700">{l.name}</td>
            <td className="py-2 px-3 text-right font-financial text-xs text-[#0F172A] w-44">
              {formatMoney(l.amount, currencyCode)}
            </td>
            <td className="py-2 pl-2 pr-5 text-right font-financial text-xs text-slate-500 w-24">
              {formatBpsAsPercent(l.pct_of_revenue_bps)}
            </td>
          </tr>
        ))
      )}
      <tr className="border-t border-slate-200 bg-white font-semibold">
        <td colSpan={2} className="py-2.5 pl-5 pr-2 text-xs text-[#0F172A]">
          {totalLabel}
        </td>
        <td className="py-2.5 px-3 text-right font-financial text-xs font-bold text-[#0F172A]">
          {formatMoney(total, currencyCode)}
        </td>
        <td className="py-2.5 pl-2 pr-5 text-right font-financial text-xs text-slate-500">
          {report.total_income > 0
            ? formatBpsAsPercent(Math.round((total * 10000) / report.total_income))
            : "0.00%"}
        </td>
      </tr>
    </>
  );

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[540px] text-left border-collapse">
      <thead>
        <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <th className="py-3 pl-5 pr-2 w-28">Code</th>
          <th className="py-3 px-2 report-sticky-col bg-[#F8FAFC]">Account</th>
          <th className="py-3 px-3 text-right w-44">Amount</th>
          <th className="py-3 pl-2 pr-5 text-right w-24">% of Sales</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {renderSection("Income (Pendapatan)", report.income_lines, report.total_income, "Total Income")}
        {renderSection("Cost of Sales (HPP)", report.cogs_lines, report.total_cogs, "Total Cost of Sales")}

        <tr className="bg-emerald-50/60 border-y border-emerald-200">
          <td colSpan={2} className="py-3 pl-5 pr-2 text-xs font-bold text-[#0F172A]">
            Gross Profit (Laba Kotor)
          </td>
          <td className="py-3 px-3 text-right font-financial text-sm font-bold text-[#059669]">
            {formatMoney(report.gross_profit, currencyCode)}
          </td>
          <td className="py-3 pl-2 pr-5 text-right font-financial text-xs font-bold text-[#059669]">
            {formatBpsAsPercent(report.gross_margin_bps)}
          </td>
        </tr>

        {renderSection("Expenses (Beban Operasional)", report.expense_lines, report.total_expense, "Total Expenses")}

        <tr className="bg-slate-100/80 border-y border-slate-200">
          <td colSpan={2} className="py-3 pl-5 pr-2 text-xs font-bold text-[#0F172A]">
            Operating Profit (Laba Usaha)
          </td>
          <td className="py-3 px-3 text-right font-financial text-sm font-bold text-[#0F172A]">
            {formatMoney(report.operating_profit, currencyCode)}
          </td>
          <td className="py-3 pl-2 pr-5 text-right font-financial text-xs font-bold text-slate-600">
            {formatBpsAsPercent(report.operating_margin_bps)}
          </td>
        </tr>

        {report.other_income_lines.length > 0 &&
          renderSection("Other Income", report.other_income_lines, report.total_other_income, "Total Other Income")}
        {report.other_expense_lines.length > 0 &&
          renderSection("Other Expenses", report.other_expense_lines, report.total_other_expense, "Total Other Expenses")}

        <tr className="bg-[#0F172A] text-white">
          <td colSpan={2} className="py-3.5 pl-5 pr-2 text-sm font-bold">
            Net Profit / (Loss) — Laba Bersih
          </td>
          <td className="py-3.5 px-3 text-right font-financial text-base font-bold text-emerald-400">
            {formatMoney(report.net_profit, currencyCode)}
          </td>
          <td className="py-3.5 pl-2 pr-5 text-right font-financial text-xs font-bold text-emerald-300">
            {formatBpsAsPercent(report.net_margin_bps)}
          </td>
        </tr>
      </tbody>
      </table>
    </div>
  );
}

// 2. Balance Sheet
export function BalanceSheetView({
  report,
  currencyCode,
}: {
  report: BalanceSheetReport;
  currencyCode: string;
}) {
  const renderSection = (title: string, lines: FinancialStatementLine[], total: number, totalLabel: string) => (
    <>
      <tr className="bg-slate-50/90">
        <td colSpan={3} className="py-2 pl-5 pr-4 text-xs font-bold uppercase tracking-wider text-[#0F172A]">
          {title}
        </td>
      </tr>
      {lines.length === 0 ? (
        <tr>
          <td colSpan={3} className="py-2 pl-8 text-xs text-slate-400 italic">
            No balances
          </td>
        </tr>
      ) : (
        lines.map((l) => (
          <tr key={`${l.code}-${l.account_id}`} className="hover:bg-[#F8FAFC]">
            <td className="py-2 pl-8 pr-2 font-financial text-xs text-slate-500 w-28">{l.code}</td>
            <td className="py-2 px-2 text-xs text-slate-700">{l.name}</td>
            <td className="py-2 pl-3 pr-5 text-right font-financial text-xs text-[#0F172A] w-48">
              {formatMoney(l.amount, currencyCode)}
            </td>
          </tr>
        ))
      )}
      <tr className="border-t border-slate-200 bg-white font-semibold">
        <td colSpan={2} className="py-2.5 pl-5 pr-2 text-xs font-bold text-[#0F172A]">
          {totalLabel}
        </td>
        <td className="py-2.5 pl-3 pr-5 text-right font-financial text-sm font-bold text-[#0F172A]">
          {formatMoney(total, currencyCode)}
        </td>
      </tr>
    </>
  );

  return (
    <div>
      <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between text-xs bg-white">
        <span className="text-slate-500">
          Dynamic Current Year Earnings ({report.fiscal_year_start} to {report.as_of_date}):{" "}
          <strong className="font-financial text-[#059669]">
            {formatMoney(report.current_year_earnings, currencyCode)}
          </strong>
        </span>
        {report.is_balanced ? (
          <span className="inline-flex items-center gap-1 font-semibold text-[#059669] bg-emerald-50 px-2.5 py-0.5 rounded-full">
            <CheckCircle2 className="w-3.5 h-3.5" /> Balanced (Assets = L + E)
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 font-semibold text-rose-600 bg-rose-50 px-2.5 py-0.5 rounded-full">
            <AlertTriangle className="w-3.5 h-3.5" /> Out of Balance
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-left border-collapse">
        <thead>
          <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <th className="py-3 pl-5 pr-2 w-28">Code</th>
            <th className="py-3 px-2 report-sticky-col bg-[#F8FAFC]">Account</th>
            <th className="py-3 pl-3 pr-5 text-right w-48">Balance</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {renderSection("Assets (Aset)", report.asset_lines, report.total_assets, "Total Assets")}
          {renderSection("Liabilities (Kewajiban)", report.liability_lines, report.total_liabilities, "Total Liabilities")}
          {renderSection("Equity (Ekuitas)", report.equity_lines, report.total_equity, "Total Equity")}

          <tr className="bg-[#0F172A] text-white">
            <td colSpan={2} className="py-3.5 pl-5 pr-2 text-sm font-bold">
              Total Liabilities & Equity
            </td>
            <td className="py-3.5 pl-3 pr-5 text-right font-financial text-base font-bold text-emerald-400">
              {formatMoney(report.total_liabilities_and_equity, currencyCode)}
            </td>
          </tr>
        </tbody>
      </table>
      </div>
    </div>
  );
}

// 3. Trial Balance
export function TrialBalanceView({
  report,
  currencyCode,
}: {
  report: TrialBalanceReport;
  currencyCode: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-left border-collapse text-xs">
        <thead>
          <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <th className="py-3 pl-4 pr-2 min-w-[160px] report-sticky-col bg-[#F8FAFC] shadow-[1px_0_0_rgba(226,232,240,0.9)]">Account</th>
            <th className="py-3 px-2 w-24">Code</th>
            <th className="py-3 px-2 text-right">Open Dr</th>
            <th className="py-3 px-2 text-right">Open Cr</th>
            <th className="py-3 px-2 text-right">Period Dr</th>
            <th className="py-3 px-2 text-right">Period Cr</th>
            <th className="py-3 px-2 text-right">End Dr</th>
            <th className="py-3 pl-2 pr-5 text-right">End Cr</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {report.rows.length === 0 ? (
            <tr>
              <td colSpan={8} className="py-10 text-center text-slate-400">
                No balances or transactions in this period.
              </td>
            </tr>
          ) : (
            report.rows.map((r) => (
              <tr key={r.account_id} className="hover:bg-[#F8FAFC]">
                <td className="py-2 pl-4 pr-2 text-slate-700 font-medium report-sticky-col report-sticky-col-solid shadow-[1px_0_0_rgba(226,232,240,0.7)]">{r.name}</td>
                <td className="py-2 px-2 font-financial font-bold text-[#0F172A] whitespace-nowrap">{r.code}</td>
                <td className="py-2 px-2 text-right font-financial text-slate-600">
                  {r.opening_debit > 0 ? formatMoney(r.opening_debit, currencyCode) : "—"}
                </td>
                <td className="py-2 px-2 text-right font-financial text-slate-600">
                  {r.opening_credit > 0 ? formatMoney(r.opening_credit, currencyCode) : "—"}
                </td>
                <td className="py-2 px-2 text-right font-financial text-slate-700">
                  {r.period_debit > 0 ? formatMoney(r.period_debit, currencyCode) : "—"}
                </td>
                <td className="py-2 px-2 text-right font-financial text-slate-700">
                  {r.period_credit > 0 ? formatMoney(r.period_credit, currencyCode) : "—"}
                </td>
                <td className="py-2 px-2 text-right font-financial font-semibold text-[#0F172A]">
                  {r.ending_debit > 0 ? formatMoney(r.ending_debit, currencyCode) : "—"}
                </td>
                <td className="py-2 pl-2 pr-5 text-right font-financial font-semibold text-[#0F172A]">
                  {r.ending_credit > 0 ? formatMoney(r.ending_credit, currencyCode) : "—"}
                </td>
              </tr>
            ))
          )}
        </tbody>
        <tfoot>
          <tr className="bg-[#0F172A] text-white font-financial font-bold text-xs">
            <td colSpan={2} className="py-3 pl-5 pr-2 uppercase">
              Totals {report.is_balanced ? "(Balanced)" : "(OUT OF BALANCE)"}
            </td>
            <td className="py-3 px-2 text-right">{formatMoney(report.total_opening_debit, currencyCode)}</td>
            <td className="py-3 px-2 text-right">{formatMoney(report.total_opening_credit, currencyCode)}</td>
            <td className="py-3 px-2 text-right">{formatMoney(report.total_period_debit, currencyCode)}</td>
            <td className="py-3 px-2 text-right">{formatMoney(report.total_period_credit, currencyCode)}</td>
            <td className="py-3 px-2 text-right text-emerald-400">
              {formatMoney(report.total_ending_debit, currencyCode)}
            </td>
            <td className="py-3 pl-2 pr-5 text-right text-emerald-400">
              {formatMoney(report.total_ending_credit, currencyCode)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// 4. Cash Flow
export function CashFlowView({
  report,
  currencyCode,
}: {
  report: CashFlowReport;
  currencyCode: string;
}) {
  const renderBlock = (
    title: string,
    lines: { label: string; account_code: string; amount: number }[],
    total: number
  ) => (
    <>
      <tr className="bg-slate-50/90">
        <td colSpan={3} className="py-2.5 pl-5 pr-4 text-xs font-bold uppercase tracking-wider text-[#0F172A]">
          {title}
        </td>
      </tr>
      {lines.length === 0 ? (
        <tr>
          <td colSpan={3} className="py-2 pl-8 text-xs text-slate-400 italic">
            No cash flows in this category
          </td>
        </tr>
      ) : (
        lines.map((l, i) => (
          <tr key={`${l.account_code}-${i}`} className="hover:bg-[#F8FAFC]">
            <td className="py-2 pl-8 pr-2 font-financial text-xs text-slate-500 w-28">
              {l.account_code}
            </td>
            <td className="py-2 px-2 text-xs text-slate-700">{l.label}</td>
            <td
              className={`py-2 pl-3 pr-5 text-right font-financial text-xs font-medium w-48 ${
                l.amount >= 0 ? "text-[#059669]" : "text-[#D97706]"
              }`}
            >
              {formatMoney(l.amount, currencyCode)}
            </td>
          </tr>
        ))
      )}
      <tr className="border-t border-slate-200 font-semibold">
        <td colSpan={2} className="py-2.5 pl-5 pr-2 text-xs text-[#0F172A]">
          Net Cash from {title}
        </td>
        <td className="py-2.5 pl-3 pr-5 text-right font-financial text-xs font-bold text-[#0F172A]">
          {formatMoney(total, currencyCode)}
        </td>
      </tr>
    </>
  );

  return (
    <div className="overflow-x-auto">
    <table className="w-full min-w-[460px] text-left border-collapse">
      <tbody className="divide-y divide-slate-100">
        {renderBlock("Operating Activities", report.operating_lines, report.operating_total)}
        {renderBlock("Investing Activities", report.investing_lines, report.investing_total)}
        {renderBlock("Financing Activities", report.financing_lines, report.financing_total)}

        <tr className="bg-slate-100/80 border-t-2 border-slate-200">
          <td colSpan={2} className="py-2.5 pl-5 pr-2 text-xs font-bold text-[#0F172A]">
            Net Increase / (Decrease) in Cash
          </td>
          <td className="py-2.5 pl-3 pr-5 text-right font-financial text-sm font-bold text-[#0F172A]">
            {formatMoney(report.net_cash_change, currencyCode)}
          </td>
        </tr>
        <tr>
          <td colSpan={2} className="py-2.5 pl-5 pr-2 text-xs font-medium text-slate-600">
            Opening Cash & Bank Balance
          </td>
          <td className="py-2.5 pl-3 pr-5 text-right font-financial text-xs font-semibold text-slate-700">
            {formatMoney(report.opening_cash_balance, currencyCode)}
          </td>
        </tr>
        <tr className="bg-[#0F172A] text-white">
          <td colSpan={2} className="py-3.5 pl-5 pr-2 text-sm font-bold">
            Ending Cash & Bank Balance
          </td>
          <td className="py-3.5 pl-3 pr-5 text-right font-financial text-base font-bold text-emerald-400">
            {formatMoney(report.ending_cash_balance, currencyCode)}
          </td>
        </tr>
      </tbody>
    </table>
    </div>
  );
}

// 5. General Ledger Detail
export function GeneralLedgerView({
  report,
  currencyCode,
}: {
  report: GeneralLedgerReport;
  currencyCode: string;
}) {
  if (report.accounts.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-slate-400">
        No general ledger activity for the selected account and date range.
      </p>
    );
  }

  return (
    <div className="divide-y divide-slate-200">
      {report.accounts.map((sec) => (
        <div key={sec.account_id} className="pb-4">
          <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <span className="font-financial text-xs font-bold text-white bg-[#0F172A] px-2 py-0.5 rounded mr-2">
                {sec.code}
              </span>
              <span className="text-sm font-bold text-[#0F172A]">{sec.name}</span>
            </div>
            <span className="font-financial text-xs font-bold text-[#0F172A]">
              Ending: {formatMoney(sec.ending_balance, currencyCode)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] font-semibold uppercase text-slate-400">
                  <th className="py-2 pl-5 pr-2 w-24">Date</th>
                  <th className="py-2 px-2 w-28">Ref / Doc</th>
                  <th className="py-2 px-2">Memo & Contact</th>
                  <th className="py-2 px-2 text-right w-36">Debit</th>
                  <th className="py-2 px-2 text-right w-36">Credit</th>
                  <th className="py-2 pl-2 pr-5 text-right w-40">Running Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr className="bg-slate-50/50 italic text-slate-500">
                  <td colSpan={5} className="py-2 pl-5 pr-2">
                    Opening Balance
                  </td>
                  <td className="py-2 pl-2 pr-5 text-right font-financial font-bold text-[#0F172A]">
                    {formatMoney(sec.opening_balance, currencyCode)}
                  </td>
                </tr>
                {sec.lines.map((l) => (
                  <tr key={l.line_id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2 pl-5 pr-2 font-financial text-slate-600">{l.date}</td>
                    <td className="py-2 px-2 font-financial font-semibold text-[#0F172A]">
                      {l.journal_no}
                    </td>
                    <td className="py-2 px-2 text-slate-700">
                      {l.memo || "—"}
                      {l.card_name && (
                        <span className="text-slate-400 ml-1.5">· {l.card_name}</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-right font-financial text-slate-700">
                      {l.debit > 0 ? formatMoney(l.debit, currencyCode) : "—"}
                    </td>
                    <td className="py-2 px-2 text-right font-financial text-slate-700">
                      {l.credit > 0 ? formatMoney(l.credit, currencyCode) : "—"}
                    </td>
                    <td className="py-2 pl-2 pr-5 text-right font-financial font-bold text-[#0F172A]">
                      {formatMoney(l.running_balance, currencyCode)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

// 6. Aging Report (AR / AP)
export function AgingReportView({
  report,
  currencyCode,
}: {
  report: AgingReport;
  currencyCode: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left border-collapse text-xs">
        <thead>
          <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <th className="py-3 pl-4 pr-2 min-w-[160px] report-sticky-col bg-[#F8FAFC] shadow-[1px_0_0_rgba(226,232,240,0.9)]">{report.kind === "AR" ? "Customer" : "Supplier"}</th>
            <th className="py-3 px-2 text-right">Current</th>
            <th className="py-3 px-2 text-right">1–30 Days</th>
            <th className="py-3 px-2 text-right">31–60 Days</th>
            <th className="py-3 px-2 text-right">61–90 Days</th>
            <th className="py-3 px-2 text-right">90+ Days</th>
            <th className="py-3 pl-2 pr-5 text-right">Total Due</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {report.rows.length === 0 ? (
            <tr>
              <td colSpan={7} className="py-12 text-center text-slate-400 text-sm">
                No open {report.kind === "AR" ? "customer invoices" : "supplier bills"} as of{" "}
                {report.as_of_date}.
              </td>
            </tr>
          ) : (
            report.rows.map((r) => (
              <tr key={r.card_id} className="hover:bg-[#F8FAFC]">
                <td className="py-2.5 pl-4 pr-2 report-sticky-col report-sticky-col-solid shadow-[1px_0_0_rgba(226,232,240,0.7)]">
                  <span className="font-financial font-bold text-slate-400 mr-1.5">
                    {r.card_code}
                  </span>
                  <span className="font-semibold text-[#0F172A]">{r.card_name}</span>
                </td>
                <td className="py-2.5 px-2 text-right font-financial text-slate-700">
                  {r.current > 0 ? formatMoney(r.current, currencyCode) : "—"}
                </td>
                <td className="py-2.5 px-2 text-right font-financial text-[#D97706]">
                  {r.days_1_30 > 0 ? formatMoney(r.days_1_30, currencyCode) : "—"}
                </td>
                <td className="py-2.5 px-2 text-right font-financial text-[#D97706]">
                  {r.days_31_60 > 0 ? formatMoney(r.days_31_60, currencyCode) : "—"}
                </td>
                <td className="py-2.5 px-2 text-right font-financial text-rose-600">
                  {r.days_61_90 > 0 ? formatMoney(r.days_61_90, currencyCode) : "—"}
                </td>
                <td className="py-2.5 px-2 text-right font-financial font-bold text-rose-700">
                  {r.days_over_90 > 0 ? formatMoney(r.days_over_90, currencyCode) : "—"}
                </td>
                <td className="py-2.5 pl-2 pr-5 text-right font-financial font-bold text-[#0F172A]">
                  {formatMoney(r.total_due, currencyCode)}
                </td>
              </tr>
            ))
          )}
        </tbody>
        <tfoot>
          <tr className="bg-[#0F172A] text-white font-financial font-bold text-xs">
            <td className="py-3 pl-5 pr-2 uppercase">Grand Totals</td>
            <td className="py-3 px-2 text-right">{formatMoney(report.total_current, currencyCode)}</td>
            <td className="py-3 px-2 text-right">{formatMoney(report.total_1_30, currencyCode)}</td>
            <td className="py-3 px-2 text-right">{formatMoney(report.total_31_60, currencyCode)}</td>
            <td className="py-3 px-2 text-right">{formatMoney(report.total_61_90, currencyCode)}</td>
            <td className="py-3 px-2 text-right">{formatMoney(report.total_over_90, currencyCode)}</td>
            <td className="py-3 pl-2 pr-5 text-right text-emerald-400">
              {formatMoney(report.grand_total, currencyCode)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// 7. Inventory Valuation Summary
export function InventoryValuationView({
  report,
  currencyCode,
}: {
  report: InventoryValuationReport;
  currencyCode: string;
}) {
  return (
    <div>
      <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs bg-white">
        <div className="flex items-center gap-4">
          <span>
            Inventory Ledger Total:{" "}
            <strong className="font-financial text-[#0F172A]">
              {formatMoney(report.total_inventory_value, currencyCode)}
            </strong>
          </span>
          <span>
            Linked Inventory GL Balance:{" "}
            <strong className="font-financial text-[#0F172A]">
              {formatMoney(report.gl_inventory_balance, currencyCode)}
            </strong>
          </span>
        </div>
        {report.is_reconciled ? (
          <span className="inline-flex items-center gap-1 font-semibold text-[#059669] bg-emerald-50 px-2.5 py-0.5 rounded-full">
            <CheckCircle2 className="w-3.5 h-3.5" /> Reconciled (Variance Rp 0,00)
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 font-semibold text-rose-600 bg-rose-50 px-2.5 py-0.5 rounded-full">
            <AlertTriangle className="w-3.5 h-3.5" /> Variance:{" "}
            {formatMoney(report.variance, currencyCode)}
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-3 pl-5 pr-2 w-28">Item Code</th>
              <th className="py-3 px-2">Item Name</th>
              <th className="py-3 px-2 w-24">Asset Acc</th>
              <th className="py-3 px-2 text-right w-28">Qty On Hand</th>
              <th className="py-3 px-2 text-right w-40">Moving Avg Cost</th>
              <th className="py-3 pl-2 pr-5 text-right w-44">Total Asset Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {report.rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  No inventoried items configured yet.
                </td>
              </tr>
            ) : (
              report.rows.map((r) => (
                <tr key={r.item_id} className="hover:bg-[#F8FAFC]">
                  <td className="py-2.5 pl-5 pr-2 font-financial font-bold text-[#0F172A]">
                    {r.item_code}
                  </td>
                  <td className="py-2.5 px-2 text-slate-700 font-medium">{r.name}</td>
                  <td className="py-2.5 px-2 font-financial text-slate-500">
                    {r.asset_account_code}
                  </td>
                  <td className="py-2.5 px-2 text-right font-financial font-semibold text-[#0F172A]">
                    {formatQty(r.quantity_on_hand)} {r.unit}
                  </td>
                  <td className="py-2.5 px-2 text-right font-financial text-slate-700">
                    {formatMoney(r.average_cost, currencyCode)}
                  </td>
                  <td className="py-2.5 pl-2 pr-5 text-right font-financial font-bold text-[#0F172A]">
                    {formatMoney(r.total_value, currencyCode)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-[#0F172A] text-white font-financial font-bold text-xs">
              <td colSpan={5} className="py-3 pl-5 pr-2 uppercase">
                Total Inventory Valuation
              </td>
              <td className="py-3 pl-2 pr-5 text-right text-emerald-400">
                {formatMoney(report.total_inventory_value, currencyCode)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
