"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({ email: z.email().max(254) });

export type LoginState = { status: "idle" | "sent" | "error"; message?: string };

export async function sendMagicLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = schema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { status: "error", message: "Enter a valid email address." };

  const h = await headers();
  const origin = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { emailRedirectTo: `${origin}/auth/callback` },
  });

  // Same answer whether or not the address is on the team list, so the form reveals nothing.
  if (error && error.status === 429) {
    // Supabase's built-in sender allows only a few emails an hour; custom SMTP lifts this.
    return {
      status: "error",
      message: "Sign-in email limit reached. Use the last link we sent, or try again within the hour.",
    };
  }
  return { status: "sent", message: "If that address is on the team list, a sign-in link is on its way." };
}
