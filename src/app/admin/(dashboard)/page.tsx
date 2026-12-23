import Link from "next/link";
import { ArrowUpRight, CalendarDays, Disc3, Inbox, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { EventRow } from "@/lib/types";
import { formatPrice } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/admin/page-header";
import { NotificationsCard } from "@/components/admin/notifications-card";
import { AcceptingToggle } from "@/components/admin/accepting-toggle";

export default async function Overview() {
  const supabase = await createClient();
  const [events, songs, pending, revenue] = await Promise.all([
    supabase.from("events").select("id, name, slug, is_active, accepting_requests, starts_at", { count: "exact" }).order("created_at", { ascending: false }).limit(5),
    supabase.from("songs").select("id", { count: "exact", head: true }),
    supabase.from("requests").select("id, orders!inner(payment_status)", { count: "exact", head: true })
      .eq("status", "pending").in("orders.payment_status", ["paid", "free"]),
    supabase.from("orders").select("amount_cents, currency").eq("payment_status", "paid"),
  ]);

  const byCurrency = new Map<string, number>();
  (revenue.data ?? []).forEach((o) => byCurrency.set(o.currency, (byCurrency.get(o.currency) ?? 0) + o.amount_cents));
  const revenueLabel = byCurrency.size
    ? [...byCurrency].map(([c, v]) => formatPrice(v, c)).join(" · ")
    : formatPrice(0, "eur");

  const stats = [
    { label: "Pedidos por decidir", value: pending.count ?? 0, icon: Inbox },
    { label: "Músicas na biblioteca", value: songs.count ?? 0, icon: Disc3 },
    { label: "Eventos", value: events.count ?? 0, icon: CalendarDays },
    { label: "Receita (pago)", value: revenueLabel, icon: Wallet },
  ];

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Painel" title="Esta noite num relance" actions={<Button asChild><Link href="/admin/events/new">Novo evento</Link></Button>} />

      <div className="mb-6"><NotificationsCard /></div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <Card key={label} className="p-5">
            <Icon className="size-4 text-zinc-500" />
            <p className="mt-6 font-display text-2xl font-bold tabular-nums sm:text-3xl">{value}</p>
            <p className="mt-1 text-xs text-zinc-400">{label}</p>
          </Card>
        ))}
      </div>

      <h2 className="mb-3 mt-10 font-display text-lg font-semibold">Eventos recentes</h2>
      <Card className="divide-y divide-white/5">
        {(events.data as EventRow[] | null)?.length ? (
          (events.data as EventRow[]).map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-4 p-4 transition hover:bg-white/[0.02]">
              <Link href={`/admin/events/${e.id}`} className="min-w-0 flex-1">
                <p className="truncate font-medium">{e.name}</p>
                <p className="truncate text-xs text-zinc-500">/e/{e.slug}</p>
              </Link>
              <div className="flex items-center gap-3">
                {e.is_active && e.accepting_requests ? <Badge variant="success">Ao vivo</Badge> : e.is_active ? <Badge variant="warning">Fechado</Badge> : <Badge variant="muted">Oculto</Badge>}
                {e.is_active && <AcceptingToggle id={e.id} accepting={e.accepting_requests} size="sm" />}
                <Link href={`/admin/events/${e.id}`} aria-label={`Abrir ${e.name}`}><ArrowUpRight className="size-4 text-zinc-500" /></Link>
              </div>
            </div>
          ))
        ) : (
          <p className="p-8 text-center text-sm text-zinc-400">Ainda não há eventos. Cria um para teres o QR code.</p>
        )}
      </Card>
    </div>
  );
}
