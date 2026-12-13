import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "border-signal bg-signal/10 text-signal hover:bg-signal/20",
  secondary: "border-line-hi bg-surface text-ink hover:border-ink-dim hover:bg-surface-2",
  ghost: "border-transparent bg-transparent text-ink-dim hover:bg-surface-2 hover:text-ink",
  danger: "border-danger/70 bg-danger/10 text-danger hover:bg-danger/20",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-10 px-4 text-[14px]",
  lg: "h-12 px-5 text-[15px]", // thumb-sized, for phone use on the street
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
        "inline-flex items-center justify-center gap-2 rounded-xs border font-medium whitespace-nowrap",
        "transition-colors duration-150 ease-out",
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
    <span aria-hidden className="size-3 animate-spin border border-current border-t-transparent motion-reduce:animate-none" />
  );
}
