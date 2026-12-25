export type AccountType = "Header" | "Detail";

export type AccountClassification =
  | "Asset"
  | "Liability"
  | "Equity"
  | "Income"
  | "CostOfSales"
  | "Expense"
  | "OtherIncome"
  | "OtherExpense";

export type LinkedAccountCategory = "Accounts" | "Sales" | "Purchases";

export type NavModule =
  | "command-centre"
  | "accounts"
  | "banking"
  | "sales"
  | "purchases"
  | "inventory"
  | "card-file"
  | "reports"
  | "settings";

export interface Company {
  id: number;
  name: string;
  address: string;
  phone: string;
  email: string;
  npwp: string;
  currency_code: string;
  fiscal_year: number;
  last_month_of_fiscal_year: number;
  conversion_month: number;
  accounting_periods: number;
  created_at: string;
}

export interface CreateCompanyRequest {
  name: string;
  address: string;
  phone: string;
  email: string;
  npwp: string;
  currency_code: string;
  fiscal_year: number;
  last_month_of_fiscal_year: number;
  conversion_month: number;
  accounting_periods: number;
  coa_template: "indonesian_trading" | "indonesian_service" | "minimal";
}

export interface UpdateCompanyRequest {
  id: number;
  name: string;
  address: string;
  phone: string;
  email: string;
  npwp: string;
  currency_code: string;
  fiscal_year: number;
  last_month_of_fiscal_year: number;
  conversion_month: number;
  accounting_periods: number;
}

export interface Account {
  id: number;
  code: string;
  name: string;
  account_type: AccountType;
  classification: AccountClassification;
  sub_type: string;
  parent_id: number | null;
  /** Integer minor units (e.g. Rp 10.000,00 = 1_000_000). Never floating point. */
  opening_balance: number;
  /** Integer minor units. Never floating point. */
  current_balance: number;
  is_active: boolean;
  is_locked: boolean;
}

export interface CreateAccountRequest {
  code: string;
  name: string;
  account_type: AccountType;
  classification: AccountClassification;
  sub_type: string;
  parent_id: number | null;
  opening_balance: number;
  is_active?: boolean;
}

export interface UpdateAccountRequest {
  id: number;
  code: string;
  name: string;
  account_type: AccountType;
  classification: AccountClassification;
  sub_type: string;
  parent_id: number | null;
  is_active: boolean;
}

export interface OpeningBalanceItem {
  account_id: number;
  opening_balance: number;
}

export interface OpeningBalanceSummary {
  total_assets: number;
  total_liabilities: number;
  total_equity: number;
  total_pnl_net: number;
  amount_left_to_allocate: number;
  is_balanced: boolean;
}

export interface TaxCode {
  id: number;
  code: string;
  description: string;
  /** Integer basis points (e.g., 1100 = 11.00%). */
  rate_bps: number;
  tax_collected_account_id: number | null;
  tax_paid_account_id: number | null;
}

export interface CreateTaxCodeRequest {
  code: string;
  description: string;
  rate_bps: number;
  tax_collected_account_id: number | null;
  tax_paid_account_id: number | null;
}

export interface UpdateTaxCodeRequest {
  id: number;
  code: string;
  description: string;
  rate_bps: number;
  tax_collected_account_id: number | null;
  tax_paid_account_id: number | null;
}

export interface LinkedAccount {
  id: number;
  category: LinkedAccountCategory;
  link_key: string;
  account_id: number | null;
}

export interface UpsertLinkedAccountRequest {
  category: LinkedAccountCategory;
  link_key: string;
  account_id: number | null;
}

