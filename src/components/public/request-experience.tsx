"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Disc3, Heart, ListMusic, Loader2, Lightbulb, Plus, Receipt, Search, Ticket, Trash2, X, Zap } from "lucide-react";
import { GENRES, genreLabel, type Genre } from "@/lib/genres";
import type { Dict, Lang } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import type { PublicSong } from "@/lib/types";
import type { NowPlaying } from "@/lib/queries/public";
import { getGuestToken } from "@/lib/guest-client";
import { suggestionSchema, type SuggestionInput } from "@/lib/validations";
import { cn, formatPrice } from "@/lib/utils";
import { Artwork } from "@/components/artwork";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { NotifyMe, NotifyPrompt, OpenAlert, Welcome, useEventStatus, usePush } from "@/components/public/welcome";

type Suggestion = { title: string; artist: string; genre: Genre };
type EventInfo = {
  slug: string;
  name: string;
  acceptingRequests: boolean;
  requestPriceCents: number;
  suggestionPriceCents: number;
  priorityPriceCents: number;
  currency: string;
  maxPerGuest: number;
  blockRepeats: boolean;
};
export type LiveInfo = {
  nowPlaying: NowPlaying | null;
  playedSongIds: string[];
  requestedSongIds: string[];
  voteCounts: Record<string, number>;
};

const MAX_SUGGESTIONS = 5;

function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setValue(JSON.parse(raw) as T);
    } catch {}
    setLoaded(true);
  }, [key]);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }, [key, value, loaded]);
  return [value, setValue] as const;
}

