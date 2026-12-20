import { cn } from "@/lib/cn";
import { formatEur } from "@/lib/format";
import { rankName, tiers, type Rank } from "@/lib/ranks";
import { RankBadge } from "./badge";

/** Every rank from Bronze 1 to The Chosen Ones. Reached badges are lit, the next one is outlined, the rest are dimmed. */
export function RankLadder({ ranks, currentPosition, bestPosition }: { ranks: Rank[]; currentPosition: number; bestPosition: number }) {
  const next = currentPosition + 1;
  return (
    <ol aria-label="Rank ladder" className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {tiers(ranks).map((t) => {
        const top = t.ranks.length === 1;
        return (
          <li key={t.name} className={cn("panel p-4", top && "md:col-span-2 xl:col-span-3")}>
            <h3 className={cn("text-[15px] font-medium text-ink", top && "text-center")}>{t.name}</h3>
            <ol className={cn("mt-2 grid gap-2", top ? "justify-center" : "grid-cols-3")}>
              {t.ranks.map((r) => {
                const reached = r.position <= currentPosition;
                const before = !reached && r.position <= bestPosition;
                const state = r.position === currentPosition ? "You are here" : r.position === next ? "Next" : before ? "Reached before" : reached ? "Reached" : "Not reached yet";
                return (
                  <li
                    key={r.position}
                    data-rank={r.position}
                    aria-current={r.position === currentPosition ? "true" : undefined}
                    title={`${rankName(r)}: ${formatEur(r.mrr_cents)} a month ex-IVA · ${state}`}
                    className={cn(
                      "flex flex-col items-center rounded-lg border px-1 pt-1 pb-2.5 text-center",
                      r.position === currentPosition ? "border-gold/60 bg-gold/5" : r.position === next ? "border-dashed border-line-hi" : "border-transparent",
                    )}
                  >
                    <RankBadge position={r.position} size={top ? 200 : 104} dimmed={!reached} className="h-auto max-w-full" />
                    {top ? null : <span className="text-[13px] text-ink">Level {r.level}</span>}
                    <span className={cn("tabular text-[13px]", reached ? "text-gold" : "text-ink-dim")}>{formatEur(r.mrr_cents)}</span>
                    <span className={cn("text-[11px] text-ink-dim", state === "Not reached yet" && "sr-only")}>{state}</span>
                  </li>
                );
              })}
            </ol>
          </li>
        );
      })}
    </ol>
  );
}
