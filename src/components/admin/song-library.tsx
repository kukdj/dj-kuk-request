"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { ImagePlus, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { GENRES, genreLabel, type Genre } from "@/lib/genres";
import type { SongRow } from "@/lib/types";
import { songSchema, type SongFormInput } from "@/lib/validations";
import { deleteSong, saveSong } from "@/lib/actions/songs";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Artwork } from "@/components/artwork";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

type Sort = "recent" | "title" | "artist" | "bpm";

export function SongLibrary({ songs, userId }: { songs: SongRow[]; userId: string }) {
  const [q, setQ] = useState("");
  const [genre, setGenre] = useState<Genre | "All">("All");
  const [sort, setSort] = useState<Sort>("recent");
  const [editing, setEditing] = useState<SongRow | null>(null);
  const [open, setOpen] = useState(false);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const filtered = songs.filter(
      (x) => (genre === "All" || x.genre === genre) && (!s || `${x.title} ${x.artist}`.toLowerCase().includes(s)),
    );
    const sorters: Record<Sort, (a: SongRow, b: SongRow) => number> = {
      recent: (a, b) => b.created_at.localeCompare(a.created_at),
      title: (a, b) => a.title.localeCompare(b.title),
      artist: (a, b) => a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title),
      bpm: (a, b) => (a.bpm ?? 999) - (b.bpm ?? 999),
    };
    return [...filtered].sort(sorters[sort]);
  }, [songs, q, genre, sort]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    songs.forEach((s) => m.set(s.genre, (m.get(s.genre) ?? 0) + 1));
    return m;
  }, [songs]);

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
          <Input className="pl-11" placeholder="Pesquisar título ou artista" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pesquisar músicas" />
        </div>
        <Select className="sm:w-44" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Ordenar">
          <option value="recent">Adicionadas recentemente</option>
          <option value="title">Título A–Z</option>
          <option value="artist">Artista A–Z</option>
          <option value="bpm">BPM</option>
        </Select>
        <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus /> Adicionar música</Button>
      </div>

      <div className="scrollbar-none -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {(["All", ...GENRES] as const).map((g) => (
          <button key={g} onClick={() => setGenre(g)}
            className={cn("shrink-0 rounded-full border px-3 py-1 text-xs transition", genre === g ? "border-white bg-white text-black" : "border-white/10 text-zinc-400 hover:border-white/30")}>
            {g === "All" ? "Todos" : genreLabel(g)} <span className="opacity-60">{g === "All" ? songs.length : counts.get(g) ?? 0}</span>
          </button>
        ))}
      </div>

      <Card className="divide-y divide-white/5">
        {list.length === 0 && <p className="p-10 text-center text-sm text-zinc-400">{songs.length ? "Nenhuma música encontrada." : "A tua biblioteca está vazia. Adiciona a primeira música."}</p>}
        {list.map((s) => (
          <div key={s.id} className="flex items-center gap-3 p-3">
            <Artwork src={s.artwork_url} alt={`${s.title} — ${s.artist}`} className="size-12 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{s.title}</p>
              <p className="truncate text-sm text-zinc-400">{s.artist}</p>
            </div>
            <span className="hidden w-36 text-xs text-zinc-400 md:block">{genreLabel(s.genre)}</span>
            <span className="hidden w-16 text-right text-xs tabular-nums text-zinc-500 sm:block">{s.bpm ? `${s.bpm} BPM` : "—"}</span>
            <Button size="icon" variant="ghost" aria-label={`Editar ${s.title}`} onClick={() => { setEditing(s); setOpen(true); }}><Pencil /></Button>
          </div>
        ))}
      </Card>

      <SongSheet open={open} onOpenChange={setOpen} song={editing} userId={userId} />
    </>
  );
}

function SongSheet({ open, onOpenChange, song, userId }: { open: boolean; onOpenChange: (o: boolean) => void; song: SongRow | null; userId: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, startDelete] = useTransition();
  const form = useForm<SongFormInput, unknown, z.output<typeof songSchema>>({ resolver: zodResolver(songSchema) });
  const artwork = form.watch("artworkUrl");

  useEffect(() => {
    if (!open) return;
    setError(null);
    form.reset({
      title: song?.title ?? "",
      artist: song?.artist ?? "",
      genre: song?.genre ?? "House",
      artworkUrl: song?.artwork_url ?? "",
      bpm: song?.bpm ?? "",
    });
  }, [open, song, form]);

  async function upload(file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setError("Usa uma imagem JPG, PNG ou WebP");
    if (file.size > 5 * 1024 * 1024) return setError("A imagem tem de ter menos de 5 MB");
    setUploading(true);
    setError(null);
    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    const supabase = createClient();
    const { error: upErr } = await supabase.storage.from("artwork").upload(path, file, { cacheControl: "31536000", contentType: file.type });
    setUploading(false);
    if (upErr) return setError(upErr.message);
    form.setValue("artworkUrl", supabase.storage.from("artwork").getPublicUrl(path).data.publicUrl, { shouldDirty: true });
  }

  async function onSubmit() {
    setError(null);
    const res = await saveSong(song?.id ?? null, form.getValues());
    if (!res.ok) return setError(res.error);
    onOpenChange(false);
    router.refresh();
  }

  function onDelete() {
    if (!song || !window.confirm(`Apagar “${song.title}”? Vai ser removida de todas as playlists.`)) return;
    startDelete(async () => {
      const res = await deleteSong(song.id);
      if (!res.ok) return setError(res.error);
      onOpenChange(false);
      router.refresh();
    });
  }

  const { errors, isSubmitting } = form.formState;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto p-6 sm:p-8">
        <SheetTitle className="font-display text-2xl font-bold">{song ? "Editar música" : "Adicionar música"}</SheetTitle>
        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <div className="flex items-center gap-4">
            <Artwork src={artwork || null} alt={form.watch("title") || "Capa"} className="size-24 shrink-0" />
            <div className="space-y-2">
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
              <Button type="button" size="sm" variant="secondary" disabled={uploading} onClick={() => fileRef.current?.click()}>
                {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />} Carregar capa
              </Button>
              <p className="text-xs text-zinc-500">JPG, PNG ou WebP · máx. 5 MB</p>
            </div>
          </div>
          <Field label="Título" htmlFor="s-title" error={errors.title?.message}><Input id="s-title" {...form.register("title")} /></Field>
          <Field label="Artista" htmlFor="s-artist" error={errors.artist?.message}><Input id="s-artist" {...form.register("artist")} /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Género" htmlFor="s-genre">
              <Select id="s-genre" {...form.register("genre")}>{GENRES.map((g) => <option key={g} value={g}>{genreLabel(g)}</option>)}</Select>
            </Field>
            <Field label="BPM" htmlFor="s-bpm" error={errors.bpm?.message}><Input id="s-bpm" type="number" inputMode="numeric" {...form.register("bpm")} /></Field>
          </div>
          <Field label="URL da capa" htmlFor="s-art" error={errors.artworkUrl?.message} hint="Preenchido automaticamente quando carregas uma imagem">
            <Input id="s-art" placeholder="https://…" {...form.register("artworkUrl")} />
          </Field>
          {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
          <div className="flex gap-2 pt-2">
            <Button type="submit" className="flex-1" disabled={isSubmitting || uploading}>{isSubmitting && <Loader2 className="animate-spin" />} {song ? "Guardar" : "Adicionar à biblioteca"}</Button>
            {song && <Button type="button" variant="ghost" className="text-red-400" disabled={deleting} onClick={onDelete}><Trash2 /></Button>}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