export function RequestExperience({
  event,
  songs,
  live,
  canceled,
  justOpened,
  lang,
}: {
  event: EventInfo;
  songs: PublicSong[];
  live: LiveInfo;
  canceled: boolean;
  justOpened: boolean;
  lang: Lang;
}) {
  const tr = t(lang);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState<Genre | "all">("all");
  const [queue, setQueue] = useStoredState<string[]>(`djkuk:queue:${event.slug}`, []);
  const [priority, setPriority] = useStoredState<string[]>(`djkuk:priority:${event.slug}`, []);
  const [suggestions, setSuggestions] = useStoredState<Suggestion[]>(`djkuk:suggest:${event.slug}`, []);
  const [orders] = useStoredState<string[]>(`djkuk:orders:${event.slug}`, []);
  const [myVotes, setMyVotes] = useStoredState<string[]>(`djkuk:votes:${event.slug}`, []);
  const [voteDelta, setVoteDelta] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [guestToken, setGuestToken] = useState<string | null>(null);
  useEffect(() => setGuestToken(getGuestToken()), []);
  useEffect(() => setVoteDelta({}), [live.voteCounts]);

  const played = useMemo(() => new Set(live.playedSongIds), [live.playedSongIds]);
  const requested = useMemo(() => new Set(live.requestedSongIds), [live.requestedSongIds]);
  const blocked = (id: string) => event.blockRepeats && played.has(id);

  const songById = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);
  const queuedSongs = queue.map((id) => songById.get(id)).filter((s): s is PublicSong => Boolean(s) && !blocked(s!.id));
  const availableGenres = useMemo(() => GENRES.filter((g) => songs.some((s) => s.genre === g)), [songs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return songs.filter(
      (s) =>
        (genre === "all" || s.genre === genre) &&
        (!q || s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q)),
    );
  }, [songs, query, genre]);

  const priorityOn = event.priorityPriceCents > event.requestPriceCents;
  const prioritySet = new Set(priorityOn ? priority : []);
  const itemCount = queuedSongs.length + suggestions.length;
  const price = (c: number) => (c === 0 ? tr.free : formatPrice(c, event.currency));
  const songPrice = (id: string) => (prioritySet.has(id) ? event.priorityPriceCents : event.requestPriceCents);
  const subtotal = queuedSongs.reduce((s, x) => s + songPrice(x.id), 0) + suggestions.length * event.suggestionPriceCents;

  // Welcome screen: shown until the guest taps "Pedir música" (remembered for this visit).
  const startedKey = `djkuk:started:${event.slug}`;
  const [started, setStarted] = useState<boolean | null>(null);
  useEffect(() => {
    let value = canceled;
    try {
      value ||= sessionStorage.getItem(startedKey) === "1";
      value ||= JSON.parse(localStorage.getItem(`djkuk:queue:${event.slug}`) ?? "[]").length > 0;
      value ||= JSON.parse(localStorage.getItem(`djkuk:suggest:${event.slug}`) ?? "[]").length > 0;
    } catch {}
    setStarted(value);
  }, [startedKey, event.slug, canceled]);

  const listRef = useRef<HTMLDivElement>(null);
  function start() {
    try { sessionStorage.setItem(startedKey, "1"); } catch {}
    setStarted(true);
    setAlertOpen(false);
    requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  // Live status: refresh when the DJ opens/closes requests or a song starts; alert when requests open.
  const quota = useEventStatus(event.slug, event.acceptingRequests, live.nowPlaying?.id ?? null, guestToken);
  const left = quota?.left ?? event.maxPerGuest;
  const canAdd = itemCount < left;
  const [alertOpen, setAlertOpen] = useState(justOpened && event.acceptingRequests);
  const wasAccepting = useRef(event.acceptingRequests);
  useEffect(() => {
    if (!wasAccepting.current && event.acceptingRequests) setAlertOpen(true);
    if (!event.acceptingRequests) setAlertOpen(false);
    wasAccepting.current = event.acceptingRequests;
  }, [event.acceptingRequests]);
  const watch = usePush(`/api/events/${encodeURIComponent(event.slug)}`, !event.acceptingRequests, lang, tr.notifyFailed);

  function toggle(id: string) {
    setQueue((q) => (q.includes(id) ? q.filter((x) => x !== id) : canAdd ? [...q, id] : q));
    if (queue.includes(id)) setPriority((p) => p.filter((x) => x !== id));
  }

  async function vote(id: string) {
    if (!guestToken) return;
    const on = !myVotes.includes(id);
    setMyVotes((v) => (on ? [...v, id] : v.filter((x) => x !== id)));
    setVoteDelta((d) => ({ ...d, [id]: (d[id] ?? 0) + (on ? 1 : -1) }));
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(event.slug)}/votes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ songId: id, guestToken, on }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setMyVotes((v) => (on ? v.filter((x) => x !== id) : [...v, id]));
      setVoteDelta((d) => ({ ...d, [id]: (d[id] ?? 0) - (on ? 1 : -1) }));
    }
  }

  const alert = (
    <>
      {alertOpen && <OpenAlert tr={tr} eventName={event.name} onStart={start} onClose={() => setAlertOpen(false)} />}
      {!event.acceptingRequests && <NotifyPrompt tr={tr} slug={event.slug} watch={watch} />}
    </>
  );

  const nowPlayingCard = live.nowPlaying && (
    <div className="container mb-4">
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3">
        <Artwork src={live.nowPlaying.artwork_url} alt={`${live.nowPlaying.title} — ${live.nowPlaying.artist}`} className="size-12 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300"><Disc3 className="size-3.5 animate-spin-slow" /> {tr.nowPlaying}</p>
          <p className="truncate font-medium">{live.nowPlaying.title}</p>
          <p className="truncate text-sm text-zinc-400">{live.nowPlaying.artist}</p>
        </div>
      </div>
    </div>
  );

  // Before we know (first paint), show the welcome screen: it is what most guests see.
  if (!started) {
    return (
      <>
        {alert}
        {nowPlayingCard}
        <Welcome tr={tr} watch={watch} accepting={event.acceptingRequests} priceLabel={price(event.requestPriceCents)} maxPerGuest={event.maxPerGuest} onStart={start} />
      </>
    );
  }

  return (
    <>
      {alert}
      <div ref={listRef} className="scroll-mt-4" />
      {nowPlayingCard}
      {!event.acceptingRequests && (
        <div className="container">
          <div className="mb-4 space-y-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-zinc-300">
            <p>{tr.closedBanner}</p>
            <NotifyMe tr={tr} watch={watch} compact />
          </div>
        </div>
      )}
      {canceled && (
        <div className="container">
          <p className="mb-4 rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-sm text-amber-200">{tr.canceled}</p>
        </div>
      )}

      {/* Price strip */}
      <div className="container">
        <div className="glass flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-4">
          <div className="flex gap-6 text-sm">
            <div>
              <p className="eyebrow">{tr.priceRequest}</p>
              <p className="mt-1 font-display text-lg font-semibold">{price(event.requestPriceCents)}</p>
            </div>
            {priorityOn && (
              <div>
                <p className="eyebrow">{tr.pricePriority}</p>
                <p className="mt-1 font-display text-lg font-semibold">{price(event.priorityPriceCents)}</p>
              </div>
            )}
            <div>
              <p className="eyebrow">{tr.priceSuggestion}</p>
              <p className="mt-1 font-display text-lg font-semibold">{price(event.suggestionPriceCents)}</p>
            </div>
          </div>
          {orders.length > 0 && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/orders/${orders[orders.length - 1]}`}><Receipt /> {tr.myOrders}</Link>
            </Button>
          )}
        </div>
        {event.acceptingRequests && (
          <p className={cn("mt-3 text-center text-xs", left - itemCount <= 0 ? "text-amber-300" : "text-zinc-500")}>
            {left - itemCount <= 0 && itemCount === 0 ? tr.limitReached(event.maxPerGuest) : tr.limitLeft(Math.max(left - itemCount, 0))}
          </p>
        )}
      </div>

      {/* Search + genres (sticky) */}
      <div className="sticky top-0 z-30 mt-4 border-b border-white/5 bg-background/85 pb-3 pt-3 backdrop-blur-xl" style={{ top: "env(safe-area-inset-top, 0px)" }}>
        <div className="container space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
            <Input
              type="search"
              inputMode="search"
              placeholder={tr.search}
              aria-label={tr.searchLabel}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-12 rounded-full pl-11"
            />
          </div>
          <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4" role="tablist" aria-label={tr.genres}>
            {(["all", ...availableGenres] as const).map((g) => (
              <button
                key={g}
                role="tab"
                aria-selected={genre === g}
                onClick={() => setGenre(g)}
                className={cn(
                  "shrink-0 rounded-full border px-4 py-1.5 text-sm transition-colors",
                  genre === g ? "border-white bg-white text-black" : "border-white/10 text-zinc-300 hover:border-white/30",
                )}
              >
                {g === "all" ? tr.all : genreLabel(g, lang)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Song list */}
      <section className="container mt-4" aria-live="polite">
        <div className="mb-3 flex items-center justify-between gap-3 text-xs text-zinc-500">
          <span>{tr.songsCount(filtered.length)}</span>
          <span className="hidden sm:inline">{tr.votesHint}</span>
        </div>
        {filtered.length === 0 ? (
          <EmptyState tr={tr} query={query} onSuggest={() => setSuggestOpen(true)} disabled={!event.acceptingRequests || !canAdd} />
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((song, i) => {
              const queued = queue.includes(song.id);
              const isPlayed = played.has(song.id);
              const isBlocked = blocked(song.id);
              const votes = Math.max((live.voteCounts[song.id] ?? 0) + (voteDelta[song.id] ?? 0), 0);
              const voted = myVotes.includes(song.id);
              return (
                <li key={song.id} className="min-w-0 animate-fade-up" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
                  <div
                    className={cn(
                      "flex items-center gap-1 rounded-2xl border p-2.5 pr-2 transition-all",
                      queued ? "border-white/40 bg-white/[0.06]" : "border-white/[0.06] bg-card",
                    )}
                  >
                    <button
                      onClick={() => toggle(song.id)}
                      disabled={!event.acceptingRequests || isBlocked || (!queued && !canAdd)}
                      aria-pressed={queued}
                      className="group flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-50"
                    >
                      <Artwork src={song.artwork_url} alt={`${song.title} — ${song.artist}`} className="size-14 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{song.title}</span>
                        <span className="block truncate text-sm text-zinc-400">{song.artist}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] uppercase tracking-wider text-zinc-500">
                          <span>{genreLabel(song.genre, lang)}{song.bpm ? ` · ${song.bpm} BPM` : ""}</span>
                          {isPlayed && <span className="text-emerald-300">{tr.alreadyPlayed}</span>}
                          {!isPlayed && requested.has(song.id) && <span className="text-sky-300">{tr.alreadyRequested}</span>}
                        </span>
                      </span>
                      {!isBlocked && (
                        <span
                          className={cn(
                            "grid size-9 shrink-0 place-items-center rounded-full border transition-all",
                            queued ? "border-white bg-white text-black" : "border-white/15 text-white group-hover:border-white/40",
                          )}
                        >
                          {queued ? <Check className="size-4" /> : <Plus className="size-4" />}
                        </span>
                      )}
                    </button>
                    <button
                      onClick={() => vote(song.id)}
                      disabled={!guestToken}
                      aria-pressed={voted}
                      aria-label={`${voted ? tr.unvote : tr.vote}: ${song.title}`}
                      className="flex w-10 shrink-0 flex-col items-center gap-0.5 rounded-xl py-1 text-[11px] tabular-nums text-zinc-400 transition hover:bg-white/5"
                    >
                      <Heart className={cn("size-4 transition", voted ? "fill-rose-500 text-rose-500" : "")} />
                      {votes > 0 ? votes : ""}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {event.acceptingRequests && filtered.length > 0 && canAdd && (
          <button
            onClick={() => setSuggestOpen(true)}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 p-5 text-sm text-zinc-300 transition hover:border-white/40"
          >
            <Lightbulb className="size-4" /> {tr.suggestCta}
          </button>
        )}
      </section>

      {/* Floating queue bar */}
      {itemCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            onClick={() => setCartOpen(true)}
            className="mx-auto flex w-full max-w-lg animate-fade-up items-center justify-between rounded-full bg-white py-2 pl-2 pr-6 text-black shadow-[0_20px_60px_-10px_rgba(255,255,255,0.35)] transition active:scale-[0.98]"
          >
            <span className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-full bg-black font-display text-sm font-bold text-white">{itemCount}</span>
              <span className="font-medium">{tr.viewQueue}</span>
            </span>
            <span className="font-display font-bold">{price(subtotal)}</span>
          </button>
        </div>
      )}

      <SuggestSheet
        tr={tr}
        lang={lang}
        open={suggestOpen}
        onOpenChange={setSuggestOpen}
        defaultTitle={query}
        priceLabel={price(event.suggestionPriceCents)}
        full={suggestions.length >= MAX_SUGGESTIONS || !canAdd}
        onAdd={(s) => {
          setSuggestions((prev) => [...prev, s].slice(0, MAX_SUGGESTIONS));
          setSuggestOpen(false);
        }}
      />

      <QueueSheet
        tr={tr}
        lang={lang}
        open={cartOpen}
        onOpenChange={setCartOpen}
        slug={event.slug}
        guestToken={guestToken}
        songs={queuedSongs}
        suggestions={suggestions}
        price={price}
        songPrice={songPrice}
        suggestionPrice={event.suggestionPriceCents}
        priorityOn={priorityOn}
        priorityLabel={price(event.priorityPriceCents)}
        prioritySet={prioritySet}
        onTogglePriority={(id) => setPriority((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))}
        onRemoveSong={(id) => { setQueue((q) => q.filter((x) => x !== id)); setPriority((p) => p.filter((x) => x !== id)); }}
        onRemoveSuggestion={(i) => setSuggestions((s) => s.filter((_, idx) => idx !== i))}
        onDone={(orderId) => {
          try {
            const key = `djkuk:orders:${event.slug}`;
            const prev = JSON.parse(localStorage.getItem(key) ?? "[]") as string[];
            localStorage.setItem(key, JSON.stringify([...prev, orderId].slice(-20)));
            localStorage.removeItem(`djkuk:queue:${event.slug}`);
            localStorage.removeItem(`djkuk:priority:${event.slug}`);
            localStorage.removeItem(`djkuk:suggest:${event.slug}`);
          } catch {}
          window.dispatchEvent(new Event("djkuk:quota"));
        }}
      />
    </>
  );
}

function EmptyState({ tr, query, onSuggest, disabled }: { tr: Dict; query: string; onSuggest: () => void; disabled: boolean }) {
  return (
    <div className="grid place-items-center rounded-2xl border border-white/[0.06] bg-card px-6 py-14 text-center">
      <ListMusic className="size-8 text-zinc-600" />
      <p className="mt-4 font-medium">{query ? tr.emptyNoResults(query) : tr.emptyNoSongs}</p>
      <p className="mt-1 text-sm text-zinc-400">{tr.emptyHint}</p>
      {!disabled && (
        <Button className="mt-6" onClick={onSuggest}><Lightbulb /> {tr.suggest}</Button>
      )}
    </div>
  );
}

function SuggestSheet({
  tr, lang, open, onOpenChange, defaultTitle, priceLabel, full, onAdd,
}: {
  tr: Dict; lang: Lang; open: boolean; onOpenChange: (o: boolean) => void; defaultTitle: string; priceLabel: string; full: boolean;
  onAdd: (s: Suggestion) => void;
}) {
  const form = useForm<SuggestionInput, unknown, Suggestion>({
    resolver: zodResolver(suggestionSchema),
    defaultValues: { title: "", artist: "", genre: "Other" },
  });

  useEffect(() => {
    if (open) form.reset({ title: defaultTitle, artist: "", genre: "Other" });
  }, [open, defaultTitle, form]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="p-6 sm:p-8">
        <SheetTitle className="font-display text-2xl font-bold">{tr.suggest}</SheetTitle>
        <SheetDescription className="mt-1 text-sm text-zinc-400">{tr.suggestBody(priceLabel)}</SheetDescription>
        <form onSubmit={form.handleSubmit(onAdd)} className="mt-6 space-y-4" noValidate>
          <Field label={tr.songName} htmlFor="sg-title" error={form.formState.errors.title?.message}>
            <Input id="sg-title" autoComplete="off" {...form.register("title")} />
          </Field>
          <Field label={tr.artist} htmlFor="sg-artist" error={form.formState.errors.artist?.message}>
            <Input id="sg-artist" autoComplete="off" {...form.register("artist")} />
          </Field>
          <Field label={tr.genre} htmlFor="sg-genre">
            <Select id="sg-genre" {...form.register("genre")}>
              {GENRES.map((g) => <option key={g} value={g}>{genreLabel(g, lang)}</option>)}
            </Select>
          </Field>
          <Button type="submit" className="w-full" disabled={full}>
            {full ? tr.maxSuggestions(MAX_SUGGESTIONS) : tr.addToQueue}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function QueueSheet({
  tr, lang, open, onOpenChange, slug, guestToken, songs, suggestions, price, songPrice, suggestionPrice,
  priorityOn, priorityLabel, prioritySet, onTogglePriority, onRemoveSong, onRemoveSuggestion, onDone,
}: {
  tr: Dict;
  lang: Lang;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  slug: string;
  guestToken: string | null;
  songs: PublicSong[];
  suggestions: Suggestion[];
  price: (c: number) => string;
  songPrice: (id: string) => number;
  suggestionPrice: number;
  priorityOn: boolean;
  priorityLabel: string;
  prioritySet: Set<string>;
  onTogglePriority: (id: string) => void;
  onRemoveSong: (id: string) => void;
  onRemoveSuggestion: (i: number) => void;
  onDone: (orderId: string) => void;
}) {
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const [promo, setPromo] = useState<{ code: string; freeSongs: number } | null>(null);
  const [promoError, setPromoError] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const empty = songs.length + suggestions.length === 0;

  // Same rule as the server: the most expensive items become free.
  const prices = [...songs.map((s) => songPrice(s.id)), ...suggestions.map(() => suggestionPrice)].sort((a, b) => b - a);
  const subtotal = prices.reduce((a, b) => a + b, 0);
  const discount = promo ? prices.slice(0, promo.freeSongs).reduce((a, b) => a + b, 0) : 0;
  const total = subtotal - discount;

  async function applyCode() {
    if (!guestToken || !code.trim()) return;
    setChecking(true);
    setPromoError(false);
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(slug)}/promo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim(), guestToken }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; freeSongs?: number };
      if (data.ok && data.freeSongs) setPromo({ code: code.trim().toUpperCase(), freeSongs: data.freeSongs });
      else { setPromo(null); setPromoError(true); }
    } finally {
      setChecking(false);
    }
  }

  function checkout() {
    setError(null);
    if (!guestToken) return;
    startTransition(async () => {
      try {
        const res = await fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventSlug: slug,
            songIds: songs.map((s) => s.id),
            prioritySongIds: songs.filter((s) => prioritySet.has(s.id)).map((s) => s.id),
            suggestions,
            requesterName: name || undefined,
            message: message || undefined,
            promoCode: promo?.code,
            guestToken,
            lang,
          }),
        });
        const data = (await res.json()) as { url?: string; orderId?: string; error?: string };
        if (!res.ok || !data.url || !data.orderId) throw new Error(data.error ?? tr.payFailed);
        onDone(data.orderId);
        window.location.assign(data.url);
      } catch (e) {
        setError(e instanceof Error ? e.message : tr.somethingWrong);
        window.dispatchEvent(new Event("djkuk:quota"));
      }
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <div className="border-b border-white/5 p-6 pb-4">
          <SheetTitle className="font-display text-2xl font-bold">{tr.yourQueue}</SheetTitle>
          <SheetDescription className="text-sm text-zinc-400">{tr.queueBody}</SheetDescription>
        </div>
        <div className="flex-1 space-y-2 overflow-y-auto p-6">
          {songs.map((s) => (
            <div key={s.id} className="rounded-xl">
              <div className="flex items-center gap-3">
                <Artwork src={s.artwork_url} alt={`${s.title} — ${s.artist}`} className="size-12 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{s.title}</p>
                  <p className="truncate text-sm text-zinc-400">{s.artist}</p>
                </div>
                <span className="text-sm tabular-nums text-zinc-300">{price(songPrice(s.id))}</span>
                <Button size="icon" variant="ghost" aria-label={tr.remove(s.title)} onClick={() => onRemoveSong(s.id)}><X /></Button>
              </div>
              {priorityOn && (
                <button
                  onClick={() => onTogglePriority(s.id)}
                  aria-pressed={prioritySet.has(s.id)}
                  className={cn(
                    "ml-15 mt-1 flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition",
                    prioritySet.has(s.id) ? "border-amber-300 bg-amber-300 text-black" : "border-white/10 text-zinc-300 hover:border-amber-300/50",
                  )}
                  style={{ marginLeft: "3.75rem" }}
                >
                  <Zap className="size-3.5" /> {prioritySet.has(s.id) ? tr.pricePriority : tr.priorityToggle(priorityLabel)}
                </button>
              )}
            </div>
          ))}
          {suggestions.map((s, i) => (
            <div key={`${s.title}-${i}`} className="flex items-center gap-3">
              <div className="grid size-12 shrink-0 place-items-center rounded-xl border border-dashed border-white/20"><Lightbulb className="size-4 text-zinc-400" /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{s.title}</p>
                <p className="truncate text-sm text-zinc-400">{s.artist} · {tr.suggestionTag}</p>
              </div>
              <span className="text-sm tabular-nums text-zinc-300">{price(suggestionPrice)}</span>
              <Button size="icon" variant="ghost" aria-label={tr.remove(s.title)} onClick={() => onRemoveSuggestion(i)}><Trash2 /></Button>
            </div>
          ))}
          {empty && <p className="py-10 text-center text-sm text-zinc-500">{tr.queueEmpty}</p>}

          {!empty && (
            <div className="space-y-4 pt-6">
              <Field label={tr.yourName} htmlFor="q-name">
                <Input id="q-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={tr.yourNamePh} />
              </Field>
              <Field label={tr.message} htmlFor="q-msg">
                <Textarea id="q-msg" maxLength={240} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={tr.messagePh} />
              </Field>
              <Field label={tr.promo} htmlFor="q-code">
                <div className="flex gap-2">
                  <Input id="q-code" maxLength={30} value={code} autoCapitalize="characters" autoComplete="off"
                    onChange={(e) => { setCode(e.target.value.toUpperCase()); setPromo(null); setPromoError(false); }} placeholder={tr.promoPh} />
                  <Button type="button" variant="secondary" onClick={applyCode} disabled={checking || !code.trim() || !guestToken}>
                    {checking ? <Loader2 className="animate-spin" /> : <Ticket />} {tr.promoApply}
                  </Button>
                </div>
                {promo && <p className="mt-2 text-sm text-emerald-400">{tr.promoOk(promo.freeSongs)}</p>}
                {promoError && <p className="mt-2 text-sm text-red-400">{tr.promoBad}</p>}
              </Field>
            </div>
          )}
        </div>
        <div className="border-t border-white/5 p-6">
          {discount > 0 && (
            <div className="mb-1 flex items-baseline justify-between text-sm text-emerald-400">
              <span>{tr.discount}</span>
              <span>−{price(discount)}</span>
            </div>
          )}
          <div className="mb-4 flex items-baseline justify-between">
            <span className="text-zinc-400">{tr.total}</span>
            <span className="font-display text-2xl font-bold">{price(total)}</span>
          </div>
          {error && <p className="mb-3 text-sm text-red-400" role="alert">{error}</p>}
          <Button size="lg" className="w-full" disabled={empty || pending || !guestToken} onClick={checkout}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            {total === 0 ? tr.sendFree : tr.pay}
          </Button>
          <p className="mt-3 text-center text-xs text-zinc-500">{tr.stripeNote}</p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
