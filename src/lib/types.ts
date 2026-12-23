import type { Genre } from "./genres";

export type PaymentStatus = "pending" | "paid" | "free" | "failed" | "expired" | "refunded";
export type RequestStatus = "pending" | "approved" | "rejected" | "played";
export type RequestKind = "request" | "suggestion";

export interface EventRow {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  venue: string | null;
  starts_at: string | null;
  dj_name: string;
  tagline: string | null;
  cover_url: string | null;
  playlist_id: string | null;
  all_songs: boolean;
  is_active: boolean;
  accepting_requests: boolean;
  request_price_cents: number;
  suggestion_price_cents: number;
  priority_price_cents: number;
  max_songs_per_guest: number;
  hidden_genres: Genre[];
  block_repeats: boolean;
  currency: string;
  created_at: string;
}

export interface PlaylistRow {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  created_at: string;
}

export interface SongRow {
  id: string;
  owner_id: string;
  title: string;
  artist: string;
  genre: Genre;
  artwork_url: string | null;
  bpm: number | null;
  duration_seconds: number | null;
  created_at: string;
}

export interface PlaylistSongRow {
  playlist_id: string;
  song_id: string;
  position: number;
  songs?: SongRow;
}

export interface OrderRow {
  id: string;
  event_id: string;
  requester_name: string | null;
  message: string | null;
  amount_cents: number;
  currency: string;
  payment_status: PaymentStatus;
  stripe_session_id: string | null;
  created_at: string;
}

export interface RequestRow {
  id: string;
  order_id: string;
  event_id: string;
  song_id: string | null;
  kind: RequestKind;
  title: string;
  artist: string;
  genre: Genre | null;
  artwork_url: string | null;
  amount_cents: number;
  status: RequestStatus;
  refund_status: "pending" | "succeeded" | "failed" | null;
  refund_amount_cents: number | null;
  priority: boolean;
  played_at: string | null;
  created_at: string;
  orders?: Pick<OrderRow, "requester_name" | "message" | "payment_status">;
}

/** Song shape exposed to the public (no owner info). */
export type PublicSong = Pick<SongRow, "id" | "title" | "artist" | "genre" | "artwork_url" | "bpm">;
