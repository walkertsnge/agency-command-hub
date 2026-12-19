-- M4: money.
--
-- 1. Proposals: totals come from the line items, terms lock once sent, and the client reads and
--    accepts through token-checking functions (no login, like the intake form).
-- 2. Payments: Stripe rows are written by Stripe events only; people record manual ones and may
--    edit the factura number and notes of any. A paid deposit updates the client.
-- 3. Stripe events: each event id is stored once and processed once, in one transaction. Events
--    that arrive early or fail are retried by pg_cron; payments from a customer not linked to a
--    client are kept, alerted, and booked as soon as the customer is linked.

-- ---------------------------------------------------------------------------
-- 1. Proposals
-- ---------------------------------------------------------------------------
alter table public.proposals
  add column package_name text,
  add column scope jsonb not null default '[]',            -- ["5–7 pages", ...]
  add column build_cents bigint not null default 0,        -- ex-IVA, from line_items
  add column monthly_cents bigint not null default 0,      -- ex-IVA, from line_items
  add column min_term_months int not null default 0 check (min_term_months between 0 and 60),
  add column retainer_starts_on date,                      -- planned launch; first SEPA charge
  add column public_origin text,                           -- where the link was issued from
  add column accepted_name text,
  add column declined_at timestamptz,
  add column checkout jsonb not null default '{}',         -- {deposit: {id, url}, retainer: {id, url}}
  add constraint proposals_totals check (build_cents >= 0 and monthly_cents >= 0),
  add constraint proposals_origin check (public_origin is null or public_origin ~* '^https?://[a-z0-9.-]+(:\d+)?$'),
  add constraint proposals_sent_complete check (
    status = 'draft' or (sent_at is not null and expires_at is not null and public_origin is not null)
  );
create index proposals_client_idx on public.proposals (client_id, created_at desc);

-- Not security definer: current_user is "authenticated" for the app, the owner inside the
-- public functions below, and service_role for the Edge Functions.
create function private.guard_proposal()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  item jsonb;
begin
  if tg_op = 'INSERT' and current_user = 'authenticated' and new.status <> 'draft' then
    raise exception 'A proposal starts as a draft' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' then
    if old.status <> 'draft' and (
      new.client_id, new.token, new.line_items, new.scope, coalesce(new.package_id, old.package_id), new.package_name, new.min_term_months, new.retainer_starts_on
    ) is distinct from (
      old.client_id, old.token, old.line_items, old.scope, old.package_id, old.package_name, old.min_term_months, old.retainer_starts_on
    ) then
      raise exception 'proposal_locked: the terms cannot change once the proposal is sent' using errcode = 'P0001';
    end if;
    if current_user = 'authenticated' and (
      (new.status is distinct from old.status
        and not (old.status = 'draft' and new.status = 'sent')
        and not (old.status in ('sent', 'viewed') and new.status = 'expired'))
      or (new.viewed_at, new.accepted_at, new.accepted_name, new.declined_at, new.checkout)
         is distinct from (old.viewed_at, old.accepted_at, old.accepted_name, old.declined_at, old.checkout)
    ) then
      raise exception 'Only the client can view, accept or decline a proposal' using errcode = '42501';
    end if;
  end if;

  if jsonb_typeof(new.line_items) <> 'array' or jsonb_typeof(new.scope) <> 'array' then
    raise exception 'Line items and scope must be lists' using errcode = '22023';
  end if;
  new.build_cents := 0;
  new.monthly_cents := 0;
  for item in select value from jsonb_array_elements(new.line_items) loop
    if nullif(trim(item ->> 'label'), '') is null or (item ->> 'cents') !~ '^-?\d{1,9}$'
       or coalesce(item ->> 'type', '') not in ('build', 'monthly') then
      raise exception 'Invalid line item' using errcode = '22023';
    end if;
    if item ->> 'type' = 'build' then
      new.build_cents := new.build_cents + (item ->> 'cents')::bigint;
    else
      new.monthly_cents := new.monthly_cents + (item ->> 'cents')::bigint;
    end if;
  end loop;
  return new;
end;
$$;

create trigger proposals_guard before insert or update on public.proposals
  for each row execute function private.guard_proposal();

