import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Goals" };

export default function Page() {
  return (
    <ComingSoon title="Goals" milestone="M5">
      Daily and weekly targets per partner, quick +1 logging and the 90-day plan tracker.
    </ComingSoon>
  );
}
