import Image from "next/image";
import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { badgeSrc, metalOf, type Rank } from "@/lib/ranks";

/** A rank badge. Decorative by default: the rank's name is always written next to it. Dimmed means not reached yet. */
export function RankBadge({ position, size, dimmed = false, alt = "", priority = false, className }: { position: number; size: number; dimmed?: boolean; alt?: string; priority?: boolean; className?: string }) {
  return (
    <Image
      src={badgeSrc(position, size <= 80)}
      width={size}
      height={size}
      alt={alt}
      unoptimized
      priority={priority}
      className={cn("rank-mono shrink-0 select-none", dimmed && "opacity-35 grayscale", className)}
    />
  );
}

/** A level gem like the three under each badge: lit once reached, a dark socket until then. */
function Gem({ lit }: { lit: boolean }) {
  return <span aria-hidden className={cn("rank-gem", lit && "rank-gem-lit")} />;
}

/**
 * Progress to the next rank, made of the badge's material: a bevelled rail in the tier's metal with cut ends, filled
 * with that metal, between the gem of the rank you hold (lit) and the next one's (a socket in its own metal).
 */
export function RankBar({ progress, label, from, to, className }: { progress: number; label: string; from: Rank | null; to: Rank; className?: string }) {
  const pct = Math.round(progress * 100);
  const m = metalOf(from ?? to);
  const n = metalOf(to);
  const style = { "--metal": m.metal, "--metal-hi": m.light, "--face": m.face, "--gem": m.gem, "--glow": m.glow } as CSSProperties;
  const next = { "--metal": n.metal, "--metal-hi": n.light, "--face": n.face, "--gem": n.gem, "--glow": n.glow } as CSSProperties;
  return (
    <div className={cn("rank-mono flex items-center gap-1.5", className)} style={style}>
      <Gem lit={!!from} />
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="rank-rail">
        <div className="rank-track">
          <div className="rank-fill plan-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <span style={next} className="contents">
        <Gem lit={false} />
      </span>
    </div>
  );
}
