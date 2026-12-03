import { Keyboard, X } from "lucide-react";
import { useI18n } from "../../lib/i18n";

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ShortcutsModal({ isOpen, onClose }: ShortcutsModalProps) {
  const { t, tr } = useI18n();
  if (!isOpen) return null;

  const groups = [
    {
      title: t("shortcuts.groupNav"),
      items: [
        {
          keys: ["Ctrl", "K"],
          desc: tr(
            "Buka Pencarian Cepat / Palet Perintah Global",
            "Open Global Quick Search / Command Palette"
          ),
        },
        {
          keys: ["Ctrl", "Shift", "F"],
          desc: tr(
            "Buka Cari Transaksi di seluruh jurnal",
            "Open Find Transactions across all journals"
          ),
        },
        { keys: ["Ctrl", "R"], desc: tr("Buka Pusat Laporan", "Open Reports Centre") },
        { keys: ["Esc"], desc: tr("Tutup modal atau dialog aktif", "Close active modal or dialog") },
        {
          keys: ["?"],
          desc: tr(
            "Tampilkan / Sembunyikan Panduan Pintasan Keyboard",
            "Show / Hide this Keyboard Shortcuts Cheatsheet"
          ),
        },
      ],
    },
    {
      title: t("shortcuts.groupEntry"),
      items: [
        { keys: ["Ctrl", "J"], desc: tr("Catat Jurnal Umum Baru", "New General Journal Entry") },
        { keys: ["Ctrl", "I"], desc: tr("Buat Faktur Penjualan Baru", "New Sales Invoice") },
        { keys: ["Ctrl", "B"], desc: tr("Buat Tagihan Pembelian Baru", "New Purchase Bill") },
        {
          keys: ["Ctrl", "/"],
          desc: tr(
            "Pintasan alternatif untuk Panduan Keyboard",
            "Alternate trigger for Shortcuts Cheatsheet"
          ),
        },
      ],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#0F172A] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-5 h-5 text-[#10B981]" />
            <div>
              <h3 className="text-sm font-bold">{t("shortcuts.title")}</h3>
              <p className="text-[11px] text-slate-400">{t("shortcuts.subtitle")}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {groups.map((group) => (
            <div key={group.title}>
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                {group.title}
              </h4>
              <div className="space-y-2">
                {group.items.map((item) => (
                  <div
                    key={item.desc}
                    className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100 last:border-0"
                  >
                    <span className="text-xs font-medium text-slate-700">{item.desc}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="font-financial text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[#0F172A]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
