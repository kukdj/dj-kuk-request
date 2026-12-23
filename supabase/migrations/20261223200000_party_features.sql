-- Party features: per-guest limit, priority requests, promo codes, votes, "now playing",
-- guest notifications for their own order, hidden genres, no repeats, guest language.

-- Events: rules and prices ---------------------------------------------------------
alter table public.events
  add column priority_price_cents integer not null default 300 check (priority_price_cents >= 0),
  add column max_songs_per_guest smallint not null default 3 check (max_songs_per_guest between 1 and 50),
  add column hidden_genres public.genre[] not null default '{}',
  add column block_repeats boolean not null default true;

-- Orders: anonymous device id (localStorage) and guest language ----------------------
alter table public.orders
  add column guest_token uuid,
  add column lang text not null default 'pt' check (lang in ('pt', 'en'));
create index orders_guest_idx on public.orders(event_id, guest_token);

-- Requests: priority and when it was played ------------------------------------------
alter table public.requests
  add column priority boolean not null default false,
  add column played_at timestamptz;
create index requests_played_idx on public.requests(event_id, played_at desc) where played_at is not null;

create or replace function public.requests_set_played_at() returns trigger language plpgsql as $$
begin
  if new.status = 'played' and old.status is distinct from 'played' then new.played_at = now();
  elsif new.status <> 'played' then new.played_at = null;
  end if;
  return new;
end $$;
create trigger requests_played_at before update of status on public.requests
  for each row execute function public.requests_set_played_at();

-- Guests waiting for "requests are open" keep their language too.
alter table public.event_watchers add column lang text not null default 'pt' check (lang in ('pt', 'en'));

-- Promo codes (free songs) -------------------------------------------------------------
create table public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9-]{3,30}$'),
  free_songs smallint not null default 1 check (free_songs between 1 and 10),
  max_uses integer check (max_uses is null or max_uses > 0),
  uses integer not null default 0,
  created_at timestamptz not null default now(),
  unique (event_id, code)
);
alter table public.promo_codes enable row level security;
create policy "owners manage promo codes" on public.promo_codes
  for all to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid()))
  with check (exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid()));

-- One redemption per device and code. Written only by the server.
create table public.promo_redemptions (
  promo_code_id uuid not null references public.promo_codes(id) on delete cascade,
  guest_token uuid not null,
  order_id uuid references public.orders(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (promo_code_id, guest_token)
);
alter table public.promo_redemptions enable row level security;
create policy "owners read promo redemptions" on public.promo_redemptions
  for select to authenticated
  using (exists (select 1 from public.promo_codes c join public.events e on e.id = c.event_id
                 where c.id = promo_code_id and e.owner_id = auth.uid()));

-- Atomically claims a code for a device; returns the number of free songs, or null.
create or replace function public.redeem_promo(p_event uuid, p_code text, p_guest uuid)
returns table (promo_code_id uuid, free_songs smallint)
language plpgsql security definer set search_path = public as $$
declare c public.promo_codes;
begin
  select * into c from public.promo_codes
   where event_id = p_event and code = upper(trim(p_code)) for update;
  if not found then return; end if;
  if c.max_uses is not null and c.uses >= c.max_uses then return; end if;
  insert into public.promo_redemptions (promo_code_id, guest_token) values (c.id, p_guest)
    on conflict do nothing;
  if not found then return; end if;
  update public.promo_codes set uses = uses + 1 where id = c.id;
  return query select c.id, c.free_songs;
end $$;

-- Gives a code back when the order it was used on is not paid.
create or replace function public.release_promo(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in delete from public.promo_redemptions where order_id = p_order returning promo_code_id loop
    update public.promo_codes set uses = greatest(uses - 1, 0) where id = r.promo_code_id;
  end loop;
end $$;

revoke execute on function public.redeem_promo(uuid, text, uuid) from public, anon, authenticated;
revoke execute on function public.release_promo(uuid) from public, anon, authenticated;
grant execute on function public.redeem_promo(uuid, text, uuid) to service_role;
grant execute on function public.release_promo(uuid) to service_role;

-- Votes (free hearts on songs) -----------------------------------------------------------
create table public.song_votes (
  event_id uuid not null references public.events(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  guest_token uuid not null,
  created_at timestamptz not null default now(),
  primary key (event_id, song_id, guest_token)
);
create index song_votes_event_idx on public.song_votes(event_id, song_id);
alter table public.song_votes enable row level security;
create policy "owners read votes" on public.song_votes
  for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid()));

-- Guests following their own order ("a tua música está a tocar") ---------------------------
create table public.order_watchers (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  lang text not null default 'pt' check (lang in ('pt', 'en')),
  created_at timestamptz not null default now(),
  unique (order_id, endpoint)
);
alter table public.order_watchers enable row level security;
