use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Payment {
    pub id: i64,
    pub payment_no: String,
    pub payment_type: String,
    pub card_id: i64,
    pub card_name: String,
    pub bank_account_id: i64,
    pub bank_account_name: String,
    pub date: String,
    pub amount: i64,
    pub memo: String,
    pub journal_entry_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaymentAllocationInput {
    pub target_id: i64,
    pub amount_applied: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecordPaymentRequest {
    pub payment_no: Option<String>,
    pub card_id: i64,
    pub bank_account_id: i64,
    pub date: String,
    pub memo: String,
    pub allocations: Vec<PaymentAllocationInput>,
}
