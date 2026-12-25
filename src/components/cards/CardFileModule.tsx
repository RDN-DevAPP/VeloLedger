import { useMemo, useState } from "react";
import { Plus, Search, Pencil, Power, Trash2, Eye, Users } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatMoney } from "../../lib/currency";
import { useI18n } from "../../lib/i18n";
import { EmptyState } from "../common/EmptyState";
import { CardModal } from "./CardModal";
import { CardDetailDrawer } from "./CardDetailDrawer";
import { CARD_TYPES, type Card, type CardType } from "../../types/accounting";

interface CardFileModuleProps {
  cards: Card[];
  currencyCode: string;
  onRefresh: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

type FilterTab = "All" | CardType;

const TYPE_STYLES: Record<CardType, string> = {
  Customer: "bg-emerald-50 text-[#059669] border-emerald-200/80",
  Supplier: "bg-amber-50 text-[#B45309] border-amber-200/80",
  Employee: "bg-sky-50 text-sky-700 border-sky-200/80",
  Personal: "bg-slate-100 text-slate-600 border-slate-200",
};

export function CardFileModule({
  cards,
  currencyCode,
  onRefresh,
  onNotify,
}: CardFileModuleProps) {
  const { t, tr } = useI18n();
  const [activeTab, setActiveTab] = useState<FilterTab>("All");
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  const [inspectingCard, setInspectingCard] = useState<Card | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (activeTab !== "All" && c.card_type !== activeTab) return false;
      if (!showInactive && !c.is_active) return false;
      if (q) {
        return (
          c.card_code.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.npwp.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [cards, activeTab, showInactive, search]);

  const handleToggleActive = async (card: Card) => {
    try {
      const updated = await api.setCardActive(card.id, !card.is_active);
      await onRefresh();
      onNotify(
        "success",
        updated.is_active ? "Card Reactivated" : "Card Deactivated",
        `${updated.card_code} — ${updated.name}`
      );
    } catch (err) {
      onNotify("error", "Unable to Update Card", extractErrorMessage(err));
    }
  };

  const handleDelete = async (card: Card) => {
    try {
      await api.deleteCard(card.id);
      await onRefresh();
      if (inspectingCard?.id === card.id) setInspectingCard(null);
      onNotify("success", "Card Deleted", `${card.card_code} — ${card.name} removed.`);
    } catch (err) {
      onNotify("error", "Cannot Delete Card", extractErrorMessage(err));
    }
  };

  const cardTypeLabel = (ct: CardType) => {
    switch (ct) {
      case "Customer":
        return tr("Pelanggan", "Customer");
      case "Supplier":
        return tr("Pemasok", "Supplier");
      case "Employee":
        return tr("Karyawan", "Employee");
      case "Personal":
        return tr("Pribadi", "Personal");
    }
  };

  const tabs: { id: FilterTab; label: string }[] = [
    { id: "All", label: `${t("cards.all")} (${cards.length})` },
    ...CARD_TYPES.map((ct) => ({
      id: ct as FilterTab,
      label: `${cardTypeLabel(ct)} (${cards.filter((c) => c.card_type === ct).length})`,
    })),
  ];

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <div className="bento-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#0F172A] tracking-tight">
            {t("cards.title")}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">{t("cards.subtitle")}</p>
        </div>

        <button
          onClick={() => {
            setEditingCard(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] transition-colors shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {t("cards.newCard")}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                active
                  ? "bg-[#0F172A] text-white shadow-sm"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-card">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Cari kode, nama, NPWP, email, atau telepon...", "Search by code, name, NPWP, email, or phone...")}
            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#10B981]"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-600 select-none cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
            className="accent-[#10B981] rounded"
          />
          <span>{tr("Tampilkan Nonaktif", "Show Inactive")}</span>
        </label>
      </div>

      {/* Mobile Stacked Bento Cards */}
      <div className="md:hidden space-y-2.5">
        {filtered.length === 0 ? (
          <div className="bento-card p-6">
            <EmptyState
              icon={Users}
              title={
                cards.length === 0
                  ? tr("Kartu Kontak Masih Kosong", "No Contacts in Card File Yet")
                  : tr("Kontak Tidak Ditemukan", "No Matching Contacts")
              }
              description={
                cards.length === 0
                  ? tr(
                      "Tambahkan Pelanggan atau Pemasok pertama Anda.",
                      "Add your first Customer or Supplier."
                    )
                  : tr(
                      "Coba ubah kata kunci pencarian atau filter kategori.",
                      "Try adjusting your search query or filter."
                    )
              }
              actionLabel={
                cards.length === 0
                  ? tr("+ Tambah Kontak Pertama", "+ Add First Contact")
                  : undefined
              }
              onAction={() => {
                setEditingCard(null);
                setModalOpen(true);
              }}
            />
          </div>
        ) : (
          filtered.map((card) => (
            <div
              key={`m-${card.id}`}
              onClick={() => setInspectingCard(card)}
              className={`bento-card p-3.5 cursor-pointer active:scale-[0.99] transition-transform ${
                !card.is_active ? "opacity-60" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-financial text-xs font-bold text-[#0F172A]">
                      {card.card_code}
                    </span>
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        TYPE_STYLES[card.card_type]
                      }`}
                    >
                      {cardTypeLabel(card.card_type)}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-[#0F172A] mt-1 truncate">{card.name}</p>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {[card.phone, card.email].filter(Boolean).join(" · ") || tr("Belum ada info kontak", "No contact info")}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-financial text-xs font-bold text-[#0F172A]">
                    {formatMoney(card.credit_limit, currencyCode)}
                  </p>
                  <p className="font-financial text-[10px] text-slate-400 mt-0.5">
                    {tr("Termin", "Terms")}: {card.payment_terms_days}h
                  </p>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Table (Tablet & Desktop) */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-5 pr-3 w-32">{tr("Kode", "Code")}</th>
                <th className="py-3 px-3">{tr("Nama & Kontak", "Name & Contact")}</th>
                <th className="py-3 px-3 w-28">{tr("Tipe", "Type")}</th>
                <th className="py-3 px-3 w-44">NPWP</th>
                <th className="py-3 px-3 text-right w-40">{tr("Batas Kredit", "Credit Limit")}</th>
                <th className="py-3 px-3 w-24">{tr("Termin", "Terms")}</th>
                <th className="py-3 pl-3 pr-5 text-right w-36">{tr("Aksi", "Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      icon={Users}
                      title={
                        cards.length === 0
                          ? tr("Kartu Kontak Masih Kosong", "No Contacts in Card File Yet")
                          : tr("Kontak Tidak Ditemukan", "No Matching Contacts")
                      }
                      description={
                        cards.length === 0
                          ? tr(
                              "Tambahkan Pelanggan atau Pemasok pertama Anda untuk mempermudah pembuatan faktur, tagihan, dan pelacakan piutang/utang.",
                              "Add your first Customer or Supplier to streamline invoicing, billing, and AR/AP tracking."
                            )
                          : tr(
                              "Coba ubah kata kunci pencarian atau filter kategori kontak.",
                              "Try adjusting your search query or contact type filter."
                            )
                      }
                      actionLabel={
                        cards.length === 0
                          ? tr("+ Tambah Kontak Pertama", "+ Add First Contact")
                          : undefined
                      }
                      onAction={() => {
                        setEditingCard(null);
                        setModalOpen(true);
                      }}
                    />
                  </td>
                </tr>
              ) : (
                filtered.map((card) => (
                  <tr
                    key={card.id}
                    onClick={() => setInspectingCard(card)}
                    className={`cursor-pointer hover:bg-[#F8FAFC] transition-colors ${
                      !card.is_active ? "opacity-55" : ""
                    }`}
                  >
                    <td className="py-3 pl-5 pr-3 font-financial text-xs font-bold text-[#0F172A] whitespace-nowrap">
                      {card.card_code}
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-[#0F172A] leading-tight">{card.name}</p>
                      <p className="text-xs text-slate-400 mt-0.5 truncate">
                        {[card.phone, card.email].filter(Boolean).join(" · ") || "No contact info"}
                      </p>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          TYPE_STYLES[card.card_type]
                        }`}
                      >
                        {card.card_type}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-financial text-xs text-slate-600 whitespace-nowrap">
                      {card.npwp || "—"}
                    </td>
                    <td className="py-3 px-3 text-right font-financial text-xs font-medium text-[#0F172A] whitespace-nowrap">
                      {formatMoney(card.credit_limit, currencyCode)}
                    </td>
                    <td className="py-3 px-3 font-financial text-xs text-slate-500 whitespace-nowrap">
                      {card.payment_terms_days}d
                    </td>
                    <td
                      className="py-3 pl-3 pr-5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setInspectingCard(card)}
                          title="View details & transactions"
                          className="p-1.5 rounded-md text-slate-400 hover:text-[#10B981] hover:bg-emerald-50"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            setEditingCard(card);
                            setModalOpen(true);
                          }}
                          title="Edit card"
                          className="p-1.5 rounded-md text-slate-400 hover:text-[#0F172A] hover:bg-slate-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleToggleActive(card)}
                          title={card.is_active ? "Deactivate card" : "Reactivate card"}
                          className="p-1.5 rounded-md text-slate-400 hover:text-[#D97706] hover:bg-amber-50"
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(card)}
                          title="Delete card"
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CardModal
        isOpen={modalOpen}
        editingCard={editingCard}
        defaultType={activeTab === "All" ? "Customer" : activeTab}
        currencyCode={currencyCode}
        onClose={() => setModalOpen(false)}
        onSaved={async (saved, isNew) => {
          await onRefresh();
          if (inspectingCard?.id === saved.id) setInspectingCard(saved);
          onNotify(
            "success",
            isNew ? "Contact Card Created" : "Contact Card Updated",
            `${saved.card_code} — ${saved.name}`
          );
        }}
      />

      <CardDetailDrawer
        card={inspectingCard}
        currencyCode={currencyCode}
        onClose={() => setInspectingCard(null)}
        onEdit={(c) => {
          setEditingCard(c);
          setModalOpen(true);
        }}
      />
    </div>
  );
}