export const CLASSIFICATIONS: {
  key: AccountClassification;
  label: string;
  shortLabel: string;
  prefix: string;
  subTypes: string[];
}[] = [
  {
    key: "Asset",
    label: "Asset",
    shortLabel: "Assets",
    prefix: "1",
    subTypes: ["Bank", "AccountsReceivable", "OtherCurrentAsset", "FixedAsset", "OtherAsset"],
  },
  {
    key: "Liability",
    label: "Liability",
    shortLabel: "Liabilities",
    prefix: "2",
    subTypes: ["CreditCard", "AccountsPayable", "OtherCurrentLiability", "LongTermLiability", "OtherLiability"],
  },
  {
    key: "Equity",
    label: "Equity",
    shortLabel: "Equity",
    prefix: "3",
    subTypes: ["Equity"],
  },
  {
    key: "Income",
    label: "Income",
    shortLabel: "Income",
    prefix: "4",
    subTypes: ["Income"],
  },
  {
    key: "CostOfSales",
    label: "Cost of Sales",
    shortLabel: "Cost of Sales",
    prefix: "5",
    subTypes: ["CostOfSales"],
  },
  {
    key: "Expense",
    label: "Expense",
    shortLabel: "Expenses",
    prefix: "6",
    subTypes: ["Expense"],
  },
  {
    key: "OtherIncome",
    label: "Other Income",
    shortLabel: "Other Income",
    prefix: "8",
    subTypes: ["OtherIncome"],
  },
  {
    key: "OtherExpense",
    label: "Other Expense",
    shortLabel: "Other Expense",
    prefix: "9",
    subTypes: ["OtherExpense"],
  },
];

export const MONTHS: { value: number; label: string; short: string }[] = [
  { value: 1, label: "January", short: "Jan" },
  { value: 2, label: "February", short: "Feb" },
  { value: 3, label: "March", short: "Mar" },
  { value: 4, label: "April", short: "Apr" },
  { value: 5, label: "May", short: "May" },
  { value: 6, label: "June", short: "Jun" },
  { value: 7, label: "July", short: "Jul" },
  { value: 8, label: "August", short: "Aug" },
  { value: 9, label: "September", short: "Sep" },
  { value: 10, label: "October", short: "Oct" },
  { value: 11, label: "November", short: "Nov" },
  { value: 12, label: "December", short: "Dec" },
];

// ============================================================================
// Stage 2: Card File, General Journal, Banking & Reconciliation
// ============================================================================

export type CardType = "Customer" | "Supplier" | "Employee" | "Personal";

export const CARD_TYPES: CardType[] = ["Customer", "Supplier", "Employee", "Personal"];

export interface Card {
  id: number;
  card_code: string;
  card_type: CardType;
  name: string;
  phone: string;
  email: string;
  address: string;
  npwp: string;
  credit_limit: number;
  payment_terms_days: number;
  is_active: boolean;
  created_at: string;
}

export interface CreateCardRequest {
  card_code: string;
  card_type: CardType;
  name: string;
  phone: string;
  email: string;
  address: string;
  npwp: string;
  credit_limit: number;
  payment_terms_days: number;
  is_active?: boolean;
}

export interface UpdateCardRequest {
  id: number;
  card_code: string;
  card_type: CardType;
  name: string;
  phone: string;
  email: string;
  address: string;
  npwp: string;
  credit_limit: number;
  payment_terms_days: number;
  is_active: boolean;
}

export interface CardTransactionSummary {
  id: number;
  journal_no: string;
  date: string;
  reference_no: string;
  memo: string;
  source_module: string;
  status: "Posted" | "Void";
  total_amount: number;
}

export interface JournalEntry {
  id: number;
  journal_no: string;
  date: string;
  reference_no: string;
  memo: string;
  source_module: string;
  card_id: number | null;
  status: "Posted" | "Void";
  is_posted: boolean;
  created_at: string;
}

export interface JournalLineInput {
  account_id: number;
  debit: number;
  credit: number;
  tax_code_id: number | null;
  line_memo: string;
  auto_split_tax?: boolean;
}

export interface RecordJournalEntryRequest {
  journal_no: string | null;
  date: string;
  reference_no: string;
  memo: string;
  card_id: number | null;
  lines: JournalLineInput[];
}

export interface JournalFilter {
  start_date?: string;
  end_date?: string;
  source_module?: string;
  search?: string;
}

