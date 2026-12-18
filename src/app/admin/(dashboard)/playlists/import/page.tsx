import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/paginate";
import { songKey } from "@/lib/import/genre-map";
import { PageHeader } from "@/components/admin/page-header";
import { ImportWizard } from "@/components/admin/import-wizard";

export const metadata = { title: "Importar músicas" };

export default async function ImportPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [{ data: playlists }, library] = await Promise.all([
    supabase.from("playlists").select("id, name").order("name"),
    fetchAll<{ title: string; artist: string }>((from, to) => supabase.from("songs").select("title, artist").order("id").range(from, to)),
  ]);

  return (
    <div className="animate-fade-up">
      <Link href="/admin/playlists" className="mb-4 inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"><ArrowLeft className="size-4" /> Playlists</Link>
      <PageHeader eyebrow="Playlists" title="Importar do computador" description="Escolhe uma pasta de músicas e cria uma playlist com elas em segundos." />
      <ImportWizard userId={user!.id} playlists={playlists ?? []} libraryKeys={library.map((s) => songKey(s.title, s.artist))} />
    </div>
  );
}
