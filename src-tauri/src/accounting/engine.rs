use crate::error::{AppError, AppResult};
use crate::models::JournalEntry;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Transaction};

#[derive(Debug, Clone)]
pub struct PostingLine {
    pub account_id: i64,
    pub debit: i64,
    pub credit: i64,
    pub tax_code_id: Option<i64>,
    pub line_memo: String,
}

#[derive(Debug, Clone)]
pub struct PostJournalPayload {
    pub journal_no: Option<String>,
    pub number_prefix: String,
    pub date: String,
    pub reference_no: String,
    pub memo: String,
    pub source_module: String,
    pub card_id: Option<i64>,
    pub lines: Vec<PostingLine>,
}

/// Computes the signed delta to apply to `accounts.current_balance` respecting normal balance rules.
/// - Debit-normal (Asset, CostOfSales, Expense, OtherExpense): balance += debit - credit
/// - Credit-normal (Liability, Equity, Income, OtherIncome): balance += credit - debit
pub fn normal_balance_delta(classification: &str, debit: i64, credit: i64) -> AppResult<i64> {
    match classification {
        "Asset" | "CostOfSales" | "Expense" | "OtherExpense" => debit
            .checked_sub(credit)
            .ok_or_else(|| AppError::Internal("Monetary arithmetic overflow".to_string())),
        "Liability" | "Equity" | "Income" | "OtherIncome" => credit
            .checked_sub(debit)
            .ok_or_else(|| AppError::Internal("Monetary arithmetic overflow".to_string())),
        other => Err(AppError::Validation(format!(
            "Unknown account classification '{}'.",
            other
        ))),
    }
}

/// Pure integer minor-unit tax split (zero floating-point math).
/// Returns `(net_amount, tax_amount, gross_amount)`.
pub fn split_tax_integer(
    amount_minor: i64,
    rate_bps: i64,
    tax_inclusive: bool,
) -> AppResult<(i64, i64, i64)> {
    if amount_minor < 0 {
        return Err(AppError::Validation(
            "Allocation amount must be non-negative.".to_string(),
        ));
    }
    if rate_bps <= 0 || amount_minor == 0 {
        return Ok((amount_minor, 0, amount_minor));
    }

    let amt = amount_minor as i128;
    let bps = rate_bps as i128;

    if tax_inclusive {
        let denom = 10_000_i128 + bps;
        let net_128 = (amt * 10_000_i128 + (denom / 2)) / denom;
        let net = i64::try_from(net_128)
            .map_err(|_| AppError::Internal("Tax calculation overflow".to_string()))?;
        let tax = amount_minor
            .checked_sub(net)
            .ok_or_else(|| AppError::Internal("Tax calculation overflow".to_string()))?;
        Ok((net, tax, amount_minor))
    } else {
        let tax_128 = (amt * bps + 5_000_i128) / 10_000_i128;
        let tax = i64::try_from(tax_128)
            .map_err(|_| AppError::Internal("Tax calculation overflow".to_string()))?;
        let gross = amount_minor
            .checked_add(tax)
            .ok_or_else(|| AppError::Internal("Tax calculation overflow".to_string()))?;
        Ok((amount_minor, tax, gross))
    }
}

/// Converts a quantity (up to 4 decimal places) to scaled integer `qty * 10_000` for exact i128 monetary math.
pub fn scale_qty(qty: f64) -> AppResult<i128> {
    if !qty.is_finite() {
        return Err(AppError::Validation("Quantity must be a finite number.".to_string()));
    }
    let scaled = (qty * 10_000.0).round() as i128;
    Ok(scaled)
}

/// Computes `round(qty * unit_price)` in integer minor units using fixed-point i128 arithmetic.
pub fn mul_qty_price(qty: f64, unit_price_minor: i64) -> AppResult<i64> {
    let q = scale_qty(qty)?;
    let product = q * (unit_price_minor as i128);
    let rounded = if product >= 0 {
        (product + 5_000) / 10_000
    } else {
        (product - 5_000) / 10_000
    };
    i64::try_from(rounded)
        .map_err(|_| AppError::Internal("Line amount arithmetic overflow".to_string()))
}

