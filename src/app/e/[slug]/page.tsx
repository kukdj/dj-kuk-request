import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin } from "lucide-react";
import { getEventLive, getEventSongs, getPublicEvent } from "@/lib/queries/public";
import { guestLang } from "@/lib/guest-lang";
import { t } from "@/lib/i18n";
import { Logo, Equalizer } from "@/components/brand/logo";
import { RequestExperience } from "@/components/public/request-experience";
import { LangSwitch } from "@/components/public/welcome";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ canceled?: string; aberto?: string; lang?: string }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [event, lang] = await Promise.all([getPublicEvent((await params).slug), guestLang((await searchParams).lang)]);
  return event
    ? {
        title: t(lang).pageTitle(event.name),
        description: event.tagline ?? undefined,
        manifest: `/e/${event.slug}/manifest.webmanifest`,
        appleWebApp: { capable: true, title: "DJ KUK", statusBarStyle: "black-translucent" },
      }
    : { title: t(lang).notFoundTitle };
}

export default async function EventPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { canceled, aberto, lang: langParam } = await searchParams;
  const event = await getPublicEvent(slug);
  if (!event) notFound();
  const [songs, live, lang] = await Promise.all([getEventSongs(event), getEventLive(event.id), guestLang(langParam)]);
  const tr = t(lang);

  const date = event.starts_at
    ? new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "pt-PT", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Lisbon" }).format(new Date(event.starts_at))
    : null;

  return (
    <main className="noise min-h-dvh pb-32" lang={lang}>
      <header className="container flex h-16 items-center justify-between gap-3">
        <Logo compact />
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-zinc-400">
            {event.accepting_requests ? (<><Equalizer className="h-3 text-emerald-400" /> {tr.live}</>) : tr.closed}
          </span>
          <LangSwitch lang={lang} />
        </div>
      </header>

      <section className="container animate-fade-up pb-6 pt-6 sm:pt-12">
        <p className="eyebrow">{tr.presents(event.dj_name)}</p>
        <h1 className="mt-3 font-display text-[clamp(2.2rem,9vw,4.5rem)] font-extrabold leading-[0.95] tracking-tight">{event.name}</h1>
        {event.tagline && <p className="mt-3 text-lg text-zinc-400">{event.tagline}</p>}
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-400">
          {event.venue && <span className="flex items-center gap-1.5"><MapPin className="size-4" />{event.venue}</span>}
          {date && <span className="flex items-center gap-1.5"><CalendarDays className="size-4" />{date}</span>}
        </div>
      </section>

      <RequestExperience
        lang={lang}
        event={{
          slug: event.slug,
          name: event.name,
          acceptingRequests: event.accepting_requests,
          requestPriceCents: event.request_price_cents,
          suggestionPriceCents: event.suggestion_price_cents,
          priorityPriceCents: event.priority_price_cents,
          currency: event.currency,
          maxPerGuest: event.max_songs_per_guest,
          blockRepeats: event.block_repeats,
        }}
        songs={songs}
        live={{
          nowPlaying: live.nowPlaying,
          playedSongIds: live.playedSongIds,
          requestedSongIds: live.requestedSongIds,
          voteCounts: live.voteCounts,
        }}
        canceled={canceled === "1"}
        justOpened={aberto === "1"}
      />
    </main>
  );
}
