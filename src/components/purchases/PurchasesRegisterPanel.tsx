import { useMemo, useState } from "react";
import { Search, Eye, BookOpen, ArrowRightCircle, CreditCard, RotateCcw, ShoppingBag } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatMoney } from "../../lib/currency";
import { useI18n } from "../../lib/i18n";
import { EmptyState } from "../common/EmptyState";
import type { Purchase, PurchaseDetail } from "../../types/accounting";

interface PurchasesRegisterPanelProps {
  purchases: Purchase[];
  currencyCode: string;
  onRefresh: () => Promise<void>;
  onCreateNew?: () => void;
  onPreview: (detail: PurchaseDetail, view: "document" | "journal") => void;
  onPayBillFor: (supplierId: number) => void;
  onCreateReturnFor: (supplierId: number) => void;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

type RegTab = "all" | "quotes" | "orders" | "open" | "returns" | "closed";

export function PurchasesRegisterPanel({
  purchases,
  currencyCode,
  onRefresh,
  onCreateNew,
  onPreview,
  onPayBillFor,
  onCreateReturnFor,
  onNotify,
}: PurchasesRegisterPanelProps) {
  const { tr } = useI18n();
  const [tab, setTab] = useState<RegTab>("all");
  const [search, setSearch] = useState("");
  const [convertingId, setConvertingId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchases.filter((p) => {
      if (tab === "quotes" && p.doc_type !== "Quote") return false;
      if (tab === "orders" && p.doc_type !== "Order") return false;
      if (tab === "open" && !(p.doc_type === "Bill" && p.status === "Open")) return false;
      if (tab === "returns" && p.doc_type !== "DebitNote") return false;
      if (tab === "closed" && !(p.doc_type === "Bill" && (p.status === "Paid" || p.status === "Closed")))
        return false;

      if (q) {
        return (
          p.bill_no.toLowerCase().includes(q) ||
          p.card_name.toLowerCase().includes(q) ||
          p.memo.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [purchases, tab, search]);

  const handleOpenDetail = async (id: number, view: "document" | "journal") => {
    try {
      const detail = await api.getPurchaseDetail(id);
      onPreview(detail, view);
    } catch (err) {
      onNotify("error", tr("Gagal Memuat Dokumen", "Failed to Load Document"), extractErrorMessage(err));
    }
  };

  const handleConvert = async (purchase: Purchase) => {
    setConvertingId(purchase.id);
    try {
      const converted = await api.convertPurchaseToBill(purchase.id);
      await onRefresh();
      onNotify(
        "success",
        tr("Dikonversi ke Tagihan Pembelian", "Converted to Purchase Bill"),
        tr(
          `${purchase.bill_no} dikonversi menjadi ${converted.purchase.bill_no} dan diposting ke Utang & Persediaan.`,
          `${purchase.bill_no} converted to ${converted.purchase.bill_no} and posted to AP & Inventory.`
        )
      );
    } catch (err) {
      onNotify("error", tr("Konversi Gagal", "Conversion Failed"), extractErrorMessage(err));
    } finally {
      setConvertingId(null);
    }
  };

  const statusLabel = (st: string) => {
    switch (st) {
      case "Paid": return tr("Lunas", "Paid");
      case "Closed": return tr("Selesai", "Closed");
      case "Open": return tr("Terbuka", "Open");
      case "Void": return tr("Dibatalkan", "Void");
      default: return st;
    }
  };

  const tabs: { id: RegTab; label: string }[] = [
    { id: "all", label: tr("Semua Pembelian", "All Purchases") },
    { id: "quotes", label: tr("Penawaran", "Quotes") },
    { id: "orders", label: tr("Pesanan", "Orders") },
    { id: "open", label: tr("Tagihan Terbuka", "Open Bills") },
    { id: "returns", label: tr("Retur & Debit", "Returns & Debits") },
    { id: "closed", label: tr("Tagihan Lunas", "Closed Bills") },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              tab === t.id
                ? "bg-[#0F172A] text-white shadow-sm"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-card">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Cari no. tagihan, pemasok, atau memo...", "Search bill no, supplier, or memo...")}
            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
          />
        </div>
      </div>

      {/* Mobile Stacked Bento Cards */}
      <div className="md:hidden space-y-2.5">
        {filtered.length === 0 ? (
          <div className="bento-card p-6">
            <EmptyState
              icon={ShoppingBag}
              title={tr("Belum Ada Transaksi Pembelian", "No Purchase Documents Found")}
              description={tr(
                "Catat tagihan atau pesanan pembelian pertama Anda.",
                "Record your first supplier bill or purchase order."
              )}
              actionLabel={onCreateNew ? tr("+ Catat Tagihan Pertama", "+ Record First Bill") : undefined}
              onAction={onCreateNew}
            />
          </div>
        ) : (
          filtered.map((p) => {
            const balanceDue =
              p.doc_type === "Bill" ? Math.max(0, p.total_amount - p.amount_paid) : 0;
            return (
              <div
                key={`m-${p.id}`}
                onClick={() => handleOpenDetail(p.id, "document")}
                className="bento-card p-3.5 cursor-pointer active:scale-[0.99] transition-transform"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-financial text-xs font-bold text-[#0F172A]">
                        {p.bill_no}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                        {p.doc_type}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          p.status === "Paid" || p.status === "Closed"
                            ? "bg-emerald-50 text-[#10B981]"
                            : p.status === "Void"
                              ? "bg-rose-50 text-[#E11D48]"
                              : "bg-amber-50 text-[#D97706]"
                        }`}
                      >
                        {statusLabel(p.status)}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#0F172A] mt-1 truncate">{p.card_name}</p>
                    <p className="text-[11px] font-financial text-slate-400 mt-0.5">{p.date}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-financial text-xs font-bold text-[#0F172A]">
                      {formatMoney(p.total_amount, currencyCode)}
                    </p>
                    {balanceDue > 0 && (
                      <p className="font-financial text-[10px] font-semibold text-[#D97706] mt-0.5">
                        {tr("Sisa", "Due")} {formatMoney(balanceDue, currencyCode)}
                      </p>
                    )}
                  </div>
                </div>
                {((p.doc_type === "Quote" || p.doc_type === "Order") ||
                  (p.doc_type === "Bill" && p.status === "Open")) && (
                  <div
                    className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {(p.doc_type === "Quote" || p.doc_type === "Order") && (
                      <button
                        disabled={convertingId === p.id}
                        onClick={() => handleConvert(p)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#0F172A] text-white text-[11px] font-semibold disabled:opacity-50"
                      >
                        <ArrowRightCircle className="w-3.5 h-3.5 text-[#10B981]" />
                        {tr("Ubah ke Tagihan", "Convert to Bill")}
                      </button>
                    )}
                    {p.doc_type === "Bill" && p.status === "Open" && (
                      <button
                        onClick={() => onPayBillFor(p.card_id)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-50 text-[#D97706] border border-amber-200 text-[11px] font-semibold"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        {tr("Bayar Tagihan", "Pay Bill")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="hidden md:block bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-5 pr-2 w-24">{tr("Tanggal", "Date")}</th>
                <th className="py-3 px-2 w-32">{tr("No. Dok", "Doc No")}</th>
                <th className="py-3 px-2 w-24">{tr("Tipe", "Type")}</th>
                <th className="py-3 px-2">{tr("Pemasok", "Supplier")}</th>
                <th className="py-3 px-2 text-right w-36">{tr("Total", "Total")}</th>
                <th className="py-3 px-2 text-right w-36">{tr("Sisa Tagihan", "Balance Due")}</th>
                <th className="py-3 px-2 w-20">{tr("Status", "Status")}</th>
                <th className="py-3 pl-2 pr-5 text-right w-44">{tr("Aksi", "Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      icon={ShoppingBag}
                      title={tr("Belum Ada Transaksi Pembelian", "No Purchase Documents Found")}
                      description={tr(
                        "Catat tagihan atau pesanan pembelian pertama Anda untuk mengisi persediaan dan melacak utang pemasok.",
                        "Record your first supplier bill or purchase order to replenish stock and track payables."
                      )}
                      actionLabel={onCreateNew ? tr("+ Catat Tagihan Pertama", "+ Record First Bill") : undefined}
                      onAction={onCreateNew}
                    />
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const balanceDue =
                    p.doc_type === "Bill" ? Math.max(0, p.total_amount - p.amount_paid) : 0;
                  return (
                    <tr key={p.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 pl-5 pr-2 font-financial text-slate-600 whitespace-nowrap">
                        {p.date}
                      </td>
                      <td className="py-3 px-2 font-financial font-bold text-[#0F172A] whitespace-nowrap">
                        {p.bill_no}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                          {p.doc_type}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <p className="font-semibold text-[#0F172A]">{p.card_name}</p>
                        {p.memo && <p className="text-[11px] text-slate-400 truncate max-w-xs">{p.memo}</p>}
                      </td>
                      <td className="py-3 px-2 text-right font-financial font-bold text-[#0F172A] whitespace-nowrap">
                        {formatMoney(p.total_amount, currencyCode)}
                      </td>
                      <td className="py-3 px-2 text-right font-financial font-bold whitespace-nowrap">
                        {balanceDue > 0 ? (
                          <span className="text-[#D97706]">{formatMoney(balanceDue, currencyCode)}</span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            p.status === "Paid" || p.status === "Closed"
                              ? "bg-emerald-50 text-[#10B981]"
                              : p.status === "Void"
                                ? "bg-rose-50 text-[#E11D48]"
                                : "bg-amber-50 text-[#D97706]"
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 pl-2 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {(p.doc_type === "Quote" || p.doc_type === "Order") && (
                            <button
                              disabled={convertingId === p.id}
                              onClick={() => handleConvert(p)}
                              title="Convert to Purchase Bill"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0F172A] text-white text-[10px] font-semibold hover:bg-slate-800 disabled:opacity-50"
                            >
                              <ArrowRightCircle className="w-3 h-3 text-[#10B981]" />
                              Bill
                            </button>
                          )}
                          {p.doc_type === "Bill" && p.status === "Open" && (
                            <button
                              onClick={() => onPayBillFor(p.card_id)}
                              title="Pay Bill"
                              className="p-1.5 rounded-md text-[#D97706] hover:bg-amber-50"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {p.doc_type === "Bill" && (
                            <button
                              onClick={() => onCreateReturnFor(p.card_id)}
                              title="Create Debit Note / Return"
                              className="p-1.5 rounded-md text-slate-400 hover:text-[#D97706] hover:bg-amber-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => handleOpenDetail(p.id, "document")}
                            title="Preview / Print Bill"
                            className="p-1.5 rounded-md text-slate-400 hover:text-[#0F172A] hover:bg-slate-100"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {p.journal_entry_id && (
                            <button
                              onClick={() => handleOpenDetail(p.id, "journal")}
                              title="View Posted Journal"
                              className="p-1.5 rounded-md text-slate-400 hover:text-[#D97706] hover:bg-amber-50"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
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