export interface JournalEntryListItem {
  id: number;
  journal_no: string;
  date: string;
  reference_no: string;
  memo: string;
  source_module: string;
  card_id: number | null;
  card_name: string | null;
  status: "Posted" | "Void";
  total_debit: number;
  total_credit: number;
  line_count: number;
  has_reconciled_lines: boolean;
  created_at: string;
}

export interface EnrichedJournalLine {
  id: number;
  journal_entry_id: number;
  account_id: number;
  account_code: string;
  account_name: string;
  debit: number;
  credit: number;
  tax_code_id: number | null;
  tax_code: string | null;
  line_memo: string;
  is_reconciled: boolean;
  reconciliation_id: number | null;
}

export interface JournalEntryDetail {
  entry: JournalEntryListItem;
  lines: EnrichedJournalLine[];
}

export interface BankingAllocationLine {
  account_id: number;
  amount: number;
  tax_code_id: number | null;
  line_memo: string;
}

export interface SpendMoneyRequest {
  pay_from_account_id: number;
  card_id: number | null;
  date: string;
  journal_no: string | null;
  reference_no: string;
  memo: string;
  tax_inclusive: boolean;
  lines: BankingAllocationLine[];
}

export interface ReceiveMoneyRequest {
  deposit_to_account_id: number;
  card_id: number | null;
  date: string;
  journal_no: string | null;
  reference_no: string;
  memo: string;
  tax_inclusive: boolean;
  lines: BankingAllocationLine[];
}

export interface TransferMoneyRequest {
  from_account_id: number;
  to_account_id: number;
  amount: number;
  date: string;
  journal_no: string | null;
  reference_no: string;
  memo: string;
}

export interface BankRegisterRow {
  line_id: number;
  journal_entry_id: number;
  journal_no: string;
  date: string;
  reference_no: string;
  card_name: string | null;
  memo: string;
  source_module: string;
  deposit: number;
  withdrawal: number;
  running_balance: number;
  is_reconciled: boolean;
}

export interface BankRegisterResponse {
  account_id: number;
  opening_balance_before_range: number;
  total_deposits: number;
  total_withdrawals: number;
  closing_balance: number;
  rows: BankRegisterRow[];
}

export interface BankReconciliation {
  id: number;
  account_id: number;
  statement_date: string;
  statement_balance: number;
  reconciled_at: string;
}

export interface UnreconciledLineItem {
  line_id: number;
  journal_entry_id: number;
  journal_no: string;
  date: string;
  reference_no: string;
  card_name: string | null;
  memo: string;
  deposit: number;
  withdrawal: number;
}

export interface ReconciliationWorkspace {
  account_id: number;
  last_reconciled_balance: number;
  last_reconciled_date: string | null;
  unreconciled_items: UnreconciledLineItem[];
  history: BankReconciliation[];
}

export interface CommitReconciliationRequest {
  account_id: number;
  statement_date: string;
  statement_balance: number;
  line_ids: number[];
}

export type AccountsSubTab = "list" | "opening-balances" | "record-journal" | "transaction-journal";
export type BankingSubTab = "spend" | "receive" | "transfer" | "register" | "reconcile";

// ============================================================================
// Stage 3: Inventory, Sales, Purchases & Payments
// ============================================================================

export type InventorySubTab = "items" | "adjust" | "opname";
export type SalesSubTab = "enter" | "receive-payments" | "register";
export type PurchasesSubTab = "enter" | "pay-bills" | "register";

export type SaleDocType = "Quote" | "Order" | "Invoice" | "CreditNote";
export type PurchaseDocType = "Quote" | "Order" | "Bill" | "DebitNote";
export type DocLayout = "Item" | "Service";

