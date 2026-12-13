import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Pipeline" };

export default function Page() {
  return (
    <ComingSoon title="Pipeline" milestone="M2">
      Kanban board and table of every lead, from first door to live retainer, with quick add and follow-up cadence.
    </ComingSoon>
  );
}
