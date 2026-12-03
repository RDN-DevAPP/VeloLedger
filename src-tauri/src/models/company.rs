use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Company {
    pub id: i64,
    pub name: String,
    pub address: String,
    pub phone: String,
    pub email: String,
    pub npwp: String,
    pub currency_code: String,
    pub fiscal_year: i32,
    pub last_month_of_fiscal_year: i32,
    pub conversion_month: i32,
    pub accounting_periods: i32,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateCompanyRequest {
    pub name: String,
    pub address: String,
    pub phone: String,
    pub email: String,
    pub npwp: String,
    pub currency_code: String,
    pub fiscal_year: i32,
    pub last_month_of_fiscal_year: i32,
    pub conversion_month: i32,
    pub accounting_periods: i32,
    pub coa_template: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateCompanyRequest {
    pub id: i64,
    pub name: String,
    pub address: String,
    pub phone: String,
    pub email: String,
    pub npwp: String,
    pub currency_code: String,
    pub fiscal_year: i32,
    pub last_month_of_fiscal_year: i32,
    pub conversion_month: i32,
    pub accounting_periods: i32,
}
