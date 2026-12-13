import type { Metadata } from "next";
import { Suspense } from "react";
import { FilterBar } from "@/components/pipeline/filter-bar";
import { applyFilters, readFilters } from "@/components/pipeline/filters";
import { loadPipeline } from "@/components/pipeline/load";
import { PipelineTable } from "@/components/pipeline/table-view";

export const metadata: Metadata = { title: "Pipeline table" };

export default async function PipelineTablePage({ searchParams }: PageProps<"/pipeline/table">) {
  const [{ cards, members, towns }, params] = await Promise.all([loadPipeline(), searchParams]);
  return (
    <>
      <Suspense>
        <FilterBar towns={towns} members={members} />
      </Suspense>
      <PipelineTable cards={applyFilters(cards, readFilters(params))} />
    </>
  );
}
