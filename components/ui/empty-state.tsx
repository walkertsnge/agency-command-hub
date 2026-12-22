import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { ThemeArt } from "./theme-art";

/**
 * Honest empty state: says what is missing and, when possible, the next step.
 * `art` names a spot illustration in public/theme/empty/<art>.webp (160px wide, 70% opacity); when the file
 * is missing nothing is drawn and the words carry the state.
 */
export function EmptyState({
  title = "No data yet",
  children,
  action,
  art,
  compact = false,
  className,
}: {
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  art?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-start gap-4 rounded-lg border border-dashed border-line-hi", compact ? "px-4 py-6" : "px-6 py-8", className)}>
      {art ? <ThemeArt src={`/theme/empty/${art}.webp`} className="w-[160px] opacity-70" /> : null}
      <h3 className={cn("font-medium text-ink", compact ? "text-[16px]" : "text-[20px]")}>{title}</h3>
      {children ? <div className="max-w-prose text-[14px] text-ink-dim">{children}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
