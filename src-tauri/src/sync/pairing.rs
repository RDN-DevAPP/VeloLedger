use crate::db::Database;
use crate::error::{AppError, AppResult};
use crate::security::{log_audit, require_permission, Permission, SessionState};
use crate::sync::server::AdminServerState;
use crate::sync::{
    constant_time_eq, detect_lan_ipv4, detect_os_platform, ensure_server_id, ensure_sync_config,
    generate_random_hex, normalize_base_url, sha256_hex, validate_os_platform, ClientPairResult,
    ConnectionStringPayload, GeneratePairingTokenRequest, PairRequest, PairResponse,
    PairWithServerRequest, PairedDeviceInfo, PairingTokenResult, DEFAULT_PAIRING_TTL_MINUTES,
    SERVER_ID_HEADER,
};
use base64::engine::general_purpose::{STANDARD as B64_STANDARD, URL_SAFE, URL_SAFE_NO_PAD};
use base64::Engine;
use chrono::{Duration, Utc};
use rusqlite::{params, OptionalExtension};
use serde_json::json;
use std::time::Duration as StdDuration;

/// Generates a readable high-entropy (128-bit) one-time pairing code: `VL-XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX`.
fn generate_pairing_code() -> AppResult<String> {
    let raw = generate_random_hex(16)?.to_ascii_uppercase();
    Ok(format!(
        "VL-{}-{}-{}-{}",
        &raw[0..8],
        &raw[8..16],
        &raw[16..24],
        &raw[24..32]
    ))
}

/// Encodes a `ConnectionStringPayload` as standard Base64 JSON (ready for copy-paste or QR rendering).
pub fn encode_connection_string(payload: &ConnectionStringPayload) -> AppResult<String> {
    let json_bytes = serde_json::to_vec(payload)
        .map_err(|e| AppError::Internal(format!("Failed to serialize connection string: {e}")))?;
    Ok(B64_STANDARD.encode(json_bytes))
}

/// Decodes a Base64-encoded JSON connection string (supports standard and URL-safe Base64).
pub fn decode_connection_string(raw: &str) -> AppResult<ConnectionStringPayload> {
    let cleaned: String = raw.chars().filter(|c| !c.is_whitespace()).collect();
    if cleaned.is_empty() {
        return Err(AppError::Validation(
            "Connection string cannot be empty.".to_string(),
        ));
    }

    let decoded = B64_STANDARD
        .decode(&cleaned)
        .or_else(|_| URL_SAFE.decode(&cleaned))
        .or_else(|_| URL_SAFE_NO_PAD.decode(&cleaned))
        .map_err(|_| {
            AppError::Validation("Invalid connection string: Base64 decoding failed.".to_string())
        })?;

    let payload: ConnectionStringPayload = serde_json::from_slice(&decoded).map_err(|e| {
        AppError::Validation(format!("Invalid connection string JSON payload: {e}"))
    })?;

    if payload.v != 1 {
        return Err(AppError::Validation(format!(
            "Unsupported connection string version '{}'. Expected version 1.",
            payload.v
        )));
    }
    if payload.server_id.trim().is_empty() {
        return Err(AppError::Validation(
            "Connection string is missing 'server_id'.".to_string(),
        ));
    }
    if payload.code.trim().is_empty() {
        return Err(AppError::Validation(
            "Connection string is missing pairing 'code'.".to_string(),
        ));
    }
    if payload.urls.is_empty() {
        return Err(AppError::Validation(
            "Connection string must contain at least one server URL.".to_string(),
        ));
    }

    Ok(payload)
}

