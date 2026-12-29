use crate::accounting::engine::{
    calc_discounted_line, check_period_lock, convert_foreign_to_base, next_sequence_in_table,
    post_journal_tx, require_linked_account, validate_date, PostJournalPayload, PostingLine,
    SequenceTarget,
};
use crate::error::{AppError, AppResult};
use crate::models::{CreatePurchaseRequest, Purchase, PurchaseDetail, PurchaseLine};
use crate::repositories::inventory_repo::{
    apply_stock_in_tx, apply_stock_out_tx, get_item_by_id, insert_movements_tx, PendingMovement,
};
use rusqlite::{params, Connection, OptionalExtension, Transaction};

fn purchase_prefix(doc_type: &str) -> AppResult<&'static str> {
    match doc_type {
        "Quote" => Ok("PQ"),
        "Order" => Ok("PO"),
        "Bill" => Ok("BILL"),
        "DebitNote" => Ok("DN"),
        other => Err(AppError::Validation(format!(
            "Invalid purchase document type '{}'.",
            other
        ))),
    }
}

pub fn get_next_purchase_no(conn: &Connection, doc_type: &str, date: &str) -> AppResult<String> {
    let prefix = purchase_prefix(doc_type)?;
    next_sequence_in_table(conn, SequenceTarget::Purchases, prefix, date)
}

