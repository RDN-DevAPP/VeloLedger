use crate::accounting::engine::{
    check_period_lock, get_latest_lock_date, normal_balance_delta, post_journal_tx,
    require_linked_account, validate_date, PostJournalPayload, PostingLine,
};
use crate::error::{AppError, AppResult};
use crate::models::{
    CloseFiscalYearRequest, CloseFiscalYearResult, FiscalLock, SetLockDateRequest, YearEndPreview,
};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::HashMap;

pub fn list_fiscal_locks(conn: &Connection) -> AppResult<Vec<FiscalLock>> {
    let mut stmt = conn.prepare(
        "SELECT fl.id, fl.lock_date, fl.closed_by_user_id, u.username,
                fl.closing_journal_id, je.journal_no, fl.notes, fl.created_at
         FROM fiscal_locks fl
         LEFT JOIN users u ON u.id = fl.closed_by_user_id
         LEFT JOIN journal_entries je ON je.id = fl.closing_journal_id
         ORDER BY fl.lock_date DESC, fl.id DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(FiscalLock {
            id: r.get(0)?,
            lock_date: r.get(1)?,
            closed_by_user_id: r.get(2)?,
            closed_by_username: r.get(3)?,
            closing_journal_id: r.get(4)?,
            closing_journal_no: r.get(5)?,
            notes: r.get(6)?,
            created_at: r.get(7)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn set_lock_date(
    conn: &Connection,
    user_id: Option<i64>,
    req: SetLockDateRequest,
) -> AppResult<FiscalLock> {
    validate_date(&req.lock_date)?;
    let now = Utc::now().to_rfc3339();
    let notes = req.notes.unwrap_or_default().trim().to_string();

    conn.execute(
        "INSERT INTO fiscal_locks (lock_date, closed_by_user_id, closing_journal_id, notes, created_at)
         VALUES (?1, ?2, NULL, ?3, ?4)",
        params![req.lock_date.trim(), user_id, notes, now],
    )?;
    let id = conn.last_insert_rowid();

    conn.query_row(
        "SELECT fl.id, fl.lock_date, fl.closed_by_user_id, u.username,
                fl.closing_journal_id, je.journal_no, fl.notes, fl.created_at
         FROM fiscal_locks fl
         LEFT JOIN users u ON u.id = fl.closed_by_user_id
         LEFT JOIN journal_entries je ON je.id = fl.closing_journal_id
         WHERE fl.id = ?1",
        params![id],
        |r| {
            Ok(FiscalLock {
                id: r.get(0)?,
                lock_date: r.get(1)?,
                closed_by_user_id: r.get(2)?,
                closed_by_username: r.get(3)?,
                closing_journal_id: r.get(4)?,
                closing_journal_no: r.get(5)?,
                notes: r.get(6)?,
                created_at: r.get(7)?,
            })
        },
    )
    .map_err(AppError::from)
}

fn default_fiscal_end_date(fiscal_year: i64, last_month: i64) -> String {
    let m = last_month.clamp(1, 12);
    let last_day = match m {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if (fiscal_year % 4 == 0 && fiscal_year % 100 != 0) || (fiscal_year % 400 == 0) {
                29
            } else {
                28
            }
        }
        _ => 31,
    };
    format!("{:04}-{:02}-{:02}", fiscal_year, m, last_day)
}

struct PnlClosingRow {
    account_id: i64,
    code: String,
    name: String,
    classification: String,
    balance: i64,
}

fn compute_pnl_balances_as_of(conn: &Connection, as_of_date: &str) -> AppResult<Vec<PnlClosingRow>> {
    let mut posted_map: HashMap<i64, (i64, i64)> = HashMap::new();
    {
        let mut stmt = conn.prepare(
            "SELECT jl.account_id, COALESCE(SUM(jl.debit), 0), COALESCE(SUM(jl.credit), 0)
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             WHERE je.is_posted = 1 AND je.status = 'Posted' AND je.date <= ?1
             GROUP BY jl.account_id",
        )?;
        let rows = stmt.query_map(params![as_of_date], |r| {
            Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?, r.get::<_, i64>(2)?))
        })?;
        for r in rows {
            let (acc_id, d, c) = r?;
            posted_map.insert(acc_id, (d, c));
        }
    }

    let mut stmt = conn.prepare(
        "SELECT id, code, name, classification, opening_balance
         FROM accounts
         WHERE account_type = 'Detail'
           AND classification IN ('Income', 'OtherIncome', 'CostOfSales', 'Expense', 'OtherExpense')
         ORDER BY code ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok((
            r.get::<_, i64>(0)?,
            r.get::<_, String>(1)?,
            r.get::<_, String>(2)?,
            r.get::<_, String>(3)?,
            r.get::<_, i64>(4)?,
        ))
    })?;

    let mut result = Vec::new();
    for r in rows {
        let (id, code, name, classification, opening) = r?;
        let (d, c) = posted_map.get(&id).copied().unwrap_or((0, 0));
        let balance = opening.saturating_add(normal_balance_delta(&classification, d, c)?);
        if balance != 0 {
            result.push(PnlClosingRow {
                account_id: id,
                code,
                name,
                classification,
                balance,
            });
        }
    }
    Ok(result)
}

