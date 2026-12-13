import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Revenue" };

export default function Page() {
  return (
    <ComingSoon title="Revenue" milestone="M4">
      MRR, collected per month, deposits, failed payments and the tax reserve, synced from Stripe and manual entries.
    </ComingSoon>
  );
}
