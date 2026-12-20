import Image from "next/image";
import { cn } from "@/lib/cn";
import { badgeSrc } from "@/lib/ranks";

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
      className={cn("shrink-0 select-none", dimmed && "opacity-35 grayscale", className)}
    />
  );
}

/** Progress to the next rank, in gold because it is money. */
export function RankBar({ progress, label, className }: { progress: number; label: string; className?: string }) {
  const pct = Math.round(progress * 100);
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className={cn("h-2 overflow-hidden rounded-pill bg-line-hi", className)}>
      <div className="plan-fill h-full rounded-pill bg-gold" style={{ width: `${pct}%` }} />
    </div>
  );
}
