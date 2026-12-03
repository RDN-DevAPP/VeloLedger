use crate::error::{AppError, AppResult};
use crate::models::{
    AuditLogEntry, AuditLogQuery, ChangePasswordRequest, CreateUserRequest, Currency, LoginRequest,
    UpdateUserRequest, UpsertCurrencyRequest, User,
};
use crate::security::{hash_password, verify_password};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};

const VALID_ROLES: &[&str] = &["Admin", "Accountant", "Cashier", "Viewer"];

fn validate_role(role: &str) -> AppResult<()> {
    if !VALID_ROLES.contains(&role) {
        return Err(AppError::Validation(format!(
            "Invalid role '{}'. Must be one of: Admin, Accountant, Cashier, Viewer.",
            role
        )));
    }
    Ok(())
}

fn map_user(row: &rusqlite::Row<'_>) -> rusqlite::Result<User> {
    Ok(User {
        id: row.get(0)?,
        username: row.get(1)?,
        full_name: row.get(2)?,
        role: row.get(3)?,
        is_active: row.get::<_, i64>(4)? != 0,
        must_change_password: row.get::<_, i64>(5)? != 0,
        last_login_at: row.get(6)?,
        created_at: row.get(7)?,
    })
}

pub fn authenticate_user(conn: &Connection, req: LoginRequest) -> AppResult<User> {
    let username = req.username.trim().to_lowercase();
    if username.is_empty() || req.password.is_empty() {
        return Err(AppError::Validation(
            "Username and password are required.".to_string(),
        ));
    }

    let row_opt: Option<(User, String)> = conn
        .query_row(
            "SELECT id, username, full_name, role, is_active, must_change_password, last_login_at, created_at, password_hash
             FROM users
             WHERE LOWER(username) = ?1",
            params![username],
            |r| Ok((map_user(r)?, r.get::<_, String>(8)?)),
        )
        .optional()?;

    let (mut user, password_hash) = row_opt
        .ok_or_else(|| AppError::Forbidden("Invalid username or password.".to_string()))?;

    if !user.is_active {
        return Err(AppError::Forbidden(
            "This user account has been deactivated.".to_string(),
        ));
    }

    if !verify_password(&req.password, &password_hash) {
        return Err(AppError::Forbidden(
            "Invalid username or password.".to_string(),
        ));
    }

    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE users SET last_login_at = ?1 WHERE id = ?2",
        params![now, user.id],
    )?;
    user.last_login_at = Some(now);
    Ok(user)
}

pub fn list_users(conn: &Connection) -> AppResult<Vec<User>> {
    let mut stmt = conn.prepare(
        "SELECT id, username, full_name, role, is_active, must_change_password, last_login_at, created_at
         FROM users
         ORDER BY id ASC",
    )?;
    let rows = stmt.query_map([], map_user)?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn get_user_by_id(conn: &Connection, id: i64) -> AppResult<User> {
    conn.query_row(
        "SELECT id, username, full_name, role, is_active, must_change_password, last_login_at, created_at
         FROM users WHERE id = ?1",
        params![id],
        map_user,
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("User #{} not found.", id)))
}

pub fn create_user(conn: &Connection, req: CreateUserRequest) -> AppResult<User> {
    let username = req.username.trim().to_lowercase();
    let full_name = req.full_name.trim().to_string();
    if username.len() < 3 {
        return Err(AppError::Validation(
            "Username must be at least 3 characters.".to_string(),
        ));
    }
    if full_name.is_empty() {
        return Err(AppError::Validation("Full name is required.".to_string()));
    }
    validate_role(&req.role)?;

    let dup: i64 = conn.query_row(
        "SELECT COUNT(*) FROM users WHERE LOWER(username) = ?1",
        params![username],
        |r| r.get(0),
    )?;
    if dup > 0 {
        return Err(AppError::Conflict(format!(
            "Username '{}' is already taken.",
            username
        )));
    }

    let hash = hash_password(&req.password)?;
    let is_active = if req.is_active.unwrap_or(true) { 1 } else { 0 };
    let now = Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO users (username, full_name, password_hash, role, is_active, must_change_password, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)",
        params![username, full_name, hash, req.role, is_active, now],
    )?;
    let id = conn.last_insert_rowid();
    get_user_by_id(conn, id)
}