-- ---------------------------------------------------------------------------
-- 2. Payments and subscriptions
-- ---------------------------------------------------------------------------
alter table public.payments
  add column proposal_id uuid references public.proposals (id) on delete set null,
  add column refund_of uuid references public.payments (id) on delete set null;
create index payments_client_idx on public.payments (client_id, paid_at desc);

alter table public.subscriptions
  add column proposal_id uuid references public.proposals (id) on delete set null,
  add column stripe_payment_method_id text,
  add column stripe_updated_at timestamptz,
  add column created_at timestamptz not null default now();
create index subscriptions_client_idx on public.subscriptions (client_id);

create function private.guard_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if current_user = 'authenticated' and old.source = 'stripe' then
      raise exception 'Stripe payments are corrected in Stripe, not here' using errcode = '42501';
    end if;
    return old;
  end if;
  if current_user <> 'authenticated' then
    return new; -- Stripe events and foreign keys
  end if;
  if tg_op = 'INSERT' then
    if new.source <> 'manual' or new.stripe_object_id is not null then
      raise exception 'Stripe payments come from Stripe only' using errcode = '42501';
    end if;
    new.recorded_by := (select auth.uid());
    return new;
  end if;
  if (to_jsonb(new) - 'factura_number' - 'notes') is distinct from (to_jsonb(old) - 'factura_number' - 'notes') then
    raise exception 'Only the factura number and notes of a payment can be edited' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger payments_guard before insert or update or delete on public.payments
  for each row execute function private.guard_payment();

-- Subscriptions mirror Stripe: nobody edits MRR by hand.
drop policy "members insert" on public.subscriptions;
drop policy "members update" on public.subscriptions;
drop policy "owner deletes" on public.subscriptions;

create function private.deposit_from_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid := coalesce(new.client_id, old.client_id);
  paid bigint;
begin
  if coalesce(new.kind, old.kind) <> 'deposit' or target is null then
    return null;
  end if;
  select coalesce(sum(p.amount_cents), 0) into paid
  from public.payments p where p.client_id = target and p.kind = 'deposit';
  update public.clients c
  set deposit_status = case when paid > 0 then 'paid'::public.deposit_status else 'requested'::public.deposit_status end
  where c.id = target;
  return null;
end;
$$;

create trigger payments_deposit_status after insert or delete on public.payments
  for each row execute function private.deposit_from_payment();

-- ---------------------------------------------------------------------------
-- Approval log: what a person decided about money, written by the database whatever the route.
-- ---------------------------------------------------------------------------
create function private.log_money_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid := (select auth.uid());
  action text;
  details jsonb;
  client uuid;
begin
  if tg_table_name = 'payments' then
    if new.source <> 'manual' then return null; end if;
    action := 'payment_recorded';
    client := new.client_id;
    details := jsonb_build_object('kind', new.kind, 'amount_cents', new.amount_cents, 'iva_cents', new.iva_cents, 'paid_at', new.paid_at);
  elsif tg_table_name = 'proposals' then
    if old.status <> 'draft' or new.status <> 'sent' then return null; end if;
    action := 'proposal_sent';
    client := new.client_id;
    details := jsonb_build_object('package', new.package_name, 'build_cents', new.build_cents, 'monthly_cents', new.monthly_cents, 'min_term_months', new.min_term_months);
  else
    if new.stage not in ('won', 'lost') or new.stage = old.stage then return null; end if;
    action := 'stage_' || new.stage;
    client := new.id;
    details := jsonb_build_object('from', old.stage, 'to', new.stage, 'package_id', new.package_id, 'reason', new.lost_reason);
    update public.alerts set resolved_at = now()
    where rule = 'proposal_accepted' and client_id = new.id and resolved_at is null;
  end if;
  if exists (select 1 from public.profiles where id = who) then
    insert into public.approval_log (action_type, client_id, approved, approved_by, result, result_ref)
    values (action, client, details, who, 'done', tg_table_name || ':' || new.id);
  end if;
  return null;
end;
$$;

create trigger payments_approval after insert on public.payments
  for each row execute function private.log_money_approval();
create trigger proposals_approval after update of status on public.proposals
  for each row execute function private.log_money_approval();
create trigger clients_approval after update of stage on public.clients
  for each row execute function private.log_money_approval();

