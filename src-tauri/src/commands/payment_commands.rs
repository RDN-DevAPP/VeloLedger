use crate::db::Database;
use crate::error::AppResult;
use crate::models::{Payment, RecordPaymentRequest};
use crate::repositories::payment_repo;
use crate::security::{log_audit, require_permission, Permission, SessionState};
use serde_json::json;
use tauri::State;

#[tauri::command]
pub fn get_next_payment_no(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    payment_type: String,
    date: String,
) -> AppResult<String> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    payment_repo::get_next_payment_no(&conn, &payment_type, &date)
}

#[tauri::command]
pub fn list_payments(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    payment_type: Option<String>,
) -> AppResult<Vec<Payment>> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    payment_repo::list_payments(&conn, payment_type.as_deref())
}

#[tauri::command]
pub fn record_customer_payment(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: RecordPaymentRequest,
) -> AppResult<Payment> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let mut conn = db.lock()?;
    let payment = payment_repo::record_customer_payment(&mut conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "RECORD_CUSTOMER_PAYMENT",
        "Payment",
        &payment.payment_no,
        json!({ "id": payment.id, "amount": payment.amount }),
    );
    Ok(payment)
}

#[tauri::command]
pub fn record_supplier_payment(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: RecordPaymentRequest,
) -> AppResult<Payment> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let mut conn = db.lock()?;
    let payment = payment_repo::record_supplier_payment(&mut conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "RECORD_SUPPLIER_PAYMENT",
        "Payment",
        &payment.payment_no,
        json!({ "id": payment.id, "amount": payment.amount }),
    );
    Ok(payment)
}
