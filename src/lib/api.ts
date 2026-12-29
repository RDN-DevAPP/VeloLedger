import { invoke } from "@tauri-apps/api/core";
import type {
  AdminServerStatus,
  ClientPairResult,
  GeneratePairingTokenRequest,
  OutboxSummary,
  PairWithServerRequest,
  PairedDeviceInfo,
  PairingTokenResult,
  SyncCycleResult,
  SyncStatus,
  SyncWorkerStatusEvent,
} from "../types/sync";
import type {
  Account,
  AdjustInventoryRequest,
  AgingReport,
  AuditLogEntry,
  AuditLogQuery,
  BackupResult,
  BalanceSheetReport,
  BankReconciliation,
  BankRegisterResponse,
  Card,
  CardTransactionSummary,
  CardType,
  CashFlowReport,
  ChangePasswordRequest,
  CloseFiscalYearRequest,
  CloseFiscalYearResult,
  CommitReconciliationRequest,
  Company,
  CompanyAuditReport,
  CreateAccountRequest,
  CreateCardRequest,
  CreateCompanyRequest,
  CreateItemRequest,
  CreatePurchaseRequest,
  CreateSaleRequest,
  CreateTaxCodeRequest,
  CreateUserRequest,
  Currency,
  DatabaseInfo,
  ExportReportRequest,
  FinancialAnalytics,
  FindTransactionsQuery,
  FiscalLock,
  FoundTransactionRow,
  GeneralLedgerReport,
  InventoryMovement,
  InventoryValuationReport,
  Item,
  JournalEntry,
  JournalEntryDetail,
  JournalEntryListItem,
  JournalFilter,
  LinkedAccount,
  LocalBackupFile,
  LoginRequest,
  OpeningBalanceItem,
  OpeningBalanceSummary,
  Payment,
  PlatformStorageInfo,
  ProfitAndLossReport,
  Purchase,
  PurchaseDetail,
  PurchaseDocType,
  ReceiveMoneyRequest,
  ReconciliationWorkspace,
  RecordJournalEntryRequest,
  RecordPaymentRequest,
  RestoreResult,
  Sale,
  SaleDetail,
  SaleDocType,
  SetLockDateRequest,
  SpendMoneyRequest,
  TaxCode,
  ToDoListSummary,
  TransferMoneyRequest,
  TrialBalanceReport,
  UpdateAccountRequest,
  UpdateCardRequest,
  UpdateCompanyRequest,
  UpdateItemRequest,
  UpdateTaxCodeRequest,
  UpdateUserRequest,
  UpsertCurrencyRequest,
  UpsertLinkedAccountRequest,
  User,
  YearEndPreview,
} from "../types/accounting";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function extractErrorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    const obj = err as Record<string, unknown>;
    if (typeof obj.message === "string") return obj.message;
  }
  return "An unexpected error occurred.";
}

async function callBackend<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauriRuntime()) {
    throw new Error(
      `Tauri desktop runtime is required to invoke '${command}'. Please run VeloLedger via 'npm run tauri dev'.`
    );
  }
  return invoke<T>(command, args);
}

