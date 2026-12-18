-- DJ push notifications + per-request refunds

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_owner_idx on public.push_subscriptions(owner_id);
alter table public.push_subscriptions enable row level security;
create policy "owners manage push subscriptions" on public.push_subscriptions
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Refund tracking per request (written only by the server with the service role).
create type public.refund_status as enum ('pending', 'succeeded', 'failed');
alter table public.requests
  add column refund_status public.refund_status,
  add column refund_amount_cents integer check (refund_amount_cents >= 0),
  add column stripe_refund_id text unique,
  add column refunded_at timestamptz;

-- Notifications are sent once per order.
alter table public.orders add column notified_at timestamptz;
