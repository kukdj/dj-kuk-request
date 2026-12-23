import "server-only";
import { sendNotification, setVapidDetails, WebPushError } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatPrice } from "@/lib/utils";
import { LANGS, isLang, t } from "@/lib/i18n";

let configured = false;
function configure() {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  if (!configured) {
    setVapidDetails(process.env.VAPID_SUBJECT ?? "https://dj-kuk-request.vercel.app", pub, priv);
    configured = true;
  }
  return true;
}

export type PushPayload = {
  title: string;
  body: string;
  tag?: string;
  data?: { url?: string; requestId?: string; actions?: boolean; sticky?: boolean };
};

type Subscription = { id: string; endpoint: string; p256dh: string; auth: string };

/** Sends one payload to each subscription; calls onGone for expired ones. */
async function sendToAll(subs: Subscription[], payload: PushPayload, onGone: (id: string) => PromiseLike<unknown>) {
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60, urgency: "high", topic: payload.tag?.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) },
        );
        sent++;
      } catch (e) {
        if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) await onGone(s.id);
        else console.error("Push failed", e);
      }
    }),
  );
  return sent;
}

/** Sends to every device the DJ enabled. Expired subscriptions are removed. */
export async function pushToOwner(ownerId: string, payload: PushPayload) {
  if (!configure()) return { sent: 0 };
  const db = createAdminClient();
  const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("owner_id", ownerId);
  const sent = await sendToAll(subs ?? [], payload, (id) => db.from("push_subscriptions").delete().eq("id", id));
  return { sent };
}

/** Tells every guest who asked that the event is now taking requests. One-shot: watchers are removed. */
export async function notifyEventOpened(eventId: string) {
  if (!configure()) return { sent: 0 };
  const db = createAdminClient();
  const { data: event } = await db.from("events").select("name, slug, dj_name, is_active").eq("id", eventId).maybeSingle();
  if (!event?.is_active) return { sent: 0 };
  const { data: subs } = await db.from("event_watchers").select("id, endpoint, p256dh, auth, lang").eq("event_id", eventId).limit(5000);
  if (!subs?.length) return { sent: 0 };
  let sent = 0;
  for (const lang of LANGS) {
    const group = subs.filter((s) => (isLang(s.lang) ? s.lang : "pt") === lang);
    if (!group.length) continue;
    const tr = t(lang);
    sent += await sendToAll(
      group,
      {
        title: tr.pushOpenTitle,
        body: tr.pushOpenBody(event.dj_name, event.name),
        tag: `open-${event.slug}`,
        data: { url: `/e/${event.slug}?aberto=1`, sticky: true },
      },
      async () => {},
    );
  }
  await db.from("event_watchers").delete().in("id", subs.map((s) => s.id));
  return { sent };
}

/** Tells the guest who asked (on their order page) that a song was accepted, played or declined. */
export async function notifyGuestRequest(requestId: string, status: "approved" | "played" | "rejected") {
  if (!configure()) return { sent: 0 };
  const db = createAdminClient();
  const { data } = await db
    .from("requests")
    .select("title, order_id, refund_status, refund_amount_cents, orders!inner(currency, events!inner(slug))")
    .eq("id", requestId)
    .maybeSingle();
  if (!data) return { sent: 0 };
  const r = data as unknown as {
    title: string; order_id: string; refund_status: string | null; refund_amount_cents: number | null;
    orders: { currency: string; events: { slug: string } };
  };
  const { data: subs } = await db.from("order_watchers").select("id, endpoint, p256dh, auth, lang").eq("order_id", r.order_id);
  if (!subs?.length) return { sent: 0 };
  let sent = 0;
  for (const lang of LANGS) {
    const group = subs.filter((s) => (isLang(s.lang) ? s.lang : "pt") === lang);
    if (!group.length) continue;
    const tr = t(lang);
    const refunded = r.refund_amount_cents && r.refund_status !== "failed" ? formatPrice(r.refund_amount_cents, r.orders.currency) : null;
    const payload: PushPayload =
      status === "approved"
        ? { title: tr.pushApprovedTitle, body: tr.pushApprovedBody(r.title), tag: `mine-${requestId}` }
        : status === "played"
          ? { title: tr.pushPlayedTitle, body: tr.pushPlayedBody(r.title), tag: `mine-${requestId}`, data: { sticky: true } }
          : { title: tr.pushRejectedTitle, body: tr.pushRejectedBody(r.title, refunded), tag: `mine-${requestId}` };
    payload.data = { ...payload.data, url: `/orders/${r.order_id}` };
    sent += await sendToAll(group, payload, (id) => db.from("order_watchers").delete().eq("id", id));
  }
  return { sent };
}

/** Notifies the DJ about each request in a paid/free order. Runs once per order. */
export async function notifyNewOrder(orderId: string) {
  const db = createAdminClient();
  const { data: claimed } = await db
    .from("orders")
    .update({ notified_at: new Date().toISOString() })
    .eq("id", orderId)
    .is("notified_at", null)
    .in("payment_status", ["paid", "free"])
    .select("id, requester_name, message, currency, events(id, name, owner_id)")
    .maybeSingle();
  if (!claimed) return;

  const order = claimed as unknown as {
    requester_name: string | null;
    message: string | null;
    currency: string;
    events: { id: string; name: string; owner_id: string };
  };
  const { data: requests } = await db
    .from("requests")
    .select("id, kind, title, artist, amount_cents")
    .eq("order_id", orderId)
    .order("created_at");

  const from = order.requester_name ? ` · ${order.requester_name}` : "";
  const note = order.message ? `\n“${order.message}”` : "";
  for (const r of requests ?? []) {
    const price = r.amount_cents ? formatPrice(r.amount_cents, order.currency) : "grátis";
    await pushToOwner(order.events.owner_id, {
      title: `${r.kind === "suggestion" ? "Nova sugestão" : "Novo pedido"} · ${price}`,
      body: `${r.title} — ${r.artist}${from}${note}`,
      tag: `req-${r.id}`,
      data: { url: `/admin/events/${order.events.id}`, requestId: r.id, actions: true },
    });
  }
}
