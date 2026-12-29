use crate::error::{AppError, AppResult};
use crate::models::{
    AdjustInventoryRequest, CreateCardRequest, CreatePurchaseRequest, CreateSaleRequest,
    ReceiveMoneyRequest, RecordJournalEntryRequest, RecordPaymentRequest, SetLockDateRequest,
    SpendMoneyRequest, TransferMoneyRequest,
};
use crate::repositories::{
    banking_repo, card_repo, fiscal_repo, inventory_repo, journal_repo, payment_repo,
    purchases_repo, sales_repo,
};
use crate::security::Permission;
use crate::sync::ensure_sync_config;
use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::cell::Cell;
use uuid::Uuid;

thread_local! {
    static SUPPRESS_SYNC_CAPTURE: Cell<bool> = const { Cell::new(false) };
}

struct SuppressGuard(bool);

impl Drop for SuppressGuard {
    fn drop(&mut self) {
        SUPPRESS_SYNC_CAPTURE.with(|flag| flag.set(self.0));
    }
}

/// Runs `f` with automatic outbox/changelog capture suppressed (used when replaying pulled/pushed events).
pub fn with_sync_suppressed<F, R>(f: F) -> R
where
    F: FnOnce() -> R,
{
    let prev = SUPPRESS_SYNC_CAPTURE.with(|flag| {
        let old = flag.get();
        flag.set(true);
        old
    });
    let _guard = SuppressGuard(prev);
    f()
}

/// Canonical serializable payload stored in `sync_outbox.payload_json` and `sync_changelog.payload_json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "op", content = "data")]
pub enum SyncMutationPayload {
    RecordJournal(RecordJournalEntryRequest),
    SpendMoney(SpendMoneyRequest),
    ReceiveMoney(ReceiveMoneyRequest),
    TransferMoney(TransferMoneyRequest),
    CreateSale(CreateSaleRequest),
    CreatePurchase(CreatePurchaseRequest),
    RecordCustomerPayment(RecordPaymentRequest),
    RecordSupplierPayment(RecordPaymentRequest),
    AdjustInventory(AdjustInventoryRequest),
    CreateCard(CreateCardRequest),
    SetLockDate(SetLockDateRequest),
}

