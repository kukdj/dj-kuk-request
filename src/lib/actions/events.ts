"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { eventSchema, type EventFormInput } from "@/lib/validations";
import type { RequestStatus } from "@/lib/types";
import { decideRequest } from "@/lib/requests/decide";
import { notifyEventOpened } from "@/lib/push";
import { errorMessage, type ActionResult } from "./result";

const toRow = (v: z.infer<typeof eventSchema>) => ({
  name: v.name,
  slug: v.slug,
  dj_name: v.djName,
  tagline: v.tagline,
  venue: v.venue,
  starts_at: v.startsAt,
  playlist_id: v.playlistId === "library" ? null : v.playlistId,
  all_songs: v.playlistId === "library",
  request_price_cents: v.requestPrice,
  suggestion_price_cents: v.suggestionPrice,
  priority_price_cents: v.priorityPrice,
  max_songs_per_guest: v.maxSongsPerGuest,
  hidden_genres: v.hiddenGenres,
  block_repeats: v.blockRepeats,
  currency: v.currency,
  is_active: v.isActive,
  accepting_requests: v.acceptingRequests,
});

export async function createEvent(input: EventFormInput): Promise<ActionResult<{ id: string }>> {
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const { supabase, user } = await requireUser();
    const { data, error } = await supabase.from("events").insert({ ...toRow(parsed.data), owner_id: user.id }).select("id").single();
    if (error) throw error;
    revalidatePath("/admin/events");
    return { ok: true, data: { id: data.id } };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function updateEvent(id: string, input: EventFormInput): Promise<ActionResult> {
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const { supabase } = await requireUser();
    const { data: before } = await supabase.from("events").select("accepting_requests").eq("id", id).maybeSingle();
    const { error } = await supabase.from("events").update(toRow(parsed.data)).eq("id", id);
    if (error) throw error;
    if (parsed.data.acceptingRequests && before && !before.accepting_requests) {
      await notifyEventOpened(id).catch((e) => console.error("Notify watchers failed", e));
    }
    revalidatePath(`/admin/events/${id}`);
    revalidatePath("/admin/events");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function deleteEvent(id: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("events").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/admin/events");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function toggleAccepting(id: string, accepting: boolean): Promise<ActionResult<{ notified: number }>> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("events").update({ accepting_requests: accepting }).eq("id", id);
    if (error) throw error;
    let notified = 0;
    if (accepting) {
      notified = (await notifyEventOpened(id).catch((e) => { console.error("Notify watchers failed", e); return { sent: 0 }; })).sent;
    }
    revalidatePath(`/admin/events/${id}`);
    revalidatePath("/admin/events");
    revalidatePath("/admin");
    return { ok: true, data: { notified } };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function setRequestStatus(requestId: string, status: RequestStatus): Promise<ActionResult<{ message: string }>> {
  try {
    const { supabase } = await requireUser();
    const res = await decideRequest(supabase, requestId, status);
    if (!res.ok) return res;
    revalidatePath(`/admin/events/${res.data!.eventId}`);
    revalidatePath("/admin");
    return { ok: true, data: { message: res.data!.message } };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}
