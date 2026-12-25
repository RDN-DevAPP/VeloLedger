import { useEffect, useMemo, useState } from "react";
import { X, Lock } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { CurrencyInput } from "../common/CurrencyInput";
import {
  CLASSIFICATIONS,
  type Account,
  type AccountClassification,
  type AccountType,
} from "../../types/accounting";

interface AccountModalProps {
  isOpen: boolean;
  editingAccount: Account | null;
  accounts: Account[];
  currencyCode: string;
  defaultClassification?: AccountClassification;
  onClose: () => void;
  onSaved: (account: Account, isNew: boolean) => void;
}

export function AccountModal({
  isOpen,
  editingAccount,
  accounts,
  currencyCode,
  defaultClassification = "Asset",
  onClose,
  onSaved,
}: AccountModalProps) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("Detail");
  const [classification, setClassification] = useState<AccountClassification>(defaultClassification);
  const [subType, setSubType] = useState("Bank");
  const [parentId, setParentId] = useState<number | null>(null);
  const [openingBalance, setOpeningBalance] = useState<number>(0);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingAccount) {
      setCode(editingAccount.code);
      setName(editingAccount.name);
      setAccountType(editingAccount.account_type);
      setClassification(editingAccount.classification);
      setSubType(editingAccount.sub_type || "OtherCurrentAsset");
      setParentId(editingAccount.parent_id);
      setOpeningBalance(editingAccount.opening_balance);
      setIsActive(editingAccount.is_active);
    } else {
      const clsMeta =
        CLASSIFICATIONS.find((c) => c.key === defaultClassification) ?? CLASSIFICATIONS[0];
      const defaultParent = accounts.find(
        (a) => a.classification === clsMeta.key && a.account_type === "Header" && a.parent_id === null
      );
      setCode(`${clsMeta.prefix}-`);
      setName("");
      setAccountType("Detail");
      setClassification(clsMeta.key);
      setSubType(clsMeta.subTypes[0] ?? clsMeta.key);
      setParentId(defaultParent ? defaultParent.id : null);
      setOpeningBalance(0);
      setIsActive(true);
    }
  }, [isOpen, editingAccount, defaultClassification, accounts]);

  const currentClassMeta = useMemo(
    () => CLASSIFICATIONS.find((c) => c.key === classification) ?? CLASSIFICATIONS[0],
    [classification]
  );

  const availableParents = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.account_type === "Header" &&
          a.classification === classification &&
          a.id !== editingAccount?.id
      ),
    [accounts, classification, editingAccount]
  );

  const handleClassificationChange = (nextClass: AccountClassification) => {
    setClassification(nextClass);
    const meta = CLASSIFICATIONS.find((c) => c.key === nextClass) ?? CLASSIFICATIONS[0];
    setSubType(meta.subTypes[0] ?? nextClass);
    const rootHeader = accounts.find(
      (a) => a.classification === nextClass && a.account_type === "Header" && a.parent_id === null
    );
    setParentId(rootHeader ? rootHeader.id : null);
    if (!editingAccount && (/^\d-$/.test(code) || code.trim() === "")) {
      setCode(`${meta.prefix}-`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!code.trim() || !name.trim()) {
      setError("Account code and account name are required.");
      return;
    }

    setSaving(true);
    try {
      if (editingAccount) {
        const updated = await api.updateAccount({
          id: editingAccount.id,
          code: code.trim(),
          name: name.trim(),
          account_type: accountType,
          classification,
          sub_type: accountType === "Header" ? "Header" : subType,
          parent_id: parentId,
          is_active: isActive,
        });
        onSaved(updated, false);
      } else {
        const created = await api.createAccount({
          code: code.trim(),
          name: name.trim(),
          account_type: accountType,
          classification,
          sub_type: accountType === "Header" ? "Header" : subType,
          parent_id: parentId,
          opening_balance: accountType === "Header" ? 0 : openingBalance,
          is_active: isActive,
        });
        onSaved(created, true);
      }
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const isLocked = editingAccount?.is_locked ?? false;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-elevated overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#0F172A]">
              {editingAccount ? "Edit Account" : "New Account"}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {editingAccount
                ? `Updating ${editingAccount.code} — ${editingAccount.name}`
                : "Add a Header or Detail account to your Chart of Accounts"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="p-6 space-y-4">
            {isLocked && (
              <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-[#B45309]">
                <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  This is a locked system account. You may rename it or adjust its code/parent, but
                  its type, classification, and active status are protected.
                </span>
              </div>
            )}

            {error && (
              <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {error}
              </div>
            )}

            {/* Account Type Toggle */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Account Type
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(["Detail", "Header"] as AccountType[]).map((t) => {
                  const selected = accountType === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      disabled={isLocked}
                      onClick={() => setAccountType(t)}
                      className={`px-3.5 py-2 rounded-lg border text-left transition-all ${
                        selected
                          ? "border-[#10B981] bg-emerald-50/70 text-[#0F172A] ring-2 ring-[#10B981]/15"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                      } disabled:opacity-60`}
                    >
                      <span className="text-xs font-bold block">{t} Account</span>
                      <span className="text-[11px] text-slate-500">
                        {t === "Detail"
                          ? "Postable transaction account"
                          : "Grouping subtotal header"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Classification & Sub-Type */}
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Classification
                </label>
                <select
                  disabled={isLocked}
                  value={classification}
                  onChange={(e) =>
                    handleClassificationChange(e.target.value as AccountClassification)
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white disabled:bg-slate-50 focus:outline-none focus:border-[#10B981]"
                >
                  {CLASSIFICATIONS.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.prefix}-xxxx · {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Sub-Type
                </label>
                {accountType === "Header" ? (
                  <input
                    type="text"
                    disabled
                    value="Header"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-400 bg-slate-50"
                  />
                ) : (
                  <select
                    value={subType}
                    onChange={(e) => setSubType(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
                  >
                    {currentClassMeta.subTypes.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Code & Name */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Account Code <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="1-1150"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial font-semibold text-[#0F172A] focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/15"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Account Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Bank BNI Operasional"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/15"
                />
              </div>
            </div>

            {/* Parent Header */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Parent Header Account
              </label>
              <select
                value={parentId ?? ""}
                onChange={(e) =>
                  setParentId(e.target.value ? Number.parseInt(e.target.value, 10) : null)
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
              >
                <option value="">None (Top-Level)</option>
                {availableParents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Opening Balance (only when creating Detail; edits go through Opening Balances screen for balancing) */}
            {!editingAccount && accountType === "Detail" && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Initial Opening Balance (optional)
                </label>
                <CurrencyInput
                  valueMinor={openingBalance}
                  currencyCode={currencyCode}
                  onChangeMinor={setOpeningBalance}
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Recommended: leave at Rp 0,00 and enter balanced opening entries via the Account
                  Opening Balances screen.
                </p>
              </div>
            )}

            {/* Active toggle */}
            {editingAccount && !isLocked && (
              <label className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-slate-200 cursor-pointer">
                <div>
                  <span className="text-xs font-semibold text-[#0F172A] block">Account Active</span>
                  <span className="text-[11px] text-slate-500">
                    Inactive accounts are hidden from transaction pickers
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 accent-[#10B981] rounded"
                />
              </label>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-60 transition-colors shadow-sm"
            >
              {saving ? "Saving..." : editingAccount ? "Save Changes" : "Create Account"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
