// Every money rule in one place. Amounts are integer cents (EUR). Prices are ex-IVA;
// IVA is added on top and stored separately (payments.amount_cents / payments.iva_cents).

export const IVA_PCT = 21;
export const IRPF_PCT = 20;

export type Amount = { netCents: number; ivaCents: number; totalCents: number };

/** Price ex-IVA → net, 21% IVA and the total the client pays. €1,490 → €312.90 → €1,802.90. */
export function withIva(netCents: number): Amount {
  const ivaCents = Math.round((netCents * IVA_PCT) / 100);
  return { netCents, ivaCents, totalCents: netCents + ivaCents };
}

/** A total that already includes IVA (what Stripe charged) → net and IVA. Adds back up exactly. */
export function splitGross(totalCents: number): Amount {
  const netCents = Math.round((totalCents * 100) / (100 + IVA_PCT));
  return { netCents, ivaCents: totalCents - netCents, totalCents };
}

/**
 * 50% of the build up front, 50% at launch. The balance is whatever the deposit leaves, so the
 * two always add up to the full price, net and IVA, even when a cent does not divide.
 */
export function splitBuild(buildNetCents: number): { full: Amount; deposit: Amount; balance: Amount } {
  const full = withIva(buildNetCents);
  const deposit = withIva(Math.round(buildNetCents / 2));
  const balance = {
    netCents: full.netCents - deposit.netCents,
    ivaCents: full.ivaCents - deposit.ivaCents,
    totalCents: full.totalCents - deposit.totalCents,
  };
  return { full, deposit, balance };
}

/**
 * Still to set aside: 21% IVA + 20% IRPF on everything ever collected (ex-IVA), minus everything
 * already moved to the reserve account. Both sides are all-time. A guide, not tax advice.
 * Null when no payment exists: unknown, not zero.
 */
export function taxReserve(payments: { amount_cents: number }[], transfers: { amount_cents: number }[]): number | null {
  if (!payments.length) return null;
  const collected = payments.reduce((n, p) => n + p.amount_cents, 0);
  const moved = transfers.reduce((n, t) => n + t.amount_cents, 0);
  return Math.round((collected * (IVA_PCT + IRPF_PCT)) / 100) - moved;
}
