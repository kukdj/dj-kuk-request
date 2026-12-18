import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { decideRequest } from "@/lib/requests/decide";

export const runtime = "nodejs";

const body = z.object({ status: z.enum(["approved", "rejected", "played", "pending"]) });

/** Used by the service worker's notification actions (Aceitar / Recusar). Cookie-authenticated. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: "Origem inválida" }, { status: 403 });

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Pedido inválido" }, { status: 400 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sessão expirada — abre o painel e entra de novo" }, { status: 401 });

  const res = await decideRequest(supabase, (await params).id, parsed.data.status);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  revalidatePath(`/admin/events/${res.data!.eventId}`);
  return NextResponse.json({ ok: true, message: res.data!.message });
}
