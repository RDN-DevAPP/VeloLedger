use crate::db::Database;
use crate::error::AppResult;
use crate::models::{
    BankReconciliation, BankRegisterResponse, CommitReconciliationRequest, JournalEntry,
    ReceiveMoneyRequest, ReconciliationWorkspace, SpendMoneyRequest, TransferMoneyRequest,
};
use crate::repositories::banking_repo;
use crate::security::{log_audit, require_permission, Permission, SessionState};
use serde_json::json;
use tauri::State;

#[tauri::command]
pub fn record_spend_money(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: SpendMoneyRequest,
) -> AppResult<JournalEntry> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let mut conn = db.lock()?;
    let entry = banking_repo::record_spend_money(&mut conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "SPEND_MONEY",
        "JournalEntry",
        &entry.journal_no,
        json!({ "id": entry.id, "date": entry.date }),
    );
    Ok(entry)
}

#[tauri::command]
pub fn record_receive_money(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: ReceiveMoneyRequest,
) -> AppResult<JournalEntry> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let mut conn = db.lock()?;
    let entry = banking_repo::record_receive_money(&mut conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "RECEIVE_MONEY",
        "JournalEntry",
        &entry.journal_no,
        json!({ "id": entry.id, "date": entry.date }),
    );
    Ok(entry)
}

#[tauri::command]
pub fn record_transfer_money(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: TransferMoneyRequest,
) -> AppResult<JournalEntry> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let mut conn = db.lock()?;
    let entry = banking_repo::record_transfer_money(&mut conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "TRANSFER_MONEY",
        "JournalEntry",
        &entry.journal_no,
        json!({ "id": entry.id, "date": entry.date }),
    );
    Ok(entry)
}

#[tauri::command]
pub fn get_bank_register(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    account_id: i64,
    start_date: Option<String>,
    end_date: Option<String>,
) -> AppResult<BankRegisterResponse> {
    require_permission(&session, Permission::ViewFinancialReports)?;
    let conn = db.lock()?;
    banking_repo::get_bank_register(&conn, account_id, start_date, end_date)
}

#[tauri::command]
pub fn get_reconciliation_workspace(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    account_id: i64,
    statement_date: String,
) -> AppResult<ReconciliationWorkspace> {
    require_permission(&session, Permission::ViewFinancialReports)?;
    let conn = db.lock()?;
    banking_repo::get_reconciliation_workspace(&conn, account_id, &statement_date)
}

#[tauri::command]
pub fn commit_bank_reconciliation(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: CommitReconciliationRequest,
) -> AppResult<BankReconciliation> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let mut conn = db.lock()?;
    let rec = banking_repo::commit_bank_reconciliation(&mut conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "BANK_RECONCILIATION",
        "BankReconciliation",
        &rec.id.to_string(),
        json!({ "account_id": rec.account_id, "statement_date": rec.statement_date, "statement_balance": rec.statement_balance }),
    );
    Ok(rec)
}
