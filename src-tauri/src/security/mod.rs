use crate::error::{AppError, AppResult};
use crate::models::User;
use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use chrono::Utc;
use rusqlite::{params, Connection};
use std::sync::Mutex;

pub const DEFAULT_ADMIN_USERNAME: &str = "admin";
pub const DEFAULT_ADMIN_PASSWORD: &str = "admin123";

/// In-memory authenticated session for the active desktop user.
pub struct SessionState {
    current_user: Mutex<Option<User>>,
}

impl SessionState {
    pub fn new() -> Self {
        Self {
            current_user: Mutex::new(None),
        }
    }

    pub fn set_user(&self, user: Option<User>) -> AppResult<()> {
        let mut guard = self
            .current_user
            .lock()
            .map_err(|_| AppError::Internal("Session mutex poisoned".to_string()))?;
        *guard = user;
        Ok(())
    }

    pub fn get_user(&self) -> AppResult<Option<User>> {
        let guard = self
            .current_user
            .lock()
            .map_err(|_| AppError::Internal("Session mutex poisoned".to_string()))?;
        Ok(guard.clone())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Permission {
    /// Read any standard ledger, master list, or register
    ReadBasic,
    /// Access financial reports, analytics, auditor, and exports
    ViewFinancialReports,
    /// Create/edit sales, purchases, inventory items, cards, payments (Cashier + Accountant + Admin)
    OperateSalesPurchases,
    /// Manage CoA, Opening Balances, General Journal, Banking, Reconciliation, Tax/Linked/Currencies (Accountant + Admin)
    ManageAccounting,
    /// Manage users, view audit logs, backup/restore DB, set lock date, close fiscal year (Admin only)
    AdminOnly,
}

pub fn role_has_permission(role: &str, perm: Permission) -> bool {
    match (role, perm) {
        ("Admin", _) => true,
        ("Accountant", Permission::AdminOnly) => false,
        ("Accountant", _) => true,
        ("Cashier", Permission::ReadBasic) => true,
        ("Cashier", Permission::OperateSalesPurchases) => true,
        ("Cashier", _) => false,
        ("Viewer", Permission::ReadBasic) => true,
        ("Viewer", Permission::ViewFinancialReports) => true,
        ("Viewer", _) => false,
        _ => false,
    }
}

/// Checks that a user is logged in and has the required RBAC permission.
pub fn require_permission(session: &SessionState, perm: Permission) -> AppResult<User> {
    let user = session.get_user()?.ok_or_else(|| {
        AppError::Forbidden("Authentication required. Please sign in to continue.".to_string())
    })?;
    if !user.is_active {
        return Err(AppError::Forbidden(
            "Your user account is inactive. Contact an administrator.".to_string(),
        ));
    }
    if !role_has_permission(&user.role, perm) {
        return Err(AppError::Forbidden(format!(
            "Access denied: role '{}' does not have permission for this action.",
            user.role
        )));
    }
    Ok(user)
}

/// Hashes a plaintext password using Argon2id with a random cryptographic salt.
pub fn hash_password(password: &str) -> AppResult<String> {
    if password.len() < 4 {
        return Err(AppError::Validation(
            "Password must be at least 4 characters long.".to_string(),
        ));
    }
    let mut salt_bytes = [0u8; 16];
    getrandom::fill(&mut salt_bytes)
        .map_err(|e| AppError::Internal(format!("OS RNG salt generation failed: {e}")))?;
    let salt = SaltString::encode_b64(&salt_bytes)
        .map_err(|e| AppError::Internal(format!("Salt encoding failed: {e}")))?;
    let argon2 = Argon2::default();
    argon2
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(format!("Password hashing failed: {e}")))
}

/// Verifies a plaintext password against a stored Argon2 PHC string.
pub fn verify_password(password: &str, hash: &str) -> bool {
    let parsed = match PasswordHash::new(hash) {
        Ok(h) => h,
        Err(_) => return false,
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

/// Ensures at least one default administrator account (`admin` / `admin123`) exists on startup or after restore.
pub fn ensure_default_admin(conn: &Connection) -> AppResult<()> {
    let user_count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0))?;
    if user_count == 0 {
        let hash = hash_password(DEFAULT_ADMIN_PASSWORD)?;
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO users (username, full_name, password_hash, role, is_active, must_change_password, created_at)
             VALUES (?1, ?2, ?3, 'Admin', 1, 1, ?4)",
            params![DEFAULT_ADMIN_USERNAME, "System Administrator", hash, now],
        )?;
    }
    Ok(())
}

/// Appends an immutable audit trail entry into `audit_logs`.
pub fn log_audit(
    conn: &Connection,
    user_id: Option<i64>,
    action: &str,
    entity_type: &str,
    entity_id: &str,
    details: serde_json::Value,
) -> AppResult<()> {
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            user_id,
            action,
            entity_type,
            entity_id,
            details.to_string(),
            now
        ],
    )?;
    Ok(())
}
