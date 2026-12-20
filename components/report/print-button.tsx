"use client";

import { Button } from "@/components/ui/button";

/** The browser's print dialog saves the page as a PDF; the print styles make it one white page. */
export function PrintButton() {
  return (
    <Button size="sm" className="print:hidden" onClick={() => window.print()}>
      Save as PDF
    </Button>
  );
}
