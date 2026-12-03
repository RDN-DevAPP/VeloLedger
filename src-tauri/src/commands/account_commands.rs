use crate::db::Database;
use crate::error::AppResult;
use crate::models::{
    Account, CreateAccountRequest, OpeningBalanceItem, OpeningBalanceSummary, UpdateAccountRequest,
};
use crate::repositories::account_repo;
use crate::security::{log_audit, require_permission, Permission, SessionState};
use serde_json::json;
use tauri::State;

#[tauri::command]
pub fn list_accounts(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<Vec<Account>> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    account_repo::list_accounts(&conn)
}

#[tauri::command]
pub fn create_account(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: CreateAccountRequest,
) -> AppResult<Account> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let conn = db.lock()?;
    let acc = account_repo::create_account(&conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "CREATE_ACCOUNT",
        "Account",
        &acc.code,
        json!({ "id": acc.id, "name": acc.name, "classification": acc.classification }),
    );
    Ok(acc)
}

#[tauri::command]
pub fn update_account(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: UpdateAccountRequest,
) -> AppResult<Account> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let conn = db.lock()?;
    let acc = account_repo::update_account(&conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "UPDATE_ACCOUNT",
        "Account",
        &acc.code,
        json!({ "id": acc.id, "name": acc.name }),
    );
    Ok(acc)
}

#[tauri::command]
pub fn set_account_active(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    id: i64,
    is_active: bool,
) -> AppResult<Account> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let conn = db.lock()?;
    let acc = account_repo::set_account_active(&conn, id, is_active)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "TOGGLE_ACCOUNT",
        "Account",
        &acc.code,
        json!({ "id": acc.id, "is_active": is_active }),
    );
    Ok(acc)
}

#[tauri::command]
pub fn delete_account(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    id: i64,
) -> AppResult<()> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let conn = db.lock()?;
    account_repo::delete_account(&conn, id)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "DELETE_ACCOUNT",
        "Account",
        &id.to_string(),
        json!({ "account_id": id }),
    );
    Ok(())
}

#[tauri::command]
pub fn get_opening_balance_summary(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<OpeningBalanceSummary> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    account_repo::get_opening_balance_summary(&conn)
}

#[tauri::command]
pub fn save_opening_balances(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    updates: Vec<OpeningBalanceItem>,
) -> AppResult<OpeningBalanceSummary> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let mut conn = db.lock()?;
    let count = updates.len();
    let summary = account_repo::save_opening_balances(&mut conn, updates)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "SAVE_OPENING_BALANCES",
        "Account",
        "opening_balances",
        json!({ "updated_accounts": count, "total_assets": summary.total_assets }),
    );
    Ok(summary)
}
