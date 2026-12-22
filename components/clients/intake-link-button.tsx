"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { intakeLink, quickAddLead, type ActionResult } from "@/lib/clients/actions";
import type { IntakeStatus } from "@/lib/clients/queries";
import { whatsappLink } from "@/lib/pipeline";

type IntakeLink = { url: string; expiresAt: string; whatsapp: string | null; business: string };

/**
 * Copies text that is still on its way from the server. Safari only allows a copy that starts inside
 * the click, so the clipboard gets the promise. Resolves to false when the browser blocks it.
 */
async function copyWhenReady(text: Promise<string>): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((t) => new Blob([t], { type: "text/plain" })) })]);
    } else {
      await navigator.clipboard.writeText(await text);
    }
    return true;
  } catch {
    return false;
  }
}

/** Fetches a link and copies it in the same click. Returns null (after a toast) when there is no link. */
function useIntakeCopy() {
  const toast = useToast();
  const [pending, setPending] = useState(false);

  async function copy(load: () => Promise<ActionResult<IntakeLink>>): Promise<{ link: IntakeLink; copied: boolean } | null> {
    setPending(true);
    try {
      const request = load();
      const copying = copyWhenReady(
        request.then((r) => {
          if (!r.ok) throw new Error(r.error);
          return r.data.url;
        }),
      );
      const res = await request;
      const copied = await copying;
      if (!res.ok) {
        toast({ tone: "danger", title: "Could not get the intake link", body: res.error });
        return null;
      }
      if (copied) toast({ tone: "info", title: `Intake link copied for ${res.data.business}`, body: "Paste it into WhatsApp or email." });
      return { link: res.data, copied };
    } catch {
      toast({ tone: "danger", title: "Could not get the intake link", body: "Check your connection and try again." });
      return null;
    } finally {
      setPending(false);
    }
  }

  return { copy, pending };
}

const validUntil = (link: IntakeLink) =>
  `Valid until ${new Date(link.expiresAt).toLocaleDateString("en-IE", { day: "numeric", month: "long", timeZone: "Europe/Madrid" })}. Saves as the client goes.`;

function LinkPanel({ link }: { link: IntakeLink }) {
  const toast = useToast();
  const message = `Hi ${link.business}, here is the form for your new website. It takes about 15 minutes and saves as you go: ${link.url}`;
  return (
    <div className="flex flex-col gap-6">
      <label className="flex flex-col gap-2">
        <span className="label">Link</span>
        <input readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} data-testid="intake-url" className="tabular h-10 rounded-xs border border-line-hi bg-bg px-4 text-[14px] text-ink" />
      </label>
      <Button
        onClick={async () => {
          const copied = await copyWhenReady(Promise.resolve(link.url));
          toast(copied ? { tone: "info", title: "Intake link copied" } : { tone: "warn", title: "Your browser blocked the copy", body: "Select the link above and copy it by hand." });
        }}
      >
        Copy link
      </Button>
      <div className="border-t border-line pt-6">
        <p className="label mb-2">Prefilled WhatsApp</p>
        <p className="mb-4 rounded-xs border border-line bg-bg px-4 py-2 text-[14px] break-words text-ink-dim">{message}</p>
        {link.whatsapp ? (
          <a
            href={whatsappLink(link.whatsapp, message)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 items-center rounded-xs border border-amber bg-amber-soft px-4 text-[14px] text-amber hover:bg-amber-soft"
          >
            Open WhatsApp
          </a>
        ) : (
          <p className="text-[14px] text-ink-dim">Add a WhatsApp number on the Overview tab to open a prefilled chat.</p>
        )}
        <p className="mt-2 text-[12px] text-ink-dim">WhatsApp opens with the message ready; you press send.</p>
      </div>
    </div>
  );
}

function LinkDrawer({ link, onClose }: { link: IntakeLink; onClose: () => void }) {
  return (
    <Drawer open onClose={onClose} title="Intake link" description={validUntil(link)}>
      <LinkPanel link={link} />
    </Drawer>
  );
}

/** Copies the client's intake link and offers a prefilled WhatsApp. Sending stays a human click. */
export function IntakeLinkButton({ clientId, variant = "secondary", size = "sm" }: { clientId: string } & Pick<ButtonProps, "variant" | "size">) {
  const { copy, pending } = useIntakeCopy();
  const [link, setLink] = useState<IntakeLink | null>(null);

  return (
    <>
      <Button variant={variant} size={size} loading={pending} onClick={async () => setLink((await copy(() => intakeLink(clientId)))?.link ?? null)}>
        Send intake link
      </Button>
      {link ? <LinkDrawer link={link} onClose={() => setLink(null)} /> : null}
    </>
  );
}

