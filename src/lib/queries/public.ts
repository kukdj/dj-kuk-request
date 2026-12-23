import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/paginate";
import type { EventRow, PublicSong } from "@/lib/types";

export type PublicEvent = Pick<
  EventRow,
  | "id" | "name" | "slug" | "dj_name" | "tagline" | "venue" | "starts_at" | "cover_url"
  | "accepting_requests" | "request_price_cents" | "suggestion_price_cents" | "priority_price_cents" | "currency" | "playlist_id"
  | "all_songs" | "owner_id" | "max_songs_per_guest" | "hidden_genres" | "block_repeats"
>;

const EVENT_COLUMNS =
  "id, name, slug, dj_name, tagline, venue, starts_at, cover_url, accepting_requests, request_price_cents, suggestion_price_cents, priority_price_cents, currency, playlist_id, all_songs, owner_id, max_songs_per_guest, hidden_genres, block_repeats";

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

/** Songs guests can request: the DJ's whole library, or the event's playlist in order, minus hidden genres. */
export async function getEventSongs(
  event: Pick<PublicEvent, "all_songs" | "owner_id" | "playlist_id" | "hidden_genres">,
): Promise<PublicSong[]> {
  const db = createAdminClient();
  const hidden = new Set<string>(event.hidden_genres ?? []);
  let songs: PublicSong[];
  if (event.all_songs) {
    songs = await fetchAll<PublicSong>((from, to) =>
      db
        .from("songs")
        .select("id, title, artist, genre, artwork_url, bpm")
        .eq("owner_id", event.owner_id)
        .order("artist")
        .order("title")
        .order("id")
        .range(from, to),
    );
  } else {
    const playlistId = event.playlist_id;
    if (!playlistId) return [];
    const rows = await fetchAll<{ songs: unknown }>((from, to) =>
      db
        .from("playlist_songs")
        .select("position, songs(id, title, artist, genre, artwork_url, bpm)")
        .eq("playlist_id", playlistId)
        .order("position")
        .order("song_id")
        .range(from, to),
    );
    songs = rows.map((r) => r.songs as PublicSong).filter(Boolean);
  }
  return hidden.size ? songs.filter((s) => !hidden.has(s.genre)) : songs;
}

export type NowPlaying = { id: string; title: string; artist: string; artwork_url: string | null; requester_name: string | null };

/** What is happening at the event right now, as guests and the projector screen see it. */
export async function getEventLive(eventId: string) {
  const db = createAdminClient();
  type LiveRow = {
    id: string; song_id: string | null; title: string; artist: string; artwork_url: string | null; status: string;
    priority: boolean; played_at: string | null; created_at: string;
    orders: { requester_name: string | null; message: string | null; payment_status: string };
  };
  const [rawRequests, votes] = await Promise.all([
    fetchAll<unknown>((from, to) =>
      db
        .from("requests")
        .select("id, song_id, title, artist, artwork_url, status, priority, played_at, created_at, orders!inner(requester_name, message, payment_status)")
        .eq("event_id", eventId)
        .in("orders.payment_status", ["paid", "free"])
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    fetchAll<{ song_id: string }>((from, to) =>
      db.from("song_votes").select("song_id").eq("event_id", eventId).order("song_id").order("guest_token").range(from, to),
    ),
  ]);
  const requests = rawRequests as LiveRow[];

  const played = requests.filter((r) => r.status === "played" && r.played_at).sort((a, b) => b.played_at!.localeCompare(a.played_at!));
  const latest = played[0];
  const nowPlaying: NowPlaying | null = latest
    ? { id: latest.id, title: latest.title, artist: latest.artist, artwork_url: latest.artwork_url, requester_name: latest.orders.requester_name }
    : null;

  const upcoming = requests
    .filter((r) => r.status === "approved")
    .sort((a, b) => Number(b.priority) - Number(a.priority) || a.created_at.localeCompare(b.created_at))
    .map((r) => ({ id: r.id, title: r.title, artist: r.artist, artwork_url: r.artwork_url, priority: r.priority, requester_name: r.orders.requester_name }));

  // Dedications only from requests the DJ accepted (or played): the DJ moderates what goes on screen.
  const seenOrders = new Set<string>();
  const dedications = requests
    .filter((r) => (r.status === "approved" || r.status === "played") && r.orders.message)
    .reverse()
    .filter((r) => { const k = `${r.orders.requester_name}|${r.orders.message}`; if (seenOrders.has(k)) return false; seenOrders.add(k); return true; })
    .slice(0, 6)
    .map((r) => ({ id: r.id, name: r.orders.requester_name, message: r.orders.message!, title: r.title }));

  const voteCounts: Record<string, number> = {};
  votes.forEach((v) => { voteCounts[v.song_id] = (voteCounts[v.song_id] ?? 0) + 1; });

  return {
    nowPlaying,
    upcoming,
    dedications,
    voteCounts,
    playedSongIds: [...new Set(played.map((r) => r.song_id).filter((x): x is string => Boolean(x)))],
    requestedSongIds: [...new Set(requests.filter((r) => r.status === "pending" || r.status === "approved").map((r) => r.song_id).filter((x): x is string => Boolean(x)))],
  };
}

/** Songs this device already has in play at the event (declined ones don't count). */
export async function getGuestUsage(eventId: string, guestToken: string) {
  const db = createAdminClient();
  const recent = new Date(Date.now() - 50 * 60 * 1000).toISOString(); // an unpaid checkout holds its songs for its lifetime
  const { data, error } = await db
    .from("requests")
    .select("id, status, orders!inner(guest_token, payment_status, created_at)")
    .eq("event_id", eventId)
    .eq("orders.guest_token", guestToken)
    .neq("status", "rejected")
    .or(`payment_status.in.(paid,free),and(payment_status.eq.pending,created_at.gt.${recent})`, { referencedTable: "orders" });
  if (error) throw error;
  return (data ?? []).length;
}