export const api = {
  // Stage 1 — Company
  getActiveCompany: () => callBackend<Company | null>("get_active_company"),
  createCompany: (request: CreateCompanyRequest) =>
    callBackend<Company>("create_company", { request }),
  updateCompany: (request: UpdateCompanyRequest) =>
    callBackend<Company>("update_company", { request }),

  // Stage 1 — Accounts
  listAccounts: () => callBackend<Account[]>("list_accounts"),
  createAccount: (request: CreateAccountRequest) =>
    callBackend<Account>("create_account", { request }),
  updateAccount: (request: UpdateAccountRequest) =>
    callBackend<Account>("update_account", { request }),
  setAccountActive: (id: number, isActive: boolean) =>
    callBackend<Account>("set_account_active", { id, isActive }),
  deleteAccount: (id: number) => callBackend<void>("delete_account", { id }),
  getOpeningBalanceSummary: () =>
    callBackend<OpeningBalanceSummary>("get_opening_balance_summary"),
  saveOpeningBalances: (updates: OpeningBalanceItem[]) =>
    callBackend<OpeningBalanceSummary>("save_opening_balances", { updates }),

  // Stage 1 — Tax Codes
  listTaxCodes: () => callBackend<TaxCode[]>("list_tax_codes"),
  createTaxCode: (request: CreateTaxCodeRequest) =>
    callBackend<TaxCode>("create_tax_code", { request }),
  updateTaxCode: (request: UpdateTaxCodeRequest) =>
    callBackend<TaxCode>("update_tax_code", { request }),
  deleteTaxCode: (id: number) => callBackend<void>("delete_tax_code", { id }),

  // Stage 1 — Linked Accounts
  listLinkedAccounts: () => callBackend<LinkedAccount[]>("list_linked_accounts"),
  upsertLinkedAccount: (request: UpsertLinkedAccountRequest) =>
    callBackend<LinkedAccount>("upsert_linked_account", { request }),

  // Stage 2 — Card File
  listCards: () => callBackend<Card[]>("list_cards"),
  getNextCardCode: (cardType: CardType) =>
    callBackend<string>("get_next_card_code", { cardType }),
  createCard: (request: CreateCardRequest) =>
    callBackend<Card>("create_card", { request }),
  updateCard: (request: UpdateCardRequest) =>
    callBackend<Card>("update_card", { request }),
  setCardActive: (id: number, isActive: boolean) =>
    callBackend<Card>("set_card_active", { id, isActive }),
  deleteCard: (id: number) => callBackend<void>("delete_card", { id }),
  listCardTransactions: (cardId: number) =>
    callBackend<CardTransactionSummary[]>("list_card_transactions", { cardId }),

  // Stage 2 — General Journal & Transaction Journal
  getNextDocumentNo: (prefix: string, date: string) =>
    callBackend<string>("get_next_document_no", { prefix, date }),
  recordJournalEntry: (request: RecordJournalEntryRequest) =>
    callBackend<JournalEntry>("record_journal_entry", { request }),
  listJournalEntries: (filter?: JournalFilter) =>
    callBackend<JournalEntryListItem[]>("list_journal_entries", { filter: filter ?? null }),
  getJournalEntryDetail: (id: number) =>
    callBackend<JournalEntryDetail>("get_journal_entry_detail", { id }),
  voidJournalEntry: (id: number) =>
    callBackend<JournalEntry>("void_journal_entry", { id }),

  // Stage 2 — Banking & Reconciliation
  recordSpendMoney: (request: SpendMoneyRequest) =>
    callBackend<JournalEntry>("record_spend_money", { request }),
  recordReceiveMoney: (request: ReceiveMoneyRequest) =>
    callBackend<JournalEntry>("record_receive_money", { request }),
  recordTransferMoney: (request: TransferMoneyRequest) =>
    callBackend<JournalEntry>("record_transfer_money", { request }),
  getBankRegister: (accountId: number, startDate?: string, endDate?: string) =>
    callBackend<BankRegisterResponse>("get_bank_register", {
      accountId,
      startDate: startDate || null,
      endDate: endDate || null,
    }),
  getReconciliationWorkspace: (accountId: number, statementDate: string) =>
    callBackend<ReconciliationWorkspace>("get_reconciliation_workspace", {
      accountId,
      statementDate,
    }),
  commitBankReconciliation: (request: CommitReconciliationRequest) =>
    callBackend<BankReconciliation>("commit_bank_reconciliation", { request }),

  // Stage 3 — Inventory
  listItems: () => callBackend<Item[]>("list_items"),
  getNextItemCode: () => callBackend<string>("get_next_item_code"),
  createItem: (request: CreateItemRequest) =>
    callBackend<Item>("create_item", { request }),
  updateItem: (request: UpdateItemRequest) =>
    callBackend<Item>("update_item", { request }),
  setItemActive: (id: number, isActive: boolean) =>
    callBackend<Item>("set_item_active", { id, isActive }),
  deleteItem: (id: number) => callBackend<void>("delete_item", { id }),
  listItemMovements: (itemId: number) =>
    callBackend<InventoryMovement[]>("list_item_movements", { itemId }),
  adjustInventory: (request: AdjustInventoryRequest) =>
    callBackend<JournalEntry>("adjust_inventory", { request }),

  // Stage 3 — Sales
  getNextSaleNo: (docType: SaleDocType, date: string) =>
    callBackend<string>("get_next_sale_no", { docType, date }),
  listSales: () => callBackend<Sale[]>("list_sales"),
  getSaleDetail: (id: number) => callBackend<SaleDetail>("get_sale_detail", { id }),
  createSale: (request: CreateSaleRequest) =>
    callBackend<SaleDetail>("create_sale", { request }),
  convertSaleToInvoice: (saleId: number, allowNegativeStock = false) =>
    callBackend<SaleDetail>("convert_sale_to_invoice", { saleId, allowNegativeStock }),

  // Stage 3 — Purchases
  getNextPurchaseNo: (docType: PurchaseDocType, date: string) =>
    callBackend<string>("get_next_purchase_no", { docType, date }),
  listPurchases: () => callBackend<Purchase[]>("list_purchases"),
  getPurchaseDetail: (id: number) => callBackend<PurchaseDetail>("get_purchase_detail", { id }),
  createPurchase: (request: CreatePurchaseRequest) =>
    callBackend<PurchaseDetail>("create_purchase", { request }),
  convertPurchaseToBill: (purchaseId: number) =>
    callBackend<PurchaseDetail>("convert_purchase_to_bill", { purchaseId }),

  // Stage 3 — Payments
  getNextPaymentNo: (paymentType: "CustomerReceipt" | "SupplierPayment", date: string) =>
    callBackend<string>("get_next_payment_no", { paymentType, date }),
  listPayments: (paymentType?: "CustomerReceipt" | "SupplierPayment") =>
    callBackend<Payment[]>("list_payments", { paymentType: paymentType ?? null }),
  recordCustomerPayment: (request: RecordPaymentRequest) =>
    callBackend<Payment>("record_customer_payment", { request }),
  recordSupplierPayment: (request: RecordPaymentRequest) =>
    callBackend<Payment>("record_supplier_payment", { request }),

  // Stage 4 — Financial Reports, Analytics, Auditor, Find & Export
  getTrialBalance: (startDate: string, endDate: string) =>
    callBackend<TrialBalanceReport>("get_trial_balance", { startDate, endDate }),
  getProfitAndLoss: (startDate: string, endDate: string) =>
    callBackend<ProfitAndLossReport>("get_profit_and_loss", { startDate, endDate }),
  getBalanceSheet: (asOfDate: string) =>
    callBackend<BalanceSheetReport>("get_balance_sheet", { asOfDate }),
  getCashFlow: (startDate: string, endDate: string) =>
    callBackend<CashFlowReport>("get_cash_flow", { startDate, endDate }),
  getGeneralLedger: (accountId: number | null, startDate: string, endDate: string) =>
    callBackend<GeneralLedgerReport>("get_general_ledger", { accountId, startDate, endDate }),
  getArAging: (asOfDate: string) =>
    callBackend<AgingReport>("get_ar_aging", { asOfDate }),
  getApAging: (asOfDate: string) =>
    callBackend<AgingReport>("get_ap_aging", { asOfDate }),
  getInventoryValuation: () =>
    callBackend<InventoryValuationReport>("get_inventory_valuation"),
  getFinancialAnalytics: (fiscalYear: number) =>
    callBackend<FinancialAnalytics>("get_financial_analytics", { fiscalYear }),
  runCompanyDataAuditor: (asOfDate: string) =>
    callBackend<CompanyAuditReport>("run_company_data_auditor", { asOfDate }),
  findTransactions: (query: FindTransactionsQuery) =>
    callBackend<FoundTransactionRow[]>("find_transactions", { query }),
  getToDoList: (asOfDate: string) =>
    callBackend<ToDoListSummary>("get_todo_list", { asOfDate }),
  exportReportFile: (request: ExportReportRequest) =>
    callBackend<string>("export_report_file", { request }),

  // Stage 5 — Auth, RBAC, Audit Trail, Multi-Currency, Backup/Restore & Fiscal Closing
  getCurrentUser: () => callBackend<User | null>("get_current_user"),
  loginUser: (request: LoginRequest) => callBackend<User>("login_user", { request }),
  logoutUser: () => callBackend<void>("logout_user"),
  changeOwnPassword: (request: ChangePasswordRequest) =>
    callBackend<User>("change_own_password", { request }),
  listUsers: () => callBackend<User[]>("list_users"),
  createUser: (request: CreateUserRequest) => callBackend<User>("create_user", { request }),
  updateUser: (request: UpdateUserRequest) => callBackend<User>("update_user", { request }),
  listAuditLogs: (query?: AuditLogQuery) =>
    callBackend<AuditLogEntry[]>("list_audit_logs", { query: query ?? null }),
  listCurrencies: () => callBackend<Currency[]>("list_currencies"),
  upsertCurrency: (request: UpsertCurrencyRequest) =>
    callBackend<Currency>("upsert_currency", { request }),
  deleteCurrency: (id: number) => callBackend<void>("delete_currency", { id }),
  listFiscalLocks: () => callBackend<FiscalLock[]>("list_fiscal_locks"),
  setLockDate: (request: SetLockDateRequest) =>
    callBackend<FiscalLock>("set_lock_date", { request }),
  previewYearEndClosing: (closingDate?: string) =>
    callBackend<YearEndPreview>("preview_year_end_closing", { closingDate: closingDate ?? null }),
  closeFiscalYear: (request: CloseFiscalYearRequest) =>
    callBackend<CloseFiscalYearResult>("close_fiscal_year", { request }),
  getDatabaseInfo: () => callBackend<DatabaseInfo>("get_database_info"),
  getPlatformStorageInfo: () =>
    callBackend<PlatformStorageInfo>("get_platform_storage_info"),
  listLocalBackups: () => callBackend<LocalBackupFile[]>("list_local_backups"),
  backupDatabase: (destPath?: string | null) =>
    callBackend<BackupResult>("backup_database", { destPath: destPath ?? null }),
  restoreDatabase: (srcPath: string) =>
    callBackend<RestoreResult>("restore_database", { srcPath }),
  switchCompanyFile: (filePath: string) =>
    callBackend<DatabaseInfo>("switch_company_file", { filePath }),

  // Decentralized Hub-and-Spoke Sync (Stages 1-3)
  enableAdminServer: (port?: number | null, publicUrl?: string | null) =>
    callBackend<AdminServerStatus>("enable_admin_server", {
      port: port ?? null,
      publicUrl: publicUrl ?? null,
    }),
  stopAdminServer: () => callBackend<AdminServerStatus>("stop_admin_server"),
  getSyncStatus: () => callBackend<SyncStatus>("get_sync_status"),
  generatePairingToken: (request?: GeneratePairingTokenRequest | null) =>
    callBackend<PairingTokenResult>("generate_pairing_token", {
      request: request ?? null,
    }),
  listPairedDevices: () => callBackend<PairedDeviceInfo[]>("list_paired_devices"),
  revokePairedDevice: (deviceId: string) =>
    callBackend<void>("revoke_paired_device", { deviceId }),
  pairWithAdminServer: (request: PairWithServerRequest) =>
    callBackend<ClientPairResult>("pair_with_admin_server", { request }),
  syncInitialSnapshot: () => callBackend<number>("sync_initial_snapshot"),
  triggerSyncNow: () => callBackend<SyncCycleResult>("trigger_sync_now"),
  getOutboxSummary: () => callBackend<OutboxSummary>("get_outbox_summary"),
  retryRejectedOutboxItem: (eventUuid: string) =>
    callBackend<void>("retry_rejected_outbox_item", { eventUuid }),
  discardRejectedOutboxItem: (eventUuid: string) =>
    callBackend<void>("discard_rejected_outbox_item", { eventUuid }),
  getSyncWorkerStatus: () =>
    callBackend<SyncWorkerStatusEvent>("get_sync_worker_status"),
};
