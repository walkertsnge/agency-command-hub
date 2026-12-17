import { cn } from "@/lib/cn";

export type Status = "ok" | "warn" | "danger" | "info" | "neutral";

const tone: Record<Status, string> = {
  ok: "text-ok border-ok/35 bg-ok/5",
  warn: "text-warn border-warn/40 bg-warn/5",
  danger: "text-danger border-danger/40 bg-danger/5",
  info: "text-amber border-amber/40 bg-amber/5",
  neutral: "text-ink-dim border-line-hi",
};

/** Every status shows a glyph and a word: ● healthy, ▲ due soon or degraded, ■ overdue or down. */
export const STATUS_GLYPH: Record<Status, string> = { ok: "●", warn: "▲", danger: "■", info: "◆", neutral: "○" };

/** Status colour is never the only signal: the glyph and the label carry the meaning. */
export function StatusPill({ status, children, pulse = false, className }: { status: Status; children: React.ReactNode; pulse?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "tabular inline-flex h-6 items-center gap-1.5 rounded-pill border px-2.5 text-[12px] whitespace-nowrap",
        tone[status],
        className,
      )}
    >
      {/* Drawn by CSS (content with empty alt text): seen, but not part of the text or the accessible name. */}
      <span aria-hidden data-glyph={STATUS_GLYPH[status]} className={cn("status-glyph text-[9px] leading-none", pulse && "animate-pulse motion-reduce:animate-none")} />
      {children}
    </span>
  );
}
