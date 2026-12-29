use crate::accounting::engine::{
    calc_moving_average_cost, mul_qty_price, next_document_number, post_journal_tx, validate_date,
    PostJournalPayload, PostingLine,
};
use crate::error::{AppError, AppResult};
use crate::models::{
    AdjustInventoryRequest, CreateItemRequest, InventoryMovement, Item, JournalEntry,
    UpdateItemRequest,
};
use rusqlite::{params, Connection, OptionalExtension, Transaction};

fn map_item(row: &rusqlite::Row<'_>) -> rusqlite::Result<Item> {
    Ok(Item {
        id: row.get(0)?,
        item_code: row.get(1)?,
        name: row.get(2)?,
        description: row.get(3)?,
        unit: row.get(4)?,
        is_bought: row.get::<_, i64>(5)? != 0,
        is_sold: row.get::<_, i64>(6)? != 0,
        is_inventoried: row.get::<_, i64>(7)? != 0,
        cost_of_sales_account_id: row.get(8)?,
        income_account_id: row.get(9)?,
        asset_account_id: row.get(10)?,
        standard_buy_price: row.get(11)?,
        standard_sell_price: row.get(12)?,
        tax_code_buy_id: row.get(13)?,
        tax_code_sell_id: row.get(14)?,
        quantity_on_hand: row.get(15)?,
        average_cost: row.get(16)?,
        total_value: row.get(17)?,
        min_stock_level: row.get(18)?,
        is_active: row.get::<_, i64>(19)? != 0,
    })
}

fn validate_detail_account(conn: &Connection, id: Option<i64>, label: &str) -> AppResult<()> {
    if let Some(acc_id) = id {
        let acc_type: Option<String> = conn
            .query_row(
                "SELECT account_type FROM accounts WHERE id = ?1",
                params![acc_id],
                |r| r.get(0),
            )
            .optional()?;
        match acc_type.as_deref() {
            Some("Detail") => Ok(()),
            Some(_) => Err(AppError::Validation(format!(
                "{} must be a Detail account.",
                label
            ))),
            None => Err(AppError::Validation(format!(
                "{} (#{}) does not exist.",
                label, acc_id
            ))),
        }
    } else {
        Ok(())
    }
}

pub fn get_next_item_code(conn: &Connection) -> AppResult<String> {
    let mut stmt = conn.prepare("SELECT item_code FROM items WHERE item_code LIKE 'BRG-%'")?;
    let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
    let mut max_num: u64 = 0;
    for r in rows {
        let code = r?;
        if let Some(suffix) = code.strip_prefix("BRG-") {
            if let Ok(n) = suffix.parse::<u64>() {
                if n > max_num {
                    max_num = n;
                }
            }
        }
    }
    Ok(format!("BRG-{:03}", max_num + 1))
}

pub fn list_items(conn: &Connection) -> AppResult<Vec<Item>> {
    let mut stmt = conn.prepare(
        "SELECT id, item_code, name, description, unit,
                is_bought, is_sold, is_inventoried,
                cost_of_sales_account_id, income_account_id, asset_account_id,
                standard_buy_price, standard_sell_price,
                tax_code_buy_id, tax_code_sell_id,
                quantity_on_hand, average_cost, total_value, min_stock_level, is_active
         FROM items
         ORDER BY item_code ASC",
    )?;
    let rows = stmt.query_map([], map_item)?;
    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}

