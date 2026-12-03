use crate::db::Database;
use crate::error::AppResult;
use crate::models::{
    AdjustInventoryRequest, CreateItemRequest, InventoryMovement, Item, JournalEntry,
    UpdateItemRequest,
};
use crate::repositories::inventory_repo;
use crate::security::{log_audit, require_permission, Permission, SessionState};
use serde_json::json;
use tauri::State;

#[tauri::command]
pub fn list_items(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<Vec<Item>> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    inventory_repo::list_items(&conn)
}

#[tauri::command]
pub fn get_next_item_code(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<String> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    inventory_repo::get_next_item_code(&conn)
}

#[tauri::command]
pub fn create_item(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: CreateItemRequest,
) -> AppResult<Item> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let conn = db.lock()?;
    let item = inventory_repo::create_item(&conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "CREATE_ITEM",
        "Item",
        &item.item_code,
        json!({ "id": item.id, "name": item.name }),
    );
    Ok(item)
}

#[tauri::command]
pub fn update_item(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: UpdateItemRequest,
) -> AppResult<Item> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let conn = db.lock()?;
    let item = inventory_repo::update_item(&conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "UPDATE_ITEM",
        "Item",
        &item.item_code,
        json!({ "id": item.id, "name": item.name }),
    );
    Ok(item)
}

#[tauri::command]
pub fn set_item_active(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    id: i64,
    is_active: bool,
) -> AppResult<Item> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let conn = db.lock()?;
    let item = inventory_repo::set_item_active(&conn, id, is_active)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "TOGGLE_ITEM",
        "Item",
        &item.item_code,
        json!({ "id": item.id, "is_active": is_active }),
    );
    Ok(item)
}

#[tauri::command]
pub fn delete_item(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    id: i64,
) -> AppResult<()> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let conn = db.lock()?;
    inventory_repo::delete_item(&conn, id)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "DELETE_ITEM",
        "Item",
        &id.to_string(),
        json!({ "item_id": id }),
    );
    Ok(())
}

#[tauri::command]
pub fn list_item_movements(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    item_id: i64,
) -> AppResult<Vec<InventoryMovement>> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    inventory_repo::list_item_movements(&conn, item_id)
}

#[tauri::command]
pub fn adjust_inventory(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: AdjustInventoryRequest,
) -> AppResult<JournalEntry> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let mut conn = db.lock()?;
    let entry = inventory_repo::adjust_inventory(&mut conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "ADJUST_INVENTORY",
        "JournalEntry",
        &entry.journal_no,
        json!({ "id": entry.id, "date": entry.date }),
    );
    Ok(entry)
}
