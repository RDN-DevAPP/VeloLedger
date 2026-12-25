use crate::db::{validate_safe_file_path, Database};
use crate::error::{AppError, AppResult};
use crate::models::{
    BackupResult, CloseFiscalYearRequest, CloseFiscalYearResult, DatabaseInfo, FiscalLock,
    LocalBackupFile, PlatformStorageInfo, RestoreResult, SetLockDateRequest, YearEndPreview,
};
use crate::repositories::fiscal_repo;
use crate::security::{
    ensure_default_admin, log_audit, require_permission, Permission, SessionState,
};
use chrono::{DateTime, Utc};
use serde_json::json;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, State};

fn resolve_backup_dir(app: &AppHandle) -> AppResult<PathBuf> {
    let base = app
        .path()
        .app_data_dir()
        .or_else(|_| app.path().app_cache_dir())
        .map_err(|e| AppError::Internal(format!("Failed to resolve sandbox backup dir: {e}")))?;
    let dir = base.join("backups");
    std::fs::create_dir_all(&dir)
        .map_err(|e| AppError::Internal(format!("Failed to create backup vault folder: {e}")))?;
    Ok(dir)
}

pub fn resolve_export_dir(app: &AppHandle) -> AppResult<PathBuf> {
    let candidate = app
        .path()
        .document_dir()
        .map(|d| d.join("VeloLedger"))
        .ok()
        .filter(|d| std::fs::create_dir_all(d).is_ok());
    if let Some(dir) = candidate {
        return Ok(dir);
    }
    let fallback_base = app
        .path()
        .app_cache_dir()
        .or_else(|_| app.path().app_data_dir())
        .map_err(|e| AppError::Internal(format!("Failed to resolve export directory: {e}")))?;
    let fallback = fallback_base.join("exports");
    std::fs::create_dir_all(&fallback)
        .map_err(|e| AppError::Internal(format!("Failed to create export folder: {e}")))?;
    Ok(fallback)
}

#[tauri::command]
pub fn get_platform_storage_info(
    app: AppHandle,
    session: State<'_, SessionState>,
) -> AppResult<PlatformStorageInfo> {
    require_permission(&session, Permission::ReadBasic)?;
    let backup_dir = resolve_backup_dir(&app)?;
    let export_dir = resolve_export_dir(&app)?;
    let is_mobile = cfg!(mobile);
    let platform = std::env::consts::OS.to_string();
    Ok(PlatformStorageInfo {
        platform,
        is_mobile,
        backup_dir: backup_dir.to_string_lossy().to_string(),
        export_dir: export_dir.to_string_lossy().to_string(),
    })
}

#[tauri::command]
pub fn list_local_backups(
    app: AppHandle,
    session: State<'_, SessionState>,
) -> AppResult<Vec<LocalBackupFile>> {
    require_permission(&session, Permission::AdminOnly)?;
    let mut dirs = vec![resolve_backup_dir(&app)?];
    if let Ok(app_data) = app.path().app_data_dir() {
        dirs.push(app_data);
    }

    let mut files = Vec::new();
    for dir in dirs {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let ext = path
                .extension()
                .and_then(|s| s.to_str())
                .map(|s| s.to_ascii_lowercase())
                .unwrap_or_default();
            if !matches!(ext.as_str(), "vlb" | "veloledger" | "sqlite" | "db") {
                continue;
            }
            let name = path
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or_default()
                .to_string();
            if name == "veloledger.sqlite" {
                continue;
            }
            let meta = entry.metadata().ok();
            let size_bytes = meta.as_ref().map(|m| m.len()).unwrap_or(0);
            let modified_at = meta
                .and_then(|m| m.modified().ok())
                .map(|t| DateTime::<Utc>::from(t).to_rfc3339())
                .unwrap_or_default();
            files.push(LocalBackupFile {
                file_name: name,
                file_path: path.to_string_lossy().to_string(),
                size_bytes,
                modified_at,
            });
        }
    }

    files.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
    Ok(files)
}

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
    app: AppHandle,
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    dest_path: Option<String>,
) -> AppResult<BackupResult> {
    let actor = require_permission(&session, Permission::AdminOnly)?;
    let requested = dest_path.unwrap_or_default();
    let trimmed = requested.trim();

    let resolved_path: PathBuf = if trimmed.is_empty() {
        let dir = resolve_backup_dir(&app)?;
        let ts = Utc::now().format("%Y%m%d_%H%M%S");
        dir.join(format!("VeloLedger_Backup_{ts}.vlb"))
    } else {
        let p = PathBuf::from(trimmed);
        validate_safe_file_path(&p)?;
        p
    };

    let size_bytes = db.backup_to_path(&resolved_path)?;
    let created_at = Utc::now().to_rfc3339();
    let saved_str = resolved_path.to_string_lossy().to_string();

    if let Ok(conn) = db.lock() {
        let _ = log_audit(
            &conn,
            Some(actor.id),
            "BACKUP_DATABASE",
            "Database",
            &saved_str,
            json!({ "file_path": saved_str, "size_bytes": size_bytes }),
        );
    }

    Ok(BackupResult {
        file_path: saved_str,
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