pub fn update_user(conn: &Connection, req: UpdateUserRequest) -> AppResult<User> {
    let existing = get_user_by_id(conn, req.id)?;
    validate_role(&req.role)?;
    let full_name = req.full_name.trim().to_string();
    if full_name.is_empty() {
        return Err(AppError::Validation("Full name is required.".to_string()));
    }

    // Prevent disabling or demoting the last active Admin
    if existing.role == "Admin" && (!req.is_active || req.role != "Admin") {
        let other_admins: i64 = conn.query_row(
            "SELECT COUNT(*) FROM users WHERE role = 'Admin' AND is_active = 1 AND id != ?1",
            params![req.id],
            |r| r.get(0),
        )?;
        if other_admins == 0 {
            return Err(AppError::Forbidden(
                "Cannot demote or deactivate the last active Administrator.".to_string(),
            ));
        }
    }

    let is_active = if req.is_active { 1 } else { 0 };
    if let Some(new_pw) = req.new_password.as_deref().map(str::trim) {
        if !new_pw.is_empty() {
            let hash = hash_password(new_pw)?;
            conn.execute(
                "UPDATE users SET full_name = ?1, role = ?2, is_active = ?3, password_hash = ?4, must_change_password = 0 WHERE id = ?5",
                params![full_name, req.role, is_active, hash, req.id],
            )?;
            return get_user_by_id(conn, req.id);
        }
    }

    conn.execute(
        "UPDATE users SET full_name = ?1, role = ?2, is_active = ?3 WHERE id = ?4",
        params![full_name, req.role, is_active, req.id],
    )?;
    get_user_by_id(conn, req.id)
}

pub fn change_own_password(
    conn: &Connection,
    user_id: i64,
    req: ChangePasswordRequest,
) -> AppResult<User> {
    let current_hash: String = conn
        .query_row(
            "SELECT password_hash FROM users WHERE id = ?1",
            params![user_id],
            |r| r.get(0),
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("User account not found.".to_string()))?;

    if !verify_password(&req.current_password, &current_hash) {
        return Err(AppError::Forbidden(
            "Current password is incorrect.".to_string(),
        ));
    }

    if req.new_password.len() < 6 {
        return Err(AppError::Validation(
            "New password must be at least 6 characters long.".to_string(),
        ));
    }

    let new_hash = hash_password(&req.new_password)?;
    conn.execute(
        "UPDATE users SET password_hash = ?1, must_change_password = 0 WHERE id = ?2",
        params![new_hash, user_id],
    )?;
    get_user_by_id(conn, user_id)
}

