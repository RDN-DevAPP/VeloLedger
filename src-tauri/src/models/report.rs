use serde::{Deserialize, Serialize};

// 1. Trial Balance
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrialBalanceRow {
    pub account_id: i64,
    pub code: String,
    pub name: String,
    pub classification: String,
    pub opening_debit: i64,
    pub opening_credit: i64,
    pub period_debit: i64,
    pub period_credit: i64,
    pub ending_debit: i64,
    pub ending_credit: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrialBalanceReport {
    pub start_date: String,
    pub end_date: String,
    pub rows: Vec<TrialBalanceRow>,
    pub total_opening_debit: i64,
    pub total_opening_credit: i64,
    pub total_period_debit: i64,
    pub total_period_credit: i64,
    pub total_ending_debit: i64,
    pub total_ending_credit: i64,
    pub is_balanced: bool,
}

// 2. Profit & Loss
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FinancialStatementLine {
    pub account_id: i64,
    pub code: String,
    pub name: String,
    pub classification: String,
    pub sub_type: String,
    pub amount: i64,
    /// Basis points relative to Total Revenue (e.g. 2550 = 25.50%).
    pub pct_of_revenue_bps: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfitAndLossReport {
    pub start_date: String,
    pub end_date: String,
    pub income_lines: Vec<FinancialStatementLine>,
    pub total_income: i64,
    pub cogs_lines: Vec<FinancialStatementLine>,
    pub total_cogs: i64,
    pub gross_profit: i64,
    pub gross_margin_bps: i64,
    pub expense_lines: Vec<FinancialStatementLine>,
    pub total_expense: i64,
    pub operating_profit: i64,
    pub operating_margin_bps: i64,
    pub other_income_lines: Vec<FinancialStatementLine>,
    pub total_other_income: i64,
    pub other_expense_lines: Vec<FinancialStatementLine>,
    pub total_other_expense: i64,
    pub net_profit: i64,
    pub net_margin_bps: i64,
}

// 3. Balance Sheet
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BalanceSheetReport {
    pub as_of_date: String,
    pub fiscal_year_start: String,
    pub asset_lines: Vec<FinancialStatementLine>,
    pub total_assets: i64,
    pub liability_lines: Vec<FinancialStatementLine>,
    pub total_liabilities: i64,
    pub equity_lines: Vec<FinancialStatementLine>,
    pub current_year_earnings: i64,
    pub total_equity: i64,
    pub total_liabilities_and_equity: i64,
    pub is_balanced: bool,
}

// 4. Statement of Cash Flows
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CashFlowLine {
    pub label: String,
    pub account_code: String,
    pub amount: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CashFlowReport {
    pub start_date: String,
    pub end_date: String,
    pub opening_cash_balance: i64,
    pub operating_lines: Vec<CashFlowLine>,
    pub operating_total: i64,
    pub investing_lines: Vec<CashFlowLine>,
    pub investing_total: i64,
    pub financing_lines: Vec<CashFlowLine>,
    pub financing_total: i64,
    pub net_cash_change: i64,
    pub ending_cash_balance: i64,
}

// 5. General Ledger Detail
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneralLedgerLine {
    pub line_id: i64,
    pub journal_entry_id: i64,
    pub date: String,
    pub journal_no: String,
    pub reference_no: String,
    pub memo: String,
    pub card_name: Option<String>,
    pub source_module: String,
    pub debit: i64,
    pub credit: i64,
    pub running_balance: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneralLedgerAccountSection {
    pub account_id: i64,
    pub code: String,
    pub name: String,
    pub classification: String,
    pub opening_balance: i64,
    pub total_debit: i64,
    pub total_credit: i64,
    pub ending_balance: i64,
    pub lines: Vec<GeneralLedgerLine>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneralLedgerReport {
    pub start_date: String,
    pub end_date: String,
    pub accounts: Vec<GeneralLedgerAccountSection>,
}

// 6. AR & AP Aging
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgingCardRow {
    pub card_id: i64,
    pub card_code: String,
    pub card_name: String,
    pub current: i64,
    pub days_1_30: i64,
    pub days_31_60: i64,
    pub days_61_90: i64,
    pub days_over_90: i64,
    pub total_due: i64,
    pub open_doc_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgingReport {
    pub kind: String, // "AR" | "AP"
    pub as_of_date: String,
    pub rows: Vec<AgingCardRow>,
    pub total_current: i64,
    pub total_1_30: i64,
    pub total_31_60: i64,
    pub total_61_90: i64,
    pub total_over_90: i64,
    pub grand_total: i64,
}

// 7. Inventory Valuation Summary
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InventoryValuationRow {
    pub item_id: i64,
    pub item_code: String,
    pub name: String,
    pub unit: String,
    pub asset_account_code: String,
    pub quantity_on_hand: f64,
    pub average_cost: i64,
    pub total_value: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InventoryValuationReport {
    pub rows: Vec<InventoryValuationRow>,
    pub total_inventory_value: i64,
    pub gl_inventory_balance: i64,
    pub variance: i64,
    pub is_reconciled: bool,
}

// 8. Financial Analytics Dashboard
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonthlyTrendPoint {
    pub month: u32,
    pub label: String,
    pub revenue: i64,
    pub expense: i64,
    pub net_profit: i64,
    pub cash_inflow: i64,
    pub cash_outflow: i64,
    pub ending_cash: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TopCustomerStat {
    pub card_id: i64,
    pub card_code: String,
    pub name: String,
    pub total_sales: i64,
    pub invoice_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TopItemStat {
    pub item_id: i64,
    pub item_code: String,
    pub name: String,
    pub unit: String,
    pub qty_sold: f64,
    pub total_revenue: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FinancialAnalytics {
    pub fiscal_year: i32,
    pub monthly: Vec<MonthlyTrendPoint>,
    pub top_customers: Vec<TopCustomerStat>,
    pub top_items: Vec<TopItemStat>,
    pub gross_margin_bps: i64,
    pub net_margin_bps: i64,
    /// Current Ratio scaled by 10000 (e.g. 25000 = 2.50x).
    pub current_ratio_bps: i64,
    pub total_ar: i64,
    pub total_ap: i64,
    pub total_revenue_ytd: i64,
    pub net_profit_ytd: i64,
}

// 9. Company Data Auditor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditCheck {
    pub id: String,
    pub title: String,
    /// "Pass" | "Warning" | "Error"
    pub status: String,
    pub summary: String,
    pub detail: String,
    pub expected_amount: Option<i64>,
    pub actual_amount: Option<i64>,
    pub variance: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompanyAuditReport {
    pub as_of_date: String,
    pub overall_status: String,
    pub pass_count: i64,
    pub warning_count: i64,
    pub error_count: i64,
    pub checks: Vec<AuditCheck>,
}

// 10. Global Find Transactions
#[derive(Debug, Clone, Deserialize, Default)]
pub struct FindTransactionsQuery {
    pub search: Option<String>,
    pub source_module: Option<String>,
    pub account_id: Option<i64>,
    pub card_id: Option<i64>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub exact_amount: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FoundTransactionRow {
    pub journal_entry_id: i64,
    pub journal_no: String,
    pub date: String,
    pub reference_no: String,
    pub source_module: String,
    pub card_name: Option<String>,
    pub memo: String,
    pub status: String,
    pub total_amount: i64,
}

// 11. Command Centre To Do List
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OverdueDocumentItem {
    pub id: i64,
    pub doc_no: String,
    pub card_id: i64,
    pub card_name: String,
    pub due_date: String,
    pub days_overdue: i64,
    pub balance_due: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LowStockAlertItem {
    pub item_id: i64,
    pub item_code: String,
    pub name: String,
    pub unit: String,
    pub quantity_on_hand: f64,
    pub min_stock_level: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToDoListSummary {
    pub overdue_invoices: Vec<OverdueDocumentItem>,
    pub overdue_bills: Vec<OverdueDocumentItem>,
    pub low_stock_items: Vec<LowStockAlertItem>,
}

// 12. Native Export (XLSX / CSV)
#[derive(Debug, Clone, Deserialize)]
pub struct ExportCell {
    pub text: Option<String>,
    /// Monetary integer minor units (e.g. 150000000 -> Rp 1.500.000,00 in Excel)
    pub money_minor: Option<i64>,
    pub number: Option<f64>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ExportRow {
    pub cells: Vec<ExportCell>,
    #[serde(default)]
    pub is_bold: bool,
    #[serde(default)]
    pub is_section: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ExportReportRequest {
    pub file_path: String,
    /// "xlsx" or "csv"
    pub format: String,
    pub company_name: String,
    pub npwp: String,
    pub report_title: String,
    pub period_label: String,
    pub currency_code: String,
    pub headers: Vec<String>,
    pub rows: Vec<ExportRow>,
}
