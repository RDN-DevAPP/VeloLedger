import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { CurrencyInput } from "../common/CurrencyInput";
import { CARD_TYPES, type Card, type CardType } from "../../types/accounting";

interface CardModalProps {
  isOpen: boolean;
  editingCard: Card | null;
  defaultType?: CardType;
  currencyCode: string;
  onClose: () => void;
  onSaved: (card: Card, isNew: boolean) => void;
}

export function CardModal({
  isOpen,
  editingCard,
  defaultType = "Customer",
  currencyCode,
  onClose,
  onSaved,
}: CardModalProps) {
  const [cardCode, setCardCode] = useState("");
  const [cardType, setCardType] = useState<CardType>(defaultType);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [npwp, setNpwp] = useState("");
  const [creditLimit, setCreditLimit] = useState(0);
  const [paymentTermsDays, setPaymentTermsDays] = useState(30);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingCard) {
      setCardCode(editingCard.card_code);
      setCardType(editingCard.card_type);
      setName(editingCard.name);
      setPhone(editingCard.phone);
      setEmail(editingCard.email);
      setAddress(editingCard.address);
      setNpwp(editingCard.npwp);
      setCreditLimit(editingCard.credit_limit);
      setPaymentTermsDays(editingCard.payment_terms_days);
      setIsActive(editingCard.is_active);
    } else {
      setCardType(defaultType);
      setName("");
      setPhone("");
      setEmail("");
      setAddress("");
      setNpwp("");
      setCreditLimit(0);
      setPaymentTermsDays(30);
      setIsActive(true);
      api
        .getNextCardCode(defaultType)
        .then((nextCode) => setCardCode(nextCode))
        .catch(() => setCardCode(""));
    }
  }, [isOpen, editingCard, defaultType]);

  const handleTypeChange = (nextType: CardType) => {
    setCardType(nextType);
    if (!editingCard) {
      api
        .getNextCardCode(nextType)
        .then((nextCode) => setCardCode(nextCode))
        .catch(() => {});
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Contact name is required.");
      return;
    }

    setSaving(true);
    try {
      if (editingCard) {
        const updated = await api.updateCard({
          id: editingCard.id,
          card_code: cardCode.trim().toUpperCase(),
          card_type: cardType,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
          npwp: npwp.trim(),
          credit_limit: creditLimit,
          payment_terms_days: paymentTermsDays,
          is_active: isActive,
        });
        onSaved(updated, false);
      } else {
        const created = await api.createCard({
          card_code: cardCode.trim().toUpperCase(),
          card_type: cardType,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
          npwp: npwp.trim(),
          credit_limit: creditLimit,
          payment_terms_days: paymentTermsDays,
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

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-elevated overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#0F172A]">
              {editingCard ? "Edit Contact Card" : "New Contact Card"}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {editingCard
                ? `${editingCard.card_code} — ${editingCard.name}`
                : "Register a Customer, Supplier, Employee, or Personal contact"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
            {error && (
              <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Card Type
                </label>
                <select
                  value={cardType}
                  onChange={(e) => handleTypeChange(e.target.value as CardType)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#10B981]"
                >
                  {CARD_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Card Code <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={cardCode}
                  onChange={(e) => setCardCode(e.target.value.toUpperCase())}
                  placeholder="CUST-001"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial font-bold text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name / Company Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. PT Karya Digital Indonesia"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                autoFocus
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+62 21 ..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="billing@partner.co.id"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                NPWP (Tax ID)
              </label>
              <input
                type="text"
                value={npwp}
                onChange={(e) => setNpwp(e.target.value)}
                placeholder="01.234.567.8-012.000"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-[#0F172A] focus:outline-none focus:border-[#10B981]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Address</label>
              <textarea
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street address, city, postal code"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981] resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Credit Limit
                </label>
                <CurrencyInput
                  valueMinor={creditLimit}
                  currencyCode={currencyCode}
                  onChangeMinor={(v) => setCreditLimit(Math.max(0, v))}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Payment Terms (Days)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={365}
                  value={paymentTermsDays}
                  onChange={(e) =>
                    setPaymentTermsDays(Math.max(0, Number.parseInt(e.target.value, 10) || 0))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-financial text-right text-[#0F172A] focus:outline-none focus:border-[#10B981]"
                />
              </div>
            </div>

            {editingCard && (
              <label className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-slate-200 cursor-pointer">
                <div>
                  <span className="text-xs font-semibold text-[#0F172A] block">Card Active</span>
                  <span className="text-[11px] text-slate-500">
                    Inactive cards are hidden from new transaction selectors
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

          <div className="px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-60 shadow-sm"
            >
              {saving ? "Saving..." : editingCard ? "Save Changes" : "Create Card"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
