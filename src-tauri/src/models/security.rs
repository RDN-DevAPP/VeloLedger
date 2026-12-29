use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: i64,
    pub username: String,
    pub full_name: String,
    pub role: String,
    pub is_active: bool,
    pub must_change_password: bool,
    pub last_login_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateUserRequest {
    pub username: String,
    pub full_name: String,
    pub password: String,
    pub role: String,
    pub is_active: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateUserRequest {
    pub id: i64,
    pub full_name: String,
    pub role: String,
    pub is_active: bool,
    pub new_password: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ChangePasswordRequest {
    pub current_password: String,
    pub new_password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditLogEntry {
    pub id: i64,
    pub user_id: Option<i64>,
    pub username: Option<String>,
    pub full_name: Option<String>,
    pub action: String,
    pub entity_type: String,
    pub entity_id: String,
    pub details: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AuditLogQuery {
    pub search: Option<String>,
    pub action: Option<String>,
    pub user_id: Option<i64>,
    pub limit: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Currency {
    pub id: i64,
    pub code: String,
    pub name: String,
    pub symbol: String,
    /// Scaled by 10,000 (4 decimal places), e.g. 160_000_000 = Rp 16.000,0000 per 1 unit.
    pub exchange_rate_to_base: i64,
    pub is_base: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpsertCurrencyRequest {
    pub code: String,
    pub name: String,
    pub symbol: String,
    pub exchange_rate_to_base: i64,
    pub is_base: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FiscalLock {
    pub id: i64,
    pub lock_date: String,
    pub closed_by_user_id: Option<i64>,
    pub closed_by_username: Option<String>,
    pub closing_journal_id: Option<i64>,
    pub closing_journal_no: Option<String>,
    pub notes: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SetLockDateRequest {
    pub lock_date: String,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct YearEndPreview {
    pub fiscal_year: i64,
    pub start_date: String,
    pub closing_date: String,
    pub retained_earnings_account_code: String,
    pub retained_earnings_account_name: String,
    pub total_income: i64,
    pub total_expenses: i64,
    pub net_profit: i64,
    pub accounts_to_close_count: usize,
    pub current_lock_date: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CloseFiscalYearRequest {
    pub closing_date: String,
    pub memo: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CloseFiscalYearResult {
    pub closing_journal_id: i64,
    pub closing_journal_no: String,
    pub net_profit_transferred: i64,
    pub new_fiscal_year: i64,
    pub lock_date: String,
    pub closed_accounts_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupResult {
    pub file_path: String,
    pub size_bytes: u64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RestoreResult {
    pub restored_from: String,
    pub safety_backup_path: Option<String>,
    pub restored_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DatabaseInfo {
    pub db_path: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalBackupFile {
    pub file_name: String,
    pub file_path: String,
    pub size_bytes: u64,
    pub modified_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlatformStorageInfo {
    pub platform: String,
    pub is_mobile: bool,
    pub backup_dir: String,
    pub export_dir: String,
}