fn load_tax_info(conn: &Connection, tax_code_id: Option<i64>) -> AppResult<(String, i64, Option<i64>)> {
    if let Some(id) = tax_code_id {
        let info: Option<(String, i64, Option<i64>)> = conn
            .query_row(
                "SELECT code, rate_bps, tax_paid_account_id FROM tax_codes WHERE id = ?1",
                params![id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .optional()?;
        info.ok_or_else(|| AppError::Validation(format!("Tax code #{} does not exist.", id)))
    } else {
        Ok((String::new(), 0, None))
    }
}

fn resolve_currency(
    conn: &Connection,
    currency_code: Option<&str>,
    exchange_rate_override: Option<i64>,
) -> AppResult<(String, i64)> {
    let code = currency_code
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_uppercase())
        .unwrap_or_else(|| "IDR".to_string());

    if let Some(rate) = exchange_rate_override {
        if rate <= 0 {
            return Err(AppError::Validation(
                "Exchange rate must be greater than zero.".to_string(),
            ));
        }
        return Ok((code, rate));
    }

    let rate: Option<i64> = conn
        .query_row(
            "SELECT exchange_rate_to_base FROM currencies WHERE code = ?1",
            params![code],
            |r| r.get(0),
        )
        .optional()?;

    Ok((code, rate.unwrap_or(10_000)))
}

fn map_purchase(row: &rusqlite::Row<'_>) -> rusqlite::Result<Purchase> {
    let total_amount: i64 = row.get(13)?;
    let foreign_raw: i64 = row.get(20)?;
    let foreign_total_amount = if foreign_raw == 0 { total_amount } else { foreign_raw };
    Ok(Purchase {
        id: row.get(0)?,
        bill_no: row.get(1)?,
        card_id: row.get(2)?,
        card_name: row.get(3)?,
        card_code: row.get(4)?,
        doc_type: row.get(5)?,
        layout: row.get(6)?,
        date: row.get(7)?,
        due_date: row.get(8)?,
        memo: row.get(9)?,
        is_tax_inclusive: row.get::<_, i64>(10)? != 0,
        subtotal: row.get(11)?,
        tax_total: row.get(12)?,
        total_amount,
        amount_paid: row.get(14)?,
        status: row.get(15)?,
        journal_entry_id: row.get(16)?,
        journal_no: row.get(17)?,
        currency_code: row.get(18)?,
        exchange_rate_to_base: row.get(19)?,
        foreign_total_amount,
    })
}

pub fn list_purchases(conn: &Connection) -> AppResult<Vec<Purchase>> {
    let mut stmt = conn.prepare(
        "SELECT p.id, p.bill_no, p.card_id, c.name, c.card_code,
                p.doc_type, p.layout, p.date, p.due_date, p.memo,
                p.is_tax_inclusive, p.subtotal, p.tax_total, p.total_amount,
                p.amount_paid, p.status, p.journal_entry_id, je.journal_no,
                p.currency_code, p.exchange_rate_to_base, p.foreign_total_amount
         FROM purchases p
         JOIN cards c ON c.id = p.card_id
         LEFT JOIN journal_entries je ON je.id = p.journal_entry_id
         ORDER BY p.date DESC, p.id DESC",
    )?;
    let rows = stmt.query_map([], map_purchase)?;
    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}

pub fn get_purchase_detail(conn: &Connection, id: i64) -> AppResult<PurchaseDetail> {
    let purchase = conn
        .query_row(
            "SELECT p.id, p.bill_no, p.card_id, c.name, c.card_code,
                    p.doc_type, p.layout, p.date, p.due_date, p.memo,
                    p.is_tax_inclusive, p.subtotal, p.tax_total, p.total_amount,
                    p.amount_paid, p.status, p.journal_entry_id, je.journal_no,
                    p.currency_code, p.exchange_rate_to_base, p.foreign_total_amount
             FROM purchases p
             JOIN cards c ON c.id = p.card_id
             LEFT JOIN journal_entries je ON je.id = p.journal_entry_id
             WHERE p.id = ?1",
            params![id],
            map_purchase,
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound(format!("Purchase #{} not found.", id)))?;

    let mut stmt = conn.prepare(
        "SELECT pl.id, pl.purchase_id, pl.item_id, i.item_code, i.name,
                pl.account_id, a.code, a.name, pl.description,
                pl.quantity, pl.unit_cost, pl.discount_bps,
                pl.tax_code_id, tc.code, pl.line_total
         FROM purchase_lines pl
         LEFT JOIN items i ON i.id = pl.item_id
         LEFT JOIN accounts a ON a.id = pl.account_id
         LEFT JOIN tax_codes tc ON tc.id = pl.tax_code_id
         WHERE pl.purchase_id = ?1
         ORDER BY pl.id ASC",
    )?;
    let rows = stmt.query_map(params![id], |r| {
        Ok(PurchaseLine {
            id: r.get(0)?,
            purchase_id: r.get(1)?,
            item_id: r.get(2)?,
            item_code: r.get(3)?,
            item_name: r.get(4)?,
            account_id: r.get(5)?,
            account_code: r.get(6)?,
            account_name: r.get(7)?,
            description: r.get(8)?,
            quantity: r.get(9)?,
            unit_cost: r.get(10)?,
            discount_bps: r.get(11)?,
            tax_code_id: r.get(12)?,
            tax_code: r.get(13)?,
            line_total: r.get(14)?,
        })
    })?;
    let mut lines = Vec::new();
    for r in rows {
        lines.push(r?);
    }

    Ok(PurchaseDetail { purchase, lines })
}

struct PreparedPurchaseLine {
    item_id: Option<i64>,
    account_id: Option<i64>,
    description: String,
    quantity: f64,
    unit_cost: i64,
    discount_bps: i64,
    tax_code_id: Option<i64>,
    net_amount: i64,
    tax_amount: i64,
    gross_amount: i64,
    tax_code_str: String,
    tax_paid_account_id: Option<i64>,
}

#[allow(clippy::too_many_arguments)]
fn post_purchase_accounting_tx(
    tx: &Transaction<'_>,
    doc_type: &str,
    layout: &str,
    bill_no: &str,
    card_id: i64,
    date: &str,
    memo: &str,
    allow_negative_stock: bool,
    prepared: &[PreparedPurchaseLine],
) -> AppResult<(i64, i64, i64, i64)> {
    let trade_creditors_acc = require_linked_account(tx, "trade_creditors", "Trade Creditors (AP)")?;
    let is_debit_note = doc_type == "DebitNote";

    let mut subtotal: i64 = 0;
    let mut tax_total: i64 = 0;
    let mut total_amount: i64 = 0;
    let mut posting_lines: Vec<PostingLine> = Vec::new();
    let mut pending_movements: Vec<PendingMovement> = Vec::new();

    for line in prepared {
        subtotal = subtotal.saturating_add(line.net_amount);
        tax_total = tax_total.saturating_add(line.tax_amount);
        total_amount = total_amount.saturating_add(line.gross_amount);

        // Resolve target Debit (or Credit for DebitNote) account
        let target_acc_id = if layout == "Item" {
            let item_id = line.item_id.ok_or_else(|| {
                AppError::Validation("Item layout lines must reference an Item.".to_string())
            })?;
            let item = get_item_by_id(tx, item_id)?;

            if item.is_inventoried {
                let asset_acc = item.asset_account_id.ok_or_else(|| {
                    AppError::Validation(format!(
                        "Item '{} {}' has no Inventory Asset Account configured.",
                        item.item_code, item.name
                    ))
                })?;

                if !is_debit_note {
                    let mov = apply_stock_in_tx(
                        tx,
                        &item,
                        date,
                        "Purchase",
                        bill_no,
                        line.quantity,
                        line.net_amount,
                    )?;
                    pending_movements.push(mov);
                } else {
                    let (_, _, mov) = apply_stock_out_tx(
                        tx,
                        &item,
                        date,
                        "PurchaseReturn",
                        bill_no,
                        line.quantity,
                        Some(line.net_amount),
                        allow_negative_stock,
                    )?;
                    pending_movements.push(mov);
                }
                asset_acc
            } else {
                item.cost_of_sales_account_id
                    .or(line.account_id)
                    .ok_or_else(|| {
                        AppError::Validation(format!(
                            "Non-inventoried item '{} {}' has no Cost/Expense Account configured.",
                            item.item_code, item.name
                        ))
                    })?
            }
        } else {
            line.account_id.ok_or_else(|| {
                AppError::Validation("Service layout lines must specify an Expense/Asset Account.".to_string())
            })?
        };

        if line.net_amount > 0 {
            posting_lines.push(PostingLine {
                account_id: target_acc_id,
                debit: if is_debit_note { 0 } else { line.net_amount },
                credit: if is_debit_note { line.net_amount } else { 0 },
                tax_code_id: line.tax_code_id,
                line_memo: line.description.clone(),
            });
        }

        if line.tax_amount > 0 {
            let tax_acc = line.tax_paid_account_id.ok_or_else(|| {
                AppError::Validation(format!(
                    "Tax code '{}' has no Linked Tax Paid Account configured.",
                    line.tax_code_str
                ))
            })?;
            posting_lines.push(PostingLine {
                account_id: tax_acc,
                debit: if is_debit_note { 0 } else { line.tax_amount },
                credit: if is_debit_note { line.tax_amount } else { 0 },
                tax_code_id: line.tax_code_id,
                line_memo: format!("{} Input VAT ({})", line.tax_code_str, bill_no),
            });
        }
    }

    if total_amount <= 0 {
        return Err(AppError::Validation(
            "Bill total amount must be greater than zero.".to_string(),
        ));
    }

    // Accounts Payable (Trade Creditors) control line
    posting_lines.push(PostingLine {
        account_id: trade_creditors_acc,
        debit: if is_debit_note { total_amount } else { 0 },
        credit: if is_debit_note { 0 } else { total_amount },
        tax_code_id: None,
        line_memo: format!("{} {}", if is_debit_note { "Debit Note" } else { "Purchase Bill" }, bill_no),
    });

    let journal_memo = if memo.trim().is_empty() {
        format!("{} {}", if is_debit_note { "Purchase Return" } else { "Purchase Bill" }, bill_no)
    } else {
        memo.trim().to_string()
    };

    let entry = post_journal_tx(
        tx,
        PostJournalPayload {
            journal_no: Some(bill_no.to_string()),
            number_prefix: if is_debit_note { "DN".to_string() } else { "BILL".to_string() },
            date: date.to_string(),
            reference_no: bill_no.to_string(),
            memo: journal_memo,
            source_module: "Purchases".to_string(),
            card_id: Some(card_id),
            lines: posting_lines,
        },
    )?;

    insert_movements_tx(tx, &pending_movements, Some(entry.id))?;

    Ok((subtotal, tax_total, total_amount, entry.id))
}

pub fn create_purchase(
    conn: &mut Connection,
    req: CreatePurchaseRequest,
) -> AppResult<PurchaseDetail> {
    let mut sync_req = req.clone();
    validate_date(&req.date)?;
    check_period_lock(conn, &req.date)?;
    let prefix = purchase_prefix(&req.doc_type)?;
    if req.layout != "Item" && req.layout != "Service" {
        return Err(AppError::Validation(
            "Layout must be 'Item' or 'Service'.".to_string(),
        ));
    }
    if req.lines.is_empty() {
        return Err(AppError::Validation(
            "Please enter at least one line item.".to_string(),
        ));
    }

    let tx = conn.transaction()?;

    let card_exists: i64 = tx.query_row(
        "SELECT COUNT(*) FROM cards WHERE id = ?1",
        params![req.card_id],
        |r| r.get(0),
    )?;
    if card_exists == 0 {
        return Err(AppError::Validation(format!(
            "Supplier card #{} does not exist.",
            req.card_id
        )));
    }

    let bill_no = match req.bill_no.as_deref().map(str::trim) {
        Some(s) if !s.is_empty() => s.to_uppercase(),
        _ => next_sequence_in_table(&tx, SequenceTarget::Purchases, prefix, &req.date)?,
    };

    let dup: i64 = tx.query_row(
        "SELECT COUNT(*) FROM purchases WHERE bill_no = ?1",
        params![bill_no],
        |r| r.get(0),
    )?;
    if dup > 0 {
        return Err(AppError::Conflict(format!(
            "Purchase document number '{}' already exists.",
            bill_no
        )));
    }

    let (currency_code, exchange_rate) = resolve_currency(
        &tx,
        req.currency_code.as_deref(),
        req.exchange_rate_to_base,
    )?;

    let mut prepared: Vec<PreparedPurchaseLine> = Vec::with_capacity(req.lines.len());
    let mut subtotal_acc: i64 = 0;
    let mut tax_acc: i64 = 0;
    let mut total_acc: i64 = 0;
    let mut foreign_total_acc: i64 = 0;

    for l in &req.lines {
        let (tc_code, rate_bps, paid_acc) = load_tax_info(&tx, l.tax_code_id)?;
        let (_f_net, f_tax, f_gross) = calc_discounted_line(
            l.quantity,
            l.unit_cost,
            l.discount_bps,
            rate_bps,
            req.is_tax_inclusive,
        )?;
        foreign_total_acc = foreign_total_acc.saturating_add(f_gross);

        let gross = convert_foreign_to_base(f_gross, exchange_rate)?;
        let tax = convert_foreign_to_base(f_tax, exchange_rate)?;
        let net = gross.saturating_sub(tax);
        let base_unit_cost = convert_foreign_to_base(l.unit_cost, exchange_rate)?;

        subtotal_acc = subtotal_acc.saturating_add(net);
        tax_acc = tax_acc.saturating_add(tax);
        total_acc = total_acc.saturating_add(gross);

        prepared.push(PreparedPurchaseLine {
            item_id: if req.layout == "Item" { l.item_id } else { None },
            account_id: if req.layout == "Service" { l.account_id } else { None },
            description: l.description.trim().to_string(),
            quantity: l.quantity,
            unit_cost: base_unit_cost,
            discount_bps: l.discount_bps,
            tax_code_id: l.tax_code_id,
            net_amount: net,
            tax_amount: tax,
            gross_amount: gross,
            tax_code_str: tc_code,
            tax_paid_account_id: paid_acc,
        });
    }

    let should_post = req.doc_type == "Bill" || req.doc_type == "DebitNote";
    let (subtotal, tax_total, total_amount, journal_entry_id, status) = if should_post {
        let (sub, tax, tot, je_id) = post_purchase_accounting_tx(
            &tx,
            &req.doc_type,
            &req.layout,
            &bill_no,
            req.card_id,
            &req.date,
            &req.memo,
            req.allow_negative_stock,
            &prepared,
        )?;
        let st = if req.doc_type == "DebitNote" {
            "Closed"
        } else {
            "Open"
        };
        (sub, tax, tot, Some(je_id), st)
    } else {
        (subtotal_acc, tax_acc, total_acc, None, "Open")
    };

    tx.execute(
        "INSERT INTO purchases (
            bill_no, card_id, doc_type, layout, date, due_date, memo,
            is_tax_inclusive, subtotal, tax_total, total_amount, amount_paid,
            status, journal_entry_id, currency_code, exchange_rate_to_base, foreign_total_amount
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 0, ?12, ?13, ?14, ?15, ?16)",
        params![
            bill_no,
            req.card_id,
            req.doc_type,
            req.layout,
            req.date.trim(),
            req.due_date.trim(),
            req.memo.trim(),
            if req.is_tax_inclusive { 1 } else { 0 },
            subtotal,
            tax_total,
            total_amount,
            status,
            journal_entry_id,
            currency_code,
            exchange_rate,
            foreign_total_acc
        ],
    )?;
    let purchase_id = tx.last_insert_rowid();

    for line in &prepared {
        tx.execute(
            "INSERT INTO purchase_lines (
                purchase_id, item_id, account_id, description, quantity,
                unit_cost, discount_bps, tax_code_id, line_total
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                purchase_id,
                line.item_id,
                line.account_id,
                line.description,
                line.quantity,
                line.unit_cost,
                line.discount_bps,
                line.tax_code_id,
                line.gross_amount
            ],
        )?;
    }

    sync_req.bill_no = Some(bill_no.clone());
    crate::sync::outbox::capture_mutation_on_conn(
        &tx,
        &bill_no,
        &crate::sync::outbox::SyncMutationPayload::CreatePurchase(sync_req),
    )?;
    tx.commit()?;
    get_purchase_detail(conn, purchase_id)
}

