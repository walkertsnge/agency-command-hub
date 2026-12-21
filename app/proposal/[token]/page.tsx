import type { Metadata } from "next";
import { PublicProposal } from "@/components/proposal/public-proposal";
import { PaperFooter, PaperHeader } from "@/components/public/paper-footer";
import { madridDate } from "@/lib/plan";
import { getPublicProposal } from "@/lib/proposals/public-actions";
import { CHECKOUT_KINDS } from "@/supabase/functions/_shared/stripe";

// The token is in the URL: never index it and never send it on as a referrer.
export const metadata: Metadata = { title: { absolute: "Website proposal · Saga Web Studio" }, description: "Your website proposal", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ProposalPage({ params, searchParams }: PageProps<"/proposal/[token]">) {
  const [{ token }, { done }] = await Promise.all([params, searchParams]);
  const proposal = await getPublicProposal(token);
  return (
    <main id="content" className="paper mx-auto w-full max-w-3xl px-5 py-12 sm:py-20">
      <PaperHeader />
      {proposal ? (
        <PublicProposal token={token} proposal={proposal} justPaid={CHECKOUT_KINDS.find((k) => k === done) ?? null} today={madridDate(new Date().getTime())} />
      ) : (
        <div className="panel p-6" role="status">
          <h1 className="text-[24px] text-ink">This proposal is no longer open.</h1>
          <p className="mt-2 text-ink-dim">The link has expired or is not valid. Send us a message and we will make a new one.</p>
        </div>
      )}
      <PaperFooter preparedFor={proposal?.business_name} />
    </main>
  );
}