/// Computes integer line net, tax, and gross with basis-point discount (`discount_bps` in 0..=10000).
pub fn calc_discounted_line(
    qty: f64,
    unit_price_minor: i64,
    discount_bps: i64,
    tax_rate_bps: i64,
    is_tax_inclusive: bool,
) -> AppResult<(i64, i64, i64)> {
    if qty <= 0.0 {
        return Err(AppError::Validation(
            "Line quantity must be greater than zero.".to_string(),
        ));
    }
    if unit_price_minor < 0 {
        return Err(AppError::Validation(
            "Unit price cannot be negative.".to_string(),
        ));
    }
    if !(0..=10_000).contains(&discount_bps) {
        return Err(AppError::Validation(
            "Discount must be between 0% and 100%.".to_string(),
        ));
    }

    let raw = mul_qty_price(qty, unit_price_minor)?;
    let disc_128 = ((raw as i128) * (discount_bps as i128) + 5_000) / 10_000;
    let disc = i64::try_from(disc_128)
        .map_err(|_| AppError::Internal("Discount arithmetic overflow".to_string()))?;
    let after_disc = raw.saturating_sub(disc);
    split_tax_integer(after_disc, tax_rate_bps, is_tax_inclusive)
}

/// Computes Moving Average Cost `round(total_value / qty)` in integer minor units using i128 arithmetic.
pub fn calc_moving_average_cost(total_value_minor: i64, qty: f64) -> AppResult<i64> {
    let q = scale_qty(qty)?;
    if q <= 0 || total_value_minor <= 0 {
        return Ok(0);
    }
    let avg_128 = ((total_value_minor as i128) * 10_000 + (q / 2)) / q;
    i64::try_from(avg_128)
        .map_err(|_| AppError::Internal("Average cost arithmetic overflow".to_string()))
}

/// Converts a foreign-currency minor-unit amount to base-currency minor units using pure `i128` math.
/// `rate_scaled_10000` is the exchange rate to base currency scaled by 10,000 (4 decimal places).
/// Base currency has `rate_scaled_10000 = 10_000` (1.0000).
pub fn convert_foreign_to_base(amount_minor: i64, rate_scaled_10000: i64) -> AppResult<i64> {
    if rate_scaled_10000 <= 0 {
        return Err(AppError::Validation(
            "Exchange rate must be greater than zero.".to_string(),
        ));
    }
    if rate_scaled_10000 == 10_000 || amount_minor == 0 {
        return Ok(amount_minor);
    }
    let product = (amount_minor as i128) * (rate_scaled_10000 as i128);
    let rounded = if product >= 0 {
        (product + 5_000) / 10_000
    } else {
        (product - 5_000) / 10_000
    };
    i64::try_from(rounded)
        .map_err(|_| AppError::Internal("Currency conversion arithmetic overflow".to_string()))
}

/// Returns the latest active fiscal period lock date (YYYY-MM-DD), if any.
pub fn get_latest_lock_date(conn: &Connection) -> AppResult<Option<String>> {
    let lock_date: Option<String> = conn
        .query_row("SELECT MAX(lock_date) FROM fiscal_locks", [], |r| r.get(0))
        .optional()?
        .flatten();
    Ok(lock_date)
}

/// Enforces fiscal period locks: rejects posting, editing, or voiding on or before `MAX(lock_date)`.
pub fn check_period_lock(conn: &Connection, date: &str) -> AppResult<()> {
    if let Some(lock_date) = get_latest_lock_date(conn)? {
        if date.trim() <= lock_date.as_str() {
            return Err(AppError::Forbidden(format!(
                "Fiscal period is locked through {}. Transactions dated on or before {} cannot be posted or voided.",
                lock_date, lock_date
            )));
        }
    }
    Ok(())
}

