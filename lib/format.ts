// Money is stored as integer cents (EUR). Display uses en-IE so it reads naturally in English: €1,490.

const eur = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eurCents = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });
const int = new Intl.NumberFormat("en-IE");

/** €1,490 when whole euros, €1,802.90 when there are cents. */
export function formatEur(cents: number): string {
  return cents % 100 === 0 ? eur.format(cents / 100) : eurCents.format(cents / 100);
}

/** Always two decimals: €1,490.00. For invoices and payment rows. */
export function formatEurExact(cents: number): string {
  return eurCents.format(cents / 100);
}

export function formatInt(n: number): string {
  return int.format(n);
}

/** +12% / −4% / 0% versus a previous value; null when there is nothing to compare. */
export function formatDeltaPct(current: number, previous: number | null | undefined): string | null {
  if (previous == null || previous === 0) return null;
  const pct = Math.round(((current - previous) / Math.abs(previous)) * 100);
  if (pct === 0) return "0%";
  return pct > 0 ? `+${pct}%` : `−${Math.abs(pct)}%`;
}

/**
 * Typed euros → cents, with either decimal mark: "1802.90", "1.802,90", "€1,490". Null when it is
 * not an amount. A single mark followed by exactly three digits groups thousands ("1.490" = 1490).
 */
export function parseEuros(text: string): number | null {
  const s = text.replace(/[€\s]/g, "");
  if (!/^-?\d[\d.,]*$/.test(s)) return null;
  const negative = s.startsWith("-");
  const digits = negative ? s.slice(1) : s;
  const last = Math.max(digits.lastIndexOf("."), digits.lastIndexOf(","));
  const tail = last < 0 ? "" : digits.slice(last + 1);
  const decimal = last >= 0 && tail.length <= 2;
  const whole = decimal ? digits.slice(0, last) : digits;
  if (!/^\d{1,3}([.,]\d{3})*$|^\d+$/.test(whole)) return null;
  const cents = Number(whole.replace(/[.,]/g, "")) * 100 + (decimal ? Number(tail.padEnd(2, "0")) : 0);
  return Number.isSafeInteger(cents) ? (negative ? -cents : cents) : null;
}

/** 18 Dec 2026, in Madrid time (or a plain date as it is). */
export function formatDate(iso: string): string {
  return new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-IE", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Madrid" });
}
