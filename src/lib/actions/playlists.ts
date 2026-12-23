"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { playlistSchema, type PlaylistFormInput } from "@/lib/validations";
import { errorMessage, type ActionResult } from "./result";

const uuid = z.uuid();

export async function createPlaylist(input: PlaylistFormInput): Promise<ActionResult<{ id: string }>> {
  const parsed = playlistSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const { supabase, user } = await requireUser();
    const { data, error } = await supabase.from("playlists").insert({ ...parsed.data, owner_id: user.id }).select("id").single();
    if (error) throw error;
    revalidatePath("/admin/playlists");
    return { ok: true, data: { id: data.id } };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function updatePlaylist(id: string, input: PlaylistFormInput): Promise<ActionResult> {
  const parsed = playlistSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("playlists").update(parsed.data).eq("id", id);
    if (error) throw error;
    revalidatePath(`/admin/playlists/${id}`);
    revalidatePath("/admin/playlists");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function deletePlaylist(id: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("playlists").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/admin/playlists");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function addSongsToPlaylist(playlistId: string, songIds: string[]): Promise<ActionResult> {
  if (!uuid.safeParse(playlistId).success || !z.array(uuid).max(500).safeParse(songIds).success) {
    return { ok: false, error: "Dados inválidos" };
  }
  try {
    const { supabase } = await requireUser();
    const { data: last } = await supabase
      .from("playlist_songs").select("position").eq("playlist_id", playlistId)
      .order("position", { ascending: false }).limit(1).maybeSingle();
    const start = (last?.position ?? 0) + 1;
    const { error } = await supabase
      .from("playlist_songs")
      .upsert(songIds.map((song_id, i) => ({ playlist_id: playlistId, song_id, position: start + i })), {
        onConflict: "playlist_id,song_id",
        ignoreDuplicates: true,
      });
    if (error) throw error;
    revalidatePath(`/admin/playlists/${playlistId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function removeSongFromPlaylist(playlistId: string, songId: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("playlist_songs").delete().eq("playlist_id", playlistId).eq("song_id", songId);
    if (error) throw error;
    revalidatePath(`/admin/playlists/${playlistId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

/** Persist a full new order for the playlist (song ids top to bottom). */
export async function reorderPlaylist(playlistId: string, orderedSongIds: string[]): Promise<ActionResult> {
  if (!uuid.safeParse(playlistId).success || !z.array(uuid).max(2000).safeParse(orderedSongIds).success) {
    return { ok: false, error: "Dados inválidos" };
  }
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase
      .from("playlist_songs")
      .upsert(orderedSongIds.map((song_id, i) => ({ playlist_id: playlistId, song_id, position: i + 1 })), {
        onConflict: "playlist_id,song_id",
      });
    if (error) throw error;
    revalidatePath(`/admin/playlists/${playlistId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}