/// Admin-only: generates a short-lived one-time pairing token and packs a Base64 Connection String.
pub fn generate_pairing_token(
    db: &Database,
    server_state: &AdminServerState,
    session: &SessionState,
    request: Option<GeneratePairingTokenRequest>,
) -> AppResult<PairingTokenResult> {
    let actor = require_permission(session, Permission::AdminOnly)?;
    let req = request.unwrap_or(GeneratePairingTokenRequest {
        user_id: None,
        expires_in_minutes: None,
        public_url: None,
    });

    let target_user_id = req.user_id.unwrap_or(actor.id);
    let ttl_minutes = req
        .expires_in_minutes
        .unwrap_or(DEFAULT_PAIRING_TTL_MINUTES);
    if !(1..=1440).contains(&ttl_minutes) {
        return Err(AppError::Validation(
            "Pairing token expiration must be between 1 and 1440 minutes.".to_string(),
        ));
    }

    let snap = server_state.snapshot()?;
    let conn = db.lock()?;

    // Verify target user exists and is active
    let user_active: Option<i64> = conn
        .query_row(
            "SELECT is_active FROM users WHERE id = ?1",
            params![target_user_id],
            |r| r.get(0),
        )
        .optional()?;
    match user_active {
        Some(1) => {}
        Some(_) => {
            return Err(AppError::Validation(
                "Cannot generate a pairing token for an inactive user.".to_string(),
            ));
        }
        None => {
            return Err(AppError::NotFound(format!(
                "User id '{}' not found.",
                target_user_id
            )));
        }
    }

    let cfg = ensure_sync_config(&conn)?;
    let server_id = ensure_server_id(&conn)?;
    let code = generate_pairing_code()?;
    let code_hash = sha256_hex(&code);

    let now = Utc::now();
    let created_at = now.to_rfc3339();
    let expires_at = (now + Duration::minutes(ttl_minutes)).to_rfc3339();

    conn.execute(
        "INSERT INTO sync_pairing_tokens (
            code_hash, user_id, expires_at, used_at, created_by_user_id, created_at
        ) VALUES (?1, ?2, ?3, NULL, ?4, ?5)",
        params![code_hash, target_user_id, expires_at, actor.id, created_at],
    )?;

    // Build ordered candidate URLs: local LAN URL(s) first, then optional public/tunnel URL
    let mut urls: Vec<String> = if !snap.local_urls.is_empty() {
        snap.local_urls
    } else {
        let port = if snap.running {
            snap.listen_port
        } else {
            cfg.listen_port
        };
        let mut fallback = Vec::new();
        if let Some(ip) = detect_lan_ipv4() {
            fallback.push(format!("http://{ip}:{port}"));
        }
        let loopback = format!("http://127.0.0.1:{port}");
        if !fallback.contains(&loopback) {
            fallback.push(loopback);
        }
        fallback
    };

    let effective_public_url = match req.public_url {
        Some(raw) if !raw.trim().is_empty() => Some(normalize_base_url(&raw)?),
        _ => snap.public_url.or_else(|| {
            if cfg.mode == "admin_server" {
                cfg.server_url.clone()
            } else {
                None
            }
        }),
    };

    if let Some(pub_url) = effective_public_url {
        if !urls.contains(&pub_url) {
            urls.push(pub_url);
        }
    }

    let payload = ConnectionStringPayload {
        v: 1,
        server_id: server_id.clone(),
        urls: urls.clone(),
        code: code.clone(),
        expires_at: expires_at.clone(),
    };
    let connection_string = encode_connection_string(&payload)?;

    let _ = log_audit(
        &conn,
        Some(actor.id),
        "SYNC_PAIRING_TOKEN_CREATED",
        "SyncPairingToken",
        &target_user_id.to_string(),
        json!({
            "target_user_id": target_user_id,
            "expires_at": expires_at,
            "server_id": server_id
        }),
    );

    Ok(PairingTokenResult {
        connection_string,
        code,
        server_id,
        urls,
        expires_at,
        user_id: target_user_id,
    })
}

