import type { UserRole } from "./accounting";

export type SyncMode = "standalone" | "admin_server" | "client";

export interface AdminServerStatus {
  running: boolean;
  server_id: string;
  listen_port: number;
  local_urls: string[];
  public_url: string | null;
}

export interface SyncStatus {
  mode: SyncMode | string;
  server_running: boolean;
  server_id: string;
  device_id: string;
  device_prefix: string;
  listen_port: number;
  server_url: string | null;
  local_urls: string[];
  public_url: string | null;
  paired_devices_count: number;
  last_synced_seq: number;
}

export interface PairedUserSummary {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
}

export interface PairingTokenResult {
  connection_string: string;
  code: string;
  server_id: string;
  urls: string[];
  expires_at: string;
  user_id: number;
}

export interface GeneratePairingTokenRequest {
  user_id?: number | null;
  expires_in_minutes?: number | null;
  public_url?: string | null;
}

export interface PairedDeviceInfo {
  id: number;
  device_id: string;
  device_name: string;
  os_platform: string;
  user_id: number;
  username: string;
  full_name: string;
  role: UserRole;
  device_prefix: string;
  is_revoked: boolean;
  last_seen_at: string | null;
  created_at: string;
}

export interface PairWithServerRequest {
  connection_string?: string | null;
  server_url?: string | null;
  pairing_code?: string | null;
  expected_server_id?: string | null;
  device_name: string;
  os_platform?: string | null;
}

export interface ClientPairResult {
  server_id: string;
  server_url: string;
  device_id: string;
  device_prefix: string;
  user: PairedUserSummary;
}

export interface OutboxItem {
  id: number;
  event_uuid: string;
  entity_type: string;
  payload_json: string;
  status: "pending" | "synced" | "rejected" | string;
  error_message: string | null;
  created_at: string;
  synced_at: string | null;
}

export interface OutboxSummary {
  pending_count: number;
  synced_count: number;
  rejected_count: number;
  recent_items: OutboxItem[];
}

export interface SyncCycleResult {
  pushed_synced: number;
  pushed_rejected: number;
  pulled_applied: number;
  pulled_skipped: number;
  latest_seq: number;
  state: "idle" | "syncing" | "offline" | "error" | string;
  last_error: string | null;
}

export interface SyncWorkerStatusEvent {
  state: "idle" | "syncing" | "offline" | "error" | string;
  pending_count: number;
  rejected_count: number;
  last_synced_at: string | null;
  last_error: string | null;
}
