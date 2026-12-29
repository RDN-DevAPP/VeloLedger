use crate::accounting::engine::{
    next_document_number, split_tax_integer, void_journal, PostJournalPayload, PostingLine,
};
use crate::error::{AppError, AppResult};
use crate::models::{
    EnrichedJournalLine, JournalEntry, JournalEntryDetail, JournalEntryListItem, JournalFilter,
    RecordJournalEntryRequest,
};
use rusqlite::{params, Connection, OptionalExtension};

pub fn get_next_document_no(conn: &Connection, prefix: &str, date: &str) -> AppResult<String> {
    next_document_number(conn, prefix, date)
}

pub fn record_journal_entry(
    conn: &mut Connection,
    req: RecordJournalEntryRequest,
) -> AppResult<JournalEntry> {
    if req.lines.is_empty() {
        return Err(AppError::Validation(
            "Please enter at least two journal lines.".to_string(),
        ));
    }

    let mut sync_req = req.clone();
    let mut posting_lines: Vec<PostingLine> = Vec::with_capacity(req.lines.len() + 2);

    for line in req.lines {
        if line.debit == 0 && line.credit == 0 {
            continue;
        }
        if line.auto_split_tax {
            if let Some(tc_id) = line.tax_code_id {
                let tc_info: Option<(String, i64, Option<i64>, Option<i64>)> = conn
                    .query_row(
                        "SELECT code, rate_bps, tax_collected_account_id, tax_paid_account_id
                         FROM tax_codes WHERE id = ?1",
                        params![tc_id],
                        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
                    )
                    .optional()?;

                let (tc_code, rate_bps, collected_acc, paid_acc) = tc_info.ok_or_else(|| {
                    AppError::Validation(format!("Tax code #{} does not exist.", tc_id))
                })?;

                if rate_bps > 0 {
                    if line.debit > 0 && line.credit == 0 {
                        let tax_acc = paid_acc.ok_or_else(|| {
                            AppError::Validation(format!(
                                "Tax code '{}' has no Linked Tax Paid Account configured.",
                                tc_code
                            ))
                        })?;
                        let (net, tax, _) = split_tax_integer(line.debit, rate_bps, true)?;
                        posting_lines.push(PostingLine {
                            account_id: line.account_id,
                            debit: net,
                            credit: 0,
                            tax_code_id: Some(tc_id),
                            line_memo: line.line_memo.clone(),
                        });
                        if tax > 0 {
                            posting_lines.push(PostingLine {
                                account_id: tax_acc,
                                debit: tax,
                                credit: 0,
                                tax_code_id: Some(tc_id),
                                line_memo: format!("{} Tax Paid — {}", tc_code, line.line_memo).trim_end_matches(" — ").to_string(),
                            });
                        }
                        continue;
                    } else if line.credit > 0 && line.debit == 0 {
                        let tax_acc = collected_acc.ok_or_else(|| {
                            AppError::Validation(format!(
                                "Tax code '{}' has no Linked Tax Collected Account configured.",
                                tc_code
                            ))
                        })?;
                        let (net, tax, _) = split_tax_integer(line.credit, rate_bps, true)?;
                        posting_lines.push(PostingLine {
                            account_id: line.account_id,
                            debit: 0,
                            credit: net,
                            tax_code_id: Some(tc_id),
                            line_memo: line.line_memo.clone(),
                        });
                        if tax > 0 {
                            posting_lines.push(PostingLine {
                                account_id: tax_acc,
                                debit: 0,
                                credit: tax,
                                tax_code_id: Some(tc_id),
                                line_memo: format!("{} Tax Collected — {}", tc_code, line.line_memo).trim_end_matches(" — ").to_string(),
                            });
                        }
                        continue;
                    }
                }
            }
        }

        posting_lines.push(PostingLine {
            account_id: line.account_id,
            debit: line.debit,
            credit: line.credit,
            tax_code_id: line.tax_code_id,
            line_memo: line.line_memo,
        });
    }

    let tx = conn.transaction()?;
    let entry = crate::accounting::engine::post_journal_tx(
        &tx,
        PostJournalPayload {
            journal_no: req.journal_no,
            number_prefix: "GJ".to_string(),
            date: req.date,
            reference_no: req.reference_no,
            memo: req.memo,
            source_module: "General".to_string(),
            card_id: req.card_id,
            lines: posting_lines,
        },
    )?;
    sync_req.journal_no = Some(entry.journal_no.clone());
    crate::sync::outbox::capture_mutation_on_conn(
        &tx,
        &entry.journal_no,
        &crate::sync::outbox::SyncMutationPayload::RecordJournal(sync_req),
    )?;
    tx.commit()?;
    Ok(entry)
}

