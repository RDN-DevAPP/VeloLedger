use crate::accounting::engine::{
    next_sequence_in_table, post_journal_tx, require_linked_account, validate_date,
    PostJournalPayload, PostingLine, SequenceTarget,
};
use crate::error::{AppError, AppResult};
use crate::models::{Payment, RecordPaymentRequest};
use rusqlite::{params, Connection, OptionalExtension};

pub fn get_next_payment_no(
    conn: &Connection,
    payment_type: &str,
    date: &str,
) -> AppResult<String> {
    let prefix = match payment_type {
        "CustomerReceipt" => "RCP",
        "SupplierPayment" => "PAY",
        other => {
            return Err(AppError::Validation(format!(
                "Invalid payment type '{}'.",
                other
            )))
        }
    };
    next_sequence_in_table(conn, SequenceTarget::Payments, prefix, date)
}

pub fn list_payments(conn: &Connection, payment_type: Option<&str>) -> AppResult<Vec<Payment>> {
    let filter = payment_type.unwrap_or("");
    let mut stmt = conn.prepare(
        "SELECT p.id, p.payment_no, p.payment_type, p.card_id, c.name,
                p.bank_account_id, a.code || ' ' || a.name,
                p.date, p.amount, p.memo, p.journal_entry_id
         FROM payments p
         JOIN cards c ON c.id = p.card_id
         JOIN accounts a ON a.id = p.bank_account_id
         WHERE (?1 = '' OR p.payment_type = ?1)
         ORDER BY p.date DESC, p.id DESC",
    )?;
    let rows = stmt.query_map(params![filter], |r| {
        Ok(Payment {
            id: r.get(0)?,
            payment_no: r.get(1)?,
            payment_type: r.get(2)?,
            card_id: r.get(3)?,
            card_name: r.get(4)?,
            bank_account_id: r.get(5)?,
            bank_account_name: r.get(6)?,
            date: r.get(7)?,
            amount: r.get(8)?,
            memo: r.get(9)?,
            journal_entry_id: r.get(10)?,
        })
    })?;
    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}

