"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { wrapTab } from "@/lib/focus-trap";

type DrawerProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  side?: "right" | "left";
  width?: string;
};

/**
 * Side drawer on the native modal <dialog>: the browser traps focus, makes the page
 * inert, closes on Escape and returns focus to the opener.
 */
export function Drawer({ open, onClose, title, description, children, footer, side = "right", width = "min(480px, 100vw)" }: DrawerProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onKeyDown={wrapTab}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // backdrop click
      }}
      style={{ width }}
      className={cn(
        "drawer glass-raised fixed m-0 my-4 h-[calc(100dvh-2rem)] max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-1rem)] p-0 text-ink",
        side === "right" ? "mr-2 ml-auto sm:mr-4" : "mr-auto ml-2 sm:ml-4",
      )}
      data-side={side}
    >
      <div className="flex h-full flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <h2 id={titleId} className="text-[20px] font-medium">
              {title}
            </h2>
            {description ? (
              <p id={descId} className="mt-0 text-[14px] text-ink-dim">
                {description}
              </p>
            ) : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 place-items-center rounded-xs text-ink-dim hover:bg-amber-soft hover:text-ink sm:size-9">
            <svg aria-hidden viewBox="0 0 10 10" className="size-2.5">
              <path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-6">{children}</div>
        {footer ? <footer className="flex justify-end gap-2 border-t border-line px-6 py-2">{footer}</footer> : null}
      </div>
    </dialog>
  );
}
