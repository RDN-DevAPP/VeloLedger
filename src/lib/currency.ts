/**
 * Pure integer minor-unit currency utilities.
 * Never uses floating-point math for monetary calculations.
 * Example: Rp 1.500.000,00 is stored strictly as integer 150000000 (minor units = sen/cents).
 */

function addThousandsSeparator(digits: string, sep: string): string {
  let result = "";
  let count = 0;
  for (let i = digits.length - 1; i >= 0; i--) {
    if (count > 0 && count % 3 === 0) {
      result = sep + result;
    }
    result = digits[i] + result;
    count++;
  }
  return result;
}

export function formatMoney(minorUnits: number, currencyCode = "IDR"): string {
  const safe = Math.trunc(Number.isFinite(minorUnits) ? minorUnits : 0);
  const isNegative = safe < 0;
  const abs = Math.abs(safe);
  const major = Math.floor(abs / 100);
  const minor = abs % 100;

  const code = currencyCode.toUpperCase();
  const isIdr = code === "IDR";
  const thousandsSep = isIdr ? "." : ",";
  const decimalSep = isIdr ? "," : ".";
  const symbol = isIdr ? "Rp " : `${code} `;

  const formattedMajor = addThousandsSeparator(String(major), thousandsSep);
  const formattedMinor = String(minor).padStart(2, "0");

  return `${isNegative ? "-" : ""}${symbol}${formattedMajor}${decimalSep}${formattedMinor}`;
}

export function formatMoneyEditable(minorUnits: number, currencyCode = "IDR"): string {
  const safe = Math.trunc(Number.isFinite(minorUnits) ? minorUnits : 0);
  if (safe === 0) return "0,00";
  const isNegative = safe < 0;
  const abs = Math.abs(safe);
  const major = Math.floor(abs / 100);
  const minor = abs % 100;
  const isIdr = currencyCode.toUpperCase() === "IDR";
  const thousandsSep = isIdr ? "." : ",";
  const decimalSep = isIdr ? "," : ".";
  return `${isNegative ? "-" : ""}${addThousandsSeparator(String(major), thousandsSep)}${decimalSep}${String(minor).padStart(2, "0")}`;
}

/**
 * Parses a user-entered currency string (e.g. "1.500.000,50", "1500000", "-250000,25", "Rp 1.500.000,00")
 * strictly into integer minor units using string parsing — zero floating-point multiplication.
 */
export function parseMoneyToMinorUnits(raw: string, currencyCode = "IDR"): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;

  const isNegative = trimmed.startsWith("-") || (trimmed.startsWith("(") && trimmed.endsWith(")"));
  const cleaned = trimmed.replace(/[^0-9.,]/g, "");
  if (!cleaned) return 0;

  const isIdr = currencyCode.toUpperCase() === "IDR";
  let majorPart = cleaned;
  let minorPart = "00";

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");

  if (isIdr) {
    if (lastComma !== -1) {
      majorPart = cleaned.slice(0, lastComma).replace(/[.,]/g, "");
      minorPart = cleaned.slice(lastComma + 1).replace(/[^0-9]/g, "");
    } else if (lastDot !== -1 && cleaned.length - lastDot - 1 <= 2 && cleaned.indexOf(".") === lastDot) {
      // Allow someone typing "1500.50" as decimal when there's only one dot and <= 2 digits after
      majorPart = cleaned.slice(0, lastDot).replace(/[^0-9]/g, "");
      minorPart = cleaned.slice(lastDot + 1).replace(/[^0-9]/g, "");
    } else {
      majorPart = cleaned.replace(/[.,]/g, "");
    }
  } else {
    if (lastDot !== -1) {
      majorPart = cleaned.slice(0, lastDot).replace(/[.,]/g, "");
      minorPart = cleaned.slice(lastDot + 1).replace(/[^0-9]/g, "");
    } else {
      majorPart = cleaned.replace(/[.,]/g, "");
    }
  }

  const majorDigits = majorPart.replace(/^0+/, "") || "0";
  const minorDigits = (minorPart + "00").slice(0, 2);

  const majorInt = Number.parseInt(majorDigits, 10);
  const minorInt = Number.parseInt(minorDigits, 10);
  if (Number.isNaN(majorInt) || Number.isNaN(minorInt)) return 0;

  const total = majorInt * 100 + minorInt;
  return isNegative ? -total : total;
}

