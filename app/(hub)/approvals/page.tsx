import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Approvals" };

export default function Page() {
  return (
    <ComingSoon title="Approvals" milestone="M5">
      The append-only log of every consequential action: what was proposed, what was approved, by whom and the result.
    </ComingSoon>
  );
}
