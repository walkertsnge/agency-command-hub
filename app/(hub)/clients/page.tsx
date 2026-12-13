import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientDirectory } from "@/components/clients/directory";
import { QuickAddButton } from "@/components/clients/quick-add";
import { FilterBar } from "@/components/pipeline/filter-bar";
import { applyFilters, readFilters } from "@/components/pipeline/filters";
import { loadPipeline } from "@/components/pipeline/load";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: PageProps<"/clients">) {
  const [{ cards, members, towns }, params] = await Promise.all([loadPipeline(), searchParams]);
  const clients = applyFilters(cards, readFilters(params)).sort((a, b) => a.business_name.localeCompare(b.business_name));
  return (
    <>
      <PageHeader eyebrow="Directory" title="Clients" description="Every client and prospect, whatever the stage." actions={<QuickAddButton />} />
      <Suspense>
        <FilterBar towns={towns} members={members} />
        <ClientDirectory clients={clients} />
      </Suspense>
    </>
  );
}
