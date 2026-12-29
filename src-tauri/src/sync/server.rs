use crate::db::Database;
use crate::error::{AppError, AppResult};
use crate::security::{log_audit, require_permission, role_has_permission, Permission, SessionState};
use crate::sync::outbox::{apply_mutation_payload, SyncMutationPayload};
use crate::sync::snapshot::export_snapshot;
use crate::sync::{
    constant_time_eq, detect_lan_ipv4, ensure_server_id, ensure_sync_config, generate_random_hex,
    normalize_base_url, sha256_hex, validate_os_platform, AdminServerStatus, ChangelogEvent,
    HealthResponse, PairRequest, PairResponse, PairedUserSummary, PullEventsResponse,
    PushEventResult, PushEventsRequest, PushEventsResponse, SyncStatus, WhoAmIResponse,
    DEFAULT_LISTEN_PORT, SERVER_ID_HEADER, SYNC_API_VERSION,
};
use axum::extract::{Query, Request, State};
use axum::http::{HeaderMap, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use tokio::net::TcpListener;
use tokio::sync::oneshot;
use tokio::task::JoinHandle;

#[derive(Debug, Clone)]
pub struct AuthenticatedDevice {
    pub server_id: String,
    pub device_id: String,
    pub device_name: String,
    pub device_prefix: String,
    pub os_platform: String,
    pub user: PairedUserSummary,
}

#[derive(Clone)]
struct ServerContext {
    db: Database,
}

struct AdminServerRuntime {
    running: bool,
    shutdown_tx: Option<oneshot::Sender<()>>,
    task_handle: Option<JoinHandle<()>>,
    bound_addr: Option<SocketAddr>,
    listen_port: u16,
    server_id: Option<String>,
    local_urls: Vec<String>,
    public_url: Option<String>,
}

impl Default for AdminServerRuntime {
    fn default() -> Self {
        Self {
            running: false,
            shutdown_tx: None,
            task_handle: None,
            bound_addr: None,
            listen_port: DEFAULT_LISTEN_PORT,
            server_id: None,
            local_urls: Vec::new(),
            public_url: None,
        }
    }
}

/// Snapshot of runtime server status used by pairing and status commands.
#[derive(Debug, Clone)]
pub struct RunningServerSnapshot {
    pub running: bool,
    pub listen_port: u16,
    pub local_urls: Vec<String>,
    pub public_url: Option<String>,
}

/// Tauri managed state for the toggleable embedded Admin HTTP server.
pub struct AdminServerState {
    runtime: Mutex<AdminServerRuntime>,
}

impl Default for AdminServerState {
    fn default() -> Self {
        Self::new()
    }
}

impl AdminServerState {
    pub fn new() -> Self {
        Self {
            runtime: Mutex::new(AdminServerRuntime::default()),
        }
    }

    pub fn snapshot(&self) -> AppResult<RunningServerSnapshot> {
        let guard = self
            .runtime
            .lock()
            .map_err(|_| AppError::Internal("AdminServerState mutex poisoned".to_string()))?;
        Ok(RunningServerSnapshot {
            running: guard.running,
            listen_port: guard.listen_port,
            local_urls: guard.local_urls.clone(),
            public_url: guard.public_url.clone(),
        })
    }
}

#[derive(Debug, Serialize)]
struct ApiErrorBody {
    error: String,
    message: String,
}

fn api_error(status: StatusCode, code: &str, message: impl Into<String>) -> Response {
    (
        status,
        Json(ApiErrorBody {
            error: code.to_string(),
            message: message.into(),
        }),
    )
        .into_response()
}

fn build_local_urls(bind_host: &str, actual_port: u16) -> Vec<String> {
    let mut urls = Vec::new();
    if bind_host == "127.0.0.1" || bind_host == "localhost" {
        urls.push(format!("http://127.0.0.1:{actual_port}"));
        return urls;
    }
    if let Some(lan_ip) = detect_lan_ipv4() {
        urls.push(format!("http://{lan_ip}:{actual_port}"));
    }
    let loopback = format!("http://127.0.0.1:{actual_port}");
    if !urls.contains(&loopback) {
        urls.push(loopback);
    }
    urls
}

/// Builds the Axum router for Sync Stage 1 & Stage 2 endpoints.
pub fn build_router(db: Database) -> Router {
    let ctx = Arc::new(ServerContext { db });

    let protected = Router::new()
        .route("/api/v1/whoami", get(whoami_handler))
        .route("/api/v1/sync/snapshot", get(sync_snapshot_handler))
        .route("/api/v1/sync/push", post(sync_push_handler))
        .route("/api/v1/sync/pull", get(sync_pull_handler))
        .route_layer(middleware::from_fn_with_state(
            ctx.clone(),
            bearer_auth_middleware,
        ));

    Router::new()
        .route("/api/v1/health", get(health_handler))
        .route("/api/v1/pair", post(pair_handler))
        .merge(protected)
        .with_state(ctx)
}

async fn health_handler(State(ctx): State<Arc<ServerContext>>) -> Response {
    let db = ctx.db.clone();
    let res = tokio::task::spawn_blocking(move || -> AppResult<HealthResponse> {
        let conn = db.lock()?;
        let server_id = ensure_server_id(&conn)?;
        let company_name: String = conn
            .query_row("SELECT name FROM companies ORDER BY id ASC LIMIT 1", [], |r| {
                r.get(0)
            })
            .optional()?
            .unwrap_or_default();
        Ok(HealthResponse {
            app: "VeloLedger".to_string(),
            version: SYNC_API_VERSION.to_string(),
            server_id,
            company_name,
        })
    })
    .await;

    match res {
        Ok(Ok(payload)) => (StatusCode::OK, Json(payload)).into_response(),
        Ok(Err(err)) => api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal_error",
            err.to_string(),
        ),
        Err(err) => api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal_error",
            format!("Worker task failed: {err}"),
        ),
    }
}