export interface Item {
  id: number;
  item_code: string;
  name: string;
  description: string;
  unit: string;
  is_bought: boolean;
  is_sold: boolean;
  is_inventoried: boolean;
  cost_of_sales_account_id: number | null;
  income_account_id: number | null;
  asset_account_id: number | null;
  standard_buy_price: number;
  standard_sell_price: number;
  tax_code_buy_id: number | null;
  tax_code_sell_id: number | null;
  quantity_on_hand: number;
  average_cost: number;
  total_value: number;
  min_stock_level: number;
  is_active: boolean;
}

export interface CreateItemRequest {
  item_code: string;
  name: string;
  description: string;
  unit: string;
  is_bought: boolean;
  is_sold: boolean;
  is_inventoried: boolean;
  cost_of_sales_account_id: number | null;
  income_account_id: number | null;
  asset_account_id: number | null;
  standard_buy_price: number;
  standard_sell_price: number;
  tax_code_buy_id: number | null;
  tax_code_sell_id: number | null;
  min_stock_level: number;
  is_active?: boolean;
}

export interface UpdateItemRequest {
  id: number;
  item_code: string;
  name: string;
  description: string;
  unit: string;
  is_bought: boolean;
  is_sold: boolean;
  is_inventoried: boolean;
  cost_of_sales_account_id: number | null;
  income_account_id: number | null;
  asset_account_id: number | null;
  standard_buy_price: number;
  standard_sell_price: number;
  tax_code_buy_id: number | null;
  tax_code_sell_id: number | null;
  min_stock_level: number;
  is_active: boolean;
}

export interface InventoryMovement {
  id: number;
  item_id: number;
  date: string;
  movement_type: "Purchase" | "Sale" | "PurchaseReturn" | "SaleReturn" | "Adjustment" | "StockOpname";
  reference_no: string;
  quantity_change: number;
  unit_cost: number;
  total_cost_change: number;
  balance_qty: number;
  balance_avg_cost: number;
  journal_entry_id: number | null;
  journal_no: string | null;
}

export interface InventoryAdjustmentLineInput {
  item_id: number;
  quantity_change: number;
  unit_cost: number | null;
  contra_account_id: number;
  line_memo: string;
}

export interface AdjustInventoryRequest {
  date: string;
  reference_no: string;
  memo: string;
  movement_type: "Adjustment" | "StockOpname";
  lines: InventoryAdjustmentLineInput[];
}

export interface Sale {
  id: number;
  invoice_no: string;
  card_id: number;
  card_name: string;
  card_code: string;
  doc_type: SaleDocType;
  layout: DocLayout;
  date: string;
  due_date: string;
  memo: string;
  is_tax_inclusive: boolean;
  subtotal: number;
  tax_total: number;
  total_amount: number;
  amount_paid: number;
  status: "Draft" | "Open" | "Paid" | "Closed" | "Void";
  journal_entry_id: number | null;
  journal_no: string | null;
  currency_code: string;
  exchange_rate_to_base: number;
  foreign_total_amount: number;
}

export interface SaleLine {
  id: number;
  sale_id: number;
  item_id: number | null;
  item_code: string | null;
  item_name: string | null;
  account_id: number | null;
  account_code: string | null;
  account_name: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  discount_bps: number;
  tax_code_id: number | null;
  tax_code: string | null;
  line_total: number;
  cogs_unit_cost: number;
}

export interface SaleDetail {
  sale: Sale;
  lines: SaleLine[];
}

export interface SaleLineInput {
  item_id: number | null;
  account_id: number | null;
  description: string;
  quantity: number;
  unit_price: number;
  discount_bps: number;
  tax_code_id: number | null;
}

export interface CreateSaleRequest {
  invoice_no: string | null;
  card_id: number;
  doc_type: SaleDocType;
  layout: DocLayout;
  date: string;
  due_date: string;
  memo: string;
  is_tax_inclusive: boolean;
  allow_negative_stock?: boolean;
  currency_code?: string;
  exchange_rate_to_base?: number;
  lines: SaleLineInput[];
}

