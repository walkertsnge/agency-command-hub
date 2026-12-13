import "server-only";
import { headers } from "next/headers";

/** The origin the current request came in on, for links we hand out (intake, proposals). */
export async function requestOrigin() {
  const h = await headers();
  return h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}
