import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BarChart3, FileImage, Heart, MonitorPlay } from "lucide-react";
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
import { PromoCodes, type PromoRow } from "@/components/admin/promo-codes";
import { Button } from "@/components/ui/button";
import { fetchAll } from "@/lib/supabase/paginate";

export default async function EventDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: event } = await supabase.from("events").select("*").eq("id", id).maybeSingle();
  if (!event) notFound();
  const e = event as EventRow;

  const [{ data: requests }, { data: playlists }, { data: promos }, votes] = await Promise.all([
    supabase
      .from("requests")
      .select("*, orders!inner(requester_name, message, payment_status)")
      .eq("event_id", id)
      .in("orders.payment_status", ["paid", "free", "refunded"])
      .order("created_at", { ascending: true })
      .limit(500),
    supabase.from("playlists").select("id, name").order("name"),
    supabase.from("promo_codes").select("id, code, free_songs, max_uses, uses").eq("event_id", id).order("created_at"),
    fetchAll<unknown>((from, to) =>
      supabase.from("song_votes").select("song_id, songs(title, artist)").eq("event_id", id).order("song_id").order("guest_token").range(from, to)),
  ]);
  const voteMap = new Map<string, { title: string; artist: string; votes: number }>();
  (votes as { song_id: string; songs: { title: string; artist: string } | null }[]).forEach((v) => {
    if (!v.songs) return;
    const cur = voteMap.get(v.song_id) ?? { ...v.songs, votes: 0 };
    cur.votes++;
    voteMap.set(v.song_id, cur);
  });
  const topVoted = [...voteMap.values()].sort((a, b) => b.votes - a.votes).slice(0, 10);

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
          <div className="grid grid-cols-3 gap-2">
            <Button asChild variant="secondary" className="px-2"><a href={`/e/${e.slug}/ecra`} target="_blank" rel="noreferrer"><MonitorPlay /> Ecrã</a></Button>
            <Button asChild variant="secondary" className="px-2"><a href={`/e/${e.slug}/flyer`} target="_blank" rel="noreferrer"><FileImage /> Flyer</a></Button>
            <Button asChild variant="secondary" className="px-2"><Link href={`/admin/events/${e.id}/resumo`}><BarChart3 /> Resumo</Link></Button>
          </div>
          <NotificationsCard />
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Heart className="size-4 fill-rose-500 text-rose-500" /> Mais votadas</CardTitle><CardDescription>Votos ❤️ grátis dos convidados.</CardDescription></CardHeader>
            <CardContent>
              <ol className="space-y-2 text-sm">
                {topVoted.map((v, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate"><span className="font-medium">{v.title}</span> <span className="text-zinc-500">— {v.artist}</span></span>
                    <span className="tabular-nums text-rose-300">{v.votes}</span>
                  </li>
                ))}
                {topVoted.length === 0 && <li className="text-zinc-500">Ainda sem votos.</li>}
              </ol>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Códigos de oferta</CardTitle><CardDescription>Músicas grátis para aniversariantes, noivos ou VIPs.</CardDescription></CardHeader>
            <CardContent><PromoCodes eventId={e.id} codes={(promos ?? []) as PromoRow[]} /></CardContent>
          </Card>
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
