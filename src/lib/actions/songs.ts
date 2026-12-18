"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { songSchema, type SongFormInput } from "@/lib/validations";
import { errorMessage, type ActionResult } from "./result";

export async function saveSong(id: string | null, input: SongFormInput): Promise<ActionResult<{ id: string }>> {
  const parsed = songSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const row = {
    title: parsed.data.title,
    artist: parsed.data.artist,
    genre: parsed.data.genre,
    artwork_url: parsed.data.artworkUrl,
    bpm: parsed.data.bpm,
  };
  try {
    const { supabase, user } = await requireUser();
    const query = id
      ? supabase.from("songs").update(row).eq("id", id)
      : supabase.from("songs").insert({ ...row, owner_id: user.id });
    const { data, error } = await query.select("id").single();
    if (error) throw error;
    revalidatePath("/admin/songs");
    return { ok: true, data: { id: data.id } };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function deleteSong(id: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("songs").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/admin/songs");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}
