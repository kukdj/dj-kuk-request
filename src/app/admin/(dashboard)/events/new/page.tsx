import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/admin/page-header";
import { EventForm } from "@/components/admin/event-form";
import { Card } from "@/components/ui/card";

export default async function NewEventPage() {
  const supabase = await createClient();
  const { data: playlists } = await supabase.from("playlists").select("id, name").order("name");
  return (
    <div className="max-w-3xl animate-fade-up">
      <PageHeader eyebrow="Eventos" title="Novo evento" />
      <Card className="p-5 sm:p-8"><EventForm playlists={playlists ?? []} /></Card>
    </div>
  );
}
