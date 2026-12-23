import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyNewOrder } from "@/lib/push";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = req.headers.get("stripe-signature");
  if (!secret || !signature) return NextResponse.json({ error: "Webhook not configured" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(await req.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const db = createAdminClient();
  const setStatus = async (session: Stripe.Checkout.Session, status: "paid" | "failed" | "expired") => {
    const orderId = session.metadata?.order_id;
    if (!orderId) return;
    const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
    const { error } = await db
      .from("orders")
      .update({
        payment_status: status,
        stripe_payment_intent: pi,
        ...(status === "paid" ? { paid_at: new Date().toISOString() } : {}),
      })
      .eq("id", orderId)
      .eq("stripe_session_id", session.id)
      .neq("payment_status", "paid"); // never downgrade a paid order
    if (error) throw error;
    if (status !== "paid") {
      // An unpaid order gives its gift code back.
      const { error: relErr } = await db.rpc("release_promo", { p_order: orderId });
      if (relErr) console.error("Release promo failed", relErr);
    }
    if (status === "paid") {
      // Never fail the webhook because of a notification problem.
      await notifyNewOrder(orderId).catch((e) => console.error("Notify failed", e));
    }
  };

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object;
        if (s.payment_status === "paid") await setStatus(s, "paid");
        break;
      }
      case "checkout.session.async_payment_succeeded":
        await setStatus(event.data.object, "paid");
        break;
      case "checkout.session.async_payment_failed":
        await setStatus(event.data.object, "failed");
        break;
      case "checkout.session.expired":
        await setStatus(event.data.object, "expired");
        break;
      case "refund.updated":
      case "refund.failed": {
        const refund = event.data.object;
        const map = { succeeded: "succeeded", failed: "failed", canceled: "failed" } as const;
        const next = map[refund.status as keyof typeof map] ?? "pending";
        await db.from("requests").update({ refund_status: next }).eq("stripe_refund_id", refund.id);
        break;
      }
      case "charge.refunded": {
        const charge = event.data.object;
        const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
        if (pi && charge.refunded) await db.from("orders").update({ payment_status: "refunded" }).eq("stripe_payment_intent", pi);
        break;
      }
    }
  } catch (e) {
    console.error("Webhook handling failed", e);
    return NextResponse.json({ error: "Handler error" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
