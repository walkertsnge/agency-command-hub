import type { Metadata } from "next";
import { Suspense } from "react";
import { QuickAddButton } from "@/components/clients/quick-add";
import { PipelineBoard } from "@/components/pipeline/board";
import { FilterBar } from "@/components/pipeline/filter-bar";
import { applyFilters, readFilters } from "@/components/pipeline/filters";
import { loadPipeline } from "@/components/pipeline/load";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Pipeline" };

export default async function PipelineBoardPage({ searchParams }: PageProps<"/pipeline">) {
  const [{ cards, packages, members, towns }, params] = await Promise.all([loadPipeline(), searchParams]);
  if (cards.length === 0) {
    return (
      <EmptyState title="No leads yet" action={<QuickAddButton variant="primary" />}>
        Add the first business you walk into. Quick add works from any page, on a phone too.
      </EmptyState>
    );
  }
  // The board already splits by stage, so the stage filter only applies to the table.
  const filters = { ...readFilters(params), stage: undefined };
  return (
    <>
      <Suspense>
        <FilterBar towns={towns} members={members} showStage={false} />
      </Suspense>
      <PipelineBoard cards={applyFilters(cards, filters)} packages={packages} />
    </>
  );
}
