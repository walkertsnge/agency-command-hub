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
                "relative mx-2 flex h-10 items-center rounded-xs px-3 text-[14px] transition-colors duration-(--dur-hover)",
                active ? "bg-amber-soft text-ink" : "text-ink-dim hover:bg-amber/5 hover:text-ink",
              )}
            >
              {active ? (
                <motion.span aria-hidden layoutId={`${id}-active`} transition={{ type: "spring", stiffness: 380, damping: 36, mass: 0.9 }} className="absolute inset-y-2.5 left-0 w-0.5 rounded-pill bg-amber shadow-[0_0_12px_0_var(--amber-glow)]" />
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
        "flex h-10 items-center justify-between gap-2 rounded-xs border border-glass-edge bg-bg-deep/40 px-3 text-[13px] text-ink-dim transition-colors hover:border-glass-edge-hi hover:text-ink",
        className,
      )}
    >
      <span>Search</span>
      <kbd className="tabular text-[11px] text-ink-dim">Ctrl K</kbd>
    </button>
  );
}

function AlertsLink({ count }: { count: number | null }) {
  // No aria-label: the name is the visible text plus a hidden word, so voice control can say what it sees.
  return (
    <Link
      href="/#alerts"
      title={count == null ? undefined : "Source: alerts (unresolved, not snoozed)"}
      className="mx-2 flex h-10 items-center justify-between rounded-xs px-3 text-[13px] text-ink-dim hover:bg-amber/5 hover:text-ink"
    >
      <span>Alerts</span>{" "}
      <span
        className={cn(
          "tabular min-w-6 rounded-pill border px-1.5 text-center text-[12px]",
          count && count > 0 ? "border-warn/50 text-warn" : "border-line-hi text-ink-dim",
        )}
      >
        {count ?? "–"}
      </span>
      <span className="sr-only">{count == null ? " unavailable" : " open"}</span>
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
        <button type="submit" className="rounded-xs text-ink-dim hover:text-amber">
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
      className="grid size-11 place-items-center rounded-xs border border-amber/60 bg-amber-soft text-amber hover:bg-amber/25"
    >
      <svg aria-hidden viewBox="0 0 12 12" className="size-3">
        <path d="M6 0v12M0 6h12" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    </button>
  );
}

const Wordmark = () => (
  <Link href="/" className="mx-2 my-2 flex h-10 items-center gap-2.5 rounded-xs px-3 text-[14px] font-medium tracking-[-0.01em] text-ink hover:text-amber">
    <span aria-hidden className="size-2 rounded-full bg-amber shadow-[0_0_10px_1px_var(--amber-glow)]" />
    Command Hub
  </Link>
);

/** Persistent left rail on desktop; a top bar with a menu drawer below 1024px. */
export function Rail({ user, openAlerts }: RailProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <nav aria-label="Main" className="sticky top-0 z-20 hidden h-dvh w-(--rail-width) shrink-0 flex-col border-r border-glass-edge bg-glass backdrop-blur-[28px] backdrop-saturate-[1.35] lg:flex">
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

      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-glass-edge bg-glass px-2 backdrop-blur-[28px] backdrop-saturate-[1.35] lg:hidden">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
          aria-expanded={menuOpen}
          className="grid size-11 place-items-center rounded-xs text-ink-dim hover:bg-amber-soft hover:text-ink"
        >
          <svg aria-hidden viewBox="0 0 16 12" className="h-3 w-4">
            <path d="M0 1h16M0 6h16M0 11h16" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </button>
        <span className="flex-1 text-[14px] font-medium text-ink">Command Hub</span>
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
