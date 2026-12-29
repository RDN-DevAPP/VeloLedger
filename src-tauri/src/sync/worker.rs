use crate::db::Database;
use crate::error::{AppError, AppResult};
use crate::sync::outbox::{apply_mutation_payload, get_outbox_summary, SyncMutationPayload};
use crate::sync::snapshot::{apply_snapshot_to_client, SyncSnapshot};
use crate::sync::{
    constant_time_eq, ensure_sync_config, normalize_base_url, PullEventsResponse, PushEventInput,
    PushEventsRequest, PushEventsResponse, SyncCycleResult, SyncWorkerStatusEvent,
    SERVER_ID_HEADER,
};
use chrono::Utc;
use rusqlite::{params, OptionalExtension};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::Notify;

pub const SYNC_STATUS_EVENT_NAME: &str = "sync-status-changed";

/// Managed state for the resilient background Client auto-sync worker.
#[derive(Clone)]
pub struct SyncWorkerState {
    notify: Arc<Notify>,
    last_status: Arc<Mutex<SyncWorkerStatusEvent>>,
}

impl Default for SyncWorkerState {
    fn default() -> Self {
        Self::new()
    }
}

impl SyncWorkerState {
    pub fn new() -> Self {
        Self {
            notify: Arc::new(Notify::new()),
            last_status: Arc::new(Mutex::new(SyncWorkerStatusEvent {
                state: "idle".to_string(),
                pending_count: 0,
                rejected_count: 0,
                last_synced_at: None,
                last_error: None,
            })),
        }
    }

    pub fn wake(&self) {
        self.notify.notify_one();
    }

    pub fn set_status(&self, status: SyncWorkerStatusEvent) {
        if let Ok(mut guard) = self.last_status.lock() {
            *guard = status;
        }
    }

    pub fn get_status(&self) -> SyncWorkerStatusEvent {
        self.last_status
            .lock()
            .map(|g| g.clone())
            .unwrap_or(SyncWorkerStatusEvent {
                state: "idle".to_string(),
                pending_count: 0,
                rejected_count: 0,
                last_synced_at: None,
                last_error: None,
            })
    }
}

struct ClientCredentials {
    server_id: String,
    device_id: String,
    urls: Vec<String>,
    bearer_token: String,
    last_synced_seq: i64,
}

fn load_client_credentials(db: &Database) -> AppResult<ClientCredentials> {
    let conn = db.lock()?;
    let cfg = ensure_sync_config(&conn)?;
    if cfg.mode != "client" {
        return Err(AppError::Validation(
            "This device is not paired as a sync client.".to_string(),
        ));
    }
    if cfg.server_id.trim().is_empty() {
        return Err(AppError::Validation(
            "Client sync_config is missing server_id.".to_string(),
        ));
    }
    let bearer_token = cfg
        .client_bearer_token
        .filter(|t| !t.trim().is_empty())
        .ok_or_else(|| {
            AppError::Forbidden("Client bearer token is missing. Please re-pair.".to_string())
        })?;

    let mut urls = Vec::new();
    if let Some(primary) = cfg.server_url.as_deref() {
        if let Ok(norm) = normalize_base_url(primary) {
            urls.push(norm);
        }
    }

    // Load optional fallback URLs (e.g. LAN + Public HTTPS Tunnel saved during pairing)
    let fallback_json: Option<String> = conn
        .query_row(
            "SELECT fallback_urls FROM sync_config WHERE id = 1",
            [],
            |r| r.get(0),
        )
        .optional()?
        .flatten();
    if let Some(raw_json) = fallback_json {
        if let Ok(extra) = serde_json::from_str::<Vec<String>>(&raw_json) {
            for u in extra {
                if let Ok(norm) = normalize_base_url(&u) {
                    if !urls.contains(&norm) {
                        urls.push(norm);
                    }
                }
            }
        }
    }

    if urls.is_empty() {
        return Err(AppError::Validation(
            "Client sync_config has no configured Admin server URL.".to_string(),
        ));
    }

    Ok(ClientCredentials {
        server_id: cfg.server_id,
        device_id: cfg.device_id,
        urls,
        bearer_token,
        last_synced_seq: cfg.last_synced_seq,
    })
}

fn update_active_server_url(db: &Database, active_url: &str) {
    if let Ok(conn) = db.lock() {
        let now = Utc::now().to_rfc3339();
        let _ = conn.execute(
            "UPDATE sync_config SET server_url = ?1, updated_at = ?2 WHERE id = 1",
            params![active_url, now],
        );
    }
}

fn build_http_client() -> AppResult<reqwest::Client> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| AppError::Internal(format!("Failed to build HTTP client: {e}")))
}