fn allocate_next_device_prefix(conn: &Connection) -> AppResult<String> {
    let mut existing = std::collections::HashSet::<String>::new();
    let mut stmt = conn.prepare("SELECT device_prefix FROM sync_devices")?;
    let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
    for r in rows {
        existing.insert(r?.to_ascii_uppercase());
    }
    if let Ok(local_prefix) = conn.query_row(
        "SELECT device_prefix FROM sync_config WHERE id = 1",
        [],
        |r| r.get::<_, String>(0),
    ) {
        existing.insert(local_prefix.to_ascii_uppercase());
    }

    for idx in 1..=999u32 {
        let candidate = if idx < 100 {
            format!("D{idx:02}")
        } else {
            format!("D{idx:03}")
        };
        if !existing.contains(&candidate) {
            return Ok(candidate);
        }
    }

    Err(AppError::Conflict(
        "Maximum number of paired devices (999) reached.".to_string(),
    ))
}

async fn pair_handler(
    State(ctx): State<Arc<ServerContext>>,
    headers: HeaderMap,
    Json(req): Json<PairRequest>,
) -> Response {
    let header_server_id = headers
        .get(SERVER_ID_HEADER)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string());

    let db = ctx.db.clone();
    let res = tokio::task::spawn_blocking(
        move || -> Result<PairResponse, (StatusCode, &'static str, String)> {
            let pairing_code = req.pairing_code.trim();
            let device_id = req.device_id.trim();
            let device_name = req.device_name.trim();
            if pairing_code.is_empty() || device_id.is_empty() || device_name.is_empty() {
                return Err((
                    StatusCode::BAD_REQUEST,
                    "invalid_request",
                    "pairing_code, device_id, and device_name are required.".to_string(),
                ));
            }
            let os_platform = validate_os_platform(&req.os_platform).map_err(|e| {
                (StatusCode::BAD_REQUEST, "invalid_platform", e.to_string())
            })?;

            let mut conn = db.lock().map_err(|e| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "internal_error",
                    e.to_string(),
                )
            })?;

            let server_id = ensure_server_id(&conn).map_err(|e| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "internal_error",
                    e.to_string(),
                )
            })?;

            if let Some(ref provided_server_id) = header_server_id {
                if !constant_time_eq(provided_server_id, &server_id) {
                    return Err((
                        StatusCode::FORBIDDEN,
                        "server_id_mismatch",
                        "X-VeloLedger-Server-ID does not match this Admin server.".to_string(),
                    ));
                }
            }

            let code_hash = sha256_hex(pairing_code);
            let now = Utc::now();
            let now_str = now.to_rfc3339();

            let tx = conn.transaction().map_err(|e| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "database_error",
                    e.to_string(),
                )
            })?;

            let token_row: Option<(i64, i64, String, Option<String>)> = tx
                .query_row(
                    "SELECT id, user_id, expires_at, used_at
                     FROM sync_pairing_tokens
                     WHERE code_hash = ?1",
                    params![code_hash],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )
                .optional()
                .map_err(|e| {
                    (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        "database_error",
                        e.to_string(),
                    )
                })?;

            let (token_id, user_id, expires_at_str, used_at) = match token_row {
                Some(row) => row,
                None => {
                    return Err((
                        StatusCode::UNAUTHORIZED,
                        "invalid_pairing_code",
                        "Invalid pairing code.".to_string(),
                    ));
                }
            };

            if used_at.is_some() {
                return Err((
                    StatusCode::UNAUTHORIZED,
                    "pairing_code_used",
                    "Pairing code has already been used.".to_string(),
                ));
            }

            let expires_at = DateTime::parse_from_rfc3339(&expires_at_str)
                .map(|dt| dt.with_timezone(&Utc))
                .map_err(|_| {
                    (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        "invalid_token_expiry",
                        "Stored pairing token has an invalid expiration timestamp.".to_string(),
                    )
                })?;

            if now > expires_at {
                return Err((
                    StatusCode::UNAUTHORIZED,
                    "pairing_code_expired",
                    "Pairing code has expired.".to_string(),
                ));
            }

            let user_row: Option<(i64, String, String, String, i64)> = tx
                .query_row(
                    "SELECT id, username, full_name, role, is_active FROM users WHERE id = ?1",
                    params![user_id],
                    |row| {
                        Ok((
                            row.get(0)?,
                            row.get(1)?,
                            row.get(2)?,
                            row.get(3)?,
                            row.get(4)?,
                        ))
                    },
                )
                .optional()
                .map_err(|e| {
                    (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        "database_error",
                        e.to_string(),
                    )
                })?;

            let (uid, username, full_name, role, _is_active) = match user_row {
                Some(row) if row.4 == 1 => row,
                _ => {
                    return Err((
                        StatusCode::UNAUTHORIZED,
                        "inactive_user",
                        "The user account associated with this pairing code is inactive."
                            .to_string(),
                    ));
                }
            };

            // Atomically mark the one-time pairing token as used
            let updated_tokens = tx
                .execute(
                    "UPDATE sync_pairing_tokens SET used_at = ?1 WHERE id = ?2 AND used_at IS NULL",
                    params![now_str, token_id],
                )
                .map_err(|e| {
                    (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        "database_error",
                        e.to_string(),
                    )
                })?;

            if updated_tokens != 1 {
                return Err((
                    StatusCode::UNAUTHORIZED,
                    "pairing_code_used",
                    "Pairing code has already been consumed.".to_string(),
                ));
            }

            // Generate 256-bit cryptographically random persistent bearer token
            let bearer_token = generate_random_hex(32).map_err(|e| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "rng_error",
                    e.to_string(),
                )
            })?;
            let token_hash = sha256_hex(&bearer_token);

            // Re-use existing prefix if the same device_id is re-pairing, else assign next unique prefix
            let existing_device: Option<(i64, String)> = tx
                .query_row(
                    "SELECT id, device_prefix FROM sync_devices WHERE device_id = ?1",
                    params![device_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()
                .map_err(|e| {
                    (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        "database_error",
                        e.to_string(),
                    )
                })?;

            let device_prefix = match existing_device {
                Some((existing_id, prefix)) => {
                    tx.execute(
                        "UPDATE sync_devices
                         SET device_name = ?1,
                             os_platform = ?2,
                             user_id = ?3,
                             token_hash = ?4,
                             is_revoked = 0,
                             last_seen_at = ?5
                         WHERE id = ?6",
                        params![
                            device_name,
                            os_platform,
                            uid,
                            token_hash,
                            now_str,
                            existing_id
                        ],
                    )
                    .map_err(|e| {
                        (
                            StatusCode::INTERNAL_SERVER_ERROR,
                            "database_error",
                            e.to_string(),
                        )
                    })?;
                    prefix
                }
                None => {
                    let prefix = allocate_next_device_prefix(&tx).map_err(|e| {
                        (StatusCode::CONFLICT, "prefix_exhausted", e.to_string())
                    })?;
                    tx.execute(
                        "INSERT INTO sync_devices (
                            device_id, device_name, os_platform, user_id, device_prefix,
                            token_hash, is_revoked, last_seen_at, created_at
                        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7, ?7)",
                        params![
                            device_id,
                            device_name,
                            os_platform,
                            uid,
                            prefix,
                            token_hash,
                            now_str
                        ],
                    )
                    .map_err(|e| {
                        (
                            StatusCode::INTERNAL_SERVER_ERROR,
                            "database_error",
                            e.to_string(),
                        )
                    })?;
                    prefix
                }
            };

            let _ = log_audit(
                &tx,
                Some(uid),
                "SYNC_DEVICE_PAIRED",
                "SyncDevice",
                device_id,
                json!({
                    "device_name": device_name,
                    "os_platform": os_platform,
                    "device_prefix": device_prefix,
                    "username": username
                }),
            );

            tx.commit().map_err(|e| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "database_error",
                    e.to_string(),
                )
            })?;

            Ok(PairResponse {
                server_id,
                device_prefix,
                bearer_token,
                user: PairedUserSummary {
                    id: uid,
                    username,
                    full_name,
                    role,
                },
            })
        },
    )
    .await;

    match res {
        Ok(Ok(payload)) => (StatusCode::OK, Json(payload)).into_response(),
        Ok(Err((status, code, msg))) => api_error(status, code, msg),
        Err(err) => api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal_error",
            format!("Worker task failed: {err}"),
        ),
    }
}

