use crate::db::Database;
use crate::error::AppResult;
use crate::models::{
    AuditLogEntry, AuditLogQuery, ChangePasswordRequest, CreateUserRequest, Currency, LoginRequest,
    UpdateUserRequest, UpsertCurrencyRequest, User,
};
use crate::repositories::security_repo;
use crate::security::{log_audit, require_permission, Permission, SessionState};
use serde_json::json;
use tauri::State;

#[tauri::command]
pub fn get_current_user(session: State<'_, SessionState>) -> AppResult<Option<User>> {
    session.get_user()
}

#[tauri::command]
pub fn login_user(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: LoginRequest,
) -> AppResult<User> {
    let conn = db.lock()?;
    let user = security_repo::authenticate_user(&conn, request)?;
    session.set_user(Some(user.clone()))?;
    let _ = log_audit(
        &conn,
        Some(user.id),
        "USER_LOGIN",
        "User",
        &user.id.to_string(),
        json!({ "username": user.username, "role": user.role }),
    );
    Ok(user)
}

#[tauri::command]
pub fn logout_user(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<()> {
    if let Some(user) = session.get_user()? {
        if let Ok(conn) = db.lock() {
            let _ = log_audit(
                &conn,
                Some(user.id),
                "USER_LOGOUT",
                "User",
                &user.id.to_string(),
                json!({ "username": user.username }),
            );
        }
    }
    session.set_user(None)?;
    Ok(())
}

#[tauri::command]
pub fn change_own_password(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: ChangePasswordRequest,
) -> AppResult<User> {
    let current = require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    let updated = security_repo::change_own_password(&conn, current.id, request)?;
    session.set_user(Some(updated.clone()))?;
    let _ = log_audit(
        &conn,
        Some(updated.id),
        "CHANGE_PASSWORD",
        "User",
        &updated.id.to_string(),
        json!({ "username": updated.username }),
    );
    Ok(updated)
}

#[tauri::command]
pub fn list_users(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<Vec<User>> {
    require_permission(&session, Permission::AdminOnly)?;
    let conn = db.lock()?;
    security_repo::list_users(&conn)
}

#[tauri::command]
pub fn create_user(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: CreateUserRequest,
) -> AppResult<User> {
    let actor = require_permission(&session, Permission::AdminOnly)?;
    let conn = db.lock()?;
    let created = security_repo::create_user(&conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "CREATE_USER",
        "User",
        &created.id.to_string(),
        json!({ "username": created.username, "role": created.role }),
    );
    Ok(created)
}

#[tauri::command]
pub fn update_user(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: UpdateUserRequest,
) -> AppResult<User> {
    let actor = require_permission(&session, Permission::AdminOnly)?;
    let conn = db.lock()?;
    let updated = security_repo::update_user(&conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "UPDATE_USER",
        "User",
        &updated.id.to_string(),
        json!({
            "username": updated.username,
            "role": updated.role,
            "is_active": updated.is_active
        }),
    );
    Ok(updated)
}

#[tauri::command]
pub fn list_audit_logs(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    query: Option<AuditLogQuery>,
) -> AppResult<Vec<AuditLogEntry>> {
    require_permission(&session, Permission::AdminOnly)?;
    let conn = db.lock()?;
    security_repo::list_audit_logs(
        &conn,
        query.unwrap_or(AuditLogQuery {
            search: None,
            action: None,
            user_id: None,
            limit: Some(200),
        }),
    )
}

#[tauri::command]
pub fn list_currencies(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<Vec<Currency>> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    security_repo::list_currencies(&conn)
}

#[tauri::command]
pub fn upsert_currency(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: UpsertCurrencyRequest,
) -> AppResult<Currency> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let conn = db.lock()?;
    let cur = security_repo::upsert_currency(&conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "UPSERT_CURRENCY",
        "Currency",
        &cur.code,
        json!({
            "code": cur.code,
            "exchange_rate_to_base": cur.exchange_rate_to_base,
            "is_base": cur.is_base
        }),
    );
    Ok(cur)
}

#[tauri::command]
pub fn delete_currency(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    id: i64,
) -> AppResult<()> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let conn = db.lock()?;
    security_repo::delete_currency(&conn, id)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "DELETE_CURRENCY",
        "Currency",
        &id.to_string(),
        json!({ "currency_id": id }),
    );
    Ok(())
}
