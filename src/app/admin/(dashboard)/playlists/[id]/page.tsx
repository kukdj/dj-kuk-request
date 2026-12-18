import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/paginate";
import type { PlaylistRow, SongRow } from "@/lib/types";
import { PageHeader } from "@/components/admin/page-header";
import { PlaylistEditor } from "@/components/admin/playlist-editor";

export default async function PlaylistDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: playlist } = await supabase.from("playlists").select("*").eq("id", id).maybeSingle();
  if (!playlist) notFound();

  const [rows, library] = await Promise.all([
    fetchAll<{ songs: unknown }>((from, to) =>
      supabase.from("playlist_songs").select("position, songs(*)").eq("playlist_id", id).order("position").order("song_id").range(from, to)),
    fetchAll<SongRow>((from, to) => supabase.from("songs").select("*").order("artist").order("title").order("id").range(from, to)),
  ]);
  const songs = rows.map((r) => r.songs as SongRow).filter(Boolean);
  const p = playlist as PlaylistRow;

  return (
    <div className="animate-fade-up">
      <Link href="/admin/playlists" className="mb-4 inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"><ArrowLeft className="size-4" /> Playlists</Link>
      <PageHeader eyebrow="Playlist" title={p.name} description={p.description ?? undefined} />
      <PlaylistEditor playlist={p} songs={songs} library={library} />
    </div>
  );
}
