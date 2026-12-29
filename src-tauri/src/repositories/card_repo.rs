use crate::error::{AppError, AppResult};
use crate::models::{
    Card, CardTransactionSummary, CreateCardRequest, UpdateCardRequest, VALID_CARD_TYPES,
};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};

fn map_card(row: &rusqlite::Row<'_>) -> rusqlite::Result<Card> {
    Ok(Card {
        id: row.get(0)?,
        card_code: row.get(1)?,
        card_type: row.get(2)?,
        name: row.get(3)?,
        phone: row.get(4)?,
        email: row.get(5)?,
        address: row.get(6)?,
        npwp: row.get(7)?,
        credit_limit: row.get(8)?,
        payment_terms_days: row.get(9)?,
        is_active: row.get::<_, i64>(10)? != 0,
        created_at: row.get(11)?,
    })
}

fn card_prefix(card_type: &str) -> &'static str {
    match card_type {
        "Customer" => "CUST",
        "Supplier" => "SUPP",
        "Employee" => "EMP",
        _ => "PER",
    }
}

pub fn get_next_card_code(conn: &Connection, card_type: &str) -> AppResult<String> {
    if !VALID_CARD_TYPES.contains(&card_type) {
        return Err(AppError::Validation(format!(
            "Invalid card type '{}'.",
            card_type
        )));
    }
    let prefix = card_prefix(card_type);
    let pattern = format!("{}-%", prefix);
    let head = format!("{}-", prefix);

    let mut stmt = conn.prepare("SELECT card_code FROM cards WHERE card_code LIKE ?1")?;
    let rows = stmt.query_map(params![pattern], |r| r.get::<_, String>(0))?;

    let mut max_num: u64 = 0;
    for r in rows {
        let code = r?;
        if let Some(suffix) = code.strip_prefix(&head) {
            if let Ok(n) = suffix.parse::<u64>() {
                if n > max_num {
                    max_num = n;
                }
            }
        }
    }
    Ok(format!("{}-{:03}", prefix, max_num + 1))
}

pub fn list_cards(conn: &Connection) -> AppResult<Vec<Card>> {
    let mut stmt = conn.prepare(
        "SELECT id, card_code, card_type, name, phone, email, address, npwp,
                credit_limit, payment_terms_days, is_active, created_at
         FROM cards
         ORDER BY card_code ASC",
    )?;
    let rows = stmt.query_map([], map_card)?;
    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}

pub fn get_card_by_id(conn: &Connection, id: i64) -> AppResult<Card> {
    conn.query_row(
        "SELECT id, card_code, card_type, name, phone, email, address, npwp,
                credit_limit, payment_terms_days, is_active, created_at
         FROM cards WHERE id = ?1",
        params![id],
        map_card,
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Card #{} not found.", id)))
}

pub fn create_card(conn: &Connection, req: CreateCardRequest) -> AppResult<Card> {
    if !VALID_CARD_TYPES.contains(&req.card_type.as_str()) {
        return Err(AppError::Validation(format!(
            "Invalid card type '{}'.",
            req.card_type
        )));
    }
    let name = req.name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Card name is required.".to_string()));
    }
    if req.credit_limit < 0 {
        return Err(AppError::Validation(
            "Credit limit cannot be negative.".to_string(),
        ));
    }
    if req.payment_terms_days < 0 {
        return Err(AppError::Validation(
            "Payment terms days cannot be negative.".to_string(),
        ));
    }

    let card_code = if req.card_code.trim().is_empty() {
        get_next_card_code(conn, &req.card_type)?
    } else {
        req.card_code.trim().to_uppercase()
    };

    let dup: i64 = conn.query_row(
        "SELECT COUNT(*) FROM cards WHERE UPPER(card_code) = ?1",
        params![card_code],
        |r| r.get(0),
    )?;
    if dup > 0 {
        return Err(AppError::Conflict(format!(
            "Card code '{}' already exists.",
            card_code
        )));
    }

    let created_at = Utc::now().to_rfc3339();
    let is_active = req.is_active.unwrap_or(true);

    let mut sync_req = req.clone();
    sync_req.card_code = card_code.clone();

    conn.execute_batch("SAVEPOINT sp_sync_create_card;")?;
    let res = (|| -> AppResult<i64> {
        conn.execute(
            "INSERT INTO cards (
                card_code, card_type, name, phone, email, address, npwp,
                credit_limit, payment_terms_days, is_active, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                card_code,
                req.card_type,
                name,
                req.phone.trim(),
                req.email.trim(),
                req.address.trim(),
                req.npwp.trim(),
                req.credit_limit,
                req.payment_terms_days,
                if is_active { 1 } else { 0 },
                created_at
            ],
        )?;
        let id = conn.last_insert_rowid();
        crate::sync::outbox::capture_mutation_on_conn(
            conn,
            &card_code,
            &crate::sync::outbox::SyncMutationPayload::CreateCard(sync_req),
        )?;
        Ok(id)
    })();

    match res {
        Ok(id) => {
            conn.execute_batch("RELEASE SAVEPOINT sp_sync_create_card;")?;
            get_card_by_id(conn, id)
        }
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK TO SAVEPOINT sp_sync_create_card; RELEASE SAVEPOINT sp_sync_create_card;");
            Err(err)
        }
    }
}

