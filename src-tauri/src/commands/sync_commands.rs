use crate::db::Database;
use crate::error::AppResult;
use crate::security::SessionState;
use crate::sync::outbox::{self, OutboxSummary};
use crate::sync::pairing;
use crate::sync::server::{self, AdminServerState};
use crate::sync::worker::{self, SyncWorkerState, SYNC_STATUS_EVENT_NAME};
use crate::sync::{
    AdminServerStatus, ClientPairResult, GeneratePairingTokenRequest, PairWithServerRequest,
    PairedDeviceInfo, PairingTokenResult, SyncCycleResult, SyncStatus, SyncWorkerStatusEvent,
};
use chrono::Utc;
use tauri::{AppHandle, Emitter, State};

#[tauri::command]
pub async fn enable_admin_server(
    db: State<'_, Database>,
    server_state: State<'_, AdminServerState>,
    session: State<'_, SessionState>,
    port: Option<u16>,
    public_url: Option<String>,
) -> AppResult<AdminServerStatus> {
    server::enable_admin_server(&db, &server_state, &session, port, public_url).await
}

#[tauri::command]
pub async fn stop_admin_server(
    db: State<'_, Database>,
    server_state: State<'_, AdminServerState>,
    session: State<'_, SessionState>,
) -> AppResult<AdminServerStatus> {
    server::stop_admin_server(&db, &server_state, &session).await
}

#[tauri::command]
pub fn get_sync_status(
    db: State<'_, Database>,
    server_state: State<'_, AdminServerState>,
) -> AppResult<SyncStatus> {
    server::get_sync_status(&db, &server_state)
}

#[tauri::command]
pub fn generate_pairing_token(
    db: State<'_, Database>,
    server_state: State<'_, AdminServerState>,
    session: State<'_, SessionState>,
    request: Option<GeneratePairingTokenRequest>,
) -> AppResult<PairingTokenResult> {
    pairing::generate_pairing_token(&db, &server_state, &session, request)
}

#[tauri::command]
pub fn list_paired_devices(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<Vec<PairedDeviceInfo>> {
    pairing::list_paired_devices(&db, &session)
}

#[tauri::command]
pub fn revoke_paired_device(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    device_id: String,
) -> AppResult<()> {
    pairing::revoke_paired_device(&db, &session, &device_id)
}

#[tauri::command]
pub async fn pair_with_admin_server(
    db: State<'_, Database>,
    worker_state: State<'_, SyncWorkerState>,
    request: PairWithServerRequest,
) -> AppResult<ClientPairResult> {
    let res = pairing::pair_with_admin_server(&db, request).await?;
    worker_state.wake();
    Ok(res)
}

#[tauri::command]
pub async fn sync_initial_snapshot(
    db: State<'_, Database>,
    worker_state: State<'_, SyncWorkerState>,
) -> AppResult<i64> {
    let latest_seq = worker::sync_initial_snapshot(&db).await?;
    worker_state.wake();
    Ok(latest_seq)
}

#[tauri::command]
pub async fn trigger_sync_now(
    app: AppHandle,
    db: State<'_, Database>,
    worker_state: State<'_, SyncWorkerState>,
) -> AppResult<SyncCycleResult> {
    let emit_status = |state: &str, last_synced_at: Option<String>, last_error: Option<String>| {
        let (pending_count, rejected_count) = db
            .lock()
            .ok()
            .and_then(|conn| outbox::get_outbox_summary(&conn).ok())
            .map(|s| (s.pending_count, s.rejected_count))
            .unwrap_or((0, 0));
        let ev = SyncWorkerStatusEvent {
            state: state.to_string(),
            pending_count,
            rejected_count,
            last_synced_at,
            last_error,
        };
        worker_state.set_status(ev.clone());
        let _ = app.emit(SYNC_STATUS_EVENT_NAME, ev);
    };

    emit_status("syncing", worker_state.get_status().last_synced_at, None);
    match worker::run_sync_now(&db).await {
        Ok(res) => {
            let synced_at = if res.state == "idle" {
                Some(Utc::now().to_rfc3339())
            } else {
                worker_state.get_status().last_synced_at
            };
            emit_status(&res.state, synced_at, res.last_error.clone());
            Ok(res)
        }
        Err(err) => {
            emit_status(
                "error",
                worker_state.get_status().last_synced_at,
                Some(err.to_string()),
            );
            Err(err)
        }
    }
}

#[tauri::command]
pub fn get_outbox_summary(db: State<'_, Database>) -> AppResult<OutboxSummary> {
    let conn = db.lock()?;
    outbox::get_outbox_summary(&conn)
}

#[tauri::command]
pub fn retry_rejected_outbox_item(
    db: State<'_, Database>,
    worker_state: State<'_, SyncWorkerState>,
    event_uuid: String,
) -> AppResult<()> {
    {
        let conn = db.lock()?;
        outbox::retry_rejected_outbox_item(&conn, &event_uuid)?;
    }
    worker_state.wake();
    Ok(())
}

#[tauri::command]
pub fn discard_rejected_outbox_item(
    db: State<'_, Database>,
    event_uuid: String,
) -> AppResult<()> {
    let conn = db.lock()?;
    outbox::discard_rejected_outbox_item(&conn, &event_uuid)
}

#[tauri::command]
pub fn get_sync_worker_status(
    db: State<'_, Database>,
    worker_state: State<'_, SyncWorkerState>,
) -> AppResult<SyncWorkerStatusEvent> {
    let mut status = worker_state.get_status();
    let conn = db.lock()?;
    let summary = outbox::get_outbox_summary(&conn)?;
    status.pending_count = summary.pending_count;
    status.rejected_count = summary.rejected_count;
    Ok(status)
}
