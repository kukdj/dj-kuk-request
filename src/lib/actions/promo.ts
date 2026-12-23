"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { errorMessage, type ActionResult } from "./result";

const promoSchema = z.object({
  eventId: z.uuid(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,30}$/, "3 a 30 letras, números ou hífens, sem espaços"),
  freeSongs: z.coerce.number().int().min(1, "Pelo menos 1").max(10, "Máximo 10"),
  maxUses: z.union([z.literal(""), z.coerce.number().int().min(1, "Pelo menos 1").max(10000)]).optional()
    .transform((v) => (typeof v === "number" ? v : null)),
});

export async function createPromoCode(input: z.input<typeof promoSchema>): Promise<ActionResult> {
  const parsed = promoSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("promo_codes").insert({
      event_id: parsed.data.eventId, code: parsed.data.code, free_songs: parsed.data.freeSongs, max_uses: parsed.data.maxUses,
    });
    if (error?.code === "23505") return { ok: false, error: "Esse código já existe neste evento" };
    if (error) throw error;
    revalidatePath(`/admin/events/${parsed.data.eventId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function deletePromoCode(id: string, eventId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Dados inválidos" };
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("promo_codes").delete().eq("id", id);
    if (error) throw error;
    revalidatePath(`/admin/events/${eventId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}
