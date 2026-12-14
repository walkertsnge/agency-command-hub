"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { QuickAddButton, useQuickAdd } from "@/components/clients/quick-add";
import { Drawer } from "@/components/ui/drawer";
import { cn } from "@/lib/cn";
import { isActive, NAV } from "@/lib/nav";
import { usePalette } from "./command-palette";

type RailProps = {
  user: { name: string; role: string };
  openAlerts: number | null;
};

function NavList({ id, onNavigate }: { id: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="flex flex-col py-2">
      {NAV.map((item) => {
        const active = isActive(pathname, item);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-9 items-center px-4 text-[14px] transition-colors duration-150",
                active ? "bg-surface-2 text-ink" : "text-ink-dim hover:bg-surface-2 hover:text-ink",
              )}
            >
              {active ? (
                <motion.span aria-hidden layoutId={`${id}-active`} transition={{ type: "spring", stiffness: 520, damping: 42 }} className="absolute inset-y-1.5 left-0 w-px bg-signal" />
              ) : null}
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function SearchButton({ className }: { className?: string }) {
  const { open } = usePalette();
  return (
    <button
      type="button"
      onClick={open}
      className={cn(
        "flex h-9 items-center justify-between gap-2 rounded-xs border border-line bg-bg px-3 text-[13px] text-ink-dim transition-colors hover:border-line-hi hover:text-ink",
        className,
      )}
    >
      <span>Search</span>
      <kbd className="tabular text-[11px] text-ink-dim">Ctrl K</kbd>
    </button>
  );
}

function AlertsLink({ count }: { count: number | null }) {
  const label = count == null ? "Alerts: unavailable" : `${count} open alert${count === 1 ? "" : "s"}`;
  return (
    <Link
      href="/#alerts"
      aria-label={label}
      title={count == null ? undefined : "Source: alerts (unresolved, not snoozed)"}
      className="flex h-9 items-center justify-between px-4 text-[13px] text-ink-dim hover:bg-surface-2 hover:text-ink"
    >
      <span>Alerts</span>
      <span
        className={cn(
          "tabular min-w-6 border px-1.5 text-center text-[12px]",
          count && count > 0 ? "border-warn/50 text-warn" : "border-line-hi text-ink-dim",
        )}
      >
        {count ?? "–"}
      </span>
    </Link>
  );
}

function UserBlock({ user }: { user: RailProps["user"] }) {
  return (
    <div className="border-t border-line px-4 py-3 text-[12px]">
      <p className="truncate text-ink">{user.name}</p>
      <p className="tabular text-ink-dim" data-testid="role">
        {user.role}
      </p>
      <form action="/auth/signout" method="post" className="mt-2">
        <button type="submit" className="rounded-xs text-ink-dim hover:text-signal">
          Sign out
        </button>
      </form>
    </div>
  );
}

function MobileQuickAdd() {
  const { open } = useQuickAdd();
  return (
    <button
      type="button"
      onClick={open}
      aria-label="Quick add lead"
      className="grid size-11 place-items-center rounded-xs border border-signal/60 text-signal hover:bg-signal/10"
    >
      <svg aria-hidden viewBox="0 0 12 12" className="size-3">
        <path d="M6 0v12M0 6h12" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    </button>
  );
}

const Wordmark = () => (
  <Link href="/" className="tabular block px-4 py-4 text-[12px] tracking-[0.2em] text-ink-dim hover:text-ink">
    COMMAND HUB
  </Link>
);

/** Persistent left rail on desktop; a top bar with a menu drawer below 1024px. */
export function Rail({ user, openAlerts }: RailProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <nav aria-label="Main" className="sticky top-0 hidden h-dvh w-(--rail-width) shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <div className="border-b border-line">
          <Wordmark />
        </div>
        <div className="flex flex-col gap-2 px-3 pt-3">
          <SearchButton className="w-full" />
          <QuickAddButton size="sm" className="w-full" />
        </div>
        <div className="flex-1 overflow-y-auto">
          <NavList id="rail" />
        </div>
        <div className="border-t border-line py-1">
          <AlertsLink count={openAlerts} />
        </div>
        <UserBlock user={user} />
      </nav>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface px-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
          aria-expanded={menuOpen}
          className="grid size-11 place-items-center rounded-xs text-ink-dim hover:bg-surface-2 hover:text-ink"
        >
          <svg aria-hidden viewBox="0 0 16 12" className="h-3 w-4">
            <path d="M0 1h16M0 6h16M0 11h16" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </button>
        <span className="tabular flex-1 text-[12px] tracking-[0.2em] text-ink-dim">COMMAND HUB</span>
        <MobileQuickAdd />
        <SearchButton />
      </header>
      {/* Mounted only while open, so the user block is never in the page twice. */}
      {menuOpen ? (
        <Drawer open onClose={() => setMenuOpen(false)} title="Menu" side="left" width="min(300px, 85vw)">
          <nav aria-label="Main (mobile)" className="-mx-5 -my-5">
            <NavList id="menu" onNavigate={() => setMenuOpen(false)} />
            <div className="border-t border-line py-1">
              <AlertsLink count={openAlerts} />
            </div>
            <UserBlock user={user} />
          </nav>
        </Drawer>
      ) : null}
    </>
  );
}
