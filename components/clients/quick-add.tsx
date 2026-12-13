"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { quickAddLead } from "@/lib/clients/actions";
import { VERTICALS } from "@/lib/pipeline";

const QuickAddContext = createContext<{ open: () => void }>({ open: () => {} });
export const useQuickAdd = () => useContext(QuickAddContext);

const TOWNS = ["Marbella", "Estepona", "San Pedro de Alcántara", "Puerto Banús", "Benahavís", "Fuengirola", "Mijas", "Benalmádena", "Torremolinos", "Málaga", "Nerja", "Manilva", "Casares", "Sotogrande"];

export function QuickAddProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const open = useCallback(() => setOpen(true), []);
  const value = useMemo(() => ({ open }), [open]);
  return (
    <QuickAddContext.Provider value={value}>
      {children}
      {isOpen ? <QuickAddDrawer onClose={() => setOpen(false)} /> : null}
    </QuickAddContext.Provider>
  );
}

export function QuickAddButton({ variant = "secondary", size = "md", className }: Pick<ButtonProps, "variant" | "size" | "className">) {
  const { open } = useQuickAdd();
  return (
    <Button variant={variant} size={size} onClick={open} className={className}>
      <span aria-hidden className="tabular">+</span> Quick add
    </Button>
  );
}

function QuickAddDrawer({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [track, setTrack] = useState<"A" | "B">("A");
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    setError(null);
    start(async () => {
      const res = await quickAddLead({
        business_name: String(fd.get("business_name") ?? ""),
        phone: String(fd.get("phone") ?? ""),
        vertical: String(fd.get("vertical") ?? "other") as (typeof VERTICALS)[number]["id"],
        town: String(fd.get("town") ?? ""),
        track,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast({ tone: "ok", title: `${fd.get("business_name")} added as a lead`, body: `Track ${track}. Open it from the pipeline.` });
      router.refresh();
      if (fd.get("another") === "1") {
        formRef.current?.reset();
        formRef.current?.querySelector<HTMLInputElement>("input[name=business_name]")?.focus();
      } else {
        onClose();
      }
    });
  }

  return (
    <Drawer open onClose={onClose} title="Quick add lead" description="Five fields. Everything else can wait." width="min(440px, 100vw)">
      <form ref={formRef} onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <Input label="Business name" name="business_name" required autoComplete="off" autoCapitalize="words" enterKeyHint="next" maxLength={120} autoFocus />
        <Input label="Phone or WhatsApp" name="phone" type="tel" inputMode="tel" autoComplete="off" placeholder="+34 600 000 000" enterKeyHint="next" />
        <Select label="Vertical" name="vertical" defaultValue="renovation" options={VERTICALS.map((v) => ({ value: v.id, label: v.label }))} />
        <Input label="Town" name="town" list="quick-add-towns" autoComplete="off" autoCapitalize="words" enterKeyHint="done" maxLength={80} />
        <datalist id="quick-add-towns">
          {TOWNS.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <fieldset>
          <legend className="label mb-1.5">Track</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["A", "A · Walk-in"],
                ["B", "B · Sniper demo"],
              ] as const
            ).map(([id, label]) => (
              <label
                key={id}
                className={cn(
                  "flex h-12 cursor-pointer items-center justify-center rounded-xs border text-[14px] has-[:focus-visible]:outline has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-signal",
                  track === id ? "border-signal bg-signal/10 text-ink" : "border-line-hi text-ink-dim hover:text-ink",
                )}
              >
                <input type="radio" name="track" value={id} checked={track === id} onChange={() => setTrack(id)} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        {error ? (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        ) : null}
        <div className="flex flex-col gap-2 pt-1">
          <Button type="submit" variant="primary" size="lg" loading={pending}>
            Add lead
          </Button>
          <button type="submit" name="another" value="1" className="h-10 rounded-xs text-[13px] text-ink-dim hover:text-signal" disabled={pending}>
            Add and start another
          </button>
          <Link href="/pipeline" onClick={onClose} className="self-center rounded-xs text-[12px] text-ink-dim hover:text-signal">
            Open the pipeline
          </Link>
        </div>
      </form>
    </Drawer>
  );
}
