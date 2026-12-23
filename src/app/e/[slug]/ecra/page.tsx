import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Disc3, Heart, MessageCircleHeart, Zap } from "lucide-react";
import { getEventLive, getEventSongs, getPublicEvent } from "@/lib/queries/public";
import { siteUrl } from "@/lib/utils";
import { Logo, Equalizer } from "@/components/brand/logo";
import { Artwork } from "@/components/artwork";
import { AutoRefresh } from "@/components/public/auto-refresh";
import { ScreenQr } from "@/components/public/screen-qr";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await getPublicEvent((await params).slug);
  return { title: event ? `Ecrã · ${event.name}` : "Ecrã", robots: { index: false } };
}

/** Big screen for a TV / projector: QR code, now playing, up next, dedications and most voted. */
export default async function ScreenPage({ params }: Props) {
  const event = await getPublicEvent((await params).slug);
  if (!event) notFound();
  const [live, songs] = await Promise.all([getEventLive(event.id), getEventSongs(event)]);
  const url = `${siteUrl()}/e/${event.slug}`;
  const songById = new Map(songs.map((s) => [s.id, s]));
  const topVoted = Object.entries(live.voteCounts)
    .filter(([id]) => songById.has(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, votes]) => ({ song: songById.get(id)!, votes }));

  return (
    <main className="noise grid min-h-dvh grid-cols-1 gap-8 p-8 lg:grid-cols-[minmax(280px,26vw)_1fr] lg:p-12">
      <AutoRefresh seconds={8} />

      {/* Left: how to request */}
      <section className="flex flex-col">
        <Logo />
        <p className="mt-10 font-display text-[clamp(2rem,3.6vw,3.5rem)] font-extrabold leading-[0.95] tracking-tight">
          Pede a tua<br />música
        </p>
        <p className="mt-2 text-lg text-zinc-400">Request a song</p>
        <div className="mt-8 w-full max-w-[22rem]"><ScreenQr url={url} /></div>
        <p className="mt-4 break-all text-sm text-zinc-500">{url.replace(/^https?:\/\//, "")}</p>
        <p className="mt-auto pt-8 text-sm uppercase tracking-[0.3em] text-zinc-500">
          {event.accepting_requests ? <span className="flex items-center gap-2 text-emerald-300"><Equalizer className="h-3 text-emerald-400" /> Pedidos abertos</span> : "Pedidos fechados"}
        </p>
      </section>

      {/* Right: what is happening */}
      <section className="grid content-start gap-8 xl:grid-cols-2">
        <div className="xl:col-span-2">
          <p className="eyebrow">{event.dj_name} · {event.name}</p>
          {live.nowPlaying ? (
            <div className="mt-4 flex items-center gap-6 rounded-3xl border border-emerald-400/20 bg-emerald-400/[0.06] p-6">
              <Artwork src={live.nowPlaying.artwork_url} alt="" className="size-32 shrink-0 rounded-2xl" />
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.25em] text-emerald-300"><Disc3 className="size-5 animate-spin-slow" /> A tocar agora</p>
                <p className="mt-2 truncate font-display text-[clamp(2rem,3.5vw,3.5rem)] font-extrabold leading-tight">{live.nowPlaying.title}</p>
                <p className="truncate text-2xl text-zinc-300">{live.nowPlaying.artist}</p>
                {live.nowPlaying.requester_name && <p className="mt-2 text-lg text-zinc-400">Pedida por {live.nowPlaying.requester_name}</p>}
              </div>
            </div>
          ) : (
            <p className="mt-4 rounded-3xl border border-white/[0.06] bg-card p-6 font-display text-3xl font-bold text-zinc-400">A próxima pode ser a tua 🎶</p>
          )}
        </div>

        <div>
          <h2 className="font-display text-2xl font-bold">A seguir</h2>
          <ol className="mt-4 space-y-3">
            {live.upcoming.slice(0, 5).map((r, i) => (
              <li key={r.id} className="flex items-center gap-4 rounded-2xl border border-white/[0.06] bg-card p-3">
                <span className="w-6 text-right font-display text-xl text-zinc-500">{i + 1}</span>
                <Artwork src={r.artwork_url} alt="" className="size-14 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xl font-semibold">{r.title}</p>
                  <p className="truncate text-zinc-400">{r.artist}{r.requester_name ? ` · ${r.requester_name}` : ""}</p>
                </div>
                {r.priority && <Zap className="size-5 shrink-0 text-amber-300" aria-label="Prioritário" />}
              </li>
            ))}
            {live.upcoming.length === 0 && <li className="text-lg text-zinc-500">Ainda sem pedidos aceites. Lê o QR code!</li>}
          </ol>
        </div>

        <div className="space-y-8">
          {live.dedications.length > 0 && (
            <div>
              <h2 className="flex items-center gap-2 font-display text-2xl font-bold"><MessageCircleHeart className="size-6 text-rose-400" /> Dedicatórias</h2>
              <ul className="mt-4 space-y-3">
                {live.dedications.slice(0, 3).map((d) => (
                  <li key={d.id} className="rounded-2xl border border-rose-400/15 bg-rose-400/[0.05] p-4">
                    <p className="text-xl italic">“{d.message}”</p>
                    <p className="mt-1 text-sm text-zinc-400">{d.name ? `${d.name} · ` : ""}{d.title}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <h2 className="flex items-center gap-2 font-display text-2xl font-bold"><Heart className="size-6 fill-rose-500 text-rose-500" /> Mais votadas</h2>
            <ol className="mt-4 space-y-2">
              {topVoted.map(({ song, votes }) => (
                <li key={song.id} className="flex items-center gap-3 text-lg">
                  <span className="min-w-0 flex-1 truncate"><strong>{song.title}</strong> <span className="text-zinc-400">— {song.artist}</span></span>
                  <span className="flex items-center gap-1 tabular-nums text-rose-300"><Heart className="size-4 fill-current" />{votes}</span>
                </li>
              ))}
              {topVoted.length === 0 && <li className="text-lg text-zinc-500">Vota nas tuas músicas preferidas com ❤️</li>}
            </ol>
          </div>
        </div>
      </section>
    </main>
  );
}
