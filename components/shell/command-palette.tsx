"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useQuickAdd } from "@/components/clients/quick-add";
import { cn } from "@/lib/cn";
import { wrapTab } from "@/lib/focus-trap";
import { NAV } from "@/lib/nav";
import { searchHub, type SearchHit } from "@/lib/search/actions";

type Command = { id: string; group: string; label: string; detail?: string; href?: string; hint?: string; run?: "quick-add" };

const PaletteContext = createContext<{ open: () => void; close: () => void }>({ open: () => {}, close: () => {} });
export const usePalette = () => useContext(PaletteContext);

const NAV_COMMANDS: Command[] = [
  { id: "action-quick-add", group: "Actions", label: "Quick add lead", hint: "N", run: "quick-add" },
  ...NAV.map((n) => ({ id: `nav-${n.href}`, group: "Go to", label: n.label, href: n.href, hint: `G ${n.key.toUpperCase()}` })),
];

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

/** Provides the palette and the global shortcuts: Ctrl/⌘K opens it, "g" then a letter jumps to a section. */
export function PaletteProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const router = useRouter();
  const quickAdd = useQuickAdd();
  const open = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    let leader = 0;
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
        return;
      }
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "g") {
        leader = performance.now();
        return;
      }
      if (leader && performance.now() - leader < 1000) {
        const item = NAV.find((n) => n.key === e.key.toLowerCase());
        leader = 0;
        if (item) {
          e.preventDefault();
          router.push(item.href);
        }
        return;
      }
      // "n" opens quick add, unless a dialog is already open.
      if (e.key === "n" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        quickAdd.open();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, quickAdd]);

  const value = useMemo(() => ({ open, close }), [open, close]);
  return (
    <PaletteContext.Provider value={value}>
      {children}
      <CommandPalette open={isOpen} onClose={close} />
    </PaletteContext.Provider>
  );
}

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const quickAdd = useQuickAdd();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      inputRef.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  // Debounced server search; navigation commands filter locally.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const timer = setTimeout(() => {
      startTransition(async () => setHits(await searchHub(term)));
    }, 150);
    return () => clearTimeout(timer);
  }, [q]);

  const term = q.trim();
  const commands = useMemo<Command[]>(() => {
    const t = term.toLowerCase();
    const nav = t ? NAV_COMMANDS.filter((c) => c.label.toLowerCase().includes(t)) : NAV_COMMANDS;
    return [...nav, ...(term.length >= 2 ? hits : [])];
  }, [term, hits]);

  const groups = useMemo(() => {
    const map = new Map<string, Command[]>();
    for (const c of commands) map.set(c.group, [...(map.get(c.group) ?? []), c]);
    return [...map.entries()];
  }, [commands]);

  const activeIndex = Math.min(active, Math.max(0, commands.length - 1));
  const activeCmd = commands[activeIndex];
  const optionId = (c: Command) => `${listId}-${c.id}`;

  function reset() {
    setQ("");
    setHits([]);
    setActive(0);
  }

  function choose(c: Command | undefined) {
    if (!c) return;
    onClose();
    reset();
    if (c.run === "quick-add") quickAdd.open();
    else if (c.href) router.push(c.href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (commands.length ? (i + 1) % commands.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (commands.length ? (i - 1 + commands.length) % commands.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(activeCmd);
    }
  }

  useEffect(() => {
    if (activeCmd) document.getElementById(optionId(activeCmd))?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCmd?.id]);

  let flat = -1;
  return (
    <dialog
      ref={dialogRef}
      aria-label="Command palette"
      onKeyDown={wrapTab}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
        reset();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
          reset();
        }
      }}
      className="palette mx-auto mt-[12vh] w-[min(640px,calc(100vw-2rem))] border border-line-hi bg-surface p-0 text-ink"
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <svg aria-hidden viewBox="0 0 16 16" className="size-4 shrink-0 text-ink-dim">
          <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <path d="M11 11l4 4" stroke="currentColor" strokeWidth="1.2" />
        </svg>
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeCmd ? optionId(activeCmd) : undefined}
          aria-label="Search clients, sites, payments and pages"
          placeholder="Search clients, sites, factura numbers, pages…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="h-12 flex-1 bg-transparent text-[15px] text-ink placeholder:text-ink-dim focus:outline-none"
        />
        {pending ? <span className="tabular text-[11px] text-ink-dim">searching</span> : null}
        <kbd className="tabular text-[11px] text-ink-dim">Esc</kbd>
      </div>
      <div id={listId} role="listbox" aria-label="Results" className="max-h-[50vh] overflow-y-auto py-1">
        {groups.map(([group, items]) => (
          <div key={group} role="group" aria-label={group}>
            <p aria-hidden className="tabular px-4 pt-3 pb-1 text-[11px] tracking-wider text-ink-dim uppercase">
              {group}
            </p>
            {items.map((c) => {
              flat += 1;
              const index = flat;
              const selected = index === activeIndex;
              return (
                <div
                  key={c.id}
                  id={optionId(c)}
                  role="option"
                  aria-selected={selected}
                  onMouseMove={() => setActive(index)}
                  onClick={() => choose(c)}
                  className={cn("relative flex cursor-pointer items-center justify-between gap-3 px-4 py-2", selected ? "bg-surface-2 text-ink" : "text-ink-dim")}
                >
                  {selected ? <span aria-hidden className="absolute inset-y-1 left-0 w-px bg-signal" /> : null}
                  <span className="min-w-0 truncate">
                    <span className="text-[14px]">{c.label}</span>
                    {c.detail ? <span className="ml-2 text-[12px] text-ink-dim">{c.detail}</span> : null}
                  </span>
                  {c.hint ? <kbd className="tabular shrink-0 text-[11px] text-ink-dim">{c.hint}</kbd> : null}
                </div>
              );
            })}
          </div>
        ))}
        {commands.length === 0 ? (
          <p className="px-4 py-6 text-center text-[14px] text-ink-dim">{pending ? "Searching…" : `Nothing matches “${term}”.`}</p>
        ) : null}
      </div>
    </dialog>
  );
}