async fn bearer_auth_middleware(
    State(ctx): State<Arc<ServerContext>>,
    mut req: Request,
    next: Next,
) -> Response {
    let header_server_id = req
        .headers()
        .get(SERVER_ID_HEADER)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string());

    let provided_server_id = match header_server_id {
        Some(id) if !id.is_empty() => id,
        _ => {
            return api_error(
                StatusCode::FORBIDDEN,
                "missing_server_id",
                format!("Missing required header '{SERVER_ID_HEADER}'."),
            );
        }
    };

    let bearer_token = req
        .headers()
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|h| h.strip_prefix("Bearer ").or_else(|| h.strip_prefix("bearer ")))
        .map(|t| t.trim().to_string());

    let raw_token = match bearer_token {
        Some(t) if !t.is_empty() => t,
        _ => {
            return api_error(
                StatusCode::UNAUTHORIZED,
                "missing_bearer_token",
                "Missing or malformed Authorization Bearer token.",
            );
        }
    };

    let db = ctx.db.clone();
    let auth_res = tokio::task::spawn_blocking(
        move || -> Result<AuthenticatedDevice, (StatusCode, &'static str, String)> {
            let conn = db.lock().map_err(|e| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "internal_error",
                    e.to_string(),
                )
            })?;

            let server_id = ensure_server_id(&conn).map_err(|e| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "internal_error",
                    e.to_string(),
                )
            })?;

            if !constant_time_eq(&provided_server_id, &server_id) {
                return Err((
                    StatusCode::FORBIDDEN,
                    "server_id_mismatch",
                    "X-VeloLedger-Server-ID does not match this Admin server.".to_string(),
                ));
            }

            struct AuthDeviceRow {
                dev_row_id: i64,
                device_id: String,
                device_name: String,
                device_prefix: String,
                os_platform: String,
                is_revoked: i64,
                uid: i64,
                username: String,
                full_name: String,
                role: String,
                user_active: i64,
            }

            let token_hash = sha256_hex(&raw_token);
            let row: Option<AuthDeviceRow> = conn
                .query_row(
                    "SELECT d.id, d.device_id, d.device_name, d.device_prefix, d.os_platform,
                            d.is_revoked, u.id, u.username, u.full_name, u.role, u.is_active
                     FROM sync_devices d
                     INNER JOIN users u ON u.id = d.user_id
                     WHERE d.token_hash = ?1",
                    params![token_hash],
                    |r| {
                        Ok(AuthDeviceRow {
                            dev_row_id: r.get(0)?,
                            device_id: r.get(1)?,
                            device_name: r.get(2)?,
                            device_prefix: r.get(3)?,
                            os_platform: r.get(4)?,
                            is_revoked: r.get(5)?,
                            uid: r.get(6)?,
                            username: r.get(7)?,
                            full_name: r.get(8)?,
                            role: r.get(9)?,
                            user_active: r.get(10)?,
                        })
                    },
                )
                .optional()
                .map_err(|e| {
                    (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        "database_error",
                        e.to_string(),
                    )
                })?;

            let rec = match row {
                Some(r) => r,
                None => {
                    return Err((
                        StatusCode::UNAUTHORIZED,
                        "invalid_token",
                        "Invalid bearer token.".to_string(),
                    ));
                }
            };

            if rec.is_revoked != 0 {
                return Err((
                    StatusCode::UNAUTHORIZED,
                    "device_revoked",
                    "This device's access has been revoked by the administrator.".to_string(),
                ));
            }

            if rec.user_active == 0 {
                return Err((
                    StatusCode::UNAUTHORIZED,
                    "user_inactive",
                    "The user account for this device is inactive.".to_string(),
                ));
            }

            let now_str = Utc::now().to_rfc3339();
            let _ = conn.execute(
                "UPDATE sync_devices SET last_seen_at = ?1 WHERE id = ?2",
                params![now_str, rec.dev_row_id],
            );

            Ok(AuthenticatedDevice {
                server_id,
                device_id: rec.device_id,
                device_name: rec.device_name,
                device_prefix: rec.device_prefix,
                os_platform: rec.os_platform,
                user: PairedUserSummary {
                    id: rec.uid,
                    username: rec.username,
                    full_name: rec.full_name,
                    role: rec.role,
                },
            })
        },
    )
    .await;

    match auth_res {
        Ok(Ok(device)) => {
            req.extensions_mut().insert(device);
            next.run(req).await
        }
        Ok(Err((status, code, msg))) => api_error(status, code, msg),
        Err(err) => api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal_error",
            format!("Worker task failed: {err}"),
        ),
    }
}