export interface Purchase {
  id: number;
  bill_no: string;
  card_id: number;
  card_name: string;
  card_code: string;
  doc_type: PurchaseDocType;
  layout: DocLayout;
  date: string;
  due_date: string;
  memo: string;
  is_tax_inclusive: boolean;
  subtotal: number;
  tax_total: number;
  total_amount: number;
  amount_paid: number;
  status: "Draft" | "Open" | "Paid" | "Closed" | "Void";
  journal_entry_id: number | null;
  journal_no: string | null;
  currency_code: string;
  exchange_rate_to_base: number;
  foreign_total_amount: number;
}

export interface PurchaseLine {
  id: number;
  purchase_id: number;
  item_id: number | null;
  item_code: string | null;
  item_name: string | null;
  account_id: number | null;
  account_code: string | null;
  account_name: string | null;
  description: string;
  quantity: number;
  unit_cost: number;
  discount_bps: number;
  tax_code_id: number | null;
  tax_code: string | null;
  line_total: number;
}

export interface PurchaseDetail {
  purchase: Purchase;
  lines: PurchaseLine[];
}

export interface PurchaseLineInput {
  item_id: number | null;
  account_id: number | null;
  description: string;
  quantity: number;
  unit_cost: number;
  discount_bps: number;
  tax_code_id: number | null;
}

export interface CreatePurchaseRequest {
  bill_no: string | null;
  card_id: number;
  doc_type: PurchaseDocType;
  layout: DocLayout;
  date: string;
  due_date: string;
  memo: string;
  is_tax_inclusive: boolean;
  allow_negative_stock?: boolean;
  currency_code?: string;
  exchange_rate_to_base?: number;
  lines: PurchaseLineInput[];
}

export interface Payment {
  id: number;
  payment_no: string;
  payment_type: "CustomerReceipt" | "SupplierPayment";
  card_id: number;
  card_name: string;
  bank_account_id: number;
  bank_account_name: string;
  date: string;
  amount: number;
  memo: string;
  journal_entry_id: number | null;
}

export interface PaymentAllocationInput {
  target_id: number;
  amount_applied: number;
}

export interface RecordPaymentRequest {
  payment_no: string | null;
  card_id: number;
  bank_account_id: number;
  date: string;
  memo: string;
  allocations: PaymentAllocationInput[];
}

// ============================================================================
// Stage 4: Financial Reporting Engine, Export, Analytics & Data Auditor
// ============================================================================

export type ReportSubTab =
  | "analysis"
  | "profit-loss"
  | "balance-sheet"
  | "trial-balance"
  | "cash-flow"
  | "general-ledger"
  | "ar-aging"
  | "ap-aging"
  | "inventory-valuation";

export interface TrialBalanceRow {
  account_id: number;
  code: string;
  name: string;
  classification: string;
  opening_debit: number;
  opening_credit: number;
  period_debit: number;
  period_credit: number;
  ending_debit: number;
  ending_credit: number;
}

export interface TrialBalanceReport {
  start_date: string;
  end_date: string;
  rows: TrialBalanceRow[];
  total_opening_debit: number;
  total_opening_credit: number;
  total_period_debit: number;
  total_period_credit: number;
  total_ending_debit: number;
  total_ending_credit: number;
  is_balanced: boolean;
}

export interface FinancialStatementLine {
  account_id: number;
  code: string;
  name: string;
  classification: string;
  sub_type: string;
  amount: number;
  pct_of_revenue_bps: number;
}

export interface ProfitAndLossReport {
  start_date: string;
  end_date: string;
  income_lines: FinancialStatementLine[];
  total_income: number;
  cogs_lines: FinancialStatementLine[];
  total_cogs: number;
  gross_profit: number;
  gross_margin_bps: number;
  expense_lines: FinancialStatementLine[];
  total_expense: number;
  operating_profit: number;
  operating_margin_bps: number;
  other_income_lines: FinancialStatementLine[];
  total_other_income: number;
  other_expense_lines: FinancialStatementLine[];
  total_other_expense: number;
  net_profit: number;
  net_margin_bps: number;
}

