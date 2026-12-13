"use client";

import { useEffect } from "react";

/** Marks <html data-hydrated> once React has hydrated, so end-to-end tests act only after that. */
export function HydrationMark() {
  useEffect(() => {
    document.documentElement.dataset.hydrated = "";
  }, []);
  return null;
}