async fn whoami_handler(req: Request) -> Response {
    match req.extensions().get::<AuthenticatedDevice>() {
        Some(device) => (
            StatusCode::OK,
            Json(WhoAmIResponse {
                server_id: device.server_id.clone(),
                device_id: device.device_id.clone(),
                device_name: device.device_name.clone(),
                device_prefix: device.device_prefix.clone(),
                os_platform: device.os_platform.clone(),
                user: device.user.clone(),
            }),
        )
            .into_response(),
        None => api_error(
            StatusCode::UNAUTHORIZED,
            "unauthorized",
            "Authentication context missing.",
        ),
    }
}

async fn sync_snapshot_handler(State(ctx): State<Arc<ServerContext>>, req: Request) -> Response {
    let device = match req.extensions().get::<AuthenticatedDevice>() {
        Some(d) => d.clone(),
        None => {
            return api_error(
                StatusCode::UNAUTHORIZED,
                "unauthorized",
                "Authentication context missing.",
            );
        }
    };

    if !role_has_permission(&device.user.role, Permission::ReadBasic) {
        return api_error(
            StatusCode::FORBIDDEN,
            "forbidden",
            format!(
                "Role '{}' does not have permission to download company snapshot.",
                device.user.role
            ),
        );
    }

    let db = ctx.db.clone();
    let res = tokio::task::spawn_blocking(move || {
        let conn = db.lock()?;
        export_snapshot(&conn)
    })
    .await;

    match res {
        Ok(Ok(snapshot)) => (StatusCode::OK, Json(snapshot)).into_response(),
        Ok(Err(err)) => api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "snapshot_error",
            err.to_string(),
        ),
        Err(err) => api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal_error",
            format!("Worker task failed: {err}"),
        ),
    }
}

