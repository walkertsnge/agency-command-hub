"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import type { ActionResult } from "@/lib/clients/actions";
import { METRIC_KEYS } from "@/lib/goals";
import { extendPhase, madridDate, madridWeekStart, parsePhases } from "@/lib/plan";
import { createClient } from "@/lib/supabase/server";

const fail = (error: string) => ({ ok: false as const, error });
const done = { ok: true as const, data: undefined };

async function session() {
  const profile = await getProfile();
  if (!profile) throw new Error("Not signed in");
  return { profile, supabase: await createClient() };
}

function refresh() {
  for (const path of ["/", "/goals", "/settings"]) revalidatePath(path, path === "/settings" ? "layout" : "page");
}

/** The +1 (and −1) buttons: the signed-in partner's own number this week. Returns the new total. */
export async function addToWeek(metric: string, delta: number): Promise<ActionResult<number>> {
  const parsed = z.object({ metric: z.enum(METRIC_KEYS), delta: z.number().int().min(-100).max(100) }).safeParse({ metric, delta });
  if (!parsed.success) return fail("Unknown number");
  const { supabase } = await session();
  const { data, error } = await supabase.rpc("goal_add", { p_metric: parsed.data.metric, p_delta: parsed.data.delta });
  if (error || data == null) return fail("Could not save that. Try again.");
  refresh();
  return { ok: true, data };
}

export async function addDailyGoal(text: string): Promise<ActionResult> {
  const parsed = z.string().trim().min(2, "Write the goal first").max(200).safeParse(text);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { profile, supabase } = await session();
  const { error } = await supabase.from("goals_daily").insert({ date: madridDate(), user_id: profile.id, text: parsed.data, sort: 100 });
  if (error) return fail("Could not add the goal.");
  refresh();
  return done;
}

export async function removeDailyGoal(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return fail("Goal not found");
  const { profile, supabase } = await session();
  const { error } = await supabase.from("goals_daily").delete().eq("id", id).eq("user_id", profile.id);
  if (error) return fail("Could not remove the goal.");
  refresh();
  return done;
}

const reviewText = z.string().trim().max(2000);

/** The Friday review: what worked, what to change. One per partner per week. */
export async function saveWeeklyReview(input: { worked: string; change: string }): Promise<ActionResult> {
  const parsed = z.object({ worked: reviewText, change: reviewText }).safeParse(input);
  if (!parsed.success) return fail("Keep each answer under 2,000 characters");
  const { profile, supabase } = await session();
  const { error } = await supabase.from("weekly_reviews").upsert({ week_start: madridWeekStart(), user_id: profile.id, ...parsed.data }, { onConflict: "week_start,user_id" });
  if (error) return fail("Could not save the review.");
  refresh();
  return done;
}

/** Gate criteria nobody can count from rows: agreement signed, testimonials filmed, referrals closed. */
export async function setGateValue(gateKey: string, value: number): Promise<ActionResult> {
  const parsed = z.object({ key: z.string().min(1).max(80), value: z.number().int().min(0).max(1000) }).safeParse({ key: gateKey, value });
  if (!parsed.success) return fail("Enter a number from 0");
  const { profile, supabase } = await session();
  const { error } = await supabase
    .from("plan_gate_values")
    .upsert({ gate_key: parsed.data.key, value: parsed.data.value, updated_by: profile.id, updated_at: new Date().toISOString() }, { onConflict: "gate_key" });
  if (error) return fail("Could not save that.");
  refresh();
  return done;
}

