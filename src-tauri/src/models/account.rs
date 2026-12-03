use serde::{Deserialize, Serialize};

pub const VALID_ACCOUNT_TYPES: [&str; 2] = ["Header", "Detail"];

pub const VALID_CLASSIFICATIONS: [&str; 8] = [
    "Asset",
    "Liability",
    "Equity",
    "Income",
    "CostOfSales",
    "Expense",
    "OtherIncome",
    "OtherExpense",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Account {
    pub id: i64,
    pub code: String,
    pub name: String,
    pub account_type: String,
    pub classification: String,
    pub sub_type: String,
    pub parent_id: Option<i64>,
    /// Monetary amount in integer minor units (e.g. Rp 10.000,00 = 1_000_000). Never floating point.
    pub opening_balance: i64,
    /// Monetary amount in integer minor units. Never floating point.
    pub current_balance: i64,
    pub is_active: bool,
    pub is_locked: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateAccountRequest {
    pub code: String,
    pub name: String,
    pub account_type: String,
    pub classification: String,
    pub sub_type: String,
    pub parent_id: Option<i64>,
    pub opening_balance: i64,
    pub is_active: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateAccountRequest {
    pub id: i64,
    pub code: String,
    pub name: String,
    pub account_type: String,
    pub classification: String,
    pub sub_type: String,
    pub parent_id: Option<i64>,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OpeningBalanceItem {
    pub account_id: i64,
    /// Integer minor units (cents/sen).
    pub opening_balance: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OpeningBalanceSummary {
    pub total_assets: i64,
    pub total_liabilities: i64,
    pub total_equity: i64,
    pub total_pnl_net: i64,
    pub amount_left_to_allocate: i64,
    pub is_balanced: bool,
}
