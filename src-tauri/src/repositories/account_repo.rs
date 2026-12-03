use crate::error::{AppError, AppResult};
use crate::models::{
    Account, CreateAccountRequest, OpeningBalanceItem, OpeningBalanceSummary, UpdateAccountRequest,
    VALID_ACCOUNT_TYPES, VALID_CLASSIFICATIONS,
};
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::HashMap;

fn map_account(row: &rusqlite::Row<'_>) -> rusqlite::Result<Account> {
    Ok(Account {
        id: row.get(0)?,
        code: row.get(1)?,
        name: row.get(2)?,
        account_type: row.get(3)?,
        classification: row.get(4)?,
        sub_type: row.get(5)?,
        parent_id: row.get(6)?,
        opening_balance: row.get(7)?,
        current_balance: row.get(8)?,
        is_active: row.get::<_, i64>(9)? != 0,
        is_locked: row.get::<_, i64>(10)? != 0,
    })
}

fn validate_account_fields(
    code: &str,
    name: &str,
    account_type: &str,
    classification: &str,
) -> AppResult<()> {
    if code.trim().is_empty() {
        return Err(AppError::Validation("Account code is required.".to_string()));
    }
    if name.trim().is_empty() {
        return Err(AppError::Validation("Account name is required.".to_string()));
    }
    if !VALID_ACCOUNT_TYPES.contains(&account_type) {
        return Err(AppError::Validation(format!(
            "Invalid account type '{}'. Must be Header or Detail.",
            account_type
        )));
    }
    if !VALID_CLASSIFICATIONS.contains(&classification) {
        return Err(AppError::Validation(format!(
            "Invalid classification '{}'.",
            classification
        )));
    }
    Ok(())
}

