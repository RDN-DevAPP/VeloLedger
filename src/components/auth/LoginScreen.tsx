import { useState } from "react";
import { Lock, User as UserIcon, KeyRound, ArrowRight, AlertCircle, Link2 } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { LanguageToggle, useI18n } from "../../lib/i18n";
import { PairingModal } from "../PairingModal";
import type { User } from "../../types/accounting";

interface LoginScreenProps {
  companyName?: string | null;
  onAuthenticated: (user: User) => void;
  onPaired?: () => Promise<void> | void;
}

export function LoginScreen({ companyName, onAuthenticated, onPaired }: LoginScreenProps) {
  const { t, tr } = useI18n();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pairingOpen, setPairingOpen] = useState(false);

  const [pendingUser, setPendingUser] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await api.loginUser({ username: username.trim(), password });
      if (user.must_change_password) {
        setPendingUser(user);
      } else {
        onAuthenticated(user);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 6) {
      setError(
        tr(
          "Kata sandi baru minimal harus 6 karakter.",
          "New password must be at least 6 characters."
        )
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(
        tr("Konfirmasi kata sandi tidak cocok.", "Password confirmation does not match.")
      );
      return;
    }
    setSubmitting(true);
    try {
      const updated = await api.changeOwnPassword({
        current_password: password,
        new_password: newPassword,
      });
      onAuthenticated(updated);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090E1A] flex items-center justify-center p-4 sm:p-6 safe-pt safe-pb relative overflow-hidden">
      <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-[#10B981]/10 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-[#D97706]/10 blur-3xl pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden">
          {/* Header */}
          <div className="bg-[#0F172A] px-7 py-6 text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-sm shrink-0">
                <img
                  src="/veloledger-logo.png"
                  alt="VeloLedger"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold tracking-tight">VeloLedger</h1>
                <p className="text-xs text-slate-400 truncate">
                  {companyName ? companyName : t("login.tagline")}
                </p>
              </div>
            </div>
            <LanguageToggle compact darkSurface />
          </div>

          {/* Form Body */}
          <div className="p-7">
            {!pendingUser ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">{t("login.title")}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">{t("login.subtitle")}</p>
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t("login.username")}
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                      autoFocus
                      required
                      placeholder={t("login.usernamePlaceholder")}
                      className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 focus:border-[#10B981]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t("login.password")}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      required
                      placeholder={t("login.passwordPlaceholder")}
                      className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 focus:border-[#10B981]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-sm font-semibold shadow-sm transition-all disabled:opacity-50"
                >
                  {submitting ? t("login.submitting") : t("login.submit")}
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="pt-2 border-t border-slate-100 text-center">
                  <button
                    type="button"
                    onClick={() => setPairingOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#10B981] transition-colors"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    {tr("Hubungkan ke Server Admin", "Connect to Admin Server")}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleChangePassword} className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-3 text-xs text-amber-800">
                  <KeyRound className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
                  <div>
                    <p className="font-bold">{t("login.securityRec")}</p>
                    <p className="mt-0.5">{t("login.securityDesc")}</p>
                  </div>
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t("login.newPassword")}
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoFocus
                    required
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 focus:border-[#10B981]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t("login.confirmPassword")}
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 focus:border-[#10B981]"
                  />
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onAuthenticated(pendingUser)}
                    className="flex-1 py-2.5 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    {t("login.remindLater")}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold shadow-sm disabled:opacity-50"
                  >
                    {submitting ? t("login.updating") : t("login.updateContinue")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
        <p className="text-center text-[11px] text-slate-400/90 mt-5 tracking-wide">
          © 2026 RDN-devApp. All rights reserved.
        </p>
      </div>

      <PairingModal
        open={pairingOpen}
        onClose={() => setPairingOpen(false)}
        onPaired={async () => {
          if (onPaired) {
            await onPaired();
          }
        }}
      />
    </div>
  );
}