pub fn get_item_by_id(conn: &Connection, id: i64) -> AppResult<Item> {
    conn.query_row(
        "SELECT id, item_code, name, description, unit,
                is_bought, is_sold, is_inventoried,
                cost_of_sales_account_id, income_account_id, asset_account_id,
                standard_buy_price, standard_sell_price,
                tax_code_buy_id, tax_code_sell_id,
                quantity_on_hand, average_cost, total_value, min_stock_level, is_active
         FROM items WHERE id = ?1",
        params![id],
        map_item,
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Item #{} not found.", id)))
}

pub fn create_item(conn: &Connection, req: CreateItemRequest) -> AppResult<Item> {
    let name = req.name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Item name is required.".to_string()));
    }
    if !req.is_bought && !req.is_sold && !req.is_inventoried {
        return Err(AppError::Validation(
            "Select at least one MYOB item flag (I Buy, I Sell, or I Inventory).".to_string(),
        ));
    }
    if req.is_inventoried
        && (req.asset_account_id.is_none() || req.cost_of_sales_account_id.is_none())
    {
        return Err(AppError::Validation(
            "Inventoried items require both an Asset Account for Item Inventory and a Cost of Sales Account.".to_string(),
        ));
    }
    if req.is_sold && req.income_account_id.is_none() {
        return Err(AppError::Validation(
            "Items marked 'I Sell This Item' require an Income Account for Tracking Sales.".to_string(),
        ));
    }

    validate_detail_account(conn, req.cost_of_sales_account_id, "Cost of Sales account")?;
    validate_detail_account(conn, req.income_account_id, "Income account")?;
    validate_detail_account(conn, req.asset_account_id, "Inventory Asset account")?;

    let item_code = if req.item_code.trim().is_empty() {
        get_next_item_code(conn)?
    } else {
        req.item_code.trim().to_uppercase()
    };

    let dup: i64 = conn.query_row(
        "SELECT COUNT(*) FROM items WHERE UPPER(item_code) = ?1",
        params![item_code],
        |r| r.get(0),
    )?;
    if dup > 0 {
        return Err(AppError::Conflict(format!(
            "Item code '{}' already exists.",
            item_code
        )));
    }

    let unit = if req.unit.trim().is_empty() {
        "Pcs".to_string()
    } else {
        req.unit.trim().to_string()
    };

    conn.execute(
        "INSERT INTO items (
            item_code, name, description, unit,
            is_bought, is_sold, is_inventoried,
            cost_of_sales_account_id, income_account_id, asset_account_id,
            standard_buy_price, standard_sell_price,
            tax_code_buy_id, tax_code_sell_id,
            quantity_on_hand, average_cost, total_value, min_stock_level, is_active
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 0.0, 0, 0, ?15, ?16)",
        params![
            item_code,
            name,
            req.description.trim(),
            unit,
            if req.is_bought { 1 } else { 0 },
            if req.is_sold { 1 } else { 0 },
            if req.is_inventoried { 1 } else { 0 },
            req.cost_of_sales_account_id,
            req.income_account_id,
            req.asset_account_id,
            req.standard_buy_price.max(0),
            req.standard_sell_price.max(0),
            req.tax_code_buy_id,
            req.tax_code_sell_id,
            req.min_stock_level.max(0.0),
            if req.is_active.unwrap_or(true) { 1 } else { 0 }
        ],
    )?;

    let id = conn.last_insert_rowid();
    get_item_by_id(conn, id)
}

pub fn update_item(conn: &Connection, req: UpdateItemRequest) -> AppResult<Item> {
    let name = req.name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Item name is required.".to_string()));
    }
    let item_code = req.item_code.trim().to_uppercase();
    if item_code.is_empty() {
        return Err(AppError::Validation("Item code is required.".to_string()));
    }
    if req.is_inventoried && (req.asset_account_id.is_none() || req.cost_of_sales_account_id.is_none()) {
        return Err(AppError::Validation(
            "Inventoried items require both an Inventory Asset Account and Cost of Sales Account.".to_string(),
        ));
    }
    if req.is_sold && req.income_account_id.is_none() {
        return Err(AppError::Validation(
            "Items marked 'I Sell This Item' require an Income Account.".to_string(),
        ));
    }

    validate_detail_account(conn, req.cost_of_sales_account_id, "Cost of Sales account")?;
    validate_detail_account(conn, req.income_account_id, "Income account")?;
    validate_detail_account(conn, req.asset_account_id, "Inventory Asset account")?;

    let dup: i64 = conn.query_row(
        "SELECT COUNT(*) FROM items WHERE UPPER(item_code) = ?1 AND id != ?2",
        params![item_code, req.id],
        |r| r.get(0),
    )?;
    if dup > 0 {
        return Err(AppError::Conflict(format!(
            "Item code '{}' is already used by another item.",
            item_code
        )));
    }

    let unit = if req.unit.trim().is_empty() {
        "Pcs".to_string()
    } else {
        req.unit.trim().to_string()
    };

    let updated = conn.execute(
        "UPDATE items
         SET item_code = ?1, name = ?2, description = ?3, unit = ?4,
             is_bought = ?5, is_sold = ?6, is_inventoried = ?7,
             cost_of_sales_account_id = ?8, income_account_id = ?9, asset_account_id = ?10,
             standard_buy_price = ?11, standard_sell_price = ?12,
             tax_code_buy_id = ?13, tax_code_sell_id = ?14,
             min_stock_level = ?15, is_active = ?16
         WHERE id = ?17",
        params![
            item_code,
            name,
            req.description.trim(),
            unit,
            if req.is_bought { 1 } else { 0 },
            if req.is_sold { 1 } else { 0 },
            if req.is_inventoried { 1 } else { 0 },
            req.cost_of_sales_account_id,
            req.income_account_id,
            req.asset_account_id,
            req.standard_buy_price.max(0),
            req.standard_sell_price.max(0),
            req.tax_code_buy_id,
            req.tax_code_sell_id,
            req.min_stock_level.max(0.0),
            if req.is_active { 1 } else { 0 },
            req.id
        ],
    )?;

    if updated == 0 {
        return Err(AppError::NotFound(format!("Item #{} not found.", req.id)));
    }

    get_item_by_id(conn, req.id)
}

