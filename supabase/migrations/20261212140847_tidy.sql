-- due_at is overwritten by the edit_requests_due_at trigger; the default only lets inserts omit it.
alter table public.edit_requests alter column due_at set default now();

comment on table public.stripe_events is
  'Stripe webhook idempotency log. RLS on with no policies on purpose: only Edge Functions (service role) touch it.';
