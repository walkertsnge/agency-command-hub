"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

/**
 * Whether this page load is playing the boot sequence. Decided before first paint by the
 * inline script in the root layout (lib/boot-script.ts) (html[data-boot="play"]): first load of the session and
 * no reduced-motion preference.
 */
const BootContext = createContext<{ playing: boolean }>({ playing: false });

export function BootProvider({ children }: { children: ReactNode }) {
  const [playing] = useState(() => typeof document !== "undefined" && document.documentElement.dataset.boot === "play");
  return <BootContext.Provider value={{ playing }}>{children}</BootContext.Provider>;
}

export function useBoot() {
  return useContext(BootContext);
}

