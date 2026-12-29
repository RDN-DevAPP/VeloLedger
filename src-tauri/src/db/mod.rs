pub mod migrations;
pub mod seed;

use crate::error::{AppError, AppResult};
use chrono::Utc;
use rusqlite::{backup::Backup, Connection, OpenFlags};
use std::io::Read;
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

const SQLITE_MAGIC_HEADER: &[u8; 16] = b"SQLite format 3\0";

const REQUIRED_VELOLEDGER_TABLES: &[&str] = &[
    "companies",
    "accounts",
    "journal_entries",
    "journal_lines",
];

#[derive(Clone)]
pub struct Database {
    conn: Arc<Mutex<Connection>>,
    db_path: Arc<Mutex<Option<PathBuf>>>,
}

/// Detects Android/iOS opaque document provider URIs that cannot be opened directly with `std::fs`.
pub fn is_content_uri(raw: &str) -> bool {
    let lower = raw.trim().to_ascii_lowercase();
    lower.starts_with("content://")
}

/// Guards file operations against empty paths, opaque mobile URIs, and `..` directory traversal segments.
pub fn validate_safe_file_path(path: &Path) -> AppResult<()> {
    let raw = path.as_os_str().to_string_lossy();
    if raw.trim().is_empty() {
        return Err(AppError::Validation("File path cannot be empty.".to_string()));
    }
    if is_content_uri(&raw) {
        return Err(AppError::Validation(
            "Received a mobile content:// URI that cannot be accessed directly. Please use the in-app VeloLedger Backup Vault or Export folder.".to_string(),
        ));
    }
    for comp in path.components() {
        if matches!(comp, Component::ParentDir) {
            return Err(AppError::Forbidden(
                "Invalid file path: parent directory traversal ('..') is not allowed.".to_string(),
            ));
        }
    }
    Ok(())
}

impl Database {
    pub fn open_at<P: AsRef<Path>>(path: P) -> AppResult<Self> {
        let path_buf = path.as_ref().to_path_buf();
        if let Some(parent) = path_buf.parent() {
            std::fs::create_dir_all(parent).map_err(|e| {
                AppError::Internal(format!("Failed to create database directory: {e}"))
            })?;
        }
        let conn = Connection::open(&path_buf)?;
        Self::configure_and_migrate(conn, Some(path_buf))
    }

    #[cfg(test)]
    pub fn open_in_memory() -> AppResult<Self> {
        let conn = Connection::open_in_memory()?;
        Self::configure_and_migrate(conn, None)
    }

    fn apply_pragmas_and_migrate(conn: &Connection) -> AppResult<()> {
        conn.execute_batch(
            "PRAGMA foreign_keys = ON;
             PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;",
        )?;
        migrations::run_migrations(conn)?;
        Ok(())
    }