/// Admin-only: lists all paired Client devices registered on this Admin server.
pub fn list_paired_devices(
    db: &Database,
    session: &SessionState,
) -> AppResult<Vec<PairedDeviceInfo>> {
    require_permission(session, Permission::AdminOnly)?;
    let conn = db.lock()?;
    let mut stmt = conn.prepare(
        "SELECT d.id, d.device_id, d.device_name, d.os_platform,
                d.user_id, u.username, u.full_name, u.role,
                d.device_prefix, d.is_revoked, d.last_seen_at, d.created_at
         FROM sync_devices d
         INNER JOIN users u ON u.id = d.user_id
         ORDER BY d.is_revoked ASC, d.created_at DESC",
    )?;
    let rows = stmt.query_map([], |row| {
        let is_revoked_int: i64 = row.get(9)?;
        Ok(PairedDeviceInfo {
            id: row.get(0)?,
            device_id: row.get(1)?,
            device_name: row.get(2)?,
            os_platform: row.get(3)?,
            user_id: row.get(4)?,
            username: row.get(5)?,
            full_name: row.get(6)?,
            role: row.get(7)?,
            device_prefix: row.get(8)?,
            is_revoked: is_revoked_int != 0,
            last_seen_at: row.get(10)?,
            created_at: row.get(11)?,
        })
    })?;

    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

/// Admin-only: immediately revokes a paired Client device so its Bearer token is rejected with 401.
pub fn revoke_paired_device(
    db: &Database,
    session: &SessionState,
    device_id: &str,
) -> AppResult<()> {
    let actor = require_permission(session, Permission::AdminOnly)?;
    let trimmed = device_id.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation(
            "Device ID cannot be empty.".to_string(),
        ));
    }

    let conn = db.lock()?;
    let affected = conn.execute(
        "UPDATE sync_devices SET is_revoked = 1 WHERE device_id = ?1",
        params![trimmed],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound(format!(
            "Paired device '{}' not found.",
            trimmed
        )));
    }

    let _ = log_audit(
        &conn,
        Some(actor.id),
        "SYNC_DEVICE_REVOKED",
        "SyncDevice",
        trimmed,
        json!({ "device_id": trimmed }),
    );

    Ok(())
}

