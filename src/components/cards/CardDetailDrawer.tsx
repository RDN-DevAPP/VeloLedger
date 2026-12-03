import { useEffect, useState } from "react";
import { X, Phone, Mail, MapPin, FileText, CreditCard, Clock, Pencil } from "lucide-react";
import { api } from "../../lib/api";
import { formatMoney } from "../../lib/currency";
import type { Card, CardTransactionSummary } from "../../types/accounting";

interface CardDetailDrawerProps {
  card: Card | null;
  currencyCode: string;
  onClose: () => void;
  onEdit: (card: Card) => void;
}

export function CardDetailDrawer({
  card,
  currencyCode,
  onClose,
  onEdit,
}: CardDetailDrawerProps) {
  const [transactions, setTransactions] = useState<CardTransactionSummary[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!card) return;
    setLoading(true);
    api
      .listCardTransactions(card.id)
      .then((list) => setTransactions(list))
      .catch(() => setTransactions([]))
      .finally(() => setLoading(false));
  }, [card]);

  if (!card) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-[2px] flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white h-full shadow-elevated border-l border-slate-200 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 bg-[#F8FAFC] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-financial text-xs font-bold px-2 py-0.5 rounded bg-[#0F172A] text-white">
                {card.card_code}
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-[#059669] border border-emerald-200/80">
                {card.card_type}
              </span>
              {!card.is_active && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600">
                  Inactive
                </span>
              )}
            </div>
            <h3 className="text-lg font-bold text-[#0F172A] mt-2 truncate">{card.name}</h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onEdit(card)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Contact & Commercial Info */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3.5">
              <p className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-[#10B981]" />
                Credit Limit
              </p>
              <p className="font-financial text-sm font-bold text-[#0F172A] mt-1">
                {formatMoney(card.credit_limit, currencyCode)}
              </p>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3.5">
              <p className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                Payment Terms
              </p>
              <p className="font-financial text-sm font-bold text-[#0F172A] mt-1">
                Net {card.payment_terms_days} Days
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="flex items-center gap-3 text-slate-600">
              <FileText className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="text-xs text-slate-400 w-16">NPWP</span>
              <span className="font-financial text-xs font-medium text-[#0F172A]">
                {card.npwp || "—"}
              </span>
            </div>
            <div className="flex items-center gap-3 text-slate-600">
              <Phone className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="text-xs text-slate-400 w-16">Phone</span>
              <span className="text-xs font-medium text-[#0F172A]">{card.phone || "—"}</span>
            </div>
            <div className="flex items-center gap-3 text-slate-600">
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="text-xs text-slate-400 w-16">Email</span>
              <span className="text-xs font-medium text-[#0F172A]">{card.email || "—"}</span>
            </div>
            <div className="flex items-start gap-3 text-slate-600">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <span className="text-xs text-slate-400 w-16 shrink-0">Address</span>
              <span className="text-xs font-medium text-[#0F172A] leading-relaxed">
                {card.address || "—"}
              </span>
            </div>
          </div>

          {/* Linked Transactions */}
          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Recent Linked Transactions
              </h4>
              <span className="font-financial text-xs text-slate-400">
                {transactions.length} records
              </span>
            </div>

            {loading ? (
              <p className="text-xs text-slate-400 py-6 text-center">Loading transactions...</p>
            ) : transactions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-6 text-center">
                <p className="text-xs text-slate-500">
                  No posted transactions linked to this contact yet.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                      tx.status === "Void"
                        ? "bg-slate-50 border-slate-200 opacity-60"
                        : "bg-white border-slate-200"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-financial text-xs font-bold text-[#0F172A]">
                          {tx.journal_no}
                        </span>
                        <span className="font-financial text-[11px] text-slate-400">{tx.date}</span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {tx.source_module}
                        </span>
                        {tx.status === "Void" && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-600">
                            Void
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 truncate mt-1">
                        {tx.memo || tx.reference_no || "No memo"}
                      </p>
                    </div>
                    <span className="font-financial text-xs font-bold text-[#0F172A] shrink-0">
                      {formatMoney(tx.total_amount, currencyCode)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
