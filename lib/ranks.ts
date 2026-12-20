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

/**
 * Each tier's metal and gem, the same values the badges are rendered with (scripts/rank-badges/badge.js), so the
 * progress bar is made of the badge's own material: `metal` and `light` for the rail, `face` for the dark inlay,
 * `gem` and `glow` for the level gems.
 */
export type Metal = { metal: string; light: string; face: string; gem: string; glow: string };
const METALS: Record<string, Metal> = {
  Bronze: { metal: "#8a5231", light: "#b87a4a", face: "#24140b", gem: "#ffb066", glow: "#ff9a4a" },
  Silver: { metal: "#9ba3ab", light: "#dfe6ec", face: "#141a20", gem: "#b9d4ea", glow: "#9fd0ff" },
  Gold: { metal: "#c98a22", light: "#ffd777", face: "#2a1904", gem: "#ffc02e", glow: "#ffb52e" },
  Platinum: { metal: "#8fb3b3", light: "#e3fbf6", face: "#08201f", gem: "#35e0cb", glow: "#3cf0da" },
  Diamond: { metal: "#7f93ad", light: "#e8f3ff", face: "#071630", gem: "#2f9bff", glow: "#49a8ff" },
  Champion: { metal: "#5a5076", light: "#d9c8ff", face: "#140a33", gem: "#8a45ff", glow: "#9d5cff" },
  Master: { metal: "#4a3436", light: "#e0a25a", face: "#2b0509", gem: "#ff2438", glow: "#ff3a4a" },
  "Grand Master": { metal: "#b98a2c", light: "#ffe9a6", face: "#02251a", gem: "#12d67c", glow: "#2bf09a" },
  Legend: { metal: "#35302f", light: "#b4522a", face: "#2c0b02", gem: "#ff6a10", glow: "#ff6a1a" },
  "The Chosen Ones": { metal: "#efe3c6", light: "#ffd98a", face: "#3a2a10", gem: "#fff4d8", glow: "#ffe7b0" },
};
export const metalOf = (r: Pick<Rank, "name"> | null): Metal => (r && METALS[r.name]) || METALS.Bronze;
