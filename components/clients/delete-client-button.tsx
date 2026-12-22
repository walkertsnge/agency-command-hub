"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { useToast } from "@/components/ui/toast";
import { deleteClient } from "@/lib/clients/actions";

/** Owner only: the page decides whether to show it, the server and the database check again. */
export function DeleteClientButton({ clientId, name }: { clientId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const remove = () =>
    start(async () => {
      setError(null);
      try {
        const res = await deleteClient(clientId);
        if (!res.ok) return setError(res.error);
        toast(
          res.data.filesLeft
            ? { tone: "warn", title: `${name} deleted`, body: "Some of their uploaded files could not be removed from storage." }
            : { tone: "ok", title: `${name} deleted` },
        );
        router.replace("/clients");
        router.refresh();
      } catch {
        setError("Check your connection, then reload to see whether it went through.");
      }
    });

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        className="ml-auto hover:text-danger"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Delete client
      </Button>
      <Drawer open={open} onClose={() => !pending && setOpen(false)} title={`Delete ${name}?`} description="This cannot be undone.">
        <div className="flex flex-col gap-4 text-[14px] text-ink-dim">
          <p>It removes the client and everything kept under them: contacts, touches, intake answers, uploaded files, sites and their checklists, reports and unsigned proposals. Links you sent them stop working.</p>
          <p>The approval log keeps a line saying who deleted them and when. Clients with payments, a subscription or an accepted proposal cannot be deleted.</p>
          <p>If they only said no for now, use Move stage and choose Parked or Lost. That keeps the history.</p>
          {error ? (
            <p role="alert" className="text-danger">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button onClick={() => setOpen(false)} disabled={pending}>
              Keep client
            </Button>
            <Button variant="danger" loading={pending} onClick={remove}>
              Delete for good
            </Button>
          </div>
        </div>
      </Drawer>
    </>
  );
}
