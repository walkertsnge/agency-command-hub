import { notFound } from "next/navigation";
import { IntakeLinkButton } from "@/components/clients/intake-link-button";
import { StaffIntake } from "@/components/intake/staff-intake";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusPill } from "@/components/ui/status-pill";
import { getAssets, getClient, getIntake } from "@/lib/clients/queries";
import { intakeDataSchema } from "@/lib/intake/schema";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IE", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Madrid" });

export default async function IntakeTab({ params }: PageProps<"/clients/[slug]/intake">) {
  const { slug } = await params;
  const client = await getClient(slug);
  if (!client) notFound();
  const [intake, assets] = await Promise.all([getIntake(client.id), getAssets(client.id)]);

  if (!intake) {
    return (
      <EmptyState title="No intake yet" action={<IntakeLinkButton clientId={client.id} variant="primary" size="md" />}>
        Send the client their intake link, or create it now and fill the answers in from the interview.
      </EmptyState>
    );
  }

  const expired = new Date(intake.expires_at) < new Date();
  const status = intake.submitted_at ? (
    <StatusPill status="ok">Submitted {day(intake.submitted_at)}</StatusPill>
  ) : expired ? (
    <StatusPill status="warn">Link expired {day(intake.expires_at)}</StatusPill>
  ) : (
    <StatusPill status="info">Link open until {day(intake.expires_at)}</StatusPill>
  );

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <div className="flex items-baseline gap-2">
          <span className="tabular text-[32px] font-medium text-ink" data-testid="intake-pct">
            {intake.completed_pct}%
          </span>
          <span className="label">complete</span>
        </div>
        <div className="h-1 w-40 bg-line" aria-hidden>
          <div className="h-full rounded-xs bg-amber" style={{ width: `${intake.completed_pct}%` }} />
        </div>
        {status}
        <div className="ml-auto">
          <IntakeLinkButton clientId={client.id} />
        </div>
      </div>
      <StaffIntake
        clientId={client.id}
        slug={slug}
        initial={intakeDataSchema.parse(intake.data ?? {})}
        uploads={{ photos: assets.filter((a) => a.kind === "photo").length, logos: assets.filter((a) => a.kind === "logo").length }}
      />
    </>
  );
}
