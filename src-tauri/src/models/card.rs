use serde::{Deserialize, Serialize};

pub const VALID_CARD_TYPES: [&str; 4] = ["Customer", "Supplier", "Employee", "Personal"];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Card {
    pub id: i64,
    pub card_code: String,
    pub card_type: String,
    pub name: String,
    pub phone: String,
    pub email: String,
    pub address: String,
    pub npwp: String,
    /// Monetary credit limit in integer minor units (e.g. Rp 10.000,00 = 1_000_000).
    pub credit_limit: i64,
    pub payment_terms_days: i32,
    pub is_active: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateCardRequest {
    pub card_code: String,
    pub card_type: String,
    pub name: String,
    pub phone: String,
    pub email: String,
    pub address: String,
    pub npwp: String,
    pub credit_limit: i64,
    pub payment_terms_days: i32,
    pub is_active: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateCardRequest {
    pub id: i64,
    pub card_code: String,
    pub card_type: String,
    pub name: String,
    pub phone: String,
    pub email: String,
    pub address: String,
    pub npwp: String,
    pub credit_limit: i64,
    pub payment_terms_days: i32,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CardTransactionSummary {
    pub id: i64,
    pub journal_no: String,
    pub date: String,
    pub reference_no: String,
    pub memo: String,
    pub source_module: String,
    pub status: String,
    pub total_amount: i64,
}
