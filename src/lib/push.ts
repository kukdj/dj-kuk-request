import "server-only";
import { sendNotification, setVapidDetails, WebPushError } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatPrice } from "@/lib/utils";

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
  data?: { url?: string; requestId?: string; actions?: boolean };
};

/** Sends to every device the DJ enabled. Expired subscriptions are removed. */
export async function pushToOwner(ownerId: string, payload: PushPayload) {
  if (!configure()) return { sent: 0 };
  const db = createAdminClient();
  const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("owner_id", ownerId);
  let sent = 0;
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60, urgency: "high", topic: payload.tag?.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) },
        );
        sent++;
      } catch (e) {
        if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) {
          await db.from("push_subscriptions").delete().eq("id", s.id);
        } else {
          console.error("Push failed", e);
        }
      }
    }),
  );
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
