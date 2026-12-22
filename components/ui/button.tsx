import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "border-ink bg-ink text-bg hover:border-ink-dim hover:bg-ink-dim", // solid white slab, black text: the one main action
  secondary: "border-glass-edge-hi bg-glass text-ink hover:border-amber hover:bg-glass-2",
  ghost: "border-transparent bg-transparent text-ink-dim hover:bg-amber-soft hover:text-ink",
  danger: "border-line-hi bg-transparent text-danger hover:bg-transparent",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-4 text-[14px]",
  md: "h-10 px-4 text-[14px]",
  lg: "h-12 px-6 text-[16px]", // thumb-sized, for phone use on the street
};

export type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
};

export function Button({ variant = "secondary", size = "md", loading = false, className, children, disabled, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex pointer-coarse:min-h-11 items-center justify-center gap-2 rounded-xs border font-medium whitespace-nowrap",
        "transition-[color,background-color,border-color,box-shadow] duration-(--dur-hover) ease-out",
        "disabled:cursor-not-allowed disabled:border-line disabled:bg-transparent disabled:text-ink-faint",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}

function Spinner() {
  return (
    <span aria-hidden className="size-3 animate-spin [animation-timing-function:var(--ease)] rounded-full border border-current border-t-transparent motion-reduce:animate-none" />
  );
}
