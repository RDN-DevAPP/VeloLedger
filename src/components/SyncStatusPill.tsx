import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  RefreshCw,
  WifiOff,
  AlertTriangle,
  Server,
  X,
  RotateCcw,
  Trash2,
  Clock,
  CheckCircle2,
  CloudOff,
} from "lucide-react";
import { api, extractErrorMessage, isTauriRuntime } from "../lib/api";
import { useI18n } from "../lib/i18n";
import type { OutboxSummary, SyncStatus, SyncWorkerStatusEvent } from "../types/sync";

interface SyncStatusPillProps {
  onSyncedData?: () => Promise<void> | void;
  onOpenSyncSettings?: () => void;
  onNotify?: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function SyncStatusPill({
  onSyncedData,
  onOpenSyncSettings,
  onNotify,
}: SyncStatusPillProps) {
  const { tr } = useI18n();
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [workerStatus, setWorkerStatus] = useState<SyncWorkerStatusEvent>({
    state: "idle",
    pending_count: 0,
    rejected_count: 0,
    last_synced_at: null,
    last_error: null,
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [outbox, setOutbox] = useState<OutboxSummary | null>(null);
  const [syncingNow, setSyncingNow] = useState(false);
  const [busyUuid, setBusyUuid] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const [status, worker] = await Promise.all([
        api.getSyncStatus(),
        api.getSyncWorkerStatus(),
      ]);
      setSyncStatus(status);
      setWorkerStatus(worker);
    } catch {
      // ignore background poll errors
    }
  }, []);

  const loadOutbox = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const summary = await api.getOutboxSummary();
      setOutbox(summary);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadStatus();
    if (!isTauriRuntime()) return;

    let unlisten: (() => void) | null = null;
    void listen<SyncWorkerStatusEvent>("sync-status-changed", (event) => {
      setWorkerStatus(event.payload);
      if (event.payload.state === "idle") {
        void loadStatus();
        if (drawerOpen) {
          void loadOutbox();
        }
      }
    }).then((fn) => {
      unlisten = fn;
    });

    const interval = window.setInterval(() => {
      void loadStatus();
    }, 15000);

