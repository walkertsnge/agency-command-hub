"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { addContact, addNote, logTouch, updateDetails, type DetailsInput } from "@/lib/clients/actions";
import type { ClientRow } from "@/lib/clients/queries";
import { cadence, CHANNELS, VERTICALS, whatsappLink, type Channel } from "@/lib/pipeline";
import type { Database } from "@/lib/database.types";

type Contact = Database["public"]["Tables"]["contacts"]["Row"];
type Member = { id: string; name: string };

function Panel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="panel p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const CHANNEL_LABEL = Object.fromEntries(CHANNELS.map((c) => [c.id, c.label])) as Record<Channel, string>;

// ---------------------------------------------------------------------------
export function ContactsPanel({ clientId, contacts }: { clientId: string; contacts: Contact[] }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    start(async () => {
      const res = await addContact({
        clientId,
        name: fd.name,
        role: fd.role,
        email: fd.email,
        phone: fd.phone,
        whatsapp: fd.whatsapp,
        preferred_channel: fd.preferred_channel as Channel | "",
        language: (fd.language as "en" | "es" | "other") ?? "en",
      });
      if (!res.ok) return setError(res.error);
      toast({ tone: "ok", title: `${fd.name} added` });
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Panel title="Contacts" action={<Button size="sm" onClick={() => setOpen(true)}>Add contact</Button>}>
      {contacts.length === 0 ? (
        <p className="text-[14px] text-ink-dim">No contacts yet. Add the owner or decision-maker.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {contacts.map((c) => (
            <li key={c.id} className="py-3 first:pt-0 last:pb-0">
              <p className="text-ink">
                {c.name}
                {c.role ? <span className="text-ink-dim"> · {c.role}</span> : null}
              </p>
              <p className="mt-1 flex flex-wrap gap-x-3 text-[13px] text-ink-dim">
                {c.phone ? <a className="tabular rounded-xs hover:text-signal" href={`tel:${c.phone}`}>{c.phone}</a> : null}
                {c.whatsapp ? <a className="rounded-xs hover:text-signal" href={whatsappLink(c.whatsapp)} target="_blank" rel="noreferrer">WhatsApp</a> : null}
                {c.email ? <a className="rounded-xs hover:text-signal" href={`mailto:${c.email}`}>{c.email}</a> : null}
                {c.preferred_channel ? <span>Prefers {CHANNEL_LABEL[c.preferred_channel]}</span> : null}
                <span className="uppercase">{c.language}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
      {open ? (
        <Drawer open onClose={() => setOpen(false)} title="Add contact">
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <Input label="Name" name="name" required maxLength={120} autoFocus />
            <Input label="Role" name="role" maxLength={80} placeholder="Owner, office manager…" />
            <Input label="Phone" name="phone" type="tel" inputMode="tel" />
            <Input label="WhatsApp" name="whatsapp" type="tel" inputMode="tel" />
            <Input label="Email" name="email" type="email" />
            <Select label="Preferred channel" name="preferred_channel" defaultValue="" options={[{ value: "", label: "Not known" }, ...CHANNELS.map((c) => ({ value: c.id, label: c.label }))]} />
            <Select label="Language" name="language" defaultValue="en" options={[{ value: "en", label: "English" }, { value: "es", label: "Spanish" }, { value: "other", label: "Other" }]} />
            {error ? <p role="alert" className="text-[14px] text-danger">{error}</p> : null}
            <Button type="submit" variant="primary" loading={pending}>Add contact</Button>
          </form>
        </Drawer>
      ) : null}
    </Panel>
  );
}

// ---------------------------------------------------------------------------
const DETAIL_ROWS: [keyof ClientRow, string][] = [
  ["phone", "Phone"],
  ["whatsapp", "WhatsApp"],
  ["email", "Email"],
  ["website", "Current website"],
  ["value_per_customer_note", "Value of one customer"],
  ["how_we_met", "How we met"],
  ["referral_source", "Referral source"],
  ["fiscal_name", "Fiscal name"],
  ["nif", "NIF"],
  ["registered_address", "Registered address"],
];

export function DetailsPanel({ client, members }: { client: ClientRow; members: Member[] }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    start(async () => {
      const res = await updateDetails({ clientId: client.id, ...fd } as DetailsInput);
      if (!res.ok) return setError(res.error);
      toast({ tone: "ok", title: "Details saved" });
      setOpen(false);
      router.refresh();
    });
  }

  const v = (k: keyof ClientRow) => (client[k] as string | null) ?? "";

  return (
    <Panel title="Business details" action={<Button size="sm" onClick={() => setOpen(true)}>Edit</Button>}>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {DETAIL_ROWS.map(([k, label]) => (
          <div key={k} className="min-w-0">
            <dt className="label">{label}</dt>
            <dd className="mt-0.5 break-words text-[14px] text-ink">{v(k) || <span className="text-ink-dim">–</span>}</dd>
          </div>
        ))}
      </dl>
      {open ? (
        <Drawer open onClose={() => setOpen(false)} title="Edit business details">
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <Input label="Business name" name="business_name" defaultValue={client.business_name} required />
            <Select label="Vertical" name="vertical" defaultValue={client.vertical} options={VERTICALS.map((x) => ({ value: x.id, label: x.label }))} />
            <Input label="Town" name="town" defaultValue={v("town")} />
            <Select label="Track" name="track" defaultValue={client.track} options={[{ value: "A", label: "Track A · walk-in" }, { value: "B", label: "Track B · sniper" }]} />
            <Select label="Relationship holder" name="relationship_holder" defaultValue={v("relationship_holder")} options={[{ value: "", label: "Unassigned" }, ...members.map((m) => ({ value: m.id, label: m.name }))]} />
            <Input label="Next action" name="next_action" defaultValue={v("next_action")} />
            <Input label="Next action due" name="next_action_due" type="date" defaultValue={v("next_action_due").slice(0, 10)} />
            <Input label="Phone" name="phone" type="tel" defaultValue={v("phone")} />
            <Input label="WhatsApp" name="whatsapp" type="tel" defaultValue={v("whatsapp")} />
            <Input label="Email" name="email" type="email" defaultValue={v("email")} />
            <Input label="Current website" name="website" type="url" defaultValue={v("website")} placeholder="https://" />
            <Input label="Value of one customer to them" name="value_per_customer_note" defaultValue={v("value_per_customer_note")} />
            <Input label="How we met" name="how_we_met" defaultValue={v("how_we_met")} />
            <Input label="Referral source" name="referral_source" defaultValue={v("referral_source")} />
            <Input label="Fiscal name" name="fiscal_name" defaultValue={v("fiscal_name")} />
            <Input label="NIF" name="nif" defaultValue={v("nif")} />
            <Textarea label="Registered address" name="registered_address" defaultValue={v("registered_address")} rows={2} />
            {error ? <p role="alert" className="text-[14px] text-danger">{error}</p> : null}
            <Button type="submit" variant="primary" loading={pending}>Save details</Button>
          </form>
        </Drawer>
      ) : null}
    </Panel>
  );
}

// ---------------------------------------------------------------------------
export function FollowUpPanel({ client, touchesInStage }: { client: ClientRow; touchesInStage: number }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [channel, setChannel] = useState<Channel>("whatsapp");
  const [noteText, setNoteText] = useState("");
  const c = client.stage === "contacted" ? cadence(client.stage_changed_at, touchesInStage) : null;

  function touch(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await logTouch({ clientId: client.id, channel, note });
      if (!res.ok) return toast({ tone: "danger", title: res.error });
      setNote("");
      toast({ tone: res.data.shouldPark ? "warn" : "ok", title: "Touch logged", body: res.data.shouldPark ? "That was the last touch: park this lead." : undefined });
      router.refresh();
    });
  }

  function saveNote(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await addNote({ clientId: client.id, text: noteText });
      if (!res.ok) return toast({ tone: "danger", title: res.error });
      setNoteText("");
      router.refresh();
    });
  }

  return (
    <Panel title="Follow-up">
      {c ? (
        <p className="mb-4 text-[14px] text-ink-dim">
          <span className="tabular text-ink">{c.touches}/3</span> touches in {c.days} {c.days === 1 ? "day" : "days"} since Contacted.{" "}
          {c.shouldPark ? <span className="text-warn">Stop here and park this lead (revisit in 90 days).</span> : "Three touches over 10 days, then park."}
        </p>
      ) : null}
      <form onSubmit={touch} className="flex flex-col gap-3">
        <div className="grid grid-cols-[minmax(0,10rem)_1fr] gap-3">
          <Select label="Channel" value={channel} onChange={(e) => setChannel(e.target.value as Channel)} options={CHANNELS.map((x) => ({ value: x.id, label: x.label }))} />
          <Input label="Touch note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Sent the demo link" />
        </div>
        <Button type="submit" size="sm" className="self-start" loading={pending}>
          Log touch
        </Button>
      </form>
      <form onSubmit={saveNote} className="mt-5 flex flex-col gap-3 border-t border-line pt-5">
        <Textarea label="Note" value={noteText} onChange={(e) => setNoteText(e.target.value)} maxLength={2000} rows={3} />
        <Button type="submit" size="sm" className="self-start" disabled={!noteText.trim()} loading={pending}>
          Add note
        </Button>
      </form>
    </Panel>
  );
}
