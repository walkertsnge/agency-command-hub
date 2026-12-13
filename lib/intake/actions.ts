"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { completeness, intakeDataSchema } from "./schema";

// Public actions for /intake/[token]. The token is the only credential; every write goes through
// the token-checking database functions, so these run with the anonymous key and no session.

const token = z.string().regex(/^[a-f0-9]{64}$/);
type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: "closed" | "invalid" | "failed" };

type Upload = { id: string; kind: "logo" | "photo"; name: string | null };
export type IntakeState = { business_name: string; data: Record<string, unknown>; completed_pct: number; submitted: boolean; expires_at: string; uploads: Upload[] };

export async function getIntakeState(raw: string): Promise<IntakeState | null> {
  const t = token.safeParse(raw);
  if (!t.success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("intake_get", { p_token: t.data });
  if (error || !data) return null;
  return data as IntakeState;
}

export async function saveIntake(rawToken: string, raw: Record<string, unknown>, submit = false): Promise<Result<{ pct: number }>> {
  const t = token.safeParse(rawToken);
  if (!t.success) return { ok: false, error: "invalid" };
  const parsed = intakeDataSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const state = await getIntakeState(t.data);
  if (!state || state.submitted) return { ok: false, error: "closed" };

  const pct = completeness(parsed.data, {
    photos: state.uploads.filter((u) => u.kind === "photo").length,
    logos: state.uploads.filter((u) => u.kind === "logo").length,
  });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("intake_save", { p_token: t.data, p_data: parsed.data, p_completed_pct: pct, p_submit: submit });
  if (error) return { ok: false, error: "failed" };
  if (!data) return { ok: false, error: "closed" };
  return { ok: true, data: { pct } };
}

const uploadSchema = z.object({
  kind: z.enum(["logo", "photo"]),
  path: z.string().max(200),
  originalName: z.string().max(200),
  width: z.number().int().positive().max(20000).optional(),
  height: z.number().int().positive().max(20000).optional(),
  colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).max(8).optional(),
});

export async function registerIntakeUpload(rawToken: string, input: z.input<typeof uploadSchema>): Promise<Result<{ id: string }>> {
  const t = token.safeParse(rawToken);
  const u = uploadSchema.safeParse(input);
  if (!t.success || !u.success || !u.data.path.startsWith(`intake/${t.data}/`)) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("intake_register_upload", {
    p_token: t.data,
    p_kind: u.data.kind,
    p_path: u.data.path,
    p_meta: { original_name: u.data.originalName, width: u.data.width, height: u.data.height, colors: u.data.colors },
  });
  if (error) return { ok: false, error: "failed" };
  if (!data) return { ok: false, error: "closed" };
  return { ok: true, data: { id: data } };
}

export async function removeIntakeUpload(rawToken: string, assetId: string): Promise<Result> {
  const t = token.safeParse(rawToken);
  if (!t.success || !z.uuid().safeParse(assetId).success) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("intake_remove_upload", { p_token: t.data, p_asset_id: assetId });
  if (error) return { ok: false, error: "failed" };
  return data ? { ok: true, data: undefined } : { ok: false, error: "closed" };
}
