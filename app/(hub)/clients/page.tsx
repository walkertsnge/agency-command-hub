import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Clients" };

export default function Page() {
  return (
    <ComingSoon title="Clients" milestone="M2">
      Directory of clients and prospects, each with a workspace: overview, intake, brand, documents, build, sites, retainer and money.
    </ComingSoon>
  );
}