pub fn list_audit_logs(conn: &Connection, query: AuditLogQuery) -> AppResult<Vec<AuditLogEntry>> {
    let limit = query.limit.unwrap_or(200).clamp(1, 1000);
    let search_pattern = query
        .search
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| format!("%{}%", s.to_lowercase()));
    let action_filter = query
        .action
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());

    let mut stmt = conn.prepare(
        "SELECT al.id, al.user_id, u.username, u.full_name, al.action, al.entity_type, al.entity_id, al.details, al.created_at
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.user_id
         WHERE (?1 IS NULL OR al.action = ?1)
           AND (?2 IS NULL OR al.user_id = ?2)
           AND (?3 IS NULL OR
                LOWER(al.action) LIKE ?3 OR
                LOWER(al.entity_type) LIKE ?3 OR
                LOWER(al.entity_id) LIKE ?3 OR
                LOWER(al.details) LIKE ?3 OR
                LOWER(COALESCE(u.username, '')) LIKE ?3)
         ORDER BY al.id DESC
         LIMIT ?4",
    )?;
    let rows = stmt.query_map(
        params![action_filter, query.user_id, search_pattern, limit],
        |r| {
            Ok(AuditLogEntry {
                id: r.get(0)?,
                user_id: r.get(1)?,
                username: r.get(2)?,
                full_name: r.get(3)?,
                action: r.get(4)?,
                entity_type: r.get(5)?,
                entity_id: r.get(6)?,
                details: r.get(7)?,
                created_at: r.get(8)?,
            })
        },
    )?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn list_currencies(conn: &Connection) -> AppResult<Vec<Currency>> {
    let mut stmt = conn.prepare(
        "SELECT id, code, name, symbol, exchange_rate_to_base, is_base, updated_at
         FROM currencies
         ORDER BY is_base DESC, code ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(Currency {
            id: r.get(0)?,
            code: r.get(1)?,
            name: r.get(2)?,
            symbol: r.get(3)?,
            exchange_rate_to_base: r.get(4)?,
            is_base: r.get::<_, i64>(5)? != 0,
            updated_at: r.get(6)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn upsert_currency(conn: &Connection, req: UpsertCurrencyRequest) -> AppResult<Currency> {
    let code = req.code.trim().to_uppercase();
    let name = req.name.trim().to_string();
    let symbol = req.symbol.trim().to_string();

    if code.len() < 2 || code.len() > 6 {
        return Err(AppError::Validation(
            "Currency code must be 2–6 letters (e.g., IDR, USD, SGD).".to_string(),
        ));
    }
    if name.is_empty() || symbol.is_empty() {
        return Err(AppError::Validation(
            "Currency name and symbol are required.".to_string(),
        ));
    }
    if req.exchange_rate_to_base <= 0 {
        return Err(AppError::Validation(
            "Exchange rate must be greater than zero.".to_string(),
        ));
    }

    let now = Utc::now().to_rfc3339();
    let existing: Option<(i64, bool)> = conn
        .query_row(
            "SELECT id, is_base FROM currencies WHERE code = ?1",
            params![code],
            |r| Ok((r.get(0)?, r.get::<_, i64>(1)? != 0)),
        )
        .optional()?;

    let is_base = req.is_base.unwrap_or(existing.map(|(_, b)| b).unwrap_or(false));
    let rate = if is_base { 10_000 } else { req.exchange_rate_to_base };

    if is_base {
        conn.execute("UPDATE currencies SET is_base = 0 WHERE code != ?1", params![code])?;
    }

    if let Some((id, _)) = existing {
        conn.execute(
            "UPDATE currencies SET name = ?1, symbol = ?2, exchange_rate_to_base = ?3, is_base = ?4, updated_at = ?5 WHERE id = ?6",
            params![name, symbol, rate, if is_base { 1 } else { 0 }, now, id],
        )?;
    } else {
        conn.execute(
            "INSERT INTO currencies (code, name, symbol, exchange_rate_to_base, is_base, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![code, name, symbol, rate, if is_base { 1 } else { 0 }, now],
        )?;
    }

    conn.query_row(
        "SELECT id, code, name, symbol, exchange_rate_to_base, is_base, updated_at FROM currencies WHERE code = ?1",
        params![code],
        |r| {
            Ok(Currency {
                id: r.get(0)?,
                code: r.get(1)?,
                name: r.get(2)?,
                symbol: r.get(3)?,
                exchange_rate_to_base: r.get(4)?,
                is_base: r.get::<_, i64>(5)? != 0,
                updated_at: r.get(6)?,
            })
        },
    )
    .map_err(AppError::from)
}

pub fn delete_currency(conn: &Connection, id: i64) -> AppResult<()> {
    let cur: Option<(String, bool)> = conn
        .query_row(
            "SELECT code, is_base FROM currencies WHERE id = ?1",
            params![id],
            |r| Ok((r.get(0)?, r.get::<_, i64>(1)? != 0)),
        )
        .optional()?;
    let (code, is_base) =
        cur.ok_or_else(|| AppError::NotFound(format!("Currency #{} not found.", id)))?;
    if is_base {
        return Err(AppError::Forbidden(format!(
            "Cannot delete the base currency '{}'.",
            code
        )));
    }
    let used_sales: i64 = conn.query_row(
        "SELECT COUNT(*) FROM sales WHERE currency_code = ?1",
        params![code],
        |r| r.get(0),
    )?;
    let used_purchases: i64 = conn.query_row(
        "SELECT COUNT(*) FROM purchases WHERE currency_code = ?1",
        params![code],
        |r| r.get(0),
    )?;
    if used_sales > 0 || used_purchases > 0 {
        return Err(AppError::Conflict(format!(
            "Currency '{}' is used by existing invoices or bills and cannot be deleted.",
            code
        )));
    }
    conn.execute("DELETE FROM currencies WHERE id = ?1", params![id])?;
    Ok(())
}
