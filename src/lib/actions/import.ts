"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { genreSchema } from "@/lib/validations";
import { songKey } from "@/lib/import/genre-map";
import { errorMessage, type ActionResult } from "./result";

const rowSchema = z.object({
  title: z.string().trim().min(1).max(120),
  artist: z.string().trim().min(1).max(120),
  genre: genreSchema,
  bpm: z.number().int().min(40).max(220).nullable(),
  durationSeconds: z.number().int().min(1).max(60 * 60 * 3).nullable(),
  artworkUrl: z.url().max(500).nullable(),
});
export type ImportRow = z.infer<typeof rowSchema>;

const batchSchema = z.object({
  rows: z.array(rowSchema).min(1).max(200),
  playlistId: z.uuid().nullable(),
});

/**
 * Adds a batch of songs to the DJ's library (skipping ones already there, matched by
 * title + artist) and appends all of them, in order, to the playlist if given.
 */
export async function importBatch(input: z.input<typeof batchSchema>): Promise<ActionResult<{ created: number; existing: number }>> {
  const parsed = batchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const { rows, playlistId } = parsed.data;
  try {
    const { supabase, user } = await requireUser();

    const byKey = new Map<string, string>();
    for (let from = 0; ; from += 1000) {
      const { data: page, error: libErr } = await supabase.from("songs").select("id, title, artist").order("id").range(from, from + 999);
      if (libErr) throw libErr;
      (page ?? []).forEach((s) => byKey.set(songKey(s.title, s.artist), s.id));
      if (!page || page.length < 1000) break;
    }

    const toCreate = new Map<string, ImportRow>();
    for (const r of rows) {
      const k = songKey(r.title, r.artist);
      if (!byKey.has(k) && !toCreate.has(k)) toCreate.set(k, r);
    }
    if (toCreate.size) {
      const { data: created, error } = await supabase
        .from("songs")
        .insert([...toCreate.values()].map((r) => ({
          owner_id: user.id, title: r.title, artist: r.artist, genre: r.genre, bpm: r.bpm,
          duration_seconds: r.durationSeconds, artwork_url: r.artworkUrl,
        })))
        .select("id, title, artist");
      if (error) throw error;
      (created ?? []).forEach((s) => byKey.set(songKey(s.title, s.artist), s.id));
    }

    if (playlistId) {
      const ids = [...new Set(rows.map((r) => byKey.get(songKey(r.title, r.artist))!).filter(Boolean))];
      const { data: last } = await supabase.from("playlist_songs").select("position").eq("playlist_id", playlistId)
        .order("position", { ascending: false }).limit(1).maybeSingle();
      const start = (last?.position ?? 0) + 1;
      const { error } = await supabase.from("playlist_songs").upsert(
        ids.map((song_id, i) => ({ playlist_id: playlistId, song_id, position: start + i })),
        { onConflict: "playlist_id,song_id", ignoreDuplicates: true },
      );
      if (error) throw error;
      revalidatePath(`/admin/playlists/${playlistId}`);
    }

    revalidatePath("/admin/songs");
    revalidatePath("/admin/playlists");
    return { ok: true, data: { created: toCreate.size, existing: rows.length - toCreate.size } };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}
