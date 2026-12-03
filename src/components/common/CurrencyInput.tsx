import { useEffect, useState } from "react";
import { formatMoneyEditable, parseMoneyToMinorUnits } from "../../lib/currency";

interface CurrencyInputProps {
  valueMinor: number;
  currencyCode: string;
  onChangeMinor: (nextMinor: number) => void;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

export function CurrencyInput({
  valueMinor,
  currencyCode,
  onChangeMinor,
  disabled = false,
  className = "",
  placeholder = "0,00",
}: CurrencyInputProps) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState(() => formatMoneyEditable(valueMinor, currencyCode));

  useEffect(() => {
    if (!focused) {
      setText(formatMoneyEditable(valueMinor, currencyCode));
    }
  }, [valueMinor, currencyCode, focused]);

  const prefix = currencyCode.toUpperCase() === "IDR" ? "Rp" : currencyCode.toUpperCase();

  return (
    <div
      className={`relative flex items-center rounded-lg border bg-white transition-all ${
        focused
          ? "border-[#10B981] ring-2 ring-[#10B981]/15"
          : "border-slate-200 hover:border-slate-300"
      } ${disabled ? "bg-slate-50 opacity-70" : ""} ${className}`}
    >
      <span className="pl-2.5 pr-1 text-xs font-medium text-slate-400 select-none font-financial">
        {prefix}
      </span>
      <input
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={text}
        placeholder={placeholder}
        onFocus={(e) => {
          setFocused(true);
          if (valueMinor === 0) {
            setText("");
          } else {
            e.currentTarget.select();
          }
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setText(raw);
          onChangeMinor(parseMoneyToMinorUnits(raw, currencyCode));
        }}
        onBlur={() => {
          setFocused(false);
          const parsed = parseMoneyToMinorUnits(text, currencyCode);
          onChangeMinor(parsed);
          setText(formatMoneyEditable(parsed, currencyCode));
        }}
        className="w-full bg-transparent py-1.5 pr-2.5 text-right text-sm text-[#0F172A] font-financial focus:outline-none"
      />
    </div>
  );
}
