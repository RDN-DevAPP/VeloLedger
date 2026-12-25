import { useCallback, useEffect, useState } from "react";
import { UserPlus, Shield, Edit2, Check, X } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { roleBadgeClasses } from "../../lib/rbac";
import { useI18n } from "../../lib/i18n";
import type { User, UserRole } from "../../types/accounting";

interface UsersPanelProps {
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

const ROLES: UserRole[] = ["Admin", "Accountant", "Cashier", "Viewer"];

export function UsersPanel({ onNotify }: UsersPanelProps) {
  const { tr } = useI18n();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("Accountant");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editRole, setEditRole] = useState<UserRole>("Accountant");
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listUsers();
      setUsers(list);
    } catch (err) {
      onNotify("error", tr("Gagal memuat pengguna", "Failed to load users"), extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [onNotify, tr]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const created = await api.createUser({
        username: username.trim(),
        full_name: fullName.trim(),
        password,
        role,
        is_active: true,
      });
      setUsername("");
      setFullName("");
      setPassword("");
      setRole("Accountant");
      await loadUsers();
      onNotify("success", tr("Pengguna Ditambahkan", "User Created"), `${created.username} (${created.role})`);
    } catch (err) {
      onNotify("error", tr("Gagal membuat pengguna", "Could not create user"), extractErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (u: User) => {
    setEditingId(u.id);
    setEditFullName(u.full_name);
    setEditRole(u.role);
    setEditActive(u.is_active);
    setEditPassword("");
  };

  const handleSaveEdit = async () => {
    if (editingId === null) return;
    try {
      await api.updateUser({
        id: editingId,
        full_name: editFullName.trim(),
        role: editRole,
        is_active: editActive,
        new_password: editPassword.trim() ? editPassword : null,
      });
      setEditingId(null);
      await loadUsers();
      onNotify("success", tr("Pengguna Diperbarui", "User Updated"), tr("Peran dan pengaturan akun tersimpan.", "Role and account settings saved."));
    } catch (err) {
      onNotify("error", tr("Pembaruan gagal", "Update failed"), extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      {/* Add User Form */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card">
        <div className="flex items-center gap-2 mb-4">
          <UserPlus className="w-4 h-4 text-[#10B981]" />
          <h3 className="text-sm font-bold text-[#0F172A]">
            {tr("Buat Akun Pengguna Lokal", "Create Local User Account")}
          </h3>
        </div>
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            placeholder={tr("Username (mis. budi_acc)", "Username (e.g. budi_acc)")}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            className="px-3 py-2 text-xs rounded-lg border border-slate-200"
          />
          <input
            type="text"
            placeholder={tr("Nama Lengkap", "Full Name")}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            className="px-3 py-2 text-xs rounded-lg border border-slate-200"
          />
          <input
            type="password"
            placeholder={tr("Kata Sandi Awal", "Initial Password")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={4}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={creating}
            className="px-4 py-2 rounded-lg bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold transition-all disabled:opacity-50"
          >
            {creating ? tr("Membuat...", "Creating...") : tr("Tambah Pengguna", "Add User")}
          </button>
        </form>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 mt-4 text-[11px] text-slate-500">
          <div><strong className="text-slate-700">Admin:</strong> {tr("Akses penuh, pengguna, cadangan, tutup buku", "Full access, users, backup, closing")}</div>
          <div><strong className="text-slate-700">Accountant:</strong> {tr("Jurnal, bank, penjualan, laporan", "Ledger, banking, sales, reports")}</div>
          <div><strong className="text-slate-700">Cashier:</strong> {tr("Penjualan, pembelian, stok, kontak", "Sales, purchases, inventory, cards")}</div>
          <div><strong className="text-slate-700">Viewer:</strong> {tr("Hanya-baca laporan & daftar", "Read-only reports & lists")}</div>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#0F172A]" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              {tr("Pengguna Terdaftar", "Registered Users")} ({users.length})
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <th className="text-left px-4 py-2.5 font-semibold">Username</th>
                <th className="text-left px-4 py-2.5 font-semibold">{tr("Nama Lengkap", "Full Name")}</th>
                <th className="text-left px-4 py-2.5 font-semibold">{tr("Peran", "Role")}</th>
                <th className="text-left px-4 py-2.5 font-semibold">Status</th>
                <th className="text-left px-4 py-2.5 font-semibold">{tr("Login Terakhir", "Last Login")}</th>
                <th className="text-right px-4 py-2.5 font-semibold">{tr("Aksi", "Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    {tr("Memuat pengguna...", "Loading users...")}
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isEdit = editingId === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-financial font-semibold text-[#0F172A]">
                        {u.username}
                      </td>
                      <td className="px-4 py-3">
                        {isEdit ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editFullName}
                              onChange={(e) => setEditFullName(e.target.value)}
                              className="w-full px-2 py-1 text-xs rounded border border-slate-300"
                            />
                            <input
                              type="password"
                              placeholder="Reset password (optional)"
                              value={editPassword}
                              onChange={(e) => setEditPassword(e.target.value)}
                              className="w-full px-2 py-1 text-xs rounded border border-slate-300"
                            />
                          </div>
                        ) : (
                          <span className="text-slate-700 font-medium">{u.full_name}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEdit ? (
                          <select
                            value={editRole}
                            onChange={(e) => setEditRole(e.target.value as UserRole)}
                            className="px-2 py-1 text-xs rounded border border-slate-300"
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${roleBadgeClasses(
                              u.role
                            )}`}
                          >
                            {u.role}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEdit ? (
                          <label className="inline-flex items-center gap-1.5 text-xs">
                            <input
                              type="checkbox"
                              checked={editActive}
                              onChange={(e) => setEditActive(e.target.checked)}
                            />
                            Active
                          </label>
                        ) : (
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              u.is_active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {u.is_active ? "Active" : "Inactive"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-financial text-slate-500">
                        {u.last_login_at ? u.last_login_at.slice(0, 16).replace("T", " ") : "Never"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isEdit ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={handleSaveEdit}
                              className="p-1.5 rounded-lg bg-[#10B981] text-white hover:bg-[#059669]"
                              title="Save"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => startEdit(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:text-[#0F172A] hover:bg-slate-50"
                          >
                            <Edit2 className="w-3 h-3" />
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
