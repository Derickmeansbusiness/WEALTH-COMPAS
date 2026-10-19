/**
 * Decimal-safe money handling.
 *
 * All monetary amounts are stored and computed as INTEGER minor units
 * (e.g. AED 6,500.00 → 650000). Integer arithmetic in JavaScript is exact up to
 * 2^53, which comfortably covers any personal balance sheet. Exchange-rate
 * conversion uses BigInt with a fixed 8-decimal rate scale so no floating-point
 * drift enters the ledger.
 */
export type Minor = number;

const EXPONENTS: Record<string, number> = {
  AED: 2, USD: 2, EUR: 2, GBP: 2, XAF: 0, XOF: 0, NGN: 2, GHS: 2, INR: 2, PKR: 2, PHP: 2, EGP: 2, SAR: 2, QAR: 2, KWD: 3, BHD: 3, OMR: 3, JOD: 3, LBP: 2, CAD: 2, AUD: 2, CHF: 2, JPY: 0, KRW: 0, CNY: 2, ZAR: 2, KES: 2, UGX: 0, TZS: 2, ETB: 2, MAD: 2, TND: 3, DZD: 2, LKR: 2, BDT: 2, NPR: 2, IDR: 2, MYR: 2, SGD: 2, THB: 2, VND: 0, TRY: 2, RUB: 2, BRL: 2, MXN: 2, SEK: 2, NOK: 2, DKK: 2, PLN: 2, CZK: 2, HUF: 2, RON: 2, ILS: 2, NZD: 2, HKD: 2, TWD: 2, RWF: 0, CDF: 2, XPF: 0, MUR: 2, SDG: 2, SOS: 2, SLE: 2, GMD: 2, LRD: 2, CVE: 2, MZN: 2, ZMW: 2, MWK: 2, BWP: 2, NAD: 2, AOA: 2, GNF: 0, MRU: 2, DJF: 0, ERN: 2, SSP: 2, KMF: 0, SCR: 2, MGA: 2, BIF: 0,
};

export const CURRENCIES: { code: string; name: string; symbol: string }[] = [
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED' },
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'XAF', name: 'Central African CFA Franc', symbol: 'FCFA' },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦' },
  { code: 'GHS', name: 'Ghanaian Cedi', symbol: 'GH₵' },
  { code: 'XOF', name: 'West African CFA Franc', symbol: 'CFA' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: 'Rs' },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱' },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£' },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR' },
  { code: 'QAR', name: 'Qatari Riyal', symbol: 'QAR' },
  { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'KD' },
  { code: 'BHD', name: 'Bahraini Dinar', symbol: 'BD' },
  { code: 'OMR', name: 'Omani Rial', symbol: 'OMR' },
  { code: 'JOD', name: 'Jordanian Dinar', symbol: 'JD' },
  { code: 'LBP', name: 'Lebanese Pound', symbol: 'L£' },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh' },
  { code: 'UGX', name: 'Ugandan Shilling', symbol: 'USh' },
  { code: 'TZS', name: 'Tanzanian Shilling', symbol: 'TSh' },
  { code: 'ETB', name: 'Ethiopian Birr', symbol: 'Br' },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R' },
  { code: 'MAD', name: 'Moroccan Dirham', symbol: 'MAD' },
  { code: 'TND', name: 'Tunisian Dinar', symbol: 'DT' },
  { code: 'LKR', name: 'Sri Lankan Rupee', symbol: 'Rs' },
  { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳' },
  { code: 'NPR', name: 'Nepalese Rupee', symbol: 'Rs' },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp' },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺' },
  { code: 'RWF', name: 'Rwandan Franc', symbol: 'RF' },
  { code: 'CDF', name: 'Congolese Franc', symbol: 'FC' },
  { code: 'MUR', name: 'Mauritian Rupee', symbol: 'Rs' },
];

export function currencyExponent(code: string): number {
  return EXPONENTS[code.toUpperCase()] ?? 2;
}
export function currencyName(code: string): string {
  return CURRENCIES.find((c) => c.code === code)?.name ?? code;
}
export function isKnownCurrency(code: string): boolean {
  return /^[A-Z]{3}$/.test(code);
}

/** Parse user input (e.g. "1,250.50", "1 250,50", "1250") into minor units. Returns null for invalid input. */
export function parseMoney(input: string | number, currency: string): Minor | null {
  const exp = currencyExponent(currency);
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    return Math.round(input * 10 ** exp);
  }
  let s = input.trim().replace(/\s/g, '').replace(/[^0-9.,-]/g, '');
  if (!s) return null;
  // Normalise decimal separator: if both present, the last one is the decimal separator.
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (lastComma > -1) {
    // "1,250" is thousands in most locales unless exactly 1–2 digits follow it
    const after = s.length - lastComma - 1;
    s = after > 0 && after <= 2 && exp > 0 ? s.replace(',', '.') : s.replace(/,/g, '');
  }
  if (!/^-?\d*(\.\d*)?$/.test(s)) return null;
  const neg = s.startsWith('-');
  if (neg) s = s.slice(1);
  const [intPart = '0', fracPart = ''] = s.split('.');
  const frac = (fracPart + '0'.repeat(exp)).slice(0, exp);
  const minor = Number(intPart || '0') * 10 ** exp + (exp > 0 ? Number(frac || '0') : 0);
  if (!Number.isSafeInteger(minor)) return null;
  return neg ? -minor : minor;
}

