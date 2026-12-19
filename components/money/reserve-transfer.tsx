"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { parseEuros } from "@/lib/format";
import { recordTransfer } from "@/lib/money-actions";
import { dateInDays } from "@/lib/pipeline";

/** Notes money already moved to the reserve account. The hub never moves money itself. */
export function ReserveTransferButton({ suggestedCents }: { suggestedCents: number }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const cents = parseEuros(String(fd.get("amount")));
    setError(null);
    if (!cents || cents <= 0) return setError("Enter the amount you moved, like 250.");
    start(async () => {
      const res = await recordTransfer({ cents, movedOn: String(fd.get("movedOn")), note: String(fd.get("note") ?? "") });
      if (!res.ok) return setError(res.error);
      toast({ tone: "ok", title: "Transfer recorded" });
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Record transfer
      </Button>
      {open ? (
        <Drawer open onClose={() => setOpen(false)} title="Record a reserve transfer" description="After you move the money at your bank. This only updates the figure here.">
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <Input label="Amount moved, €" name="amount" inputMode="decimal" autoComplete="off" defaultValue={suggestedCents > 0 ? (suggestedCents / 100).toFixed(2) : ""} error={error ?? undefined} />
            <Input label="Date" name="movedOn" type="date" defaultValue={dateInDays(0)} max={dateInDays(0)} />
            <Input label="Note" name="note" maxLength={300} autoComplete="off" />
            <Button type="submit" variant="primary" loading={pending}>
              Record transfer
            </Button>
          </form>
        </Drawer>
      ) : null}
    </>
  );
}
