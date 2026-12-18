"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { requireUser } from "@/lib/supabase/server";
import { pushToOwner } from "@/lib/push";
import { errorMessage, type ActionResult } from "./result";

const subscriptionSchema = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
});

export async function savePushSubscription(input: unknown): Promise<ActionResult> {
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Subscrição inválida" };
  try {
    const { supabase, user } = await requireUser();
    const ua = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
    // Endpoint is globally unique: remove it from any previous owner first via upsert on our own row.
    const { error } = await supabase.from("push_subscriptions").upsert(
      { owner_id: user.id, endpoint: parsed.data.endpoint, p256dh: parsed.data.keys.p256dh, auth: parsed.data.keys.auth, user_agent: ua },
      { onConflict: "endpoint" },
    );
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function deletePushSubscription(endpoint: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function sendTestPush(): Promise<ActionResult<{ sent: number }>> {
  try {
    const { user } = await requireUser();
    const { sent } = await pushToOwner(user.id, {
      title: "Notificações ativas",
      body: "Vais receber um aviso aqui sempre que chegar um pedido pago.",
      tag: "test",
      data: { url: "/admin" },
    });
    if (!sent) return { ok: false, error: "Nenhum dispositivo ativo — ativa as notificações primeiro" };
    return { ok: true, data: { sent } };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}
