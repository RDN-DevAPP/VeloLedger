import { useCallback, useEffect, useState } from "react";
import { Database, Download, Upload, FolderOpen, ShieldAlert, CheckCircle2 } from "lucide-react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { api, extractErrorMessage } from "../../lib/api";
import { todayIsoDate } from "../../lib/currency";
import type { DatabaseInfo } from "../../types/accounting";

interface BackupRestorePanelProps {
  onDatabaseReloaded: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function BackupRestorePanel({ onDatabaseReloaded, onNotify }: BackupRestorePanelProps) {
  const [info, setInfo] = useState<DatabaseInfo | null>(null);
  const [busy, setBusy] = useState<"backup" | "restore" | "switch" | null>(null);
  const [lastBackupMsg, setLastBackupMsg] = useState<string | null>(null);

  const loadInfo = useCallback(async () => {
    try {
      const res = await api.getDatabaseInfo();
      setInfo(res);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  const handleBackup = async () => {
    try {
      const defaultName = `VeloLedger_Backup_${todayIsoDate()}.vlb`;
      const destPath = await save({
        title: "Save VeloLedger Backup Snapshot",
        defaultPath: defaultName,
        filters: [
          { name: "VeloLedger Backup (.vlb)", extensions: ["vlb", "veloledger", "sqlite", "db"] },
        ],
      });
      if (!destPath) return;

      setBusy("backup");
      const res = await api.backupDatabase(destPath);
      setLastBackupMsg(
        `Snapshot saved (${formatBytes(res.size_bytes)}) to ${res.file_path}`
      );
      onNotify(
        "success",
        "Database Backup Complete",
        `Saved ${formatBytes(res.size_bytes)} snapshot via SQLite Online Backup API.`
      );
    } catch (err) {
      onNotify("error", "Backup Failed", extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleRestore = async () => {
    try {
      const selected = await open({
        title: "Select VeloLedger Backup File to Restore",
        multiple: false,
        filters: [
          { name: "VeloLedger Backup", extensions: ["vlb", "veloledger", "sqlite", "db"] },
        ],
      });
      if (!selected || typeof selected !== "string") return;

      const confirmed = window.confirm(
        `Restore database from:\n${selected}\n\nVeloLedger will automatically create a pre-restore safety backup of your current ledger first, validate the selected file's schema, and replace the active ledger. Continue?`
      );
      if (!confirmed) return;

      setBusy("restore");
      const res = await api.restoreDatabase(selected);
      await loadInfo();
      await onDatabaseReloaded();
      onNotify(
        "success",
        "Database Restored Successfully",
        res.safety_backup_path
          ? `Safety backup created at ${res.safety_backup_path}`
          : "Ledger reloaded from backup snapshot."
      );
    } catch (err) {
      onNotify("error", "Restore Failed", extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleSwitchCompanyFile = async () => {
    try {
      const selected = await open({
        title: "Open Existing VeloLedger Company File",
        multiple: false,
        filters: [
          { name: "VeloLedger Company Database", extensions: ["sqlite", "vlb", "veloledger", "db"] },
        ],
      });
      if (!selected || typeof selected !== "string") return;

      setBusy("switch");
      const nextInfo = await api.switchCompanyFile(selected);
      setInfo(nextInfo);
      await onDatabaseReloaded();
      onNotify("success", "Company File Switched", `Now connected to ${nextInfo.db_path}`);
    } catch (err) {
      onNotify("error", "Switch Company File Failed", extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Active Vault Info */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
              <Database className="w-5 h-5 text-[#10B981]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0F172A]">Active SQLite Company File</h3>
              <p className="text-xs font-financial text-slate-600 mt-1 break-all">
                {info?.db_path ?? "Loading database location..."}
              </p>
              {info && (
                <p className="text-[11px] text-slate-500 mt-1 font-financial">
                  File size: {formatBytes(info.size_bytes)} · Journal Mode: WAL · Atomic Online Backup Ready
                </p>
              )}
            </div>
          </div>
          <button
            onClick={handleSwitchCompanyFile}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0 disabled:opacity-50"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#D97706]" />
            {busy === "switch" ? "Switching..." : "Switch Company File"}
          </button>
        </div>

        {lastBackupMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
            <span className="truncate font-financial">{lastBackupMsg}</span>
          </div>
        )}
      </div>

      {/* Backup & Restore Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card flex flex-col justify-between">
          <div>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#10B981] flex items-center justify-center mb-3">
              <Download className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-[#0F172A]">Create Safe Online Backup</h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Exports a consistent, uncorrupted <span className="font-financial">.vlb</span>{" "}
              snapshot using SQLite&apos;s native online backup API — even while transactions are
              active. Store backups on an external drive or cloud folder.
            </p>
          </div>
          <button
            onClick={handleBackup}
            disabled={busy !== null}
            className="mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold transition-all disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {busy === "backup" ? "Creating Snapshot..." : "Backup Database (.vlb)"}
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card flex flex-col justify-between">
          <div>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-[#D97706] flex items-center justify-center mb-3">
              <Upload className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-[#0F172A]">Restore From Backup Snapshot</h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Validates the selected SQLite database schema, automatically writes a timestamped
              pre-restore safety backup of your current ledger, and restores cleanly in-place.
            </p>
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50/70 border border-amber-200/80 px-3 py-2 text-[11px] text-amber-800">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#D97706]" />
              <span>Admin-only action. All open screens will refresh automatically after restore.</span>
            </div>
          </div>
          <button
            onClick={handleRestore}
            disabled={busy !== null}
            className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold transition-all disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            {busy === "restore" ? "Validating & Restoring..." : "Restore Backup (.vlb)"}
          </button>
        </div>
      </div>
    </div>
  );
}
