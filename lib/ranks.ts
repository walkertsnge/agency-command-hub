// The rank ladder: what MRR has earned, and what comes next. The thresholds live in public.ranks.

export type Rank = { position: number; tier: number; name: string; level: number | null; mrr_cents: number };

/** "Bronze 1"; the last rank has no levels. Below the first rank there is no name yet. */
export const rankName = (r: Pick<Rank, "name" | "level"> | null) => (r ? (r.level ? `${r.name} ${r.level}` : r.name) : "Unranked");

/** Still images made by scripts/rank-badges. `small` is 160 px, for lists. */
export const badgeSrc = (position: number, small = false) => `/ranks/${String(position).padStart(2, "0")}${small ? "-s" : ""}.webp`;

export type RankState = {
  current: Rank | null;
  next: Rank | null;
  /** 0–1 from the current rank's threshold to the next one's; 1 at the top. */
  progress: number;
  toGoCents: number;
};

export function rankState(ranks: Rank[], mrrCents: number): RankState {
  const ladder = [...ranks].sort((a, b) => a.mrr_cents - b.mrr_cents);
  const current = ladder.findLast((r) => r.mrr_cents <= mrrCents) ?? null;
  const next = ladder.find((r) => r.mrr_cents > mrrCents) ?? null;
  const from = current?.mrr_cents ?? 0;
  return {
    current,
    next,
    progress: next ? Math.max(0, (mrrCents - from) / (next.mrr_cents - from)) : ladder.length ? 1 : 0,
    toGoCents: next ? next.mrr_cents - mrrCents : 0,
  };
}

/** One entry per tier with its levels, in ladder order. */
export function tiers(ranks: Rank[]): { name: string; ranks: Rank[] }[] {
  const out: { name: string; ranks: Rank[] }[] = [];
  for (const r of [...ranks].sort((a, b) => a.position - b.position)) {
    const last = out[out.length - 1];
    if (last?.name === r.name) last.ranks.push(r);
    else out.push({ name: r.name, ranks: [r] });
  }
  return out;
}

/** How many clients on a monthly price close the gap, e.g. "1 more Core client". */
export function clientsToGo(toGoCents: number, monthlyCents: number | null) {
  return toGoCents > 0 && monthlyCents ? Math.ceil(toGoCents / monthlyCents) : null;
}
