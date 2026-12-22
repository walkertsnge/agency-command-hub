import type { Metadata } from "next";
import { PackageForm } from "@/components/settings/package-form";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { can } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Packages and prices" };

export default async function PackagesPage() {
  const profile = await requireMember();
  if (!can(profile.role, "manage_packages")) {
    return (
      <div data-testid="owner-only">
        <PageHeader eyebrow="Settings" title="Packages and prices" />
        <EmptyState title="Owner only">Package prices are set by the owner.</EmptyState>
      </div>
    );
  }
  const supabase = await createClient();
  const { data: packages } = await supabase.from("packages").select("id, name, build_cents, monthly_cents, min_term_months, active").order("sort");

  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="Packages and prices"
        description="Prices without IVA. New proposals and the pipeline's value use these; clients who already signed keep the prices on their proposal and their direct debit."
      />
      <section className="panel max-w-5xl px-6 py-2" aria-label="Packages">
        {(packages ?? []).length === 0 ? (
          <EmptyState title="No packages yet" className="my-4">Run the seed script to add the standard packages (docs/SETUP.md).</EmptyState>
        ) : (
          (packages ?? []).map((p) => <PackageForm key={p.id} pkg={p} />)
        )}
      </section>
      <p className="mt-4 max-w-prose text-[14px] text-ink-dim">
        Untick “Offered” to stop offering a package without losing it: clients on it keep it, and it disappears from new proposals.
      </p>
    </>
  );
}
