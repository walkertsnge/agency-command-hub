// The money rules live with the Edge Functions that create Stripe checkouts, so the hub and the
// jobs can never disagree about IVA or the 50/50 split.
export * from "@/supabase/functions/_shared/money";
