use crate::db::Database;
use crate::error::AppResult;
use crate::models::{CreateSaleRequest, Sale, SaleDetail};
use crate::repositories::sales_repo;
use crate::security::{log_audit, require_permission, Permission, SessionState};
use serde_json::json;
use tauri::State;

#[tauri::command]
pub fn get_next_sale_no(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    doc_type: String,
    date: String,
) -> AppResult<String> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    sales_repo::get_next_sale_no(&conn, &doc_type, &date)
}

#[tauri::command]
pub fn list_sales(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<Vec<Sale>> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    sales_repo::list_sales(&conn)
}

#[tauri::command]
pub fn get_sale_detail(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    id: i64,
) -> AppResult<SaleDetail> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    sales_repo::get_sale_detail(&conn, id)
}

#[tauri::command]
pub fn create_sale(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: CreateSaleRequest,
) -> AppResult<SaleDetail> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let mut conn = db.lock()?;
    let detail = sales_repo::create_sale(&mut conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "CREATE_SALE",
        &detail.sale.doc_type,
        &detail.sale.invoice_no,
        json!({
            "id": detail.sale.id,
            "total_amount": detail.sale.total_amount,
            "currency_code": detail.sale.currency_code
        }),
    );
    Ok(detail)
}

#[tauri::command]
pub fn convert_sale_to_invoice(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    sale_id: i64,
    allow_negative_stock: Option<bool>,
) -> AppResult<SaleDetail> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let mut conn = db.lock()?;
    let detail = sales_repo::convert_sale_to_invoice(
        &mut conn,
        sale_id,
        allow_negative_stock.unwrap_or(false),
    )?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "CONVERT_SALE_TO_INVOICE",
        "Invoice",
        &detail.sale.invoice_no,
        json!({ "id": detail.sale.id, "total_amount": detail.sale.total_amount }),
    );
    Ok(detail)
}
