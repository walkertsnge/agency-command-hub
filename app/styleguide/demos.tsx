"use client";

import { useState } from "react";
import { usePalette } from "@/components/shell/command-palette";
import { RankUp } from "@/components/rank/rank-up";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import type { Rank } from "@/lib/ranks";

export function DrawerDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open drawer</Button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Quick add lead"
        description="Focus is trapped inside; Escape or the backdrop closes it."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => setOpen(false)}>
              Save lead
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Input label="Business name" placeholder="Costa Pools S.L." />
          <Input label="Phone or WhatsApp" type="tel" placeholder="+34 600 000 000" />
          <Select
            label="Vertical"
            defaultValue=""
            placeholder="Choose a vertical"
            options={[
              { value: "renovation", label: "Renovation, pools, kitchens" },
              { value: "clinic", label: "Private clinic" },
            ]}
          />
        </div>
      </Drawer>
    </>
  );
}

export function ToastDemo() {
  const toast = useToast();
  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => toast({ tone: "info", title: "Intake link copied", body: "Paste it into WhatsApp." })}>Info toast</Button>
      <Button onClick={() => toast({ tone: "ok", title: "Payment recorded", body: "€745 deposit, factura 2026-014." })}>Success toast</Button>
      <Button onClick={() => toast({ tone: "warn", title: "Mandate missing", body: "Moved to Won without a SEPA mandate." })}>Warning toast</Button>
      <Button variant="danger" onClick={() => toast({ tone: "danger", title: "Deploy failed", body: "costapools.es: build error on main." })}>
        Error toast
      </Button>
    </div>
  );
}

export function PaletteDemo() {
  const { open } = usePalette();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="primary" onClick={open}>
        Open command palette
      </Button>
      <span className="text-[13px] text-ink-dim">
        or press <kbd className="tabular border border-line-hi px-1">Ctrl K</kbd> / <kbd className="tabular border border-line-hi px-1">⌘K</kbd>. Inside the hub,{" "}
        <kbd className="tabular border border-line-hi px-1">G</kbd> then a letter jumps to a section.
      </span>
    </div>
  );
}

export function ReplayBoot() {
  return (
    <Button
      onClick={() => {
        try {
          sessionStorage.removeItem("hub.booted");
        } catch {}
        // A full load is required: the boot decision runs before first paint (lib/boot-script.ts).
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = "/";
      }}
    >
      Replay boot sequence
    </Button>
  );
}

/** The full-screen moment for a new rank, as often as you like. */
export function RankUpDemo({ rank, next }: { rank: Rank; next: Rank | null }) {
  const [runs, setRuns] = useState(0);
  return (
    <>
      <Button onClick={() => setRuns(runs + 1)}>Play the rank-up</Button>
      {runs ? <RankUp key={runs} id={`demo-${runs}`} rank={rank} next={next} remember={false} /> : null}
    </>
  );
}
