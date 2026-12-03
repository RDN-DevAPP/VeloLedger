use crate::db::Database;
use crate::error::AppResult;
use crate::models::{Card, CardTransactionSummary, CreateCardRequest, UpdateCardRequest};
use crate::repositories::card_repo;
use crate::security::{log_audit, require_permission, Permission, SessionState};
use serde_json::json;
use tauri::State;

#[tauri::command]
pub fn list_cards(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<Vec<Card>> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    card_repo::list_cards(&conn)
}

#[tauri::command]
pub fn get_next_card_code(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    card_type: String,
) -> AppResult<String> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    card_repo::get_next_card_code(&conn, &card_type)
}

#[tauri::command]
pub fn create_card(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: CreateCardRequest,
) -> AppResult<Card> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let conn = db.lock()?;
    let card = card_repo::create_card(&conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "CREATE_CARD",
        "Card",
        &card.card_code,
        json!({ "id": card.id, "name": card.name, "card_type": card.card_type }),
    );
    Ok(card)
}

#[tauri::command]
pub fn update_card(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    request: UpdateCardRequest,
) -> AppResult<Card> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let conn = db.lock()?;
    let card = card_repo::update_card(&conn, request)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "UPDATE_CARD",
        "Card",
        &card.card_code,
        json!({ "id": card.id, "name": card.name }),
    );
    Ok(card)
}

#[tauri::command]
pub fn set_card_active(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    id: i64,
    is_active: bool,
) -> AppResult<Card> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let conn = db.lock()?;
    let card = card_repo::set_card_active(&conn, id, is_active)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "TOGGLE_CARD",
        "Card",
        &card.card_code,
        json!({ "id": card.id, "is_active": is_active }),
    );
    Ok(card)
}

#[tauri::command]
pub fn delete_card(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    id: i64,
) -> AppResult<()> {
    let actor = require_permission(&session, Permission::OperateSalesPurchases)?;
    let conn = db.lock()?;
    card_repo::delete_card(&conn, id)?;
    let _ = log_audit(
        &conn,
        Some(actor.id),
        "DELETE_CARD",
        "Card",
        &id.to_string(),
        json!({ "card_id": id }),
    );
    Ok(())
}

#[tauri::command]
pub fn list_card_transactions(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    card_id: i64,
) -> AppResult<Vec<CardTransactionSummary>> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    card_repo::list_card_transactions(&conn, card_id)
}
