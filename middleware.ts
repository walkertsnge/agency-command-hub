import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

// Edge-runtime middleware: the form @opennextjs/cloudflare supports (Node `proxy.ts` is experimental there).
export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Skip static assets and the public client pages, which need no session.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|intake/|proposal/|report/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)"],
};
