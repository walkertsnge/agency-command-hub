import type { ReactNode } from "react";
import { BootSequence } from "./boot-sequence";
import { Providers } from "./providers";
import { Rail } from "./rail";

export type ShellUser = { name: string; role: string };

/** The hub frame: skip link, rail, column-ruled content area and the boot overlay. */
export function AppShell({ user, openAlerts, children }: { user: ShellUser; openAlerts: number | null; children: ReactNode }) {
  return (
    <Providers>
      <a
        href="#content"
        className="sr-only-focusable fixed top-2 left-2 z-[110] border border-signal bg-bg px-3 py-2 text-signal"
      >
        Skip to content
      </a>
      <div className="flex min-h-dvh flex-col lg:flex-row">
        <Rail user={user} openAlerts={openAlerts} />
        <main id="content" tabIndex={-1} className="column-rules min-w-0 flex-1 px-4 py-6 focus:outline-none sm:px-8 sm:py-8">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>
      <BootSequence />
    </Providers>
  );
}
