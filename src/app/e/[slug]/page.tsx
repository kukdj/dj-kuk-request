import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin } from "lucide-react";
import { getEventSongs, getPublicEvent } from "@/lib/queries/public";
import { Logo, Equalizer } from "@/components/brand/logo";
import { RequestExperience } from "@/components/public/request-experience";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ canceled?: string; aberto?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await getPublicEvent((await params).slug);
  return event
    ? {
        title: `${event.name} — Pede uma música`,
        description: event.tagline ?? undefined,
        manifest: `/e/${event.slug}/manifest.webmanifest`,
        appleWebApp: { capable: true, title: "DJ KUK", statusBarStyle: "black-translucent" },
      }
    : { title: "Evento não encontrado" };
}

export default async function EventPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { canceled, aberto } = await searchParams;
  const event = await getPublicEvent(slug);
  if (!event) notFound();
  const songs = await getEventSongs(event.playlist_id);

  const date = event.starts_at
    ? new Intl.DateTimeFormat("pt-PT", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(event.starts_at))
    : null;

  return (
    <main className="noise min-h-dvh pb-32">
      <header className="container flex h-16 items-center justify-between">
        <Logo compact />
        <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-zinc-400">
          {event.accepting_requests ? (<><Equalizer className="h-3 text-emerald-400" /> Ao vivo</>) : "Pedidos fechados"}
        </span>
      </header>

      <section className="container animate-fade-up pb-6 pt-6 sm:pt-12">
        <p className="eyebrow">{event.dj_name} apresenta</p>
        <h1 className="mt-3 font-display text-[clamp(2.2rem,9vw,4.5rem)] font-extrabold leading-[0.95] tracking-tight">{event.name}</h1>
        {event.tagline && <p className="mt-3 text-lg text-zinc-400">{event.tagline}</p>}
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-400">
          {event.venue && <span className="flex items-center gap-1.5"><MapPin className="size-4" />{event.venue}</span>}
          {date && <span className="flex items-center gap-1.5"><CalendarDays className="size-4" />{date}</span>}
        </div>
      </section>

      <RequestExperience
        event={{
          slug: event.slug,
          name: event.name,
          acceptingRequests: event.accepting_requests,
          requestPriceCents: event.request_price_cents,
          suggestionPriceCents: event.suggestion_price_cents,
          currency: event.currency,
        }}
        songs={songs}
        canceled={canceled === "1"}
        justOpened={aberto === "1"}
      />
    </main>
  );
}
