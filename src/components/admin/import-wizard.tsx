"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, FolderOpen, Loader2, Music, Upload } from "lucide-react";
import { GENRES, genreLabel, type Genre } from "@/lib/genres";
import { importBatch, type ImportRow } from "@/lib/actions/import";
import { mapGenre, parseFilename, songKey } from "@/lib/import/genre-map";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";

const AUDIO = /\.(mp3|m4a|aac|aif|aiff|wav|flac|ogg|opus)$/i;
const MAX_FILES = 2000;

type Track = {
  id: number;
  file: File;
  folder: string;
  title: string;
  artist: string;
  genre: Genre;
  genreGuessed: boolean;
  bpm: number | null;
  duration: number | null;
  cover: { data: Uint8Array; format: string } | null;
  coverPreview: string | null;
  inLibrary: boolean;
  selected: boolean;
};

type Phase = "pick" | "reading" | "review" | "importing" | "done";

/** Recursively collects files from a drag-and-drop (folders included). */
async function filesFromDrop(items: DataTransferItemList): Promise<File[]> {
  const out: File[] = [];
  type Entry = FileSystemEntry & { file?: (cb: (f: File) => void, err?: (e: unknown) => void) => void; createReader?: () => FileSystemDirectoryReader };
  const walk = async (entry: Entry | null, path: string): Promise<void> => {
    if (!entry) return;
    if (entry.isFile && entry.file) {
      const f = await new Promise<File>((res, rej) => entry.file!(res, rej));
      Object.defineProperty(f, "webkitRelativePath", { value: `${path}${f.name}` });
      out.push(f);
    } else if (entry.isDirectory && entry.createReader) {
      const reader = entry.createReader();
      let batch: FileSystemEntry[];
      do {
        batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        for (const e of batch) await walk(e as Entry, `${path}${entry.name}/`);
      } while (batch.length);
    }
  };
  await Promise.all([...items].map((i) => walk(i.webkitGetAsEntry() as Entry | null, "")));
  return out;
}

async function coverToJpeg(cover: { data: Uint8Array; format: string }): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(new Blob([cover.data as BlobPart], { type: cover.format }));
    const size = 320;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    const s = Math.min(bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, (bitmap.width - s) / 2, (bitmap.height - s) / 2, s, s, 0, 0, size, size);
    return await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.82));
  } catch {
    return null;
  }
}

