import { useCallback, useEffect, useState } from "react";
import { Database, Download, Upload, FolderOpen, ShieldAlert, CheckCircle2, Smartphone, RotateCcw } from "lucide-react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { api, extractErrorMessage } from "../../lib/api";
import { todayIsoDate } from "../../lib/currency";
import { useI18n } from "../../lib/i18n";
import type { DatabaseInfo, LocalBackupFile, PlatformStorageInfo } from "../../types/accounting";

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
  const { tr } = useI18n();
  const [info, setInfo] = useState<DatabaseInfo | null>(null);
  const [storageInfo, setStorageInfo] = useState<PlatformStorageInfo | null>(null);
  const [localBackups, setLocalBackups] = useState<LocalBackupFile[]>([]);
  const [busy, setBusy] = useState<"backup" | "vault" | "restore" | "switch" | null>(null);
  const [lastBackupMsg, setLastBackupMsg] = useState<string | null>(null);

  const loadInfo = useCallback(async () => {
    try {
      const [dbInfo, platInfo, backups] = await Promise.all([
        api.getDatabaseInfo(),
        api.getPlatformStorageInfo().catch(() => null),
        api.listLocalBackups().catch(() => [] as LocalBackupFile[]),
      ]);
      setInfo(dbInfo);
      setStorageInfo(platInfo);
      setLocalBackups(backups);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  const handleQuickVaultBackup = async () => {
    try {
      setBusy("vault");
      const res = await api.backupDatabase(null);
      await loadInfo();
      setLastBackupMsg(
        tr(
          `Snapshot brankas tersimpan (${formatBytes(res.size_bytes)}) di ${res.file_path}`,
          `Vault snapshot saved (${formatBytes(res.size_bytes)}) to ${res.file_path}`
        )
      );
      onNotify(
        "success",
        tr("Cadangan Tersimpan di Brankas", "Backup Saved to App Vault"),
        tr(
          `Snapshot ${formatBytes(res.size_bytes)} tersimpan aman di penyimpanan aplikasi.`,
          `Saved ${formatBytes(res.size_bytes)} snapshot inside sandboxed app storage.`
        )
      );
    } catch (err) {
      onNotify("error", tr("Cadangan Brankas Gagal", "Vault Backup Failed"), extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleBackup = async () => {
    if (storageInfo?.is_mobile) {
      await handleQuickVaultBackup();
      return;
    }
    try {
      const defaultName = `VeloLedger_Backup_${todayIsoDate()}.vlb`;
      const destPath = await save({
        title: tr("Simpan Snapshot Cadangan VeloLedger", "Save VeloLedger Backup Snapshot"),
        defaultPath: defaultName,
        filters: [
          { name: "VeloLedger Backup (.vlb)", extensions: ["vlb", "veloledger", "sqlite", "db"] },
        ],
      });
      if (!destPath) return;

      setBusy("backup");
      const res = await api.backupDatabase(
        destPath.toLowerCase().startsWith("content://") ? null : destPath
      );
      await loadInfo();
      setLastBackupMsg(
        tr(
          `Snapshot tersimpan (${formatBytes(res.size_bytes)}) di ${res.file_path}`,
          `Snapshot saved (${formatBytes(res.size_bytes)}) to ${res.file_path}`
        )
      );
      onNotify(
        "success",
        tr("Cadangan Database Selesai", "Database Backup Complete"),
        tr(
          `Snapshot ${formatBytes(res.size_bytes)} tersimpan melalui SQLite Online Backup API.`,
          `Saved ${formatBytes(res.size_bytes)} snapshot via SQLite Online Backup API.`
        )
      );
    } catch (err) {
      onNotify("error", tr("Cadangan Gagal", "Backup Failed"), extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const restoreFromPath = async (selectedPath: string) => {
    const confirmed = window.confirm(
      tr(
        `Pulihkan database dari:\n${selectedPath}\n\nVeloLedger akan otomatis membuat cadangan pengaman dari buku besar saat ini, memvalidasi skema file pilihan, lalu mengganti database aktif. Lanjutkan?`,
        `Restore database from:\n${selectedPath}\n\nVeloLedger will automatically create a pre-restore safety backup of your current ledger first, validate the selected file's schema, and replace the active ledger. Continue?`
      )
    );
    if (!confirmed) return;

    setBusy("restore");
    try {
      const res = await api.restoreDatabase(selectedPath);
      await loadInfo();
      await onDatabaseReloaded();
      onNotify(
        "success",
        tr("Database Berhasil Dipulihkan", "Database Restored Successfully"),
        res.safety_backup_path
          ? tr(
              `Cadangan pengaman dibuat di ${res.safety_backup_path}`,
              `Safety backup created at ${res.safety_backup_path}`
            )
          : tr("Buku besar dimuat ulang dari snapshot.", "Ledger reloaded from backup snapshot.")
      );
    } catch (err) {
      onNotify("error", tr("Pemulihan Gagal", "Restore Failed"), extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleRestore = async () => {
    try {
      const selected = await open({
        title: tr("Pilih File Cadangan VeloLedger", "Select VeloLedger Backup File to Restore"),
        multiple: false,
        filters: [
          { name: "VeloLedger Backup", extensions: ["vlb", "veloledger", "sqlite", "db"] },
        ],
      });
      if (!selected || typeof selected !== "string") return;
      await restoreFromPath(selected);
    } catch (err) {
      onNotify("error", tr("Pemulihan Gagal", "Restore Failed"), extractErrorMessage(err));
    }
  };

  const handleSwitchCompanyFile = async () => {
    try {
      const selected = await open({
        title: tr("Buka File Perusahaan VeloLedger", "Open Existing VeloLedger Company File"),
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
      onNotify(
        "success",
        tr("File Perusahaan Diganti", "Company File Switched"),
        tr(`Sekarang terhubung ke ${nextInfo.db_path}`, `Now connected to ${nextInfo.db_path}`)
      );
    } catch (err) {
      onNotify("error", tr("Gagal Mengganti File", "Switch Company File Failed"), extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Active Vault Info */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
              <Database className="w-5 h-5 text-[#10B981]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0F172A]">
                {tr("File Perusahaan SQLite Aktif", "Active SQLite Company File")}
              </h3>
              <p className="text-xs font-financial text-slate-600 mt-1 break-all">
                {info?.db_path ?? tr("Memuat lokasi database...", "Loading database location...")}
              </p>
              {info && (
                <p className="text-[11px] text-slate-500 mt-1 font-financial">
                  {tr("Ukuran file", "File size")}: {formatBytes(info.size_bytes)} · WAL · {tr("Cadangan Atomik Siap", "Atomic Online Backup Ready")}
                </p>
              )}
            </div>
          </div>
          <button
            onClick={handleSwitchCompanyFile}
            disabled={busy !== null}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0 disabled:opacity-50 w-full sm:w-auto"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#D97706]" />
            {busy === "switch" ? tr("Mengganti...", "Switching...") : tr("Ganti File Perusahaan", "Switch Company File")}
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
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card flex flex-col justify-between">
          <div>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#10B981] flex items-center justify-center mb-3">
              <Download className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              {tr("Buat Cadangan Online Aman", "Create Safe Online Backup")}
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {tr(
                "Mengekspor snapshot .vlb konsisten menggunakan API cadangan online SQLite — aman dilakukan bahkan saat transaksi sedang aktif.",
                "Exports a consistent, uncorrupted .vlb snapshot using SQLite's native online backup API — even while transactions are active."
              )}
            </p>
          </div>
          <button
            onClick={handleBackup}
            disabled={busy !== null}
            className="mt-5 w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold transition-all disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {busy === "backup" ? tr("Membuat Snapshot...", "Creating Snapshot...") : tr("Cadangkan Database (.vlb)", "Backup Database (.vlb)")}
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card flex flex-col justify-between">
          <div>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-[#D97706] flex items-center justify-center mb-3">
              <Upload className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              {tr("Pulihkan dari Snapshot Cadangan", "Restore From Backup Snapshot")}
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {tr(
                "Memvalidasi skema database SQLite, membuat cadangan pengaman otomatis dari buku besar aktif, lalu memulihkan data secara bersih.",
                "Validates the selected SQLite database schema, automatically writes a timestamped pre-restore safety backup, and restores cleanly."
              )}
            </p>
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50/70 border border-amber-200/80 px-3 py-2 text-[11px] text-amber-800">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#D97706]" />
              <span>{tr("Khusus Admin. Semua halaman akan diperbarui otomatis setelah pemulihan.", "Admin-only action. All open screens will refresh automatically after restore.")}</span>
            </div>
          </div>
          <button
            onClick={handleRestore}
            disabled={busy !== null}
            className="mt-4 w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold transition-all disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            {busy === "restore" ? tr("Memvalidasi & Memulihkan...", "Validating & Restoring...") : tr("Pulihkan Cadangan (.vlb)", "Restore Backup (.vlb)")}
          </button>
        </div>
      </div>

      {/* Sandboxed Local Backup Vault (Mobile & Desktop) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#0F172A] flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4 text-[#10B981]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0F172A]">
                {tr("Brankas Cadangan Dalam Aplikasi (Aman Sandbox)", "In-App Backup Vault (Sandbox-Safe)")}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 break-all">
                {tr(
                  "Bekerja langsung di Android, iOS & Desktop tanpa batasan pemilihan file eksternal.",
                  "Works natively on Android, iOS & Desktop without external picker limits."
                )}
                {storageInfo?.backup_dir ? ` Path: ${storageInfo.backup_dir}` : ""}
              </p>
            </div>
          </div>
          <button
            onClick={handleQuickVaultBackup}
            disabled={busy !== null}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold shrink-0 disabled:opacity-50 w-full sm:w-auto"
          >
            <Download className="w-4 h-4" />
            {busy === "vault" ? tr("Menyimpan...", "Saving...") : tr("Snapshot Cepat", "Quick Snapshot")}
          </button>
        </div>

        {localBackups.length === 0 ? (
          <p className="text-xs text-slate-400 bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-4 text-center">
            {tr(
              "Belum ada snapshot tersimpan di brankas aplikasi. Ketuk \"Snapshot Cepat\" untuk membuat satu.",
              "No snapshots stored in the in-app vault yet. Tap \"Quick Snapshot\" to create one."
            )}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
            {localBackups.slice(0, 8).map((b) => (
              <div
                key={b.file_path}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 bg-white hover:bg-[#F8FAFC]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-financial font-bold text-[#0F172A] truncate">
                    {b.file_name}
                  </p>
                  <p className="text-[11px] font-financial text-slate-500">
                    {formatBytes(b.size_bytes)} · {b.modified_at ? b.modified_at.slice(0, 19).replace("T", " ") : tr("Tanggal tidak diketahui", "Unknown date")}
                  </p>
                </div>
                <button
                  onClick={() => restoreFromPath(b.file_path)}
                  disabled={busy !== null}
                  className="min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-amber-50 hover:border-amber-200 disabled:opacity-50 shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#D97706]" />
                  {tr("Pulihkan", "Restore")}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
