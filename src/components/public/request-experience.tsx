"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, ListMusic, Loader2, Lightbulb, Plus, Receipt, Search, Trash2, X } from "lucide-react";
import { GENRES, genreLabel, type Genre } from "@/lib/genres";
import type { PublicSong } from "@/lib/types";
import { suggestionSchema, type SuggestionInput } from "@/lib/validations";
import { cn, formatPrice } from "@/lib/utils";
import { Artwork } from "@/components/artwork";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { NotifyMe, NotifyPrompt, OpenAlert, Welcome, useEventStatus, useWatch } from "@/components/public/welcome";

type Suggestion = { title: string; artist: string; genre: Genre };
type EventInfo = {
  slug: string;
  name: string;
  acceptingRequests: boolean;
  requestPriceCents: number;
  suggestionPriceCents: number;
  currency: string;
};

const MAX_SONGS = 10;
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
  canceled,
  justOpened,
}: {
  event: EventInfo;
  songs: PublicSong[];
  canceled: boolean;
  justOpened: boolean;
}) {
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState<Genre | "Todos">("Todos");
  const [queue, setQueue] = useStoredState<string[]>(`djkuk:queue:${event.slug}`, []);
  const [suggestions, setSuggestions] = useStoredState<Suggestion[]>(`djkuk:suggest:${event.slug}`, []);
  const [orders] = useStoredState<string[]>(`djkuk:orders:${event.slug}`, []);
  const [cartOpen, setCartOpen] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);

  const songById = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);
  const queuedSongs = queue.map((id) => songById.get(id)).filter((s): s is PublicSong => Boolean(s));
  const availableGenres = useMemo(() => GENRES.filter((g) => songs.some((s) => s.genre === g)), [songs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return songs.filter(
      (s) =>
        (genre === "Todos" || s.genre === genre) &&
        (!q || s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q)),
    );
  }, [songs, query, genre]);

  const itemCount = queuedSongs.length + suggestions.length;
  const total = queuedSongs.length * event.requestPriceCents + suggestions.length * event.suggestionPriceCents;
  const price = (c: number) => (c === 0 ? "Grátis" : formatPrice(c, event.currency));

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

  function start() {
    try { sessionStorage.setItem(startedKey, "1"); } catch {}
    setStarted(true);
    setAlertOpen(false);
    requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  // Live status: refresh when the DJ opens/closes requests and alert the guest when they open.
  useEventStatus(event.slug, event.acceptingRequests);
  const [alertOpen, setAlertOpen] = useState(justOpened && event.acceptingRequests);
  const wasAccepting = useRef(event.acceptingRequests);
  useEffect(() => {
    if (!wasAccepting.current && event.acceptingRequests) setAlertOpen(true);
    if (!event.acceptingRequests) setAlertOpen(false);
    wasAccepting.current = event.acceptingRequests;
  }, [event.acceptingRequests]);
  const listRef = useRef<HTMLDivElement>(null);
  const watch = useWatch(event.slug, event.acceptingRequests);

  function toggle(id: string) {
    setQueue((q) => (q.includes(id) ? q.filter((x) => x !== id) : q.length >= MAX_SONGS ? q : [...q, id]));
  }

  const alert = (
    <>
      {alertOpen && <OpenAlert eventName={event.name} onStart={start} onClose={() => setAlertOpen(false)} />}
      {!event.acceptingRequests && <NotifyPrompt slug={event.slug} watch={watch} />}
    </>
  );

  // Before we know (first paint), show the welcome screen: it is what most guests see.
  if (!started) {
    return (
      <>
        {alert}
        <Welcome watch={watch} accepting={event.acceptingRequests} priceLabel={price(event.requestPriceCents)} onStart={start} />
      </>
    );
  }

  return (
    <>
      {alert}
      <div ref={listRef} className="scroll-mt-4" />
      {!event.acceptingRequests && (
        <div className="container">
          <div className="mb-4 space-y-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-zinc-300">
            <p>Os pedidos ainda estão fechados. Podes ver as músicas enquanto esperas.</p>
            <NotifyMe watch={watch} compact />
          </div>
        </div>
      )}
      {canceled && (
        <div className="container">
          <p className="mb-4 rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-sm text-amber-200">
            Pagamento cancelado — a tua fila continua aqui.
          </p>
        </div>
      )}

      {/* Price strip */}
      <div className="container">
        <div className="glass flex items-center justify-between gap-4 rounded-2xl px-5 py-4">
          <div className="flex gap-6 text-sm">
            <div>
              <p className="eyebrow">Pedido</p>
              <p className="mt-1 font-display text-lg font-semibold">{price(event.requestPriceCents)}</p>
            </div>
            <div>
              <p className="eyebrow">Sugestão</p>
              <p className="mt-1 font-display text-lg font-semibold">{price(event.suggestionPriceCents)}</p>
            </div>
          </div>
          {orders.length > 0 && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/orders/${orders[orders.length - 1]}`}><Receipt /> Os meus pedidos</Link>
            </Button>
          )}
        </div>
      </div>

      {/* Search + genres (sticky) */}
      <div className="sticky top-0 z-30 mt-6 border-b border-white/5 bg-background/85 pb-3 pt-3 backdrop-blur-xl" style={{ top: "env(safe-area-inset-top, 0px)" }}>
        <div className="container space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
            <Input
              type="search"
              inputMode="search"
              placeholder="Pesquisar música ou artista"
              aria-label="Pesquisar músicas"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-12 rounded-full pl-11"
            />
          </div>
          <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4" role="tablist" aria-label="Géneros">
            {(["Todos", ...availableGenres] as const).map((g) => (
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
                {g === "Todos" ? g : genreLabel(g)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Song list */}
      <section className="container mt-4" aria-live="polite">
        <p className="mb-3 text-xs text-zinc-500">{filtered.length} {filtered.length === 1 ? "música" : "músicas"}</p>
        {filtered.length === 0 ? (
          <EmptyState query={query} onSuggest={() => setSuggestOpen(true)} disabled={!event.acceptingRequests} />
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((song, i) => {
              const queued = queue.includes(song.id);
              return (
                <li key={song.id} className="animate-fade-up" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
                  <button
                    onClick={() => toggle(song.id)}
                    disabled={!event.acceptingRequests || (!queued && queue.length >= MAX_SONGS)}
                    aria-pressed={queued}
                    className={cn(
                      "group flex w-full items-center gap-3 rounded-2xl border p-2.5 pr-4 text-left transition-all disabled:opacity-50",
                      queued ? "border-white/40 bg-white/[0.06]" : "border-white/[0.06] bg-card hover:border-white/20",
                    )}
                  >
                    <Artwork src={song.artwork_url} alt={`${song.title} — ${song.artist}`} className="size-14 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{song.title}</span>
                      <span className="block truncate text-sm text-zinc-400">{song.artist}</span>
                      <span className="mt-1 block text-[11px] uppercase tracking-wider text-zinc-500">
                        {genreLabel(song.genre)}{song.bpm ? ` · ${song.bpm} BPM` : ""}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-full border transition-all",
                        queued ? "border-white bg-white text-black" : "border-white/15 text-white group-hover:border-white/40",
                      )}
                    >
                      {queued ? <Check className="size-4" /> : <Plus className="size-4" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {event.acceptingRequests && filtered.length > 0 && (
          <button
            onClick={() => setSuggestOpen(true)}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 p-5 text-sm text-zinc-300 transition hover:border-white/40"
          >
            <Lightbulb className="size-4" /> Não encontras? Sugere uma música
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
              <span className="font-medium">Ver a minha fila</span>
            </span>
            <span className="font-display font-bold">{price(total)}</span>
          </button>
        </div>
      )}

      <SuggestSheet
        open={suggestOpen}
        onOpenChange={setSuggestOpen}
        defaultTitle={query}
        priceLabel={price(event.suggestionPriceCents)}
        full={suggestions.length >= MAX_SUGGESTIONS}
        onAdd={(s) => {
          setSuggestions((prev) => [...prev, s].slice(0, MAX_SUGGESTIONS));
          setSuggestOpen(false);
        }}
      />

      <QueueSheet
        open={cartOpen}
        onOpenChange={setCartOpen}
        slug={event.slug}
        songs={queuedSongs}
        suggestions={suggestions}
        total={total}
        price={price}
        requestPrice={event.requestPriceCents}
        suggestionPrice={event.suggestionPriceCents}
        onRemoveSong={(id) => setQueue((q) => q.filter((x) => x !== id))}
        onRemoveSuggestion={(i) => setSuggestions((s) => s.filter((_, idx) => idx !== i))}
        onDone={(orderId) => {
          try {
            const key = `djkuk:orders:${event.slug}`;
            const prev = JSON.parse(localStorage.getItem(key) ?? "[]") as string[];
            localStorage.setItem(key, JSON.stringify([...prev, orderId].slice(-20)));
            localStorage.removeItem(`djkuk:queue:${event.slug}`);
            localStorage.removeItem(`djkuk:suggest:${event.slug}`);
          } catch {}
        }}
      />
    </>
  );
}

function EmptyState({ query, onSuggest, disabled }: { query: string; onSuggest: () => void; disabled: boolean }) {
  return (
    <div className="grid place-items-center rounded-2xl border border-white/[0.06] bg-card px-6 py-14 text-center">
      <ListMusic className="size-8 text-zinc-600" />
      <p className="mt-4 font-medium">{query ? `Nada encontrado para “${query}”` : "Ainda não há músicas aqui"}</p>
      <p className="mt-1 text-sm text-zinc-400">Sugere-a e o DJ pode juntá-la ao set.</p>
      {!disabled && (
        <Button className="mt-6" onClick={onSuggest}><Lightbulb /> Sugerir música</Button>
      )}
    </div>
  );
}

function SuggestSheet({
  open,
  onOpenChange,
  defaultTitle,
  priceLabel,
  full,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultTitle: string;
  priceLabel: string;
  full: boolean;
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
        <SheetTitle className="font-display text-2xl font-bold">Sugerir música</SheetTitle>
        <SheetDescription className="mt-1 text-sm text-zinc-400">
          Não está na lista? Diz ao DJ. Uma sugestão custa {priceLabel}; se for recusada, o reembolso fica ao critério do DJ.
        </SheetDescription>
        <form onSubmit={form.handleSubmit(onAdd)} className="mt-6 space-y-4" noValidate>
          <Field label="Nome da música" htmlFor="sg-title" error={form.formState.errors.title?.message}>
            <Input id="sg-title" autoComplete="off" {...form.register("title")} />
          </Field>
          <Field label="Artista" htmlFor="sg-artist" error={form.formState.errors.artist?.message}>
            <Input id="sg-artist" autoComplete="off" {...form.register("artist")} />
          </Field>
          <Field label="Género" htmlFor="sg-genre">
            <Select id="sg-genre" {...form.register("genre")}>
              {GENRES.map((g) => <option key={g} value={g}>{genreLabel(g)}</option>)}
            </Select>
          </Field>
          <Button type="submit" className="w-full" disabled={full}>
            {full ? `Máximo de ${MAX_SUGGESTIONS} sugestões` : "Adicionar à fila"}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function QueueSheet({
  open,
  onOpenChange,
  slug,
  songs,
  suggestions,
  total,
  price,
  requestPrice,
  suggestionPrice,
  onRemoveSong,
  onRemoveSuggestion,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  slug: string;
  songs: PublicSong[];
  suggestions: Suggestion[];
  total: number;
  price: (c: number) => string;
  requestPrice: number;
  suggestionPrice: number;
  onRemoveSong: (id: string) => void;
  onRemoveSuggestion: (i: number) => void;
  onDone: (orderId: string) => void;
}) {
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const empty = songs.length + suggestions.length === 0;

  function checkout() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventSlug: slug,
            songIds: songs.map((s) => s.id),
            suggestions,
            requesterName: name || undefined,
            message: message || undefined,
          }),
        });
        const data = (await res.json()) as { url?: string; orderId?: string; error?: string };
        if (!res.ok || !data.url || !data.orderId) throw new Error(data.error ?? "O pagamento falhou");
        onDone(data.orderId);
        window.location.assign(data.url);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Algo correu mal");
      }
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <div className="border-b border-white/5 p-6 pb-4">
          <SheetTitle className="font-display text-2xl font-bold">A tua fila</SheetTitle>
          <SheetDescription className="text-sm text-zinc-400">O DJ analisa cada pedido antes de o tocar.</SheetDescription>
        </div>
        <div className="flex-1 space-y-2 overflow-y-auto p-6">
          {songs.map((s) => (
            <div key={s.id} className="flex items-center gap-3">
              <Artwork src={s.artwork_url} alt={`${s.title} — ${s.artist}`} className="size-12 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{s.title}</p>
                <p className="truncate text-sm text-zinc-400">{s.artist}</p>
              </div>
              <span className="text-sm tabular-nums text-zinc-300">{price(requestPrice)}</span>
              <Button size="icon" variant="ghost" aria-label={`Remover ${s.title}`} onClick={() => onRemoveSong(s.id)}><X /></Button>
            </div>
          ))}
          {suggestions.map((s, i) => (
            <div key={`${s.title}-${i}`} className="flex items-center gap-3">
              <div className="grid size-12 shrink-0 place-items-center rounded-xl border border-dashed border-white/20"><Lightbulb className="size-4 text-zinc-400" /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{s.title}</p>
                <p className="truncate text-sm text-zinc-400">{s.artist} · Sugestão</p>
              </div>
              <span className="text-sm tabular-nums text-zinc-300">{price(suggestionPrice)}</span>
              <Button size="icon" variant="ghost" aria-label={`Remover ${s.title}`} onClick={() => onRemoveSuggestion(i)}><Trash2 /></Button>
            </div>
          ))}
          {empty && <p className="py-10 text-center text-sm text-zinc-500">A tua fila está vazia.</p>}

          {!empty && (
            <div className="space-y-4 pt-6">
              <Field label="O teu nome (opcional)" htmlFor="q-name">
                <Input id="q-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Para o DJ te mandar um abraço" />
              </Field>
              <Field label="Mensagem (opcional)" htmlFor="q-msg">
                <Textarea id="q-msg" maxLength={240} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Aniversário? Momento especial?" />
              </Field>
            </div>
          )}
        </div>
        <div className="border-t border-white/5 p-6">
          <div className="mb-4 flex items-baseline justify-between">
            <span className="text-zinc-400">Total</span>
            <span className="font-display text-2xl font-bold">{price(total)}</span>
          </div>
          {error && <p className="mb-3 text-sm text-red-400" role="alert">{error}</p>}
          <Button size="lg" className="w-full" disabled={empty || pending} onClick={checkout}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            {total === 0 ? "Enviar pedidos" : "Pagar com segurança"}
          </Button>
          <p className="mt-3 text-center text-xs text-zinc-500">Pagamento processado pelo Stripe. Os dados do cartão nunca passam pelos nossos servidores.</p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
