-- Demo data. Run AFTER creating your DJ user in Supabase Auth.
-- Replace the email below with your DJ account's email.
do $$
declare
  dj uuid := (select id from auth.users where email = 'dj@example.com' limit 1);
  pl uuid;
begin
  if dj is null then
    raise notice 'Create the DJ user first (Authentication > Users), then edit the email in seed.sql';
    return;
  end if;

  insert into public.playlists (owner_id, name, description)
  values (dj, 'Friday Night Set', 'Peak-time house & classics') returning id into pl;

  with s as (
    insert into public.songs (owner_id, title, artist, genre, bpm) values
      (dj, 'Cola', 'CamelPhat & Elderbrook', 'Tech House', 122),
      (dj, 'Losing It', 'Fisher', 'Tech House', 125),
      (dj, 'Innerbloom', 'RÜFÜS DU SOL', 'Melodic House', 120),
      (dj, 'Opus', 'Eric Prydz', 'Progressive House', 126),
      (dj, 'Jerusalema', 'Master KG', 'Afro House', 124),
      (dj, 'Strobe', 'deadmau5', 'Progressive House', 128),
      (dj, 'Blue Monday', 'New Order', '80s', 130),
      (dj, 'Show Me Love', 'Robin S', '90s', 120),
      (dj, 'Lady (Hear Me Tonight)', 'Modjo', '2000s', 126),
      (dj, 'Gasolina', 'Daddy Yankee', 'Latin', 96),
      (dj, 'Levitating', 'Dua Lipa', 'Commercial', 103),
      (dj, 'Age of Love', 'Age of Love', 'Techno', 132)
    returning id, created_at
  )
  insert into public.playlist_songs (playlist_id, song_id, position)
  select pl, id, row_number() over (order by created_at, id) from s;

  insert into public.events (owner_id, name, slug, dj_name, tagline, venue, playlist_id, request_price_cents, suggestion_price_cents)
  values (dj, 'Friday Night Session', 'friday-night', 'DJ KUK', 'Your song. Your moment.', 'Club Noir', pl, 500, 800)
  on conflict (slug) do nothing;
end $$;