fn extract_year(date: &str) -> String {
    let trimmed = date.trim();
    if trimmed.len() >= 4 && trimmed[0..4].chars().all(|c| c.is_ascii_digit()) {
        trimmed[0..4].to_string()
    } else {
        Utc::now().format("%Y").to_string()
    }
}

/// Whitelisted document sequence targets (prevents any dynamic SQL interpolation).
#[derive(Debug, Clone, Copy)]
pub enum SequenceTarget {
    JournalEntries,
    Sales,
    Purchases,
    Payments,
}

/// Generates the next sequential number in a whitelisted table.
/// - In `standalone` / `admin_server` mode: `{PREFIX}-{YYYY}-NNNN`
/// - In `client` mode: `{PREFIX}-{DEVICE_PREFIX}-NNNN` (anti-collision offline numbering)
pub fn next_sequence_in_table(
    conn: &Connection,
    target: SequenceTarget,
    prefix: &str,
    date: &str,
) -> AppResult<String> {
    let clean_prefix = prefix.trim().to_uppercase();
    let client_prefix: Option<String> = conn
        .query_row(
            "SELECT mode, device_prefix FROM sync_config WHERE id = 1",
            [],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
        )
        .optional()?
        .and_then(|(mode, dev_prefix)| {
            let trimmed = dev_prefix.trim().to_ascii_uppercase();
            if mode == "client" && !trimmed.is_empty() {
                Some(trimmed)
            } else {
                None
            }
        });

    let segment = client_prefix.unwrap_or_else(|| extract_year(date));
    let pattern = format!("{}-{}-%", clean_prefix, segment);
    let prefix_head = format!("{}-{}-", clean_prefix, segment);

    let sql = match target {
        SequenceTarget::JournalEntries => {
            "SELECT journal_no FROM journal_entries WHERE journal_no LIKE ?1"
        }
        SequenceTarget::Sales => "SELECT invoice_no FROM sales WHERE invoice_no LIKE ?1",
        SequenceTarget::Purchases => "SELECT bill_no FROM purchases WHERE bill_no LIKE ?1",
        SequenceTarget::Payments => "SELECT payment_no FROM payments WHERE payment_no LIKE ?1",
    };

    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map(params![pattern], |r| r.get::<_, String>(0))?;

    let mut max_seq: u64 = 0;
    for row in rows {
        let doc_no = row?;
        if let Some(suffix) = doc_no.strip_prefix(&prefix_head) {
            if let Ok(seq) = suffix.parse::<u64>() {
                if seq > max_seq {
                    max_seq = seq;
                }
            }
        }
    }

    Ok(format!("{}-{}-{:04}", clean_prefix, segment, max_seq + 1))
}

/// Generates the next sequential document number in `journal_entries`, e.g. `GJ-2026-0001`.
pub fn next_document_number(conn: &Connection, prefix: &str, date: &str) -> AppResult<String> {
    next_sequence_in_table(conn, SequenceTarget::JournalEntries, prefix, date)
}

pub fn validate_date(date: &str) -> AppResult<()> {
    let d = date.trim();
    if d.len() != 10
        || d.as_bytes()[4] != b'-'
        || d.as_bytes()[7] != b'-'
        || !d[0..4].chars().all(|c| c.is_ascii_digit())
        || !d[5..7].chars().all(|c| c.is_ascii_digit())
        || !d[8..10].chars().all(|c| c.is_ascii_digit())
    {
        return Err(AppError::Validation(
            "Date must be formatted as YYYY-MM-DD.".to_string(),
        ));
    }
    Ok(())
}

/// Resolves a configured `linked_accounts` account_id by `link_key`.
pub fn require_linked_account(conn: &Connection, link_key: &str, label: &str) -> AppResult<i64> {
    let acc_id: Option<i64> = conn
        .query_row(
            "SELECT account_id FROM linked_accounts WHERE link_key = ?1",
            params![link_key],
            |r| r.get(0),
        )
        .optional()?
        .flatten();
    acc_id.ok_or_else(|| {
        AppError::Validation(format!(
            "Linked account '{}' ({}) is not configured. Please assign it in Settings -> Linked Accounts.",
            label, link_key
        ))
    })
}

