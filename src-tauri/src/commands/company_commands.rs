use crate::db::Database;
use crate::error::AppResult;
use crate::models::{Company, CreateCompanyRequest, UpdateCompanyRequest};
use crate::repositories::company_repo;
use crate::security::{log_audit, require_permission, Permission, SessionState};
use serde_json::json;
use tauri::State;

#[tauri::command]
pub fn get_active_company(db: State<'_, Database>) -> AppResult<Option<Company>> {
    let conn = db.lock()?;
    company_repo::get_active_company(&conn)
}

#[tauri::command]
pub fn create_company(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: CreateCompanyRequest,
) -> AppResult<Company> {
    let actor = require_permission(&session, Permission::AdminOnly)?;
    let mut conn = db.lock()?;
    let company = company_repo::create_company(&mut conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "CREATE_COMPANY",
        "Company",
        &company.id.to_string(),
        json!({ "name": company.name, "fiscal_year": company.fiscal_year }),
    );
    Ok(company)
}

#[tauri::command]
pub fn update_company(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: UpdateCompanyRequest,
) -> AppResult<Company> {
    let actor = require_permission(&session, Permission::AdminOnly)?;
    let conn = db.lock()?;
    let company = company_repo::update_company(&conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "UPDATE_COMPANY",
        "Company",
        &company.id.to_string(),
        json!({ "name": company.name, "fiscal_year": company.fiscal_year }),
    );
    Ok(company)
}
