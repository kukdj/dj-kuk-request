import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/paginate";
import type { EventRow, PublicSong } from "@/lib/types";

export type PublicEvent = Pick<
  EventRow,
  | "id" | "name" | "slug" | "dj_name" | "tagline" | "venue" | "starts_at" | "cover_url"
  | "accepting_requests" | "request_price_cents" | "suggestion_price_cents" | "currency" | "playlist_id"
>;

const EVENT_COLUMNS =
  "id, name, slug, dj_name, tagline, venue, starts_at, cover_url, accepting_requests, request_price_cents, suggestion_price_cents, currency, playlist_id";

export const getPublicEvent = cache(async (slug: string): Promise<PublicEvent | null> => {
  const db = createAdminClient();
  const { data, error } = await db
    .from("events")
    .select(EVENT_COLUMNS)
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw error;
  return data as PublicEvent | null;
});

export async function getEventSongs(playlistId: string | null): Promise<PublicSong[]> {
  if (!playlistId) return [];
  const db = createAdminClient();
  const rows = await fetchAll<{ songs: unknown }>((from, to) =>
    db
      .from("playlist_songs")
      .select("position, songs(id, title, artist, genre, artwork_url, bpm)")
      .eq("playlist_id", playlistId)
      .order("position")
      .order("song_id")
      .range(from, to),
  );
  return rows.map((r) => r.songs as PublicSong).filter(Boolean);
}
