import type { Database } from "@/lib/database.types";

export type Role = Database["public"]["Enums"]["user_role"];

/** Capabilities reserved for the owner (spec section 1). RLS enforces the same rules in the database. */
export const OWNER_ONLY = [
  "manage_users",
  "manage_integrations",
  "manage_api_keys",
  "manage_packages",
  "manage_plan",
  "delete_records",
] as const;
export type OwnerCapability = (typeof OWNER_ONLY)[number];

export function can(role: Role | null | undefined, capability: OwnerCapability): boolean {
  return role === "owner" && OWNER_ONLY.includes(capability);
}
