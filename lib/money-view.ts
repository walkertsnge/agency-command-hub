import { splitBuild } from "@/lib/money";
import { madridDate } from "@/lib/plan";

// Read-side money rules, kept pure so they can be tested. All amounts are ex-IVA cents unless
// the name says gross. Nothing here invents a number: no rows means null.

export type PaymentLike = { amount_cents: number; iva_cents: number; kind: "deposit" | "balance" | "retainer" | "other"; paid_at: string; proposal_id?: string | null };
export type SubscriptionLike = { monthly_cents: number; status: string; started_at: string | null; canceled_at: string | null };

export const MRR_STATUSES = ["active", "trialing", "past_due"];

const net = (rows: PaymentLike[]) => rows.reduce((n, p) => n + p.amount_cents, 0);
const gross = (rows: PaymentLike[]) => rows.reduce((n, p) => n + p.amount_cents + p.iva_cents, 0);

/** What is still owed on an accepted build, IVA included: each half minus what arrived for it. */
export function outstanding(buildCents: number, payments: PaymentLike[]) {
  const { deposit, balance } = splitBuild(buildCents);
  const left = (due: number, kind: string) => Math.max(0, due - gross(payments.filter((p) => p.kind === kind)));
  const depositGross = left(deposit.totalCents, "deposit");
  const balanceGross = left(balance.totalCents, "balance");
  return { depositGross, balanceGross, totalGross: depositGross + balanceGross };
}

/** Everything a client has paid so far, ex-IVA, refunds taken off. */
export const lifetimeValue = (payments: PaymentLike[]) => (payments.length ? net(payments) : null);

/** YYYY-MM of every month from the first one with data to now, at most `max`. */
export function monthsTo(firstIso: string, now: number, max = 12): string[] {
  const current = madridDate(now).slice(0, 7);
  let [y, m] = madridDate(Date.parse(firstIso)).slice(0, 7).split("-").map(Number);
  const months: string[] = [];
  for (let key = `${y}-${String(m).padStart(2, "0")}`; key <= current; key = `${y}-${String(m).padStart(2, "0")}`) {
    months.push(key);
    if (++m > 12) [y, m] = [y + 1, 1];
  }
  return months.slice(-max);
}

/** Build plus retainer: all the money collected in a split, ex-IVA. */
export const splitTotal = (s: { buildCents: number; retainerCents: number } | null) => (s ? s.buildCents + s.retainerCents : null);

export type MonthRow = { month: string; buildCents: number; retainerCents: number };

/** Collected per month, build (deposit, balance, other) against retainer. */
export function collectedByMonth(payments: PaymentLike[], now: number): MonthRow[] {
  if (!payments.length) return [];
  const first = payments.reduce((a, p) => (p.paid_at < a ? p.paid_at : a), payments[0].paid_at);
  return monthsTo(first, now).map((month) => {
    const rows = payments.filter((p) => madridDate(Date.parse(p.paid_at)).startsWith(month));
    return { month, buildCents: net(rows.filter((p) => p.kind !== "retainer")), retainerCents: net(rows.filter((p) => p.kind === "retainer")) };
  });
}

/** MRR at the end of each month (the current month: now). A subscription counts from its start until it ends. */
export function mrrByMonth(subs: SubscriptionLike[], now: number): { month: string; cents: number }[] {
  const counted = subs.filter((s) => s.started_at && (MRR_STATUSES.includes(s.status) || s.canceled_at));
  if (!counted.length) return [];
  const first = counted.reduce((a, s) => (s.started_at! < a ? s.started_at! : a), counted[0].started_at!);
  const monthOf = (iso: string) => madridDate(Date.parse(iso)).slice(0, 7);
  return monthsTo(first, now).map((month) => ({
    month,
    cents: counted.filter((s) => monthOf(s.started_at!) <= month && (!s.canceled_at || monthOf(s.canceled_at) > month)).reduce((n, s) => n + s.monthly_cents, 0),
  }));
}

/** Average price of the builds clients accepted. */
export function averageBuild(buildCents: number[]): number | null {
  const real = buildCents.filter((c) => c > 0);
  return real.length ? Math.round(real.reduce((a, b) => a + b, 0) / real.length) : null;
}

export const monthLabel = (month: string, long = false) =>
  new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-IE", { month: long ? "long" : "short", year: long ? "numeric" : undefined, timeZone: "UTC" });