async fn sync_push_handler(
    State(ctx): State<Arc<ServerContext>>,
    req: Request,
) -> Response {
    let device = match req.extensions().get::<AuthenticatedDevice>() {
        Some(d) => d.clone(),
        None => {
            return api_error(
                StatusCode::UNAUTHORIZED,
                "unauthorized",
                "Authentication context missing.",
            );
        }
    };

    let body_bytes = match axum::body::to_bytes(req.into_body(), 10 * 1024 * 1024).await {
        Ok(b) => b,
        Err(e) => {
            return api_error(
                StatusCode::BAD_REQUEST,
                "invalid_body",
                format!("Failed to read request body: {e}"),
            );
        }
    };

    let push_req: PushEventsRequest = match serde_json::from_slice(&body_bytes) {
        Ok(p) => p,
        Err(e) => {
            return api_error(
                StatusCode::BAD_REQUEST,
                "invalid_json",
                format!("Invalid push payload JSON: {e}"),
            );
        }
    };

    if !push_req.device_id.trim().is_empty() && push_req.device_id.trim() != device.device_id {
        return api_error(
            StatusCode::FORBIDDEN,
            "device_id_mismatch",
            "Request device_id does not match the authenticated Bearer token's device.",
        );
    }

    let db = ctx.db.clone();
    let res = tokio::task::spawn_blocking(move || -> AppResult<PushEventsResponse> {
        let mut conn = db.lock()?;
        let mut results = Vec::with_capacity(push_req.events.len());

        for event in push_req.events {
            let event_uuid = event.event_uuid.trim().to_string();
            if event_uuid.is_empty() {
                results.push(PushEventResult {
                    event_uuid,
                    status: "rejected".to_string(),
                    error_message: Some("event_uuid cannot be empty.".to_string()),
                    server_seq: None,
                });
                continue;
            }

            // 1. Idempotency check: if already in sync_changelog, accept without duplicating
            let existing_seq: Option<i64> = conn
                .query_row(
                    "SELECT seq FROM sync_changelog WHERE event_uuid = ?1",
                    params![event_uuid],
                    |r| r.get(0),
                )
                .optional()?;
            if let Some(seq) = existing_seq {
                results.push(PushEventResult {
                    event_uuid,
                    status: "synced".to_string(),
                    error_message: None,
                    server_seq: Some(seq),
                });
                continue;
            }

            // 2. Parse payload_json
            let parsed_payload: SyncMutationPayload = match serde_json::from_str(&event.payload_json)
            {
                Ok(p) => p,
                Err(e) => {
                    results.push(PushEventResult {
                        event_uuid,
                        status: "rejected".to_string(),
                        error_message: Some(format!("Malformed event payload_json: {e}")),
                        server_seq: None,
                    });
                    continue;
                }
            };

            // 3. Enforce RBAC permission for the paired device's user role
            let req_perm = parsed_payload.required_permission();
            if !role_has_permission(&device.user.role, req_perm) {
                results.push(PushEventResult {
                    event_uuid,
                    status: "rejected".to_string(),
                    error_message: Some(format!(
                        "Access denied: role '{}' is not permitted to push '{}' events.",
                        device.user.role,
                        parsed_payload.entity_type()
                    )),
                    server_seq: None,
                });
                continue;
            }

            // 4. Execute through the authoritative accounting/inventory/period-lock engine
            let entity_type = parsed_payload.entity_type().to_string();
            match apply_mutation_payload(&mut conn, Some(device.user.id), parsed_payload) {
                Ok(entity_id) => {
                    let now = Utc::now().to_rfc3339();
                    conn.execute(
                        "INSERT INTO sync_changelog (
                            event_uuid, origin_device_id, entity_type, entity_id, payload_json, created_at
                        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                        params![
                            event_uuid,
                            device.device_id,
                            entity_type,
                            entity_id,
                            event.payload_json,
                            now
                        ],
                    )?;
                    let seq = conn.last_insert_rowid();
                    results.push(PushEventResult {
                        event_uuid,
                        status: "synced".to_string(),
                        error_message: None,
                        server_seq: Some(seq),
                    });
                }
                Err(err) => {
                    results.push(PushEventResult {
                        event_uuid,
                        status: "rejected".to_string(),
                        error_message: Some(err.to_string()),
                        server_seq: None,
                    });
                }
            }
        }

        let latest_seq: i64 = conn
            .query_row("SELECT COALESCE(MAX(seq), 0) FROM sync_changelog", [], |r| {
                r.get(0)
            })
            .optional()?
            .unwrap_or(0);

        Ok(PushEventsResponse {
            results,
            latest_seq,
        })
    })
    .await;

    match res {
        Ok(Ok(payload)) => (StatusCode::OK, Json(payload)).into_response(),
        Ok(Err(err)) => api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "push_error",
            err.to_string(),
        ),
        Err(err) => api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal_error",
            format!("Worker task failed: {err}"),
        ),
    }
}

