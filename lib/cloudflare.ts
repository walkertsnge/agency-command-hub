import "server-only";

// The Cloudflare API module (spec 6.6). The implementation lives with the Edge Functions that run
// the scheduled checks, so the hub and the jobs share one typed client.
export * from "@/supabase/functions/_shared/cloudflare";
