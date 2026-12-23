import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { EventRow, RequestRow } from "@/lib/types";
import { siteUrl } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/admin/page-header";
import { EventForm } from "@/components/admin/event-form";
import { EventQr } from "@/components/admin/event-qr";
import { RequestQueue } from "@/components/admin/request-queue";
import { AcceptingToggle } from "@/components/admin/accepting-toggle";
import { AutoRefresh } from "@/components/public/auto-refresh";
import { NotificationsCard } from "@/components/admin/notifications-card";

export default async function EventDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: event } = await supabase.from("events").select("*").eq("id", id).maybeSingle();
  if (!event) notFound();
  const e = event as EventRow;

  const [{ data: requests }, { data: playlists }] = await Promise.all([
    supabase
      .from("requests")
      .select("*, orders!inner(requester_name, message, payment_status)")
      .eq("event_id", id)
      .in("orders.payment_status", ["paid", "free", "refunded"])
      .order("created_at", { ascending: true })
      .limit(500),
    supabase.from("playlists").select("id, name").order("name"),
  ]);

  const url = `${siteUrl()}/e/${e.slug}`;

  return (
    <div className="animate-fade-up">
      <AutoRefresh seconds={10} />
      <Link href="/admin/events" className="mb-4 inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"><ArrowLeft className="size-4" /> Eventos</Link>
      <PageHeader
        eyebrow={e.dj_name}
        title={e.name}
        actions={
          <div className="flex items-center gap-3">
            {!e.is_active && <Badge variant="muted">Oculto</Badge>}
            <AcceptingToggle id={e.id} accepting={e.accepting_requests} />
          </div>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <section>
          <h2 className="mb-3 font-display text-lg font-semibold">Fila ao vivo</h2>
          <RequestQueue requests={(requests ?? []) as RequestRow[]} currency={e.currency} />
        </section>
        <aside className="space-y-6">
          <NotificationsCard />
          <Card>
            <CardHeader><CardTitle>Partilhar</CardTitle><CardDescription>Imprime, projeta ou põe na cabine.</CardDescription></CardHeader>
            <CardContent><EventQr url={url} slug={e.slug} /></CardContent>
          </Card>
        </aside>
      </div>

      <Card className="mt-10">
        <CardHeader><CardTitle>Definições do evento</CardTitle></CardHeader>
        <CardContent><EventForm event={e} playlists={playlists ?? []} /></CardContent>
      </Card>
    </div>
  );
}