-- ---------------------------------------------------------------------------
-- Public proposal page: the token is the only credential.
-- ---------------------------------------------------------------------------
create function private.proposal_readable(p public.proposals)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p.status = 'accepted' or (p.status in ('sent', 'viewed') and p.expires_at > now());
$$;

create function public.proposal_get(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  p public.proposals;
begin
  select * into p from public.proposals where token = p_token;
  if not found or not private.proposal_readable(p) then
    return null;
  end if;
  return jsonb_build_object(
    'business_name', (select c.business_name from public.clients c where c.id = p.client_id),
    'package_name', p.package_name,
    'scope', p.scope,
    'line_items', p.line_items,
    'build_cents', p.build_cents,
    'monthly_cents', p.monthly_cents,
    'min_term_months', p.min_term_months,
    'retainer_starts_on', p.retainer_starts_on,
    'status', p.status,
    'sent_at', p.sent_at,
    'expires_at', p.expires_at,
    'accepted_at', p.accepted_at,
    'accepted_name', p.accepted_name,
    'deposit_paid', coalesce((select sum(x.amount_cents) > 0 from public.payments x where x.proposal_id = p.id and x.kind = 'deposit'), false),
    'retainer_ready', exists (select 1 from public.subscriptions s where s.proposal_id = p.id and s.status in ('active', 'trialing', 'past_due'))
  );
end;
$$;

-- Called from the page once it runs in a browser, so a WhatsApp link preview is not a "view".
create function public.proposal_mark_viewed(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.proposals
  set status = 'viewed', viewed_at = now()
  where token = p_token and status = 'sent' and expires_at > now() and not private.is_member();
$$;

-- Acceptance records who and when and tells the team. Moving to Won stays a person's decision.
create function public.proposal_accept(p_token text, p_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.proposals;
  c public.clients;
  who text := left(trim(coalesce(p_name, '')), 120);
begin
  if length(who) < 2 then
    raise exception 'A name is required' using errcode = '22023';
  end if;
  select * into p from public.proposals where token = p_token for update;
  if not found or not private.proposal_readable(p) then
    return false;
  end if;
  if p.status = 'accepted' then
    return true;
  end if;

  update public.proposals
  set status = 'accepted', accepted_at = now(), accepted_name = who, viewed_at = coalesce(viewed_at, now())
  where id = p.id;

  update public.clients
  set package_id = coalesce(p.package_id, package_id),
      deposit_status = case when deposit_status = 'none' and p.build_cents > 0 then 'requested' else deposit_status end,
      next_action = 'Proposal accepted: confirm Won',
      next_action_due = now()
  where id = p.client_id
  returning * into c;

  insert into public.activity (client_id, kind, payload)
  values (p.client_id, 'proposal_accepted', jsonb_build_object('proposal_id', p.id, 'name', who));
  perform private.raise_alert('proposal_accepted', 'info', p.client_id, 'proposal:' || p.id,
    c.business_name || ' accepted the proposal', '/clients/' || c.slug || '/money');
  return true;
end;
$$;

create function public.proposal_decline(p_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.proposals;
begin
  update public.proposals set status = 'declined', declined_at = now()
  where token = p_token and status in ('sent', 'viewed') and expires_at > now()
  returning * into p;
  if not found then
    return false;
  end if;
  insert into public.activity (client_id, kind, payload)
  values (p.client_id, 'proposal_declined', jsonb_build_object('proposal_id', p.id));
  return true;
end;
$$;

revoke all on function public.proposal_get(text) from public;
revoke all on function public.proposal_mark_viewed(text) from public;
revoke all on function public.proposal_accept(text, text) from public;
revoke all on function public.proposal_decline(text) from public;
grant execute on function public.proposal_get(text) to anon, authenticated;
grant execute on function public.proposal_mark_viewed(text) to anon, authenticated;
grant execute on function public.proposal_accept(text, text) to anon, authenticated;
grant execute on function public.proposal_decline(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Stripe events
-- ---------------------------------------------------------------------------
alter table public.stripe_events
  add column outcome text,
  add column attempts int not null default 0;
create index stripe_events_pending_idx on public.stripe_events (received_at) where processed_at is null;

-- Stores a verified event. False when the id is already there: a replay.
create function public.stripe_store_event(p_event jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.stripe_events (id, type, payload)
  values (p_event ->> 'id', p_event ->> 'type', p_event)
  on conflict (id) do nothing;
  return found;
end;
$$;

-- Stripe amounts include IVA. Same rounding as splitGross() in _shared/money.ts.
create function private.net_of_iva(p_gross bigint)
returns bigint
language sql
immutable
set search_path = ''
as $$ select round(p_gross * 100 / 121.0)::bigint $$;

create function private.eur(p_cents bigint)
returns text
language sql
immutable
set search_path = ''
as $$ select '€' || trim(to_char(p_cents / 100.0, 'FM999G999G990D00')) $$;

create function private.stripe_apply(e public.stripe_events)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  o jsonb := e.payload -> 'data' -> 'object';
  meta jsonb := coalesce(nullif(o -> 'metadata', 'null'), '{}');
  happened timestamptz := to_timestamp((e.payload ->> 'created')::bigint);
  customer text := o ->> 'customer';
  c public.clients;
  prop public.proposals;
  original public.payments;
  sub_id text;
  gross bigint;
  net bigint;
  monthly numeric;
  pay_kind public.payment_kind;
  object_id text;
  already bigint;
  mandate public.mandate_status;
begin
  if e.type = 'mandate.updated' then
    mandate := case o ->> 'status' when 'active' then 'active' when 'pending' then 'pending' else 'revoked' end;
    update public.clients set mandate_status = mandate
    where id in (select s.client_id from public.subscriptions s where s.stripe_payment_method_id = o ->> 'payment_method');
    return case when found then 'applied' else 'ignored' end;
  end if;

  if e.type not in (
    'payment_intent.succeeded', 'checkout.session.completed', 'checkout.session.async_payment_succeeded',
    'checkout.session.async_payment_failed', 'invoice.paid', 'invoice.payment_failed', 'charge.refunded',
    'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted'
  ) then
    return 'ignored';
  end if;

  select * into c from public.clients where stripe_customer_id = customer;
  if meta ->> 'proposal_id' is not null then
    select * into prop from public.proposals where id::text = meta ->> 'proposal_id';
    if c.id is null and prop.id is not null then
      select * into c from public.clients where id = prop.client_id;
    end if;
  end if;

  -- What money this event moves, if any.
  if e.type = 'payment_intent.succeeded' then
    -- Only payments the hub asked for. Invoices arrive as invoice.paid, the rest as checkout sessions.
    if coalesce(meta ->> 'kind', '') not in ('deposit', 'balance') then
      return 'ignored';
    end if;
    gross := (o ->> 'amount_received')::bigint;
    pay_kind := (meta ->> 'kind')::public.payment_kind;
    object_id := o ->> 'id';
  elsif e.type in ('checkout.session.completed', 'checkout.session.async_payment_succeeded') then
    if o ->> 'mode' = 'subscription' and c.id is not null and (o -> 'payment_method_types') = '["sepa_debit"]' then
      -- The client has just signed the direct debit mandate in Checkout.
      update public.clients set mandate_status = 'active' where id = c.id and mandate_status <> 'active';
      return 'applied';
    end if;
    if o ->> 'mode' <> 'payment' or o ->> 'payment_status' <> 'paid' or meta ? 'kind' then
      return 'ignored';
    end if;
    gross := (o ->> 'amount_total')::bigint;
    pay_kind := 'other';
    object_id := o ->> 'payment_intent';
  elsif e.type = 'invoice.paid' then
    gross := (o ->> 'amount_paid')::bigint;
    if gross = 0 then
      return 'ignored'; -- the €0 invoice of a retainer that starts at launch
    end if;
    sub_id := coalesce(o #>> '{parent,subscription_details,subscription}', o ->> 'subscription');
    pay_kind := case when sub_id is null then 'other' else 'retainer' end;
    object_id := o ->> 'id';
    happened := coalesce(to_timestamp((o #>> '{status_transitions,paid_at}')::bigint), happened);
  end if;

  if c.id is null then
    -- Money must never go missing quietly: say so, and keep the event for when it is linked.
    if gross > 0 then
      perform private.raise_alert('stripe_unlinked', 'warn', null, 'stripe:' || coalesce(customer, e.id),
        'Stripe payment of ' || private.eur(gross) || ' from ' || coalesce(customer, 'a guest') || ' is not linked to a client', '/revenue');
    end if;
    return 'unlinked';
  end if;

  if gross is not null and coalesce(o ->> 'currency', '') <> 'eur' then
    raise exception 'Only EUR payments can be booked (got %)', o ->> 'currency';
  end if;
  if gross is not null then
    net := private.net_of_iva(gross);
    insert into public.payments (client_id, source, kind, amount_cents, iva_cents, paid_at, stripe_object_id, proposal_id)
    values (c.id, 'stripe', pay_kind, net, gross - net, happened, object_id, prop.id)
    on conflict (stripe_object_id) do nothing;
    if not found then
      return 'duplicate';
    end if;
    perform private.resolve_alert('payment_failed', case when pay_kind = 'retainer' then 'invoice:' || object_id else 'proposal:' || prop.id end);
    return 'applied';
  end if;

  if e.type in ('invoice.payment_failed', 'checkout.session.async_payment_failed') then
    perform private.raise_alert('payment_failed', 'critical', c.id,
      case when e.type = 'invoice.payment_failed' then 'invoice:' || (o ->> 'id') else 'proposal:' || coalesce(prop.id::text, o ->> 'id') end,
      c.business_name || ': payment of ' || private.eur(coalesce(o ->> 'amount_due', o ->> 'amount_total')::bigint) || ' failed',
      '/clients/' || c.slug || '/money');
    return 'applied';
  end if;

  if e.type = 'charge.refunded' then
    select * into original from public.payments p
    where p.client_id = c.id and p.source = 'stripe' and p.refund_of is null
      and (p.stripe_object_id = o ->> 'payment_intent'
           or (p.kind in ('retainer', 'other') and p.amount_cents + p.iva_cents = (o ->> 'amount')::bigint))
    order by (p.stripe_object_id = o ->> 'payment_intent') desc,
             abs(extract(epoch from p.paid_at) - (o ->> 'created')::bigint)
    limit 1;
    if original.id is null then
      raise exception 'The payment this refund belongs to is not recorded yet';
    end if;
    -- amount_refunded is the running total, so only the new part is booked.
    select coalesce(-sum(p.amount_cents + p.iva_cents), 0) into already from public.payments p where p.refund_of = original.id;
    gross := (o ->> 'amount_refunded')::bigint - already;
    if gross <= 0 then
      return 'duplicate';
    end if;
    net := private.net_of_iva(gross);
    insert into public.payments (client_id, source, kind, amount_cents, iva_cents, paid_at, stripe_object_id, proposal_id, refund_of, notes)
    values (c.id, 'stripe', original.kind, -net, -(gross - net), happened, (o ->> 'id') || ':' || (o ->> 'amount_refunded'), original.proposal_id, original.id, 'Refund')
    on conflict (stripe_object_id) do nothing;
    return 'applied';
  end if;

  -- customer.subscription.*: the latest state wins, whatever order events arrive in.
  select sum((i ->> 'quantity')::numeric * (i #>> '{price,unit_amount}')::numeric
             / case i #>> '{price,recurring,interval}' when 'year' then 12 when 'month' then 1 when 'week' then 12 / 52.0 else 12 / 365.0 end
             / greatest(1, (i #>> '{price,recurring,interval_count}')::numeric))
  into monthly from jsonb_array_elements(o #> '{items,data}') i;

  insert into public.subscriptions as s (
    client_id, stripe_subscription_id, monthly_cents, status, started_at, min_term_end, canceled_at,
    updated_at, proposal_id, stripe_payment_method_id, stripe_updated_at
  ) values (
    c.id, o ->> 'id', private.net_of_iva(round(coalesce(monthly, 0))::bigint), o ->> 'status',
    to_timestamp((o ->> 'start_date')::bigint),
    case when (meta ->> 'min_term_months') ~ '^[1-9]\d?$' then
      (to_timestamp(coalesce(o ->> 'trial_end', o ->> 'start_date')::bigint) + make_interval(months => (meta ->> 'min_term_months')::int))::date end,
    to_timestamp((o ->> 'ended_at')::bigint),
    now(), prop.id, o ->> 'default_payment_method', happened
  )
  on conflict (stripe_subscription_id) do update set
    client_id = excluded.client_id, monthly_cents = excluded.monthly_cents, status = excluded.status,
    started_at = excluded.started_at, min_term_end = excluded.min_term_end, canceled_at = excluded.canceled_at,
    updated_at = now(), proposal_id = coalesce(excluded.proposal_id, s.proposal_id),
    stripe_payment_method_id = coalesce(excluded.stripe_payment_method_id, s.stripe_payment_method_id),
    stripe_updated_at = excluded.stripe_updated_at
  -- Stripe times are whole seconds: on a tie, "created" never overwrites a later change.
  where s.stripe_updated_at is null or s.stripe_updated_at < excluded.stripe_updated_at
     or (s.stripe_updated_at = excluded.stripe_updated_at and e.type <> 'customer.subscription.created');
  if not found then
    return 'stale';
  end if;

  if (o #> '{payment_settings,payment_method_types}') ? 'sepa_debit' and o ->> 'status' in ('active', 'trialing') and o ->> 'default_payment_method' is not null then
    update public.clients set mandate_status = 'active' where id = c.id and mandate_status <> 'active';
  end if;
  return 'applied';
end;
$$;

create function public.stripe_process_event(p_event_id text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.stripe_events;
  result text;
begin
  select * into e from public.stripe_events where id = p_event_id for update;
  if not found then
    return 'missing';
  end if;
  if e.processed_at is not null then
    return 'already';
  end if;
  begin
    result := private.stripe_apply(e);
    update public.stripe_events
    set processed_at = now(), outcome = result, error = null, attempts = attempts + 1
    where id = p_event_id;
    update public.integrations 
    set status = 'ok', last_sync_at = now(), last_error = null, config = config || jsonb_build_object('livemode', e.payload -> 'livemode')
    where kind = 'stripe';
  exception when others then
    result := 'error';
    update public.stripe_events set error = left(sqlerrm, 500), attempts = attempts + 1 where id = p_event_id;
    update public.integrations set status = 'error', last_error = left(sqlerrm, 300) where kind = 'stripe';
  end;
  return result;
end;
$$;

-- Retries what the webhook could not finish. Oldest first; gives up (and alerts) after 20 tries.
create function private.stripe_process_pending()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n int := 0;
begin
  for r in
    select id, type, attempts from public.stripe_events
    where processed_at is null and attempts < 20
    order by (payload ->> 'created')::bigint, received_at limit 200
  loop
    if public.stripe_process_event(r.id) = 'error' and r.attempts = 19 then
      perform private.raise_alert('stripe_event_failed', 'warn', null, 'stripe_event:' || r.id,
        'A Stripe event (' || r.type || ') could not be processed', '/revenue');
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Linking a customer books everything Stripe already reported for it.
create function private.relink_stripe_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  perform private.resolve_alert('stripe_unlinked', 'stripe:' || new.stripe_customer_id);
  for r in
    update public.stripe_events set processed_at = null, outcome = null, attempts = 0
    where outcome = 'unlinked' and payload #>> '{data,object,customer}' = new.stripe_customer_id
    returning id, (payload ->> 'created')::bigint as created
  loop
    null;
  end loop;
  perform private.stripe_process_pending();
  return null;
end;
$$;

create trigger clients_stripe_linked after update of stripe_customer_id on public.clients
  for each row when (new.stripe_customer_id is not null and new.stripe_customer_id is distinct from old.stripe_customer_id)
  execute function private.relink_stripe_events();

revoke all on function public.stripe_store_event(jsonb) from public, anon, authenticated;
revoke all on function public.stripe_process_event(text) from public, anon, authenticated;
revoke all on function private.stripe_apply(public.stripe_events) from public;
revoke all on function private.stripe_process_pending() from public;
grant execute on function public.stripe_store_event(jsonb) to service_role;
grant execute on function public.stripe_process_event(text) to service_role;

select cron.schedule('stripe-pending', '*/5 * * * *', $$select private.stripe_process_pending()$$);
-- Once a day, ask Stripe for its recent events and store any the webhook never received.
select cron.schedule('stripe-reconcile', '45 3 * * *', $$select private.invoke_job('stripe-reconcile')$$);
