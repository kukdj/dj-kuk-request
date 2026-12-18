import { NextResponse } from "next/server";
import { checkoutSchema } from "@/lib/validations";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPublicEvent } from "@/lib/queries/public";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { siteUrl } from "@/lib/utils";
import type { SongRow } from "@/lib/types";

export const runtime = "nodejs";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid request");
  const input = parsed.data;

  const event = await getPublicEvent(input.eventSlug);
  if (!event) return fail("Event not found", 404);
  if (!event.accepting_requests) return fail("The DJ isn’t taking requests right now", 409);

  const db = createAdminClient();
  const songIds = [...new Set(input.songIds)];

  // Only songs from this event's playlist can be requested; prices always come from the DB.
  let songs: Pick<SongRow, "id" | "title" | "artist" | "genre" | "artwork_url">[] = [];
  if (songIds.length) {
    if (!event.playlist_id) return fail("This event has no playlist");
    const { data, error } = await db
      .from("playlist_songs")
      .select("songs(id, title, artist, genre, artwork_url)")
      .eq("playlist_id", event.playlist_id)
      .in("song_id", songIds);
    if (error) return fail("Could not load songs", 500);
    songs = (data ?? []).map((r) => r.songs as unknown as SongRow);
    if (songs.length !== songIds.length) return fail("Some songs are no longer available — refresh and try again", 409);
  }

  const lines = [
    ...songs.map((s) => ({
      kind: "request" as const, song_id: s.id, title: s.title, artist: s.artist, genre: s.genre,
      artwork_url: s.artwork_url, amount_cents: event.request_price_cents,
    })),
    ...input.suggestions.map((s) => ({
      kind: "suggestion" as const, song_id: null, title: s.title, artist: s.artist, genre: s.genre,
      artwork_url: null, amount_cents: event.suggestion_price_cents,
    })),
  ];
  const amount = lines.reduce((sum, l) => sum + l.amount_cents, 0);
  const isFree = amount === 0;

  if (!isFree && !isStripeConfigured()) return fail("Payments are not configured yet", 503);
  if (!isFree && amount < 50) return fail("Order total is below the card minimum", 400);

  const { data: order, error: orderErr } = await db
    .from("orders")
    .insert({
      event_id: event.id,
      requester_name: input.requesterName,
      message: input.message,
      amount_cents: amount,
      currency: event.currency,
      payment_status: isFree ? "free" : "pending",
      paid_at: isFree ? new Date().toISOString() : null,
    })
    .select("id")
    .single();
  if (orderErr || !order) return fail("Could not create order", 500);

  const { error: reqErr } = await db
    .from("requests")
    .insert(lines.map((l) => ({ ...l, order_id: order.id, event_id: event.id })));
  if (reqErr) {
    await db.from("orders").delete().eq("id", order.id);
    return fail("Could not save requests", 500);
  }

  const statusUrl = `${siteUrl()}/orders/${order.id}`;
  if (isFree) return NextResponse.json({ orderId: order.id, url: statusUrl });

  try {
    const session = await getStripe().checkout.sessions.create(
      {
        mode: "payment",
        line_items: lines.map((l) => ({
          quantity: 1,
          price_data: {
            currency: event.currency,
            unit_amount: l.amount_cents,
            product_data: {
              name: `${l.kind === "request" ? "Song request" : "Song suggestion"}: ${l.title}`.slice(0, 250),
              description: `${l.artist} · ${event.name}`.slice(0, 250),
            },
          },
        })),
        metadata: { order_id: order.id, event_id: event.id },
        payment_intent_data: { metadata: { order_id: order.id }, description: `DJ KUK REQUEST · ${event.name}` },
        success_url: `${statusUrl}?checkout=success`,
        cancel_url: `${siteUrl()}/e/${event.slug}?canceled=1`,
        expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
      },
      { idempotencyKey: `order-${order.id}` },
    );
    await db.from("orders").update({ stripe_session_id: session.id }).eq("id", order.id);
    return NextResponse.json({ orderId: order.id, url: session.url });
  } catch (e) {
    console.error("Stripe checkout error", e);
    await db.from("orders").update({ payment_status: "failed" }).eq("id", order.id);
    return fail("Payment provider error — please try again", 502);
  }
}
