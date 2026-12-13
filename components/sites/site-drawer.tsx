"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { createSite, updateSite, type SiteInput } from "@/lib/sites/actions";

type Nullable<T> = { [K in keyof T]?: T[K] | null };
export type SiteFormValues = Nullable<Omit<SiteInput, "clientId" | "kind">> & { id?: string; kind?: "demo" | "production" };

/** Add or edit a site. Creating a production site also creates its build checklist. */
export function SiteDrawer({
  clientId,
  initial,
  onClose,
  defaultKind = "production",
}: {
  clientId: string;
  initial?: SiteFormValues | null;
  onClose: () => void;
  defaultKind?: "demo" | "production";
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const editing = Boolean(initial?.id);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => String(fd.get(k) ?? "");
    const input: SiteInput = {
      clientId,
      kind: get("kind") as "demo" | "production",
      label: get("label"),
      provider_project_id: get("provider_project_id"),
      production_branch: get("production_branch"),
      repo_url: get("repo_url"),
      prod_url: get("prod_url"),
      domain: get("domain").toLowerCase(),
      uptime_monitor_id: get("uptime_monitor_id"),
      analytics_site_tag: get("analytics_site_tag"),
    };
    setError(null);
    start(async () => {
      const res = editing ? await updateSite(initial!.id!, input) : await createSite(input);
      if (!res.ok) return setError(res.error);
      toast({
        tone: "ok",
        title: editing ? "Site saved" : input.kind === "production" ? "Production site added" : "Demo site added",
        body: !editing && input.kind === "production" ? "Its build checklist is ready on the Build tab." : undefined,
      });
      onClose();
      router.refresh();
    });
  }

  return (
    <Drawer open onClose={onClose} title={editing ? "Edit site" : "Add site"} description="Cloudflare Pages project, repo and addresses. The monitor fills in the rest.">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Select
          label="Kind"
          name="kind"
          defaultValue={initial?.kind ?? defaultKind}
          disabled={editing}
          options={[
            { value: "production", label: "Production (gets the build checklist)" },
            { value: "demo", label: "Demo (sniper demo for a prospect)" },
          ]}
        />
        {editing ? <input type="hidden" name="kind" value={initial?.kind} /> : null}
        <Input label="Label" name="label" maxLength={80} defaultValue={initial?.label ?? ""} hint="Optional, e.g. “Main site” or “Demo v2”." />
        <Input
          label="Cloudflare Pages project"
          name="provider_project_id"
          maxLength={58}
          defaultValue={initial?.provider_project_id ?? ""}
          hint="The project name, as in <name>.pages.dev."
          autoComplete="off"
          spellCheck={false}
        />
        <Input label="Production branch" name="production_branch" maxLength={100} defaultValue={initial?.production_branch ?? "main"} spellCheck={false} />
        <Input label="Repo URL" name="repo_url" type="url" maxLength={500} defaultValue={initial?.repo_url ?? ""} placeholder="https://github.com/…" spellCheck={false} />
        <Input label="Live URL" name="prod_url" type="url" maxLength={500} defaultValue={initial?.prod_url ?? ""} placeholder="https://" hint="Filled from the latest production deploy if left empty." spellCheck={false} />
        <Input label="Custom domain" name="domain" maxLength={253} defaultValue={initial?.domain ?? ""} placeholder="solpools.es" spellCheck={false} />
        <Input label="UptimeRobot monitor ID" name="uptime_monitor_id" inputMode="numeric" maxLength={40} defaultValue={initial?.uptime_monitor_id ?? ""} hint="Optional. Without it the hub checks the live URL itself." />
        <Input label="Web Analytics site tag" name="analytics_site_tag" maxLength={64} defaultValue={initial?.analytics_site_tag ?? ""} hint="Optional. From Cloudflare → Web Analytics → the site → Manage." spellCheck={false} />
        {error ? (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" loading={pending}>
          {editing ? "Save site" : "Add site"}
        </Button>
      </form>
    </Drawer>
  );
}

export function AddSiteButton({ clientId, kind = "production", label = "Add site", variant = "secondary" }: { clientId: string; kind?: "demo" | "production"; label?: string; variant?: "primary" | "secondary" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open ? <SiteDrawer clientId={clientId} defaultKind={kind} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
