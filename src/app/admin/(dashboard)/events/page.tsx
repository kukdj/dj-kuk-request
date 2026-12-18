import Link from "next/link";
import { Plus, QrCode } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { EventRow } from "@/lib/types";
import { formatPrice } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/admin/page-header";

export default async function EventsPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("events").select("*, playlists(name)").order("created_at", { ascending: false });
  const events = (data ?? []) as (EventRow & { playlists: { name: string } | null })[];

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Manage" title="Events" description="Each event has its own page, QR code, prices and queue."
        actions={<Button asChild><Link href="/admin/events/new"><Plus /> New event</Link></Button>} />
      {events.length === 0 ? (
        <Card className="grid place-items-center p-12 text-center">
          <QrCode className="size-8 text-zinc-600" />
          <p className="mt-4 font-medium">No events yet</p>
          <p className="mt-1 text-sm text-zinc-400">Create an event, attach a playlist and print the QR code.</p>
          <Button asChild className="mt-6"><Link href="/admin/events/new">Create event</Link></Button>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {events.map((e) => (
            <Link key={e.id} href={`/admin/events/${e.id}`}>
              <Card className="h-full p-5 transition hover:border-white/20">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-semibold">{e.name}</p>
                    <p className="truncate text-xs text-zinc-500">/e/{e.slug}</p>
                  </div>
                  {e.is_active && e.accepting_requests ? <Badge variant="success">Live</Badge> : e.is_active ? <Badge variant="warning">Paused</Badge> : <Badge variant="muted">Hidden</Badge>}
                </div>
                <dl className="mt-6 grid grid-cols-3 gap-2 text-xs">
                  <div><dt className="text-zinc-500">Request</dt><dd className="mt-1 font-medium">{formatPrice(e.request_price_cents, e.currency)}</dd></div>
                  <div><dt className="text-zinc-500">Suggest</dt><dd className="mt-1 font-medium">{formatPrice(e.suggestion_price_cents, e.currency)}</dd></div>
                  <div><dt className="text-zinc-500">Playlist</dt><dd className="mt-1 truncate font-medium">{e.playlists?.name ?? "—"}</dd></div>
                </dl>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