pub fn record_customer_payment(
    conn: &mut Connection,
    req: RecordPaymentRequest,
) -> AppResult<Payment> {
    let mut sync_req = req.clone();
    validate_date(&req.date)?;
    let allocations: Vec<_> = req
        .allocations
        .into_iter()
        .filter(|a| a.amount_applied > 0)
        .collect();
    if allocations.is_empty() {
        return Err(AppError::Validation(
            "Please allocate payment to at least one open invoice.".to_string(),
        ));
    }

    let tx = conn.transaction()?;
    let trade_debtors_acc = require_linked_account(&tx, "trade_debtors", "Trade Debtors (AR)")?;

    let payment_no = match req.payment_no.as_deref().map(str::trim) {
        Some(s) if !s.is_empty() => s.to_uppercase(),
        _ => next_sequence_in_table(&tx, SequenceTarget::Payments, "RCP", &req.date)?,
    };

    let mut total_amount: i64 = 0;

    for alloc in &allocations {
        let sale_row: Option<(i64, String, String, String, i64, i64)> = tx
            .query_row(
                "SELECT card_id, invoice_no, doc_type, status, total_amount, amount_paid
                 FROM sales WHERE id = ?1",
                params![alloc.target_id],
                |r| {
                    Ok((
                        r.get(0)?,
                        r.get(1)?,
                        r.get(2)?,
                        r.get(3)?,
                        r.get(4)?,
                        r.get(5)?,
                    ))
                },
            )
            .optional()?;

        let (sale_card_id, inv_no, doc_type, status, tot, paid) = sale_row.ok_or_else(|| {
            AppError::Validation(format!("Sales invoice #{} not found.", alloc.target_id))
        })?;
        if sale_card_id != req.card_id {
            return Err(AppError::Validation(format!(
                "Invoice '{}' does not belong to the selected customer.",
                inv_no
            )));
        }
        if doc_type != "Invoice" || status != "Open" {
            return Err(AppError::Validation(format!(
                "Document '{}' is not an Open Invoice.",
                inv_no
            )));
        }
        let remaining = tot.saturating_sub(paid);
        if alloc.amount_applied > remaining {
            return Err(AppError::Validation(format!(
                "Amount applied exceeds remaining balance on invoice '{}'.",
                inv_no
            )));
        }

        total_amount = total_amount
            .checked_add(alloc.amount_applied)
            .ok_or_else(|| AppError::Internal("Payment total overflow".to_string()))?;
    }

    let memo = if req.memo.trim().is_empty() {
        format!("Customer payment receipt {}", payment_no)
    } else {
        req.memo.trim().to_string()
    };

    let entry = post_journal_tx(
        &tx,
        PostJournalPayload {
            journal_no: Some(payment_no.clone()),
            number_prefix: "RCP".to_string(),
            date: req.date.clone(),
            reference_no: payment_no.clone(),
            memo: memo.clone(),
            source_module: "Sales".to_string(),
            card_id: Some(req.card_id),
            lines: vec![
                PostingLine {
                    account_id: req.bank_account_id,
                    debit: total_amount,
                    credit: 0,
                    tax_code_id: None,
                    line_memo: memo.clone(),
                },
                PostingLine {
                    account_id: trade_debtors_acc,
                    debit: 0,
                    credit: total_amount,
                    tax_code_id: None,
                    line_memo: memo.clone(),
                },
            ],
        },
    )?;

    tx.execute(
        "INSERT INTO payments (
            payment_no, payment_type, card_id, bank_account_id, date, amount, memo, journal_entry_id
         ) VALUES (?1, 'CustomerReceipt', ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            payment_no,
            req.card_id,
            req.bank_account_id,
            req.date.trim(),
            total_amount,
            memo,
            entry.id
        ],
    )?;
    let payment_id = tx.last_insert_rowid();

    for alloc in &allocations {
        tx.execute(
            "INSERT INTO payment_allocations (payment_id, sale_id, purchase_id, amount_applied)
             VALUES (?1, ?2, NULL, ?3)",
            params![payment_id, alloc.target_id, alloc.amount_applied],
        )?;

        tx.execute(
            "UPDATE sales
             SET amount_paid = amount_paid + ?1,
                 status = CASE WHEN amount_paid + ?1 >= total_amount THEN 'Paid' ELSE 'Open' END
             WHERE id = ?2",
            params![alloc.amount_applied, alloc.target_id],
        )?;
    }

    sync_req.payment_no = Some(payment_no.clone());
    crate::sync::outbox::capture_mutation_on_conn(
        &tx,
        &payment_no,
        &crate::sync::outbox::SyncMutationPayload::RecordCustomerPayment(sync_req),
    )?;
    tx.commit()?;

    let payment = conn.query_row(
        "SELECT p.id, p.payment_no, p.payment_type, p.card_id, c.name,
                p.bank_account_id, a.code || ' ' || a.name,
                p.date, p.amount, p.memo, p.journal_entry_id
         FROM payments p
         JOIN cards c ON c.id = p.card_id
         JOIN accounts a ON a.id = p.bank_account_id
         WHERE p.id = ?1",
        params![payment_id],
        |r| {
            Ok(Payment {
                id: r.get(0)?,
                payment_no: r.get(1)?,
                payment_type: r.get(2)?,
                card_id: r.get(3)?,
                card_name: r.get(4)?,
                bank_account_id: r.get(5)?,
                bank_account_name: r.get(6)?,
                date: r.get(7)?,
                amount: r.get(8)?,
                memo: r.get(9)?,
                journal_entry_id: r.get(10)?,
            })
        },
    )?;

    Ok(payment)
}

