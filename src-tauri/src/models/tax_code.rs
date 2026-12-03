use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaxCode {
    pub id: i64,
    pub code: String,
    pub description: String,
    /// Basis points (e.g. 1100 = 11.00%). Stored as integer to avoid float precision errors.
    pub rate_bps: i64,
    pub tax_collected_account_id: Option<i64>,
    pub tax_paid_account_id: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateTaxCodeRequest {
    pub code: String,
    pub description: String,
    pub rate_bps: i64,
    pub tax_collected_account_id: Option<i64>,
    pub tax_paid_account_id: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateTaxCodeRequest {
    pub id: i64,
    pub code: String,
    pub description: String,
    pub rate_bps: i64,
    pub tax_collected_account_id: Option<i64>,
    pub tax_paid_account_id: Option<i64>,
}
