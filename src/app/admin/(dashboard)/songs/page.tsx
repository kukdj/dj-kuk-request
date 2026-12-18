import Link from "next/link";
import { FolderOpen } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/paginate";
import { Button } from "@/components/ui/button";
import type { SongRow } from "@/lib/types";
import { PageHeader } from "@/components/admin/page-header";
import { SongLibrary } from "@/components/admin/song-library";

export default async function SongsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const data = await fetchAll<SongRow>((from, to) => supabase.from("songs").select("*").order("created_at", { ascending: false }).order("id").range(from, to));
  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Library" title="Songs" description="Your crate. Add tracks once, reuse them in any playlist."
        actions={<Button asChild variant="secondary"><Link href="/admin/playlists/import"><FolderOpen /> Importar do computador</Link></Button>} />
      <SongLibrary songs={data} userId={user!.id} />
    </div>
  );
}
