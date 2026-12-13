import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Honest empty state: says what is missing and, when possible, the next step. */
export function EmptyState({ title = "No data yet", children, action, className }: { title?: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-start gap-3 border border-dashed border-line-hi px-6 py-10", className)}>
      <span aria-hidden className="tabular text-[11px] tracking-widest text-ink-dim">
        {"// EMPTY"}
      </span>
      <h3 className="text-lg text-ink">{title}</h3>
      {children ? <div className="max-w-prose text-ink-dim">{children}</div> : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
