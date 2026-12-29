pub mod outbox;
pub mod pairing;
pub mod server;
pub mod snapshot;
pub mod worker;
#[cfg(test)]
mod tests;

use crate::error::{AppError, AppResult};
use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::net::{IpAddr, UdpSocket};
use uuid::Uuid;

pub const SYNC_API_VERSION: &str = "1.0.0";
pub const SERVER_ID_HEADER: &str = "X-VeloLedger-Server-ID";
pub const DEFAULT_LISTEN_PORT: u16 = 8787;
pub const DEFAULT_PAIRING_TTL_MINUTES: i64 = 15;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncConfigRow {
    pub mode: String,
    pub server_id: String,
    pub device_id: String,
    pub device_prefix: String,
    pub server_url: Option<String>,
    pub listen_port: u16,
    pub auth_token_hash: Option<String>,
    pub client_bearer_token: Option<String>,
    pub last_synced_seq: i64,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdminServerStatus {
    pub running: bool,
    pub server_id: String,
    pub listen_port: u16,
    pub local_urls: Vec<String>,
    pub public_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncStatus {
    pub mode: String,
    pub server_running: bool,
    pub server_id: String,
    pub device_id: String,
    pub device_prefix: String,
    pub listen_port: u16,
    pub server_url: Option<String>,
    pub local_urls: Vec<String>,
    pub public_url: Option<String>,
    pub paired_devices_count: i64,
    pub last_synced_seq: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PairedUserSummary {
    pub id: i64,
    pub username: String,
    pub full_name: String,
    pub role: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthResponse {
    pub app: String,
    pub version: String,
    pub server_id: String,
    pub company_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PairRequest {
    pub pairing_code: String,
    pub device_id: String,
    pub device_name: String,
    pub os_platform: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PairResponse {
    pub server_id: String,
    pub device_prefix: String,
    pub bearer_token: String,
    pub user: PairedUserSummary,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WhoAmIResponse {
    pub server_id: String,
    pub device_id: String,
    pub device_name: String,
    pub device_prefix: String,
    pub os_platform: String,
    pub user: PairedUserSummary,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectionStringPayload {
    pub v: u32,
    pub server_id: String,
    pub urls: Vec<String>,
    pub code: String,
    pub expires_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PairingTokenResult {
    pub connection_string: String,
    pub code: String,
    pub server_id: String,
    pub urls: Vec<String>,
    pub expires_at: String,
    pub user_id: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PairedDeviceInfo {
    pub id: i64,
    pub device_id: String,
    pub device_name: String,
    pub os_platform: String,
    pub user_id: i64,
    pub username: String,
    pub full_name: String,
    pub role: String,
    pub device_prefix: String,
    pub is_revoked: bool,
    pub last_seen_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct GeneratePairingTokenRequest {
    pub user_id: Option<i64>,
    pub expires_in_minutes: Option<i64>,
    pub public_url: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct PairWithServerRequest {
    pub connection_string: Option<String>,
    pub server_url: Option<String>,
    pub pairing_code: Option<String>,
    pub expected_server_id: Option<String>,
    pub device_name: String,
    pub os_platform: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClientPairResult {
    pub server_id: String,
    pub server_url: String,
    pub device_id: String,
    pub device_prefix: String,
    pub user: PairedUserSummary,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PushEventInput {
    pub event_uuid: String,
    pub entity_type: String,
    pub payload_json: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PushEventsRequest {
    pub device_id: String,
    pub events: Vec<PushEventInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PushEventResult {
    pub event_uuid: String,
    pub status: String,
    pub error_message: Option<String>,
    pub server_seq: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PushEventsResponse {
    pub results: Vec<PushEventResult>,
    pub latest_seq: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChangelogEvent {
    pub seq: i64,
    pub event_uuid: String,
    pub origin_device_id: String,
    pub entity_type: String,
    pub entity_id: String,
    pub payload_json: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PullEventsResponse {
    pub events: Vec<ChangelogEvent>,
    pub latest_seq: i64,
    pub has_more: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncCycleResult {
    pub pushed_synced: usize,
    pub pushed_rejected: usize,
    pub pulled_applied: usize,
    pub pulled_skipped: usize,
    pub latest_seq: i64,
    pub state: String,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncWorkerStatusEvent {
    pub state: String,
    pub pending_count: i64,
    pub rejected_count: i64,
    pub last_synced_at: Option<String>,
    pub last_error: Option<String>,
}

/// Computes lowercase hex SHA-256 digest of a UTF-8 string.
pub fn sha256_hex(input: &str) -> String {
    let digest = Sha256::digest(input.as_bytes());
    hex::encode(digest)
}

/// Constant-time string equality check to prevent timing leaks when comparing server IDs or secrets.
pub fn constant_time_eq(a: &str, b: &str) -> bool {
    let a_bytes = a.as_bytes();
    let b_bytes = b.as_bytes();
    if a_bytes.len() != b_bytes.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a_bytes.iter().zip(b_bytes.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

/// Generates `byte_len` cryptographically random bytes encoded as lowercase hex.
pub fn generate_random_hex(byte_len: usize) -> AppResult<String> {
    let mut buf = vec![0u8; byte_len];
    getrandom::fill(&mut buf)
        .map_err(|e| AppError::Internal(format!("OS RNG generation failed: {e}")))?;
    Ok(hex::encode(buf))
}

/// Validates that `os_platform` is one of the allowed VeloLedger sync platform values.
pub fn validate_os_platform(raw: &str) -> AppResult<String> {
    let normalized = raw.trim().to_ascii_lowercase();
    match normalized.as_str() {
        "windows" | "macos" | "linux" | "android" | "ios" => Ok(normalized),
        _ => Err(AppError::Validation(format!(
            "Unsupported os_platform '{}'. Must be one of: windows, macos, linux, android, ios.",
            raw
        ))),
    }
}

/// Returns the current host's OS platform string compatible with `sync_devices.os_platform`.
pub fn detect_os_platform() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(target_os = "android") {
        "android"
    } else if cfg!(target_os = "ios") {
        "ios"
    } else {
        "linux"
    }
}

/// Best-effort LAN IPv4 discovery using a non-transmitting UDP socket route lookup.
pub fn detect_lan_ipv4() -> Option<IpAddr> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("8.8.8.8:80").ok()?;
    let ip = socket.local_addr().ok()?.ip();
    if ip.is_ipv4() && !ip.is_loopback() && !ip.is_unspecified() {
        Some(ip)
    } else {
        None
    }
}

/// Normalizes a base URL by trimming whitespace and trailing slashes.
pub fn normalize_base_url(raw: &str) -> AppResult<String> {
    let trimmed = raw.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return Err(AppError::Validation("Server URL cannot be empty.".to_string()));
    }
    if !(trimmed.starts_with("http://") || trimmed.starts_with("https://")) {
        return Err(AppError::Validation(format!(
            "Server URL '{}' must start with http:// or https://.",
            trimmed
        )));
    }
    Ok(trimmed.to_string())
}

/// Ensures the single-row `sync_config` entry (`id = 1`) exists with a valid `device_id`.
pub fn ensure_sync_config(conn: &Connection) -> AppResult<SyncConfigRow> {
    let now = Utc::now().to_rfc3339();
    let new_device_id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT OR IGNORE INTO sync_config (
            id, mode, server_id, device_id, device_prefix,
            server_url, listen_port, auth_token_hash, client_bearer_token,
            last_synced_seq, updated_at
        ) VALUES (1, 'standalone', '', ?1, 'ADM', NULL, ?2, NULL, NULL, 0, ?3)",
        params![new_device_id, i64::from(DEFAULT_LISTEN_PORT), now],
    )?;

    let mut cfg = conn.query_row(
        "SELECT mode, server_id, device_id, device_prefix, server_url, listen_port,
                auth_token_hash, client_bearer_token, last_synced_seq, updated_at
         FROM sync_config WHERE id = 1",
        [],
        |row| {
            let port_i64: i64 = row.get(5)?;
            Ok(SyncConfigRow {
                mode: row.get(0)?,
                server_id: row.get(1)?,
                device_id: row.get(2)?,
                device_prefix: row.get(3)?,
                server_url: row.get(4)?,
                listen_port: u16::try_from(port_i64).unwrap_or(DEFAULT_LISTEN_PORT),
                auth_token_hash: row.get(6)?,
                client_bearer_token: row.get(7)?,
                last_synced_seq: row.get(8)?,
                updated_at: row.get(9)?,
            })
        },
    )?;

    if cfg.device_id.trim().is_empty() {
        let generated = Uuid::new_v4().to_string();
        let ts = Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE sync_config SET device_id = ?1, updated_at = ?2 WHERE id = 1",
            params![generated, ts],
        )?;
        cfg.device_id = generated;
        cfg.updated_at = ts;
    }

    Ok(cfg)
}

/// Ensures `sync_config.server_id` is initialized with a unique UUID v4 for this Admin instance.
pub fn ensure_server_id(conn: &Connection) -> AppResult<String> {
    let cfg = ensure_sync_config(conn)?;
    if !cfg.server_id.trim().is_empty() {
        return Ok(cfg.server_id);
    }
    let server_id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE sync_config SET server_id = ?1, updated_at = ?2 WHERE id = 1",
        params![server_id, now],
    )?;
    Ok(server_id)
}