pub fn preview_year_end_closing(
    conn: &Connection,
    closing_date_opt: Option<String>,
) -> AppResult<YearEndPreview> {
    let company: Option<(i64, i64)> = conn
        .query_row(
            "SELECT fiscal_year, last_month_of_fiscal_year FROM companies ORDER BY id ASC LIMIT 1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;
    let (fiscal_year, last_month) = company.ok_or_else(|| {
        AppError::Validation("No active company found. Complete company setup first.".to_string())
    })?;

    let closing_date = match closing_date_opt.as_deref().map(str::trim) {
        Some(s) if !s.is_empty() => {
            validate_date(s)?;
            s.to_string()
        }
        _ => default_fiscal_end_date(fiscal_year, last_month),
    };
    let start_date = format!("{:04}-01-01", fiscal_year);

    let re_id = require_linked_account(conn, "retained_earnings", "Retained Earnings")?;
    let (re_code, re_name): (String, String) = conn.query_row(
        "SELECT code, name FROM accounts WHERE id = ?1",
        params![re_id],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;

    let pnl_rows = compute_pnl_balances_as_of(conn, &closing_date)?;
    let mut total_income: i64 = 0;
    let mut total_expenses: i64 = 0;
    for row in &pnl_rows {
        match row.classification.as_str() {
            "Income" | "OtherIncome" => {
                total_income = total_income.saturating_add(row.balance);
            }
            _ => {
                total_expenses = total_expenses.saturating_add(row.balance);
            }
        }
    }
    let net_profit = total_income.saturating_sub(total_expenses);
    let current_lock_date = get_latest_lock_date(conn)?;

    Ok(YearEndPreview {
        fiscal_year,
        start_date,
        closing_date,
        retained_earnings_account_code: re_code,
        retained_earnings_account_name: re_name,
        total_income,
        total_expenses,
        net_profit,
        accounts_to_close_count: pnl_rows.len(),
        current_lock_date,
    })
}

/// Atomically closes the fiscal year:
/// 1. Generates a balanced Closing Journal Entry (`CL-YYYY-0001`) zeroing all P&L Detail accounts
///    and transferring Net Profit / (Loss) into Linked `retained_earnings`.
/// 2. Advances `companies.fiscal_year` by +1.
/// 3. Inserts a `fiscal_locks` entry locking all dates <= `closing_date`.
pub fn close_fiscal_year(
    conn: &mut Connection,
    user_id: Option<i64>,
    req: CloseFiscalYearRequest,
) -> AppResult<CloseFiscalYearResult> {
    let closing_date = req.closing_date.trim().to_string();
    validate_date(&closing_date)?;
    check_period_lock(conn, &closing_date)?;

    let tx = conn.transaction()?;

    let company: Option<(i64, i64)> = tx
        .query_row(
            "SELECT id, fiscal_year FROM companies ORDER BY id ASC LIMIT 1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;
    let (company_id, fiscal_year) = company
        .ok_or_else(|| AppError::Validation("No active company found.".to_string()))?;

    let re_acc_id = require_linked_account(&tx, "retained_earnings", "Retained Earnings")?;
    let pnl_rows = compute_pnl_balances_as_of(&tx, &closing_date)?;
    if pnl_rows.is_empty() {
        return Err(AppError::Validation(
            "All Profit & Loss accounts already have zero balances through the selected closing date."
                .to_string(),
        ));
    }

    let mut closing_lines: Vec<PostingLine> = Vec::with_capacity(pnl_rows.len() + 1);
    let mut total_debits: i64 = 0;
    let mut total_credits: i64 = 0;

    for row in &pnl_rows {
        let is_credit_normal = matches!(row.classification.as_str(), "Income" | "OtherIncome");
        // To zero out a credit-normal positive balance, we DEBIT it.
        // To zero out a debit-normal positive balance, we CREDIT it.
        let (debit, credit) = if is_credit_normal {
            if row.balance > 0 {
                (row.balance, 0)
            } else {
                (0, row.balance.abs())
            }
        } else if row.balance > 0 {
            (0, row.balance)
        } else {
            (row.balance.abs(), 0)
        };

        total_debits = total_debits.saturating_add(debit);
        total_credits = total_credits.saturating_add(credit);

        closing_lines.push(PostingLine {
            account_id: row.account_id,
            debit,
            credit,
            tax_code_id: None,
            line_memo: format!("Close {} {} (FY {})", row.code, row.name, fiscal_year),
        });
    }

    // Net Profit = total_debits - total_credits (positive => credit Retained Earnings)
    let net_profit = total_debits.saturating_sub(total_credits);
    if net_profit > 0 {
        closing_lines.push(PostingLine {
            account_id: re_acc_id,
            debit: 0,
            credit: net_profit,
            tax_code_id: None,
            line_memo: format!("Transfer FY {} Net Profit to Retained Earnings", fiscal_year),
        });
    } else if net_profit < 0 {
        closing_lines.push(PostingLine {
            account_id: re_acc_id,
            debit: net_profit.abs(),
            credit: 0,
            tax_code_id: None,
            line_memo: format!("Transfer FY {} Net Loss to Retained Earnings", fiscal_year),
        });
    }

    let memo = req
        .memo
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| format!("Fiscal Year {} Closing Entry", fiscal_year));

    let entry = post_journal_tx(
        &tx,
        PostJournalPayload {
            journal_no: None,
            number_prefix: "CL".to_string(),
            date: closing_date.clone(),
            reference_no: format!("FY{}-CLOSE", fiscal_year),
            memo: memo.clone(),
            source_module: "YearEndClosing".to_string(),
            card_id: None,
            lines: closing_lines,
        },
    )?;

    let new_fiscal_year = fiscal_year + 1;
    tx.execute(
        "UPDATE companies SET fiscal_year = ?1 WHERE id = ?2",
        params![new_fiscal_year, company_id],
    )?;

    let now = Utc::now().to_rfc3339();
    tx.execute(
        "INSERT INTO fiscal_locks (lock_date, closed_by_user_id, closing_journal_id, notes, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![closing_date, user_id, entry.id, memo, now],
    )?;

    tx.commit()?;

    Ok(CloseFiscalYearResult {
        closing_journal_id: entry.id,
        closing_journal_no: entry.journal_no,
        net_profit_transferred: net_profit,
        new_fiscal_year,
        lock_date: closing_date,
        closed_accounts_count: pnl_rows.len(),
    })
}
