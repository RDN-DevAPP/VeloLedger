use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Item {
    pub id: i64,
    pub item_code: String,
    pub name: String,
    pub description: String,
    pub unit: String,
    pub is_bought: bool,
    pub is_sold: bool,
    pub is_inventoried: bool,
    pub cost_of_sales_account_id: Option<i64>,
    pub income_account_id: Option<i64>,
    pub asset_account_id: Option<i64>,
    pub standard_buy_price: i64,
    pub standard_sell_price: i64,
    pub tax_code_buy_id: Option<i64>,
    pub tax_code_sell_id: Option<i64>,
    pub quantity_on_hand: f64,
    pub average_cost: i64,
    pub total_value: i64,
    pub min_stock_level: f64,
    pub is_active: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateItemRequest {
    pub item_code: String,
    pub name: String,
    pub description: String,
    pub unit: String,
    pub is_bought: bool,
    pub is_sold: bool,
    pub is_inventoried: bool,
    pub cost_of_sales_account_id: Option<i64>,
    pub income_account_id: Option<i64>,
    pub asset_account_id: Option<i64>,
    pub standard_buy_price: i64,
    pub standard_sell_price: i64,
    pub tax_code_buy_id: Option<i64>,
    pub tax_code_sell_id: Option<i64>,
    pub min_stock_level: f64,
    pub is_active: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateItemRequest {
    pub id: i64,
    pub item_code: String,
    pub name: String,
    pub description: String,
    pub unit: String,
    pub is_bought: bool,
    pub is_sold: bool,
    pub is_inventoried: bool,
    pub cost_of_sales_account_id: Option<i64>,
    pub income_account_id: Option<i64>,
    pub asset_account_id: Option<i64>,
    pub standard_buy_price: i64,
    pub standard_sell_price: i64,
    pub tax_code_buy_id: Option<i64>,
    pub tax_code_sell_id: Option<i64>,
    pub min_stock_level: f64,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InventoryMovement {
    pub id: i64,
    pub item_id: i64,
    pub date: String,
    pub movement_type: String,
    pub reference_no: String,
    pub quantity_change: f64,
    pub unit_cost: i64,
    pub total_cost_change: i64,
    pub balance_qty: f64,
    pub balance_avg_cost: i64,
    pub journal_entry_id: Option<i64>,
    pub journal_no: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InventoryAdjustmentLineInput {
    pub item_id: i64,
    /// Positive for surplus/stock-in, negative for shrinkage/stock-out.
    pub quantity_change: f64,
    /// Optional explicit unit cost in minor units (used for positive adjustments; defaults to item avg/buy price).
    pub unit_cost: Option<i64>,
    pub contra_account_id: i64,
    pub line_memo: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdjustInventoryRequest {
    pub date: String,
    pub reference_no: String,
    pub memo: String,
    /// Either "Adjustment" or "StockOpname"
    pub movement_type: String,
    pub lines: Vec<InventoryAdjustmentLineInput>,
}
