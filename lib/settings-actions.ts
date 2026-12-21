"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getProfile } from "@/lib/auth/session";
import type { ActionResult } from "@/lib/clients/actions";
import { createClient } from "@/lib/supabase/server";

async function session() {
  const profile = await getProfile();
  if (!profile) throw new Error("Not signed in");
  return { profile, supabase: await createClient() };
}

/** Health page: "Mark fixed" closes an error. If it happens again it opens as a new one. */
export async function resolveAppError(errorId: string): Promise<ActionResult> {
  const id = z.uuid().safeParse(errorId);
  if (!id.success) return { ok: false, error: "Unknown error" };
  const { profile, supabase } = await session();
  const { error } = await supabase.from("app_errors").update({ resolved_at: new Date().toISOString(), resolved_by: profile.id }).eq("id", id.data).is("resolved_at", null);
  if (error) return { ok: false, error: "Could not mark it fixed." };
  revalidatePath("/settings/health");
  return { ok: true, data: undefined };
}

const role = z.enum(["owner", "partner"]);

/** Postgres raised a rule (42501, 22023, P0002): its message is written for people, so pass it on. */
function friendly(error: { code?: string; message: string } | null, fallback: string) {
  if (!error) return null;
  return ["42501", "22023", "P0002"].includes(error.code ?? "") ? error.message : fallback;
}

/** Team: invite someone, or bring a removed member back with their history. Owner only (checked in the database). */
export async function inviteMember(input: { email: string; role: string }): Promise<ActionResult<"invited" | "restored">> {
  const parsed = z.object({ email: z.email({ error: "Enter an email address." }), role }).safeParse({ email: input.email.trim(), role: input.role });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the email address." };
  const { supabase } = await session();
  const { data, error } = await supabase.rpc("invite_member", { p_email: parsed.data.email, p_role: parsed.data.role });
  const problem = friendly(error, "Could not invite them.");
  if (problem) return { ok: false, error: problem };
  revalidatePath("/settings/team");
  return { ok: true, data: data === "restored" ? "restored" : "invited" };
}

export async function setMemberRole(userId: string, newRole: string): Promise<ActionResult> {
  const parsed = z.object({ id: z.uuid(), role }).safeParse({ id: userId, role: newRole });
  if (!parsed.success) return { ok: false, error: "Unknown person or role" };
  const { supabase } = await session();
  const { error } = await supabase.rpc("set_member_role", { p_user: parsed.data.id, p_role: parsed.data.role });
  const problem = friendly(error, "Could not change the role.");
  if (problem) return { ok: false, error: problem };
  revalidatePath("/settings/team");
  return { ok: true, data: undefined };
}

export async function removeMember(userId: string): Promise<ActionResult> {
  const id = z.uuid().safeParse(userId);
  if (!id.success) return { ok: false, error: "Unknown person" };
  const { supabase } = await session();
  const { error } = await supabase.rpc("remove_member", { p_user: id.data });
  const problem = friendly(error, "Could not remove them.");
  if (problem) return { ok: false, error: problem };
  revalidatePath("/settings/team");
  return { ok: true, data: undefined };
}

/** Withdraw an invite nobody has used yet. Owner only (RLS on allowed_emails). */
export async function withdrawInvite(email: string): Promise<ActionResult> {
  const addr = z.email().safeParse(email);
  if (!addr.success) return { ok: false, error: "Unknown invite" };
  const { supabase } = await session();
  const { error, count } = await supabase.from("allowed_emails").delete({ count: "exact" }).eq("email", addr.data);
  if (error || !count) return { ok: false, error: "Could not withdraw the invite." };
  revalidatePath("/settings/team");
  return { ok: true, data: undefined };
}

/** Anyone can set their own display name (shown in the rail, the digest and the activity feed). */
export async function saveMyName(name: string): Promise<ActionResult> {
  const parsed = z.string().trim().min(1, "Enter a name.").max(60, "Keep it under 60 characters.").safeParse(name);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Enter a name." };
  const { profile, supabase } = await session();
  const { error } = await supabase.from("profiles").update({ full_name: parsed.data }).eq("id", profile.id);
  if (error) return { ok: false, error: "Could not save your name." };
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

const cents = z.number().int().min(0).max(10_000_000);

/** Package prices. New proposals use them; signed clients keep the prices on their proposal and subscription. */
export async function savePackage(input: { id: string; name: string; buildCents: number; monthlyCents: number; minTermMonths: number; active: boolean }): Promise<ActionResult> {
  const parsed = z
    .object({
      id: z.uuid(),
      name: z.string().trim().min(1, "Give the package a name.").max(40),
      buildCents: cents,
      monthlyCents: cents,
      minTermMonths: z.number().int().min(0).max(60),
      active: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the prices." };
  const { profile, supabase } = await session();
  if (profile.role !== "owner") return { ok: false, error: "Package prices are set by the owner." };
  const p = parsed.data;
  const { error, count } = await supabase
    .from("packages")
    .update({ name: p.name, build_cents: p.buildCents, monthly_cents: p.monthlyCents, min_term_months: p.minTermMonths, active: p.active }, { count: "exact" })
    .eq("id", p.id);
  if (error || !count) return { ok: false, error: "Could not save the package." };
  revalidatePath("/settings/packages");
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}
