import { BRAND } from "@/lib/brand";

/** The wordmark at the top of every page a client opens: SAGA, with WEB STUDIO small beneath it. */
export function PaperHeader() {
  return (
    <header className="mb-14 flex items-center justify-between border-b border-line pb-6 sm:mb-20">
      <p className="paper-wordmark">
        <span className="sr-only">{BRAND.name}</span>
        <span className="paper-wordmark-mark" aria-hidden>
          {BRAND.mark}
        </span>
        <span className="paper-wordmark-descriptor" aria-hidden>
          {BRAND.descriptor}
        </span>
      </p>
      <p className="paper-footer hidden sm:block">Costa del Sol</p>
    </header>
  );
}

/** The quiet sign-off under every page a client opens: who it was prepared for, and who we are. */
export function PaperFooter({ preparedFor }: { preparedFor?: string | null }) {
  return (
    <footer className="paper-footer mt-16 flex flex-wrap justify-between gap-x-6 gap-y-2 border-t border-line pt-6">
      <span>{preparedFor ? `Prepared for ${preparedFor}` : BRAND.name}</span>
      <span>{preparedFor ? `${BRAND.name} · ${BRAND.tagline}` : BRAND.tagline}</span>
    </footer>
  );
}