/// Downloads the initial full company snapshot from the Admin server and hydrates the local SQLite DB.
pub async fn sync_initial_snapshot(db: &Database) -> AppResult<i64> {
    let creds = load_client_credentials(db)?;
    let client = build_http_client()?;

    let mut last_err: Option<String> = None;
    let mut fetched: Option<(String, SyncSnapshot)> = None;

    for base_url in &creds.urls {
        let endpoint = format!("{base_url}/api/v1/sync/snapshot");
        match client
            .get(&endpoint)
            .header(SERVER_ID_HEADER, &creds.server_id)
            .bearer_auth(&creds.bearer_token)
            .send()
            .await
        {
            Ok(resp) => {
                let status = resp.status();
                if status.is_success() {
                    let snapshot: SyncSnapshot = resp.json().await.map_err(|e| {
                        AppError::Internal(format!("Invalid snapshot JSON from Admin server: {e}"))
                    })?;
                    if !constant_time_eq(&snapshot.server_id, &creds.server_id) {
                        return Err(AppError::Forbidden(
                            "Snapshot server_id does not match paired Admin server.".to_string(),
                        ));
                    }
                    fetched = Some((base_url.clone(), snapshot));
                    break;
                } else if status == reqwest::StatusCode::UNAUTHORIZED
                    || status == reqwest::StatusCode::FORBIDDEN
                {
                    let body = resp.text().await.unwrap_or_default();
                    return Err(AppError::Forbidden(format!(
                        "Admin server rejected snapshot download ({status}): {body}"
                    )));
                } else {
                    let body = resp.text().await.unwrap_or_default();
                    last_err = Some(format!("HTTP {status}: {body}"));
                }
            }
            Err(err) => {
                last_err = Some(format!("Unable to reach '{base_url}': {err}"));
            }
        }
    }

    let (winning_url, snapshot) = match fetched {
        Some(v) => v,
        None => {
            return Err(AppError::Internal(last_err.unwrap_or_else(|| {
                "Failed to download initial snapshot from Admin server.".to_string()
            })));
        }
    };

    if Some(winning_url.as_str()) != creds.urls.first().map(String::as_str) {
        update_active_server_url(db, &winning_url);
    }

    let latest_seq = snapshot.latest_seq;
    let db_clone = db.clone();
    tokio::task::spawn_blocking(move || -> AppResult<()> {
        let mut conn = db_clone.lock()?;
        apply_snapshot_to_client(&mut conn, &snapshot)
    })
    .await
    .map_err(|e| AppError::Internal(format!("Snapshot worker join error: {e}")))??;

    Ok(latest_seq)
}

