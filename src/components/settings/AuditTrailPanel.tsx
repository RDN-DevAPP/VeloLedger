import { useCallback, useEffect, useState } from "react";
import { ScrollText, Search, RefreshCw } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { useI18n } from "../../lib/i18n";
import type { AuditLogEntry } from "../../types/accounting";

interface AuditTrailPanelProps {
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function AuditTrailPanel({ onNotify }: AuditTrailPanelProps) {
  const { tr } = useI18n();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.listAuditLogs({
        search: search.trim() || null,
        action: actionFilter || null,
        limit: 250,
      });
      setLogs(data);
    } catch (err) {
      onNotify("error", tr("Gagal memuat jejak audit", "Could not load audit trail"), extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, actionFilter, onNotify, tr]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          <ScrollText className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#0F172A]">
              {tr("Jejak Audit Keamanan & Akuntansi", "Security & Accounting Audit Trail")}
            </h3>
            <p className="text-xs text-slate-500">
              {tr(
                "Catatan permanen login, posting, pembatalan, cadangan, pemulihan, dan tutup buku.",
                "Immutable log of logins, postings, voids, backups, restores, and fiscal closings."
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-none min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={tr("Cari pengguna, ref, rincian...", "Search user, ref, details...")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 w-full sm:w-48"
            />
          </div>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200"
          >
            <option value="">{tr("Semua Aksi", "All Actions")}</option>
            <option value="USER_LOGIN">USER_LOGIN</option>
            <option value="CREATE_JOURNAL">CREATE_JOURNAL</option>
            <option value="VOID_JOURNAL">VOID_JOURNAL</option>
            <option value="CREATE_SALE">CREATE_SALE</option>
            <option value="CREATE_PURCHASE">CREATE_PURCHASE</option>
            <option value="BACKUP_DATABASE">BACKUP_DATABASE</option>
            <option value="RESTORE_BACKUP">RESTORE_BACKUP</option>
            <option value="SET_LOCK_DATE">SET_LOCK_DATE</option>
            <option value="CLOSE_FISCAL_YEAR">CLOSE_FISCAL_YEAR</option>
            <option value="CREATE_USER">CREATE_USER</option>
          </select>
          <button
            onClick={loadLogs}
            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 shrink-0"
            title={tr("Muat Ulang", "Refresh")}
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[540px]">
        <table className="w-full min-w-[540px] text-xs">
          <thead className="sticky top-0 bg-slate-50 z-10">
            <tr className="text-slate-500 border-b border-slate-200">
              <th className="text-left px-4 py-2.5 font-semibold">{tr("Waktu (UTC)", "Timestamp (UTC)")}</th>
              <th className="text-left px-4 py-2.5 font-semibold">{tr("Pengguna", "User")}</th>
              <th className="text-left px-4 py-2.5 font-semibold">{tr("Aksi", "Action")}</th>
              <th className="text-left px-4 py-2.5 font-semibold">{tr("Entitas", "Entity")}</th>
              <th className="text-left px-4 py-2.5 font-semibold">{tr("Ringkasan Rincian", "Summary Details")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  {tr("Memuat log audit...", "Loading audit logs...")}
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  {tr("Tidak ada catatan jejak audit yang cocok.", "No audit trail records match your filter.")}
                </td>
              </tr>
            ) : (
              logs.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-2.5 font-financial text-slate-500 whitespace-nowrap">
                    {entry.created_at.slice(0, 19).replace("T", " ")}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-[#0F172A] whitespace-nowrap">
                    {entry.username ?? "system"}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className="font-financial text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                      {entry.action}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-financial text-slate-700 whitespace-nowrap">
                    {entry.entity_type} {entry.entity_id ? `#${entry.entity_id}` : ""}
                  </td>
                  <td className="px-4 py-2.5 font-financial text-[11px] text-slate-500 max-w-md truncate">
                    {entry.details}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
