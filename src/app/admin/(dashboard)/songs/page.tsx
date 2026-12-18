import { createClient } from "@/lib/supabase/server";
import type { SongRow } from "@/lib/types";
import { PageHeader } from "@/components/admin/page-header";
import { SongLibrary } from "@/components/admin/song-library";

export default async function SongsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data } = await supabase.from("songs").select("*").order("created_at", { ascending: false });
  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Library" title="Songs" description="Your crate. Add tracks once, reuse them in any playlist." />
      <SongLibrary songs={(data ?? []) as SongRow[]} userId={user!.id} />
    </div>
  );
}