#[derive(Debug, Deserialize)]
struct PullQueryParams {
    since_seq: Option<i64>,
    limit: Option<u32>,
}

async fn sync_pull_handler(
    State(ctx): State<Arc<ServerContext>>,
    Query(query): Query<PullQueryParams>,
) -> Response {
    let since_seq = query.since_seq.unwrap_or(0).max(0);
    let limit = i64::from(query.limit.unwrap_or(100).clamp(1, 500));

    let db = ctx.db.clone();
    let res = tokio::task::spawn_blocking(move || -> AppResult<PullEventsResponse> {
        let conn = db.lock()?;
        let latest_seq: i64 = conn
            .query_row("SELECT COALESCE(MAX(seq), 0) FROM sync_changelog", [], |r| {
                r.get(0)
            })
            .optional()?
            .unwrap_or(0);

        let mut stmt = conn.prepare(
            "SELECT seq, event_uuid, origin_device_id, entity_type, entity_id, payload_json, created_at
             FROM sync_changelog
             WHERE seq > ?1
             ORDER BY seq ASC
             LIMIT ?2",
        )?;
        let rows = stmt.query_map(params![since_seq, limit + 1], |r| {
            Ok(ChangelogEvent {
                seq: r.get(0)?,
                event_uuid: r.get(1)?,
                origin_device_id: r.get(2)?,
                entity_type: r.get(3)?,
                entity_id: r.get(4)?,
                payload_json: r.get(5)?,
                created_at: r.get(6)?,
            })
        })?;

        let mut events = Vec::new();
        for row in rows {
            events.push(row?);
        }

        let has_more = (events.len() as i64) > limit;
        if has_more {
            events.truncate(limit as usize);
        }

        Ok(PullEventsResponse {
            events,
            latest_seq,
            has_more,
        })
    })
    .await;

    match res {
        Ok(Ok(payload)) => (StatusCode::OK, Json(payload)).into_response(),
        Ok(Err(err)) => api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "pull_error",
            err.to_string(),
        ),
        Err(err) => api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal_error",
            format!("Worker task failed: {err}"),
        ),
    }
}