pub fn list_journal_entries(
    conn: &Connection,
    filter: JournalFilter,
) -> AppResult<Vec<JournalEntryListItem>> {
    let start_date = filter.start_date.unwrap_or_default();
    let end_date = filter.end_date.unwrap_or_default();
    let source_module = filter.source_module.unwrap_or_default();
    let search = filter.search.unwrap_or_default().trim().to_lowercase();
    let search_like = format!("%{}%", search);

    let mut stmt = conn.prepare(
        "SELECT je.id, je.journal_no, je.date, je.reference_no, je.memo,
                je.source_module, je.card_id, c.name AS card_name, je.status,
                COALESCE(SUM(jl.debit), 0) AS total_debit,
                COALESCE(SUM(jl.credit), 0) AS total_credit,
                COUNT(jl.id) AS line_count,
                COALESCE(MAX(jl.is_reconciled), 0) AS has_reconciled,
                je.created_at
         FROM journal_entries je
         LEFT JOIN cards c ON c.id = je.card_id
         LEFT JOIN journal_lines jl ON jl.journal_entry_id = je.id
         WHERE (?1 = '' OR je.date >= ?1)
           AND (?2 = '' OR je.date <= ?2)
           AND (?3 = '' OR ?3 = 'All' OR je.source_module = ?3)
           AND (?4 = '' OR
                LOWER(je.journal_no) LIKE ?5 OR
                LOWER(je.reference_no) LIKE ?5 OR
                LOWER(je.memo) LIKE ?5 OR
                LOWER(COALESCE(c.name, '')) LIKE ?5)
         GROUP BY je.id
         ORDER BY je.date DESC, je.id DESC
         LIMIT 500",
    )?;

    let rows = stmt.query_map(
        params![start_date, end_date, source_module, search, search_like],
        |r| {
            Ok(JournalEntryListItem {
                id: r.get(0)?,
                journal_no: r.get(1)?,
                date: r.get(2)?,
                reference_no: r.get(3)?,
                memo: r.get(4)?,
                source_module: r.get(5)?,
                card_id: r.get(6)?,
                card_name: r.get(7)?,
                status: r.get(8)?,
                total_debit: r.get(9)?,
                total_credit: r.get(10)?,
                line_count: r.get(11)?,
                has_reconciled_lines: r.get::<_, i64>(12)? != 0,
                created_at: r.get(13)?,
            })
        },
    )?;

    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}

pub fn get_journal_entry_detail(conn: &Connection, id: i64) -> AppResult<JournalEntryDetail> {
    let entry: JournalEntryListItem = conn
        .query_row(
            "SELECT je.id, je.journal_no, je.date, je.reference_no, je.memo,
                    je.source_module, je.card_id, c.name AS card_name, je.status,
                    COALESCE(SUM(jl.debit), 0) AS total_debit,
                    COALESCE(SUM(jl.credit), 0) AS total_credit,
                    COUNT(jl.id) AS line_count,
                    COALESCE(MAX(jl.is_reconciled), 0) AS has_reconciled,
                    je.created_at
             FROM journal_entries je
             LEFT JOIN cards c ON c.id = je.card_id
             LEFT JOIN journal_lines jl ON jl.journal_entry_id = je.id
             WHERE je.id = ?1
             GROUP BY je.id",
            params![id],
            |r| {
                Ok(JournalEntryListItem {
                    id: r.get(0)?,
                    journal_no: r.get(1)?,
                    date: r.get(2)?,
                    reference_no: r.get(3)?,
                    memo: r.get(4)?,
                    source_module: r.get(5)?,
                    card_id: r.get(6)?,
                    card_name: r.get(7)?,
                    status: r.get(8)?,
                    total_debit: r.get(9)?,
                    total_credit: r.get(10)?,
                    line_count: r.get(11)?,
                    has_reconciled_lines: r.get::<_, i64>(12)? != 0,
                    created_at: r.get(13)?,
                })
            },
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound(format!("Journal entry #{} not found.", id)))?;

    let mut stmt = conn.prepare(
        "SELECT jl.id, jl.journal_entry_id, jl.account_id, a.code, a.name,
                jl.debit, jl.credit, jl.tax_code_id, tc.code,
                jl.line_memo, jl.is_reconciled, jl.reconciliation_id
         FROM journal_lines jl
         JOIN accounts a ON a.id = jl.account_id
         LEFT JOIN tax_codes tc ON tc.id = jl.tax_code_id
         WHERE jl.journal_entry_id = ?1
         ORDER BY jl.id ASC",
    )?;

    let line_rows = stmt.query_map(params![id], |r| {
        Ok(EnrichedJournalLine {
            id: r.get(0)?,
            journal_entry_id: r.get(1)?,
            account_id: r.get(2)?,
            account_code: r.get(3)?,
            account_name: r.get(4)?,
            debit: r.get(5)?,
            credit: r.get(6)?,
            tax_code_id: r.get(7)?,
            tax_code: r.get(8)?,
            line_memo: r.get(9)?,
            is_reconciled: r.get::<_, i64>(10)? != 0,
            reconciliation_id: r.get(11)?,
        })
    })?;

    let mut lines = Vec::new();
    for row in line_rows {
        lines.push(row?);
    }

    Ok(JournalEntryDetail { entry, lines })
}

pub fn void_journal_entry(conn: &mut Connection, id: i64) -> AppResult<JournalEntry> {
    void_journal(conn, id)
}
