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
    { label: "Pending requests", value: pending.count ?? 0, icon: Inbox },
    { label: "Songs in library", value: songs.count ?? 0, icon: Disc3 },
    { label: "Events", value: events.count ?? 0, icon: CalendarDays },
    { label: "Revenue (paid)", value: revenueLabel, icon: Wallet },
  ];

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Dashboard" title="Tonight at a glance" actions={<Button asChild><Link href="/admin/events/new">New event</Link></Button>} />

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

      <h2 className="mb-3 mt-10 font-display text-lg font-semibold">Recent events</h2>
      <Card className="divide-y divide-white/5">
        {(events.data as EventRow[] | null)?.length ? (
          (events.data as EventRow[]).map((e) => (
            <Link key={e.id} href={`/admin/events/${e.id}`} className="flex items-center justify-between gap-4 p-4 transition hover:bg-white/[0.02]">
              <div className="min-w-0">
                <p className="truncate font-medium">{e.name}</p>
                <p className="truncate text-xs text-zinc-500">/e/{e.slug}</p>
              </div>
              <div className="flex items-center gap-3">
                {e.is_active && e.accepting_requests ? <Badge variant="success">Live</Badge> : e.is_active ? <Badge variant="warning">Paused</Badge> : <Badge variant="muted">Hidden</Badge>}
                <ArrowUpRight className="size-4 text-zinc-500" />
              </div>
            </Link>
          ))
        ) : (
          <p className="p-8 text-center text-sm text-zinc-400">No events yet. Create one to get a QR code.</p>
        )}
      </Card>
    </div>
  );
}
