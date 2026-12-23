import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { PasswordForm } from "@/components/admin/password-form";

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ setup?: string }> }) {
  const { setup } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return (
    <div className="max-w-lg animate-fade-up">
      <PageHeader
        eyebrow="Conta"
        title={setup ? "Define a tua palavra-passe" : "Conta"}
        description={setup ? "Escolhe uma palavra-passe para entrares no painel do DJ." : user?.email}
      />
      <Card className="p-5 sm:p-8"><PasswordForm setup={Boolean(setup)} /></Card>
    </div>
  );
}