/**
 * Formats integer basis points to percentage string (e.g., 1100 -> "11.00%").
 */
export function formatBpsAsPercent(bps: number): string {
  const safe = Math.max(0, Math.trunc(bps));
  const whole = Math.floor(safe / 100);
  const frac = safe % 100;
  return `${whole}.${String(frac).padStart(2, "0")}%`;
}

/**
 * Parses a percentage string (e.g., "11", "11.5", "11,25") into integer basis points without floats.
 */
export function parsePercentToBps(raw: string): number {
  const cleaned = raw.trim().replace(",", ".").replace(/[^0-9.]/g, "");
  if (!cleaned) return 0;
  const parts = cleaned.split(".");
  const wholeDigits = (parts[0] || "0").replace(/^0+/, "") || "0";
  const fracDigits = ((parts[1] || "") + "00").slice(0, 2);
  const whole = Number.parseInt(wholeDigits, 10);
  const frac = Number.parseInt(fracDigits, 10);
  if (Number.isNaN(whole) || Number.isNaN(frac)) return 0;
  return Math.min(10000, Math.max(0, whole * 100 + frac));
}

/**
 * Pure integer tax split mirroring Rust `split_tax_integer` using BigInt (zero floats).
 * Returns `{ net, tax, gross }` in integer minor units.
 */
export function splitTaxInteger(
  amountMinor: number,
  rateBps: number,
  taxInclusive: boolean
): { net: number; tax: number; gross: number } {
  const safeAmt = Math.max(0, Math.trunc(amountMinor));
  const safeBps = Math.max(0, Math.trunc(rateBps));
  if (safeAmt === 0 || safeBps === 0) {
    return { net: safeAmt, tax: 0, gross: safeAmt };
  }

  const amt = BigInt(safeAmt);
  const bps = BigInt(safeBps);

  if (taxInclusive) {
    const denom = 10000n + bps;
    const netBig = (amt * 10000n + denom / 2n) / denom;
    const net = Number(netBig);
    return { net, tax: safeAmt - net, gross: safeAmt };
  } else {
    const taxBig = (amt * bps + 5000n) / 10000n;
    const tax = Number(taxBig);
    return { net: safeAmt, tax, gross: safeAmt + tax };
  }
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function firstOfMonthIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}-01`;
}

export function addDaysIsoDate(isoDate: string, days: number): string {
  const parts = isoDate.split("-").map((p) => Number.parseInt(p, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return todayIsoDate();
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Pure integer fixed-point line calculation mirroring Rust `calc_discounted_line`.
 */
export function calcDiscountedLine(
  qty: number,
  unitPriceMinor: number,
  discountBps: number,
  taxRateBps: number,
  isTaxInclusive: boolean
): { net: number; tax: number; gross: number } {
  if (!Number.isFinite(qty) || qty <= 0 || unitPriceMinor <= 0) {
    return { net: 0, tax: 0, gross: 0 };
  }
  const qScaled = BigInt(Math.round(qty * 10000));
  const price = BigInt(Math.max(0, Math.trunc(unitPriceMinor)));
  const rawBig = (qScaled * price + 5000n) / 10000n;
  const discBps = BigInt(Math.min(10000, Math.max(0, Math.trunc(discountBps))));
  const discBig = (rawBig * discBps + 5000n) / 10000n;
  const afterDisc = Number(rawBig - discBig);
  return splitTaxInteger(afterDisc, taxRateBps, isTaxInclusive);
}

export function formatQty(qty: number): string {
  if (!Number.isFinite(qty)) return "0";
  const rounded = Math.round(qty * 10000) / 10000;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, "");
}
