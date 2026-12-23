import Link from "next/link";
import { guestLang } from "@/lib/guest-lang";
import { t } from "@/lib/i18n";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default async function NotFound() {
  const tr = t(await guestLang());
  return (
    <main className="noise grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <Logo className="justify-center" />
        <h1 className="mt-10 font-display text-3xl font-bold">{tr.notFoundTitle}</h1>
        <p className="mt-3 text-zinc-400">{tr.notFoundBody}</p>
        <Button asChild variant="outline" className="mt-8"><Link href="/">{tr.backHome}</Link></Button>
      </div>
    </main>
  );
}
