import type { Metadata } from "next";
import { SitesLibrary } from "@/components/sites/library";
import { PHASE_IDS, type Phase } from "@/lib/sites/library";
import { listClientChoices, listLibrary, listTemplates } from "@/lib/sites/library-queries";

export const metadata: Metadata = { title: "Sites" };

export default async function LibraryPage({ searchParams }: PageProps<"/sites">) {
  const [{ phase }, builds, templates, clients] = await Promise.all([searchParams, listLibrary(), listTemplates(), listClientChoices()]);
  const initial = typeof phase === "string" && (PHASE_IDS as string[]).includes(phase) ? (phase as Phase) : "active";
  return (
    <SitesLibrary
      builds={builds}
      templates={templates.map((t) => ({ id: t.id, name: t.name, active: t.active }))}
      clients={clients}
      initialPhase={initial}
    />
  );
}