fn validate_parent(
    conn: &Connection,
    parent_id: Option<i64>,
    classification: &str,
    self_id: Option<i64>,
) -> AppResult<()> {
    if let Some(pid) = parent_id {
        if self_id == Some(pid) {
            return Err(AppError::Validation(
                "An account cannot be its own parent.".to_string(),
            ));
        }
        let parent: Option<(String, String, Option<i64>)> = conn
            .query_row(
                "SELECT account_type, classification, parent_id FROM accounts WHERE id = ?1",
                params![pid],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .optional()?;
        let (p_type, p_class, mut ancestor) = parent.ok_or_else(|| {
            AppError::Validation(format!("Parent account #{} does not exist.", pid))
        })?;
        if p_type != "Header" {
            return Err(AppError::Validation(
                "Parent account must be a Header account.".to_string(),
            ));
        }
        if p_class != classification {
            return Err(AppError::Validation(
                "Parent account must belong to the same classification.".to_string(),
            ));
        }
        // Prevent cycles when moving a header account
        if let Some(sid) = self_id {
            let mut guard = 0;
            while let Some(anc_id) = ancestor {
                if anc_id == sid {
                    return Err(AppError::Validation(
                        "Invalid hierarchy: circular parent reference detected.".to_string(),
                    ));
                }
                guard += 1;
                if guard > 32 {
                    break;
                }
                ancestor = conn
                    .query_row(
                        "SELECT parent_id FROM accounts WHERE id = ?1",
                        params![anc_id],
                        |r| r.get(0),
                    )
                    .optional()?
                    .flatten();
            }
        }
    }
    Ok(())
}

pub fn list_accounts(conn: &Connection) -> AppResult<Vec<Account>> {
    let mut stmt = conn.prepare(
        "SELECT id, code, name, account_type, classification, sub_type,
                parent_id, opening_balance, current_balance, is_active, is_locked
         FROM accounts
         ORDER BY code ASC",
    )?;
    let rows = stmt.query_map([], map_account)?;
    let mut accounts = Vec::new();
    for r in rows {
        accounts.push(r?);
    }
    Ok(accounts)
}

pub fn get_account_by_id(conn: &Connection, id: i64) -> AppResult<Account> {
    conn.query_row(
        "SELECT id, code, name, account_type, classification, sub_type,
                parent_id, opening_balance, current_balance, is_active, is_locked
         FROM accounts
         WHERE id = ?1",
        params![id],
        map_account,
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Account #{} not found.", id)))
}

pub fn create_account(conn: &Connection, req: CreateAccountRequest) -> AppResult<Account> {
    validate_account_fields(&req.code, &req.name, &req.account_type, &req.classification)?;
    validate_parent(conn, req.parent_id, &req.classification, None)?;

    let code = req.code.trim();
    let existing: i64 = conn.query_row(
        "SELECT COUNT(*) FROM accounts WHERE code = ?1",
        params![code],
        |r| r.get(0),
    )?;
    if existing > 0 {
        return Err(AppError::Conflict(format!(
            "Account code '{}' already exists.",
            code
        )));
    }

    // Header accounts always store 0 directly; their balances roll up dynamically from Detail descendants
    let opening = if req.account_type == "Header" {
        0
    } else {
        req.opening_balance
    };
    let sub_type = if req.account_type == "Header" {
        "Header".to_string()
    } else {
        req.sub_type.trim().to_string()
    };
    let is_active = req.is_active.unwrap_or(true);

    conn.execute(
        "INSERT INTO accounts (
            code, name, account_type, classification, sub_type,
            parent_id, opening_balance, current_balance, is_active, is_locked
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0)",
        params![
            code,
            req.name.trim(),
            req.account_type,
            req.classification,
            sub_type,
            req.parent_id,
            opening,
            opening,
            if is_active { 1 } else { 0 }
        ],
    )?;

    let id = conn.last_insert_rowid();
    get_account_by_id(conn, id)
}

pub fn update_account(conn: &Connection, req: UpdateAccountRequest) -> AppResult<Account> {
    validate_account_fields(&req.code, &req.name, &req.account_type, &req.classification)?;
    let existing = get_account_by_id(conn, req.id)?;

    if existing.is_locked {
        if existing.account_type != req.account_type || existing.classification != req.classification
        {
            return Err(AppError::Forbidden(
                "Cannot change type or classification of a locked system account.".to_string(),
            ));
        }
        if !req.is_active {
            return Err(AppError::Forbidden(
                "Cannot deactivate a locked system account.".to_string(),
            ));
        }
    }

    // Prevent switching a Header with children into a Detail account
    if existing.account_type == "Header" && req.account_type == "Detail" {
        let child_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM accounts WHERE parent_id = ?1",
            params![req.id],
            |r| r.get(0),
        )?;
        if child_count > 0 {
            return Err(AppError::Validation(
                "Cannot change a Header account with child accounts into a Detail account."
                    .to_string(),
            ));
        }
    }

    // Prevent switching a Detail with balance or links into a Header account
    if existing.account_type == "Detail" && req.account_type == "Header" {
        if existing.opening_balance != 0 || existing.current_balance != 0 {
            return Err(AppError::Validation(
                "Cannot convert a Detail account with non-zero balance into a Header account."
                    .to_string(),
            ));
        }
        if is_account_linked(conn, req.id)? {
            return Err(AppError::Validation(
                "Cannot convert a linked account into a Header account.".to_string(),
            ));
        }
    }

    validate_parent(conn, req.parent_id, &req.classification, Some(req.id))?;

    let code = req.code.trim();
    let dup: i64 = conn.query_row(
        "SELECT COUNT(*) FROM accounts WHERE code = ?1 AND id != ?2",
        params![code, req.id],
        |r| r.get(0),
    )?;
    if dup > 0 {
        return Err(AppError::Conflict(format!(
            "Account code '{}' is already used by another account.",
            code
        )));
    }

    let sub_type = if req.account_type == "Header" {
        "Header".to_string()
    } else {
        req.sub_type.trim().to_string()
    };

    conn.execute(
        "UPDATE accounts
         SET code = ?1, name = ?2, account_type = ?3, classification = ?4,
             sub_type = ?5, parent_id = ?6, is_active = ?7
         WHERE id = ?8",
        params![
            code,
            req.name.trim(),
            req.account_type,
            req.classification,
            sub_type,
            req.parent_id,
            if req.is_active { 1 } else { 0 },
            req.id
        ],
    )?;

    get_account_by_id(conn, req.id)
}

pub fn set_account_active(conn: &Connection, id: i64, is_active: bool) -> AppResult<Account> {
    let existing = get_account_by_id(conn, id)?;
    if existing.is_locked && !is_active {
        return Err(AppError::Forbidden(
            "Locked system accounts cannot be deactivated.".to_string(),
        ));
    }
    if !is_active && is_account_linked(conn, id)? {
        return Err(AppError::Forbidden(
            "This account is currently assigned as a Linked Account or Tax Account. Reassign it before deactivating.".to_string(),
        ));
    }

    conn.execute(
        "UPDATE accounts SET is_active = ?1 WHERE id = ?2",
        params![if is_active { 1 } else { 0 }, id],
    )?;
    get_account_by_id(conn, id)
}

pub fn is_account_linked(conn: &Connection, id: i64) -> AppResult<bool> {
    let linked_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM linked_accounts WHERE account_id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    if linked_count > 0 {
        return Ok(true);
    }
    let tax_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tax_codes
         WHERE tax_collected_account_id = ?1 OR tax_paid_account_id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    Ok(tax_count > 0)
}

