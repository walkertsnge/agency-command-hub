import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Dense data table: hairline rows, no zebra, numbers right-aligned in mono. */
export function Table({ className, caption, children, ...props }: ComponentProps<"table"> & { caption?: ReactNode }) {
  return (
    <div className="w-full overflow-x-auto border border-line bg-surface">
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
        interactive && "transition-colors duration-150 hover:bg-surface-2 focus-within:bg-surface-2",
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
    <button type="button" onClick={onSort} className="inline-flex items-center gap-1 rounded-xs hover:text-ink">
      {children}
      <span aria-hidden className="tabular text-[10px]">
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
        "border-b border-line-hi bg-surface px-3 py-2 text-[12px] font-normal text-ink-dim",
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
  return <td className={cn("px-3 py-2 align-middle", numeric && "tabular text-right", className)} {...props} />;
}

/** A single full-width row for "nothing here yet". */
export function TEmpty({ colSpan, children = "No data yet" }: { colSpan: number; children?: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-3 py-8 text-center text-ink-dim">
        {children}
      </td>
    </tr>
  );
}