export function toMajor(minor: Minor, currency: string): number {
  return minor / 10 ** currencyExponent(currency);
}
export function fromMajor(major: number, currency: string): Minor {
  return Math.round(major * 10 ** currencyExponent(currency));
}

export interface FormatOptions {
  locale?: string;
  compact?: boolean;
  showSign?: boolean;
  hideSymbol?: boolean;
  maximumFractionDigits?: number;
}
export function formatMoney(minor: Minor, currency: string, opts: FormatOptions = {}): string {
  const exp = currencyExponent(currency);
  const value = minor / 10 ** exp;
  const locale = opts.locale === 'fr' ? 'fr-FR' : 'en-AE';
  try {
    const fmt = new Intl.NumberFormat(locale, {
      style: opts.hideSymbol ? 'decimal' : 'currency',
      currency,
      currencyDisplay: 'code',
      notation: opts.compact ? 'compact' : 'standard',
      minimumFractionDigits: opts.compact ? 0 : exp,
      maximumFractionDigits: opts.maximumFractionDigits ?? (opts.compact ? 1 : exp),
      signDisplay: opts.showSign ? 'exceptZero' : 'auto',
    });
    // Intl with currencyDisplay:'code' inserts a non-breaking space; normalise to a thin space for consistency.
    return fmt.format(value).replace(/ /g, ' ');
  } catch {
    return `${currency} ${value.toFixed(exp)}`;
  }
}
export function formatMajor(minor: Minor, currency: string, locale = 'en'): string {
  return formatMoney(minor, currency, { hideSymbol: true, locale });
}

export const add = (...xs: Minor[]): Minor => xs.reduce((a, b) => a + b, 0);
export const sub = (a: Minor, b: Minor): Minor => a - b;
export const neg = (a: Minor): Minor => -a;

/** Multiply an integer amount by a ratio num/den with round-half-up. */
export function mulRatio(amount: Minor, num: number, den: number): Minor {
  if (den === 0) return 0;
  const a = BigInt(Math.round(amount));
  const n = BigInt(Math.round(num * 1e6));
  const d = BigInt(Math.round(den * 1e6));
  return Number(divRound(a * n, d));
}
/** Multiply an integer amount by a percentage (e.g. 12.5) with round-half-up. */
export function percentOf(amount: Minor, percent: number): Minor {
  return mulRatio(amount, percent, 100);
}
/** Ratio a/b as a float (for display percentages), 0 when b is 0. */
export function ratio(a: Minor, b: Minor): number {
  return b === 0 ? 0 : a / b;
}

function divRound(n: bigint, d: bigint): bigint {
  if (d === 0n) return 0n;
  const negative = (n < 0n) !== (d < 0n);
  const an = n < 0n ? -n : n;
  const ad = d < 0n ? -d : d;
  const q = an / ad;
  const r = an % ad;
  const rounded = r * 2n >= ad ? q + 1n : q;
  return negative ? -rounded : rounded;
}

/** Split a total into parts proportionally to weights, preserving the exact total (largest-remainder). */
export function allocate(total: Minor, weights: number[]): Minor[] {
  const sumW = weights.reduce((a, b) => a + b, 0);
  if (sumW <= 0 || weights.length === 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sumW);
  const floors = raw.map((x) => Math.floor(x));
  let remainder = total - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => ({ i, frac: x - Math.floor(x) })).sort((a, b) => b.frac - a.frac);
  for (const { i } of order) {
    if (remainder <= 0) break;
    floors[i]! += 1;
    remainder -= 1;
  }
  return floors;
}

const RATE_SCALE = 100_000_000n; // 8 decimals

/** Convert minor units between currencies with an explicit rate (1 unit of `from` = rate units of `to`). Exact BigInt math. */
export function convertMinor(amount: Minor, from: string, to: string, rate: number): Minor {
  if (from === to) return amount;
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('Invalid exchange rate');
  const expFrom = currencyExponent(from);
  const expTo = currencyExponent(to);
  const scaledRate = BigInt(Math.round(rate * Number(RATE_SCALE)));
  let n = BigInt(Math.round(amount)) * scaledRate;
  let d = RATE_SCALE;
  if (expTo > expFrom) n *= 10n ** BigInt(expTo - expFrom);
  else if (expFrom > expTo) d *= 10n ** BigInt(expFrom - expTo);
  return Number(divRound(n, d));
}

export function sumMinor(items: Iterable<Minor>): Minor {
  let s = 0;
  for (const x of items) s += x;
  return s;
}
