import { cn } from "@/lib/cn";

export type Status = "ok" | "warn" | "danger" | "info" | "neutral";

const tone: Record<Status, string> = {
  ok: "text-ok border-ok/40",
  warn: "text-warn border-warn/40",
  danger: "text-danger border-danger/40",
  info: "text-signal border-signal/40",
  neutral: "text-ink-dim border-line-hi",
};

/** Status colour is never the only signal: the label always carries the meaning. */
export function StatusPill({ status, children, pulse = false, className }: { status: Status; children: React.ReactNode; pulse?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "tabular inline-flex h-6 items-center gap-1.5 rounded-xs border px-2 text-[12px] whitespace-nowrap",
        tone[status],
        className,
      )}
    >
      <span aria-hidden className={cn("size-1.5 bg-current", pulse && "animate-pulse motion-reduce:animate-none")} />
      {children}
    </span>
  );
}
