-- Guests who asked to be notified when an event opens requests.
-- Written and read only by the server (service role); no policies on purpose.
create table public.event_watchers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  unique (event_id, endpoint)
);
alter table public.event_watchers enable row level security;

-- New events start with requests closed; the DJ opens them with "Começar pedidos".
alter table public.events alter column accepting_requests set default false;
