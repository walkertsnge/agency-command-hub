"use client";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { resolveAppError } from "@/lib/settings-actions";

export function ResolveErrorButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <Button
      size="sm"
      variant="ghost"
      loading={pending}
      onClick={() =>
        start(async () => {
          const res = await resolveAppError(id);
          toast(res.ok ? { tone: "ok", title: "Marked fixed" } : { tone: "danger", title: res.error });
        })
      }
    >
      Mark fixed
    </Button>
  );
}