/// Converts a Purchase Quote or Order into a posted Purchase Bill atomically.
pub fn convert_purchase_to_bill(
    conn: &mut Connection,
    purchase_id: i64,
) -> AppResult<PurchaseDetail> {
    let existing = get_purchase_detail(conn, purchase_id)?;
    if existing.purchase.doc_type != "Quote" && existing.purchase.doc_type != "Order" {
        return Err(AppError::Validation(
            "Only Purchase Quotes and Orders can be converted into a Bill.".to_string(),
        ));
    }
    if existing.purchase.journal_entry_id.is_some() {
        return Err(AppError::Conflict(
            "This purchase document has already been posted.".to_string(),
        ));
    }

    let tx = conn.transaction()?;
    let new_bill_no =
        next_sequence_in_table(&tx, SequenceTarget::Purchases, "BILL", &existing.purchase.date)?;

    let mut prepared: Vec<PreparedPurchaseLine> = Vec::with_capacity(existing.lines.len());
    for l in &existing.lines {
        let (tc_code, rate_bps, paid_acc) = load_tax_info(&tx, l.tax_code_id)?;
        let (net, tax, gross) = calc_discounted_line(
            l.quantity,
            l.unit_cost,
            l.discount_bps,
            rate_bps,
            existing.purchase.is_tax_inclusive,
        )?;
        prepared.push(PreparedPurchaseLine {
            item_id: l.item_id,
            account_id: l.account_id,
            description: l.description.clone(),
            quantity: l.quantity,
            unit_cost: l.unit_cost,
            discount_bps: l.discount_bps,
            tax_code_id: l.tax_code_id,
            net_amount: net,
            tax_amount: tax,
            gross_amount: gross,
            tax_code_str: tc_code,
            tax_paid_account_id: paid_acc,
        });
    }

    let (subtotal, tax_total, total_amount, je_id) = post_purchase_accounting_tx(
        &tx,
        "Bill",
        &existing.purchase.layout,
        &new_bill_no,
        existing.purchase.card_id,
        &existing.purchase.date,
        &existing.purchase.memo,
        false,
        &prepared,
    )?;

    tx.execute(
        "UPDATE purchases
         SET bill_no = ?1, doc_type = 'Bill', subtotal = ?2, tax_total = ?3,
             total_amount = ?4, status = 'Open', journal_entry_id = ?5
         WHERE id = ?6",
        params![new_bill_no, subtotal, tax_total, total_amount, je_id, purchase_id],
    )?;

    tx.commit()?;
    get_purchase_detail(conn, purchase_id)
}