/// Runs a full Client Push-then-Pull delta synchronization cycle.
/// If the Admin server is unreachable/offline, returns `state = "offline"` without clearing credentials.
pub async fn run_sync_now(db: &Database) -> AppResult<SyncCycleResult> {
    let creds = load_client_credentials(db)?;
    let client = build_http_client()?;

    // Step A: Read up to 50 pending outbox rows
    let pending_events: Vec<PushEventInput> = {
        let conn = db.lock()?;
        let mut stmt = conn.prepare(
            "SELECT event_uuid, entity_type, payload_json, created_at
             FROM sync_outbox
             WHERE status = 'pending'
             ORDER BY id ASC
             LIMIT 50",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(PushEventInput {
                event_uuid: r.get(0)?,
                entity_type: r.get(1)?,
                payload_json: r.get(2)?,
                created_at: r.get(3)?,
            })
        })?;
        let mut list = Vec::new();
        for r in rows {
            list.push(r?);
        }
        list
    };

    let mut active_url: Option<String> = None;
    let mut pushed_synced = 0usize;
    let mut pushed_rejected = 0usize;

    // Step A (Push) if there are pending events
    if !pending_events.is_empty() {
        let push_payload = PushEventsRequest {
            device_id: creds.device_id.clone(),
            events: pending_events,
        };

        let mut push_resp: Option<(String, PushEventsResponse)> = None;
        let mut offline_err: Option<String> = None;

        for base_url in &creds.urls {
            let endpoint = format!("{base_url}/api/v1/sync/push");
            match client
                .post(&endpoint)
                .header(SERVER_ID_HEADER, &creds.server_id)
                .bearer_auth(&creds.bearer_token)
                .json(&push_payload)
                .send()
                .await
            {
                Ok(resp) => {
                    let status = resp.status();
                    if status.is_success() {
                        let parsed: PushEventsResponse = resp.json().await.map_err(|e| {
                            AppError::Internal(format!("Invalid push response JSON: {e}"))
                        })?;
                        push_resp = Some((base_url.clone(), parsed));
                        break;
                    } else if status == reqwest::StatusCode::UNAUTHORIZED
                        || status == reqwest::StatusCode::FORBIDDEN
                    {
                        let body = resp.text().await.unwrap_or_default();
                        return Err(AppError::Forbidden(format!(
                            "Admin server rejected sync push ({status}): {body}"
                        )));
                    } else {
                        let body = resp.text().await.unwrap_or_default();
                        offline_err = Some(format!("HTTP {status}: {body}"));
                    }
                }
                Err(err) => {
                    offline_err = Some(format!("Server unreachable: {err}"));
                }
            }
        }

        match push_resp {
            Some((winning_url, parsed)) => {
                active_url = Some(winning_url);
                let conn = db.lock()?;
                let now = Utc::now().to_rfc3339();
                for item in parsed.results {
                    if item.status == "synced" {
                        conn.execute(
                            "UPDATE sync_outbox
                             SET status = 'synced', error_message = NULL, synced_at = ?1
                             WHERE event_uuid = ?2",
                            params![now, item.event_uuid],
                        )?;
                        pushed_synced += 1;
                    } else {
                        conn.execute(
                            "UPDATE sync_outbox
                             SET status = 'rejected', error_message = ?1
                             WHERE event_uuid = ?2",
                            params![item.error_message, item.event_uuid],
                        )?;
                        pushed_rejected += 1;
                    }
                }
            }
            None => {
                return Ok(SyncCycleResult {
                    pushed_synced: 0,
                    pushed_rejected: 0,
                    pulled_applied: 0,
                    pulled_skipped: 0,
                    latest_seq: creds.last_synced_seq,
                    state: "offline".to_string(),
                    last_error: offline_err,
                });
            }
        }
    }

    // Step B (Pull): loop until has_more == false
    let mut cursor = creds.last_synced_seq;
    let mut pulled_applied = 0usize;
    let mut pulled_skipped = 0usize;

    let candidate_urls: Vec<String> = if let Some(ref url) = active_url {
        vec![url.clone()]
    } else {
        creds.urls.clone()
    };

    loop {
        let mut pull_resp: Option<(String, PullEventsResponse)> = None;
        let mut offline_err: Option<String> = None;

        for base_url in &candidate_urls {
            let endpoint = format!("{base_url}/api/v1/sync/pull?since_seq={cursor}&limit=100");
            match client
                .get(&endpoint)
                .header(SERVER_ID_HEADER, &creds.server_id)
                .bearer_auth(&creds.bearer_token)
                .send()
                .await
            {
                Ok(resp) => {
                    let status = resp.status();
                    if status.is_success() {
                        let parsed: PullEventsResponse = resp.json().await.map_err(|e| {
                            AppError::Internal(format!("Invalid pull response JSON: {e}"))
                        })?;
                        pull_resp = Some((base_url.clone(), parsed));
                        break;
                    } else if status == reqwest::StatusCode::UNAUTHORIZED
                        || status == reqwest::StatusCode::FORBIDDEN
                    {
                        let body = resp.text().await.unwrap_or_default();
                        return Err(AppError::Forbidden(format!(
                            "Admin server rejected sync pull ({status}): {body}"
                        )));
                    } else {
                        let body = resp.text().await.unwrap_or_default();
                        offline_err = Some(format!("HTTP {status}: {body}"));
                    }
                }
                Err(err) => {
                    offline_err = Some(format!("Server unreachable: {err}"));
                }
            }
        }

        let (winning_url, batch) = match pull_resp {
            Some(v) => v,
            None => {
                return Ok(SyncCycleResult {
                    pushed_synced,
                    pushed_rejected,
                    pulled_applied,
                    pulled_skipped,
                    latest_seq: cursor,
                    state: "offline".to_string(),
                    last_error: offline_err,
                });
            }
        };

        if Some(winning_url.as_str()) != creds.urls.first().map(String::as_str) {
            update_active_server_url(db, &winning_url);
        }

        if batch.events.is_empty() {
            if batch.latest_seq > cursor {
                cursor = batch.latest_seq;
                let conn = db.lock()?;
                let now = Utc::now().to_rfc3339();
                conn.execute(
                    "UPDATE sync_config SET last_synced_seq = ?1, updated_at = ?2 WHERE id = 1",
                    params![cursor, now],
                )?;
            }
            break;
        }

        let local_device_id = creds.device_id.clone();
        let db_clone = db.clone();
        let has_more = batch.has_more;
        let events = batch.events;

        let (applied_batch, skipped_batch, new_cursor) = tokio::task::spawn_blocking(
            move || -> AppResult<(usize, usize, i64)> {
                let mut conn = db_clone.lock()?;
                let mut applied = 0usize;
                let mut skipped = 0usize;
                let mut max_seq = cursor;

                for ev in events {
                    if ev.seq > max_seq {
                        max_seq = ev.seq;
                    }

                    // Skip our own origin events or already-applied event_uuids (100% idempotent)
                    let already_in_outbox: i64 = conn.query_row(
                        "SELECT COUNT(*) FROM sync_outbox WHERE event_uuid = ?1",
                        params![ev.event_uuid],
                        |r| r.get(0),
                    )?;
                    let already_in_changelog: i64 = conn.query_row(
                        "SELECT COUNT(*) FROM sync_changelog WHERE event_uuid = ?1",
                        params![ev.event_uuid],
                        |r| r.get(0),
                    )?;

                    if ev.origin_device_id == local_device_id
                        || already_in_outbox > 0
                        || already_in_changelog > 0
                    {
                        skipped += 1;
                        continue;
                    }

                    let payload: SyncMutationPayload = serde_json::from_str(&ev.payload_json)
                        .map_err(|e| {
                            AppError::Internal(format!(
                                "Failed to parse pulled delta event '{}': {e}",
                                ev.event_uuid
                            ))
                        })?;

                    apply_mutation_payload(&mut conn, None, payload)?;

                    conn.execute(
                        "INSERT OR IGNORE INTO sync_changelog (
                            event_uuid, origin_device_id, entity_type, entity_id, payload_json, created_at
                        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                        params![
                            ev.event_uuid,
                            ev.origin_device_id,
                            ev.entity_type,
                            ev.entity_id,
                            ev.payload_json,
                            ev.created_at
                        ],
                    )?;
                    applied += 1;
                }

                let now = Utc::now().to_rfc3339();
                conn.execute(
                    "UPDATE sync_config SET last_synced_seq = ?1, updated_at = ?2 WHERE id = 1",
                    params![max_seq, now],
                )?;

                Ok((applied, skipped, max_seq))
            },
        )
        .await
        .map_err(|e| AppError::Internal(format!("Pull worker join error: {e}")))??;

        pulled_applied += applied_batch;
        pulled_skipped += skipped_batch;
        cursor = new_cursor;

        if !has_more {
            break;
        }
    }

    Ok(SyncCycleResult {
        pushed_synced,
        pushed_rejected,
        pulled_applied,
        pulled_skipped,
        latest_seq: cursor,
        state: "idle".to_string(),
        last_error: None,
    })
}