pub fn update_card(conn: &Connection, req: UpdateCardRequest) -> AppResult<Card> {
    if !VALID_CARD_TYPES.contains(&req.card_type.as_str()) {
        return Err(AppError::Validation(format!(
            "Invalid card type '{}'.",
            req.card_type
        )));
    }
    let name = req.name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Card name is required.".to_string()));
    }
    let card_code = req.card_code.trim().to_uppercase();
    if card_code.is_empty() {
        return Err(AppError::Validation("Card code is required.".to_string()));
    }
    if req.credit_limit < 0 {
        return Err(AppError::Validation(
            "Credit limit cannot be negative.".to_string(),
        ));
    }
    if req.payment_terms_days < 0 {
        return Err(AppError::Validation(
            "Payment terms days cannot be negative.".to_string(),
        ));
    }

    let dup: i64 = conn.query_row(
        "SELECT COUNT(*) FROM cards WHERE UPPER(card_code) = ?1 AND id != ?2",
        params![card_code, req.id],
        |r| r.get(0),
    )?;
    if dup > 0 {
        return Err(AppError::Conflict(format!(
            "Card code '{}' is already used by another card.",
            card_code
        )));
    }

    let updated = conn.execute(
        "UPDATE cards
         SET card_code = ?1, card_type = ?2, name = ?3, phone = ?4, email = ?5,
             address = ?6, npwp = ?7, credit_limit = ?8, payment_terms_days = ?9, is_active = ?10
         WHERE id = ?11",
        params![
            card_code,
            req.card_type,
            name,
            req.phone.trim(),
            req.email.trim(),
            req.address.trim(),
            req.npwp.trim(),
            req.credit_limit,
            req.payment_terms_days,
            if req.is_active { 1 } else { 0 },
            req.id
        ],
    )?;

    if updated == 0 {
        return Err(AppError::NotFound(format!("Card #{} not found.", req.id)));
    }

    get_card_by_id(conn, req.id)
}

pub fn set_card_active(conn: &Connection, id: i64, is_active: bool) -> AppResult<Card> {
    let updated = conn.execute(
        "UPDATE cards SET is_active = ?1 WHERE id = ?2",
        params![if is_active { 1 } else { 0 }, id],
    )?;
    if updated == 0 {
        return Err(AppError::NotFound(format!("Card #{} not found.", id)));
    }
    get_card_by_id(conn, id)
}

pub fn delete_card(conn: &Connection, id: i64) -> AppResult<()> {
    let used: i64 = conn.query_row(
        "SELECT COUNT(*) FROM journal_entries WHERE card_id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    if used > 0 {
        return Err(AppError::Forbidden(
            "Cannot delete a card with linked transactions. Deactivate it instead.".to_string(),
        ));
    }
    let deleted = conn.execute("DELETE FROM cards WHERE id = ?1", params![id])?;
    if deleted == 0 {
        return Err(AppError::NotFound(format!("Card #{} not found.", id)));
    }
    Ok(())
}

pub fn list_card_transactions(conn: &Connection, card_id: i64) -> AppResult<Vec<CardTransactionSummary>> {
    let mut stmt = conn.prepare(
        "SELECT je.id, je.journal_no, je.date, je.reference_no, je.memo,
                je.source_module, je.status,
                COALESCE(SUM(jl.debit), 0) AS total_amount
         FROM journal_entries je
         LEFT JOIN journal_lines jl ON jl.journal_entry_id = je.id
         WHERE je.card_id = ?1
         GROUP BY je.id
         ORDER BY je.date DESC, je.id DESC
         LIMIT 50",
    )?;
    let rows = stmt.query_map(params![card_id], |r| {
        Ok(CardTransactionSummary {
            id: r.get(0)?,
            journal_no: r.get(1)?,
            date: r.get(2)?,
            reference_no: r.get(3)?,
            memo: r.get(4)?,
            source_module: r.get(5)?,
            status: r.get(6)?,
            total_amount: r.get(7)?,
        })
    })?;
    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}
