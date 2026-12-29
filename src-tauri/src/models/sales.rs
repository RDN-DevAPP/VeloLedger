use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Sale {
    pub id: i64,
    pub invoice_no: String,
    pub card_id: i64,
    pub card_name: String,
    pub card_code: String,
    pub doc_type: String,
    pub layout: String,
    pub date: String,
    pub due_date: String,
    pub memo: String,
    pub is_tax_inclusive: bool,
    pub subtotal: i64,
    pub tax_total: i64,
    pub total_amount: i64,
    pub amount_paid: i64,
    pub status: String,
    pub journal_entry_id: Option<i64>,
    pub journal_no: Option<String>,
    pub currency_code: String,
    pub exchange_rate_to_base: i64,
    pub foreign_total_amount: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaleLine {
    pub id: i64,
    pub sale_id: i64,
    pub item_id: Option<i64>,
    pub item_code: Option<String>,
    pub item_name: Option<String>,
    pub account_id: Option<i64>,
    pub account_code: Option<String>,
    pub account_name: Option<String>,
    pub description: String,
    pub quantity: f64,
    pub unit_price: i64,
    pub discount_bps: i64,
    pub tax_code_id: Option<i64>,
    pub tax_code: Option<String>,
    pub line_total: i64,
    pub cogs_unit_cost: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaleDetail {
    pub sale: Sale,
    pub lines: Vec<SaleLine>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaleLineInput {
    pub item_id: Option<i64>,
    pub account_id: Option<i64>,
    pub description: String,
    pub quantity: f64,
    pub unit_price: i64,
    pub discount_bps: i64,
    pub tax_code_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateSaleRequest {
    pub invoice_no: Option<String>,
    pub card_id: i64,
    /// "Quote", "Order", "Invoice", or "CreditNote"
    pub doc_type: String,
    /// "Item" or "Service"
    pub layout: String,
    pub date: String,
    pub due_date: String,
    pub memo: String,
    pub is_tax_inclusive: bool,
    #[serde(default)]
    pub allow_negative_stock: bool,
    #[serde(default)]
    pub currency_code: Option<String>,
    #[serde(default)]
    pub exchange_rate_to_base: Option<i64>,
    pub lines: Vec<SaleLineInput>,
}
