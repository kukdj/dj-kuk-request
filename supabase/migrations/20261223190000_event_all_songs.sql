-- An event can offer the DJ's whole library instead of a single playlist.
alter table public.events add column all_songs boolean not null default false;