/// Client command: pairs this device with an Admin server using either a Base64 Connection String
/// or manual `(server_url, pairing_code)`. Persists the returned Bearer token and `server_id` in
/// local `sync_config` so future syncs reconnect automatically without re-entering credentials.
pub async fn pair_with_admin_server(
    db: &Database,
    request: PairWithServerRequest,
) -> AppResult<ClientPairResult> {
    let device_name = request.device_name.trim().to_string();
    if device_name.is_empty() {
        return Err(AppError::Validation(
            "Device name cannot be empty.".to_string(),
        ));
    }

    let os_platform = match request.os_platform {
        Some(raw) if !raw.trim().is_empty() => validate_os_platform(&raw)?,
        _ => detect_os_platform().to_string(),
    };

    let (candidate_urls, pairing_code, expected_server_id) = match request.connection_string {
        Some(raw) if !raw.trim().is_empty() => {
            let parsed = decode_connection_string(&raw)?;
            let mut normalized_urls = Vec::with_capacity(parsed.urls.len());
            for u in parsed.urls {
                normalized_urls.push(normalize_base_url(&u)?);
            }
            (normalized_urls, parsed.code, Some(parsed.server_id))
        }
        _ => {
            let url = request
                .server_url
                .as_deref()
                .ok_or_else(|| {
                    AppError::Validation(
                        "Provide either a connection_string or both server_url and pairing_code."
                            .to_string(),
                    )
                })
                .and_then(normalize_base_url)?;
            let code = request
                .pairing_code
                .map(|c| c.trim().to_string())
                .filter(|c| !c.is_empty())
                .ok_or_else(|| {
                    AppError::Validation("Pairing code cannot be empty.".to_string())
                })?;
            let expected_sid = request
                .expected_server_id
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            (vec![url], code, expected_sid)
        }
    };

    let local_device_id = {
        let conn = db.lock()?;
        ensure_sync_config(&conn)?.device_id
    };

    let http_client = reqwest::Client::builder()
        .timeout(StdDuration::from_secs(10))
        .build()
        .map_err(|e| AppError::Internal(format!("Failed to build HTTP client: {e}")))?;

    let pair_body = PairRequest {
        pairing_code,
        device_id: local_device_id.clone(),
        device_name,
        os_platform,
    };

    let mut last_error: Option<AppError> = None;
    let mut paired: Option<(String, PairResponse)> = None;

    for base_url in &candidate_urls {
        let endpoint = format!("{base_url}/api/v1/pair");
        let mut req_builder = http_client.post(&endpoint).json(&pair_body);
        if let Some(ref sid) = expected_server_id {
            req_builder = req_builder.header(SERVER_ID_HEADER, sid);
        }

        match req_builder.send().await {
            Ok(resp) => {
                let status = resp.status();
                if status.is_success() {
                    let parsed_resp: PairResponse = resp.json().await.map_err(|e| {
                        AppError::Internal(format!("Invalid JSON response from Admin server: {e}"))
                    })?;

                    if let Some(ref expected) = expected_server_id {
                        if !constant_time_eq(&parsed_resp.server_id, expected) {
                            return Err(AppError::Forbidden(
                                "Admin server returned a mismatched server_id. Pairing aborted for security."
                                    .to_string(),
                            ));
                        }
                    }

                    paired = Some((base_url.clone(), parsed_resp));
                    break;
                } else {
                    let err_text = resp.text().await.unwrap_or_default();
                    let err = if status == reqwest::StatusCode::UNAUTHORIZED
                        || status == reqwest::StatusCode::FORBIDDEN
                    {
                        AppError::Forbidden(format!(
                            "Admin server rejected pairing ({status}): {err_text}"
                        ))
                    } else {
                        AppError::Validation(format!(
                            "Admin server error ({status}): {err_text}"
                        ))
                    };
                    // Auth / server-ID rejection is definitive; stop trying fallback URLs
                    if status == reqwest::StatusCode::UNAUTHORIZED
                        || status == reqwest::StatusCode::FORBIDDEN
                        || status == reqwest::StatusCode::BAD_REQUEST
                    {
                        return Err(err);
                    }
                    last_error = Some(err);
                }
            }
            Err(err) => {
                last_error = Some(AppError::Internal(format!(
                    "Unable to reach Admin server at '{base_url}': {err}"
                )));
            }
        }
    }

    let (winning_url, pair_resp) = match paired {
        Some(p) => p,
        None => {
            return Err(last_error.unwrap_or_else(|| {
                AppError::Internal("Failed to connect to any Admin server URL.".to_string())
            }));
        }
    };

    // Persist client pairing configuration permanently so the user never has to re-enter the token
    {
        let conn = db.lock()?;
        let now = Utc::now().to_rfc3339();
        let token_hash = sha256_hex(&pair_resp.bearer_token);
        let fallback_urls_json = serde_json::to_string(&candidate_urls).ok();
        conn.execute(
            "UPDATE sync_config
             SET mode = 'client',
                 server_id = ?1,
                 server_url = ?2,
                 fallback_urls = ?3,
                 device_prefix = ?4,
                 auth_token_hash = ?5,
                 client_bearer_token = ?6,
                 updated_at = ?7
             WHERE id = 1",
            params![
                pair_resp.server_id,
                winning_url,
                fallback_urls_json,
                pair_resp.device_prefix,
                token_hash,
                pair_resp.bearer_token,
                now
            ],
        )?;
        let _ = log_audit(
            &conn,
            Some(pair_resp.user.id),
            "SYNC_CLIENT_PAIRED",
            "SyncConfig",
            &local_device_id,
            json!({
                "server_id": pair_resp.server_id,
                "server_url": winning_url,
                "device_prefix": pair_resp.device_prefix
            }),
        );
    }

    Ok(ClientPairResult {
        server_id: pair_resp.server_id,
        server_url: winning_url,
        device_id: local_device_id,
        device_prefix: pair_resp.device_prefix,
        user: pair_resp.user,
    })
}
