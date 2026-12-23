import Link from "next/link";
import { FileImage, Plus, QrCode } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { EventRow } from "@/lib/types";
import { formatPrice } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/admin/page-header";
import { AcceptingToggle } from "@/components/admin/accepting-toggle";

export default async function EventsPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("events").select("*, playlists(name)").order("created_at", { ascending: false });
  const events = (data ?? []) as (EventRow & { playlists: { name: string } | null })[];

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Gerir" title="Eventos" description="Cada evento tem a sua página, QR code, preços e fila."
        actions={<Button asChild><Link href="/admin/events/new"><Plus /> Novo evento</Link></Button>} />
      {events.length === 0 ? (
        <Card className="grid place-items-center p-12 text-center">
          <QrCode className="size-8 text-zinc-600" />
          <p className="mt-4 font-medium">Ainda não há eventos</p>
          <p className="mt-1 text-sm text-zinc-400">Cria um evento, liga uma playlist e imprime o QR code.</p>
          <Button asChild className="mt-6"><Link href="/admin/events/new">Criar evento</Link></Button>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {events.map((e) => (
            <Card key={e.id} className="relative flex h-full flex-col p-5 transition hover:border-white/20">
              <Link href={`/admin/events/${e.id}`} className="absolute inset-0 rounded-[inherit]" aria-label={e.name} />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-semibold">{e.name}</p>
                    <p className="truncate text-xs text-zinc-500">/e/{e.slug}</p>
                  </div>
                  {e.is_active && e.accepting_requests ? <Badge variant="success">Ao vivo</Badge> : e.is_active ? <Badge variant="warning">Fechado</Badge> : <Badge variant="muted">Oculto</Badge>}
                </div>
                <dl className="mt-6 grid grid-cols-3 gap-2 text-xs">
                  <div><dt className="text-zinc-500">Pedido</dt><dd className="mt-1 font-medium">{formatPrice(e.request_price_cents, e.currency)}</dd></div>
                  <div><dt className="text-zinc-500">Sugestão</dt><dd className="mt-1 font-medium">{formatPrice(e.suggestion_price_cents, e.currency)}</dd></div>
                  <div><dt className="text-zinc-500">Músicas</dt><dd className="mt-1 truncate font-medium">{e.all_songs ? "Biblioteca toda" : e.playlists?.name ?? "—"}</dd></div>
                </dl>
                {e.is_active && (
                  <div className="relative mt-5 flex flex-wrap items-start gap-2">
                    <AcceptingToggle id={e.id} accepting={e.accepting_requests} size="sm" className="items-start" />
                    <Button asChild size="sm" variant="secondary"><a href={`/e/${e.slug}/flyer`} target="_blank" rel="noreferrer"><FileImage /> Flyer</a></Button>
                  </div>
                )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
