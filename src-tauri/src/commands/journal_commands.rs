use crate::db::Database;
use crate::error::AppResult;
use crate::models::{
    JournalEntry, JournalEntryDetail, JournalEntryListItem, JournalFilter,
    RecordJournalEntryRequest,
};
use crate::repositories::journal_repo;
use crate::security::{log_audit, require_permission, Permission, SessionState};
use serde_json::json;
use tauri::State;

#[tauri::command]
pub fn get_next_document_no(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    prefix: String,
    date: String,
) -> AppResult<String> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    journal_repo::get_next_document_no(&conn, &prefix, &date)
}

#[tauri::command]
pub fn record_journal_entry(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: RecordJournalEntryRequest,
) -> AppResult<JournalEntry> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let mut conn = db.lock()?;
    let entry = journal_repo::record_journal_entry(&mut conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "CREATE_JOURNAL",
        "JournalEntry",
        &entry.journal_no,
        json!({ "id": entry.id, "date": entry.date, "memo": entry.memo }),
    );
    Ok(entry)
}

#[tauri::command]
pub fn list_journal_entries(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    filter: Option<JournalFilter>,
) -> AppResult<Vec<JournalEntryListItem>> {
    require_permission(&session, Permission::ViewFinancialReports)?;
    let conn = db.lock()?;
    journal_repo::list_journal_entries(&conn, filter.unwrap_or_default())
}

#[tauri::command]
pub fn get_journal_entry_detail(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    id: i64,
) -> AppResult<JournalEntryDetail> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    journal_repo::get_journal_entry_detail(&conn, id)
}

#[tauri::command]
pub fn void_journal_entry(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    id: i64,
) -> AppResult<JournalEntry> {
    let actor = require_permission(&session, Permission::ManageAccounting)?;
    let mut conn = db.lock()?;
    let entry = journal_repo::void_journal_entry(&mut conn, id)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "VOID_JOURNAL",
        "JournalEntry",
        &entry.journal_no,
        json!({ "id": entry.id, "date": entry.date, "source_module": entry.source_module }),
    );
    Ok(entry)
}