impl SyncMutationPayload {
    pub fn entity_type(&self) -> &'static str {
        match self {
            SyncMutationPayload::RecordJournal(_) => "JOURNAL",
            SyncMutationPayload::SpendMoney(_)
            | SyncMutationPayload::ReceiveMoney(_)
            | SyncMutationPayload::TransferMoney(_) => "BANKING",
            SyncMutationPayload::CreateSale(_) | SyncMutationPayload::RecordCustomerPayment(_) => {
                "SALE"
            }
            SyncMutationPayload::CreatePurchase(_)
            | SyncMutationPayload::RecordSupplierPayment(_) => "PURCHASE",
            SyncMutationPayload::AdjustInventory(_) => "INVENTORY",
            SyncMutationPayload::CreateCard(_) => "CARD",
            SyncMutationPayload::SetLockDate(_) => "FISCAL_LOCK",
        }
    }

    pub fn required_permission(&self) -> Permission {
        match self {
            SyncMutationPayload::CreateSale(_)
            | SyncMutationPayload::CreatePurchase(_)
            | SyncMutationPayload::RecordCustomerPayment(_)
            | SyncMutationPayload::RecordSupplierPayment(_)
            | SyncMutationPayload::AdjustInventory(_)
            | SyncMutationPayload::CreateCard(_) => Permission::OperateSalesPurchases,
            SyncMutationPayload::RecordJournal(_)
            | SyncMutationPayload::SpendMoney(_)
            | SyncMutationPayload::ReceiveMoney(_)
            | SyncMutationPayload::TransferMoney(_) => Permission::ManageAccounting,
            SyncMutationPayload::SetLockDate(_) => Permission::AdminOnly,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutboxItem {
    pub id: i64,
    pub event_uuid: String,
    pub entity_type: String,
    pub payload_json: String,
    pub status: String,
    pub error_message: Option<String>,
    pub created_at: String,
    pub synced_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutboxSummary {
    pub pending_count: i64,
    pub synced_count: i64,
    pub rejected_count: i64,
    pub recent_items: Vec<OutboxItem>,
}

/// Atomically records a local write inside the active SQLite transaction (or connection):
/// - If `sync_config.mode == 'client'`, enqueues a `pending` row in `sync_outbox`.
/// - If `sync_config.mode == 'admin_server'`, appends a monotonic row in `sync_changelog`.
/// - If `sync_config.mode == 'standalone'` or capture is suppressed, does nothing.
pub fn capture_mutation_on_conn(
    conn: &Connection,
    entity_id: &str,
    payload: &SyncMutationPayload,
) -> AppResult<()> {
    let suppressed = SUPPRESS_SYNC_CAPTURE.with(Cell::get);
    if suppressed {
        return Ok(());
    }

    let cfg = ensure_sync_config(conn)?;
    if cfg.mode == "standalone" {
        return Ok(());
    }

    let payload_json = serde_json::to_string(payload)
        .map_err(|e| AppError::Internal(format!("Failed to serialize sync payload: {e}")))?;
    let event_uuid = Uuid::new_v4().to_string();
    let entity_type = payload.entity_type();
    let now = Utc::now().to_rfc3339();

    if cfg.mode == "client" {
        conn.execute(
            "INSERT INTO sync_outbox (event_uuid, entity_type, payload_json, status, error_message, created_at, synced_at)
             VALUES (?1, ?2, ?3, 'pending', NULL, ?4, NULL)",
            params![event_uuid, entity_type, payload_json, now],
        )?;
    } else if cfg.mode == "admin_server" {
        conn.execute(
            "INSERT INTO sync_changelog (event_uuid, origin_device_id, entity_type, entity_id, payload_json, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![event_uuid, cfg.device_id, entity_type, entity_id, payload_json, now],
        )?;
    }

    Ok(())
}

/// Replays a `SyncMutationPayload` through the authoritative Rust accounting/inventory engine
/// with sync capture suppressed (used by both Admin push validation and Client delta pull).
pub fn apply_mutation_payload(
    conn: &mut Connection,
    actor_user_id: Option<i64>,
    payload: SyncMutationPayload,
) -> AppResult<String> {
    with_sync_suppressed(|| match payload {
        SyncMutationPayload::RecordJournal(req) => {
            let entry = journal_repo::record_journal_entry(conn, req)?;
            Ok(entry.journal_no)
        }
        SyncMutationPayload::SpendMoney(req) => {
            let entry = banking_repo::record_spend_money(conn, req)?;
            Ok(entry.journal_no)
        }
        SyncMutationPayload::ReceiveMoney(req) => {
            let entry = banking_repo::record_receive_money(conn, req)?;
            Ok(entry.journal_no)
        }
        SyncMutationPayload::TransferMoney(req) => {
            let entry = banking_repo::record_transfer_money(conn, req)?;
            Ok(entry.journal_no)
        }
        SyncMutationPayload::CreateSale(req) => {
            let detail = sales_repo::create_sale(conn, req)?;
            Ok(detail.sale.invoice_no)
        }
        SyncMutationPayload::CreatePurchase(req) => {
            let detail = purchases_repo::create_purchase(conn, req)?;
            Ok(detail.purchase.bill_no)
        }
        SyncMutationPayload::RecordCustomerPayment(req) => {
            let pmt = payment_repo::record_customer_payment(conn, req)?;
            Ok(pmt.payment_no)
        }
        SyncMutationPayload::RecordSupplierPayment(req) => {
            let pmt = payment_repo::record_supplier_payment(conn, req)?;
            Ok(pmt.payment_no)
        }
        SyncMutationPayload::AdjustInventory(req) => {
            let entry = inventory_repo::adjust_inventory(conn, req)?;
            Ok(entry.journal_no)
        }
        SyncMutationPayload::CreateCard(req) => {
            let card = card_repo::create_card(conn, req)?;
            Ok(card.card_code)
        }
        SyncMutationPayload::SetLockDate(req) => {
            let lock = fiscal_repo::set_lock_date(conn, actor_user_id, req)?;
            Ok(lock.lock_date)
        }
    })
}

/// Returns counts of pending, synced, and rejected outbox items plus the 50 most recent rows.
pub fn get_outbox_summary(conn: &Connection) -> AppResult<OutboxSummary> {
    let pending_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM sync_outbox WHERE status = 'pending'",
        [],
        |r| r.get(0),
    )?;
    let synced_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM sync_outbox WHERE status = 'synced'",
        [],
        |r| r.get(0),
    )?;
    let rejected_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM sync_outbox WHERE status = 'rejected'",
        [],
        |r| r.get(0),
    )?;

    let mut stmt = conn.prepare(
        "SELECT id, event_uuid, entity_type, payload_json, status, error_message, created_at, synced_at
         FROM sync_outbox
         ORDER BY CASE status WHEN 'rejected' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END, id DESC
         LIMIT 50",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(OutboxItem {
            id: r.get(0)?,
            event_uuid: r.get(1)?,
            entity_type: r.get(2)?,
            payload_json: r.get(3)?,
            status: r.get(4)?,
            error_message: r.get(5)?,
            created_at: r.get(6)?,
            synced_at: r.get(7)?,
        })
    })?;
    let mut recent_items = Vec::new();
    for r in rows {
        recent_items.push(r?);
    }

    Ok(OutboxSummary {
        pending_count,
        synced_count,
        rejected_count,
        recent_items,
    })
}

/// Resets a rejected outbox item back to `pending` so it will be retried on the next sync cycle.
pub fn retry_rejected_outbox_item(conn: &Connection, event_uuid: &str) -> AppResult<()> {
    let trimmed = event_uuid.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation("event_uuid cannot be empty.".to_string()));
    }
    let updated = conn.execute(
        "UPDATE sync_outbox
         SET status = 'pending', error_message = NULL
         WHERE event_uuid = ?1 AND status = 'rejected'",
        params![trimmed],
    )?;
    if updated == 0 {
        return Err(AppError::NotFound(format!(
            "Rejected outbox item '{}' not found.",
            trimmed
        )));
    }
    Ok(())
}

/// Removes a rejected outbox item from the local queue.
pub fn discard_rejected_outbox_item(conn: &Connection, event_uuid: &str) -> AppResult<()> {
    let trimmed = event_uuid.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation("event_uuid cannot be empty.".to_string()));
    }
    let deleted = conn.execute(
        "DELETE FROM sync_outbox WHERE event_uuid = ?1 AND status = 'rejected'",
        params![trimmed],
    )?;
    if deleted == 0 {
        return Err(AppError::NotFound(format!(
            "Rejected outbox item '{}' not found.",
            trimmed
        )));
    }
    Ok(())
}
