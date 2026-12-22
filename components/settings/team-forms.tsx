"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/clients/actions";
import { inviteMember, removeMember, saveMyName, setMemberRole, withdrawInvite } from "@/lib/settings-actions";

const ROLES = [
  { value: "partner", label: "Partner" },
  { value: "owner", label: "Owner" },
];

function useRun() {
  const [pending, start] = useTransition();
  const toast = useToast();
  const run = <T,>(action: () => Promise<ActionResult<T>>, said: string | ((data: T) => string), onDone?: () => void) =>
    start(async () => {
      const res = await action().catch(() => ({ ok: false as const, error: "Could not save. Are you signed in?" }));
      if (!res.ok) return toast({ tone: "danger", title: res.error });
      toast({ tone: "ok", title: typeof said === "string" ? said : said(res.data) });
      onDone?.();
    });
  return { pending, run };
}

export function MyNameForm({ name }: { name: string }) {
  const { pending, run } = useRun();
  return (
    <form
      className="flex flex-wrap items-end gap-4"
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const value = String(new FormData(e.currentTarget).get("name") ?? "");
        run(() => saveMyName(value), "Name saved");
      }}
    >
      <Input label="Your name" name="name" defaultValue={name} maxLength={60} autoComplete="name" className="w-64" hint="Shown in the rail, the activity feed and the morning email." />
      <Button type="submit" loading={pending} className="mb-6">Save</Button>
    </form>
  );
}

export function InviteForm() {
  const { pending, run } = useRun();
  const [key, setKey] = useState(0);
  return (
    <form
      key={key}
      className="flex flex-wrap items-end gap-4"
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        run(
          () => inviteMember({ email: String(fd.get("email") ?? ""), role: String(fd.get("role") ?? "partner") }),
          (r) => (r === "restored" ? "Access restored" : "Invited: they can now sign in with a link"),
          () => setKey((k) => k + 1),
        );
      }}
    >
      <Input label="Email" name="email" type="email" required autoComplete="off" className="w-72" />
      <Select label="Role" name="role" options={ROLES} defaultValue="partner" className="w-40" />
      <Button type="submit" variant="primary" loading={pending}>Invite</Button>
    </form>
  );
}

export function RoleSelect({ userId, role, name }: { userId: string; role: string; name: string }) {
  const { pending, run } = useRun();
  return (
    <select
      aria-label={`Role for ${name}`}
      defaultValue={role}
      disabled={pending}
      onChange={(e) => {
        const next = e.currentTarget.value;
        const el = e.currentTarget;
        run(() => setMemberRole(userId, next).then((r) => (r.ok ? r : ((el.value = role), r))), `${name} is now ${next === "owner" ? "an owner" : "a partner"}`);
      }}
      className="h-8 rounded-xs border border-line-hi bg-bg-deep/40 px-2 text-[14px] text-ink focus:border-amber focus:outline-none"
    >
      {ROLES.map((r) => (
        <option key={r.value} value={r.value}>{r.label}</option>
      ))}
    </select>
  );
}

/** Two clicks, so nobody loses access by a slip. */
export function RemoveButton({ userId, name }: { userId: string; name: string }) {
  const { pending, run } = useRun();
  const [armed, setArmed] = useState(false);
  if (!armed) return <Button size="sm" variant="ghost" onClick={() => setArmed(true)}>Remove</Button>;
  return (
    <span className="flex gap-2">
      <Button size="sm" variant="danger" loading={pending} onClick={() => run(() => removeMember(userId), `${name} no longer has access`)}>
        Remove {name}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setArmed(false)}>Keep</Button>
    </span>
  );
}

export function WithdrawInviteButton({ email }: { email: string }) {
  const { pending, run } = useRun();
  return (
    <Button size="sm" variant="ghost" loading={pending} onClick={() => run(() => withdrawInvite(email), "Invite withdrawn")}>
      Withdraw
    </Button>
  );
}
