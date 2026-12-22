import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientDirectory } from "@/components/clients/directory";
import { NewIntakeLinkButton } from "@/components/clients/intake-link-button";
import { QuickAddButton } from "@/components/clients/quick-add";
import { FilterBar } from "@/components/pipeline/filter-bar";
import { applyFilters, readFilters } from "@/components/pipeline/filters";
import { loadPipeline } from "@/components/pipeline/load";
import { PageHeader } from "@/components/ui/page-header";
import { listIntakeStatus } from "@/lib/clients/queries";

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: PageProps<"/clients">) {
  const [{ cards, members, towns }, intakes, params] = await Promise.all([loadPipeline(), listIntakeStatus(), searchParams]);
  const clients = applyFilters(cards, readFilters(params)).sort((a, b) => a.business_name.localeCompare(b.business_name));
  const linkable = cards.map((c) => ({ id: c.id, name: c.business_name, submitted: !!intakes[c.id]?.submitted }));
  return (
    <>
      <PageHeader
        eyebrow="Directory"
        title="Clients"
        description="Every client and prospect, whatever the stage."
        actions={
          <>
            <QuickAddButton />
            <NewIntakeLinkButton clients={linkable} />
          </>
        }
      />
      <Suspense>
        <FilterBar towns={towns} members={members} />
        <ClientDirectory clients={clients} intakes={intakes} />
      </Suspense>
    </>
  );
}
