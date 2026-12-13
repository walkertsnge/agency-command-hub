"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

const tabClass = (active: boolean) =>
  cn(
    "relative -mb-px h-10 border-b px-3 text-[14px] whitespace-nowrap transition-colors duration-150",
    active ? "border-signal text-ink" : "border-transparent text-ink-dim hover:text-ink",
  );

export type TabItem = { id: string; label: string; content: ReactNode; disabled?: boolean };

/** In-page tabs (ARIA tablist): arrow keys move between tabs, Home/End jump to the ends. */
export function Tabs({ items, defaultTab, label }: { items: TabItem[]; defaultTab?: string; label: string }) {
  const [active, setActive] = useState(defaultTab ?? items[0]?.id);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const base = useId();
  const enabled = items.filter((t) => !t.disabled);

  function onKeyDown(e: KeyboardEvent) {
    const i = enabled.findIndex((t) => t.id === active);
    const next =
      e.key === "ArrowRight" ? enabled[(i + 1) % enabled.length]
      : e.key === "ArrowLeft" ? enabled[(i - 1 + enabled.length) % enabled.length]
      : e.key === "Home" ? enabled[0]
      : e.key === "End" ? enabled[enabled.length - 1]
      : null;
    if (!next) return;
    e.preventDefault();
    setActive(next.id);
    refs.current[next.id]?.focus();
  }

  return (
    <div>
      <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex gap-1 overflow-x-auto border-b border-line">
        {items.map((t) => {
          const selected = t.id === active;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[t.id] = el;
              }}
              role="tab"
              type="button"
              id={`${base}-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`${base}-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              disabled={t.disabled}
              onClick={() => setActive(t.id)}
              className={cn(tabClass(selected), "disabled:cursor-not-allowed disabled:text-ink-faint")}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {items.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${base}-panel-${t.id}`}
          aria-labelledby={`${base}-tab-${t.id}`}
          hidden={t.id !== active}
          tabIndex={0}
          className="pt-5 focus-visible:outline-offset-4"
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}

export type TabLink = { href: string; label: string; exact?: boolean };

/** Tabs that are real links, so every tab has a stable, bookmarkable URL (client workspace). */
export function TabNav({ items, label }: { items: TabLink[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto border-b border-line">
      {items.map((t) => {
        const active = t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`);
        return (
          <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} className={cn(tabClass(active), "inline-flex items-center")}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
