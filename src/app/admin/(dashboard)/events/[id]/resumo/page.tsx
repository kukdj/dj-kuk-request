import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEventSummary } from "@/lib/queries/summary";
import { formatPrice } from "@/lib/utils";
import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function EventSummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: event } = await supabase.from("events").select("id, name, dj_name, currency").eq("id", id).maybeSingle();
  if (!event) notFound();
  const s = await getEventSummary(supabase, id);
  const money = (c: number) => formatPrice(c, event.currency);
  const maxHour = Math.max(1, ...s.perHour.map(([, n]) => n));

  const stats = [
    { label: "Receita líquida", value: money(s.net), sub: s.refunded ? `${money(s.gross)} − ${money(s.refunded)} reembolsados` : "sem reembolsos" },
    { label: "Pedidos", value: s.total, sub: `${s.suggestions} sugestões · ${s.priority} prioritários` },
    { label: "Tocadas", value: s.byStatus.played, sub: `${s.byStatus.approved} aceites por tocar · ${s.byStatus.pending} por decidir` },
    { label: "Recusadas", value: s.byStatus.rejected, sub: `${s.guests} pessoas pediram · ${s.promoUses} códigos usados` },
  ];

  return (
    <div className="animate-fade-up">
      <Link href={`/admin/events/${id}`} className="mb-4 inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"><ArrowLeft className="size-4" /> {event.name}</Link>
      <PageHeader eyebrow="Resumo do evento" title={event.name}
        actions={<Button asChild variant="secondary"><a href={`/admin/events/${id}/resumo/csv`}><Download /> Exportar para Excel (CSV)</a></Button>} />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map((x) => (
          <Card key={x.label} className="p-5">
            <p className="text-xs text-zinc-400">{x.label}</p>
            <p className="mt-3 font-display text-2xl font-bold tabular-nums sm:text-3xl">{x.value}</p>
            <p className="mt-1 text-xs text-zinc-500">{x.sub}</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Pedidos por hora</CardTitle></CardHeader>
          <CardContent>
            {s.perHour.length === 0 && <p className="text-sm text-zinc-500">Ainda sem pedidos.</p>}
            <ul className="space-y-2">
              {s.perHour.map(([h, n]) => (
                <li key={h} className="flex items-center gap-3 text-sm">
                  <span className="w-10 tabular-nums text-zinc-400">{h}</span>
                  <span className="h-5 rounded bg-white/80" style={{ width: `${(n / maxHour) * 100}%`, minWidth: 4 }} />
                  <span className="tabular-nums">{n}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Mais pedidas</CardTitle></CardHeader>
          <CardContent>
            <ol className="space-y-2 text-sm">
              {s.topRequested.map((x, i) => (
                <li key={i} className="flex gap-2"><span className="w-5 text-zinc-500">{i + 1}.</span><span className="min-w-0 flex-1 truncate"><strong>{x.title}</strong> <span className="text-zinc-500">— {x.artist}</span></span><span className="tabular-nums">{x.count}</span></li>
              ))}
              {s.topRequested.length === 0 && <li className="text-zinc-500">Ainda sem pedidos.</li>}
            </ol>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Mais votadas</CardTitle></CardHeader>
          <CardContent>
            <ol className="space-y-2 text-sm">
              {s.topVoted.map((x, i) => (
                <li key={i} className="flex gap-2"><span className="w-5 text-zinc-500">{i + 1}.</span><span className="min-w-0 flex-1 truncate"><strong>{x.title}</strong> <span className="text-zinc-500">— {x.artist}</span></span><span className="tabular-nums text-rose-300">{x.votes}</span></li>
              ))}
              {s.topVoted.length === 0 && <li className="text-zinc-500">Ainda sem votos.</li>}
            </ol>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