/** A gate that slipped gets more days; the phases after it move with it. */
export async function extendPlanPhase(phaseKey: string, days: number): Promise<ActionResult> {
  const parsed = z.object({ key: z.string(), days: z.number().int().min(1).max(60) }).safeParse({ key: phaseKey, days });
  if (!parsed.success) return fail("Choose between 1 and 60 days");
  const { profile, supabase } = await session();
  if (!can(profile.role, "manage_plan")) return fail("Only the owner can change the plan.");
  const { data: plan } = await supabase.from("plan").select("phases").maybeSingle();
  const phases = parsePhases(plan?.phases);
  const index = phases.findIndex((p) => p.key === parsed.data.key);
  if (index < 0) return fail("Phase not found");
  const { data, error } = await supabase.from("plan").update({ phases: extendPhase(phases, index, parsed.data.days) }).eq("id", true).select("id").maybeSingle();
  if (error || !data) return fail("Could not extend the phase.");
  refresh();
  return done;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
const cents = z.number().int().min(0).max(100_000_000);
const planSchema = z.object({
  startDate: z.iso.date("Choose a date").nullable(),
  checkpoints: z.array(z.object({ day: z.number().int(), clients: z.number().int().min(0).max(1000), collectedCents: cents, mrrCents: cents })).max(20),
});

/** Day 1 and the suggested checkpoints. Owner only (the database checks it too). */
export async function savePlan(input: z.input<typeof planSchema>): Promise<ActionResult> {
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the plan");
  const { profile, supabase } = await session();
  if (!can(profile.role, "manage_plan")) return fail("Only the owner can change the plan.");
  const { data: plan } = await supabase.from("plan").select("targets").maybeSingle();
  const targets = plan?.targets && typeof plan.targets === "object" && !Array.isArray(plan.targets) ? plan.targets : {};
  const old = Array.isArray(targets.checkpoints) ? targets.checkpoints : [];
  const checkpoints = old.map((c) => {
    const row = c && typeof c === "object" && !Array.isArray(c) ? c : {};
    const next = parsed.data.checkpoints.find((n) => n.day === row.day);
    return next ? { ...row, clients_signed: next.clients, collected_cents: next.collectedCents, mrr_cents: next.mrrCents } : row;
  });
  const { data, error } = await supabase.from("plan").update({ start_date: parsed.data.startDate, targets: { ...targets, checkpoints } }).eq("id", true).select("id").maybeSingle();
  if (error || !data) return fail("Could not save the plan.");
  refresh();
  return done;
}

const target = z.number().int().min(0, "Targets start at 0").max(10_000);
const targetsSchema = z.object({
  weekly: z.object({ doors: target, demo_sites: target, conversations: target, sitdowns: target, deals_closed: target }),
  daily: z.array(z.string().trim().min(1).max(200)).max(12, "Twelve daily goals at most"),
});

/** Team targets: the running week is shared out again at once, daily goals change from tomorrow. */
export async function saveTargets(input: z.input<typeof targetsSchema>): Promise<ActionResult> {
  const parsed = targetsSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the targets");
  const { profile, supabase } = await session();
  if (!can(profile.role, "manage_plan")) return fail("Only the owner can change the targets.");
  const { error } = await supabase.rpc("goals_set_targets", { p_weekly: parsed.data.weekly, p_daily: parsed.data.daily });
  if (error) return fail("Could not save the targets.");
  refresh();
  return done;
}

/** The morning email: on for this person, and (owner) on at all. `reportDay` is when monthly reports fall due. */
export async function saveNotifications(input: { mine: boolean; team?: boolean; reportDay?: number }): Promise<ActionResult> {
  const parsed = z.object({ mine: z.boolean(), team: z.boolean().optional(), reportDay: z.number().int().min(1).max(28, "Choose a day from 1 to 28").optional() }).safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the settings");
  const v = parsed.data;
  const { profile, supabase } = await session();
  const me = await supabase.from("profiles").update({ digest_enabled: v.mine }).eq("id", profile.id);
  if (me.error) return fail("Could not save your choice.");
  if (can(profile.role, "manage_plan") && (v.team != null || v.reportDay != null)) {
    const { error } = await supabase
      .from("app_settings")
      .update({ ...(v.team != null ? { digest_enabled: v.team } : {}), ...(v.reportDay != null ? { report_day: v.reportDay } : {}) })
      .eq("id", true);
    if (error) return fail("Could not save the settings.");
  }
  refresh();
  return done;
}
