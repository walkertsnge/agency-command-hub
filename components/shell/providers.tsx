"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { QuickAddProvider } from "@/components/clients/quick-add";
import { ToastProvider } from "@/components/ui/toast";
import { BootProvider } from "./boot-context";
import { PaletteProvider } from "./command-palette";

/** Client providers for the hub. MotionConfig makes every Motion animation honour reduced motion. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <BootProvider>
        <ToastProvider>
          <QuickAddProvider>
            <PaletteProvider>{children}</PaletteProvider>
          </QuickAddProvider>
        </ToastProvider>
      </BootProvider>
    </MotionConfig>
  );
}
