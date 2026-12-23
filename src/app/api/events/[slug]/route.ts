import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Push services browsers actually use. Anything else is refused, so the server never POSTs to arbitrary URLs. */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^[a-z0-9.-]+\.push\.services\.mozilla\.com$/,
  /^web\.push\.apple\.com$/,
  /^[a-z0-9.-]+\.push\.apple\.com$/,
  /^[a-z0-9.-]+\.notify\.windows\.com$/,
];

const subscriptionSchema = z.object({
  endpoint: z
    .url()
    .max(1000)
    .refine((u) => {
      const url = new URL(u);
      return url.protocol === "https:" && PUSH_HOSTS.some((re) => re.test(url.hostname));
    }, "Serviço de notificações não suportado"),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
});

async function findEvent(slug: string) {
  const db = createAdminClient();
  const { data } = await db.from("events").select("id, accepting_requests").eq("slug", slug).eq("is_active", true).maybeSingle();
  return { db, event: data };
}

/** Lightweight status the guest page polls to know when requests open. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { event } = await findEvent((await params).slug);
  if (!event) return NextResponse.json({ error: "Evento não encontrado" }, { status: 404 });
  return NextResponse.json({ accepting: event.accepting_requests }, { headers: { "Cache-Control": "no-store" } });
}

/** A guest asks to be notified when the DJ opens requests. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: "Origem inválida" }, { status: 403 });

  const parsed = subscriptionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Subscrição inválida" }, { status: 400 });

  const { db, event } = await findEvent((await params).slug);
  if (!event) return NextResponse.json({ error: "Evento não encontrado" }, { status: 404 });
  if (event.accepting_requests) return NextResponse.json({ ok: true, accepting: true });

  const { count } = await db.from("event_watchers").select("id", { count: "exact", head: true }).eq("event_id", event.id);
  if ((count ?? 0) >= 5000) return NextResponse.json({ error: "Demasiados pedidos de aviso — mantém a página aberta" }, { status: 429 });

  const { error } = await db.from("event_watchers").upsert(
    { event_id: event.id, endpoint: parsed.data.endpoint, p256dh: parsed.data.keys.p256dh, auth: parsed.data.keys.auth },
    { onConflict: "event_id,endpoint" },
  );
  if (error) return NextResponse.json({ error: "Não foi possível guardar o aviso" }, { status: 500 });
  return NextResponse.json({ ok: true, accepting: false });
}
