import { NextResponse } from "next/server";
import { checkoutSchema } from "@/lib/validations";
import { createAdminClient } from "@/lib/supabase/admin";
import { getGuestUsage, getPublicEvent } from "@/lib/queries/public";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { siteUrl } from "@/lib/utils";
import { notifyNewOrder } from "@/lib/push";
import { t } from "@/lib/i18n";
import type { SongRow } from "@/lib/types";

export const runtime = "nodejs";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

type Line = {
  kind: "request" | "suggestion";
  song_id: string | null;
  title: string;
  artist: string;
  genre: string | null;
  artwork_url: string | null;
  amount_cents: number;
  priority: boolean;
};

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Pedido inválido");
  const input = parsed.data;
  const tr = t(input.lang);

  const event = await getPublicEvent(input.eventSlug);
  if (!event) return fail("Evento não encontrado", 404);
  if (!event.accepting_requests) return fail(tr.errClosed, 409);

  const db = createAdminClient();
  const songIds = [...new Set(input.songIds)];

  // Per-person limit (by device). Declined requests don't count.
  const wanted = songIds.length + input.suggestions.length;
  const used = await getGuestUsage(event.id, input.guestToken);
  const left = Math.max(event.max_songs_per_guest - used, 0);
  if (wanted > left) return fail(tr.errLimit(event.max_songs_per_guest, left), 409);

  // Only songs offered by this event (its playlist, or the DJ's library) can be requested; prices always come from the DB.
  let songs: Pick<SongRow, "id" | "title" | "artist" | "genre" | "artwork_url">[] = [];
  if (songIds.length) {
    if (event.all_songs) {
      const { data, error } = await db
        .from("songs")
        .select("id, title, artist, genre, artwork_url")
        .eq("owner_id", event.owner_id)
        .in("id", songIds);
      if (error) return fail(tr.somethingWrong, 500);
      songs = data ?? [];
    } else {
      if (!event.playlist_id) return fail(tr.errUnavailable, 409);
      const { data, error } = await db
        .from("playlist_songs")
        .select("songs(id, title, artist, genre, artwork_url)")
        .eq("playlist_id", event.playlist_id)
        .in("song_id", songIds);
      if (error) return fail(tr.somethingWrong, 500);
      songs = (data ?? []).map((r) => r.songs as unknown as SongRow);
    }
    const hidden = new Set<string>(event.hidden_genres ?? []);
    songs = songs.filter((s) => !hidden.has(s.genre));
    if (songs.length !== songIds.length) return fail(tr.errUnavailable, 409);

    if (event.block_repeats) {
      const { data: played } = await db
        .from("requests").select("song_id").eq("event_id", event.id).eq("status", "played").in("song_id", songIds).limit(1);
      if (played?.length) return fail(tr.errPlayed, 409);
    }
  }

  const priorityOn = event.priority_price_cents > event.request_price_cents;
  const priorityIds = new Set(priorityOn ? input.prioritySongIds : []);
  const lines: Line[] = [
    ...songs.map((s) => ({
      kind: "request" as const, song_id: s.id, title: s.title, artist: s.artist, genre: s.genre,
      artwork_url: s.artwork_url, priority: priorityIds.has(s.id),
      amount_cents: priorityIds.has(s.id) ? event.priority_price_cents : event.request_price_cents,
    })),
    ...input.suggestions.map((s) => ({
      kind: "suggestion" as const, song_id: null, title: s.title, artist: s.artist, genre: s.genre,
      artwork_url: null, amount_cents: event.suggestion_price_cents, priority: false,
    })),
  ];

  // Gift code: the most expensive songs become free. Claimed atomically, given back if the order isn't paid.
  let promoId: string | null = null;
  if (input.promoCode) {
    const { data: promo, error } = await db.rpc("redeem_promo", { p_event: event.id, p_code: input.promoCode, p_guest: input.guestToken });
    const row = Array.isArray(promo) ? promo[0] : null;
    if (error || !row) return fail(tr.errPromo, 409);
    promoId = row.promo_code_id;
    let free = row.free_songs as number;
    [...lines].sort((a, b) => b.amount_cents - a.amount_cents).forEach((l) => { if (free > 0) { l.amount_cents = 0; free--; } });
  }
  const releasePromo = async () => {
    if (!promoId) return;
    await db.from("promo_redemptions").delete().eq("promo_code_id", promoId).eq("guest_token", input.guestToken);
    const { data: c } = await db.from("promo_codes").select("uses").eq("id", promoId).maybeSingle();
    if (c) await db.from("promo_codes").update({ uses: Math.max(c.uses - 1, 0) }).eq("id", promoId);
  };

  const amount = lines.reduce((sum, l) => sum + l.amount_cents, 0);
  const isFree = amount === 0;

  if (!isFree && !isStripeConfigured()) { await releasePromo(); return fail(tr.errPayment, 503); }
  if (!isFree && amount < 50) { await releasePromo(); return fail("O total está abaixo do mínimo para pagamento com cartão", 400); }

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
      guest_token: input.guestToken,
      lang: input.lang,
    })
    .select("id")
    .single();
  if (orderErr || !order) { await releasePromo(); return fail(tr.somethingWrong, 500); }
  if (promoId) await db.from("promo_redemptions").update({ order_id: order.id }).eq("promo_code_id", promoId).eq("guest_token", input.guestToken);

  const { error: reqErr } = await db
    .from("requests")
    .insert(lines.map((l) => ({ ...l, order_id: order.id, event_id: event.id })));
  if (reqErr) {
    await releasePromo();
    await db.from("orders").delete().eq("id", order.id);
    return fail(tr.somethingWrong, 500);
  }

  const statusUrl = `${siteUrl()}/orders/${order.id}`;
  if (isFree) {
    await notifyNewOrder(order.id).catch((e) => console.error("Notify failed", e));
    return NextResponse.json({ orderId: order.id, url: statusUrl });
  }

  try {
    const session = await getStripe().checkout.sessions.create(
      {
        mode: "payment",
        locale: input.lang === "en" ? "en" : "pt",
        // Song requests at a live event are not digital goods: Stripe Managed Payments
        // (merchant of record) does not apply, and it rejects items without a tax code.
        managed_payments: { enabled: false },
        line_items: lines
          .filter((l) => l.amount_cents > 0)
          .map((l) => ({
            quantity: 1,
            price_data: {
              currency: event.currency,
              unit_amount: l.amount_cents,
              product_data: {
                name: `${l.kind === "suggestion" ? tr.stripeSuggestion : l.priority ? tr.stripePriority : tr.stripeRequest}: ${l.title}`.slice(0, 250),
                description: `${l.artist} · ${event.name}`.slice(0, 250),
              },
            },
          })),
        metadata: { order_id: order.id, event_id: event.id },
        payment_intent_data: { metadata: { order_id: order.id }, description: `DJ KUK REQUEST · ${event.name}` },
        success_url: `${statusUrl}?checkout=success`,
        cancel_url: `${siteUrl()}/e/${event.slug}?canceled=1`,
        expires_at: Math.floor(Date.now() / 1000) + 45 * 60, // Stripe minimum is 30 min
      },
      { idempotencyKey: `order-${order.id}` },
    );
    await db.from("orders").update({ stripe_session_id: session.id }).eq("id", order.id);
    return NextResponse.json({ orderId: order.id, url: session.url });
  } catch (e) {
    console.error("Stripe checkout error", e);
    await db.from("orders").update({ payment_status: "failed" }).eq("id", order.id);
    await db.rpc("release_promo", { p_order: order.id });
    return fail(tr.errPayment, 502);
  }
}