async function sha1Hex(data: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-1", data as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function ImportWizard({
  userId,
  playlists,
  libraryKeys,
}: {
  userId: string;
  playlists: { id: string; name: string }[];
  libraryKeys: string[];
}) {
  const router = useRouter();
  const folderInput = useRef<HTMLInputElement>(null);
  const filesInput = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>("pick");
  const [tracks, setTracks] = useState<Track[]>([]);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<"new" | "existing" | "none">("new");
  const [playlistName, setPlaylistName] = useState("");
  const [playlistId, setPlaylistId] = useState(playlists[0]?.id ?? "");
  const [filter, setFilter] = useState<"all" | "guessed">("all");
  const [result, setResult] = useState<{ created: number; existing: number; playlistId: string | null } | null>(null);
  const library = useMemo(() => new Set(libraryKeys), [libraryKeys]);

  async function read(files: File[]) {
    setError(null);
    const audio = files.filter((f) => AUDIO.test(f.name)).slice(0, MAX_FILES);
    if (!audio.length) return setError("Nenhum ficheiro de música encontrado (mp3, m4a, wav, aiff, flac).");
    const firstFolder = (audio[0].webkitRelativePath || "").split("/").slice(-2, -1)[0];
    setPlaylistName((n) => n || firstFolder || "Nova playlist");
    setPhase("reading");
    setProgress({ done: 0, total: audio.length });

    const { parseBlob, selectCover } = await import("music-metadata");
    const out: Track[] = new Array(audio.length);
    let next = 0;
    let done = 0;
    const worker = async () => {
      while (next < audio.length) {
        const i = next++;
        const file = audio[i];
        const folder = (file.webkitRelativePath || "").split("/").slice(-2, -1)[0] ?? "";
        const fromName = parseFilename(file.name);
        let title = fromName.title, artist = fromName.artist ?? "", tagGenres: string[] = [], bpm: number | null = null, duration: number | null = null;
        let cover: Track["cover"] = null;
        try {
          const meta = await parseBlob(file, { duration: false, skipPostHeaders: true });
          const c = meta.common;
          title = c.title?.trim() || title;
          artist = c.artist?.trim() || c.artists?.join(", ") || artist;
          tagGenres = c.genres ?? [];
          bpm = c.bpm ? Math.round(c.bpm) : null;
          duration = meta.format.duration ? Math.round(meta.format.duration) : null;
          const pic = selectCover(c.picture);
          if (pic && pic.data.length < 5_000_000) cover = { data: pic.data, format: pic.format };
        } catch {
          /* keep filename-based guess */
        }
        const mapped = mapGenre(tagGenres, folder);
        const finalArtist = artist || "Desconhecido";
        out[i] = {
          id: i, file, folder,
          title: title.slice(0, 120), artist: finalArtist.slice(0, 120),
          genre: mapped ?? "Other", genreGuessed: !mapped,
          bpm: bpm && bpm >= 40 && bpm <= 220 ? bpm : null,
          duration: duration && duration > 0 ? duration : null,
          cover,
          coverPreview: cover ? URL.createObjectURL(new Blob([cover.data as BlobPart], { type: cover.format })) : null,
          inLibrary: library.has(songKey(title, finalArtist)),
          selected: true,
        };
        done++;
        if (done % 5 === 0 || done === audio.length) setProgress({ done, total: audio.length });
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    // Drop duplicates within the selection (same title + artist).
    const seen = new Set<string>();
    setTracks(out.filter((t) => { const k = songKey(t.title, t.artist); if (seen.has(k)) return false; seen.add(k); return true; }));
    setPhase("review");
  }

  const update = (id: number, patch: Partial<Track>) => setTracks((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const selected = tracks.filter((t) => t.selected);
  const visible = filter === "guessed" ? tracks.filter((t) => t.genreGuessed) : tracks;
  const guessedCount = tracks.filter((t) => t.genreGuessed).length;

  async function runImport() {
    setError(null);
    if (!selected.length) return setError("Seleciona pelo menos uma música.");
    if (target === "new" && !playlistName.trim()) return setError("Dá um nome à playlist.");
    setPhase("importing");
    setProgress({ done: 0, total: selected.length });
    try {
      const supabase = createClient();
      let pid: string | null = null;
      if (target === "new") {
        const { data, error } = await supabase.from("playlists").insert({ owner_id: userId, name: playlistName.trim().slice(0, 80) }).select("id").single();
        if (error) throw error;
        pid = data.id;
      } else if (target === "existing") {
        pid = playlistId || null;
      }

      // Upload artwork (deduplicated by content: one upload per album cover).
      const coverUrls = new Map<string, string | null>();
      const rows: ImportRow[] = [];
      let done = 0;
      for (const t of selected) {
        let artworkUrl: string | null = null;
        if (t.cover && !t.inLibrary) {
          const hash = await sha1Hex(t.cover.data);
          if (!coverUrls.has(hash)) {
            const jpeg = await coverToJpeg(t.cover);
            let url: string | null = null;
            if (jpeg) {
              const path = `${userId}/covers/${hash}.jpg`;
              const { error } = await supabase.storage.from("artwork").upload(path, jpeg, { contentType: "image/jpeg", upsert: true, cacheControl: "31536000" });
              if (!error) url = supabase.storage.from("artwork").getPublicUrl(path).data.publicUrl;
            }
            coverUrls.set(hash, url);
          }
          artworkUrl = coverUrls.get(hash) ?? null;
        }
        rows.push({ title: t.title.trim(), artist: t.artist.trim(), genre: t.genre, bpm: t.bpm, durationSeconds: t.duration, artworkUrl });
        done++;
        if (done % 5 === 0) setProgress({ done: Math.round(done / 2), total: selected.length });
      }

      let created = 0, existing = 0;
      for (let i = 0; i < rows.length; i += 200) {
        const res = await importBatch({ rows: rows.slice(i, i + 200), playlistId: pid });
        if (!res.ok) throw new Error(res.error);
        created += res.data!.created;
        existing += res.data!.existing;
        setProgress({ done: Math.round(rows.length / 2 + Math.min(i + 200, rows.length) / 2), total: rows.length });
      }
      setResult({ created, existing, playlistId: pid });
      setPhase("done");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : (e as { message?: string })?.message ?? "A importação falhou");
      setPhase("review");
    }
  }

  if (phase === "pick") {
    return (
      <div>
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={async (e) => { e.preventDefault(); setDragOver(false); read(await filesFromDrop(e.dataTransfer.items)); }}
          className={cn("grid place-items-center rounded-3xl border-2 border-dashed px-6 py-16 text-center transition", dragOver ? "border-white bg-white/[0.04]" : "border-white/15")}
        >
          <FolderOpen className="size-10 text-zinc-500" />
          <p className="mt-4 font-display text-xl font-semibold">Arrasta para aqui uma pasta de músicas</p>
          <p className="mt-2 max-w-md text-sm text-zinc-400">
            Lemos o título, artista, género, BPM e capa de cada ficheiro. <strong className="text-zinc-200">Os ficheiros de áudio não saem do teu computador.</strong>
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button onClick={() => folderInput.current?.click()}><FolderOpen /> Escolher pasta</Button>
            <Button variant="outline" onClick={() => filesInput.current?.click()}><Music /> Escolher ficheiros</Button>
          </div>
          <p className="mt-4 text-xs text-zinc-500">mp3, m4a, wav, aiff, flac · até {MAX_FILES} músicas de cada vez</p>
        </div>
        <input ref={folderInput} type="file" multiple hidden {...{ webkitdirectory: "", directory: "" }} onChange={(e) => e.target.files && read([...e.target.files])} />
        <input ref={filesInput} type="file" multiple hidden accept="audio/*,.mp3,.m4a,.aif,.aiff,.wav,.flac" onChange={(e) => e.target.files && read([...e.target.files])} />
        {error && <p className="mt-4 text-sm text-red-400" role="alert">{error}</p>}
      </div>
    );
  }

  if (phase === "reading" || phase === "importing") {
    const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
    return (
      <Card className="grid place-items-center px-6 py-16 text-center">
        <Loader2 className="size-8 animate-spin text-zinc-400" />
        <p className="mt-4 font-medium">{phase === "reading" ? "A ler as músicas…" : "A importar…"}</p>
        <p className="mt-1 text-sm tabular-nums text-zinc-400">{phase === "reading" ? `${progress.done} de ${progress.total}` : `${pct}%`}</p>
        <div className="mt-6 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-white transition-all" style={{ width: `${pct}%` }} />
        </div>
      </Card>
    );
  }

  if (phase === "done" && result) {
    return (
      <Card className="grid place-items-center px-6 py-16 text-center">
        <div className="grid size-12 place-items-center rounded-full bg-emerald-400/10 text-emerald-300"><Check /></div>
        <p className="mt-4 font-display text-2xl font-bold">Importação concluída</p>
        <p className="mt-2 text-sm text-zinc-400">
          {result.created} músicas novas na biblioteca{result.existing ? ` · ${result.existing} já existiam` : ""}
          {result.playlistId ? " · todas adicionadas à playlist" : ""}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {result.playlistId && <Button onClick={() => router.push(`/admin/playlists/${result.playlistId}`)}>Ver playlist</Button>}
          <Button variant="outline" onClick={() => { setTracks([]); setResult(null); setPlaylistName(""); setPhase("pick"); }}>Importar outra pasta</Button>
        </div>
      </Card>
    );
  }

  // Review
  return (
    <div className="space-y-6">
      <Card className="grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label="Guardar em" htmlFor="imp-target">
          <Select id="imp-target" value={target} onChange={(e) => setTarget(e.target.value as typeof target)}>
            <option value="new">Nova playlist</option>
            {playlists.length > 0 && <option value="existing">Playlist existente</option>}
            <option value="none">Só na biblioteca</option>
          </Select>
        </Field>
        {target === "new" && (
          <Field label="Nome da playlist" htmlFor="imp-name">
            <Input id="imp-name" value={playlistName} maxLength={80} onChange={(e) => setPlaylistName(e.target.value)} />
          </Field>
        )}
        {target === "existing" && (
          <Field label="Playlist" htmlFor="imp-pl">
            <Select id="imp-pl" value={playlistId} onChange={(e) => setPlaylistId(e.target.value)}>
              {playlists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
        )}
        {target === "none" && <div className="hidden sm:block" />}
        <Button size="lg" onClick={runImport} disabled={!selected.length}><Upload /> Importar {selected.length}</Button>
      </Card>
      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-full border border-white/5 bg-charcoal-800 p-1 text-sm">
          <button onClick={() => setFilter("all")} className={cn("rounded-full px-4 py-1.5", filter === "all" ? "bg-white text-black" : "text-zinc-400")}>Todas ({tracks.length})</button>
          <button onClick={() => setFilter("guessed")} className={cn("rounded-full px-4 py-1.5", filter === "guessed" ? "bg-white text-black" : "text-zinc-400")}>Sem género ({guessedCount})</button>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-zinc-400">Género para as visíveis:</span>
          <Select className="h-9 w-40 text-sm" defaultValue="" onChange={(e) => {
            const g = e.target.value as Genre; if (!g) return;
            const ids = new Set(visible.map((t) => t.id));
            setTracks((ts) => ts.map((t) => (ids.has(t.id) ? { ...t, genre: g, genreGuessed: false } : t)));
            e.target.value = "";
          }}>
            <option value="">Escolher…</option>
            {GENRES.map((g) => <option key={g} value={g}>{genreLabel(g)}</option>)}
          </Select>
          <Button size="sm" variant="ghost" onClick={() => setTracks((ts) => ts.map((t) => ({ ...t, selected: !ts.every((x) => x.selected) })))}>
            {tracks.every((t) => t.selected) ? "Desmarcar todas" : "Marcar todas"}
          </Button>
        </div>
      </div>

      <Card className="divide-y divide-white/5">
        {visible.map((t) => (
          <div key={t.id} className={cn("flex items-center gap-3 p-2.5 sm:p-3", !t.selected && "opacity-40")}>
            <input type="checkbox" className="size-4 shrink-0 accent-white" checked={t.selected} onChange={(e) => update(t.id, { selected: e.target.checked })} aria-label={`Incluir ${t.title}`} />
            {t.coverPreview
              // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
              ? <img src={t.coverPreview} alt="" className="size-11 shrink-0 rounded-lg object-cover" />
              : <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-white/5"><Music className="size-4 text-zinc-600" /></div>}
            <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-2 sm:gap-2">
              <Input className="h-9 text-sm" value={t.title} maxLength={120} onChange={(e) => update(t.id, { title: e.target.value })} aria-label="Título" />
              <Input className="h-9 text-sm" value={t.artist} maxLength={120} onChange={(e) => update(t.id, { artist: e.target.value })} aria-label="Artista" />
            </div>
            <Select
              className={cn("h-9 w-36 shrink-0 text-sm", t.genreGuessed && "border-amber-400/40")}
              value={t.genre}
              onChange={(e) => update(t.id, { genre: e.target.value as Genre, genreGuessed: false })}
              aria-label="Género"
            >
              {GENRES.map((g) => <option key={g} value={g}>{genreLabel(g)}</option>)}
            </Select>
            <span className="hidden w-14 shrink-0 text-right text-xs tabular-nums text-zinc-500 md:block">{t.bpm ? `${t.bpm} BPM` : "—"}</span>
            {t.inLibrary && <span className="hidden shrink-0 text-xs text-zinc-500 lg:block">já existe</span>}
          </div>
        ))}
        {visible.length === 0 && <p className="p-8 text-center text-sm text-zinc-400">Nada a mostrar.</p>}
      </Card>
    </div>
  );
}
