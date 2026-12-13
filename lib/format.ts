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
