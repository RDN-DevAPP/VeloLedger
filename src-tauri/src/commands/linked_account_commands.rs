use crate::db::Database;
use crate::error::AppResult;
use crate::models::{LinkedAccount, UpsertLinkedAccountRequest};
use crate::repositories::linked_account_repo;
use crate::security::{log_audit, require_permission, Permission, SessionState};
use serde_json::json;
use tauri::State;

#[tauri::command]
pub fn list_linked_accounts(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<Vec<LinkedAccount>> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    linked_account_repo::list_linked_accounts(&conn)
}

#[tauri::command]
pub fn upsert_linked_account(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: UpsertLinkedAccountRequest,
) -> AppResult<LinkedAccount> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let conn = db.lock()?;
    let link = linked_account_repo::upsert_linked_account(&conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "UPSERT_LINKED_ACCOUNT",
        "LinkedAccount",
        &link.link_key,
        json!({ "category": link.category, "account_id": link.account_id }),
    );
    Ok(link)
}
