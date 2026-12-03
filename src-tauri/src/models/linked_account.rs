use serde::{Deserialize, Serialize};

pub const VALID_LINK_CATEGORIES: [&str; 3] = ["Accounts", "Sales", "Purchases"];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LinkedAccount {
    pub id: i64,
    pub category: String,
    pub link_key: String,
    pub account_id: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpsertLinkedAccountRequest {
    pub category: String,
    pub link_key: String,
    pub account_id: Option<i64>,
}
