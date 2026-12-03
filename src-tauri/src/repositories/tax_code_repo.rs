use crate::error::{AppError, AppResult};
use crate::models::{CreateTaxCodeRequest, TaxCode, UpdateTaxCodeRequest};
use rusqlite::{params, Connection, OptionalExtension};

fn map_tax_code(row: &rusqlite::Row<'_>) -> rusqlite::Result<TaxCode> {
    Ok(TaxCode {
        id: row.get(0)?,
        code: row.get(1)?,
        description: row.get(2)?,
        rate_bps: row.get(3)?,
        tax_collected_account_id: row.get(4)?,
        tax_paid_account_id: row.get(5)?,
    })
}

fn validate_tax_account(conn: &Connection, account_id: Option<i64>, label: &str) -> AppResult<()> {
    if let Some(id) = account_id {
        let acc_type: Option<String> = conn
            .query_row(
                "SELECT account_type FROM accounts WHERE id = ?1",
                params![id],
                |r| r.get(0),
            )
            .optional()?;
        match acc_type.as_deref() {
            Some("Detail") => Ok(()),
            Some(_) => Err(AppError::Validation(format!(
                "{} must be a Detail account.",
                label
            ))),
            None => Err(AppError::Validation(format!(
                "{} (#{}) does not exist.",
                label, id
            ))),
        }
    } else {
        Ok(())
    }
}

pub fn list_tax_codes(conn: &Connection) -> AppResult<Vec<TaxCode>> {
    let mut stmt = conn.prepare(
        "SELECT id, code, description, rate_bps, tax_collected_account_id, tax_paid_account_id
         FROM tax_codes
         ORDER BY code ASC",
    )?;
    let rows = stmt.query_map([], map_tax_code)?;
    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}

pub fn create_tax_code(conn: &Connection, req: CreateTaxCodeRequest) -> AppResult<TaxCode> {
    let code = req.code.trim().to_uppercase();
    if code.is_empty() || code.len() > 16 {
        return Err(AppError::Validation(
            "Tax code must be 1 to 16 characters.".to_string(),
        ));
    }
    if req.description.trim().is_empty() {
        return Err(AppError::Validation(
            "Tax description is required.".to_string(),
        ));
    }
    if !(0..=10_000).contains(&req.rate_bps) {
        return Err(AppError::Validation(
            "Tax rate must be between 0.00% (0 bps) and 100.00% (10000 bps).".to_string(),
        ));
    }
    validate_tax_account(conn, req.tax_collected_account_id, "Tax Collected account")?;
    validate_tax_account(conn, req.tax_paid_account_id, "Tax Paid account")?;

    let dup: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tax_codes WHERE UPPER(code) = ?1",
        params![code],
        |r| r.get(0),
    )?;
    if dup > 0 {
        return Err(AppError::Conflict(format!(
            "Tax code '{}' already exists.",
            code
        )));
    }

    conn.execute(
        "INSERT INTO tax_codes (code, description, rate_bps, tax_collected_account_id, tax_paid_account_id)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            code,
            req.description.trim(),
            req.rate_bps,
            req.tax_collected_account_id,
            req.tax_paid_account_id
        ],
    )?;

    let id = conn.last_insert_rowid();
    let item = conn.query_row(
        "SELECT id, code, description, rate_bps, tax_collected_account_id, tax_paid_account_id
         FROM tax_codes WHERE id = ?1",
        params![id],
        map_tax_code,
    )?;
    Ok(item)
}

pub fn update_tax_code(conn: &Connection, req: UpdateTaxCodeRequest) -> AppResult<TaxCode> {
    let code = req.code.trim().to_uppercase();
    if code.is_empty() || code.len() > 16 {
        return Err(AppError::Validation(
            "Tax code must be 1 to 16 characters.".to_string(),
        ));
    }
    if req.description.trim().is_empty() {
        return Err(AppError::Validation(
            "Tax description is required.".to_string(),
        ));
    }
    if !(0..=10_000).contains(&req.rate_bps) {
        return Err(AppError::Validation(
            "Tax rate must be between 0.00% (0 bps) and 100.00% (10000 bps).".to_string(),
        ));
    }
    validate_tax_account(conn, req.tax_collected_account_id, "Tax Collected account")?;
    validate_tax_account(conn, req.tax_paid_account_id, "Tax Paid account")?;

    let dup: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tax_codes WHERE UPPER(code) = ?1 AND id != ?2",
        params![code, req.id],
        |r| r.get(0),
    )?;
    if dup > 0 {
        return Err(AppError::Conflict(format!(
            "Tax code '{}' already exists.",
            code
        )));
    }

    let updated = conn.execute(
        "UPDATE tax_codes
         SET code = ?1, description = ?2, rate_bps = ?3,
             tax_collected_account_id = ?4, tax_paid_account_id = ?5
         WHERE id = ?6",
        params![
            code,
            req.description.trim(),
            req.rate_bps,
            req.tax_collected_account_id,
            req.tax_paid_account_id,
            req.id
        ],
    )?;

    if updated == 0 {
        return Err(AppError::NotFound(format!("Tax code #{} not found.", req.id)));
    }

    let item = conn.query_row(
        "SELECT id, code, description, rate_bps, tax_collected_account_id, tax_paid_account_id
         FROM tax_codes WHERE id = ?1",
        params![req.id],
        map_tax_code,
    )?;
    Ok(item)
}

pub fn delete_tax_code(conn: &Connection, id: i64) -> AppResult<()> {
    let used_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM journal_lines WHERE tax_code_id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    if used_count > 0 {
        return Err(AppError::Forbidden(
            "Cannot delete a tax code that is referenced by journal entries.".to_string(),
        ));
    }
    let deleted = conn.execute("DELETE FROM tax_codes WHERE id = ?1", params![id])?;
    if deleted == 0 {
        return Err(AppError::NotFound(format!("Tax code #{} not found.", id)));
    }
    Ok(())
}
