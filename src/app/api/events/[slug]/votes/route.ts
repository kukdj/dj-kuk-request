import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPublicEvent } from "@/lib/queries/public";
import { sameOrigin } from "@/lib/push-subscription";

export const runtime = "nodejs";

const body = z.object({ songId: z.uuid(), guestToken: z.uuid(), on: z.boolean() });

/** Free ❤️ votes on songs offered by the event, one per device and song. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Origem inválida" }, { status: 403 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Voto inválido" }, { status: 400 });
  const { songId, guestToken, on } = parsed.data;

  const event = await getPublicEvent((await params).slug);
  if (!event) return NextResponse.json({ error: "Evento não encontrado" }, { status: 404 });
  const db = createAdminClient();

  if (!on) {
    await db.from("song_votes").delete().eq("event_id", event.id).eq("song_id", songId).eq("guest_token", guestToken);
  } else {
    // The song must be one this event offers.
    const offered = event.all_songs
      ? await db.from("songs").select("id, genre").eq("id", songId).eq("owner_id", event.owner_id).maybeSingle()
      : event.playlist_id
        ? await db.from("playlist_songs").select("song_id").eq("playlist_id", event.playlist_id).eq("song_id", songId).maybeSingle()
        : { data: null };
    if (!offered.data) return NextResponse.json({ error: "Música indisponível" }, { status: 404 });
    const { count } = await db.from("song_votes").select("song_id", { count: "exact", head: true }).eq("event_id", event.id).eq("guest_token", guestToken);
    if ((count ?? 0) >= 50) return NextResponse.json({ error: "Máximo de 50 votos" }, { status: 429 });
    await db.from("song_votes").upsert({ event_id: event.id, song_id: songId, guest_token: guestToken }, { onConflict: "event_id,song_id,guest_token", ignoreDuplicates: true });
  }
  const { count: votes } = await db.from("song_votes").select("song_id", { count: "exact", head: true }).eq("event_id", event.id).eq("song_id", songId);
  return NextResponse.json({ ok: true, votes: votes ?? 0 });
}
