// "Versus last week" on the Command Center, worked out from rows rather than stored.
import type { Stage } from "@/lib/pipeline";

type Card = { id: string; stage: string; created_at: string };
type Move = { client_id: string | null; at: string; payload: unknown };

/** Each client's stage at `iso`: where its first move after that moment started from. Clients added since are left out. */
export function stagesAt(cards: Card[], moves: Move[], iso: string): Map<string, Stage> {
  const t = Date.parse(iso);
  const first = new Map<string, Move>();
  for (const m of moves) {
    if (!m.client_id || Date.parse(m.at) <= t) continue;
    const seen = first.get(m.client_id);
    if (!seen || Date.parse(m.at) < Date.parse(seen.at)) first.set(m.client_id, m);
  }
  const out = new Map<string, Stage>();
  for (const c of cards) {
    if (Date.parse(c.created_at) > t) continue;
    const from = (first.get(c.id)?.payload as { from?: unknown } | undefined)?.from;
    out.set(c.id, (typeof from === "string" ? from : c.stage) as Stage);
  }
  return out;
}

type Sub = { monthly_cents: number; status: string; started_at: string | null; canceled_at: string | null };

/** MRR at a moment: subscriptions that had started and had not ended by then. */
export function mrrAt(subs: Sub[], counted: readonly string[], ms: number): number {
  return subs
    .filter((s) => (counted.includes(s.status) || s.canceled_at) && s.started_at && Date.parse(s.started_at) <= ms && (!s.canceled_at || Date.parse(s.canceled_at) > ms))
    .reduce((n, s) => n + s.monthly_cents, 0);
}