fn emit_worker_status(
    app_handle: &AppHandle,
    db: &Database,
    worker_state: &SyncWorkerState,
    state: &str,
    last_synced_at: Option<String>,
    last_error: Option<String>,
) {
    let (pending_count, rejected_count) = db
        .lock()
        .ok()
        .and_then(|conn| get_outbox_summary(&conn).ok())
        .map(|s| (s.pending_count, s.rejected_count))
        .unwrap_or((0, 0));

    let payload = SyncWorkerStatusEvent {
        state: state.to_string(),
        pending_count,
        rejected_count,
        last_synced_at,
        last_error,
    };
    worker_state.set_status(payload.clone());
    let _ = app_handle.emit(SYNC_STATUS_EVENT_NAME, payload);
}

/// Spawns the resilient background Client auto-sync loop (30s base poll, exponential backoff up to 5 min).
pub fn spawn_background_sync_worker(
    app_handle: AppHandle,
    db: Database,
    worker_state: SyncWorkerState,
) {
    tauri::async_runtime::spawn(async move {
        let mut backoff_secs: u64 = 30;
        let mut last_synced_at: Option<String> = None;

        loop {
            let is_client = db
                .lock()
                .ok()
                .and_then(|conn| ensure_sync_config(&conn).ok())
                .map(|cfg| cfg.mode == "client")
                .unwrap_or(false);

            if is_client {
                emit_worker_status(
                    &app_handle,
                    &db,
                    &worker_state,
                    "syncing",
                    last_synced_at.clone(),
                    None,
                );

                match run_sync_now(&db).await {
                    Ok(cycle) if cycle.state == "offline" => {
                        emit_worker_status(
                            &app_handle,
                            &db,
                            &worker_state,
                            "offline",
                            last_synced_at.clone(),
                            cycle.last_error,
                        );
                        backoff_secs = (backoff_secs * 2).min(300);
                    }
                    Ok(_) => {
                        last_synced_at = Some(Utc::now().to_rfc3339());
                        backoff_secs = 30;
                        emit_worker_status(
                            &app_handle,
                            &db,
                            &worker_state,
                            "idle",
                            last_synced_at.clone(),
                            None,
                        );
                    }
                    Err(err) => {
                        emit_worker_status(
                            &app_handle,
                            &db,
                            &worker_state,
                            "error",
                            last_synced_at.clone(),
                            Some(err.to_string()),
                        );
                        backoff_secs = (backoff_secs * 2).min(300);
                    }
                }
            } else {
                backoff_secs = 30;
            }

            tokio::select! {
                _ = tokio::time::sleep(Duration::from_secs(backoff_secs)) => {}
                _ = worker_state.notify.notified() => {
                    backoff_secs = 30;
                }
            }
        }
    });
}