    fn configure_and_migrate(conn: Connection, db_path: Option<PathBuf>) -> AppResult<Self> {
        Self::apply_pragmas_and_migrate(&conn)?;
        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
            db_path: Arc::new(Mutex::new(db_path)),
        })
    }

    pub fn lock(&self) -> AppResult<MutexGuard<'_, Connection>> {
        self.conn
            .lock()
            .map_err(|_| AppError::Internal("Database mutex poisoned".to_string()))
    }

    pub fn current_db_path(&self) -> AppResult<Option<PathBuf>> {
        let guard = self
            .db_path
            .lock()
            .map_err(|_| AppError::Internal("Database path mutex poisoned".to_string()))?;
        Ok(guard.clone())
    }

    /// Exports a consistent snapshot of the live SQLite database using SQLite's online Backup API.
    pub fn backup_to_path<P: AsRef<Path>>(&self, dest_path: P) -> AppResult<u64> {
        let dest = dest_path.as_ref();
        validate_safe_file_path(dest)?;
        if let Some(parent) = dest.parent() {
            if !parent.as_os_str().is_empty() {
                std::fs::create_dir_all(parent).map_err(|e| {
                    AppError::Internal(format!("Failed to create backup directory: {e}"))
                })?;
            }
        }

        let src_conn = self.lock()?;
        let mut dst_conn = Connection::open(dest).map_err(|e| {
            AppError::Internal(format!("Failed to open backup destination file: {e}"))
        })?;
        {
            let backup = Backup::new(&src_conn, &mut dst_conn)?;
            backup.run_to_completion(128, Duration::from_millis(10), None)?;
        }
        drop(dst_conn);

        let bytes = std::fs::metadata(dest).map(|m| m.len()).unwrap_or(0);
        Ok(bytes)
    }

    /// Validates that a file has a genuine SQLite 3 binary header and required VeloLedger tables.
    fn validate_veloledger_db(path: &Path) -> AppResult<()> {
        validate_safe_file_path(path)?;
        if !path.is_file() {
            return Err(AppError::NotFound(format!(
                "Backup file '{}' does not exist or is not a regular file.",
                path.display()
            )));
        }

        // Verify SQLite 3 magic header before handing file to SQLite engine
        let mut header = [0u8; 16];
        let mut file = std::fs::File::open(path).map_err(|e| {
            AppError::Validation(format!("Unable to open backup file for inspection: {e}"))
        })?;
        file.read_exact(&mut header).map_err(|_| {
            AppError::Validation(
                "Selected file is too small or is not a valid SQLite 3 database.".to_string(),
            )
        })?;
        if &header != SQLITE_MAGIC_HEADER {
            return Err(AppError::Validation(
                "Selected file failed SQLite 3 header verification. Restore aborted.".to_string(),
            ));
        }
        drop(file);

        let check_conn = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(|e| {
                AppError::Validation(format!(
                    "Selected file is not a valid SQLite database: {e}"
                ))
            })?;

        // Run quick SQLite integrity check on candidate backup
        let integrity: String = check_conn
            .query_row("PRAGMA quick_check(1)", [], |r| r.get(0))
            .map_err(|e| {
                AppError::Validation(format!("Backup integrity verification failed: {e}"))
            })?;
        if integrity.to_lowercase() != "ok" {
            return Err(AppError::Validation(format!(
                "Backup file failed SQLite integrity check ({}). Restore aborted.",
                integrity
            )));
        }

        for table in REQUIRED_VELOLEDGER_TABLES {
            let exists: i64 = check_conn
                .query_row(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [table],
                    |r| r.get(0),
                )
                .map_err(|e| {
                    AppError::Validation(format!(
                        "Selected file is not a valid VeloLedger database: {e}"
                    ))
                })?;
            if exists == 0 {
                return Err(AppError::Validation(format!(
                    "Selected file is missing required VeloLedger table '{}'. Restore aborted.",
                    table
                )));
            }
        }
        Ok(())
    }

    /// Safely restores a validated VeloLedger backup file into the active SQLite connection.
    /// Automatically creates a timestamped safety backup of the current database first.
    /// Returns the path of the safety backup if one was written to disk.
    pub fn restore_from_path<P: AsRef<Path>>(&self, src_path: P) -> AppResult<Option<String>> {
        let src = src_path.as_ref();
        Self::validate_veloledger_db(src)?;

        // Create automatic pre-restore safety backup next to current database file (if on disk)
        let safety_backup_path: Option<String> = if let Some(active_path) = self.current_db_path()? {
            let parent = active_path
                .parent()
                .map(Path::to_path_buf)
                .unwrap_or_else(|| PathBuf::from("."));
            let ts = Utc::now().format("%Y%m%d_%H%M%S");
            let safety_file = parent.join(format!("VeloLedger_PreRestore_{ts}.vlb"));
            self.backup_to_path(&safety_file)?;
            Some(safety_file.to_string_lossy().to_string())
        } else {
            None
        };

        let src_conn = Connection::open_with_flags(src, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let mut active_conn = self.lock()?;

        // Temporarily relax foreign keys during binary page replacement, then re-enable + migrate
        active_conn.execute_batch("PRAGMA foreign_keys = OFF;")?;
        let restore_res = {
            let backup = Backup::new(&src_conn, &mut active_conn)?;
            backup.run_to_completion(128, Duration::from_millis(10), None)
        };
        if let Err(err) = restore_res {
            let _ = active_conn.execute_batch("PRAGMA foreign_keys = ON;");
            return Err(AppError::Database(err));
        }
        Self::apply_pragmas_and_migrate(&active_conn)?;

        Ok(safety_backup_path)
    }

    /// Switches the active database connection to another VeloLedger company database file on disk.
    pub fn switch_company_file<P: AsRef<Path>>(&self, path: P) -> AppResult<String> {
        let target = path.as_ref().to_path_buf();
        validate_safe_file_path(&target)?;
        if target.exists() && std::fs::metadata(&target).map(|m| m.len()).unwrap_or(0) > 0 {
            Self::validate_veloledger_db(&target)?;
        } else if let Some(parent) = target.parent() {
            if !parent.as_os_str().is_empty() {
                std::fs::create_dir_all(parent).map_err(|e| {
                    AppError::Internal(format!("Failed to create company file directory: {e}"))
                })?;
            }
        }

        let new_conn = Connection::open(&target)?;
        Self::apply_pragmas_and_migrate(&new_conn)?;

        let mut active_conn = self.lock()?;
        *active_conn = new_conn;
        drop(active_conn);

        let mut path_guard = self
            .db_path
            .lock()
            .map_err(|_| AppError::Internal("Database path mutex poisoned".to_string()))?;
        *path_guard = Some(target.clone());

        Ok(target.to_string_lossy().to_string())
    }
}
