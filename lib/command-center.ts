import "server-only";
import { listMembers, listPipeline } from "@/lib/clients/queries";
import { parsePhases, phaseIndex, phaseProgress, planDay, type PlanPhase } from "@/lib/plan";
import type { Stage } from "@/lib/pipeline";
import { createClient } from "@/lib/supabase/server";

/** A client as a point of light in the hero scene. Lost clients are left out. */
export type OrbitClient = { slug: string; name: string; stage: Stage; nextAction: string | null; nextDue: string | null };

export type NextStep = { slug: string; name: string; action: string; due: string | null; holder: string | null };

export type PlanState =
  | { set: false }
  | { set: true; startDate: string; day: number; phases: PlanPhase[]; current: number | null; progress: number };

const ACTIVE: Stage[] = ["won", "building", "live"];
const OPEN: Stage[] = ["sitdown_booked", "proposal_sent"];

/**
 * Everything the Command Center can show from real rows today (M2). Money figures arrive with
 * the Stripe sync in M4; until then the page says "No data yet" for them.
 */
export async function getCommandCenter() {
  const supabase = await createClient();
  const [cards, members, { data: plan }, { data: activity }] = await Promise.all([
    listPipeline(),
    listMembers(),
    supabase.from("plan").select("start_date, phases").maybeSingle(),
    supabase.from("activity").select("id, kind, payload, actor, at, client_id").order("at", { ascending: false }).limit(8),
  ]);

  const orbit: OrbitClient[] = cards
    .filter((c) => c.stage !== "lost")
    .map((c) => ({ slug: c.slug, name: c.business_name, stage: c.stage, nextAction: c.next_action, nextDue: c.next_action_due }));

  const activeClients = cards.filter((c) => ACTIVE.includes(c.stage)).length;
  const pipelineCents = cards.filter((c) => OPEN.includes(c.stage)).reduce((sum, c) => sum + (c.package?.build_cents ?? 0), 0);

  // The 7 most urgent next actions: dated ones first (oldest due first), then undated.
  const nextSteps: NextStep[] = cards
    .filter((c) => c.next_action && c.stage !== "lost" && c.stage !== "parked")
    .sort((a, b) => (a.next_action_due ?? "9999").localeCompare(b.next_action_due ?? "9999"))
    .slice(0, 7)
    .map((c) => ({ slug: c.slug, name: c.business_name, action: c.next_action!, due: c.next_action_due, holder: c.holder?.name ?? null }));

  let planState: PlanState = { set: false };
  if (plan?.start_date) {
    const phases = parsePhases(plan.phases);
    const day = planDay(plan.start_date);
    const current = phaseIndex(phases, day);
    planState = { set: true, startDate: plan.start_date, day, phases, current, progress: current == null ? 0 : phaseProgress(phases[current], day) };
  }

  const names = new Map(members.map((m) => [m.id, m.name]));
  const clientNames = new Map(cards.map((c) => [c.id, c.business_name]));

  return {
    orbit,
    activeClients,
    pipelineCents,
    hasClients: cards.length > 0,
    nextSteps,
    plan: planState,
    activity: (activity ?? []).map((a) => ({ ...a, clientName: a.client_id ? (clientNames.get(a.client_id) ?? null) : null })),
    names,
  };
}
