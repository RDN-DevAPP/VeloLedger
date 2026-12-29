use crate::accounting::engine::{
    normal_balance_delta, split_tax_integer, PostJournalPayload, PostingLine,
};
use crate::error::{AppError, AppResult};
use crate::models::{
    BankReconciliation, BankRegisterResponse, BankRegisterRow, CommitReconciliationRequest,
    JournalEntry, ReceiveMoneyRequest, ReconciliationWorkspace, SpendMoneyRequest,
    TransferMoneyRequest, UnreconciledLineItem,
};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};

fn verify_bank_like_account(conn: &Connection, account_id: i64, role: &str) -> AppResult<(String, String)> {
    let info: Option<(String, String, String, String, i64)> = conn
        .query_row(
            "SELECT code, name, account_type, sub_type, is_active FROM accounts WHERE id = ?1",
            params![account_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
        )
        .optional()?;

    let (code, name, acc_type, sub_type, is_active) = info.ok_or_else(|| {
        AppError::Validation(format!("{} account #{} does not exist.", role, account_id))
    })?;

    if acc_type != "Detail" {
        return Err(AppError::Validation(format!(
            "{} account '{} {}' must be a Detail account.",
            role, code, name
        )));
    }
    if is_active == 0 {
        return Err(AppError::Validation(format!(
            "{} account '{} {}' is inactive.",
            role, code, name
        )));
    }
    if sub_type != "Bank" && sub_type != "CreditCard" {
        return Err(AppError::Validation(format!(
            "{} account '{} {}' must be a Bank/Cash or CreditCard account.",
            role, code, name
        )));
    }
    Ok((code, name))
}

fn load_tax_code(conn: &Connection, tax_code_id: i64) -> AppResult<(String, i64, Option<i64>, Option<i64>)> {
    conn.query_row(
        "SELECT code, rate_bps, tax_collected_account_id, tax_paid_account_id
         FROM tax_codes WHERE id = ?1",
        params![tax_code_id],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
    )
    .optional()?
    .ok_or_else(|| AppError::Validation(format!("Tax code #{} does not exist.", tax_code_id)))
}

pub fn record_spend_money(
    conn: &mut Connection,
    req: SpendMoneyRequest,
) -> AppResult<JournalEntry> {
    verify_bank_like_account(conn, req.pay_from_account_id, "Pay From")?;

    if req.lines.is_empty() {
        return Err(AppError::Validation(
            "Please add at least one allocation line.".to_string(),
        ));
    }

    let mut posting_lines: Vec<PostingLine> = Vec::new();
    let mut total_paid: i64 = 0;

    for (idx, line) in req.lines.iter().enumerate() {
        if line.amount <= 0 {
            return Err(AppError::Validation(format!(
                "Allocation line {}: amount must be greater than zero.",
                idx + 1
            )));
        }
        if line.account_id == req.pay_from_account_id {
            return Err(AppError::Validation(
                "Allocation account cannot be the same as the Pay From bank account. Use Transfer Money instead.".to_string(),
            ));
        }

        if let Some(tc_id) = line.tax_code_id {
            let (tc_code, rate_bps, _, paid_acc) = load_tax_code(conn, tc_id)?;
            let (net, tax, gross) = split_tax_integer(line.amount, rate_bps, req.tax_inclusive)?;

            posting_lines.push(PostingLine {
                account_id: line.account_id,
                debit: net,
                credit: 0,
                tax_code_id: Some(tc_id),
                line_memo: line.line_memo.clone(),
            });

            if tax > 0 {
                let tax_account_id = paid_acc.ok_or_else(|| {
                    AppError::Validation(format!(
                        "Tax code '{}' does not have a Linked Tax Paid Account configured.",
                        tc_code
                    ))
                })?;
                posting_lines.push(PostingLine {
                    account_id: tax_account_id,
                    debit: tax,
                    credit: 0,
                    tax_code_id: Some(tc_id),
                    line_memo: format!("{} Input Tax", tc_code),
                });
            }

            total_paid = total_paid
                .checked_add(gross)
                .ok_or_else(|| AppError::Internal("Spend money total overflow".to_string()))?;
        } else {
            posting_lines.push(PostingLine {
                account_id: line.account_id,
                debit: line.amount,
                credit: 0,
                tax_code_id: None,
                line_memo: line.line_memo.clone(),
            });
            total_paid = total_paid
                .checked_add(line.amount)
                .ok_or_else(|| AppError::Internal("Spend money total overflow".to_string()))?;
        }
    }

    posting_lines.push(PostingLine {
        account_id: req.pay_from_account_id,
        debit: 0,
        credit: total_paid,
        tax_code_id: None,
        line_memo: req.memo.clone(),
    });

    let mut sync_req = req.clone();
    let tx = conn.transaction()?;
    let entry = crate::accounting::engine::post_journal_tx(
        &tx,
        PostJournalPayload {
            journal_no: req.journal_no,
            number_prefix: "CD".to_string(),
            date: req.date,
            reference_no: req.reference_no,
            memo: req.memo,
            source_module: "Banking".to_string(),
            card_id: req.card_id,
            lines: posting_lines,
        },
    )?;
    sync_req.journal_no = Some(entry.journal_no.clone());
    crate::sync::outbox::capture_mutation_on_conn(
        &tx,
        &entry.journal_no,
        &crate::sync::outbox::SyncMutationPayload::SpendMoney(sync_req),
    )?;
    tx.commit()?;
    Ok(entry)
}

pub fn record_receive_money(
    conn: &mut Connection,
    req: ReceiveMoneyRequest,
) -> AppResult<JournalEntry> {
    verify_bank_like_account(conn, req.deposit_to_account_id, "Deposit To")?;

    if req.lines.is_empty() {
        return Err(AppError::Validation(
            "Please add at least one allocation line.".to_string(),
        ));
    }

    let mut posting_lines: Vec<PostingLine> = Vec::new();
    let mut total_received: i64 = 0;

    for (idx, line) in req.lines.iter().enumerate() {
        if line.amount <= 0 {
            return Err(AppError::Validation(format!(
                "Allocation line {}: amount must be greater than zero.",
                idx + 1
            )));
        }
        if line.account_id == req.deposit_to_account_id {
            return Err(AppError::Validation(
                "Allocation account cannot be the same as the Deposit To bank account. Use Transfer Money instead.".to_string(),
            ));
        }

        if let Some(tc_id) = line.tax_code_id {
            let (tc_code, rate_bps, collected_acc, _) = load_tax_code(conn, tc_id)?;
            let (net, tax, gross) = split_tax_integer(line.amount, rate_bps, req.tax_inclusive)?;

            posting_lines.push(PostingLine {
                account_id: line.account_id,
                debit: 0,
                credit: net,
                tax_code_id: Some(tc_id),
                line_memo: line.line_memo.clone(),
            });

            if tax > 0 {
                let tax_account_id = collected_acc.ok_or_else(|| {
                    AppError::Validation(format!(
                        "Tax code '{}' does not have a Linked Tax Collected Account configured.",
                        tc_code
                    ))
                })?;
                posting_lines.push(PostingLine {
                    account_id: tax_account_id,
                    debit: 0,
                    credit: tax,
                    tax_code_id: Some(tc_id),
                    line_memo: format!("{} Output Tax", tc_code),
                });
            }

            total_received = total_received
                .checked_add(gross)
                .ok_or_else(|| AppError::Internal("Receive money total overflow".to_string()))?;
        } else {
            posting_lines.push(PostingLine {
                account_id: line.account_id,
                debit: 0,
                credit: line.amount,
                tax_code_id: None,
                line_memo: line.line_memo.clone(),
            });
            total_received = total_received
                .checked_add(line.amount)
                .ok_or_else(|| AppError::Internal("Receive money total overflow".to_string()))?;
        }
    }

    // Place bank debit line first for clean accounting readability
    let mut final_lines = Vec::with_capacity(posting_lines.len() + 1);
    final_lines.push(PostingLine {
        account_id: req.deposit_to_account_id,
        debit: total_received,
        credit: 0,
        tax_code_id: None,
        line_memo: req.memo.clone(),
    });
    final_lines.extend(posting_lines);

    let mut sync_req = req.clone();
    let tx = conn.transaction()?;
    let entry = crate::accounting::engine::post_journal_tx(
        &tx,
        PostJournalPayload {
            journal_no: req.journal_no,
            number_prefix: "CR".to_string(),
            date: req.date,
            reference_no: req.reference_no,
            memo: req.memo,
            source_module: "Banking".to_string(),
            card_id: req.card_id,
            lines: final_lines,
        },
    )?;
    sync_req.journal_no = Some(entry.journal_no.clone());
    crate::sync::outbox::capture_mutation_on_conn(
        &tx,
        &entry.journal_no,
        &crate::sync::outbox::SyncMutationPayload::ReceiveMoney(sync_req),
    )?;
    tx.commit()?;
    Ok(entry)
}

pub fn record_transfer_money(
    conn: &mut Connection,
    req: TransferMoneyRequest,
) -> AppResult<JournalEntry> {
    if req.from_account_id == req.to_account_id {
        return Err(AppError::Validation(
            "From Account and To Account must be different.".to_string(),
        ));
    }
    if req.amount <= 0 {
        return Err(AppError::Validation(
            "Transfer amount must be greater than zero.".to_string(),
        ));
    }

    let (from_code, from_name) = verify_bank_like_account(conn, req.from_account_id, "From")?;
    let (to_code, to_name) = verify_bank_like_account(conn, req.to_account_id, "To")?;

    let memo = if req.memo.trim().is_empty() {
        format!("Transfer from {} {} to {} {}", from_code, from_name, to_code, to_name)
    } else {
        req.memo.trim().to_string()
    };

    let mut sync_req = req.clone();
    let tx = conn.transaction()?;
    let entry = crate::accounting::engine::post_journal_tx(
        &tx,
        PostJournalPayload {
            journal_no: req.journal_no,
            number_prefix: "TR".to_string(),
            date: req.date,
            reference_no: req.reference_no,
            memo: memo.clone(),
            source_module: "Banking".to_string(),
            card_id: None,
            lines: vec![
                PostingLine {
                    account_id: req.to_account_id,
                    debit: req.amount,
                    credit: 0,
                    tax_code_id: None,
                    line_memo: memo.clone(),
                },
                PostingLine {
                    account_id: req.from_account_id,
                    debit: 0,
                    credit: req.amount,
                    tax_code_id: None,
                    line_memo: memo,
                },
            ],
        },
    )?;
    sync_req.journal_no = Some(entry.journal_no.clone());
    crate::sync::outbox::capture_mutation_on_conn(
        &tx,
        &entry.journal_no,
        &crate::sync::outbox::SyncMutationPayload::TransferMoney(sync_req),
    )?;
    tx.commit()?;
    Ok(entry)
}

pub fn get_bank_register(
    conn: &Connection,
    account_id: i64,
    start_date: Option<String>,
    end_date: Option<String>,
) -> AppResult<BankRegisterResponse> {
    let acc: Option<(i64, String)> = conn
        .query_row(
            "SELECT opening_balance, classification FROM accounts WHERE id = ?1",
            params![account_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;

    let (opening_balance, classification) = acc.ok_or_else(|| {
        AppError::NotFound(format!("Bank account #{} not found.", account_id))
    })?;

    let start = start_date.unwrap_or_default();
    let end = end_date.unwrap_or_default();

    // Compute balance accumulated prior to start_date
    let prior_delta: i64 = if start.is_empty() {
        0
    } else {
        let mut stmt = conn.prepare(
            "SELECT jl.debit, jl.credit
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             WHERE jl.account_id = ?1
               AND je.status = 'Posted'
               AND je.date < ?2",
        )?;
        let rows = stmt.query_map(params![account_id, start], |r| {
            Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))
        })?;
        let mut sum: i64 = 0;
        for row in rows {
            let (d, c) = row?;
            sum = sum.saturating_add(normal_balance_delta(&classification, d, c)?);
        }
        sum
    };

    let opening_balance_before_range = opening_balance.saturating_add(prior_delta);
    let mut running = opening_balance_before_range;
    let mut total_deposits: i64 = 0;
    let mut total_withdrawals: i64 = 0;

    let mut stmt = conn.prepare(
        "SELECT jl.id, je.id, je.journal_no, je.date, je.reference_no,
                c.name AS card_name,
                CASE WHEN jl.line_memo != '' THEN jl.line_memo ELSE je.memo END AS display_memo,
                je.source_module, jl.debit, jl.credit, jl.is_reconciled
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.journal_entry_id
         LEFT JOIN cards c ON c.id = je.card_id
         WHERE jl.account_id = ?1
           AND je.status = 'Posted'
           AND (?2 = '' OR je.date >= ?2)
           AND (?3 = '' OR je.date <= ?3)
         ORDER BY je.date ASC, je.id ASC, jl.id ASC",
    )?;

    let mut rows = Vec::new();
    let iter = stmt.query_map(params![account_id, start, end], |r| {
        Ok((
            r.get::<_, i64>(0)?,
            r.get::<_, i64>(1)?,
            r.get::<_, String>(2)?,
            r.get::<_, String>(3)?,
            r.get::<_, String>(4)?,
            r.get::<_, Option<String>>(5)?,
            r.get::<_, String>(6)?,
            r.get::<_, String>(7)?,
            r.get::<_, i64>(8)?,
            r.get::<_, i64>(9)?,
            r.get::<_, i64>(10)? != 0,
        ))
    })?;

    for item in iter {
        let (
            line_id,
            journal_entry_id,
            journal_no,
            date,
            reference_no,
            card_name,
            memo,
            source_module,
            debit,
            credit,
            is_reconciled,
        ) = item?;

        let delta = normal_balance_delta(&classification, debit, credit)?;
        running = running.saturating_add(delta);

        // For Bank (Asset): debit = deposit, credit = withdrawal.
        // For CreditCard (Liability): debit = payment/reduction, credit = charge/increase.
        let (deposit, withdrawal) = if classification == "Asset" {
            (debit, credit)
        } else {
            (credit, debit)
        };

        total_deposits = total_deposits.saturating_add(deposit);
        total_withdrawals = total_withdrawals.saturating_add(withdrawal);

        rows.push(BankRegisterRow {
            line_id,
            journal_entry_id,
            journal_no,
            date,
            reference_no,
            card_name,
            memo,
            source_module,
            deposit,
            withdrawal,
            running_balance: running,
            is_reconciled,
        });
    }

    Ok(BankRegisterResponse {
        account_id,
        opening_balance_before_range,
        total_deposits,
        total_withdrawals,
        closing_balance: running,
        rows,
    })
}

fn compute_last_reconciled_balance(
    conn: &Connection,
    account_id: i64,
    opening_balance: i64,
    classification: &str,
) -> AppResult<i64> {
    let mut stmt = conn.prepare(
        "SELECT jl.debit, jl.credit
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.journal_entry_id
         WHERE jl.account_id = ?1
           AND je.status = 'Posted'
           AND jl.is_reconciled = 1",
    )?;
    let rows = stmt.query_map(params![account_id], |r| {
        Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))
    })?;
    let mut bal = opening_balance;
    for r in rows {
        let (d, c) = r?;
        bal = bal.saturating_add(normal_balance_delta(classification, d, c)?);
    }
    Ok(bal)
}

