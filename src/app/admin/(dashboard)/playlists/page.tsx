import Link from "next/link";
import { FolderOpen, ListMusic } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/admin/page-header";
import { NewPlaylist } from "@/components/admin/new-playlist";

export default async function PlaylistsPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("playlists")
    .select("id, name, description, playlist_songs(count)")
    .order("created_at", { ascending: false });
  const playlists = (data ?? []) as { id: string; name: string; description: string | null; playlist_songs: { count: number }[] }[];

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Gerir" title="Playlists" description="Agrupa músicas em sets e liga um set a um evento." actions={<><Button asChild variant="secondary"><Link href="/admin/playlists/import"><FolderOpen /> Importar do computador</Link></Button><NewPlaylist /></>} />
      {playlists.length === 0 ? (
        <Card className="grid place-items-center p-12 text-center">
          <ListMusic className="size-8 text-zinc-600" />
          <p className="mt-4 font-medium">Ainda não há playlists</p>
          <p className="mt-1 text-sm text-zinc-400">Cria uma, ou importa uma pasta de músicas do teu computador.</p>
          <Button asChild className="mt-6"><Link href="/admin/playlists/import"><FolderOpen /> Importar do computador</Link></Button>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {playlists.map((p) => (
            <Link key={p.id} href={`/admin/playlists/${p.id}`}>
              <Card className="h-full p-5 transition hover:border-white/20">
                <ListMusic className="size-5 text-zinc-500" />
                <p className="mt-6 truncate font-display text-lg font-semibold">{p.name}</p>
                <p className="mt-1 line-clamp-2 text-sm text-zinc-400">{p.description ?? "\u00a0"}</p>
                <p className="mt-4 text-xs text-zinc-500">{p.playlist_songs[0]?.count ?? 0} músicas</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