pub fn set_item_active(conn: &Connection, id: i64, is_active: bool) -> AppResult<Item> {
    let updated = conn.execute(
        "UPDATE items SET is_active = ?1 WHERE id = ?2",
        params![if is_active { 1 } else { 0 }, id],
    )?;
    if updated == 0 {
        return Err(AppError::NotFound(format!("Item #{} not found.", id)));
    }
    get_item_by_id(conn, id)
}

pub fn delete_item(conn: &Connection, id: i64) -> AppResult<()> {
    let mov_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM inventory_movements WHERE item_id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    let sale_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM sale_lines WHERE item_id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    let purch_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM purchase_lines WHERE item_id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    if mov_count > 0 || sale_count > 0 || purch_count > 0 {
        return Err(AppError::Forbidden(
            "Cannot delete an item that has transaction or stock movement history. Deactivate it instead.".to_string(),
        ));
    }
    let deleted = conn.execute("DELETE FROM items WHERE id = ?1", params![id])?;
    if deleted == 0 {
        return Err(AppError::NotFound(format!("Item #{} not found.", id)));
    }
    Ok(())
}

pub fn list_item_movements(conn: &Connection, item_id: i64) -> AppResult<Vec<InventoryMovement>> {
    let mut stmt = conn.prepare(
        "SELECT im.id, im.item_id, im.date, im.movement_type, im.reference_no,
                im.quantity_change, im.unit_cost, im.total_cost_change,
                im.balance_qty, im.balance_avg_cost, im.journal_entry_id, je.journal_no
         FROM inventory_movements im
         LEFT JOIN journal_entries je ON je.id = im.journal_entry_id
         WHERE im.item_id = ?1
         ORDER BY im.date ASC, im.id ASC",
    )?;
    let rows = stmt.query_map(params![item_id], |r| {
        Ok(InventoryMovement {
            id: r.get(0)?,
            item_id: r.get(1)?,
            date: r.get(2)?,
            movement_type: r.get(3)?,
            reference_no: r.get(4)?,
            quantity_change: r.get(5)?,
            unit_cost: r.get(6)?,
            total_cost_change: r.get(7)?,
            balance_qty: r.get(8)?,
            balance_avg_cost: r.get(9)?,
            journal_entry_id: r.get(10)?,
            journal_no: r.get(11)?,
        })
    })?;
    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}

/// Pending movement record written after `post_journal_tx` provides `journal_entry_id`.
#[derive(Debug, Clone)]
pub struct PendingMovement {
    pub item_id: i64,
    pub date: String,
    pub movement_type: String,
    pub reference_no: String,
    pub quantity_change: f64,
    pub unit_cost: i64,
    pub total_cost_change: i64,
    pub balance_qty: f64,
    pub balance_avg_cost: i64,
}

/// Updates an inventoried item's Moving Average Cost on stock-in (Purchase, SaleReturn, Positive Adjustment).
pub fn apply_stock_in_tx(
    tx: &Transaction<'_>,
    item: &Item,
    date: &str,
    movement_type: &str,
    reference_no: &str,
    qty_in: f64,
    total_net_cost: i64,
) -> AppResult<PendingMovement> {
    if qty_in <= 0.0 {
        return Err(AppError::Validation(
            "Stock-in quantity must be positive.".to_string(),
        ));
    }

    let new_qty_raw = item.quantity_on_hand + qty_in;
    let new_qty = if new_qty_raw.abs() < 1e-9 {
        0.0
    } else {
        new_qty_raw
    };
    let new_total_value = item
        .total_value
        .checked_add(total_net_cost)
        .ok_or_else(|| AppError::Internal("Inventory value overflow".to_string()))?;
    let new_avg_cost = calc_moving_average_cost(new_total_value, new_qty)?;
    let unit_cost = calc_moving_average_cost(total_net_cost, qty_in)?;

    tx.execute(
        "UPDATE items SET quantity_on_hand = ?1, average_cost = ?2, total_value = ?3 WHERE id = ?4",
        params![new_qty, new_avg_cost, new_total_value, item.id],
    )?;

    Ok(PendingMovement {
        item_id: item.id,
        date: date.to_string(),
        movement_type: movement_type.to_string(),
        reference_no: reference_no.to_string(),
        quantity_change: qty_in,
        unit_cost,
        total_cost_change: total_net_cost,
        balance_qty: new_qty,
        balance_avg_cost: new_avg_cost,
    })
}