/// Posts a double-entry journal inside an EXISTING SQLite transaction so higher-level
/// modules (Sales, Purchases, Inventory, Payments) remain 100% atomic with the ledger.
pub fn post_journal_tx(
    tx: &Transaction<'_>,
    payload: PostJournalPayload,
) -> AppResult<JournalEntry> {
    validate_date(&payload.date)?;
    check_period_lock(tx, &payload.date)?;

    if payload.lines.len() < 2 {
        return Err(AppError::Validation(
            "A journal entry must contain at least 2 lines.".to_string(),
        ));
    }

    let mut total_debit: i64 = 0;
    let mut total_credit: i64 = 0;

    for (idx, line) in payload.lines.iter().enumerate() {
        if line.debit < 0 || line.credit < 0 {
            return Err(AppError::Validation(format!(
                "Line {}: debit and credit values cannot be negative.",
                idx + 1
            )));
        }
        if line.debit > 0 && line.credit > 0 {
            return Err(AppError::Validation(format!(
                "Line {}: cannot have both debit and credit values on the same line.",
                idx + 1
            )));
        }
        if line.debit == 0 && line.credit == 0 {
            return Err(AppError::Validation(format!(
                "Line {}: must have a positive debit or credit amount.",
                idx + 1
            )));
        }
        total_debit = total_debit
            .checked_add(line.debit)
            .ok_or_else(|| AppError::Internal("Total debit overflow".to_string()))?;
        total_credit = total_credit
            .checked_add(line.credit)
            .ok_or_else(|| AppError::Internal("Total credit overflow".to_string()))?;
    }

    if total_debit == 0 {
        return Err(AppError::Validation(
            "Total journal amount must be greater than zero.".to_string(),
        ));
    }
    if total_debit != total_credit {
        return Err(AppError::Validation(format!(
            "Journal entry is out of balance: Total Debit ({}) != Total Credit ({}).",
            total_debit, total_credit
        )));
    }

    if let Some(cid) = payload.card_id {
        let card_exists: i64 = tx.query_row(
            "SELECT COUNT(*) FROM cards WHERE id = ?1",
            params![cid],
            |r| r.get(0),
        )?;
        if card_exists == 0 {
            return Err(AppError::Validation(format!(
                "Card #{} does not exist.",
                cid
            )));
        }
    }

    let mut resolved_classifications: Vec<String> = Vec::with_capacity(payload.lines.len());
    for (idx, line) in payload.lines.iter().enumerate() {
        let acc_info: Option<(String, String, String, String, i64)> = tx
            .query_row(
                "SELECT code, name, account_type, classification, is_active FROM accounts WHERE id = ?1",
                params![line.account_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
            )
            .optional()?;

        let (acc_code, acc_name, acc_type, classification, is_active) =
            acc_info.ok_or_else(|| {
                AppError::Validation(format!(
                    "Line {}: account #{} does not exist.",
                    idx + 1,
                    line.account_id
                ))
            })?;

        if acc_type != "Detail" {
            return Err(AppError::Validation(format!(
                "Line {}: cannot post to Header account '{} {}'. Only Detail accounts are postable.",
                idx + 1,
                acc_code,
                acc_name
            )));
        }
        if is_active == 0 {
            return Err(AppError::Validation(format!(
                "Line {}: cannot post to inactive account '{} {}'.",
                idx + 1,
                acc_code,
                acc_name
            )));
        }

        if let Some(tc_id) = line.tax_code_id {
            let tc_exists: i64 = tx.query_row(
                "SELECT COUNT(*) FROM tax_codes WHERE id = ?1",
                params![tc_id],
                |r| r.get(0),
            )?;
            if tc_exists == 0 {
                return Err(AppError::Validation(format!(
                    "Line {}: tax code #{} does not exist.",
                    idx + 1,
                    tc_id
                )));
            }
        }

        resolved_classifications.push(classification);
    }

    let journal_no = match payload.journal_no.as_deref().map(str::trim) {
        Some(s) if !s.is_empty() => s.to_string(),
        _ => next_document_number(tx, &payload.number_prefix, &payload.date)?,
    };

    let dup_jno: i64 = tx.query_row(
        "SELECT COUNT(*) FROM journal_entries WHERE journal_no = ?1",
        params![journal_no],
        |r| r.get(0),
    )?;
    if dup_jno > 0 {
        return Err(AppError::Conflict(format!(
            "Document number '{}' already exists.",
            journal_no
        )));
    }

    let created_at = Utc::now().to_rfc3339();
    let source_module = if payload.source_module.trim().is_empty() {
        "General".to_string()
    } else {
        payload.source_module.trim().to_string()
    };

    tx.execute(
        "INSERT INTO journal_entries (
            journal_no, date, reference_no, memo, source_module, card_id, status, is_posted, created_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'Posted', 1, ?7)",
        params![
            journal_no,
            payload.date.trim(),
            payload.reference_no.trim(),
            payload.memo.trim(),
            source_module,
            payload.card_id,
            created_at
        ],
    )?;
    let entry_id = tx.last_insert_rowid();

    for (line, classification) in payload.lines.iter().zip(resolved_classifications.iter()) {
        tx.execute(
            "INSERT INTO journal_lines (
                journal_entry_id, account_id, debit, credit, tax_code_id, line_memo, is_reconciled, reconciliation_id
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, NULL)",
            params![
                entry_id,
                line.account_id,
                line.debit,
                line.credit,
                line.tax_code_id,
                line.line_memo.trim()
            ],
        )?;

        let delta = normal_balance_delta(classification, line.debit, line.credit)?;
        tx.execute(
            "UPDATE accounts SET current_balance = current_balance + ?1 WHERE id = ?2",
            params![delta, line.account_id],
        )?;
    }

    Ok(JournalEntry {
        id: entry_id,
        journal_no,
        date: payload.date.trim().to_string(),
        reference_no: payload.reference_no.trim().to_string(),
        memo: payload.memo.trim().to_string(),
        source_module,
        card_id: payload.card_id,
        status: "Posted".to_string(),
        is_posted: true,
        created_at,
    })
}

