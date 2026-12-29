import { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Server,
  Power,
  Copy,
  Check,
  QrCode,
  Smartphone,
  ShieldAlert,
  Trash2,
  RefreshCw,
  Globe,
  Wifi,
  Link2,
  Clock,
  Laptop,
  AlertTriangle,
} from "lucide-react";
import { api, extractErrorMessage, isTauriRuntime } from "../lib/api";
import { isAdmin, roleBadgeClasses } from "../lib/rbac";
import { useI18n } from "../lib/i18n";
import { PairingModal } from "../components/PairingModal";
import type { User } from "../types/accounting";
import type {
  PairedDeviceInfo,
  PairingTokenResult,
  SyncStatus,
} from "../types/sync";

interface SyncSettingsPageProps {
  currentUser: User;
  onRefreshData: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function SyncSettingsPage({
  currentUser,
  onRefreshData,
  onNotify,
}: SyncSettingsPageProps) {
  const { tr } = useI18n();
  const admin = isAdmin(currentUser.role);

  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [devices, setDevices] = useState<PairedDeviceInfo[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  // Admin server configuration
  const [listenPort, setListenPort] = useState("8787");
  const [publicUrl, setPublicUrl] = useState("");
  const [togglingServer, setTogglingServer] = useState(false);

  // Pairing token generator
  const [selectedUserId, setSelectedUserId] = useState<number>(currentUser.id);
  const [generatingToken, setGeneratingToken] = useState(false);
  const [pairingToken, setPairingToken] = useState<PairingTokenResult | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  // Copy feedback
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Revoke modal
  const [revokeTarget, setRevokeTarget] = useState<PairedDeviceInfo | null>(null);
  const [revoking, setRevoking] = useState(false);

  // Client pairing modal
  const [pairingModalOpen, setPairingModalOpen] = useState(false);
  const [syncingClient, setSyncingClient] = useState(false);

  const loadAll = useCallback(async () => {
    if (!isTauriRuntime()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const st = await api.getSyncStatus();
      setStatus(st);
      setListenPort(String(st.listen_port || 8787));
      if (st.public_url) {
        setPublicUrl(st.public_url);
      }

      if (admin) {
        const [devList, userList] = await Promise.all([
          api.listPairedDevices(),
          api.listUsers(),
        ]);
        setDevices(devList);
        const activeUsers = userList.filter((u) => u.is_active);
        setUsers(activeUsers);
        if (activeUsers.length > 0 && !activeUsers.some((u) => u.id === selectedUserId)) {
          setSelectedUserId(activeUsers[0].id);
        }
      }
    } catch (err) {
      onNotify("error", tr("Gagal Memuat Status Sinkronisasi", "Failed to Load Sync Status"), extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [admin, onNotify, selectedUserId, tr]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Live countdown timer for 15-minute pairing token expiry
  useEffect(() => {
    if (!pairingToken) {
      setSecondsLeft(0);
      return;
    }
    const updateCountdown = () => {
      const diffMs = new Date(pairingToken.expires_at).getTime() - Date.now();
      setSecondsLeft(Math.max(0, Math.floor(diffMs / 1000)));
    };
    updateCountdown();
    const id = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(id);
  }, [pairingToken]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      onNotify("warning", tr("Gagal menyalin ke clipboard", "Failed to copy to clipboard"));
    }
  };

  const handleToggleServer = async () => {
    if (!status) return;
    setTogglingServer(true);
    try {
      if (status.server_running) {
        await api.stopAdminServer();
        setPairingToken(null);
        onNotify(
          "success",
          tr("Server Admin Dihentikan", "Admin Server Stopped"),
          tr("Perangkat klien tidak lagi dapat terhubung hingga server diaktifkan kembali.", "Clients cannot sync until the server is enabled again.")
        );
      } else {
        const parsedPort = Number.parseInt(listenPort, 10);
        if (Number.isNaN(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
          onNotify("error", tr("Port tidak valid", "Invalid Port"), tr("Port harus antara 1 dan 65535.", "Port must be between 1 and 65535."));
          setTogglingServer(false);
          return;
        }
        await api.enableAdminServer(parsedPort, publicUrl.trim() || null);
        onNotify(
          "success",
          tr("Server Admin Aktif", "Admin Server Active"),
          tr(`Mendengarkan pada port ${parsedPort}.`, `Listening on port ${parsedPort}.`)
        );
      }
      await loadAll();
    } catch (err) {
      onNotify("error", tr("Gagal Mengubah Status Server", "Server Toggle Failed"), extractErrorMessage(err));
    } finally {
      setTogglingServer(false);
    }
  };

  const handleGenerateToken = async () => {
    setGeneratingToken(true);
    try {
      const res = await api.generatePairingToken({
        user_id: selectedUserId,
        expires_in_minutes: 15,
        public_url: publicUrl.trim() || null,
      });
      setPairingToken(res);
      onNotify(
        "success",
        tr("Token & QR Code Koneksi Dibuat", "Connection Token & QR Generated"),
        tr("Berlaku 15 menit untuk sekali hubung.", "Valid for 15 minutes for one-time pairing.")
      );
    } catch (err) {
      onNotify("error", tr("Gagal Membuat Token", "Token Generation Failed"), extractErrorMessage(err));
    } finally {
      setGeneratingToken(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await api.revokePairedDevice(revokeTarget.device_id);
      onNotify(
        "success",
        tr("Akses Perangkat Dicabut", "Device Access Revoked"),
        `${revokeTarget.device_name} (${revokeTarget.device_prefix})`
      );
      setRevokeTarget(null);
      await loadAll();
    } catch (err) {
      onNotify("error", tr("Gagal Mencabut Akses", "Revoke Failed"), extractErrorMessage(err));
    } finally {
      setRevoking(false);
    }
  };

  const handleManualSync = async () => {
    setSyncingClient(true);
    try {
      const res = await api.triggerSyncNow();
      await loadAll();
      if (res.pulled_applied > 0) {
        await onRefreshData();
      }
      onNotify(
        res.state === "offline" ? "warning" : "success",
        res.state === "offline"
          ? tr("Server Admin Sedang Offline", "Admin Server Offline")
          : tr("Sinkronisasi Berhasil", "Sync Succeeded"),
        res.state === "offline"
          ? tr("Antrean lokal Anda aman dan akan otomatis terkirim saat koneksi kembali.", "Your local queue is safe and will sync automatically once online.")
          : tr(
              `Terkirim: ${res.pushed_synced} • Diterima: ${res.pulled_applied}`,
              `Pushed: ${res.pushed_synced} • Pulled: ${res.pulled_applied}`
            )
      );
    } catch (err) {
      onNotify("error", tr("Sinkronisasi Gagal", "Sync Failed"), extractErrorMessage(err));
    } finally {
      setSyncingClient(false);
    }
  };

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const modeBadge = () => {
    if (!status) return null;
    if (status.mode === "admin_server") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
          <span className={`w-2 h-2 rounded-full ${status.server_running ? "bg-[#10B981]" : "bg-slate-400"}`} />
          {tr("Server Admin", "Admin Server")}
        </span>
      );
    }
    if (status.mode === "client") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold">
          <span className="w-2 h-2 rounded-full bg-[#10B981]" />
          {tr("Perangkat Klien (Terhubung)", "Client Device (Connected)")}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold">
        <span className="w-2 h-2 rounded-full bg-slate-400" />
        {tr("Standalone (Lokal)", "Standalone (Local)")}
      </span>
    );
  };

  if (loading && !status) {
    return (
      <div className="bento-card p-8 text-center text-sm text-slate-500">
        {tr("Memuat konfigurasi sinkronisasi...", "Loading sync configuration...")}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* A. Status & Mode Bento Card (Top Full-Width) */}
      <div className="bento-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                {tr("Status Sinkronisasi & Identitas Perangkat", "Sync Status & Device Identity")}
              </h3>
              {modeBadge()}
            </div>
            <p className="text-xs text-slate-500">
              {tr(
                "Arsitektur Hub-and-Spoke terdesentralisasi: data tetap 100% lokal & terisolasi per Server ID unik.",
                "Decentralized Hub-and-Spoke architecture: data stays 100% local & isolated per unique Server ID."
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {status?.mode === "client" && (
              <button
                type="button"
                disabled={syncingClient}
                onClick={handleManualSync}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold shadow-sm transition-all disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingClient ? "animate-spin" : ""}`} />
                {tr("Sinkronkan Sekarang", "Sync Now")}
              </button>
            )}
            {status?.mode !== "admin_server" && (
              <button
                type="button"
                onClick={() => setPairingModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition-all"
              >
                <Link2 className="w-3.5 h-3.5 text-[#10B981]" />
                {status?.mode === "client"
                  ? tr("Hubungkan Ulang / Ganti Server", "Re-Pair / Switch Server")
                  : tr("Hubungkan ke Server Admin", "Connect to Admin Server")}
              </button>
            )}
          </div>
        </div>

        {/* Mobile On-Demand Server Amber Callout */}
        {status?.mode === "admin_server" && (
          <div className="lg:hidden flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-3 text-xs text-amber-900">
            <Smartphone className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
            <span>
              {tr(
                "Mode Server Mobile (On-Demand): Biarkan aplikasi VeloLedger terbuka di layar saat perangkat lain melakukan sinkronisasi.",
                "Mobile Server Mode (On-Demand): Keep VeloLedger open on screen while other devices synchronize."
              )}
            </span>
          </div>
        )}

        {/* Monospace Identity Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3 flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Server ID
              </p>
              <p className="text-xs font-financial font-semibold text-[#0F172A] truncate mt-0.5">
                {status?.server_id || "—"}
              </p>
            </div>
            {status?.server_id && (
              <button
                type="button"
                onClick={() => void handleCopy("server_id", status.server_id)}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-[#0F172A] shrink-0"
                title={tr("Salin Server ID", "Copy Server ID")}
              >
                {copiedKey === "server_id" ? (
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3 flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Device ID
              </p>
              <p className="text-xs font-financial font-semibold text-[#0F172A] truncate mt-0.5">
                {status?.device_id || "—"}
              </p>
            </div>
            {status?.device_id && (
              <button
                type="button"
                onClick={() => void handleCopy("device_id", status.device_id)}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-[#0F172A] shrink-0"
                title={tr("Salin Device ID", "Copy Device ID")}
              >
                {copiedKey === "device_id" ? (
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Device Prefix
              </p>
              <p className="text-xs font-financial font-bold text-[#10B981] mt-0.5">
                {status?.device_prefix || "ADM"}
              </p>
            </div>
            {status?.mode === "client" && status.server_url && (
              <span className="text-[10px] font-financial text-slate-500 truncate max-w-[160px]">
                {status.server_url}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* B. Panel Kontrol Server Admin (Admin RBAC Only) */}
      {admin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Left Card: Server Toggle & Network Config */}
          <div className="bento-card p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
                  <Server className="w-4 h-4 text-[#10B981]" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-[#0F172A]">
                    {tr("Panel Kontrol Server Admin", "Admin Server Control Panel")}
                  </h4>
                  <p className="text-xs text-slate-500">
                    {tr("Aktifkan server tertanam untuk menerima koneksi klien.", "Enable the embedded server to accept client connections.")}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={togglingServer}
                onClick={handleToggleServer}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm transition-all shrink-0 disabled:opacity-50 ${
                  status?.server_running
                    ? "bg-rose-600 hover:bg-rose-700 text-white"
                    : "bg-[#10B981] hover:bg-[#059669] text-white"
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                {togglingServer
                  ? tr("Memproses...", "Processing...")
                  : status?.server_running
                  ? tr("Matikan Server", "Stop Server")
                  : tr("Aktifkan Server", "Start Server")}
              </button>
            </div>

            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {tr("Port Lokal", "Local Port")}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={listenPort}
                    onChange={(e) => setListenPort(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-financial rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 focus:border-[#10B981]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <Wifi className="w-3.5 h-3.5 text-[#10B981]" />
                      {tr("Alamat LAN (Wi-Fi/Kantor)", "LAN Address (Wi-Fi/Office)")}
                    </span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly
                      value={
                        status?.local_urls && status.local_urls.length > 0
                          ? status.local_urls[0]
                          : tr("Aktifkan server untuk melihat alamat LAN", "Start server to view LAN address")
                      }
                      className="w-full px-3 py-2 text-xs font-financial rounded-xl border border-slate-200 bg-[#F8FAFC] text-slate-600"
                    />
                    {status?.local_urls && status.local_urls.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleCopy("lan_url", status.local_urls[0])}
                        className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 shrink-0"
                        title={tr("Salin Alamat LAN", "Copy LAN Address")}
                      >
                        {copiedKey === "lan_url" ? (
                          <Check className="w-3.5 h-3.5 text-[#10B981]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Globe className="w-3.5 h-3.5 text-[#D97706]" />
                    {tr("Alamat Publik / Internet (HTTPS) — Opsional", "Public / Internet URL (HTTPS) — Optional")}
                  </span>
                </label>
                <input
                  type="url"
                  value={publicUrl}
                  onChange={(e) => setPublicUrl(e.target.value)}
                  placeholder="https://sync.perusahaan.com"
                  className="w-full px-3 py-2 text-xs font-financial rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 focus:border-[#10B981]"
                />
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  {tr(
                    "Kosongkan jika hanya dipakai di 1 Wi-Fi/LAN. Isi alamat HTTPS Tunnel jika ingin diakses dari luar kantor/beda jaringan.",
                    "Leave blank for single Wi-Fi/LAN use. Enter an HTTPS Tunnel URL (e.g. Cloudflare Tunnel or Tailscale) for cross-internet access."
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Right Card: One-Time Pairing Token & QR Code Generator */}
          <div className="bento-card p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                <QrCode className="w-4 h-4 text-[#D97706]" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-[#0F172A]">
                  {tr("Generator Token & QR Code Koneksi (Sekali Hubung)", "One-Time Connection Token & QR Generator")}
                </h4>
                <p className="text-xs text-slate-500">
                  {tr("Pilih akun pengguna untuk perangkat baru, lalu pindai QR atau salin token.", "Select a user account for the new device, then scan QR or copy token.")}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(Number(e.target.value))}
                className="flex-1 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} (@{u.username}) — {u.role}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={generatingToken || !status?.server_running}
                onClick={handleGenerateToken}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition-all disabled:opacity-40 shrink-0"
              >
                <QrCode className="w-3.5 h-3.5 text-[#10B981]" />
                {generatingToken
                  ? tr("Membuat...", "Generating...")
                  : tr("Buat QR Code & Token Koneksi", "Generate QR & Token")}
              </button>
            </div>

            {!status?.server_running && (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                {tr(
                  "Aktifkan Server Admin terlebih dahulu untuk membuat QR Code & Token Koneksi.",
                  "Start the Admin Server first to generate a Connection QR Code & Token."
                )}
              </p>
            )}

            {pairingToken && (
              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-4 flex flex-col sm:flex-row items-center gap-4">
                <div
                  className="p-3 rounded-xl border border-slate-200 shadow-sm shrink-0"
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <QRCodeSVG
                    value={pairingToken.connection_string}
                    size={148}
                    level="M"
                    bgColor="#FFFFFF"
                    fgColor="#0F172A"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-2.5 w-full">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {tr("Masa Berlaku Token", "Token Expiry")}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-financial text-xs font-bold px-2 py-0.5 rounded-full ${
                        secondsLeft > 0
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-rose-50 text-[#E11D48] border border-rose-200"
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      {secondsLeft > 0 ? formatCountdown(secondsLeft) : tr("Kedaluwarsa", "Expired")}
                    </span>
                  </div>

                  <div className="p-2 rounded-lg bg-white border border-slate-200 text-[10px] font-financial text-slate-600 break-all max-h-16 overflow-y-auto">
                    {pairingToken.connection_string}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopy("conn_str", pairingToken.connection_string)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold shadow-sm"
                  >
                    {copiedKey === "conn_str" ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        {tr("Token Tersalin!", "Token Copied!")}
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        {tr("Salin Token Teks", "Copy Text Token")}
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* C. Daftar Perangkat Terhubung (Admin RBAC Only) */}
      {admin && (
        <div className="bento-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#0F172A]">
                {tr("Daftar Perangkat Terhubung", "Paired Devices")}
              </h4>
              <p className="text-xs text-slate-500">
                {tr(
                  "Cabut akses perangkat secara instan jika perangkat hilang atau tidak lagi digunakan.",
                  "Instantly revoke access if a device is lost or no longer in use."
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {tr("Muat Ulang", "Refresh")}
            </button>
          </div>

          {devices.length === 0 ? (
            <div className="rounded-xl bg-[#F8FAFC] border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              {tr(
                "Belum ada perangkat klien yang terhubung ke Server Admin ini.",
                "No client devices have paired with this Admin Server yet."
              )}
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="py-2.5 pr-3">{tr("Nama Perangkat", "Device Name")}</th>
                      <th className="py-2.5 px-3">OS</th>
                      <th className="py-2.5 px-3">Prefix</th>
                      <th className="py-2.5 px-3">{tr("User & Role", "User & Role")}</th>
                      <th className="py-2.5 px-3">{tr("Terakhir Aktif", "Last Seen")}</th>
                      <th className="py-2.5 pl-3 text-right">{tr("Aksi", "Action")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {devices.map((dev) => (
                      <tr key={dev.device_id} className={dev.is_revoked ? "opacity-55" : ""}>
                        <td className="py-3 pr-3 font-semibold text-[#0F172A]">
                          <div className="flex items-center gap-2">
                            <Laptop className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{dev.device_name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 uppercase font-financial text-[11px] text-slate-600">
                          {dev.os_platform}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-financial font-bold px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[#0F172A]">
                            {dev.device_prefix}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-slate-700">{dev.full_name}</span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${roleBadgeClasses(
                                dev.role
                              )}`}
                            >
                              {dev.role}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-financial text-[11px] text-slate-500">
                          {dev.last_seen_at
                            ? new Date(dev.last_seen_at).toLocaleString()
                            : "—"}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          {dev.is_revoked ? (
                            <span className="text-[11px] font-semibold text-[#E11D48]">
                              {tr("Dicabut", "Revoked")}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setRevokeTarget(dev)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-[#E11D48] hover:bg-rose-50 text-[11px] font-semibold"
                            >
                              <Trash2 className="w-3 h-3" />
                              {tr("Cabut Akses", "Revoke")}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Bento Cards */}
              <div className="md:hidden space-y-2.5">
                {devices.map((dev) => (
                  <div
                    key={dev.device_id}
                    className={`rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 space-y-2 ${
                      dev.is_revoked ? "opacity-60" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0F172A] truncate">
                        {dev.device_name}
                      </span>
                      <span className="font-financial text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200">
                        {dev.device_prefix}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      <span className="uppercase font-financial">{dev.os_platform}</span>
                      <span>•</span>
                      <span>{dev.full_name}</span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${roleBadgeClasses(
                          dev.role
                        )}`}
                      >
                        {dev.role}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-slate-200/70">
                      <span className="text-[10px] font-financial text-slate-500">
                        {dev.last_seen_at
                          ? new Date(dev.last_seen_at).toLocaleString()
                          : "—"}
                      </span>
                      {dev.is_revoked ? (
                        <span className="text-[11px] font-semibold text-[#E11D48]">
                          {tr("Dicabut", "Revoked")}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRevokeTarget(dev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white text-[#E11D48] text-[11px] font-semibold"
                        >
                          <Trash2 className="w-3 h-3" />
                          {tr("Cabut Akses", "Revoke")}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Non-admin info card */}
      {!admin && (
        <div className="bento-card p-5 flex items-start gap-3 text-xs text-slate-600">
          <ShieldAlert className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
          <p>
            {tr(
              "Kontrol Server Admin dan pembuatan QR Code koneksi hanya tersedia untuk pengguna dengan peran Admin. Anda tetap dapat menghubungkan perangkat ini sebagai Klien menggunakan token dari Admin.",
              "Admin Server controls and QR token generation are restricted to Admin users. You can still pair this device as a Client using a token provided by your Admin."
            )}
          </p>
        </div>
      )}

      {/* Revoke Confirmation Modal */}
      {revokeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200/80 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-[#E11D48]" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-[#0F172A]">
                  {tr("Cabut Akses Perangkat?", "Revoke Device Access?")}
                </h4>
                <p className="text-xs text-slate-600 mt-1">
                  {tr(
                    `Perangkat "${revokeTarget.device_name}" (${revokeTarget.device_prefix}) akan langsung diblokir (401 Unauthorized) pada permintaan sinkronisasi berikutnya.`,
                    `Device "${revokeTarget.device_name}" (${revokeTarget.device_prefix}) will be immediately blocked (401 Unauthorized) on its next sync request.`
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={revoking}
                onClick={() => setRevokeTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                {tr("Batal", "Cancel")}
              </button>
              <button
                type="button"
                disabled={revoking}
                onClick={handleConfirmRevoke}
                className="px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-rose-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
              >
                {revoking ? tr("Mencabut...", "Revoking...") : tr("Ya, Cabut Akses", "Yes, Revoke Access")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Client One-Time Pairing Modal */}
      <PairingModal
        open={pairingModalOpen}
        onClose={() => setPairingModalOpen(false)}
        onPaired={async (res) => {
          onNotify(
            "success",
            tr("Berhasil Terhubung ke Server Admin", "Connected to Admin Server"),
            `${res.server_url} (${res.device_prefix})`
          );
          await Promise.all([loadAll(), onRefreshData()]);
        }}
      />
    </div>
  );
}