/// Updates an inventoried item on stock-out (Sale, PurchaseReturn, Negative Adjustment).
/// Returns `(total_cogs_minor, unit_cost_snapshot, PendingMovement)`.
#[allow(clippy::too_many_arguments)]
pub fn apply_stock_out_tx(
    tx: &Transaction<'_>,
    item: &Item,
    date: &str,
    movement_type: &str,
    reference_no: &str,
    qty_out: f64,
    explicit_total_cost: Option<i64>,
    allow_negative_stock: bool,
) -> AppResult<(i64, i64, PendingMovement)> {
    if qty_out <= 0.0 {
        return Err(AppError::Validation(
            "Stock-out quantity must be positive.".to_string(),
        ));
    }

    if !allow_negative_stock && (item.quantity_on_hand + 1e-9) < qty_out {
        return Err(AppError::Validation(format!(
            "Insufficient stock for '{} {}'. On hand: {}, requested: {}.",
            item.item_code, item.name, item.quantity_on_hand, qty_out
        )));
    }

    let avg_snapshot = item.average_cost;
    let remaining_qty_raw = item.quantity_on_hand - qty_out;
    let new_qty = if remaining_qty_raw.abs() < 1e-9 {
        0.0
    } else {
        remaining_qty_raw
    };

    let cogs_total = if let Some(explicit) = explicit_total_cost {
        if new_qty == 0.0 && item.total_value >= 0 {
            item.total_value
        } else {
            explicit
        }
    } else if new_qty == 0.0 && item.total_value >= 0 {
        // Exact clearance avoids residual penny drift
        item.total_value
    } else {
        mul_qty_price(qty_out, avg_snapshot)?
    };

    let new_total_value = item
        .total_value
        .checked_sub(cogs_total)
        .ok_or_else(|| AppError::Internal("Inventory value underflow".to_string()))?;

    let new_avg_cost = if new_qty > 1e-6 && new_total_value > 0 {
        calc_moving_average_cost(new_total_value, new_qty)?
    } else if new_qty <= 1e-6 {
        0
    } else {
        avg_snapshot
    };

    tx.execute(
        "UPDATE items SET quantity_on_hand = ?1, average_cost = ?2, total_value = ?3 WHERE id = ?4",
        params![new_qty, new_avg_cost, new_total_value, item.id],
    )?;

    let unit_cost_used = if explicit_total_cost.is_some() {
        calc_moving_average_cost(cogs_total, qty_out)?
    } else {
        avg_snapshot
    };

    let mov = PendingMovement {
        item_id: item.id,
        date: date.to_string(),
        movement_type: movement_type.to_string(),
        reference_no: reference_no.to_string(),
        quantity_change: -qty_out,
        unit_cost: unit_cost_used,
        total_cost_change: -cogs_total,
        balance_qty: new_qty,
        balance_avg_cost: new_avg_cost,
    };

    Ok((cogs_total, unit_cost_used, mov))
}

pub fn insert_movements_tx(
    tx: &Transaction<'_>,
    movements: &[PendingMovement],
    journal_entry_id: Option<i64>,
) -> AppResult<()> {
    for m in movements {
        tx.execute(
            "INSERT INTO inventory_movements (
                item_id, date, movement_type, reference_no,
                quantity_change, unit_cost, total_cost_change,
                balance_qty, balance_avg_cost, journal_entry_id
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                m.item_id,
                m.date,
                m.movement_type,
                m.reference_no,
                m.quantity_change,
                m.unit_cost,
                m.total_cost_change,
                m.balance_qty,
                m.balance_avg_cost,
                journal_entry_id
            ],
        )?;
    }
    Ok(())
}