/// Standalone atomic wrapper around `post_journal_tx`.
#[allow(dead_code)]
pub fn post_journal(conn: &mut Connection, payload: PostJournalPayload) -> AppResult<JournalEntry> {
    let tx = conn.transaction()?;
    let entry = post_journal_tx(&tx, payload)?;
    tx.commit()?;
    Ok(entry)
}

/// Voids a posted journal entry if none of its lines are reconciled, rolling back
/// `accounts.current_balance` atomically while preserving the full audit record.
pub fn void_journal(conn: &mut Connection, entry_id: i64) -> AppResult<JournalEntry> {
    let tx = conn.transaction()?;

    let entry: Option<JournalEntry> = tx
        .query_row(
            "SELECT id, journal_no, date, reference_no, memo, source_module, card_id, status, is_posted, created_at
             FROM journal_entries WHERE id = ?1",
            params![entry_id],
            |r| {
                Ok(JournalEntry {
                    id: r.get(0)?,
                    journal_no: r.get(1)?,
                    date: r.get(2)?,
                    reference_no: r.get(3)?,
                    memo: r.get(4)?,
                    source_module: r.get(5)?,
                    card_id: r.get(6)?,
                    status: r.get(7)?,
                    is_posted: r.get::<_, i64>(8)? != 0,
                    created_at: r.get(9)?,
                })
            },
        )
        .optional()?;

    let mut entry = entry.ok_or_else(|| {
        AppError::NotFound(format!("Journal entry #{} not found.", entry_id))
    })?;

    if entry.status == "Void" {
        return Err(AppError::Conflict(format!(
            "Journal entry '{}' is already voided.",
            entry.journal_no
        )));
    }

    check_period_lock(&tx, &entry.date)?;

    // Guard: never void a Year-End Closing journal entry
    let is_closing_lock: i64 = tx.query_row(
        "SELECT COUNT(*) FROM fiscal_locks WHERE closing_journal_id = ?1",
        params![entry_id],
        |r| r.get(0),
    )?;
    if entry.source_module == "YearEndClosing" || is_closing_lock > 0 {
        return Err(AppError::Forbidden(format!(
            "Cannot void Year-End Closing journal '{}'.",
            entry.journal_no
        )));
    }

    let reconciled_count: i64 = tx.query_row(
        "SELECT COUNT(*) FROM journal_lines WHERE journal_entry_id = ?1 AND is_reconciled = 1",
        params![entry_id],
        |r| r.get(0),
    )?;
    if reconciled_count > 0 {
        return Err(AppError::Forbidden(format!(
            "Cannot void '{}' because one or more lines have already been reconciled in Bank Reconciliation.",
            entry.journal_no
        )));
    }

    // Guard: Linked Sales document check (block if payments are allocated; else mark Void)
    let linked_sale: Option<(i64, String, i64)> = tx
        .query_row(
            "SELECT id, invoice_no, amount_paid FROM sales WHERE journal_entry_id = ?1",
            params![entry_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?;
    if let Some((sale_id, inv_no, amount_paid)) = linked_sale {
        let alloc_count: i64 = tx.query_row(
            "SELECT COUNT(*) FROM payment_allocations WHERE sale_id = ?1",
            params![sale_id],
            |r| r.get(0),
        )?;
        if amount_paid > 0 || alloc_count > 0 {
            return Err(AppError::Forbidden(format!(
                "Cannot void Sales Invoice '{}' because it has active customer payment allocations. Void the payment receipt first.",
                inv_no
            )));
        }
        tx.execute(
            "UPDATE sales SET status = 'Void' WHERE id = ?1",
            params![sale_id],
        )?;
    }

    // Guard: Linked Purchase document check (block if bill payments are allocated; else mark Void)
    let linked_purchase: Option<(i64, String, i64)> = tx
        .query_row(
            "SELECT id, bill_no, amount_paid FROM purchases WHERE journal_entry_id = ?1",
            params![entry_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?;
    if let Some((purchase_id, bill_no, amount_paid)) = linked_purchase {
        let alloc_count: i64 = tx.query_row(
            "SELECT COUNT(*) FROM payment_allocations WHERE purchase_id = ?1",
            params![purchase_id],
            |r| r.get(0),
        )?;
        if amount_paid > 0 || alloc_count > 0 {
            return Err(AppError::Forbidden(format!(
                "Cannot void Purchase Bill '{}' because it has active supplier payment allocations. Void the bill payment first.",
                bill_no
            )));
        }
        tx.execute(
            "UPDATE purchases SET status = 'Void' WHERE id = ?1",
            params![purchase_id],
        )?;
    }

    // Synchronization: If voiding a Payment (CustomerReceipt / SupplierPayment), roll back allocations
    let linked_payment_id: Option<i64> = tx
        .query_row(
            "SELECT id FROM payments WHERE journal_entry_id = ?1",
            params![entry_id],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(payment_id) = linked_payment_id {
        let allocs: Vec<(Option<i64>, Option<i64>, i64)> = {
            let mut stmt = tx.prepare(
                "SELECT sale_id, purchase_id, amount_applied
                 FROM payment_allocations
                 WHERE payment_id = ?1",
            )?;
            let rows = stmt.query_map(params![payment_id], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?))
            })?;
            let mut list = Vec::new();
            for row in rows {
                list.push(row?);
            }
            list
        };
        for (sale_id_opt, purchase_id_opt, applied) in allocs {
            if let Some(sid) = sale_id_opt {
                tx.execute(
                    "UPDATE sales
                     SET amount_paid = MAX(0, amount_paid - ?1),
                         status = CASE WHEN status = 'Void' THEN 'Void' ELSE 'Open' END
                     WHERE id = ?2",
                    params![applied, sid],
                )?;
            }
            if let Some(pid) = purchase_id_opt {
                tx.execute(
                    "UPDATE purchases
                     SET amount_paid = MAX(0, amount_paid - ?1),
                         status = CASE WHEN status = 'Void' THEN 'Void' ELSE 'Open' END
                     WHERE id = ?2",
                    params![applied, pid],
                )?;
            }
        }
        tx.execute(
            "DELETE FROM payment_allocations WHERE payment_id = ?1",
            params![payment_id],
        )?;
    }

    // Synchronization: Reverse any Inventory movements generated by this journal entry
    let inv_movements: Vec<(i64, f64, i64, i64)> = {
        let mut stmt = tx.prepare(
            "SELECT item_id, quantity_change, unit_cost, total_cost_change
             FROM inventory_movements
             WHERE journal_entry_id = ?1
             ORDER BY id DESC",
        )?;
        let rows = stmt.query_map(params![entry_id], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?))
        })?;
        let mut list = Vec::new();
        for row in rows {
            list.push(row?);
        }
        list
    };
    for (item_id, qty_change, unit_cost, cost_change) in inv_movements {
        let (cur_qty, cur_val, cur_avg): (f64, i64, i64) = tx.query_row(
            "SELECT quantity_on_hand, total_value, average_cost FROM items WHERE id = ?1",
            params![item_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )?;
        let rev_qty_raw = cur_qty - qty_change;
        if rev_qty_raw < -1e-6 {
            return Err(AppError::Forbidden(format!(
                "Cannot void '{}' because stock from this transaction has already been consumed/sold.",
                entry.journal_no
            )));
        }
        let new_qty = if rev_qty_raw.abs() < 1e-9 {
            0.0
        } else {
            rev_qty_raw
        };
        let new_val = if new_qty == 0.0 {
            0
        } else {
            cur_val.saturating_sub(cost_change).max(0)
        };
        let new_avg = if new_qty > 1e-6 && new_val > 0 {
            calc_moving_average_cost(new_val, new_qty)?
        } else if new_qty <= 1e-6 {
            0
        } else {
            cur_avg
        };

        tx.execute(
            "UPDATE items SET quantity_on_hand = ?1, average_cost = ?2, total_value = ?3 WHERE id = ?4",
            params![new_qty, new_avg, new_val, item_id],
        )?;
        tx.execute(
            "INSERT INTO inventory_movements (
                item_id, date, movement_type, reference_no,
                quantity_change, unit_cost, total_cost_change,
                balance_qty, balance_avg_cost, journal_entry_id
             ) VALUES (?1, ?2, 'Adjustment', ?3, ?4, ?5, ?6, ?7, ?8, NULL)",
            params![
                item_id,
                entry.date,
                format!("VOID-{}", entry.journal_no),
                -qty_change,
                unit_cost,
                -cost_change,
                new_qty,
                new_avg
            ],
        )?;
    }

    let lines: Vec<(i64, i64, i64, String)> = {
        let mut stmt = tx.prepare(
            "SELECT jl.account_id, jl.debit, jl.credit, a.classification
             FROM journal_lines jl
             JOIN accounts a ON a.id = jl.account_id
             WHERE jl.journal_entry_id = ?1",
        )?;
        let rows = stmt.query_map(params![entry_id], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?))
        })?;
        let mut list = Vec::new();
        for row in rows {
            list.push(row?);
        }
        list
    };

    for (account_id, debit, credit, classification) in lines {
        let delta = normal_balance_delta(&classification, debit, credit)?;
        tx.execute(
            "UPDATE accounts SET current_balance = current_balance - ?1 WHERE id = ?2",
            params![delta, account_id],
        )?;
    }

    tx.execute(
        "UPDATE journal_entries SET status = 'Void', is_posted = 0 WHERE id = ?1",
        params![entry_id],
    )?;

    tx.commit()?;

    entry.status = "Void".to_string();
    entry.is_posted = false;
    Ok(entry)
}
