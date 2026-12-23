import { NextResponse } from "next/server";
import { checkoutSchema } from "@/lib/validations";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPublicEvent } from "@/lib/queries/public";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { siteUrl } from "@/lib/utils";
import { notifyNewOrder } from "@/lib/push";
import type { SongRow } from "@/lib/types";

export const runtime = "nodejs";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Pedido inválido");
  const input = parsed.data;

  const event = await getPublicEvent(input.eventSlug);
  if (!event) return fail("Evento não encontrado", 404);
  if (!event.accepting_requests) return fail("O DJ não está a aceitar pedidos neste momento", 409);

  const db = createAdminClient();
  const songIds = [...new Set(input.songIds)];

  // Only songs offered by this event (its playlist, or the DJ's library) can be requested; prices always come from the DB.
  let songs: Pick<SongRow, "id" | "title" | "artist" | "genre" | "artwork_url">[] = [];
  if (songIds.length) {
    if (event.all_songs) {
      const { data, error } = await db
        .from("songs")
        .select("id, title, artist, genre, artwork_url")
        .eq("owner_id", event.owner_id)
        .in("id", songIds);
      if (error) return fail("Não foi possível carregar as músicas", 500);
      songs = data ?? [];
    } else {
      if (!event.playlist_id) return fail("Este evento não tem músicas para pedir");
      const { data, error } = await db
        .from("playlist_songs")
        .select("songs(id, title, artist, genre, artwork_url)")
        .eq("playlist_id", event.playlist_id)
        .in("song_id", songIds);
      if (error) return fail("Não foi possível carregar as músicas", 500);
      songs = (data ?? []).map((r) => r.songs as unknown as SongRow);
    }
    if (songs.length !== songIds.length) return fail("Algumas músicas já não estão disponíveis — atualiza a página e tenta de novo", 409);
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

  if (!isFree && !isStripeConfigured()) return fail("Os pagamentos ainda não estão configurados", 503);
  if (!isFree && amount < 50) return fail("O total está abaixo do mínimo para pagamento com cartão", 400);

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
  if (orderErr || !order) return fail("Não foi possível criar o pedido", 500);

  const { error: reqErr } = await db
    .from("requests")
    .insert(lines.map((l) => ({ ...l, order_id: order.id, event_id: event.id })));
  if (reqErr) {
    await db.from("orders").delete().eq("id", order.id);
    return fail("Não foi possível guardar os pedidos", 500);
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
        locale: "pt",
        // Song requests at a live event are not digital goods: Stripe Managed Payments
        // (merchant of record) does not apply, and it rejects items without a tax code.
        managed_payments: { enabled: false },
        line_items: lines.map((l) => ({
          quantity: 1,
          price_data: {
            currency: event.currency,
            unit_amount: l.amount_cents,
            product_data: {
              name: `${l.kind === "request" ? "Pedido de música" : "Sugestão de música"}: ${l.title}`.slice(0, 250),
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
    return fail("Erro no pagamento — tenta novamente", 502);
  }
}