/// Gracefully stops any currently running listener without requiring RBAC (internal helper).
async fn stop_running_listener(state: &AdminServerState) -> AppResult<()> {
    let (shutdown_tx, task_handle) = {
        let mut guard = state
            .runtime
            .lock()
            .map_err(|_| AppError::Internal("AdminServerState mutex poisoned".to_string()))?;
        guard.running = false;
        guard.bound_addr = None;
        guard.local_urls.clear();
        (guard.shutdown_tx.take(), guard.task_handle.take())
    };

    if let Some(tx) = shutdown_tx {
        let _ = tx.send(());
    }
    if let Some(handle) = task_handle {
        let _ = handle.await;
    }
    Ok(())
}

/// Starts the embedded Admin HTTP server on a specific bind host and port (used by both production and tests).
pub async fn enable_admin_server_on_host(
    db: &Database,
    state: &AdminServerState,
    session: &SessionState,
    bind_host: &str,
    port: Option<u16>,
    public_url: Option<String>,
) -> AppResult<AdminServerStatus> {
    let actor = require_permission(session, Permission::AdminOnly)?;

    let normalized_public_url = match public_url {
        Some(raw) if !raw.trim().is_empty() => Some(normalize_base_url(&raw)?),
        _ => None,
    };

    // Stop any previously running listener cleanly before re-binding
    stop_running_listener(state).await?;

    let (server_id, requested_port) = {
        let conn = db.lock()?;
        let cfg = ensure_sync_config(&conn)?;
        let sid = ensure_server_id(&conn)?;
        let target_port = port.unwrap_or(cfg.listen_port);
        (sid, target_port)
    };

    let bind_addr = format!("{bind_host}:{requested_port}");
    let listener = TcpListener::bind(&bind_addr).await.map_err(|e| {
        AppError::Internal(format!(
            "Failed to bind Admin HTTP server on '{bind_addr}': {e}"
        ))
    })?;

    let actual_addr = listener.local_addr().map_err(|e| {
        AppError::Internal(format!("Failed to inspect bound socket address: {e}"))
    })?;
    let actual_port = actual_addr.port();
    let local_urls = build_local_urls(bind_host, actual_port);

    {
        let conn = db.lock()?;
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE sync_config
             SET mode = 'admin_server',
                 server_id = ?1,
                 listen_port = ?2,
                 server_url = ?3,
                 updated_at = ?4
             WHERE id = 1",
            params![
                server_id,
                i64::from(actual_port),
                normalized_public_url,
                now
            ],
        )?;
        let _ = log_audit(
            &conn,
            Some(actor.id),
            "SYNC_ADMIN_SERVER_STARTED",
            "SyncServer",
            &server_id,
            json!({
                "port": actual_port,
                "local_urls": local_urls,
                "public_url": normalized_public_url
            }),
        );
    }

    let router = build_router(db.clone());
    let (shutdown_tx, shutdown_rx) = oneshot::channel::<()>();

    let task_handle = tokio::spawn(async move {
        let server = axum::serve(listener, router).with_graceful_shutdown(async move {
            let _ = shutdown_rx.await;
        });
        let _ = server.await;
    });

    {
        let mut guard = state
            .runtime
            .lock()
            .map_err(|_| AppError::Internal("AdminServerState mutex poisoned".to_string()))?;
        guard.running = true;
        guard.shutdown_tx = Some(shutdown_tx);
        guard.task_handle = Some(task_handle);
        guard.bound_addr = Some(actual_addr);
        guard.listen_port = actual_port;
        guard.server_id = Some(server_id.clone());
        guard.local_urls = local_urls.clone();
        guard.public_url = normalized_public_url.clone();
    }

    Ok(AdminServerStatus {
        running: true,
        server_id,
        listen_port: actual_port,
        local_urls,
        public_url: normalized_public_url,
    })
}