pub fn delete_account(conn: &Connection, id: i64) -> AppResult<()> {
    let acc = get_account_by_id(conn, id)?;
    if acc.is_locked {
        return Err(AppError::Forbidden(format!(
            "Account '{} {}' is a locked system account and cannot be deleted.",
            acc.code, acc.name
        )));
    }
    if is_account_linked(conn, id)? {
        return Err(AppError::Forbidden(format!(
            "Account '{} {}' is referenced in Linked Accounts or Tax Codes and cannot be deleted.",
            acc.code, acc.name
        )));
    }
    let child_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM accounts WHERE parent_id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    if child_count > 0 {
        return Err(AppError::Forbidden(
            "Cannot delete a Header account that still has child accounts.".to_string(),
        ));
    }
    let journal_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM journal_lines WHERE account_id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    if journal_count > 0 {
        return Err(AppError::Forbidden(
            "Cannot delete an account with posted journal entries. Deactivate it instead."
                .to_string(),
        ));
    }
    if acc.opening_balance != 0 || acc.current_balance != 0 {
        return Err(AppError::Forbidden(
            "Cannot delete an account with a non-zero balance. Clear its balance or deactivate it."
                .to_string(),
        ));
    }

    conn.execute("DELETE FROM accounts WHERE id = ?1", params![id])?;
    Ok(())
}

pub fn compute_opening_balance_summary(accounts: &[Account]) -> OpeningBalanceSummary {
    let mut total_assets: i64 = 0;
    let mut total_liabilities: i64 = 0;
    let mut total_equity: i64 = 0;
    let mut total_income: i64 = 0;
    let mut total_expenses: i64 = 0;

    for acc in accounts {
        if acc.account_type != "Detail" {
            continue;
        }
        match acc.classification.as_str() {
            "Asset" => total_assets = total_assets.saturating_add(acc.opening_balance),
            "Liability" => total_liabilities = total_liabilities.saturating_add(acc.opening_balance),
            "Equity" => total_equity = total_equity.saturating_add(acc.opening_balance),
            "Income" | "OtherIncome" => {
                total_income = total_income.saturating_add(acc.opening_balance)
            }
            "CostOfSales" | "Expense" | "OtherExpense" => {
                total_expenses = total_expenses.saturating_add(acc.opening_balance)
            }
            _ => {}
        }
    }

    let total_pnl_net = total_income.saturating_sub(total_expenses);
    // Fundamental accounting equation: Assets - (Liabilities + Equity + YTD Net P&L) = 0
    let rhs = total_liabilities
        .saturating_add(total_equity)
        .saturating_add(total_pnl_net);
    let amount_left_to_allocate = total_assets.saturating_sub(rhs);

    OpeningBalanceSummary {
        total_assets,
        total_liabilities,
        total_equity,
        total_pnl_net,
        amount_left_to_allocate,
        is_balanced: amount_left_to_allocate == 0,
    }
}

pub fn get_opening_balance_summary(conn: &Connection) -> AppResult<OpeningBalanceSummary> {
    let accounts = list_accounts(conn)?;
    Ok(compute_opening_balance_summary(&accounts))
}

pub fn save_opening_balances(
    conn: &mut Connection,
    updates: Vec<OpeningBalanceItem>,
) -> AppResult<OpeningBalanceSummary> {
    if let Some(lock_date) = crate::accounting::engine::get_latest_lock_date(conn)? {
        return Err(AppError::Forbidden(format!(
            "Cannot modify opening balances while fiscal period lock ({}) is active.",
            lock_date
        )));
    }
    let mut accounts = list_accounts(conn)?;
    let update_map: HashMap<i64, i64> = updates
        .into_iter()
        .map(|u| (u.account_id, u.opening_balance))
        .collect();

    // Validate all referenced IDs exist and are Detail accounts, then apply in-memory to check balance
    let mut deltas: Vec<(i64, i64, i64)> = Vec::new();
    for acc in &mut accounts {
        if let Some(&new_opening) = update_map.get(&acc.id) {
            if acc.account_type != "Detail" {
                return Err(AppError::Validation(format!(
                    "Cannot set opening balance on Header account '{} {}'.",
                    acc.code, acc.name
                )));
            }
            let delta = new_opening.saturating_sub(acc.opening_balance);
            acc.opening_balance = new_opening;
            acc.current_balance = acc.current_balance.saturating_add(delta);
            deltas.push((acc.id, new_opening, acc.current_balance));
        }
    }

    let summary = compute_opening_balance_summary(&accounts);
    if !summary.is_balanced {
        return Err(AppError::Validation(format!(
            "Opening balances are out of balance by {} minor units. Amount Left to be Allocated must equal 0.",
            summary.amount_left_to_allocate
        )));
    }

    let tx = conn.transaction()?;
    for (acc_id, new_opening, new_current) in deltas {
        tx.execute(
            "UPDATE accounts SET opening_balance = ?1, current_balance = ?2 WHERE id = ?3",
            params![new_opening, new_current, acc_id],
        )?;
    }
    tx.commit()?;

    Ok(summary)
}
