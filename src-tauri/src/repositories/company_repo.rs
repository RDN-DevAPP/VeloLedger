use crate::db::seed::seed_company_defaults;
use crate::error::{AppError, AppResult};
use crate::models::{Company, CreateCompanyRequest, UpdateCompanyRequest};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};

fn map_company(row: &rusqlite::Row<'_>) -> rusqlite::Result<Company> {
    Ok(Company {
        id: row.get(0)?,
        name: row.get(1)?,
        address: row.get(2)?,
        phone: row.get(3)?,
        email: row.get(4)?,
        npwp: row.get(5)?,
        currency_code: row.get(6)?,
        fiscal_year: row.get(7)?,
        last_month_of_fiscal_year: row.get(8)?,
        conversion_month: row.get(9)?,
        accounting_periods: row.get(10)?,
        created_at: row.get(11)?,
    })
}

pub fn get_active_company(conn: &Connection) -> AppResult<Option<Company>> {
    let company = conn
        .query_row(
            "SELECT id, name, address, phone, email, npwp, currency_code,
                    fiscal_year, last_month_of_fiscal_year, conversion_month,
                    accounting_periods, created_at
             FROM companies
             ORDER BY id ASC
             LIMIT 1",
            [],
            map_company,
        )
        .optional()?;
    Ok(company)
}

pub fn create_company(conn: &mut Connection, req: CreateCompanyRequest) -> AppResult<Company> {
    let name = req.name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Company name is required.".to_string()));
    }
    if !(1..=12).contains(&req.last_month_of_fiscal_year) {
        return Err(AppError::Validation(
            "Last month of fiscal year must be between 1 and 12.".to_string(),
        ));
    }
    if !(1..=12).contains(&req.conversion_month) {
        return Err(AppError::Validation(
            "Conversion month must be between 1 and 12.".to_string(),
        ));
    }
    if req.accounting_periods != 12 && req.accounting_periods != 13 {
        return Err(AppError::Validation(
            "Accounting periods must be 12 or 13.".to_string(),
        ));
    }
    if req.fiscal_year < 1990 || req.fiscal_year > 2100 {
        return Err(AppError::Validation(
            "Fiscal year must be between 1990 and 2100.".to_string(),
        ));
    }

    let existing_count: i64 =
        conn.query_row("SELECT COUNT(*) FROM companies", [], |r| r.get(0))?;
    if existing_count > 0 {
        return Err(AppError::Conflict(
            "A company profile already exists in this ledger.".to_string(),
        ));
    }

    let currency = if req.currency_code.trim().is_empty() {
        "IDR".to_string()
    } else {
        req.currency_code.trim().to_uppercase()
    };
    let created_at = Utc::now().to_rfc3339();

    let tx = conn.transaction()?;

    tx.execute(
        "INSERT INTO companies (
            name, address, phone, email, npwp, currency_code,
            fiscal_year, last_month_of_fiscal_year, conversion_month,
            accounting_periods, created_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            name,
            req.address.trim(),
            req.phone.trim(),
            req.email.trim(),
            req.npwp.trim(),
            currency,
            req.fiscal_year,
            req.last_month_of_fiscal_year,
            req.conversion_month,
            req.accounting_periods,
            created_at
        ],
    )?;
    let company_id = tx.last_insert_rowid();

    seed_company_defaults(&tx, req.coa_template.trim())?;

    tx.commit()?;

    let company = conn.query_row(
        "SELECT id, name, address, phone, email, npwp, currency_code,
                fiscal_year, last_month_of_fiscal_year, conversion_month,
                accounting_periods, created_at
         FROM companies WHERE id = ?1",
        params![company_id],
        map_company,
    )?;

    Ok(company)
}

pub fn update_company(conn: &Connection, req: UpdateCompanyRequest) -> AppResult<Company> {
    let name = req.name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Company name is required.".to_string()));
    }
    if !(1..=12).contains(&req.last_month_of_fiscal_year) {
        return Err(AppError::Validation(
            "Last month of fiscal year must be between 1 and 12.".to_string(),
        ));
    }
    if !(1..=12).contains(&req.conversion_month) {
        return Err(AppError::Validation(
            "Conversion month must be between 1 and 12.".to_string(),
        ));
    }
    if req.accounting_periods != 12 && req.accounting_periods != 13 {
        return Err(AppError::Validation(
            "Accounting periods must be 12 or 13.".to_string(),
        ));
    }

    let currency = if req.currency_code.trim().is_empty() {
        "IDR".to_string()
    } else {
        req.currency_code.trim().to_uppercase()
    };

    let updated = conn.execute(
        "UPDATE companies
         SET name = ?1, address = ?2, phone = ?3, email = ?4, npwp = ?5,
             currency_code = ?6, fiscal_year = ?7, last_month_of_fiscal_year = ?8,
             conversion_month = ?9, accounting_periods = ?10
         WHERE id = ?11",
        params![
            name,
            req.address.trim(),
            req.phone.trim(),
            req.email.trim(),
            req.npwp.trim(),
            currency,
            req.fiscal_year,
            req.last_month_of_fiscal_year,
            req.conversion_month,
            req.accounting_periods,
            req.id
        ],
    )?;

    if updated == 0 {
        return Err(AppError::NotFound(format!("Company #{} not found.", req.id)));
    }

    let company = conn.query_row(
        "SELECT id, name, address, phone, email, npwp, currency_code,
                fiscal_year, last_month_of_fiscal_year, conversion_month,
                accounting_periods, created_at
         FROM companies WHERE id = ?1",
        params![req.id],
        map_company,
    )?;

    Ok(company)
}
