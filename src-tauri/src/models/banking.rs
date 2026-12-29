use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BankingAllocationLine {
    pub account_id: i64,
    /// Allocation amount in integer minor units (tax-exclusive or tax-inclusive depending on request flag).
    pub amount: i64,
    pub tax_code_id: Option<i64>,
    pub line_memo: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpendMoneyRequest {
    pub pay_from_account_id: i64,
    pub card_id: Option<i64>,
    pub date: String,
    pub journal_no: Option<String>,
    pub reference_no: String,
    pub memo: String,
    pub tax_inclusive: bool,
    pub lines: Vec<BankingAllocationLine>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReceiveMoneyRequest {
    pub deposit_to_account_id: i64,
    pub card_id: Option<i64>,
    pub date: String,
    pub journal_no: Option<String>,
    pub reference_no: String,
    pub memo: String,
    pub tax_inclusive: bool,
    pub lines: Vec<BankingAllocationLine>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferMoneyRequest {
    pub from_account_id: i64,
    pub to_account_id: i64,
    pub amount: i64,
    pub date: String,
    pub journal_no: Option<String>,
    pub reference_no: String,
    pub memo: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BankRegisterRow {
    pub line_id: i64,
    pub journal_entry_id: i64,
    pub journal_no: String,
    pub date: String,
    pub reference_no: String,
    pub card_name: Option<String>,
    pub memo: String,
    pub source_module: String,
    pub deposit: i64,
    pub withdrawal: i64,
    pub running_balance: i64,
    pub is_reconciled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BankRegisterResponse {
    pub account_id: i64,
    pub opening_balance_before_range: i64,
    pub total_deposits: i64,
    pub total_withdrawals: i64,
    pub closing_balance: i64,
    pub rows: Vec<BankRegisterRow>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BankReconciliation {
    pub id: i64,
    pub account_id: i64,
    pub statement_date: String,
    pub statement_balance: i64,
    pub reconciled_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnreconciledLineItem {
    pub line_id: i64,
    pub journal_entry_id: i64,
    pub journal_no: String,
    pub date: String,
    pub reference_no: String,
    pub card_name: Option<String>,
    pub memo: String,
    pub deposit: i64,
    pub withdrawal: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReconciliationWorkspace {
    pub account_id: i64,
    pub last_reconciled_balance: i64,
    pub last_reconciled_date: Option<String>,
    pub unreconciled_items: Vec<UnreconciledLineItem>,
    pub history: Vec<BankReconciliation>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CommitReconciliationRequest {
    pub account_id: i64,
    pub statement_date: String,
    pub statement_balance: i64,
    pub line_ids: Vec<i64>,
}
