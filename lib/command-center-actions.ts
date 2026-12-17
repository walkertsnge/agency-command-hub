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

/**
 * Today panel: "Done" on a next action clears it from the client and logs it to activity, so the core pulses
 * and the ticker shows it. The client page then asks for the next action as usual.
 */
export async function completeNextAction(clientId: string): Promise<ActionResult> {
  const id = z.uuid().safeParse(clientId);
  if (!id.success) return { ok: false, error: "Unknown client" };
  const { profile, supabase } = await session();
  const { data: client } = await supabase.from("clients").select("slug, next_action").eq("id", id.data).maybeSingle();
  if (!client?.next_action) return { ok: false, error: "Nothing to mark done" };
  const { error } = await supabase.from("clients").update({ next_action: null, next_action_due: null }).eq("id", id.data);
  if (error) return { ok: false, error: "Could not mark it done." };
  await supabase.from("activity").insert({ client_id: id.data, kind: "next_action_done", payload: { action: client.next_action }, actor: profile.id });
  revalidatePath("/");
  revalidatePath(`/clients/${client.slug}`, "layout");
  return { ok: true, data: undefined };
}

/** Today panel: tick or untick one of the signed-in partner's goals for today. */
export async function setDailyGoalDone(goalId: string, done: boolean): Promise<ActionResult> {
  const id = z.uuid().safeParse(goalId);
  if (!id.success) return { ok: false, error: "Unknown goal" };
  const { profile, supabase } = await session();
  const { error } = await supabase.from("goals_daily").update({ done }).eq("id", id.data).eq("user_id", profile.id);
  if (error) return { ok: false, error: "Could not save the goal." };
  revalidatePath("/");
  return { ok: true, data: undefined };
}
