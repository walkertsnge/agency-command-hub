import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const params = z.object({
  token_hash: z.string().min(10),
  type: z.enum(["magiclink", "email", "signup", "invite"]),
});

// Token-hash sign-in (Supabase's SSR email-template flow). Works across devices, unlike PKCE.
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const parsed = params.safeParse(Object.fromEntries(searchParams));
  if (parsed.success) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      token_hash: parsed.data.token_hash,
      type: parsed.data.type as EmailOtpType,
    });
    if (!error) return NextResponse.redirect(`${origin}/`);
  }
  return NextResponse.redirect(`${origin}/login?error=link`);
}
