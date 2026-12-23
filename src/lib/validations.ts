import { z } from "zod";
import { GENRES } from "./genres";

const trimmed = (max: number) => z.string().trim().min(1, "Obrigatório").max(max);
const optionalText = (max: number) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : null));

export const genreSchema = z.enum(GENRES);

export const suggestionSchema = z.object({
  title: trimmed(120),
  artist: trimmed(120),
  genre: genreSchema.default("Other"),
});
export type SuggestionInput = z.input<typeof suggestionSchema>;

export const checkoutSchema = z.object({
  eventSlug: z.string().trim().min(1).max(80),
  songIds: z.array(z.uuid()).max(10, "Máximo de 10 músicas por pedido"),
  suggestions: z.array(suggestionSchema).max(5, "Máximo de 5 sugestões por pedido"),
  prioritySongIds: z.array(z.uuid()).max(10).default([]),
  guestToken: z.uuid(),
  promoCode: z.string().trim().toUpperCase().max(30).optional().transform((v) => (v ? v : null)),
  lang: z.enum(["pt", "en"]).default("pt"),
  requesterName: optionalText(60),
  message: optionalText(240),
}).refine((v) => v.songIds.length + v.suggestions.length > 0, { message: "A fila está vazia" });
export type CheckoutInput = z.input<typeof checkoutSchema>;

export const loginSchema = z.object({
  email: z.email("Indica um email válido"),
  password: z.string().min(8, "Pelo menos 8 caracteres"),
});
export type LoginInput = z.infer<typeof loginSchema>;

const centsFromEuros = z.coerce
  .number({ message: "Indica um preço" })
  .min(0, "Tem de ser 0 ou mais")
  .max(1000, "Máximo 1000")
  .transform((v) => Math.round(v * 100));

export const eventSchema = z.object({
  name: trimmed(100),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Só letras minúsculas, números e hífens").max(60),
  djName: trimmed(60),
  tagline: optionalText(140),
  venue: optionalText(100),
  startsAt: z.string().trim().optional().transform((v) => (v ? new Date(v).toISOString() : null)),
  /** A playlist id, or "library" for every song in the DJ's library. */
  playlistId: z.string().trim().optional().transform((v) => (v ? v : null)).pipe(z.union([z.literal("library"), z.uuid()]).nullable()),
  requestPrice: centsFromEuros,
  suggestionPrice: centsFromEuros,
  priorityPrice: centsFromEuros,
  maxSongsPerGuest: z.coerce.number({ message: "Indica um número" }).int("Tem de ser um número inteiro").min(1, "Pelo menos 1").max(50, "Máximo 50"),
  hiddenGenres: z.array(genreSchema).default([]),
  blockRepeats: z.boolean(),
  currency: z.enum(["eur", "usd", "gbp", "brl"]),
  isActive: z.boolean(),
  acceptingRequests: z.boolean(),
});
export type EventFormInput = z.input<typeof eventSchema>;

export const playlistSchema = z.object({
  name: trimmed(80),
  description: optionalText(240),
});
export type PlaylistFormInput = z.input<typeof playlistSchema>;

export const songSchema = z.object({
  title: trimmed(120),
  artist: trimmed(120),
  genre: genreSchema,
  artworkUrl: z.string().trim().optional().transform((v) => (v ? v : null)).pipe(z.url().nullable()),
  bpm: z.union([z.literal(""), z.coerce.number().int().min(40).max(220)]).optional()
    .transform((v) => (typeof v === "number" ? v : null)),
});
export type SongFormInput = z.input<typeof songSchema>;
