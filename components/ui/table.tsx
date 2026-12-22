import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Dense data table on glass: hairline rows, no zebra, numbers right-aligned in mono. The wrapper scrolls
 * sideways on phones, so it is a focusable region that keyboard users can scroll too.
 */
export function Table({ className, caption, children, ...props }: ComponentProps<"table"> & { caption?: ReactNode }) {
  return (
    <div role="region" aria-label={typeof caption === "string" ? caption : "Table"} tabIndex={0} className="glass w-full overflow-x-auto">
      <table className={cn("w-full border-collapse text-left text-[14px]", className)} {...props}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        {children}
      </table>
    </div>
  );
}

export function THead(props: ComponentProps<"thead">) {
  return <thead {...props} />;
}

export function TBody(props: ComponentProps<"tbody">) {
  return <tbody {...props} />;
}

export function Tr({ className, interactive = false, ...props }: ComponentProps<"tr"> & { interactive?: boolean }) {
  return (
    <tr
      className={cn(
        "border-b border-line last:border-b-0",
        interactive && "transition-colors duration-150 hover:bg-amber-soft focus-within:bg-amber-soft",
        className,
      )}
      {...props}
    />
  );
}

type SortDir = "ascending" | "descending" | "none";

export function Th({
  className,
  numeric = false,
  sort,
  onSort,
  children,
  ...props
}: ComponentProps<"th"> & { numeric?: boolean; sort?: SortDir; onSort?: () => void }) {
  const content = onSort ? (
    <button type="button" onClick={onSort} className="inline-flex items-center gap-2 rounded-xs hover:text-ink">
      {children}
      <span aria-hidden className="tabular text-[12px]">
        {sort === "ascending" ? "▲" : sort === "descending" ? "▼" : "↕"}
      </span>
    </button>
  ) : (
    children
  );
  return (
    <th
      scope="col"
      aria-sort={onSort ? (sort ?? "none") : undefined}
      className={cn(
        "border-b border-line-hi px-4 py-2 text-[12px] font-medium text-ink-dim",
        numeric && "text-right",
        className,
      )}
      {...props}
    >
      {content}
    </th>
  );
}

export function Td({ className, numeric = false, ...props }: ComponentProps<"td"> & { numeric?: boolean }) {
  return <td className={cn("px-4 py-2 align-middle", numeric && "tabular text-right", className)} {...props} />;
}

/** A single full-width row for "nothing here yet". */
export function TEmpty({ colSpan, children = "No data yet" }: { colSpan: number; children?: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-8 text-center text-ink-dim">
        {children}
      </td>
    </tr>
  );
}
