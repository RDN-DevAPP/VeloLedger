use crate::db::Database;
use crate::error::{AppError, AppResult};
use crate::models::{
    BackupResult, CloseFiscalYearRequest, CloseFiscalYearResult, DatabaseInfo, FiscalLock,
    RestoreResult, SetLockDateRequest, YearEndPreview,
};
use crate::repositories::fiscal_repo;
use crate::security::{
    ensure_default_admin, log_audit, require_permission, Permission, SessionState,
};
use chrono::Utc;
use serde_json::json;
use std::path::Path;
use tauri::State;

#[tauri::command]
pub fn list_fiscal_locks(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<Vec<FiscalLock>> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    fiscal_repo::list_fiscal_locks(&conn)
}

#[tauri::command]
pub fn set_lock_date(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: SetLockDateRequest,
) -> AppResult<FiscalLock> {
    let actor = require_permission(&session, Permission::AdminOnly)?;
    let conn = db.lock()?;
    let lock = fiscal_repo::set_lock_date(&conn, Some(actor.id), request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "SET_LOCK_DATE",
        "FiscalLock",
        &lock.id.to_string(),
        json!({ "lock_date": lock.lock_date, "notes": lock.notes }),
    );
    Ok(lock)
}

#[tauri::command]
pub fn preview_year_end_closing(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    closing_date: Option<String>,
) -> AppResult<YearEndPreview> {
    require_permission(&session, Permission::AdminOnly)?;
    let conn = db.lock()?;
    fiscal_repo::preview_year_end_closing(&conn, closing_date)
}

#[tauri::command]
pub fn close_fiscal_year(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: CloseFiscalYearRequest,
) -> AppResult<CloseFiscalYearResult> {
    let actor = require_permission(&session, Permission::AdminOnly)?;
    let mut conn = db.lock()?;
    let result = fiscal_repo::close_fiscal_year(&mut conn, Some(actor.id), request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "CLOSE_FISCAL_YEAR",
        "FiscalYear",
        &result.closing_journal_no,
        json!({
            "closing_journal_no": result.closing_journal_no,
            "net_profit_transferred": result.net_profit_transferred,
            "new_fiscal_year": result.new_fiscal_year,
            "lock_date": result.lock_date
        }),
    );
    Ok(result)
}

#[tauri::command]
pub fn get_database_info(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<DatabaseInfo> {
    require_permission(&session, Permission::ReadBasic)?;
    let path_opt = db.current_db_path()?;
    let path_str = path_opt
        .as_ref()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|| ":memory:".to_string());
    let size_bytes = path_opt
        .as_ref()
        .and_then(|p| std::fs::metadata(p).ok())
        .map(|m| m.len())
        .unwrap_or(0);
    Ok(DatabaseInfo {
        db_path: path_str,
        size_bytes,
    })
}

#[tauri::command]
pub fn backup_database(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    dest_path: String,
) -> AppResult<BackupResult> {
    let actor = require_permission(&session, Permission::AdminOnly)?;
    let trimmed = dest_path.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation(
            "Destination backup path is required.".to_string(),
        ));
    }
    let size_bytes = db.backup_to_path(Path::new(trimmed))?;
    let created_at = Utc::now().to_rfc3339();

    if let Ok(conn) = db.lock() {
        let _ = log_audit(
            &conn,
            Some(actor.id),
            "BACKUP_DATABASE",
            "Database",
            trimmed,
            json!({ "file_path": trimmed, "size_bytes": size_bytes }),
        );
    }

    Ok(BackupResult {
        file_path: trimmed.to_string(),
        size_bytes,
        created_at,
    })
}

#[tauri::command]
pub fn restore_database(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    src_path: String,
) -> AppResult<RestoreResult> {
    let actor = require_permission(&session, Permission::AdminOnly)?;
    let trimmed = src_path.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation(
            "Source backup file path is required.".to_string(),
        ));
    }

    let safety_backup_path = db.restore_from_path(Path::new(trimmed))?;
    let restored_at = Utc::now().to_rfc3339();

    {
        let conn = db.lock()?;
        ensure_default_admin(&conn)?;
        let _ = log_audit(
            &conn,
            Some(actor.id),
            "RESTORE_BACKUP",
            "Database",
            trimmed,
            json!({
                "restored_from": trimmed,
                "safety_backup_path": safety_backup_path
            }),
        );
    }

    Ok(RestoreResult {
        restored_from: trimmed.to_string(),
        safety_backup_path,
        restored_at,
    })
}

#[tauri::command]
pub fn switch_company_file(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    file_path: String,
) -> AppResult<DatabaseInfo> {
    let actor = require_permission(&session, Permission::AdminOnly)?;
    let trimmed = file_path.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation(
            "Company database file path is required.".to_string(),
        ));
    }
    let active_path = db.switch_company_file(Path::new(trimmed))?;
    {
        let conn = db.lock()?;
        ensure_default_admin(&conn)?;
        let _ = log_audit(
            &conn,
            Some(actor.id),
            "SWITCH_COMPANY_FILE",
            "Database",
            &active_path,
            json!({ "db_path": active_path }),
        );
    }
    let size_bytes = std::fs::metadata(&active_path).map(|m| m.len()).unwrap_or(0);
    Ok(DatabaseInfo {
        db_path: active_path,
        size_bytes,
    })
}