/// Posts an Inventory Adjustment or Stock Opname atomically, updating item stock/valuation
/// and generating a balanced Inventory Asset <-> Shrinkage/Adjustment journal entry.
pub fn adjust_inventory(
    conn: &mut Connection,
    req: AdjustInventoryRequest,
) -> AppResult<JournalEntry> {
    let sync_req = req.clone();
    validate_date(&req.date)?;
    let mov_type = match req.movement_type.as_str() {
        "StockOpname" => "StockOpname",
        _ => "Adjustment",
    };

    let active_lines: Vec<_> = req
        .lines
        .into_iter()
        .filter(|l| l.quantity_change.abs() > 1e-9)
        .collect();
    if active_lines.is_empty() {
        return Err(AppError::Validation(
            "Please enter at least one non-zero quantity adjustment.".to_string(),
        ));
    }

    let tx = conn.transaction()?;
    let prefix = if mov_type == "StockOpname" { "OPN" } else { "ADJ" };
    let doc_no = next_document_number(&tx, prefix, &req.date)?;
    let ref_no = if req.reference_no.trim().is_empty() {
        doc_no.clone()
    } else {
        req.reference_no.trim().to_string()
    };

    let mut posting_lines: Vec<PostingLine> = Vec::new();
    let mut pending_movements: Vec<PendingMovement> = Vec::new();

    for line in active_lines {
        let item = get_item_by_id(&tx, line.item_id)?;
        if !item.is_inventoried {
            return Err(AppError::Validation(format!(
                "Item '{} {}' is not marked as Inventoried.",
                item.item_code, item.name
            )));
        }
        let asset_acc = item.asset_account_id.ok_or_else(|| {
            AppError::Validation(format!(
                "Item '{} {}' has no Inventory Asset account configured.",
                item.item_code, item.name
            ))
        })?;

        if line.quantity_change > 0.0 {
            let unit_cost = line
                .unit_cost
                .filter(|&c| c > 0)
                .or(if item.average_cost > 0 {
                    Some(item.average_cost)
                } else {
                    None
                })
                .unwrap_or(item.standard_buy_price);

            let total_cost = mul_qty_price(line.quantity_change, unit_cost)?;
            let mov = apply_stock_in_tx(
                &tx,
                &item,
                &req.date,
                mov_type,
                &ref_no,
                line.quantity_change,
                total_cost,
            )?;
            pending_movements.push(mov);

            if total_cost > 0 {
                let memo_str = if line.line_memo.trim().is_empty() {
                    format!("{} +{} {}", item.item_code, line.quantity_change, item.unit)
                } else {
                    line.line_memo.trim().to_string()
                };
                posting_lines.push(PostingLine {
                    account_id: asset_acc,
                    debit: total_cost,
                    credit: 0,
                    tax_code_id: None,
                    line_memo: memo_str.clone(),
                });
                posting_lines.push(PostingLine {
                    account_id: line.contra_account_id,
                    debit: 0,
                    credit: total_cost,
                    tax_code_id: None,
                    line_memo: memo_str,
                });
            }
        } else {
            let qty_out = -line.quantity_change;
            let (total_cost, _, mov) = apply_stock_out_tx(
                &tx,
                &item,
                &req.date,
                mov_type,
                &ref_no,
                qty_out,
                None,
                false,
            )?;
            pending_movements.push(mov);

            if total_cost > 0 {
                let memo_str = if line.line_memo.trim().is_empty() {
                    format!("{} -{} {}", item.item_code, qty_out, item.unit)
                } else {
                    line.line_memo.trim().to_string()
                };
                posting_lines.push(PostingLine {
                    account_id: line.contra_account_id,
                    debit: total_cost,
                    credit: 0,
                    tax_code_id: None,
                    line_memo: memo_str.clone(),
                });
                posting_lines.push(PostingLine {
                    account_id: asset_acc,
                    debit: 0,
                    credit: total_cost,
                    tax_code_id: None,
                    line_memo: memo_str,
                });
            }
        }
    }

    let memo = if req.memo.trim().is_empty() {
        format!("Inventory {} ({})", mov_type, ref_no)
    } else {
        req.memo.trim().to_string()
    };

    let entry = if !posting_lines.is_empty() {
        post_journal_tx(
            &tx,
            PostJournalPayload {
                journal_no: Some(doc_no.clone()),
                number_prefix: prefix.to_string(),
                date: req.date.clone(),
                reference_no: ref_no,
                memo,
                source_module: "Inventory".to_string(),
                card_id: None,
                lines: posting_lines,
            },
        )?
    } else {
        return Err(AppError::Validation(
            "Adjustment has zero monetary value (unit cost is Rp 0,00). Enter a unit cost to post a valued inventory adjustment.".to_string(),
        ));
    };

    insert_movements_tx(&tx, &pending_movements, Some(entry.id))?;
    crate::sync::outbox::capture_mutation_on_conn(
        &tx,
        &entry.journal_no,
        &crate::sync::outbox::SyncMutationPayload::AdjustInventory(sync_req),
    )?;
    tx.commit()?;
    Ok(entry)
}
