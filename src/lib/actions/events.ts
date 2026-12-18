"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { eventSchema, type EventFormInput } from "@/lib/validations";
import type { RequestStatus } from "@/lib/types";
import { errorMessage, type ActionResult } from "./result";

const toRow = (v: z.infer<typeof eventSchema>) => ({
  name: v.name,
  slug: v.slug,
  dj_name: v.djName,
  tagline: v.tagline,
  venue: v.venue,
  starts_at: v.startsAt,
  playlist_id: v.playlistId,
  request_price_cents: v.requestPrice,
  suggestion_price_cents: v.suggestionPrice,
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
    const { error } = await supabase.from("events").update(toRow(parsed.data)).eq("id", id);
    if (error) throw error;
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

export async function toggleAccepting(id: string, accepting: boolean): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("events").update({ accepting_requests: accepting }).eq("id", id);
    if (error) throw error;
    revalidatePath(`/admin/events/${id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

const statusSchema = z.enum(["pending", "approved", "rejected", "played"]);

export async function setRequestStatus(requestId: string, status: RequestStatus): Promise<ActionResult> {
  const parsed = statusSchema.safeParse(status);
  if (!parsed.success || !z.uuid().safeParse(requestId).success) return { ok: false, error: "Invalid input" };
  try {
    const { supabase } = await requireUser();
    const { data, error } = await supabase.from("requests").update({ status: parsed.data }).eq("id", requestId).select("event_id").single();
    if (error) throw error;
    revalidatePath(`/admin/events/${data.event_id}`);
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}