pub fn record_supplier_payment(
    conn: &mut Connection,
    req: RecordPaymentRequest,
) -> AppResult<Payment> {
    let mut sync_req = req.clone();
    validate_date(&req.date)?;
    let allocations: Vec<_> = req
        .allocations
        .into_iter()
        .filter(|a| a.amount_applied > 0)
        .collect();
    if allocations.is_empty() {
        return Err(AppError::Validation(
            "Please allocate payment to at least one open supplier bill.".to_string(),
        ));
    }

    let tx = conn.transaction()?;
    let trade_creditors_acc = require_linked_account(&tx, "trade_creditors", "Trade Creditors (AP)")?;

    let payment_no = match req.payment_no.as_deref().map(str::trim) {
        Some(s) if !s.is_empty() => s.to_uppercase(),
        _ => next_sequence_in_table(&tx, SequenceTarget::Payments, "PAY", &req.date)?,
    };

    let mut total_amount: i64 = 0;

    for alloc in &allocations {
        let bill_row: Option<(i64, String, String, String, i64, i64)> = tx
            .query_row(
                "SELECT card_id, bill_no, doc_type, status, total_amount, amount_paid
                 FROM purchases WHERE id = ?1",
                params![alloc.target_id],
                |r| {
                    Ok((
                        r.get(0)?,
                        r.get(1)?,
                        r.get(2)?,
                        r.get(3)?,
                        r.get(4)?,
                        r.get(5)?,
                    ))
                },
            )
            .optional()?;

        let (bill_card_id, bill_no, doc_type, status, tot, paid) = bill_row.ok_or_else(|| {
            AppError::Validation(format!("Purchase bill #{} not found.", alloc.target_id))
        })?;
        if bill_card_id != req.card_id {
            return Err(AppError::Validation(format!(
                "Bill '{}' does not belong to the selected supplier.",
                bill_no
            )));
        }
        if doc_type != "Bill" || status != "Open" {
            return Err(AppError::Validation(format!(
                "Document '{}' is not an Open Bill.",
                bill_no
            )));
        }
        let remaining = tot.saturating_sub(paid);
        if alloc.amount_applied > remaining {
            return Err(AppError::Validation(format!(
                "Amount applied exceeds remaining balance on bill '{}'.",
                bill_no
            )));
        }

        total_amount = total_amount
            .checked_add(alloc.amount_applied)
            .ok_or_else(|| AppError::Internal("Payment total overflow".to_string()))?;
    }

    let memo = if req.memo.trim().is_empty() {
        format!("Supplier bill payment {}", payment_no)
    } else {
        req.memo.trim().to_string()
    };

    let entry = post_journal_tx(
        &tx,
        PostJournalPayload {
            journal_no: Some(payment_no.clone()),
            number_prefix: "PAY".to_string(),
            date: req.date.clone(),
            reference_no: payment_no.clone(),
            memo: memo.clone(),
            source_module: "Purchases".to_string(),
            card_id: Some(req.card_id),
            lines: vec![
                PostingLine {
                    account_id: trade_creditors_acc,
                    debit: total_amount,
                    credit: 0,
                    tax_code_id: None,
                    line_memo: memo.clone(),
                },
                PostingLine {
                    account_id: req.bank_account_id,
                    debit: 0,
                    credit: total_amount,
                    tax_code_id: None,
                    line_memo: memo.clone(),
                },
            ],
        },
    )?;

    tx.execute(
        "INSERT INTO payments (
            payment_no, payment_type, card_id, bank_account_id, date, amount, memo, journal_entry_id
         ) VALUES (?1, 'SupplierPayment', ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            payment_no,
            req.card_id,
            req.bank_account_id,
            req.date.trim(),
            total_amount,
            memo,
            entry.id
        ],
    )?;
    let payment_id = tx.last_insert_rowid();

    for alloc in &allocations {
        tx.execute(
            "INSERT INTO payment_allocations (payment_id, sale_id, purchase_id, amount_applied)
             VALUES (?1, NULL, ?2, ?3)",
            params![payment_id, alloc.target_id, alloc.amount_applied],
        )?;

        tx.execute(
            "UPDATE purchases
             SET amount_paid = amount_paid + ?1,
                 status = CASE WHEN amount_paid + ?1 >= total_amount THEN 'Paid' ELSE 'Open' END
             WHERE id = ?2",
            params![alloc.amount_applied, alloc.target_id],
        )?;
    }

    sync_req.payment_no = Some(payment_no.clone());
    crate::sync::outbox::capture_mutation_on_conn(
        &tx,
        &payment_no,
        &crate::sync::outbox::SyncMutationPayload::RecordSupplierPayment(sync_req),
    )?;
    tx.commit()?;

    let payment = conn.query_row(
        "SELECT p.id, p.payment_no, p.payment_type, p.card_id, c.name,
                p.bank_account_id, a.code || ' ' || a.name,
                p.date, p.amount, p.memo, p.journal_entry_id
         FROM payments p
         JOIN cards c ON c.id = p.card_id
         JOIN accounts a ON a.id = p.bank_account_id
         WHERE p.id = ?1",
        params![payment_id],
        |r| {
            Ok(Payment {
                id: r.get(0)?,
                payment_no: r.get(1)?,
                payment_type: r.get(2)?,
                card_id: r.get(3)?,
                card_name: r.get(4)?,
                bank_account_id: r.get(5)?,
                bank_account_name: r.get(6)?,
                date: r.get(7)?,
                amount: r.get(8)?,
                memo: r.get(9)?,
                journal_entry_id: r.get(10)?,
            })
        },
    )?;

    Ok(payment)
}
