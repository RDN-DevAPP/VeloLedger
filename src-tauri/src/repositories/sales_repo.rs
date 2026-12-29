use crate::accounting::engine::{
    calc_discounted_line, check_period_lock, convert_foreign_to_base, mul_qty_price,
    next_sequence_in_table, post_journal_tx, require_linked_account, validate_date,
    PostJournalPayload, PostingLine, SequenceTarget,
};
use crate::error::{AppError, AppResult};
use crate::models::{CreateSaleRequest, Sale, SaleDetail, SaleLine};
use crate::repositories::inventory_repo::{
    apply_stock_in_tx, apply_stock_out_tx, get_item_by_id, insert_movements_tx, PendingMovement,
};
use rusqlite::{params, Connection, OptionalExtension, Transaction};

fn sale_prefix(doc_type: &str) -> AppResult<&'static str> {
    match doc_type {
        "Quote" => Ok("QT"),
        "Order" => Ok("SO"),
        "Invoice" => Ok("INV"),
        "CreditNote" => Ok("CN"),
        other => Err(AppError::Validation(format!(
            "Invalid sale document type '{}'.",
            other
        ))),
    }
}

pub fn get_next_sale_no(conn: &Connection, doc_type: &str, date: &str) -> AppResult<String> {
    let prefix = sale_prefix(doc_type)?;
    next_sequence_in_table(conn, SequenceTarget::Sales, prefix, date)
}

