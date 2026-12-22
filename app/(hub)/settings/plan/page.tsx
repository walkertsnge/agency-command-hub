import type { Metadata } from "next";
import { PlanForm, TargetsForm } from "@/components/goals/settings-forms";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { can } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { METRICS, type MetricKey } from "@/lib/goals";
import { readCheckpoints } from "@/lib/goals-page";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Plan and targets" };

export default async function PlanSettingsPage() {
  const profile = await requireMember();
  // Checked here, in the actions and by RLS.
  if (!can(profile.role, "manage_plan")) {
    return (
      <div data-testid="owner-only">
        <PageHeader eyebrow="Settings" title="Plan and targets" />
        <EmptyState title="Owner only">The plan start date and the targets are set by the owner.</EmptyState>
      </div>
    );
  }
  const supabase = await createClient();
  const { data: plan, error } = await supabase.from("plan").select("start_date, targets").maybeSingle();
  if (error) throw new Error("Could not load the plan");
  const targets = (plan?.targets ?? {}) as { weekly?: Record<string, unknown>; daily_defaults?: unknown };
  const weekly = Object.fromEntries(METRICS.map((m) => [m.key, Number(targets.weekly?.[m.key]) || 0])) as Record<MetricKey, number>;
  const daily = Array.isArray(targets.daily_defaults) ? targets.daily_defaults.filter((d) => typeof d === "string") : [];

  return (
    <>
      <PageHeader eyebrow="Settings" title="Plan and targets" />
      <div className="flex max-w-3xl flex-col gap-10">
        <section aria-labelledby="targets-title" className="panel p-6">
          <h2 id="targets-title" className="mb-4 text-[20px]">
            Weekly targets and daily goals
          </h2>
          <TargetsForm weekly={weekly} daily={daily} />
        </section>
        <section aria-labelledby="plan-title" className="panel p-6">
          <h2 id="plan-title" className="text-[20px]">
            90-day plan
          </h2>
          <p className="mt-2 mb-4 text-[14px] text-ink-dim">A guideline. Your rank does not depend on it.</p>
          <PlanForm startDate={plan?.start_date ?? null} checkpoints={readCheckpoints(plan?.targets)} />
        </section>
      </div>
    </>
  );
}
