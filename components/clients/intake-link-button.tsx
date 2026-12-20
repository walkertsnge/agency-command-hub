"use client";

import { useState, useTransition } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { useToast } from "@/components/ui/toast";
import { intakeLink } from "@/lib/clients/actions";
import { whatsappLink } from "@/lib/pipeline";

type Link = { url: string; expiresAt: string; whatsapp: string | null; business: string };

/** Copies the client's intake link and offers a prefilled WhatsApp. Sending stays a human click. */
export function IntakeLinkButton({ clientId, variant = "secondary", size = "sm" }: { clientId: string } & Pick<ButtonProps, "variant" | "size">) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [link, setLink] = useState<Link | null>(null);

  function open() {
    start(async () => {
      const res = await intakeLink(clientId);
      if (!res.ok) {
        toast({ tone: "danger", title: "Could not create the intake link", body: res.error });
        return;
      }
      setLink(res.data);
      try {
        await navigator.clipboard.writeText(res.data.url);
        toast({ tone: "info", title: "Intake link copied", body: "Paste it into WhatsApp or email." });
      } catch {
        // Clipboard can be blocked; the drawer still shows the link to copy by hand.
      }
    });
  }

  const message = link ? `Hi ${link.business}, here is the form for your new website. It takes about 15 minutes and saves as you go: ${link.url}` : "";

  return (
    <>
      <Button variant={variant} size={size} onClick={open} loading={pending}>
        Send intake link
      </Button>
      {link ? (
        <Drawer open onClose={() => setLink(null)} title="Intake link" description={`Valid until ${new Date(link.expiresAt).toLocaleDateString("en-IE", { day: "numeric", month: "long", timeZone: "Europe/Madrid" })}. Saves as the client goes.`}>
          <div className="flex flex-col gap-5">
            <label className="flex flex-col gap-1.5">
              <span className="label">Link</span>
              <input readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} data-testid="intake-url" className="tabular h-10 rounded-xs border border-line-hi bg-bg px-3 text-[13px] text-ink" />
            </label>
            <Button
              onClick={async () => {
                await navigator.clipboard.writeText(link.url).catch(() => {});
                toast({ tone: "info", title: "Intake link copied" });
              }}
            >
              Copy link
            </Button>
            <div className="border-t border-line pt-5">
              <p className="label mb-1.5">Prefilled WhatsApp</p>
              <p className="mb-3 border border-line bg-bg px-3 py-2 text-[14px] text-ink-dim">{message}</p>
              {link.whatsapp ? (
                <a
                  href={whatsappLink(link.whatsapp, message)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center rounded-xs border border-amber/60 bg-amber/10 px-4 text-[14px] text-amber hover:bg-amber/20"
                >
                  Open WhatsApp
                </a>
              ) : (
                <p className="text-[13px] text-ink-dim">Add a WhatsApp number on the Overview tab to open a prefilled chat.</p>
              )}
              <p className="mt-2 text-[12px] text-ink-dim">WhatsApp opens with the message ready; you press send.</p>
            </div>
          </div>
        </Drawer>
      ) : null}
    </>
  );
}