fn load_tax_info(conn: &Connection, tax_code_id: Option<i64>) -> AppResult<(String, i64, Option<i64>)> {
    if let Some(id) = tax_code_id {
        let info: Option<(String, i64, Option<i64>)> = conn
            .query_row(
                "SELECT code, rate_bps, tax_collected_account_id FROM tax_codes WHERE id = ?1",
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

fn map_sale(row: &rusqlite::Row<'_>) -> rusqlite::Result<Sale> {
    let total_amount: i64 = row.get(13)?;
    let foreign_raw: i64 = row.get(20)?;
    let foreign_total_amount = if foreign_raw == 0 { total_amount } else { foreign_raw };
    Ok(Sale {
        id: row.get(0)?,
        invoice_no: row.get(1)?,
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

pub fn list_sales(conn: &Connection) -> AppResult<Vec<Sale>> {
    let mut stmt = conn.prepare(
        "SELECT s.id, s.invoice_no, s.card_id, c.name, c.card_code,
                s.doc_type, s.layout, s.date, s.due_date, s.memo,
                s.is_tax_inclusive, s.subtotal, s.tax_total, s.total_amount,
                s.amount_paid, s.status, s.journal_entry_id, je.journal_no,
                s.currency_code, s.exchange_rate_to_base, s.foreign_total_amount
         FROM sales s
         JOIN cards c ON c.id = s.card_id
         LEFT JOIN journal_entries je ON je.id = s.journal_entry_id
         ORDER BY s.date DESC, s.id DESC",
    )?;
    let rows = stmt.query_map([], map_sale)?;
    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}

pub fn get_sale_detail(conn: &Connection, id: i64) -> AppResult<SaleDetail> {
    let sale = conn
        .query_row(
            "SELECT s.id, s.invoice_no, s.card_id, c.name, c.card_code,
                    s.doc_type, s.layout, s.date, s.due_date, s.memo,
                    s.is_tax_inclusive, s.subtotal, s.tax_total, s.total_amount,
                    s.amount_paid, s.status, s.journal_entry_id, je.journal_no,
                    s.currency_code, s.exchange_rate_to_base, s.foreign_total_amount
             FROM sales s
             JOIN cards c ON c.id = s.card_id
             LEFT JOIN journal_entries je ON je.id = s.journal_entry_id
             WHERE s.id = ?1",
            params![id],
            map_sale,
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound(format!("Sale #{} not found.", id)))?;

    let mut stmt = conn.prepare(
        "SELECT sl.id, sl.sale_id, sl.item_id, i.item_code, i.name,
                sl.account_id, a.code, a.name, sl.description,
                sl.quantity, sl.unit_price, sl.discount_bps,
                sl.tax_code_id, tc.code, sl.line_total, sl.cogs_unit_cost
         FROM sale_lines sl
         LEFT JOIN items i ON i.id = sl.item_id
         LEFT JOIN accounts a ON a.id = sl.account_id
         LEFT JOIN tax_codes tc ON tc.id = sl.tax_code_id
         WHERE sl.sale_id = ?1
         ORDER BY sl.id ASC",
    )?;
    let rows = stmt.query_map(params![id], |r| {
        Ok(SaleLine {
            id: r.get(0)?,
            sale_id: r.get(1)?,
            item_id: r.get(2)?,
            item_code: r.get(3)?,
            item_name: r.get(4)?,
            account_id: r.get(5)?,
            account_code: r.get(6)?,
            account_name: r.get(7)?,
            description: r.get(8)?,
            quantity: r.get(9)?,
            unit_price: r.get(10)?,
            discount_bps: r.get(11)?,
            tax_code_id: r.get(12)?,
            tax_code: r.get(13)?,
            line_total: r.get(14)?,
            cogs_unit_cost: r.get(15)?,
        })
    })?;
    let mut lines = Vec::new();
    for r in rows {
        lines.push(r?);
    }

    Ok(SaleDetail { sale, lines })
}

struct PreparedSaleLine {
    item_id: Option<i64>,
    account_id: Option<i64>,
    description: String,
    quantity: f64,
    unit_price: i64,
    discount_bps: i64,
    tax_code_id: Option<i64>,
    net_amount: i64,
    tax_amount: i64,
    gross_amount: i64,
    tax_code_str: String,
    tax_collected_account_id: Option<i64>,
    cogs_unit_cost: i64,
}

#[allow(clippy::too_many_arguments)]
fn post_sale_accounting_tx(
    tx: &Transaction<'_>,
    doc_type: &str,
    layout: &str,
    invoice_no: &str,
    card_id: i64,
    date: &str,
    memo: &str,
    allow_negative_stock: bool,
    prepared: &mut [PreparedSaleLine],
) -> AppResult<(i64, i64, i64, i64)> {
    let trade_debtors_acc = require_linked_account(tx, "trade_debtors", "Trade Debtors (AR)")?;
    let is_credit_note = doc_type == "CreditNote";

    let mut subtotal: i64 = 0;
    let mut tax_total: i64 = 0;
    let mut total_amount: i64 = 0;
    let mut posting_lines: Vec<PostingLine> = Vec::new();
    let mut pending_movements: Vec<PendingMovement> = Vec::new();

    for line in prepared.iter_mut() {
        subtotal = subtotal.saturating_add(line.net_amount);
        tax_total = tax_total.saturating_add(line.tax_amount);
        total_amount = total_amount.saturating_add(line.gross_amount);

        // Resolve income account
        let income_acc_id = if layout == "Item" {
            let item_id = line.item_id.ok_or_else(|| {
                AppError::Validation("Item layout lines must reference an Item.".to_string())
            })?;
            let item = get_item_by_id(tx, item_id)?;
            let inc_acc = item.income_account_id.ok_or_else(|| {
                AppError::Validation(format!(
                    "Item '{} {}' has no Income Account configured.",
                    item.item_code, item.name
                ))
            })?;

            // Perpetual inventory COGS movement if inventoried
            if item.is_inventoried {
                let cogs_acc = item.cost_of_sales_account_id.ok_or_else(|| {
                    AppError::Validation(format!(
                        "Item '{} {}' has no Cost of Sales Account configured.",
                        item.item_code, item.name
                    ))
                })?;
                let asset_acc = item.asset_account_id.ok_or_else(|| {
                    AppError::Validation(format!(
                        "Item '{} {}' has no Inventory Asset Account configured.",
                        item.item_code, item.name
                    ))
                })?;

                if !is_credit_note {
                    let (cogs_total, unit_cost_snap, mov) = apply_stock_out_tx(
                        tx,
                        &item,
                        date,
                        "Sale",
                        invoice_no,
                        line.quantity,
                        None,
                        allow_negative_stock,
                    )?;
                    line.cogs_unit_cost = unit_cost_snap;
                    pending_movements.push(mov);

                    if cogs_total > 0 {
                        let cogs_memo = format!("COGS {} ({})", item.item_code, invoice_no);
                        posting_lines.push(PostingLine {
                            account_id: cogs_acc,
                            debit: cogs_total,
                            credit: 0,
                            tax_code_id: None,
                            line_memo: cogs_memo.clone(),
                        });
                        posting_lines.push(PostingLine {
                            account_id: asset_acc,
                            debit: 0,
                            credit: cogs_total,
                            tax_code_id: None,
                            line_memo: cogs_memo,
                        });
                    }
                } else {
                    // Sale Return: return stock at item's current average_cost (or standard_buy_price fallback)
                    let return_unit_cost = if item.average_cost > 0 {
                        item.average_cost
                    } else {
                        item.standard_buy_price
                    };
                    let return_cost_total = mul_qty_price(line.quantity, return_unit_cost)?;
                    let mov = apply_stock_in_tx(
                        tx,
                        &item,
                        date,
                        "SaleReturn",
                        invoice_no,
                        line.quantity,
                        return_cost_total,
                    )?;
                    line.cogs_unit_cost = return_unit_cost;
                    pending_movements.push(mov);

                    if return_cost_total > 0 {
                        let ret_memo = format!("Sale Return {} ({})", item.item_code, invoice_no);
                        posting_lines.push(PostingLine {
                            account_id: asset_acc,
                            debit: return_cost_total,
                            credit: 0,
                            tax_code_id: None,
                            line_memo: ret_memo.clone(),
                        });
                        posting_lines.push(PostingLine {
                            account_id: cogs_acc,
                            debit: 0,
                            credit: return_cost_total,
                            tax_code_id: None,
                            line_memo: ret_memo,
                        });
                    }
                }
            }

            inc_acc
        } else {
            line.account_id.ok_or_else(|| {
                AppError::Validation("Service layout lines must specify an Income Account.".to_string())
            })?
        };

        // Revenue line
        if line.net_amount > 0 {
            posting_lines.push(PostingLine {
                account_id: income_acc_id,
                debit: if is_credit_note { line.net_amount } else { 0 },
                credit: if is_credit_note { 0 } else { line.net_amount },
                tax_code_id: line.tax_code_id,
                line_memo: line.description.clone(),
            });
        }

        // Output VAT line
        if line.tax_amount > 0 {
            let tax_acc = line.tax_collected_account_id.ok_or_else(|| {
                AppError::Validation(format!(
                    "Tax code '{}' has no Linked Tax Collected Account configured.",
                    line.tax_code_str
                ))
            })?;
            posting_lines.push(PostingLine {
                account_id: tax_acc,
                debit: if is_credit_note { line.tax_amount } else { 0 },
                credit: if is_credit_note { 0 } else { line.tax_amount },
                tax_code_id: line.tax_code_id,
                line_memo: format!("{} Output VAT ({})", line.tax_code_str, invoice_no),
            });
        }
    }

    if total_amount <= 0 {
        return Err(AppError::Validation(
            "Invoice total amount must be greater than zero.".to_string(),
        ));
    }

    // Accounts Receivable (Trade Debtors) control line
    let mut final_lines = Vec::with_capacity(posting_lines.len() + 1);
    final_lines.push(PostingLine {
        account_id: trade_debtors_acc,
        debit: if is_credit_note { 0 } else { total_amount },
        credit: if is_credit_note { total_amount } else { 0 },
        tax_code_id: None,
        line_memo: format!("{} {}", if is_credit_note { "Credit Note" } else { "Sales Invoice" }, invoice_no),
    });
    final_lines.extend(posting_lines);

    let journal_memo = if memo.trim().is_empty() {
        format!("{} {}", if is_credit_note { "Sales Return" } else { "Sales Invoice" }, invoice_no)
    } else {
        memo.trim().to_string()
    };

    let entry = post_journal_tx(
        tx,
        PostJournalPayload {
            journal_no: Some(invoice_no.to_string()),
            number_prefix: if is_credit_note { "CN".to_string() } else { "INV".to_string() },
            date: date.to_string(),
            reference_no: invoice_no.to_string(),
            memo: journal_memo,
            source_module: "Sales".to_string(),
            card_id: Some(card_id),
            lines: final_lines,
        },
    )?;

    insert_movements_tx(tx, &pending_movements, Some(entry.id))?;

    Ok((subtotal, tax_total, total_amount, entry.id))
}

pub fn create_sale(conn: &mut Connection, req: CreateSaleRequest) -> AppResult<SaleDetail> {
    let mut sync_req = req.clone();
    validate_date(&req.date)?;
    check_period_lock(conn, &req.date)?;
    let prefix = sale_prefix(&req.doc_type)?;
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

    // Verify customer card exists
    let card_exists: i64 = tx.query_row(
        "SELECT COUNT(*) FROM cards WHERE id = ?1",
        params![req.card_id],
        |r| r.get(0),
    )?;
    if card_exists == 0 {
        return Err(AppError::Validation(format!(
            "Customer card #{} does not exist.",
            req.card_id
        )));
    }

    let invoice_no = match req.invoice_no.as_deref().map(str::trim) {
        Some(s) if !s.is_empty() => s.to_uppercase(),
        _ => next_sequence_in_table(&tx, SequenceTarget::Sales, prefix, &req.date)?,
    };

    let dup: i64 = tx.query_row(
        "SELECT COUNT(*) FROM sales WHERE invoice_no = ?1",
        params![invoice_no],
        |r| r.get(0),
    )?;
    if dup > 0 {
        return Err(AppError::Conflict(format!(
            "Sales document number '{}' already exists.",
            invoice_no
        )));
    }

    let (currency_code, exchange_rate) = resolve_currency(
        &tx,
        req.currency_code.as_deref(),
        req.exchange_rate_to_base,
    )?;

    let mut prepared: Vec<PreparedSaleLine> = Vec::with_capacity(req.lines.len());
    let mut subtotal_acc: i64 = 0;
    let mut tax_acc: i64 = 0;
    let mut total_acc: i64 = 0;
    let mut foreign_total_acc: i64 = 0;

    for l in &req.lines {
        let (tc_code, rate_bps, collected_acc) = load_tax_info(&tx, l.tax_code_id)?;
        let (_f_net, f_tax, f_gross) = calc_discounted_line(
            l.quantity,
            l.unit_price,
            l.discount_bps,
            rate_bps,
            req.is_tax_inclusive,
        )?;
        foreign_total_acc = foreign_total_acc.saturating_add(f_gross);

        let gross = convert_foreign_to_base(f_gross, exchange_rate)?;
        let tax = convert_foreign_to_base(f_tax, exchange_rate)?;
        let net = gross.saturating_sub(tax);
        let base_unit_price = convert_foreign_to_base(l.unit_price, exchange_rate)?;

        subtotal_acc = subtotal_acc.saturating_add(net);
        tax_acc = tax_acc.saturating_add(tax);
        total_acc = total_acc.saturating_add(gross);

        prepared.push(PreparedSaleLine {
            item_id: if req.layout == "Item" { l.item_id } else { None },
            account_id: if req.layout == "Service" { l.account_id } else { None },
            description: l.description.trim().to_string(),
            quantity: l.quantity,
            unit_price: base_unit_price,
            discount_bps: l.discount_bps,
            tax_code_id: l.tax_code_id,
            net_amount: net,
            tax_amount: tax,
            gross_amount: gross,
            tax_code_str: tc_code,
            tax_collected_account_id: collected_acc,
            cogs_unit_cost: 0,
        });
    }

    let should_post = req.doc_type == "Invoice" || req.doc_type == "CreditNote";
    let (subtotal, tax_total, total_amount, journal_entry_id, status) = if should_post {
        let (sub, tax, tot, je_id) = post_sale_accounting_tx(
            &tx,
            &req.doc_type,
            &req.layout,
            &invoice_no,
            req.card_id,
            &req.date,
            &req.memo,
            req.allow_negative_stock,
            &mut prepared,
        )?;
        let st = if req.doc_type == "CreditNote" {
            "Closed"
        } else {
            "Open"
        };
        (sub, tax, tot, Some(je_id), st)
    } else {
        // Quote or Order: no GL posting, no inventory change
        (subtotal_acc, tax_acc, total_acc, None, "Open")
    };

    tx.execute(
        "INSERT INTO sales (
            invoice_no, card_id, doc_type, layout, date, due_date, memo,
            is_tax_inclusive, subtotal, tax_total, total_amount, amount_paid,
            status, journal_entry_id, currency_code, exchange_rate_to_base, foreign_total_amount
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 0, ?12, ?13, ?14, ?15, ?16)",
        params![
            invoice_no,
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
    let sale_id = tx.last_insert_rowid();

    for line in &prepared {
        tx.execute(
            "INSERT INTO sale_lines (
                sale_id, item_id, account_id, description, quantity,
                unit_price, discount_bps, tax_code_id, line_total, cogs_unit_cost
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                sale_id,
                line.item_id,
                line.account_id,
                line.description,
                line.quantity,
                line.unit_price,
                line.discount_bps,
                line.tax_code_id,
                line.gross_amount,
                line.cogs_unit_cost
            ],
        )?;
    }

    sync_req.invoice_no = Some(invoice_no.clone());
    crate::sync::outbox::capture_mutation_on_conn(
        &tx,
        &invoice_no,
        &crate::sync::outbox::SyncMutationPayload::CreateSale(sync_req),
    )?;
    tx.commit()?;
    get_sale_detail(conn, sale_id)
}

/// Converts a Sales Quote or Order into a posted Sales Invoice atomically.
pub fn convert_sale_to_invoice(
    conn: &mut Connection,
    sale_id: i64,
    allow_negative_stock: bool,
) -> AppResult<SaleDetail> {
    let existing = get_sale_detail(conn, sale_id)?;
    if existing.sale.doc_type != "Quote" && existing.sale.doc_type != "Order" {
        return Err(AppError::Validation(
            "Only Quotes and Orders can be converted into a Sales Invoice.".to_string(),
        ));
    }
    if existing.sale.journal_entry_id.is_some() {
        return Err(AppError::Conflict(
            "This document has already been posted to the ledger.".to_string(),
        ));
    }

    let tx = conn.transaction()?;
    let new_invoice_no =
        next_sequence_in_table(&tx, SequenceTarget::Sales, "INV", &existing.sale.date)?;

    let mut prepared: Vec<PreparedSaleLine> = Vec::with_capacity(existing.lines.len());
    for l in &existing.lines {
        let (tc_code, rate_bps, collected_acc) = load_tax_info(&tx, l.tax_code_id)?;
        let (net, tax, gross) = calc_discounted_line(
            l.quantity,
            l.unit_price,
            l.discount_bps,
            rate_bps,
            existing.sale.is_tax_inclusive,
        )?;
        prepared.push(PreparedSaleLine {
            item_id: l.item_id,
            account_id: l.account_id,
            description: l.description.clone(),
            quantity: l.quantity,
            unit_price: l.unit_price,
            discount_bps: l.discount_bps,
            tax_code_id: l.tax_code_id,
            net_amount: net,
            tax_amount: tax,
            gross_amount: gross,
            tax_code_str: tc_code,
            tax_collected_account_id: collected_acc,
            cogs_unit_cost: 0,
        });
    }

    let (subtotal, tax_total, total_amount, je_id) = post_sale_accounting_tx(
        &tx,
        "Invoice",
        &existing.sale.layout,
        &new_invoice_no,
        existing.sale.card_id,
        &existing.sale.date,
        &existing.sale.memo,
        allow_negative_stock,
        &mut prepared,
    )?;

    tx.execute(
        "UPDATE sales
         SET invoice_no = ?1, doc_type = 'Invoice', subtotal = ?2, tax_total = ?3,
             total_amount = ?4, status = 'Open', journal_entry_id = ?5
         WHERE id = ?6",
        params![new_invoice_no, subtotal, tax_total, total_amount, je_id, sale_id],
    )?;

    for (orig_line, prep) in existing.lines.iter().zip(prepared.iter()) {
        tx.execute(
            "UPDATE sale_lines SET cogs_unit_cost = ?1, line_total = ?2 WHERE id = ?3",
            params![prep.cogs_unit_cost, prep.gross_amount, orig_line.id],
        )?;
    }

    tx.commit()?;
    get_sale_detail(conn, sale_id)
}
