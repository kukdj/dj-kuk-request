import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "@/lib/supabase/paginate";

export type SummaryRequest = {
  id: string; kind: "request" | "suggestion"; title: string; artist: string; genre: string | null; amount_cents: number;
  status: "pending" | "approved" | "rejected" | "played"; priority: boolean; refund_status: string | null;
  refund_amount_cents: number | null; created_at: string; played_at: string | null;
  orders: { requester_name: string | null; message: string | null; payment_status: string; guest_token: string | null };
};

/** Everything the DJ needs after the night: money, requests, hours, top songs. RLS limits it to the DJ's events. */
export async function getEventSummary(supabase: SupabaseClient, eventId: string) {
  const [raw, votesRaw, promos] = await Promise.all([
    fetchAll<unknown>((from, to) =>
      supabase
        .from("requests")
        .select("id, kind, title, artist, genre, amount_cents, status, priority, refund_status, refund_amount_cents, created_at, played_at, orders!inner(requester_name, message, payment_status, guest_token)")
        .eq("event_id", eventId)
        .in("orders.payment_status", ["paid", "free", "refunded"])
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    fetchAll<unknown>((from, to) =>
      supabase.from("song_votes").select("song_id, songs(title, artist)").eq("event_id", eventId).order("song_id").order("guest_token").range(from, to),
    ),
    supabase.from("promo_codes").select("code, uses").eq("event_id", eventId),
  ]);
  const requests = raw as SummaryRequest[];
  const votes = votesRaw as { song_id: string; songs: { title: string; artist: string } | null }[];

  const paid = requests.filter((r) => r.orders.payment_status === "paid" || r.orders.payment_status === "refunded");
  const gross = paid.reduce((s, r) => s + r.amount_cents, 0);
  const refunded = requests.reduce((s, r) => s + (r.refund_status === "succeeded" ? r.refund_amount_cents ?? r.amount_cents : 0), 0);

  const byStatus = { pending: 0, approved: 0, played: 0, rejected: 0 };
  requests.forEach((r) => { byStatus[r.status]++; });

  const hourFmt = new Intl.DateTimeFormat("pt-PT", { hour: "2-digit", hour12: false, timeZone: "Europe/Lisbon" });
  const perHour = new Map<string, number>();
  requests.forEach((r) => { const h = `${hourFmt.format(new Date(r.created_at))}h`; perHour.set(h, (perHour.get(h) ?? 0) + 1); });

  const songCount = new Map<string, { title: string; artist: string; count: number }>();
  requests.forEach((r) => {
    const k = `${r.title.toLowerCase()}|${r.artist.toLowerCase()}`;
    const cur = songCount.get(k) ?? { title: r.title, artist: r.artist, count: 0 };
    cur.count++;
    songCount.set(k, cur);
  });

  const voteCount = new Map<string, { title: string; artist: string; votes: number }>();
  votes.forEach((v) => { if (!v.songs) return; const c = voteCount.get(v.song_id) ?? { ...v.songs, votes: 0 }; c.votes++; voteCount.set(v.song_id, c); });

  return {
    requests,
    total: requests.length,
    byStatus,
    priority: requests.filter((r) => r.priority).length,
    suggestions: requests.filter((r) => r.kind === "suggestion").length,
    guests: new Set(requests.map((r) => r.orders.guest_token).filter(Boolean)).size,
    gross,
    refunded,
    net: gross - refunded,
    perHour: [...perHour.entries()],
    topRequested: [...songCount.values()].sort((a, b) => b.count - a.count).slice(0, 10),
    topVoted: [...voteCount.values()].sort((a, b) => b.votes - a.votes).slice(0, 10),
    promoUses: (promos.data ?? []).reduce((s, p) => s + p.uses, 0),
  };
}
