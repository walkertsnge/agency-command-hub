"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getProfile } from "@/lib/auth/session";
import type { ActionResult } from "@/lib/clients/actions";
import { CHANNEL_IDS } from "@/lib/pipeline";
import { createClient } from "@/lib/supabase/server";

const fail = (error: string) => ({ ok: false as const, error });
const done = { ok: true as const, data: undefined };
const uuid = z.uuid();

async function session() {
  const profile = await getProfile();
  if (!profile) throw new Error("Not signed in");
  return { profile, supabase: await createClient() };
}

/** The client's workspace, the Command Center and the alert count in the rail. */
const refresh = () => revalidatePath("/", "layout");

// ---------------------------------------------------------------------------
// Edit requests: 48 hours from the moment the client asked
// ---------------------------------------------------------------------------
const editSchema = z.object({
  clientId: uuid,
  request: z.string().trim().min(3, "Write what they asked for").max(2000),
  channel: z.enum(CHANNEL_IDS),
  receivedAt: z.iso.datetime("Check the date"),
});

export async function logEditRequest(input: z.input<typeof editSchema>): Promise<ActionResult> {
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the request");
  const v = parsed.data;
  if (Date.parse(v.receivedAt) > Date.now() + 5 * 60_000) return fail("The date asked cannot be in the future.");
  const { profile, supabase } = await session();
  const { error } = await supabase.from("edit_requests").insert({ client_id: v.clientId, request: v.request, channel: v.channel, received_at: v.receivedAt, created_by: profile.id });
  if (error) return fail("Could not save the request.");
  refresh();
  return done;
}

/** Done now, or open again when it was ticked by mistake. */
export async function setEditDone(id: string, isDone: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Request not found");
  const { supabase } = await session();
  const { data, error } = await supabase.from("edit_requests").update({ done_at: isDone ? new Date().toISOString() : null }).eq("id", id).select("id").maybeSingle();
  if (error || !data) return fail("Could not save that.");
  refresh();
  return done;
}

// ---------------------------------------------------------------------------
// Monthly reports
// ---------------------------------------------------------------------------
const enquiries = z.number().int().min(0, "Enquiries start at 0").max(100_000).nullable();
const reportSchema = z.object({
  workDone: z.string().trim().max(4000),
  suggestion: z.string().trim().max(4000),
  formEnquiries: enquiries,
});

export async function saveReport(id: string, input: z.input<typeof reportSchema>): Promise<ActionResult> {
  const parsed = reportSchema.safeParse(input);
  if (!uuid.safeParse(id).success || !parsed.success) return fail(parsed.error?.issues[0]?.message ?? "Report not found");
  const { supabase } = await session();
  const { data, error } = await supabase
    .from("monthly_reports")
    .update({ work_done: parsed.data.workDone || null, suggestion: parsed.data.suggestion || null, form_enquiries: parsed.data.formEnquiries })
    .eq("id", id)
    .is("sent_at", null)
    .select("id")
    .maybeSingle();
  if (error || !data) return fail("Could not save the report. A sent report cannot change.");
  refresh();
  return done;
}

/** Opens the public link. The client sees nothing until someone passes it on. */
export async function shareReport(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Report not found");
  const { supabase } = await session();
  const { data } = await supabase.from("monthly_reports").select("suggestion, shared_at").eq("id", id).maybeSingle();
  if (!data) return fail("Report not found");
  if (!data.suggestion) return fail("Write what you would suggest next first: it is the part clients remember.");
  if (!data.shared_at) {
    const { error } = await supabase.from("monthly_reports").update({ shared_at: new Date().toISOString() }).eq("id", id).is("sent_at", null);
    if (error) return fail("Could not open the link.");
  }
  refresh();
  return done;
}

/** After the message went out by hand. Locks the report and goes in the approval log. */
export async function markReportSent(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Report not found");
  const { supabase } = await session();
  const { data, error } = await supabase
    .from("monthly_reports")
    .update({ sent_at: new Date().toISOString() })
    .eq("id", id)
    .is("sent_at", null)
    .not("shared_at", "is", null)
    .select("id")
    .maybeSingle();
  if (error || !data) return fail("Could not mark it as sent. Open the link first.");
  refresh();
  return done;
}

/** What the owner says they really got: the figure that renews the client. Can arrive after the report. */
export async function saveOwnerEnquiries(id: string, value: number | null): Promise<ActionResult> {
  const parsed = enquiries.safeParse(value);
  if (!uuid.safeParse(id).success || !parsed.success) return fail("Enter a number from 0");
  const { supabase } = await session();
  const { data, error } = await supabase.from("monthly_reports").update({ owner_reported_enquiries: parsed.data }).eq("id", id).select("id").maybeSingle();
  if (error || !data) return fail("Could not save the number.");
  refresh();
  return done;
}

// ---------------------------------------------------------------------------
// Quarterly review
// ---------------------------------------------------------------------------
const reviewSchema = z.object({ tier: z.boolean(), referrals: z.boolean(), domain: z.boolean(), notes: z.string().trim().max(2000), finish: z.boolean() });

export async function saveQuarterlyReview(id: string, input: z.input<typeof reviewSchema>): Promise<ActionResult> {
  const parsed = reviewSchema.safeParse(input);
  if (!uuid.safeParse(id).success || !parsed.success) return fail("Check the review");
  const v = parsed.data;
  if (v.finish && !(v.tier && v.referrals && v.domain)) return fail("Tick all three checks before finishing the review.");
  const { profile, supabase } = await session();
  const { data, error } = await supabase
    .from("quarterly_reviews")
    .update({
      tier_checked: v.tier,
      referrals_asked: v.referrals,
      domain_checked: v.domain,
      notes: v.notes || null,
      ...(v.finish ? { done_at: new Date().toISOString(), done_by: profile.id } : {}),
    })
    .eq("id", id)
    .is("done_at", null)
    .select("id")
    .maybeSingle();
  if (error || !data) return fail("Could not save the review.");
  refresh();
  return done;
}