pub fn get_reconciliation_workspace(
    conn: &Connection,
    account_id: i64,
    statement_date: &str,
) -> AppResult<ReconciliationWorkspace> {
    let acc: Option<(i64, String)> = conn
        .query_row(
            "SELECT opening_balance, classification FROM accounts WHERE id = ?1",
            params![account_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;

    let (opening_balance, classification) = acc.ok_or_else(|| {
        AppError::NotFound(format!("Bank account #{} not found.", account_id))
    })?;

    let last_reconciled_balance =
        compute_last_reconciled_balance(conn, account_id, opening_balance, &classification)?;

    let last_reconciled_date: Option<String> = conn
        .query_row(
            "SELECT statement_date FROM bank_reconciliations
             WHERE account_id = ?1
             ORDER BY statement_date DESC, id DESC
             LIMIT 1",
            params![account_id],
            |r| r.get(0),
        )
        .optional()?;

    let mut stmt = conn.prepare(
        "SELECT jl.id, je.id, je.journal_no, je.date, je.reference_no,
                c.name AS card_name,
                CASE WHEN jl.line_memo != '' THEN jl.line_memo ELSE je.memo END AS display_memo,
                jl.debit, jl.credit
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.journal_entry_id
         LEFT JOIN cards c ON c.id = je.card_id
         WHERE jl.account_id = ?1
           AND je.status = 'Posted'
           AND jl.is_reconciled = 0
           AND (?2 = '' OR je.date <= ?2)
         ORDER BY je.date ASC, je.id ASC, jl.id ASC",
    )?;

    let item_rows = stmt.query_map(params![account_id, statement_date.trim()], |r| {
        let debit: i64 = r.get(7)?;
        let credit: i64 = r.get(8)?;
        let (deposit, withdrawal) = if classification == "Asset" {
            (debit, credit)
        } else {
            (credit, debit)
        };
        Ok(UnreconciledLineItem {
            line_id: r.get(0)?,
            journal_entry_id: r.get(1)?,
            journal_no: r.get(2)?,
            date: r.get(3)?,
            reference_no: r.get(4)?,
            card_name: r.get(5)?,
            memo: r.get(6)?,
            deposit,
            withdrawal,
        })
    })?;

    let mut unreconciled_items = Vec::new();
    for item in item_rows {
        unreconciled_items.push(item?);
    }

    let mut hist_stmt = conn.prepare(
        "SELECT id, account_id, statement_date, statement_balance, reconciled_at
         FROM bank_reconciliations
         WHERE account_id = ?1
         ORDER BY statement_date DESC, id DESC
         LIMIT 20",
    )?;
    let hist_rows = hist_stmt.query_map(params![account_id], |r| {
        Ok(BankReconciliation {
            id: r.get(0)?,
            account_id: r.get(1)?,
            statement_date: r.get(2)?,
            statement_balance: r.get(3)?,
            reconciled_at: r.get(4)?,
        })
    })?;

    let mut history = Vec::new();
    for h in hist_rows {
        history.push(h?);
    }

    Ok(ReconciliationWorkspace {
        account_id,
        last_reconciled_balance,
        last_reconciled_date,
        unreconciled_items,
        history,
    })
}

pub fn commit_bank_reconciliation(
    conn: &mut Connection,
    req: CommitReconciliationRequest,
) -> AppResult<BankReconciliation> {
    if req.statement_date.trim().len() != 10 {
        return Err(AppError::Validation(
            "Statement date must be formatted as YYYY-MM-DD.".to_string(),
        ));
    }
    crate::accounting::engine::check_period_lock(conn, &req.statement_date)?;

    let tx = conn.transaction()?;

    let acc: Option<(i64, String)> = tx
        .query_row(
            "SELECT opening_balance, classification FROM accounts WHERE id = ?1",
            params![req.account_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;

    let (opening_balance, classification) = acc.ok_or_else(|| {
        AppError::NotFound(format!("Bank account #{} not found.", req.account_id))
    })?;

    let last_reconciled_balance =
        compute_last_reconciled_balance(&tx, req.account_id, opening_balance, &classification)?;

    let mut cleared_delta: i64 = 0;
    for &line_id in &req.line_ids {
        let line: Option<(i64, i64, i64, i64, String, String)> = tx
            .query_row(
                "SELECT jl.account_id, jl.debit, jl.credit, jl.is_reconciled, je.status, je.date
                 FROM journal_lines jl
                 JOIN journal_entries je ON je.id = jl.journal_entry_id
                 WHERE jl.id = ?1",
                params![line_id],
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

        let (line_acc_id, debit, credit, is_rec, status, date) = line.ok_or_else(|| {
            AppError::Validation(format!("Journal line #{} not found.", line_id))
        })?;

        if line_acc_id != req.account_id {
            return Err(AppError::Validation(format!(
                "Line #{} does not belong to the selected bank account.",
                line_id
            )));
        }
        if status != "Posted" {
            return Err(AppError::Validation(format!(
                "Line #{} belongs to a voided transaction and cannot be reconciled.",
                line_id
            )));
        }
        if is_rec != 0 {
            return Err(AppError::Validation(format!(
                "Line #{} has already been reconciled.",
                line_id
            )));
        }
        if date.as_str() > req.statement_date.trim() {
            return Err(AppError::Validation(format!(
                "Line #{} is dated {} which is after statement date {}.",
                line_id,
                date,
                req.statement_date.trim()
            )));
        }

        cleared_delta = cleared_delta
            .checked_add(normal_balance_delta(&classification, debit, credit)?)
            .ok_or_else(|| AppError::Internal("Reconciliation balance overflow".to_string()))?;
    }

    let calculated_statement_balance = last_reconciled_balance
        .checked_add(cleared_delta)
        .ok_or_else(|| AppError::Internal("Reconciliation balance overflow".to_string()))?;

    let out_of_balance = req
        .statement_balance
        .checked_sub(calculated_statement_balance)
        .ok_or_else(|| AppError::Internal("Reconciliation balance overflow".to_string()))?;

    if out_of_balance != 0 {
        return Err(AppError::Validation(format!(
            "Cannot reconcile: Out of Balance is {} minor units. Statement Balance must equal Calculated Statement Balance.",
            out_of_balance
        )));
    }

    let reconciled_at = Utc::now().to_rfc3339();

    tx.execute(
        "INSERT INTO bank_reconciliations (account_id, statement_date, statement_balance, reconciled_at)
         VALUES (?1, ?2, ?3, ?4)",
        params![
            req.account_id,
            req.statement_date.trim(),
            req.statement_balance,
            reconciled_at
        ],
    )?;
    let rec_id = tx.last_insert_rowid();

    for &line_id in &req.line_ids {
        tx.execute(
            "UPDATE journal_lines SET is_reconciled = 1, reconciliation_id = ?1 WHERE id = ?2",
            params![rec_id, line_id],
        )?;
    }

    tx.commit()?;

    Ok(BankReconciliation {
        id: rec_id,
        account_id: req.account_id,
        statement_date: req.statement_date.trim().to_string(),
        statement_balance: req.statement_balance,
        reconciled_at,
    })
}
