-- DJ KUK REQUEST — initial schema
-- Public (anonymous) visitors never query tables directly: the Next.js server reads
-- public data with the service-role key and explicit filters. RLS below only grants
-- authenticated DJs access to their own rows.

create extension if not exists pgcrypto;

create type public.genre as enum (
  'House','Tech House','Afro House','Melodic House','Progressive House',
  'Techno','Commercial','80s','90s','2000s','Latin','Other'
);
create type public.payment_status as enum ('pending','paid','free','failed','expired','refunded');
create type public.request_status as enum ('pending','approved','rejected','played');
create type public.request_kind as enum ('request','suggestion');

-- Songs library ---------------------------------------------------------------
create table public.songs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  artist text not null check (char_length(artist) between 1 and 120),
  genre public.genre not null default 'Other',
  artwork_url text,
  bpm smallint check (bpm between 40 and 220),
  duration_seconds integer check (duration_seconds > 0),
  created_at timestamptz not null default now()
);
create index songs_owner_idx on public.songs(owner_id);
create index songs_search_idx on public.songs using gin (to_tsvector('simple', title || ' ' || artist));

-- Playlists ---------------------------------------------------------------------
create table public.playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text,
  created_at timestamptz not null default now()
);
create index playlists_owner_idx on public.playlists(owner_id);

create table public.playlist_songs (
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  position integer not null default 0,
  added_at timestamptz not null default now(),
  primary key (playlist_id, song_id)
);
create index playlist_songs_position_idx on public.playlist_songs(playlist_id, position);

-- Events ------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  dj_name text not null default 'DJ KUK',
  tagline text,
  venue text,
  starts_at timestamptz,
  cover_url text,
  playlist_id uuid references public.playlists(id) on delete set null,
  is_active boolean not null default true,
  accepting_requests boolean not null default true,
  request_price_cents integer not null default 500 check (request_price_cents >= 0),
  suggestion_price_cents integer not null default 800 check (suggestion_price_cents >= 0),
  currency text not null default 'eur' check (currency in ('eur','usd','gbp','brl')),
  created_at timestamptz not null default now()
);
create index events_owner_idx on public.events(owner_id);

-- Orders (one checkout) & requests (one line per song / suggestion) ---------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  requester_name text,
  message text,
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null,
  payment_status public.payment_status not null default 'pending',
  stripe_session_id text unique,
  stripe_payment_intent text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index orders_event_idx on public.orders(event_id, created_at desc);

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  song_id uuid references public.songs(id) on delete set null,
  kind public.request_kind not null,
  title text not null,
  artist text not null,
  genre public.genre,
  artwork_url text,
  amount_cents integer not null check (amount_cents >= 0),
  status public.request_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index requests_event_idx on public.requests(event_id, status, created_at);
create index requests_order_idx on public.requests(order_id);

-- Row Level Security ------------------------------------------------------------
alter table public.songs enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_songs enable row level security;
alter table public.events enable row level security;
alter table public.orders enable row level security;
alter table public.requests enable row level security;

create policy "owners manage songs" on public.songs
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "owners manage playlists" on public.playlists
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "owners manage playlist songs" on public.playlist_songs
  for all to authenticated
  using (exists (select 1 from public.playlists p where p.id = playlist_id and p.owner_id = auth.uid()))
  with check (
    exists (select 1 from public.playlists p where p.id = playlist_id and p.owner_id = auth.uid())
    and exists (select 1 from public.songs s where s.id = song_id and s.owner_id = auth.uid())
  );

create policy "owners manage events" on public.events
  for all to authenticated using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and (playlist_id is null or exists (select 1 from public.playlists p where p.id = playlist_id and p.owner_id = auth.uid()))
  );

-- Orders are created by the server (service role) and only read by the DJ.
create policy "owners read orders" on public.orders
  for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid()));

create policy "owners read requests" on public.requests
  for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid()));

-- DJs may only change a request's status (enforced by column privileges below).
create policy "owners update requests" on public.requests
  for update to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid()))
  with check (exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid()));

revoke update on public.requests from authenticated;
grant update (status, updated_at) on public.requests to authenticated;

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger requests_touch before update on public.requests
  for each row execute function public.touch_updated_at();

-- Artwork storage ---------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('artwork', 'artwork', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "artwork upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'artwork' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "artwork manage own files" on storage.objects
  for update to authenticated
  using (bucket_id = 'artwork' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "artwork delete own files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'artwork' and (storage.foldername(name))[1] = auth.uid()::text);
