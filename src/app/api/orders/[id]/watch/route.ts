import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { guestSubscriptionSchema, sameOrigin } from "@/lib/push-subscription";

export const runtime = "nodejs";

/** The guest asks to be notified when the DJ accepts / plays the songs of this order. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Origem inválida" }, { status: 403 });
  const id = (await params).id;
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "Pedido inválido" }, { status: 400 });
  const parsed = guestSubscriptionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Subscrição inválida" }, { status: 400 });

  const db = createAdminClient();
  const { data: order } = await db.from("orders").select("id").eq("id", id).maybeSingle();
  if (!order) return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
  const { error } = await db.from("order_watchers").upsert(
    { order_id: id, endpoint: parsed.data.endpoint, p256dh: parsed.data.keys.p256dh, auth: parsed.data.keys.auth, lang: parsed.data.lang },
    { onConflict: "order_id,endpoint" },
  );
  if (error) return NextResponse.json({ error: "Não foi possível guardar o aviso" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
