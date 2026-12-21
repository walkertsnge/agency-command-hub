import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

/** The signed-in person's own profile row, removed or not. Cached per request. */
const ownProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) return null;
  const { data } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  return data;
});

/** The signed-in team member, or null. Someone the owner removed is not a member. */
export async function getProfile(): Promise<Profile | null> {
  const profile = await ownProfile();
  return profile && !profile.removed_at ? profile : null;
}

/** True when the person is signed in but the owner removed their access. */
export async function wasRemoved(): Promise<boolean> {
  return Boolean((await ownProfile())?.removed_at);
}

/** For pages inside the hub: signed out (or not a team member) goes to /login. */
export async function requireMember(): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  return profile;
}