    return () => {
      if (unlisten) unlisten();
      window.clearInterval(interval);
    };
  }, [loadStatus, loadOutbox, drawerOpen]);

  useEffect(() => {
    if (drawerOpen) {
      void loadStatus();
      void loadOutbox();
    }
  }, [drawerOpen, loadStatus, loadOutbox]);

  if (!syncStatus || syncStatus.mode === "standalone") {
    return null;
  }

  const handleSyncNow = async () => {
    setSyncingNow(true);
    try {
      const res = await api.triggerSyncNow();
      await Promise.all([loadStatus(), loadOutbox()]);
      if (res.pulled_applied > 0 && onSyncedData) {
        await onSyncedData();
      }
      if (res.state === "offline") {
        onNotify?.(
          "warning",
          tr("Server Admin Sedang Offline", "Admin Server Is Offline"),
          tr(
            "Data lokal Anda tetap aman dan akan otomatis disinkronkan saat koneksi kembali.",
            "Your local data is safe and will automatically sync when connectivity returns."
          )
        );
      } else {
        onNotify?.(
          "success",
          tr("Sinkronisasi Selesai", "Sync Completed"),
          tr(
            `Terkirim: ${res.pushed_synced} • Diterima: ${res.pulled_applied}`,
            `Pushed: ${res.pushed_synced} • Pulled: ${res.pulled_applied}`
          )
        );
      }
    } catch (err) {
      onNotify?.(
        "error",
        tr("Gagal Sinkronisasi", "Sync Failed"),
        extractErrorMessage(err)
      );
    } finally {
      setSyncingNow(false);
    }
  };

  const handleRetry = async (eventUuid: string) => {
    setBusyUuid(eventUuid);
    try {
      await api.retryRejectedOutboxItem(eventUuid);
      await loadOutbox();
      await handleSyncNow();
    } catch (err) {
      onNotify?.("error", tr("Gagal Mencoba Ulang", "Retry Failed"), extractErrorMessage(err));
    } finally {
      setBusyUuid(null);
    }
  };

  const handleDiscard = async (eventUuid: string) => {
    setBusyUuid(eventUuid);
    try {
      await api.discardRejectedOutboxItem(eventUuid);
      await Promise.all([loadOutbox(), loadStatus()]);
      onNotify?.(
        "success",
        tr("Dihapus dari Antrean", "Removed from Queue"),
        tr("Item ditolak telah dihapus dari antrean lokal.", "Rejected item removed from local queue.")
      );
    } catch (err) {
      onNotify?.("error", tr("Gagal Menghapus", "Discard Failed"), extractErrorMessage(err));
    } finally {
      setBusyUuid(null);
    }
  };

  // Determine pill visual appearance
  const isClient = syncStatus.mode === "client";
  const isAdminServer = syncStatus.mode === "admin_server";
  const pendingCount = workerStatus.pending_count;
  const rejectedCount = workerStatus.rejected_count;

  let pillClass =
    "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100/80";
  let pillContent: React.ReactNode = null;

  if (isAdminServer) {
    if (syncStatus.server_running) {
      pillClass =
        "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100/80";
      pillContent = (
        <>
          <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" />
          <span className="hidden sm:inline">
            {tr(
              `Server Aktif • ${syncStatus.paired_devices_count} perangkat`,
              `Server Active • ${syncStatus.paired_devices_count} devices`
            )}
          </span>
          <span className="sm:hidden">{syncStatus.paired_devices_count}</span>
        </>
      );
    } else {
      pillClass =
        "bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200/70";
      pillContent = (
        <>
          <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
          <span className="hidden sm:inline">
            {tr("Server Nonaktif", "Server Offline")}
          </span>
          <Server className="w-3.5 h-3.5 sm:hidden" />
        </>
      );
    }
  } else if (isClient) {
    if (rejectedCount > 0) {
      pillClass =
        "bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100/80";
      pillContent = (
        <>
          <AlertTriangle className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
          <span className="hidden sm:inline">
            {tr(
              `${rejectedCount} transaksi ditolak`,
              `${rejectedCount} rejected`
            )}
          </span>
          <span className="sm:hidden">{rejectedCount}</span>
        </>
      );
    } else if (syncingNow || workerStatus.state === "syncing") {
      pillClass =
        "bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100/80";
      pillContent = (
        <>
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-600 shrink-0" />
          <span className="hidden sm:inline">
            {tr("Menyinkronkan...", "Syncing...")}
          </span>
        </>
      );
    } else if (workerStatus.state === "offline" || pendingCount > 0) {
      pillClass =
        "bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100/80";
      pillContent = (
        <>
          <WifiOff className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
          <span className="hidden sm:inline">
            {tr(
              `Offline • ${pendingCount} antrean lokal`,
              `Offline • ${pendingCount} queued`
            )}
          </span>
          <span className="sm:hidden">{pendingCount}</span>
        </>
      );
    } else {
      pillClass =
        "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100/80";
      pillContent = (
        <>
          <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" />
          <span className="hidden sm:inline">
            {tr("Tersinkronisasi", "Synced")}
          </span>
        </>
      );
    }
  }

  const pendingAndRejected = (outbox?.recent_items ?? []).filter(
    (item) => item.status === "pending" || item.status === "rejected"
  );

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isAdminServer && onOpenSyncSettings) {
            onOpenSyncSettings();
          } else {
            setDrawerOpen(true);
          }
        }}
        title={tr("Status Sinkronisasi & Antrean Offline", "Sync Status & Offline Queue")}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-semibold transition-all shrink-0 ${pillClass}`}
      >
        {pillContent}
      </button>

      {/* Interactive Sync & Outbox Drawer/Modal */}
      {drawerOpen && isClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-[#0F172A]/50 backdrop-blur-sm">
          <div className="bg-white w-full max-w-md h-full shadow-2xl border-l border-slate-200/80 flex flex-col">
            {/* Drawer Header */}
            <div className="px-5 py-4 bg-[#0F172A] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-bold truncate">
                  {tr("Sinkronisasi & Antrean Offline", "Sync & Offline Queue")}
                </h3>
                <p className="text-[11px] text-slate-400 font-financial truncate">
                  {syncStatus.server_url || tr("Server terhubung", "Connected server")} •{" "}
                  {syncStatus.device_prefix}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Summary & Action */}
            <div className="p-4 border-b border-slate-200/80 bg-[#F8FAFC] space-y-3 shrink-0">
              <div className="grid grid-cols-3 gap-2">
                <div className="bento-card p-2.5 text-center">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">
                    {tr("Antrean", "Pending")}
                  </p>
                  <p className="text-lg font-extrabold font-financial text-[#D97706]">
                    {outbox?.pending_count ?? pendingCount}
                  </p>
                </div>
                <div className="bento-card p-2.5 text-center">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">
                    {tr("Ditolak", "Rejected")}
                  </p>
                  <p className="text-lg font-extrabold font-financial text-[#E11D48]">
                    {outbox?.rejected_count ?? rejectedCount}
                  </p>
                </div>
                <div className="bento-card p-2.5 text-center">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">
                    {tr("Terkirim", "Synced")}
                  </p>
                  <p className="text-lg font-extrabold font-financial text-[#10B981]">
                    {outbox?.synced_count ?? 0}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  {workerStatus.last_synced_at
                    ? new Date(workerStatus.last_synced_at).toLocaleString()
                    : tr("Belum pernah sinkron di sesi ini", "Not synced in this session yet")}
                </span>
                <span className="font-financial">seq #{syncStatus.last_synced_seq}</span>
              </div>

              <button
                type="button"
                disabled={syncingNow}
                onClick={handleSyncNow}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold shadow-sm transition-all disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${syncingNow ? "animate-spin" : ""}`} />
                {syncingNow
                  ? tr("Menyinkronkan...", "Syncing...")
                  : tr("Sinkronkan Sekarang", "Sync Now")}
              </button>
            </div>

            {/* Outbox Items List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {workerStatus.state === "offline" && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2">
                  <CloudOff className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                  <span>
                    {tr(
                      "Server Admin sedang tidak terjangkau. Anda tetap dapat mencatat transaksi secara offline — data lokal tersimpan aman.",
                      "Admin Server is currently unreachable. You can continue working offline — your local data is safely queued."
                    )}
                  </span>
                </div>
              )}

              {pendingAndRejected.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <CheckCircle2 className="w-9 h-9 text-[#10B981] mx-auto" />
                  <p className="text-sm font-bold text-[#0F172A]">
                    {tr("Semua Transaksi Tersinkronisasi", "All Transactions Synced")}
                  </p>
                  <p className="text-xs text-slate-500">
                    {tr(
                      "Tidak ada antrean tertunda atau transaksi ditolak.",
                      "There are no pending or rejected items in your local queue."
                    )}
                  </p>
                </div>
              ) : (
                pendingAndRejected.map((item) => {
                  const isRejected = item.status === "rejected";
                  return (
                    <div
                      key={item.event_uuid}
                      className={`rounded-xl border p-3.5 space-y-2 ${
                        isRejected
                          ? "bg-rose-50/70 border-rose-200"
                          : "bg-amber-50/60 border-amber-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0F172A]">
                          {item.entity_type}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isRejected
                              ? "bg-rose-100 text-[#E11D48]"
                              : "bg-amber-100 text-[#D97706]"
                          }`}
                        >
                          {isRejected ? tr("Ditolak", "Rejected") : tr("Menunggu", "Pending")}
                        </span>
                      </div>

                      <p className="text-[11px] font-financial text-slate-500 truncate">
                        {item.event_uuid}
                      </p>

                      {isRejected && item.error_message && (
                        <div className="rounded-lg bg-white/90 border border-rose-200/80 px-2.5 py-2 text-[11px] text-rose-800 break-words">
                          {item.error_message}
                        </div>
                      )}

                      {isRejected && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={busyUuid === item.event_uuid}
                            onClick={() => void handleRetry(item.event_uuid)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-[#0F172A] text-white text-[11px] font-semibold hover:bg-slate-800 disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            {tr("Coba Lagi", "Retry")}
                          </button>
                          <button
                            type="button"
                            disabled={busyUuid === item.event_uuid}
                            onClick={() => void handleDiscard(item.event_uuid)}
                            className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg border border-rose-200 bg-white text-[#E11D48] text-[11px] font-semibold hover:bg-rose-50 disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            {tr("Hapus dari Antrean", "Discard")}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {onOpenSyncSettings && (
              <div className="p-3.5 border-t border-slate-200/80 bg-[#F8FAFC] shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenSyncSettings();
                  }}
                  className="w-full py-2 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0F172A]"
                >
                  {tr("Buka Pengaturan Sinkronisasi & Server", "Open Sync & Server Settings")}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
