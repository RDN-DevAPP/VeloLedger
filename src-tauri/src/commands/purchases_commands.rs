use crate::db::Database;
use crate::error::AppResult;
use crate::models::{CreatePurchaseRequest, Purchase, PurchaseDetail};
use crate::repositories::purchases_repo;
use crate::security::{log_audit, require_permission, Permission, SessionState};
use serde_json::json;
use tauri::State;

#[tauri::command]
pub fn get_next_purchase_no(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    doc_type: String,
    date: String,
) -> AppResult<String> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    purchases_repo::get_next_purchase_no(&conn, &doc_type, &date)
}

#[tauri::command]
pub fn list_purchases(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<Vec<Purchase>> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    purchases_repo::list_purchases(&conn)
}

#[tauri::command]
pub fn get_purchase_detail(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    id: i64,
) -> AppResult<PurchaseDetail> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    purchases_repo::get_purchase_detail(&conn, id)
}

#[tauri::command]
pub fn create_purchase(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: CreatePurchaseRequest,
) -> AppResult<PurchaseDetail> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let mut conn = db.lock()?;
    let detail = purchases_repo::create_purchase(&mut conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "CREATE_PURCHASE",
        &detail.purchase.doc_type,
        &detail.purchase.bill_no,
        json!({
            "id": detail.purchase.id,
            "total_amount": detail.purchase.total_amount,
            "currency_code": detail.purchase.currency_code
        }),
    );
    Ok(detail)
}

#[tauri::command]
pub fn convert_purchase_to_bill(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    purchase_id: i64,
) -> AppResult<PurchaseDetail> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let mut conn = db.lock()?;
    let detail = purchases_repo::convert_purchase_to_bill(&mut conn, purchase_id)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "CONVERT_PURCHASE_TO_BILL",
        "Bill",
        &detail.purchase.bill_no,
        json!({ "id": detail.purchase.id, "total_amount": detail.purchase.total_amount }),
    );
    Ok(detail)
}