export interface BalanceSheetReport {
  as_of_date: string;
  fiscal_year_start: string;
  asset_lines: FinancialStatementLine[];
  total_assets: number;
  liability_lines: FinancialStatementLine[];
  total_liabilities: number;
  equity_lines: FinancialStatementLine[];
  current_year_earnings: number;
  total_equity: number;
  total_liabilities_and_equity: number;
  is_balanced: boolean;
}

export interface CashFlowLine {
  label: string;
  account_code: string;
  amount: number;
}

export interface CashFlowReport {
  start_date: string;
  end_date: string;
  opening_cash_balance: number;
  operating_lines: CashFlowLine[];
  operating_total: number;
  investing_lines: CashFlowLine[];
  investing_total: number;
  financing_lines: CashFlowLine[];
  financing_total: number;
  net_cash_change: number;
  ending_cash_balance: number;
}

export interface GeneralLedgerLine {
  line_id: number;
  journal_entry_id: number;
  date: string;
  journal_no: string;
  reference_no: string;
  memo: string;
  card_name: string | null;
  source_module: string;
  debit: number;
  credit: number;
  running_balance: number;
}

export interface GeneralLedgerAccountSection {
  account_id: number;
  code: string;
  name: string;
  classification: string;
  opening_balance: number;
  total_debit: number;
  total_credit: number;
  ending_balance: number;
  lines: GeneralLedgerLine[];
}

export interface GeneralLedgerReport {
  start_date: string;
  end_date: string;
  accounts: GeneralLedgerAccountSection[];
}

export interface AgingCardRow {
  card_id: number;
  card_code: string;
  card_name: string;
  current: number;
  days_1_30: number;
  days_31_60: number;
  days_61_90: number;
  days_over_90: number;
  total_due: number;
  open_doc_count: number;
}

export interface AgingReport {
  kind: "AR" | "AP";
  as_of_date: string;
  rows: AgingCardRow[];
  total_current: number;
  total_1_30: number;
  total_31_60: number;
  total_61_90: number;
  total_over_90: number;
  grand_total: number;
}

export interface InventoryValuationRow {
  item_id: number;
  item_code: string;
  name: string;
  unit: string;
  asset_account_code: string;
  quantity_on_hand: number;
  average_cost: number;
  total_value: number;
}

export interface InventoryValuationReport {
  rows: InventoryValuationRow[];
  total_inventory_value: number;
  gl_inventory_balance: number;
  variance: number;
  is_reconciled: boolean;
}

export interface MonthlyTrendPoint {
  month: number;
  label: string;
  revenue: number;
  expense: number;
  net_profit: number;
  cash_inflow: number;
  cash_outflow: number;
  ending_cash: number;
}

export interface TopCustomerStat {
  card_id: number;
  card_code: string;
  name: string;
  total_sales: number;
  invoice_count: number;
}

export interface TopItemStat {
  item_id: number;
  item_code: string;
  name: string;
  unit: string;
  qty_sold: number;
  total_revenue: number;
}

export interface FinancialAnalytics {
  fiscal_year: number;
  monthly: MonthlyTrendPoint[];
  top_customers: TopCustomerStat[];
  top_items: TopItemStat[];
  gross_margin_bps: number;
  net_margin_bps: number;
  current_ratio_bps: number;
  total_ar: number;
  total_ap: number;
  total_revenue_ytd: number;
  net_profit_ytd: number;
}

export interface AuditCheck {
  id: string;
  title: string;
  status: "Pass" | "Warning" | "Error";
  summary: string;
  detail: string;
  expected_amount: number | null;
  actual_amount: number | null;
  variance: number | null;
}

export interface CompanyAuditReport {
  as_of_date: string;
  overall_status: "Pass" | "Warning" | "Error";
  pass_count: number;
  warning_count: number;
  error_count: number;
  checks: AuditCheck[];
}

export interface FindTransactionsQuery {
  search?: string;
  source_module?: string;
  account_id?: number | null;
  card_id?: number | null;
  start_date?: string;
  end_date?: string;
  exact_amount?: number | null;
}

