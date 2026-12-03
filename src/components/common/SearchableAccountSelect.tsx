import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import type { Account } from "../../types/accounting";

interface SearchableAccountSelectProps {
  accounts: Account[];
  value: number | null;
  onChange: (accountId: number | null) => void;
  placeholder?: string;
  disabled?: boolean;
}

export function SearchableAccountSelect({
  accounts,
  value,
  onChange,
  placeholder = "Select account...",
  disabled = false,
}: SearchableAccountSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => accounts.find((a) => a.id === value) ?? null,
    [accounts, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.code.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.classification.toLowerCase().includes(q)
    );
  }, [accounts, query]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    setTimeout(() => inputRef.current?.focus(), 10);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setQuery("");
          setOpen((prev) => !prev);
        }}
        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left text-xs transition-all ${
          open
            ? "border-[#10B981] ring-2 ring-[#10B981]/15 bg-white"
            : "border-slate-200 hover:border-slate-300 bg-white"
        } disabled:bg-slate-50 disabled:opacity-60`}
      >
        {selected ? (
          <span className="truncate text-[#0F172A]">
            <span className="font-financial font-semibold text-slate-700 mr-1.5">
              {selected.code}
            </span>
            <span>{selected.name}</span>
          </span>
        ) : (
          <span className="text-slate-400 truncate">{placeholder}</span>
        )}
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 z-40 mt-1 w-80 max-w-[90vw] bg-white border border-slate-200 rounded-xl shadow-elevated overflow-hidden">
          <div className="p-2 border-b border-slate-100 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
                if (e.key === "Enter" && filtered.length > 0) {
                  e.preventDefault();
                  onChange(filtered[0].id);
                  setOpen(false);
                }
              }}
              placeholder="Search code or name..."
              className="w-full text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
            />
          </div>
          <div className="max-h-56 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-400">No matching accounts</p>
            ) : (
              filtered.map((acc) => {
                const isSelected = acc.id === value;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      onChange(acc.id);
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? "bg-emerald-50 text-[#047857] font-semibold"
                        : "text-slate-700 hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <span className="truncate">
                      <span className="font-financial font-semibold mr-2">{acc.code}</span>
                      <span>{acc.name}</span>
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">{acc.classification}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
