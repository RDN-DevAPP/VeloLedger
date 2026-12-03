use crate::error::{AppError, AppResult};
use crate::models::{LinkedAccount, UpsertLinkedAccountRequest, VALID_LINK_CATEGORIES};
use rusqlite::{params, Connection, OptionalExtension};

fn map_linked_account(row: &rusqlite::Row<'_>) -> rusqlite::Result<LinkedAccount> {
    Ok(LinkedAccount {
        id: row.get(0)?,
        category: row.get(1)?,
        link_key: row.get(2)?,
        account_id: row.get(3)?,
    })
}

pub fn list_linked_accounts(conn: &Connection) -> AppResult<Vec<LinkedAccount>> {
    let mut stmt = conn.prepare(
        "SELECT id, category, link_key, account_id
         FROM linked_accounts
         ORDER BY category ASC, id ASC",
    )?;
    let rows = stmt.query_map([], map_linked_account)?;
    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}

pub fn upsert_linked_account(
    conn: &Connection,
    req: UpsertLinkedAccountRequest,
) -> AppResult<LinkedAccount> {
    if !VALID_LINK_CATEGORIES.contains(&req.category.as_str()) {
        return Err(AppError::Validation(format!(
            "Invalid linked account category '{}'.",
            req.category
        )));
    }
    let link_key = req.link_key.trim();
    if link_key.is_empty() {
        return Err(AppError::Validation("Link key is required.".to_string()));
    }

    if let Some(acc_id) = req.account_id {
        let acc: Option<(String, i64)> = conn
            .query_row(
                "SELECT account_type, is_active FROM accounts WHERE id = ?1",
                params![acc_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;
        match acc {
            None => {
                return Err(AppError::Validation(format!(
                    "Account #{} does not exist.",
                    acc_id
                )))
            }
            Some((acc_type, _)) if acc_type != "Detail" => {
                return Err(AppError::Validation(
                    "Linked accounts must point to a Detail account.".to_string(),
                ))
            }
            Some((_, 0)) => {
                return Err(AppError::Validation(
                    "Cannot link to an inactive account.".to_string(),
                ))
            }
            _ => {}
        }
    }

    conn.execute(
        "INSERT INTO linked_accounts (category, link_key, account_id)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(link_key) DO UPDATE SET
            category = excluded.category,
            account_id = excluded.account_id",
        params![req.category, link_key, req.account_id],
    )?;

    let item = conn.query_row(
        "SELECT id, category, link_key, account_id FROM linked_accounts WHERE link_key = ?1",
        params![link_key],
        map_linked_account,
    )?;
    Ok(item)
}
