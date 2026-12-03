use crate::db::Database;
use crate::error::AppResult;
use crate::models::{CreateTaxCodeRequest, TaxCode, UpdateTaxCodeRequest};
use crate::repositories::tax_code_repo;
use crate::security::{log_audit, require_permission, Permission, SessionState};
use serde_json::json;
use tauri::State;

#[tauri::command]
pub fn list_tax_codes(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<Vec<TaxCode>> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    tax_code_repo::list_tax_codes(&conn)
}

#[tauri::command]
pub fn create_tax_code(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: CreateTaxCodeRequest,
) -> AppResult<TaxCode> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let conn = db.lock()?;
    let tc = tax_code_repo::create_tax_code(&conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "CREATE_TAX_CODE",
        "TaxCode",
        &tc.code,
        json!({ "id": tc.id, "rate_bps": tc.rate_bps }),
    );
    Ok(tc)
}

#[tauri::command]
pub fn update_tax_code(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: UpdateTaxCodeRequest,
) -> AppResult<TaxCode> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let conn = db.lock()?;
    let tc = tax_code_repo::update_tax_code(&conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "UPDATE_TAX_CODE",
        "TaxCode",
        &tc.code,
        json!({ "id": tc.id, "rate_bps": tc.rate_bps }),
    );
    Ok(tc)
}

#[tauri::command]
pub fn delete_tax_code(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    id: i64,
) -> AppResult<()> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let conn = db.lock()?;
    tax_code_repo::delete_tax_code(&conn, id)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "DELETE_TAX_CODE",
        "TaxCode",
        &id.to_string(),
        json!({ "tax_code_id": id }),
    );
    Ok(())
}