/// Public entry point for `enable_admin_server` Tauri command: binds on `0.0.0.0:<port>`.
pub async fn enable_admin_server(
    db: &Database,
    state: &AdminServerState,
    session: &SessionState,
    port: Option<u16>,
    public_url: Option<String>,
) -> AppResult<AdminServerStatus> {
    if let Some(0) = port {
        return Err(AppError::Validation(
            "Listen port must be between 1 and 65535.".to_string(),
        ));
    }
    enable_admin_server_on_host(db, state, session, "0.0.0.0", port, public_url).await
}

/// Public entry point for `stop_admin_server` Tauri command (Admin RBAC only).
pub async fn stop_admin_server(
    db: &Database,
    state: &AdminServerState,
    session: &SessionState,
) -> AppResult<AdminServerStatus> {
    let actor = require_permission(session, Permission::AdminOnly)?;
    stop_running_listener(state).await?;

    let (server_id, listen_port, public_url) = {
        let conn = db.lock()?;
        let cfg = ensure_sync_config(&conn)?;
        let _ = log_audit(
            &conn,
            Some(actor.id),
            "SYNC_ADMIN_SERVER_STOPPED",
            "SyncServer",
            &cfg.server_id,
            json!({ "port": cfg.listen_port }),
        );
        (cfg.server_id, cfg.listen_port, cfg.server_url)
    };

    Ok(AdminServerStatus {
        running: false,
        server_id,
        listen_port,
        local_urls: Vec::new(),
        public_url,
    })
}

/// Returns current sync mode, server runtime status, identifiers, and active paired devices count.
pub fn get_sync_status(db: &Database, state: &AdminServerState) -> AppResult<SyncStatus> {
    let snap = state.snapshot()?;
    let conn = db.lock()?;
    let cfg = ensure_sync_config(&conn)?;
    let paired_devices_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM sync_devices WHERE is_revoked = 0",
        [],
        |r| r.get(0),
    )?;

    let public_url = if snap.running {
        snap.public_url.or_else(|| {
            if cfg.mode == "admin_server" {
                cfg.server_url.clone()
            } else {
                None
            }
        })
    } else if cfg.mode == "admin_server" {
        cfg.server_url.clone()
    } else {
        None
    };

    Ok(SyncStatus {
        mode: cfg.mode,
        server_running: snap.running,
        server_id: cfg.server_id,
        device_id: cfg.device_id,
        device_prefix: cfg.device_prefix,
        listen_port: if snap.running {
            snap.listen_port
        } else {
            cfg.listen_port
        },
        server_url: cfg.server_url,
        local_urls: snap.local_urls,
        public_url,
        paired_devices_count,
        last_synced_seq: cfg.last_synced_seq,
    })
}
