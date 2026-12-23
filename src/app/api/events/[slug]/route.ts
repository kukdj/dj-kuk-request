import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getGuestUsage } from "@/lib/queries/public";
import { guestSubscriptionSchema, sameOrigin } from "@/lib/push-subscription";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function findEvent(slug: string) {
  const db = createAdminClient();
  const { data } = await db
    .from("events")
    .select("id, accepting_requests, max_songs_per_guest")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();
  return { db, event: data };
}

/**
 * Lightweight status the guest page polls: are requests open, what is playing (to refresh the page
 * when it changes) and, with ?g=<device id>, how many more songs this device can request.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { db, event } = await findEvent((await params).slug);
  if (!event) return NextResponse.json({ error: "Evento não encontrado" }, { status: 404 });
  const guest = req.nextUrl.searchParams.get("g");
  const [{ data: playing }, used] = await Promise.all([
    db.from("requests").select("id").eq("event_id", event.id).eq("status", "played").order("played_at", { ascending: false }).limit(1).maybeSingle(),
    guest && z.uuid().safeParse(guest).success ? getGuestUsage(event.id, guest) : Promise.resolve(null),
  ]);
  return NextResponse.json(
    {
      accepting: event.accepting_requests,
      nowPlaying: playing?.id ?? null,
      ...(used === null ? {} : { left: Math.max(event.max_songs_per_guest - used, 0), max: event.max_songs_per_guest }),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** A guest asks to be notified when the DJ opens requests. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Origem inválida" }, { status: 403 });
  const parsed = guestSubscriptionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Subscrição inválida" }, { status: 400 });

  const { db, event } = await findEvent((await params).slug);
  if (!event) return NextResponse.json({ error: "Evento não encontrado" }, { status: 404 });
  if (event.accepting_requests) return NextResponse.json({ ok: true, accepting: true });

  const { count } = await db.from("event_watchers").select("id", { count: "exact", head: true }).eq("event_id", event.id);
  if ((count ?? 0) >= 5000) return NextResponse.json({ error: "Demasiados pedidos de aviso — mantém a página aberta" }, { status: 429 });

  const { error } = await db.from("event_watchers").upsert(
    { event_id: event.id, endpoint: parsed.data.endpoint, p256dh: parsed.data.keys.p256dh, auth: parsed.data.keys.auth, lang: parsed.data.lang },
    { onConflict: "event_id,endpoint" },
  );
  if (error) return NextResponse.json({ error: "Não foi possível guardar o aviso" }, { status: 500 });
  return NextResponse.json({ ok: true, accepting: false });
}
