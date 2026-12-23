import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPublicEvent } from "@/lib/queries/public";
import { sameOrigin } from "@/lib/push-subscription";

export const runtime = "nodejs";

const body = z.object({ code: z.string().trim().toUpperCase().min(3).max(30), guestToken: z.uuid() });

/** Checks a gift code without using it (it is claimed at checkout). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Origem inválida" }, { status: 403 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });
  const event = await getPublicEvent((await params).slug);
  if (!event) return NextResponse.json({ ok: false }, { status: 404 });

  const db = createAdminClient();
  const { data: code } = await db
    .from("promo_codes").select("id, free_songs, max_uses, uses").eq("event_id", event.id).eq("code", parsed.data.code).maybeSingle();
  if (!code || (code.max_uses !== null && code.uses >= code.max_uses)) return NextResponse.json({ ok: false }, { status: 404 });
  const { data: used } = await db
    .from("promo_redemptions").select("promo_code_id").eq("promo_code_id", code.id).eq("guest_token", parsed.data.guestToken).maybeSingle();
  if (used) return NextResponse.json({ ok: false }, { status: 409 });
  return NextResponse.json({ ok: true, freeSongs: code.free_songs });
}