/** One row of the client directory: copy the link in one click, or open it to send by WhatsApp. */
export function IntakeCell({ clientId, slug, business, intake }: { clientId: string; slug: string; business: string; intake: IntakeStatus | undefined }) {
  const { copy, pending } = useIntakeCopy();
  const [link, setLink] = useState<IntakeLink | null>(null);

  // A new link after submission starts a blank form, so that stays a deliberate step on the client's page.
  if (intake?.submitted) {
    return (
      <Link href={`/clients/${slug}/intake`} aria-label={`Intake answers from ${business}`} className="rounded-xs text-[14px] text-ok hover:text-amber">
        Submitted · see answers
      </Link>
    );
  }

  async function run(open: boolean) {
    const res = await copy(() => intakeLink(clientId, { keepSubmitted: true }));
    if (res && (open || !res.copied)) setLink(res.link); // a blocked copy still shows the link
  }

  return (
    <>
      <div className="flex items-center gap-2 whitespace-nowrap">
        <Button size="sm" loading={pending} onClick={() => run(false)} aria-label={`Copy intake link for ${business}`}>
          Copy intake link
        </Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(true)} aria-label={`Send intake link to ${business}`}>
          Send
        </Button>
        {intake?.pct ? <span className="tabular text-[12px] text-ink-dim">{intake.pct}% filled</span> : null}
      </div>
      {link ? <LinkDrawer link={link} onClose={() => setLink(null)} /> : null}
    </>
  );
}

/** Top of the Clients page: type a name, get a link. Works for a business that is not in the hub yet. */
export function NewIntakeLinkButton({ clients }: { clients: { id: string; name: string; submitted: boolean }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        Get intake link
      </Button>
      {open ? <NewIntakeDrawer clients={clients} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function NewIntakeDrawer({ clients, onClose }: { clients: { id: string; name: string; submitted: boolean }[]; onClose: () => void }) {
  const { copy, pending } = useIntakeCopy();
  const [link, setLink] = useState<IntakeLink | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const term = name.trim().toLowerCase();
  const matches = clients.filter((c) => c.name.toLowerCase().includes(term)).slice(0, 6);
  const exists = clients.some((c) => c.name.trim().toLowerCase() === term);

  async function run(load: () => Promise<ActionResult<IntakeLink>>) {
    const res = await copy(load);
    if (res) setLink(res.link);
  }

  async function addAndLink(): Promise<ActionResult<IntakeLink>> {
    const lead = await quickAddLead({ business_name: name, phone, vertical: "other", town: "", track: "A" });
    return lead.ok ? intakeLink(lead.data.id) : lead;
  }

  if (link) return <LinkDrawer link={link} onClose={onClose} />;

  return (
    <Drawer open onClose={onClose} title="Get intake link" description="Pick a client, or type a new business name.">
      <form
        className="flex flex-col gap-6"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (term.length >= 2 && !exists && !pending) run(addAndLink);
        }}
      >
        <Input label="Business name" name="business_name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" autoCapitalize="words" maxLength={120} autoFocus />
        {matches.length ? (
          <div>
            <p className="label mb-2">{term ? "Already in the hub" : "Clients"}</p>
            <ul className="divide-y divide-line border-y border-line">
              {matches.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-4 py-2 text-[14px]">
                  <span className="min-w-0 truncate text-ink">{c.name}</span>
                  {c.submitted ? (
                    <span className="text-[14px] text-ok">Submitted</span>
                  ) : (
                    <Button size="sm" disabled={pending} onClick={() => run(() => intakeLink(c.id, { keepSubmitted: true }))} aria-label={`Copy intake link for ${c.name}`}>
                      Copy link
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {term.length >= 2 && !exists ? (
          <div className="flex flex-col gap-4 border-t border-line pt-6">
            <Input label="WhatsApp (optional)" name="phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" placeholder="+34 600 000 000" />
            <Button type="submit" variant="primary" size="lg" loading={pending}>
              Add as a lead and copy link
            </Button>
          </div>
        ) : null}
      </form>
    </Drawer>
  );
}
