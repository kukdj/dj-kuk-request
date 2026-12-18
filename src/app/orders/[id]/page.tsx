import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Lightbulb } from "lucide-react";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OrderRow, RequestRow } from "@/lib/types";
import { formatPrice } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";
import { Artwork } from "@/components/artwork";
import { PaymentBadge, RequestBadge } from "@/components/status-badge";
import { AutoRefresh } from "@/components/public/auto-refresh";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Estado do pedido", robots: { index: false } };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ checkout?: string }> };

export default async function OrderPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { checkout } = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();

  const db = createAdminClient();
  const { data: order } = await db
    .from("orders")
    .select("id, amount_cents, currency, payment_status, requester_name, created_at, events(name, slug, dj_name)")
    .eq("id", id)
    .maybeSingle();
  if (!order) notFound();

  const { data: requests } = await db
    .from("requests")
    .select("id, kind, title, artist, artwork_url, status, amount_cents, refund_status, refund_amount_cents")
    .eq("order_id", id)
    .order("created_at");

  const o = order as unknown as OrderRow & { events: { name: string; slug: string; dj_name: string } };
  const items = (requests ?? []) as RequestRow[];
  const settled =
    o.payment_status !== "pending" &&
    items.every((r) => r.status === "played" || (r.status === "rejected" && r.refund_status !== "pending"));

  return (
    <main className="noise min-h-dvh pb-20">
      {!settled && <AutoRefresh seconds={8} />}
      <header className="container flex h-16 items-center justify-between">
        <Link href={`/e/${o.events.slug}`} className="flex items-center gap-2 text-sm text-zinc-400 hover:text-white">
          <ArrowLeft className="size-4" /> Voltar a {o.events.name}
        </Link>
        <Logo compact />
      </header>

      <section className="container max-w-2xl animate-fade-up pt-8">
        {checkout === "success" && o.payment_status !== "failed" && (
          <div className="mb-8 flex items-start gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-400/5 p-4">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-300" />
            <p className="text-sm text-emerald-100">
              Obrigado{o.requester_name ? `, ${o.requester_name}` : ""}! Os teus pedidos já estão com {o.events.dj_name}. Mantém esta página aberta para acompanhar ao vivo.
            </p>
          </div>
        )}

        <p className="eyebrow">Pedido #{o.id.slice(0, 8)}</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-display text-4xl font-extrabold tracking-tight">Os teus pedidos</h1>
          <div className="text-right">
            <PaymentBadge status={o.payment_status} />
            <p className="mt-2 font-display text-xl font-semibold">
              {o.amount_cents === 0 ? "Grátis" : formatPrice(o.amount_cents, o.currency)}
            </p>
          </div>
        </div>

        {o.payment_status === "pending" && (
          <p className="mt-4 text-sm text-zinc-400">A confirmar o pagamento com o Stripe — normalmente demora poucos segundos.</p>
        )}

        <ul className="mt-8 space-y-2">
          {items.map((r) => (
            <li key={r.id} className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-card p-3 pr-4">
              {r.kind === "suggestion" ? (
                <div className="grid size-14 shrink-0 place-items-center rounded-xl border border-dashed border-white/20"><Lightbulb className="size-5 text-zinc-400" /></div>
              ) : (
                <Artwork src={r.artwork_url} alt={`${r.title} — ${r.artist}`} className="size-14 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.title}</p>
                <p className="truncate text-sm text-zinc-400">{r.artist}{r.kind === "suggestion" ? " · Sugestão" : ""}</p>
                {r.refund_status === "succeeded" && (
                  <p className="mt-1 text-xs text-emerald-300">Reembolsado {formatPrice(r.refund_amount_cents ?? r.amount_cents, o.currency)} — chega ao cartão em 5–10 dias</p>
                )}
                {r.refund_status === "pending" && <p className="mt-1 text-xs text-amber-300">Reembolso em processamento</p>}
              </div>
              <RequestBadge status={r.status} />
            </li>
          ))}
        </ul>
        <p className="mt-6 text-center text-xs text-zinc-500">Esta página atualiza automaticamente.</p>
      </section>
    </main>
  );
}
