import type { ReactNode } from "react";

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
      <div>
        {eyebrow ? <p className="tabular mb-2 text-[11px] tracking-[0.2em] text-ink-dim uppercase">{eyebrow}</p> : null}
        <h1 className="text-[32px] leading-tight text-ink">{title}</h1>
        {description ? <p className="mt-1 max-w-prose text-ink-dim">{description}</p> : null}
      </div>
      {actions ? <div className="flex gap-2">{actions}</div> : null}
    </header>
  );
}