export interface FoundTransactionRow {
  journal_entry_id: number;
  journal_no: string;
  date: string;
  reference_no: string;
  source_module: string;
  card_name: string | null;
  memo: string;
  status: "Posted" | "Void";
  total_amount: number;
}

export interface OverdueDocumentItem {
  id: number;
  doc_no: string;
  card_id: number;
  card_name: string;
  due_date: string;
  days_overdue: number;
  balance_due: number;
}

export interface LowStockAlertItem {
  item_id: number;
  item_code: string;
  name: string;
  unit: string;
  quantity_on_hand: number;
  min_stock_level: number;
}

export interface ToDoListSummary {
  overdue_invoices: OverdueDocumentItem[];
  overdue_bills: OverdueDocumentItem[];
  low_stock_items: LowStockAlertItem[];
}

export interface ExportCell {
  text?: string;
  money_minor?: number;
  number?: number;
}

export interface ExportRow {
  cells: ExportCell[];
  is_bold?: boolean;
  is_section?: boolean;
}

export interface ExportReportRequest {
  file_path: string;
  format: "xlsx" | "csv";
  company_name: string;
  npwp: string;
  report_title: string;
  period_label: string;
  currency_code: string;
  headers: string[];
  rows: ExportRow[];
}

// ============================================================================
// Stage 5: Security, RBAC, Audit Trail, Multi-Currency, Backup & Fiscal Closing
// ============================================================================

export type UserRole = "Admin" | "Accountant" | "Cashier" | "Viewer";

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface CreateUserRequest {
  username: string;
  full_name: string;
  password: string;
  role: UserRole;
  is_active?: boolean;
}

export interface UpdateUserRequest {
  id: number;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  new_password?: string | null;
}

export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}

export interface AuditLogEntry {
  id: number;
  user_id: number | null;
  username: string | null;
  full_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  created_at: string;
}

export interface AuditLogQuery {
  search?: string | null;
  action?: string | null;
  user_id?: number | null;
  limit?: number | null;
}

export interface Currency {
  id: number;
  code: string;
  name: string;
  symbol: string;
  exchange_rate_to_base: number;
  is_base: boolean;
  updated_at: string;
}

export interface UpsertCurrencyRequest {
  code: string;
  name: string;
  symbol: string;
  exchange_rate_to_base: number;
  is_base?: boolean;
}

export interface FiscalLock {
  id: number;
  lock_date: string;
  closed_by_user_id: number | null;
  closed_by_username: string | null;
  closing_journal_id: number | null;
  closing_journal_no: string | null;
  notes: string;
  created_at: string;
}

export interface SetLockDateRequest {
  lock_date: string;
  notes?: string | null;
}

export interface YearEndPreview {
  fiscal_year: number;
  start_date: string;
  closing_date: string;
  retained_earnings_account_code: string;
  retained_earnings_account_name: string;
  total_income: number;
  total_expenses: number;
  net_profit: number;
  accounts_to_close_count: number;
  current_lock_date: string | null;
}

export interface CloseFiscalYearRequest {
  closing_date: string;
  memo?: string | null;
}

export interface CloseFiscalYearResult {
  closing_journal_id: number;
  closing_journal_no: string;
  net_profit_transferred: number;
  new_fiscal_year: number;
  lock_date: string;
  closed_accounts_count: number;
}

export interface BackupResult {
  file_path: string;
  size_bytes: number;
  created_at: string;
}

export interface RestoreResult {
  restored_from: string;
  safety_backup_path: string | null;
  restored_at: string;
}

export interface DatabaseInfo {
  db_path: string;
  size_bytes: number;
}

export interface LocalBackupFile {
  file_name: string;
  file_path: string;
  size_bytes: number;
  modified_at: string;
}

export interface PlatformStorageInfo {
  platform: string;
  is_mobile: boolean;
  backup_dir: string;
  export_dir: string;
}
