"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Check, Loader2, Plus, Search, Trash2, X } from "lucide-react";
import { addSongsToPlaylist, deletePlaylist, removeSongFromPlaylist, reorderPlaylist, updatePlaylist } from "@/lib/actions/playlists";
import type { PlaylistRow, SongRow } from "@/lib/types";
import { cn } from "@/lib/utils";
import { genreLabel } from "@/lib/genres";
import { Artwork } from "@/components/artwork";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";

export function PlaylistEditor({ playlist, songs, library }: { playlist: PlaylistRow; songs: SongRow[]; library: SongRow[] }) {
  const router = useRouter();
  const [order, setOrder] = useState(songs);
  const [dirty, setDirty] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [name, setName] = useState(playlist.name);

  useEffect(() => { setOrder(songs); setDirty(false); }, [songs]);

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
    setDirty(true);
  }

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Falhou");
      router.refresh();
    });

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold">{order.length} {order.length === 1 ? "música" : "músicas"}</h2>
          <div className="flex gap-2">
            {dirty && (
              <Button size="sm" disabled={pending} onClick={() => run(async () => { const r = await reorderPlaylist(playlist.id, order.map((s) => s.id)); if (r.ok) setDirty(false); return r; })}>
                {pending ? <Loader2 className="animate-spin" /> : <Check />} Guardar ordem
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => setPickerOpen(true)}><Plus /> Adicionar músicas</Button>
          </div>
        </div>
        {error && <p className="mb-3 text-sm text-red-400" role="alert">{error}</p>}
        <Card className="divide-y divide-white/5">
          {order.length === 0 && <p className="p-10 text-center text-sm text-zinc-400">Playlist vazia. Adiciona músicas da tua biblioteca.</p>}
          {order.map((s, i) => (
            <div key={s.id} className="flex items-center gap-3 p-3">
              <span className="w-6 text-right text-xs tabular-nums text-zinc-500">{i + 1}</span>
              <Artwork src={s.artwork_url} alt={`${s.title} — ${s.artist}`} className="size-11 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{s.title}</p>
                <p className="truncate text-xs text-zinc-400">{s.artist} · {genreLabel(s.genre)}</p>
              </div>
              <div className="flex">
                <Button size="icon" variant="ghost" aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                <Button size="icon" variant="ghost" aria-label="Descer" disabled={i === order.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                <Button size="icon" variant="ghost" aria-label={`Remover ${s.title}`} onClick={() => run(() => removeSongFromPlaylist(playlist.id, s.id))}><X /></Button>
              </div>
            </div>
          ))}
        </Card>
      </section>

      <aside>
        <Card className="space-y-3 p-5">
          <p className="text-sm font-medium">Mudar o nome</p>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
          <Button size="sm" variant="secondary" disabled={pending || !name.trim() || name === playlist.name}
            onClick={() => run(() => updatePlaylist(playlist.id, { name, description: playlist.description ?? "" }))}>Guardar nome</Button>
          <hr className="border-white/5" />
          <Button size="sm" variant="ghost" className="text-red-400" disabled={pending}
            onClick={() => {
              if (!window.confirm("Apagar esta playlist? As músicas ficam na tua biblioteca.")) return;
              start(async () => { const r = await deletePlaylist(playlist.id); if (r.ok) router.push("/admin/playlists"); else setError(r.error); });
            }}>
            <Trash2 /> Apagar playlist
          </Button>
        </Card>
      </aside>

      <SongPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        library={library}
        existing={new Set(order.map((s) => s.id))}
        onAdd={(ids) => run(async () => { const r = await addSongsToPlaylist(playlist.id, ids); if (r.ok) setPickerOpen(false); return r; })}
        pending={pending}
      />
    </div>
  );
}

function SongPicker({ open, onOpenChange, library, existing, onAdd, pending }: {
  open: boolean; onOpenChange: (o: boolean) => void; library: SongRow[]; existing: Set<string>; onAdd: (ids: string[]) => void; pending: boolean;
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => { if (open) { setPicked([]); setQ(""); } }, [open]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return library.filter((x) => !existing.has(x.id) && (!s || `${x.title} ${x.artist} ${x.genre}`.toLowerCase().includes(s)));
  }, [library, existing, q]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <div className="space-y-3 border-b border-white/5 p-6">
          <SheetTitle className="font-display text-2xl font-bold">Adicionar músicas</SheetTitle>
          <SheetDescription className="text-sm text-zinc-400">Da tua biblioteca ({list.length} disponíveis)</SheetDescription>
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
            <Input className="pl-11" placeholder="Pesquisar" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {list.length === 0 && <p className="p-8 text-center text-sm text-zinc-500">Não há mais músicas. Adiciona algumas no separador Músicas.</p>}
          {list.map((s) => {
            const on = picked.includes(s.id);
            return (
              <button key={s.id} onClick={() => setPicked((p) => (on ? p.filter((x) => x !== s.id) : [...p, s.id]))}
                className={cn("flex w-full items-center gap-3 rounded-xl p-2 text-left transition", on ? "bg-white/[0.07]" : "hover:bg-white/[0.03]")}>
                <Artwork src={s.artwork_url} alt={`${s.title} — ${s.artist}`} className="size-10 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{s.title}</span>
                  <span className="block truncate text-xs text-zinc-400">{s.artist} · {genreLabel(s.genre)}</span>
                </span>
                <span className={cn("grid size-6 place-items-center rounded-full border", on ? "border-white bg-white text-black" : "border-white/20")}>{on && <Check className="size-3.5" />}</span>
              </button>
            );
          })}
        </div>
        <div className="border-t border-white/5 p-6">
          <Button className="w-full" disabled={!picked.length || pending} onClick={() => onAdd(picked)}>
            {pending && <Loader2 className="animate-spin" />} Adicionar {picked.length || ""} {picked.length === 1 ? "música" : "músicas"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
