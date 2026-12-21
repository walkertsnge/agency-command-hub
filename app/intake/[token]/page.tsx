import type { Metadata } from "next";
import { headers } from "next/headers";
import { PublicIntake } from "@/components/intake/public-intake";
import { PaperFooter, PaperHeader } from "@/components/public/paper-footer";
import { getIntakeState } from "@/lib/intake/actions";

// The token is in the URL: never index it and never send it on as a referrer.
export const metadata: Metadata = { title: { absolute: "Website intake · Saga Web Studio" }, robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function IntakePage({ params }: PageProps<"/intake/[token]">) {
  const { token } = await params;
  const [state, h] = await Promise.all([getIntakeState(token), headers()]);
  // Spanish first if the phone prefers it; the toggle switches either way.
  const lang = /^es\b/i.test(h.get("accept-language") ?? "") ? "es" : "en";
  return (
    <main id="content" className="paper mx-auto w-full max-w-2xl px-5 py-10 sm:py-16">
      <PaperHeader />
      {state ? (
        <PublicIntake token={token} initial={state} initialLang={lang} />
      ) : (
        <div className="panel p-6" role="status">
          <h1 className="text-[24px] text-ink">This link has expired or is not valid.</h1>
          <p className="mt-2 text-ink-dim">Ask us for a new one on WhatsApp. / Este enlace ha caducado o no es válido. Pídenos uno nuevo por WhatsApp.</p>
        </div>
      )}
      <PaperFooter preparedFor={state?.business_name} />
    </main>
  );
}
