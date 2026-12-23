import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";
import type { RequestStatus } from "@/lib/types";
import { formatPrice } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions/result";
import { notifyGuestRequest } from "@/lib/push";

const statusSchema = z.enum(["pending", "approved", "rejected", "played"]);

type RequestForDecision = {
  id: string;
  order_id: string;
  event_id: string;
  title: string;
  amount_cents: number;
  refund_status: "pending" | "succeeded" | "failed" | null;
  orders: { payment_status: string; stripe_payment_intent: string | null; currency: string };
};

/**
 * Changes a request's status as the signed-in DJ (RLS checks ownership).
 * Declining a paid request refunds exactly that request's amount through Stripe first;
 * if the refund fails, the status is left unchanged.
 */
export async function decideRequest(
  supabase: SupabaseClient,
  requestId: string,
  status: RequestStatus,
): Promise<ActionResult<{ eventId: string; message: string }>> {
  const parsed = statusSchema.safeParse(status);
  if (!parsed.success || !z.uuid().safeParse(requestId).success) return { ok: false, error: "Pedido inválido" };

  const { data, error } = await supabase
    .from("requests")
    .select("id, order_id, event_id, title, amount_cents, refund_status, orders!inner(payment_status, stripe_payment_intent, currency)")
    .eq("id", requestId)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: "Pedido não encontrado" };
  const req = data as unknown as RequestForDecision;

  const alreadyRefunded = req.refund_status === "succeeded" || req.refund_status === "pending";
  if (alreadyRefunded && parsed.data !== "rejected") {
    return { ok: false, error: "Este pedido já foi reembolsado e não pode ser reaberto" };
  }

  let message = parsed.data === "approved" ? `“${req.title}” aceite` : parsed.data === "played" ? `“${req.title}” marcado como tocado` : `“${req.title}” atualizado`;

  const needsRefund =
    parsed.data === "rejected" && !alreadyRefunded && req.orders.payment_status === "paid" && req.amount_cents > 0;

  if (needsRefund) {
    if (!req.orders.stripe_payment_intent) return { ok: false, error: "Pagamento sem referência do Stripe — reembolsa no painel do Stripe" };
    try {
      const refund = await getStripe().refunds.create(
        {
          payment_intent: req.orders.stripe_payment_intent,
          amount: req.amount_cents,
          reason: "requested_by_customer",
          metadata: { request_id: req.id, order_id: req.order_id },
        },
        { idempotencyKey: `refund-request-${req.id}` },
      );
      const refundStatus = refund.status === "succeeded" ? "succeeded" : refund.status === "failed" || refund.status === "canceled" ? "failed" : "pending";
      const { error: upErr } = await createAdminClient()
        .from("requests")
        .update({
          refund_status: refundStatus,
          refund_amount_cents: refund.amount,
          stripe_refund_id: refund.id,
          refunded_at: new Date().toISOString(),
        })
        .eq("id", req.id);
      if (upErr) console.error("Refund saved in Stripe but not in DB", req.id, upErr);
      if (refundStatus === "failed") return { ok: false, error: "O Stripe recusou o reembolso — verifica no painel do Stripe" };
      message = `“${req.title}” recusado · reembolso de ${formatPrice(refund.amount, req.orders.currency)}`;
    } catch (e) {
      console.error("Refund failed", req.id, e);
      return { ok: false, error: `Não foi possível reembolsar: ${e instanceof Error ? e.message : "erro do Stripe"}` };
    }
  } else if (parsed.data === "rejected") {
    message = `“${req.title}” recusado`;
  }

  const { error: statusErr } = await supabase.from("requests").update({ status: parsed.data }).eq("id", req.id);
  if (statusErr) return { ok: false, error: statusErr.message };
  if (parsed.data !== "pending") {
    // Never fail a decision because of a notification problem.
    await notifyGuestRequest(req.id, parsed.data).catch((e) => console.error("Guest notify failed", e));
  }
  return { ok: true, data: { eventId: req.event_id, message } };
}
